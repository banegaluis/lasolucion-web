import test from 'node:test';
import assert from 'node:assert/strict';
import {pedidoTurno,gestionarTurno} from '../supabase/functions/laso-privado/turnos-confirmacion.mjs';
const now=new Date('2026-12-02T18:00:00Z');
const datos={cliente:'Persona Sintética',direccion:'Taller de prueba',trabajo:'Revisar equipo',fecha:'mañana',inicio:'10:00',fin:'12:00'};
const campos=Object.keys(datos);
const preguntas={cliente:'¿Para qué cliente?',direccion:'¿En qué domicilio?',trabajo:'¿Qué trabajo',fecha:'¿Qué día?',inicio:'¿A qué hora empieza?',fin:'¿A qué hora termina?'};
const mensaje=(omitidos=[])=>'Agendame; '+campos.filter(c=>!omitidos.includes(c)).map(c=>c+': '+datos[c]).join('; ');
const sinEscritura=()=>assert.fail('Un turno incompleto no puede escribir');
for(const campo of campos)test('pregunta específica cuando sólo falta '+campo,async()=>{
 const p=pedidoTurno(mensaje([campo]),now);
 assert.deepEqual(p,{tipo:'faltantes',faltantes:[campo]});
 const respuesta=await gestionarTurno({}, {},p,sinEscritura);
 for(const c of campos)assert.equal(respuesta.includes(preguntas[c]),c===campo);
 assert.match(respuesta,/no preparé ni registré/);
 assert.match(respuesta,/no puedo unir respuestas/);
 assert.doesNotMatch(respuesta,/Persona Sintética|Taller de prueba|CONFIRMAR [a-f0-9]/);
});
test('las 63 combinaciones incompletas no preparan ni confirman turnos',async()=>{
 for(let mask=1;mask<64;mask++){
  const omitidos=campos.filter((_,i)=>mask&(1<<i));
  const p=pedidoTurno(mensaje(omitidos),now);
  assert.deepEqual(p.faltantes,omitidos);
  const respuesta=await gestionarTurno({}, {},p,sinEscritura);
  for(const c of campos)assert.equal(respuesta.includes(preguntas[c]),omitidos.includes(c));
 }
});
test('no inventa campos de una frase libre ni interpreta una respuesta aislada como turno',()=>{
 assert.deepEqual(pedidoTurno('Agendame una visita mañana a las diez',now),{tipo:'faltantes',faltantes:campos});
 assert.equal(pedidoTurno('A las doce',now),null);
});
test('pedido completo preserva datos y normalización de fecha',()=>{
 assert.deepEqual(pedidoTurno(mensaje(),now),{tipo:'preparar',cliente:datos.cliente,direccion:datos.direccion,titulo:datos.trabajo,fecha:'2026-12-03',inicio:'10:00',fin:'12:00'});
});
test('campos vacíos son faltantes y fechas inválidas siguen bloqueadas',()=>{
 assert.deepEqual(pedidoTurno(mensaje().replace('fin: 12:00','fin:   '),now).faltantes,['fin']);
 assert.equal(pedidoTurno(mensaje().replace('mañana','31/02/2027'),now).tipo,'invalido');
 assert.equal(pedidoTurno(mensaje().replace('fin: 12:00','fin: 09:00'),now).tipo,'invalido');
});

test('campos repetidos nunca se resuelven eligiendo el último valor',async()=>{
 for(const campo of campos){
  for(const valor of [datos[campo],'Otro valor','']){
   const p=pedidoTurno(mensaje()+'; '+campo+': '+valor,now);
   assert.deepEqual(p,{tipo:'ambiguo',campo});
   const respuesta=await gestionarTurno({}, {},p,sinEscritura);
   assert.match(respuesta,/más de una vez/);assert.match(respuesta,/No preparé ni registré/);
   assert.doesNotMatch(respuesta,/Persona Sintética|Taller de prueba|Otro valor/);
  }
 }
});
test('dirección repetida con tilde o mayúsculas también pide aclaración',()=>{
 for(const campo of ['DIRECCIÓN','Dirección','direccion'])assert.deepEqual(pedidoTurno(mensaje()+'\n'+campo+': Otro domicilio',now),{tipo:'ambiguo',campo:'direccion'});
});

test('hoy con inicio pasado o en el minuto actual no prepara turno',async()=>{
 // 18:00 UTC corresponde a las 15:00 de Córdoba.
 for(const inicio of ['10:00','15:00']){
  const texto=mensaje().replace('fecha: mañana','fecha: hoy').replace('inicio: 10:00','inicio: '+inicio).replace('fin: 12:00','fin: 17:00');
  const p=pedidoTurno(texto,now);assert.equal(p.tipo,'pasado');
  assert.match(await gestionarTurno({}, {},p,sinEscritura),/ya pasó/);
 }
});
test('inicio futuro de hoy se admite y usa el día local al cruzar UTC',()=>{
 const texto=mensaje().replace('fecha: mañana','fecha: hoy').replace('inicio: 10:00','inicio: 15:01').replace('fin: 12:00','fin: 17:00');
 assert.equal(pedidoTurno(texto,now).tipo,'preparar');
 const nocturno=texto.replace('15:01','23:45').replace('17:00','23:59');
 const p=pedidoTurno(nocturno,new Date('2026-12-03T02:30:00Z'));
 assert.equal(p.tipo,'preparar');assert.equal(p.fecha,'2026-12-02');
});
