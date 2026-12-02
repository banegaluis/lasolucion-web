# Turnos por conversación — módulo en desarrollo

## Alcance comprobado

`turnos-conversacion.mjs` es un adaptador puro, sin red ni escrituras. Recibe identidad y sesión desde el servidor autorizado. Permite iniciar con «Agendame» y responder sucesivamente cliente, domicilio, trabajo, fecha, inicio y fin sin repetir campos. Admite datos etiquetados y horas como «a las 10» o «a las 10:30». No interpreta libremente cualquier frase ni resuelve nombres aproximados.

Las fechas relativas se fijan al día en que se aporta ese dato. La sesión vence a los 15 minutos sin extenderse al corregir. Nuevo pedido y cancelación descartan el anterior. Una corrección, incluso inválida o ambigua, invalida el código pendiente. Un resumen completo recibe un código nuevo de 128 bits; sólo su confirmación escrita exacta produce una intención, nunca un turno registrado. Se reutiliza la validación de fecha y del pedido existente.

Las transcripciones requieren que el servidor indique explícitamente que el audio no fue reenviado. Esto NO autentica la voz del hablante: continúa siendo indispensable autorizar el remitente y no confiar en instrucciones de terceros dentro del contenido. No se habilitó ningún canal nuevo.

## Pruebas

Conversación sintética de seis respuestas, corrección con código anterior rechazado, cruce de medianoche, vencimiento, cambio de acceso/versión, audio reenviado o sin clasificación, confirmación hablada, valores duplicados, horarios y fechas inválidos, sesión inconsistente, confirmación ampliada, cancelación y aislamiento de pedidos. La batería completa local aprobó 434 pruebas, sin fallos.

## Antes de habilitar en WhatsApp

No se importó este adaptador desde el receptor ni se desplegó. Falta persistencia de sesiones con control de versión, exclusión concurrente y consumo atómico del código/evento. Repetir una llamada pura con la misma sesión puede volver a emitir intención; no constituye idempotencia de escritura. La comparación de campos es una comprobación de consistencia, no una firma criptográfica: la sesión debe ser de origen confiable.

Falta resolver cliente y domicilio contra el CRM sin ambigüedades y vincular sus IDs al resumen definitivo antes del guardado. La intención textual de este módulo no debe ejecutarse directamente como alta. El receptor deberá reautorizar, rechazar reintentos ya consumidos y comprobar transacciones/rollback en un entorno aislado. Las correcciones tras un resumen definitivo deben invalidar también la confirmación persistida, no sólo el objeto en memoria.

No se modificaron conexión recuperada, credenciales, permisos Meta, envío, HMAC, número comercial ni datos de producción. La mejora sigue en desarrollo hasta validar esa integración. No se realizaron pruebas reales de WhatsApp ni Safari.
