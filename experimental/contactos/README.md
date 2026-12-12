# Alta diaria simple y contacto individual — candidata no activada

12/12/2026. Issue #15. Producción verificada v62, SHA256 5fce14b4d4dbdd52cdf0ca39670219dd0a5c913a3ee6efa69ef4317e93f028a5. No se desplegó la candidata anterior de nombre inicial ni esta ampliación.

## Avance comprobado

`alta-contacto.mjs` es puro: reconoce «Laso, cargame un cliente nuevo» y «Laso, cargame a Rita Prueba, teléfono 351 000 0123». Convierte una tarjeta individual al mínimo nombre/números, descarta direcciones/emails y exige selección explícita si hay varios teléfonos. No hace red ni escribe. Una selección produce un borrador marcado domicilio_pendiente; nunca una confirmación. Formatos argentinos explícitos de 10 dígitos, 0 + 10, 54 + 10 y 549 + 10 se comparan sin adivinar código de área. Formatos con 15 ambiguo o extranjeros quedan para aclaración.

`confirmar-cliente-sin-domicilio.sql` es propuesta aislada, NO migración aplicada. Conserva RPC invoker con search_path vacío, número autorizado, autorización vigente, código escrito exacto, bloqueo transaccional, deduplicación y reintentos. Solo omite dirección si existe flag explícito y no hay campos de domicilio parcialmente informados. Revisa también teléfono alternativo de clientes activos o inactivos; no modifica ni fusiona existentes. La ruta anterior sigue exigiendo dirección y conserva rollback ante fallo.

15 pruebas pasadas con PGlite 0.6.0: 6 del parser/selección y 8 subpruebas SQL más su contenedor. Incluyen corrección con invalidación del código anterior, no escritura de cliente previa, cero órdenes, audio no confirma, cancelación, revocación, duplicados, rollback y permisos de ejecución anon/authenticated. No son pruebas de concurrencia con varias conexiones ni una conversación real.

Reproducción desde la raíz: instalar las dependencias fijadas en tests/sql-aislado/package.json y ejecutar `node --test tests/contactos-alta-simple.test.mjs tests/sql-aislado/contacto-sin-domicilio.test.mjs`.

## Auditoría del despliegue real

La tabla clientes permite apellido nulo; teléfono principal obligatorio y alternativo opcional. No hay índice único por teléfono: el índice normalizado no es UNIQUE. La RPC desplegada exige domicilio y solo compara teléfono principal; esta candidata no altera producción. La agenda actual resuelve direcciones ya existentes. core.mjs solo admite texto/audio, no tarjetas. Las pruebas no usaron datos privados y no se enviaron mensajes.

## Trabajo necesario antes de publicar

- Integrar texto y tarjeta individual por el receptor firmado, con autorización y deduplicación antes de procesar; no almacenar la tarjeta cruda ni otros campos.
- Sesión persistente de selección/corrección vinculada al acceso y versión, código renovado, aislamiento y reintentos; confirmación solo escrita.
- Completar dirección pendiente al agendar, con resumen/confirmación y transacción, antes de generar orden. No inventar domicilio ni dejar el usuario atrapado en resolución de direcciones existentes.
- Cubrir concurrencia entre escrituras del bot y CRM: el bloqueo asesor actual solo coordina participantes del mismo protocolo; no basta para impedir duplicados creados por otra ruta. No crear un índice único sobre datos existentes sin inspección segura de alcance y estrategia de compatibilidad.
- Probar roles/RLS reales en instancia aislada y receptor completo con mocks, incluyendo varias conversaciones y errores de transporte. Mantener reversión de la RPC y release v62; no restaurar datos reales.

Lote .vcf separado y pendiente. No se importa toda la agenda. Safari/iPhone, Android y uso real de WhatsApp pendientes. No se requiere intervención de Luis en esta etapa. No hay cambios en Meta, credenciales, números ni Caja.
