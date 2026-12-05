# Carpeta de trabajo del cliente — entrega en revisión

Base: main 0f04347e7757830e8c51e2e92f9c2b4ca7dcddd5.
Rama: feat/carpeta-cliente-20261204. No publicada; RPC propuesta, no aplicada.

## Lectura

La ficha existente consulta órdenes reales y deja de usar localStorage, nombres o teléfonos para asociarlas. La carpeta consulta por cliente_id, pagina resultados y descarta respuestas de fichas anteriores. Trabajos muestra número, fecha, título y estado; el esquema de órdenes no contiene importe propio.

Solo administrador consulta presupuestos y Caja. Colaborador consulta trabajos; técnico y cliente son rechazados por este servicio. Las políticas RLS existentes siguen siendo la barrera del servidor y no se modifican.

Caja es la única fuente de deudas: solo cobros vinculados a la misma deuda y cliente rebajan el saldo. Cobros no aplicados se identifican; excesos requieren revisión. Un presupuesto no genera deuda. Históricos sin cliente_id no se mezclan por coincidencia de nombre. Los enlaces actuales abren los módulos; falta navegación directa a cada registro.

## Guardado explícito

PDF, impresión y borrador local siguen funcionando. El selector CRM es independiente y nunca se deduce del nombre libre ni se recupera automáticamente de un borrador viejo. Guardar en CRM exige administrador, selección de cliente y confirmación con cliente, fecha, alcance, conceptos y total. Conserva UUID de solicitud antes de enviar para reintentar sin duplicar.

La propuesta SQL `supabase/propuestas/presupuesto-cliente-atomico.sql` guarda cabecera y conceptos en una transacción. Es SECURITY INVOKER, search_path vacío, requiere administrador y revoca PUBLIC/anon. Serializa el mismo UUID; rechaza reutilizarlo con otro cliente, autor o documento. Calcula importes en servidor. El documento original, incluida fecha de emisión, se conserva en observaciones como JSON; created_at sigue siendo fecha del registro. No cambia estados de órdenes ni Caja.

Antes de activar: revisar compatibilidad de observaciones JSON con consumidores existentes, validar UI en navegador y aplicar la función mediante el procedimiento normal. La función es aditiva; su rollback elimina únicamente la función, nunca presupuestos. No se ejecutó migración ni se escribieron registros reales.

## Verificación

Pruebas sintéticas Node: aislamiento entre dos clientes, pagos parciales, cobros no aplicados, centavos, paginación, fallo de lectura, permisos, asociación del presupuesto, escape HTML y respuesta tardía de otra ficha. SQL PGlite: guardado, reintento, rechazo de cambios, rollback por fallo de concepto y denegación de rol. No equivalen a concurrencia de múltiples conexiones ni a RLS de producción.

No se pudo ejecutar navegación visual desde Clientes: Playwright disponible pero ejecutables Chromium y WebKit ausentes. Safari/iPhone físico no probado. El recorrido completo alta Laso → CRM → turno continúa pendiente de ampliación y no se declara validado por estas pruebas. Supabase se verificó v52 ACTIVE; no se modificó el receptor ni la conexión WhatsApp. Consulta agregada de altas de últimas 24 h: 20 preparadas, cero con cliente_id y cero con orden_id; no prueba una alta real completada.

## Ejecución local

`node --test tests/*.test.cjs tests/*.test.mjs tests/sql-aislado/*.test.mjs`

Instalar la dependencia fijada en tests/sql-aislado/package.json antes de las pruebas SQL. No conectar estas pruebas a producción.

## Bloqueo de publicación

88 pruebas pasadas. El envío de código a GitHub fue rechazado por la revisión automática: destino privado confiable o autorización específica de publicación no acreditados. No se reintentó por otra vía. La rama remota conserva el commit base; implementación disponible solo en el commit local. Hace falta autorización específica para enviar estos cambios a banegaluis/lasolucion-web, rama feat/carpeta-cliente-20261204, antes de reintentar por el procedimiento normal.

## Reintentos y confirmación completa — 05/12/2026

Corregido el caso A → B → A: el navegador conserva el identificador de cada documento confirmado, en lugar de conservar solamente el último. Así, volver al contenido A no crea otro identificador ni duplica el guardado anterior. Compatible con la solicitud única previa. Historial inválido o almacenamiento sin espacio bloquean el envío; no se descartan registros para liberar espacio automáticamente. Esto cubre este navegador; no garantiza deduplicación entre dispositivos o pestañas concurrentes, ni después de borrar almacenamiento.

La confirmación incluye ID y nombre del cliente CRM, nombre del documento, dirección, fecha, rubro, alcance, conceptos, condiciones, carácter estimado y total calculado sobre los datos que se envían. La respuesta de éxito identifica al cliente confirmado aunque se haya cambiado el selector mientras esperaba.

90 pruebas pasadas, cero fallos, incluida regresión SQL de guardado/rollback. Código local, sin migraciones ni publicación. Sigue pendiente prueba visual Safari/iPhone. Supabase v52 ACTIVE; rama remota de carpeta aún en el commit base por el bloqueo de publicación ya documentado.

## Cambio de sesión durante lecturas — 05/12/2026

La carpeta y el resumen de trabajos validan identidad y rol antes de consultar y vuelven a comprobarlos antes de devolver datos. Si cambia la cuenta, el rol o la vigencia, descartan el resultado. Un perfil sin ID tampoco inicia consultas. Evita que una respuesta iniciada como administrador se muestre después de un cambio de sesión durante la carga. No reemplaza RLS ni borra datos ya mostrados antes de un cierre posterior de sesión.

Las dos pruebas nuevas fallaban antes de la corrección. 92 pruebas pasadas después, incluyendo lectura financiera por rol, aislamiento entre clientes y guardado/rollback SQL. Sin cambios de políticas ni producción. v52 ACTIVE; rama remota de carpeta sigue en 0f04347e7757830e8c51e2e92f9c2b4ca7dcddd5. Publicación bloqueada; no se reintentó. Safari/iPhone y comportamiento visual de cierre de sesión siguen pendientes.

## Solicitud de activación de Luis — 05/12/2026

Luis indicó «Activar» tras el informe del bloqueo. Se revalidaron 92 pruebas. Se agregó un recorrido UI reproducible en tests/ui/carpeta-cliente.cjs (fixture sintético, ancho 390 px, ficha, saldo, aislamiento, guardado, borrador y print). No se pudo ejecutar: el lanzador Chromium instalado no tiene su binario y la descarga oficial devuelve HTTP 403. Safari/iPhone sigue sin verificar. No contar este guion como prueba pasada.
