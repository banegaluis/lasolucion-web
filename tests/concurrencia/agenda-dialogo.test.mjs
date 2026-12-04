import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import pg from 'pg';

// Cluster efímero propio, socket privado; no acepta DATABASE_URL ni accede a Supabase.
test('concurrencia real de conversación de agenda',async t=>{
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
  await admin.query(await readFile(new URL('./esquema.sql',import.meta.url),'utf8'));
  await admin.query(await readFile(new URL('./autorizacion-desplegada.sql',import.meta.url),'utf8'));
  await admin.query(await readFile(new URL('../sql-aislado/turno-desplegado.sql',import.meta.url),'utf8'));

  await admin.query(`create role anon;create role authenticated;create role service_role bypassrls;
   alter table clientes add nombre_completo text;alter table laso_turnos_confirmacion add evento_id text;`);
  await admin.query(await readFile(new URL('../../supabase/propuestas/agenda-conversacional.sql',import.meta.url),'utf8'));
  await admin.query(await readFile(new URL('../../supabase/propuestas/agenda-inicio-atomico.sql',import.meta.url),'utf8'));
  const acceso='00000000-0000-0000-0000-000000000001',perfil='00000000-0000-0000-0000-000000000002';
  await admin.query("insert into perfiles values($1,true,'activo','admin')",[perfil]);
  await admin.query("insert into bot_accesos values($1,$2,'+5493512143961',true,ARRAY['agenda.registrar'],1)",[acceso,perfil]);
  for(const ev of ['paso-1','paso-2','paso-3','paso-4','paso-5','inicio-1','inicio-2','inicio-3','inicio-4'])await admin.query("insert into bot_borradores values($1,$2,$3,1,'+5493512143961','texto','cancelar')",[ev,acceso,perfil]);
  const guardar=async(c,ev,rev)=>(await c.query("select laso_agenda_conversar('+5493512143961',1,$1,'guardar',$2,null) r",[ev,rev])).rows[0].r;
  async function esperarBloqueo(nombre){
   const deadline=Date.now()+5000;
   while(Date.now()<deadline){
    const r=await admin.query("select 1 from pg_stat_activity where application_name=$1 and wait_event_type='Lock'",[nombre]);
    if(r.rowCount)return;
    await new Promise(r=>setTimeout(r,10));
   }
   throw Error(`No se observó bloqueo de ${nombre}`);
  }

  await t.test('CAS de dos conexiones impide sobreescritura del mismo paso',async()=>{
   await a.query('begin');assert.equal((await guardar(a,'paso-1',0)).estado,'guardada');
   const segundo=guardar(b,'paso-2',0);await esperarBloqueo('confirmacion-b');await a.query('commit');assert.equal((await segundo).estado,'conflicto');
  });
  await t.test('reintento simultáneo del mismo evento incrementa revisión una vez',async()=>{
   await a.query('begin');const primero=await guardar(a,'paso-3',1);
   const segundo=guardar(b,'paso-3',1);await esperarBloqueo('confirmacion-b');await a.query('commit');assert.deepEqual(await segundo,{...primero,repetido:true});
  });
  await t.test('revocación confirmada antes de adquirir autorización bloquea el paso',async()=>{
   await a.query('begin');await a.query('update bot_accesos set activo=false');
   const pendiente=guardar(b,'paso-4',2);await esperarBloqueo('confirmacion-b');await a.query('commit');assert.equal((await pendiente).estado,'denegado');
   await admin.query('update bot_accesos set activo=true');
  });
  await t.test('rollback libera revisión y evento para un reintento',async()=>{
   await a.query('begin');assert.equal((await guardar(a,'paso-5',2)).revision,3);
   const pendiente=guardar(b,'paso-5',2);await esperarBloqueo('confirmacion-b');await a.query('rollback');assert.equal((await pendiente).revision,3);
  });
  const iniciar=async(c,ev,rev)=>(await c.query("select laso_agenda_conversar('+5493512143961',1,$1,'iniciar',$2) r",[ev,rev])).rows[0].r;
  await t.test('dos inicios simultáneos con igual revisión sólo admiten uno',async()=>{
   await a.query('begin');assert.equal((await iniciar(a,'inicio-1',3)).revision,4);
   const segundo=iniciar(b,'inicio-2',3);await esperarBloqueo('confirmacion-b');await a.query('commit');
   assert.equal((await segundo).estado,'conflicto');
  });
  await t.test('reintento simultáneo de inicio no incrementa dos veces',async()=>{
   await a.query('begin');const primero=await iniciar(a,'inicio-3',4);
   const segundo=iniciar(b,'inicio-3',4);await esperarBloqueo('confirmacion-b');await a.query('commit');
   assert.deepEqual(await segundo,{...primero,repetido:true});
  });
  await t.test('rollback de inicio permite a otra conexión usar la revisión',async()=>{
   await a.query('begin');assert.equal((await iniciar(a,'inicio-4',5)).revision,6);
   const segundo=iniciar(b,'inicio-4',5);await esperarBloqueo('confirmacion-b');await a.query('rollback');
   assert.equal((await segundo).revision,6);
   assert.equal((await admin.query('select count(*)::int n from laso_agenda_privada.inicios')).rows[0].n,3);
  });
 }catch(e){
  console.error(await readFile(join(root,'servidor.log'),'utf8').catch(()=>''));throw e;
 }finally{
  for(const c of clients){try{await c.query('rollback');}catch{}try{await c.end();}catch{}}
  if(started)ctl('-m','immediate','-w','stop');
  await rm(root,{recursive:true,force:true});
 }
});
