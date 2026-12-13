const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../crm/js/clientes.js'),'utf8');
async function entorno(direcciones=[]){
 const nodos=new Map(),eventos={},writes=[],carpetas=[];
 function nodo(){return {value:'',dataset:{},hidden:true,checked:false,innerHTML:'',textContent:'',children:[],handlers:{},classList:{toggle(){}},addEventListener(k,f){this.handlers[k]=f},appendChild(n){this.children.push(n)},focus(){},scrollIntoView(){}}}
 const get=id=>{if(!nodos.has(id))nodos.set(id,nodo());return nodos.get(id)};
 const cliente={id:'cliente-a',nombre_completo:'Rita Prueba',telefono_principal:'3510000123',activo:true,direcciones_clientes:direcciones};
 const otros={id:'cliente-b',nombre_completo:'Rita Prueba',telefono_principal:'3510000124',activo:true,direcciones_clientes:[]};
 const service={listarClientes:async()=>({ok:true,data:[cliente,otros]}),actualizarCliente:async(id,datos)=>{writes.push(['cliente',id,datos]);return {ok:true,data:{id}}},crearCliente:async()=>{writes.push(['alta']);return {ok:true,data:{id:cliente.id}}},crearDireccion:async(id,d)=>{writes.push(['direccion',id,d]);return {ok:true}},actualizarDireccion:async(id,c,d)=>{writes.push(['editar-direccion',id,c,d]);return {ok:true}}};
 const window={ClientesSupabaseService:service,AuthSupabaseService:{verificarSesionOperativa:async()=>({ok:true})},CarpetaClienteService:{trabajos:async()=>[]},mostrarCarpetaCliente:id=>carpetas.push(id)};
 const document={getElementById:get,querySelector:()=>null,createElement:nodo,body:nodo(),documentElement:nodo(),addEventListener:(k,f)=>eventos[k]=f};
 vm.runInNewContext(source,{window,document,console,setTimeout:()=>0,clearTimeout(){},sessionStorage:{setItem(){throw Error('No crear orden')}},confirm:()=>false});
 eventos.DOMContentLoaded();await new Promise(setImmediate);
 const click=async(a,id='cliente-a')=>get('listaClientes').handlers.click({target:{closest:selector=>selector==='[data-action]'?{dataset:{action:a}}:selector==='[data-client-id]'?{dataset:{clientId:id}}:null}});
 const submit=()=>get('clienteForm').handlers.submit({preventDefault(){},stopPropagation(){}});
 return {get,writes,carpetas,click,submit};
}
test('Ficha sin domicilio: leer, editar teléfono y guardar sin crear dirección ni orden',async()=>{
 const e=await entorno();assert.match(e.get('clienteDetalle').innerHTML,/No hay direcciones cargadas/);assert.equal(e.writes.length,0);
 await e.click('editar-cliente');assert.equal(e.get('clienteNombre').value,'Rita Prueba');e.get('clienteTelefono').value='3510000125';await e.submit();
 assert.equal(e.writes.length,1);assert.equal(e.writes[0][0],'cliente');assert.equal(e.writes[0][1],'cliente-a');assert.match(e.get('clientesMensaje').textContent,/guardado correctamente/);
 await e.click('ver-cliente','cliente-b');assert.equal(e.carpetas.at(-1),'cliente-b');
});
for(const campo of ['Calle','Numero','Piso','Ciudad'])test(`Dirección parcial (${campo}) se rechaza antes de actualizar cliente`,async()=>{
 const e=await entorno();await e.click('editar-cliente');e.get('clienteDireccion'+campo).value='Prueba';await e.submit();assert.equal(e.writes.length,0);assert.match(e.get('clienteModalMensaje').textContent,/Ingresá/);
});
test('Agregar dirección explícita al editar conserva el vínculo al cliente',async()=>{
 const e=await entorno();await e.click('editar-cliente');e.get('clienteDireccionCalle').value='Calle Prueba';e.get('clienteDireccionNumero').value='123';await e.submit();assert.deepEqual(e.writes.map(w=>w[0]),['cliente','direccion']);assert.equal(e.writes[1][1],'cliente-a');
});
test('Dirección existente sigue usando actualización y no permite vaciar campos requeridos',async()=>{
 const e=await entorno([{id:'dir-a',activo:true,es_principal:true,calle:'Prueba',numero:'123'}]);await e.click('editar-cliente');e.get('clienteDireccionCalle').value='';await e.submit();assert.equal(e.writes.length,0);e.get('clienteDireccionCalle').value='Otra calle';await e.submit();assert.deepEqual(e.writes.map(w=>w[0]),['cliente','editar-direccion']);assert.equal(e.writes[1][1],'dir-a');
});
test('Nuevo cliente abre el formulario y mantiene la validación de dirección del CRM',async()=>{
 const e=await entorno();e.get('btnNuevoCliente').handlers.click();e.get('clienteNombre').value='Persona Prueba';e.get('clienteTelefono').value='3510000123';await e.submit();assert.equal(e.writes.length,0);assert.match(e.get('clienteModalMensaje').textContent,/calle/);
});
