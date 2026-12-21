-- Solo catálogos y privilegios; no lee filas de clientes ni ejecuta RPC.
-- Aprobar estos controles NO acredita comportamiento, concurrencia ni uso real.
with requeridas(firma) as (values
 ('public.laso_confirmar_cliente(text,integer,text)'),
 ('public.laso_reemplazar_borrador_cliente(text,integer,text,uuid,boolean,jsonb,text)'),
 ('public.laso_preparar_turno_domicilio(text,integer,text,bigint,jsonb,jsonb)'),
 ('public.laso_confirmar_turno_domicilio(text,text,integer,text)')
), funciones as (
 select r.firma,p.oid,p.prosecdef,p.proconfig,p.prorettype,p.proretset from requeridas r
 left join pg_proc p on p.oid=to_regprocedure(r.firma)
)
select 'lectura_telefono_alternativo' control,
 has_column_privilege('service_role','public.clientes','telefono_alternativo','SELECT') cumple
union all
select 'lectura_revision_borrador',
 has_column_privilege('service_role','public.laso_altas_pendientes','id','SELECT')
union all
select firma||':existe',oid is not null from funciones
union all
select firma||':respuesta_jsonb_unica',coalesce(prorettype='jsonb'::regtype and not proretset,false) from funciones
union all
select firma||':invoker',coalesce(not prosecdef,false) from funciones
union all
select firma||':search_path_vacio',coalesce(proconfig @> array['search_path=""'],false) from funciones
union all
select firma||':ejecucion_privada',coalesce(
 has_function_privilege('service_role',oid,'EXECUTE')
 and not has_function_privilege('anon',oid,'EXECUTE')
 and not has_function_privilege('authenticated',oid,'EXECUTE'),false) from funciones
order by control;
