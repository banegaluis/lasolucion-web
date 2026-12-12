-- Propuesta: admite una nueva opción, no la asigna a ningún acceso.
-- Mantiene triggers, RLS y todos los permisos anteriores.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';
-- Bloquear antes de comprobar evita que otro DDL cambie la restricción entre pasos.
LOCK TABLE public.bot_accesos IN ACCESS EXCLUSIVE MODE;
DO $validar$
DECLARE anterior text;
BEGIN
 SELECT pg_get_constraintdef(oid) INTO anterior
 FROM pg_constraint
 WHERE conrelid='public.bot_accesos'::regclass
 AND conname='bot_accesos_permisos_check' AND contype='c' AND convalidated;
 IF anterior IS DISTINCT FROM $esperado$CHECK ((permisos <@ ARRAY['gastos.registrar'::text, 'cobros.registrar'::text, 'deudas.registrar'::text, 'movimientos.ver_propios'::text, 'deudas.consultar'::text, 'caja.consultar'::text, 'agenda.consultar'::text, 'agenda.registrar'::text]))$esperado$ THEN
  RAISE EXCEPTION 'La restricción de permisos cambió: revisar antes de migrar' USING ERRCODE='55000';
 END IF;
END
$validar$;
ALTER TABLE public.bot_accesos DROP CONSTRAINT bot_accesos_permisos_check;
ALTER TABLE public.bot_accesos ADD CONSTRAINT bot_accesos_permisos_check CHECK (
 permisos <@ ARRAY['gastos.registrar','cobros.registrar','deudas.registrar','movimientos.ver_propios','deudas.consultar','caja.consultar','agenda.consultar','agenda.registrar','clientes.consultar']::text[]
);
COMMIT;
-- Reversión: primero retirar opción del panel e integración del listado.
-- Solo restaurar el CHECK anterior si NO hay accesos con clientes.consultar.
-- Si existen, requieren revocación explícita mediante el panel de administrador;
-- no quitar permisos de usuarios automáticamente para forzar el rollback.
