import test from 'node:test';
import assert from 'node:assert/strict';
import {tipoCliente} from '../supabase/releases/consulta-carpeta/clientes-alta.mjs';
test('pedidos completos de alta con lenguaje natural y cortesía',()=>{
 for(const texto of ['Laso crear cliente','Hola Laso, quiero cargar un cliente, por favor.','Necesito registrar un cliente','Laso, agregame un nuevo cliente.','Dame de alta un cliente','nuevo cliente','cliente nuevo','alta de cliente','Dar de alta a un cliente','Lazo, creá un cliente!']) assert.equal(tipoCliente(texto)?.tipo,'nuevo',texto);
});
test('menciones, negaciones, citas, datos extra y órdenes mixtas no inician altas',()=>{
 for(const texto of ['No quiero un nuevo cliente','No dar de alta un cliente','Dijo "nuevo cliente"','"crear cliente"','Cómo crear cliente','¿Crear cliente?','Nuevo cliente y agendame mañana','Crear cliente y confirmar','Crear cliente sin confirmación','Agregame un cliente y anotá un pago','Mi nuevo cliente','No necesito registrar un cliente','Necesito no crear cliente']) assert.notEqual(tipoCliente(texto)?.tipo,'nuevo',texto);
});
test('confirmación sigue exigiendo el código exacto',()=>{
 assert.deepEqual(tipoCliente('CONFIRMAR ALTA abcdef12'),{tipo:'confirmar',codigo:'abcdef12'});
 for(const texto of ['CONFIRMAR ALTA abcdef12.','confirmar alta abcdef12 y agendar','quiero confirmar alta abcdef12']) assert.notEqual(tipoCliente(texto)?.tipo,'confirmar');
});

test('nombre inicial evita repetirlo y conserva acentos',()=>{
 for(const texto of ['Laso, creá un cliente: Ana Prueba','Crear cliente Ana Prueba','Hola Laso, quiero cargar un cliente Ana Prueba.'])assert.deepEqual(tipoCliente(texto),{tipo:'nuevo',nombreInicial:'Ana Prueba'});
 assert.deepEqual(tipoCliente('Agregame un cliente: José Pérez'),{tipo:'nuevo',nombreInicial:'José Pérez'});
 for(const texto of ['Crear cliente Ana Prueba y agendame','Crear cliente Ana Prueba sin confirmar','Crear cliente: Ana Prueba; teléfono 3510000000','Crear cliente: Ana','Crear cliente: "Ana Prueba"','No crear cliente Ana Prueba','Crear cliente Ana Prueba y anotá un pago'])assert.notEqual(tipoCliente(texto)?.tipo,'nuevo',texto);
});
