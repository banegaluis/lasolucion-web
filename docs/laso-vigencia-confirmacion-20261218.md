# Vigencia de confirmación de alta — 18/12/2026

Cambio exclusivamente en la candidata aislada `experimental/contactos/confirmar-cliente-sin-domicilio.sql`. No aplicado a Supabase.

## Hallazgo y corrección

La fecha del evento se comprobaba antes de esperar bloqueos. La edad del borrador se calculaba con `now()`, fijo al comienzo de la transacción; además, una fecha nula podía superar esa condición SQL. Se reprodujeron dos casos con resultado incorrecto `registrado`: borrador con fecha nula y confirmación vencida durante la segunda evaluación de autorización.

Después de adquirir los bloqueos y seleccionar el borrador, la candidata toma `clock_timestamp()` una vez y vuelve a validar la antigüedad del evento y del borrador. Rechaza fechas de borrador nulas o infinitas. Conserva código exacto, autorización revalidada, idempotencia, cancelación y rollback.

## Evidencia aislada

- Pruebas nuevas ejecutadas antes de la corrección: dos subpruebas fallaron como se esperaba.
- Tras corregir: 31 pruebas focalizadas pasaron.
- Regresión conjunta con `LASO_CONTACTO_CANDIDATO=1 LASO_TEST_RELEASE=consulta-carpeta`: 153 pruebas pasaron; 0 fallos y 0 omitidas. Incluye receptor firmado con transcripción sintética, alta/turno, códigos reemplazados, idempotencia, permisos y rollback SQL, clientes y deudores.
- La demora se introduce mediante `pg_sleep` en una función de autorización del fixture PGlite, dentro de una transacción revertida. No se modifican funciones reales. Es una prueba de vencimiento durante procesamiento, **no** una prueba de bloqueos entre conexiones ni de concurrencia CRM/Laso.

## Estado y límites

Metadatos consultados el 18/12: proyecto `lasolucionapp` ACTIVE_HEALTHY; `whatsapp-interno` v64 ACTIVE, hash `ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`. La rama remota partía de `ec0a705138fce623ff1bcbe8f46b585540495bc2`.

No se desplegó la candidata. Continúan pendientes la prueba de concurrencia en un entorno autorizado con sockets, resolver el alcance de unicidad de teléfonos compartidos y las dependencias SQL/permisos documentadas en el preflight. No se reintentó el bloqueo de sockets ni se eludieron controles. El cambio de revisión de borradores en el receptor sigue sin ser una operación SQL atómica; esta corrección no resuelve esa carrera.

Reversión del cambio en rama: revertir únicamente el commit de vigencia. No hay migración productiva que revertir. No hubo mensajes, altas reales, cambios de Meta, Caja, credenciales ni gastos. WhatsApp real y Safari/iPhone no se probaron.
