// Candidata aislada: no hace red, no guarda datos ni confirma escrituras.
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function nombreValido(s){
 return typeof s==='string'&&s.length<=100&&/^[\p{L}][\p{L}'’ -]*$/u.test(s)&&s.trim().split(/\s+/).length>=2&&!/\b(?:no|y|sin|crear|crea|agendar|agendame|confirmar|confirmacion|pagar|pago|cobra|cobrar|enviar|anota|anotar|borrar|eliminar|telefono|direccion)\b/.test(norm(s));
}
export function normalizarTelefono(valor){
 if(typeof valor!=='string'||valor.length>40||!/^\+?[\d ()-]+$/.test(valor.trim()))return null;
 let n=valor.replace(/\D/g,'');
 if(valor.trim().startsWith('+')&&!/^54(?:[1-9]\d{9}|9[1-9]\d{9})$/.test(n))return null;
 // No inferir código de área ni eliminar un 15 cuya ubicación sea ambigua.
 if(n.length===13&&n.startsWith('549'))n=n.slice(3);
 else if(n.length===12&&n.startsWith('54'))n=n.slice(2);
 else if(n.length===11&&n.startsWith('0'))n=n.slice(1);
 return /^[1-9]\d{9}$/.test(n)?n:null;
}
function propuesta(nombre,numeros){
 if(!nombreValido(nombre))return {estado:'aclarar_nombre'};
 if(!Array.isArray(numeros)||!numeros.length||numeros.length>5)return {estado:'aclarar_telefono'};
 const normalizados=numeros.map(normalizarTelefono);
 if(normalizados.some(n=>!n))return {estado:'aclarar_telefono'};
 const telefonos=[...new Set(normalizados)];
 return {estado:telefonos.length===1?'resumen':'elegir_telefono',nombre:nombre.trim().replace(/\s+/g,' '),telefonos,domicilioPendiente:true};
}
export function contactoDesdeTexto(texto){
 if(typeof texto!=='string'||texto.length>250||/[\r\n\u0000-\u001f\u007f]/.test(texto))return null;
 const t=texto.trim();
 if(/^(?:laso[, ]+)?(?:cargame|cargáme|crear|cre[aá]) (?:un )?cliente nuevo[.!]?$/i.test(t))return {estado:'pedir_nombre',domicilioPendiente:true};
 const m=t.match(/^(?:laso[, ]+)?(?:cargame|cargáme|agregame|agregáme) a (.+?),\s*tel[eé]fono\s+(\+?[\d ()-]+)[.!]?$/iu);
 return m?propuesta(m[1],[m[2]]):null;
}
export function contactoDesdeTarjeta(contactos){
 // El adaptador debe verificar HMAC, número privado, permisos y reenvíos primero.
 if(!Array.isArray(contactos)||contactos.length!==1)return {estado:'una_tarjeta_por_vez'};
 const c=contactos[0];
 if(!c||typeof c!=='object')return {estado:'aclarar_nombre'};
 const nombre=c.name?.formatted_name||[c.name?.first_name,c.name?.last_name].filter(Boolean).join(' ');
 return propuesta(nombre,Array.isArray(c.phones)?c.phones.map(p=>p?.phone):[]);
}
export function elegirTelefono(propuesta,opcion){
 if(propuesta?.estado!=='elegir_telefono'||!Number.isInteger(opcion)||opcion<1||opcion>propuesta.telefonos.length)return {estado:'aclarar_seleccion'};
 return {...propuesta,estado:'resumen',telefonos:[propuesta.telefonos[opcion-1]]};
}
export function borradorContacto(propuesta){
 if(propuesta?.estado!=='resumen'||propuesta.telefonos?.length!==1||!nombreValido(propuesta.nombre)||!normalizarTelefono(propuesta.telefonos[0]))throw Error('Contacto incompleto');
 const [nombre,...apellido]=propuesta.nombre.split(' ');
 return {solo_cliente:true,guiada:true,domicilio_pendiente:true,nombre,apellido:apellido.join(' '),telefono:propuesta.telefonos[0],listo:true,pregunta:null};
}
