import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('propuesta de unicidad compartida principal/alternativo — solo aislamiento',async t=>{
 const db=new PGlite();
 try{
  await db.exec(await readFile(new URL('../concurrencia/contactos-esquema.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../experimental/contactos/confirmar-cliente-sin-domicilio.sql',import.meta.url),'utf8'));
  const sql=await readFile(new URL('../../experimental/contactos/telefonos-unicos-propuesta.sql',import.meta.url),'utf8');
  const insertar=(principal,alternativo=null)=>db.query("insert into clientes(nombre,apellido,telefono_principal,telefono_alternativo) values('Persona','Prueba',$1,$2) returning id",[principal,alternativo]);
  await t.test('conflicto histórico aborta migración sin modificar clientes',async()=>{
   await insertar('3510000123');await insertar('+5493510000123');
   await assert.rejects(db.exec(sql),e=>e.code==='23505');await db.exec('rollback');
   assert.equal((await db.query('select count(*)::int n from clientes')).rows[0].n,2);
   assert.equal((await db.query("select to_regclass('laso_contactos_unicos.telefonos') t")).rows[0].t,null);
  });
  await db.exec('delete from clientes');await db.exec(sql);
  await t.test('mismo cliente puede repetir número; otro no puede reutilizar principal o alternativo',async()=>{
   const id=(await insertar('3510000123','+5493510000123')).rows[0].id;
   assert.equal((await db.query('select count(*)::int n from laso_contactos_unicos.telefonos')).rows[0].n,1);
   await db.query('update clientes set activo=false where id=$1',[id]);
   await assert.rejects(insertar('3510000124','+543510000123'),e=>e.code==='23505'&&e.constraint==='laso_contacto_telefono_unico'&&!e.message.includes('3510000123'));
   assert.equal((await db.query('select count(*)::int n from clientes')).rows[0].n,1);
  });
  await t.test('corrección conflictiva revierte datos y reserva anterior',async()=>{
   const id=(await insertar('3510000124')).rows[0].id;
   await assert.rejects(db.query('update clientes set telefono_principal=$1 where id=$2',['3510000123',id]),e=>e.code==='23505');
   assert.equal((await db.query('select telefono_principal from clientes where id=$1',[id])).rows[0].telefono_principal,'3510000124');
   await assert.rejects(insertar('3510000124'),e=>e.code==='23505');
  });
  await t.test('rollback y eliminación liberan solo las reservas correspondientes',async()=>{
   await db.exec('begin');await insertar('3510000125');await db.exec('rollback');
   const id=(await insertar('3510000125')).rows[0].id;await db.query('delete from clientes where id=$1',[id]);await insertar('3510000125');
  });
  await t.test('cliente del CRM activa el trigger sin acceso directo al registro privado',async()=>{
   await db.exec('grant insert(nombre,apellido,telefono_principal,telefono_alternativo),select(id) on clientes to authenticated;set role authenticated');
   try{
    await insertar('3510000126');await assert.rejects(insertar('+5493510000126'),e=>e.code==='23505');
    await assert.rejects(db.query('select * from laso_contactos_unicos.telefonos'),e=>e.code==='42501');
   }finally{await db.exec('reset role');}
  });
  await t.test('reversión conserva exactamente clientes y permite reinstalar',async()=>{
   const antes=(await db.query('select * from clientes order by id')).rows;
   await db.exec(await readFile(new URL('../../experimental/contactos/telefonos-unicos-reversion.sql',import.meta.url),'utf8'));
   assert.deepEqual((await db.query('select * from clientes order by id')).rows,antes);
   assert.equal((await db.query("select to_regclass('laso_contactos_unicos.telefonos') t")).rows[0].t,null);
   await db.exec(sql);
   assert.deepEqual((await db.query('select * from clientes order by id')).rows,antes);
   await assert.rejects(insertar('3510000126'),e=>e.code==='23505');
  });
  await t.test('reinicio explícito del fixture incluye registro privado y no deja reservas',async()=>{
   await db.exec('truncate laso_contactos_unicos.telefonos,direcciones_clientes,clientes,ordenes,bot_borradores,laso_altas_pendientes');
   assert.equal((await db.query('select count(*)::int n from laso_contactos_unicos.telefonos')).rows[0].n,0);
   await insertar('3510000126');
   assert.equal((await db.query('select count(*)::int n from clientes')).rows[0].n,1);
  });
 }finally{await db.close();}
});
