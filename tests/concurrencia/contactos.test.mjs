import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import pg from 'pg';

// Cluster efímero propio, socket privado; no acepta DATABASE_URL ni accede a Supabase.
test('concurrencia de contactos CRM y Laso en PostgreSQL local',async t=>{
 const propuesta=process.env.LASO_TEST_UNICIDAD_PROPUESTA==='1';
 const coordinada=process.env.LASO_TEST_COORDINACION_PROPUESTA==='1';
 assert.ok(!(propuesta&&coordinada),'Elegir una sola propuesta: unicidad o coordinación');
 const root=await mkdtemp(join(tmpdir(),'laso-pg-'));
 const pkg=dirname(dirname(fileURLToPath(import.meta.resolve('@embedded-postgres/linux-x64'))));
 const native=join(pkg,'native');
 const env={...process.env,LD_LIBRARY_PATH:join(native,'lib')};
 const data=join(root,'data');
 const ctl=(...args)=>execFileSync(join(native,'bin/pg_ctl'),['-D',data,...args],{env,stdio:'pipe'});
 const clients=[];let started=false;
 try{
  execFileSync(process.execPath,['scripts/hydrate-symlinks.js'],{cwd:pkg,stdio:'pipe'});
  execFileSync(join(native,'bin/initdb'),['-D',data,'-U','laso_local','-A','trust','--no-locale','--encoding=UTF8'],{env,stdio:'pipe'});
  ctl('-l',join(root,'servidor.log'),'-o',`-k ${root} -c listen_addresses='' -c unix_socket_permissions=0700`,'-w','start');started=true;
  async function connect(name){const c=new pg.Client({host:root,user:'laso_local',database:'postgres',application_name:name,statement_timeout:10000});await c.connect();clients.push(c);return c;}
  const admin=await connect('control'),a=await connect('confirmacion-a'),b=await connect('confirmacion-b');
  await admin.query(await readFile(new URL('./contactos-esquema.sql',import.meta.url),'utf8'));
  await admin.query('alter table laso_altas_pendientes add column evento_id text not null default gen_random_uuid()::text unique;alter table laso_altas_pendientes add unique(codigo)');
  await admin.query(await readFile(new URL('../../experimental/contactos/borrador-cas-propuesta.sql',import.meta.url),'utf8'));
  await admin.query(await readFile(new URL('../../experimental/contactos/confirmar-cliente-sin-domicilio.sql',import.meta.url),'utf8'));
  if(propuesta)await admin.query(await readFile(new URL('../../experimental/contactos/telefonos-unicos-propuesta.sql',import.meta.url),'utf8'));
  if(coordinada)await admin.query(await readFile(new URL('../../experimental/contactos/escrituras-coordinadas-propuesta.sql',import.meta.url),'utf8'));
  const acceso='00000000-0000-0000-0000-000000000001',perfil='00000000-0000-0000-0000-000000000002';
  async function preparar(){
   await admin.query('truncate '+(propuesta?'laso_contactos_unicos.telefonos,':'')+'direcciones_clientes,clientes,ordenes,bot_borradores,laso_altas_pendientes;update acceso set activo=true');
   const datos={solo_cliente:true,domicilio_pendiente:true,listo:true,nombre:'Rita',apellido:'Prueba',telefono:'3510000123'};
   await admin.query("insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,creado,datos) values('abcdef12',$1,$2,1,now()-interval '1 minute',$3)",[acceso,perfil,datos]);
   await admin.query("insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values('e',$1,$2,1,'+5493512143961','texto','CONFIRMAR ALTA abcdef12')",[acceso,perfil]);
  }
  const confirmar=async(c)=>(await c.query("select laso_confirmar_cliente('+5493512143961',1,'e') r")).rows[0].r;
  const contar=async()=>Number((await admin.query('select count(*) n from clientes')).rows[0].n);
  async function esperarBloqueo(nombre){
   const deadline=Date.now()+5000;
   while(Date.now()<deadline){
    if((await admin.query("select 1 from pg_stat_activity where application_name=$1 and wait_event_type='Lock'",[nombre])).rowCount)return;
    await new Promise(r=>setTimeout(r,10));
   }
   throw Error('No se observó el bloqueo esperado');
  }
  await t.test('dos confirmaciones del mismo evento crean un cliente',async()=>{
   await preparar();await a.query('begin');const primero=await confirmar(a);
   const pendiente=confirmar(b);await esperarBloqueo('confirmacion-b');await a.query('commit');
   assert.equal(primero.estado,'registrado');assert.deepEqual(await pendiente,primero);assert.equal(await contar(),1);
  });
  async function prepararCorreccion(){
   await preparar();
   const base=(await admin.query('select id,datos from laso_altas_pendientes')).rows[0];
   await admin.query("insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values('editar',$1,$2,1,'+5493512143961','texto','teléfono: 3510000124')",[acceso,perfil]);
   return c=>c.query("select laso_reemplazar_borrador_cliente('+5493512143961',1,'editar',$1,false,$2,'abcdef13') r",[base.id,{...base.datos,telefono:'3510000124'}]).then(r=>r.rows[0].r);
  }
  await t.test('corrección sin commit bloquea confirmación; commit invalida el código anterior',async()=>{
   const corregir=await prepararCorreccion();await a.query('begin');
   const cambio=await corregir(a);assert.equal(cambio.estado,'preparado');
   const pendiente=confirmar(b).then(value=>({value}),error=>({error}));
   try{await esperarBloqueo('confirmacion-b');}finally{await a.query('commit');}
   const resultado=await pendiente;assert.equal(resultado.error,undefined);
   assert.ok(['vencido','confirmacion_invalida'].includes(resultado.value?.estado));assert.equal(await contar(),0);
   assert.equal((await admin.query('select codigo from laso_altas_pendientes order by creado desc limit 1')).rows[0].codigo,'abcdef13');
  });
  await t.test('confirmación sin commit bloquea corrección; no se edita un alta consumida',async()=>{
   const corregir=await prepararCorreccion();await a.query('begin');
   const registrado=await confirmar(a);assert.equal(registrado.estado,'registrado');
   const pendiente=corregir(b).then(value=>({value}),error=>({error}));
   try{await esperarBloqueo('confirmacion-b');}finally{await a.query('commit');}
   const resultado=await pendiente;assert.equal(resultado.error,undefined);assert.equal(resultado.value?.estado,'vencido');
   assert.equal(await contar(),1);
   assert.equal((await admin.query("select count(*)::int n from laso_altas_pendientes where codigo='abcdef13'")).rows[0].n,0);
  });
  await t.test('rollback de corrección permite confirmar el borrador original una sola vez',async()=>{
   const corregir=await prepararCorreccion();await a.query('begin');assert.equal((await corregir(a)).estado,'preparado');
   const pendiente=confirmar(b).then(value=>({value}),error=>({error}));
   try{await esperarBloqueo('confirmacion-b');}finally{await a.query('rollback');}
   const resultado=await pendiente;assert.equal(resultado.error,undefined);assert.equal(resultado.value?.estado,'registrado');
   assert.deepEqual(await confirmar(b),resultado.value);assert.equal(await contar(),1);
   assert.equal((await admin.query('select count(*)::int n from laso_altas_pendientes')).rows[0].n,1);
  });
  await t.test('insert del CRM sin commit y confirmación Laso no duplican teléfono',async()=>{
   await preparar();await a.query('begin');
   await a.query("insert into clientes(nombre,apellido,telefono_principal) values('Persona','CRM','+54 9 3510000123')");
   // Capturar resolución/error antes de liberar CRM: ambas propuestas deben esperar.
   const pendiente=confirmar(b).then(value=>({value}),error=>({error}));
   try{await esperarBloqueo('confirmacion-b');}finally{await a.query('commit');}
   const resultado=await pendiente;
   if(propuesta||coordinada)assert.deepEqual(resultado.value,{estado:'cliente_existente'});
   else assert.ok(resultado.error?.code==='23505'||resultado.value?.estado==='cliente_existente');
   assert.equal(await contar(),1);
  });
  if(propuesta||coordinada){
   await t.test('rollback del CRM libera el teléfono para el alta de Laso',async()=>{
    await preparar();await a.query('begin');
    await a.query("insert into clientes(nombre,apellido,telefono_principal) values('Persona','CRM','+54 9 3510000123')");
    const pendiente=confirmar(b).then(value=>({value}),error=>({error}));
    try{await esperarBloqueo('confirmacion-b');}finally{await a.query('rollback');}
    const resultado=await pendiente;assert.equal(resultado.value?.estado,'registrado');
    assert.equal(await contar(),1);assert.deepEqual(await confirmar(b),resultado.value);
   });
   await t.test(coordinada?'CRM espera a Laso y conserva posibilidad de teléfono compartido':'alta de Laso sin commit bloquea duplicado desde CRM',async()=>{
    await preparar();await a.query('begin');const primero=await confirmar(a);
    const pendiente=b.query("insert into clientes(nombre,apellido,telefono_alternativo) values('Persona','CRM','+54 9 3510000123')").then(value=>({value}),error=>({error}));
    try{await esperarBloqueo('confirmacion-b');}finally{await a.query('commit');}
    const resultado=await pendiente;assert.equal(primero.estado,'registrado');
    if(coordinada){assert.equal(resultado.error,undefined);assert.equal(await contar(),2);}
    else {assert.equal(resultado.error?.code,'23505');assert.equal(resultado.error?.constraint,'laso_contacto_telefono_unico');assert.equal(await contar(),1);}
    assert.deepEqual(await confirmar(b),primero);
   });
  }
  if(coordinada)await t.test('cambio de teléfono alternativo desde CRM se reconsulta tras esperar',async()=>{
   await preparar();
   const id=(await admin.query("insert into clientes(nombre,apellido,telefono_principal) values('Persona','CRM','3510000124') returning id")).rows[0].id;
   await a.query('begin');
   await a.query("update clientes set telefono_alternativo='+54 9 3510000123' where id=$1",[id]);
   const pendiente=confirmar(b).then(value=>({value}),error=>({error}));
   try{await esperarBloqueo('confirmacion-b');}finally{await a.query('commit');}
   const resultado=await pendiente;assert.deepEqual(resultado.value,{estado:'cliente_existente'});
   assert.equal(await contar(),1);
  });
  await t.test('revocar acceso durante espera impide el alta',async()=>{
   await preparar();await a.query("begin;select pg_advisory_xact_lock(hashtext('laso_turno'),0)");
   const pendiente=confirmar(b);await esperarBloqueo('confirmacion-b');await admin.query('update acceso set activo=false');await a.query('commit');
   assert.equal((await pendiente).estado,'denegado');assert.equal(await contar(),0);
  });
 }catch(e){
  console.error(await readFile(join(root,'servidor.log'),'utf8').catch(()=>''));throw e;
 }finally{
  for(const c of clients){try{await c.query('rollback');}catch{}try{await c.end();}catch{}}
  if(started)ctl('-m','immediate','-w','stop');
  await rm(root,{recursive:true,force:true});
 }
});
