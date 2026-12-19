import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('cliente independiente con confirmación exacta en SQL aislado',async t=>{
 const db=new PGlite();
 const acceso='00000000-0000-0000-0000-000000000001',perfil='00000000-0000-0000-0000-000000000002';
 try{
 await db.exec(`
 create table clientes(id uuid primary key default gen_random_uuid(),nombre text,apellido text,telefono_principal text,telefono_alternativo text,created_by uuid,nombre_completo text generated always as(nombre||' '||apellido) stored);
 create table direcciones_clientes(id uuid primary key default gen_random_uuid(),cliente_id uuid references clientes,alias text,calle text check(calle<>'FORZAR_FALLO'),numero text,ciudad text,provincia text,es_principal boolean,direccion_completa text generated always as(calle||' '||numero) stored);
 create table ordenes(id uuid primary key default gen_random_uuid(),numero_orden bigint generated always as identity,cliente_id uuid references clientes,direccion_cliente_id uuid references direcciones_clientes,titulo text check(titulo<>'FORZAR_FALLO'),fecha_programada date,hora_inicio time,hora_fin time,estado text,created_by uuid,direccion_snapshot jsonb);
 create table bot_borradores(evento_id text,acceso_id uuid,perfil_id uuid,version_acceso int,numero text,tipo text,texto text,recibido_en timestamptz default now());
 create table laso_altas_pendientes(id uuid primary key default gen_random_uuid(),codigo text,acceso_id uuid,perfil_id uuid,version_acceso int,creado timestamptz default now(),datos jsonb,cliente_id uuid,orden_id uuid);
 create function bot_autorizar(text,text,integer) returns table(acceso_id uuid,perfil_id uuid,version integer) language sql as $$select '${acceso}'::uuid,'${perfil}'::uuid,1 where $1='+5493512143961' and $2='agenda.registrar' and $3=1$$;
 `);
 await db.exec('create role anon;create role authenticated;create role service_role;');
 await db.exec(await readFile(new URL('../../supabase/propuestas/cliente-confirmacion-exacta.sql',import.meta.url),'utf8'));
 if(process.env.LASO_CONTACTO_CANDIDATO==='1')await db.exec(await readFile(new URL('../../experimental/contactos/confirmar-cliente-sin-domicilio.sql',import.meta.url),'utf8'));
 await db.exec(`
 alter table clientes add activo boolean default true;
 alter table direcciones_clientes add activo boolean default true;
 create table perfiles(id uuid primary key,activo boolean,estado text,rol text);
 create table bot_accesos(id uuid primary key,perfil_id uuid,numero text,activo boolean,permisos text[],version integer);
 create table laso_turnos_confirmacion(id uuid primary key default gen_random_uuid(),codigo text unique,evento_id text unique,acceso_id uuid,perfil_id uuid,version_acceso int,creado timestamptz default now(),cliente_id uuid,direccion_id uuid,titulo text,fecha date,inicio time,fin time,orden_id uuid,forzar_fallo boolean default false,check(not forzar_fallo or orden_id is null));
 `);
 await db.query("insert into perfiles values($1,true,'activo','admin')",[perfil]);
 await db.query("insert into bot_accesos values($1,$2,'+5493512143961',true,ARRAY['agenda.registrar'],1)",[acceso,perfil]);
 for(const f of ['turno-desplegado.sql','../../supabase/propuestas/agenda-conversacional.sql','../../supabase/propuestas/agenda-inicio-atomico.sql']) await db.exec(await readFile(new URL(f,import.meta.url),'utf8'));
 if(process.env.LASO_CONTACTO_CANDIDATO==='1')for(const f of ['../../experimental/contactos/turno-domicilio-atomico.sql','../../experimental/contactos/preparar-domicilio-sesion.sql'])await db.exec(await readFile(new URL(f,import.meta.url),'utf8'));
 if(process.env.LASO_CONTACTO_CANDIDATO==='1'){
  await db.exec('alter table laso_altas_pendientes add column evento_id text not null default gen_random_uuid()::text unique;alter table laso_altas_pendientes add unique(codigo)');
  await db.exec(await readFile(new URL('../../experimental/contactos/borrador-cas-propuesta.sql',import.meta.url),'utf8'));
 }
 async function preparar(){
  if(process.env.LASO_CONTACTO_CANDIDATO==='1')await db.exec('truncate laso_contactos_privado.turnos_domicilio');
  await db.exec('truncate laso_agenda_privada.sesiones,laso_agenda_privada.eventos,laso_agenda_privada.codigos,laso_agenda_privada.inicios,laso_turnos_confirmacion');
  await db.exec('truncate ordenes,direcciones_clientes,clientes,bot_borradores,laso_altas_pendientes restart identity cascade');
  await db.query(`insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values ('evento-local',$1,$2,1,'+5493512143961','texto','CONFIRMAR ALTA abcdef12')`,[acceso,perfil]);
  await db.query(`insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,creado,datos) values('abcdef12',$1,$2,1,now()-interval '1 minute',jsonb_build_object('solo_cliente',true,'listo',true,'nombre','Persona','apellido','Prueba','calle','Local','numero','1','ciudad','Córdoba','provincia','Córdoba','telefono','3510000000'))`,[acceso,perfil]);
 }
 const confirmar=async()=>(await db.query(`select laso_confirmar_cliente('+5493512143961',1,'evento-local') as r`)).rows[0].r;
 const contar=async()=>(await db.query(`select (select count(*)::int from clientes) as clientes,(select count(*)::int from direcciones_clientes) as direcciones,(select count(*)::int from ordenes) as ordenes`)).rows[0];
 await t.test('código exacto registra cliente y domicilio sin orden; reintento idempotente',async()=>{
  await preparar();const r=await confirmar();assert.equal(r.estado,'registrado');assert.deepEqual(await confirmar(),r);
  assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:0});
 });
 await t.test('sí, confirmación genérica, código equivocado y audio no escriben',async()=>{
  for(const [texto,tipo] of [['SÍ','texto'],['CONFIRMAR ALTA','texto'],['CONFIRMAR ALTA 12345678','texto'],['CONFIRMAR ALTA abcdef12.','texto'],['CONFIRMAR ALTA abcdef12','audio']]){
   await preparar();await db.query('update bot_borradores set texto=$1,tipo=$2',[texto,tipo]);
   assert.equal((await confirmar()).estado,'confirmacion_invalida');assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
  }
 });
 await t.test('resumen reemplazado antes del evento rechaza código anterior',async()=>{
  await preparar();await db.exec("insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,creado,datos) select '12345678',acceso_id,perfil_id,version_acceso,now()-interval '30 seconds',datos from laso_altas_pendientes");
  assert.equal((await confirmar()).estado,'confirmacion_invalida');assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
 });
 await t.test('resumen posterior al evento y borrador vencido se rechazan',async()=>{
  for(const intervalo of ['1 minute','-31 minutes']){
   await preparar();await db.query("update laso_altas_pendientes set creado=now()+$1::interval",[intervalo]);
   assert.equal((await confirmar()).estado,'vencido');
  }
 });
 await t.test('fallo del domicilio revierte también cliente',async()=>{
  await preparar();await db.exec(`update laso_altas_pendientes set datos=jsonb_set(datos,'{calle}','"FORZAR_FALLO"')`);
  await assert.rejects(confirmar(),e=>e.code==='23514');assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
 });
 await t.test('cancelación del borrador impide confirmar y no crea registros',async()=>{
  await preparar();await db.exec(`update laso_altas_pendientes set datos=datos||'{"cancelado":true,"listo":false}'::jsonb`);
  assert.equal((await confirmar()).estado,'incompleto');assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
 });
 await t.test('evento ajeno por acceso, perfil, versión o número no autoriza',async()=>{
  for(const cambio of ["acceso_id='00000000-0000-0000-0000-000000000099'","perfil_id='00000000-0000-0000-0000-000000000099'","version_acceso=2","numero='otro-numero'"]){
   await preparar();await db.exec('update bot_borradores set '+cambio);
   assert.equal((await confirmar()).estado,'confirmacion_invalida');assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
  }
 });
 await t.test('versión revocada y número ajeno no pueden confirmar aunque conozcan código',async()=>{
  await preparar();
  for(const [numero,version] of [['otro-numero',1],['+5493512143961',2]]){
   const r=(await db.query("select laso_confirmar_cliente($1,$2,'evento-local') r",[numero,version])).rows[0].r;
   assert.equal(r.estado,'denegado');assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
  }
 });
 await t.test('teléfono duplicado con prefijo internacional no crea otro cliente o dirección',async()=>{
  await preparar();await db.exec("insert into clientes(nombre,apellido,telefono_principal) values('Otro','Existente','+54 9 351 000 0000')");
  assert.equal((await confirmar()).estado,'cliente_existente');assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
 });
 await t.test('permisos mínimos de ejecución',async()=>{
  const r=(await db.query("select has_function_privilege('anon','laso_confirmar_cliente(text,integer,text)','EXECUTE') a,has_function_privilege('authenticated','laso_confirmar_cliente(text,integer,text)','EXECUTE') u,has_function_privilege('service_role','laso_confirmar_cliente(text,integer,text)','EXECUTE') s")).rows[0];
  assert.deepEqual(r,{a:false,u:false,s:true});
 });
 for(const entradaPorVoz of [false,true]) await t.test('receptor firmado: alta '+(entradaPorVoz?'por voz':'por texto')+' y turno confirmado sin duplicación',async()=>{
  await preparar();await db.exec('truncate bot_borradores,laso_altas_pendientes');
  const anterior={fetch:globalThis.fetch,Deno:globalThis.Deno,info:console.info,warn:console.warn};
  let handler,seq=0,transcripcion='';let propuesta=null;const replies=[];
  const env={WHATSAPP_BOT_MODO:'interno',WHATSAPP_APP_SECRET:'clave-sintetica',WHATSAPP_VERIFY_TOKEN:'local',WHATSAPP_PHONE_NUMBER_ID:'1431267843408523',SUPABASE_URL:'https://local.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'local',WHATSAPP_ACCESS_TOKEN:'local',GROQ_API_KEY:'sintetica'};
  globalThis.Deno={env:{get:k=>env[k]},serve:h=>handler=h};console.info=console.warn=()=>{};
  globalThis.fetch=async(url,options={})=>{
   const u=new URL(url);
   if(u.hostname==='api.groq.com') {assert.ok(options.body instanceof FormData);return Response.json({text:transcripcion});}
   if(u.hostname==='lookaside.fbsbx.com')return new Response(new Uint8Array([1,2,3]));
   if(u.hostname==='graph.facebook.com' && u.pathname==='/v27.0/123456')return Response.json({mime_type:'audio/ogg',file_size:3,url:'https://lookaside.fbsbx.com/local'});
   const q=options.body?JSON.parse(options.body):{};
   if(u.hostname==='graph.facebook.com'){
    assert.equal(u.pathname,'/v27.0/1431267843408523/messages');assert.equal(q.to,'543512143961');replies.push(q.text.body);return Response.json({messages:[{id:'sintetico'}]});
   }
   assert.equal(u.hostname,'local.supabase.co');
   if(u.pathname.endsWith('/rpc/bot_autorizar'))return Response.json([{acceso_id:acceso,perfil_id:perfil,version:1}]);
   if(u.pathname.endsWith('/rpc/laso_preparar_turno_domicilio'))return Response.json((await db.query('select laso_preparar_turno_domicilio($1,$2,$3,$4,$5,$6) r',[q.p_numero,q.p_version,q.p_evento,q.p_revision,q.p_sesion,q.p_preparar])).rows[0].r);
   if(u.pathname.endsWith('/rpc/laso_confirmar_turno_domicilio'))return process.env.LASO_CONTACTO_CANDIDATO==='1'?Response.json((await db.query('select laso_confirmar_turno_domicilio($1,$2,$3,$4) r',[q.p_codigo,q.p_numero,q.p_version,q.p_evento])).rows[0].r):Response.json({estado:'inexistente'});
   if(u.pathname.endsWith('/rpc/laso_agenda_conversar')){
    if(q.p_preparar)propuesta=q.p_preparar;
    return Response.json((await db.query('select laso_agenda_conversar($1,$2,$3,$4,$5,$6,$7,$8) r',[q.p_numero,q.p_version,q.p_evento,q.p_accion,q.p_revision??null,q.p_sesion?JSON.stringify(q.p_sesion):null,q.p_preparar?JSON.stringify(q.p_preparar):null,q.p_codigo??null])).rows[0].r);
   }
   if(u.pathname.endsWith('/clientes')){const filas=(await db.query('select id,nombre_completo from clientes')).rows;return Response.json(filas,{headers:{'content-range':filas.length?`0-${filas.length-1}/${filas.length}`:'*/0'}});}
   if(u.pathname.endsWith('/direcciones_clientes')){const cid=u.searchParams.get('cliente_id').slice(3);const filas=(await db.query('select id,alias,direccion_completa from direcciones_clientes where cliente_id=$1',[cid])).rows;return Response.json(filas,{headers:{'content-range':filas.length?`0-${filas.length-1}/${filas.length}`:'*/0'}});}
   if(u.pathname.endsWith('/bot_borradores')){
    const old=await db.query('select 1 from bot_borradores where evento_id=$1',[q.evento_id]);if(old.rows.length)return Response.json([]);
    await db.query('insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values($1,$2,$3,$4,$5,$6,$7)',[q.evento_id,q.acceso_id,q.perfil_id,q.version_acceso,q.numero,q.tipo,q.texto]);return Response.json([q]);
   }
   if(u.pathname.endsWith('/rpc/laso_reemplazar_borrador_cliente'))return Response.json((await db.query('select laso_reemplazar_borrador_cliente($1,$2,$3,$4,$5,$6,$7) r',[q.p_numero,q.p_version,q.p_evento,q.p_base,q.p_nueva,JSON.stringify(q.p_datos),q.p_codigo])).rows[0].r);
   if(u.pathname.endsWith('/laso_altas_pendientes')){
    if(options.method==='POST'){
     assert.notEqual(process.env.LASO_CONTACTO_CANDIDATO,'1','Candidata debe usar RPC CAS');
     await db.query('insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,datos) values($1,$2,$3,$4,$5)',[q.codigo,q.acceso_id,q.perfil_id,q.version_acceso,q.datos]);return new Response(null,{status:201});
    }
    assert.equal(u.searchParams.get('acceso_id'),'eq.'+acceso);assert.equal(u.searchParams.get('perfil_id'),'eq.'+perfil);
    return Response.json((await db.query('select * from laso_altas_pendientes order by creado desc,id desc limit 1')).rows);
   }
   if(u.pathname.endsWith('/rpc/laso_confirmar_cliente'))return Response.json((await db.query('select laso_confirmar_cliente($1,$2,$3) r',[q.p_numero,q.p_version,q.p_evento])).rows[0].r);
   throw Error('Ruta no simulada: '+u.pathname);
  };
  const http=async(texto,{from='5493512143961',firma=true,audio=false,contactos=null,reenviado=false,id='wamid.cliente.'+(++seq)}={})=>{
   transcripcion=texto;
   const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:env.WHATSAPP_PHONE_NUMBER_ID},messages:[{from,id,timestamp:String(Math.floor(Date.now()/1000)),type:contactos?'contacts':audio?'audio':'text',context:{forwarded:reenviado},...(contactos?{contacts:contactos}:audio?{audio:{id:'123456'}}:{text:{body:texto}})}]}}]}]});
   const hash=createHmac('sha256',env.WHATSAPP_APP_SECRET).update(raw).digest('hex');
   return handler(new Request('https://local.invalid',{method:'POST',body:raw,headers:{'x-hub-signature-256':'sha256='+(firma?hash:'0'.repeat(64))}}));
  };
  try{
   await import('../../supabase/releases/'+(process.env.LASO_TEST_RELEASE||'cliente-independiente')+'/index.js?prueba='+entradaPorVoz);
   if(process.env.LASO_CONTACTO_CANDIDATO==='1'){
    // Entrada por el mismo handler firmado; red completamente interceptada.
    for(const modo of ['guiado','texto_completo','tarjeta']){
     await preparar();await db.exec('truncate bot_borradores,laso_altas_pendientes');
     if(modo==='guiado'){
      await http('Laso, cargame un cliente nuevo',{audio:entradaPorVoz});assert.match(replies.at(-1),/nombre y apellido/);
      await http('Rita Prueba',{audio:entradaPorVoz});assert.match(replies.at(-1),/teléfono/);
      await http('351 000 0123',{audio:entradaPorVoz});
     }else if(modo==='texto_completo')await http('Laso, cargame a Rita Prueba, teléfono 351 000 0123',{audio:entradaPorVoz});
     else{
      const contactos=[{name:{formatted_name:'Rita Prueba'},phones:[{phone:'3510000123'},{phone:'3510000124'}],emails:[{email:'NO_PERSISTIR@example.test'}],addresses:[{street:'NO_PERSISTIR'}]}];
      const n=replies.length;
      await http('',{contactos,reenviado:true});assert.equal(replies.length,n);
      await http('',{contactos,from:'5493510000000'});assert.equal(replies.length,n);
      assert.equal((await http('',{contactos,firma:false})).status,403);assert.equal(replies.length,n);
      await http('',{contactos,id:'wamid.tarjeta.unica'});assert.match(replies.at(-1),/Qué teléfono/);assert.doesNotMatch(replies.at(-1),/CONFIRMAR ALTA/);
      const n2=replies.length;await http('',{contactos,id:'wamid.tarjeta.unica'});assert.equal(replies.length,n2);
      await http('9');assert.match(replies.at(-1),/Elegí/);
      await http('1',{audio:entradaPorVoz});
      const mensajes=(await db.query('select texto from bot_borradores')).rows;assert.doesNotMatch(JSON.stringify(mensajes),/NO_PERSISTIR/);
     }
     assert.match(replies.at(-1),/Dirección: pendiente/);assert.match(replies.at(-1),/Rita Prueba/);
     assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
     const viejo=replies.at(-1).match(/CONFIRMAR ALTA ([0-9a-f]{8})/)[1];
     await http('teléfono: 3510000125',{audio:true});assert.match(replies.at(-1),/Rita Prueba/);
     const nuevo=replies.at(-1).match(/CONFIRMAR ALTA ([0-9a-f]{8})/)[1];assert.notEqual(viejo,nuevo);
     await http('CONFIRMAR ALTA '+viejo);assert.equal((await contar()).clientes,0);
     await http('CONFIRMAR ALTA '+nuevo,{audio:true});assert.equal((await contar()).clientes,0);
     await http('CONFIRMAR ALTA '+nuevo,{id:'wamid.contacto.confirmado'});assert.match(replies.at(-1),/Cliente guardado/);
     assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
     await http('CONFIRMAR ALTA '+nuevo,{id:'wamid.contacto.confirmado'});assert.equal((await contar()).clientes,1);
     await http('Hola Laso, agendame para Rita Prueba mañana a las 10, una hora, para revisar el calefón',{audio:entradaPorVoz});assert.match(replies.at(-1),/domicilio/i);
     await http('Calle Prueba 123, Córdoba, Córdoba',{audio:entradaPorVoz});assert.match(replies.at(-1),/dirección nueva se guardará/i);assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
     const turnoViejo=replies.at(-1).match(/CONFIRMAR ([0-9a-f]{8})/)[1];
     await http('Mejor a las 11',{audio:entradaPorVoz});assert.match(replies.at(-1),/11:00 a 12:00/);
     const turnoNuevo=replies.at(-1).match(/CONFIRMAR ([0-9a-f]{8})/)[1];assert.notEqual(turnoViejo,turnoNuevo);
     await http('CONFIRMAR '+turnoViejo);assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
     await http('CONFIRMAR '+turnoNuevo,{audio:true});assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
     await db.query("update laso_contactos_privado.turnos_domicilio set titulo='FORZAR_FALLO' where codigo=$1",[turnoNuevo]);
     await http('CONFIRMAR '+turnoNuevo);assert.deepEqual(await contar(),{clientes:1,direcciones:0,ordenes:0});
     await db.query("update laso_contactos_privado.turnos_domicilio set titulo='revisar el calefón' where codigo=$1",[turnoNuevo]);
     await http('CONFIRMAR '+turnoNuevo,{id:'wamid.domicilio.turno'});assert.match(replies.at(-1),/Turno registrado correctamente/);assert.doesNotMatch(replies.at(-1),/undefined/);assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:1});
     await http('CONFIRMAR '+turnoNuevo,{id:'wamid.domicilio.turno'});assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:1});

    }
    await preparar();await db.exec('truncate bot_borradores,laso_altas_pendientes');
   }
   for(const texto of ['No quiero un nuevo cliente','No dar de alta un cliente','Dijo "nuevo cliente"','Nuevo cliente y agendame mañana']) {
    await http(texto,{audio:entradaPorVoz});
    assert.equal((await db.query('select count(*)::int n from laso_altas_pendientes')).rows[0].n,0);
   }
   for(const texto of ['Laso crear cliente','Hola Laso, quiero cargar un cliente, por favor.','Laso, agregame un nuevo cliente.','Necesito registrar un cliente']) {
    await http(texto,{audio:entradaPorVoz});assert.match(replies.at(-1),/nombre y apellido/);
    assert.deepEqual(await contar(),{clientes:0,direcciones:0,ordenes:0});
   }
   await http('Laso, creá un cliente: Juan Sintético',{audio:entradaPorVoz});
   assert.match(replies.at(-1),/teléfono/);
   // Compatibilidad: simular un borrador previo que todavía requiere dirección.
   // El recorrido nuevo sin domicilio se prueba arriba con SQL real aislado.
   await db.exec(`update laso_altas_pendientes set datos=datos || '{"domicilio_pendiente":false,"pregunta":"direccion","listo":false}'::jsonb`);
   for(const [texto,patron] of [['Calle Prueba 123, Córdoba',/teléfono/],['3510000000',/CONFIRMAR ALTA/]]){
    assert.equal((await http(texto,{audio:entradaPorVoz})).status,200);assert.match(replies.at(-1),patron);
   }
   const viejo=replies.at(-1).match(/CONFIRMAR ALTA ([0-9a-f]{8})/)[1];
   await http('SÍ');assert.match(replies.at(-1),new RegExp(viejo));assert.equal((await contar()).clientes,0);
   await http('teléfono: 3510000001',{audio:true});const nuevo=replies.at(-1).match(/CONFIRMAR ALTA ([0-9a-f]{8})/)[1];assert.notEqual(nuevo,viejo);
   await http('CONFIRMAR ALTA '+viejo);assert.match(replies.at(-1),/no corresponde/);assert.equal((await contar()).clientes,0);
   await http('CONFIRMAR ALTA '+nuevo,{audio:true});assert.match(replies.at(-1),/en texto/);assert.equal((await contar()).clientes,0);
   const n=replies.length;
   assert.equal((await http('CONFIRMAR ALTA '+nuevo,{firma:false})).status,403);
   assert.equal((await http('CONFIRMAR ALTA '+nuevo,{from:'5493510000000'})).status,200);assert.equal(replies.length,n);assert.equal((await contar()).clientes,0);
   await http('CONFIRMAR ALTA '+nuevo,{id:'wamid.confirmacion-unica'});assert.match(replies.at(-1),/Cliente guardado correctamente/);
   assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:0});
   const enviadas=replies.length;await http('CONFIRMAR ALTA '+nuevo,{id:'wamid.confirmacion-unica'});assert.equal(replies.length,enviadas);
   assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:0});
   const ficha=(await db.query('select c.id,c.telefono_principal,d.id direccion_id from clientes c join direcciones_clientes d on d.cliente_id=c.id')).rows[0];
   assert.match(ficha.telefono_principal,/3510000001$/);
   await http('Agendame',{audio:true});assert.match(replies.at(-1),/cliente/i);
   for(const texto of ['Juan Sintético','Calle Prueba 123','Revisar equipo','mañana','10:00','11:00']) await http(texto,{audio:true});
   assert.match(replies.at(-1),/Turno preparado/);
   assert.equal(propuesta.cliente_id,ficha.id);assert.equal(propuesta.direccion_id,ficha.direccion_id);
   assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:0});
   const codigoTurno=replies.at(-1).match(/CONFIRMAR ([0-9a-f]{8})/)[1];
   await http('CONFIRMAR '+codigoTurno,{audio:true});assert.match(replies.at(-1),/mensaje de texto/);
   assert.equal((await contar()).ordenes,0);
   await db.query('update laso_turnos_confirmacion set forzar_fallo=true where codigo=$1',[codigoTurno]);
   await http('CONFIRMAR '+codigoTurno,{id:'wamid.turno-fallo'});
   assert.doesNotMatch(replies.at(-1),/Turno registrado correctamente/);assert.equal((await contar()).ordenes,0);
   assert.equal((await db.query('select orden_id from laso_turnos_confirmacion where codigo=$1',[codigoTurno])).rows[0].orden_id,null);
   await db.query('update laso_turnos_confirmacion set forzar_fallo=false where codigo=$1',[codigoTurno]);
   await http('CONFIRMAR '+codigoTurno,{id:'wamid.turno-unico'});assert.match(replies.at(-1),/Turno registrado correctamente/);
   assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:1});
   const orden=(await db.query('select cliente_id,direccion_cliente_id from ordenes')).rows[0];
   assert.equal(orden.cliente_id,ficha.id);assert.equal(orden.direccion_cliente_id,ficha.direccion_id);
   await http('CONFIRMAR '+codigoTurno,{id:'wamid.turno-unico'});
   await http('CONFIRMAR '+codigoTurno);assert.equal((await contar()).ordenes,1);

  }finally{globalThis.fetch=anterior.fetch;globalThis.Deno=anterior.Deno;console.info=anterior.info;console.warn=anterior.warn;}
 });
 }finally{await db.close();}
});
