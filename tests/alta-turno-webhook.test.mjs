import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
test('alta con turno pendiente por receptor firmado y transcripción sintética',async()=>{
 const original={fetch:globalThis.fetch,Deno:globalThis.Deno,info:console.info,warn:console.warn};
 let alta=null,confirmaciones=0,resultadoAlta='registrado',respuestaConfirmacion=undefined;const sesion={campos:{fecha:'2026-12-19',inicio:'10:00',fin:'11:00',trabajo:'Revisar calefón'},duracionMin:60};const copia=structuredClone(sesion);
 let handler,transcripcion='',permitido=true,seq=0;const eventos=new Set(),replies=[],rutas=[];let cambioTrasBorrador=null,version=1,estadoBorrador=null;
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
  if(u.pathname.endsWith('/rpc/bot_autorizar'))return Response.json(permitido?[{acceso_id:'a',perfil_id:'p',version}]:[]);
  if(u.pathname.endsWith('/bot_borradores')){if(eventos.has(q.evento_id))return Response.json([]);eventos.add(q.evento_id);return Response.json([q]);}
  if(u.pathname.endsWith('/rpc/laso_agenda_conversar')){assert.equal(q.p_accion,'leer');return Response.json({estado:'ok',revision:1,sesion});}
  if(u.pathname.endsWith('/laso_altas_pendientes')){
   assert.notEqual(opts.method,'POST','El receptor no debe insertar borradores directamente');
   return Response.json(alta?[alta]:[]);
  }
  if(u.pathname.endsWith('/rpc/laso_reemplazar_borrador_cliente')){
   assert.equal(q.p_base,alta?.id||null);
   if(estadoBorrador==='fallo')return Response.json({error:'local'},{status:503});
   if(estadoBorrador==='ausente')return Response.json({code:'PGRST202'},{status:404});
   if(estadoBorrador==='codigo_distinto')return Response.json({estado:'preparado',id:'sintetico',codigo:q.p_codigo==='abcdef01'?'abcdef02':'abcdef01'});
   if(estadoBorrador==='sin_identidad')return Response.json({estado:'preparado',codigo:q.p_codigo});
   if(estadoBorrador==='respuesta_vacia')return Response.json(null);
   if(estadoBorrador&&estadoBorrador!=='respuesta_perdida')return Response.json({estado:estadoBorrador});
   alta={id:crypto.randomUUID(),datos:q.p_datos,codigo:q.p_codigo,version_acceso:version,creado:new Date().toISOString()};
   if(estadoBorrador==='respuesta_perdida')throw new TypeError('Fallo de transporte sintético después de persistir');
   if(cambioTrasBorrador==='revocar')permitido=false;
   if(cambioTrasBorrador==='version')version++;
   return Response.json({estado:'preparado',id:alta.id,codigo:alta.codigo});
  }
  if(u.pathname.endsWith('/rpc/laso_confirmar_cliente')){confirmaciones++;return Response.json(respuestaConfirmacion===undefined?{estado:resultadoAlta,...(resultadoAlta==='registrado'?{cliente_id:'00000000-0000-4000-8000-000000000001'}:{})}:respuestaConfirmacion);}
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
  for(const inicio of ['Laso, cargame un cliente nuevo','Crear cliente','Laso crear cliente','Dame de alta un cliente'])for(const audio of [false,true]){
   alta=null;const antes=confirmaciones;
   await http(inicio,{audio});assert.match(replies.at(-1),/nombre y apellido/);
   const vacia=structuredClone(alta);
   await http('sí',{audio});assert.match(replies.at(-1),/nombre y apellido|en texto/);assert.deepEqual(alta,vacia);
   await http('Rita Prueba',{audio});assert.match(replies.at(-1),/teléfono/);
   await http('3510000123',{audio});assert.match(replies.at(-1),/CONFIRMAR ALTA/);
   assert.equal(confirmaciones,antes);assert.deepEqual(sesion,copia);
   assert.equal(alta.datos.domicilio_pendiente,true);
   assert.match(replies.at(-1),/Dirección: pendiente/);
   const codigoAnterior=alta.codigo;
   await http('teléfono: 3510000124',{audio});
   assert.equal(alta.datos.telefono,'3510000124');assert.equal(alta.datos.nombre,'Rita');
   assert.notEqual(alta.codigo,codigoAnterior);
   await http('CONFIRMAR ALTA '+codigoAnterior);assert.equal(confirmaciones,antes);
   assert.match(replies.at(-1),/resumen vigente/);
   const resumen=structuredClone(alta);
   for(const texto of ['sí','confirmo','CONFIRMAR ALTA']){
    await http(texto,{audio});assert.match(replies.at(-1),/CONFIRMAR ALTA/);
    assert.deepEqual(alta,resumen);assert.deepEqual(sesion,copia);assert.equal(confirmaciones,antes);
   }
   await http('CONFIRMAR ALTA '+alta.codigo,{audio:true});assert.equal(confirmaciones,antes);
   const id='wamid.confirmacion.'+(++seq);
   await http('CONFIRMAR ALTA '+alta.codigo,{id});assert.equal(confirmaciones,antes+1);
   assert.match(replies.at(-1),/cliente: Rita Prueba/);assert.match(replies.at(-1),/propia confirmación/);
   await http('CONFIRMAR ALTA '+alta.codigo,{id});assert.equal(confirmaciones,antes+1);
   assert.deepEqual(sesion,copia);
  }
  // Un conflicto o una RPC ausente/fallida no publican un nuevo código ni cancelan el alta.
  for(const estado of ['reemplazado','vencido','denegado','evento_reutilizado','fallo','ausente','codigo_distinto','sin_identidad','respuesta_vacia'])for(const audio of [false,true]){
   await http('Laso, cargame a Rita Prueba, teléfono 3510000123');
   const antes=structuredClone(alta),n=confirmaciones;estadoBorrador=estado;
   await http('teléfono: 3510000124',{audio});
   assert.deepEqual(alta,antes);assert.equal(confirmaciones,n);assert.deepEqual(sesion,copia);
   assert.doesNotMatch(replies.at(-1),/CONFIRMAR ALTA|Cliente guardado|Cliente pendiente/);
   await http('Cancelar alta',{audio});assert.deepEqual(alta,antes);
   assert.doesNotMatch(replies.at(-1),/Descarté|CONFIRMAR ALTA/);
   estadoBorrador=null;
   // Recuperada la dependencia, el siguiente evento puede corregir sin perder el turno.
   await http('teléfono: 3510000124',{audio});
   assert.equal(alta.datos.nombre,antes.datos.nombre);
   assert.equal(alta.datos.telefono,'3510000124');assert.notEqual(alta.codigo,antes.codigo);
   assert.ok(replies.at(-1).includes(alta.codigo));assert.equal(confirmaciones,n);assert.deepEqual(sesion,copia);
  }
  // Una respuesta perdida puede dejar borrador persistido; no equivale a ausencia de escritura.
  for(const audio of [false,true]){
   await http('Laso, cargame a Rita Prueba, teléfono 3510000123');
   const anterior=structuredClone(alta),n=confirmaciones;
   const id='wamid.perdida.'+(++seq);estadoBorrador='respuesta_perdida';
   await http('teléfono: 3510000124',{audio,id});
   const persistido=structuredClone(alta);
   assert.notEqual(persistido.id,anterior.id);assert.equal(persistido.datos.telefono,'3510000124');
   assert.doesNotMatch(replies.at(-1),/CONFIRMAR ALTA|Cliente guardado/);
   assert.equal(replies.at(-1).includes(persistido.codigo),false);
   assert.equal(confirmaciones,n);assert.deepEqual(sesion,copia);
   estadoBorrador=null;
   const respuestas=replies.length;
   await http('teléfono: 3510000124',{audio,id});
   assert.deepEqual(alta,persistido);assert.equal(replies.length,respuestas);
   await http('CONFIRMAR ALTA '+anterior.codigo);assert.equal(confirmaciones,n);
   await http('teléfono: 3510000125',{audio});
   assert.equal(alta.datos.nombre,persistido.datos.nombre);assert.equal(alta.datos.telefono,'3510000125');
   assert.notEqual(alta.codigo,persistido.codigo);assert.ok(replies.at(-1).includes(alta.codigo));
   assert.equal(confirmaciones,n);assert.deepEqual(sesion,copia);
  }
  // Una respuesta de confirmación incompleta o ambigua no acredita un cliente guardado.
  const registrado={estado:'registrado',cliente_id:'00000000-0000-4000-8000-000000000001'};
  for(const respuesta of [null,[],{},'registrado',{estado:'registrado'},
   ...[null,'',123,'sintetico',{},[]].map(cliente_id=>({estado:'registrado',cliente_id})),
   [registrado,registrado],[null]]){
   await http('Laso, cargame a Rita Prueba, teléfono 3510000123');
   const pendiente=structuredClone(alta),n=confirmaciones;
   respuestaConfirmacion=respuesta;
   const id='wamid.confirmacion.incompleta.'+(++seq);
   await http('CONFIRMAR ALTA '+alta.codigo,{id});
   assert.equal(confirmaciones,n+1);assert.deepEqual(alta,pendiente);assert.deepEqual(sesion,copia);
   assert.match(replies.at(-1),/Revisá el CRM antes de reintentar/);
   assert.doesNotMatch(replies.at(-1),/Cliente guardado|Para retomar|Para asignarle/);
   await http('CONFIRMAR ALTA '+alta.codigo,{id});assert.equal(confirmaciones,n+1);
   respuestaConfirmacion=undefined;
  }
  // El contrato admite un objeto JSON o una única fila, ambos con UUID de cliente.
  for(const respuesta of [registrado,[registrado]]){
   await http('Laso, cargame a Rita Prueba, teléfono 3510000123');
   respuestaConfirmacion=respuesta;const n=confirmaciones;
   await http('CONFIRMAR ALTA '+alta.codigo);
   assert.equal(confirmaciones,n+1);assert.match(replies.at(-1),/Cliente guardado/);
   assert.deepEqual(sesion,copia);respuestaConfirmacion=undefined;
  }
  // Rechazos del CRM no consumen ni reescriben el borrador en el receptor.
  for(const estado of ['cliente_existente','incompleto','vencido','no_autorizado']){
   resultadoAlta=estado;
   await http('Laso, cargame a Rita Prueba, teléfono 3510000123');
   const pendiente=structuredClone(alta),antes=confirmaciones;
   const id='wamid.rechazo.'+(++seq);
   await http('CONFIRMAR ALTA '+alta.codigo,{id});
   assert.equal(confirmaciones,antes+1);assert.deepEqual(alta,pendiente);assert.deepEqual(sesion,copia);
   assert.doesNotMatch(replies.at(-1),/Cliente guardado|Para retomar/);
   await http('CONFIRMAR ALTA '+alta.codigo,{id});assert.equal(confirmaciones,antes+1);
   // Una corrección posterior conserva identidad y turno, y exige un nuevo código escrito.
   await http('teléfono: 3510000124',{audio:true});
   assert.equal(alta.datos.nombre,'Rita');assert.equal(alta.datos.telefono,'3510000124');
   assert.notEqual(alta.codigo,pendiente.codigo);assert.deepEqual(sesion,copia);
   resultadoAlta='registrado';
   await http('CONFIRMAR ALTA '+pendiente.codigo);assert.equal(confirmaciones,antes+1);
   await http('CONFIRMAR ALTA '+alta.codigo);assert.equal(confirmaciones,antes+2);
   assert.match(replies.at(-1),/Cliente guardado/);assert.deepEqual(sesion,copia);
  }
  for(const audio of [false,true]){
   await http('Laso, cargame a Rita Prueba, teléfono 3510000123');
   const codigo=alta.codigo,antes=confirmaciones;
   await http('Cancelar alta',{audio});assert.match(replies.at(-1),/Descarté el alta/);
   assert.equal(alta.datos.cancelado,true);assert.deepEqual(sesion,copia);
   const cancelada=structuredClone(alta);
   await http('CONFIRMAR ALTA '+codigo);assert.match(replies.at(-1),/No tengo un alta/);
   assert.equal(confirmaciones,antes);assert.deepEqual(alta,cancelada);
   await http('Cancelar alta');assert.match(replies.at(-1),/No hay un alta/);
   assert.deepEqual(alta,cancelada);assert.deepEqual(sesion,copia);
   await http('Crear cliente');assert.equal(alta.datos.cancelado,undefined);
   assert.equal(alta.datos.nombre,undefined);assert.equal(alta.datos.telefono,undefined);
   await http('CONFIRMAR ALTA '+codigo);assert.equal(confirmaciones,antes);
   assert.deepEqual(sesion,copia);
  }
  // La autorización final se evalúa después de preparar el borrador, antes de enviar.
  for(const cambio of ['revocar','version']){
   permitido=true;version=1;cambioTrasBorrador=cambio;alta=null;
   const n=replies.length,antes=confirmaciones;
   await http('Laso, cargame a Rita Prueba, teléfono 3510000123');
   assert.ok(alta);assert.equal(alta.version_acceso,1);
   assert.equal(replies.length,n);assert.equal(confirmaciones,antes);assert.deepEqual(sesion,copia);
  }
  cambioTrasBorrador=null;permitido=false;version=1;
  const eventosAntes=eventos.size,altaAntes=structuredClone(alta),respuestasAntes=replies.length;
  await http('Crear cliente');
  assert.equal(eventos.size,eventosAntes);assert.deepEqual(alta,altaAntes);assert.equal(replies.length,respuestasAntes);
  permitido=true;
  const n=replies.length;
  assert.equal((await http('Crear cliente',{firma:false})).status,403);
  await http('Crear cliente',{from:'5493510000000'});
  await http('Crear cliente',{audio:true,forwarded:true});assert.equal(replies.length,n);
 }finally{globalThis.fetch=original.fetch;globalThis.Deno=original.Deno;console.info=original.info;console.warn=original.warn;}
});
