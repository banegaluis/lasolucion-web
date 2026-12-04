# Memoria: auditoría del 03/12/2026

Consulta de catálogos de Supabase, sin leer listas, historial, clientes o audios privados. Receptor whatsapp-interno v38 ACTIVE, sin importación de memoria en index.js.

## Comprobado en producción

- RLS activa en laso_listas y laso_listas_historial.
- authenticated tiene SELECT sujeto a perfil propio, rol admin, activo y estado activo. Sin escrituras concedidas a ese rol; anon no aparece en ACL.
- laso_memoria es SECURITY INVOKER con search_path vacío. EXECUTE limitado a postgres y service_role.
- service_role conserva TRUNCATE en ambas tablas. RLS no protege frente a TRUNCATE.
- La función desplegada sigue sin revalidación posterior a bloqueos, sin comprobación de cantidad de filas escritas y sin rechazo explícito inicial de acción nula.
- Huella MD5 de pg_get_functiondef: 33e4648636bffd1a1d912f5006266fdb. Huella para detectar cambios; no es una firma de seguridad.

## Validación local

41 pruebas de memoria pasadas en PGlite. Incluyen RLS, deduplicación, rollback y fallos de historial. La suite distingue snapshot desplegado de propuesta corregida: ciertos tests del snapshot reproducen fallos, por lo que «pasados» NO significa que producción esté corregida. La propuesta memoria-atomica.sql aborda las diferencias indicadas y revoca TRUNCATE.

No se aplicó la propuesta ni se intentó eludir el bloqueo anterior. No hubo mensajes, escrituras reales o cambio de permisos. Sin prueba multiconexión PostgreSQL ni integración de listas por WhatsApp.

## Siguiente paso

Integrar confirmación vinculada al contenido y completar revisión del paquete de memoria antes de solicitar su despliegue por una vía autorizada. La agenda conversacional sigue siendo la prioridad funcional. Consulta repetible de metadatos: supabase/auditorias/memoria-permisos.sql; cada sentencia devuelve un resultado separado.
