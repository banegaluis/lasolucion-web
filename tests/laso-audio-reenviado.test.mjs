import test from 'node:test';
import assert from 'node:assert/strict';
import {extraerMensajes,procesarMensajes} from '../supabase/releases/agenda-inmediata/core.mjs';
const audio=context=>({from:'5493512143961',id:'wamid.audio.local',type:'audio',audio:{id:'123456789'},context});
const extraer=messages=>extraerMensajes({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'test'},messages}}]}]},'test');
test('audio marcado como reenviado no autoriza, guarda ni transcribe',async()=>{
 for(const context of [{forwarded:true},{frequently_forwarded:true},{forwarded:false,frequently_forwarded:true},{forwarded:'true'},{forwarded:null}]){
 const rows=extraer([audio(context)]);assert.equal(rows.length,0);
 let llamadas=0;await procesarMensajes(rows,{autorizar:()=>llamadas++,insertar:()=>llamadas++});assert.equal(llamadas,0);
 }
});
test('audio sin marca o respuesta directa se mantiene compatible',()=>{
 for(const c of [undefined,{}, {forwarded:false,frequently_forwarded:false},{id:'wamid.reply.local',from:'5493512143961'}])assert.equal(extraer([audio(c)]).length,1);
});
test('un reenvío no elimina el siguiente mensaje válido del lote',()=>{
 const rows=extraer([audio({forwarded:true}),{...audio(),id:'wamid.audio.directo'}]);
 assert.deepEqual(rows.map(x=>x.evento_id),['wamid.audio.directo']);
});
