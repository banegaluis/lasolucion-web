-- Propuesta: admite una nueva opción, no la asigna a ningún acceso.
-- Mantiene triggers, RLS y todos los permisos anteriores.
BEGIN;
ALTER TABLE public.bot_accesos DROP CONSTRAINT bot_accesos_permisos_check;
ALTER TABLE public.bot_accesos ADD CONSTRAINT bot_accesos_permisos_check CHECK (
 permisos <@ ARRAY['gastos.registrar','cobros.registrar','deudas.registrar','movimientos.ver_propios','deudas.consultar','caja.consultar','agenda.consultar','agenda.registrar','clientes.consultar']::text[]
);
COMMIT;
-- Reversión: primero retirar opción del panel e integración del listado.
-- Solo restaurar el CHECK anterior si NO hay accesos con clientes.consultar.
-- Si existen, requieren revocación explícita mediante el panel de administrador;
-- no quitar permisos de usuarios automáticamente para forzar el rollback.
