import test from 'node:test';
import assert from 'node:assert/strict';
import {dialogarAgenda} from '../supabase/releases/consulta-carpeta/agenda-dialogo.mjs';
import {conversarTurno,reabrirDatoTurno} from '../supabase/releases/consulta-carpeta/turnos-conversacion.mjs';

test('retomar turno: resolver identidad sin mezclar clientes ni escribir órdenes', async t=>{
 const original=globalThis.fetch;
 const ahora=new Date('2026-12-18T12:00:00-03:00');
 const operador={acceso_id:'00000000-0000-0000-0000-000000000001',perfil_id:'00000000-0000-0000-0000-000000000002',version_acceso:1};
 const m={...operador,numero:'privado-sintetico',tipo:'texto',evento_id:'evento-sintetico'};
 const c={supabaseUrl:'https://local.invalid',role:'sintetico'};
 const inicio=conversarTurno({mensaje:{tipo:'texto',texto:'Agendame; cliente: Rita Prueba; trabajo: Revisar calefón; fecha: 19/12/2026; inicio: 10:00; fin: 11:00',reenviado:false},operador,ahora});
 let sesion,revision,clientes,rango,propuestas,direcciones;
 function reiniciar(){
  sesion=reabrirDatoTurno(inicio.sesion,'cliente');revision=1;
  clientes=[{id:'cliente-a',nombre_completo:'Rita Prueba'}];rango='0-0/1';propuestas=[];direcciones=[];
 }
 const rest=async(_c,r,p)=>{
  if(r==='rpc/laso_agenda_conversar'){
   if(p.p_accion==='leer')return {estado:'ok',revision,sesion:structuredClone(sesion)};
   assert.equal(p.p_revision,revision);
   if(p.p_accion==='iniciar'){revision++;return {estado:'iniciada',revision};}
   assert.equal(p.p_accion,'guardar');assert.equal(p.p_preparar,null);
   sesion=structuredClone(p.p_sesion);return {estado:'guardada',revision:++revision};
  }
  assert.equal(r,'rpc/laso_preparar_turno_domicilio');
  assert.equal(p.p_revision,revision);propuestas.push(p.p_preparar);
  sesion=structuredClone(p.p_sesion);return {estado:'guardada',revision:++revision};
 };
 globalThis.fetch=async(url)=>{
  const u=new URL(url);assert.equal(u.hostname,'local.invalid');
  if(u.pathname.endsWith('/clientes'))return Response.json(clientes,{headers:{'content-range':rango}});
  assert.ok(u.pathname.endsWith('/direcciones_clientes'));
  direcciones.push(u.searchParams.get('cliente_id'));
  return Response.json([],{headers:{'content-range':'*/0'}});
 };
 const enviar=texto=>dialogarAgenda(c,m,texto,rest,ahora);
 const conservar=()=>{
  for(const k of ['fecha','inicio','fin','trabajo'])assert.equal(sesion.campos[k],inicio.sesion.campos[k]);
 };
 try{
  await t.test('cliente inequívoco retoma, pide domicilio y prepara sin confirmar',async()=>{
   reiniciar();assert.match(await enviar('cliente: Rita Prueba'),/domicilio/);conservar();
   assert.equal(propuestas.length,0);
   const salida=await enviar('dirección: Calle Sintética 123, Córdoba, Córdoba');
   assert.match(salida,/todavía no registrado/);assert.match(salida,/CONFIRMAR [0-9a-f]{8}/);
   assert.equal(propuestas.length,1);assert.equal(propuestas[0].cliente_id,'cliente-a');
   assert.deepEqual(direcciones,['eq.cliente-a']);conservar();
  });
  await t.test('homónimos conservan horario y trabajo sin consultar domicilios ajenos',async()=>{
   reiniciar();clientes.push({id:'cliente-b',nombre_completo:'Rita Prueba'});rango='0-1/2';
   await enviar('cliente: Rita Prueba');
   assert.match(await enviar('dirección: Calle Sintética 123, Córdoba, Córdoba'),/único cliente/);
   assert.equal(sesion.campos.cliente,undefined);conservar();
   assert.equal(propuestas.length,0);assert.deepEqual(direcciones,[]);
  });
  await t.test('página incompleta no demuestra identidad única y no prepara',async()=>{
   reiniciar();rango='0-0/2';await enviar('cliente: Rita Prueba');
   assert.match(await enviar('dirección: Calle Sintética 123, Córdoba, Córdoba'),/No pude consultar/);
   conservar();assert.equal(sesion.codigo,undefined);
   assert.equal(propuestas.length,0);assert.deepEqual(direcciones,[]);
  });
 }finally{globalThis.fetch=original;}
});
