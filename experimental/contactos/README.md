# Alta diaria simple y contacto individual — candidata no activada

12/12/2026. Issue #15. Producción verificada v62, SHA256 5fce14b4d4dbdd52cdf0ca39670219dd0a5c913a3ee6efa69ef4317e93f028a5. No se desplegó la candidata anterior de nombre inicial ni esta ampliación.

## Avance comprobado

`supabase/releases/consulta-carpeta/contactos-alta.mjs` es el módulo puro canónico; `alta-contacto.mjs` lo reexporta: reconoce «Laso, cargame un cliente nuevo» y «Laso, cargame a Rita Prueba, teléfono 351 000 0123». Convierte una tarjeta individual al mínimo nombre/números, descarta direcciones/emails y exige selección explícita si hay varios teléfonos. No hace red ni escribe. Una selección produce un borrador marcado domicilio_pendiente; nunca una confirmación. Formatos argentinos explícitos de 10 dígitos, 0 + 10, 54 + 10 y 549 + 10 se comparan sin adivinar código de área. Formatos con 15 ambiguo o extranjeros quedan para aclaración.

`confirmar-cliente-sin-domicilio.sql` es propuesta aislada, NO migración aplicada. Conserva RPC invoker con search_path vacío, número autorizado, autorización vigente, código escrito exacto, bloqueo transaccional, deduplicación y reintentos. Solo omite dirección si existe flag explícito y no hay campos de domicilio parcialmente informados. Revisa también teléfono alternativo de clientes activos o inactivos; no modifica ni fusiona existentes. La ruta anterior sigue exigiendo dirección y conserva rollback ante fallo.

15 pruebas pasadas con PGlite 0.6.0: 6 del parser/selección y 8 subpruebas SQL más su contenedor. Incluyen corrección con invalidación del código anterior, no escritura de cliente previa, cero órdenes, audio no confirma, cancelación, revocación, duplicados, rollback y permisos de ejecución anon/authenticated. No son pruebas de concurrencia con varias conexiones ni una conversación real.

Reproducción desde la raíz: instalar las dependencias fijadas en tests/sql-aislado/package.json y ejecutar `node --test tests/contactos-alta-simple.test.mjs tests/sql-aislado/contacto-sin-domicilio.test.mjs`.

## Auditoría del despliegue real

La tabla clientes permite apellido nulo; teléfono principal obligatorio y alternativo opcional. No hay índice único por teléfono: el índice normalizado no es UNIQUE. La RPC desplegada exige domicilio y solo compara teléfono principal; esta candidata no altera producción. La agenda actual resuelve direcciones ya existentes. El core desplegado v62 solo admite texto/audio; el core candidato ya procesa tarjetas individuales. Las pruebas no usaron datos privados y no se enviaron mensajes.

## Trabajo necesario antes de publicar

- Integración de texto y tarjeta individual implementada en el receptor candidato y probada con HMAC. Aún no desplegada. Solo se persiste un marcador en la bandeja; el borrador conserva nombre/números necesarios, no la tarjeta cruda, emails ni domicilios de la tarjeta.
- Sesión persistente de selección/corrección vinculada al acceso y versión, código renovado, aislamiento y reintentos; confirmación solo escrita.
- Completar dirección pendiente al agendar, con resumen/confirmación y transacción, antes de generar orden. No inventar domicilio ni dejar el usuario atrapado en resolución de direcciones existentes.
- Cubrir concurrencia entre escrituras del bot y CRM: el bloqueo asesor actual solo coordina participantes del mismo protocolo; no basta para impedir duplicados creados por otra ruta. No crear un índice único sobre datos existentes sin inspección segura de alcance y estrategia de compatibilidad.
- Probar roles/RLS reales en instancia aislada y receptor completo con mocks, incluyendo varias conversaciones y errores de transporte. Mantener reversión de la RPC y release v62; no restaurar datos reales.

Lote .vcf separado y pendiente. No se importa toda la agenda. Safari/iPhone, Android y uso real de WhatsApp pendientes. No se requiere intervención de Luis en esta etapa. No hay cambios en Meta, credenciales, números ni Caja.


## Integración del receptor — avance posterior

89 pruebas pasadas con `LASO_CONTACTO_CANDIDATO=1 LASO_TEST_RELEASE=consulta-carpeta`. El mismo handler HTTP de WhatsApp recibe cargas firmadas ficticias, consulta PostgreSQL aislado y tiene toda la red interceptada. Se probaron alta guiada, texto completo y tarjeta con dos números, selección válida/inválida, corrección de teléfono, código anterior inválido, audio sin capacidad de confirmar, deduplicación de tarjeta/evento, cero clientes antes de confirmar y cero órdenes después. Tarjeta reenviada, remitente ajeno y firma incorrecta no avanzan. Regresiones: agenda, altas anteriores, listado con permiso, deudores, consultas de carpeta/revocación y audio reenviado.

La selección usa el borrador pendiente filtrado por acceso, perfil y versión. Se mantiene la confirmación escrita de la RPC candidata. Falta cerrar concurrencia de borradores y del alta entre CRM/bot, y el domicilio al agendar. No está habilitado en producción. El reintento del mismo evento está probado; esto no demuestra dos conexiones concurrentes.

Para repetir solo el recorrido integrado y parser: `LASO_CONTACTO_CANDIDATO=1 LASO_TEST_RELEASE=consulta-carpeta node --test tests/sql-aislado/cliente-exacto.test.mjs tests/contactos-alta-simple.test.mjs` (19 pruebas). La variable selecciona la RPC candidata únicamente dentro de PGlite. Nunca la ejecuta contra Supabase.

Se quitó de la regresión de carpeta una dependencia de un directorio externo al repositorio: compara contra crm/js/services/carpetaClienteService.js, copia exacta verificada de main (blob c96a0671d9ff0680f4ce5811800ab59d5108eca7). La prueba de audios reenviados apunta ahora al core candidato actual.

## Dirección pendiente al agendar — transacción candidata

Se decidió incluir la nueva dirección en el mismo resumen y confirmación escrita del turno, evitando una confirmación extra de domicilio. `domicilio-turno.mjs` acepta calle/número, ciudad y provincia explícitas; no infiere localidad ni usa la dirección de la tarjeta. Las entradas incompletas necesitan aclaración.

`turno-domicilio-atomico.sql` define una propuesta privada y una RPC invoker de confirmación: número autorizado, permiso de agenda, autorización reevaluada después del bloqueo, evento escrito exacto, vigencia, identidad por UUID y nombre vigente, cliente activo, ausencia de otro domicilio activo, horario futuro y solapamientos. Inserta dirección y orden en una única transacción y conserva IDs para reintentos idempotentes. No hay escrituras de negocio al preparar. Los roles anon/authenticated no acceden a propuestas ni ejecutan la RPC. Ninguna de estas definiciones se aplicó en producción.

10 pruebas nuevas pasadas en PGlite: parser explícito, confirmación/idempotencia, fallo de orden con rollback de domicilio, solapamiento sin dirección, audio/código/revocación/cancelación/cambio de identidad, domicilio agregado por otra ruta, localidad faltante, rollback explícito y acceso por rol. Ejecutar `node --test tests/sql-aislado/turno-domicilio-atomico.test.mjs`.

Pendiente antes de activar: conectar propuesta/revisión/invalidez de código al diálogo existente y repetir el recorrido HTTP completo de alta sin domicilio → turno con domicilio nuevo. La tabla privada candidata aún no participa en el control de revisiones de agenda; por eso no se debe publicar esta RPC suelta. El bloqueo asesor coordina solo participantes de Laso, no todas las escrituras del CRM. Falta resolver y probar concurrencia entre ambos; las pruebas seriales de PGlite no la demuestran. Tampoco se simuló una prueba real de WhatsApp. Producción permanece v62.

Rollback de esta propuesta, una vez integrada y evaluada para migración: volver al receptor previo, dejar de emitir propuestas nuevas y conservar propuestas/IDs consumidos hasta vencer reintentos; no borrar direcciones u órdenes reales. La eliminación de la función/tabla privada solo puede evaluarse tras verificar que no existan propuestas pendientes ni referencias necesarias. Actualmente no hay migración que revertir en producción.

## Avance aislado del 13/12/2026

La preparación de domicilio y turno se vincula a la revisión vigente de la sesión. Corrección, cancelación o inicio de otra agenda invalidan el código anterior. Confirmación y reintento verifican autorización, vigencia y consumo de sesión. La preparación es atómica con el avance de revisión y la confirmación guarda dirección y orden juntas. Un fallo de la orden revierte la dirección.

El receptor firmado se probó con alta guiada, texto con nombre/teléfono y tarjeta individual; después pide domicilio, conserva duración al corregir hora, rechaza código anterior y confirmación por audio, y no duplica tras reintento. 81 pruebas pasadas en la ejecución conjunta de cliente-exacto, agenda-dialogo, turno-domicilio-atomico, domicilio-sesion, clientes-listado-webhook, clientes-listado-sin-ruta-antigua, deudores-webhook y clientes-alta-natural. Variables LASO_CONTACTO_CANDIDATO=1 y LASO_TEST_RELEASE=consulta-carpeta. Todos los datos fueron sintéticos aislados.

NO ACTIVADO: faltan concurrencia real PostgreSQL entre CRM y bot, revisión final de esquema/permisos de la migración y prueba de ficha CRM sin domicilio. PGlite no acredita concurrencia real. Tampoco se verificó Safari/iPhone ni uso real de WhatsApp. El lote VCF sigue pendiente. Los nuevos RPC deben desplegarse coordinados con el receptor, nunca el receptor candidato solo.

Se encontró y publicó por separado en v63 el fallo del saludo que descartaba pedidos completos de agenda; esta rama conserva esa corrección sin activar todavía contactos ni domicilio opcional.

## Auditoría de teléfonos del 13/12/2026

Producción sigue en v63 ACTIVE (SHA256 ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200). Metadatos de índices confirmaron que clientes_telefono_normalizado_idx no es UNIQUE. No se consultaron registros personales ni se cambió el esquema. El bloqueo de Laso no cubre escrituras simultáneas del CRM; la activación sigue pendiente de resolver y probar esa coordinación.

Se reemplazó en la SQL candidata la comparación por últimos diez dígitos por las mismas reglas conservadoras del parser de contactos: número nacional completo, prefijos 0, 54 y 549, sin inferir áreas ni descartar extensiones. Se rechazan entradas no reconocidas antes de insertar. Principal y alternativo siguen participando, incluso en clientes inactivos. La función auxiliar es invoker, sin acceso a tablas y ejecutable solo por service_role. No se aplicó en producción.

31 pruebas pasadas: contacto-sin-domicilio, cliente-exacto y contactos-alta-simple con LASO_CONTACTO_CANDIDATO=1 y LASO_TEST_RELEASE=consulta-carpeta. Incluyen 161 valores comparados entre SQL y JavaScript, número extranjero con sufijo coincidente, formatos ambiguos rechazados sin escritura, confirmación exacta, rollback y receptor firmado con datos sintéticos. Esto no acredita concurrencia PostgreSQL ni uso real de WhatsApp.

## Vigencia y prefijos internacionales, 13/12/2026

La candidata rechaza confirmaciones recibidas hace más de 30 minutos, con fecha futura superior al margen de 60 segundos, nula o infinita. La antigüedad del borrador, el código exacto y la autorización siguen verificándose por separado. Los teléfonos con signo + requieren formato internacional argentino reconocido; no se interpreta un prefijo extranjero como número nacional por tener diez dígitos. SQL y JavaScript aplican la misma regla y las tarjetas ambiguas piden aclaración.

33 pruebas aisladas pasadas en contacto-sin-domicilio, cliente-exacto y contactos-alta-simple, incluidos 164 casos de paridad SQL/JavaScript. Sin escrituras ni mensajes de prueba en producción. Verificación remota: whatsapp-interno sigue v63 ACTIVE, SHA256 ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200. Rama remota de partida comprobada: 8155622fa3240eebefd42720479d33c6050b728c. Sin despliegue de la candidata; concurrencia CRM/bot y migraciones finales siguen pendientes.

## Revalidación después del bloqueo — 13/12/2026

La confirmación candidata vuelve a consultar autorización después del advisory lock y exige el mismo acceso, perfil y versión. Un cambio entre ambas evaluaciones devuelve denegado antes de escribir. Pasaron 34 pruebas aisladas (contacto-sin-domicilio, cliente-exacto y contactos-alta-simple); la nueva prueba simula que la segunda autorización ya no está vigente. No demuestra intercalado multiconexión.

Metadatos de permisos consultados en Supabase: service_role tiene SELECT pero NO UPDATE de bot_accesos; tiene SELECT y UPDATE de perfiles. No se cambió ningún privilegio. FOR SHARE sobre bot_accesos requeriría un privilegio que hoy no está disponible; se descartó incorporarlo al alta. La revalidación reduce la ventana pero NO protege contra una revocación posterior a la segunda lectura. Esa garantía transaccional sigue pendiente; no usar SECURITY DEFINER amplio ni otorgar actualización general de accesos para resolverla.

Revisar también antes de activar preparar-domicilio-sesion.sql y turno-domicilio-atomico.sql: sus bloqueos FOR SHARE deben validarse bajo los privilegios efectivos de service_role, no como propietario del fixture. Las pruebas existentes con propietario no acreditan esta compatibilidad. La candidata permanece NO desplegable por este punto y la prevención compartida de duplicados CRM/bot.

Producción verificada: v63 ACTIVE. Sin migraciones, cambios de permisos ni datos reales.

## Corrección de auditoría por privilegios de columna — 13/12/2026

La conclusión anterior sobre imposibilidad de FOR SHARE por falta de UPDATE de tabla era incompleta y queda corregida: producción tiene UPDATE(updated_at) sobre bot_accesos y clientes. has_table_privilege(UPDATE)=false no significa ausencia de permisos de actualización por columna. La nueva prueba bajo SET ROLE service_role confirma que ese permiso limitado permite preparar la propuesta con bloqueos, mientras UPDATE de activo y permisos devuelve 42501. No se otorgó ningún permiso en producción.

11 pruebas de domicilio-sesion pasadas. Incluyen control negativo sin UPDATE en ninguna columna (rechazo sin escritura), control con UPDATE(updated_at) y denegación de cambios de autorización. Los permisos de lectura del fixture son más amplios que producción: prueba focalizada en bloqueo de filas, NO certificación completa de privilegios ni RLS de todo el flujo. Las restantes pruebas de confirmación aún se ejecutan como propietario.

La consulta de privilegios por columna también mostró que service_role no tiene SELECT de clientes.telefono_alternativo. La candidata de deduplicación consulta esa columna, por lo que necesita resolver ese acceso mínimo o una consulta autorizada equivalente antes de activarse. No se concede automáticamente ni se omite el chequeo de duplicados alternativos.

Próximo paso: usar el bloqueo permitido por updated_at para proteger la autorización sin ampliar privilegios, ensayando orden de bloqueos y revocación. Sigue pendiente concurrencia real CRM/bot. v63 ACTIVE comprobada; sin despliegue.

## Bloqueo de autorización incorporado en candidata — 13/12/2026

laso_confirmar_cliente toma FOR SHARE de la fila de acceso y del perfil después del bloqueo global y antes de la segunda autorización. Mantiene comparación de acceso, perfil y versión. Aprovecha UPDATE(updated_at) existente para el acceso, sin otorgar UPDATE general ni usar SECURITY DEFINER. La comprobación de permisos ya no se limita al propietario del fixture.

35 pruebas aisladas pasadas: contacto-sin-domicilio, cliente-exacto y contactos-alta-simple. Una prueba SET ROLE service_role replica los permisos por columna relevantes: sin SELECT(telefono_alternativo) el alta falla sin crear cliente; al agregar exclusivamente esa lectura EN EL FIXTURE, confirma y repite con el mismo ID, cero direcciones y cero órdenes. Modificar el número autorizado devuelve 42501. Esto demuestra el permiso mínimo pendiente; no se otorgó en producción.

No es todavía una certificación de RLS completa ni de concurrencia real: la autorización del fixture unitario es simulada. Falta ejecutar el arnés multiconexión en entorno autorizado, comprobar el orden de bloqueos entre flujos y completar prevención compartida de duplicados CRM/Laso. En una publicación futura deben probarse también los permisos del receptor completo y la migración coordinada.

Producción v63 ACTIVE consultada, sin cambios. Esta candidata sigue sin desplegar.

## Recorrido de domicilio/turno bajo service_role — 13/12/2026

La prueba domicilio-sesion ahora ejecuta preparación y confirmación con SET ROLE service_role, SELECT e INSERT por columnas en clientes/direcciones/órdenes, y UPDATE(updated_at) para bloquear clientes/accesos. No usa UPDATE general de clientes ni permite modificar permisos. Al revocar INSERT(titulo) de órdenes en el fixture, se recibe 42501: cero direcciones y órdenes, propuesta sin consumir y sesión conservada. Al restituir ese único permiso local, confirma y el reintento devuelve la misma orden. No se cambió ningún permiso real.

Validación conjunta: 127 pruebas pasadas, cero fallos/omitidas. Comando:
```sh
LASO_CONTACTO_CANDIDATO=1 LASO_TEST_RELEASE=consulta-carpeta node --test tests/sql-aislado/contacto-sin-domicilio.test.mjs tests/sql-aislado/cliente-exacto.test.mjs tests/sql-aislado/domicilio-sesion.test.mjs tests/sql-aislado/turno-domicilio-atomico.test.mjs tests/sql-aislado/agenda-dialogo.test.mjs tests/contactos-alta-simple.test.mjs tests/clientes-listado-webhook.test.mjs tests/clientes-listado-sin-ruta-antigua.test.mjs tests/deudores-webhook.test.mjs tests/clientes-alta-natural.test.mjs tests/clientes-sin-domicilio-ui.test.cjs tests/alta-cliente-recuperable.test.cjs
```

Límites: no replica todos los triggers/RLS de producción; usa el esquema aislado y un subconjunto relevante de sus permisos. No demuestra multiconexión, Safari/iPhone ni entrega real por WhatsApp. Falta resolver duplicados simultáneos CRM/Laso, ejecutar concurrencia real y revisar migración coordinada/lectura mínima del teléfono alternativo. Continúa NO desplegada. v63 ACTIVE verificada en Supabase; rama GitHub de partida 0a9e37e059c12d42a34fa27cd7c7b35abede57c4.
