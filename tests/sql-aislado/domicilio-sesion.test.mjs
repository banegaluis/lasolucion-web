import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('propuesta de domicilio vinculada a revisión de agenda existente',async t=>{
 const db=new PGlite();const a='11111111-1111-4111-8111-111111111111',p='22222222-2222-4222-8222-222222222222',cid='33333333-3333-4333-8333-333333333333';
 try{
 for(const f of ['../concurrencia/esquema.sql','../concurrencia/autorizacion-desplegada.sql','turno-desplegado.sql'])await db.exec(await readFile(new URL(f,import.meta.url),'utf8'));
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 alter table clientes add nombre_completo text;
 alter table bot_borradores add recibido_en timestamptz default clock_timestamp();
 alter table direcciones_clientes add alias text,add calle text,add numero text,add ciudad text,add provincia text,add es_principal boolean;
 alter table laso_turnos_confirmacion add evento_id text;`);
 for(const f of ['../../supabase/propuestas/agenda-conversacional.sql','../../supabase/propuestas/agenda-inicio-atomico.sql','../../experimental/contactos/turno-domicilio-atomico.sql','../../experimental/contactos/preparar-domicilio-sesion.sql'])await db.exec(await readFile(new URL(f,import.meta.url),'utf8'));
 await db.query("insert into perfiles values($1,true,'activo','admin')",[p]);
 await db.query("insert into bot_accesos values($1,$2,'+5493512143961',true,ARRAY['agenda.registrar'],1)",[a,p]);
 await db.query("insert into clientes(id,nombre_completo) values($1,'Rita Prueba')",[cid]);
 const fecha=(await db.query("select (current_date+2)::text dia")).rows[0].dia;
 let sesion,propuesta;
 async function evento(id,texto='Agendame',tipo='texto'){
  await db.query("insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values($1,$2,$3,1,'+5493512143961',$4,$5)",[id,a,p,tipo,texto]);
 }
 async function reset(){
  await db.exec('truncate laso_contactos_privado.turnos_domicilio,laso_agenda_privada.sesiones,laso_agenda_privada.eventos,laso_agenda_privada.inicios,laso_agenda_privada.codigos,bot_borradores,ordenes,direcciones_clientes,laso_turnos_confirmacion');
  sesion={operador:{acceso_id:a,perfil_id:p,version_acceso:1},creada:Date.now()-1000,campos:{cliente:'Rita Prueba',direccion:'Calle Prueba 123, Córdoba, Córdoba',trabajo:'Revisar equipo',fecha,inicio:'10:00',fin:'11:00'}};
  propuesta={codigo:'abcdef12',cliente_id:cid,cliente_nombre:'Rita Prueba',domicilio_nuevo:{calle:'Calle Prueba',numero:'123',ciudad:'Córdoba',provincia:'Córdoba'},titulo:'Revisar equipo',fecha,inicio:'10:00',fin:'11:00'};
  await evento('e');
 }
 const preparar=async(rev=0,e='e',s=sesion,q=propuesta)=>(await db.query("select laso_preparar_turno_domicilio('+5493512143961',1,$1,$2,$3,$4) r",[e,rev,s,q])).rows[0].r;
 const confirmar=async(code='abcdef12')=>(await db.query("select laso_confirmar_turno_domicilio($1,'+5493512143961',1,'confirmacion') r",[code])).rows[0].r;
 const contar=async()=>(await db.query('select (select count(*)::int from direcciones_clientes) direcciones,(select count(*)::int from ordenes) ordenes')).rows[0];
 await t.test('sin UPDATE ni siquiera por columna, el bloqueo deniega y no escribe',async()=>{
  await reset();
  await db.exec('grant select on all tables in schema public to service_role;grant update on public.perfiles to service_role');
  assert.equal((await db.query("select has_table_privilege('service_role','public.bot_accesos','UPDATE') permiso")).rows[0].permiso,false);
  await db.exec('set role service_role');
  try{await assert.rejects(preparar(),e=>e.code==='42501'&&/bot_accesos/.test(e.message));}
  finally{await db.exec('reset role');}
  assert.deepEqual(await contar(),{direcciones:0,ordenes:0});
  assert.equal((await db.query('select count(*)::int n from laso_contactos_privado.turnos_domicilio')).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from laso_agenda_privada.sesiones')).rows[0].n,0);
 });
 await t.test('UPDATE solo de updated_at permite bloquear sin poder modificar autorizaciones',async()=>{
  await reset();
  await db.exec('alter table bot_accesos add updated_at timestamptz;alter table clientes add updated_at timestamptz;grant update(updated_at) on bot_accesos,clientes to service_role');
  const permisos=(await db.query("select has_table_privilege('service_role','public.bot_accesos','UPDATE') tabla,has_column_privilege('service_role','public.bot_accesos','updated_at','UPDATE') marca,has_column_privilege('service_role','public.bot_accesos','permisos','UPDATE') permisos")).rows[0];
  assert.deepEqual(permisos,{tabla:false,marca:true,permisos:false});
  await db.exec('set role service_role');
  try{
   assert.deepEqual(await preparar(),{estado:'guardada',revision:1});
   await assert.rejects(db.query("update bot_accesos set permisos=ARRAY['caja.consultar']"),e=>e.code==='42501');
   await assert.rejects(db.query('update bot_accesos set activo=false'),e=>e.code==='42501');
  }finally{await db.exec('reset role');}
  assert.deepEqual(await contar(),{direcciones:0,ordenes:0});
 });
 await t.test('preparación guarda una revisión, repite sin duplicar y no escribe negocio',async()=>{
  await reset();assert.deepEqual(await preparar(),{estado:'guardada',revision:1});assert.deepEqual(await preparar(),{estado:'guardada',revision:1,repetido:true});assert.deepEqual(await contar(),{direcciones:0,ordenes:0});
  assert.equal((await db.query('select count(*)::int n from laso_contactos_privado.turnos_domicilio')).rows[0].n,1);
 });
 await t.test('cambio de payload con mismo evento se rechaza',async()=>{
  await reset();await preparar();assert.equal((await preparar(0,'e',sesion,{...propuesta,titulo:'Otro trabajo'})).estado,'evento_reutilizado');
 });
 await t.test('resumen de otro cliente o domicilio no coincide con sesión',async()=>{
  for(const campo of ['cliente','direccion','inicio']){await reset();const s=structuredClone(sesion);s.campos[campo]='Otro valor';assert.equal((await preparar(0,'e',s)).estado,'sesion_invalida');assert.equal((await db.query('select count(*)::int n from laso_agenda_privada.sesiones')).rows[0].n,0);}
 });
 await t.test('revisión vieja no genera propuesta ni escribe negocio',async()=>{
  await reset();await preparar();await evento('e2');assert.equal((await preparar(0,'e2')).estado,'conflicto');assert.deepEqual(await contar(),{direcciones:0,ordenes:0});
 });
 await t.test('iniciar corrección anula el código anterior antes de preparar otro',async()=>{
  await reset();await preparar();await evento('cambio','Mejor a las 11');
  const r=(await db.query("select laso_agenda_conversar('+5493512143961',1,'cambio','iniciar',1) r")).rows[0].r;assert.equal(r.estado,'iniciada');
  await evento('confirmacion','CONFIRMAR abcdef12');assert.equal((await confirmar()).estado,'confirmacion_invalida');assert.deepEqual(await contar(),{direcciones:0,ordenes:0});
 });
 await t.test('cancelación por agenda existente anula la propuesta de domicilio',async()=>{
  await reset();await preparar();await evento('cancelar','Cancelar');await db.query("select laso_agenda_conversar('+5493512143961',1,'cancelar','guardar',1,null)");await evento('confirmacion','CONFIRMAR abcdef12');assert.equal((await confirmar()).estado,'confirmacion_invalida');
 });
 await t.test('confirmación escrita consume sesión y reintento devuelve misma orden',async()=>{
  await reset();await preparar();await evento('confirmacion','CONFIRMAR abcdef12');const r=await confirmar();assert.equal(r.estado,'registrado');assert.deepEqual(await confirmar(),r);assert.deepEqual(await contar(),{direcciones:1,ordenes:1});assert.equal((await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion,null);
 });
 await t.test('fallo al insertar propuesta revierte también el avance de revisión',async()=>{
  await reset();sesion.campos.fin='09:00';await assert.rejects(preparar(0,'e',sesion,{...propuesta,fin:'09:00'}));
  assert.equal((await db.query('select count(*)::int n from laso_agenda_privada.sesiones')).rows[0].n,0);assert.equal((await db.query('select count(*)::int n from laso_agenda_privada.eventos')).rows[0].n,0);assert.deepEqual(await contar(),{direcciones:0,ordenes:0});
 });
 await t.test('preparar y confirmar como servicio con columnas limitadas; rollback si pierde INSERT',async()=>{
  await db.exec(`revoke select on clientes,direcciones_clientes,ordenes from service_role;
   grant select(id,nombre_completo,activo) on clientes to service_role;
   grant select(id,cliente_id,activo,alias,direccion_completa) on direcciones_clientes to service_role;
   grant select(id,numero_orden,titulo,estado,fecha_programada,hora_inicio,hora_fin) on ordenes to service_role;
   grant insert(cliente_id,alias,calle,numero,ciudad,provincia,es_principal) on direcciones_clientes to service_role;
   grant insert(cliente_id,direccion_cliente_id,titulo,fecha_programada,hora_inicio,hora_fin,estado,created_by,direccion_snapshot) on ordenes to service_role;`);
  for(const permitir of [false,true]){
   await reset();await db.exec('set role service_role');
   try{assert.equal((await preparar()).estado,'guardada');}finally{await db.exec('reset role');}
   await evento('confirmacion','CONFIRMAR abcdef12');
   await db.exec((permitir?'grant':'revoke')+' insert(titulo) on ordenes '+(permitir?'to':'from')+' service_role');
   await db.exec('set role service_role');
   try{
    if(!permitir)await assert.rejects(confirmar(),e=>e.code==='42501'&&/ordenes/.test(e.message));
    else {const r=await confirmar();assert.equal(r.estado,'registrado');assert.deepEqual(await confirmar(),r);}
   }finally{await db.exec('reset role');}
   assert.deepEqual(await contar(),{direcciones:permitir?1:0,ordenes:permitir?1:0});
   if(!permitir){
    assert.equal((await db.query('select orden_id from laso_contactos_privado.turnos_domicilio')).rows[0].orden_id,null);
    assert.notEqual((await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion,null);
   }
  }
 });
 }finally{await db.close();}
});
