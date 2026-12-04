# Confirmación exacta del cliente — 04/12/2026

v51 desplegada ACTIVE con los 11 archivos comprobados contra el paquete enviado. Alta independiente: nombre/domicilio/teléfono, sin trabajo. El resumen muestra CONFIRMAR ALTA seguido de su código. SÍ, CONFIRMO y CONFIRMAR ALTA sin código sólo recuerdan el código; no escriben. La confirmación por audio sigue rechazada.

La RPC laso_confirmar_cliente conserva firma, autorización, transacción, bloqueo e idempotencia existentes. Valida que el evento persistido sea texto con formato exacto y que su código coincida con el último borrador antes de insertar cliente/domicilio. Un borrador reemplazado con otro código impide confirmar con el anterior. No hay cambios de tablas ni datos de negocio. Se mantienen SECURITY INVOKER, search_path vacío y EXECUTE sólo para service_role; verificados tras aplicar la migración laso_cliente_confirmacion_codigo_exacto. Webhook sin firma: 403.

## Pruebas

568 pruebas locales aprobadas, cero fallos, contando regresiones históricas y snapshots. De ellas, cuatro prueban el módulo nuevo y siete corresponden al grupo SQL aislado (seis casos y contenedor): confirmación exacta, repetición sin duplicar, rechazo de respuestas genéricas/código equivocado/audio, reemplazo anterior/posterior al evento, caducidad, rollback de cliente ante fallo de domicilio y privilegios. PGlite no acredita concurrencia entre conexiones reales. La suite histórica no representa por sí sola una prueba integral del receptor v51; falta validar la entrega real de WhatsApp y el recorrido completo con esta versión. No se enviaron mensajes ni se crearon clientes de prueba en producción.

La corrección vincula el código al borrador del receptor, que genera un código nuevo en cada modificación. No incorpora control de revisión para evitar pérdida de campos ante dos respuestas de datos simultáneas. Tampoco hace inmutables las filas frente a un escritor privilegiado ajeno al receptor. Esas garantías siguen pendientes; no declarar seguridad total ni 100% operativo.

## Código y recuperación

Paquete: supabase/releases/cliente-independiente. SQL: supabase/propuestas/cliente-confirmacion-exacta.sql. Copia previa de la función SQL y receptor en supabase/snapshots/whatsapp-interno-v50; la copia SQL anterior es evidencia, no una reversión automática autorizada que rebaje la confirmación.

Si el receptor nuevo falla, restaurar el paquete v50 conservando la RPC endurecida: consultas y preparación continúan, pero las confirmaciones genéricas de v50 quedan rechazadas hasta corregir el receptor. No restaurar silenciosamente la RPC anterior porque reabre el riesgo. No se requieren modificaciones de credenciales, Meta o destinatario para recuperación. No se hicieron cambios de interfaz CRM.
