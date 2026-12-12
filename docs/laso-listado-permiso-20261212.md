# Listado privado: ruta única con autorización — 12/12/2026

Base verificada: v61 ACTIVE, SHA256 06206507fdfe667bd7cfbe9f16319b33683a7b9b2ef4dec2efb1c879c8769d5e. Código remoto base ef3e636622216447f829823ae61eaf35a195794e.

Hallazgo: tipoCliente conservaba un reconocimiento amplio de consultas de clientes; gestionarCliente listaba hasta 20 nombres mediante GET directo con service_role. El receptor exigía número privado y agenda.registrar, pero esa ruta no exigía clientes.consultar ni perfil administrador activo mediante la RPC nueva. No se inspeccionaron mensajes privados ni se estableció que alguien utilizara esa ruta.

Corrección: retirar el reconocimiento antiguo y hacer que una invocación directa de tipo listar no acceda a la red. Las variantes completas consultar/consulta/consultame/mostrame/listar/ver/revisar/revisa clientes pasan por pedidoListado y laso_listar_clientes, con administrador activo, permiso explícito, identidad/versión y autorización reevaluada antes de responder. Se conserva paginación de 10 filas por página y solo N°/Cliente. Citas, negaciones y órdenes mixtas no reconocidas. No se asignan permisos.

65 pruebas pasadas: receptor firmado texto/transcripción sintética, falta de permiso, revocación entre lectura y respuesta, destino fijo, HMAC, reenvíos, deduplicación, paginación, SQL aislado, altas naturales, alta → CRM → turno, rollback de fallos, agenda, carpeta y deudores. Todos los accesos de negocio del receptor de listado están restringidos por aserción a las RPC previstas; GET directo a clientes hace fallar la prueba. Prueba adicional de llamada antigua directa: cero accesos a red.

Metadatos reales: laso_listar_clientes STABLE, SECURITY INVOKER; anon/authenticated sin EXECUTE y service_role con EXECUTE. No se modificó esquema, permisos, datos reales ni Caja. No se enviaron mensajes de prueba.

Reversión técnica: los 16 archivos del commit remoto ef3e636622216447f829823ae61eaf35a195794e en supabase/releases/consulta-carpeta permiten restaurar v61. Advertencia: esa reversión reintroduciría la ruta antigua; preferir corregir hacia adelante o deshabilitar el listado manteniendo su autorización antes que restaurar el defecto. No requiere migración ni restauración de datos.

Limitaciones: voz simulada; sin conversación real de WhatsApp verificada para este cambio. Correcciones naturales de campos del alta pospuestas para atender este defecto de autorización. Pagos siguen sin escritura en Caja desde WhatsApp.


Publicación verificada: v62 ACTIVE, SHA256 5fce14b4d4dbdd52cdf0ca39670219dd0a5c913a3ee6efa69ef4317e93f028a5. Los 16 archivos recuperados coinciden con los probados. POST vacío sin firma: 403 «Firma incorrecta». Código remoto b774fa59a34201eaa8b730ed28983b5642ac2df3 verificado por lectura. Reversión v61 disponible según el apartado anterior.
