# Auditoría del alta independiente — 04/12/2026

Producción consultada: whatsapp-interno v50 ACTIVE. La rama de desarrollo seguía en 27d34fb75c8f0e3050f76c8b418720f4a3e198e8 (v48); se conserva aquí una copia de los 11 archivos efectivamente desplegados, sin sustituir la versión actual. La corrección de fechas/horarios de v49 no corresponde al alta independiente de v50.

## Comprobado

- El alta pide nombre y apellido, dirección y teléfono; no exige trabajo ni horarios.
- Corrección de teléfono inválido conserva identidad y domicilio y vuelve a pedir teléfono.
- Confirmación por audio rechazada; código del flujo combinado anterior rechazado.
- RPC laso_confirmar_cliente usa SECURITY INVOKER y search_path vacío; anon y authenticated no tienen EXECUTE; service_role sí. Autoriza el acceso personal y exige evento persistido de texto. Inserta cliente y domicilio en una transacción y usa bloqueo transaccional; no inserta órdenes.
- Cuatro pruebas locales sobre el módulo extraído de producción: cuatro aprobadas. Una caracteriza un riesgo pendiente, no demuestra que esté corregido. No se ejecutó el conjunto histórico contra v50 ni pruebas de concurrencia real o rollback de esta nueva RPC.

## Riesgo pendiente prioritario

La confirmación acepta SÍ/CONFIRMO/CONFIRMAR ALTA y la RPC recibe sólo número, versión de acceso y evento. Selecciona el último borrador; no recibe código, ID ni revisión del resumen mostrado. El control creado <= recibido_en evita algunos eventos antiguos, pero no acredita que el operador haya confirmado el resumen exacto si hay actualizaciones simultáneas. La lectura del resumen en JavaScript y la selección del borrador en SQL también son operaciones distintas.

La siguiente corrección debe vincular explícitamente confirmación, borrador y revisión/resumen inmutable, conservar idempotencia por evento y probar edición contra confirmación en transacciones concurrentes. No afirmar que el alta cumple ya esa garantía. No se cambió la RPC ni se hicieron escrituras de prueba en producción durante esta auditoría.

## Conservación y límites

Snapshot: supabase/snapshots/whatsapp-interno-v50. Es una copia para comparación y recuperación de código; no constituye copia de la base de datos. Requiere el esquema/RPC de v50, por lo que no debe restaurarse sobre un esquema anterior sin revisión. No se tocaron Meta, credenciales, destinatario ni datos de clientes. No se enviaron mensajes. El funcionamiento integral de esta versión en WhatsApp no fue probado en esta auditoría.
