import {normalizarTelefono} from './contactos-alta.mjs';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const preguntas={nombre:'¿Cuál es el nombre y apellido del cliente?',direccion:'¿Cuál es su dirección completa (calle, número y localidad)?',telefono:'¿Cuál es su teléfono?'};
export function tipoCliente(texto){
 const t=norm(texto);
 // Reconocer el pedido completo: nunca disparar un alta por una mención,
 // una negación, una cita o una instrucción adicional.
 const alta=t.replace(/^(?:hola[ ,]+)?(?:(?:laso|lazo|lasso)[ ,]+)?/, '').replace(/[, ]+por favor[.!]?$/, '').replace(/[.!]$/, '').trim();
 if(/^(?:(?:quiero|necesito)\s+)?(?:crear|crea|creame|cargar|carga|cargame|registrar|registra|registrame|agregar|agrega|agregame)\s+(?:un\s+)?(?:nuevo\s+)?cliente$/.test(alta)||/^(?:cliente nuevo|nuevo cliente|alta de cliente|(?:dar|da|dame) de alta (?:a )?(?:un |una )?cliente)$/.test(alta))return {tipo:'nuevo'};
 // El nombre aportado al iniciar evita una pregunta; conserva acentos y mayúsculas.
 const inicio=String(texto||'').trim().match(/^(?:hola[ ,]+)?(?:(?:laso|lazo|lasso)[ ,]+)?(?:(?:quiero|necesito)\s+)?(?:crear|cre[aá]|cre[aá]me|cargar|carg[aá]|carg[aá]me|registrar|registr[aá]|registr[aá]me|agregar|agreg[aá]|agreg[aá]me)\s+(?:un\s+)?(?:nuevo\s+)?cliente(?:\s*:\s*|\s+)(.+?)[.!]?$/iu);
 if(inicio){
  const valor=inicio[1].trim();
  if(valor.length<=100&&/^[\p{L}][\p{L}'’ -]*$/u.test(valor)&&valor.split(/\s+/).length>=2&&valor.split(/\s+/).length<=8&&!/\b(?:y|no|sin|confirmar|confirma|agendar|agendame|crear|crea|cargar|carga|borrar|borra|eliminar|elimina|pagar|paga|pago|cobrar|cobra|enviar|envia|anotar|anota|telefono|direccion|cliente|por favor)\b/.test(norm(valor)))return {tipo:'nuevo',nombreInicial:valor};
 }
 const code=t.match(/^confirmar alta ([0-9a-f]{8})$/);if(code)return {tipo:'confirmar',codigo:code[1]};
 if(/^confirmar alta$/.test(t))return {tipo:'asentir'};
 if(/^cancelar alta$/.test(t))return {tipo:'cancelar'};
 if(/^(?:si|confirmo)$/.test(t))return {tipo:'asentir'};
 if(/^(?:nombre(?: completo)?|apellido|telefono|direccion|calle|numero|ciudad|provincia)\s*[: ]/.test(t))return {tipo:'completar'};
 return null;
}
function nombre(d,v){
 const n=v.trim().replace(/\s+/g,' ').split(' ');
 if(n.length<2||n.some(x=>!x||/\d/.test(x))){delete d.nombre;delete d.apellido;return;}
 d.nombre=n.shift();d.apellido=n.join(' ');
}
function direccion(d,v){
 const a=v.trim().match(/^(.+?)\s+(\d{1,8})(?:\s*,?\s*(.*))?$/);
 delete d.calle;delete d.numero;delete d.ciudad;delete d.provincia;
 if(!a)return;
 d.calle=a[1].trim();d.numero=a[2];
 const loc=(a[3]||'').trim().replace(/^,\s*/,'').split(',').map(x=>x.trim()).filter(Boolean);
 d.ciudad=loc[0]||'Córdoba';d.provincia=loc[1]||'Córdoba';
}
export function siguienteDatoAlta(d){
 if(Array.isArray(d.opciones_telefono)&&d.opciones_telefono.length>1&&!d.telefono)return 'seleccion';
 if(String(d.nombre||'').trim().length<2||String(d.apellido||'').trim().length<2)return 'nombre';
 if(!d.domicilio_pendiente&&(String(d.calle||'').trim().length<2||!/^\d{1,8}$/.test(d.numero||'')||String(d.ciudad||'').trim().length<2||String(d.provincia||'').trim().length<2))return 'direccion';
 if(!/^\d{10,15}$/.test(d.telefono||''))return 'telefono';
 return null;
}
export function extraerAlta(texto,base={}){
 const d={...base,solo_cliente:true,guiada:true};delete d.listo;delete d.pregunta;
 // Una dirección libre que empieza con Calle no es una corrección del campo calle.
 const entrada=String(texto||'').trim();
 const direccionLibre=base.pregunta==='direccion'&&!/[;:\n]/.test(entrada)&&/^calle\s+.+\s+\d{1,8}(?:\s*,.*)?$/i.test(entrada);
 for(const piece of (direccionLibre?'dirección: '+entrada:entrada).split(/[;\n]/)){
  const m=piece.trim().match(/^(nombre(?: completo)?|apellido|tel[eé]fono|direcci[oó]n|calle|n[uú]mero|ciudad|provincia)\s*(?::|\s)\s*(.+)$/i);
  if(!m)continue;
  const k=norm(m[1]),v=m[2].trim().slice(0,180);
  if(k==='nombre'||k==='nombre completo')nombre(d,v);
  else if(k==='direccion')direccion(d,v);
  else if(k==='telefono'){d.telefono=d.domicilio_pendiente?(normalizarTelefono(v)||''):v.replace(/\D/g,'');delete d.opciones_telefono;}
  else d[k]=v;
 }
 const campo=siguienteDatoAlta(d);d.pregunta=campo;d.listo=!campo;return {datos:d,faltan:campo?[campo]:[]};
}
async function get(c,table,params){
 const r=await fetch(c.supabaseUrl+'/rest/v1/'+table+'?'+new URLSearchParams(params),{headers:{apikey:c.role,authorization:'Bearer '+c.role},redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error('read failed');return await r.json();
}
async function cabezaAlta(c,m){
 const rows=await get(c,'laso_altas_pendientes',{select:'id,datos,creado,codigo,orden_id,cliente_id',acceso_id:'eq.'+m.acceso_id,perfil_id:'eq.'+m.perfil_id,version_acceso:'eq.'+m.version_acceso,order:'creado.desc,id.desc',limit:'1'});
 return rows[0]||null;
}
function vigenteAlta(b){
 const edad=Date.now()-Date.parse(b?.creado);return b&&b.datos?.solo_cliente&&!b.datos.cancelado&&!b.cliente_id&&!b.orden_id&&Number.isFinite(edad)&&edad>=0&&edad<=1800000?b:null;
}
async function agendaActiva(c,m,rest){
 const r=await rest(c,'rpc/laso_agenda_conversar',{p_numero:m.numero,p_version:m.version_acceso,p_evento:m.evento_id,p_accion:'leer'});const a=Array.isArray(r)?r[0]:r;
 if(a?.estado!=='ok')throw Error('sesion_no_disponible');return !!a.sesion;
}
export async function respuestaAltaPendiente(c,m,texto,rest){
 if(!texto||texto.length>180||/[;\n:¿?]/.test(texto)||/\b(no|cancelar|cancela|confirmar|crear|agendame|agenda|borrar|pagar|enviar)\b/i.test(norm(texto)))return null;
 const b=vigenteAlta(await cabezaAlta(c,m));if(!b)return null;
 const campo=siguienteDatoAlta(b.datos);if(!campo||b.datos.pregunta!==campo)return null;
 if(campo==='seleccion'){
  const opcion=/^[1-5]$/.test(texto.trim())?Number(texto.trim()):0;
  if(!opcion||opcion>b.datos.opciones_telefono.length)return {tipo:'seleccion_invalida'};
  return {tipo:'respuesta',codigoBase:b.codigo,texto:'telefono: '+b.datos.opciones_telefono[opcion-1]};
 }
 return {tipo:'respuesta',codigoBase:b.codigo,texto:campo+': '+texto.trim()};
}
export async function gestionarCliente(c,m,p,texto,rest){
 if(p.tipo==='seleccion_invalida')return 'Elegí el número de una de las opciones del último mensaje.';
 if(p.tipo==='contacto'){
  const q=p.contacto;
  if(!['pedir_nombre','resumen','elegir_telefono'].includes(q?.estado))return q?.estado==='una_tarjeta_por_vez'?'Compartí una sola tarjeta por vez. No guardé ningún cliente.':'Necesito nombre completo y un teléfono inequívoco. Escribí Cargame un cliente nuevo para empezar.';
  const partes=(q.nombre||'').split(' ');
  p={tipo:'nuevo',datosContacto:{domicilio_pendiente:true,...(q.nombre?{nombre:partes[0],apellido:partes.slice(1).join(' ')}:{}),...(q.estado==='resumen'?{telefono:q.telefonos[0]}:{}),...(q.estado==='elegir_telefono'?{opciones_telefono:q.telefonos}:{})}};
 }
 // Defensa adicional para llamadas antiguas: nunca listar directamente con service_role.
 if(p.tipo==='listar')return 'Para consultar clientes, escribí Listado de clientes.';
 const cabeza=await cabezaAlta(c,m);
 const b=p.tipo==='nuevo'?null:vigenteAlta(cabeza);
 // Una respuesta afirmativa a un alta no debe caer como dato libre del turno.
 if(p.tipo==='asentir'&&!b)return null;
 if(p.tipo==='confirmar'||p.tipo==='asentir'){
  if(m.tipo!=='texto')return 'Para guardar al cliente, escribí CONFIRMAR ALTA en texto.';
  if(!b)return 'No tengo un alta de cliente pendiente vigente. Escribí Crear cliente.';
  const faltante=siguienteDatoAlta(b.datos);
  if(b.datos.listo!==true||faltante)return preguntas[faltante]||'Faltan datos.';
  if(p.tipo==='asentir')return 'Para guardar solo al cliente de este resumen, escribí CONFIRMAR ALTA '+b.codigo+'. El turno requiere su propia confirmación.';
  if(p.codigo!==b.codigo)return 'El código no corresponde al resumen vigente. Revisá el último resumen antes de confirmar.';
  const retomar=await agendaActiva(c,m,rest);
  const r=await rest(c,'rpc/laso_confirmar_cliente',{p_numero:m.numero,p_version:m.version_acceso,p_evento:m.evento_id});const z=Array.isArray(r)?(r.length===1?r[0]:null):r;
  const confirmado=z?.estado==='registrado'&&typeof z.cliente_id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(z.cliente_id);
  return confirmado?'✅ Cliente guardado correctamente en el CRM. No creé ningún trabajo ni envié mensajes al cliente.\n'+(retomar?'Para retomar el turno que quedó en preparación, escribí cliente: ':'Para asignarle un trabajo, escribí Agendame y seleccioná ')+[b.datos.nombre,b.datos.apellido].join(' ')+(retomar?'\nEl turno sigue pendiente y necesitará su propia confirmación.':'.'):({cliente_existente:'Ese cliente o teléfono ya figura en el CRM. No creé duplicados.',vencido:'El alta venció o fue reemplazada. Escribí Crear cliente.',incompleto:'Faltan datos para guardar el cliente.'})[z?.estado]||'No pude confirmar el alta. Revisá el CRM antes de reintentar.';
 }
 // El alta explícita es independiente: no cancela ni modifica la sesión de agenda.
 if(p.tipo==='nuevo')await agendaActiva(c,m,rest); // Fallar cerrado si no se puede leer el contexto.
 if(p.tipo!=='nuevo'&&!b)return p.tipo==='cancelar'?'No hay un alta pendiente.':null;
 if(p.tipo==='respuesta'&&(!p.codigoBase||p.codigoBase!==b.codigo))return 'El alta cambió mientras procesaba tu respuesta. Conservé el último resumen. Respondé al último dato solicitado; no guardé al cliente.';
 // Toda alta nueva comparte el flujo mínimo; los borradores anteriores conservan sus campos.
 const base=p.tipo==='nuevo'?{domicilio_pendiente:true,...p.datosContacto}:b?.datos||{};
 const {datos:d}=extraerAlta(p.tipo==='respuesta'?p.texto:p.tipo==='nuevo'?(p.nombreInicial?'nombre: '+p.nombreInicial:''):texto,base);
 if(p.tipo==='cancelar'){d.cancelado=true;d.listo=false;d.pregunta=null;}
 const codigo=crypto.randomUUID().replace(/-/g,'').slice(0,8);
 // La comparación y el INSERT deben ocurrir en la misma transacción SQL.
 // Nunca degradar a INSERT directo si falta la RPC o devuelve un conflicto.
 if(cabeza&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cabeza.id||''))throw Error('revision_alta_invalida');
 const guardado=await rest(c,'rpc/laso_reemplazar_borrador_cliente',{p_numero:m.numero,p_version:m.version_acceso,p_evento:m.evento_id,p_base:cabeza?.id||null,p_nueva:p.tipo==='nuevo',p_datos:d,p_codigo:codigo});
 const resultado=Array.isArray(guardado)?guardado[0]:guardado;
 if(resultado?.estado==='reemplazado'||resultado?.estado==='vencido')return 'El alta cambió o venció mientras procesaba tu mensaje. No apliqué este cambio ni guardé al cliente. Revisá el último resumen.';
 if(resultado?.estado!=='preparado'||resultado.codigo!==codigo||typeof resultado.id!=='string')throw Error('borrador_no_preparado');
 if(d.cancelado)return 'Descarté el alta pendiente. No eliminé ningún cliente ni trabajo.';
 if(d.pregunta==='seleccion')return '¿Qué teléfono querés guardar para '+d.nombre+' '+d.apellido+'?\n'+d.opciones_telefono.map((n,i)=>(i+1)+'. '+n).join('\n')+'\nRespondé solo con el número de opción. Todavía no guardé el cliente.';
 if(d.pregunta)return preguntas[d.pregunta]+' Todavía no guardé el cliente.';
 const loc=norm(d.ciudad)===norm(d.provincia)?d.ciudad:[d.ciudad,d.provincia].join(', ');
 return 'Cliente pendiente de guardar:\nNombre: '+d.nombre+' '+d.apellido+'\nDirección: '+(d.domicilio_pendiente?'pendiente; se completa al agendar':d.calle+' '+d.numero+', '+loc)+'\nTeléfono: '+d.telefono+'\n¿Confirmás que guarde al cliente? Escribí CONFIRMAR ALTA '+codigo+'. No se creará ningún trabajo.';
}

