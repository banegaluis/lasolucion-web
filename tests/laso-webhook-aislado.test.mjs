import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';

test('receptor completo con red sustituida y secretos exclusivamente locales',async t=>{
 const originales={fetch:globalThis.fetch,Deno:globalThis.Deno,info:console.info,warn:console.warn};
 const env={WHATSAPP_BOT_MODO:'interno',GROQ_API_KEY:'groq-local-sin-valor',WHATSAPP_APP_SECRET:'clave-local-sin-valor',WHATSAPP_VERIFY_TOKEN:'verificacion-local',WHATSAPP_PHONE_NUMBER_ID:'1431267843408523',SUPABASE_URL:'https://prueba-local.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'rol-local-sin-valor',WHATSAPP_ACCESS_TOKEN:'token-local-sin-valor'};
 let handler, llamadas, logs, eventos, autorizaciones, escenario;
 const identidad={acceso_id:'acceso-local',perfil_id:'perfil-local',version:1};
 const reset=(config={})=>{llamadas=[];logs=[];eventos=new Set();autorizaciones=0;escenario=config;};
 const respuesta=(data,status=200)=>new Response(JSON.stringify(data),{status});
 globalThis.Deno={env:{get:k=>env[k]},serve:fn=>{handler=fn;}};
 console.info=console.warn=(...args)=>logs.push(args.join(' '));
 // Lista cerrada de rutas: no existe fallback a fetch real.
 globalThis.fetch=async(url,op={})=>{
  const u=new URL(url);llamadas.push({url:u.href,metodo:op.method,redirect:op.redirect,payload:typeof op.body==='string'?JSON.parse(op.body):null});
  if(u.origin==='https://prueba-local.supabase.co'&&u.pathname==='/rest/v1/rpc/bot_autorizar'){
   if(escenario.redireccionAutorizacion)throw new TypeError('Redirección rechazada localmente');
   autorizaciones++;return respuesta(escenario.sinPermiso||autorizaciones===escenario.revocarEn?[]:[identidad]);
  }
  if(u.origin==='https://prueba-local.supabase.co'&&u.pathname==='/rest/v1/bot_borradores'){
   if(escenario.falloDB)return respuesta({code:'error-local'},503);
   const b=JSON.parse(op.body);if(eventos.has(b.evento_id))return respuesta([]);
   eventos.add(b.evento_id);return respuesta([{evento_id:b.evento_id}]);
  }
  if(escenario.transcripcion&&u.origin==='https://graph.facebook.com'&&u.pathname==='/v27.0/123456789')return respuesta({mime_type:'audio/ogg',file_size:3,url:'https://lookaside.fbsbx.com/audio-local'});
  if(escenario.transcripcion&&u.href==='https://lookaside.fbsbx.com/audio-local')return new Response(new Uint8Array([1,2,3]));
  if(escenario.transcripcion&&u.href==='https://api.groq.com/openai/v1/audio/transcriptions'){
   assert.ok(op.body instanceof FormData);assert.equal(op.body.get('language'),'es');
   return respuesta({text:escenario.transcripcion});
  }
  if(u.origin==='https://graph.facebook.com'&&u.pathname==='/v27.0/1431267843408523/messages'){
   if(escenario.timeout)throw new DOMException('dato-local-no-publicar','TimeoutError');
   return escenario.rechazo?respuesta({error:{code:190,error_subcode:463,message:'dato-local-no-publicar'}},401):respuesta({messages:[{id:'wamid.local.respuesta'}]});
  }
  throw new Error('Ruta no habilitada en la prueba aislada');
 };
 const enviar=async({from='5493512143961',phone='1431267843408523',firma=true,transformar=x=>x}={})=>{
  const body=JSON.stringify(transformar({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:phone},messages:[{from,id:'wamid.local.entrada',timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:'Hola'}}]}}]}]}));
  const hash=createHmac('sha256',env.WHATSAPP_APP_SECRET).update(body).digest('hex');
  return handler(new Request('https://webhook.local/',{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+(firma?hash:'0'.repeat(64))}}));
 };
 const envios=()=>llamadas.filter(x=>new URL(x.url).pathname.endsWith('/messages'));
 try{
  await import('../supabase/functions/laso-privado/index.js');
  await t.test('saludo firmado recorre autorización y borrador y responde solo al destino fijo',async()=>{
   reset();const r=await enviar();assert.equal(r.status,200);assert.equal(autorizaciones,3);assert.equal(eventos.size,1);assert.equal(envios().length,1);
   assert.equal(envios()[0].payload.to,'543512143961');assert.match(envios()[0].payload.text.body,/Hola/);assert.ok(logs.some(x=>x.includes('aceptado_por_meta')));
  });
  await t.test('firma inválida, remitente ajeno y otro phone_id nunca llegan a la red',async()=>{
   for(const config of [{firma:false},{from:'5493510000000'},{phone:'99999999'}]){
    reset();const r=await enviar(config);assert.equal(r.status,config.firma===false?403:200);assert.equal(llamadas.length,0);
   }
  });
  await t.test('sin permiso no guarda y revocación antes de responder no envía',async()=>{
   reset({sinPermiso:true});await enviar();assert.equal(eventos.size,0);assert.equal(envios().length,0);
   for(const revocarEn of [2,3]){reset({revocarEn});await enviar();assert.equal(eventos.size,1);assert.equal(envios().length,0);}
  });
  await t.test('duplicado de webhook no genera segunda respuesta',async()=>{
   reset();await enviar();await enviar();assert.equal(eventos.size,1);assert.equal(envios().length,1);
  });
  await t.test('rechazo Meta queda diagnosticado sin filtrar contenido',async()=>{
   reset({rechazo:true});assert.equal((await enviar()).status,200);assert.ok(logs.some(x=>x.includes('rechazo_http')&&x.includes('463')));
   assert.ok(!logs.join('\n').includes('dato-local-no-publicar'));assert.ok(!logs.join('\n').includes(env.WHATSAPP_ACCESS_TOKEN));
   // Limitación actual: no hay reenvío automático después de guardar evento.
   await enviar();assert.equal(envios().length,1);
  });
  await t.test('timeout queda diagnosticado sin reintentos ni falsa aceptación',async()=>{
   reset({timeout:true});await enviar();assert.equal(envios().length,1);assert.ok(logs.some(x=>x.includes('tiempo_agotado')));assert.ok(!logs.some(x=>x.includes('aceptado_por_meta')));
  });
  await t.test('fallo de guardado devuelve 503 y no intenta responder',async()=>{
   reset({falloDB:true});assert.equal((await enviar()).status,503);assert.equal(envios().length,0);assert.equal(eventos.size,0);
  });
  await t.test('todas las llamadas del saludo prohíben redirecciones, incluidas RPC y guardado',async()=>{
   reset();await enviar();assert.equal(llamadas.length,5);
   for(const llamada of llamadas)assert.equal(llamada.redirect,'error',llamada.url);
  });
  await t.test('redirección rechazada durante autorización corta antes de guardar o enviar',async()=>{
   reset({redireccionAutorizacion:true});const r=await enviar();assert.equal(r.status,503);
   assert.equal(llamadas.length,1);assert.equal(llamadas[0].redirect,'error');assert.equal(eventos.size,0);assert.equal(envios().length,0);
  });
  await t.test('entradas y cambios nulos no interrumpen mensajes válidos del lote',async()=>{
   reset();const r=await enviar({transformar:p=>{p.entry.unshift(null);p.entry[1].changes.unshift(null);return p;}});
   assert.equal(r.status,200);assert.equal(eventos.size,1);assert.equal(envios().length,1);
  });
  await t.test('lote firmado sin entradas utilizables no consulta ni envía',async()=>{
   reset();const r=await enviar({transformar:p=>({...p,entry:[null,{changes:[null,{},false]}]})});
   assert.equal(r.status,200);assert.equal(llamadas.length,0);assert.deepEqual(await r.json(),{ok:true,recibidos:0,omitidos:0});
  });
  await t.test('identificadores con tipos inválidos se omiten sin perder el mensaje válido',async()=>{
   for(const cambio of [{from:{toString:0}},{id:{toString:0}},{id:12345},{from:5493512143961}]){
    reset();const r=await enviar({transformar:p=>{
     const mensajes=p.entry[0].changes[0].value.messages;
     mensajes.unshift({...mensajes[0],...cambio});return p;
    }});
    assert.equal(r.status,200);assert.equal(eventos.size,1);assert.equal(envios().length,1);
    const datos=await r.json();assert.equal(datos.recibidos,1);
   }
  });
  await t.test('metadatos de teléfono mal formados no interrumpen cambios válidos',async()=>{
   for(const phone of [{toString:0},1431267843408523,null,[]]){
    reset();const r=await enviar({transformar:p=>{
     const cambios=p.entry[0].changes;const invalido=structuredClone(cambios[0]);
     invalido.value.metadata.phone_number_id=phone;cambios.unshift(invalido);return p;
    }});
    assert.equal(r.status,200);assert.equal((await r.json()).recibidos,1);assert.equal(envios().length,1);
   }
  });
  await t.test('timestamp objeto no interrumpe texto o audio válido acompañante',async()=>{
   for(const type of ['text','audio']){
    reset();const r=await enviar({transformar:p=>{
     const mensajes=p.entry[0].changes[0].value.messages;
     mensajes.unshift({...mensajes[0],type,audio:{id:'media.local.123'},timestamp:{toString:0}});return p;
    }});
    assert.equal(r.status,200);assert.equal((await r.json()).recibidos,1);assert.equal(eventos.size,1);assert.equal(envios().length,1);
   }
  });
  for(const comando of ['CONFIRMAR ALTA abcdef12','CONFIRMAR abcdef12'])await t.test(`audio transcrito no ejecuta ${comando.split(' ').slice(0,-1).join(' ')}`,async()=>{
   reset({transcripcion:comando});
   const r=await enviar({transformar:p=>{
    const m=p.entry[0].changes[0].value.messages[0];m.type='audio';delete m.text;m.audio={id:'123456789'};return p;
   }});
   assert.equal(r.status,200);assert.equal(eventos.size,1);assert.equal(envios().length,1);
   assert.ok(llamadas.some(x=>x.url==='https://api.groq.com/openai/v1/audio/transcriptions'));
   assert.ok(!llamadas.some(x=>/rpc\/laso_confirmar_/.test(x.url)));
   assert.ok(envios()[0].payload.text.body.includes(comando));
   assert.match(envios()[0].payload.text.body,/escribí/);
   assert.equal(envios()[0].payload.to,'543512143961');
  });
  const comoAudio=p=>{
   const m=p.entry[0].changes[0].value.messages[0];m.type='audio';delete m.text;m.audio={id:'123456789'};return p;
  };
  const llamadasAudio=()=>llamadas.filter(x=>/lookaside\.fbsbx\.com|api\.groq\.com|v27\.0\/123456789/.test(x.url));
  await t.test('audio ajeno o sin autorización no descarga ni transcribe',async()=>{
   reset({transcripcion:'Hola'});await enviar({from:'5493510000000',transformar:comoAudio});assert.equal(llamadas.length,0);
   for(const config of [{sinPermiso:true},{revocarEn:2}]){
    reset({...config,transcripcion:'Hola'});await enviar({transformar:comoAudio});
    assert.equal(llamadasAudio().length,0);assert.equal(envios().length,0);
   }
  });
  await t.test('audio fuera de ventana no descarga ni transcribe',async()=>{
   for(const edad of [86401,-120]){
    reset({transcripcion:'Hola'});await enviar({transformar:p=>{
     comoAudio(p);p.entry[0].changes[0].value.messages[0].timestamp=String(Math.floor(Date.now()/1000)-edad);return p;
    }});
    assert.equal(llamadasAudio().length,0);assert.equal(envios().length,0);
   }
  });
  await t.test('audio duplicado reutiliza deduplicación sin repetir transcripción',async()=>{
   reset({transcripcion:'CONFIRMAR abcdef12'});
   await enviar({transformar:comoAudio});await enviar({transformar:comoAudio});
   assert.equal(eventos.size,1);assert.equal(llamadasAudio().length,3);
   assert.equal(llamadas.filter(x=>x.url==='https://api.groq.com/openai/v1/audio/transcriptions').length,1);
   assert.equal(envios().length,1);
  });
  await t.test('apagado por defecto impide consultas y respuestas',async()=>{
   reset();delete env.WHATSAPP_BOT_MODO;assert.equal((await enviar()).status,503);assert.equal(llamadas.length,0);
  });
 }finally{globalThis.fetch=originales.fetch;console.info=originales.info;console.warn=originales.warn;if(originales.Deno===undefined)delete globalThis.Deno;else globalThis.Deno=originales.Deno;}
});
