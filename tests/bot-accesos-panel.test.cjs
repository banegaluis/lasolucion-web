const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
// DOM mínimo: prueba eventos y datos del controlador real, no renderizado visual.
function entorno(servicio){
 const nodos=new Map(),callbacks={};
 class Elemento{
  constructor(tag='div'){this.tag=tag;this.children=[];this.value='';this.checked=false;this.hidden=true;this.disabled=false;this.textContent='';}
  append(...xs){this.children.push(...xs);}
  replaceChildren(...xs){this.children=xs;}
  add(x){this.append(x);}
  focus(){}
  reset(){for(const n of nodos.values()){if(n.tag==='input')n.checked=false;}}
  querySelectorAll(q){const todos=this.children.flatMap(x=>[x,...(x.querySelectorAll?.('*')||[])]);return todos.filter(x=>q==='*'||q==='input'&&x.tag==='input'||q==='input:checked'&&x.tag==='input'&&x.checked||q==='button'&&x.tag==='button');}
 }
 const document={getElementById(id){if(!nodos.has(id))nodos.set(id,new Elemento());return nodos.get(id);},createElement:t=>new Elemento(t),createTextNode:t=>({textContent:t}),addEventListener:(k,f)=>callbacks[k]=f};
 const window={BotAccesosService:servicio};
 const context=vm.createContext({window,document,Option:function(t,v){this.textContent=t;this.value=v;}});
 for(const archivo of ['crm/js/botAccesosCore.js','crm/js/botAccesos.js'])vm.runInContext(readFileSync(archivo,'utf8'),context);
 return {nodos,abrir:()=>callbacks.DOMContentLoaded(),get:id=>document.getElementById(id)};
}
const datos=()=>({personas:[{id:'persona-sintetica',nombre:'Administrador',apellido:'Prueba',rol:'admin',activo:true,estado:'activo'}],accesos:[{id:'acceso-sintetico',perfil_id:'persona-sintetica',numero:'+5493510000000',activo:true,version:7,permisos:['agenda.consultar']}]});
function base(guardar){return {cargar:async()=>datos(),historial:async()=>[],actividad:async()=>[],guardar};}
function editar(e){e.get('listaAccesos').querySelectorAll('button').find(b=>b.textContent==='Editar permisos').onclick();}
function permiso(e){return e.get('permisosBot').querySelectorAll('input').find(i=>i.value==='clientes.consultar');}
test('panel: permiso nuevo desmarcado, resumen explícito y guardado único con versión',async()=>{
 const escrituras=[];let liberar;
 const e=entorno(base(async(...args)=>{escrituras.push(args);await new Promise(r=>liberar=r);}));
 await e.abrir();editar(e);assert.equal(permiso(e).checked,false);assert.equal(escrituras.length,0);
 permiso(e).checked=true;e.get('formBot').onsubmit({preventDefault(){}});
 assert.match(e.get('detalleBot').textContent,/Consultar listado de clientes/);assert.equal(escrituras.length,0);
 const primera=e.get('guardarBot').onclick();await e.get('guardarBot').onclick();
 assert.equal(escrituras.length,1);const [d,id,version]=escrituras[0];
 assert.deepEqual(Array.from(d.permisos),['clientes.consultar','agenda.consultar']);assert.equal(id,'acceso-sintetico');assert.equal(version,7);
 assert.ok(!d.permisos.includes('caja.consultar'));liberar();await primera;
 assert.match(e.get('estadoBot').textContent,/Permisos guardados/);
});
test('panel: volver a editar descarta el resumen y no guarda sin nueva revisión',async()=>{
 let n=0;const e=entorno(base(async()=>n++));await e.abrir();editar(e);permiso(e).checked=true;
 e.get('formBot').onsubmit({preventDefault(){}});e.get('volverBot').onclick();permiso(e).checked=false;
 await e.get('guardarBot').onclick();assert.equal(n,0);
 e.get('formBot').onsubmit({preventDefault(){}});assert.doesNotMatch(e.get('detalleBot').textContent,/Consultar listado de clientes/);
});
test('panel: conflicto de versión o revocación no anuncia guardado exitoso',async()=>{
 for(const error of ['Otro administrador cambió este acceso.','Solo un administrador activo puede abrir este panel.']){
  const e=entorno(base(async()=>{throw Error(error);}));await e.abrir();editar(e);permiso(e).checked=true;
  e.get('formBot').onsubmit({preventDefault(){}});await e.get('guardarBot').onclick();
  assert.match(e.get('estadoBot').textContent,/No se confirmó el cambio/);assert.equal(e.get('guardarBot').disabled,false);
 }
});
test('panel: carga denegada mantiene el panel oculto y no habilita edición',async()=>{
 const e=entorno({...base(async()=>assert.fail('sin escritura')),cargar:async()=>{throw Error('Sin autorización');}});
 await e.abrir();assert.equal(e.get('botPanel').hidden,true);assert.equal(e.get('nuevoAcceso').onclick,undefined);
});
