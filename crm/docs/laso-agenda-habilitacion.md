# Habilitación de agenda conversacional — 03/12/2026

Pedido explícito: habilitar la conversación de agenda preservando WhatsApp privado.

## Comportamiento
- Escribir «Agendame» y responder cliente, domicilio, trabajo, fecha, inicio y fin; también admite respuestas transcritas de audio directo admitido por el receptor existente.
- «mañana» completa la fecha en un pedido activo; «Agenda mañana» continúa siendo una consulta independiente.
- Cliente y domicilio deben existir y resolverse de manera única. No crea clientes implícitamente ni supone duración.
- El resumen muestra los datos del CRM y exige `CONFIRMAR <código>` escrito. La sesión vence a los 15 minutos desde su inicio.
- `cancelar`, reiniciar o corregir invalida el código anterior. Un reintento de confirmación consumida devuelve la orden existente.
- No hay escritura de órdenes hasta la confirmación. Session, borrador y código se guardan juntos; consumo de sesión y orden comparten transacción.

## Seguridad y límites
SQL aditivo en `supabase/propuestas/agenda-conversacional.sql`: esquema privado separado del prototipo de edición, RLS sin acceso público, RPC SECURITY INVOKER exclusiva de service_role; permisos sólo SELECT/INSERT/UPDATE en tablas privadas. Autorización revalidada con bloqueo de filas, serialización por acceso, revisión CAS y deduplicación de eventos. Reutiliza el bloqueo de horarios y la RPC de órdenes existente. No toca las listas de memoria ni sus controles pendientes.
Audio confirmado siempre por texto; el filtrado de reenvíos existente no autentica la voz de una persona. No se incorporó interpretación libre de cualquier frase inicial; usar «Agendame» y contestar preguntas.
El receptor conserva su política existente de procesar sólo el primer ingreso de cada evento: una caída después del ingreso puede requerir reenviar el último dato. No se afirma entrega exactamente una vez de respuestas WhatsApp.

## Validación
516 pruebas locales pasadas: unidad/regresión, PostgreSQL PGlite, recorrido del receptor firmado hasta una orden sintética aislada, correcciones, cancelación, reintentos, revocación, domicilio cambiado y rollback tras fallar la actualización de confirmación. Todos los accesos HTTP se sustituyeron en pruebas; cero datos ficticios en producción y cero mensajes reales enviados.
Se preparó `tests/concurrencia/agenda-dialogo.test.mjs`, pero PostgreSQL nativo no pudo crear el socket Unix por restricción del entorno. No se ejecutaron sus cuatro escenarios multiconexión.

## Despliegue y rollback
Antes de cambiar: v38 ACTIVE verificada. Aplicar primero SQL por la vía normal de migraciones, verificar ACL/RLS y RPC sin crear datos; luego desplegar el paquete completo preservando verify_jwt=false porque el webhook valida HMAC. No modificar variables, tokens, permisos Meta ni destino.
La v38 está conservada en `supabase/releases/agenda-inmediata`. No volver directamente a ese receptor si existen códigos conversacionales pendientes: la ruta antigua no conoce su invalidación. Para rollback seguro del diálogo, conservar la nueva RPC de confirmación y desactivar sólo la creación de nuevos diálogos; no borrar tablas ni registros. No se ejecutó rollback en producción.
Estado verificado: migración `laso_agenda_conversacional_privada` aplicada; receptor v40 ACTIVE, sus 11 archivos coinciden exactamente con el paquete local probado. La v39 incorporó el diálogo y la v40 conservó compatibilidad con pedidos completos que empiezan con «Por favor agendame». RPC deniega número nulo, RLS activo en las tres tablas privadas, sin SELECT ni EXECUTE para anon/authenticated; service_role tiene los permisos previstos. POST real sin firma rechazado con HTTP 403 en v39 y v40, sin efectos de negocio. No se envió WhatsApp de prueba ni se completó un turno real: falta observar un uso autorizado del propietario para validar ese extremo externo.


### v41 — Recuperación de identidad en conversación (03/12/2026)
Si el CRM no resuelve un domicilio único, la conversación vuelve a esperar ese dato y acepta el alias como respuesta libre. Si no resuelve el cliente, elimina también el domicilio dependiente y pide ambos nuevamente. Conserva trabajo, fecha, horas y vencimiento original; descarta códigos y resúmenes previos. La invalidez de identidades no crea ninguna orden ni elige entre homónimos.
Dos escenarios de integración añadidos: domicilio incorrecto se resuelve con una respuesta libre; cliente incorrecto, con dos. 518 pruebas locales pasadas (0 fallidas). Desplegada v41 ACTIVE y verificados sus 11 archivos contra el paquete probado. Sin cambios SQL, de conexión Meta, credenciales, destino ni interfaz CRM; sin mensajes reales ni datos de prueba en producción. Continúan pendientes WhatsApp real y prueba multiconexión, bloqueada por sockets del entorno en la ejecución anterior.


### v42 — Inicio con saludo natural (03/12/2026)
«hola laso agéndame un turno» inicia las preguntas de agenda en texto y transcripción. Admite coma, tilde y puntuación final; no extrae un cliente de la frase ni trata el pedido únicamente como saludo. 519 pruebas locales pasadas, incluyendo el webhook firmado con la frase exacta del usuario. v42 ACTIVE y sus 11 archivos verificados contra el paquete probado. No se enviaron mensajes reales ni se alteró configuración Meta.


### Corrección de permiso de bloqueo — v42 (03/12/2026)
El primer uso real reportó el mensaje genérico de error. Se reprodujo en producción con `SET LOCAL ROLE service_role` y sólo lectura: SQLSTATE 42501, falta de UPDATE requerido por FOR SHARE en bot_accesos. Las pruebas anteriores ejecutaban el flujo como dueño de las tablas y no detectaron esta diferencia. No había sesiones ni pasos persistidos y no se prepararon turnos en la ventana auditada.
Se aplicó `laso_agenda_bloqueo_columna_minima`: UPDATE limitado a updated_at, sin permiso sobre id, número, perfil, activo, permisos ni versión. No se modificaron valores ni se elevó la RPC a SECURITY DEFINER. Esta autorización permite modificar la marca temporal al rol interno; el flujo usa únicamente el bloqueo. Rollback documentado en agenda-permiso-bloqueo.sql.
Prueba añadida: reproduce 42501 bajo service_role, aplica el permiso de columna, obtiene estado ok y verifica seis columnas de autorización no editables. 14 pruebas de integración pasadas. La misma lectura de producción bajo el rol real devuelve ok después de aplicar la migración. Continúa receptor v42; no hubo mensajes de prueba ni creación de registros reales. Falta corroborar el intercambio real de WhatsApp posterior a esta corrección.

La revisión completa detectó el mismo requisito FOR SHARE en clientes y direcciones_clientes; se aplicó UPDATE limitado a updated_at también en esas dos tablas. No permite editar nombres, domicilios ni autorización. Se amplió la integración aislada al rol interno con permisos de columnas: preparación y confirmación completas pasadas. Total de esta batería: 15 pruebas pasadas. En producción, lectura de sesión y consulta de bloqueo de identidad sin coincidencias verificadas bajo service_role; cero escrituras de negocio de prueba.


### v43 — Variante de transcripción reportada (03/12/2026)
La frase «Hola Lazo, agenda en turno» se normaliza únicamente como inicio del diálogo. Se admiten Lazo/Lasso y «agenda un turno» sin alterar el texto de campos de cliente, domicilio o trabajo. No se convierten negaciones, consultas de agenda ni frases con instrucciones adicionales en altas. La intención inicial sólo pregunta datos y jamás confirma una escritura.
523 pruebas locales pasadas; incluyen la frase exacta como transcripción en integración SQL y pruebas negativas del normalizador. v43 ACTIVE verificada y archivos idénticos al paquete probado. Sin cambios de SQL, transcriptor, claves, envío ni datos reales. La prueba usa el texto transcrito, no el audio original; no se envió ningún mensaje real.


### Auditoría de correcciones no confirmables — 03/12/2026, Córdoba

Supabase `whatsapp-interno` v43 ACTIVE verificada: sus 11 archivos coinciden exactamente con el paquete local. Se agregaron ocho regresiones SQL aisladas: campo inicio duplicado, fecha inexistente, fin anterior al inicio y corrección libre ambigua, cada una como texto y audio transcrito. Todas verifican ausencia de código nuevo, invalidación del código anterior, rechazo de su confirmación y cantidad de órdenes sin cambios. No se modifica el receptor ni se requiere redespliegue.

Validación: 23 pruebas del archivo de integración y 531 pruebas de la suite completa, cero fallos. Son datos sintéticos en PGlite y transporte simulado; no prueban Whisper real, entrega por WhatsApp ni concurrencia PostgreSQL entre conexiones. No se enviaron mensajes ni se alteraron datos reales, credenciales, permisos Meta o configuración de envío. El CRM visual no cambió. Próximo paso: cubrir fallos de consulta al CRM durante una corrección, además del camino exitoso de invalidación aquí verificado.


### Recuperación de error de lectura al corregir — 03/12/2026, Córdoba

Se reprodujo un HTTP 503 de consulta al CRM durante una corrección: el receptor anterior propagaba el error antes de invalidar el código previo. Ahora, si todavía no intentó persistir la propuesta, guarda por CAS los campos corregidos sin código ni resumen y anula el código anterior. Sólo tras esa escritura exitosa informa que conservó los datos e indica reenviar el último dato. Si la base no responde o cambió la revisión, no declara recuperación exitosa. Una respuesta perdida después de intentar guardar nunca provoca una segunda escritura de recuperación.

Regresiones aisladas: HTTP 503, rechazo del código anterior, conservación del horario corregido, preparación posterior y respuesta perdida después de commit sin segunda escritura. No se modifican SQL, permisos, HMAC, destinatario ni configuración Meta. La recuperación agrega una escritura únicamente ante el error previo a persistencia; el camino normal conserva sus llamadas. Límite: no resuelve una confirmación concurrente que llegue mientras la consulta CRM todavía está en curso; requiere endurecimiento transaccional adicional. Tampoco acredita entrega real de WhatsApp. Rollback técnico: restaurar el paquete del commit 6acde34256a4d5f46f77360d148ff11df3147ece (v43); esto reintroduce el comportamiento ante fallo de lectura aquí corregido, sin alterar el esquema ni las confirmaciones atómicas existentes. CRM visual sin cambios.

Validación final: 533 pruebas aprobadas, cero fallos. Desplegada v44 ACTIVE; sus 11 archivos coinciden con el paquete previsto.


### Matriz de fallos de recuperación v44 — 03/12/2026, Córdoba

Cinco regresiones adicionales aisladas cubren timeout de consulta, JSON inválido, página incompleta de identidad, fallo específico de domicilio y caída de la escritura de recuperación. En los cuatro primeros casos el código anterior queda invalidado sin órdenes nuevas. Si falla también la escritura, se propaga el error sin afirmar recuperación: el código previo permanece vigente. Este límite queda probado explícitamente y requiere endurecimiento adicional, junto con la confirmación concurrente durante la consulta; no se presenta la v44 como solución completa de esos casos.

Suite completa: 538 pruebas aprobadas, cero fallos. Supabase v44 ACTIVE verificada; sólo se versionan pruebas y documentación, sin redespliegue ni cambios en datos reales, transporte, credenciales o CRM visual. Las pruebas usan PGlite y HTTP simulado; no sustituyen concurrencia multiconexión, Whisper ni entrega WhatsApp reales. No se mide una mejora de latencia: el avance es cinco escenarios de regresión cubiertos.


### Reproducción determinista de confirmación adelantada — 04/12/2026

Se confirmó el límite de v44 con transporte detenido deliberadamente: (1) preparar un resumen válido; (2) iniciar una corrección y pausar su consulta CRM; (3) confirmar el código anterior; (4) la RPC registra una orden del resumen anterior; (5) liberar la consulta; (6) la corrección devuelve conflicto de revisión. Todo sucede en PGlite con datos sintéticos dentro de BEGIN/ROLLBACK. No hay mensajes ni órdenes reales. La prueba pasa porque reproduce el defecto esperado; no significa que el defecto esté corregido.

31 pruebas del archivo de integración pasaron. No se repitió la suite completa: únicamente se agregó esta reproducción, sin modificar código desplegado. v44 ACTIVE verificada. Sin cambio visual del CRM ni despliegue nuevo.

Corrección requerida: fase transaccional previa a la consulta externa, autorizada contra el evento y revisión de sesión, que invalide los códigos existentes e incremente la revisión. La preparación posterior debe exigir esa nueva revisión. Un fallo de la fase previa debe impedir consultar/preparar y nunca afirmar invalidación. La fase necesita idempotencia propia por evento, distinta del guardado final, y pruebas de respuesta perdida, reintento, dos correcciones, confirmación antes/después del bloqueo, revocación y rollback. No usar eventos inventados ni mantener transacciones abiertas durante HTTP; no alcanza con invalidar en el catch. Mantener el RPC de confirmación existente y su semántica de reintento consumido. Implementación y despliegue de esa fase pendientes; no presentar v44 como protección completa ante este orden de llegada.


### v45: invalidación previa a consulta CRM — 04/12/2026

Aplicada migración `laso_agenda_inicio_atomico` y desplegada v45 ACTIVE. La nueva acción `iniciar` invalida los códigos vigentes e incrementa revisión bajo el bloqueo transaccional existente antes de consultar cliente/domicilio. `inicios` registra idempotencia por evento independiente del guardado final, con RLS y acceso SELECT/INSERT sólo para service_role. La RPC conserva SECURITY INVOKER y autorización previa. No modifica clientes, órdenes ni configuración de envío durante el despliegue.

La reproducción anterior ahora comprueba rechazo de la confirmación vieja durante la consulta pausada, sin órdenes nuevas. Se verifican rollback de invalidación, reintento idéntico sin incrementar revisión, rechazo de revisión obsoleta y respuesta perdida de inicio sin consulta externa. La caída de recuperación posterior ya no deja vigente el código viejo si la fase previa fue confirmada por la base.

541 pruebas aprobadas, cero fallos; archivos desplegados coinciden y solicitud sin firma devuelve 403. No se enviaron mensajes. Coste: una RPC/transacción adicional por propuesta completa; no se añade a cada pregunta incompleta. No se midió latencia productiva. Límite: una confirmación que obtiene el bloqueo antes de la fase previa puede completar primero; no se puede revocar una orden ya confirmada con esta fase. No acredita concurrencia PostgreSQL multiconexión ni flujo WhatsApp real. CRM visual sin cambios.

Rollback: restaurar receptor v44 desde commit d5b62a4e65aaebd8235198278a6d027b1e5e6d53 manteniendo la migración aditiva; reintroduce la ventana anterior. La definición previa de RPC está versionada en agenda-conversacional.sql. No eliminar tablas de auditoría ni reactivar códigos. Siguiente paso: ampliar verificación de concurrencia y reanudación tras errores sin repetir datos.


### Autorización de fase previa — 04/12/2026

Se agregaron cinco pruebas SQL aisladas para `iniciar`: número ajeno, evento inexistente, acceso revocado, versión incorrecta y revisión negativa. Cada caso verifica rechazo y comparación completa sin cambios de sesiones, códigos e inicios. Pasaron las 38 pruebas del archivo de integración. No se repitió la suite completa porque sólo cambian pruebas y documentación; la última ejecución completa fue de 541 pruebas antes de estos cinco casos nuevos. Supabase v45 ACTIVE y rama de PR verificadas. No hay nuevo despliegue, cambios CRM, mensajes enviados ni modificaciones de datos reales. Esto amplía cobertura de denegaciones, no acredita concurrencia PostgreSQL entre conexiones ni WhatsApp real.


### Preparación de concurrencia PostgreSQL v45 — 04/12/2026

La suite nativa ahora carga agenda-inicio-atomico.sql; antes sólo cargaba la definición previa. Se agregaron tres escenarios con dos conexiones: dos inicios sobre igual revisión, reintento simultáneo del mismo evento y rollback de inicio con otro cliente esperando. Usan pg_stat_activity para comprobar espera real de bloqueo y no asumen que un temporizador prueba concurrencia.

Validación realizada: node --check de la suite nativa y 38 pruebas SQL aisladas aprobadas. Los tres escenarios nuevos NO se ejecutaron: el entorno ya rechazó la apertura del socket Unix requerido por PostgreSQL; no se intentó eludir esa restricción. Deben ejecutarse en un entorno autorizado con PostgreSQL local mediante node --test tests/concurrencia/agenda-dialogo.test.mjs. No acceden a Supabase ni aceptan DATABASE_URL. No se declara concurrencia real validada ni se suma estos casos al total de pruebas pasadas. Supabase sigue v45; no hay despliegue ni cambio en datos reales, mensajes o CRM visual.


### v46: descarte natural del pedido pendiente — 04/12/2026

Admite frases completas como «cancelá el pedido», «Laso, cancelá el turno» y «descartá el borrador» por texto o transcripción. Se normalizan al descarte existente de la sesión y código pendiente; nunca eliminan órdenes registradas. La respuesta ahora explicita «No cancelé ni modifiqué turnos ya registrados». Las negaciones, preguntas, nombres de clientes y órdenes agregadas no se normalizan a cancelación. No se implementó cancelación de turnos registrados.

548 pruebas pasadas, cero fallos. La integración verifica código invalidado, sesión nula y misma cantidad de órdenes antes/después, incluso sin borrador. Verificada v46 ACTIVE y correspondencia de los 11 archivos desplegados; rechazo sin firma comprobado. No hay cambios SQL, Meta, destinatario, clientes, órdenes reales ni interfaz CRM. No se enviaron mensajes de prueba. No se validó transcripción Whisper real; la prueba de audio usa texto transcrito sintético. Mejora: cinco variantes naturales comprobadas sin pedir reformulación; no se midió ahorro de tiempo real. Rollback: paquete v45 del commit 9d625d48dba96aa3f8134e4dffdd18881c28f95e, manteniendo la migración de fase previa.


### Cancelación por receptor completo — 04/12/2026

Ampliada la prueba del webhook firmado: prepara un segundo borrador, rechaza cancelación de número ajeno y firma falsa sin invalidar su código ni responder, acepta «Laso, cancelá el turno» del operador autorizado y rechaza después el código descartado. Comprueba que las cuatro órdenes sintéticas previas permanecen y todas las respuestas simuladas conservan el destino fijo. Pasaron las 39 pruebas del archivo de integración; no se repitió la suite completa ni hubo despliegue. v46 ACTIVE verificada. El transporte Meta es simulado: cero mensajes reales y cero escrituras en producción. No acredita voz ni entrega WhatsApp real; se amplió cobertura del receptor sin cambios funcionales o visuales del CRM.


### v47: comando «Laso crear cliente» — 04/12/2026

Se incorpora el comando exacto solicitado y variantes acotadas con saludo, coma y «crear un cliente». Sólo inicia el alta pendiente existente; no confirma ni escribe clientes/órdenes sin código escrito. Pruebas de cinco entradas positivas, seis negativas y preparación incompleta por texto/audio transcrito. No se amplía el reconocimiento de instrucciones compuestas. No resuelve todavía la conversación libre de alta: sigue necesitando completar datos con etiquetas; el alta existente combina cliente y turno.

550 pruebas aprobadas, cero fallos. Desplegada v47 ACTIVE, archivos verificados. Sin cambios SQL, Meta, credenciales, destino, datos de negocio ni vista CRM. Cero mensajes de prueba. No se verificó Whisper o alta WhatsApp real. Rollback: paquete v46 del commit 080ed0c037f7a152209b97b70bb69969d9bd3831. Próxima prioridad: preguntas de alta de a un dato y continuidad segura, conservando confirmación exacta.


### v48: alta guiada de a un dato — 04/12/2026

«Laso crear cliente» inicia preguntas sucesivas por nombre, apellido, teléfono, calle, número, trabajo, fecha, inicio y fin. Respuestas breves sin etiquetas se aplican sólo al campo pendiente de un alta guiada vigente del mismo acceso; conserva los datos anteriores. Texto y transcripciones comparten el recorrido, pero la confirmación final exige texto escrito y código exacto. El flujo existente combina cliente y turno; no es alta de cliente independiente. Ciudad y provincia mantienen el valor previo Córdoba, visible en el resumen y corregible con etiquetas.

No toma respuestas libres si hay una sesión de agenda activa, el alta venció, fue consumida o ya no espera campos. Órdenes y preguntas reconocidas no se incorporan como dato libre. Fallos de lectura del contexto detienen el avance. Correcciones complejas requieren etiquetas; no se agregó cancelación de altas ni control CAS entre respuestas simultáneas. Debe esperarse cada pregunta antes de responder. La transacción final y sus controles de confirmación permanecen sin cambios.

552 pruebas aprobadas, cero fallos: recorrido sintético completo con nueve respuestas, preservación de campos, ausencia de confirmación automática, rechazo de confirmación por audio, vencimiento y separación de sesión de agenda, además de regresiones existentes y rollback SQL aislado. PostgreSQL aislado usa PGlite; no acredita concurrencia entre conexiones reales. Desplegada v48 ACTIVE; los 11 archivos coinciden con el paquete probado y una solicitud sin firma devuelve 403. No se enviaron mensajes ni se crearon clientes u órdenes reales de prueba. Falta validar el recorrido en uso real de WhatsApp; no se comprobó Whisper real. Sin cambios SQL, Meta, credenciales, destinatario o vista CRM.

Rollback: desplegar los 11 archivos de supabase/releases/agenda-conversacional del commit 41fcc3d439482b3fdc97fe481d3123a0451b9590, sin migraciones ni cambios de credenciales. Los pendientes conservan compatibilidad con el formato anterior; guiada/pregunta son metadatos del borrador.
