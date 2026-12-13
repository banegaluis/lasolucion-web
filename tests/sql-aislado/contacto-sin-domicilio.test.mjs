import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {contactoDesdeTexto,borradorContacto,normalizarTelefono} from '../../experimental/contactos/alta-contacto.mjs';
test('confirmación de contacto sin domicilio en PostgreSQL aislado',async t=>{
 const db=new PGlite();
 const a='00000000-0000-0000-0000-000000000001',p='00000000-0000-0000-0000-000000000002';
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create table acceso(activo boolean);insert into acceso values(true);
 create function bot_autorizar(text,text,integer) returns table(acceso_id uuid,perfil_id uuid,version int) language sql as $$select '${a}'::uuid,'${p}'::uuid,1 where $1='+5493512143961' and $2='agenda.registrar' and $3=1 and (select activo from public.acceso)$$;
 create table clientes(id uuid default gen_random_uuid() primary key,nombre text,apellido text,telefono_principal text,telefono_alternativo text,created_by uuid,activo boolean default true,nombre_completo text generated always as(nombre||' '||apellido) stored);
 create table direcciones_clientes(cliente_id uuid references clientes,alias text,calle text check(calle<>'FORZAR_FALLO'),numero text,ciudad text,provincia text,es_principal boolean);
 create table ordenes(id uuid);
 create table bot_borradores(evento_id text,acceso_id uuid,perfil_id uuid,version_acceso int,numero text,tipo text,texto text,recibido_en timestamptz default now());
 create table laso_altas_pendientes(id uuid default gen_random_uuid() primary key,codigo text,acceso_id uuid,perfil_id uuid,version_acceso int,creado timestamptz default now(),datos jsonb,cliente_id uuid,orden_id uuid);
 `);
 await db.exec(await readFile(new URL('../../experimental/contactos/confirmar-cliente-sin-domicilio.sql',import.meta.url),'utf8'));
 const datos=borradorContacto(contactoDesdeTexto('Laso, cargame a Rita Prueba, teléfono 351 000 0123'));
 async function preparar(d=datos){
  await db.exec('truncate direcciones_clientes,clientes,ordenes,bot_borradores,laso_altas_pendientes;update acceso set activo=true');
  await db.query('insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,creado,datos) values($1,$2,$3,1,now()-interval \'1 minute\',$4)',['abcdef12',a,p,d]);
  await db.query('insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values($1,$2,$3,1,$4,$5,$6)',['e',a,p,'+5493512143961','texto','CONFIRMAR ALTA abcdef12']);
 }
 const confirmar=async()=>(await db.query("select laso_confirmar_cliente('+5493512143961',1,'e') r")).rows[0].r;
 const contar=async()=>(await db.query('select (select count(*)::int from clientes) clientes,(select count(*)::int from direcciones_clientes) direcciones,(select count(*)::int from ordenes) ordenes')).rows[0];
 await t.test('ningún cliente antes de confirmar; alta sin domicilio ni orden e idempotente',async()=>{
  await preparar();assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
  const r=await confirmar();assert.equal(r.estado,'registrado');assert.deepEqual(await confirmar(),r);assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
 });
 await t.test('confirmación futura, vencida, nula o infinita no guarda clientes',async()=>{
  for(const fecha of ["clock_timestamp()+interval '2 minutes'","clock_timestamp()-interval '31 minutes'","NULL","'infinity'::timestamptz","'-infinity'::timestamptz"]){
   await preparar();await db.exec('update bot_borradores set recibido_en='+fecha);
   assert.equal((await confirmar()).estado,'confirmacion_invalida');assert.equal((await contar()).clientes,0);
  }
 });
 await t.test('código anterior, audio, cancelación y permiso revocado no guardan',async()=>{
  for(const cambio of ["update bot_borradores set texto='CONFIRMAR ALTA 00000000'","update bot_borradores set tipo='audio'","update laso_altas_pendientes set datos=datos||'{\"cancelado\":true}'","update acceso set activo=false"]){
   await preparar();await db.exec(cambio);assert.notEqual((await confirmar()).estado,'registrado');assert.equal((await contar()).clientes,0);
  }
 });
 await t.test('corrección conserva campos, invalida resumen anterior y guarda solo número vigente',async()=>{
  await preparar();await db.query('insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,creado,datos) values($1,$2,$3,1,now()-interval \'30 seconds\',$4)',['12345678',a,p,{...datos,telefono:'3510000124'}]);
  assert.equal((await confirmar()).estado,'confirmacion_invalida');assert.equal((await contar()).clientes,0);
  await db.exec("update bot_borradores set texto='CONFIRMAR ALTA 12345678'");assert.equal((await confirmar()).estado,'registrado');
  assert.deepEqual((await db.query('select nombre,apellido,telefono_principal from clientes')).rows[0],{nombre:'Rita',apellido:'Prueba',telefono_principal:'3510000124'});
 });
 await t.test('duplicados principales y alternativos, incluso inactivos, no se sobrescriben',async()=>{
  for(const campo of ['telefono_principal','telefono_alternativo']){
   await preparar();await db.exec(`insert into clientes(nombre,apellido,${campo},activo) values('Otra','Prueba','+54 9 3510000123',false)`);
   assert.equal((await confirmar()).estado,'cliente_existente');assert.equal((await contar()).clientes,1);
  }
 });
 await t.test('SQL y receptor coinciden al normalizar teléfonos sin inferencias',async()=>{
  const casos=['+3510000123','+03510000123','+5491234567','3510000123','03510000123','54 351 000 0123','+54 9 351 000 0123','+1 3510000123','3510000123 ext 4','3510000123/3510000124','15 000 0123','',null,'0'.repeat(41)];
  for(let i=0;i<30;i++){const n=String(3510000100+i);casos.push(n,'0'+n,'54'+n,'549'+n,'1'+n);}
  for(const valor of casos){const r=(await db.query('select laso_telefono_contacto($1) n',[valor])).rows[0].n;assert.equal(r,normalizarTelefono(valor),String(valor));}
 });
 await t.test('número extranjero con mismo sufijo no se confunde con un duplicado argentino',async()=>{
  await preparar();await db.exec("insert into clientes(nombre,apellido,telefono_principal) values('Otra','Persona','+1 3510000123')");
  assert.equal((await confirmar()).estado,'registrado');assert.equal((await contar()).clientes,2);
 });
 await t.test('entrada ambigua o extranjera se rechaza sin escrituras',async()=>{
  for(const telefono of ['+1 3510000123','3510000123 ext 4','3510000123/3510000124']){
   await preparar({...datos,telefono});assert.equal((await confirmar()).estado,'incompleto');assert.equal((await contar()).clientes,0);
  }
 });
 await t.test('flag ausente sigue exigiendo domicilio; domicilio parcial no se ignora',async()=>{
  const {domicilio_pendiente,...sinFlag}=datos;
  for(const d of [sinFlag,{...datos,calle:'Parcial'}]){await preparar(d);assert.equal((await confirmar()).estado,'incompleto');assert.equal((await contar()).clientes,0);}
 });
 await t.test('alta anterior con domicilio conserva atomicidad y rollback ante fallo',async()=>{
  const d={...datos,domicilio_pendiente:false,calle:'FORZAR_FALLO',numero:'123',ciudad:'Córdoba',provincia:'Córdoba'};
  await preparar(d);await assert.rejects(confirmar());assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
  await preparar({...d,calle:'Prueba'});assert.equal((await confirmar()).estado,'registrado');assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:0});
 });
 await t.test('rollback explícito deja cero clientes tras alta válida',async()=>{
  await preparar();await db.exec('begin');assert.equal((await confirmar()).estado,'registrado');await db.exec('rollback');assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
 });
 await t.test('roles públicos no pueden ejecutar confirmación',async()=>{
  const r=(await db.query("select has_function_privilege('anon','laso_confirmar_cliente(text,integer,text)','EXECUTE') anon,has_function_privilege('authenticated','laso_confirmar_cliente(text,integer,text)','EXECUTE') auth")).rows[0];assert.deepEqual(r,{anon:false,auth:false});
 });
 }finally{await db.close();}
});
