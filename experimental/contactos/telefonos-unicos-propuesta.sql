-- PROPUESTA AISLADA: cambia la política de teléfonos compartidos. No activar automáticamente.
-- Requiere laso_telefono_contacto. Aborta íntegramente ante duplicados históricos.
begin;
lock table public.clientes in share row exclusive mode;
create schema laso_contactos_unicos;
revoke all on schema laso_contactos_unicos from public,anon,authenticated,service_role;
create table laso_contactos_unicos.telefonos(
 telefono text primary key,
 cliente_id uuid not null references public.clientes(id) on delete cascade
);
alter table laso_contactos_unicos.telefonos enable row level security;
revoke all on laso_contactos_unicos.telefonos from public,anon,authenticated,service_role;
insert into laso_contactos_unicos.telefonos(telefono,cliente_id)
select distinct n.telefono,c.id from public.clientes c
cross join lateral (values(public.laso_telefono_contacto(c.telefono_principal)),(public.laso_telefono_contacto(c.telefono_alternativo))) n(telefono)
where n.telefono is not null order by n.telefono,c.id;

create function laso_contactos_unicos.sincronizar() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_schema<>'public' or tg_table_name<>'clientes' or tg_when<>'AFTER' or tg_op not in ('INSERT','UPDATE') then
  raise exception 'Uso de trigger no autorizado' using errcode='42501';
 end if;
 delete from laso_contactos_unicos.telefonos where cliente_id=new.id;
 begin
  insert into laso_contactos_unicos.telefonos(telefono,cliente_id)
  select distinct n,new.id from unnest(array[public.laso_telefono_contacto(new.telefono_principal),public.laso_telefono_contacto(new.telefono_alternativo)]) n
  where n is not null order by n;
 exception when unique_violation then
  raise exception 'El teléfono ya está vinculado a otro cliente; revisá el CRM.' using errcode='23505',constraint='laso_contacto_telefono_unico',schema='laso_contactos_unicos',table='telefonos';
 end;
 return new;
end $$;
revoke all on function laso_contactos_unicos.sincronizar() from public,anon,authenticated,service_role;
create trigger laso_telefono_unico after insert or update of telefono_principal,telefono_alternativo on public.clientes
for each row execute function laso_contactos_unicos.sincronizar();
commit;
