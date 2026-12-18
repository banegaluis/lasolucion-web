# Alternativa compatible con teléfonos compartidos — 18/12/2026

Estado: experimento aislado, NO incorporado al despliegue ni aprobado para producción. No sustituye todavía la propuesta anterior ni resuelve por sí mismo todos los bloqueos de alta → turno.

## Motivo y alcance

`crm/js/clientes.js` ofrece “Crear nuevo de todos modos”; `clientesService.js` permite omitir la detección previa a petición explícita. Imponer unicidad global de teléfono cambiaría esa funcionalidad y podría rechazar contactos legítimos. Esta alternativa conserva esa posibilidad: coordina INSERT/UPDATE/DELETE de clientes mediante un trigger por sentencia que toma el mismo bloqueo transaccional que usa la candidata `laso_confirmar_cliente` antes de consultar duplicados. No crea índice único, no fusiona ni corrige datos y no amplía permisos.

Objetivo por verificar con varias conexiones y READ COMMITTED: si CRM escribe primero, Laso espera y consulta el resultado confirmado; si CRM revierte, Laso puede continuar. Si Laso escribe primero y luego el CRM crea otro contacto autorizado, el CRM conserva su comportamiento actual. Por ello esta alternativa **no garantiza unicidad global**, ni acredita que la decisión del CRM se haya confirmado en servidor: esa decisión sigue siendo parte del flujo existente. No sirve si el requisito es impedir cualquier teléfono compartido.

La función del trigger es SECURITY INVOKER con search_path vacío; no necesita acceso a datos adicionales. Se revoca ejecución directa a roles públicos y de aplicación. La instalación requiere el propietario, bloquea la tabla durante su transacción y se niega si detecta el registro de unicidad de la otra propuesta. Nunca aplicar ambos experimentos en conjunto sin rediseñar el alcance.

## Pruebas realizadas

`node --test tests/sql-aislado/escrituras-coordinadas.test.mjs`: 6 pruebas pasadas, cero fallos y cero omitidas. Fixture PGlite con datos sintéticos:

- Instalación conserva los clientes históricos con teléfonos repetidos.
- Rol CRM con INSERT mínimo puede seguir creando contactos con teléfono compartido; no adquiere SELECT ni DELETE.
- La candidata de confirmación de Laso rechaza un teléfono ya existente sin consumir el borrador, crear orden ni modificar clientes.
- Actualización, eliminación y alta se revierten con su transacción.
- Reversión elimina únicamente trigger y función; conserva datos y permite reinstalar.

No son pruebas de concurrencia. El esquema de permisos del fixture no replica toda la producción.

## Condiciones pendientes y riesgos

Ejecutar en un entorno autorizado multiconexión: CRM primero con commit/rollback, Laso primero, actualización de teléfono principal/alternativo, dos altas de Laso, revocación durante espera y revisión del orden de bloqueos de agenda/cliente. Comprobar las instantáneas SQL después de esperar; no asumir equivalencia en REPEATABLE READ ni SERIALIZABLE. Revisar también otros triggers y escrituras que deshabiliten triggers o usen TRUNCATE; no quedan cubiertas por este experimento. Un bloqueo global puede aumentar latencia y generar interbloqueos con operaciones que ya tomaron otros bloqueos. No cambiar el nivel de aislamiento ni conceder privilegios para forzar una prueba.

La carrera de revisión del borrador del receptor sigue pendiente y no se resuelve con este trigger. Siguen pendientes las RPC de domicilio y el permiso mínimo de lectura del teléfono alternativo. No se reintentó ni eludió el bloqueo del entorno a sockets PostgreSQL.

## Arnés multiconexión preparado

El arnés `tests/concurrencia/contactos.test.mjs` admite ahora `LASO_TEST_COORDINACION_PROPUESTA=1`, excluyente con `LASO_TEST_UNICIDAD_PROPUESTA=1`. Continúa creando únicamente su propio clúster efímero con socket privado; no acepta una URL de base externa ni conecta a Supabase.

Comando para el entorno de desarrollo autorizado con dependencias instaladas y sockets permitidos: `LASO_TEST_COORDINACION_PROPUESTA=1 node --test tests/concurrencia/contactos.test.mjs`.

Casos preparados: doble confirmación; CRM primero con commit; CRM primero con rollback; Laso primero y posterior teléfono compartido permitido por CRM; actualización del teléfono alternativo por CRM mientras Laso espera; revocación durante espera. El caso CRM posterior espera dos clientes porque mantiene la regla actual del CRM; no debe confundirse con una garantía de unicidad global.

Validación realizada: sintaxis Node correcta, rechazo comprobado de ambas opciones simultáneas antes de iniciar PostgreSQL y seis pruebas PGlite de compatibilidad/reversión nuevamente pasadas. **Los seis escenarios multiconexión no se ejecutaron en este entorno** por el bloqueo de sockets ya observado. No se contabilizan como pasados ni omitidos por un test runner. No se habilitó producción.

Reversión preparada en `escrituras-coordinadas-reversion.sql`, probada solo en el fixture. No hubo cambios en producción ni mensajes. Metadatos del 18/12: whatsapp-interno v64 ACTIVE, hash ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200. Rama remota de partida 3c101e909dfbf5571d134a17e5d23a248b3194ef. WhatsApp real y Safari/iPhone permanecen sin verificar.
