import {conversarTurno,operadorTurnoValido,mismoOperadorTurno} from './turnos-conversacion.mjs';
// Orquestación de borradores; no registra órdenes ni consume confirmaciones.
// El repositorio inyectado debe reautorizar y comparar revisión atómicamente.
export async function guardarPasoTurno({mensaje,operador,base,ahora},guardar){
 if(!base||!Number.isSafeInteger(base.revision)||base.revision<0||base.revision>=Number.MAX_SAFE_INTEGER||typeof guardar!=='function')return {estado:'error',mensaje:'No pude recuperar el pedido. No registré nada.'};
 if(!operadorTurnoValido(operador)||!Object.hasOwn(base,'sesion')||
  (base.sesion!==null&&!mismoOperadorTurno(base.sesion?.operador,operador)))
  return {estado:'denegado',mensaje:'No pude validar el acceso al pedido. No modifiqué la sesión.'};
 const resultado=conversarTurno({mensaje,operador,sesion:base.sesion,ahora});
 // No separar consumo del código y escritura de la orden en dos transacciones.
 if(resultado.estado==='intencion_validada')return {estado:'requiere_transaccion',mensaje:'El turno todavía no está registrado. Falta validar y registrar la confirmación de forma transaccional.'};
 try{
  const revision=await guardar({operador,revision:base.revision,sesion:resultado.sesion});
  if(revision!==base.revision+1)return {estado:'conflicto',mensaje:'El pedido cambió mientras respondías. Necesito recuperar la versión actual antes de seguir. No registré ningún turno.'};
  return {estado:resultado.estado,mensaje:resultado.mensaje,revision};
 }catch{
  // No filtrar código generado, datos del pedido o errores del repositorio.
  return {estado:'error',mensaje:'No pude guardar este paso. No registré ningún turno.'};
 }
}
