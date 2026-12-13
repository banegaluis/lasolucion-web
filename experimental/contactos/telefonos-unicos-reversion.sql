-- Solo revierte la propuesta experimental; conserva todos los clientes y teléfonos.
-- Ejecutar con el propietario que instaló la propuesta, tras revisar dependencias.
begin;
lock table public.clientes in share row exclusive mode;
drop trigger laso_telefono_unico on public.clientes;
drop function laso_contactos_unicos.sincronizar();
drop table laso_contactos_unicos.telefonos;
drop schema laso_contactos_unicos;
commit;
