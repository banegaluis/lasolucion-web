import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararListasParaRevision } from '../../experimental/memoria/listas-revision.mjs';
import { crearRespaldo } from '../../experimental/memoria/respaldo.mjs';
const perfilId = '00000000-0000-0000-0000-000000000001';
const id = '00000000-0000-0000-0000-000000000002';
const otro = '00000000-0000-0000-0000-000000000003';
const ctx = { rol: 'admin', activo: true, perfilId };
const fila = { id, perfil_id: perfilId, nombre: 'Materiales sintéticos', clave: 'no copiar clave',
  created_at: 'no copiar fecha', updated_at: 'no inventar versión', historial: 'NO COPIAR HISTORIAL',
  items: [{texto:'Cable sintético',estado:'pendiente',audio:'NO COPIAR AUDIO'},
    {texto:'Tornillo sintético',estado:'comprado'}, {texto:'NO COPIAR OLVIDADO',estado:'quitado'}] };
test('selección explícita proyecta solo contenido vigente y conserva origen', () => {
  const filas = [structuredClone(fila), {...fila,id:otro,nombre:'No elegida'}];
  const original = structuredClone(filas);
  const r = prepararListasParaRevision(ctx, filas, [id]);
  assert.deepEqual(r, [{id,tipo:'lista',texto:JSON.stringify({nombre:fila.nombre,items:[
    {texto:'Cable sintético',estado:'pendiente'}, {texto:'Tornillo sintético',estado:'comprado'}]})}]);
  assert.deepEqual(filas, original);
  assert.deepEqual(prepararListasParaRevision(ctx, filas, []), []);
});
test('listas vacías o con todos los elementos quitados no recuperan esos textos', () => {
  for (const items of [[],[{estado:'quitado',texto:'OLVIDADO'}]]) {
    assert.deepEqual(JSON.parse(prepararListasParaRevision(ctx,[{...fila,items}],[id])[0].texto).items, []);
  }
});
test('roles, revocación y mezcla entre propietarios fallan cerrados', () => {
  for (const c of [{},{...ctx,rol:'colaborador'},{...ctx,activo:false},{...ctx,perfilId:otro}]) {
    assert.throws(()=>prepararListasParaRevision(c,[fila],[id]));
  }
  assert.throws(()=>prepararListasParaRevision(ctx,[fila,{...fila,id:otro,perfil_id:otro}],[id]),/Origen inválido/);
});
test('identificadores ausentes, duplicados o selección implícita se rechazan', () => {
  for (const ids of [undefined,[otro],[id,id],[''],['no-uuid']]) assert.throws(()=>prepararListasParaRevision(ctx,[fila],ids));
  assert.throws(()=>prepararListasParaRevision(ctx,[fila,fila],[id]),/Origen inválido/);
});
test('estados desconocidos y contenido fuera de límites se rechazan sin truncar', () => {
  for (const cambio of [{items:null},{items:[null]},{items:[{texto:'X',estado:'borrado'}]},
    {items:[{texto:'',estado:'pendiente'}]},{nombre:''},{nombre:'x'.repeat(121)},
    {items:[{texto:'x'.repeat(241),estado:'pendiente'}]},
    {items:Array.from({length:150},()=>({texto:'x'.repeat(240),estado:'pendiente'}))}]) {
    assert.throws(()=>prepararListasParaRevision(ctx,[{...fila,...cambio}],[id]));
  }
});
test('la vista previa no inventa vigencia ni versión para habilitar un respaldo', async () => {
  const revision = prepararListasParaRevision(ctx,[fila],[id]);
  assert.deepEqual(Object.keys(revision[0]),['id','tipo','texto']);
  await assert.rejects(crearRespaldo(ctx,revision,'contraseña-sintetica-larga'),/Registro no exportable/);
});
