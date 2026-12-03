import test from 'node:test';
import assert from 'node:assert/strict';
import {guardarPasoTurno} from '../supabase/functions/laso-privado/turnos-paso-persistido.mjs';
import {conversarTurno} from '../supabase/functions/laso-privado/turnos-conversacion.mjs';
const operador={acceso_id:'11111111-1111-4111-8111-111111111111',perfil_id:'22222222-2222-4222-8222-222222222222',version_acceso:1};
const ahora=new Date('2026-12-03T12:00:00Z');
const sesion=conversarTurno({mensaje:{tipo:'texto',texto:'Agendame'},operador,ahora}).sesion;
async function rechaza(op,base){let llamadas=0;const r=await guardarPasoTurno({mensaje:{tipo:'texto',texto:'cancelar'},operador:op,base,ahora},async()=>{llamadas++;return 2;});assert.equal(r.estado,'denegado');assert.equal(llamadas,0);}
test('identidad inválida nunca llama al repositorio, ni para descartar',async()=>{
 for(const op of [null,{}, {...operador,acceso_id:'otro'},{...operador,version_acceso:0},{...operador,version_acceso:1.5}])await rechaza(op,{revision:1,sesion});
});
test('sesión ajena o de otra versión no se descarta al cancelar',async()=>{
 for(const op of [{...operador,version_acceso:2},{...operador,perfil_id:'33333333-3333-4333-8333-333333333333'},{...operador,acceso_id:'44444444-4444-4444-8444-444444444444'}])await rechaza(op,{revision:1,sesion});
});
test('lectura sin campo sesión no equivale a sesión vacía',async()=>{
 for(const base of [{revision:0},{revision:1,sesion:undefined},{revision:1,sesion:{}}])await rechaza(operador,base);
});
test('cancelación propia guarda descarte con revisión actual',async()=>{
 let registro;const r=await guardarPasoTurno({mensaje:{tipo:'texto',texto:'cancelar'},operador,base:{revision:1,sesion},ahora},async x=>{registro=x;return 2;});
 assert.equal(r.estado,'cancelado');assert.equal(registro.sesion,null);assert.equal(registro.revision,1);
});
