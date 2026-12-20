# Fallos y recuperación de borradores desde el receptor — 20/12/2026

Se amplió `tests/alta-turno-webhook.test.mjs`, que importa el receptor candidato real y entrega solicitudes HTTP firmadas con una clave sintética. Todas las llamadas externas están interceptadas; no se envían mensajes ni audios reales.

La matriz cubre nueve respuestas del RPC de borradores, tanto por texto como por transcripción sintética: reemplazado, vencido, denegado, evento reutilizado, HTTP 503, función ausente HTTP 404/PGRST202, estado preparado con código distinto, preparado sin identidad y respuesta JSON nula.

Para cada variante se comprueba que una corrección y una cancelación fallidas no anuncian un código nuevo ni una cancelación exitosa, no confirman un cliente y conservan el borrador y la sesión de agenda. Después se recupera la dependencia simulada y se verifica que un nuevo evento de corrección conserva nombre y turno, cambia únicamente el teléfono y publica un código nuevo sin confirmar el alta.

Resultado: `node --test tests/alta-turno-webhook.test.mjs`, una prueba contenedora aprobada con la matriz interna completa; cero fallos u omisiones. `git diff --check` aprobado. No se modificó código de producción ni se repitió la suite completa.

Límites: los fallos externos son simulados; no acredita recuperación de una respuesta perdida después de un INSERT ya confirmado, ni concurrencia PostgreSQL, ni uso real de WhatsApp. El RPC puede haber persistido un borrador aunque falle su respuesta; no debe prometerse que todo error de transporte implica ausencia de escritura.

Verificado el 20/12/2026: producción conserva `whatsapp-interno` v64 ACTIVE, hash `ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`. La rama candidata estaba en `2f59c97ffd60815de715875247acbc6f3f5921a5` antes de esta ampliación. Continúan pendientes las dependencias de producción, concurrencia multiconexión y prueba real. No hubo despliegue ni cambios en Meta, credenciales o datos reales.
