-- Prototipo aislado después de edicion-sesion.sql; sin grants ni despliegue.
-- Reutiliza la primitiva CAS sólo para pruebas; separar almacenamiento de edición
-- antes de integrar ambos flujos. No consume confirmaciones ni crea órdenes.
create table laso_edicion_privada.eventos_turno(
 evento_id text primary key, solicitud jsonb not null, resultado jsonb
);
alter table laso_edicion_privada.eventos_turno enable row level security;
revoke all on laso_edicion_privada.eventos_turno from public;
create function laso_edicion_privada.guardar_turno(
 p_numero text,p_version integer,p_evento text,p_revision bigint,p_sesion jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a record; anterior record; solicitud jsonb; respuesta jsonb; nueva bigint; actual record; filas bigint;
begin
 if p_numero is distinct from '+5493512143961' or p_version is null or p_version<1 then return jsonb_build_object('estado','denegado'); end if;
 perform 1 from public.bot_accesos b join public.perfiles p on p.id=b.perfil_id where b.numero=p_numero for share of b,p;
 select * into a from public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 if a.acceso_id is null then return jsonb_build_object('estado','denegado'); end if;
 -- Sólo texto en esta primera integración; audio requiere procedencia persistida.
 if not exists(select 1 from public.bot_borradores b where b.evento_id=p_evento and b.acceso_id=a.acceso_id and b.perfil_id=a.perfil_id and b.version_acceso=a.version and b.numero=p_numero and b.tipo='texto') then return jsonb_build_object('estado','evento_invalido'); end if;
 if p_revision is null or p_revision<0 or p_revision>=9007199254740991 then return jsonb_build_object('estado','revision_invalida'); end if;
 if p_sesion is not null then
  if jsonb_typeof(p_sesion) is distinct from 'object'
   or p_sesion->'operador' is distinct from jsonb_build_object('acceso_id',a.acceso_id,'perfil_id',a.perfil_id,'version_acceso',a.version)
   or jsonb_typeof(p_sesion->'campos') is distinct from 'object'
   or jsonb_typeof(p_sesion->'creada') is distinct from 'number'
   or octet_length(p_sesion::text)>10000 then return jsonb_build_object('estado','sesion_invalida'); end if;
  if (p_sesion->>'creada')::numeric>extract(epoch from clock_timestamp())*1000
   or (p_sesion->>'creada')::numeric<=extract(epoch from clock_timestamp())*1000-900000 then return jsonb_build_object('estado','vencida'); end if;
 end if;
 solicitud:=jsonb_build_object('acceso',a.acceso_id,'version',a.version,'revision',p_revision,'sesion',p_sesion);
 insert into laso_edicion_privada.eventos_turno values(p_evento,solicitud,null) on conflict(evento_id) do nothing;
 select e.solicitud,e.resultado into anterior from laso_edicion_privada.eventos_turno e where e.evento_id=p_evento for update;
 if not found then raise exception 'evento no persistido'; end if;
 if anterior.solicitud is distinct from solicitud then return jsonb_build_object('estado','evento_reutilizado'); end if;
 if anterior.resultado is not null then return anterior.resultado||jsonb_build_object('repetido',true); end if;
 select s.sesion into actual from laso_edicion_privada.sesiones s where s.acceso_id=a.acceso_id and s.version_acceso=a.version and s.revision=p_revision for update;
 if found and actual.sesion is not null and p_sesion is not null and actual.sesion->'creada' is distinct from p_sesion->'creada' then
  respuesta:=jsonb_build_object('estado','contexto_invalido');
 else
  nueva:=laso_edicion_privada.reemplazar(a.acceso_id,a.version,p_revision,p_sesion);
  respuesta:=case when nueva is null then jsonb_build_object('estado','conflicto') else jsonb_build_object('estado','guardada','revision',nueva) end;
 end if;
 update laso_edicion_privada.eventos_turno e set resultado=respuesta where e.evento_id=p_evento;
 get diagnostics filas=row_count;
 if filas<>1 then raise exception 'resultado no persistido'; end if;
 return respuesta;
end $$;
revoke all on function laso_edicion_privada.guardar_turno(text,integer,text,bigint,jsonb) from public;
