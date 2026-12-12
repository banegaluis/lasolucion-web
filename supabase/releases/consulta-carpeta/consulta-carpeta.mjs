import './carpeta-calculo.js';
export function pedidoCarpeta(texto) {
 if(typeof texto!=='string'||texto.length>500||/[\r\n;"“”«»`\u0000-\u001f\u007f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(texto))return null;
 // Prefijos explícitos y acotados, nunca buscar una orden dentro de una cita.
 const t=texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 const m=t.match(/^(?:hola[ ,]+)?(?:laso[ ,]+)?(?:ahora[ ,]+)?(?:la segunda[ ,]+)?(?:(?:decime|mostrame)[ ,]+)?(?:por favor[ ,]+)?¿?(cuantos? me debe|que pago)\s+([^?¿!]+?)[.!?]*$/i);
 if(!m)return null;
 const busqueda=m[2].trim();
 // No convertir negaciones, condiciones u órdenes combinadas en un nombre.
 if(!busqueda||busqueda.length>150||!/^[a-z0-9][a-z0-9 .,'’&()-]*$/i.test(busqueda)||/\b(?:no|nunca|si|pero|porque|despues|luego|agendame|agenda|confirmar|confirma|cancela|cancelar|registra|registrar|cobra|cobrar|borra|borrar|transferi|envia|enviar|paga|pagar|decime|mostrame|cuanto|cuantos)\b/i.test(busqueda))return null;
 return {tipo:m[1].toLowerCase()==='que pago'?'pagos':'saldo',busqueda};
}
const mensajes={sin_permiso:'No tengo permiso de administrador para consultar Caja.',aclarar_cliente:'Necesito identificar un único cliente. Decime el nombre completo; si hay homónimos, usá el identificador de su ficha del CRM.',datos_incompletos:'No puedo calcular un saldo confiable con estos datos. Revisá la ficha en el CRM.'};
const importe=n=>Number(n).toLocaleString('es-AR',{style:'currency',currency:'ARS'});
export async function consultarCarpeta(c,m,pedido,rest){
 const payload={p_numero:m.numero,p_acceso:m.acceso_id,p_perfil:m.perfil_id,p_version:m.version_acceso,p_busqueda:pedido.busqueda,p_solo_autorizar:false};
 try {
  const r=await rest(c,'rpc/laso_consultar_carpeta',payload);
  if(r?.estado!=='ok')return mensajes[r?.estado]||mensajes.datos_incompletos;
  if(r.rol!=='admin'||!Array.isArray(r.movimientos)||r.movimientos.some(x=>x.cliente_id!==r.clienteId||x.monto===null||!Number.isFinite(Number(x.monto))||Number(x.monto)<0))return mensajes.datos_incompletos;
  const {deudas,cobros}=globalThis.CarpetaClienteService.saldos(r.clienteId,r.movimientos);
  if(deudas.some(d=>!Number.isFinite(d.pendiente)||d.pendiente<0))return mensajes.datos_incompletos;
  let body;
  if(pedido.tipo==='saldo'){
   const cents=deudas.reduce((s,d)=>s+Math.round(d.pendiente*100),0);
   body=deudas.length?'Saldo pendiente registrado en Caja: '+importe(cents/100)+'.':'No hay deudas vinculadas registradas en Caja. Esto no confirma que no existan trabajos pendientes de cargar.';
   if(cobros.some(x=>!x.aplicado))body+=' Hay cobros sin imputación; no los desconté de ninguna deuda.';
  }else{
   if(cobros.length>20)body='Hay más de 20 cobros. Revisá el detalle completo en la ficha del CRM.';
   else body=cobros.length?'Cobros registrados en Caja:\n'+cobros.map(x=>`${x.fecha}: ${importe(x.monto)} (${x.aplicado?'aplicado a deuda':'sin imputación'})`).join('\n'):'No hay cobros vinculados registrados en Caja.';
  }
  const vigente=await rest(c,'rpc/laso_consultar_carpeta',{...payload,p_busqueda:null,p_solo_autorizar:true});
  return vigente?.estado==='autorizado'?body:mensajes.sin_permiso;
 }catch{return 'No pude consultar Caja. No modifiqué ningún saldo. Probá nuevamente más tarde.';}
}
