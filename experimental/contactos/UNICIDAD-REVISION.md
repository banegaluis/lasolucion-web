# Protección compartida de teléfonos — propuesta aislada, 13/12/2026

No desplegada ni incluida en las migraciones automáticas. Producción se verificó en v63 ACTIVE durante esta revisión. El alta simplificada continúa como candidata en feat/contacto-sin-domicilio-20261212.

La consulta previa de duplicados de Laso no impide que el CRM cree el mismo teléfono entre la consulta y el INSERT. Se preparó un registro privado con clave única sobre el teléfono argentino normalizado, compartido por principal y alternativo, actualizado mediante trigger transaccional. No modifica los valores originales ni fusiona clientes. Incluye clientes inactivos para evitar reutilización inadvertida.

La migración bloquea escrituras durante la carga inicial y aborta íntegramente ante conflictos históricos. El trigger devuelve un error genérico sin exponer el teléfono ni la identidad del otro cliente. Su función SECURITY DEFINER tiene search_path vacío, nombres calificados, ejecución revocada a roles de aplicación y alcance limitado al registro privado. Requiere revisión del propietario y permisos reales antes de activación. El registro tiene RLS y carece de acceso directo para anon, authenticated y service_role.

## Decisión pendiente antes de desplegar

La unicidad global cambia el comportamiento actual del CRM que permite crear otro cliente de todos modos. Puede impedir teléfonos legítimamente compartidos. Esta propuesta no debe activarse sin resolver ese comportamiento y revisar su alcance. No se inspeccionaron teléfonos reales ni se corrigieron conflictos históricos. Los teléfonos extranjeros o no reconocidos por laso_telefono_contacto quedan fuera de esta protección: no se inventa una normalización.

También siguen pendientes la lectura mínima de telefono_alternativo para el candidato, la integración completa bajo RLS y la prueba PostgreSQL de concurrencia entre CRM y Laso. El entorno anterior rechazó la creación del socket local con Operation not permitted; no se eludió esa restricción. PGlite no demuestra concurrencia entre conexiones.

## Evidencia reproducible

node --test tests/sql-aislado/contactos-unicos-propuesta.test.mjs

Resultado: seis casos y su prueba contenedora, 7 aprobadas, 0 fallidas. Casos: conflicto histórico aborta sin cambios; equivalencia principal/alternativo y cliente inactivo; actualización conflictiva revierte; rollback y eliminación liberan reservas; rol de CRM inserta sin acceso al registro; reversión conserva exactamente las filas y reinstalación restaura la protección. Todos los datos son sintéticos en PGlite. Las políticas de producción no están reproducidas íntegramente en esta fixture.

Reversión: telefonos-unicos-reversion.sql elimina trigger, función y registro privado en una transacción con bloqueo de clientes, sin CASCADE ni eliminación de clientes. Si aparecen dependencias nuevas, debe abortar y revisarse. La reinstalación vuelve a comprobar conflictos; después de revertir podrían haberse creado duplicados legítimos. No ejecutar ninguno de estos archivos en producción automáticamente.

La regresión previa del candidato fue de 127 pruebas aprobadas; no se volvió a ejecutar en esta revisión porque el cambio está aislado y no modifica código del receptor ni CRM. No hay prueba nueva de WhatsApp real ni Safari/iPhone, ni mensajes enviados, ni cambios en Caja, Meta o credenciales.

## Integración del rechazo en la confirmación

La candidata laso_confirmar_cliente ahora captura exclusivamente el SQLSTATE 23505 con restricción laso_contacto_telefono_unico y esquema laso_contactos_unicos en el INSERT del cliente. Devuelve cliente_existente sin revelar identidad, sin consumir la confirmación y sin crear dirección ni orden. Otros errores únicos se propagan; incluso una restricción del mismo nombre en otro esquema conserva su error. El trigger experimental proporciona ambos identificadores.

Se agregó contacto-conflicto-insert.test.mjs con una política RLS sintética que oculta el cliente previo a la consulta inicial y permite alcanzar el conflicto real del INSERT. No simula dos transacciones concurrentes ni representa la política RLS de producción. Comprueba rechazo repetido sin consumo, propagación de errores ajenos, separación por esquema y alta idempotente cuando no hay conflicto.

Regresión ejecutada tras este ajuste el 13/12/2026: 139 aprobadas, 0 fallidas, 0 omitidas, incluyendo receptor de listados, alta natural, UI de clientes con servicios simulados, confirmación SQL, agenda y domicilio atómico. Sustituye la evidencia anterior de 127 para esta candidata. No se desplegó; producción continúa v63 ACTIVE, verificada nuevamente por metadatos. Permanecen las condiciones de activación y límites descritos arriba.
