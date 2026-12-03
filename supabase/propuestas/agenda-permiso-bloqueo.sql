-- Permite FOR SHARE sin permitir editar campos de autorización.
grant update(updated_at) on public.bot_accesos to service_role;
-- Rollback (volvería a impedir el diálogo):
-- revoke update(updated_at) on public.bot_accesos from service_role;
-- Mismo permiso mínimo para el bloqueo de identidad durante preparación.
grant update(updated_at) on public.clientes, public.direcciones_clientes to service_role;
-- Rollback: revoke update(updated_at) on public.clientes, public.direcciones_clientes from service_role;
