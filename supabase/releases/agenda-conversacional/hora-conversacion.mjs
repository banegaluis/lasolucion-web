// Gramática acotada: sin modelos, contexto externo ni suposición de AM/PM.
const PALABRAS={una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12};
const formato=(h,m)=>String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');
export function interpretarHoraConversacion(texto){
 if(typeof texto!=='string'||texto.length>100||/[\r\n]/.test(texto))return null;
 const s=texto.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ +/g,' ');
 // Compatibilidad con el formato numérico explícito de 24 horas existente.
 const n=s.match(/^(?:a las?\s+)?(\d{1,2})(?::(\d{2}))?(?:\s*(?:h|hs|horas))?$/);
 if(n)return +n[1]<24&&+(n[2]??0)<60?formato(+n[1],+(n[2]??0)):null;
 if(/^(?:a las? )?(?:doce|12) del mediodia$/.test(s))return '12:00';
 const m=s.match(/^(?:a las? )?(una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|\d{1,2})(?:(?::(\d{2}))| y (media|cuarto))? de la (manana|tarde|noche|madrugada)$/);
 if(!m)return null;
 let h=PALABRAS[m[1]]??Number(m[1]);
 const minutos=m[2]!==undefined?Number(m[2]):m[3]==='media'?30:m[3]==='cuarto'?15:0;
 if(h<1||h>11||minutos>59)return null; // Las doce requieren mediodía u hora 24 h.
 const periodo=m[4];
 // Una a seis de la noche puede referirse a la madrugada y a otro día.
 // Pedir HH:MM y fecha explícita en lugar de convertirlo a la tarde.
 if(periodo==='noche'&&h<=6)return null;
 if(periodo==='tarde'||periodo==='noche')h+=12;
 return formato(h,minutos);
}
