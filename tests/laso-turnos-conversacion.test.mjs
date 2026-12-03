import test from 'node:test';
import assert from 'node:assert/strict';
import {conversarTurno} from '../supabase/functions/laso-privado/turnos-conversacion.mjs';
const operador={acceso_id:'11111111-1111-4111-8111-111111111111',perfil_id:'22222222-2222-4222-8222-222222222222',version_acceso:1};
const ahora=new Date('2026-12-02T18:00:00Z');
const completo='Agendame; cliente: Persona Prueba; direccion: Taller; trabajo: Revisar equipo; fecha: mañana; inicio: 10:00; fin: 12:00';
const enviar=(texto,sesion=null,extra={})=>conversarTurno({mensaje:{tipo:'texto',texto},operador,sesion,ahora,...extra});
test('completa seis respuestas sin repetir el pedido y confirma sólo el resumen exacto',()=>{
 let r=enviar('Agendame');
 for(const texto of ['Persona Prueba','Taller','Revisar equipo','mañana','a las 10','a las 12'])r=enviar(texto,r.sesion);
 assert.equal(r.estado,'propuesta');
 assert.equal(r.sesion.campos.fecha,'2026-12-03');
 assert.match(r.mensaje,/10:00 a 12:00/);
 const ok=enviar('CONFIRMAR TURNO '+r.sesion.codigo,r.sesion);
 assert.equal(ok.estado,'intencion_validada');
 assert.equal(ok.sesion,null);
 assert.match(ok.mensaje,/todavía no está registrado/);
});
test('corregir datos cambia código, preserva el resto y rechaza el código anterior',()=>{
 const a=enviar(completo), b=enviar('Mejor: inicio: 11:00',a.sesion);
 assert.equal(b.estado,'propuesta');assert.notEqual(a.sesion.codigo,b.sesion.codigo);
 assert.equal(b.sesion.campos.cliente,a.sesion.campos.cliente);
 assert.equal(enviar('CONFIRMAR TURNO '+a.sesion.codigo,b.sesion).estado,'aclarar');
 assert.equal(enviar('CONFIRMAR TURNO '+b.sesion.codigo,b.sesion).estado,'intencion_validada');
});
test('fecha relativa queda anclada al mensaje que la aportó',()=>{
 const a=enviar(completo,null,{ahora:new Date('2026-12-03T02:59:00Z')});
 const b=enviar('inicio: 11:00',a.sesion,{ahora:new Date('2026-12-03T03:01:00Z')});
 assert.equal(b.sesion.campos.fecha,'2026-12-03');
});
test('no extiende vencimiento y rechaza identidad o versión distinta',()=>{
 const a=enviar(completo);
 const b=enviar('inicio: 11:00',a.sesion,{ahora:new Date(+ahora+14*60000)});
 assert.equal(a.sesion.creada,b.sesion.creada);
 for(const extra of [{ahora:new Date(+ahora+15*60000)},{operador:{...operador,version_acceso:2}},{operador:{...operador,acceso_id:'33333333-3333-4333-8333-333333333333'}}]){
  assert.equal(enviar('CONFIRMAR TURNO '+b.sesion.codigo,b.sesion,extra).sesion,null);
 }
});
test('audio directo completa datos; audio reenviado y confirmación hablada se rechazan',()=>{
 const base=enviar('Agendame').sesion;
 const hablar=(texto,reenviado,sesion=base)=>enviar('',sesion,{mensaje:{tipo:'transcripcion',texto,reenviado}});
 assert.equal(hablar('Persona Prueba',false).sesion.campos.cliente,'Persona Prueba');
 for(const v of [true,undefined])assert.equal(hablar('Persona Prueba',v).sesion,null);
 const p=enviar(completo);
 assert.equal(hablar('CONFIRMAR TURNO '+p.sesion.codigo,false,p.sesion).estado,'aclarar');
});
test('ambigüedad, valores duplicados y horario inválido quitan confirmación pendiente',()=>{
 const p=enviar(completo);
 for(const texto of ['a las once','inicio: 11:00; inicio: 12:00','inicio: 22:00','fecha: 31/02/2027','inicio: 25:00']){
  const r=enviar(texto,p.sesion);assert.equal(r.estado,'aclarar');assert.equal(r.sesion.codigo,undefined);
  assert.notEqual(enviar('CONFIRMAR TURNO '+p.sesion.codigo,r.sesion).estado,'intencion_validada');
 }
});
test('sesión alterada, confirmación ampliada y cancelación no generan intención',()=>{
 const p=enviar(completo);
 const alterada=structuredClone(p.sesion);alterada.campos.cliente='Otro';
 assert.equal(enviar('CONFIRMAR TURNO '+p.sesion.codigo,alterada).sesion,null);
 const resumen=structuredClone(p.sesion);resumen.resumen='Otro resumen';
 assert.equal(enviar('CONFIRMAR TURNO '+p.sesion.codigo,resumen).estado,'aclarar');
 assert.equal(enviar('CONFIRMAR TURNO '+p.sesion.codigo+' y algo más',p.sesion).estado,'aclarar');
 assert.equal(enviar('cancelar',p.sesion).estado,'cancelado');
});
test('nuevo pedido no hereda campos del anterior ni muta la sesión recibida',()=>{
 const p=enviar(completo), anterior=structuredClone(p.sesion);
 const r=enviar('Agendame; cliente: Otro',p.sesion);
 assert.deepEqual(r.sesion.campos,{cliente:'Otro'});
 assert.deepEqual(p.sesion,anterior);
});

test('pedido inicial libre no se guarda entero como nombre del cliente',()=>{
 for(const texto of ['Agendame mañana a las diez para revisar un equipo','Agéndame una visita para Persona Prueba','Agendame Persona Prueba']){
  for(const tipo of ['texto','transcripcion']){
   const r=enviar('',null,{mensaje:{tipo,texto,reenviado:false}});
   assert.equal(r.estado,'aclarar');
   assert.deepEqual(r.sesion.campos,{});
   assert.match(r.mensaje,/Para qué cliente/);
   assert.equal(r.sesion.codigo,undefined);
   const sigue=enviar('Persona Prueba',r.sesion);
   assert.equal(sigue.sesion.campos.cliente,'Persona Prueba');
   assert.match(sigue.mensaje,/En qué domicilio/);
  }
 }
});
test('reiniciar con frase libre descarta los datos y el código anteriores',()=>{
 const p=enviar(completo);
 const r=enviar('Agendame mañana para otra visita',p.sesion);
 assert.deepEqual(r.sesion.campos,{});assert.equal(r.sesion.codigo,undefined);
 assert.equal(enviar('CONFIRMAR TURNO '+p.sesion.codigo,r.sesion).estado,'aclarar');
});

test('cambiar cliente exige domicilio explícito y descarta la confirmación anterior',()=>{
 for(const tipo of ['texto','transcripcion']){
  const a=enviar(completo);
  const b=enviar('',a.sesion,{mensaje:{tipo,reenviado:false,texto:'cliente: Otra Persona'}});
  assert.equal(b.estado,'faltantes');assert.equal(b.sesion.campos.direccion,undefined);
  assert.equal(b.sesion.campos.cliente,'Otra Persona');
  for(const c of ['trabajo','fecha','inicio','fin'])assert.equal(b.sesion.campos[c],a.sesion.campos[c]);
  assert.match(b.mensaje,/domicilio/);assert.equal(b.sesion.codigo,undefined);
  assert.equal(enviar('CONFIRMAR TURNO '+a.sesion.codigo,b.sesion).estado,'aclarar');
  const c=enviar('Otro Taller',b.sesion);
  assert.equal(c.estado,'propuesta');assert.notEqual(c.sesion.codigo,a.sesion.codigo);
  assert.match(c.mensaje,/Otra Persona/);assert.match(c.mensaje,/Otro Taller/);
  assert.equal(a.sesion.campos.direccion,'Taller');
 }
});
test('cliente y domicilio expresados juntos conservan sólo la dirección explícita',()=>{
 const a=enviar(completo);
 for(const texto of ['cliente: Otra Persona; direccion: Otro Taller','direccion: Otro Taller; cliente: Otra Persona']){
  const b=enviar(texto,a.sesion);assert.equal(b.estado,'propuesta');
  assert.equal(b.sesion.campos.direccion,'Otro Taller');assert.notEqual(b.sesion.codigo,a.sesion.codigo);
 }
});
test('corregir trabajo o reiterar el mismo cliente no borra su domicilio',()=>{
 const a=enviar(completo);
 for(const texto of ['trabajo: Revisar otro equipo','cliente: Persona Prueba']){
  const b=enviar(texto,a.sesion);assert.equal(b.estado,'propuesta');assert.equal(b.sesion.campos.direccion,'Taller');
  assert.notEqual(b.sesion.codigo,a.sesion.codigo);
 }
});

test('fecha inexistente o pasada pide fecha antes de seguir con horas',()=>{
 for(const texto of ['31/02/2027','01/12/2026','2027-02-29']){
  let r=enviar('Agendame; cliente: Persona Prueba; direccion: Taller; trabajo: Revisar equipo');
  r=enviar(texto,r.sesion);
  assert.equal(r.estado,'aclarar');assert.match(r.mensaje,/fecha no existe o ya pasó/);
  assert.equal(r.sesion.campos.fecha,undefined);assert.equal(r.sesion.codigo,undefined);
  r=enviar('mañana',r.sesion);assert.equal(r.sesion.campos.fecha,'2026-12-03');assert.match(r.mensaje,/hora empieza/);
 }
});
test('corrección de fecha inválida invalida fecha anterior y permite recuperar por respuesta libre',()=>{
 for(const tipo of ['texto','transcripcion']){
  const a=enviar(completo);const copia=structuredClone(a.sesion);
  const b=enviar('',a.sesion,{mensaje:{tipo,reenviado:false,texto:'fecha: 31/02/2027'}});
  assert.equal(b.sesion.campos.fecha,undefined);assert.equal(b.sesion.codigo,undefined);
  for(const k of ['cliente','direccion','trabajo','inicio','fin'])assert.equal(b.sesion.campos[k],a.sesion.campos[k]);
  assert.deepEqual(a.sesion,copia);assert.equal(b.sesion.creada,a.sesion.creada);
  const c=enviar('04/12/2026',b.sesion);assert.equal(c.estado,'propuesta');assert.notEqual(c.sesion.codigo,a.sesion.codigo);
  assert.equal(c.sesion.campos.fecha,'2026-12-04');
  assert.notEqual(enviar('CONFIRMAR TURNO '+a.sesion.codigo,b.sesion).estado,'intencion_validada');
 }
});
test('acepta día bisiesto real y rechaza imposible desde el pedido inicial',()=>{
 const a=enviar(completo.replace('mañana','29/02/2028'));assert.equal(a.estado,'propuesta');
 const b=enviar(completo.replace('mañana','29/02/2027'));assert.equal(b.estado,'aclarar');assert.equal(b.sesion.campos.fecha,undefined);
});
