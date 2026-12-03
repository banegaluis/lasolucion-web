# Turnos: preguntas específicas por datos faltantes

## Estado al 02/12/2026

Se verificó `whatsapp-interno` v35 ACTIVE y se leyó su módulo de turnos: exige seis campos estructurados y devuelve ayuda genérica ante cualquier faltante. La recuperación de respuesta, transcripción y consulta de agenda fue informada por Luis con evidencia de las 14:23–14:28 Córdoba; esta revisión no envió mensajes ni reprodujo audios o datos privados.

## Cambio en desarrollo

`pedidoTurno` devuelve los nombres de los campos ausentes. `gestionarTurno` formula preguntas sólo por esos campos: cliente, domicilio, trabajo, fecha, inicio y fin. No completa valores, duración ni identidad por suposición. Aclara que no preparó ni registró un turno y que todavía requiere reenviar el pedido completo: no anuncia una continuidad de conversación inexistente. No reproduce valores del cliente en la ayuda.

La ruta de confirmación escrita exacta, las búsquedas inequívocas y las escrituras no cambian. Ningún cambio en credenciales, autorización, HMAC, destino, configuración Meta o conexión recuperada.

## Verificación y límites

Pruebas sintéticas: cada campo faltante; las 63 combinaciones incompletas; pedido completo; fecha y horario inválidos; texto natural sin inferencias; respuesta aislada sin reutilizar contexto. Se conserva rechazo de confirmación por audio. La batería local completa terminó con 426 pruebas aprobadas, cero fallos.

Es un primer cambio acotado de diagnóstico: **no incorpora extracción natural ni persistencia entre mensajes**. No se desplegó. Producción permanece en v35. Tampoco se ejecutaron altas reales, mensajes WhatsApp, Safari o una prueba integral contra producción.

Siguiente etapa: extracción conservadora y borrador de sesión autorizado, con correcciones que invaliden la confirmación anterior y consumo atómico del resumen exacto. Antes de desplegar se debe preparar y revisar el paquete contra la fuente v35 recuperada, manteniendo sus diferencias de receptor; no reemplazarlo ciegamente por la rama de desarrollo. El bloqueo anterior de memoria sigue sin eludirse.

## Campos duplicados (02/12/2026)

Se reprodujo que el parser estructurado elegía silenciosamente el último valor cuando un campo aparecía dos veces. Ahora devuelve `ambiguo` con el nombre del campo y pide reenviar un único valor antes de preparar o registrar. Se rechazan también repeticiones idénticas y vacías; una etiqueta vacía única continúa siendo un faltante. La respuesta no reproduce datos privados.

Dos pruebas nuevas fallaron antes de la corrección y pasan después: recorren los seis campos con valores iguales, distintos y vacíos, y dirección con tildes/mayúsculas. La batería local completa aprobó 455 pruebas, cero fallos. Sin despliegue, consultas a clientes reales ni mensajes; v35 seguía ACTIVE al consultar metadatos. No se alteró la ruta de confirmación exacta.

## Inicio de hoy ya transcurrido (03/12/2026)

Se reprodujo que el parser preparaba un turno de hoy aunque su hora de inicio ya hubiera pasado. Ahora compara día y minuto con `fechaLocal` de Córdoba y devuelve `pasado` antes de consultar identidades o crear la confirmación. La respuesta pide una fecha/hora futura. Rechaza también el minuto actual, porque el turno se expresa sin segundos. Conserva horarios futuros y el día local cuando UTC ya pasó a la fecha siguiente.

La definición SQL local auditada ya contiene el rechazo de fecha+inicio vencidos; la consulta de metadatos de producción verificó presencia de esa comparación y de America/Argentina/Cordoba, sin invocar la RPC ni cambiarla. Esta mejora es validación temprana y no reemplaza el control transaccional al confirmar.

Una prueba nueva reprodujo el fallo antes del arreglo; otra cubre minuto siguiente y cruce UTC. Batería completa ejecutada: 468 aprobadas, cero fallos. v35 seguía ACTIVE; no se desplegó, envió mensajes ni alteró datos reales. El adaptador conversacional también revalida mediante este parser, aunque todavía no está integrado al receptor persistente.

## 03/12/2026 — Agenda inmediata, receptor v36

Desplegado y fuente recuperada verificada: v36 ACTIVE. Paquete en supabase/releases/agenda-inmediata, basado exclusivamente en v35; solo cambian mensajes de ayuda y turnos-confirmacion.mjs. Respaldo completo v35 para reversión. Sin cambios de credenciales, Meta, envío ni SQL.

Turnos para clientes y domicilios existentes: pedido completo en un mensaje, resumen exacto y CONFIRMAR código por escrito. Preguntas específicas de faltantes; rechazo de campos duplicados, inicio pasado y lecturas de identidad incompletas. No incorpora sesiones conversacionales ni eventos personales sin cliente.

Validación: 46 pruebas de módulos y transacciones aisladas, más 1 del paquete completo con red sustituida (preparar/confirmar, HMAC inválido y remitente ajeno). No se creó un turno real ni se envió un WhatsApp; falta validación de un pedido real autorizado.

## 03/12/2026 — Horas habladas en pedidos completos, v37

Receptor v37 ACTIVE y fuente recuperada idéntica al paquete probado. Inicio y fin aceptan, por ejemplo, «tres y media de la tarde» y «cinco de la tarde», mostrando 15:30–17:00 en el resumen. Reutiliza hora-conversacion.mjs; no hay llamadas nuevas a modelos. Horas ambiguas y comandos adicionales se rechazan. Confirmación escrita y RPC transaccional existentes sin cambios.

472 pruebas pasadas; prueba del paquete completo repetida con horas habladas y red sustituida. Cero mensajes externos o registros reales de prueba. No probado por WhatsApp real en esta ejecución. Aún exige seis campos en un solo mensaje y cliente/domicilio existentes; no incorpora continuidad conversacional.

Rollback: paquete de v36 en commit 8c248b77d6704847b4a42869d5a9898a09382b21, directorio supabase/releases/agenda-inmediata (solo archivos js/mjs). No cambia SQL, permisos, secretos ni envío.

## 03/12/2026 — Audios reenviados, v38

El receptor omite audios con context.forwarded o context.frequently_forwarded presentes y distintos de false. No los guarda, descarga, transcribe ni utiliza como instrucciones. Sin marca de reenvío o con false conserva compatibilidad. No identifica al hablante: un audio descargado y vuelto a subir puede carecer de marca, limitación explícita.

482 pruebas pasadas, incluidas tres nuevas de omisión, compatibilidad y conservación del resto del lote. v38 ACTIVE y fuente recuperada idéntica al paquete. No enviamos mensajes de prueba ni modificamos datos reales. Único cambio desplegado: core.mjs; sin cambios de secretos, envío, SQL ni permisos.

Rollback: paquete de v37 en commit 0572b71e4e2f472d5d6a76838cbb90285b1dd708, supabase/releases/agenda-inmediata (js/mjs). Sin validación con un reenvío real en esta ejecución. La omisión no envía aviso por WhatsApp.

## 03/12/2026 — Validación HTTP aislada de reenvíos v38

Nueva prueba del handler completo con carga de audio sintética y firma HMAC local. Cubre forwarded, frequently_forwarded, combinación de marcas, tipos malformados, firma incorrecta y ausencia de identificadores privados en diagnósticos. En todos los reenvíos, cero llamadas a fetch: no hay autorización remota, guardado, descarga, transcripción ni envío. Firma inválida devuelve 403; reenvío firmado devuelve 200 sin recibidos. No se simula una respuesta de Meta como evidencia real.

11 pruebas pasadas entre este conjunto, extracción de reenvíos y agenda del paquete. Fuente local cotejada con los nueve archivos recuperados del receptor v38 ACTIVE. No hay nuevo despliegue ni cambio de funcionalidad. Sigue pendiente validar comportamiento real de metadatos de reenvío y completar persistencia conversacional.
