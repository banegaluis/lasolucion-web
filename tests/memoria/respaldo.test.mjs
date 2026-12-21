import test from 'node:test';
import assert from 'node:assert/strict';
import { crearRespaldo, abrirRespaldo, prepararRestauracion } from '../../experimental/memoria/respaldo.mjs';
const ctx = { rol: 'admin', activo: true, perfilId: 'sintetico-a' };
const pass = 'contraseña-sintetica-larga';
const rows = ['lista', 'alias', 'preferencia'].map((tipo, i) => ({ id: String(i), tipo, texto: `Ejemplo sintético ${i}`, version: 1, elegido: true, vigente: true }));
test('cifra, descarga como Blob y recupera selectivamente sin modificar origen', async () => {
 const blob = await crearRespaldo(ctx, rows, pass);
 assert.ok(!(await blob.text()).includes('Ejemplo'));
 const data = await abrirRespaldo(ctx, blob, pass);
 assert.deepEqual(data, rows);
 assert.deepEqual(prepararRestauracion(ctx, data, rows, [JSON.stringify(rows[1])]), [rows[1]]);
 assert.equal(rows.length, 3);
});
test('contraseña incorrecta, alteración y propietario distinto rechazados', async () => {
 const blob = await crearRespaldo(ctx, rows, pass);
 await assert.rejects(abrirRespaldo(ctx, blob, 'contraseña-incorrecta'));
 const f = JSON.parse(await blob.text()); f.datos = (f.datos[0] === '0' ? '1' : '0') + f.datos.slice(1);
 await assert.rejects(abrirRespaldo(ctx, new Blob([JSON.stringify(f)]), pass));
 await assert.rejects(abrirRespaldo({ ...ctx, perfilId: 'otro' }, blob, pass));
});
test('roles, bajas y permisos ausentes fallan cerrados', async () => {
 for (const bad of [{}, { ...ctx, rol: 'colaborador' }, { ...ctx, activo: false }]) {
  await assert.rejects(crearRespaldo(bad, rows, pass));
  await assert.rejects(abrirRespaldo(bad, new Blob(), pass));
  assert.throws(() => prepararRestauracion(bad, rows, rows, []));
 }
});
test('copias viejas no reviven olvidados, ausentes ni revisiones anteriores', () => {
 const reviewed = rows.map(r => JSON.stringify(r));
 assert.deepEqual(prepararRestauracion(ctx, rows, [{ ...rows[0], vigente: false }, { ...rows[1], version: 2 }], reviewed), []);
 assert.deepEqual(prepararRestauracion(ctx, rows, rows, []), []);
 assert.throws(() => prepararRestauracion(ctx, rows, null, reviewed));
});
test('excluye campos extra y rechaza tipos no permitidos, borrados y duplicados', async () => {
 const blob = await crearRespaldo(ctx, [{ ...rows[0], audio: 'NO EXPORTAR', historial: 'NO EXPORTAR', credencial: 'NO EXPORTAR' }], pass);
 assert.deepEqual(await abrirRespaldo(ctx, blob, pass), [rows[0]]);
 for (const r of [{ ...rows[0], tipo: 'caja' }, { ...rows[0], vigente: false }, { ...rows[0], elegido: false }]) await assert.rejects(crearRespaldo(ctx, [r], pass));
 await assert.rejects(crearRespaldo(ctx, [rows[0], rows[0]], pass));
});
test('restauración exige elección vigente y el mismo tipo de registro', () => {
 const reviewed = [JSON.stringify(rows[0])];
 for (const actual of [{ ...rows[0], elegido: false }, { ...rows[0], elegido: undefined }, { ...rows[0], tipo: 'preferencia' }]) {
  assert.deepEqual(prepararRestauracion(ctx, [rows[0]], [actual], reviewed), []);
 }
});
test('manifiesto ambiguo o malformado no permite restaurar', () => {
 const reviewed = [JSON.stringify(rows[0])];
 for (const manifest of [[{ ...rows[0], vigente: false }, rows[0]], [rows[0], { ...rows[0], vigente: false }], [null], [{ ...rows[0], version: '1' }]]) {
  assert.throws(() => prepararRestauracion(ctx, [rows[0]], manifest, reviewed), /Manifiesto inválido/);
 }
});
test('la revisión queda vinculada al contenido exacto y no altera las entradas', () => {
 const recuperados = structuredClone(rows);
 const manifiesto = structuredClone(rows);
 const revisados = [JSON.stringify(rows[0])];
 const originales = structuredClone({recuperados, manifiesto, revisados});
 for (const cambio of [{texto: 'Texto sintético corregido'}, {version: 2}, {tipo: 'alias'}]) {
  const cambiado = {...recuperados[0], ...cambio};
  assert.deepEqual(prepararRestauracion(ctx, [cambiado], [cambiado], revisados), []);
 }
 assert.deepEqual(prepararRestauracion(ctx, recuperados, manifiesto, revisados), [rows[0]]);
 assert.deepEqual({recuperados, manifiesto, revisados}, originales);
});
