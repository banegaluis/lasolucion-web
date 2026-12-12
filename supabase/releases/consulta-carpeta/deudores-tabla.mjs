import './carpeta-calculo.js';
// Contrato aislado: el adaptador debe leer una instantánea completa y autorizada.
// No consulta Supabase, no envía mensajes y no escribe datos por sí mismo.
export function pedidoDeudores(texto){
 if(typeof texto!=='string'||texto.length>150||/[\r\n]/.test(texto))return null;
 const t=texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/^laso[, ]+/,'');
 const m=t.match(/^(?:listame quien me debe|listado de deudores)(?: pagina ([1-9]\d{0,5}))?[.!?]?$/);
 return m?{pagina:Number(m[1]||1)}:null;
}
const cents=n=>{
 if((typeof n!=='number'&&typeof n!=='string')||String(n).trim()===''||!/^\d+(?:\.\d{1,2})?$/.test(String(n)))throw Error('importe_invalido');
 const v=Math.round(Number(n)*100);if(!Number.isSafeInteger(v)||v<0)throw Error('importe_invalido');return v;
};
const sumar=(a,b)=>{const v=a+b;if(!Number.isSafeInteger(v))throw Error('importe_excesivo');return v;};
const ordenar=(a,b)=>a<b?-1:a>b?1:0;
export function paginaDeudores({clientes,movimientos,completo},pagina=1){
 if(completo!==true||!Array.isArray(clientes)||!Array.isArray(movimientos)||clientes.length>5000||movimientos.length>50000)throw Error('lectura_incompleta');
 if(!Number.isSafeInteger(pagina)||pagina<1||pagina>100000)throw Error('pagina_invalida');
 const ids=new Map();
 for(const c of clientes){if(typeof c.id!=='string'||!c.id||ids.has(c.id)||typeof c.nombre!=='string'||!c.nombre.trim())throw Error('cliente_invalido');ids.set(c.id,c.nombre);}
 const vistos=new Set(),deudas=new Map(),porCliente=new Map();
 for(const m of movimientos){
  // Presupuestos y otros módulos no forman parte de esta entrada.
  if(!['por_cobrar','cobro'].includes(m.tipo)||typeof m.id!=='string'||!m.id||vistos.has(m.id))throw Error('movimiento_invalido');
  vistos.add(m.id);cents(m.monto);
  if(!ids.has(m.cliente_id))throw Error('vinculo_incompleto');
  if(m.tipo==='por_cobrar')deudas.set(m.id,m);
  const propios=porCliente.get(m.cliente_id)||[];propios.push(m);porCliente.set(m.cliente_id,propios);
 }
 const aplicados=new Map();
 for(const m of movimientos)if(m.tipo==='cobro'&&m.deuda_id){
  const d=deudas.get(m.deuda_id);
  if(!d||d.cliente_id!==m.cliente_id)throw Error('imputacion_invalida');
  aplicados.set(d.id,sumar(aplicados.get(d.id)||0,cents(m.monto)));
 }
 for(const d of deudas.values())if((aplicados.get(d.id)||0)>cents(d.monto))throw Error('deuda_sobrepagada');
 const filas=[];
 for(const [id,propios] of porCliente){
  const {deudas}=globalThis.CarpetaClienteService.saldos(id,propios);
  const saldo=deudas.reduce((n,d)=>sumar(n,cents(d.pendiente)),0);
  if(saldo>0)filas.push({id,nombre:ids.get(id),centavos:saldo});
 }
 filas.sort((a,b)=>b.centavos-a.centavos||ordenar(a.nombre,b.nombre)||ordenar(a.id,b.id));
 const inicio=(pagina-1)*10;
 return {pagina,hayMas:inicio+10<filas.length,filas:filas.slice(inicio,inicio+10).map(({nombre,centavos})=>({nombre,centavos}))};
}
const nombre=s=>{const n=Array.from(s.replace(/[\u0000-\u001f\u007f|`\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim());return n.length>60?n.slice(0,59).join('')+'…':n.join('');};
export function mostrarDeudores(p){
 if(!p.filas.length)return p.pagina===1?'No hay saldos pendientes positivos en los datos vinculados de Caja.':'No hay deudores en esta página.';
 return `Deudores · página ${p.pagina}\nCliente | Saldo pendiente\n`+p.filas.map(f=>`${nombre(f.nombre)} | ${(f.centavos/100).toLocaleString('es-AR',{style:'currency',currency:'ARS'})}`).join('\n')+(p.hayMas?`\nPara continuar: listado de deudores página ${p.pagina+1}.`:'\nFin del listado.');
}
// Funciones inyectadas de servidor; jamás derivadas de texto/audio. Cada autorización
// debe validar número privado, acceso/version y perfil admin activo + deudas.consultar.
export async function consultarDeudores(pedido,{autorizar,leer}){
 const denegado='No tengo permiso vigente para consultar deudas.';
 try{
  if(await autorizar()!==true)return denegado;
  const pagina=paginaDeudores(await leer(),pedido?.pagina);
  const texto=mostrarDeudores(pagina);
  return await autorizar()===true?texto:denegado;
 }catch{return 'No puedo mostrar un listado confiable. Revisá los vínculos y datos de Caja.';}
}
