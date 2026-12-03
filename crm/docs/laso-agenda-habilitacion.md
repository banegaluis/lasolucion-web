# Habilitación de agenda conversacional — 03/12/2026

Pedido explícito: habilitar la conversación de agenda preservando WhatsApp privado.

## Comportamiento
- Escribir «Agendame» y responder cliente, domicilio, trabajo, fecha, inicio y fin; también admite respuestas transcritas de audio directo admitido por el receptor existente.
- «mañana» completa la fecha en un pedido activo; «Agenda mañana» continúa siendo una consulta independiente.
- Cliente y domicilio deben existir y resolverse de manera única. No crea clientes implícitamente ni supone duración.
- El resumen muestra los datos del CRM y exige `CONFIRMAR <código>` escrito. La sesión vence a los 15 minutos desde su inicio.
- `cancelar`, reiniciar o corregir invalida el código anterior. Un reintento de confirmación consumida devuelve la orden existente.
- No hay escritura de órdenes hasta la confirmación. Session, borrador y código se guardan juntos; consumo de sesión y orden comparten transacción.

## Seguridad y límites
SQL aditivo en `supabase/propuestas/agenda-conversacional.sql`: esquema privado separado del prototipo de edición, RLS sin acceso público, RPC SECURITY INVOKER exclusiva de service_role; permisos sólo SELECT/INSERT/UPDATE en tablas privadas. Autorización revalidada con bloqueo de filas, serialización por acceso, revisión CAS y deduplicación de eventos. Reutiliza el bloqueo de horarios y la RPC de órdenes existente. No toca las listas de memoria ni sus controles pendientes.
Audio confirmado siempre por texto; el filtrado de reenvíos existente no autentica la voz de una persona. No se incorporó interpretación libre de cualquier frase inicial; usar «Agendame» y contestar preguntas.
El receptor conserva su política existente de procesar sólo el primer ingreso de cada evento: una caída después del ingreso puede requerir reenviar el último dato. No se afirma entrega exactamente una vez de respuestas WhatsApp.

## Validación
516 pruebas locales pasadas: unidad/regresión, PostgreSQL PGlite, recorrido del receptor firmado hasta una orden sintética aislada, correcciones, cancelación, reintentos, revocación, domicilio cambiado y rollback tras fallar la actualización de confirmación. Todos los accesos HTTP se sustituyeron en pruebas; cero datos ficticios en producción y cero mensajes reales enviados.
Se preparó `tests/concurrencia/agenda-dialogo.test.mjs`, pero PostgreSQL nativo no pudo crear el socket Unix por restricción del entorno. No se ejecutaron sus cuatro escenarios multiconexión.

## Despliegue y rollback
Antes de cambiar: v38 ACTIVE verificada. Aplicar primero SQL por la vía normal de migraciones, verificar ACL/RLS y RPC sin crear datos; luego desplegar el paquete completo preservando verify_jwt=false porque el webhook valida HMAC. No modificar variables, tokens, permisos Meta ni destino.
La v38 está conservada en `supabase/releases/agenda-inmediata`. No volver directamente a ese receptor si existen códigos conversacionales pendientes: la ruta antigua no conoce su invalidación. Para rollback seguro del diálogo, conservar la nueva RPC de confirmación y desactivar sólo la creación de nuevos diálogos; no borrar tablas ni registros. No se ejecutó rollback en producción.
Estado verificado: migración `laso_agenda_conversacional_privada` aplicada; receptor v40 ACTIVE, sus 11 archivos coinciden exactamente con el paquete local probado. La v39 incorporó el diálogo y la v40 conservó compatibilidad con pedidos completos que empiezan con «Por favor agendame». RPC deniega número nulo, RLS activo en las tres tablas privadas, sin SELECT ni EXECUTE para anon/authenticated; service_role tiene los permisos previstos. POST real sin firma rechazado con HTTP 403 en v39 y v40, sin efectos de negocio. No se envió WhatsApp de prueba ni se completó un turno real: falta observar un uso autorizado del propietario para validar ese extremo externo.


### v41 — Recuperación de identidad en conversación (03/12/2026)
Si el CRM no resuelve un domicilio único, la conversación vuelve a esperar ese dato y acepta el alias como respuesta libre. Si no resuelve el cliente, elimina también el domicilio dependiente y pide ambos nuevamente. Conserva trabajo, fecha, horas y vencimiento original; descarta códigos y resúmenes previos. La invalidez de identidades no crea ninguna orden ni elige entre homónimos.
Dos escenarios de integración añadidos: domicilio incorrecto se resuelve con una respuesta libre; cliente incorrecto, con dos. 518 pruebas locales pasadas (0 fallidas). Desplegada v41 ACTIVE y verificados sus 11 archivos contra el paquete probado. Sin cambios SQL, de conexión Meta, credenciales, destino ni interfaz CRM; sin mensajes reales ni datos de prueba en producción. Continúan pendientes WhatsApp real y prueba multiconexión, bloqueada por sockets del entorno en la ejecución anterior.


### v42 — Inicio con saludo natural (03/12/2026)
«hola laso agéndame un turno» inicia las preguntas de agenda en texto y transcripción. Admite coma, tilde y puntuación final; no extrae un cliente de la frase ni trata el pedido únicamente como saludo. 519 pruebas locales pasadas, incluyendo el webhook firmado con la frase exacta del usuario. v42 ACTIVE y sus 11 archivos verificados contra el paquete probado. No se enviaron mensajes reales ni se alteró configuración Meta.
