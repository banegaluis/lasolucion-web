# Memoria privada: auditoría y pruebas — 26/11/2026

## Estado verificado

- `whatsapp-interno`: v23 ACTIVE. Su paquete no incluye el parser ni un módulo de memoria. No declarar activación de listas por WhatsApp.
- Existen `public.laso_listas`, `public.laso_listas_historial` y `public.laso_memoria`.
- Ambas tablas tienen RLS habilitado. `authenticated` tiene SELECT; las políticas exigen perfil propio, admin, activo y estado activo. No se observaron permisos anon en las ACL de estas tablas.
- RPC SECURITY INVOKER, search_path vacío, EXECUTE únicamente para postgres/service_role. Comprueba número personal fijo, bot_autorizar con agenda.registrar, administrador y evento asociado a acceso/perfil/versión.
- Lista única por perfil/clave; historial con evento_id como clave primaria. Bloqueo advisory por perfil y bloqueo de lista. No se validó concurrencia multiconexión.
- service_role mantiene privilegios amplios (incluido TRUNCATE en ambas tablas). No se modificaron grants. Evaluar reducción al preparar integración.

## Ensayo aislado

`tests/sql-aislado/memoria-desplegada.sql` conserva la definición leída de producción, exclusivamente como fixture. `memoria.test.mjs` la ejecuta en PGlite con tablas locales que reproducen columnas y restricciones relevantes, y conecta el parser del PR con la RPC.

Cuatro escenarios comprueban crear/agregar/ver sin duplicar evento, rollback completo de creación al fallar historial y recuperación posterior, rechazo de número ajeno/evento ausente/perfil revocado, y quitar un ítem conservando índice e historial. Suite completa: **329 pruebas pasadas**, incluidas regresiones de agenda y clientes. Comando: `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`.

Limitación: el fixture no reproduce RLS ni toda la configuración de producción; la evaluación de políticas de esta entrega es por lectura de catálogos, no por pruebas de sesiones productivas. No se consultó contenido de listas reales ni se escribieron datos productivos.

## Integración pendiente y bloqueo

La RPC recibe acciones ya interpretadas; no comprueba por sí sola un código de confirmación exacto ni vincula semánticamente el texto del evento con la modificación solicitada. Antes de conectar escrituras, implementar borrador/confirmación vinculada a payload, operador y versión. Revalidar autorización después de esperas, y comprobar número de filas afectadas en lista e historial. Probar cancelación, cambios concurrentes, rollback y denegación RLS con roles locales.

El parser existente está en `functions/whatsapp-interno`, mientras que el código que sigue al receptor activo está en `functions/laso-privado`: no desplegar el receptor histórico encima del activo. Preparar adaptador para texto/transcripción sin permitir que una transcripción ejecute directamente una escritura. La vista CRM debe ser inicialmente de lectura y respetar dashboard original y políticas de propiedad.

El usuario informa un bloqueo anterior por controles de seguridad. En esta entrega no se reintentó ni se buscó una vía alternativa para eludirlo. Falta identificar el rechazo exacto y tramitar la aprobación por el flujo autorizado de despliegue; no se conoce un paso concreto de interfaz ni se afirma que ya esté aprobado. Esta auditoría no reemplaza esa aprobación. Tampoco se envían mensajes para probar activación.

## Pruebas de políticas con roles locales — 26/11/2026

Se incorporó snapshot actualizado de las dos políticas SELECT (`memoria-politicas.sql`) y se ejecutaron con SET ROLE en PGlite. El administrador propietario ve lista e historial; otro administrador, identidad vacía, perfil inactivo, técnico y estado inactivo no ven filas. authenticated/anon no pueden INSERT/UPDATE ni ejecutar la RPC (42501). Son dos escenarios nuevos con varias identidades; suite completa: **331 pruebas pasadas**, incluidas agenda y clientes.

El entorno local simula auth.uid mediante una configuración de sesión y permite leer perfiles para aislar la política de listas. No reproduce JWT, PostgREST ni las políticas productivas de perfiles. Por eso acredita estas condiciones de propiedad/rol, no una prueba integral de acceso al CRM productivo. No se modificaron permisos ni datos reales.

Revisión operativa: receptor v23 ACTIVE; último borrador del número personal sigue siendo 25/11/2026 09:39 Argentina, cero en la última hora consultada. No se da por resuelta la falta de respuesta. Acceso al panel Meta y bloqueo previo de publicación siguen pendientes; no se reintentó despliegue ni se utilizó una vía alternativa. La integración con confirmaciones, audio y vista CRM continúa sin activar.

## Escrituras incompletas y rollback — 26/11/2026

Se volvió a leer la RPC productiva y se verificó el receptor v23 ACTIVE. La definición no comprueba filas afectadas. Se reprodujo localmente una supresión silenciosa del INSERT de historial con un trigger de prueba: la función actual devuelve dos ítems guardados aunque no exista historial. **El trigger se inyectó solo en PGlite; no se afirma que exista en producción ni que explique la falta de respuesta de WhatsApp.**

`supabase/propuestas/memoria-atomica.sql` añade comprobación ROW_COUNT = 1 después de crear lista, actualizarla y registrar historial. Si alguna escritura no ocurre, lanza P0001 y revierte la llamada. Conserva interfaz y controles actuales. Es una propuesta, no una migración aplicada ni una solución completa de autorización/confirmación; no ejecutar aisladamente en un entorno nuevo con permisos predeterminados.

Las mismas regresiones de comandos, propiedad/RLS y permisos se ejecutan sobre snapshot y propuesta. Tres casos inyectan supresión en cada escritura y comprueban igualdad de lista, fecha e historial anteriores, más reintento exitoso sin evento consumido. No hay pruebas de concurrencia nativa multiconexión, JWT ni WhatsApp real. Siguen pendientes confirmación exacta vinculada al contenido, revalidación tras esperas y mínimo privilegio antes de integrar memoria al receptor o CRM. Publicación continúa sujeta a resolver el bloqueo por la vía autorizada; no se reintentó desplegar.

Validación de esta entrega: **343 pruebas pasadas, cero fallos**, con `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs` (incluye agenda y clientes). La suite específica de memoria contiene 19 pruebas contando sus dos grupos; son 12 adicionales respecto del total anterior de 331. No se midió latencia productiva ni ahorro de tiempo del usuario.

## Conversación y confirmación de listas — 26/11/2026

`functions/laso-privado/memoria-conversacion.mjs` prepara creación/agregado desde texto o transcripción usando el parser existente. Muestra nombre y todos los ítems interpretados, admite reemplazar el pedido completo con `Mejor: Creá lista ...`, y exige `CONFIRMAR LISTA <código>` escrito. Cada propuesta tiene código nuevo, identidad (acceso/perfil/versión) y vigencia de 15 minutos. Las correcciones dentro de la sesión conservan su fecha inicial. Cancelar descarta la propuesta. Consultas producen una intención de lectura; cambios por índice se detienen hasta poder mostrar y vincular el ítem actual.

El módulo es puro y no está importado por el receptor activo. Devuelve intención validada, nunca éxito de guardado. Su identidad/sesión deben venir de almacenamiento autenticado del servidor; el código no es una firma criptográfica del contenido. No revalida permisos contra la base. Antes de activar falta persistir sesión con control de revisión y consumir confirmación atómicamente con la escritura: invocar dos veces esta función pura con la misma sesión aún devuelve dos intenciones. La deduplicación SQL y la protección frente a correcciones concurrentes siguen siendo obligatorias. No conectar directamente esta intención a la RPC actual.

Ocho pruebas nuevas cubren texto/transcripción, corrección e invalidación de código, vencimiento, cambio de identidad/versión, alteración de propuesta, reordenamiento JSONB, cancelación, consultas, acciones por índice y entradas inválidas. No hay prueba de audio real, WhatsApp ni vista CRM en esta entrega. La versión activa observada continúa v23; no se reintentó el despliegue bloqueado ni se alteraron datos reales.

Suite completa: **351 pruebas pasadas, cero fallos**, con `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`, incluidas agenda, clientes y SQL local. No se midió mejora de latencia productiva.

## Tamaño de propuesta antes de confirmar — 26/11/2026

El parser admite hasta 40 ítems de 240 caracteres. Una entrada válida podía producir un resumen de más de 9.600 caracteres. El adaptador ahora impone un presupuesto interno conservador de 3.500 unidades UTF-16 al mensaje completo, incluyendo título, numeración y confirmación. Este valor es una decisión local de diseño, no una validación de la API Meta. Nunca trunca ítems: si el resumen excede el presupuesto devuelve aclaración, sesión nula e indicación de enviar grupos menores y luego agregar a la lista. La futura persistencia deberá guardar esa sesión nula para invalidar efectivamente la propuesta anterior.

Tres regresiones nuevas cubren máximo aceptado por parser, emojis con contenido íntegro y el límite incluyendo encabezado/código. Sigue siendo un módulo no conectado al receptor: no cambia límites productivos ni habilita listas en WhatsApp. Receptor observado v23 ACTIVE; publicación bloqueada pendiente del flujo autorizado. No se envían mensajes ni se modifican datos reales.

Validación: **368 pruebas pasadas, cero fallos**, incluidas agenda, clientes, memoria SQL y webhook aislado. Comando: `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. No se midió entrega ni rendimiento productivo.

## Validación de sesiones recuperadas — 26/11/2026

La confirmación ahora valida el tipo y longitud del texto de sesión antes de llamar al parser, y exige una propuesta con estructura de objeto. Un JSON con `texto: {toString: 0}` podía provocar una excepción al convertirlo a texto; ahora se rechaza con aclaración y sesión nula. También se vuelve a comprobar el presupuesto de resumen durante la confirmación, de modo que una sesión antigua de más de 3.500 unidades no pueda saltear el límite agregado al preparar propuestas. Se reutiliza el mismo formateador en ambos pasos.

Dos regresiones adicionales prueban sesiones JSON incompletas/tipos inválidos y una sesión antigua extensa. Esto endurece el adaptador aún no conectado: no implica persistencia implementada, integridad criptográfica ni consumo atómico. La futura integración debe persistir la invalidación. Producción verificada v23 ACTIVE; sin despliegue ni datos reales modificados. Sigue pendiente la aprobación normal del despliegue y verificar entregas en Meta.

Validación completa: **370 pruebas pasadas, cero fallos**, con `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`; incluye agenda, clientes, memoria SQL y receptor aislado. No se midió rendimiento ni funcionamiento de WhatsApp productivo.

## Correcciones breves de ítems — 27/11/2026

Una propuesta vigente de crear/agregar lista admite `Mejor: 4 codos; 1 caño`, por texto o transcripción. Reemplaza los ítems propuestos conservando acción y nombre. Requiere identidad coincidente, contenido de sesión coherente, código válido y vigencia de 15 minutos; no prolonga el vencimiento. Genera un código nuevo y mantiene la confirmación exclusivamente escrita. Sin propuesta válida solicita repetir el pedido completo.

Tres regresiones nuevas verifican reemplazo, conservación de acción/nombre, rechazo del código anterior, transcripción, vencimiento, identidad ajena, sesión alterada y corrección vacía. Suite completa: **377 pruebas pasadas, cero fallos**, ejecutando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. La mejora reduce la información que se debe repetir; no se midió ahorro de tiempo ni latencia productiva.

El módulo continúa aislado del receptor y del CRM. No guarda listas ni consume confirmaciones atómicamente; sigue pendiente la integración con sesión persistida, deduplicación y revalidación de permisos. Producción observada v23 ACTIVE; no hubo despliegue, mensajes ni modificaciones de datos reales. No se verificaron WhatsApp real, Safari ni concurrencia nativa multiconexión.

## Controles bidireccionales en propuestas — 27/11/2026

El parser ahora rechaza explícitamente los doce controles Unicode de dirección U+061C, U+200E/F, U+202A–E y U+2066–9. Estos caracteres podían quedar dentro de nombres e ítems confirmables y alterar su presentación. No se eliminan ni normalizan silenciosamente: la entrada se declara inválida y el adaptador solicita aclaración sin intención de escritura. La misma validación se aplica al recuperar una sesión anterior para confirmar, a consultas y a correcciones por texto/transcripción. Se conservan acentos, decimales y emojis compuestos con ZWJ. No es una protección general contra toda ambigüedad visual Unicode.

Cuatro pruebas nuevas: antes del cambio fallaban tres y pasaba la de compatibilidad; después pasan las cuatro. Suite completa: **381 pruebas pasadas, cero fallos**, mediante `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. No hubo pruebas de renderizado en WhatsApp/Safari ni de concurrencia PostgreSQL multiconexión.

Inspección de producción del 27/11: receptor `whatsapp-interno` v23 ACTIVE; RPC `laso_memoria` SECURITY INVOKER, search_path vacío y EXECUTE denegado a anon/authenticated, permitido a service_role. Esto no acredita confirmaciones atómicas ni mínimo privilegio completo. El código de conversación sigue sin integrar al receptor activo o CRM. No se intentó desplegar, no se enviaron mensajes y no se modificaron datos reales; continúa pendiente la revisión autorizada del bloqueo anterior.

## Revalidación después de bloqueos — 27/11/2026

La propuesta `supabase/propuestas/memoria-atomica.sql` vuelve a comprobar identidad/permisos y correspondencia del evento después del advisory lock por perfil y después de SELECT FOR UPDATE sobre la lista. Antes solo se comprobaban al entrar. Se conserva SECURITY INVOKER, interfaz, deduplicación y comprobación de filas escritas. No es una migración aplicada.

Se agregaron doce casos locales: seis sobre el snapshot desplegado reproducen aceptación con autorización obsoleta; seis sobre la propuesta rechazan perfil revocado, versión cambiada o evento retirado en ambos puntos. Inyectan el cambio de estado determinísticamente justo después del punto de espera: no son pruebas multiconexión. El rechazo revierte listas/historial y permite reintentar con autorización válida. Al ser inyección dentro de la misma transacción, también se revierte el cambio de autorización de la prueba; no representa el commit de otra conexión.

Suite completa: **393 pruebas pasadas, cero fallos**, comando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. Continúan pendientes confirmación exacta ligada al contenido, consumo atómico de sesión y pruebas PostgreSQL multiconexión. Estas relecturas no garantizan por sí solas serialización con revocaciones posteriores a la última comprobación. No se midió rendimiento productivo.

Consulta de metadatos real del 27/11: RPC de producción conserva una llamada a `public.bot_autorizar` y SECURITY INVOKER; receptor v23 ACTIVE. No se desplegó, no se modificaron datos reales ni se enviaron mensajes. El bloqueo previo requiere revisión por vía autorizada.

## Permisos explícitos del script propuesto — 27/11/2026

`memoria-atomica.sql` ahora revoca privilegios de función a PUBLIC, anon y authenticated, y otorga EXECUTE a service_role. Evita depender de permisos previos: una creación limpia heredaba EXECUTE público y CREATE OR REPLACE conserva grants existentes. Debe aplicarse definición y ACL dentro de una misma transacción por la vía de despliegue autorizada; no ejecutar solo la definición. El propietario conserva sus facultades y no se eliminan grants de otros roles personalizados. No constituye un mínimo privilegio completo para service_role ni sustituye controles internos.

Dos regresiones nuevas verifican instalación limpia y reemplazo con grants demasiado amplios: has_function_privilege deniega anon/authenticated, permite service_role y las llamadas directas de roles de aplicación fallan con 42501. Antes del cambio ambas regresiones fallaban. La suite crea roles locales antes de instalar la propuesta para que la prueba no dependa del endurecimiento posterior de la fixture RLS.

Validación completa: **395 pruebas pasadas, cero fallos**, mediante `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. Producción inspeccionada el 27/11 ya tiene EXECUTE denegado a anon/authenticated y permitido a service_role, SECURITY INVOKER; no se informa una exposición productiva. Receptor v23 ACTIVE. No hubo despliegue, mensajes ni cambios reales. Confirmación vinculada, consumo atómico e integración CRM siguen pendientes, al igual que pruebas multiconexión y WhatsApp real.

## Reintentos con contenido diferente — 27/11/2026

Auditoría de idempotencia sin cambio funcional: cuatro regresiones adicionales (dos sobre snapshot y dos sobre propuesta) comprueban que un evento consumido no admite nuevos ítems, otra lista ni otra acción. Tras cada uno de cinco intentos se compara el contenido completo de listas e historial, incluidas fechas, contra el estado anterior. Un evento distinto y autorizado sigue funcionando. También se verifica rechazo por versión de acceso revocada y por borrador retirado aun cuando el evento ya fue consumido.

Los casos pasan con la definición anterior: no se presenta como corrección de un defecto. Esta deduplicación posterior no vincula la primera ejecución a una confirmación exacta; esa protección y el consumo atómico de sesión siguen pendientes. Tampoco acredita concurrencia multiconexión.

Suite completa: **399 pruebas pasadas, cero fallos**, con `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. No se midió ahorro de tiempo productivo. Receptor inspeccionado el 27/11: v23 ACTIVE. Sin despliegue, mensajes ni cambios de datos reales; recuperación de WhatsApp y memoria integrada siguen sin acreditar.

## Corrección de ítems sin renombrar la lista — 27/11/2026

La corrección breve reconstruía el pedido desde el nombre ya normalizado y lo analizaba de nuevo. Ejemplo reproducible: `Creá lista materiales para para cocina: caño` generaba nombre `Materiales para cocina`; después de `Mejor: 4 codos` cambiaba a `Materiales cocina`. Ahora conserva el encabezado textual original, quitando únicamente el vocativo inicial Laso, y reemplaza el segmento de ítems. La corrección conserva acción, nombre y clave incluso tras varias correcciones.

Dos regresiones nuevas fallaban antes y pasan después. Incluyen nombre con `de`, normalización repetida de `materiales para`, prefijo `Laso:`, lista inicialmente vacía y agregado transcrito. Se verifica confirmación escrita del resultado. Suite completa: **401 pruebas pasadas, cero fallos**, ejecutando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. No se midió eficiencia productiva.

Cambio del adaptador aislado, no importado por el receptor productivo: sin escritura, despliegue ni envío de mensajes. Receptor observado v23 ACTIVE. Persistencia transaccional de sesión y confirmación vinculada siguen pendientes; no se afirma recuperación de WhatsApp ni integración CRM.

## Retirar TRUNCATE del servicio — 02/12/2026

Se completó la corrección pendiente: la propuesta SQL revoca TRUNCATE sobre laso_listas y laso_listas_historial a service_role. El receptor no necesita vaciar tablas completas. No se modifican los permisos SELECT/INSERT/UPDATE existentes. La regresión local concede previamente los permisos amplios, reaplica la propuesta, comprueba privilegios efectivos e intenta TRUNCATE bajo service_role: debe fallar con 42501. Antes del cambio la regresión fallaba. No elimina posibles permisos heredados de otros roles ni restringe al propietario; no acredita mínimo privilegio completo.

Suite completa: **402 pruebas pasadas, cero fallos**, comando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. Incluye regresiones de agenda, clientes y rollback local. No se midió rendimiento productivo ni concurrencia multiconexión.

Inspección real del 02/12: ambas tablas mantienen RLS y service_role todavía tiene TRUNCATE. El cambio está solo en desarrollo. El listado y la descarga de función informan whatsapp-interno v28 ACTIVE (antes se observaba v23); no fue desplegada por esta ejecución. No se acredita entrega WhatsApp ni recuperación del servicio. No se modificaron datos reales ni permisos productivos; no se enviaron mensajes ni se reintentó el despliegue anteriormente bloqueado. Requiere revisión por la vía autorizada antes de aplicar la propuesta.

## Agregados vacíos antes de confirmar — 02/12/2026

El parser aceptaba `Agregá a lista materiales: ;` como agregado con cero ítems, y el adaptador ofrecía confirmarlo aunque SQL lo rechaza. Ahora agregar exige al menos un ítem útil; el adaptador pide aclaración y descarta la propuesta. Se aplica también a correcciones breves y a sesiones antiguas recuperadas para confirmar. Crear una lista vacía continúa permitido.

Tres regresiones nuevas cubren separadores sin contenido en texto/transcripción, sesión antigua y compatibilidad de creación vacía/agregado válido. Dos fallaban antes de la corrección. Suite completa **413 pruebas pasadas, cero fallos**, con `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. Evita una confirmación inútil en esos casos; no se midió ahorro productivo.

Sin despliegue, mensajes ni modificaciones de datos reales. Receptor observado v28 ACTIVE el 02/12. El adaptador sigue aislado del receptor y CRM; falta confirmación transaccional y revisión autorizada de publicación.

## Límite total y reintento — 02/12/2026

Se agregaron dos regresiones (snapshot y propuesta) sobre una lista local con 149 ítems. Agregar dos devuelve limite sin cambiar filas completas, fechas ni historial. Reintentar el mismo evento con un ítem llega a 150 conservando los 149 anteriores; repetirlo después devuelve evento_repetido. No se modifica la función: el comportamiento ya estaba implementado. Que un evento fallido permita contenido corregido no sustituye confirmar ese nuevo contenido antes de una escritura real.

Validación específica ejecutada: **40 pruebas de memoria pasadas, cero fallos**, comando `node --test tests/sql-aislado/memoria.test.mjs`. La suite global no se repitió para este cambio exclusivo de pruebas/documentación; su último resultado fue 413 antes de añadir estos dos casos. No se afirma concurrencia multiconexión ni mejora de latencia.

Receptor observado v28 ACTIVE. Sin despliegue, mensajes ni cambios reales. Siguen pendientes confirmación ligada al contenido, consumo transaccional de sesión e integración CRM, con revisión autorizada antes de publicar.

## Acción inválida explícita antes de bloquear — 02/12/2026

La propuesta SQL ahora rechaza p_accion NULL, vacío o fuera de la lista permitida con SQLSTATE 22023, después de validar acceso/evento y antes del advisory lock. La condición anterior NOT IN no rechaza NULL: para lista ausente devolvía no_existe y para otros casos dependía de validaciones posteriores. No se afirma una escritura indebida observada. Se conserva listar/ver y las cinco acciones de escritura.

Una regresión nueva cubre tres entradas inválidas con y sin lista existente; compara listas e historial completos y comprueba reintento válido con el evento que no se consumió. Fallaba antes de la corrección. Suite completa **416 pruebas pasadas, cero fallos**, comando `node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`. Incluye los dos casos del límite incorporados en la entrega anterior. No se midió rendimiento ni concurrencia multiconexión.

Receptor observado v28 ACTIVE. Cambio solo en propuesta, sin aplicación en producción, mensajes ni cambios reales. Confirmación transaccional e integración CRM siguen pendientes; la publicación requiere revisión por la vía autorizada.
