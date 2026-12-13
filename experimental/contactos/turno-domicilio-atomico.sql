-- CANDIDATA AISLADA. Requiere integración con sesión/revisión del receptor antes de publicar.
-- No altera tablas públicas existentes. Las propuestas solo son visibles a service_role.
create schema if not exists laso_contactos_privado;
revoke all on schema laso_contactos_privado from public,anon,authenticated;
grant usage on schema laso_contactos_privado to service_role;
create table laso_contactos_privado.turnos_domicilio (
 id uuid primary key default gen_random_uuid(), codigo text unique not null check(codigo ~ '^[0-9a-f]{8}$'),
 acceso_id uuid not null,perfil_id uuid not null,version integer not null,
 cliente_id uuid not null,cliente_nombre text not null,
 domicilio jsonb not null,titulo text not null,fecha date not null,inicio time not null,fin time not null,
 creado timestamptz not null default now(), vigente boolean not null default true,
 orden_id uuid,direccion_id uuid,revision bigint not null default 0,evento_id text unique,solicitud jsonb,check(fin>inicio)
);
alter table laso_contactos_privado.turnos_domicilio enable row level security;
revoke all on laso_contactos_privado.turnos_domicilio from public,anon,authenticated;
grant select,insert,update on laso_contactos_privado.turnos_domicilio to service_role;
create policy servicio on laso_contactos_privado.turnos_domicilio to service_role using(true) with check(true);
create function public.laso_confirmar_turno_domicilio(p_codigo text,p_numero text,p_version integer,p_evento text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a record;b laso_contactos_privado.turnos_domicilio%rowtype;e record;c record;d jsonb;did uuid;direccion text;o record;s record;
begin
 if p_numero is distinct from '+5493512143961' then return jsonb_build_object('estado','denegado');end if;
 select * into a from public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 if a.acceso_id is null then return jsonb_build_object('estado','denegado');end if;
 perform pg_advisory_xact_lock(hashtext('laso_agenda_sesion'),hashtext(a.acceso_id::text));
 select * into s from laso_agenda_privada.sesiones where acceso_id=a.acceso_id for update;
 -- El mismo bloqueo que los turnos existentes evita confirmaciones superpuestas dentro de Laso.
 perform pg_advisory_xact_lock(hashtext('laso_turno'),0);
 select * into a from public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 if a.acceso_id is null then return jsonb_build_object('estado','denegado');end if;
 select * into e from public.bot_borradores where evento_id=p_evento and acceso_id=a.acceso_id and perfil_id=a.perfil_id and version_acceso=a.version and numero=p_numero and tipo='texto';
 if not found or lower(btrim(e.texto)) is distinct from 'confirmar '||p_codigo then return jsonb_build_object('estado','confirmacion_invalida');end if;
 select * into b from laso_contactos_privado.turnos_domicilio where codigo=p_codigo and acceso_id=a.acceso_id and perfil_id=a.perfil_id and version=a.version for update;
 if not found then return jsonb_build_object('estado','inexistente');end if;
 if b.orden_id is not null then select numero_orden into o from public.ordenes where id=b.orden_id;return jsonb_build_object('estado','registrado','orden_id',b.orden_id,'numero',o.numero_orden);end if;
 if s.sesion is null or s.version is distinct from a.version or s.revision is distinct from b.revision then return jsonb_build_object('estado','confirmacion_invalida');end if;
 if (s.sesion->>'creada')::numeric is null or (s.sesion->>'creada')::numeric>extract(epoch from clock_timestamp())*1000 or (s.sesion->>'creada')::numeric<=extract(epoch from clock_timestamp())*1000-900000 then return jsonb_build_object('estado','vencido');end if;
 if not b.vigente or b.creado>e.recibido_en or b.creado<clock_timestamp()-interval '15 minutes' or b.fecha+b.inicio <= (clock_timestamp() at time zone 'America/Argentina/Cordoba') then return jsonb_build_object('estado','vencido');end if;
 select id,nombre_completo,activo into c from public.clientes where id=b.cliente_id for update;
 if not found or not c.activo or c.nombre_completo is distinct from b.cliente_nombre then return jsonb_build_object('estado','cliente_invalido');end if;
 -- Una dirección agregada por otro flujo exige revisar el resumen, nunca adivinar cuál usar.
 if exists(select 1 from public.direcciones_clientes where cliente_id=b.cliente_id and activo) then return jsonb_build_object('estado','domicilio_cambiado');end if;
 d:=b.domicilio;
 if jsonb_typeof(d) is distinct from 'object' or coalesce(length(trim(d->>'calle')),0)<2 or length(d->>'calle')>120 or coalesce(d->>'numero','') !~ '^[0-9]{1,8}$' or coalesce(length(trim(d->>'ciudad')),0)<2 or length(d->>'ciudad')>80 or coalesce(length(trim(d->>'provincia')),0)<2 or length(d->>'provincia')>80 or length(b.titulo)<3 or length(b.titulo)>180 then return jsonb_build_object('estado','incompleto');end if;
 if exists(select 1 from public.ordenes where estado in ('pendiente','en_proceso') and fecha_programada=b.fecha and (hora_inicio is null or (hora_inicio<b.fin and (hora_fin is null or hora_fin>b.inicio)))) then return jsonb_build_object('estado','ocupado');end if;
 insert into public.direcciones_clientes(cliente_id,alias,calle,numero,ciudad,provincia,es_principal)
 values(b.cliente_id,'Principal',d->>'calle',d->>'numero',d->>'ciudad',d->>'provincia',true) returning id,direccion_completa into did,direccion;
 insert into public.ordenes(cliente_id,direccion_cliente_id,titulo,fecha_programada,hora_inicio,hora_fin,estado,created_by,direccion_snapshot)
 values(b.cliente_id,did,b.titulo,b.fecha,b.inicio,b.fin,'pendiente',b.perfil_id,jsonb_build_object('direccion_completa',direccion)) returning id,numero_orden into o;
 update laso_contactos_privado.turnos_domicilio set orden_id=o.id,direccion_id=did where id=b.id;
 update laso_agenda_privada.sesiones set sesion=null,revision=revision+1 where acceso_id=a.acceso_id;
 return jsonb_build_object('estado','registrado','orden_id',o.id,'numero',o.numero_orden);
end $$;
revoke all on function public.laso_confirmar_turno_domicilio(text,text,integer,text) from public,anon,authenticated;
grant execute on function public.laso_confirmar_turno_domicilio(text,text,integer,text) to service_role;
