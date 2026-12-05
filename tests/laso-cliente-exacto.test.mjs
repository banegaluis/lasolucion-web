import test from 'node:test';
import assert from 'node:assert/strict';
import {extraerAlta,gestionarCliente,tipoCliente} from '../supabase/releases/cliente-independiente/clientes-alta.mjs';
const completo='nombre: Juan Sintético; dirección: Calle Prueba 123, Córdoba; teléfono: 3510000000';
test('candidato exacto prepara cliente independiente sin fecha ni trabajo',()=>{
 const {datos,faltan}=extraerAlta(completo);
 assert.deepEqual(faltan,[]);assert.equal(datos.solo_cliente,true);assert.equal(datos.listo,true);
 for(const k of ['trabajo','fecha','inicio','fin'])assert.equal(datos[k],undefined);
});
test('candidato exacto teléfono inválido vuelve a pedir teléfono y conserva identidad',()=>{
 const base=extraerAlta(completo).datos;
 const {datos}=extraerAlta('teléfono: 123',base);
 assert.equal(datos.pregunta,'telefono');assert.equal(datos.listo,false);
 assert.equal(datos.nombre,base.nombre);assert.equal(datos.calle,base.calle);
});
test('confirmación requiere código vigente y texto; sí sólo recuerda código',async()=>{
 const anterior=globalThis.fetch;let llamadas=0;
 globalThis.fetch=async()=>Response.json([{codigo:'abcdef12',datos:extraerAlta(completo).datos,creado:new Date().toISOString()}]);
 const c={supabaseUrl:'https://local.invalid',role:'local'},m={tipo:'texto'};
 const rest=async(c,r)=>{if(r==='rpc/laso_agenda_conversar')return {estado:'ok',sesion:null};llamadas++;return {estado:'registrado'};};
 try{
 for(const texto of ['SÍ','CONFIRMAR ALTA'])assert.match(await gestionarCliente(c,m,tipoCliente(texto),texto,rest),/CONFIRMAR ALTA abcdef12/);
 assert.equal(llamadas,0);
 assert.match(await gestionarCliente(c,m,tipoCliente('confirmar alta 12345678'),'confirmar alta 12345678',rest),/no corresponde/);assert.equal(llamadas,0);
 assert.match(await gestionarCliente(c,{...m,tipo:'audio'},tipoCliente('confirmar alta abcdef12'),'confirmar alta abcdef12',rest),/en texto/);assert.equal(llamadas,0);
 assert.match(await gestionarCliente(c,m,tipoCliente('confirmar alta abcdef12'),'confirmar alta abcdef12',rest),/Cliente guardado/);assert.equal(llamadas,1);
 }finally{globalThis.fetch=anterior;}
});
test('resumen muestra el código realmente persistido',async()=>{
 const anterior=globalThis.fetch;let escrito;
 globalThis.fetch=async()=>Response.json([{codigo:'11111111',datos:extraerAlta(completo).datos,creado:new Date().toISOString()}]);
 try{
 const texto='teléfono: 3510000001';
 const body=await gestionarCliente({supabaseUrl:'https://local.invalid',role:'local'},{tipo:'texto'},tipoCliente(texto),texto,async(c,r,p)=>{escrito=p;});
 assert.ok(body.includes('CONFIRMAR ALTA '+escrito.codigo));assert.equal(escrito.datos.telefono,'3510000001');assert.doesNotMatch(body,/Respondé SÍ/);
 }finally{globalThis.fetch=anterior;}
});
test('Calle al inicio sólo interpreta domicilio completo cuando se está pidiendo dirección',()=>{
 const base=extraerAlta('nombre: Juan Sintético').datos;
 const d=extraerAlta('Calle Prueba 123, Córdoba',base).datos;
 assert.equal(d.calle,'Calle Prueba');assert.equal(d.numero,'123');assert.equal(d.pregunta,'telefono');
 const etiquetada=extraerAlta('calle: Prueba',base).datos;
 assert.equal(etiquetada.calle,'Prueba');assert.equal(etiquetada.numero,undefined);assert.equal(etiquetada.pregunta,'direccion');
 const sinContexto=extraerAlta('Calle Prueba 123, Córdoba').datos;
 assert.equal(sinContexto.numero,undefined);assert.equal(sinContexto.pregunta,'nombre');
 const varios=extraerAlta('calle: Prueba; número: 123; ciudad: Córdoba; provincia: Córdoba',base).datos;
 assert.equal(varios.numero,'123');assert.equal(varios.calle,'Prueba');
});
