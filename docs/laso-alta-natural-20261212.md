# Alta natural de clientes — 12/12/2026

Base verificada: whatsapp-interno v60 ACTIVE, SHA256 24f94df0cb3a5f165bbacc691e80c39a840c23f2535a8d27a33595829bf2845e.

Cambio único de producción: clientes-alta.mjs. Reconoce pedidos completos como «Hola Laso, quiero cargar un cliente, por favor», «Necesito registrar un cliente» y «Agregame un nuevo cliente». Pregunta los datos de a uno. Las menciones, negaciones, citas y órdenes mixtas ya no disparan el alta por contener «nuevo cliente».

76 pruebas pasadas: 3 de gramática/confirmación, 55 de receptor firmado/SQL aislado/agenda/listados/deudores, 18 de consultas de carpeta/revocación/audio reenviado/turnos naturales. El receptor utiliza transporte interceptado y transcripciones sintéticas: ningún mensaje, audio privado ni registro de prueba en producción. El recorrido alta → CRM → turno valida correcciones, código anterior inválido, confirmación escrita, cero órdenes al guardar cliente, idempotencia y rollback ante fallo de domicilio/turno.

Solo cambia reconocimiento de intención. Se preservan HMAC, autorización, destino, confirmación y SQL. No cambia esquema, permisos, Caja, Meta ni credenciales. Metadatos: administrador privado activo con agenda.registrar y caja.consultar; sin evidencia de ingreso posterior al ya observado el 12/12 a las 00:29 UTC.

Reversión: desplegar los 16 archivos de supabase/releases/consulta-carpeta del commit 42e6a97, entrypoint index.js, verify_jwt=false (autenticación HMAC existente). Comparar archivos con copia v60 antes de revertir. No requiere reversión de datos ni migración.

Limitaciones: sin prueba real de WhatsApp posterior al despliegue; audio simulado, no evaluación de precisión de Whisper/Groq. Concurrencia PostgreSQL real pendiente por restricción previa de sockets. Pagos siguen fuera de la escritura por WhatsApp; no se habilitan cobros con este cambio. Los cambios de presupuesto del branch base no forman parte del despliegue.

## Publicación verificada

v61 ACTIVE. SHA256 06206507fdfe667bd7cfbe9f16319b33683a7b9b2ef4dec2efb1c879c8769d5e. Los 16 archivos recuperados tras publicar coinciden exactamente con la candidata probada. POST vacío sin firma: HTTP 403, «Firma incorrecta». No se envió ningún mensaje firmado de prueba a producción. Commit de implementación local: 3878ebc.
