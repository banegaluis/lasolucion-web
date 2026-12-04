-- Sólo metadatos. No lee filas ni ejecuta laso_memoria.
select c.relname as tabla,c.relrowsecurity as rls,
 has_table_privilege('anon',c.oid,'SELECT') as anon_lee,
 has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE') as authenticated_escribe,
 has_table_privilege('service_role',c.oid,'TRUNCATE') as servicio_puede_truncar
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('laso_listas','laso_listas_historial');
select p.oid::regprocedure::text as funcion,p.prosecdef as security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon_ejecuta,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_ejecuta,
 md5(pg_get_functiondef(p.oid)) as huella_definicion
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname='laso_memoria';
