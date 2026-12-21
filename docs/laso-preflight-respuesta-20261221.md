# Contrato de respuesta previo al despliegue — 21/12/2026

El preflight de solo lectura ahora exige retorno JSONB escalar para las cuatro RPC de la candidata. Una función existente con permisos correctos pero retorno text o SETOF JSONB ya no pasa todos los controles. Este cambio agrega cuatro controles: el total pasa de 18 a 22.

Prueba aislada con PGlite: se crearon stubs con retorno text y SETOF JSONB y ambos fueron detectados como incompatibles; JSONB escalar fue aceptado. También se conservan las comprobaciones de funciones ausentes, sobrecargas, privilegios y search_path. `node --test tests/sql-aislado/contactos-preflight.test.mjs`: una prueba contenedora aprobada, cero fallos u omisiones. `git diff --check` aprobado.

El catálogo solo verifica el tipo declarado. No demuestra que el JSON incluya un cliente_id válido: esa comprobación permanece en el receptor, con las pruebas de la revisión 24626cc. No valida el comportamiento de los stubs ni concurrencia. No se ejecutaron RPC ni cambios en producción. No se repitió la suite completa: solo cambian el preflight, su prueba y documentación. El bloqueo multiconexión y las dependencias SQL siguen pendientes.
