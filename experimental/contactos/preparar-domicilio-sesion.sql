-- Candidata: ejecutar solo en aislamiento junto con la agenda existente y la transacción candidata.
create function public.laso_preparar_turno_domicilio(p_numero text,p_version integer,p_evento text,p_revision bigint,p_sesion jsonb,p_preparar jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a record;c record;s record;b record;r jsonb;solicitud jsonb;d jsonb;domicilio text;
begin
 if p_numero is distinct from '+5493512143961' then return jsonb_build_object('estado','denegado');end if;
 perform 1 from public.bot_accesos ba join public.perfiles p on p.id=ba.perfil_id where ba.numero=p_numero for share of ba,p;
 select * into a from public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 if a.acceso_id is null then return jsonb_build_object('estado','denegado');end if;
 perform pg_advisory_xact_lock(hashtext('laso_agenda_sesion'),hashtext(a.acceso_id::text));
 select * into s from laso_agenda_privada.sesiones where acceso_id=a.acceso_id for update;
 solicitud:=jsonb_build_object('revision',p_revision,'sesion',p_sesion,'preparar',p_preparar,'acceso',a.acceso_id,'perfil',a.perfil_id,'version',a.version);
 select * into b from laso_contactos_privado.turnos_domicilio where evento_id=p_evento;
 if found then
  if b.solicitud is distinct from solicitud then return jsonb_build_object('estado','evento_reutilizado');end if;
  if b.revision is distinct from s.revision then return jsonb_build_object('estado','conflicto');end if;
  return jsonb_build_object('estado','guardada','revision',b.revision,'repetido',true);
 end if;
 if octet_length(p_preparar::text)>10000 or jsonb_typeof(p_preparar) is distinct from 'object' or p_preparar->>'codigo' is null or p_preparar->>'codigo' !~ '^[0-9a-f]{8}$' or jsonb_typeof(p_sesion->'campos') is distinct from 'object' then return jsonb_build_object('estado','sesion_invalida');end if;
 if p_preparar->>'cliente_id' is null or p_preparar->>'cliente_id' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('estado','cliente_invalido');end if;
 select id,nombre_completo,activo into c from public.clientes where id=(p_preparar->>'cliente_id')::uuid for share;
 if not found or not c.activo or c.nombre_completo is distinct from p_preparar->>'cliente_nombre' then return jsonb_build_object('estado','cliente_invalido');end if;
 if exists(select 1 from public.direcciones_clientes where cliente_id=c.id and activo) then return jsonb_build_object('estado','domicilio_cambiado');end if;
 if lower(trim(p_sesion->'campos'->>'cliente')) is distinct from lower(trim(c.nombre_completo)) then return jsonb_build_object('estado','sesion_invalida');end if;
 if exists(select 1 from laso_agenda_privada.codigos where codigo=p_preparar->>'codigo') or exists(select 1 from public.laso_turnos_confirmacion where codigo=p_preparar->>'codigo') then return jsonb_build_object('estado','codigo_reutilizado');end if;
 d:=p_preparar->'domicilio_nuevo';
 if jsonb_typeof(d) is distinct from 'object' or coalesce(length(trim(d->>'calle')),0)<2 or coalesce(d->>'numero','') !~ '^[0-9]{1,8}$' or coalesce(length(trim(d->>'ciudad')),0)<2 or coalesce(length(trim(d->>'provincia')),0)<2 then return jsonb_build_object('estado','incompleto');end if;
 domicilio:=(d->>'calle')||' '||(d->>'numero')||', '||(d->>'ciudad')||', '||(d->>'provincia');
 if domicilio is distinct from p_sesion->'campos'->>'direccion' or p_preparar->>'titulo' is distinct from p_sesion->'campos'->>'trabajo' or p_preparar->>'fecha' is distinct from p_sesion->'campos'->>'fecha' or p_preparar->>'inicio' is distinct from p_sesion->'campos'->>'inicio' or p_preparar->>'fin' is distinct from p_sesion->'campos'->>'fin' then return jsonb_build_object('estado','sesion_invalida');end if;
 -- Guarda revisión e invalida códigos previos dentro de la misma transacción.
 r:=public.laso_agenda_conversar(p_numero,p_version,p_evento,'guardar',p_revision,p_sesion,null,null);
 if r->>'estado' is distinct from 'guardada' then return r;end if;
 insert into laso_contactos_privado.turnos_domicilio(codigo,acceso_id,perfil_id,version,cliente_id,cliente_nombre,domicilio,titulo,fecha,inicio,fin,revision,evento_id,solicitud)
 values(p_preparar->>'codigo',a.acceso_id,a.perfil_id,a.version,c.id,c.nombre_completo,d,p_preparar->>'titulo',(p_preparar->>'fecha')::date,(p_preparar->>'inicio')::time,(p_preparar->>'fin')::time,(r->>'revision')::bigint,p_evento,solicitud);
 return r;
end $$;
revoke all on function public.laso_preparar_turno_domicilio(text,integer,text,bigint,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.laso_preparar_turno_domicilio(text,integer,text,bigint,jsonb,jsonb) to service_role;
