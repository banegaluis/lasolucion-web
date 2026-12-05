const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
function entorno(rol='admin',datos={},fallo='') {
 const consultas=[];
 const db={from(tabla){const q={select(){return q},order(){return q},range(i,j){q.i=i;q.j=j;return q},eq(k,v){q.filtro=[k,v];return q},then(resolve){consultas.push({tabla,filtro:q.filtro});const filas=(datos[tabla]||[]);resolve({data:filas.slice(q.i,q.j+1),error:fallo===tabla?{}:null});}};return q;}};
 const window={AuthSupabaseService:{verificarSesionOperativa:async()=>({ok:true,perfil:{id:a,rol}})},LaSolucionSupabase:{getClient:async()=>db}};
 vm.runInNewContext(fs.readFileSync('crm/js/services/carpetaClienteService.js','utf8'),{window});
 return {s:window.CarpetaClienteService,consultas,window};
}
test('Saldo parcial, cobro no aplicado y aislamiento aunque otro cliente comparta deuda',()=>{
 const {s}=entorno();const r=s.saldos(a,[{id:'d',cliente_id:a,tipo:'por_cobrar',monto:100},{id:'p',cliente_id:a,tipo:'cobro',monto:30,deuda_id:'d'},{cliente_id:b,tipo:'cobro',monto:50,deuda_id:'d'},{cliente_id:a,tipo:'cobro',monto:20},{cliente_id:a,tipo:'gasto',monto:10,deuda_id:'d'}]);
 assert.equal(r.deudas[0].pendiente,70);assert.equal(r.cobros.length,2);assert.equal(r.cobros[1].aplicado,false);
});
test('Presupuesto vinculado no genera deuda, consultas filtran por ID y descartan otro cliente',async()=>{
 const e=entorno('admin',{presupuestos:[{id:'p',cliente_id:a,total:253000},{id:'x',cliente_id:b,total:900}],ordenes:[{cliente_id:b}]});
 const r=await e.s.cargar(a);assert.equal(r.presupuestos.length,1);assert.equal(r.deudas.length,0);assert.equal(r.trabajos.length,0);
 assert.ok(e.consultas.every(c=>c.filtro[0]==='cliente_id'&&c.filtro[1]===a));
});
test('Colaborador no consulta tablas financieras; técnico y cliente no consultan nada',async()=>{
 const e=entorno('colaborador');await e.s.cargar(a);assert.deepEqual(e.consultas.map(c=>c.tabla),['ordenes']);
 for(const rol of ['tecnico','cliente']){const x=entorno(rol);await assert.rejects(x.s.cargar(a),/autorizada/);assert.equal(x.consultas.length,0);}
});
test('Error de Caja no se muestra como saldo cero y no impide mostrar trabajos',async()=>{
 const e=entorno('admin',{ordenes:[{cliente_id:a,id:'o'}]},'caja_movimientos');const r=await e.s.cargar(a);
 assert.equal(r.deudas,undefined);assert.equal(r.trabajos.length,1);assert.ok(r.errores.includes('movimientos'));
});
test('Paginas completas y centavos sin pérdida',async()=>{
 const e=entorno('admin',{ordenes:Array.from({length:501},(_,i)=>({id:i,cliente_id:a}))});assert.equal((await e.s.cargar(a)).trabajos.length,501);
 assert.equal(e.s.saldos(a,[{id:'d',cliente_id:a,tipo:'por_cobrar',monto:.3},{cliente_id:a,tipo:'cobro',deuda_id:'d',monto:.1}]).deudas[0].pendiente,.2);
});
test('Vista no vuelca una respuesta tardía sobre otra ficha; escapa contenido',async()=>{
 const e=entorno('admin',{ordenes:[{cliente_id:a,titulo:'<script>mal</script>'}]});
 vm.runInNewContext(fs.readFileSync('crm/js/carpetaCliente.js','utf8'),{window:e.window,Intl});
 const viejo={isConnected:false,innerHTML:''};await e.window.mostrarCarpetaCliente(a,viejo);assert.equal(viejo.innerHTML,'');
 const nuevo={isConnected:true,innerHTML:''};await e.window.mostrarCarpetaCliente(a,nuevo);assert.ok(nuevo.innerHTML.includes('&lt;script&gt;'));assert.ok(!nuevo.innerHTML.includes('<script>'));
});
test('Guardado del presupuesto conserva cliente ID y payload; rol no autorizado no llama RPC',async()=>{
 let llamada;
 const window={AuthSupabaseService:{verificarSesionOperativa:async()=>({ok:true,perfil:{rol:'admin'}})},LaSolucionSupabase:{getClient:async()=>({rpc:async(nombre,p)=>{llamada={nombre,p};return {data:p.p_id}}})}};
 vm.runInNewContext(fs.readFileSync('crm/js/services/presupuestosClienteService.js','utf8'),{window});
 const documento={alcance:'Sintético',items:[{descripcion:'Material',cantidad:1,precio:25}]};
 await window.PresupuestosClienteService.guardar('solicitud',a,documento);
 assert.equal(llamada.p.p_cliente,a);assert.equal(llamada.p.p_documento,documento);
 llamada=null;window.AuthSupabaseService.verificarSesionOperativa=async()=>({ok:true,perfil:{rol:'colaborador'}});
 await assert.rejects(window.PresupuestosClienteService.guardar('solicitud',b,documento),/administrador/);assert.equal(llamada,null);
});
test('Reintentar A después de editar B recupera el UUID de A, incluso tras recargar',()=>{
 const window={};vm.runInNewContext(fs.readFileSync('crm/js/services/presupuestosClienteService.js','utf8'),{window});
 let valor=null;const storage={getItem:()=>valor,setItem:(_,v)=>valor=v};
 const f=window.PresupuestosClienteService.solicitudPersistida;
 assert.equal(f(storage,'k','A',()=>a).id,a);
 assert.equal(f(storage,'k','B',()=>b).id,b);
 assert.equal(f(storage,'k','A',()=>{throw Error('No debe generar otro UUID')}).id,a);
 assert.equal(JSON.parse(valor).length,2);
});
test('Conserva solicitud anterior y falla cerrado ante historial corrupto o cuota agotada',()=>{
 const window={};vm.runInNewContext(fs.readFileSync('crm/js/services/presupuestosClienteService.js','utf8'),{window});
 const f=window.PresupuestosClienteService.solicitudPersistida;
 assert.equal(f({getItem:()=>JSON.stringify({huella:'A',id:a})},'k','A',()=>b).id,a);
 assert.throws(()=>f({getItem:()=>'{mal'},'k','A',()=>a));
 assert.throws(()=>f({getItem:()=>JSON.stringify([{huella:'A',id:'invalido'}])},'k','A',()=>a),/historial/);
 assert.throws(()=>f({getItem:()=>null,setItem:()=>{throw Error('cuota')}},'k','A',()=>a),/cuota/);
});
test('Descarta datos si cambian identidad, rol o vigencia de sesión durante la carga',async()=>{
 for(const final of [{ok:true,perfil:{id:a,rol:'colaborador'}},{ok:true,perfil:{id:b,rol:'admin'}},{ok:false}]) {
  const e=entorno('admin',{caja_movimientos:[{id:'privado',cliente_id:a,tipo:'cobro',monto:200}]});let n=0;
  e.window.AuthSupabaseService.verificarSesionOperativa=async()=>++n===1?{ok:true,perfil:{id:a,rol:'admin'}}:final;
  await assert.rejects(e.s.cargar(a),/sesión|Sesión/);
 }
});
test('Resumen de trabajos tampoco reutiliza datos de otra sesión',async()=>{
 const e=entorno('admin',{ordenes:[{cliente_id:a,id:'o'}]});let n=0;
 e.window.AuthSupabaseService.verificarSesionOperativa=async()=>({ok:true,perfil:{id:++n===1?a:b,rol:'admin'}});
 await assert.rejects(e.s.trabajos(),/sesión|Sesión/);
});
