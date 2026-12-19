# Integración aislada del reemplazo de borradores

19/12/2026. Candidata, no desplegada.

El receptor de `supabase/releases/consulta-carpeta/clientes-alta.mjs` utiliza
`laso_reemplazar_borrador_cliente` para todas sus escrituras de borradores:
altas nuevas, respuestas, correcciones, tarjetas y cancelaciones. Lee el UUID de
la cabeza incluso si está cancelada o consumida; solo usa datos vigentes al editar.
No vuelve al INSERT directo si falta la RPC o hay error. Solo muestra resumen,
código o cancelación exitosa cuando SQL acepta el cambio y devuelve el código esperado.
Un conflicto conserva el último borrador y responde que no aplicó el cambio.

Esto actualiza el pendiente de integración del informe `laso-borrador-cas-20261219.md`.
La RPC continúa en `experimental/contactos`, sin migración aplicada a producción.

## Verificación real de metadatos

Supabase ACTIVE_HEALTHY; `whatsapp-interno` v64 ACTIVE con hash
`ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`.
RPC CAS ausente (`to_regprocedure` nulo); service_role puede leer el UUID de revisión.
Índices únicos reales en id, evento_id y codigo, consultados solo por catálogo.
No se leyeron clientes, chats, audios ni credenciales.
GitHub partía de `bebaa44d7e98e431769aceab4d0051d16bedba80` en rama aislada.

## Pruebas

Regresión conjunta final: `node scripts/probar-candidata-alta.mjs`, **191 pruebas
pasadas**, cero fallos, omisiones o cancelaciones, salida 0.

- Diálogo JavaScript y RPC SQL real en PGlite: alta mínima, respuesta libre,
  corrección parcial, cancelación, reinicio explícito; cero clientes u órdenes.
- Intercalado controlado: ambas peticiones leen el mismo UUID antes de llamar a
  SQL; una se acepta y la otra recibe conflicto sin publicar un código. Es una
  conexión serializada, no evidencia de bloqueos entre conexiones PostgreSQL.
- Receptor firmado con red interceptada: conflictos, autorización denegada,
  evento reutilizado y error HTTP no anuncian un resumen o cancelación exitosa.
- Integración existente de receptor firmado + SQL actualizada a la nueva RPC:
  13 pruebas pasadas, incluyendo texto, transcripción sintética y tarjeta individual,
  confirmación exacta y turno posterior sin duplicación.
- La primera regresión conjunta detectó dos escenarios cuya fixture aún esperaba
  INSERT directo. Se conectaron a la RPC SQL real y se añadió una aserción que
  prohíbe INSERT directo en la candidata; no se suprimieron esos escenarios.

## Límites y reversión

No publicar este receptor sin la RPC y sus privilegios verificados. No se agregaron
permisos de tabla ni cambios en producción. HMAC, número autorizado, destino fijo,
confirmaciones y Caja no se modificaron. El circuito mantiene la confirmación
separada del cliente y del turno.

Quedan pruebas PostgreSQL multiconexión, escritores antiguos/directos y revocación
durante esperas; siguen pendientes las dependencias SQL de domicilio y permisos
identificadas en el preflight. No se intentó eludir el bloqueo del entorno de sockets.
Los reintentos de RPC que lleguen con otro código fallan cerrados; no se añadió
reintento automático ni recuperación de respuestas perdidas. El webhook conserva
su deduplicación de eventos existente.

Reversión del código: recuperar `clientes-alta.mjs` del padre remoto `bebaa44`.
Si en el futuro se instala la RPC, retirar primero los consumidores y después usar
`experimental/contactos/borrador-cas-reversion.sql`, que conserva los borradores.
Revisar el orden y todas las dependencias en la publicación conjunta; no ejecutar
esta reversión como una operación sobre datos reales de prueba.
WhatsApp real, Safari/iPhone y concurrencia CRM/Laso siguen sin verificar.
