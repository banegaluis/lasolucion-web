import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {gestionarCliente,respuestaAltaPendiente} from '../../supabase/releases/consulta-carpeta/clientes-alta.mjs';

test('diálogo real y RPC CAS en base sintética; intercalado controlado, no multiconexión',async t=>{
 const db=new PGlite(),original=globalThis.fetch;
 const c={supabaseUrl:'https://local.invalid',role:'sintetico'};
 let numero,seq=0;
 try{
  await db.exec(await readFile(new URL('../concurrencia/contactos-esquema.sql',import.meta.url),'utf8'));
  await db.exec('alter table laso_altas_pendientes add column evento_id text not null unique');
  await db.exec(await readFile(new URL('../../experimental/contactos/borrador-cas-propuesta.sql',import.meta.url),'utf8'));
  const a=(await db.query('select * from bot_accesos')).rows[0];numero=a.numero;
  async function mensaje(texto){
   const evento_id='aislado-'+(++seq);
   await db.query("insert into bot_borradores(evento_id,acceso_id,perfil_id,version_acceso,numero,tipo,texto) values($1,$2,$3,1,$4,'texto',$5)",[evento_id,a.id,a.perfil_id,numero,texto]);
   return {evento_id,acceso_id:a.id,perfil_id:a.perfil_id,version_acceso:1,numero,tipo:'texto'};
  }
  const cabeza=async()=>(await db.query('select * from laso_altas_pendientes order by creado desc,id desc limit 1')).rows[0]||null;
  globalThis.fetch=async url=>{assert.equal(new URL(url).pathname,'/rest/v1/laso_altas_pendientes');const b=await cabeza();return Response.json(b?[b]:[]);};
  const rest=async(c,r,p)=>{
   if(r==='rpc/laso_agenda_conversar'){assert.equal(p.p_accion,'leer');return {estado:'ok',sesion:{campos:{inicio:'10:00',fin:'11:00'}}};}
   assert.equal(r,'rpc/laso_reemplazar_borrador_cliente');
   return (await db.query('select laso_reemplazar_borrador_cliente($1,$2,$3,$4,$5,$6,$7) r',[p.p_numero,p.p_version,p.p_evento,p.p_base,p.p_nueva,JSON.stringify(p.p_datos),p.p_codigo])).rows[0].r;
  };
  await t.test('alta mínima, respuesta natural y corrección persisten mediante SQL sin cliente ni orden',async()=>{
   const m=await mensaje('Crear cliente');
   assert.match(await gestionarCliente(c,m,{tipo:'nuevo'},'Crear cliente',rest),/nombre y apellido/);
   for(const texto of ['Rita Prueba','3510000123']){
    const m=await mensaje(texto),p=await respuestaAltaPendiente(c,m,texto,rest);
    await gestionarCliente(c,m,p,texto,rest);
   }
   const antes=await cabeza();assert.equal(antes.datos.telefono,'3510000123');
   const m2=await mensaje('teléfono: 3510000124');
   const salida=await gestionarCliente(c,m2,{tipo:'completar'},'teléfono: 3510000124',rest);
   const despues=await cabeza();assert.equal(despues.datos.nombre,'Rita');assert.equal(despues.datos.telefono,'3510000124');
   assert.notEqual(antes.codigo,despues.codigo);assert.ok(salida.includes(despues.codigo));
  });
  await t.test('dos peticiones leen la misma revisión; solo una obtiene resumen confirmado por SQL',async()=>{
   const base=await cabeza();const solicitudes=[];let liberar;const ambas=new Promise(r=>liberar=r);
   const barrera=async(c,r,p)=>{solicitudes.push(p);if(solicitudes.length===2)liberar();await ambas;return rest(c,r,p);};
   const m1=await mensaje('teléfono: 3510000125'),m2=await mensaje('nombre: Rosa Prueba');
   const respuestas=await Promise.all([
    gestionarCliente(c,m1,{tipo:'completar'},'teléfono: 3510000125',barrera),
    gestionarCliente(c,m2,{tipo:'completar'},'nombre: Rosa Prueba',barrera),
   ]);
   assert.ok(solicitudes.every(p=>p.p_base===base.id));
   assert.equal(respuestas.filter(s=>s.includes('CONFIRMAR ALTA')).length,1);
   assert.equal(respuestas.filter(s=>s.includes('No apliqué este cambio')).length,1);
   const ultimo=await cabeza();assert.ok(respuestas.some(s=>s.includes(ultimo.codigo)));
   assert.equal((await db.query('select count(*)::int n from laso_altas_pendientes where evento_id in ($1,$2)',[m1.evento_id,m2.evento_id])).rows[0].n,1);
  });
  await t.test('respuesta demorada no publica código ni reemplaza el resumen posterior',async()=>{
   const atrasado=await mensaje('teléfono: 3510000199');
   await db.query("update bot_borradores set recibido_en=clock_timestamp()-interval '1 minute' where evento_id=$1",[atrasado.evento_id]);
   const antes=await cabeza();
   const salida=await gestionarCliente(c,atrasado,{tipo:'completar'},'teléfono: 3510000199',rest);
   assert.match(salida,/No apliqué este cambio/);assert.doesNotMatch(salida,/CONFIRMAR ALTA/);
   assert.deepEqual(await cabeza(),antes);
  });
  await t.test('cancelar conserva datos y alta nueva reemplaza explícitamente la cancelación',async()=>{
   const antes=await cabeza(),m=await mensaje('Cancelar alta');
   assert.match(await gestionarCliente(c,m,{tipo:'cancelar'},'Cancelar alta',rest),/Descarté/);
   const cancelada=await cabeza();assert.equal(cancelada.datos.cancelado,true);assert.equal(cancelada.datos.nombre,antes.datos.nombre);
   const nuevo=await mensaje('Crear cliente');await gestionarCliente(c,nuevo,{tipo:'nuevo'},'Crear cliente',rest);
   assert.equal((await cabeza()).datos.nombre,undefined);
   assert.deepEqual((await db.query('select (select count(*)::int from clientes) clientes,(select count(*)::int from ordenes) ordenes')).rows[0],{clientes:0,ordenes:0});
  });
 }finally{globalThis.fetch=original;await db.close();}
});
