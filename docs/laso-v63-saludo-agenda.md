# Laso v63: saludo con pedido de turno

13/12/2026, Córdoba. Base de producción verificada: v62 ACTIVE, SHA256 5fce14b4d4dbdd52cdf0ca39670219dd0a5c913a3ee6efa69ef4317e93f028a5.

Corrección: solo un saludo completo activa la ayuda de bienvenida. Un mensaje que empieza «Hola Laso, agendame…» conserva cliente, trabajo, fecha y duración en la sesión. Corregir a las 11 conserva una hora y produce 11:00–12:00.

Validación: 61 pruebas aisladas pasadas, entrada HTTP firmada y transcripción sintética, alta independiente, confirmación exacta, idempotencia, permisos y listados. Se fortaleció la regresión para comprobar los campos persistidos; antes solo comprobaba la palabra domicilio en la respuesta y no detectaba este fallo. No hubo mensajes ni datos sintéticos en producción.

Alcance: un cambio en index.js; los otros 15 archivos coinciden con producción. Sin SQL ni permisos nuevos. El alta sin domicilio y tarjetas permanecen en rama candidata separada.

Reversión: volver a desplegar los 16 archivos de v62, snapshot GitHub b774fa59a34201eaa8b730ed28983b5642ac2df3, sin migraciones. Verificar estado ACTIVE, contenido y rechazo 403 de POST sin firma.

Límites: la prueba aislada no acredita uso real de WhatsApp, transcripción real ni Safari/iPhone. Comprobar versión y contenido tras despliegue antes de anunciar activación.

## Verificación posterior

Supabase devolvió v63 ACTIVE. Se recuperaron los 16 archivos y coinciden exactamente con la versión probada. SHA256: ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200. Un POST vacío sin firma devolvió HTTP 403 «Firma incorrecta». No se enviaron mensajes de prueba. Commit de código: fe252429b3e30ebe0dadc36cb25bbd1afc59f068.
