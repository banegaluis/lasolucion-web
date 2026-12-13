import test from 'node:test';
import {createHmac} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const {dialogarAgenda}=await import('../../supabase/releases/'+(process.env.LASO_TEST_RELEASE||'agenda-conversacional')+'/agenda-dialogo.mjs');
test('diálogo de agenda con PostgreSQL aislado y confirmación real de la RPC',async t=>{
 const db=new PGlite();const original=globalThis.fetch;
 const a='11111111-1111-4111-8111-111111111111',p='22222222-2222-4222-8222-222222222222';
 const c={supabaseUrl:'https://local.invalid',role:'sintetico'};let seq=0,cliente,dir;
 try{
 for(const f of ['../concurrencia/esquema.sql','../concurrencia/autorizacion-desplegada.sql','turno-desplegado.sql'])await db.exec(await readFile(new URL(f,import.meta.url),'utf8'));
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 alter table clientes add nombre_completo text;
 alter table direcciones_clientes add alias text;
 alter table laso_turnos_confirmacion add evento_id text;
 create unique index codigo_unico on laso_turnos_confirmacion(codigo);
 create unique index evento_unico on laso_turnos_confirmacion(evento_id);`);
 await db.exec(await readFile(new URL('../../supabase/propuestas/agenda-conversacional.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../supabase/propuestas/agenda-inicio-atomico.sql',import.meta.url),'utf8'));
 await db.query("insert into perfiles values($1,true,'activo','admin')",[p]);
 await db.query("insert into bot_accesos values($1,$2,'+5493512143961',true,ARRAY['agenda.registrar'],1)",[a,p]);
 cliente=(await db.query("insert into clientes(nombre_completo) values('Cliente Sintético') returning id")).rows[0].id;
 dir=(await db.query("insert into direcciones_clientes(cliente_id,alias,direccion_completa) values($1,'Casa','Domicilio Sintético 1') returning id",[cliente])).rows[0].id;
 globalThis.fetch=async url=>{
 const u=new URL(url);assert.equal(u.hostname,'local.invalid');
 const rows=u.pathname.endsWith('/clientes')?(await db.query('select id,nombre_completo from clientes')).rows:(await db.query('select id,alias,direccion_completa from direcciones_clientes')).rows;
 return new Response(JSON.stringify(rows),{headers:{'content-range':`0-${rows.length-1}/${rows.length}`}});
 };
 const rpc=async(_c,r,q)=>{
 assert.equal(r,'rpc/laso_agenda_conversar');
 return (await db.query('select laso_agenda_conversar($1,$2,$3,$4,$5,$6,$7,$8) r',[q.p_numero,q.p_version,q.p_evento,q.p_accion,q.p_revision??null,q.p_sesion?JSON.stringify(q.p_sesion):null,q.p_preparar?JSON.stringify(q.p_preparar):null,q.p_codigo??null])).rows[0].r;
 };
 const mensaje=async(texto,tipo='texto')=>{
 const m={numero:'+5493512143961',acceso_id:a,perfil_id:p,version_acceso:1,evento_id:'evento-'+(++seq),tipo,texto};
 await db.query('insert into bot_borradores values($1,$2,$3,1,$4,$5,$6)',[m.evento_id,a,p,m.numero,tipo,tipo==='texto'?texto:null]);return m;
 };
 const send=async(texto,tipo='texto')=>dialogarAgenda(c,await mensaje(texto,tipo),texto,rpc);
 const preparar=async()=>{
 await send('Agendame');await send('Cliente Sintético');await send('Casa');await send('Reparación sintética');await send('mañana');await send('10:00');
 const body=await send('12:00');assert.match(body,/Turno preparado/);return body.match(/CONFIRMAR ([a-f0-9]{8})/)[1];
 };
 const count=async()=>(await db.query('select count(*)::int n from ordenes')).rows[0].n;
 if(process.env.LASO_TEST_RELEASE==='consulta-carpeta')await t.test('pedido natural conserva duración, corrige hora e invalida el código con texto y audio',async()=>{
 for(const tipo of ['texto','audio']){
 await db.exec('begin; savepoint prueba_natural');
 assert.match(await send('Hola Laso, agendame para Cliente Sintético mañana a las 10, una hora, para revisar el calefón',tipo),/domicilio/i);
 const primero=await send('Casa',tipo);
 assert.match(primero,/10:00/);assert.match(primero,/11:00/);
 const viejo=primero.match(/CONFIRMAR ([a-f0-9]{8})/)[1];
 const segundo=await send('Mejor a las 11',tipo);
 assert.match(segundo,/11:00/);assert.match(segundo,/12:00/);
 const nuevo=segundo.match(/CONFIRMAR ([a-f0-9]{8})/)[1];assert.notEqual(viejo,nuevo);
 assert.match(await send('CONFIRMAR '+viejo),/no es válida/);assert.equal(await count(),0);
 assert.match(await send('CONFIRMAR '+nuevo),/registrado correctamente/);assert.equal(await count(),1);
 assert.match(await send('CONFIRMAR '+nuevo),/registrado correctamente/);assert.equal(await count(),1);
 await db.exec('rollback to prueba_natural; release prueba_natural; commit');
 }
 });
 await t.test('texto y audio completan preguntas y una confirmación escrita crea exactamente una orden',async()=>{
 assert.match(await send('Agendame'),/qué cliente/i);
 assert.match(await send('Cliente Sintético','audio'),/domicilio/i);
 assert.match(await send('Casa'),/trabajo/i);
 await send('Reparación sintética');await send('mañana');await send('diez de la mañana','audio');
 const body=await send('doce del mediodía','audio');assert.match(body,/Turno preparado/);
 const codigo=body.match(/CONFIRMAR ([a-f0-9]{8})/)[1];assert.equal(await count(),0);
 assert.match(await send('CONFIRMAR '+codigo,'audio'),/mensaje de texto/);assert.equal(await count(),0);
 assert.match(await send('CONFIRMAR '+codigo),/registrado correctamente/);
 assert.match(await send('CONFIRMAR '+codigo),/registrado correctamente/);assert.equal(await count(),1);
 });
 await t.test('cancelación invalida el resumen y código anterior',async()=>{
 const codigo=await preparar();assert.match(await send('cancelar'),/Descarté/);
 assert.match(await send('CONFIRMAR '+codigo),/no es válida/);assert.equal(await count(),1);
 });
 await t.test('cancelación natural por audio descarta sólo borrador y código',async()=>{
 const codigo=await preparar(),antes=await count();
 assert.match(await send('Laso, cancelá el turno.','audio'),/No cancelé ni modifiqué turnos ya registrados/);
 assert.match(await send('CONFIRMAR '+codigo),/no es válida/);assert.equal(await count(),antes);
 assert.equal((await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion,null);
 assert.match(await send('Descartá el borrador'),/No cancelé ni modifiqué/);assert.equal(await count(),antes);
 });
 await t.test('corrección invalida código y exige nuevo resumen',async()=>{
 const viejo=await preparar();const body=await send('inicio: 13:00; fin: 14:00');const nuevo=body.match(/CONFIRMAR ([a-f0-9]{8})/)[1];assert.notEqual(viejo,nuevo);
 assert.match(await send('CONFIRMAR '+viejo),/no es válida/);assert.equal(await count(),1);
 assert.match(await send('CONFIRMAR '+nuevo),/registrado correctamente/);assert.equal(await count(),2);
 });
 await t.test('rollback revierte orden, consumo de código y sesión juntos',async()=>{
 await preparar();const body=await send('inicio: 15:00; fin: 16:00');const codigo=body.match(/CONFIRMAR ([a-f0-9]{8})/)[1];
 await db.query('update laso_turnos_confirmacion set forzar_fallo=true where codigo=$1',[codigo]);
 await assert.rejects(send('CONFIRMAR '+codigo));assert.equal(await count(),2);
 assert.equal((await db.query('select consumido from laso_agenda_privada.codigos where codigo=$1',[codigo])).rows[0].consumido,false);
 assert.ok((await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion);
 await db.query('update laso_turnos_confirmacion set forzar_fallo=false where codigo=$1',[codigo]);
 assert.match(await send('CONFIRMAR '+codigo),/registrado correctamente/);assert.equal(await count(),3);
 });
 await t.test('revocación y cambio de domicilio bloquean la confirmación',async()=>{
 const codigo=await preparar();await db.exec('update bot_accesos set activo=false');assert.match(await send('CONFIRMAR '+codigo),/No pude/);await db.exec('update bot_accesos set activo=true');
 await db.exec("update direcciones_clientes set direccion_completa='Otro domicilio'");assert.match(await send('CONFIRMAR '+codigo),/ya no está disponible/);assert.equal(await count(),3);
 });
 await t.test('webhook HMAC completo conversa, confirma y nunca cambia destino',async()=>{
 await db.exec("update direcciones_clientes set direccion_completa='Domicilio Sintético 1'");
 const prevDeno=globalThis.Deno,prevInfo=console.info,prevWarn=console.warn,identityFetch=globalThis.fetch;let handler,transcripcion='';const replies=[];
 const env={WHATSAPP_BOT_MODO:'interno',WHATSAPP_APP_SECRET:'clave-sintetica',WHATSAPP_VERIFY_TOKEN:'local',WHATSAPP_PHONE_NUMBER_ID:'1431267843408523',SUPABASE_URL:'https://local.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'local',WHATSAPP_ACCESS_TOKEN:'local',GROQ_API_KEY:'local'};
 globalThis.Deno={env:{get:k=>env[k]},serve:h=>handler=h};console.info=console.warn=()=>{};
 globalThis.fetch=async(url,options={})=>{
  const u=new URL(url);
  if(u.hostname==='api.groq.com')return Response.json({text:transcripcion});
  if(u.hostname==='lookaside.fbsbx.com')return new Response(new Uint8Array([1,2,3]));
  if(u.hostname==='graph.facebook.com'&&u.pathname.endsWith('/123456'))return Response.json({mime_type:'audio/ogg',file_size:3,url:'https://lookaside.fbsbx.com/local'});
  const q=options.body?JSON.parse(options.body):{};
  if(u.hostname==='graph.facebook.com'){
   assert.equal(u.pathname,'/v27.0/1431267843408523/messages');assert.equal(q.to,'543512143961');replies.push(q.text.body);return Response.json({messages:[{id:'sintetico'}]});
  }
  if(u.pathname.endsWith('/rpc/bot_autorizar'))return Response.json([{acceso_id:a,perfil_id:p,version:1}]);
  if(u.pathname.endsWith('/rpc/laso_agenda_conversar'))return Response.json(await rpc(c,'rpc/laso_agenda_conversar',q));
  if(u.pathname.endsWith('/bot_borradores')){
   const old=await db.query('select 1 from bot_borradores where evento_id=$1',[q.evento_id]);if(old.rows.length)return Response.json([]);
   await db.query('insert into bot_borradores values($1,$2,$3,$4,$5,$6,$7)',[q.evento_id,q.acceso_id,q.perfil_id,q.version_acceso,q.numero,q.tipo,q.texto]);return Response.json([q]);
  }
  u.hostname='local.invalid';return identityFetch(u.toString(),options);
 };
 const http=async(texto,from='5493512143961',signature=true,audio=false,forwarded=false)=>{
  transcripcion=texto;
  const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:env.WHATSAPP_PHONE_NUMBER_ID},messages:[{from,id:'wamid.http.'+(++seq),timestamp:String(Math.floor(Date.now()/1000)),type:audio?'audio':'text',...(audio?{audio:{id:'123456'},context:{forwarded}}:{text:{body:texto}})}]}}]}]});
  const hash=createHmac('sha256',env.WHATSAPP_APP_SECRET).update(raw).digest('hex');
  return handler(new Request('https://local.invalid',{method:'POST',body:raw,headers:{'x-hub-signature-256':'sha256='+(signature?hash:'0'.repeat(64))}}));
 };
 try{
  await import('../../supabase/releases/'+(process.env.LASO_TEST_RELEASE||'agenda-conversacional')+'/index.js');
  if(process.env.LASO_TEST_RELEASE==='consulta-carpeta'){
   await http('Hola Laso, agendame para Cliente Sintético mañana a las 10, una hora, para revisar el calefón');
   assert.match(replies.at(-1),/domicilio/i);
   const inicialTexto=(await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion;
   assert.equal(inicialTexto.campos.cliente,'Cliente Sintético');assert.equal(inicialTexto.campos.inicio,'10:00');assert.equal(inicialTexto.campos.fin,'11:00');assert.match(inicialTexto.campos.trabajo,/calefón/);
   await http('Mejor a las 11');assert.match(replies.at(-1),/domicilio/i);
   const corregidaTexto=(await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion;
   assert.equal(corregidaTexto.campos.inicio,'11:00');assert.equal(corregidaTexto.campos.fin,'12:00');

   await http('cancelar');
   const n=replies.length;
   const texto='Hola Laso, agendame para Cliente Sintético mañana a las 10, una hora, para revisar el calefón';
   await http(texto,'5493512143961',true,true,true);assert.equal(replies.length,n);
   await http(texto,'5493512143961',true,true);assert.match(replies.at(-1),/domicilio/i);
   await http('Mejor a las 11','5493512143961',true,true);
   const sesion=(await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion;
   assert.equal(sesion.campos.inicio,'11:00');assert.equal(sesion.campos.fin,'12:00');
   assert.equal(await count(),3);
   await http('cancelar');replies.length=0;
  }
  for(const text of ['hola laso agéndame un turno','Cliente Sintético','Casa','Reparación sintética','mañana','17:00','18:00'])assert.equal((await http(text)).status,200);
  assert.match(replies[4],/hora empieza/i);
  const codigo=replies.at(-1).match(/CONFIRMAR ([a-f0-9]{8})/)[1];
  assert.equal((await http('CONFIRMAR '+codigo)).status,200);assert.match(replies.at(-1),/registrado correctamente/);assert.equal(await count(),4);
  for(const texto of ['Agendame','Cliente Sintético','Casa','Reparación sintética','mañana','19:00','20:00'])assert.equal((await http(texto)).status,200);
  const descartado=replies.at(-1).match(/CONFIRMAR ([a-f0-9]{8})/)[1];
  const antesCancel=replies.length;
  assert.equal((await http('cancelá el pedido','5493510000000')).status,200);
  assert.equal((await http('cancelá el pedido','5493512143961',false)).status,403);
  assert.equal(replies.length,antesCancel);
  assert.equal((await db.query('select vigente from laso_agenda_privada.codigos where codigo=$1',[descartado])).rows[0].vigente,true);
  assert.equal((await http('Laso, cancelá el turno.')).status,200);
  assert.match(replies.at(-1),/No cancelé ni modifiqué turnos ya registrados/);
  assert.equal((await http('CONFIRMAR '+descartado)).status,200);
  assert.match(replies.at(-1),/no es válida/);assert.equal(await count(),4);
  const n=replies.length;assert.equal((await http('Agendame','5493510000000')).status,200);assert.equal(replies.length,n);
  assert.equal((await http('Agendame','5493512143961',false)).status,403);assert.equal(replies.length,n);
 }finally{globalThis.Deno=prevDeno;console.info=prevInfo;console.warn=prevWarn;globalThis.fetch=identityFetch;}
 });
 await t.test('pasos simultáneos con igual revisión no sobrescriben y reintentos viejos no reviven sesión',async()=>{
 const m=await mensaje('Agendame');const base=await rpc(c,'rpc/laso_agenda_conversar',{p_numero:m.numero,p_version:1,p_evento:m.evento_id,p_accion:'leer'});
 const q={p_numero:m.numero,p_version:1,p_evento:m.evento_id,p_accion:'guardar',p_revision:base.revision,p_sesion:null};
 const first=await rpc(c,'rpc/laso_agenda_conversar',q);assert.equal(first.estado,'guardada');
 assert.equal((await rpc(c,'rpc/laso_agenda_conversar',q)).repetido,true);
 const otro=await mensaje('cancelar');const next={...q,p_evento:otro.evento_id};assert.equal((await rpc(c,'rpc/laso_agenda_conversar',next)).estado,'conflicto');
 next.p_revision=first.revision;assert.equal((await rpc(c,'rpc/laso_agenda_conversar',next)).estado,'guardada');
 assert.equal((await rpc(c,'rpc/laso_agenda_conversar',q)).estado,'conflicto');
 });
 await t.test('pedido completo con saludo previo conserva la ruta atómica y no inserta columnas auxiliares por REST',async()=>{
 const body=await send('Por favor agendame; cliente: Cliente Sintético; dirección: Casa; trabajo: Reparación sintética; fecha: mañana; inicio: 19:00; fin: 20:00');
 assert.match(body,/Turno preparado/);assert.match(body,/15 minutos/);assert.equal(await count(),4);
 await send('cancelar');
 });
 await t.test('domicilio inexistente permite corregir con respuesta libre sin repetir el pedido',async()=>{
 const body=await send('Agendame; cliente: Cliente Sintético; dirección: Inexistente; trabajo: Reparación sintética; fecha: mañana; inicio: 19:00; fin: 20:00');
 assert.match(body,/No encontré un domicilio único/);
 const sesion=(await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion;
 assert.equal(sesion.campos.direccion,undefined);assert.equal(sesion.codigo,undefined);
 const corregido=await send('Casa');assert.match(corregido,/Turno preparado/);
 assert.equal((await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion.creada,sesion.creada);
 assert.equal(await count(),4);await send('cancelar');
 });
 await t.test('cliente inexistente vuelve a preguntar cliente y domicilio, conserva trabajo y horario',async()=>{
 await send('Agendame; cliente: Inexistente; dirección: Casa; trabajo: Reparación sintética; fecha: mañana; inicio: 19:00; fin: 20:00');
 assert.match(await send('Cliente Sintético'),/domicilio/i);
 assert.match(await send('Casa'),/Turno preparado/);assert.equal(await count(),4);await send('cancelar');
 });
 await t.test('saludo y pedido breve por audio inician preguntas sin inferir cliente',async()=>{
 assert.match(await send('Hola Lazo, agenda en turno.','audio'),/qué cliente/i);
 await send('cancelar');
 });
 await t.test('fallo de consulta durante corrección invalida código previo y permite recuperar los datos',async()=>{
 const viejo=await preparar(),antes=await count(),fetchAnterior=globalThis.fetch;
 globalThis.fetch=async()=>new Response('{}',{status:503});
 let respuesta;
 try{respuesta=await send('inicio: 19:00; fin: 20:00');}finally{globalThis.fetch=fetchAnterior;}
 assert.match(respuesta,/No pude consultar/);
 assert.match(await send('CONFIRMAR '+viejo),/no es válida/);
 assert.equal(await count(),antes);
 const sesion=(await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion;
 assert.equal(sesion.campos.inicio,'19:00');assert.equal(sesion.codigo,undefined);
 assert.match(await send('inicio: 19:00'),/Turno preparado/);
 await send('cancelar');
 });
 await t.test('fase previa rechaza confirmación anterior durante consulta de corrección',async()=>{
 await db.exec('begin');const originalFetch=globalThis.fetch;
 let liberar,avisar;const pausa=new Promise(resolve=>liberar=resolve),iniciada=new Promise(resolve=>avisar=resolve);let pendiente;
 try{
 await preparar();const resumen=await send('inicio: 21:00; fin: 22:00');
 const codigo=resumen.match(/CONFIRMAR ([a-f0-9]{8})/)[1],antes=await count();
 globalThis.fetch=async(url,options)=>{avisar();await pausa;return originalFetch(url,options);};
 pendiente=send('inicio: 22:00; fin: 23:00');await iniciada;
 assert.match(await send('CONFIRMAR '+codigo),/no es válida/);
 assert.equal(await count(),antes);
 liberar();assert.match(await pendiente,/Turno preparado/);
 }finally{liberar();if(pendiente)await pendiente.catch(()=>{});globalThis.fetch=originalFetch;await db.exec('rollback');}
 });
 await t.test('fase previa idempotente, revisión obsoleta y rollback',async()=>{
 const codigo=await preparar(),m=await mensaje('inicio: 19:00');
 const base=await rpc(c,'rpc/laso_agenda_conversar',{p_numero:m.numero,p_version:1,p_evento:m.evento_id,p_accion:'leer'});
 const q={p_numero:m.numero,p_version:1,p_evento:m.evento_id,p_accion:'iniciar',p_revision:base.revision};
 await db.exec('begin');
 assert.equal((await rpc(c,'rpc/laso_agenda_conversar',q)).estado,'iniciada');
 await db.exec('rollback');
 assert.equal((await db.query('select vigente from laso_agenda_privada.codigos where codigo=$1',[codigo])).rows[0].vigente,true);
 const first=await rpc(c,'rpc/laso_agenda_conversar',q);
 assert.equal(first.revision,base.revision+1);
 assert.equal((await rpc(c,'rpc/laso_agenda_conversar',q)).repetido,true);
 const otro=await mensaje('inicio: 20:00');
 assert.equal((await rpc(c,'rpc/laso_agenda_conversar',{...q,p_evento:otro.evento_id})).estado,'conflicto');
 assert.equal((await rpc(c,'rpc/laso_agenda_conversar',{...q,p_evento:otro.evento_id,p_revision:first.revision})).estado,'iniciada');
 assert.equal((await rpc(c,'rpc/laso_agenda_conversar',q)).estado,'conflicto');
 await send('cancelar');
 });
 for(const caso of ['número ajeno','evento ausente','acceso revocado','versión distinta','revisión negativa']){
 await t.test(`fase previa denegada no cambia sesión ni códigos: ${caso}`,async()=>{
 await preparar();const m=await mensaje('inicio: 19:00');
 const base=await rpc(c,'rpc/laso_agenda_conversar',{p_numero:m.numero,p_version:1,p_evento:m.evento_id,p_accion:'leer'});
 const estado=async()=>({sesiones:(await db.query('select * from laso_agenda_privada.sesiones order by acceso_id')).rows,codigos:(await db.query('select * from laso_agenda_privada.codigos order by codigo')).rows,inicios:(await db.query('select * from laso_agenda_privada.inicios order by evento_id')).rows});
 const antes=await estado();
 const q={p_numero:m.numero,p_version:1,p_evento:m.evento_id,p_accion:'iniciar',p_revision:base.revision};
 if(caso==='número ajeno')q.p_numero='+5493510000000';
 if(caso==='evento ausente')q.p_evento='no-existe-sintetico';
 if(caso==='versión distinta')q.p_version=2;
 if(caso==='revisión negativa')q.p_revision=-1;
 if(caso==='acceso revocado')await db.exec('update bot_accesos set activo=false');
 try{
 const result=await rpc(c,'rpc/laso_agenda_conversar',q);
 assert.ok(['denegado','evento_invalido','revision_invalida'].includes(result.estado));
 assert.deepEqual(await estado(),antes);
 }finally{if(caso==='acceso revocado')await db.exec('update bot_accesos set activo=true');}
 await send('cancelar');
 });
 }
 await t.test('respuesta perdida en fase previa impide consulta externa y deja código invalidado',async()=>{
 const codigo=await preparar(),m=await mensaje('inicio: 19:00; fin: 20:00'),originalFetch=globalThis.fetch;let consultas=0;
 globalThis.fetch=async()=>{consultas++;throw Error('no debe consultar');};
 try{await assert.rejects(dialogarAgenda(c,m,m.texto,async(cc,r,q)=>{
 const result=await rpc(cc,r,q);if(q.p_accion==='iniciar')throw Error('respuesta perdida de inicio');return result;
 }),/respuesta perdida de inicio/);}finally{globalThis.fetch=originalFetch;}
 assert.equal(consultas,0);
 assert.match(await send('CONFIRMAR '+codigo),/no es válida/);await send('cancelar');
 });
 for(const fallo of ['timeout','json inválido','página incompleta','domicilio caído']){
 await t.test(`recuperación de consulta: ${fallo}`,async()=>{
 const viejo=await preparar(),antes=await count(),originalFetch=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
 if(fallo==='timeout')throw new DOMException('Timeout sintético','TimeoutError');
 if(fallo==='json inválido')return new Response('{');
 if(fallo==='página incompleta')return Response.json([{id:cliente,nombre_completo:'Cliente Sintético'}],{headers:{'content-range':'0-0/2'}});
 if(new URL(url).pathname.endsWith('/clientes'))return originalFetch(url,options);
 return new Response('{}',{status:503});
 };
 try{assert.match(await send('inicio: 19:00; fin: 20:00'),/anulé el código anterior/);}finally{globalThis.fetch=originalFetch;}
 assert.match(await send('CONFIRMAR '+viejo),/no es válida/);assert.equal(await count(),antes);
 await send('cancelar');
 });
 }
 await t.test('si falla guardar la recuperación no afirma que anuló el código',async()=>{
 const viejo=await preparar(),antes=await count(),originalFetch=globalThis.fetch;
 const m=await mensaje('inicio: 19:00; fin: 20:00');let intentos=0;
 globalThis.fetch=async()=>new Response('{}',{status:503});
 try{await assert.rejects(dialogarAgenda(c,m,m.texto,async(cc,r,q)=>{
 if(q.p_accion==='guardar'){intentos++;throw Error('base no disponible');}
 return rpc(cc,r,q);
 }),/base no disponible/);}finally{globalThis.fetch=originalFetch;}
 assert.equal(intentos,1);assert.equal(await count(),antes);
 // La fase previa ya anuló el código, aunque falle la recuperación posterior.
 assert.equal((await db.query('select vigente from laso_agenda_privada.codigos where codigo=$1',[viejo])).rows[0].vigente,false);
 await send('cancelar');
 });
 await t.test('respuesta perdida después del commit no dispara una segunda escritura',async()=>{
 await preparar();const antes=await count();const m=await mensaje('inicio: 19:00; fin: 20:00');let escrituras=0;
 await assert.rejects(dialogarAgenda(c,m,m.texto,async(cc,r,q)=>{
 const result=await rpc(cc,r,q);
 if(q.p_accion==='guardar'){escrituras++;throw Error('respuesta perdida sintética');}
 return result;
 }),/respuesta perdida/);
 assert.equal(escrituras,1);assert.equal(await count(),antes);
 const sesion=(await db.query('select sesion from laso_agenda_privada.sesiones')).rows[0].sesion;
 assert.equal(sesion.campos.inicio,'19:00');
 assert.equal((await db.query('select count(*)::int n from laso_agenda_privada.codigos where vigente')).rows[0].n,1);
 await send('cancelar');
 });
 for(const tipo of ['texto','audio'])for(const correccion of ['inicio: 13:00; inicio: 14:00','fecha: 31/02/2027','inicio: 23:00; fin: 10:00','mejor a otra hora']){
 await t.test(`corrección no confirmable (${tipo}): ${correccion}`,async()=>{
 const viejo=await preparar();const antes=await count();
 const respuesta=await send(correccion,tipo);
 assert.doesNotMatch(respuesta,/CONFIRMAR [a-f0-9]{8}/);
 const fila=(await db.query('select vigente,consumido from laso_agenda_privada.codigos where codigo=$1',[viejo])).rows[0];
 assert.equal(fila.vigente,false);assert.equal(fila.consumido,false);
 assert.match(await send('CONFIRMAR '+viejo),/no es válida/);
 assert.equal(await count(),antes);
 await send('cancelar');
 });
 }
 await t.test('rol de producción: bloqueo exige permiso de columna sin permitir editar autorización',async()=>{
 await db.exec('alter table bot_accesos add updated_at timestamptz; grant select on bot_accesos,perfiles,bot_borradores to service_role; grant update on perfiles to service_role');
 const m=await mensaje('Agendame');const q={p_numero:m.numero,p_version:1,p_evento:m.evento_id,p_accion:'leer'};
 await db.exec('set role service_role');
 await assert.rejects(rpc(c,'rpc/laso_agenda_conversar',q),e=>e.code==='42501');
 await db.exec('reset role; grant update(updated_at) on bot_accesos to service_role; set role service_role');
 assert.equal((await rpc(c,'rpc/laso_agenda_conversar',q)).estado,'ok');
 for(const col of ['activo','version','permisos','numero','perfil_id','id'])assert.equal((await db.query("select has_column_privilege('service_role','bot_accesos',$1,'UPDATE') permitido",[col])).rows[0].permitido,false);
 await db.exec('reset role');
 });
 await t.test('rol interno prepara y confirma con permisos de columnas y bloqueos limitados',async()=>{
 await db.exec(`alter table clientes add updated_at timestamptz;alter table direcciones_clientes add updated_at timestamptz;
 grant select(id,nombre_completo,activo) on clientes to service_role;
 grant select(id,cliente_id,alias,direccion_completa,activo) on direcciones_clientes to service_role;
 grant insert on bot_borradores to service_role;
 grant select,insert on laso_turnos_confirmacion to service_role;grant update(orden_id) on laso_turnos_confirmacion to service_role;
 grant select(id,numero_orden,titulo,fecha_programada,hora_inicio,hora_fin,estado) on ordenes to service_role;
 grant insert(cliente_id,direccion_cliente_id,titulo,fecha_programada,hora_inicio,hora_fin,estado,created_by,direccion_snapshot) on ordenes to service_role;
 grant usage on sequence ordenes_numero_orden_seq to service_role;set role service_role`);
 const pedido='Agendame; cliente: Cliente Sintético; dirección: Casa; trabajo: Reparación sintética; fecha: mañana; inicio: 21:00; fin: 22:00';
 await assert.rejects(send(pedido),e=>e.code==='42501');
 await db.exec('reset role;grant update(updated_at) on clientes,direcciones_clientes to service_role;set role service_role');
 const body=await send(pedido);assert.match(body,/Turno preparado/);
 const codigo=body.match(/CONFIRMAR ([a-f0-9]{8})/)[1];assert.match(await send('CONFIRMAR '+codigo),/registrado correctamente/);
 assert.equal(await count(),5);await db.exec('reset role');
 });
 await t.test('rol público no puede leer sesión ni ejecutar la RPC',async()=>{
 await db.exec('set role anon');await assert.rejects(db.query('select * from laso_agenda_privada.sesiones'));await assert.rejects(db.query("select laso_agenda_conversar('+5493512143961',1,'x','leer')"));await db.exec('reset role');
 });
 }finally{globalThis.fetch=original;await db.close();}
});
