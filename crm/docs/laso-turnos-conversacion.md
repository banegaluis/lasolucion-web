# Turnos por conversación — módulo en desarrollo

## Alcance comprobado

`turnos-conversacion.mjs` es un adaptador puro, sin red ni escrituras. Recibe identidad y sesión desde el servidor autorizado. Permite iniciar con «Agendame» y responder sucesivamente cliente, domicilio, trabajo, fecha, inicio y fin sin repetir campos. Admite datos etiquetados y horas como «a las 10» o «a las 10:30». No interpreta libremente cualquier frase ni resuelve nombres aproximados.

Las fechas relativas se fijan al día en que se aporta ese dato. La sesión vence a los 15 minutos sin extenderse al corregir. Nuevo pedido y cancelación descartan el anterior. Una corrección, incluso inválida o ambigua, invalida el código pendiente. Un resumen completo recibe un código nuevo de 128 bits; sólo su confirmación escrita exacta produce una intención, nunca un turno registrado. Se reutiliza la validación de fecha y del pedido existente.

Las transcripciones requieren que el servidor indique explícitamente que el audio no fue reenviado. Esto NO autentica la voz del hablante: continúa siendo indispensable autorizar el remitente y no confiar en instrucciones de terceros dentro del contenido. No se habilitó ningún canal nuevo.

## Pruebas

Conversación sintética de seis respuestas, corrección con código anterior rechazado, cruce de medianoche, vencimiento, cambio de acceso/versión, audio reenviado o sin clasificación, confirmación hablada, valores duplicados, horarios y fechas inválidos, sesión inconsistente, confirmación ampliada, cancelación y aislamiento de pedidos. La batería completa local aprobó 434 pruebas, sin fallos.

## Antes de habilitar en WhatsApp

No se importó este adaptador desde el receptor ni se desplegó. Falta persistencia de sesiones con control de versión, exclusión concurrente y consumo atómico del código/evento. Repetir una llamada pura con la misma sesión puede volver a emitir intención; no constituye idempotencia de escritura. La comparación de campos es una comprobación de consistencia, no una firma criptográfica: la sesión debe ser de origen confiable.

Falta resolver cliente y domicilio contra el CRM sin ambigüedades y vincular sus IDs al resumen definitivo antes del guardado. La intención textual de este módulo no debe ejecutarse directamente como alta. El receptor deberá reautorizar, rechazar reintentos ya consumidos y comprobar transacciones/rollback en un entorno aislado. Las correcciones tras un resumen definitivo deben invalidar también la confirmación persistida, no sólo el objeto en memoria.

No se modificaron conexión recuperada, credenciales, permisos Meta, envío, HMAC, número comercial ni datos de producción. La mejora sigue en desarrollo hasta validar esa integración. No se realizaron pruebas reales de WhatsApp ni Safari.

## Resolución de identidad: resultados completos (02/12/2026)

Se detectó que la preparación existente filtraba nombres sobre un máximo de 1000 clientes y alias sobre 100 domicilios sin comprobar si había filas omitidas. Una coincidencia dentro de una página no demuestra unicidad global.

La lectura ahora solicita `Prefer: count=exact` y exige un `Content-Range` que pruebe que recibió todas las filas desde la primera. Rechaza páginas parciales, desplazadas, totales desconocidos y cabeceras ausentes antes de escribir la confirmación. Conserva comparación exacta normalizada y filtro de domicilio por cliente. No implementa búsquedas aproximadas. Si la colección supera el límite, bloquea de forma conservadora; queda pendiente una búsqueda normalizada en servidor para escalar sin leer toda la colección.

Diez pruebas sintéticas verifican los IDs de la preparación válida, homónimos normalizados, alias duplicados, resultados parciales/ausentes y nombres incompletos. No llaman RPC de alta. Batería completa local: 444 pruebas aprobadas, cero fallos. No se modificó producción; la consulta con conteo aún debe validarse contra un entorno de integración autorizado antes de desplegar. Este cambio no conecta todavía la sesión conversacional al receptor.

## Inicio libre sin asignación implícita de cliente (02/12/2026)

Se reprodujo en dos pruebas un error del adaptador en desarrollo: «Agendame mañana para otra visita» guardaba toda la frase posterior al verbo como cliente. Ahora una respuesta libre sólo completa el campo previamente preguntado, nunca el primer pedido. Un inicio no estructurado pide el nombre sin guardar datos inferidos. Los pedidos iniciales con etiquetas y las respuestas posteriores siguen funcionando. Reiniciar descarta también el código anterior.

Las dos pruebas fallaron antes de la corrección y pasan después; incluyen texto, transcripción, inicio con tilde y continuación después de aclarar. Batería local completa: 446 aprobadas, cero fallos. Sin despliegue, datos reales ni mensajes. La extracción general de frases naturales y la persistencia atómica continúan pendientes; esto evita asignaciones incorrectas, no añade comprensión general.

## Horas habladas con período explícito (02/12/2026)

El adaptador reutiliza `hora-conversacion.mjs` para entender «tres y media de la tarde» (15:30), «una y cuarto de la tarde» (13:15), horas de mañana/noche/madrugada y «doce del mediodía». Conserva la entrada numérica de 24 horas existente. No admite horas escritas en palabras sin período, alternativas ni instrucciones añadidas. Las doce de mañana/noche requieren aclaración con HH:MM para evitar interpretar mal el cambio de día. No calcula duración.

Pruebas sintéticas cubren 7 expresiones aceptadas, 13 entradas rechazadas, 96 combinaciones de hora/minuto y una conversación con transcripción, corrección y rechazo de confirmación hablada. Batería completa local: 450 aprobadas, cero fallos. No se usó audio privado ni se llamó a transcripción externa: se prueban textos que produciría el transcriptor. Sin gastos ni despliegue; no está activo en WhatsApp.

## Domicilio dependiente del cliente (02/12/2026)

Se reprodujo un fallo del adaptador: corregir sólo el cliente conservaba el domicilio del anterior y generaba otro resumen confirmable. Ahora, cuando cambia el texto del cliente, se elimina la dirección heredada y se pregunta de nuevo. Si cliente y dirección se aportan explícitamente en el mismo mensaje, se conservan ambos para su posterior resolución inequívoca en el CRM. Repetir exactamente el mismo cliente o corregir otro campo no borra el domicilio. Cambios de grafía del nombre también piden domicilio, de forma conservadora.

Tres pruebas nuevas cubren texto y transcripción, invalidación del código anterior, conservación de trabajo/fecha/horarios, ambos órdenes de los campos explícitos e inmutabilidad de la sesión recibida. La prueba principal falló antes del cambio. Resultado completo: 453 pruebas locales aprobadas, cero fallos. No se desplegó ni se accedió a clientes reales; sigue pendiente persistencia atómica e integración con el receptor.

## Integración local con almacenamiento por revisión (02/12/2026)

La consulta de metadatos no encontró tablas cuyo nombre contenga `sesion` o `session` en `public`; esto no descarta almacenamiento con otros nombres o en otros esquemas. El receptor seguía en v35 ACTIVE.

Se reutilizó, sin modificar ni desplegar, la primitiva `laso_edicion_privada.reemplazar` del prototipo `edicion-sesion.sql` para probar el adaptador de turnos real contra PGlite. La sesión conserva los seis datos tras guardarse y leerse como JSONB. Dos respuestas elaboradas sobre la misma revisión permiten un solo reemplazo; la otra obtiene conflicto. Descartar conserva la revisión e impide restaurarla desde una lectura vieja. Cambiar la versión del acceso rechaza el reemplazo. Un error SQL dentro de una transacción seguido de rollback restaura sesión y revisión y permite reintentar.

Comando ejecutado: `node --test tests/sql-aislado/turno-sesion-integracion.test.mjs`. Resultado: 6 pruebas aprobadas (contenedor y 5 casos), cero fallos. No se volvió a ejecutar toda la batería porque sólo se agregaron pruebas y documentación; el último resultado global permanece en 455.

Límites: los escritores se intercalan de forma determinista en una única instancia local; no es una prueba multiconexión de producción. El prototipo no autoriza operadores por sí solo ni consume eventos o confirma órdenes. No debe exponerse directamente al receptor. Para integrarlo faltan la autorización transaccional, deduplicación por evento, vínculo al resumen definitivo e IDs del CRM, consumo de confirmación junto con el alta y manejo explícito del conflicto. No se creó ninguna tabla ni registro en Supabase. La prueba reduce incertidumbre sobre la reutilización del almacenamiento, no habilita turnos conversacionales en WhatsApp.

## Consumo de revisión confirmada y recuperación (02/12/2026)

Se agregaron tres casos a la integración aislada: dos validaciones puras del mismo código permiten sólo un consumo SQL de esa revisión; una corrección persistida bloquea el consumo desde una lectura anterior; y rollback después del consumo restaura el código y permite reintentar. El adaptador puro puede emitir dos intenciones para dos copias iguales: el receptor futuro debe exigir éxito del reemplazo por revisión y realizarlo en la misma transacción que el alta. No debe ejecutar la orden sólo porque recibió `intencion_validada`.

Resultado ejecutado: 9 pruebas aprobadas (contenedor y 8 casos), cero fallos, con `node --test tests/sql-aislado/turno-sesion-integracion.test.mjs`. Sólo cambiaron pruebas y documentación. No se probó el alta de una orden en esa transacción ni concurrencia multiconexión; no se implementó el receptor persistente y no se desplegó. Supabase mantenía v35 ACTIVE. El último resultado global ejecutado sigue siendo 455, sin sumar pruebas nuevas a una batería no ejecutada.

## Horarios nocturnos ambiguos (03/12/2026)

Las regresiones reprodujeron una conversión incorrecta en desarrollo: «una de la noche» se interpretaba como 13:00 y podía generar un resumen confirmable. El parser ahora rechaza expresiones de una a seis «de la noche» y devuelve aclaración en lugar de sumar doce horas. «Una de la madrugada» conserva 01:00, «una de la tarde» 13:00 y «once de la noche» 23:00. No infiere el cambio de fecha al cruzar medianoche.

Dos pruebas cubren 24 variantes ambiguas (números/palabras y medias horas), expresiones explícitas y una corrección transcrita que conserva el horario anterior pero elimina el código pendiente. Fallaron antes del arreglo y pasan después. Batería completa ejecutada: 466 pruebas aprobadas, cero fallos, incluidas las integraciones SQL agregadas anteriormente. Sin despliegue; metadatos de Supabase verificaron v35 ACTIVE. No hubo datos reales, mensajes ni cambios de conexión.

## 03/12/2026 — Recuperación de fechas inválidas en conversación (desarrollo)

Corregido un bloqueo del prototipo: una fecha con formato válido pero inexistente o pasada se conservaba y la conversación avanzaba a preguntar horas. Ahora elimina la fecha inválida, pide específicamente una fecha válida y permite contestar sin etiqueta. Una corrección inválida también elimina la fecha anterior y el código; conserva los demás campos y el vencimiento original. No modifica la sesión recibida.

Pruebas nuevas: calendario y fechas pasadas, corrección por texto/transcripción, recuperación sin etiqueta, rechazo del código anterior y años bisiestos. No desplegado: el receptor v37 sigue activo; el prototipo requiere persistencia autorizada y consumo transaccional antes de conectarlo. Sin mensajes, datos reales o cambios de configuración.

## 03/12/2026 — Privacidad de sesiones SQL (prototipo aislado)

Activada RLS sin políticas públicas en sesiones y eventos del esquema privado propuesto. Se mantienen revocaciones PUBLIC y funciones SECURITY INVOKER. Las pruebas con roles sin privilegios demuestran que incluso conceder por accidente USAGE, SELECT, INSERT, UPDATE, DELETE y EXECUTE no permite leer ni modificar sesiones ajenas. No se prueba TRUNCATE ni roles propietarios/BYPASSRLS: RLS no protege contra esos privilegios.

Tres escenarios nuevos con datos sintéticos en PGlite: acceso sin grants, grants accidentales de tabla, y ejecución accidental de reemplazar. Incluye control de conservación de la revisión. No desplegado ni concedido ningún permiso real. v37 continúa activa. Para producción falta definir el rol interno autorizado y sus políticas, integrar persistencia y confirmar órdenes en una única transacción; estas pruebas no sustituyen concurrencia multiconexión.

## 03/12/2026 — Respuestas posteriores a persistencia (desarrollo)

Nuevo adaptador guardarPasoTurno entre conversación y repositorio inyectado: entrega la pregunta/resumen sólo si el repositorio devuelve exactamente revisión anterior + 1. Conflicto o fallo no expone código recién generado ni datos del error. Confirmación validada no consume sesión por separado: devuelve requiere_transaccion sin intención ejecutable, porque falta unir consumo y orden en la misma transacción.

28 pruebas de conversación/integración pasadas, incluidas tres nuevas con PGlite: revisión obsoleta, error al persistir y confirmación sin consumo independiente. No conectado al receptor v38; el repositorio de producción debe reautorizar, deduplicar evento y comparar revisión atómicamente. No prueba concurrencia PostgreSQL multiconexión. Sin cambios de producción, permisos o mensajes.

## 03/12/2026 — Identidad antes de persistir conversación (desarrollo)

Corregido el adaptador: un rechazo del conversador por identidad inválida devolvía sesión null y podía llegar al repositorio como descarte. Ahora valida identidad y pertenencia/versión de la sesión antes de llamar a guardar; tampoco interpreta una lectura incompleta sin campo sesion como sesión vacía. Reutiliza validadores del conversador. La autorización vigente sigue siendo responsabilidad del repositorio transaccional.

32 pruebas pasadas de identidad, conversación y persistencia SQL aislada. Cuatro pruebas nuevas: identidad inválida, sesión de otro perfil/acceso/versión, lectura incompleta y cancelación propia. No desplegado: v38 permanece activa; el adaptador aún no está integrado al receptor. No modifica datos reales ni permisos ni envía mensajes.

## 03/12/2026 — Repositorio autorizado para pasos de turno (prototipo)

Nuevo SQL turno-sesion-autorizada.sql: valida número privado, permiso agenda.registrar, versión y evento de texto persistido. Mantiene bloqueos compartidos de acceso/perfil durante la transacción; valida pertenencia de sesión, tamaño y vencimiento de 15 minutos. Deduplica evento con contenido exacto y guarda resultado junto con revisión CAS; un reintento idéntico no avanza dos veces. Rechaza reutilización con otro contenido, revisión obsoleta y renovación implícita del vencimiento.

7 pruebas aisladas pasadas con autorización SQL y sesiones del conversador: denegación, idempotencia, conflicto, revocación, rollback conjunto e identidad inyectada. Error de variable SQL detectado y corregido durante pruebas.

No desplegado ni integrado al webhook; v38 sigue activa. SECURITY INVOKER, esquema privado, RLS y sin grants nuevos. El prototipo reutiliza almacenamiento de edición sólo en pruebas: separar dominios antes de conectar ambos flujos. Faltan pruebas multiconexión, cancelación/reinicio, política del rol interno, procedencia de audio persistida y confirmación/orden en transacción única. No tratar este borrador como migración lista. Sin datos reales ni mensajes.


### Cancelación y reinicio de agenda: regresión aislada (03/12/2026)

Se agregaron tres escenarios SQL al repositorio autorizado de pasos: cancelación idempotente con mensajes atrasados, reinicio tras cancelación y rollback de cancelación con reintento. La cancelación debe enviarse como SQL NULL, no como el valor JSON `null`; el adaptador de pruebas ahora preserva esa distinción. El registro de sesión conserva su revisión aunque ya no tenga contenido, evitando que un paso viejo reactive el pedido o una cancelación vieja borre el nuevo.

La reproducción de un evento devuelve su resultado histórico y no indica que ese contexto siga vigente; el receptor futuro debe descartar respuestas de revisiones superadas. No se integró todavía el receptor ni se desplegó esta propuesta. Sigue pendiente separar almacenamiento de alta/edición y unir confirmación exacta con creación de orden en una transacción autorizada. Las pruebas usan PGlite aislado; no acreditan concurrencia multiconexión ni WhatsApp real. Producción verificada en v38 ACTIVE, sin cambios de conexión, CRM o datos reales.

Validación de esta revisión: 506 pruebas pasadas, 0 fallidas; incluye 10 pruebas del repositorio autorizado (contenedor y nueve casos). Sin pruebas reales de WhatsApp ni nuevas escrituras en producción.
