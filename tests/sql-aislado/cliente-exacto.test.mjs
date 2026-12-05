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
 create table clientes(id uuid primary key default gen_random_uuid(),nombre text,apellido text,telefono_principal text,created_by uuid,nombre_completo text generated always as(nombre||' '||apellido) stored);
 create table direcciones_clientes(id uuid primary key default gen_random_uuid(),cliente_id uuid references clientes,alias text,calle text check(calle<>'FORZAR_FALLO'),numero text,ciudad text,provincia text,es_principal boolean,direccion_completa text generated always as(calle||' '||numero) stored);
 create table ordenes(id uuid primary key default gen_random_uuid(),numero_orden bigint generated always as identity,cliente_id uuid references clientes,direccion_cliente_id uuid references direcciones_clientes,titulo text check(titulo<>'FORZAR_FALLO'),fecha_programada date,hora_inicio time,hora_fin time,estado text,created_by uuid,direccion_snapshot jsonb);
 create table bot_borradores(evento_id text,acceso_id uuid,perfil_id uuid,version_acceso int,numero text,tipo text,texto text,recibido_en timestamptz default now());
 create table laso_altas_pendientes(id uuid primary key default gen_random_uuid(),codigo text,acceso_id uuid,perfil_id uuid,version_acceso int,creado timestamptz default now(),datos jsonb,cliente_id uuid,orden_id uuid);
 create function bot_autorizar(text,text,integer) returns table(acceso_id uuid,perfil_id uuid,version integer) language sql as $$select '${acceso}'::uuid,'${perfil}'::uuid,1 where $1='+5493512143961' and $2='agenda.registrar' and $3=1$$;
 `);
 await db.exec('create role anon;create role authenticated;create role service_role;');
 await db.exec(await readFile(new URL('../../supabase/propuestas/cliente-confirmacion-exacta.sql',import.meta.url),'utf8'));
 async function preparar(){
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
 await t.test('receptor firmado completa alta, corrige resumen, confirma una vez y conserva destino',async()=>{
  await preparar();await db.exec('truncate bot_borradores,laso_altas_pendientes');
  const anterior={fetch:globalThis.fetch,Deno:globalThis.Deno,info:console.info,warn:console.warn};
  let handler,seq=0;const replies=[];
  const env={WHATSAPP_BOT_MODO:'interno',WHATSAPP_APP_SECRET:'clave-sintetica',WHATSAPP_VERIFY_TOKEN:'local',WHATSAPP_PHONE_NUMBER_ID:'1431267843408523',SUPABASE_URL:'https://local.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'local',WHATSAPP_ACCESS_TOKEN:'local'};
  globalThis.Deno={env:{get:k=>env[k]},serve:h=>handler=h};console.info=console.warn=()=>{};
  globalThis.fetch=async(url,options={})=>{
   const u=new URL(url),q=options.body?JSON.parse(options.body):{};
   if(u.hostname==='graph.facebook.com'){
    assert.equal(u.pathname,'/v27.0/1431267843408523/messages');assert.equal(q.to,'543512143961');replies.push(q.text.body);return Response.json({messages:[{id:'sintetico'}]});
   }
   assert.equal(u.hostname,'local.supabase.co');
   if(u.pathname.endsWith('/rpc/bot_autorizar'))return Response.json([{acceso_id:acceso,perfil_id:perfil,version:1}]);
   if(u.pathname.endsWith('/rpc/laso_agenda_conversar')){assert.equal(q.p_accion,'leer');return Response.json({estado:'ok',sesion:null});}
   if(u.pathname.endsWith('/bot_borradores')){
    const old=await db.query('select 1 from bot_borradores where evento_id=$1',[q.evento_id]);if(old.rows.length)return Response.json([]);
    await db.query('insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values($1,$2,$3,$4,$5,$6,$7)',[q.evento_id,q.acceso_id,q.perfil_id,q.version_acceso,q.numero,q.tipo,q.texto]);return Response.json([q]);
   }
   if(u.pathname.endsWith('/laso_altas_pendientes')){
    if(options.method==='POST'){
     await db.query('insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,datos) values($1,$2,$3,$4,$5)',[q.codigo,q.acceso_id,q.perfil_id,q.version_acceso,q.datos]);return new Response(null,{status:201});
    }
    assert.equal(u.searchParams.get('acceso_id'),'eq.'+acceso);assert.equal(u.searchParams.get('perfil_id'),'eq.'+perfil);
    return Response.json((await db.query('select * from laso_altas_pendientes order by creado desc,id desc limit 1')).rows);
   }
   if(u.pathname.endsWith('/rpc/laso_confirmar_cliente'))return Response.json((await db.query('select laso_confirmar_cliente($1,$2,$3) r',[q.p_numero,q.p_version,q.p_evento])).rows[0].r);
   throw Error('Ruta no simulada: '+u.pathname);
  };
  const http=async(texto,{from='5493512143961',firma=true,id='wamid.cliente.'+(++seq)}={})=>{
   const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:env.WHATSAPP_PHONE_NUMBER_ID},messages:[{from,id,timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:texto}}]}}]}]});
   const hash=createHmac('sha256',env.WHATSAPP_APP_SECRET).update(raw).digest('hex');
   return handler(new Request('https://local.invalid',{method:'POST',body:raw,headers:{'x-hub-signature-256':'sha256='+(firma?hash:'0'.repeat(64))}}));
  };
  try{
   await import('../../supabase/releases/cliente-independiente/index.js');
   for(const [texto,patron] of [['Laso crear cliente',/nombre y apellido/],['Juan Sintético',/dirección completa/],['Calle Prueba 123, Córdoba',/teléfono/],['3510000000',/CONFIRMAR ALTA/]]){
    assert.equal((await http(texto)).status,200);assert.match(replies.at(-1),patron);
   }
   const viejo=replies.at(-1).match(/CONFIRMAR ALTA ([0-9a-f]{8})/)[1];
   await http('SÍ');assert.match(replies.at(-1),new RegExp(viejo));assert.equal((await contar()).clientes,0);
   await http('teléfono: 3510000001');const nuevo=replies.at(-1).match(/CONFIRMAR ALTA ([0-9a-f]{8})/)[1];assert.notEqual(nuevo,viejo);
   await http('CONFIRMAR ALTA '+viejo);assert.match(replies.at(-1),/no corresponde/);assert.equal((await contar()).clientes,0);
   const n=replies.length;
   assert.equal((await http('CONFIRMAR ALTA '+nuevo,{firma:false})).status,403);
   assert.equal((await http('CONFIRMAR ALTA '+nuevo,{from:'5493510000000'})).status,200);assert.equal(replies.length,n);assert.equal((await contar()).clientes,0);
   await http('CONFIRMAR ALTA '+nuevo,{id:'wamid.confirmacion-unica'});assert.match(replies.at(-1),/Cliente guardado correctamente/);
   assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:0});
   const enviadas=replies.length;await http('CONFIRMAR ALTA '+nuevo,{id:'wamid.confirmacion-unica'});assert.equal(replies.length,enviadas);
   assert.deepEqual(await contar(),{clientes:1,direcciones:1,ordenes:0});
  }finally{globalThis.fetch=anterior.fetch;globalThis.Deno=anterior.Deno;console.info=anterior.info;console.warn=anterior.warn;}
 });
 }finally{await db.close();}
});
