import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {contactoDesdeTexto,borradorContacto,normalizarTelefono} from '../../experimental/contactos/alta-contacto.mjs';
test('confirmación de contacto sin domicilio en PostgreSQL aislado',async t=>{
 const db=new PGlite();
 const a='00000000-0000-0000-0000-000000000001',p='00000000-0000-0000-0000-000000000002';
 try{
 await db.exec(await readFile(new URL('../concurrencia/contactos-esquema.sql',import.meta.url),'utf8'));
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
 await t.test('service_role usa bloqueo por columna y exige lectura explícita del teléfono alternativo',async()=>{
  await preparar();
  await db.exec(`grant select on acceso,bot_accesos,perfiles,bot_borradores,laso_altas_pendientes to service_role;
   grant update(updated_at) on bot_accesos to service_role;grant update on perfiles to service_role;
   grant update(cliente_id) on laso_altas_pendientes to service_role;
   grant select(id,nombre_completo,telefono_principal,activo) on clientes to service_role;
   grant insert(nombre,apellido,telefono_principal,created_by) on clientes to service_role;`);
  await db.exec('set role service_role');
  try{await assert.rejects(confirmar(),e=>e.code==='42501'&&/clientes/.test(e.message));}
  finally{await db.exec('reset role');}
  assert.equal((await contar()).clientes,0);
  // Solo en fixture aislado: demostrar el permiso mínimo pendiente, sin modificar producción.
  await db.exec('grant select(telefono_alternativo) on clientes to service_role;set role service_role');
  try{
   const r=await confirmar();assert.equal(r.estado,'registrado');assert.deepEqual(await confirmar(),r);
   await assert.rejects(db.exec("update bot_accesos set numero='no autorizado'"),e=>e.code==='42501');
  }finally{await db.exec('reset role');}
  assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
 });
 await t.test('autorización cambiada entre primera y segunda evaluación no escribe',async()=>{
  await preparar();await db.exec('begin');
  try{
   await db.exec(`create sequence llamadas_autorizacion;
    create or replace function bot_autorizar(text,text,integer) returns table(acceso_id uuid,perfil_id uuid,version int) language sql as $$select '${a}'::uuid,'${p}'::uuid,1 where nextval('public.llamadas_autorizacion')=1$$;`);
   assert.equal((await confirmar()).estado,'denegado');assert.equal((await contar()).clientes,0);
   assert.equal(Number((await db.query('select last_value from llamadas_autorizacion')).rows[0].last_value),2);
  }finally{await db.exec('rollback');}
 });
 await t.test('confirmación futura, vencida, nula o infinita no guarda clientes',async()=>{
  for(const fecha of ["clock_timestamp()+interval '2 minutes'","clock_timestamp()-interval '31 minutes'","NULL","'infinity'::timestamptz","'-infinity'::timestamptz"]){
   await preparar();await db.exec('update bot_borradores set recibido_en='+fecha);
   assert.equal((await confirmar()).estado,'confirmacion_invalida');assert.equal((await contar()).clientes,0);
  }
 });
 await t.test('borrador nulo, infinito o vencido durante la transacción no guarda',async()=>{
  for(const fecha of ['NULL',"'infinity'::timestamptz","'-infinity'::timestamptz"]){
   await preparar();await db.exec('update laso_altas_pendientes set creado='+fecha);
   assert.equal((await confirmar()).estado,'vencido');assert.equal((await contar()).clientes,0);
  }
  await preparar();await db.exec('begin');
  try{
   await db.exec("update laso_altas_pendientes set creado=now()-interval '30 minutes'+interval '10 milliseconds';select pg_sleep(0.1)");
   assert.equal((await confirmar()).estado,'vencido');assert.equal((await contar()).clientes,0);
  }finally{await db.exec('rollback');}
 });
 await t.test('confirmación vencida durante revalidación no escribe',async()=>{
  await preparar();await db.exec('begin');
  try{
   await db.exec(`create sequence llamadas_espera;
    create or replace function bot_autorizar(text,text,integer) returns table(acceso_id uuid,perfil_id uuid,version int) language plpgsql as $$begin
     if nextval('public.llamadas_espera')=2 then perform pg_sleep(1.1); end if;
     return query select '${a}'::uuid,'${p}'::uuid,1;
    end $$;
    update bot_borradores set recibido_en=clock_timestamp()-interval '30 minutes'+interval '1 second';
    update laso_altas_pendientes set creado=clock_timestamp()-interval '30 minutes'+interval '500 milliseconds';`);
   assert.equal((await confirmar()).estado,'confirmacion_invalida');assert.equal((await contar()).clientes,0);
  }finally{await db.exec('rollback');}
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
 await t.test('restaurar RPC anterior conserva alta consumida y borrador pendiente; reinstalar no duplica',async()=>{
  await preparar();
  const confirmado=await confirmar();
  const snapshot=async()=>(await db.query('select * from laso_altas_pendientes order by id')).rows;
  const consumido=await snapshot();
  const anterior=await readFile(new URL('../../supabase/propuestas/cliente-confirmacion-exacta.sql',import.meta.url),'utf8');
  const candidata=await readFile(new URL('../../experimental/contactos/confirmar-cliente-sin-domicilio.sql',import.meta.url),'utf8');
  await db.exec(anterior);
  assert.deepEqual(await snapshot(),consumido);
  assert.deepEqual(await confirmar(),confirmado);
  assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
  await preparar();
  const pendiente=await snapshot();
  assert.equal((await confirmar()).estado,'incompleto');
  assert.deepEqual(await snapshot(),pendiente);
  for(const texto of ['si','confirmo','CONFIRMAR ALTA 00000000']){
   await db.query('update bot_borradores set texto=$1',[texto]);
   assert.equal((await confirmar()).estado,'confirmacion_invalida');
  }
  assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
  const permisos=(await db.query("select prosecdef,has_function_privilege('anon',oid,'EXECUTE') anon,has_function_privilege('authenticated',oid,'EXECUTE') auth,has_function_privilege('service_role',oid,'EXECUTE') servicio from pg_proc where oid='public.laso_confirmar_cliente(text,integer,text)'::regprocedure")).rows[0];
  assert.deepEqual(permisos,{prosecdef:false,anon:false,auth:false,servicio:true});
  await db.exec(candidata);
  assert.deepEqual(await snapshot(),pendiente);
  await db.exec("update bot_borradores set texto='CONFIRMAR ALTA abcdef12'");
  const recuperado=await confirmar();
  assert.equal(recuperado.estado,'registrado');
  assert.deepEqual(await confirmar(),recuperado);
  assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
 });
 }finally{await db.close();}
});
