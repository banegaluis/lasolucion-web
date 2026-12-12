import test from 'node:test';
import assert from 'node:assert/strict';
import {consultarCarpeta} from '../supabase/releases/consulta-carpeta/consulta-carpeta.mjs';

for (const tipo of ['saldo','pagos']) {
 for (const cantidad of [0,1,20,21]) {
  test(`${tipo}, ${cantidad} cobros: revocación antes de responder`, async () => {
   const movimientos=Array.from({length:cantidad},(_,i)=>({id:`p${i}`,cliente_id:'cliente-aislado',tipo:'cobro',monto:30,fecha:'2026-12-05'}));
   for (const estado of ['sin_permiso','autorizado']) {
    const llamadas=[];
    const rest=async (_c,ruta,payload)=>{
     assert.equal(ruta,'rpc/laso_consultar_carpeta');
     llamadas.push(payload);
     return payload.p_solo_autorizar?{estado}:{estado:'ok',rol:'admin',clienteId:'cliente-aislado',movimientos};
    };
    const salida=await consultarCarpeta({}, {numero:'privado',acceso_id:'acceso',perfil_id:'perfil',version_acceso:3}, {tipo,busqueda:'Cliente Sintético'},rest);
    assert.equal(llamadas.length,2);
    assert.deepEqual(llamadas[1],{...llamadas[0],p_busqueda:null,p_solo_autorizar:true});
    if(estado==='sin_permiso')assert.equal(salida,'No tengo permiso de administrador para consultar Caja.');
    else if(tipo==='pagos'&&cantidad===21)assert.match(salida,/más de 20 cobros/);
    else assert.doesNotMatch(salida,/permiso/);
   }
  });
 }
}
