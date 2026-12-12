-- Fase previa aditiva: no modifica datos de negocio ni configuración de envío.
create table laso_agenda_privada.inicios(evento_id text primary key,solicitud jsonb not null,resultado jsonb not null);
alter table laso_agenda_privada.inicios enable row level security;
revoke all on laso_agenda_privada.inicios from public,anon,authenticated;
grant select,insert on laso_agenda_privada.inicios to service_role;
create or replace function public.laso_agenda_conversar(p_numero text,p_version integer,p_evento text,p_accion text,p_revision bigint default null,p_sesion jsonb default null,p_preparar jsonb default null,p_codigo text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a record; s record; e record; k record; solicitud jsonb; respuesta jsonb; nombre text; domicilio text; b record;
begin
 if p_numero is distinct from '+5493512143961' or p_version is null or p_version<1 then return jsonb_build_object('estado','denegado'); end if;
 perform 1 from public.bot_accesos ba join public.perfiles p on p.id=ba.perfil_id where ba.numero=p_numero for share of ba,p;
 select * into a from public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 if a.acceso_id is null then return jsonb_build_object('estado','denegado'); end if;
 if not exists(select 1 from public.bot_borradores d where d.evento_id=p_evento and d.acceso_id=a.acceso_id and d.perfil_id=a.perfil_id and d.version_acceso=a.version and d.numero=p_numero and d.tipo in ('texto','audio')) then return jsonb_build_object('estado','evento_invalido'); end if;
 perform pg_advisory_xact_lock(hashtext('laso_agenda_sesion'),hashtext(a.acceso_id::text));
 select * into s from laso_agenda_privada.sesiones where acceso_id=a.acceso_id for update;
 if p_accion='leer' then
  return jsonb_build_object('estado','ok','revision',coalesce(s.revision,0),'sesion',case when s.version=a.version then s.sesion else null end);
 end if;
 if p_accion='iniciar' then
  if p_revision is null or p_revision<0 or p_revision>=9007199254740991 then return jsonb_build_object('estado','revision_invalida'); end if;
  solicitud:=jsonb_build_object('acceso',a.acceso_id,'version',a.version,'revision',p_revision);
  select * into e from laso_agenda_privada.inicios where evento_id=p_evento;
  if found then
   if e.solicitud is distinct from solicitud then return jsonb_build_object('estado','evento_reutilizado'); end if;
   if s.revision is distinct from (e.resultado->>'revision')::bigint then return jsonb_build_object('estado','conflicto'); end if;
   return e.resultado||jsonb_build_object('repetido',true);
  end if;
  if coalesce(s.revision,0)<>p_revision then return jsonb_build_object('estado','conflicto'); end if;
  update laso_agenda_privada.codigos set vigente=false where acceso_id=a.acceso_id and vigente;
  insert into laso_agenda_privada.sesiones(acceso_id,version,revision,sesion) values(a.acceso_id,a.version,p_revision+1,case when s.version=a.version then s.sesion else null end)
  on conflict(acceso_id) do update set version=excluded.version,revision=excluded.revision,sesion=excluded.sesion;
  respuesta:=jsonb_build_object('estado','iniciada','revision',p_revision+1);
  insert into laso_agenda_privada.inicios values(p_evento,solicitud,respuesta);
  return respuesta;
 end if;
 if p_accion='confirmar' then
  if p_codigo is null or p_codigo !~ '^[0-9a-f]{8}$' then return jsonb_build_object('estado','confirmacion_invalida'); end if;
  select * into k from laso_agenda_privada.codigos where codigo=p_codigo for update;
  if found then
   if k.acceso_id<>a.acceso_id or k.version<>a.version or (not k.vigente and not k.consumido) then return jsonb_build_object('estado','confirmacion_invalida'); end if;
   if not k.consumido then
    if s.sesion is null or (s.sesion->>'creada')::numeric<=extract(epoch from clock_timestamp())*1000-900000 then return jsonb_build_object('estado','vencido'); end if;
    select c.nombre_completo,d.direccion_completa into b from public.laso_turnos_confirmacion t join public.clientes c on c.id=t.cliente_id join public.direcciones_clientes d on d.id=t.direccion_id where t.codigo=p_codigo;
    if b.nombre_completo is distinct from k.cliente_nombre or b.direccion_completa is distinct from k.domicilio then return jsonb_build_object('estado','cliente_invalido'); end if;
   end if;
  end if;
  respuesta:=public.laso_confirmar_turno(p_codigo,p_numero,p_version,p_evento);
  if respuesta->>'estado'='registrado' and k.codigo is not null and not k.consumido then
   update laso_agenda_privada.codigos set vigente=false,consumido=true where codigo=p_codigo;
   update laso_agenda_privada.sesiones set sesion=null,revision=revision+1 where acceso_id=a.acceso_id;
  end if;
  return respuesta;
 end if;
 if p_accion is distinct from 'guardar' then return jsonb_build_object('estado','accion_invalida'); end if;
 if p_revision is null or p_revision<0 or p_revision>=9007199254740991 then return jsonb_build_object('estado','revision_invalida'); end if;
 solicitud:=jsonb_build_object('acceso',a.acceso_id,'version',a.version,'revision',p_revision,'sesion',p_sesion,'preparar',p_preparar);
 select * into e from laso_agenda_privada.eventos where evento_id=p_evento;
 if found then
  if e.solicitud is distinct from solicitud then return jsonb_build_object('estado','evento_reutilizado'); end if;
  if s.revision<>(e.resultado->>'revision')::bigint then return jsonb_build_object('estado','conflicto'); end if;
  return e.resultado||jsonb_build_object('repetido',true);
 end if;
 if coalesce(s.revision,0)<>p_revision then return jsonb_build_object('estado','conflicto'); end if;
 if p_sesion is not null then
  if jsonb_typeof(p_sesion) is distinct from 'object' or octet_length(p_sesion::text)>10000
   or p_sesion->'operador' is distinct from jsonb_build_object('acceso_id',a.acceso_id,'perfil_id',a.perfil_id,'version_acceso',a.version)
   or jsonb_typeof(p_sesion->'campos') is distinct from 'object' or jsonb_typeof(p_sesion->'creada') is distinct from 'number' then return jsonb_build_object('estado','sesion_invalida'); end if;
  if (p_sesion->>'creada')::numeric>extract(epoch from clock_timestamp())*1000 or (p_sesion->>'creada')::numeric<=extract(epoch from clock_timestamp())*1000-900000 then return jsonb_build_object('estado','vencido'); end if;
 end if;
 if p_preparar is not null then
  if p_sesion is null or jsonb_typeof(p_preparar) is distinct from 'object' or p_preparar->>'codigo' is null or p_preparar->>'codigo' !~ '^[0-9a-f]{8}$' then return jsonb_build_object('estado','sesion_invalida'); end if;
  select c.nombre_completo,d.direccion_completa into nombre,domicilio from public.clientes c join public.direcciones_clientes d on d.cliente_id=c.id where c.id=(p_preparar->>'cliente_id')::uuid and d.id=(p_preparar->>'direccion_id')::uuid and c.activo and d.activo for share of c,d;
  if nombre is null or domicilio is null or nombre is distinct from p_preparar->>'cliente_nombre' or domicilio is distinct from p_preparar->>'domicilio' then return jsonb_build_object('estado','cliente_invalido'); end if;
  if p_preparar->>'titulo' is distinct from p_sesion->'campos'->>'trabajo' or p_preparar->>'fecha' is distinct from p_sesion->'campos'->>'fecha' or p_preparar->>'inicio' is distinct from p_sesion->'campos'->>'inicio' or p_preparar->>'fin' is distinct from p_sesion->'campos'->>'fin' then return jsonb_build_object('estado','sesion_invalida'); end if;
  insert into public.laso_turnos_confirmacion(evento_id,acceso_id,perfil_id,version_acceso,cliente_id,direccion_id,titulo,fecha,inicio,fin,codigo)
  values(p_evento,a.acceso_id,a.perfil_id,a.version,(p_preparar->>'cliente_id')::uuid,(p_preparar->>'direccion_id')::uuid,p_preparar->>'titulo',(p_preparar->>'fecha')::date,(p_preparar->>'inicio')::time,(p_preparar->>'fin')::time,p_preparar->>'codigo');
 end if;
 update laso_agenda_privada.codigos set vigente=false where acceso_id=a.acceso_id and vigente;
 if p_preparar is not null then insert into laso_agenda_privada.codigos(codigo,acceso_id,version,cliente_nombre,domicilio) values(p_preparar->>'codigo',a.acceso_id,a.version,nombre,domicilio); end if;
 insert into laso_agenda_privada.sesiones(acceso_id,version,revision,sesion) values(a.acceso_id,a.version,p_revision+1,p_sesion)
 on conflict(acceso_id) do update set version=excluded.version,revision=excluded.revision,sesion=excluded.sesion;
 respuesta:=jsonb_build_object('estado','guardada','revision',p_revision+1);
 insert into laso_agenda_privada.eventos values(p_evento,solicitud,respuesta);
 return respuesta;
end $$;
