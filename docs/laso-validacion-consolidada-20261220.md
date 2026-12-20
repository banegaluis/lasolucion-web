# Validación consolidada — 20/12/2026

Revisión candidata auditada en GitHub: `97ce71f4545050c90a19825df9cd97c262ec0ff0`, rama `feat/contacto-sin-domicilio-20261212`.

`node scripts/probar-candidata-alta.mjs` terminó con código 0: **196 pruebas aprobadas**, cero fallos, cancelaciones u omisiones. Incluye las ampliaciones recientes de reversión/reinstalación del RPC y respuestas fallidas o malformadas desde el receptor firmado. Los servicios externos están simulados y SQL usa bases sintéticas aisladas; no acredita WhatsApp real.

Se intentó la prueba nativa en el nuevo contexto de ejecución, sin escalación ni cambiar su configuración: `LASO_TEST_COORDINACION_PROPUESTA=1 node --test tests/concurrencia/contactos.test.mjs`. PostgreSQL 17.7 no pudo crear su socket Unix privado (`Operation not permitted`). Salida 1; **ningún escenario de concurrencia ejecutado**. No es un fallo funcional demostrado de la candidata ni una prueba aprobada. No se ensayaron puertos alternativos, bases externas o cambios de permisos. El clúster temporal fue eliminado por el cierre del harness.

Supabase sigue con `whatsapp-interno` ACTIVE v64, hash `ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`. No se desplegó ni se modificó producción.

Para liberar la candidata falta ejecutar satisfactoriamente la prueba multiconexión en un entorno normalmente autorizado que permita PostgreSQL local, revisar/aplicar las dependencias SQL y privilegios previamente diagnosticados y verificar la versión y comportamiento publicados. Las 196 pruebas no sustituyen esas condiciones. Se mantiene pendiente la prueba integral real de WhatsApp.
