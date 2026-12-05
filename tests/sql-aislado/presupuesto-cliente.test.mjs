import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
test('Presupuesto atómico: asociación, reintento, cambio rechazado, rollback y rol',async()=>{
 const db=new PGlite();
 try {
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$ select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;
 create function public.is_admin() returns boolean language sql as $$ select current_setting('test.admin',true)='si' $$;
 create table clientes(id uuid primary key);
 insert into clientes values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
 create table presupuestos(id uuid primary key,cliente_id uuid references clientes,estado text,subtotal numeric,descuento numeric,total numeric,observaciones text,created_by uuid);
 create table presupuesto_items(presupuesto_id uuid references presupuestos,descripcion text check(descripcion <> 'fallo forzado'),cantidad numeric,precio_unitario numeric,subtotal numeric,orden int);
 set test.admin='si';`);
 await db.exec(readFileSync('supabase/propuestas/presupuesto-cliente-atomico.sql','utf8'));
 const id='33333333-3333-4333-8333-333333333333',a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
 const doc={alcance:'Prueba aislada',items:[{descripcion:'Repuesto',cantidad:2,precio:10.25}]};
 const guardar=(i,c,d)=>db.query('select public.guardar_presupuesto_cliente($1,$2,$3)',[i,c,JSON.stringify(d)]);
 await guardar(id,a,doc);await guardar(id,a,doc);
 assert.deepEqual((await db.query('select cliente_id,total::text from presupuestos')).rows,[{cliente_id:a,total:'20.50'}]);
 assert.equal((await db.query('select * from presupuesto_items')).rows.length,1);
 await assert.rejects(guardar(id,b,doc),/otros datos/);
 await assert.rejects(guardar(id,a,{...doc,alcance:'Cambio'}),/otros datos/);
 await assert.rejects(guardar('44444444-4444-4444-8444-444444444444',b,{alcance:'Falla',items:[{descripcion:'fallo forzado',cantidad:1,precio:10}]}));
 assert.equal((await db.query('select * from presupuestos')).rows.length,1);
 await db.exec("set test.admin='no'");await assert.rejects(guardar(id,a,doc),/Administrador/);
 const priv=(await db.query("select has_function_privilege('anon','public.guardar_presupuesto_cliente(uuid,uuid,jsonb)','execute') permiso")).rows[0];assert.equal(priv.permiso,false);
 } finally {await db.close();}
});
