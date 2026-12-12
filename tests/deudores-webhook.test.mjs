import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
test('deudores: receptor firmado, audio simulado, páginas, revocación y sin escrituras en Caja',async()=>{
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
  if(u.pathname.endsWith('/rpc/laso_leer_deudores')){
   assert.equal(q.p_numero,'+5493512143961');assert.equal(q.p_acceso,'a');assert.equal(q.p_perfil,'p');assert.equal(q.p_version,1);
   if(!permitido)return Response.json({estado:'sin_permiso'});
   if(q.p_solo_autorizar)return Response.json({estado:'autorizado'});
   lecturas++;if(revocarTrasLectura)permitido=false;
   const clientes=Array.from({length:21},(_,i)=>({id:'c'+i,nombre:'Cliente '+String(i+1).padStart(2,'0')}));
   const movimientos=clientes.map((c,i)=>({id:'d'+i,cliente_id:c.id,tipo:'por_cobrar',monto:100-i}));
   movimientos.push({id:'parcial',cliente_id:'c0',tipo:'cobro',deuda_id:'d0',monto:30},{id:'suelto',cliente_id:'c1',tipo:'cobro',monto:1000});
   return Response.json({estado:'ok',completo:true,clientes,movimientos});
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
   await http('Laso, listame quién me debe',{audio});
   assert.match(replies.at(-1),/Cliente 02.*99,00/);assert.doesNotMatch(replies.at(-1),/Cliente 01|1.000/);
   assert.equal(replies.at(-1).split('\n').filter(x=>/^Cliente \d/.test(x)).length,10);
   await http('Listado de deudores página 2',{audio});assert.equal(replies.at(-1).split('\n').filter(x=>/^Cliente \d/.test(x)).length,10);
   await http('Listado de deudores página 3',{audio});assert.match(replies.at(-1),/Cliente 01.*70,00/);assert.match(replies.at(-1),/Fin del listado/);
  }
  await http('Listado de deudores',{id:'wamid.duplicado'});const n=replies.length,antes=lecturas;
  await http('Listado de deudores',{id:'wamid.duplicado'});assert.equal(replies.length,n);assert.equal(lecturas,antes);
  assert.equal((await http('Listado de deudores',{firma:false})).status,403);
  await http('Listado de deudores',{from:'5493510000000'});
  await http('Listado de deudores',{audio:true,forwarded:true});assert.equal(replies.length,n);assert.equal(lecturas,antes);
  permitido=false;await http('Listado de deudores');assert.match(replies.at(-1),/permiso/);assert.equal(lecturas,antes);
  permitido=true;revocarTrasLectura=true;await http('Listado de deudores',{audio:true});assert.match(replies.at(-1),/permiso/);assert.doesNotMatch(replies.at(-1),/Cliente|99,00/);
  assert.ok(rutas.every(r=>['/rest/v1/rpc/bot_autorizar','/rest/v1/bot_borradores','/rest/v1/rpc/laso_leer_deudores','/v27.0/1431267843408523/messages'].includes(r)));
 }finally{globalThis.fetch=original.fetch;globalThis.Deno=original.Deno;console.info=original.info;console.warn=original.warn;}
});
