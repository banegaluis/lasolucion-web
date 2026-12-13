-- Solo entorno efímero. Autorización simulada; no replica RLS de producción.
create role anon;create role authenticated;create role service_role;
 create table acceso(activo boolean);insert into acceso values(true);
 create table perfiles(id uuid primary key);
 insert into perfiles values('00000000-0000-0000-0000-000000000002');
 create table bot_accesos(id uuid primary key,perfil_id uuid references perfiles,numero text,updated_at timestamptz);
 insert into bot_accesos(id,perfil_id,numero) values('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','+5493512143961');
 create function bot_autorizar(text,text,integer) returns table(acceso_id uuid,perfil_id uuid,version int) language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid,'00000000-0000-0000-0000-000000000002'::uuid,1 where $1='+5493512143961' and $2='agenda.registrar' and $3=1 and (select activo from public.acceso)$$;
 create table clientes(id uuid default gen_random_uuid() primary key,nombre text,apellido text,telefono_principal text,telefono_alternativo text,created_by uuid,activo boolean default true,nombre_completo text generated always as(nombre||' '||apellido) stored);
 create table direcciones_clientes(cliente_id uuid references clientes,alias text,calle text check(calle<>'FORZAR_FALLO'),numero text,ciudad text,provincia text,es_principal boolean);
 create table ordenes(id uuid);
 create table bot_borradores(evento_id text,acceso_id uuid,perfil_id uuid,version_acceso int,numero text,tipo text,texto text,recibido_en timestamptz default now());
 create table laso_altas_pendientes(id uuid default gen_random_uuid() primary key,codigo text,acceso_id uuid,perfil_id uuid,version_acceso int,creado timestamptz default now(),datos jsonb,cliente_id uuid,orden_id uuid);
