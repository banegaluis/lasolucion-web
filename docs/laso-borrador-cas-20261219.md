# Borradores de alta: comparación atómica experimental

19/12/2026, Córdoba. No desplegado ni integrado al receptor.

## Evidencia y problema

Supabase informa `whatsapp-interno` v64 ACTIVE, hash
`ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`.
Proyecto ACTIVE_HEALTHY. La rama candidata remota partía de
`a8afb4176ba22859a7a407a4415d12c50d3ab408`.
Consulta de catálogo verificó las columnas reales de `laso_altas_pendientes`:
id UUID; evento_id, acceso_id, perfil_id, version_acceso, datos, codigo y creado
obligatorios; cliente_id y orden_id opcionales. No se leyeron datos personales.

El receptor candidato relee el código antes de insertar, pero otra petición puede
insertar entre esa lectura y el POST. Esa ventana continúa abierta en el receptor.

## Propuesta aislada

`experimental/contactos/borrador-cas-propuesta.sql` agrega una RPC INVOKER con
search_path vacío y ejecución solo para service_role, sin conceder acceso a tablas.
Compara el UUID base con el último borrador dentro del mismo bloqueo transaccional
que utiliza la confirmación. Reevalúa autorización tras esperar y comprueba evento,
vigencia, pertenencia, revisión, consumo, cancelación y reutilización de códigos.
El reintento del mismo evento/contenido devuelve el mismo resultado; un evento
reemplazado no vuelve a presentar su resumen como vigente. Solo admite READ COMMITTED.
No crea clientes, direcciones, órdenes ni envía mensajes.

El indicador de alta nueva requiere igualmente la revisión anterior, incluso si
está cancelada o consumida. No permite que una petición atrasada borre implícitamente
una corrección reciente. La fecha usa clock_timestamp y rechaza una cabeza futura
o no finita, evitando un orden arbitrario por UUID en empates de fecha.

## Pruebas y reversión

`node --test tests/sql-aislado/borrador-cas.test.mjs`: 9 pruebas pasadas,
incluido el contenedor, cero fallos. Datos sintéticos, PGlite en memoria.
Cubre revisión obsoleta, idempotencia, cambio de contenido, cancelación, consumidos,
vencimiento, revocación, evento ajeno, códigos repetidos, rollback, roles sin
ejecución, ausencia de clientes/órdenes y reversión que conserva borradores.
El runner conjunto incluye ahora esta prueba.

Regresión conjunta ejecutada en esta revisión: `node scripts/probar-candidata-alta.mjs`,
187 pruebas pasadas, cero fallos, omisiones o cancelaciones; salida 0. Incluye entrada
HTTP simulada del receptor, agenda, alta, listados y respaldo experimental. No
acredita concurrencia multiconexión ni uso real de WhatsApp.

`borrador-cas-reversion.sql` elimina exclusivamente la nueva RPC. No elimina datos.
Probado en entorno aislado, no ejecutado contra producción.

## Pendientes antes de cualquier activación

- Integrar lectura del UUID base y la RPC en altas nuevas, respuestas, correcciones,
  tarjetas y cancelaciones; preservar el borrador ante conflicto y no enviar códigos
  que la base no aceptó. Hoy siguen usando INSERT directo.
- Reintentos deben conservar el código original; la RPC rechaza contenido o código
  distinto para un mismo evento. No basta regenerar un código al reintentar HTTP.
- Verificar restricciones reales (incluida unicidad de evento), permisos de tablas,
  rol service_role efectivo y resto de escritores. La fixture no reproduce RLS real.
- Probar intercalados reales con dos conexiones, confirmación contra corrección,
  revocación durante espera y escritor antiguo. El bloqueo cooperativo no protege
  de INSERT directo: no presentar esta propuesta como corrección activa.
- Completar integración alta → identificación inequívoca → retomar turno y las
  dependencias SQL de domicilio pendientes; confirmación separada de cada escritura.
- Revisión de despliegue y reversión conjunta antes de publicar. Sin cambios en
  Meta, credenciales, número comercial, Caja ni datos reales. WhatsApp/iPhone pendiente.
