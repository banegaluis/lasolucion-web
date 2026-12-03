import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {conversarTurno} from '../../supabase/functions/laso-privado/turnos-conversacion.mjs';

// Integra el adaptador real con la primitiva SQL existente, sólo en memoria.
// No prueba autorización del receptor ni concurrencia PostgreSQL multiconexión.
test('sesión de turno con revisión SQL en entorno aislado',async t=>{
 const db=new PGlite();
 const operador={acceso_id:'11111111-1111-4111-8111-111111111111',perfil_id:'22222222-2222-4222-8222-222222222222',version_acceso:1};
 const ahora=new Date('2026-12-02T18:00:00Z');
 const hablar=(texto,sesion=null)=>conversarTurno({mensaje:{tipo:'texto',texto},operador,sesion,ahora});
 const guardar=async(revision,sesion,version=1)=>(await db.query('select laso_edicion_privada.reemplazar($1,$2,$3,$4) as revision',[operador.acceso_id,version,revision,sesion===null?null:JSON.stringify(sesion)])).rows[0].revision;
 const leer=async()=>(await db.query('select revision,sesion from laso_edicion_privada.sesiones where acceso_id=$1',[operador.acceso_id])).rows[0];
 const reset=()=>db.exec('truncate laso_edicion_privada.sesiones');
 try{
  await db.exec(await readFile(new URL('../../supabase/propuestas/edicion-sesion.sql',import.meta.url),'utf8'));
  await t.test('seis respuestas sobreviven serialización sin repetir datos',async()=>{
   await reset();let r=hablar('Agendame');let revision=await guardar(0,r.sesion);
   for(const texto of ['Persona Sintética','Taller','Revisar equipo','mañana','tres de la tarde','cuatro de la tarde']){
    const base=await leer();r=hablar(texto,base.sesion);revision=await guardar(base.revision,r.sesion);
    assert.ok(revision);
   }
   const base=await leer();assert.equal(r.estado,'propuesta');assert.equal(base.sesion.campos.inicio,'15:00');
   assert.equal(hablar('CONFIRMAR TURNO '+base.sesion.codigo,base.sesion).estado,'intencion_validada');
  });
  await t.test('dos respuestas basadas en la misma revisión no se pisan',async()=>{
   await reset();await guardar(0,hablar('Agendame').sesion);
   const a=await leer(),b=await leer();
   const uno=hablar('Persona Uno',a.sesion),dos=hablar('Persona Dos',b.sesion);
   assert.ok(await guardar(a.revision,uno.sesion));assert.equal(await guardar(b.revision,dos.sesion),null);
   assert.equal((await leer()).sesion.campos.cliente,'Persona Uno');
  });
  await t.test('descartar conserva revisión y bloquea resurrección desde lectura vieja',async()=>{
   await reset();await guardar(0,hablar('Agendame').sesion);const base=await leer();
   assert.ok(await guardar(base.revision,null));
   assert.equal(await guardar(base.revision,hablar('Persona Sintética',base.sesion).sesion),null);
   assert.equal(await guardar(0,base.sesion),null);assert.equal((await leer()).sesion,null);
  });
  await t.test('un acceso con versión distinta no cambia la sesión',async()=>{
   await reset();await guardar(0,hablar('Agendame').sesion);const base=await leer();
   assert.equal(await guardar(base.revision,null,2),null);assert.deepEqual(await leer(),base);
  });
  await t.test('fallo dentro de la transacción restaura sesión y revisión',async()=>{
   await reset();await guardar(0,hablar('Agendame').sesion);const base=await leer();
   await db.exec('begin');await guardar(base.revision,hablar('Persona Sintética',base.sesion).sesion);
   await assert.rejects(db.exec('select 1/0'),e=>e.code==='22012');await db.exec('rollback');
   assert.deepEqual(await leer(),base);
   assert.ok(await guardar(base.revision,hablar('Persona Sintética',base.sesion).sesion));
  });
  async function propuestaPersistida(){
   await reset();
   const r=hablar('Agendame; cliente: Persona Sintética; direccion: Taller; trabajo: Revisar equipo; fecha: mañana; inicio: 10:00; fin: 12:00');
   assert.equal(r.estado,'propuesta');await guardar(0,r.sesion);return leer();
  }
  await t.test('dos confirmaciones de la misma revisión sólo permiten un consumo',async()=>{
   const a=await propuestaPersistida(),b=await leer();
   const texto='CONFIRMAR TURNO '+a.sesion.codigo;
   // El adaptador puro puede validar ambas: sólo el resultado SQL habilita continuar.
   assert.equal(hablar(texto,a.sesion).estado,'intencion_validada');
   assert.equal(hablar(texto,b.sesion).estado,'intencion_validada');
   assert.ok(await guardar(a.revision,null));assert.equal(await guardar(b.revision,null),null);
   assert.equal((await leer()).sesion,null);
   assert.equal(hablar(texto,(await leer()).sesion).estado,'aclarar');
  });
  await t.test('corrección persistida bloquea confirmación leída antes del cambio',async()=>{
   const vieja=await propuestaPersistida();
   const corregida=hablar('inicio: 11:00',vieja.sesion);
   assert.ok(await guardar(vieja.revision,corregida.sesion));
   // Una validación basada en la copia vieja no basta para consumir la sesión actual.
   assert.equal(hablar('CONFIRMAR TURNO '+vieja.sesion.codigo,vieja.sesion).estado,'intencion_validada');
   assert.equal(await guardar(vieja.revision,null),null);
   const actual=await leer();assert.equal(actual.sesion.campos.inicio,'11:00');
   assert.equal(hablar('CONFIRMAR TURNO '+vieja.sesion.codigo,actual.sesion).estado,'aclarar');
   assert.equal(hablar('CONFIRMAR TURNO '+actual.sesion.codigo,actual.sesion).estado,'intencion_validada');
  });
  await t.test('rollback posterior al consumo recupera el código para un reintento',async()=>{
   const base=await propuestaPersistida();
   await db.exec('begin');assert.ok(await guardar(base.revision,null));
   await assert.rejects(db.exec('select 1/0'),e=>e.code==='22012');await db.exec('rollback');
   assert.deepEqual(await leer(),base);
   assert.equal(hablar('CONFIRMAR TURNO '+base.sesion.codigo,(await leer()).sesion).estado,'intencion_validada');
   assert.ok(await guardar(base.revision,null));assert.equal((await leer()).sesion,null);
  });
 }finally{await db.close();}
});
