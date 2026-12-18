-- EXPERIMENTO AISLADO. No instalar en producción sin pruebas multiconexión.
-- Alternativa a unicidad global: conserva teléfonos compartidos admitidos por CRM.
begin;
lock table public.clientes in share row exclusive mode;
do $$begin
 if to_regclass('laso_contactos_unicos.telefonos') is not null then
  raise exception 'Evaluar alternativas por separado; unicidad global ya instalada';
 end if;
end$$;
create function public.laso_coordinar_escrituras_clientes()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 -- Mismo bloqueo transaccional que toma laso_confirmar_cliente antes de deduplicar.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('laso_turno'),0);
 return null; -- Trigger por sentencia: no reemplaza ni omite filas.
end $$;
revoke all on function public.laso_coordinar_escrituras_clientes() from public,anon,authenticated,service_role;
create trigger laso_coordinar_escrituras_clientes
before insert or update or delete on public.clientes
for each statement execute function public.laso_coordinar_escrituras_clientes();
commit;
