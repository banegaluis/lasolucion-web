import {interpretarDomicilioNuevo,resumenDomicilioNuevo} from './domicilio-turno.mjs';
import {interpretarHoraConversacion} from './hora-conversacion.mjs';
import {confirmacionExacta} from './confirmacion-exacta.mjs';
import {fechaLocal} from './agenda-consulta.mjs';
const CAMPOS_TURNO=['cliente','direccion','trabajo','fecha','inicio','fin'];
const PREGUNTAS_TURNO={
 cliente:'¿Para qué cliente? Indicá el nombre completo registrado.',
 direccion:'¿En qué domicilio? Indicá el alias o la dirección exacta registrada.',
 trabajo:'¿Qué trabajo hay que hacer?',
 fecha:'¿Qué día? Indicá hoy, mañana o DD/MM/AAAA.',
 inicio:'¿A qué hora empieza? Indicá HH:MM.',
 fin:'¿A qué hora termina? Indicá HH:MM; no voy a suponer la duración.'
};
export function pedidoTurno(raw,now=new Date()){
 const s=String(raw||'').trim();
 const confirm=s.match(/^confirmar\s+([0-9a-f]{8})[.!]?$/i);
 if(confirm)return {tipo:'confirmar',codigo:confirm[1].toLowerCase()};
 if(!/\b(?:agendame|agendar|anotame|registrame|programame|creame|cargame)\b/i.test(s.normalize('NFD').replace(/[\u0300-\u036f]/g,'')))return null;
 const fields=s.split(/[;\n]/).map(x=>x.trim());
 const vals={};
 for(const f of fields){
  const m=f.match(/^(?:.*?\b)?(cliente|direcci[oó]n|trabajo|fecha|inicio|fin)\s*:\s*(.*)$/i);
  if(!m)continue;
  const campo=m[1].normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(Object.hasOwn(vals,campo))return {tipo:'ambiguo',campo};
  vals[campo]=m[2].trim();
 }
 const faltantes=CAMPOS_TURNO.filter(campo=>!vals[campo]);
 if(faltantes.length)return {tipo:'faltantes',faltantes};
 const fecha=normalizarFechaTurno(vals.fecha,now);
 if(!fecha)return {tipo:'invalido'};
 const hora=interpretarHoraConversacion;
 const inicio=hora(vals.inicio),fin=hora(vals.fin);
 if(!inicio||!fin||fin<=inicio||vals.trabajo.length<3||vals.trabajo.length>180||vals.cliente.length>150||vals.direccion.length>250)return {tipo:'invalido'};
 const actual=fechaLocal(now);
 if(fecha===actual.dia&&inicio<=actual.hora.slice(0,5))return {tipo:'pasado'};
 return {tipo:'preparar',cliente:vals.cliente,direccion:vals.direccion,titulo:vals.trabajo,fecha,inicio,fin};
}
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
export async function gestionarTurno(c,m,p,rest,onIdentidadNoResuelta=()=>{}){
 const ayuda='Para preparar un turno enviame: Agendame; cliente: nombre completo; dirección: alias o dirección exacta; trabajo: descripción; fecha: mañana o DD/MM/AAAA; inicio: 10:00; fin: 12:00. Te mostraré un resumen antes de registrarlo.';
 if(p.tipo==='faltantes'){
  const faltantes=CAMPOS_TURNO.filter(campo=>p.faltantes?.includes(campo));
  if(!faltantes.length)return ayuda;
  return 'Todavía no preparé ni registré el turno. Me falta precisar:\n'+faltantes.map(campo=>PREGUNTAS_TURNO[campo]).join('\n')+'\nPor ahora reenviá el pedido completo en un solo mensaje con Agendame; cliente: …; dirección: …; trabajo: …; fecha: …; inicio: …; fin: …. Todavía no puedo unir respuestas de mensajes separados. Después te mostraré el resumen para confirmar.';
 }
 if(p.tipo==='ambiguo'){
  const campo=CAMPOS_TURNO.includes(p.campo)?(p.campo==='direccion'?'dirección':p.campo):'un dato';
  return 'Indicás '+campo+' más de una vez. Reenviá el pedido completo con un solo valor por campo. No preparé ni registré el turno.';
 }
 if(p.tipo==='pasado')return 'La hora de inicio ya pasó o coincide con el minuto actual. Indicame una fecha y hora futuras; no preparé ni registré el turno.';
 if(p.tipo==='invalido')return ayuda;
 if(p.tipo==='confirmar'){
  if(!confirmacionExacta(m,p.codigo,false))return 'Por seguridad, escribí CONFIRMAR '+p.codigo+' como mensaje de texto.';
  const result=await rest(c,'rpc/laso_confirmar_turno',{p_codigo:p.codigo,p_numero:m.numero,p_version:m.version_acceso,p_evento:m.evento_id});
  const r=Array.isArray(result)?result[0]:result;
  if(r?.estado==='registrado')return 'Turno registrado correctamente. Orden #'+r.numero+'. No envié mensajes al cliente.';
  return ({ocupado:'Ese horario está ocupado. Prepará otro turno.',vencido:'La confirmación venció. Prepará el turno nuevamente.',inexistente:'No encuentro ese código de confirmación.',cliente_invalido:'El cliente o domicilio ya no está disponible.',confirmacion_invalida:'La confirmación no es válida.'})[r?.estado]||'No pude registrar el turno.';
 }
 async function get(table,params){
  const r=await fetch(c.supabaseUrl+'/rest/v1/'+table+'?'+new URLSearchParams(params),{headers:{apikey:c.role,authorization:'Bearer '+c.role,prefer:'count=exact'},redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!r.ok)throw Error('read failed');
  const filas=await r.json();
  const rango=r.headers.get('content-range');
  // Una página no demuestra unicidad: puede haber otro homónimo fuera del límite.
  const completo=Array.isArray(filas)&&(
   filas.length===0&&rango==='*/0'||
   filas.length>0&&rango===`0-${filas.length-1}/${filas.length}`
  );
  if(!completo)throw Error('incomplete identity lookup');
  return filas;
 }
 const clientes=(await get('clientes',{select:'id,nombre_completo',activo:'eq.true',limit:'1000'})).filter(x=>norm(x.nombre_completo)===norm(p.cliente));
 if(clientes.length!==1){onIdentidadNoResuelta('cliente');return 'No encontré un único cliente con ese nombre exacto. Verificá su ficha en el CRM.';}
 const cliente=clientes[0];
 const todas=(await get('direcciones_clientes',{select:'id,alias,direccion_completa',cliente_id:'eq.'+cliente.id,activo:'eq.true',limit:'100'}));
 const dirs=todas.filter(x=>norm(x.alias)===norm(p.direccion)||norm(x.direccion_completa)===norm(p.direccion));
 const nuevo=todas.length===0?interpretarDomicilioNuevo(p.direccion):null;
 if(todas.length===0&&!nuevo){onIdentidadNoResuelta('direccion');return 'Este cliente todavía no tiene domicilio. Indicame calle y número, ciudad, provincia; lo incluiré en el resumen del turno antes de guardar.';}
 if(!nuevo&&dirs.length!==1){onIdentidadNoResuelta('direccion');return 'No encontré un domicilio único. Indicame el alias exacto registrado en el CRM.';}
 const d=nuevo?{direccion_completa:resumenDomicilioNuevo(nuevo)}:dirs[0];const codigo=crypto.randomUUID().replace(/-/g,'').slice(0,8);
 await rest(c,'laso_turnos_confirmacion',{evento_id:m.evento_id,acceso_id:m.acceso_id,perfil_id:m.perfil_id,version_acceso:m.version_acceso,cliente_nombre:cliente.nombre_completo,domicilio:d.direccion_completa,cliente_id:cliente.id,direccion_id:d.id,...(nuevo?{domicilio_nuevo:nuevo}:{}),titulo:p.titulo,fecha:p.fecha,inicio:p.inicio,fin:p.fin,codigo},'return=minimal');
 return 'Turno preparado (todavía no registrado):\nCliente: '+cliente.nombre_completo+'\nDirección: '+d.direccion_completa+'\nTrabajo: '+p.titulo+'\nFecha: '+p.fecha+'\nHorario: '+p.inicio+' a '+p.fin+(nuevo?'\nLa dirección nueva se guardará junto con el turno.':'')+'\nPara registrarlo y verificar disponibilidad, escribí exactamente:\nCONFIRMAR '+codigo+'\nVálido por 30 minutos.';
}

export function normalizarFechaTurno(valor,now=new Date()){
 let fecha=valor.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const local=fechaLocal(now).dia;
 if(fecha==='hoy')fecha=local;
 else if(fecha==='manana'){const d=new Date(local+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);fecha=d.toISOString().slice(0,10);}
 else {const d=fecha.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(d)fecha=d[3]+'-'+d[2]+'-'+d[1];}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||!Number.isFinite(Date.parse(fecha+'T00:00:00Z'))||new Date(fecha+'T00:00:00Z').toISOString().slice(0,10)!==fecha||fecha<local)return null;
 return fecha;
}
