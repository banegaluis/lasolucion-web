# Permiso de listado privado de clientes — candidato

Esta propuesta incorpora `clientes.consultar` al catálogo del panel existente y prepara su admisión en `bot_accesos_permisos_check`. No modifica asignaciones, roles, RLS ni el trigger de administración. No activa el listado ni despliega el receptor.

## Validación aislada

Ejecutar desde la raíz: `node --test tests/bot-accesos.test.cjs tests/sql-aislado/listado-permiso.test.mjs`, con las dependencias de `tests/sql-aislado/package.json` instaladas. Los seis casos comprueban validación del catálogo, ausencia de concesiones implícitas, conservación de accesos, rechazo de permisos desconocidos y rollback del DDL. La regresión ampliada de agenda y alta también pasó: 59 pruebas, datos sintéticos y envíos interceptados.

## Publicación pendiente

Antes de fusionar/publicar, completar el contexto de «siguiente» y validar el flujo completo de listado. Revisar nuevamente la restricción vigente antes de aplicar `experimental/clientes/permiso.sql`; abortar si contiene permisos adicionales no contemplados. Publicar catálogo y restricción compatibles antes de pedir una habilitación manual. No ejecutar la migración por la mera apertura de este PR.

Solo después de verificar el panel publicado, el administrador podrá editar el acceso privado y marcar «Consultar listado de clientes (solo lectura)». Este documento no afirma que ese paso ya esté disponible. El receptor deberá exigir número privado, administrador activo y permiso vigente antes de responder.

## Reversión y límites

Revertir el commit retira la opción del catálogo. Para restaurar el CHECK anterior, comprobar primero que ningún acceso tenga el nuevo permiso; no revocarlo automáticamente para forzar una reversión. No hay datos de clientes que restaurar. No se verificó Safari/iPhone ni se enviaron mensajes reales. Producción permanece en v59; este PR no altera Meta, credenciales, números ni Caja.

## Endurecimiento de la migración

La propuesta bloquea la tabla antes de verificar la definición exacta de la restricción validada. Si fue modificada, eliminada o está sin validar, aborta sin reemplazarla. Limita la espera de bloqueo a dos segundos y cada sentencia a diez segundos. Repetir una migración ya aplicada también exige revisión: no elimina permisos para adaptarse al catálogo anterior.

Siete pruebas específicas aprobadas: catálogo y SQL aislado, con cuatro variantes de deriva del esquema, conservación de filas y rollback. No se verificó contención real entre conexiones; PGlite prueba la precondición y la atomicidad, no la espera bajo carga. No aplicada en producción.

## Prueba del panel — 12/12/2026

Nueve pruebas aprobadas al combinar el catálogo con cuatro recorridos del controlador real `botAccesos.js`: opción inicialmente desmarcada, revisión previa y guardado único con versión; volver a editar descarta el resumen; errores simulados de revocación/conflicto no anuncian éxito; carga denegada mantiene el panel oculto. El servicio se intercepta y el DOM es mínimo: no verifica renderizado ni RLS real. No se enviaron datos reales. Comando: `node --test tests/bot-accesos-panel.test.cjs tests/bot-accesos.test.cjs`. Safari/iPhone y activación siguen pendientes.
