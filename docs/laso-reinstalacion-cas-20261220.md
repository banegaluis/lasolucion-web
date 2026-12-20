# Reversión y reinstalación de borradores — 20/12/2026

Se amplió la prueba aislada del RPC experimental `laso_reemplazar_borrador_cliente` para cubrir reinstalación después de ejecutar su script de reversión.

La prueba conserva un borrador sintético, elimina la función, vuelve a instalarla y verifica:

- Identidad, código y contenido de todas las filas conservados.
- Reintento del mismo evento como `service_role`: devuelve el mismo borrador sin insertar otro, aun sin permiso INSERT en la fixture.
- Función INVOKER, ejecución permitida a `service_role` y denegada a `anon` y `authenticated`, incluyendo llamadas directas.
- Cero clientes y órdenes creados.

Validación: `node --test tests/sql-aislado/borrador-cas.test.mjs`: 13 pruebas informadas por Node, todas aprobadas (12 subcasos y su prueba contenedora); cero fallos u omisiones. `git diff --check` aprobado. No se repitió la suite completa de 195 pruebas de la revisión anterior porque el cambio solo amplía esta prueba y documentación.

Al inspeccionar Supabase el 20/12/2026, `whatsapp-interno` sigue ACTIVE v64 con SHA256 `ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`. GitHub mantenía la candidata en `8e9a11b072aeff2802e816a83b05a19623911de2` antes de esta ampliación.

Esto acredita reversión/reinstalación SQL secuencial en PGlite, no restauración completa del receptor ni concurrencia entre conexiones. Antes de eliminar la función en un despliegue real debe restaurarse un receptor compatible y controlarse el trabajo en curso; el receptor candidato depende de este RPC y falla cerrado si falta. No se ejecutó ninguna reversión en producción.

Continúan pendientes la concurrencia PostgreSQL multiconexión, las dependencias SQL y privilegios de producción señalados por el preflight anterior, y la prueba real de WhatsApp. No se desplegó, enviaron mensajes, modificaron datos reales ni tocaron Meta o credenciales.
