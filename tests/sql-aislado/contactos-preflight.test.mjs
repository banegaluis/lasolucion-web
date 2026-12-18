import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('preflight no confunde funciones ausentes, sobrecargas ni permisos públicos',async()=>{
 const db=new PGlite();
 try{
  await db.exec(await readFile(new URL('../concurrencia/contactos-esquema.sql',import.meta.url),'utf8'));
  const sql=await readFile(new URL('../../experimental/contactos/preflight-solo-lectura.sql',import.meta.url),'utf8');
  const revisar=async()=>Object.fromEntries((await db.query(sql)).rows.map(r=>[r.control,r.cumple]));
  let r=await revisar();assert.ok(Object.values(r).every(v=>v===false));
  // Stubs exclusivamente para comprobar detección de firmas y privilegios, no comportamiento.
  await db.exec(`create function laso_confirmar_cliente(text) returns jsonb language sql as $$select '{}'::jsonb$$;`);
  assert.equal((await revisar())['public.laso_confirmar_cliente(text,integer,text):existe'],false);
  await db.exec(`create function laso_confirmar_cliente(text,integer,text) returns jsonb language sql security invoker as $$select '{}'::jsonb$$;
   revoke all on function laso_confirmar_cliente(text,integer,text) from public,anon,authenticated;
   grant execute on function laso_confirmar_cliente(text,integer,text) to service_role;
   grant select(telefono_alternativo) on clientes to service_role;`);
  r=await revisar();assert.equal(r.lectura_telefono_alternativo,true);
  assert.equal(r['public.laso_confirmar_cliente(text,integer,text):ejecucion_privada'],true);
  await db.exec('grant execute on function laso_confirmar_cliente(text,integer,text) to anon');
  assert.equal((await revisar())['public.laso_confirmar_cliente(text,integer,text):ejecucion_privada'],false);
  await db.exec('alter function laso_confirmar_cliente(text,integer,text) security definer');
  assert.equal((await revisar())['public.laso_confirmar_cliente(text,integer,text):invoker'],false);
 }finally{await db.close();}
});
