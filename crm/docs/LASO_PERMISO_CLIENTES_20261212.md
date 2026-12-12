# Permiso de listado privado de clientes — candidato

Esta propuesta incorpora `clientes.consultar` al catálogo del panel existente y prepara su admisión en `bot_accesos_permisos_check`. No modifica asignaciones, roles, RLS ni el trigger de administración. No activa el listado ni despliega el receptor.

## Validación aislada

Ejecutar desde la raíz: `node --test tests/bot-accesos.test.cjs tests/sql-aislado/listado-permiso.test.mjs`, con las dependencias de `tests/sql-aislado/package.json` instaladas. Los seis casos comprueban validación del catálogo, ausencia de concesiones implícitas, conservación de accesos, rechazo de permisos desconocidos y rollback del DDL. La regresión ampliada de agenda y alta también pasó: 59 pruebas, datos sintéticos y envíos interceptados.

## Publicación pendiente

Antes de fusionar/publicar, completar el contexto de «siguiente» y validar el flujo completo de listado. Revisar nuevamente la restricción vigente antes de aplicar `experimental/clientes/permiso.sql`; abortar si contiene permisos adicionales no contemplados. Publicar catálogo y restricción compatibles antes de pedir una habilitación manual. No ejecutar la migración por la mera apertura de este PR.

Solo después de verificar el panel publicado, el administrador podrá editar el acceso privado y marcar «Consultar listado de clientes (solo lectura)». Este documento no afirma que ese paso ya esté disponible. El receptor deberá exigir número privado, administrador activo y permiso vigente antes de responder.

## Reversión y límites

Revertir el commit retira la opción del catálogo. Para restaurar el CHECK anterior, comprobar primero que ningún acceso tenga el nuevo permiso; no revocarlo automáticamente para forzar una reversión. No hay datos de clientes que restaurar. No se verificó Safari/iPhone ni se enviaron mensajes reales. Producción permanece en v59; este PR no altera Meta, credenciales, números ni Caja.
