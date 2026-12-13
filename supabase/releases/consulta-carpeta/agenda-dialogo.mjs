import {tipoConsulta} from './agenda-consulta.mjs';
import {conversarTurno,reabrirDatoTurno} from './turnos-conversacion.mjs';
import {pedidoTurno,gestionarTurno} from './turnos-confirmacion.mjs';
const conflicto='El pedido cambió mientras procesaba el mensaje. No confirmé ningún turno. Reenviá el último dato o escribí Agendame para empezar de nuevo.';
export async function dialogarAgenda(c,m,texto,rest,ahora=new Date()){
 texto=normalizarInicioAgenda(texto);
 const args={p_numero:m.numero,p_version:m.version_acceso,p_evento:m.evento_id};
 const rpc=async extra=>{
  const r=await rest(c,'rpc/laso_agenda_conversar',{...args,...extra});
  return Array.isArray(r)?r[0]:r;
 };
 const normalConsulta=texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 if(tipoConsulta(texto)&&! /^(hoy|manana)$/i.test(normalConsulta))return null;
 const pedido=pedidoTurno(texto,ahora);
 if(pedido?.tipo==='confirmar')return gestionarTurno(c,m,pedido,async(cc,r,p,prefer)=>{
  if(r!=='rpc/laso_confirmar_turno')return rest(cc,r,p,prefer);
  const nuevo=await rest(cc,'rpc/laso_confirmar_turno_domicilio',p);const resultado=Array.isArray(nuevo)?nuevo[0]:nuevo;
  return resultado?.estado==='inexistente'?rpc({p_accion:'confirmar',p_codigo:p.p_codigo}):resultado;
 });
 const base=await rpc({p_accion:'leer'});
 if(base?.estado!=='ok'||!Number.isSafeInteger(base.revision))throw Error('sesion_no_disponible');
 const normal=texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const completo=pedido?.tipo==='preparar';
 const inicio=completo||/^(agendame|agendar|anotame|registrame|programame|creame|cargame)\b/i.test(normal);
 if(!base.sesion&&!inicio&&!/^cancelar$/i.test(texto))return null;
 const entrada=completo?`Agendame; cliente: ${pedido.cliente}; direccion: ${pedido.direccion}; trabajo: ${pedido.titulo}; fecha: ${pedido.fecha}; inicio: ${pedido.inicio}; fin: ${pedido.fin}`:inicio?texto.replace(/^\S+/, 'Agendame'):texto;
 const paso=conversarTurno({mensaje:{tipo:m.tipo==='audio'?'transcripcion':'texto',texto:entrada,reenviado:false},operador:{acceso_id:m.acceso_id,perfil_id:m.perfil_id,version_acceso:m.version_acceso},sesion:base.sesion,ahora});
 // Sólo el protocolo escrito CONFIRMAR <8 hex> llega a la transacción existente.
 if(paso.estado==='intencion_validada')return 'Usá el código del último resumen confirmado contra el CRM.';
 let guardado=false,persistenciaIntentada=false;
 const guardar=async preparar=>{
  persistenciaIntentada=true;
  const r=preparar?.domicilio_nuevo?await rest(c,'rpc/laso_preparar_turno_domicilio',{...args,p_revision:base.revision,p_sesion:paso.sesion,p_preparar:preparar}):await rpc({p_accion:'guardar',p_revision:base.revision,p_sesion:paso.sesion,p_preparar:preparar});
  if(r?.estado!=='guardada'||r.revision!==base.revision+1)throw Error('conflicto_sesion');
  guardado=true;
 };
 // Invalidación confirmada antes de cualquier consulta externa. Si la respuesta
 // se pierde, no continuar ni intentar recuperar con una revisión anterior.
 if(paso.estado==='propuesta'){
  const inicio=await rpc({p_accion:'iniciar',p_revision:base.revision});
  if(inicio?.estado!=='iniciada'||inicio.revision!==base.revision+1)return conflicto;
  base.revision=inicio.revision;
 }
 let body=paso.estado==='cancelado'?'Descarté el pedido en preparación y su código. No cancelé ni modifiqué turnos ya registrados.':paso.mensaje;
 try{
  if(paso.estado==='propuesta'){
   const campos=paso.sesion.campos;
   const p=pedidoTurno('Agendame; '+Object.entries(campos).map(([k,v])=>k+': '+v).join('; '),ahora);
   body=await gestionarTurno(c,m,p,async(cc,r,payload,prefer)=>{
    if(r!=='laso_turnos_confirmacion')throw Error('ruta_no_permitida');
    await guardar(payload);return null;
   },campo=>{paso.sesion=reabrirDatoTurno(paso.sesion,campo);});
   if(!guardado)body+=' Respondé con el '+(!paso.sesion.campos.cliente?'nombre completo del cliente y después te pediré su domicilio':'alias o la dirección exacta')+'. Conservo los demás datos del pedido. No registré el turno.';
  }
  if(!guardado)await guardar(null);
  return body?.replace('Válido por 30 minutos.','Válido hasta 15 minutos desde que empezaste este pedido.');
 }catch(e){
  if(e.message==='conflicto_sesion')return conflicto;
  // Sólo recuperamos fallos anteriores a la escritura: una respuesta perdida de
  // la RPC puede ocultar un commit y no debe sobrescribirse ni darse por fallida.
  if(paso.estado==='propuesta'&&!persistenciaIntentada){
   delete paso.sesion.codigo;delete paso.sesion.resumen;
   try{await guardar(null);}catch(error){if(error.message==='conflicto_sesion')return conflicto;throw error;}
   return 'No pude consultar el cliente o domicilio en el CRM. Conservé los datos corregidos y anulé el código anterior. No registré el turno. Reenviá el último dato para preparar un nuevo resumen.';
  }
  throw e;
 }
}

export function normalizarInicioAgenda(texto){
 const t=texto.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 if(/^(?:(?:laso|lazo|lasso)[ ,]+)?(?:cancela|cancelar|descarta|descartar)(?:\s+(?:el\s+)?(?:pedido|borrador|turno))?[.!?]*$/i.test(t))return 'cancelar';
 if(/^(?:hola[ ,]+)?(?:(?:laso|lazo|lasso)[ ,]+)?(?:(?:agendame|agendar|anotame|programame)(?:\s+un\s+turno)?|agenda\s+(?:un|en)\s+turno)[.!?]*$/i.test(t))return 'Agendame';
 return texto.replace(/^(?:hola[ ,]+)?(?:laso[ ,]+)(?=(?:ag[eé]ndame|agendar|anotame|programame)\b)/i,'');
}
