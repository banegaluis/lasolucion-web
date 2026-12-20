# Confirmación contra corrección: casos multiconexión preparados

19/12/2026. No desplegado; estos casos todavía no se ejecutaron.

Se amplió `tests/concurrencia/contactos.test.mjs` con la RPC CAS real y tres casos:

1. Corrección pendiente de commit bloquea confirmación; al confirmar la transacción,
   el código anterior no crea cliente.
2. Confirmación pendiente de commit bloquea corrección; después del commit, el
   borrador consumido no se edita ni aparece un segundo resumen.
3. Rollback de corrección permite confirmar el borrador original una sola vez.

Cada caso observa espera de bloqueo en pg_stat_activity antes de liberar la
transacción. La fixture agrega los índices únicos por evento y código observados
en producción. Usa datos sintéticos y el cluster efímero ya previsto por el harness;
no acepta DATABASE_URL ni usa Supabase para ejecutar las pruebas.

Verificación realizada: `node --check tests/concurrencia/contactos.test.mjs` y
`git diff --check`, ambos salida 0. **Cero casos nuevos de concurrencia ejecutados.**
No se reintentó ni eludió el impedimento de sockets del entorno documentado
anteriormente. Hace falta un ejecutor autorizado donde pueda iniciarse el cluster.
Preparar estos casos no valida el comportamiento de bloqueos.

## Recepción: evidencia mínima actualizada

Consulta agregada, sin leer textos, números, audios ni clientes:

- bot_borradores: 3 eventos conservados desde el 13/12; último el 13/12 a las
  14:46:27 de Córdoba.
- laso_altas_pendientes: 0 borradores conservados desde el 13/12; último el 10/12
  a las 16:27:37 de Córdoba.

No permite distinguir falta de uso, limpieza, rechazo previo a persistencia o
problema de recepción. No se infiere funcionamiento ni caída a partir de estas cifras.
No se enviaron mensajes de prueba ni se tocaron Meta, credenciales o datos reales.

Supabase ACTIVE_HEALTHY; whatsapp-interno v64 ACTIVE, hash
`ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`.
Cabeza remota inicial: `4bd759bcbda04edbd13f835a4d95bef2f894908a`.
La candidata sigue sin desplegar por dependencias y concurrencia pendientes.
Reversión de este cambio: recuperar harness desde ese padre; no hay migración ni
datos de producción que revertir. La prueba real de WhatsApp continúa pendiente.
