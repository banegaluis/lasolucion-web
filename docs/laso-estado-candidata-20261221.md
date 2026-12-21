# Estado de candidata alta → turno — 21/12/2026

Revisión probada: `7451fa0c07a8b28ea143dd702e5b22b81b87748d`, rama `feat/contacto-sin-domicilio-20261212`.

## Evidencia disponible

- `node scripts/probar-candidata-alta.mjs`: salida 0, 197 pruebas aprobadas, cero fallos, cancelaciones y omisiones. Ejecutado el 21/12/2026; 7824 ms informados por Node.
- Incluye receptor firmado con adaptadores interceptados, transcripción sintética, confirmación escrita, conservación del turno, respuestas incompletas, recuperación tras respuesta perdida, SQL aislado con PGlite y respaldo experimental.
- El preflight real del 21/12/2026 dio 6 de 22 controles verdaderos. Los 16 restantes corresponden a tres RPC ausentes y un permiso de columna faltante; no son 16 incidentes independientes.
- Supabase vuelto a verificar: `whatsapp-interno` v64 ACTIVE, SHA256 `ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`. Esa función no contiene la candidata publicada en esta rama.

## Requisitos pendientes de publicación

1. Ejecutar `LASO_TEST_COORDINACION_PROPUESTA=1 node --test tests/concurrencia/contactos.test.mjs` en un entorno normalmente autorizado con PostgreSQL nativo local. El entorno actual rechazó la creación del socket Unix; cero escenarios multiconexión ejecutados. No sustituir esto por PGlite ni eludir la restricción.
2. Revisar e instalar por vía autorizada las dependencias de la candidata: RPC de reemplazo de borrador, preparación y confirmación de domicilio/turno, actualización de confirmación de cliente y privilegios mínimos necesarios, incluido SELECT de teléfono alternativo. La coordinación CRM/Laso requiere su propia revisión; no imponer unicidad global a teléfonos compartidos.
3. Conservar definiciones previas, scripts de reversión y receptor compatible antes de cualquier cambio. La reversión/reinstalación SQL aislada está probada; no equivale a un rollback completo de producción.
4. Publicar solo tras satisfacer lo anterior y verificar versión y comportamiento. No eliminar una RPC mientras el receptor activo dependa de ella: restaurar primero un receptor compatible y controlar operaciones en curso.
5. Mantener separado el despliegue de la prueba integral real por WhatsApp y Safari/iPhone, todavía pendiente.

## Límites

Las pruebas usan datos sintéticos; no acreditan recepción o entrega real de mensajes, concurrencia multiconexión ni disponibilidad funcional en producción. El respaldo sigue experimental, sin adaptador de autorización/descarga CRM ni restauración SQL integrada. No activar memoria o restaurar datos reales como parte de esta entrega.

No se hicieron envíos reales, cambios de Meta, credenciales, número comercial, Caja ni datos reales durante esta validación. Esta actualización solo consolida evidencia; no cambia código ni repite pruebas.
