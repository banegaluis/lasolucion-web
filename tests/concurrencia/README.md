# Concurrencia de turnos — ensayo local pendiente

Este arnés crea un clúster PostgreSQL 17.7 efímero y tres conexiones independientes. Solo escucha por socket Unix dentro de un directorio privado; no acepta DATABASE_URL, no usa secretos, no conecta Supabase ni envía mensajes. Requiere Linux x64, Node y permiso para crear sockets Unix. No ejecutar como root. Dependencias fijadas con lockfile; no usa servicios pagos.

```sh
npm ci --prefix tests/concurrencia --ignore-scripts --no-audit --no-fund
node --test tests/concurrencia/turnos.test.mjs
```

El arnés restaura los enlaces locales de bibliotecas del paquete PostgreSQL, inicia el servidor, crea tablas mínimas y carga las definiciones reales de `bot_autorizar` y `laso_confirmar_turno`. En finally cierra las conexiones, detiene el servidor y elimina el directorio efímero. Los datos ficticios solo existen allí. No replica RLS, roles ni triggers completos del CRM.

Escenarios preparados:
1. Dos conexiones confirman el mismo código: una orden y mismo resultado.
2. Dos reservas superpuestas: una registrada y otra ocupada.
3. Una confirmación espera un advisory lock mientras se revoca el acceso: debe denegar y crear cero órdenes.

La sincronización observa pg_stat_activity.wait_event_type=Lock, con límite de cinco segundos, sin depender de una pausa fija para suponer que la consulta está bloqueada. Consultas con timeout de diez segundos.

## Estado real al 25/11/2026, 17 h

Instalación e initdb completados; `node --check` aprobado. La ejecución se detuvo antes de cualquier escenario porque el entorno respondió `Operation not permitted` al crear el socket Unix. Resultado del intento: un grupo fallido, cero escenarios ejecutados. No son pruebas aprobadas ni un defecto de producción reproducido.

Inspección del SQL: la autorización se consulta antes del bloqueo; no hay otra consulta después de la espera. Esto justifica ensayar el tercer escenario, pero no demuestra por sí solo su resultado concurrente. La aserción exige el comportamiento seguro; no se adapta para aprobar una escritura revocada. No desplegar una corrección hasta reproducir y verificar la carrera. No se habilitó CI ni infraestructura nueva.

Fuentes de código SQL: Supabase hxphinxgxladtjfnosvi, lectura del 25/11/2026; cuerpo de turno idéntico al snapshot del ensayo anterior. Binarios: https://github.com/leinelissen/embedded-postgres (paquete 17.7.0-beta.16, motor PostgreSQL 17.7).

## Revalidación 06/12/2026, 09:04 Córdoba
Se ejecutó nuevamente el arnés sin elevar permisos, con dependencias locales existentes y usuario no root. PostgreSQL 17.7 volvió a fallar al crear el socket Unix privado con `Operation not permitted`. Cero escenarios ejecutados; un grupo fallido por infraestructura. El finally eliminó el directorio temporal y se retiró el enlace temporal a dependencias. No se probó otra vía para eludir la restricción, no hubo conexión de producción ni cambios de SQL.

Para cerrar esta validación hace falta ejecutar el mismo arnés en un entorno de desarrollo autorizado que permita sockets Unix. Deben conservarse las aserciones de denegación tras revocación y cero órdenes; no cambiar expectativas para hacer pasar la prueba. El ensayo no está aprobado y las pruebas PGlite no lo sustituyen.

## Revalidación 12/12/2026, 08:57 Córdoba
PostgreSQL 17.7 volvió a fallar al crear el socket Unix privado: Operation not permitted. Un grupo fallido por infraestructura, cero escenarios ejecutados. La limpieza del clúster temporal se completó. No se puede afirmar validación multiconexión de turnos ni de la migración de permisos en este entorno; las pruebas PGlite siguen siendo independientes de esa limitación.

## Contactos CRM/Laso — preparación del 13/12/2026

Se agregó contactos.test.mjs, con clúster local efímero propio y tres conexiones. Usa la SQL candidata de confirmación de clientes y el mismo contactos-esquema.sql validado por las pruebas PGlite. No acepta URL de base externa, no conecta Supabase y no crea datos reales.

Escenarios exigidos:
1. Dos confirmaciones del mismo evento: un cliente y el mismo identificador.
2. Insert equivalente del CRM todavía sin commit frente a confirmación de Laso: no pueden quedar dos clientes. Se exige bloqueo observado y rechazo de duplicado; el código actual carece de una restricción compartida y no debe considerarse aprobado.
3. Revocación mientras la confirmación espera el bloqueo: denegación sin cliente. La candidata consulta autorización antes del bloqueo; falta resolver y comprobar esta carrera.

Ejecutar en entorno de desarrollo autorizado que permita sockets Unix:
```sh
node --test tests/concurrencia/contactos.test.mjs
```

Validado aquí: node --check y 13 pruebas PGlite con el esquema compartido. No se ejecutaron escenarios multiconexión en esta entrega ni se reintentó eludir la restricción de sockets ya registrada. PGlite no los sustituye. La autorización del fixture es simulada: no acredita RLS ni roles del CRM real. El insert directo representa la escritura SQL del CRM, no su interfaz. No se alteraron aserciones para admitir duplicados.

Producción consultada: v63 ACTIVE. Rama remota de partida: 9372535714dfeb777db720f9034b1db9e052a6bd. Sin despliegues ni migraciones.

Actualización 13/12: la candidata ahora reevalúa autorización después del bloqueo. La prueba aislada de cambio entre evaluaciones pasa; la carrera real sigue sin ejecutarse. No se afirma protección ante revocación posterior a esa segunda lectura.

## Ensayo de la propuesta compartida — 17/12/2026

El arnés anterior no instalaba la propuesta de unicidad: evaluaba únicamente la consulta previa de la RPC. Se agregó un modo explícito que instala el registro privado **solo en el clúster efímero creado por el test**:

```sh
LASO_TEST_UNICIDAD_PROPUESTA=1 node --test tests/concurrencia/contactos.test.mjs
```

Ese modo incluye el registro privado en el TRUNCATE del fixture y exige la respuesta cliente_existente de la RPC ante el conflicto conocido. Agrega ambos órdenes de escritura: CRM pendiente y Laso esperando con rollback del CRM; Laso pendiente y CRM intentando el teléfono equivalente como alternativo. Conserva doble confirmación y revocación. Sin la variable, se mantiene el ensayo de la candidata sin restricción compartida; no debe interpretarse como una versión apta para publicar.

Resultado real del 17/12: comprobación de sintaxis correcta; ejecución PostgreSQL 17.7 bloqueada al crear el socket Unix privado con Operation not permitted. Un grupo fallido por infraestructura, cero escenarios multiconexión ejecutados. Clúster temporal eliminado. No se cambió de puerto, no se elevaron permisos y no se conectó a otra base para evitar el bloqueo.

Validación complementaria PGlite: 13 pruebas aprobadas, 0 fallidas entre contactos-unicos-propuesta y contacto-conflicto-insert, incluyendo el reinicio del fixture con la nueva tabla y la posterior inserción. No equivale a concurrencia real ni acredita RLS de producción. La unicidad global continúa sin activar por su impacto en teléfonos compartidos legítimos.

Auditoría remota de esta revisión: get_edge_function informó v63 ACTIVE. Dos consultas de metadatos SQL (la segunda limitada a un permiso de columna) devolvieron Database is possibly not accessible at the moment. No se revalidaron los permisos ni las RPC de producción en esta ejecución; no se infiere que WhatsApp esté caído. No hubo DDL, migraciones, cambios de datos reales ni envíos. Antes de publicar sigue siendo necesario recuperar acceso de lectura a la base y ejecutar los ensayos en un entorno de desarrollo autorizado que permita sockets Unix.
