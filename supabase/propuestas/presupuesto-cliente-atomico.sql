-- Aditivo: no migra borradores ni modifica presupuestos existentes.
CREATE OR REPLACE FUNCTION public.guardar_presupuesto_cliente(p_id uuid, p_cliente uuid, p_documento jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE item jsonb; total_calculado numeric := 0; n integer := 0; anterior public.presupuestos%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Administrador requerido'; END IF;
 IF p_id IS NULL OR p_cliente IS NULL OR p_documento IS NULL THEN RAISE EXCEPTION 'Datos incompletos'; END IF;
 IF jsonb_typeof(p_documento->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Conceptos requeridos'; END IF;
 IF jsonb_array_length(p_documento->'items') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Cantidad de conceptos inválida'; END IF;
 IF length(p_documento::text) > 100000 OR coalesce(length(trim(p_documento->>'alcance')),0) = 0 THEN RAISE EXCEPTION 'Alcance inválido'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_documento->'items') LOOP
  IF coalesce(length(trim(item->>'descripcion')),0) NOT BETWEEN 1 AND 500
    OR jsonb_typeof(item->'cantidad') IS DISTINCT FROM 'number'
    OR jsonb_typeof(item->'precio') IS DISTINCT FROM 'number'
    OR (item->>'cantidad')::numeric NOT BETWEEN 0.01 AND 1000000
    OR (item->>'precio')::numeric NOT BETWEEN 0 AND 1000000000
  THEN RAISE EXCEPTION 'Concepto inválido'; END IF;
  total_calculado := total_calculado + round((item->>'cantidad')::numeric * (item->>'precio')::numeric, 2);
 END LOOP;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text, 0));
 SELECT * INTO anterior FROM public.presupuestos WHERE id=p_id;
 IF FOUND THEN
  IF anterior.cliente_id IS DISTINCT FROM p_cliente OR anterior.created_by IS DISTINCT FROM auth.uid()
    OR anterior.observaciones IS DISTINCT FROM p_documento::text THEN
   RAISE EXCEPTION 'Solicitud reutilizada con otros datos';
  END IF;
  RETURN anterior.id;
 END IF;
 INSERT INTO public.presupuestos(id,cliente_id,estado,subtotal,descuento,total,observaciones,created_by)
 VALUES(p_id,p_cliente,'borrador',total_calculado,0,total_calculado,p_documento::text,auth.uid());
 FOR item IN SELECT value FROM jsonb_array_elements(p_documento->'items') LOOP
  n := n + 1;
  INSERT INTO public.presupuesto_items(presupuesto_id,descripcion,cantidad,precio_unitario,subtotal,orden)
  VALUES(p_id,item->>'descripcion',(item->>'cantidad')::numeric,(item->>'precio')::numeric,
   round((item->>'cantidad')::numeric*(item->>'precio')::numeric,2),n);
 END LOOP;
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.guardar_presupuesto_cliente(uuid,uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_presupuesto_cliente(uuid,uuid,jsonb) TO authenticated;
-- Rollback de código: DROP FUNCTION public.guardar_presupuesto_cliente(uuid,uuid,jsonb);
-- Nunca eliminar presupuestos guardados como parte del rollback.
