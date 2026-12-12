import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('ampliación del catálogo conserva accesos y rechaza permisos desconocidos',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create table bot_accesos(id integer,permisos text[],constraint bot_accesos_permisos_check check(permisos <@ ARRAY['gastos.registrar','cobros.registrar','deudas.registrar','movimientos.ver_propios','deudas.consultar','caja.consultar','agenda.consultar','agenda.registrar']::text[]));insert into bot_accesos values(1,ARRAY['caja.consultar','agenda.registrar']);`);
 const antes=(await db.query('select * from bot_accesos')).rows;
 const propuesta=readFileSync('experimental/clientes/permiso.sql','utf8');
 await db.exec(propuesta.replace('COMMIT;','ROLLBACK;'));
 await assert.rejects(db.exec("insert into bot_accesos values(2,ARRAY['clientes.consultar'])"),e=>e.code==='23514');
 await db.exec(propuesta);
 assert.deepEqual((await db.query('select * from bot_accesos')).rows,antes);
 await db.exec('begin');await db.exec("insert into bot_accesos values(2,ARRAY['clientes.consultar'])");await db.exec('rollback');
 assert.deepEqual((await db.query('select * from bot_accesos')).rows,antes);
 await assert.rejects(db.exec("insert into bot_accesos values(3,ARRAY['admin'])"),e=>e.code==='23514');
 assert.deepEqual((await db.query('select * from bot_accesos')).rows,antes);
 }finally{await db.close();}
});
