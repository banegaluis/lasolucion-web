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

test('aborta sin reemplazar restricciones cambiadas, ausentes o no validadas',async()=>{
 for(const variante of ['adicional','ausente','no_validada','logica_distinta']){
  const db=new PGlite();
  try{
   await db.exec(`create table bot_accesos(id integer, permisos text[]);insert into bot_accesos values(1,ARRAY['agenda.consultar']);`);
   const conocidos="ARRAY['gastos.registrar','cobros.registrar','deudas.registrar','movimientos.ver_propios','deudas.consultar','caja.consultar','agenda.consultar','agenda.registrar']::text[]";
   if(variante!=='ausente')await db.exec(`alter table bot_accesos add constraint bot_accesos_permisos_check check (${variante==='logica_distinta'?'true':`permisos <@ (${conocidos}${variante==='adicional'?" || ARRAY['otro.consultar']::text[]":''})`}) ${variante==='no_validada'?'not valid':''}`);
   const consulta="select pg_get_constraintdef(oid) as definicion,convalidated from pg_constraint where conrelid='bot_accesos'::regclass";
   const antes=(await db.query(consulta)).rows;
   await assert.rejects(db.exec(readFileSync('experimental/clientes/permiso.sql','utf8')),e=>e.code==='55000');
   await db.exec('rollback');
   assert.deepEqual((await db.query(consulta)).rows,antes,variante);
   assert.deepEqual((await db.query('select * from bot_accesos')).rows,[{id:1,permisos:['agenda.consultar']}]);
  }finally{await db.close();}
 }
});
