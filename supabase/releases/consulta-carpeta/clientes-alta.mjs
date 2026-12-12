const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const preguntas={nombre:'¿Cuál es el nombre y apellido del cliente?',direccion:'¿Cuál es su dirección completa (calle, número y localidad)?',telefono:'¿Cuál es su teléfono?'};
export function tipoCliente(texto){
 const t=norm(texto);
 // Reconocer el pedido completo: nunca disparar un alta por una mención,
 // una negación, una cita o una instrucción adicional.
 const alta=t.replace(/^(?:hola[ ,]+)?(?:(?:laso|lazo|lasso)[ ,]+)?/, '').replace(/[, ]+por favor[.!]?$/, '').replace(/[.!]$/, '').trim();
 if(/^(?:(?:quiero|necesito)\s+)?(?:crear|crea|creame|cargar|carga|cargame|registrar|registra|registrame|agregar|agrega|agregame)\s+(?:un\s+)?(?:nuevo\s+)?cliente$/.test(alta)||/^(?:cliente nuevo|nuevo cliente|alta de cliente|(?:dar|da|dame) de alta (?:a )?(?:un |una )?cliente)$/.test(alta))return {tipo:'nuevo'};
 const code=t.match(/^confirmar alta ([0-9a-f]{8})$/);if(code)return {tipo:'confirmar',codigo:code[1]};
 if(/^confirmar alta$/.test(t))return {tipo:'asentir'};
 if(/^cancelar alta$/.test(t))return {tipo:'cancelar'};
 if(/\bclientes\b/.test(t)&&/\b(?:revisar|revisa|consultar|consulta|consultame|mostrame|decime|cuales|que|listar|listame|ver)\b/.test(t)&&!/\b(?:eliminar|borrar|modificar|cancelar)\b/.test(t))return {tipo:'listar'};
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
 if(String(d.nombre||'').trim().length<2||String(d.apellido||'').trim().length<2)return 'nombre';
 if(String(d.calle||'').trim().length<2||!/^\d{1,8}$/.test(d.numero||'')||String(d.ciudad||'').trim().length<2||String(d.provincia||'').trim().length<2)return 'direccion';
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
  else if(k==='telefono')d.telefono=v.replace(/\D/g,'');
  else d[k]=v;
 }
 const campo=siguienteDatoAlta(d);d.pregunta=campo;d.listo=!campo;return {datos:d,faltan:campo?[campo]:[]};
}
async function get(c,table,params){
 const r=await fetch(c.supabaseUrl+'/rest/v1/'+table+'?'+new URLSearchParams(params),{headers:{apikey:c.role,authorization:'Bearer '+c.role},redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error('read failed');return await r.json();
}
async function pendiente(c,m){
 const rows=await get(c,'laso_altas_pendientes',{select:'datos,creado,codigo,orden_id,cliente_id',acceso_id:'eq.'+m.acceso_id,perfil_id:'eq.'+m.perfil_id,version_acceso:'eq.'+m.version_acceso,order:'creado.desc,id.desc',limit:'1'});
 const b=rows[0];return b&&b.datos?.solo_cliente&&!b.datos.cancelado&&!b.cliente_id&&!b.orden_id&&Number.isFinite(Date.parse(b.creado))&&Date.now()-Date.parse(b.creado)<=1800000?b:null;
}
async function agendaActiva(c,m,rest){
 const r=await rest(c,'rpc/laso_agenda_conversar',{p_numero:m.numero,p_version:m.version_acceso,p_evento:m.evento_id,p_accion:'leer'});const a=Array.isArray(r)?r[0]:r;
 if(a?.estado!=='ok')throw Error('sesion_no_disponible');return !!a.sesion;
}
export async function respuestaAltaPendiente(c,m,texto,rest){
 if(!texto||texto.length>180||/[;\n:¿?]/.test(texto)||/\b(no|cancelar|cancela|confirmar|crear|agendame|agenda|borrar|pagar|enviar)\b/i.test(norm(texto)))return null;
 const b=await pendiente(c,m);if(!b||await agendaActiva(c,m,rest))return null;
 const campo=siguienteDatoAlta(b.datos);if(!campo||b.datos.pregunta!==campo)return null;
 return {tipo:'respuesta',base:b.datos,texto:campo+': '+texto.trim()};
}
export async function gestionarCliente(c,m,p,texto,rest){
 if(p.tipo==='listar'){const rows=await get(c,'clientes',{select:'nombre_completo',activo:'eq.true',order:'nombre_completo.asc',limit:'21'});return rows.length?'Clientes activos del CRM:\n'+rows.slice(0,20).map(x=>'• '+String(x.nombre_completo||'Sin nombre').slice(0,100)).join('\n')+(rows.length>20?'\nHay más clientes en el CRM.':''):'No hay clientes activos.';}
 const b=p.tipo==='nuevo'?null:await pendiente(c,m);
 if(p.tipo==='asentir'&&(!b||!b.datos.listo||await agendaActiva(c,m,rest)))return null;
 if(p.tipo==='confirmar'||p.tipo==='asentir'){
  if(m.tipo!=='texto')return 'Para guardar al cliente, escribí CONFIRMAR ALTA en texto.';
  if(!b)return 'No tengo un alta de cliente pendiente vigente. Escribí Crear cliente.';
  if(!b.datos.listo)return preguntas[siguienteDatoAlta(b.datos)]||'Faltan datos.';
  if(p.tipo==='asentir')return 'Para guardar este resumen, escribí CONFIRMAR ALTA '+b.codigo+'.';
  if(p.codigo!==b.codigo)return 'El código no corresponde al resumen vigente. Revisá el último resumen antes de confirmar.';
  if(await agendaActiva(c,m,rest))return 'Hay un turno en preparación. Escribí Cancelar para descartar ese borrador antes de confirmar el alta.';
  const r=await rest(c,'rpc/laso_confirmar_cliente',{p_numero:m.numero,p_version:m.version_acceso,p_evento:m.evento_id});const z=Array.isArray(r)?r[0]:r;
  return z?.estado==='registrado'?'✅ Cliente guardado correctamente en el CRM. No creé ningún trabajo ni envié mensajes al cliente.\nPara asignarle un trabajo, escribí Agendame y seleccioná '+[b.datos.nombre,b.datos.apellido].join(' ')+'.':({cliente_existente:'Ese cliente o teléfono ya figura en el CRM. No creé duplicados.',vencido:'El alta venció o fue reemplazada. Escribí Crear cliente.',incompleto:'Faltan datos para guardar el cliente.'})[z?.estado]||'No pude confirmar el alta. Revisá el CRM antes de reintentar.';
 }
 if(p.tipo==='nuevo'&&await agendaActiva(c,m,rest))return 'Hay un turno en preparación. Escribí Cancelar para descartar ese borrador y después Crear cliente.';
 if(p.tipo!=='nuevo'&&!b)return p.tipo==='cancelar'?'No hay un alta pendiente.':null;
 const base=p.tipo==='respuesta'?p.base:b?.datos||{};
 const {datos:d}=extraerAlta(p.tipo==='respuesta'?p.texto:p.tipo==='nuevo'?'':texto,base);
 if(p.tipo==='cancelar'){d.cancelado=true;d.listo=false;d.pregunta=null;}
 const codigo=crypto.randomUUID().replace(/-/g,'').slice(0,8);
 await rest(c,'laso_altas_pendientes',{evento_id:m.evento_id,acceso_id:m.acceso_id,perfil_id:m.perfil_id,version_acceso:m.version_acceso,datos:d,codigo},'return=minimal');
 if(d.cancelado)return 'Descarté el alta pendiente. No eliminé ningún cliente ni trabajo.';
 if(d.pregunta)return preguntas[d.pregunta]+' Todavía no guardé el cliente.';
 const loc=norm(d.ciudad)===norm(d.provincia)?d.ciudad:[d.ciudad,d.provincia].join(', ');
 return 'Cliente pendiente de guardar:\nNombre: '+d.nombre+' '+d.apellido+'\nDirección: '+d.calle+' '+d.numero+', '+loc+'\nTeléfono: '+d.telefono+'\n¿Confirmás que guarde al cliente? Escribí CONFIRMAR ALTA '+codigo+'. No se creará ningún trabajo.';
}

