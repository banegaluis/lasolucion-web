import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';

test('receptor publicado omite audio reenviado antes de cualquier I/O externo',async t=>{
 const original={fetch:globalThis.fetch,Deno:globalThis.Deno,info:console.info,warn:console.warn};
 let handler,calls=0;const logs=[];
 const env={WHATSAPP_BOT_MODO:'interno',WHATSAPP_APP_SECRET:'solo-prueba-local',WHATSAPP_VERIFY_TOKEN:'local',WHATSAPP_PHONE_NUMBER_ID:'1431267843408523',SUPABASE_URL:'https://local.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'local',WHATSAPP_ACCESS_TOKEN:'local',GROQ_API_KEY:'local'};
 globalThis.Deno={env:{get:k=>env[k]},serve:f=>handler=f};
 globalThis.fetch=async()=>{calls++;throw Error('Ninguna red permitida');};
 console.info=console.warn=(...x)=>logs.push(x.join(' '));
 const send=async(context,valid=true)=>{
 const body=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:env.WHATSAPP_PHONE_NUMBER_ID},messages:[{from:'5493512143961',id:'wamid.sintetico.reenviado',timestamp:String(Math.floor(Date.now()/1000)),type:'audio',audio:{id:'123456789'},context}]}}]}]});
 const hash=createHmac('sha256',env.WHATSAPP_APP_SECRET).update(body).digest('hex');
 return handler(new Request('https://local.invalid/',{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+(valid?hash:'0'.repeat(64))}}));
 };
 try{
 await import('../supabase/releases/agenda-inmediata/index.js');
 for(const context of [{forwarded:true},{frequently_forwarded:true},{forwarded:false,frequently_forwarded:true}])await t.test('reenvío firmado '+JSON.stringify(context),async()=>{
 const r=await send(context);assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,recibidos:0,omitidos:0});assert.equal(calls,0);
 });
 await t.test('marcas malformadas tampoco activan proveedores',async()=>{
 for(const context of [{forwarded:'true'},{frequently_forwarded:1},{forwarded:null}]){assert.equal((await send(context)).status,200);assert.equal(calls,0);}
 });
 await t.test('firma falsa sigue rechazada antes de procesar contexto',async()=>{assert.equal((await send({forwarded:true},false)).status,403);assert.equal(calls,0);});
 await t.test('registro diagnóstico no reproduce identificadores privados del audio',()=>{
 assert.ok(!logs.join('\n').includes('wamid.sintetico.reenviado'));assert.ok(!logs.join('\n').includes('123456789'));assert.ok(!logs.join('\n').includes('5493512143961'));
 });
 }finally{Object.assign(globalThis,{fetch:original.fetch,Deno:original.Deno});console.info=original.info;console.warn=original.warn;}
});
