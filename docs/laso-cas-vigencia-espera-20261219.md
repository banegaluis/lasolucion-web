# Vigencia después de lecturas demoradas

19/12/2026. Corrección aislada, no desplegada.

Se reprodujo que la RPC CAS podía devolver `preparado` para un evento que vencía
durante la lectura del borrador. La variable de hora se calculaba antes de esa
lectura y se reutilizaba después. La nueva prueba falló inicialmente: esperaba
`evento_invalido` y recibió `preparado`.

La candidata ahora actualiza clock_timestamp después de leer cabeza y reintento,
rechaza el evento vencido y usa esa hora para validar el borrador. Vuelve a comprobar
ambos plazos inmediatamente antes del INSERT, después de consultar códigos repetidos.
No modifica duración, confirmaciones, autorización, HMAC ni destinos.

Prueba sintética con service_role: una política RLS exclusiva de la fixture agrega
0,8 segundos de demora a la lectura; el evento o borrador vence durante ese tiempo.
Se verifica rechazo y conservación íntegra de filas. Política, función de demora
y concesiones se eliminan mediante rollback. No se usó esta política en producción
ni se afirma que reproduzca su RLS o una espera multiconexión.

Regresión conjunta ejecutada: `node scripts/probar-candidata-alta.mjs`, 195 pruebas
pasadas, cero fallos, omisiones o cancelaciones; salida 0.

Límites: falta validar bloqueos entre conexiones y completar dependencias SQL del
preflight. Una comprobación previa al INSERT no constituye una certificación de
toda posible espera dentro de triggers/índices durante la propia escritura.
La candidata no fue instalada; WhatsApp real sigue pendiente.

Versión activa verificada: whatsapp-interno v64 ACTIVE, hash
`ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`.
Rama remota inicial: `17e50e1760874553d65c7de9e3def2a36a736e6e`.
No hubo cambios en datos reales, permisos, Meta, credenciales ni mensajes enviados.
Reversión local de esta corrección: recuperar SQL y prueba desde el padre indicado.
La reversión completa de la RPC permanece en `borrador-cas-reversion.sql`.
