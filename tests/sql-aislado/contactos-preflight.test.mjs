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
  for(const retorno of ['text','setof jsonb']){
   await db.exec(`create function laso_confirmar_cliente(text,integer,text) returns ${retorno} language sql as $$select '{}'::${retorno==='text'?'text':'jsonb'}$$;`);
   assert.equal((await revisar())['public.laso_confirmar_cliente(text,integer,text):respuesta_jsonb_unica'],false);
   await db.exec('drop function laso_confirmar_cliente(text,integer,text)');
  }
  await db.exec(`create function laso_confirmar_cliente(text,integer,text) returns jsonb language sql security invoker as $$select '{}'::jsonb$$;
   revoke all on function laso_confirmar_cliente(text,integer,text) from public,anon,authenticated;
   grant execute on function laso_confirmar_cliente(text,integer,text) to service_role;
   grant select(telefono_alternativo) on clientes to service_role;`);
  r=await revisar();assert.equal(r.lectura_telefono_alternativo,true);
  assert.equal(r['public.laso_confirmar_cliente(text,integer,text):respuesta_jsonb_unica'],true);
  assert.equal(r['public.laso_confirmar_cliente(text,integer,text):ejecucion_privada'],true);
  await db.exec('grant execute on function laso_confirmar_cliente(text,integer,text) to anon');
  assert.equal((await revisar())['public.laso_confirmar_cliente(text,integer,text):ejecucion_privada'],false);
  await db.exec('alter function laso_confirmar_cliente(text,integer,text) security definer');
  assert.equal((await revisar())['public.laso_confirmar_cliente(text,integer,text):invoker'],false);
  const cas='public.laso_reemplazar_borrador_cliente(text,integer,text,uuid,boolean,jsonb,text)';
  assert.equal((await revisar())[cas+':existe'],false);
  await db.exec(`create function laso_reemplazar_borrador_cliente(text) returns jsonb language sql as $$select '{}'::jsonb$$;`);
  assert.equal((await revisar())[cas+':existe'],false);
  await db.exec(`create function ${cas} returns jsonb language sql security invoker as $$select '{}'::jsonb$$;`);
  r=await revisar();assert.equal(r[cas+':existe'],true);assert.equal(r[cas+':search_path_vacio'],false);assert.equal(r[cas+':ejecucion_privada'],false);
  await db.exec(`alter function ${cas} set search_path to public;`);
  assert.equal((await revisar())[cas+':search_path_vacio'],false);
  await db.exec(`alter function ${cas} set search_path to '';
   revoke all on function ${cas} from public,anon,authenticated;
   grant execute on function ${cas} to service_role;
   grant select(id) on laso_altas_pendientes to service_role;`);
  r=await revisar();assert.equal(r[cas+':search_path_vacio'],true);assert.equal(r[cas+':ejecucion_privada'],true);assert.equal(r.lectura_revision_borrador,true);
  await db.exec(`grant execute on function ${cas} to authenticated;revoke select(id) on laso_altas_pendientes from service_role;`);
  r=await revisar();assert.equal(r[cas+':ejecucion_privada'],false);assert.equal(r.lectura_revision_borrador,false);
 }finally{await db.close();}
});
