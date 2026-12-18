import test from 'node:test';
import assert from 'node:assert/strict';
import {gestionarCliente} from '../supabase/releases/consulta-carpeta/clientes-alta.mjs';
test('confirmar revalida campos y listo booleano sin llamar RPC ante resumen inconsistente',async()=>{
 const original=globalThis.fetch;
 const base={solo_cliente:true,domicilio_pendiente:true,nombre:'Rita',apellido:'Prueba',telefono:'3510000123',listo:true};
 let datos, llamadas=0;
 globalThis.fetch=async()=>Response.json([{codigo:'abcdef12',creado:new Date().toISOString(),datos}]);
 const rest=async()=>{llamadas++;throw Error('No debe llamar RPC ni escribir');};
 const c={supabaseUrl:'https://local.invalid',role:'local'},m={tipo:'texto',acceso_id:'a',perfil_id:'p',version_acceso:1};
 try{
  for(const cambio of [{nombre:''},{apellido:''},{telefono:''},{telefono:'123'},{domicilio_pendiente:false},{listo:'true'},{listo:1},{listo:false}]){
   datos={...base,...cambio};const antes=structuredClone(datos);
   for(const tipo of ['confirmar','asentir']){
    const salida=await gestionarCliente(c,m,{tipo,codigo:'abcdef12'},'CONFIRMAR ALTA abcdef12',rest);
    assert.match(salida,/Cuál|Faltan datos/);assert.equal(llamadas,0);assert.deepEqual(datos,antes);
   }
  }
 }finally{globalThis.fetch=original;}
});
