import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('CAS experimental de borradores; ejecución secuencial aislada',async t=>{
 const db=new PGlite();
 const leer=p=>readFile(new URL(p,import.meta.url),'utf8');
 const datos={solo_cliente:true,domicilio_pendiente:true,nombre:'Persona',apellido:'Sintética'};
 try{
  await db.exec(await leer('../concurrencia/contactos-esquema.sql'));
  await db.exec('alter table laso_altas_pendientes add column evento_id text not null unique');
  await db.exec(await leer('../../experimental/contactos/borrador-cas-propuesta.sql'));
  const evento=async id=>db.query(`insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto)
   select $1,id,perfil_id,1,numero,'texto','Entrada sintética' from bot_accesos`,[id]);
  const guardar=async(id,base=null,nueva=true,d=datos,codigo='abcdef01')=>(await db.query(
   'select laso_reemplazar_borrador_cliente(numero,1,$1,$2,$3,$4,$5) r from bot_accesos',
   [id,base,nueva,JSON.stringify(d),codigo])).rows[0].r;
  const limpiar=()=>db.exec('truncate bot_borradores,laso_altas_pendientes;update acceso set activo=true');
  await t.test('service_role necesita permisos de bloqueo e inserción; no modifica accesos ni clientes',async()=>{
   await limpiar();await evento('uno');
   // Concesiones exclusivamente locales. No reproducen RLS ni BYPASSRLS de producción.
   await db.exec(`grant select on acceso,bot_accesos,perfiles,bot_borradores,laso_altas_pendientes to service_role;
    grant insert(evento_id,acceso_id,perfil_id,version_acceso,datos,codigo,creado) on laso_altas_pendientes to service_role;
    set role service_role`);
   try{await assert.rejects(guardar('uno'),e=>e.code==='42501');}finally{await db.exec('reset role');}
   assert.equal((await db.query('select count(*)::int n from laso_altas_pendientes')).rows[0].n,0);
   // PostgreSQL exige algún UPDATE para SELECT ... FOR SHARE/UPDATE, aun sin UPDATE real.
   await db.exec(`grant update(updated_at) on bot_accesos to service_role;
    grant update(id) on perfiles to service_role;
    grant update(cliente_id) on laso_altas_pendientes to service_role;set role service_role`);
   let primera;
   try{
    primera=await guardar('uno');assert.equal(primera.estado,'preparado');
    assert.deepEqual(await guardar('uno'),primera);
    await assert.rejects(db.exec("update bot_accesos set numero='ajeno'"),e=>e.code==='42501');
    await assert.rejects(db.exec("update laso_altas_pendientes set datos='{}'"),e=>e.code==='42501');
    await assert.rejects(db.exec('delete from laso_altas_pendientes'),e=>e.code==='42501');
    await assert.rejects(db.exec("insert into clientes(nombre) values('No autorizado')"),e=>e.code==='42501');
   }finally{await db.exec('reset role');}
   const antes=(await db.query('select * from laso_altas_pendientes')).rows;
   await evento('dos');
   await db.exec('revoke insert(evento_id,acceso_id,perfil_id,version_acceso,datos,codigo,creado) on laso_altas_pendientes from service_role;set role service_role');
   try{await assert.rejects(guardar('dos',primera.id,false,{...datos,telefono:'3510000123'},'abcdef02'),e=>e.code==='42501');}finally{await db.exec('reset role');}
   assert.deepEqual((await db.query('select * from laso_altas_pendientes')).rows,antes);
   assert.equal((await db.query('select count(*)::int n from clientes')).rows[0].n,0);
  });
  await t.test('mismo evento y contenido es idempotente; contenido distinto se rechaza',async()=>{
   await limpiar();await evento('uno');const r=await guardar('uno');assert.equal(r.estado,'preparado');
   assert.deepEqual(await guardar('uno'),r);
   assert.equal((await guardar('uno',null,true,{...datos,nombre:'Otra'})).estado,'evento_reutilizado');
   assert.equal((await db.query('select count(*)::int n from laso_altas_pendientes')).rows[0].n,1);
  });
  await t.test('dos correcciones basadas en la misma revisión: solo la primera reemplaza',async()=>{
   await limpiar();await evento('uno');const r=await guardar('uno');await evento('dos');await evento('tres');
   const siguiente=await guardar('dos',r.id,false,{...datos,telefono:'3510000123'},'abcdef02');
   assert.equal(siguiente.estado,'preparado');
   assert.equal((await guardar('tres',r.id,false,{...datos,nombre:'Otra'},'abcdef03')).estado,'reemplazado');
   assert.equal((await guardar('uno')).estado,'reemplazado');
   assert.deepEqual((await db.query('select datos from laso_altas_pendientes order by creado desc limit 1')).rows[0].datos,{...datos,telefono:'3510000123'});
  });
  await t.test('evento recibido antes del borrador actual no lo reemplaza aunque conozca su UUID',async()=>{
   for(const nueva of [false,true]){
    await limpiar();await evento('atrasado');await evento('vigente');
    await db.exec("update bot_borradores set recibido_en=clock_timestamp()-interval '1 minute' where evento_id='atrasado'");
    const actual=await guardar('vigente');assert.equal(actual.estado,'preparado');
    const antes=(await db.query('select * from laso_altas_pendientes')).rows;
    const r=await guardar('atrasado',actual.id,nueva,{...datos,nombre:'Anterior'},'abcdef02');
    assert.equal(r.estado,'reemplazado');
    assert.deepEqual((await db.query('select * from laso_altas_pendientes')).rows,antes);
    // El reintento exacto del evento que originó la cabeza conserva idempotencia.
    assert.deepEqual(await guardar('vigente'),actual);
   }
  });
  await t.test('alta nueva también compara la revisión y no revive cancelaciones',async()=>{
   await limpiar();await evento('uno');const r=await guardar('uno');await evento('dos');
   assert.equal((await guardar('dos',null,true,datos,'abcdef02')).estado,'reemplazado');
   await db.exec("update laso_altas_pendientes set datos=datos||'{\"cancelado\":true}'::jsonb");
   assert.equal((await guardar('dos',r.id,false,datos,'abcdef02')).estado,'vencido');
   assert.equal((await guardar('dos',r.id,true,datos,'abcdef02')).estado,'preparado');
  });
  await t.test('consumido, vencido y código reutilizado no se corrigen',async()=>{
   for(const alteracion of ["cliente_id=gen_random_uuid()","orden_id=gen_random_uuid()","creado=clock_timestamp()-interval '31 minutes'"]){
    await limpiar();await evento('uno');const r=await guardar('uno');await evento('dos');
    await db.exec('update laso_altas_pendientes set '+alteracion);
    assert.equal((await guardar('dos',r.id,false,datos,'abcdef02')).estado,'vencido');
   }
   await limpiar();await evento('uno');const r=await guardar('uno');await evento('dos');
   assert.equal((await guardar('dos',r.id,false)).estado,'codigo_reutilizado');
  });
  await t.test('revocación, evento ajeno y evento vencido no escriben',async()=>{
   await limpiar();await evento('uno');await db.exec('update acceso set activo=false');
   assert.equal((await guardar('uno')).estado,'denegado');
   await db.exec('update acceso set activo=true;update bot_borradores set perfil_id=gen_random_uuid()');
   assert.equal((await guardar('uno')).estado,'evento_invalido');
   await limpiar();await evento('uno');await db.exec("update bot_borradores set recibido_en=clock_timestamp()-interval '31 minutes'");
   assert.equal((await guardar('uno')).estado,'evento_invalido');
   assert.equal((await db.query('select count(*)::int n from laso_altas_pendientes')).rows[0].n,0);
  });
  await t.test('rollback no deja borrador; ningún caso crea cliente u orden',async()=>{
   await limpiar();await evento('uno');await db.exec('begin');assert.equal((await guardar('uno')).estado,'preparado');await db.exec('rollback');
   assert.deepEqual((await db.query('select (select count(*)::int from laso_altas_pendientes) borradores,(select count(*)::int from clientes) clientes,(select count(*)::int from ordenes) ordenes')).rows[0],{borradores:0,clientes:0,ordenes:0});
  });
  await t.test('rechaza aislamiento no soportado; roles públicos sin ejecución y sin elevación',async()=>{
   await db.exec('begin isolation level repeatable read');assert.equal((await guardar('uno')).estado,'aislamiento_no_admitido');await db.exec('rollback');
   const r=(await db.query("select prosecdef,has_function_privilege('anon',oid,'execute') anon,has_function_privilege('authenticated',oid,'execute') autenticado,has_function_privilege('service_role',oid,'execute') servicio from pg_proc where proname='laso_reemplazar_borrador_cliente'")).rows[0];
   assert.deepEqual(r,{prosecdef:false,anon:false,autenticado:false,servicio:true});
   for(const rol of ['anon','authenticated']){
    await db.exec('set role '+rol);
    try{await assert.rejects(db.exec("select public.laso_reemplazar_borrador_cliente('',1,'',null,true,'{}','abcdef01')"),e=>e.code==='42501');}finally{await db.exec('reset role');}
   }
  });
  await t.test('demora de lectura no extiende vigencia del evento ni del borrador',async()=>{
   for(const caso of ['evento','borrador']){
    await limpiar();await evento('uno');const base=await guardar('uno');await evento('dos');
    await db.exec('begin');
    try{
     // Retraso local mediante política de la fixture: no simula bloqueos multiconexión.
     await db.exec(`create function public.demora_cas_local() returns boolean language plpgsql as $$begin perform pg_sleep(0.8);return true;end$$;
      alter table laso_altas_pendientes enable row level security;
      create policy demora_lectura on laso_altas_pendientes for select to service_role using(public.demora_cas_local());
      create policy permite_bloqueo on laso_altas_pendientes for update to service_role using(true);
      create policy permite_insert on laso_altas_pendientes for insert to service_role with check(true);
      grant insert(evento_id,acceso_id,perfil_id,version_acceso,datos,codigo,creado) on laso_altas_pendientes to service_role;`);
     if(caso==='evento')await db.exec("update laso_altas_pendientes set creado=clock_timestamp()-interval '31 minutes';update bot_borradores set recibido_en=clock_timestamp()-interval '30 minutes'+interval '0.5 seconds' where evento_id='dos'");
     else await db.exec("update laso_altas_pendientes set creado=clock_timestamp()-interval '30 minutes'+interval '0.5 seconds'");
     const antes=(await db.query('select * from laso_altas_pendientes')).rows;
     await db.exec('set role service_role');
     let r;
     try{r=await guardar('dos',base.id,caso==='evento',{...datos,telefono:'3510000123'},'abcdef02');}finally{await db.exec('reset role');}
     assert.equal(r.estado,caso==='evento'?'evento_invalido':'vencido');
     assert.deepEqual((await db.query('select * from laso_altas_pendientes')).rows,antes);
    }finally{await db.exec('reset role;rollback');}
   }
  });
  await t.test('reversión elimina solo función y conserva borradores',async()=>{
   await limpiar();await evento('uno');await guardar('uno');
   const antes=(await db.query('select * from laso_altas_pendientes')).rows;
   await db.exec(await leer('../../experimental/contactos/borrador-cas-reversion.sql'));
   assert.deepEqual((await db.query('select * from laso_altas_pendientes')).rows,antes);
   assert.equal((await db.query("select to_regprocedure('public.laso_reemplazar_borrador_cliente(text,integer,text,uuid,boolean,jsonb,text)') f")).rows[0].f,null);
  });
  await t.test('reinstalar tras reversión conserva identidad, idempotencia y permisos privados',async()=>{
   const antes=(await db.query('select * from laso_altas_pendientes')).rows;
   assert.equal(antes.length,1);
   await db.exec(await leer('../../experimental/contactos/borrador-cas-propuesta.sql'));
   const permisos=(await db.query("select prosecdef,has_function_privilege('anon',oid,'execute') anon,has_function_privilege('authenticated',oid,'execute') autenticado,has_function_privilege('service_role',oid,'execute') servicio from pg_proc where proname='laso_reemplazar_borrador_cliente'")).rows[0];
   assert.deepEqual(permisos,{prosecdef:false,anon:false,autenticado:false,servicio:true});
   await db.exec('set role service_role');
   try{
    const repetido=await guardar('uno');
    assert.equal(repetido.estado,'preparado');
    assert.equal(repetido.id,antes[0].id);
    assert.equal(repetido.codigo,antes[0].codigo);
   }finally{await db.exec('reset role');}
   assert.deepEqual((await db.query('select * from laso_altas_pendientes')).rows,antes);
   for(const rol of ['anon','authenticated']){
    await db.exec('set role '+rol);
    try{await assert.rejects(db.exec("select public.laso_reemplazar_borrador_cliente('',1,'uno',null,true,'{}','abcdef01')"),e=>e.code==='42501');}finally{await db.exec('reset role');}
   }
   assert.deepEqual((await db.query('select (select count(*)::int from clientes) clientes,(select count(*)::int from ordenes) ordenes')).rows[0],{clientes:0,ordenes:0});
  });
 }finally{await db.close();}
});
