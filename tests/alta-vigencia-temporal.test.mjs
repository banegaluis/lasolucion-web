import test from 'node:test';
import assert from 'node:assert/strict';
import {gestionarCliente,respuestaAltaPendiente} from '../supabase/releases/consulta-carpeta/clientes-alta.mjs';
test('vigencia del alta rechaza futuro, vencimiento y fechas inválidas sin escritura',async()=>{
 const fetchOriginal=globalThis.fetch, reloj=Date.now;
 const ahora=Date.parse('2026-12-18T03:00:00-03:00');Date.now=()=>ahora;
 let creado;globalThis.fetch=async()=>Response.json([{creado,codigo:'abcdef12',datos:{solo_cliente:true,domicilio_pendiente:true,nombre:'Rita',apellido:'Prueba',pregunta:'telefono',listo:false}}]);
 const c={supabaseUrl:'https://local.invalid',role:'local'},m={tipo:'texto',acceso_id:'a',perfil_id:'p',version_acceso:1};
 let llamadas=0;const rest=async()=>{llamadas++;throw Error('No debe escribir ni confirmar');};
 try{
  for(const fecha of [new Date(ahora+1).toISOString(),new Date(ahora+86400000).toISOString(),new Date(ahora-1800001).toISOString(),'infinity','fecha inválida',null]){
   creado=fecha;
   assert.equal(await respuestaAltaPendiente(c,m,'3510000123',rest),null,String(fecha));
   const r=await gestionarCliente(c,m,{tipo:'confirmar',codigo:'abcdef12'},'CONFIRMAR ALTA abcdef12',rest);
   assert.match(r,/No tengo un alta/);assert.equal(llamadas,0);
  }
  for(const edad of [0,1800000]){
   creado=new Date(ahora-edad).toISOString();
   assert.equal((await respuestaAltaPendiente(c,m,'3510000123',rest)).tipo,'respuesta');
  }
 }finally{globalThis.fetch=fetchOriginal;Date.now=reloj;}
});
