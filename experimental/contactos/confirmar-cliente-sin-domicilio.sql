-- CANDIDATA AISLADA. No aplicar sin completar integración y concurrencia.
-- Normalización conservadora compartida por comparación; no infiere áreas ni extensiones.
CREATE OR REPLACE FUNCTION public.laso_telefono_contacto(p_valor text)
RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SECURITY INVOKER SET search_path='' AS $$
DECLARE n text;
BEGIN
 IF length(p_valor)>40 OR btrim(p_valor) !~ '^\+?[0-9 ()-]+$' THEN RETURN NULL; END IF;
 n:=regexp_replace(p_valor,'[^0-9]','','g');
 IF left(btrim(p_valor),1)='+' AND n !~ '^54([1-9][0-9]{9}|9[1-9][0-9]{9})$' THEN RETURN NULL; END IF;
 IF length(n)=13 AND left(n,3)='549' THEN n:=substr(n,4);
 ELSIF length(n)=12 AND left(n,2)='54' THEN n:=substr(n,3);
 ELSIF length(n)=11 AND left(n,1)='0' THEN n:=substr(n,2);
 END IF;
 IF n !~ '^[1-9][0-9]{9}$' THEN RETURN NULL; END IF;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.laso_telefono_contacto(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.laso_telefono_contacto(text) TO service_role;

CREATE OR REPLACE FUNCTION public.laso_confirmar_cliente(p_numero text, p_version integer, p_evento text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare b public.laso_altas_pendientes%rowtype; a record; vigente record; d jsonb; cid uuid; telefono text; e record; sin_domicilio boolean; conflicto text; esquema_conflicto text; verificado_en timestamptz;
begin
 if p_numero is distinct from '+5493512143961' then return jsonb_build_object('estado','denegado'); end if;
 select * into a from public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 if a.acceso_id is null then return jsonb_build_object('estado','denegado'); end if;
 select recibido_en,texto into e from public.bot_borradores where evento_id=p_evento and acceso_id=a.acceso_id and perfil_id=a.perfil_id and version_acceso=a.version and numero=p_numero and tipo='texto';
 if not found or e.recibido_en is null or not isfinite(e.recibido_en) or e.recibido_en>clock_timestamp()+interval '60 seconds' or e.recibido_en<clock_timestamp()-interval '30 minutes' or lower(btrim(e.texto)) !~ '^confirmar alta [0-9a-f]{8}$' then return jsonb_build_object('estado','confirmacion_invalida'); end if;
 perform pg_advisory_xact_lock(hashtext('laso_turno'),0);
 -- Bloquear acceso y perfil con los privilegios existentes; revalidar tras la espera.
 perform 1 from public.bot_accesos ba join public.perfiles p on p.id=ba.perfil_id
 where ba.id=a.acceso_id and p.id=a.perfil_id and ba.numero=p_numero for share of ba,p;
 if not found then return jsonb_build_object('estado','denegado'); end if;
 select * into vigente from public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 if vigente.acceso_id is distinct from a.acceso_id or vigente.perfil_id is distinct from a.perfil_id or vigente.version is distinct from a.version then return jsonb_build_object('estado','denegado'); end if;
 select * into b from public.laso_altas_pendientes where acceso_id=a.acceso_id and perfil_id=a.perfil_id and version_acceso=a.version order by creado desc,id desc limit 1 for update;
 if not found then return jsonb_build_object('estado','vencido'); end if;
 -- La espera por bloqueos no extiende la vigencia. now() queda fijo al iniciar la transacción.
 verificado_en:=clock_timestamp();
 if e.recibido_en<verificado_en-interval '30 minutes' then return jsonb_build_object('estado','confirmacion_invalida'); end if;
 if b.datos->>'solo_cliente' is distinct from 'true' or b.creado is null or not isfinite(b.creado) or b.creado>e.recibido_en or b.creado<verificado_en-interval '30 minutes' then return jsonb_build_object('estado','vencido'); end if;
 if lower(btrim(e.texto)) is distinct from 'confirmar alta '||b.codigo then return jsonb_build_object('estado','confirmacion_invalida'); end if;
 if b.cliente_id is not null then return jsonb_build_object('estado','registrado','cliente_id',b.cliente_id); end if;
 d:=b.datos;
 sin_domicilio:=d->>'domicilio_pendiente'='true';
 if d->>'cancelado'='true' then return jsonb_build_object('estado','incompleto'); end if;
 if sin_domicilio and d ?| array['calle','numero','ciudad','provincia'] then return jsonb_build_object('estado','incompleto'); end if;
 if d->>'listo' is distinct from 'true' or coalesce(length(trim(d->>'nombre')),0)<2 or coalesce(length(trim(d->>'apellido')),0)<2 or (not coalesce(sin_domicilio,false) and (coalesce(length(trim(d->>'calle')),0)<2 or coalesce(d->>'numero','') !~ '^[0-9]{1,8}$' or coalesce(length(trim(d->>'ciudad')),0)<2 or coalesce(length(trim(d->>'provincia')),0)<2)) then return jsonb_build_object('estado','incompleto'); end if;
 telefono:=public.laso_telefono_contacto(d->>'telefono');
 if telefono is null then return jsonb_build_object('estado','incompleto'); end if;
 if exists(select 1 from public.clientes c where public.laso_telefono_contacto(c.telefono_principal)=telefono or public.laso_telefono_contacto(c.telefono_alternativo)=telefono or lower(trim(c.nombre_completo))=lower(trim((d->>'nombre')||' '||(d->>'apellido')))) then return jsonb_build_object('estado','cliente_existente'); end if;
 begin
  insert into public.clientes(nombre,apellido,telefono_principal,created_by) values(d->>'nombre',d->>'apellido',telefono,a.perfil_id) returning id into cid;
 exception when unique_violation then
  get stacked diagnostics conflicto=CONSTRAINT_NAME, esquema_conflicto=SCHEMA_NAME;
  -- Solo el conflicto conocido; otros errores deben conservar su diagnóstico.
  if conflicto='laso_contacto_telefono_unico' and esquema_conflicto='laso_contactos_unicos' then
   return jsonb_build_object('estado','cliente_existente');
  end if;
  raise;
 end;
 if not coalesce(sin_domicilio,false) then
 insert into public.direcciones_clientes(cliente_id,alias,calle,numero,ciudad,provincia,es_principal) values(cid,'Principal',d->>'calle',d->>'numero',d->>'ciudad',d->>'provincia',true);
 end if;
 update public.laso_altas_pendientes set cliente_id=cid where id=b.id;
 return jsonb_build_object('estado','registrado','cliente_id',cid);
end $function$
;
REVOKE ALL ON FUNCTION public.laso_confirmar_cliente(text,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.laso_confirmar_cliente(text,integer,text) TO service_role;
