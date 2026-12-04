import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('sesiones privadas conservan aislamiento incluso con grants accidentales',async t=>{
 const db=new PGlite();
 try{
 for(const file of ['edicion-sesion.sql','edicion-sesion-autorizada.sql'])await db.exec(await readFile(new URL('../../supabase/propuestas/'+file,import.meta.url),'utf8'));
 await db.exec(`create role visitante; create role usuario;
 insert into laso_edicion_privada.sesiones values('11111111-1111-4111-8111-111111111111',1,1,'{"dato":"sintetico"}');
 insert into laso_edicion_privada.eventos values('sintetico','{}','{}');`);
 await t.test('sin grants los roles no acceden al esquema',async()=>{
 for(const rol of ['visitante','usuario']){
 await db.exec('set role '+rol);
 await assert.rejects(db.query('select * from laso_edicion_privada.sesiones'),e=>e.code==='42501');
 await db.exec('reset role');
 }
 });
 await db.exec('grant usage on schema laso_edicion_privada to visitante,usuario; grant select,insert,update,delete on all tables in schema laso_edicion_privada to visitante,usuario');
 await t.test('RLS oculta filas y bloquea cambios con permisos de tabla',async()=>{
 for(const rol of ['visitante','usuario']){
 await db.exec('set role '+rol);
 for(const tabla of ['sesiones','eventos']){
 assert.equal((await db.query('select * from laso_edicion_privada.'+tabla)).rows.length,0);
 assert.equal((await db.query('delete from laso_edicion_privada.'+tabla+' returning *')).rows.length,0);
 }
 await assert.rejects(db.exec(`insert into laso_edicion_privada.eventos values('ajeno','{}','{}')`),e=>e.code==='42501');
 assert.equal((await db.query('update laso_edicion_privada.sesiones set sesion=null returning *')).rows.length,0);
 await db.exec('reset role');
 }
 assert.equal((await db.query('select * from laso_edicion_privada.sesiones')).rows.length,1);
 });
 await t.test('RPC invoker tampoco evade RLS si recibe EXECUTE accidental',async()=>{
 await db.exec('grant execute on function laso_edicion_privada.reemplazar(uuid,integer,bigint,jsonb) to usuario; set role usuario');
 const r=await db.query(`select laso_edicion_privada.reemplazar('11111111-1111-4111-8111-111111111111',1,1,null) as revision`);
 assert.equal(r.rows[0].revision,null);
 await assert.rejects(db.query(`select laso_edicion_privada.reemplazar('22222222-2222-4222-8222-222222222222',1,0,'{}')`),e=>e.code==='42501');
 await db.exec('reset role');
 assert.equal((await db.query('select revision from laso_edicion_privada.sesiones')).rows[0].revision,1);
 });
 }finally{await db.close();}
});
