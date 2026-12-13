import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {interpretarDomicilioNuevo,resumenDomicilioNuevo} from '../../experimental/contactos/domicilio-turno.mjs';
test('domicilio explícito sin localidad inferida',()=>{
 const d=interpretarDomicilioNuevo('Calle Prueba 123, Córdoba, Córdoba');assert.deepEqual(d,{calle:'Calle Prueba',numero:'123',ciudad:'Córdoba',provincia:'Córdoba'});
 assert.equal(resumenDomicilioNuevo(d),'Calle Prueba 123, Córdoba, Córdoba');
 for(const t of ['Prueba 123','Prueba 123, Córdoba','No agendame Prueba 123, Córdoba, Córdoba','Prueba 123; confirmar, Córdoba, Córdoba','Prueba sin número, Córdoba, Córdoba'])assert.equal(interpretarDomicilioNuevo(t),null);
});
test('domicilio y orden se confirman juntos en SQL aislado',async t=>{
 const db=new PGlite();const a='00000000-0000-0000-0000-000000000001',p='00000000-0000-0000-0000-000000000002',cid='00000000-0000-0000-0000-000000000003';
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema laso_agenda_privada;create table laso_agenda_privada.sesiones(acceso_id uuid primary key,version integer,revision bigint,sesion jsonb);
 create table acceso(activo boolean);insert into acceso values(true);
 create function bot_autorizar(text,text,integer) returns table(acceso_id uuid,perfil_id uuid,version int) language sql as $$select '${a}'::uuid,'${p}'::uuid,1 where $1='+5493512143961' and $2='agenda.registrar' and $3=1 and (select activo from public.acceso)$$;
 create table clientes(id uuid primary key,nombre_completo text,activo boolean default true);
 create table direcciones_clientes(id uuid primary key default gen_random_uuid(),cliente_id uuid references clientes,alias text,calle text,numero text,ciudad text,provincia text,es_principal boolean,activo boolean default true,direccion_completa text generated always as(calle||' '||numero||', '||ciudad||', '||provincia) stored);
 create table ordenes(id uuid primary key default gen_random_uuid(),numero_orden bigint generated always as identity,cliente_id uuid,direccion_cliente_id uuid,titulo text check(titulo<>'FORZAR_FALLO'),fecha_programada date,hora_inicio time,hora_fin time,estado text,created_by uuid,direccion_snapshot jsonb);
 create table bot_borradores(evento_id text,acceso_id uuid,perfil_id uuid,version_acceso int,numero text,tipo text,texto text,recibido_en timestamptz default now());`);
 await db.exec(await readFile(new URL('../../experimental/contactos/turno-domicilio-atomico.sql',import.meta.url),'utf8'));
 async function preparar(){
  await db.exec('truncate laso_contactos_privado.turnos_domicilio,bot_borradores,ordenes,direcciones_clientes,clientes cascade;update acceso set activo=true');
  await db.exec('truncate laso_agenda_privada.sesiones');
  await db.query("insert into laso_agenda_privada.sesiones values($1,1,0,jsonb_build_object('creada',extract(epoch from clock_timestamp())*1000))",[a]);
  await db.query('insert into clientes values($1,$2,true)',[cid,'Rita Prueba']);
  await db.query("insert into laso_contactos_privado.turnos_domicilio(codigo,acceso_id,perfil_id,version,cliente_id,cliente_nombre,domicilio,titulo,fecha,inicio,fin,creado) values('abcdef12',$1,$2,1,$3,'Rita Prueba',$4,'Revisar equipo',current_date+2,'10:00','11:00',now()-interval '1 minute')",[a,p,cid,interpretarDomicilioNuevo('Calle Prueba 123, Córdoba, Córdoba')]);
  await db.query("insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values('evento',$1,$2,1,'+5493512143961','texto','CONFIRMAR abcdef12')",[a,p]);
 }
 const confirmar=async()=>(await db.query("select laso_confirmar_turno_domicilio('abcdef12','+5493512143961',1,'evento') r")).rows[0].r;
 const contar=async()=>(await db.query('select (select count(*)::int from direcciones_clientes) direcciones,(select count(*)::int from ordenes) ordenes')).rows[0];
 await t.test('cero escrituras previas, confirmación vinculada al ID y reintento idempotente',async()=>{
  await preparar();assert.deepEqual(await contar(),{direcciones:0,ordenes:0});const r=await confirmar();assert.equal(r.estado,'registrado');assert.deepEqual(await confirmar(),r);assert.deepEqual(await contar(),{direcciones:1,ordenes:1});
  const fila=(await db.query('select o.cliente_id,o.direccion_cliente_id=d.id vinculada,o.direccion_snapshot from ordenes o join direcciones_clientes d on d.id=o.direccion_cliente_id')).rows[0];assert.equal(fila.cliente_id,cid);assert.equal(fila.vinculada,true);assert.match(fila.direccion_snapshot.direccion_completa,/Calle Prueba 123/);
 });
 await t.test('si falla la orden se revierte la dirección y se conserva la propuesta',async()=>{
  await preparar();await db.exec("update laso_contactos_privado.turnos_domicilio set titulo='FORZAR_FALLO'");await assert.rejects(confirmar());assert.deepEqual(await contar(),{direcciones:0,ordenes:0});
  assert.equal((await db.query('select orden_id from laso_contactos_privado.turnos_domicilio')).rows[0].orden_id,null);
 });
 await t.test('solapamiento no guarda dirección ni consume propuesta',async()=>{
  await preparar();await db.exec("insert into ordenes(titulo,fecha_programada,hora_inicio,hora_fin,estado) values('Existente',current_date+2,'10:30','11:30','pendiente')");assert.equal((await confirmar()).estado,'ocupado');assert.deepEqual(await contar(),{direcciones:0,ordenes:1});assert.equal((await db.query('select vigente from laso_contactos_privado.turnos_domicilio')).rows[0].vigente,true);
 });
 await t.test('audio, código anterior, cancelación, revocación e identidad cambiada no escriben',async()=>{
  for(const q of ["update bot_borradores set tipo='audio'","update bot_borradores set texto='CONFIRMAR 00000000'","update laso_contactos_privado.turnos_domicilio set vigente=false","update acceso set activo=false","update clientes set nombre_completo='Otra Persona'","update clientes set activo=false","update laso_agenda_privada.sesiones set revision=1","update laso_agenda_privada.sesiones set sesion=null","update laso_contactos_privado.turnos_domicilio set creado=now()+interval '1 minute'","update laso_contactos_privado.turnos_domicilio set creado=now()-interval '16 minutes'"]){await preparar();await db.exec(q);assert.notEqual((await confirmar()).estado,'registrado');assert.deepEqual(await contar(),{direcciones:0,ordenes:0});}
 });
 await t.test('dirección agregada mientras se preparaba exige nuevo resumen',async()=>{
  await preparar();await db.query("insert into direcciones_clientes(cliente_id,calle,numero) values($1,'Otra','456')",[cid]);assert.equal((await confirmar()).estado,'domicilio_cambiado');assert.deepEqual(await contar(),{direcciones:1,ordenes:0});
 });
 await t.test('domicilio incompleto no inventa localidad',async()=>{
  await preparar();await db.exec("update laso_contactos_privado.turnos_domicilio set domicilio=domicilio-'ciudad'");assert.equal((await confirmar()).estado,'incompleto');assert.deepEqual(await contar(),{direcciones:0,ordenes:0});
 });
 await t.test('rollback explícito revierte ambas escrituras y consumo',async()=>{
  await preparar();await db.exec('begin');assert.equal((await confirmar()).estado,'registrado');await db.exec('rollback');assert.deepEqual(await contar(),{direcciones:0,ordenes:0});assert.equal((await db.query('select orden_id from laso_contactos_privado.turnos_domicilio')).rows[0].orden_id,null);
 });
 await t.test('anon y authenticated no leen propuestas ni ejecutan escritura',async()=>{
  for(const rol of ['anon','authenticated']){await db.exec('set role '+rol);await assert.rejects(db.query('select * from laso_contactos_privado.turnos_domicilio'));await assert.rejects(confirmar());await db.exec('reset role');}
 });
 }finally{await db.close();}
});
