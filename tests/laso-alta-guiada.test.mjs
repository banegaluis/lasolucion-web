import test from 'node:test';
import assert from 'node:assert/strict';
import {tipoCliente,gestionarCliente,respuestaAltaPendiente} from '../supabase/releases/agenda-conversacional/clientes-alta.mjs';
test('alta guiada conserva nueve respuestas libres y exige confirmación escrita',async()=>{
 const anterior=globalThis.fetch;let pendiente,escrituras=0,confirmaciones=0;
 const c={supabaseUrl:'https://local.invalid',role:'sintetico'};
 const m={numero:'+5493512143961',acceso_id:'local',perfil_id:'local',version_acceso:1,tipo:'texto',evento_id:'local'};
 globalThis.fetch=async url=>{assert.equal(new URL(url).pathname,'/rest/v1/laso_altas_pendientes');return Response.json(pendiente?[pendiente]:[]);};
 const rest=async(c,r,p)=>{
 if(r==='rpc/laso_agenda_conversar')return {estado:'ok',sesion:null};
 if(r==='rpc/laso_confirmar_alta'){confirmaciones++;return {estado:'registrado',numero:1};}
 assert.equal(r,'laso_altas_pendientes');escrituras++;pendiente={...p,creado:new Date().toISOString()};
 };
 try{
 let b=await gestionarCliente(c,m,tipoCliente('Laso crear cliente'),'Laso crear cliente',rest);
 assert.match(b,/nombre del cliente/);
 for(const [valor,pregunta] of [['Juan','apellido'],['Sintético','teléfono'],['3510000000','calle'],['Calle Sintética','número'],['123','trabajo'],['Reparación sintética','día'],['mañana','empieza'],['10:00','termina'],['12:00','CONFIRMAR ALTA']]){
 const p=await respuestaAltaPendiente(c,m,valor,rest);assert.equal(p.tipo,'respuesta');
 b=await gestionarCliente(c,m,p,valor,rest);assert.ok(b.includes(pregunta),b);
 }
 assert.equal(escrituras,10);assert.equal(confirmaciones,0);assert.equal(pendiente.datos.nombre,'Juan');assert.equal(pendiente.datos.calle,'Calle Sintética');
 assert.equal(pendiente.datos.listo,true);
 const codigo=pendiente.codigo;
 b=await gestionarCliente(c,{...m,tipo:'audio'}, {tipo:'confirmar',codigo},'CONFIRMAR ALTA '+codigo,rest);
 assert.match(b,/en texto/);assert.equal(confirmaciones,0);
 }finally{globalThis.fetch=anterior;}
});
test('no mezcla agenda activa ni sesión vencida con alta guiada',async()=>{
 const anterior=globalThis.fetch,c={supabaseUrl:'https://local.invalid',role:'local'},m={acceso_id:'a',version_acceso:1};
 let creado=new Date().toISOString();
 globalThis.fetch=async()=>Response.json([{datos:{guiada:true,pregunta:'nombre'},creado}]);
 try{
 assert.equal(await respuestaAltaPendiente(c,m,'Juan',async()=>({estado:'ok',sesion:{campos:{}}})),null);
 creado='2000-01-01T00:00:00Z';assert.equal(await respuestaAltaPendiente(c,m,'Juan',async()=>{throw Error('no consultar');}),null);
 for(const t of ['confirmar','no','cancelar','¿Juan?','nombre: Juan','crear cliente'])assert.equal(await respuestaAltaPendiente(c,m,t,async()=>{throw Error('no consultar');}),null);
 }finally{globalThis.fetch=anterior;}
});
