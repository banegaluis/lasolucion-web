# Confirmación exacta del cliente — 04/12/2026

v51 desplegada ACTIVE con los 11 archivos comprobados contra el paquete enviado. Alta independiente: nombre/domicilio/teléfono, sin trabajo. El resumen muestra CONFIRMAR ALTA seguido de su código. SÍ, CONFIRMO y CONFIRMAR ALTA sin código sólo recuerdan el código; no escriben. La confirmación por audio sigue rechazada.

La RPC laso_confirmar_cliente conserva firma, autorización, transacción, bloqueo e idempotencia existentes. Valida que el evento persistido sea texto con formato exacto y que su código coincida con el último borrador antes de insertar cliente/domicilio. Un borrador reemplazado con otro código impide confirmar con el anterior. No hay cambios de tablas ni datos de negocio. Se mantienen SECURITY INVOKER, search_path vacío y EXECUTE sólo para service_role; verificados tras aplicar la migración laso_cliente_confirmacion_codigo_exacto. Webhook sin firma: 403.

## Pruebas

568 pruebas locales aprobadas, cero fallos, contando regresiones históricas y snapshots. De ellas, cuatro prueban el módulo nuevo y siete corresponden al grupo SQL aislado (seis casos y contenedor): confirmación exacta, repetición sin duplicar, rechazo de respuestas genéricas/código equivocado/audio, reemplazo anterior/posterior al evento, caducidad, rollback de cliente ante fallo de domicilio y privilegios. PGlite no acredita concurrencia entre conexiones reales. La suite histórica no representa por sí sola una prueba integral del receptor v51; falta validar la entrega real de WhatsApp y el recorrido completo con esta versión. No se enviaron mensajes ni se crearon clientes de prueba en producción.

La corrección vincula el código al borrador del receptor, que genera un código nuevo en cada modificación. No incorpora control de revisión para evitar pérdida de campos ante dos respuestas de datos simultáneas. Tampoco hace inmutables las filas frente a un escritor privilegiado ajeno al receptor. Esas garantías siguen pendientes; no declarar seguridad total ni 100% operativo.

## Código y recuperación

Paquete: supabase/releases/cliente-independiente. SQL: supabase/propuestas/cliente-confirmacion-exacta.sql. Copia previa de la función SQL y receptor en supabase/snapshots/whatsapp-interno-v50; la copia SQL anterior es evidencia, no una reversión automática autorizada que rebaje la confirmación.

Si el receptor nuevo falla, restaurar el paquete v50 conservando la RPC endurecida: consultas y preparación continúan, pero las confirmaciones genéricas de v50 quedan rechazadas hasta corregir el receptor. No restaurar silenciosamente la RPC anterior porque reabre el riesgo. No se requieren modificaciones de credenciales, Meta o destinatario para recuperación. No se hicieron cambios de interfaz CRM.


## Ampliación de regresiones — 04/12/2026

Se volvió a verificar v51 ACTIVE y la definición desplegada de laso_confirmar_cliente. Se agregaron cuatro casos SQL aislados: cancelación estándar (cancelado=true/listo=false) sin registros, evento con acceso/perfil/versión/número ajenos, autorización revocada o número distinto y teléfono duplicado con prefijo internacional. El grupo ampliado pasó 11 pruebas (10 casos y contenedor), sin fallos. No se repitió la suite completa: el resultado anterior de 568 pertenece al despliegue previo. No hubo cambios de lógica, migraciones ni despliegue, datos reales o mensajes. El doble local de bot_autorizar comprueba el consumo del contrato, no sustituye una auditoría de esa función real. Concurrencia multiconexión y entrega WhatsApp siguen pendientes.


## v52: dirección libre y prueba integral aislada — 04/12/2026

Corregido el caso «Calle Prueba 123, Córdoba»: antes se interpretaba como edición del campo calle y no completaba el número. Ahora, sólo cuando se espera dirección y la respuesta contiene calle/número sin etiquetas o separadores de campos, se interpreta como domicilio completo. Conserva correcciones explícitas con dos puntos y evita activar este comportamiento sin contexto.

574 pruebas locales aprobadas, cero fallos. Nueva integración con receptor real, HMAC, persistencia de eventos/borradores y RPC de confirmación en PGlite: preguntas sucesivas, corrección de teléfono, código anterior rechazado, SÍ sin escritura, código vigente crea un cliente y domicilio sin orden, evento duplicado no repite respuesta ni alta, firma falsa y número ajeno no escriben ni reciben respuesta. Destino fijo comprobado en cada envío simulado. La prueba fallaba antes del cambio y pasa después.

Desplegada v52 ACTIVE; los 11 archivos coinciden con el paquete probado y POST sin firma devuelve 403. Sólo cambia clientes-alta.mjs; sin cambios SQL, credenciales, Meta o CRM visual. Cero mensajes o clientes sintéticos en producción. El transporte y autorización se simulan en la integración; no acredita entrega real de WhatsApp, transcripción de audio real ni concurrencia multiconexión. La suite total incluye regresiones históricas además del receptor actual.

Rollback: paquete supabase/releases/cliente-independiente del commit 3b9276b6c57b79c19d94f74890dc9c1da8f4e214, conservando la RPC con confirmación exacta. No requiere cambios de datos o credenciales.
