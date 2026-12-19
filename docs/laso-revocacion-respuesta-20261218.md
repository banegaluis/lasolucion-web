# Vigencia antes de responder — 18/12/2026

Se amplió `tests/alta-turno-webhook.test.mjs`, que invoca el receptor real de la candidata mediante HTTP firmado y reemplaza toda la red por respuestas sintéticas.

Casos nuevos: revocación después de preparar el borrador; cambio de versión del acceso en ese mismo punto; permiso ya revocado al ingreso. En los dos primeros no se llama al envío de respuesta ni a confirmación de cliente, y el turno se conserva. El borrador preparado antes de la revocación permanece con su versión original; la prueba no afirma ausencia de esa escritura previa. En el tercero no se inserta el evento ni se cambia el borrador.

Se ejecutaron conjuntamente las pruebas de alta por webhook, revocación de consulta de carpeta, listado de clientes y deudores: **11 pasadas, cero fallidas, cero omitidas**. No hubo una corrección funcional: se verificó el control final existente y se reemplazaron variables sin uso del fixture por simulaciones efectivas de revocación.

No se enviaron mensajes ni se cambiaron permisos reales. Esto no prueba una revocación ocurrida después del último control y durante el envío externo, ni sustituye las verificaciones transaccionales de las RPC. La prueba real de WhatsApp y concurrencia multiconexión sigue pendiente.

Metadatos verificados: whatsapp-interno v64 ACTIVE con hash ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200. Rama remota de partida 5dfbd8eb41a068fcd43564cdb4e67ae8f7ba3961. No hubo despliegue; continúan los bloqueos de SQL/permisos y concurrencia documentados.
