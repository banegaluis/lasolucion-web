import test from 'node:test';
import assert from 'node:assert/strict';
import {extraerAlta,gestionarCliente,tipoCliente} from '../supabase/snapshots/whatsapp-interno-v50/clientes-alta.mjs';
const completo='nombre: Juan Sintético; dirección: Calle Prueba 123, Córdoba; teléfono: 3510000000';
test('v50 prepara cliente independiente sin fecha ni trabajo',()=>{
 const {datos,faltan}=extraerAlta(completo);
 assert.deepEqual(faltan,[]);assert.equal(datos.solo_cliente,true);assert.equal(datos.listo,true);
 for(const k of ['trabajo','fecha','inicio','fin'])assert.equal(datos[k],undefined);
});
test('v50 teléfono inválido vuelve a pedir teléfono y conserva identidad',()=>{
 const base=extraerAlta(completo).datos;
 const {datos}=extraerAlta('teléfono: 123',base);
 assert.equal(datos.pregunta,'telefono');assert.equal(datos.listo,false);
 assert.equal(datos.nombre,base.nombre);assert.equal(datos.calle,base.calle);
});
test('v50 no confirma por audio ni reutiliza código del alta anterior',async()=>{
 const anterior=globalThis.fetch;
 globalThis.fetch=async()=>Response.json([{datos:extraerAlta(completo).datos,creado:new Date().toISOString()}]);
 try{
 const c={supabaseUrl:'https://local.invalid',role:'local'},m={tipo:'audio'};
 const rest=async()=>{throw Error('No debe invocar escritura');};
 assert.match(await gestionarCliente(c,m,tipoCliente('confirmar alta'),'confirmar alta',rest),/en texto/);
 assert.match(await gestionarCliente(c,m,tipoCliente('confirmar alta abcdef12'),'confirmar alta abcdef12',rest),/anterior/);
 }finally{globalThis.fetch=anterior;}
});
test('v50 caracteriza limitación: confirmación RPC no identifica resumen o borrador',async()=>{
 const anterior=globalThis.fetch;
 globalThis.fetch=async()=>Response.json([{codigo:'abcdef12',id:'borrador-a',datos:extraerAlta(completo).datos,creado:new Date().toISOString()}]);
 let llamada;
 try{
 const c={supabaseUrl:'https://local.invalid',role:'local'},m={tipo:'texto',numero:'operador-sintetico',version_acceso:1,evento_id:'evento-sintetico'};
 await gestionarCliente(c,m,tipoCliente('confirmar alta'),'confirmar alta',async(c,r,p)=>{
 if(r==='rpc/laso_agenda_conversar')return {estado:'ok',sesion:null};
 assert.equal(r,'rpc/laso_confirmar_cliente');llamada=p;return {estado:'vencido'};
 });
 // Caracterización del riesgo pendiente, no prueba de seguridad resuelta.
 assert.deepEqual(Object.keys(llamada).sort(),['p_evento','p_numero','p_version']);
 assert.equal(llamada.p_codigo,undefined);assert.equal(llamada.p_borrador,undefined);
 }finally{globalThis.fetch=anterior;}
});
