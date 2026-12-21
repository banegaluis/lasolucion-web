# Respaldo privado experimental — 05/12/2026

No activado ni conectado a producción. Implementación pura Web Crypto; no llamadas de red, SQL, chats ni audios. Se entrega Blob cifrado, todavía sin botón de descarga integrado. Siete pruebas Node con datos sintéticos verifican creación, descifrado, selección, rol, propietario, contraseña incorrecta, manipulación y exclusión de registros olvidados.

AES-256-GCM, IV aleatorio de 96 bits, salt aleatorio de 128 bits, PBKDF2-SHA256 de 600000 iteraciones. Contraseña mínima 12 caracteres; no almacenada. No hay recuperación de contraseña. Formato versionado y autenticado; tamaños acotados. No sustituye una auditoría criptográfica.

La selección de entrada solo admite lista/alias/preferencia vigente, elegida explícitamente y versionada. Se proyectan campos permitidos, excluyendo propiedades adicionales. El adaptador pendiente debe verificar sesión activa/admin en servidor, propietario de cada registro y permisos RLS; los checks de este módulo NO son una frontera de autorización de servidor. No pasar filas completas de tablas ni confiar en un rol suministrado por el navegador. Los textos elegidos deben revisarse para excluir credenciales, Caja, chats y audios; el módulo no clasifica semánticamente texto libre.

La restauración es exclusivamente una selección en memoria, no una restauración SQL. Exige manifiesto vigente obtenido de fuente autorizada independiente del respaldo y revisión explícita del contenido exacto. Desconocidos, olvidados y versiones anteriores quedan fuera incluso si están seleccionados. Una recuperación por pérdida total del manifiesto requiere un procedimiento aparte de revisión explícita; este prototipo la rechaza. No importar el manifiesto desde una copia antigua. Nunca sobrescribir producción automáticamente.

Retención propuesta: copia manual bajo control del administrador; conservar solo la última copia revisada y borrar copias anteriores tras verificar recuperación. Al olvidar información, eliminar también copias externas que la contengan. El borrado en Supabase no borra descargas existentes; las restricciones de restauración no eliminan el texto del archivo ni impiden su lectura con la contraseña. No conservar historial de preferencias borradas en la copia. No hay destino externo configurado, automatización ni gastos.

Pendiente: adaptador del esquema existente (no asumir campos de este formato como columnas reales), interfaz de selección/descarga, autenticación real, restauración transaccional aislada a tablas equivalentes y pruebas Safari/iPhone. No afirmar respaldo activo ni restauración completa de base de datos.

Ejecutar: node --test tests/memoria/respaldo.test.mjs

## Revisión del 18/12/2026

Se reprodujeron dos fallos con pruebas nuevas antes de corregir: una selección retirada (`elegido: false`) todavía podía proponerse para restaurar; un manifiesto con identificadores repetidos aceptaba la última fila, incluso cuando contradecía una baja previa. La selección ahora exige elección vigente, tipo y versión coincidentes; rechaza todo manifiesto con IDs repetidos o registros estructuralmente inválidos. Las siete pruebas pasaron, sin saltos. No hay escrituras ni exportación de datos reales.

El manifiesto sigue siendo responsabilidad del futuro adaptador autorizado: no debe derivarse del archivo, debe pertenecer al administrador autenticado y debe revalidarse de forma transaccional antes de cualquier restauración SQL. El control local no sustituye permisos del servidor ni prueba concurrencia. El rechazo por falta de manifiesto no debe relajarse para recuperar una copia antigua.

## Preparación de listas para revisión — 21/12/2026

`listas-revision.mjs` agrega una proyección pura del esquema de listas inspeccionado: recibe filas ya autorizadas y una selección explícita de IDs; devuelve exclusivamente id, tipo y texto JSON con nombre e items. Conserva elementos `pendiente` y `comprado`, excluye `quitado` y rechaza estados desconocidos. No copia clave, fechas, perfil, historial ni campos extra. No modifica entradas, no hace red, no consulta tablas y no importa todo por defecto. Mezclas de propietarios, IDs repetidos o ausentes, roles no administradores y selecciones malformadas fallan cerrados. Los límites se rechazan sin truncar.

Es una vista previa programática, no un exportador conectado ni una autorización de servidor. El esquema actual no tiene los campos elegido/vigente/version del formato de respaldo. Esta proyección deliberadamente no los fabrica ni convierte updated_at en versión: su resultado directo es rechazado por crearRespaldo. Falta el mecanismo autorizado de revisión/versionado vigente, además de la descarga CRM y restauración SQL aislada. No usar un contador fijo ni asignar automáticamente esos campos para conectar ambos módulos.

Pruebas: `node --test tests/memoria/listas-revision.test.mjs tests/memoria/respaldo.test.mjs`: **14 aprobadas**, cero fallos/omitidas. Cubren selección, exclusión de quitados, listas vacías, integridad del origen, roles/propietarios, límites y regresiones de cifrado/recuperación local. No se usaron listas reales; no se afirma respaldo activo. El texto libre seleccionado requiere revisión humana para excluir secretos, chats o Caja: la proyección solo excluye campos y estados, no interpreta semánticamente el texto.

Supabase saludable y receptor v64 ACTIVE verificados el 21/12, sin despliegue. Alta → turno sigue pendiente de concurrencia multiconexión y dependencias SQL; este trabajo independiente no levanta ese bloqueo.

### Integración SQL aislada — 21/12/2026

La regresión de memoria ahora recorre parser → RPC SQL → filas de listas → preparación para revisión, tanto con el snapshot de la RPC desplegada como con la propuesta. Crea dos elementos sintéticos, marca el segundo comprado y quita el primero. Comprueba que SQL e historial conservan el texto quitado, pero la proyección contiene exclusivamente el segundo elemento y no altera ninguna fila. No lee listas de producción.

`node --test tests/sql-aislado/memoria.test.mjs tests/memoria/listas-revision.test.mjs tests/memoria/respaldo.test.mjs`: **59 pruebas aprobadas**, cero fallos/omitidas. Incluye las regresiones existentes de permisos/RLS y rollback del fixture. Algunas pruebas reproducen limitaciones conocidas de la RPC desplegada; que pasen no certifica esa RPC como libre de defectos. No acredita concurrencia multiconexión, descarga CRM ni restauración SQL completa. Sigue sin existir adaptador de autorización/versionado de servidor; no se habilitó el respaldo.

Verificación independiente de metadatos: Supabase ACTIVE_HEALTHY; whatsapp-interno v64 ACTIVE, hash ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200. Este cambio experimental no se desplegó. La candidata alta → turno permanece pendiente de validación de concurrencia y de sus dependencias SQL; esta revisión no acredita funcionamiento real de WhatsApp.

## Revisión exacta — 20/12/2026

Se añadió una regresión sintética: una revisión del contenido anterior no autoriza una selección cuyo texto, versión o tipo cambió, incluso si el manifiesto actual coincide con ese nuevo contenido. Se comprobó también que seleccionar no modifica las entradas. `node --test tests/memoria/respaldo.test.mjs`: ocho pruebas aprobadas, cero fallos u omisiones. Solo pruebas y documentación; no cambia la implementación ni activa el respaldo. No se repitió la suite completa de la candidata de altas.
