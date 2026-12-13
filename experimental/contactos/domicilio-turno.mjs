// Propuesta explícita. No infiere ciudad/provincia ni escribe datos.
export function interpretarDomicilioNuevo(texto){
 if(typeof texto!=='string'||texto.length>250||/[\r\n\u0000-\u001f\u007f;:<>"“”]/.test(texto))return null;
 const partes=texto.trim().split(',').map(s=>s.trim());
 if(partes.length!==3)return null;
 const calleNumero=partes[0].match(/^([\p{L}\d][\p{L}\d .'-]{1,120}?)\s+(\d{1,8})$/u);
 if(!calleNumero||!partes.slice(1).every(s=>/^[\p{L}][\p{L} .'-]{1,79}$/u.test(s)))return null;
 const normal=texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if(/\b(?:no|cancelar|confirmar|agendame|crear|borrar|pagar|enviar)\b/.test(normal))return null;
 return {calle:calleNumero[1],numero:calleNumero[2],ciudad:partes[1],provincia:partes[2]};
}
export function resumenDomicilioNuevo(datos){
 const texto=`${datos?.calle||''} ${datos?.numero||''}, ${datos?.ciudad||''}, ${datos?.provincia||''}`;
 const valido=interpretarDomicilioNuevo(texto);
 if(!valido)throw Error('Domicilio incompleto');
 return texto;
}
