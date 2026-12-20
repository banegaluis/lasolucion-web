# Confirmación de cliente: respuesta verificable — 20/12/2026

Problema observado en la candidata: el receptor aceptaba `estado: registrado` sin exigir el identificador de cliente y, ante un arreglo, usaba la primera fila aunque hubiera varias. Eso podía anunciar éxito ante una respuesta incompleta o ambigua.

La candidata ahora requiere `estado: registrado` y un `cliente_id` de tipo string con formato UUID, conforme al contrato SQL de `confirmar-cliente-sin-domicilio.sql`. Admite un objeto o un arreglo de una única fila. Si la respuesta no cumple, indica revisar el CRM antes de reintentar; no afirma que no hubo escritura, porque el servidor podría haberla completado. No inicia ni confirma el turno y conserva la sesión pendiente. Esta validación no prueba por sí misma que el registro exista ni sustituye la transacción del servidor.

Pruebas desde el receptor HTTP firmado, con adaptadores interceptados y datos sintéticos: respuesta nula, arreglo vacío, objeto vacío, texto, identificador ausente/nulo/vacío/numérico/objeto/arreglo/no UUID, varias filas y fila nula. Verifican ausencia de anuncio de éxito o instrucciones de continuación, conservación de sesión y deduplicación del evento. Casos positivos: objeto y fila única con UUID. Las confirmaciones siguen siendo escritas; los escenarios existentes cubren texto y transcripción sintética para preparar/corregir.

Validación realizada:
- `node --test tests/alta-turno-webhook.test.mjs tests/alta-con-turno-pendiente.test.mjs`: 7 pruebas, cero fallos u omisiones.
- `node scripts/probar-candidata-alta.mjs`: 196 pruebas, cero fallos, cancelaciones u omisiones; salida 0.
- `git diff --check`: sin errores.

Supabase comprobado en esta ejecución: `whatsapp-interno` v64 ACTIVE, SHA256 `ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`. No se desplegó ni se modificaron datos reales, credenciales, Meta o Caja. No hubo envíos reales. Rama remota de partida: `4b284acab87c8ad7d5a78f61a5bb3d357ac28012`.

Persisten los requisitos de publicación: concurrencia multiconexión en un entorno autorizado, revisión e instalación de dependencias SQL con reversión y verificación posterior del despliegue. La suite aislada no acredita esos requisitos ni uso real por WhatsApp/iPhone. Reversión de este cambio de receptor: restaurar el archivo de la revisión padre; no contiene migraciones.
