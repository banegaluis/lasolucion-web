// Sin red propia, envíos ni persistencia. El adaptador debe aportar contexto privado verificado.
export function pedidoListado(texto){
 if(typeof texto!=='string'||texto.length>150||/[\u0000-\u001f\u007f]/.test(texto))return null;
 const t=texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/^laso[,\s]+/,'');
 if(t==='siguiente')return {siguiente:true};
 const m=t.match(/^(?:listame (?:los )?clientes|listado de clientes|(?:consultar|consulta|consultame|mostrame|listar|ver|revisar|revisa) (?:los )?clientes)(?: pagina ([1-9]\d{0,5}))?[.!?]?$/);
 return m?{pagina:Number(m[1]||1)}:null;
}
const identidad=m=>JSON.stringify([m.numero,m.acceso_id,m.perfil_id,m.version_acceso]);
const denegado={texto:'No tengo permiso de administrador para listar clientes.',contexto:null};
export async function listarClientes(c,m,pedido,rest,{contexto=null,ahora=Date.now()}={}){
 let pagina=pedido?.pagina;
 if(pedido?.siguiente){
  if(!contexto||contexto.identidad!==identidad(m)||!Number.isFinite(ahora)||!Number.isFinite(contexto.vence)||contexto.vence<=ahora||contexto.vence>ahora+300000||!Number.isSafeInteger(contexto.pagina)||contexto.pagina<1||contexto.hayMas!==true)return {texto:'Indicá listado de clientes página 1 para iniciar una consulta.',contexto:null};
  pagina=contexto.pagina+1;
 }
 if(!Number.isSafeInteger(pagina)||pagina<1||pagina>100000)return {texto:'Indicá una página válida.',contexto:null};
 const p={p_numero:m.numero,p_acceso:m.acceso_id,p_perfil:m.perfil_id,p_version:m.version_acceso,p_pagina:pagina,p_solo_autorizar:false};
 try{
  const r=await rest(c,'rpc/laso_listar_clientes',p);
  if(r?.estado==='sin_permiso')return denegado;
  if(r?.estado!=='ok'||r.pagina!==pagina||!Array.isArray(r.filas)||r.filas.length>10||typeof r.hay_mas!=='boolean'||r.filas.some((x,i)=>x.numero!==(pagina-1)*10+i+1||typeof x.nombre!=='string'))throw Error('Respuesta inválida');
  const nombre=s=>s.replace(/[\u0000-\u001f\u007f|`\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
  // Nombres largos se abrevian explícitamente; nunca se agregan otros campos.
  const corto=s=>{const n=Array.from(nombre(s));return n.length>60?n.slice(0,59).join('')+'…':n.join('');};
  const texto=r.filas.length?`Clientes · página ${pagina}\nN° | Cliente\n`+r.filas.map(x=>`${x.numero} | ${corto(x.nombre)||'(sin nombre)'}`).join('\n')+(r.hay_mas?'\nPara continuar: siguiente.':'\nFin del listado.'):(pagina===1?'No hay clientes activos.':'No hay clientes en esta página.');
  const vigente=await rest(c,'rpc/laso_listar_clientes',{...p,p_solo_autorizar:true});
  if(vigente?.estado!=='autorizado')return denegado;
  return {texto,contexto:{identidad:identidad(m),pagina,hayMas:r.hay_mas,vence:ahora+300000}};
 }catch{return {texto:'No pude consultar el listado. Probá nuevamente más tarde.',contexto:null};}
}
