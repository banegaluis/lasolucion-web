import test from 'node:test';
import assert from 'node:assert/strict';
import {tipoCliente,gestionarCliente} from '../supabase/releases/agenda-conversacional/clientes-alta.mjs';
test('crear cliente reconoce el comando natural acotado',()=>{
 for(const s of ['Laso crear cliente','Laso, crear cliente','Hola Laso, crear un cliente.','Lazo creá un cliente','crear cliente'])assert.equal(tipoCliente(s)?.tipo,'nuevo');
 for(const s of ['No crear cliente','Laso no crear cliente','¿Crear cliente?','Cómo crear cliente','Crear cliente y confirmar','Crear cliente sin confirmación'])assert.notEqual(tipoCliente(s)?.tipo,'nuevo');
});
test('comando vacío prepara sólo borrador y pide datos, tanto texto como audio transcrito',async()=>{
 for(const tipo of ['texto','audio']){
 const writes=[];
 const s='Laso crear cliente';
 const respuesta=await gestionarCliente({}, {tipo,evento_id:'sintetico',acceso_id:'local',perfil_id:'local',version_acceso:1},tipoCliente(s),s,async(c,r,p)=>{writes.push({r,p});});
 assert.equal(writes.length,1);assert.equal(writes[0].r,'laso_altas_pendientes');
 assert.equal(writes[0].p.datos.listo,false);assert.match(respuesta,/Cuál es el nombre del cliente/);
 assert.doesNotMatch(respuesta,/CONFIRMAR ALTA/);
 }
});
