import {interpretarHoraConversacion} from './hora-conversacion.mjs';
import {pedidoTurno,normalizarFechaTurno} from './turnos-confirmacion.mjs';

const CAMPOS=['cliente','direccion','trabajo','fecha','inicio','fin'];
const PREGUNTAS={cliente:'¿Para qué cliente? Decime el nombre completo registrado.',direccion:'¿En qué domicilio? Decime el alias o la dirección exacta registrada.',trabajo:'¿Qué trabajo hay que hacer?',fecha:'¿Qué día? Podés decir hoy, mañana o DD/MM/AAAA.',inicio:'¿A qué hora empieza? Decime HH:MM o, por ejemplo, tres y media de la tarde.',fin:'¿A qué hora termina? Decime HH:MM o la hora con mañana/tarde/noche. No voy a suponer la duración.'};
const TTL=15*60*1000;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identidad=o=>o&&uuid.test(o.acceso_id)&&uuid.test(o.perfil_id)&&Number.isSafeInteger(o.version_acceso)&&o.version_acceso>0;
const mismo=(a,b)=>identidad(a)&&identidad(b)&&a.acceso_id===b.acceso_id&&a.perfil_id===b.perfil_id&&a.version_acceso===b.version_acceso;
const firma=campos=>JSON.stringify(CAMPOS.map(c=>campos[c]??null));
const descartar=mensaje=>({estado:'aclarar',mensaje,sesion:null});
const serializar=campos=>'Agendame; '+CAMPOS.filter(c=>campos[c]).map(c=>c+': '+campos[c]).join('; ');
const seguro=s=>typeof s==='string'&&s.length>0&&s.length<=250&&!/[;\n\r\u0000-\u001f\u007f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(s);
const normalizar=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function valor(campo,texto){
 if(!seguro(texto))return null;
 if(campo==='inicio'||campo==='fin')return interpretarHoraConversacion(texto);
 if(campo==='fecha'&&!/^(?:hoy|manana|\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})$/.test(normalizar(texto)))return null;
 if(campo==='cliente'&&texto.length>150||campo==='trabajo'&&(texto.length<3||texto.length>180))return null;
 return texto;
}
function cambios(texto,pendiente){
 const partes=texto.split(/[;\n]/).map(s=>s.trim()).filter(Boolean);
 const campos={};
 for(const parte of partes){
  const m=parte.match(/^(cliente|direcci[oó]n|trabajo|fecha|inicio|fin)\s*:\s*(.*)$/i);
  if(!m){
   if(partes.length!==1||!pendiente||/^(?:confirmar|cancelar|mejor|agendame)\b/i.test(parte))return null;
   const v=valor(pendiente,parte);return v?{[pendiente]:v}:null;
  }
  const campo=normalizar(m[1]);
  if(Object.hasOwn(campos,campo))return null; // Nunca elegir entre dos valores contradictorios.
  const v=valor(campo,m[2].trim());if(!v)return null;campos[campo]=v;
 }
 return campos;
}
// Sólo gramática completa y acotada: no extraer pedidos dentro de citas u órdenes mixtas.
function natural(texto){
 const m=texto.match(/^para (.+?) (hoy|mañana|\d{2}\/\d{2}\/\d{4}) a las? ([^,]+)(?:, (una hora|media hora|\d{1,3} minutos|\d{1,2} horas))?, para ([^;\n]+?)[.!]?$/i);
 if(!m||/["“”]|\b(?:y después|y luego|confirmar|cancelar|no agendes)\b/i.test(texto))return null;
 const inicio=valor('inicio',m[3]),cliente=valor('cliente',m[1]),trabajo=valor('trabajo',m[5]);
 if(!inicio||!cliente||!trabajo)return null;
 const d=m[4]?.toLowerCase();
 const duracion=d==='una hora'?60:d==='media hora'?30:d?parseInt(d)*(d.endsWith('horas')?60:1):null;
 if(duracion!==null&&(!Number.isInteger(duracion)||duracion<1||duracion>720))return null;
 return {campos:{cliente,fecha:m[2],inicio,trabajo},duracion};
}
function sumarMinutos(inicio,duracion){
 if(!/^\d{2}:\d{2}$/.test(inicio??''))return null;
 const [h,m]=inicio.split(':').map(Number),total=h*60+m+duracion;
 return total<1440?String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0'):null;
}
const resumen=p=>`Cliente: ${p.cliente}\nDomicilio: ${p.direccion}\nTrabajo: ${p.titulo}\nFecha: ${p.fecha}\nHorario: ${p.inicio} a ${p.fin}`;

// Adaptador puro. Sesión y operador provienen del servidor autorizado, jamás del audio.
// No persiste ni envía ni resuelve identidades: una intención requiere resolución CRM
// inequívoca, reautorización y consumo atómico de sesión antes de cualquier escritura.
export function conversarTurno({mensaje,operador,sesion=null,ahora=new Date()}){
 const tiempo=ahora instanceof Date?ahora.getTime():NaN;
 if(!identidad(operador)||!Number.isFinite(tiempo))return descartar('No pude validar tu acceso. No registré nada.');
 if(!['texto','transcripcion'].includes(mensaje?.tipo)||typeof mensaje.texto!=='string'||mensaje.texto.length>2000)return descartar('Necesito un pedido de turno más corto. No registré nada.');
 if(mensaje.tipo==='transcripcion'&&mensaje.reenviado!==false)return descartar('No tomo instrucciones de audios reenviados o de origen no verificado. Escribime el pedido.');
 const texto=mensaje.texto.trim();
 if(/^cancelar$/i.test(texto))return {estado:'cancelado',mensaje:'Descarté el pedido. No registré ningún turno.',sesion:null};
 if(sesion&&(!mismo(sesion.operador,operador)||!Number.isFinite(sesion.creada)||tiempo<sesion.creada||tiempo-sesion.creada>=TTL||!sesion.campos||Object.keys(sesion.campos).some(c=>!CAMPOS.includes(c)||!seguro(sesion.campos[c]))||sesion.firma!==firma(sesion.campos)||sesion.duracionMin!==undefined&&(!Number.isInteger(sesion.duracionMin)||sesion.duracionMin<1||sesion.duracionMin>720||sesion.campos.fin&&sumarMinutos(sesion.campos.inicio,sesion.duracionMin)!==sesion.campos.fin)))return descartar('El pedido venció o cambió tu acceso. Empecemos de nuevo.');
 if(/^confirmar\b/i.test(texto)){
  if(mensaje.tipo!=='texto')return descartar('La confirmación tiene que ser escrita. Prepará el resumen nuevamente.');
  if(!sesion?.codigo||!/^[0-9a-f]{32}$/.test(sesion.codigo)||texto!==`CONFIRMAR TURNO ${sesion.codigo}`)return descartar('Ese código no corresponde al resumen vigente. Prepará el resumen nuevamente.');
  const p=pedidoTurno(serializar(sesion.campos),ahora);
  if(p?.tipo!=='preparar'||sesion.resumen!==resumen(p))return descartar('El resumen cambió o no es válido. Revisemos el pedido nuevamente.');
  return {estado:'intencion_validada',sesion:null,mensaje:'Confirmación recibida. El turno todavía no está registrado.',intencion:{codigo:sesion.codigo,operador:{...operador},propuesta:p,resumen:sesion.resumen}};
 }
 const nuevo=/^agendame\b/i.test(normalizar(texto));
 if(!sesion&&!nuevo)return descartar('Para empezar, decime Agendame. Después te voy pidiendo los datos.');
 const base=nuevo?{}:sesion.campos;
 const pendiente=CAMPOS.find(c=>!base[c]);
 const entrada=nuevo?texto.replace(/^ag[eé]ndame\b[;,\s]*/i,''):texto.replace(/^mejor:\s*/i,'');
 // Una respuesta libre sólo completa el campo que ya preguntamos.
 // El primer pedido no es una respuesta a la pregunta por el cliente.
 const inicial=nuevo?natural(entrada):null;
 const horaCorregida=!nuevo?entrada.match(/^mejor a las? (.+?)[.!]?$/i):null;
 const extra=inicial?inicial.campos:horaCorregida?(valor('inicio',horaCorregida[1])?{inicio:valor('inicio',horaCorregida[1])}:null):entrada?cambios(entrada,nuevo?null:pendiente):{};
 let duracionMin=nuevo?inicial?.duracion:sesion.duracionMin;
 if(extra?.fin)duracionMin=undefined;
 // Una entrada ambigua invalida la confirmación, pero conserva sólo datos anteriores.
 const campos={...base,...(extra??{})};
 if(extra?.inicio&&duracionMin){
  const fin=sumarMinutos(campos.inicio,duracionMin);
  if(fin)campos.fin=fin;else delete campos.fin;
 }else if(extra?.inicio&&campos.fin&&campos.fin<=campos.inicio)delete campos.fin;
 // El domicilio depende del cliente: no trasladarlo implícitamente a otra ficha.
 if(extra?.cliente&&extra.cliente!==base.cliente&&!Object.hasOwn(extra,'direccion'))delete campos.direccion;
 let fechaInvalida=false;
 if(extra?.fecha){
  const fecha=normalizarFechaTurno(extra.fecha,ahora);
  if(fecha)campos.fecha=fecha;
  else {delete campos.fecha;fechaInvalida=true;}
 }
 const creada=nuevo?tiempo:sesion.creada;
 const siguiente=CAMPOS.find(c=>!campos[c]);
 const siguienteSesion={operador:{...operador},creada,campos,firma:firma(campos),...(duracionMin?{duracionMin}:{})};
 if(fechaInvalida)return {estado:'aclarar',sesion:siguienteSesion,mensaje:'Esa fecha no existe o ya pasó. '+PREGUNTAS.fecha+' No registré nada.'};
 if(extra===null)return {estado:'aclarar',sesion:siguienteSesion,mensaje:'No pude interpretar ese dato sin ambigüedad. '+(pendiente?PREGUNTAS[pendiente]:'Indicá el campo a corregir, por ejemplo: inicio: 11:00.')+' No registré nada.'};
 if(siguiente)return {estado:'faltantes',sesion:siguienteSesion,mensaje:PREGUNTAS[siguiente]+' No registré nada.'};
 const p=pedidoTurno(serializar(campos),ahora);
 if(p?.tipo!=='preparar')return {estado:'aclarar',sesion:siguienteSesion,mensaje:'La fecha o el horario no son válidos. Indicá fecha, inicio y fin; el fin debe ser posterior al inicio. No registré nada.'};
 const codigo=crypto.randomUUID().replace(/-/g,'');
 const detalle=resumen(p);
 return {estado:'propuesta',sesion:{...siguienteSesion,codigo,resumen:detalle},mensaje:detalle+`\nRevisá los datos. Todavía no registré el turno ni validé el cliente y domicilio en el CRM. Para confirmar este resumen escribí exactamente: CONFIRMAR TURNO ${codigo}`};
}

export {identidad as operadorTurnoValido,mismo as mismoOperadorTurno};

// Reabrir sólo el dato rechazado por el CRM, sin renovar TTL ni conservar código.
export function reabrirDatoTurno(sesion,campo){
 if(!sesion||!['cliente','direccion'].includes(campo))throw Error('campo_no_admitido');
 const campos={...sesion.campos};delete campos[campo];
 if(campo==='cliente')delete campos.direccion;
 return {operador:{...sesion.operador},creada:sesion.creada,campos,firma:firma(campos),...(sesion.duracionMin?{duracionMin:sesion.duracionMin}:{})};
}
