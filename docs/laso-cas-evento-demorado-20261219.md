# Rechazo de eventos anteriores al resumen vigente

19/12/2026. Corrección de la candidata aislada, no desplegada.

Se reprodujo un defecto: una petición con evento recibido antes del borrador
actual podía leer su UUID al reanudarse y reemplazarlo. La comparación de revisión
por sí sola no detectaba este caso. La prueba inicialmente recibió `preparado`
en lugar del rechazo esperado.

`borrador-cas-propuesta.sql` ahora rechaza con `reemplazado` cuando el evento es
anterior a la creación de la cabeza. Aplica tanto a correcciones como a altas
nuevas. El reintento exacto del evento que creó la cabeza se procesa antes y
conserva idempotencia. No se alteraron permisos, HMAC ni destinos.

Evidencia aislada:

- Regresión conjunta tras corregir SQL: 193 pruebas pasadas, cero fallos, omisiones
  o cancelaciones, salida 0.
- Se añadió después una prueba de diálogo JavaScript conectado a SQL real:
  evento demorado lee la cabeza actual, SQL lo rechaza, el receptor no publica
  código y el borrador queda intacto. La suite focal resultante tiene 5 pruebas.
- El caso SQL comprueba alta nueva y corrección, conserva todas las filas y
  verifica nuevamente el reintento exacto. La prueba de permisos crea el segundo
  evento después del primer borrador para no mezclar rechazo temporal con permisos.

Límite: se usa `bot_borradores.recibido_en`, no se reconstruye el orden original
de WhatsApp ni se afirma resolver todos los retrasos de audio o de entrega.
Son pruebas sintéticas PGlite; falta concurrencia multiconexión y WhatsApp real.

Supabase verificado en esta revisión: whatsapp-interno v64 ACTIVE, hash
`ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`.
Rama remota inicial `3900fb35f611c0d2ece5e8eacbc8de5b7a29f99f`.
No se ejecutó ninguna escritura de prueba ni migración en producción. Persisten
las dependencias del preflight y la revisión conjunta requerida para publicar.

Reversión local: restaurar la propuesta SQL del padre remoto. La reversión completa
de la RPC sigue en `borrador-cas-reversion.sql`; no se aplicó, porque la candidata
continúa sin instalarse en producción.
