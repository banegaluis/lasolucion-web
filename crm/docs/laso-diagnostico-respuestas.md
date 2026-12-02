# Diagnóstico de respuestas privadas — 26/11/2026

## Evidencia actual

Receptor productivo `whatsapp-interno`: v23 ACTIVE. En la ventana predeterminada de últimas 24 horas del flujo de logs disponible aparecen dos eventos function_logs (Boot/Shutdown) y un function_edge_logs: GET a `/functions/v1/whatsapp-interno`, 403, a las 17:10 UTC (14:10 Argentina). Corresponde temporalmente al diagnóstico anterior. No se observó POST de Meta en esta consulta. No prueba que Meta no lo haya enviado: faltan evidencias de entrega/suscripción desde su panel y no se conoce la completitud del flujo. El GET rechazado no acredita recepción ni respuesta WhatsApp; EarlyDrop tampoco se toma como causa del incidente.

## Cambio preparado, no desplegado

`supabase/functions/laso-privado/respuesta-diagnostico.mjs` se integra al envío final del receptor en GitHub. Clasifica aceptación por Meta, rechazo HTTP, respuesta sin confirmación, tiempo agotado y fallo de transporte. Conserva códigos y subcódigos numéricos para diagnóstico. Nunca registra el cuerpo de error, mensaje, destinatario, token, id del mensaje ni traza de Meta. Aceptación exige HTTP 2xx e identificador no vacío, sin error; **no significa entrega al teléfono**.

No se cambian HMAC, autorización, destino fijo, número comercial, operaciones del CRM ni reintentos. Continúa pendiente el diseño de recuperación de envíos fallidos: el evento guardado no se reprocesa automáticamente. El nuevo diagnóstico no corrige por sí solo la falta de respuesta.

## Validación y siguiente paso

Cinco pruebas nuevas: aceptación, rechazo y privacidad, respuestas inválidas, metadatos arbitrarios y timeout/red. Suite completa **356 pruebas pasadas**, cero fallos: `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. Sintaxis del receptor validada con `node --check`. Los casos usan objetos locales, no Meta ni mensajes reales. No se midió latencia productiva.

Siguiente paso operativo: verificar en Meta el número de prueba, suscripción de mensajes y último intento de entrega contra este endpoint; correlacionar un POST real con LASO_DIAG/LASO_RESULT/LASO_REPLY. Hace falta acceso autorizado al panel. El bloqueo anterior de publicación continúa sin resolver; no se intentó eludirlo ni se desplegó esta instrumentación. Tramitar aprobación por la vía normal antes de publicar y comprobar después la versión y registros. No hay una causa confirmada ni se declara el servicio recuperado.

## Receptor completo aislado — 26/11/2026

`tests/laso-webhook-aislado.test.mjs` importa el `index.js` real de la rama y captura el handler de Deno. Envía Request locales con HMAC calculada sobre el cuerpo, usando claves inventadas exclusivamente para pruebas. Sustituye fetch global por una lista cerrada de rutas; no existe fallback de red. Las respuestas de Supabase y Meta son dobles locales, no servicios reales.

Ocho escenarios (nueve pruebas contando el grupo) verifican saludo firmado con tres autorizaciones y destino fijo, rechazo de firma/remitente/phone_id sin acceso de red, ausencia o revocación de permiso antes de enviar, deduplicación entre Requests, diagnóstico de rechazo Meta sin contenido sensible, timeout sin falsa aceptación, fallo de base 503 sin envío y modo apagado por defecto. No se ejecutan operaciones financieras ni se escriben datos reales.

Se reproduce una limitación funcional existente: tras guardar el evento, un rechazo de envío retorna HTTP 200 al webhook; si llega el mismo evento otra vez, no intenta reenviar. La prueba lo documenta, no lo corrige ni lo atribuye a la incidencia productiva. La solución exige separar recepción, ejecución de acciones y estado de entrega con idempotencia, autorización vigente y tratamiento de resultados de envío inciertos; no basta con reprocesar el mensaje, porque podría repetir una escritura.

La lectura actual del despliegue mantiene v23 ACTIVE. Estos tests acreditan el circuito del código de la rama con dependencias sustituidas, no credenciales, suscripción Meta, entrega WhatsApp ni runtime Deno productivo. No se publicó código. Continúan pendientes acceso a Meta para revisar entregas y aprobación normal del despliegue previamente bloqueado.

Validación completa de esta entrega: **365 pruebas pasadas, cero fallos**, comando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`; incluye regresiones de agenda, clientes y memoria. No hay una mejora medida de latencia ni entrega productiva.

## Prohibir redirecciones REST — 27/11/2026

La función compartida `rest` del receptor ahora envía `redirect: 'error'` en las llamadas POST a Supabase, igual que las consultas y envíos que ya lo especificaban. Evita seguir una redirección desde el endpoint configurado en solicitudes con cabeceras de servicio. No se observó una redirección real ni exposición de credenciales; es una corrección preventiva, no la causa identificada de la falta de respuesta.

Dos escenarios nuevos del handler aislado comprueban que sus cinco solicitudes del saludo (tres autorizaciones, un guardado y un envío) llevan la política, y que un error de redirección durante autorización devuelve 503 sin guardar ni enviar. El doble local lanza TypeError; no se probó una redirección HTTP real ni se contactó un destino externo. Las pruebas cubren integración de opciones y manejo del error, no la implementación de fetch de Deno.

Sin despliegue: versión productiva observada v23 ACTIVE. Siguen pendientes la revisión de entrega en Meta y la aprobación del despliegue por la vía normal; no se reintentó ni se eludió el bloqueo. Se mantienen HMAC, número autorizado y destino fijo.

Validación: **372 pruebas pasadas, cero fallos**, con `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`, incluidas regresiones de memoria, agenda y clientes. Sin medición de rendimiento productivo.

## Entradas nulas en lotes — 27/11/2026

`extraerMensajes` accedía directamente a `entry.changes` y `change.field`: un elemento null podía lanzar una excepción antes del manejo de errores de procesamiento. Se agregaron accesos opcionales para ignorar esas entradas, conservando el filtrado de número/phone_id y los mensajes válidos del lote.

Dos pruebas del handler con HMAC local comprueban un lote mixto con entradas/cambios nulos y un lote sin entradas utilizables: el primero procesa el saludo válido una vez; el segundo responde sin consultas ni envíos. No se observó este payload en producción y no se atribuye a él la incidencia de WhatsApp.

Producción sigue v23 ACTIVE. Cambio sin desplegar; no se modifican datos reales ni se envían mensajes. Continúan pendientes verificación de entrega en Meta y aprobación normal del despliegue bloqueado. No se alteran memoria, agenda ni CRM visual.

Validación completa: **374 pruebas pasadas, cero fallos**, comando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`; incluye memoria, agenda y clientes. Sin prueba productiva de entrega ni medición de eficiencia.

## Tipos de identificadores en lotes — 02/12/2026

Se reprodujo un TypeError al recibir un identificador JSON con `toString: 0`. El extractor y el diagnóstico convertían campos arbitrarios a texto. Ahora el extractor exige from/id de tipo string, y los contadores de diagnóstico clasifican otros tipos como inválidos sin convertirlos. Los mensajes inválidos se omiten y el mensaje válido del mismo lote se procesa. No se modifican autorización, HMAC ni destino fijo.

Una regresión del handler con firma local prueba from/id objeto y numérico, con un mensaje válido acompañante. Fallaba antes; suite completa **403 pruebas pasadas, cero fallos** con `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. Las dependencias de red están sustituidas. No se observó ese payload en producción ni se atribuye a él la incidencia de WhatsApp.

Comparación de archivos descargados de v28 el 02/12: seis de ocho coinciden con los homónimos locales; index.js y core.mjs difieren. Por ello estas pruebas de rama no acreditan el comportamiento desplegado. Sin despliegue, mensajes ni datos reales modificados. La publicación sigue requiriendo revisión por la vía autorizada. No se midió mejora de rendimiento.

## Metadatos de teléfono y fecha mal formados — 02/12/2026

Se extendió la revisión de coerciones: phone_number_id ahora debe ser string y coincidir exactamente con la configuración, tanto al extraer mensajes como en el diagnóstico. Timestamp de tipo objeto (incluye arrays) se omite antes de convertirlo a número; se conserva el tratamiento previo de valores primitivos y el control de antigüedad existente. Un objeto JSON con toString no invocable podía lanzar TypeError antes del procesamiento del lote. No se observó este contenido en producción.

Dos regresiones nuevas, que fallaban antes, cubren cuatro variantes de metadata y timestamp objeto en texto/audio inválidos acompañados por un saludo válido. Verifican una sola recepción y respuesta local. Suite completa **405 pruebas pasadas, cero fallos**, con `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. No contactan Meta ni validan runtime Deno real.

Receptor observado v28 ACTIVE. Sin despliegue ni mensajes reales; corrección solo en rama. No altera HMAC, autorización, destino fijo, datos CRM ni interfaz. La recuperación de WhatsApp permanece sin acreditar; la publicación sigue pendiente de revisión autorizada.

## Confirmación transcrita desde el receptor completo — 02/12/2026

Dos regresiones del handler completo cubren audio firmado que, tras pasar por metadatos de media, descarga y transcripción sustituidos localmente, produce exactamente CONFIRMAR ALTA o CONFIRMAR con código. Ambas conservan tipo audio: no se invocan RPC de confirmación y solo se pide confirmación escrita al destino privado fijo. El control ya existía; esta entrega amplía cobertura de integración y no agrega una función productiva.

La prueba usa tres bytes inventados y una transcripción prefijada; no prueba reconocimiento de voz real. Todas las rutas de red son dobles locales con lista cerrada, sin llamadas a Meta/Groq. Se distingue la consulta de media del envío final para comprobar una única respuesta. No hay nuevos gastos ni mensajes reales.

Validación completa: **407 pruebas pasadas, cero fallos**, comando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. Receptor observado v28 ACTIVE. Sin cambios de código productivo, despliegue ni datos reales. Siguen pendientes memoria transaccional e integración CRM, prueba WhatsApp real y revisión autorizada del bloqueo de publicación.

## Autorización y deduplicación antes de transcribir — 02/12/2026

Tres regresiones adicionales del handler aislado comprueban que un audio de tercero, sin permiso o con permiso revocado antes de responder no inicia descarga ni transcripción. También se rechazan para respuesta audios de más de 24 horas o con fecha futura fuera de tolerancia. Un evento de audio repetido produce una sola consulta de media, descarga, transcripción y respuesta local. No cambia la funcionalidad: documenta controles existentes. El evento vencido puede guardarse para revisión según el flujo actual; la prueba no afirma rechazo del guardado.

Suite completa: **410 pruebas pasadas, cero fallos**, comando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. La medición local del duplicado es una transcripción frente a dos entregas del mismo evento; no representa ahorro económico ni latencia medidos en producción. No hay llamadas reales a Meta/Groq ni mensajes a usuarios.

Receptor observado el 02/12: v28 ACTIVE. Sin despliegue, cambios de permisos ni datos reales. Continúan pendientes la revisión autorizada de publicación, confirmación transaccional de memoria y comprobación integral de WhatsApp.
