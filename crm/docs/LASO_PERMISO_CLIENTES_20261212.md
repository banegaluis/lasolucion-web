# Listado privado de clientes — 12/12/2026

El receptor v60 incorpora «Laso, listame los clientes» y «Listado de clientes», por texto o transcripción. Cada respuesta contiene hasta diez filas, N° y nombre, y ofrece el comando exacto de página siguiente. Se publica la alternativa autorizada «listado de clientes página 2»; «siguiente» aislado no dispone de contexto durable y solicita página explícita. No se guarda historial de navegación ni se agregan escrituras de negocio.

## Autorización

Número privado autorizado, perfil administrador activo y permiso específico `clientes.consultar`, comprobado en SQL y nuevamente antes de devolver datos. Sin concesión automática. La migración de la restricción y la RPC se aplicaron por Supabase; cero accesos con el nuevo permiso al verificar. RPC STABLE SECURITY INVOKER, search_path vacío; anon/authenticated sin EXECUTE. La consulta sin permiso fue rechazada en producción.

Tras verificar la publicación del panel, el administrador puede ir a Configuración → Números autorizados → Editar permisos en su acceso privado → Consultar listado de clientes (solo lectura) → Revisar cambios → Confirmar y guardar. No habilitar otros números ni roles para probar.

## Validación

69 pruebas aisladas aprobadas: panel, catálogo, DDL/rollback, listado SQL, receptor firmado texto/audio simulado, revocación, privacidad, alta de clientes, agenda y deudores. El controlador del panel usa DOM mínimo y servicio interceptado: no sustituye una prueba visual Safari/iPhone. PGlite no prueba contención multiconexión; el entorno impide sockets PostgreSQL.

Receptor v60 ACTIVE, 16 archivos recuperados coinciden con el candidato, hash 24f94df0cb3a5f165bbacc691e80c39a840c23f2535a8d27a33595829bf2845e. POST vacío sin firma devolvió 403. No se enviaron mensajes. Pendiente uso real de WhatsApp tras habilitación manual.

El orden por nombre COLLATE C e ID es determinista; OFFSET puede desplazar filas si cambia el catálogo entre consultas. Homónimos permanecen como filas independientes y nunca se resuelven por nombre para escrituras. No se muestran teléfonos, domicilios ni saldos.

## Reversión

Restaurar los 15 archivos de v59 (commit local d276db0, hash de despliegue ba0e269222a4b878b40d0742660587a043d65997830f746dc9ca111499dce4fb), retirar la opción del catálogo y eliminar la nueva RPC. Solo restaurar el CHECK anterior si no existen asignaciones del permiso nuevo; no revocarlas automáticamente. No hay datos de clientes que restaurar. La migración aborta si la restricción auditada cambió y limita la espera de bloqueo a 2 segundos.
