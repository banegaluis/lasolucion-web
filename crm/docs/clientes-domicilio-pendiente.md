# Cliente sin domicilio: revisión del CRM

13/12/2026. Se recuperó clientes.js de main antes de modificarlo para conservar la carpeta y los trabajos reales vinculados por ID. La copia local anterior todavía usaba localStorage; esos cambios heredados de main no son una funcionalidad nueva de esta entrega.

Fallo: Editar un cliente sin direcciones actualizaba primero el cliente y después intentaba crear una dirección vacía. Ahora omite esa creación cuando solo se cambian datos del cliente. Si se empieza una dirección, valida calle y número antes de cualquier actualización. Se corrigió también la apertura de Nuevo cliente con selección nula. No se cambiaron servicios, permisos, CSS, HTML ni cálculos financieros.

Prueba: node --test tests/clientes-sin-domicilio-ui.test.cjs tests/alta-cliente-recuperable.test.cjs — 21 pasadas. El módulo completo se ejecuta en VM con DOM y servicios simulados; se dispara listado → Editar → submit, y se comprueban las llamadas de escritura y el ID de cliente de la carpeta entre homónimos. También se cubren dirección parcial, dirección existente y alta nueva. No acredita navegación real de Safari/iPhone ni permisos de la base; esos siguen separados.

Producción consultada: whatsapp-interno v63 ACTIVE, SHA256 ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200. No se desplegó esta modificación del CRM ni se activó alta sin domicilio. Sigue pendiente comprobar concurrencia real CRM/bot y el alcance final de las migraciones candidatas. Sin datos ni mensajes de prueba en producción.

Reversión futura: restaurar clientes.js anterior; no hay migraciones en este cambio. La edición conjunta de datos y una dirección existente conserva las operaciones separadas actuales; este cambio no promete atomicidad para ese recorrido.
