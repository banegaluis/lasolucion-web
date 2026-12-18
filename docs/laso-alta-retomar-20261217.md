# Alta independiente sin descartar el turno — candidata del 17/12/2026

Se verificó whatsapp-interno v63 ACTIVE por Supabase y la rama remota de contactos en 1b9ff321ee219d2412f0e06e94a17c12865919c8. El archivo clientes-alta.mjs desplegado contiene dos bloqueos: iniciar y confirmar un alta exige cancelar la agenda activa. Esto reproduce una condición que explica el bloqueo reportado, pero no acredita cuál fue el recorrido privado de Luis; no se leyó su mensaje ni audio.

La candidata elimina esa dependencia destructiva. Un pedido explícito de alta puede coexistir con el turno, y las respuestas libres completan el alta pendiente. La confirmación exacta escrita solo invoca la RPC de clientes; el turno no se cancela, guarda ni confirma. Si existe sesión de agenda, la respuesta propone escribir «cliente: Nombre Apellido» para retomarla. La selección sigue resolviéndose en el CRM: no se vincula por suposición ni se crea un turno automáticamente. Un «sí» ambiguo no confirma el alta cuando también hay agenda. Los permisos y la confirmación transaccional siguen en las RPC existentes/candidatas.

Pruebas: 146 aprobadas, 0 fallidas, 0 omitidas. Incluyen receptor HTTP con HMAC sintético por texto/transcripción, rechazo de audio reenviado y remitente ajeno, doble entrega de evento, código viejo, confirmación por voz rechazada, conservación de sesión, retomado mediante el motor conversacional con horario/trabajo preservados, regresiones de SQL, alta, agenda, listados y deudores. Las respuestas de red del receptor son simuladas; no se enviaron mensajes ni audios reales. La reanudación del motor pide domicilio si falta y sigue sin registrar el turno.

No desplegado: el paquete candidato completo todavía depende de revisión de permisos mínimos (telefono_alternativo), RPC de domicilio, resolución de teléfonos compartidos y prueba PostgreSQL multiconexión en un entorno autorizado con sockets Unix. La propuesta global de unicidad no se activa porque cambia el comportamiento actual del CRM. Las pruebas PGlite no prueban concurrencia real. No se pidió una nueva prueba a Luis ni se modificó producción.

Reversión del cambio de conversación: restaurar clientes-alta.mjs del commit remoto anterior. No requiere migración ni altera sesiones existentes. Esta reversión por sí sola tampoco autoriza desplegar un paquete incompleto. Falta verificar el flujo completo en WhatsApp y Safari/iPhone después de un despliegue autorizado y coordinado.

## Afirmaciones ambiguas con dos borradores

Revisión posterior del 17/12: se corrigió una regresión de la candidata. Con alta y agenda simultáneas, gestionarCliente devolvía null para «sí», «confirmo» o «CONFIRMAR ALTA» sin código; el receptor podía entregarlos al diálogo de agenda como dato libre. Ahora, mientras exista un alta pendiente, esa intención permanece en el flujo del alta: pregunta el dato faltante o pide CONFIRMAR ALTA con el código vigente. Nunca confirma automáticamente ni modifica la agenda. Sin alta pendiente se mantiene el comportamiento anterior.

Se ampliaron las aserciones del receptor firmado para texto/transcripción, antes y después de completar nombre/teléfono, verificando que ambos borradores y el contador de confirmaciones permanezcan intactos. Regresión reejecutada: 146 aprobadas, 0 fallidas, 0 omitidas. Sigue siendo una candidata sin despliegue. Supabase volvió a informar v63 ACTIVE. No hubo cambios de datos reales, credenciales o Meta, ni mensajes enviados. Continúan los bloqueos de activación documentados arriba.

## Respuestas demoradas y recuperación del proyecto

Se detectó una ventana entre las dos lecturas del alta: respuestaAltaPendiente transportaba una copia de datos que gestionarCliente podía reutilizar aunque el resumen hubiera cambiado. La candidata ahora transporta el código de la pregunta original, lo compara con el pendiente vuelto a leer y construye la respuesta desde los datos vigentes. Si cambió el código, no escribe un borrador ni confirma; solicita responder al último dato. Prueba sintética: corrección Rita → Rosa entre lecturas, respuesta tardía rechazada y respuesta vigente conserva Rosa. Esto reduce una carrera observada, pero NO reemplaza una futura escritura atómica con comparación de versión en SQL: todavía puede existir un cambio después de la última lectura.

Regresión de esta revisión: 148 aprobadas, 0 fallidas y 0 omitidas, incluyendo receptor firmado, SQL aislado y la nueva prueba de respuesta demorada. El cambio sigue en rama candidata, no desplegado.

El control de proyecto identificó INACTIVE como causa concreta de la inaccesibilidad SQL. Se solicitó reanudar el mismo proyecto mediante restore_project; Supabase devolvió success:true y luego COMING_UP. No se restauró un backup, no se cambió el plan, no se tocaron credenciales ni registros. La función seguía informando v63 ACTIVE; ese indicador por sí solo no prueba disponibilidad de la base ni uso real de WhatsApp. La recuperación debe verificarse con ACTIVE_HEALTHY y consulta SQL de solo lectura antes de afirmar que terminó.

## Recuperación comprobada — 18/12/2026, Córdoba

get_project devolvió ACTIVE_HEALTHY y execute_sql completó una consulta de solo lectura con lectura_ok=true. La reanudación solicitada previamente terminó. whatsapp-interno figura v64 ACTIVE con SHA256 ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200, idéntico al hash registrado de v63. No se desplegó código de la candidata: el cambio de número de versión observado no acredita ninguna funcionalidad nueva.

Metadatos comprobados tras recuperar la base: service_role todavía carece de SELECT sobre clientes.telefono_alternativo; no existen laso_preparar_turno_domicilio ni laso_confirmar_turno_domicilio en public. laso_confirmar_cliente sigue SECURITY INVOKER, ejecutable por service_role y no por anon/authenticated. No se otorgaron privilegios ni se instalaron funciones. No se leyeron clientes, mensajes ni audios.

Se reejecutaron las 8 pruebas focalizadas de respuesta vigente, coexistencia alta/turno y receptor HTTP firmado: 8 aprobadas, 0 fallidas. Son ensayos sintéticos locales; no prueban recepción real de WhatsApp, Safari/iPhone ni concurrencia multiconexión. La disponibilidad SQL recuperada permite continuar la auditoría, pero la candidata sigue sin estar lista para activación por los requisitos de base y concurrencia documentados. No se debe presentar v64 como el alta simplificada.

## Vigencia temporal del borrador — 18/12/2026

Se corrigió la lectura de pendientes del receptor candidato: antes una fecha futura producía una edad negativa y satisfacía el límite máximo de 30 minutos. Ahora se exige edad finita entre cero y 30 minutos. Se conserva el límite inclusivo anterior; no se renueva el plazo ni se cambia la validación SQL.

Pruebas focalizadas: 13 aprobadas, 0 fallidas. Incluyen fecha futura de un milisegundo y un día, vencimiento, fecha inválida/nula/infinita, límites válidos y ausencia de llamadas de escritura/confirmación ante un pendiente inválido. También pasaron receptor firmado, respuesta tardía, alta natural y conservación de turno. Son pruebas sintéticas; no sustituyen concurrencia real. Producción verificada v64 ACTIVE; cambio no desplegado. Siguen pendientes los requisitos de base y concurrencia indicados antes.

## Comprobación reproducible previa a publicar

Se agregó experimental/contactos/preflight-solo-lectura.sql, limitado a catálogos y privilegios. Verifica las firmas exactas de las tres RPC necesarias, SECURITY INVOKER, ejecución exclusiva respecto de anon/authenticated y lectura del teléfono alternativo por service_role. No ejecuta las RPC ni consulta registros de clientes. Una prueba PGlite aprobada verifica ausencia, sobrecarga incorrecta, permisos públicos y SECURITY DEFINER; utiliza funciones vacías solo como fixtures de metadatos.

Ejecutado en producción el 18/12: 3 controles cumplidos para la RPC existente de confirmación de cliente; los otros 7 no cumplen porque falta SELECT(telefono_alternativo) y no existen las dos RPC candidatas de domicilio. Los resultados falsos de permisos/invoker sobre una función ausente no implican que exista una función insegura. Proyecto ACTIVE_HEALTHY y función v64 ACTIVE. No se modificaron privilegios ni esquema. Este control no evalúa autorización funcional, RLS completo, idempotencia ni concurrencia, y por sí solo nunca habilita un despliegue.

## Misma alta mínima para todas las entradas — 18/12/2026

Se detectó y corrigió una divergencia en la candidata: las entradas procesadas por tipoCliente (por ejemplo «Crear cliente») arrancaban sin domicilio_pendiente, a diferencia del adaptador de contactos. Ahora toda alta nueva inicia con domicilio pendiente, conserva nombre inicial y teléfonos aportados, y los borradores anteriores mantienen sus campos. No se modifica el SQL ni se migra un borrador existente. Reversión: revertir este commit de la candidata.

22 pruebas aprobadas, cero fallidas: receptor HTTP firmado con cuatro entradas («Laso, cargame un cliente nuevo», «Crear cliente», «Laso crear cliente», «Dame de alta un cliente») por texto y transcripción sintética, corrección de teléfono que conserva nombre e invalida código anterior, confirmación escrita independiente, rechazo de audio confirmatorio, deduplicación del mismo evento, preservación del turno y regresiones de listados privados. El ensayo de coexistencia ahora usa el parser real, sin inyectar artificialmente domicilio_pendiente. Todas las llamadas externas son dobles locales; no hubo envíos reales. Esto no acredita concurrencia CRM/Laso ni uso real de WhatsApp o iPhone.

Producción observada ACTIVE_HEALTHY, whatsapp-interno v64 ACTIVE con el hash anterior. Se verificó la rama remota en ff438b601133e46848d1f407adf3aafb66862d78 antes de cambiarla. No se desplegó la candidata: continúan los requisitos de base y concurrencia documentados arriba. No se instalaron restricciones globales de teléfono compartido.

## Recuperación ante rechazo en el receptor — 18/12/2026

Se amplió el ensayo HTTP firmado para respuestas sintéticas del CRM cliente_existente, incompleto, vencido y no_autorizado. Para cada respuesta se verifica que el receptor no anuncie éxito ni proponga retomar como si se hubiera guardado, no modifique el borrador ni el turno y deduplique el mismo evento. Una corrección posterior por transcripción sintética conserva nombre/turno, cambia teléfono y código; el código viejo no llama a confirmación y el nuevo puede completar cuando la RPC devuelve registrado.

9 pruebas focalizadas aprobadas, cero fallidas. Los estados SQL se simulan: esta prueba valida la reacción del receptor, no prueba que la base detecte correctamente duplicados, permisos o concurrencia. No sustituye las pruebas SQL ni habilita publicación. No cambió código de negocio. Producción volvió a verificarse ACTIVE_HEALTHY y v64 ACTIVE con el mismo hash; no se desplegó ni se enviaron mensajes reales. Siguen pendientes los requisitos de base y concurrencia previamente documentados.

## Revalidar resumen antes de confirmar — 18/12/2026

El receptor candidato ahora vuelve a calcular el dato faltante y exige listo === true antes de llamar la RPC de confirmación. Una marca obsoleta o de tipo incorrecto ya no basta para considerar completo el borrador. No cambia la validación SQL, que sigue siendo autoridad final. Ocho variantes sintéticas (nombre, apellido, teléfono ausente/corto, dirección obligatoria incompleta y marcas listo no booleanas/falsa), tanto ante código como asentimiento, no llaman RPC ni escriben. Pasaron 10 pruebas focalizadas incluyendo receptor firmado y conservación del turno. No se desplegó; v64 ACTIVE verificada con hash sin cambios. Continúan pendientes requisitos de base, concurrencia real y WhatsApp real. Reversión: revertir el commit candidato.

## Regresión SQL tras unificar alta mínima — 18/12/2026

La ejecución amplia dio 148 pruebas aprobadas y 3 fallos reportados (dos casos texto/voz y su grupo padre): el recorrido de compatibilidad todavía esperaba domicilio obligatorio al iniciar un alta nueva. Se actualizó ese fixture para comprobar primero que el inicio pide teléfono y luego representar explícitamente un borrador anterior que requiere dirección. Se conserva la cobertura de alta nueva sin domicilio del mismo archivo y no se cambió código de negocio para satisfacer expectativas antiguas.

Reejecutado cliente-exacto.test.mjs: 13 aprobadas, cero fallidas, con receptor firmado y SQL PGlite aislado, confirmaciones separadas, correcciones, deduplicación y rollback. No se presenta como una nueva ejecución completa de 151 pruebas ni como prueba de concurrencia multiconexión. Supabase ACTIVE_HEALTHY y rama remota 4ec9c9a verificados. No hubo despliegue ni uso de datos reales.

## Cancelación independiente — 18/12/2026

Se extendió el ensayo del receptor firmado con Cancelar alta por texto y transcripción sintética: invalida el código previo, conserva fecha/horario/trabajo del turno y una segunda cancelación no reescribe el pendiente. Reiniciar explícitamente Crear cliente no recupera nombre/teléfono cancelados ni permite confirmar con el código viejo. Diez pruebas focalizadas pasaron; las llamadas de red están sustituidas localmente. No se cambió código de negocio ni se verificó concurrencia con esta prueba. Producción v64 ACTIVE conserva su hash; no hubo despliegue ni mensajes reales. Continúan pendientes los requisitos de base y concurrencia documentados.

## Resultado consolidado y condiciones de publicación — 18/12/2026

La ejecución conjunta posterior a las correcciones finalizó con 151 pruebas aprobadas, cero fallidas y cero omitidas (salida del ejecutor observada en esta conversación). Incluyó receptor firmado, SQL PGlite, confirmación exacta, contacto sin domicilio, convivencia con turno, rollback de domicilio/orden, unicidad experimental, recuperación CRM, listados y preflight. El log temporal ya no está disponible; no se presenta como artefacto persistido. La evidencia no incluye concurrencia PostgreSQL multiconexión ni iPhone/WhatsApp real.

La consulta de catálogos de producción volvió a confirmar: falta SELECT de service_role en clientes.telefono_alternativo y faltan ambas RPC de domicilio. La RPC existente laso_confirmar_cliente es invoker y no ejecutable por anon/authenticated. No se aplicaron DDL ni permisos.

Para habilitar la candidata siguen siendo necesarios, en este orden:
1. Resolver la política de teléfono compartido sin imponer la propuesta global experimental al CRM por sorpresa.
2. Ejecutar el arnés tests/concurrencia/contactos.test.mjs en un entorno autorizado con sockets Unix, con doble confirmación, competencia CRM/Laso y revocación. No cambiar sus aserciones ni usar producción como sustituto.
3. Revisar el paquete SQL compatible con esa decisión, sus privilegios mínimos y reversión; instalar únicamente por la vía normal autorizada y comprobar el preflight.
4. Publicar el receptor correspondiente, verificar versión/hash y luego distinguir verificación técnica de prueba real privada.

Las 151 pruebas no autorizan saltar estas condiciones. No hace falta volver a pedir el permiso de Caja ni tocar Meta, número comercial o credenciales. Este resultado corresponde a la candidata de la rama feat/contacto-sin-domicilio-20261212 en 0dfaa5549f5a818fc16224b0c6d062867daf3e33, no al código activo de producción.

## Auditoría complementaria de RLS — 18/12/2026

Consulta exclusiva de catálogos de producción: bot_borradores, laso_altas_pendientes, laso_listas y laso_listas_historial tienen RLS habilitado, no forzado. anon no tiene SELECT ni INSERT de tabla en ninguna. authenticated no tiene INSERT en ellas; tampoco SELECT en altas pendientes. En listas/historial la política SELECT exige perfil_id=auth.uid() y perfil administrador activo con estado activo. bot_borradores limita SELECT por is_admin(). No se leyeron registros ni se alteraron permisos. RLS no forzado no constituye por sí solo un hallazgo: propietarios y roles con BYPASSRLS requieren análisis separado.

Se ejecutó memoria.test.mjs: 43 pruebas aprobadas, cero fallidas/omitidas, sobre snapshots y propuesta en PGlite con datos sintéticos, incluyendo deduplicación, rollback, aislamiento de propietario/rol y bloqueo de escritura. No acredita que la propuesta esté instalada ni activa, ni sustituye concurrencia real. No se activó memoria, exportó historial o desplegó código. La prioridad alta→turno y sus bloqueos de publicación permanecen.

## Evidencia mínima de recepción — 18/12/2026

Tras verificar columnas por catálogo, se consultaron únicamente count filtrado por fecha y max(timestamp) en bot_borradores y laso_altas_pendientes. No se seleccionaron texto, datos JSON, teléfonos, identidades, códigos ni medios. Resultado: 3 eventos de recepción desde el 13/12 00:00 Córdoba; último registro 13/12 14:46:27 Córdoba. Cero borradores de alta desde esa fecha; último borrador 10/12 16:27:37 Córdoba.

Esto acredita registros conservados en esas tablas, no entrega de respuestas, un alta exitosa ni salud integral de WhatsApp. La ausencia de registros posteriores no permite distinguir falta de uso, retención/limpieza o fallo de recepción sin evidencia adicional. No se solicitaron reenvíos de audios ni se enviaron pruebas. La función sigue v64 ACTIVE con hash ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200. No se alteró producción ni se reejecutó la regresión sin cambios de código. La candidata permanece sin activar.
