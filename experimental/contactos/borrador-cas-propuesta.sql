-- EXPERIMENTO AISLADO: no instalar sin integrar TODOS los escritores de borradores.
-- p_base identifica incluso el último borrador consumido/cancelado al iniciar otro.
-- No crea clientes, direcciones ni órdenes. No concede privilegios de tablas.
BEGIN;
CREATE OR REPLACE FUNCTION public.laso_reemplazar_borrador_cliente(
 p_numero text,p_version integer,p_evento text,p_base uuid,p_nueva boolean,p_datos jsonb,p_codigo text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a record; v record; e record; b public.laso_altas_pendientes%rowtype;
 r public.laso_altas_pendientes%rowtype; instante timestamptz; nuevo uuid;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
  RETURN jsonb_build_object('estado','aislamiento_no_admitido');
 END IF;
 SELECT * INTO a FROM public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 IF a.acceso_id IS NULL THEN RETURN jsonb_build_object('estado','denegado'); END IF;
 IF p_nueva IS NULL OR p_codigo IS NULL OR p_codigo !~ '^[0-9a-f]{8}$'
 OR jsonb_typeof(p_datos) IS DISTINCT FROM 'object'
 OR p_datos->>'solo_cliente' IS DISTINCT FROM 'true'
 OR octet_length(p_datos::text)>8192 THEN RETURN jsonb_build_object('estado','invalido'); END IF;
 PERFORM pg_advisory_xact_lock(hashtext('laso_turno'),0);
 PERFORM 1 FROM public.bot_accesos ba JOIN public.perfiles p ON p.id=ba.perfil_id
 WHERE ba.id=a.acceso_id AND p.id=a.perfil_id AND ba.numero=p_numero FOR SHARE OF ba,p;
 IF NOT FOUND THEN RETURN jsonb_build_object('estado','denegado'); END IF;
 SELECT * INTO v FROM public.bot_autorizar(p_numero,'agenda.registrar',p_version);
 IF v.acceso_id IS DISTINCT FROM a.acceso_id OR v.perfil_id IS DISTINCT FROM a.perfil_id
 OR v.version IS DISTINCT FROM a.version THEN RETURN jsonb_build_object('estado','denegado'); END IF;
 instante:=clock_timestamp();
 SELECT * INTO e FROM public.bot_borradores WHERE evento_id=p_evento
 AND acceso_id=a.acceso_id AND perfil_id=a.perfil_id AND version_acceso=a.version
 AND numero=p_numero AND tipo IN ('texto','audio','contacto');
 IF NOT FOUND OR e.recibido_en IS NULL OR NOT isfinite(e.recibido_en)
 OR e.recibido_en<instante-interval '30 minutes' OR e.recibido_en>instante+interval '60 seconds'
 THEN RETURN jsonb_build_object('estado','evento_invalido'); END IF;
 SELECT * INTO b FROM public.laso_altas_pendientes WHERE acceso_id=a.acceso_id
 AND perfil_id=a.perfil_id AND version_acceso=a.version ORDER BY creado DESC,id DESC LIMIT 1 FOR UPDATE;
 SELECT * INTO r FROM public.laso_altas_pendientes WHERE evento_id=p_evento
 AND acceso_id=a.acceso_id AND perfil_id=a.perfil_id AND version_acceso=a.version LIMIT 1;
 -- Las lecturas o bloqueos pueden consumir el plazo: no conservar la hora previa.
 instante:=clock_timestamp();
 IF e.recibido_en<instante-interval '30 minutes'
 THEN RETURN jsonb_build_object('estado','evento_invalido'); END IF;
 IF FOUND THEN
  -- Nunca volver a presentar un resumen viejo como vigente.
  IF r.id IS DISTINCT FROM b.id OR r.cliente_id IS NOT NULL OR r.orden_id IS NOT NULL
  THEN RETURN jsonb_build_object('estado','reemplazado'); END IF;
  IF r.datos IS DISTINCT FROM p_datos OR r.codigo IS DISTINCT FROM p_codigo
  THEN RETURN jsonb_build_object('estado','evento_reutilizado'); END IF;
  RETURN jsonb_build_object('estado','preparado','id',r.id,'codigo',r.codigo);
 END IF;
 IF b.id IS DISTINCT FROM p_base THEN RETURN jsonb_build_object('estado','reemplazado'); END IF;
 IF NOT p_nueva AND (b.id IS NULL OR b.cliente_id IS NOT NULL OR b.orden_id IS NOT NULL
 OR b.datos->>'cancelado'='true' OR b.datos->>'solo_cliente' IS DISTINCT FROM 'true'
 OR b.creado IS NULL OR NOT isfinite(b.creado) OR b.creado>instante
 OR b.creado<instante-interval '30 minutes') THEN RETURN jsonb_build_object('estado','vencido'); END IF;
 IF EXISTS(SELECT 1 FROM public.laso_altas_pendientes WHERE acceso_id=a.acceso_id
 AND perfil_id=a.perfil_id AND version_acceso=a.version AND codigo=p_codigo)
 THEN RETURN jsonb_build_object('estado','codigo_reutilizado'); END IF;
 -- Evita que el desempate por UUID vuelva vigente al borrador anterior.
 IF b.id IS NOT NULL AND (b.creado IS NULL OR NOT isfinite(b.creado) OR b.creado>=instante)
 THEN RETURN jsonb_build_object('estado','reloj_invalido'); END IF;
 -- Una petición demorada no puede editar un resumen posterior a su recepción,
 -- aunque haya leído su UUID al reanudarse. Los reintentos exactos ya se trataron arriba.
 IF b.id IS NOT NULL AND e.recibido_en<b.creado
 THEN RETURN jsonb_build_object('estado','reemplazado'); END IF;
 -- Revalidación final, también tras consultar posibles colisiones de código.
 instante:=clock_timestamp();
 IF e.recibido_en<instante-interval '30 minutes'
 THEN RETURN jsonb_build_object('estado','evento_invalido'); END IF;
 IF NOT p_nueva AND b.creado<instante-interval '30 minutes'
 THEN RETURN jsonb_build_object('estado','vencido'); END IF;
 INSERT INTO public.laso_altas_pendientes(evento_id,acceso_id,perfil_id,version_acceso,datos,codigo,creado)
 VALUES(p_evento,a.acceso_id,a.perfil_id,a.version,p_datos,p_codigo,instante) RETURNING id INTO nuevo;
 RETURN jsonb_build_object('estado','preparado','id',nuevo,'codigo',p_codigo);
END $$;
REVOKE ALL ON FUNCTION public.laso_reemplazar_borrador_cliente(text,integer,text,uuid,boolean,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.laso_reemplazar_borrador_cliente(text,integer,text,uuid,boolean,jsonb,text) TO service_role;
COMMIT;
