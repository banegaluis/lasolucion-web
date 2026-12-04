import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
test('paquete de producción prepara y confirma turno; bloquea ajenos y firma inválida',async()=>{
 const original={fetch:globalThis.fetch,Deno:globalThis.Deno};let handler;const env={WHATSAPP_BOT_MODO:'interno',WHATSAPP_APP_SECRET:'local',WHATSAPP_VERIFY_TOKEN:'local',WHATSAPP_PHONE_NUMBER_ID:'1431267843408523',SUPABASE_URL:'https://local.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'local',WHATSAPP_ACCESS_TOKEN:'local'};
 const replies=[],writes=[];let calls=0;const auth={acceso_id:'a',perfil_id:'p',version:1};let draft;
 const response=(v,headers={})=>new Response(JSON.stringify(v),{headers});
 globalThis.Deno={env:{get:k=>env[k]},serve:f=>handler=f};
 globalThis.fetch=async(url,op={})=>{calls++;const u=new URL(url);const b=op.body?JSON.parse(op.body):null;
 if(u.pathname.endsWith('/bot_autorizar'))return response([auth]);
 if(u.pathname.endsWith('/bot_borradores'))return response([{evento_id:b.evento_id}]);
 if(u.pathname.endsWith('/clientes'))return response([{id:'c',nombre_completo:'Cliente Sintético'}],{'content-range':'0-0/1'});
 if(u.pathname.endsWith('/direcciones_clientes'))return response([{id:'d',alias:'Taller',direccion_completa:'Domicilio sintético'}],{'content-range':'0-0/1'});
 if(u.pathname.endsWith('/laso_turnos_confirmacion')){draft=b;writes.push(b);return response(null);}
 if(u.pathname.endsWith('/laso_confirmar_turno')){assert.equal(b.p_codigo,draft.codigo);writes.push(b);return response({estado:'registrado',numero:123});}
 if(u.pathname.endsWith('/messages')){assert.equal(b.to,'543512143961');replies.push(b.text.body);return response({messages:[{id:'local'}]});}
 throw Error('Red no permitida');};
 const send=async(text,from='5493512143961',valid=true)=>{const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:env.WHATSAPP_PHONE_NUMBER_ID},messages:[{from,id:'wamid.local.'+calls,timestamp:String(Date.now()/1000),type:'text',text:{body:text}}]}}]}]});return handler(new Request('https://local/',{method:'POST',body:raw,headers:{'x-hub-signature-256':'sha256='+(valid?createHmac('sha256','local').update(raw).digest('hex'):'0'.repeat(64))}}));};
 try{await import('../supabase/releases/agenda-inmediata/index.js');
 assert.equal((await send('Agendame','5493510000000')).status,200);assert.equal(calls,0);
 assert.equal((await send('Agendame',undefined,false)).status,403);assert.equal(calls,0);
 await send('Agendame');assert.match(replies.at(-1),/Me falta precisar/);assert.equal(writes.length,0);
 await send('Agendame; cliente: Cliente Sintético; dirección: Taller; trabajo: Revisión; fecha: mañana; inicio: tres y media de la tarde; fin: cinco de la tarde');assert.match(replies.at(-1),/todavía no registrado/);assert.equal(writes.length,1);assert.equal(draft.inicio,'15:30');assert.equal(draft.fin,'17:00');assert.match(replies.at(-1),/15:30 a 17:00/);
 await send('CONFIRMAR '+draft.codigo);assert.match(replies.at(-1),/Orden #123/);assert.equal(writes.length,2);
 }finally{globalThis.fetch=original.fetch;globalThis.Deno=original.Deno;}
});
