import test from 'node:test';
import assert from 'node:assert/strict';
import {contactoDesdeTexto,contactoDesdeTarjeta,normalizarTelefono,elegirTelefono,borradorContacto} from '../experimental/contactos/alta-contacto.mjs';
test('inicio y texto con nombre y teléfono sin domicilio',()=>{
 assert.equal(contactoDesdeTexto('Laso, cargame un cliente nuevo').estado,'pedir_nombre');
 const p=contactoDesdeTexto('Laso, cargame a Rita Prueba, teléfono 351 000 0123');
 assert.equal(p.estado,'resumen');assert.equal(p.nombre,'Rita Prueba');assert.deepEqual(p.telefonos,['3510000123']);
 assert.deepEqual(borradorContacto(p),{solo_cliente:true,guiada:true,domicilio_pendiente:true,nombre:'Rita',apellido:'Prueba',telefono:'3510000123',listo:true,pregunta:null});
});
test('niega citas, negaciones, órdenes mixtas y números ambiguos',()=>{
 for(const t of ['No cargame a Rita Prueba, teléfono 3510000123','Laso, no cargame un cliente nuevo','"Laso, cargame un cliente nuevo"','Laso, cargame a Rita Prueba, teléfono 3510000123 y agendame','Laso, cargame a Rita Prueba, teléfono 3510000123/3510000124'])assert.equal(contactoDesdeTexto(t),null);
 for(const n of ['1234567','351 15 000 0123','+1 202 555 0123','3510000123 ext 2'])assert.equal(normalizarTelefono(n),null);
});
test('formatos equivalentes explícitos sin inferir código de área',()=>{
 for(const n of ['3510000123','03510000123','+54 3510000123','+54 9 351 000 0123'])assert.equal(normalizarTelefono(n),'3510000123');
});
test('tarjeta individual no conserva campos ajenos al alta',()=>{
 const r=contactoDesdeTarjeta([{name:{formatted_name:'Rita Prueba'},phones:[{phone:'+54 9 351 000 0123'}],emails:[{email:'excluir@example.test'}],addresses:[{street:'No copiar'}]}]);
 assert.equal(r.estado,'resumen');assert.doesNotMatch(JSON.stringify(r),/excluir|No copiar/);
 assert.equal(contactoDesdeTarjeta([]).estado,'una_tarjeta_por_vez');
 assert.equal(contactoDesdeTarjeta([{},{}]).estado,'una_tarjeta_por_vez');
});
test('múltiples números requieren selección y equivalentes se deduplican',()=>{
 const r=contactoDesdeTarjeta([{name:{formatted_name:'Rita Prueba'},phones:[{phone:'3510000123'},{phone:'+5493510000123'},{phone:'3510000124'}]}]);
 assert.equal(r.estado,'elegir_telefono');assert.equal(r.telefonos.length,2);assert.throws(()=>borradorContacto(r));
 assert.equal(elegirTelefono(r,0).estado,'aclarar_seleccion');assert.equal(elegirTelefono(r,'2').estado,'aclarar_seleccion');
 assert.equal(borradorContacto(elegirTelefono(r,2)).telefono,'3510000124');assert.equal(r.telefonos.length,2);
});
test('entradas defectuosas no generan borrador listo',()=>{
 for(const c of [null,{}, {name:{formatted_name:'Rita'},phones:[{phone:'3510000123'}]}, {name:{formatted_name:'Rita Prueba'},phones:[{phone:'123'}]}])assert.throws(()=>borradorContacto(contactoDesdeTarjeta([c])));
});

test('un signo internacional no permite interpretar un número extranjero como nacional',()=>{
 for(const n of ['+3510000123','+03510000123','+5491234567']){
  assert.equal(normalizarTelefono(n),null);
  assert.equal(contactoDesdeTarjeta([{name:{formatted_name:'Rita Prueba'},phones:[{phone:n}]}]).estado,'aclarar_telefono');
 }
});
