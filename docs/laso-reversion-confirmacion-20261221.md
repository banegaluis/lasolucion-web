# Reversión de confirmación de cliente — 21/12/2026

Se añadió una regresión a `tests/sql-aislado/contacto-sin-domicilio.test.mjs`. En PGlite aislado, instala la candidata, confirma un cliente sintético y restaura la definición anterior con confirmación exacta. El reintento devuelve el mismo cliente, sin duplicarlo ni generar domicilio u orden.

Un borrador sin domicilio pendiente permanece idéntico tras restaurar la RPC anterior; esa versión devuelve `incompleto`, sin escribir. `si`, `confirmo` y un código distinto son rechazados. La función restaurada sigue INVOKER, sin EXECUTE para anon/authenticated y con EXECUTE para service_role. Al reinstalar la candidata y presentar el código vigente, el mismo borrador se confirma una sola vez.

Validación ejecutada: `node --test tests/sql-aislado/contacto-sin-domicilio.test.mjs`: **18 pruebas pasadas**, cero fallos u omitidas. Es una ejecución focalizada; no se volvió a ejecutar la suite consolidada de 197 pruebas en este cambio exclusivo de prueba/documentación.

La definición actual obtenida con `pg_get_functiondef` desde Supabase coincide exactamente (salvo terminador y espacios extremos) con el cuerpo de `supabase/propuestas/cliente-confirmacion-exacta.sql`. Ese archivo incluye además REVOKE/GRANT explícitos. No usar la copia histórica v50 para revertir: admite confirmaciones genéricas. Esta comprobación no sustituye capturar y revisar definición y ACL inmediatamente antes de una publicación futura.

Producción consultada: proyecto saludable, receptor v64 ACTIVE, SHA256 `ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`. No se aplicó ninguna reversión, migración o despliegue real.

Límites: se ensaya compatibilidad SQL secuencial con autorización simulada y datos sintéticos, no RLS completo ni concurrencia multiconexión. Restaurar una RPC no equivale a restaurar todo el receptor; antes de eliminar dependencias hay que volver a un receptor compatible y controlar operaciones en curso. La versión anterior vuelve a exigir domicilio en altas nuevas; conserva lo ya confirmado, pero no resuelve el bloqueo funcional. Siguen pendientes las dependencias SQL, la prueba multiconexión autorizada y la prueba real integral de WhatsApp.
