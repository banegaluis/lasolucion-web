import {consultarDeudores} from './deudores-tabla.mjs';
export async function leerTablaDeudores(c,m,pedido,rest){
 const args={p_numero:m.numero,p_acceso:m.acceso_id,p_perfil:m.perfil_id,p_version:m.version_acceso};
 const rpc=solo=>rest(c,'rpc/laso_leer_deudores',{...args,p_solo_autorizar:solo});
 return consultarDeudores(pedido,{
  autorizar:async()=>(await rpc(true))?.estado==='autorizado',
  leer:async()=>{const r=await rpc(false);if(r?.estado!=='ok')throw Error('lectura_no_autorizada');return r;}
 });
}
