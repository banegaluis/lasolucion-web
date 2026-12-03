import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {conversarTurno} from '../../supabase/functions/laso-privado/turnos-conversacion.mjs';
test('repositorio de pasos de turno autorizado e idempotente',async t=>{
 const db=new PGlite();const operador={acceso_id:'11111111-1111-4111-8111-111111111111',perfil_id:'22222222-2222-4222-8222-222222222222',version_acceso:1};const num='+5493512143961';
 try{
 for(const p of ['../concurrencia/esquema.sql','../concurrencia/autorizacion-desplegada.sql','../../supabase/propuestas/edicion-sesion.sql','../../supabase/propuestas/turno-sesion-autorizada.sql'])await db.exec(await readFile(new URL(p,import.meta.url),'utf8'));
 await db.query("insert into perfiles values($1,true,'activo','admin')",[operador.perfil_id]);
 await db.query("insert into bot_accesos values($1,$2,$3,true,ARRAY['agenda.registrar'],1)",[operador.acceso_id,operador.perfil_id,num]);
 for(const e of ['a','b','c','d','e'])await db.query("insert into bot_borradores values($1,$2,$3,1,$4,'texto','Agendame')",[e,operador.acceso_id,operador.perfil_id,num]);
 const sesion=conversarTurno({mensaje:{tipo:'texto',texto:'Agendame'},operador,ahora:new Date()}).sesion;
 const call=async(e,rev,s=sesion,n=num)=>(await db.query('select laso_edicion_privada.guardar_turno($1,1,$2,$3,$4) r',[n,e,rev,JSON.stringify(s)])).rows[0].r;
 await t.test('número ajeno y evento inexistente no crean sesión',async()=>{
 assert.equal((await call('a',0,sesion,'+5493510000000')).estado,'denegado');assert.equal((await call('ausente',0)).estado,'evento_invalido');assert.equal((await db.query('select * from laso_edicion_privada.sesiones')).rows.length,0);
 });
 await t.test('reintento exacto conserva revisión; otro contenido no reutiliza evento',async()=>{
 assert.deepEqual(await call('a',0),{estado:'guardada',revision:1});assert.deepEqual(await call('a',0),{estado:'guardada',revision:1,repetido:true});
 assert.equal((await call('a',0,{...sesion,campos:{cliente:'Otro'}})).estado,'evento_reutilizado');
 });
 await t.test('revisión vieja y renovación artificial de vencimiento se rechazan',async()=>{
 assert.equal((await call('b',0)).estado,'conflicto');
 assert.equal((await call('c',1,{...sesion,creada:sesion.creada-1})).estado,'contexto_invalido');
 });
 await t.test('revocación impide hasta recuperar resultado de evento repetido',async()=>{
 await db.exec('update bot_accesos set activo=false');assert.equal((await call('a',0)).estado,'denegado');await db.exec('update bot_accesos set activo=true');
 });
 await t.test('rollback revierte sesión e idempotencia del evento juntos',async()=>{
 await db.exec('begin');assert.equal((await call('d',1)).revision,2);await db.exec('rollback');
 assert.equal((await db.query("select * from laso_edicion_privada.eventos_turno where evento_id='d'")).rows.length,0);
 assert.equal((await call('d',1)).revision,2);
 });
 await t.test('perfil inyectado en sesión no puede persistirse',async()=>{
 assert.equal((await call('e',2,{...sesion,operador:{...operador,perfil_id:operador.acceso_id}})).estado,'sesion_invalida');
 });
 }finally{await db.close();}
});
