import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('conflicto en INSERT del alta: integración aislada, no prueba de concurrencia',async t=>{
 const db=new PGlite();
 try{
  for(const path of ['../concurrencia/contactos-esquema.sql','../../experimental/contactos/confirmar-cliente-sin-domicilio.sql','../../experimental/contactos/telefonos-unicos-propuesta.sql'])await db.exec(await readFile(new URL(path,import.meta.url),'utf8'));
  await db.exec(`
   insert into clientes(nombre,apellido,telefono_principal) values('Otra','Persona','3510000123');
   insert into laso_altas_pendientes(codigo,acceso_id,perfil_id,version_acceso,creado,datos)
   values('abcdef12','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',1,now()-interval '1 minute',
   '{"nombre":"Rita","apellido":"Prueba","telefono":"3510000123","solo_cliente":true,"listo":true,"domicilio_pendiente":true}');
   insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto)
   values('e','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',1,'+5493512143961','texto','CONFIRMAR ALTA abcdef12');
   grant select on acceso,bot_accesos,perfiles,bot_borradores,laso_altas_pendientes to service_role;
   grant update(updated_at) on bot_accesos to service_role;grant update on perfiles to service_role;
   grant update(cliente_id) on laso_altas_pendientes to service_role;
   grant select(id,nombre_completo,telefono_principal,telefono_alternativo),insert(nombre,apellido,telefono_principal,created_by) on clientes to service_role;
   alter table clientes enable row level security;
   -- Política sintética: oculta el cliente previo para alcanzar el conflicto del INSERT.
   -- No describe ni reemplaza las políticas reales de producción.
   create policy prueba_lectura on clientes for select to service_role using(created_by='00000000-0000-0000-0000-000000000002');
   create policy prueba_alta on clientes for insert to service_role with check(created_by='00000000-0000-0000-0000-000000000002');
  `);
  const confirmar=async()=>{
   await db.exec('set role service_role');
   try{return (await db.query("select laso_confirmar_cliente('+5493512143961',1,'e') r")).rows[0].r;}
   finally{await db.exec('reset role');}
  };
  const estado=async()=>(await db.query(`select (select count(*)::int from clientes) clientes,
   (select count(*)::int from direcciones_clientes) direcciones,(select count(*)::int from ordenes) ordenes,
   (select cliente_id from laso_altas_pendientes) confirmado`)).rows[0];
  await t.test('conflicto conocido responde sin identidad y no consume confirmación',async()=>{
   assert.deepEqual(await confirmar(),{estado:'cliente_existente'});
   assert.deepEqual(await confirmar(),{estado:'cliente_existente'});
   assert.deepEqual(await estado(),{clientes:1,direcciones:0,ordenes:0,confirmado:null});
  });
  await t.test('otro unique_violation se propaga y no se disfraza como duplicado de teléfono',async()=>{
   await db.exec(`create function fallo_ajeno() returns trigger language plpgsql as $$begin raise exception 'Fallo aislado' using errcode='23505',constraint='otra_restriccion';end$$;
   create trigger fallo_ajeno before insert on clientes for each row execute function fallo_ajeno();`);
   await assert.rejects(confirmar(),e=>e.code==='23505'&&e.constraint==='otra_restriccion');
   assert.deepEqual(await estado(),{clientes:1,direcciones:0,ordenes:0,confirmado:null});
   await db.exec('drop trigger fallo_ajeno on clientes;drop function fallo_ajeno()');
  });
  await t.test('mismo nombre de restricción en otro esquema no se oculta',async()=>{
   await db.exec(`create function fallo_ajeno() returns trigger language plpgsql as $$begin raise exception 'Fallo aislado' using errcode='23505',constraint='laso_contacto_telefono_unico',schema='otro_esquema';end$$;
   create trigger fallo_ajeno before insert on clientes for each row execute function fallo_ajeno();`);
   await assert.rejects(confirmar(),e=>e.code==='23505'&&e.schema==='otro_esquema');
   assert.deepEqual(await estado(),{clientes:1,direcciones:0,ordenes:0,confirmado:null});
   await db.exec('drop trigger fallo_ajeno on clientes;drop function fallo_ajeno()');
  });
  await t.test('sin conflicto guarda una vez, sin domicilio ni orden',async()=>{
   await db.exec('delete from clientes');
   const r=await confirmar();assert.equal(r.estado,'registrado');assert.deepEqual(await confirmar(),r);
   assert.deepEqual(await estado(),{clientes:1,direcciones:0,ordenes:0,confirmado:r.cliente_id});
  });
 }finally{await db.close();}
});
