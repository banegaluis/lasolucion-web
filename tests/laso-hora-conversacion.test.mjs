import test from 'node:test';
import assert from 'node:assert/strict';
import {interpretarHoraConversacion as hora} from '../supabase/functions/laso-privado/hora-conversacion.mjs';
import {conversarTurno} from '../supabase/functions/laso-privado/turnos-conversacion.mjs';
test('horarios hablados con período explícito se normalizan',()=>{
 for(const [texto,valor] of [['a las tres y media de la tarde','15:30'],['a la una y cuarto de la tarde','13:15'],['diez de la mañana','10:00'],['A LAS NUEVE DE LA NOCHE','21:00'],['dos y cuarto de la madrugada','02:15'],['3:45 de la tarde','15:45'],['doce del mediodía','12:00']])assert.equal(hora(texto),valor,texto);
});
test('horas incompletas, alternativas e instrucciones adicionales piden aclaración',()=>{
 for(const texto of ['a las tres','diez y media','a las doce de la noche','doce de la mañana','15 de la tarde','3:70 de la tarde','tres o cuatro de la tarde','tres de la tarde y confirmá','tres menos cuarto de la tarde','mañana','tres\nde la tarde',null,{}])assert.equal(hora(texto),null,String(texto));
});
test('conserva la gramática numérica de 24 horas y rechaza valores fuera de rango',()=>{
 for(let h=0;h<24;h++)for(const min of [0,15,30,59]){
  const texto=String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');assert.equal(hora(texto),texto);
 }
 for(const texto of ['24:00','-1:00','10:60'])assert.equal(hora(texto),null);
 assert.equal(hora('a las 10'),'10:00');
});
test('transcripción de horario alimenta resumen; corregir requiere código nuevo',()=>{
 const operador={acceso_id:'11111111-1111-4111-8111-111111111111',perfil_id:'22222222-2222-4222-8222-222222222222',version_acceso:1};
 const hablar=(texto,sesion=null)=>conversarTurno({operador,sesion,ahora:new Date('2026-12-02T18:00:00Z'),mensaje:{tipo:'transcripcion',reenviado:false,texto}});
 const a=hablar('Agendame; cliente: Persona Sintética; direccion: Taller; trabajo: Revisar equipo; fecha: mañana');
 const b=hablar('tres y media de la tarde',a.sesion);
 assert.equal(b.sesion.campos.inicio,'15:30');assert.equal(b.sesion.campos.fin,undefined);
 const c=hablar('cinco de la tarde',b.sesion);assert.equal(c.estado,'propuesta');assert.match(c.mensaje,/15:30 a 17:00/);
 const d=hablar('inicio: cuatro de la tarde',c.sesion);assert.notEqual(c.sesion.codigo,d.sesion.codigo);
 assert.match(d.mensaje,/16:00 a 17:00/);
 const e=hablar('CONFIRMAR TURNO '+d.sesion.codigo,d.sesion);assert.equal(e.estado,'aclarar');
});

test('noche entre una y seis requiere aclarar hora y fecha, nunca suma doce',()=>{
 for(const n of ['una','dos','tres','cuatro','cinco','seis','1','2','3','4','5','6']){
  assert.equal(hora(n+' de la noche'),null,n);
  assert.equal(hora(n+' y media de la noche'),null,n);
 }
 assert.equal(hora('una de la madrugada'),'01:00');
 assert.equal(hora('una de la tarde'),'13:00');
 assert.equal(hora('once de la noche'),'23:00');
});
test('corrección nocturna ambigua no cambia hora ni mantiene código confirmable',()=>{
 const operador={acceso_id:'11111111-1111-4111-8111-111111111111',perfil_id:'22222222-2222-4222-8222-222222222222',version_acceso:1};
 const ahora=new Date('2026-12-02T18:00:00Z');
 const r=conversarTurno({operador,ahora,mensaje:{tipo:'texto',texto:'Agendame; cliente: Persona Sintética; direccion: Taller; trabajo: Revisar equipo; fecha: mañana; inicio: 10:00; fin: 15:00'}});
 const c=conversarTurno({operador,ahora,sesion:r.sesion,mensaje:{tipo:'transcripcion',reenviado:false,texto:'inicio: una de la noche'}});
 assert.equal(c.estado,'aclarar');assert.equal(c.sesion.campos.inicio,'10:00');assert.equal(c.sesion.codigo,undefined);
});
