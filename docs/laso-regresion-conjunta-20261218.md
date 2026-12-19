# Regresión conjunta de candidata — 18/12/2026

Ejecutar desde el repositorio: `node scripts/probar-candidata-alta.mjs`.

El script fija la candidata `consulta-carpeta`, enumera explícitamente 24 archivos de pruebas y devuelve el código de salida del proceso Node. Una interrupción o error al iniciar devuelve fallo. No instala dependencias, inicia PostgreSQL nativo, consulta producción ni despliega. Requiere Node y las dependencias PGlite del entorno aislado ya instaladas. Las pruebas de unicidad y coordinación usan bases efímeras separadas: no se instalan juntas en una misma base.

Resultado observado tras incorporar las últimas pruebas de identidad, revocación y coordinación: **178 pruebas pasadas, 0 fallidas, 0 canceladas y 0 omitidas**. Proceso finalizado con código 0. Incluye receptor firmado con transcripción sintética, alta independiente, preservación del turno, correcciones, confirmaciones, rollback SQL, permisos, clientes/deudores, revocación de Caja y respaldo experimental.

Esto no añade funcionalidades a la versión publicada. Los seis escenarios multiconexión preparados se excluyen expresamente porque su ejecución sigue pendiente en un entorno autorizado con sockets. Tampoco acredita WhatsApp real, transcripción de audio real, Safari/iPhone ni restauración SQL de memoria.

Metadatos consultados el 18/12: whatsapp-interno v64 ACTIVE, hash ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200. Rama remota de partida 0704ea4ddcba654cb50b73f02d0c45bb6eb494b4. No hubo cambios en datos reales ni envíos. Siguen pendientes dependencias SQL/permisos, carrera de revisión del borrador y validación de concurrencia antes de publicar alta → turno.
