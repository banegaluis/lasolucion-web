import test from 'node:test';
import assert from 'node:assert/strict';
import {tipoCliente,gestionarCliente} from '../supabase/releases/consulta-carpeta/clientes-alta.mjs';
import {pedidoListado} from '../supabase/releases/consulta-carpeta/clientes-listado.mjs';
test('variantes de lectura pasan exclusivamente por el listado con permiso específico',()=>{
 for(const s of ['Consultar clientes','Mostrame los clientes','Ver clientes','Revisar clientes','Listar clientes','Laso, consultame los clientes página 2']) {
  assert.equal(tipoCliente(s),null);assert.ok(pedidoListado(s),s);
 }
});
test('citas, negaciones y órdenes mixtas no solicitan listado',()=>{
 for(const s of ['No consultar clientes','No quiero ver clientes','Dijo "ver clientes"','Consultar clientes y crear un turno','Mostrame los clientes y anotá un pago']) {
  assert.equal(pedidoListado(s),null);assert.notEqual(tipoCliente(s)?.tipo,'listar');
 }
});
test('invocación antigua directa no accede a Supabase ni devuelve nombres',async()=>{
 const original=globalThis.fetch;let llamadas=0;
 globalThis.fetch=async()=>{llamadas++;throw Error('No permitido');};
 try {
  const r=await gestionarCliente({}, {},{tipo:'listar'},'Consultar clientes',async()=>{llamadas++;throw Error('No permitido');});
  assert.equal(llamadas,0);assert.match(r,/Listado de clientes/);
 }finally{globalThis.fetch=original;}
});
