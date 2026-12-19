# Borradores atómicos con rol de servicio

19/12/2026. Pruebas aisladas y consulta de catálogos; sin cambios en producción.

Se amplió `tests/sql-aislado/borrador-cas.test.mjs` para ejecutar la RPC INVOKER
con `SET ROLE service_role`, en lugar de verificar únicamente sus permisos de
ejecución desde el propietario. Resultado observado: 10 pruebas pasadas, cero
fallos, omisiones o cancelaciones. El receptor y la SQL candidata no cambiaron.

La nueva prueba demuestra:

- SELECT e INSERT no bastan para SELECT FOR SHARE/UPDATE: sin permisos de bloqueo,
  la operación falla con 42501 y no deja borrador.
- Con permisos de bloqueo e inserción limitados a columnas en la fixture, prepara
  el borrador y un reintento idéntico devuelve el mismo resultado.
- Ese conjunto de permisos no permite alterar el número del acceso, cambiar
  directamente `datos`, borrar borradores ni crear clientes.
- Revocar INSERT hace fallar una corrección y conserva íntegro el borrador previo.

Las concesiones existen únicamente en la base efímera. En particular, UPDATE(id)
en la tabla perfiles simplificada de la fixture permite probar el requisito de
bloqueo; **no es una recomendación de concederlo en producción**. La fixture no
reproduce RLS, BYPASSRLS ni todos los permisos reales del servicio.

## Contraste con producción

Proyecto ACTIVE_HEALTHY. Metadatos consultados el 19/12:

| Tabla | SELECT de tabla del servicio | Alguna columna UPDATE para bloqueo |
| --- | --- | --- |
| bot_accesos | Sí | Sí |
| perfiles | Sí | Sí |
| laso_altas_pendientes | Sí | Sí |

El servicio dispone de INSERT en evento_id, acceso_id, perfil_id, version_acceso,
datos, codigo y creado de laso_altas_pendientes. No se ejecutó la RPC ni se
inspeccionaron filas personales. Estos metadatos no prueban funcionamiento ni
equivalencia de permisos con la fixture.

whatsapp-interno sigue v64 ACTIVE, hash
`ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`.
Cabeza remota inicial comprobada: `dc503909e92101474b028606b1393a796bcfe01d`.
La última regresión completa sigue siendo la de 191 pruebas; esta ejecución fue
la suite focal de 10 pruebas, no una nueva ejecución conjunta de 192.

Persisten las dependencias ausentes y la lectura del teléfono alternativo
documentadas en el preflight anterior. Falta concurrencia multiconexión y revisión
conjunta de despliegue/reversión; no se activó la candidata ni se enviaron mensajes.
Revertir este cambio solo requiere retirar la prueba y este documento; no hay
migración ni datos de producción que revertir. WhatsApp real sigue pendiente.
