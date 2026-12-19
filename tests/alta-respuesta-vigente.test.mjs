import test from 'node:test';
import assert from 'node:assert/strict';
import {respuestaAltaPendiente,gestionarCliente} from '../supabase/releases/consulta-carpeta/clientes-alta.mjs';

test('respuesta libre se aplica únicamente al borrador que originó la pregunta',async()=>{
 const anterior=globalThis.fetch;let escrituras=0;
 let b={id:crypto.randomUUID(),codigo:'abcdef12',creado:new Date().toISOString(),datos:{solo_cliente:true,guiada:true,domicilio_pendiente:true,nombre:'Rita',apellido:'Prueba',pregunta:'telefono',listo:false}};
 globalThis.fetch=async()=>Response.json([b]);
 const c={supabaseUrl:'https://local.invalid',role:'local'},m={tipo:'texto',acceso_id:'a',perfil_id:'p',version_acceso:1};
 const rest=async(c,r,p)=>{assert.equal(r,'rpc/laso_reemplazar_borrador_cliente');assert.equal(p.p_base,b.id);escrituras++;return {estado:'preparado',id:crypto.randomUUID(),codigo:p.p_codigo};};
 try{
  const respuesta=await respuestaAltaPendiente(c,m,'3510000123',rest);
  assert.equal(respuesta.codigoBase,'abcdef12');assert.equal(respuesta.base,undefined);
  b={...b,codigo:'12345678',datos:{...b.datos,nombre:'Rosa'}};
  const vigente=structuredClone(b);
  const salida=await gestionarCliente(c,m,respuesta,'3510000123',rest);
  assert.match(salida,/alta cambió/);assert.equal(escrituras,0);assert.deepEqual(b,vigente);
  const nueva=await respuestaAltaPendiente(c,m,'3510000123',rest);
  const resumen=await gestionarCliente(c,m,nueva,'3510000123',rest);
  assert.match(resumen,/Rosa Prueba/);assert.equal(escrituras,1);
 }finally{globalThis.fetch=anterior;}
});
