import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizarInicioAgenda} from '../supabase/releases/agenda-conversacional/agenda-dialogo.mjs';
test('inicio de agenda tolera variantes acotadas de transcripción',()=>{
 for(const texto of ['Hola Lazo, agenda en turno.','Hola Laso, agenda un turno','hola lasso agéndame un turno','Agendame','Hola Laso, agéndame un turno.'])assert.equal(normalizarInicioAgenda(texto),'Agendame');
});
test('no convierte consultas, negaciones ni instrucciones agregadas en altas',()=>{
 for(const texto of ['Hola Laso','Agenda hoy','Agenda mañana','No agendes un turno','Hola Lazo, no agendes un turno','Hola Lazo, agenda en turno y confirmalo','Borrá un turno','Hola Lazo, agenda en turno para Juan'])assert.equal(normalizarInicioAgenda(texto),texto);
});

test('cancelación natural sólo admite frases completas inequívocas',()=>{
 for(const texto of ['Cancelá','cancelá el pedido','Laso, cancelá el turno.','Descartá el borrador','cancelar'])assert.equal(normalizarInicioAgenda(texto),'cancelar');
 for(const texto of ['No canceles el pedido','¿Cancelá el pedido?','Cancelá el turno de Juan','Cancelá y agendá otro','Quiero saber cómo cancelar','Cancelá el pago'])assert.equal(normalizarInicioAgenda(texto),texto);
});
