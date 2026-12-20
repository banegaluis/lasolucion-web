import test from 'node:test';
import assert from 'node:assert/strict';
import {gestionarCliente,respuestaAltaPendiente,tipoCliente} from '../supabase/releases/consulta-carpeta/clientes-alta.mjs';

import {conversarTurno,reabrirDatoTurno} from '../supabase/releases/consulta-carpeta/turnos-conversacion.mjs';

test('alta independiente conserva el borrador de turno sin confirmarlo',async t=>{
 const fetchOriginal=globalThis.fetch;
 const ahora=new Date('2026-12-17T12:00:00-03:00');
 const operador={acceso_id:'00000000-0000-0000-0000-000000000001',perfil_id:'00000000-0000-0000-0000-000000000002',version_acceso:1};
 const inicio=conversarTurno({mensaje:{tipo:'texto',texto:'Agendame; cliente: Rita Prueba; trabajo: Revisar calefón; fecha: 19/12/2026; inicio: 10:00; fin: 11:00',reenviado:false},operador,ahora});
 const sesion=reabrirDatoTurno(inicio.sesion,'cliente');
 const original=structuredClone(sesion);
 let alta=null;let confirmaciones=0;const llamadas=[];
 const m={numero:'privado-sintetico',tipo:'texto',evento_id:'e',acceso_id:'00000000-0000-0000-0000-000000000001',perfil_id:'00000000-0000-0000-0000-000000000002',version_acceso:1};
 const c={supabaseUrl:'https://local.invalid',role:'sintetico'};
 globalThis.fetch=async()=>new Response(JSON.stringify(alta?[alta]:[]),{status:200});
 const rest=async(c,r,p)=>{
  llamadas.push({r,p});
  if(r==='rpc/laso_agenda_conversar'){assert.equal(p.p_accion,'leer');return {estado:'ok',sesion};}
  if(r==='rpc/laso_reemplazar_borrador_cliente'){assert.equal(p.p_base,alta?.id||null);alta={id:crypto.randomUUID(),datos:p.p_datos,codigo:p.p_codigo,creado:new Date().toISOString()};return {estado:'preparado',id:alta.id,codigo:alta.codigo};}
  if(r==='rpc/laso_confirmar_cliente'){confirmaciones++;return {estado:'registrado',cliente_id:'00000000-0000-4000-8000-000000000001'};}
  throw Error('Operación inesperada: '+r);
 };
 try{
  await t.test('iniciar alta no exige cancelar el turno',async()=>{
   const r=await gestionarCliente(c,m,tipoCliente('Crear cliente'),'Crear cliente',rest);
   assert.match(r,/nombre y apellido/);assert.doesNotMatch(r,/Cancelar/);assert.equal(confirmaciones,0);
  });
  await t.test('respuestas naturales completan alta sin modificar fecha, hora o trabajo',async()=>{
   for(const texto of ['Rita Prueba','3510000123']){
    const p=await respuestaAltaPendiente(c,m,texto,rest);assert.equal(p.tipo,'respuesta');
    await gestionarCliente(c,m,p,texto,rest);
   }
   assert.equal(alta.datos.nombre,'Rita');assert.equal(alta.datos.telefono,'3510000123');
   assert.equal(alta.datos.listo,true);assert.deepEqual(sesion,original);assert.equal(confirmaciones,0);
  });
  await t.test('sí ambiguo, audio y código viejo no confirman el alta',async()=>{
   const antes=structuredClone(alta);
   const aclaracion=await gestionarCliente(c,m,{tipo:'asentir'},'sí',rest);
   assert.match(aclaracion,/guardar solo al cliente/);assert.match(aclaracion,/propia confirmación/);
   assert.deepEqual(alta,antes);assert.deepEqual(sesion,original);
   await gestionarCliente(c,{...m,tipo:'audio'},{tipo:'confirmar',codigo:alta.codigo},'confirmar',rest);
   await gestionarCliente(c,m,{tipo:'confirmar',codigo:'00000000'},'confirmar',rest);
   assert.equal(confirmaciones,0);
  });
  await t.test('confirmación escrita guarda solo cliente y propone retomar explícitamente',async()=>{
   const r=await gestionarCliente(c,m,{tipo:'confirmar',codigo:alta.codigo},'CONFIRMAR ALTA '+alta.codigo,rest);
   assert.match(r,/cliente: Rita Prueba/);assert.match(r,/propia confirmación/);
   assert.equal(confirmaciones,1);assert.deepEqual(sesion,original);
   assert.ok(llamadas.every(x=>x.r!=='rpc/laso_agenda_conversar'||x.p.p_accion==='leer'));
  });
  await t.test('retomar con cliente conserva horario y trabajo y pide solo domicilio',async()=>{
   const paso=conversarTurno({mensaje:{tipo:'texto',texto:'cliente: Rita Prueba',reenviado:false},operador,sesion,ahora});
   assert.equal(paso.sesion.campos.inicio,'10:00');assert.equal(paso.sesion.campos.fin,'11:00');
   assert.equal(paso.sesion.campos.trabajo,'Revisar calefón');assert.equal(paso.sesion.campos.cliente,'Rita Prueba');
   assert.match(paso.mensaje,/dirección|domicilio/i);assert.equal(paso.estado,'faltantes');
   assert.equal(confirmaciones,1);
  });
 }finally{globalThis.fetch=fetchOriginal;}
});
