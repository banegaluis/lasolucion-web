import test from 'node:test';
import assert from 'node:assert/strict';
import {gestionarTurno} from '../supabase/functions/laso-privado/turnos-confirmacion.mjs';
const cliente={id:'11111111-1111-4111-8111-111111111111',nombre_completo:'Persona Sintética'};
const direccion={id:'22222222-2222-4222-8222-222222222222',alias:'Taller',direccion_completa:'Calle Sintética 123'};
const pedido={tipo:'preparar',cliente:' persona sintética ',direccion:'taller',titulo:'Revisar equipo',fecha:'2026-12-04',inicio:'10:00',fin:'11:00'};
const config={supabaseUrl:'https://aislado.invalid',role:'ficticia'};
async function ejecutar(t,{clientes=[cliente],dirs=[direccion],rangoClientes,rangoDirs,p=pedido}={}){
 const lecturas=[],escrituras=[];
 t.mock.method(globalThis,'fetch',async(url,opciones)=>{
  const u=new URL(url);assert.equal(u.hostname,'aislado.invalid');
  assert.equal(opciones.headers.prefer,'count=exact');assert.equal(opciones.redirect,'error');
  const esCliente=u.pathname.endsWith('/clientes');
  assert.equal(u.searchParams.get('activo'),'eq.true');
  if(!esCliente)assert.equal(u.searchParams.get('cliente_id'),'eq.'+cliente.id);
  lecturas.push(u.pathname);
  const filas=esCliente?clientes:dirs;
  const rango=(esCliente?rangoClientes:rangoDirs)??(filas.length?`0-${filas.length-1}/${filas.length}`:'*/0');
  return new Response(JSON.stringify(filas),{headers:rango==='ausente'?{}:{'content-range':rango}});
 });
 try{
  const respuesta=await gestionarTurno(config,{evento_id:'evento-sintetico'},p,async(...args)=>{escrituras.push(args);});
  return {respuesta,lecturas,escrituras};
 }catch(error){return {error,lecturas,escrituras};}
}
test('resuelve una ficha completa y prepara IDs exactos sin llamar al alta',async t=>{
 const r=await ejecutar(t);assert.equal(r.error,undefined);assert.equal(r.escrituras.length,1);
 assert.equal(r.escrituras[0][1],'laso_turnos_confirmacion');
 assert.equal(r.escrituras[0][2].cliente_id,cliente.id);assert.equal(r.escrituras[0][2].direccion_id,direccion.id);
 assert.match(r.respuesta,/todavía no registrado/);assert.match(r.respuesta,/Calle Sintética 123/);
});
test('homónimos exactos o normalizados no eligen el primero',async t=>{
 const r=await ejecutar(t,{clientes:[cliente,{...cliente,id:'otro',nombre_completo:'PERSONA SINTETICA'}]});
 assert.equal(r.escrituras.length,0);assert.equal(r.lecturas.length,1);assert.match(r.respuesta,/único cliente/);
});
test('alias coincidente en dos domicilios no genera confirmación',async t=>{
 const r=await ejecutar(t,{dirs:[direccion,{...direccion,id:'otro'}]});
 assert.equal(r.escrituras.length,0);assert.match(r.respuesta,/domicilio único/);
});
for(const rango of ['0-0/2','0-0/*','1-1/1','ausente'])test('bloquea cliente con resultado incompleto: '+rango,async t=>{
 const r=await ejecutar(t,{rangoClientes:rango});assert.match(r.error.message,/incomplete/);
 assert.equal(r.escrituras.length,0);assert.equal(r.lecturas.length,1);
});
test('bloquea domicilio cuando hay resultados fuera de la página',async t=>{
 const r=await ejecutar(t,{rangoDirs:'0-0/101'});assert.match(r.error.message,/incomplete/);assert.equal(r.escrituras.length,0);
});
test('cero clientes es una búsqueda completa sin identidad resuelta',async t=>{
 const r=await ejecutar(t,{clientes:[]});assert.equal(r.error,undefined);assert.equal(r.escrituras.length,0);assert.match(r.respuesta,/único cliente/);
});
test('un nombre parcial no se convierte en una coincidencia exacta',async t=>{
 const r=await ejecutar(t,{p:{...pedido,cliente:'Persona'}});assert.equal(r.escrituras.length,0);assert.equal(r.lecturas.length,1);
});
