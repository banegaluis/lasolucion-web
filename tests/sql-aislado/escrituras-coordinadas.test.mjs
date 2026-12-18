import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('coordinación experimental: compatibilidad y reversión, no concurrencia',async t=>{
 const db=new PGlite();
 const leer=p=>readFile(new URL(p,import.meta.url),'utf8');
 const insertar=()=>db.exec("insert into clientes(nombre,apellido,telefono_principal) values('Persona','Sintética','3510000123')");
 try{
  await db.exec(await leer('../concurrencia/contactos-esquema.sql'));
  await insertar();await insertar();
  const antes=(await db.query('select * from clientes order by id')).rows;
  const instalar=await leer('../../experimental/contactos/escrituras-coordinadas-propuesta.sql');
  await t.test('instalación conserva clientes históricos con teléfono compartido',async()=>{
   await db.exec(instalar);
   assert.deepEqual((await db.query('select * from clientes order by id')).rows,antes);
   const meta=(await db.query("select prosecdef,has_function_privilege('authenticated',oid,'EXECUTE') ejecutable from pg_proc where proname='laso_coordinar_escrituras_clientes'")).rows[0];
   assert.deepEqual(meta,{prosecdef:false,ejecutable:false});
  });
  await t.test('rol CRM con INSERT mínimo conserva teléfono compartido sin elevación',async()=>{
   await db.exec('grant insert(nombre,apellido,telefono_principal) on clientes to authenticated;set role authenticated');
   try{
    await insertar();
    await assert.rejects(db.exec('select * from clientes'),e=>e.code==='42501');
    await assert.rejects(db.exec('delete from clientes'),e=>e.code==='42501');
   }finally{await db.exec('reset role');}
   assert.equal((await db.query('select count(*)::int n from clientes')).rows[0].n,3);
  });
  await t.test('Laso mantiene rechazo de duplicados aunque CRM admita teléfonos compartidos',async()=>{
   await db.exec(await leer('../../experimental/contactos/confirmar-cliente-sin-domicilio.sql'));
   await db.exec(`insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,creado,datos)
    select 'abcdef12',id,perfil_id,1,clock_timestamp()-interval '1 minute',
    '{"solo_cliente":true,"listo":true,"domicilio_pendiente":true,"nombre":"Rita","apellido":"Prueba","telefono":"3510000123"}'::jsonb from bot_accesos;
    insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto)
    select 'sintetico',id,perfil_id,1,numero,'texto','CONFIRMAR ALTA abcdef12' from bot_accesos;`);
   const snapshot=(await db.query('select * from clientes order by id')).rows;
   const resultado=(await db.query("select laso_confirmar_cliente(numero,1,'sintetico') r from bot_accesos")).rows[0].r;
   assert.equal(resultado.estado,'cliente_existente');
   assert.deepEqual((await db.query('select * from clientes order by id')).rows,snapshot);
   assert.equal((await db.query('select cliente_id from laso_altas_pendientes')).rows[0].cliente_id,null);
   assert.equal((await db.query('select count(*)::int n from ordenes')).rows[0].n,0);
  });
  await t.test('actualización, eliminación y alta siguen rollback de su transacción',async()=>{
   const snapshot=(await db.query('select * from clientes order by id')).rows;
   await db.exec('begin');
   await db.exec("update clientes set telefono_alternativo='3510000124';delete from clientes");
   await insertar();await db.exec('rollback');
   assert.deepEqual((await db.query('select * from clientes order by id')).rows,snapshot);
  });
  await t.test('reversión conserva datos, elimina solo trigger y permite reinstalar',async()=>{
   const snapshot=(await db.query('select * from clientes order by id')).rows;
   await db.exec(await leer('../../experimental/contactos/escrituras-coordinadas-reversion.sql'));
   assert.deepEqual((await db.query('select * from clientes order by id')).rows,snapshot);
   assert.equal((await db.query("select to_regprocedure('public.laso_coordinar_escrituras_clientes()') f")).rows[0].f,null);
   await db.exec(instalar);await insertar();
   assert.equal((await db.query('select count(*)::int n from clientes')).rows[0].n,snapshot.length+1);
  });
 }finally{await db.close();}
});
