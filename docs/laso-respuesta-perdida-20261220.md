# Respuesta perdida tras persistir borrador — 20/12/2026

Se amplió el test HTTP firmado del receptor candidato para simular persistencia del borrador seguida de un error de transporte. Se ejecuta por texto y transcripción sintética, con todas las llamadas externas interceptadas.

Comprobado: no se anuncia éxito ni el código cuya respuesta se perdió; el turno permanece intacto; la repetición del mismo evento no vuelve a guardar ni responder; el código del resumen anterior no confirma; un evento nuevo permite corregir teléfono conservando nombre, genera un nuevo código y no confirma clientes ni órdenes.

`node --test tests/alta-turno-webhook.test.mjs`: una prueba contenedora aprobada con todos sus escenarios, cero fallos u omisiones. `git diff --check` aprobado. Solo se modifican pruebas y documentación. No se repitió la suite completa previamente aprobada (196 pruebas).

Límite: la persistencia y pérdida de respuesta se simulan en el adaptador; no es una prueba de corte de red real ni de concurrencia SQL. La deduplicación impide repetir el evento pero no recupera automáticamente su respuesta perdida: la recuperación aquí probada requiere un evento nuevo del usuario. No se afirma entrega garantizada.

Supabase verificado: `whatsapp-interno` v64 ACTIVE, hash `ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`. Rama candidata verificada antes del cambio: `f45bedbbe0f293f58cd138fe66f016c17c99ea2b`. Sin despliegue, mensajes reales, cambios Meta o datos de producción. Permanecen pendientes concurrencia multiconexión, dependencias SQL y prueba integral real.
