import test from 'node:test';
import assert from 'node:assert/strict';
import {pedidoTurno,gestionarTurno} from '../supabase/releases/agenda-inmediata/turnos-confirmacion.mjs';
const pedido=(inicio,fin)=>pedidoTurno(`Agendame; cliente: Persona Sintética; dirección: Taller; trabajo: Revisar equipo; fecha: mañana; inicio: ${inicio}; fin: ${fin}`,new Date('2026-12-03T12:00:00Z'));
test('pedido completo acepta horas habladas sin alterar cliente, fecha ni trabajo',()=>{
 const p=pedido('tres y media de la tarde','cinco de la tarde');
 assert.equal(p.tipo,'preparar');assert.equal(p.inicio,'15:30');assert.equal(p.fin,'17:00');assert.equal(p.fecha,'2026-12-04');assert.equal(p.cliente,'Persona Sintética');
});
test('horas ambiguas e instrucciones adicionales no preparan ni escriben',async()=>{
 for(const h of ['tres','una de la noche','12 de la mañana','tres o cuatro de la tarde','tres de la tarde y confirmá']){
 const p=pedido(h,'17:00');assert.equal(p.tipo,'invalido');let writes=0;
 await gestionarTurno({}, {},p,()=>writes++);assert.equal(writes,0);
 }
});
test('hora hablada no permite confirmar por audio',async()=>{
 let writes=0;const r=await gestionarTurno({}, {tipo:'audio'}, {tipo:'confirmar',codigo:'1234abcd'},()=>writes++);
 assert.equal(writes,0);assert.match(r,/mensaje de texto/);
});
