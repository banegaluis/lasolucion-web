-- Revertir solo este experimento; no elimina ni modifica clientes.
begin;
lock table public.clientes in share row exclusive mode;
drop trigger laso_coordinar_escrituras_clientes on public.clientes;
drop function public.laso_coordinar_escrituras_clientes();
commit;
