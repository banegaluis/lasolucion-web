import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
test('clientes: receptor firmado, páginas explícitas y privacidad',async()=>{
 const original={fetch:globalThis.fetch,Deno:globalThis.Deno,info:console.info,warn:console.warn};
 let handler,transcripcion='',permitido=true,seq=0;const eventos=new Set(),replies=[],rutas=[];let revocarTrasLectura=false,lecturas=0;
 const env={WHATSAPP_BOT_MODO:'interno',WHATSAPP_APP_SECRET:'sintetica',WHATSAPP_VERIFY_TOKEN:'local',WHATSAPP_PHONE_NUMBER_ID:'1431267843408523',SUPABASE_URL:'https://local.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'local',WHATSAPP_ACCESS_TOKEN:'local',GROQ_API_KEY:'local'};
 globalThis.Deno={env:{get:k=>env[k]},serve:h=>handler=h};console.info=console.warn=()=>{};
 globalThis.fetch=async(url,opts={})=>{
  const u=new URL(url);
  if(u.hostname==='api.groq.com')return Response.json({text:transcripcion});
  if(u.hostname==='lookaside.fbsbx.com')return new Response(new Uint8Array([1,2,3]));
  if(u.hostname==='graph.facebook.com'&&u.pathname.endsWith('/123456'))return Response.json({mime_type:'audio/ogg',file_size:3,url:'https://lookaside.fbsbx.com/local'});
  const q=JSON.parse(opts.body||'{}');rutas.push(u.pathname);
  if(u.hostname==='graph.facebook.com'){assert.equal(q.to,'543512143961');assert.equal(u.pathname,'/v27.0/1431267843408523/messages');replies.push(q.text.body);return Response.json({messages:[{id:'sintetico'}]});}
  assert.equal(u.hostname,'local.supabase.co');
  if(u.pathname.endsWith('/rpc/bot_autorizar'))return Response.json([{acceso_id:'a',perfil_id:'p',version:1}]);
  if(u.pathname.endsWith('/bot_borradores')){if(eventos.has(q.evento_id))return Response.json([]);eventos.add(q.evento_id);return Response.json([q]);}
  if(u.pathname.endsWith('/rpc/laso_listar_clientes')){
   assert.equal(q.p_numero,'+5493512143961');assert.equal(q.p_acceso,'a');assert.equal(q.p_perfil,'p');assert.equal(q.p_version,1);
   if(!permitido)return Response.json({estado:'sin_permiso'});
   if(q.p_solo_autorizar)return Response.json({estado:'autorizado'});
   lecturas++;if(revocarTrasLectura)permitido=false;
   const filas=Array.from({length:21},(_,i)=>({numero:i+1,nombre:'Cliente '+String(i+1).padStart(2,'0'),telefono:'NO_REVELAR',saldo:'NO_REVELAR'})).slice((q.p_pagina-1)*10,q.p_pagina*10);
   return Response.json({estado:'ok',pagina:q.p_pagina,filas,hay_mas:q.p_pagina<3});
  }
  throw Error('Ruta de negocio inesperada '+u.pathname);
 };
 async function http(text,{audio=false,id='wamid.test.'+(++seq),from='5493512143961',firma=true,forwarded=false}={}){
  transcripcion=text;
  const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:env.WHATSAPP_PHONE_NUMBER_ID},messages:[{from,id,timestamp:String(Math.floor(Date.now()/1000)),type:audio?'audio':'text',...(audio?{audio:{id:'123456'},context:{forwarded}}:{text:{body:text}})}]}}]}]});
  const signature=createHmac('sha256','sintetica').update(raw).digest('hex');
  return handler(new Request('https://local.invalid',{method:'POST',body:raw,headers:{'x-hub-signature-256':'sha256='+(firma?signature:'0'.repeat(64))}}));
 }
 try{
  await import('../supabase/releases/consulta-carpeta/index.js');
  for(const audio of [false,true]){
   await http('Laso, listame los clientes',{audio});
   assert.match(replies.at(-1),/1 \| Cliente 01/);assert.doesNotMatch(replies.at(-1),/NO_REVELAR|saldo|teléfono/);
   assert.equal(replies.at(-1).split('\n').filter(x=>/^\d+ \|/.test(x)).length,10);
   await http('Listado de clientes página 2',{audio});assert.match(replies.at(-1),/11 \| Cliente 11/);
   await http('Listado de clientes página 3',{audio});assert.match(replies.at(-1),/21 \| Cliente 21/);assert.match(replies.at(-1),/Fin del listado/);
  }
  for(const audio of [false,true]) for(const frase of ['Consultar clientes','Mostrame los clientes','Ver clientes','Revisar clientes','Listar clientes']) {
   permitido=false;const prev=lecturas;
   await http(frase,{audio});assert.match(replies.at(-1),/permiso/);assert.equal(lecturas,prev);assert.doesNotMatch(replies.at(-1),/Cliente 01/);
   permitido=true;await http(frase,{audio});assert.match(replies.at(-1),/1 \| Cliente 01/);
   revocarTrasLectura=true;await http(frase,{audio});assert.match(replies.at(-1),/permiso/);assert.doesNotMatch(replies.at(-1),/Cliente 01/);
   revocarTrasLectura=false;permitido=true;
  }
  await http('Listado de clientes',{id:'wamid.duplicado'});const n=replies.length,antes=lecturas;
  await http('Listado de clientes',{id:'wamid.duplicado'});assert.equal(replies.length,n);assert.equal(lecturas,antes);
  assert.equal((await http('Listado de clientes',{firma:false})).status,403);
  await http('Listado de clientes',{from:'5493510000000'});
  await http('Listado de clientes',{audio:true,forwarded:true});assert.equal(replies.length,n);assert.equal(lecturas,antes);
  permitido=false;await http('Listado de clientes');assert.match(replies.at(-1),/permiso/);assert.equal(lecturas,antes);
  permitido=true;revocarTrasLectura=true;await http('Listado de clientes',{audio:true});assert.match(replies.at(-1),/permiso/);assert.doesNotMatch(replies.at(-1),/Cliente 01/);
  // Sin cursor verificado no adivina página ni recupera nombres del historial.
  await http('siguiente');assert.match(replies.at(-1),/página 1/);assert.equal(lecturas,antes+1);
  assert.ok(rutas.every(r=>['/rest/v1/rpc/bot_autorizar','/rest/v1/bot_borradores','/rest/v1/rpc/laso_listar_clientes','/v27.0/1431267843408523/messages'].includes(r)));
 }finally{globalThis.fetch=original.fetch;globalThis.Deno=original.Deno;console.info=original.info;console.warn=original.warn;}
});
