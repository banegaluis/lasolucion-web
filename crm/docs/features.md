# Funcionalidades y estado

## Usuarios internos online — 02/10/2026

- Usuarios lista y crea cuentas reales mediante una función de servidor. Permite
  administrador, colaborador y técnico; clientes sin login por decisión de Luis.
- Alta de técnico con vínculo automático; sesión con técnico real y órdenes bajo RLS.
- Edición online de perfil, rol y estado; email inmutable y recuperación de clave
  mediante el login. Se elimina la prueba de acceso por suplantación local del módulo conectado.
- Aplicadas protección contra autoascenso de rol y restricción de vínculos técnicos;
  un técnico desactivado pierde el acceso a sus órdenes aunque conserve el token.
- Verificación automatizada y pruebas SQL revertidas. Falta el recorrido con sesión
  real en iPhone. Detalles y límites: `docs/USUARIOS_INTERNOS.md` en la raíz del repositorio.

Actualizado: 28/09/2026. Base de esta etapa: `5d49df9`.

## Circuito operativo

- Configuración de Supabase restaurada con clave publicable. Los datos siguen sujetos a Auth y RLS.
- Login con email para la versión conectada; las cuentas locales de demostración no habilitan trabajo online. Se conserva la compatibilidad local si no existe configuración.
- Nueva Orden utiliza los servicios existentes de clientes y órdenes.
- Dashboard consulta órdenes remotas y comparte su transformación con el listado. No usa datos locales como alternativa ante errores. Incluye carga, error y reintento.
- Métricas: separa canceladas de terminadas; solo órdenes activas sin técnico requieren asignación; una orden sin fecha no se considera atrasada.
- Resumen administrativo consulta perfiles pendientes y técnicos activos en Supabase; muestra dato no disponible si falla la consulta.
- Reprogramación revisa cruces excluyendo la propia orden y las asignadas a otro técnico. Conserva la confirmación explícita de superposición existente.
- Búsqueda de clientes corregida: un texto sin dígitos ya no coincide con todos los teléfonos.
- SDK de Supabase fijado en 2.117.2; se permite reintentar una descarga fallida.

## Validación realizada

- `node --test tests/circuito-operativo.test.cjs`: 7 pruebas automatizadas.
- Sintaxis JavaScript y revisión de cambios.
- Consulta real de permisos: el rol anónimo no puede leer órdenes; el rol administrador puede leer las 6 órdenes existentes.
- Prueba transaccional de alta de cliente, dirección, orden, cambio de estado e historial bajo el rol autenticado del administrador. Rollback completo; no se agregaron trabajos de prueba permanentes. Esto valida la base, no el login ni el circuito de navegador.

## Pendiente para cerrar el hito

- Iniciar sesión real desde el teléfono y verificar Nueva Orden → agenda → dashboard → recarga.
- Revisión visual móvil/escritorio. El navegador de pruebas no pudo instalarse en este entorno (descarga inválida).
- Recuperar referencias `dashboard1.png`, `dashboard_metricas..png` y menú citadas por AGENTS: faltan en este repositorio. Se revisó `dash_ejecutivo2_menuplegado.png` y se conservaron los estilos existentes.
- Alta de cliente + dirección aún se hace en dos operaciones; falta atomicidad e idempotencia frente a fallos de red.
- Completar autorización y sincronización de módulos de usuarios/técnicos que todavía contienen comportamiento local.
- Revisar políticas de edición de perfil antes de habilitar otros roles: actualmente permiten actualizar el perfil propio, incluido el rol, si existe ese perfil. Hoy solo se verificó un administrador.
- Presupuestos/PDF, WhatsApp y voz siguen pendientes; no se simulan como integrados.

## Cierre de guardado confirmado — 28/09/2026

- Crear y editar comparten el cierre del formulario después de una escritura confirmada. Se eliminaron las consultas de detalle redundantes previas a recargar el listado.
- Una falla posterior de lectura no se presenta como error de escritura: se confirma el guardado y se indica recargar el listado sin volver a crear la orden.
- El botón queda bloqueado durante el cierre; siempre se libera al terminar. El listado también libera su bloqueo ante excepciones y permite reintentar.
- Si falla la escritura, se conservan los campos para corregir o reintentar y no se informa éxito.
- Validación: `node --test tests/*.test.cjs`, 13 pruebas aprobadas (7 existentes + 6 de regresión). Servicios simulados, sin escrituras en producción. Sintaxis y diff verificados.
- Límite: esto no implementa idempotencia de servidor ni atomicidad cliente/dirección/orden; una respuesta de escritura perdida sigue requiriendo conciliación. Pendientes la sesión real en móvil y la publicación aprobada.

## Reintento de alta en la misma pestaña — 28/09/2026

- Antes de insertar una orden, se conserva en `sessionStorage` un UUID v4 y el payload original, separados por proyecto y usuario de Auth. No se guardan claves ni tokens. La clave primaria existente impide insertar dos filas con ese UUID.
- Si se pierde la respuesta, el siguiente Guardar ofrece recuperar el envío original antes de validar el formulario o volver a resolver/crear el cliente. Funciona también después de recargar la misma pestaña.
- Primero consulta por UUID y creador; si ya existe, devuelve esa orden. Si no existe, inserta el mismo UUID y payload. Ante conflicto de unicidad, consulta de nuevo; no hace upsert ni modifica una orden existente.
- Un envío incierto no admite otros datos hasta resolverlo. La recuperación pide confirmación con trabajo, fecha y hora; los cambios posteriores del formulario no se envían. Rechazar conserva los campos sin crear nada.
- Se elimina el registro al confirmar el guardado. Contiene temporalmente datos de contacto/domicilio del envío en esa pestaña. Si el almacenamiento falla o está corrupto, se bloquea un nuevo envío sin descartar el registro previo.
- Auth y RLS siguen vigentes; el creador se toma de la sesión. Se comprobó con consultas de metadatos que `ordenes.id` es UUID con clave primaria y que sus triggers no reemplazan ese ID. No se cambió el esquema ni se escribieron datos de producción.
- Validación: 27 pruebas automatizadas aprobadas. Nuevos casos: respuesta perdida, recarga, corte antes de llegada, conflicto concurrente, datos cambiados, cuentas distintas, sesión ausente, almacenamiento bloqueado/corrupto, rechazo SQL, lectura fallida, identidad suministrada por llamador y recuperación desde formulario vacío.
- Alcance: protección por envío en la misma pestaña mientras se conserve `sessionStorage`. No deduplica cargas independientes en otros dispositivos/pestañas; cerrar la pestaña o borrar sus datos puede perder la recuperación. No resuelve atomicidad ni respuesta perdida durante el alta previa de cliente/dirección. Sigue pendiente la prueba real con sesión en iPhone y la publicación aprobada.

## Alta recuperable de cliente y dirección inicial — 28/09/2026

- El servicio compartido por Clientes y Nueva Orden conserva UUID separados para cliente y dirección inicial antes de escribir. Un reintento consulta los registros existentes y completa solo lo faltante con los mismos identificadores, sin upsert ni cambios en otras direcciones.
- El registro pendiente se separa por proyecto/cuenta en sessionStorage y contiene temporalmente los datos originales; se elimina después de leer el cliente con su dirección confirmada. Una falla de lectura final conserva la recuperación.
- La detección de duplicados sigue activa para altas nuevas; no confunde el cliente creado parcialmente por ese mismo envío con un duplicado ajeno. Hay bloqueo de altas concurrentes dentro del módulo.
- Si cambiaron los datos, Clientes y Nueva Orden ofrecen recuperar el alta anterior mediante confirmación. En Nueva Orden, la recuperación de otros datos selecciona el cliente original y detiene el guardado para que se revise antes de continuar.
- Validación: 40 pruebas automatizadas aprobadas. Trece nuevas cubren cortes antes/después de ambas inserciones y lectura final, recuperación tras recarga del servicio, cambios de datos, permisos, almacenamiento, sesión/cuenta, concurrencia y duplicados nuevos. Consultas reales de metadatos confirmaron UUID/PK y políticas; ninguna escritura en producción.
- Límites: sigue siendo una secuencia de dos escrituras, no una transacción atómica. Un cliente puede quedar temporalmente sin dirección hasta recuperar el envío. Se necesita conservar los datos de la pestaña. Tras recargar, se reingresan datos válidos para llegar a Guardar; no hay restauración automática del formulario vacío. Edición de clientes y agregado de direcciones adicionales no están cubiertos por esta recuperación. Pendientes prueba real en iPhone y publicación.

## Recuperación de contraseña — 28/09/2026

- El login conectado incorpora “¿Olvidaste tu contraseña?” y abre una ventana propia para ingresar el email y enviar el enlace, sin depender del campo de usuario del login.
- El envío usa Supabase Auth `resetPasswordForEmail` con retorno a `crm/recuperar-clave.html`; el mensaje no revela si el email existe.
- La pantalla de recuperación valida la sesión creada por el enlace, exige confirmación de la nueva clave y actualiza la contraseña con `updateUser`.
- Después del cambio se cierra la sesión de recuperación y se vuelve al login con confirmación visible.
- Se reutilizan los estilos y servicios de Auth existentes; no se guarda ninguna contraseña en localStorage ni en el repositorio.
- Para producción, la URL `https://banegaluis.github.io/lasolucion-web/crm/recuperar-clave.html` debe estar admitida en la configuración de Redirect URLs de Supabase Auth; si el proveedor ignora un redirect no autorizado, hay que agregar esa URL en Auth > URL Configuration.

## Agenda compartida: refresco y permisos — 28/09/2026

- Refresco de datos cada 30 segundos con la agenda visible y conexión, al volver a la pestaña y al recuperar internet. Se consulta nuevamente Supabase con la sesión actual; no se comparten datos locales entre equipos.
- Antes del refresco se vuelve a verificar el perfil operativo. Si se revoca el acceso, se vacían los eventos. Un error de carga elimina datos anteriores de memoria. Las respuestas atrasadas no reemplazan el estado más reciente.
- 43 pruebas automatizadas aprobadas, incluidas tres sobre refresco, pestaña oculta/sin conexión y acceso revocado.
- Se verificó que la política de UPDATE de perfiles permite modificar rol/estado/activo propios. Se preparó `docs/sql/proteger_perfiles.sql` y se probó en transacción revertida: nombre editable, rol/estado/activo rechazados para un no administrador.
- La revisión automática de aprobación rechazó aplicar esa corrección en producción porque requiere autorización específica de cambios de permisos. NO está aplicada. No se habilitó el login de técnicos ni se crearon usuarios nuevos. Los roles operativos actuales siguen admin/colaborador.
- Pendientes: autorización para aplicar la corrección, pruebas reales con cuentas por rol y equipos separados, habilitación controlada de técnicos, actualización de roles locales y protección frente a dos ediciones simultáneas. No presentar esta entrega como multiusuario completamente terminado.

## Agenda: conservar el horario consultado — 29/09/2026

- Las actualizaciones automáticas y los filtros del mismo período conservan el desplazamiento horario del usuario. El enfoque inicial se realiza una sola vez por vista/período, y vuelve a habilitarse al cambiar de día, semana o tipo de vista.
- Un desplazamiento pendiente se descarta si llegó una consulta posterior, para evitar saltos por respuestas atrasadas.
- Validación automatizada: refrescos repetidos, cambio de período/vista, respuesta superada antes del render y recuperación después de una consulta fallida. No se modificaron permisos ni datos de producción. Pendiente comprobación en iPhone con sesión real.


## Recuperación de contraseña: destino público — 30/09/2026

- Las solicitudes iniciadas desde `localhost`, `127.0.0.1`, IPv6 local o un archivo de la computadora usan como retorno la pantalla pública `https://banegaluis.github.io/lasolucion-web/crm/recuperar-clave.html`.
- En la web publicada y en un futuro dominio propio se conserva el mismo origen válido, eliminando parámetros y fragmentos anteriores.
- El mensaje de confirmación aclara que el enlace recibido debe abrir la web de La Solución.
- Esto prepara el destino correcto, pero Supabase Auth todavía debe admitir la URL pública en **Redirect URLs**. Si no está admitida, Supabase puede reemplazarla por su **Site URL**, que anteriormente apuntaba a localhost.
- No se modificaron usuarios, contraseñas ni configuración de producción. Pendiente: comprobar un email real desde el iPhone y confirmar el cambio de clave completo.

## Agenda: borrador de orden por voz — 01/10/2026

- La agenda incorpora “Dictar” para capturar o escribir tarea, cliente, fecha y hora. Reconoce expresiones como hoy, mañana, pasado mañana, días de la semana, fechas numéricas y horas; los cuatro datos se muestran para revisión.
- Los datos faltantes se solicitan en el mismo cuadro. Si el navegador no ofrece reconocimiento de voz, se puede usar el micrófono del teclado o escribir sin perder el flujo.
- Confirmar solo abre Nueva Orden y completa el borrador; no guarda automáticamente. El usuario debe seleccionar/verificar el cliente sugerido y usar “Guardar orden”.
- El acceso reutiliza el permiso de creación de órdenes. Antes de abrir el formulario se bloquea una coincidencia exacta de cliente, tarea, fecha y hora con las órdenes cargadas.
- Validación automatizada del intérprete y del conjunto existente. Pendientes: prueba de dictado real en iPhone, variaciones de lenguaje y duplicados existentes con sesión real. No existe todavía integración con audios de WhatsApp ni procesamiento en servidor.


## Agenda: completar el dictado natural — 03/10/2026

- Corregida la frase reportada desde iPhone: “mañana domingo 10 de la mañana hay que ir al local del Guille en Duarte esguiro 3226”. Se extraen cliente, fecha y hora; la tarea conserva la visita y el domicilio transcrito para revisión, sin corregir ni asociar automáticamente una dirección.
- Se aceptan horas con “de la mañana/tarde/noche”; “de la mañana” por sí solo no asigna la fecha de mañana. Las alturas de domicilios no se interpretan como horarios.
- El texto escrito, pegado o dictado con el teclado se interpreta al recibir input, además de change. Se mantiene la revisión previa y el guardado explícito de Nueva Orden.
- Pruebas Node del intérprete aprobadas. Pendiente repetir el recorrido publicado desde iPhone y comprobar cliente seleccionado y guardado real.

## Presupuestos (07/10/2026)

- Formulario para roles con `presupuestos.editar`: cliente, dirección opcional, rubro, alcance, fecha, conceptos, cantidades, precios y condiciones.
- Total automático y vista previa con marca La Solución; impresión / Guardar como PDF mediante el navegador.
- Borrador manual por usuario en este navegador, sin guardado en Supabase ni historial compartido.
- Ejemplo de Arre Taquería por $80.000 disponible para cargar.
- Pendiente: validar impresión/compartir en iPhone real y conectar presupuestos e ítems a Supabase.

## Caja y movimientos

- Carga con dictado del teclado → interpretación conservadora → edición → confirmación.
- Cobros, gastos, saldos pendientes y cobros parciales, retiros/aportes personales y transferencias.
- Relaciones explícitas con cliente y orden; resumen por período sin presentar flujo como ganancia.
- Solo administrador activo; Tabla nueva y RLS aplicados el 17/10/2026. Guardado, cobro parcial, bloqueo de sobrecobro y restricciones de acceso comprobados mediante transacción revertida.
- Sin WhatsApp conectado, conciliación histórica ni prueba real en Safari todavía. Ver [Caja](caja.md).

## Configuración: accesos del bot

- Panel exclusivo de administrador con número, persona/rol del CRM, estado y permisos granulares.
- Confirmación de cambios, revocación, protección frente a edición concurrente e historial automático.
- Vista de actividad filtrada; sin actividad ficticia. La conexión WhatsApp sigue pendiente.
- Base con RLS aplicada; pruebas de permisos e historial aprobadas. Ver [Accesos del bot](bot-accesos.md).

### Laso — corrección de horarios en desarrollo (9/11/2026)
El intérprete de borradores rechaza horarios numéricos inválidos y exige aclaración cuando encuentra horarios distintos. Evita convertir «10:75» en «10:00». Solo en rama de desarrollo; sin webhook, escrituras ni envíos. Ver `laso-secretario-roadmap.md`.

### Laso — franjas horarias en desarrollo (10/11/2026)
El intérprete convierte «3 de la tarde» a 15:00 y evita tomar «de la mañana» como el día siguiente. Pide aclaración en franjas ambiguas o contradictorias. Incluye 15 pruebas nuevas; continúa sin integración al webhook, sin ejecución ni envíos. Detalle y límites en `laso-secretario-roadmap.md`.

### Laso — preparación de revisión interna (11/11/2026)
Nuevo módulo puro que agrupa preguntas por datos faltantes y prepara un resumen de agenda/recordatorios. No acepta confirmaciones, no guarda ni envía mensajes. Incluye 8 pruebas nuevas; queda pendiente el circuito con estado y aprobación vinculada al borrador. Detalle en `laso-secretario-roadmap.md`.

### Laso — sesión versionada de simulación (12/11/2026)
El nuevo módulo de sesión invalida la confirmación simulada ante correcciones y rechaza referencias a versiones viejas u otros borradores. Incluye 9 pruebas nuevas; no autentica, persiste, guarda turnos ni envía mensajes. Confirmación real e integración siguen pendientes. Ver `laso-secretario-roadmap.md`.

### Laso — cancelación interna en simulación (13/11/2026)
Se puede cancelar un borrador con su identificador y versión vigentes. La cancelación revoca la confirmación simulada e impide nuevas correcciones o confirmaciones; repetirla no cambia el resultado. Cinco pruebas nuevas. Sin integración, persistencia ni efectos externos; vencimiento pendiente. Ver `laso-secretario-roadmap.md`.

### Laso — vencimiento de borradores en simulación (14/11/2026)
La sesión verifica un plazo configurable al consultar o actuar: vencida, revoca confirmación y bloquea cambios. Corregir no renueva el plazo. Incluye 6 pruebas nuevas; 15 minutos es el valor provisional de simulación. No implica integración, despliegue ni guardado real. Ver `laso-secretario-roadmap.md`.

### Laso — control de acceso aislado (15/11/2026)
Nuevo adaptador que revalida permisos en cada operación sobre la sesión y bloquea otros remitentes, revocación, reasignación o cambio de versión, sin devolver el borrador denegado. Seis pruebas nuevas con autorizador simulado. No es autenticación desplegada ni integración con servicios reales. Ver `laso-secretario-roadmap.md`.

### Laso — filtro de entrada coherente (16/11/2026)
Se corrige el descarte de «Agendame» y «Programame» (con o sin tilde), reutilizando la regla del intérprete. Siete pruebas nuevas incluyen recorrido local con firma, destino, permisos y borrador. No implica recepción real de WhatsApp ni despliegue; duplicados persistentes siguen pendientes. Ver `laso-secretario-roadmap.md`.

### Laso — deduplicación dentro del lote (17/11/2026)
Se omiten eventos repetidos después de su primera inserción resuelta en el mismo lote. Prueba sintética: 50 copias producen 1 consulta de permiso y 1 intento de guardado, 98 % menos llamadas. Cinco pruebas nuevas. La unicidad entre solicitudes continúa dependiendo de la base y no se verificó en producción. Ver `laso-secretario-roadmap.md`.

### Laso — regresión HTTP sin servicios reales (18/11/2026)
Se agregan seis escenarios de prueba del manejador existente con almacenamiento simulado: apagado, firma inválida, permiso denegado, reintentos concurrentes, fallo temporal y revocación. No cambia el comportamiento funcional ni demuestra unicidad en PostgreSQL real. Ver `laso-secretario-roadmap.md`.

## Laso: aclaración de fechas múltiples — 19/11/2026
- El intérprete aislado pide una única fecha cuando reconoce varias menciones en un pedido; no elige automáticamente la primera. Mantiene rechazo de fechas imposibles y distingue «de la mañana» de una fecha relativa.
- 180/180 pruebas locales aprobadas, 7 nuevas. No habilita guardado, envíos ni conexión con WhatsApp; sin cambios de dashboard. Alcance y límites en `laso-secretario-roadmap.md`.

## Laso: recorrido de aclaración con permisos — 20/11/2026
- Cuatro regresiones integradas cubren fechas ambiguas, corrección, confirmación versionada, revocación y vencimiento a través del adaptador de acceso aislado.
- Suite local: 184/184 aprobadas. Solo pruebas y documentación; sin nuevos comportamientos operativos, persistencia, conexión Meta o cambios visuales.

## Laso: completar hora pendiente — 21/11/2026
- Sesión y adaptador aislados admiten `completarHora` con respuesta estricta HH:MM de 24 horas. Conserva el pedido, incrementa versión y exige confirmación; no renueva el vencimiento.
- 191/191 pruebas locales aprobadas, 7 nuevas. En el ejemplo de prueba, respuesta de 5 caracteres frente a reenviar 53 (48 menos). No está conectado al webhook ni al CRM; sin medición de tiempo real.

## Laso: completar fecha pendiente — 22/11/2026
- `completarFecha` acepta una fecha válida DD/MM/AAAA en el circuito aislado, conserva los demás datos y exige confirmar la versión nueva. Comparte protecciones con `completarHora`.
- 199/199 pruebas locales aprobadas, 8 nuevas. Ejemplo: respuesta de 10 caracteres frente a reenviar 53. Sin conexión WhatsApp, guardado CRM ni cambios visuales.

## Laso: aislamiento de clientes — 23/11/2026
- Prioridad explícita de Luis: secretario exclusivamente interno; no responder ni enviar recordatorios, presupuestos o mensajes automáticos a clientes. La atención automática/catálogo no forma parte de la activación de Laso.
- Tres regresiones HTTP nuevas verifican clientes con comandos, suplantación textual y audio; lotes mixtos; saludos y consultas comerciales. 202/202 pruebas locales aprobadas. Sin nuevas funciones de envío ni cambios de producción.

## Laso: conflictos de guardado y reintentos — 24/11/2026
- El receptor ignora duplicados solo por `evento_id`, conserva el borrador previo y deja de tratar cualquier error de unicidad como éxito. Otros conflictos devuelven 503 sin detalles privados.
- 204/204 pruebas locales aprobadas (2 nuevas); mismo número de llamadas por intento. Contrato PostgREST verificado con un doble, pendiente de base aislada real. Sin activación, envíos a clientes, cambios visuales ni datos reales. Ver `laso-secretario-roadmap.md`.

## Laso: validación compartida de identidad — 25/11/2026
- Receptor y adaptador de revisión rechazan identificadores vacíos/de tipo incorrecto y versiones fuera del entero positivo admitido por el almacenamiento. Validación reutilizada, sin nuevas llamadas de red.
- 208/208 pruebas locales aprobadas (4 nuevas); matriz de 17 autorizaciones inválidas sin intentos de inserción. Sin cambios de CRM, dashboard ni configuración desplegada. Alcance y pendientes en `laso-secretario-roadmap.md`.

## Laso desplegado: corrección de horarios — 25/11/2026
La propuesta basada en v19 evita conservar fin/duración antiguos al corregir datos inválidos y exige aclaración ante fin y duración simultáneos. Seis regresiones nuevas; 214 pruebas locales pasan. Fuente desplegable y rollback separados del receptor histórico del PR; ver `laso-v20.md`.

## Laso: frontera privada en recepción — 25/11/2026, 11 h
El receptor desplegable descarta cualquier remitente distinto del operador personal antes de consultar autorización o insertar borradores, incluso si otro número recibiera permiso accidentalmente. Cinco pruebas nuevas: 219/219 aprobadas. Se conserva la corrección de fechas encontrada en v21. Ver `laso-frontera-privada.md`.

## Laso: confirmar con texto exacto — 25/11/2026, 14 h
Altas y turnos comprueban el texto escrito y su código antes de llamar a la confirmación SQL. Mensajes alterados reciben la instrucción exacta; audio no confirma. 225/225 pruebas locales aprobadas, seis nuevas. Ver `laso-confirmacion-exacta.md`.

## Laso: ensayo SQL aislado de alta y rollback — 25/11/2026, 15 h
Se agregó un arnés PostgreSQL en memoria: comprueba alta, idempotencia, rollback por error de orden y bloqueos de confirmación/vencimiento/ocupación. 232 resultados de prueba aprobados en total. Sin cambios a v23 ni datos productivos. Alcance y límites: `laso-transacciones-aisladas.md`.

## Laso: transacciones de turnos existentes — 25/11/2026
Ocho escenarios SQL aislados nuevos verifican confirmación idempotente, rollback después de insertar la orden, reintento y rechazo de identidad/evento/datos inválidos; comprueban superposición y límites contiguos. Suite: 241/241 resultados aprobados, incluidos grupos padre. Sin cambios del despliegue v23 ni datos reales. Límites y reproducción: `laso-transacciones-aisladas.md` y `tests/sql-aislado/README.md`.

## Laso: arnés de concurrencia preparado — 25/11/2026, 17 h
Se agregó un ensayo PostgreSQL nativo con conexiones independientes para duplicados, superposición y revocación durante espera. Ejecución bloqueada por prohibición de sockets del entorno: cero escenarios concurrentes ejecutados. Suite anterior repetida: 241/241 aprobados. Sin cambios productivos a v23. Ver tests/concurrencia/README.md y laso-transacciones-aisladas.md.

## Laso: autorización SQL real aislada — 25/11/2026, 20 h
Se prueban identidad autorizada y seis denegaciones con bot_autorizar real: revocación, versión antigua, permiso retirado, perfil inactivo, rol cliente y suspensión. 249/249 resultados aprobados; no incluyen concurrencia. La versión productiva permanece v23, sin cambios. Ver laso-transacciones-aisladas.md.

## Laso: propuesta conversacional de reprogramación — 25/11/2026, 21 h
Núcleo local para «Pasá la orden #42 para mañana a las 10» y «Mejor a las 11»: conserva duración/contexto, muestra antes/después y descarta propuestas ambiguas, vencidas, ajenas o superpuestas. Nueve escenarios nuevos; suite completa 258/258. No conectado al webhook ni al guardado: v23 permanece sin cambios. Alcance en laso-edicion-agenda.md.

## Laso: confirmar la propuesta vigente de edición — 25/11/2026, 22 h
Adaptador local de conversación: correcciones renuevan el código, confirmación exacta propia de edición, revalidación de contexto y descarte de sesión tras validar. Siete pruebas nuevas; 265/265 resultados. Devuelve intención, no guarda; persistencia atómica, RPC y conexión WhatsApp pendientes. v23 sin cambios. Ver laso-edicion-agenda.md.

## Laso: persistencia propuesta de edición — 25/11/2026, 22:56 h
Prototipo SQL aislado con comparación de revisión: evita sobrescrituras atrasadas y conserva una revisión al cancelar. Seis escenarios nuevos, suite 272/272 contando grupos. Autorización/integración/consumo transaccional pendientes; no es una migración desplegada. v23 sin cambios. Ver laso-edicion-agenda.md.

## Laso: invalidación de contexto incompleto o cambiado — 26/11/2026
Edición conversacional descarta sesiones incompletas y detecta cambios de cliente, domicilio y título además del horario/estado. Tres regresiones reproducidas y corregidas; 275/275 pruebas. Solo prototipo, v23 sin cambios. Ver laso-edicion-agenda.md.

## Laso: sesión de edición ligada al acceso — 26/11/2026, 01 h
Prototipo SQL aislado exige permiso agenda.editar, único número privado, versión y evento de texto del mismo acceso. Cinco escenarios nuevos; 281/281 resultados contando grupos. No desplegado: consumo de eventos y guardado de orden pendientes. Ver laso-edicion-agenda.md.

## Laso: eventos idempotentes para sesión de edición — 26/11/2026, 02 h
Prototipo SQL guarda resultado por evento; reintentos idénticos no reemplazan sesión, reutilización con otro contenido se rechaza y un error revierte también el evento. Tres escenarios nuevos; 284/284 resultados. No desplegado ni conectado a edición real. Ver laso-edicion-agenda.md.

## Laso: vencimiento de sesión al persistir — 26/11/2026, 03 h
Prototipo SQL rechaza contexto vencido/futuro, código malformado y estructura incompleta antes de persistir. Dos escenarios nuevos; 286/286 resultados. No desplegado; v23 sin cambios. Ver laso-edicion-agenda.md.

## Laso: correcciones sin renovar vigencia — 26/11/2026, 04 h
Prototipo SQL conserva creada y exige código nuevo al corregir contexto activo. Falla reproducida y corregida; dos escenarios nuevos, 288/288 resultados. No desplegado; v23 permanece sin cambios. Ver laso-edicion-agenda.md.

## Laso: reprogramación transaccional aislada — 26/11/2026, 05 h
Función propuesta confirma texto exacto, compara orden original, verifica horario y actualiza orden/auditoría/consumo juntos. Reintento no duplica; error de auditoría revierte todo. Seis escenarios nuevos; 295/295 resultados. No desplegado ni integrado a WhatsApp; concurrencia y esquema completo pendientes. Ver laso-edicion-agenda.md.

- **Laso / edición de agenda (prototipo, 26/11/2026):** corregida comparación de contexto recuperado desde JSONB; prueba integrada de conversación, corrección de horario, sesión autorizada y confirmación SQL con reintento sin duplicados. Suite local: 298 pruebas pasadas. No desplegado; edición por WhatsApp y concurrencia real pendientes. Ver `docs/laso-edicion-agenda.md`.

- **Laso / regresión integrada de edición (26/11/2026):** tres escenarios adicionales verifican cancelación persistida, bloqueo de correcciones atrasadas, cambios externos y revocación entre conversación y guardado. Suite: 301 pruebas pasadas. Solo pruebas/documentación; edición todavía no desplegada y concurrencia multiconexión pendiente.

- **Laso / coordinador de edición (prototipo, 26/11/2026):** respuestas de propuesta, cancelación y edición condicionadas al resultado SQL; errores de transporte sin éxito ficticio ni reintento automático; duplicados sin mensaje. 308 pruebas pasadas, incluida integración SQL aislada. No conectado al webhook ni desplegado.

- **Laso / conversación de agenda (prototipo, 26/11/2026):** permite corregir solo la fecha conservando la hora de una propuesta vigente, con código renovado y validación de conflictos. 311 pruebas pasadas e integración SQL aislada actualizada. No desplegado; no habilita edición por WhatsApp todavía.

- **Laso / permisos de edición (prototipo, 26/11/2026):** cierre explícito de permisos PUBLIC/anon/authenticated que contempla concesiones directas por defecto. Pruebas con SET ROLE y rechazo 42501; suite completa 315 pasadas. No aplicado a producción ni concedido acceso al bot.

- **Laso / atomicidad de edición (prototipo, 26/11/2026):** exige una fila afectada en orden, auditoría y consumo de sesión; una escritura omitida provoca rollback completo. Cuatro escenarios nuevos; suite de 319 pruebas pasadas. No desplegado.

- **Laso / sesión y deduplicación (prototipo, 26/11/2026):** el guardado exige registrar evento y resultado; una omisión revierte la sesión. Tres regresiones nuevas de fallo y recuperación; 322 pruebas pasadas. No desplegado.

- **Laso / respuestas de edición (prototipo, 26/11/2026):** ocho motivos SQL se traducen en explicaciones concretas y siguiente dato necesario; errores desconocidos conservan resultado incierto. 324 pruebas pasadas, incluida respuesta a cambio externo con SQL aislado. No desplegado.

- **Laso / memoria privada (26/11/2026):** auditados esquema, RLS y ACL existentes; snapshot de RPC y cuatro escenarios aislados de parser→SQL, idempotencia, autorización y rollback. Suite: 329 pruebas pasadas. Receptor v23 sin memoria integrada; activación no verificada, bloqueo previo de despliegue sin eludir. Ver `docs/laso-memoria-auditoria.md`.

- **Laso / privacidad de memoria (26/11/2026):** políticas SELECT reales ensayadas con roles locales; comprobado aislamiento entre administradores y rechazo de escritura/RPC para roles de aplicación. Suite: 331 pruebas pasadas. No acredita JWT/PostgREST productivo ni activa WhatsApp.

### Memoria privada: rollback ante escrituras omitidas (26/11/2026)
- Propuesta SQL `supabase/propuestas/memoria-atomica.sql`: exige una fila en creación/actualización de lista e historial; revierte operaciones incompletas.
- Reproducción local del defecto en snapshot productivo y pruebas de rollback/reintento con regresiones de comandos y RLS para ambas versiones.
- No desplegada; receptor sigue v23. No implica activación de memoria ni resolución de respuesta WhatsApp. Ver `laso-memoria-auditoria.md`.

### Memoria: propuesta y confirmación escrita (26/11/2026)
- Adaptador puro en `laso-privado/memoria-conversacion.mjs`: creación/agregado por texto o transcripción, resumen completo, corrección con código nuevo, cancelación y vencimiento.
- Confirmación escrita exacta vinculada a sesión e identidad; solo devuelve intención, sin RPC ni mensajes. Cambios por índice requieren contenido actual y siguen detenidos.
- Pendientes persistencia/consumo atómico, revalidación SQL e integración al receptor y CRM. No activado. Detalles en `laso-memoria-auditoria.md`.

### Laso: diagnóstico privado de envío (26/11/2026)
- Clasificador de respuesta Meta y transporte conectado al código del receptor: solo estados y códigos numéricos, sin contenido ni secretos.
- Distingue aceptación de entrega; 356 pruebas locales pasadas. No desplegado, producción v23.
- Investigación de falta de respuesta y límites: `laso-diagnostico-respuestas.md`.

### Laso: prueba aislada del webhook completo (26/11/2026)
- Request con HMAC real contra el handler de la rama, red completamente sustituida: autorización, destino fijo, duplicados, revocación, fallos de guardado/envío y modo apagado.
- Documenta que un envío fallido después de guardar evento no se reintenta automáticamente; no es una corrección ni diagnóstico confirmado de producción.
- Sin cambios de runtime ni despliegue. Ver `laso-diagnostico-respuestas.md`.

### Memoria: límite de resumen confirmable (26/11/2026)
- Propuestas completas limitadas a un presupuesto interno de 3.500 unidades UTF-16. Las listas mayores solicitan grupos menores; no se recortan ítems ni se devuelve sesión confirmable.
- Tres regresiones nuevas para listas largas, emojis y tamaño total. Módulo pendiente de integración y publicación; no activo en WhatsApp.

### Memoria: rechazo seguro de sesiones incompletas (26/11/2026)
- Valida texto/propuesta recuperados antes de confirmar y vuelve a aplicar el presupuesto de resumen a sesiones antiguas.
- Reutiliza formato de propuesta; rechaza datos inválidos sin producir intención de escritura. Adaptador no conectado a producción.

### Laso: llamadas REST sin redirecciones (27/11/2026)
- La función REST compartida prohíbe seguir redirecciones en solicitudes a Supabase con credenciales de servicio.
- Dos regresiones del handler prueban política de red y corte sin guardado/envío ante error de redirección. No desplegado; no implica recuperación de WhatsApp.

### Laso: tolerancia a elementos nulos en webhook (27/11/2026)
- Entradas/cambios nulos se ignoran sin interrumpir mensajes válidos del lote firmado.
- Dos pruebas integradas aisladas verifican lote mixto y vacío. Corrección no desplegada; causa de la falta de respuesta aún sin confirmar.

## Laso: corrección breve de listas — 27/11/2026

- El adaptador de memoria admite `Mejor: 4 codos; 1 caño` sobre una propuesta vigente, conservando nombre y acción; renueva el código sin extender el vencimiento. Confirmación escrita obligatoria.
- 377 pruebas locales pasadas, incluidas regresiones de agenda, clientes, SQL y webhook aislado.
- Preparado en desarrollo, sin conexión al receptor activo ni vista CRM. Producción observada v23; no se declara recuperación de WhatsApp. Detalles: `laso-memoria-auditoria.md`.

## Laso: contenido de confirmación sin controles de dirección — 27/11/2026

- Parser de memoria en desarrollo rechaza controles bidireccionales invisibles en nombres, ítems y consultas, sin borrar contenido. También invalida sesiones anteriores que los contengan.
- Cuatro regresiones nuevas; 381 pruebas locales pasadas. Acentos, decimales y emojis compuestos conservados.
- Sin despliegue ni cambios de interfaz. Receptor verificado v23 ACTIVE; WhatsApp real y memoria integrada siguen sin verificar.

## Laso: revalidación de memoria tras esperas — 27/11/2026

- Propuesta SQL de memoria revalida acceso y evento después de ambos bloqueos, evitando reutilizar la autorización anterior a la espera.
- 393 pruebas locales pasadas: doce casos nuevos comparan snapshot/propuesta con cambios de autorización inyectados. No equivalen a concurrencia multiconexión.
- Sin despliegue ni cambios de CRM; receptor v23 ACTIVE. Confirmaciones vinculadas y consumo atómico siguen pendientes.

## Laso: permisos reproducibles de memoria — 27/11/2026

- Script SQL propuesto fija explícitamente EXECUTE: denegado a PUBLIC/anon/authenticated, concedido a service_role. Requiere aplicar definición y permisos en una transacción autorizada.
- Dos regresiones nuevas para instalación limpia y reemplazo con grants previos; 395 pruebas locales pasadas.
- Producción ya restringe esos roles; sin despliegue ni cambio de CRM. Receptor observado v23 ACTIVE.

## Laso: corregir ítems sin cambiar el nombre — 27/11/2026

- Corrección breve de listas conserva el encabezado original y evita renombrar por normalización repetida. Mantiene confirmación escrita, código renovado y vencimiento original.
- Dos regresiones nuevas; 401 pruebas locales pasadas. Adaptador aún aislado, sin despliegue ni cambios visuales.

## Laso: retirar vaciado completo de memoria — 02/12/2026

- Propuesta SQL revoca TRUNCATE al servicio en ambas tablas de memoria; conserva permisos operativos existentes.
- Regresión local bajo service_role y suite de 402 pruebas pasadas. Sin aplicación en producción ni cambios de interfaz.
- Receptor observado ahora v28 ACTIVE; no implica recuperación de WhatsApp ni activación de memoria.

## Laso: aislar identificadores inválidos — 02/12/2026

- Receptor de desarrollo rechaza from/id de tipos no textuales sin interrumpir mensajes válidos del lote; diagnóstico evita coerción de objetos.
- Regresión firmada local con cuatro variantes; 403 pruebas pasadas. No desplegado: receptor observado v28, con diferencias respecto de la rama.

## Laso: tolerancia a metadatos mal formados — 02/12/2026

- Desarrollo: exige phone_number_id textual y omite timestamps objeto para preservar mensajes válidos del lote.
- Dos regresiones nuevas; 405 pruebas locales pasadas. Sin despliegue; versión observada v28.

## Laso: no confirmar agregados vacíos — 02/12/2026

- Parser de memoria rechaza agregados sin ítems útiles antes de pedir confirmación; mantiene creación de listas vacías.
- Tres regresiones nuevas, 413 pruebas locales pasadas. Sin despliegue ni integración nueva al CRM.

## Laso: rechazo explícito de acciones inválidas — 02/12/2026

- Propuesta SQL rechaza acción nula/desconocida antes de bloquear, conservando validación previa de acceso y evento.
- Regresión con y sin lista, sin cambios parciales y con reintento válido; 416 pruebas locales pasadas. No desplegado.

### Laso — preguntas concretas para turnos incompletos (02/12/2026, desarrollo)

El parser identifica los campos ausentes y la respuesta pregunta por ellos sin inferir cliente, domicilio ni duración. Mantiene confirmación escrita y aclara que aún no reúne mensajes separados. Pruebas sintéticas de las 63 combinaciones incompletas; 426 pruebas locales aprobadas. Sin despliegue ni cambios de conexión. Detalle: [turnos y faltantes](laso-turnos-faltantes.md).

### Laso — continuidad de turnos (desarrollo, sin activar)

Adaptador puro para reunir seis datos en mensajes separados, interpretar horas simples y corregir campos sin repetir los anteriores. Cada corrección invalida el código previo; confirmación exacta escrita, vencimiento de 15 minutos y aislamiento por acceso/versión. 434 pruebas locales aprobadas. Pendientes persistencia atómica, resolución inequívoca CRM y conexión al receptor. Detalle: [conversación de turnos](laso-turnos-conversacion.md).

### Laso — unicidad de cliente y domicilio (desarrollo, sin despliegue)

Preparar turnos exige una respuesta de búsqueda completa con conteo exacto: bloquea páginas truncadas o sin total antes de persistir la confirmación. Diez pruebas sintéticas nuevas; 444 pruebas locales aprobadas. No cambia reglas de coincidencia ni activa la conversación. Ver [resolución de identidad](laso-turnos-conversacion.md).

### Laso — inicio de conversación sin cliente inferido (desarrollo)

Un pedido inicial libre ya no se guarda completo como nombre del cliente: pide aclaración y admite la respuesta posterior. Conserva inicio estructurado e invalida el código al reiniciar. Dos regresiones reproducidas y corregidas; 446 pruebas locales aprobadas. Sin activar en WhatsApp. Detalle: [conversación de turnos](laso-turnos-conversacion.md).

### Laso — horarios hablados (desarrollo)

El módulo de conversación interpreta horas con período explícito y fracciones «y media»/«y cuarto», conserva formato numérico y pide aclaración ante frases incompletas. Mantiene corrección con nuevo código y confirmación escrita. 450 pruebas locales aprobadas; sin activación en WhatsApp. Ver [conversación de turnos](laso-turnos-conversacion.md).

### Laso — corrección de cliente sin heredar domicilio (desarrollo)

Cambiar el cliente pide nuevamente su dirección, salvo que se indique explícitamente en el mismo mensaje. Conserva los otros datos e invalida la confirmación previa. Fallo reproducido y corregido; 453 pruebas locales aprobadas. Sin despliegue. Ver [conversación de turnos](laso-turnos-conversacion.md).

### Laso — campos repetidos en pedidos de turno (desarrollo)

El parser pide aclaración ante campos duplicados y deja de elegir silenciosamente el último valor. Incluye repeticiones vacías y variantes de dirección. Dos regresiones reproducidas y corregidas; 455 pruebas locales aprobadas. Sin despliegue. Ver [turnos y faltantes](laso-turnos-faltantes.md).

### Laso — aclaración de horarios nocturnos (03/12/2026, desarrollo)

Evita interpretar «una de la noche» como 13:00. Pide aclaración para una a seis de la noche y descarta el código pendiente ante una corrección ambigua, sin inferir fecha. Dos regresiones verificadas; batería completa de 466 pruebas aprobadas. Sin activación en WhatsApp. Ver [conversación de turnos](laso-turnos-conversacion.md).

### Laso — rechazar preparación de horarios pasados (03/12/2026, desarrollo)

El parser pide una hora futura si el inicio de hoy ya pasó o coincide con el minuto actual, usando la zona de Córdoba. Evita preparar una confirmación que luego vencería en SQL. 468 pruebas locales aprobadas; sin despliegue. Ver [turnos y faltantes](laso-turnos-faltantes.md).

## 03/12/2026 — Agenda inmediata, receptor v36

Desplegado y fuente recuperada verificada: v36 ACTIVE. Paquete en supabase/releases/agenda-inmediata, basado exclusivamente en v35; solo cambian mensajes de ayuda y turnos-confirmacion.mjs. Respaldo completo v35 para reversión. Sin cambios de credenciales, Meta, envío ni SQL.

Turnos para clientes y domicilios existentes: pedido completo en un mensaje, resumen exacto y CONFIRMAR código por escrito. Preguntas específicas de faltantes; rechazo de campos duplicados, inicio pasado y lecturas de identidad incompletas. No incorpora sesiones conversacionales ni eventos personales sin cliente.

Validación: 46 pruebas de módulos y transacciones aisladas, más 1 del paquete completo con red sustituida (preparar/confirmar, HMAC inválido y remitente ajeno). No se creó un turno real ni se envió un WhatsApp; falta validación de un pedido real autorizado.

## 03/12/2026 — Horas habladas en pedidos completos, v37

Receptor v37 ACTIVE y fuente recuperada idéntica al paquete probado. Inicio y fin aceptan, por ejemplo, «tres y media de la tarde» y «cinco de la tarde», mostrando 15:30–17:00 en el resumen. Reutiliza hora-conversacion.mjs; no hay llamadas nuevas a modelos. Horas ambiguas y comandos adicionales se rechazan. Confirmación escrita y RPC transaccional existentes sin cambios.

472 pruebas pasadas; prueba del paquete completo repetida con horas habladas y red sustituida. Cero mensajes externos o registros reales de prueba. No probado por WhatsApp real en esta ejecución. Aún exige seis campos en un solo mensaje y cliente/domicilio existentes; no incorpora continuidad conversacional.

Rollback: paquete de v36 en commit 8c248b77d6704847b4a42869d5a9898a09382b21, directorio supabase/releases/agenda-inmediata (solo archivos js/mjs). No cambia SQL, permisos, secretos ni envío.

## 03/12/2026 — Recuperación de fechas inválidas en conversación (desarrollo)

Corregido un bloqueo del prototipo: una fecha con formato válido pero inexistente o pasada se conservaba y la conversación avanzaba a preguntar horas. Ahora elimina la fecha inválida, pide específicamente una fecha válida y permite contestar sin etiqueta. Una corrección inválida también elimina la fecha anterior y el código; conserva los demás campos y el vencimiento original. No modifica la sesión recibida.

Pruebas nuevas: calendario y fechas pasadas, corrección por texto/transcripción, recuperación sin etiqueta, rechazo del código anterior y años bisiestos. No desplegado: el receptor v37 sigue activo; el prototipo requiere persistencia autorizada y consumo transaccional antes de conectarlo. Sin mensajes, datos reales o cambios de configuración.

## 03/12/2026 — Privacidad de sesiones SQL (prototipo aislado)

Activada RLS sin políticas públicas en sesiones y eventos del esquema privado propuesto. Se mantienen revocaciones PUBLIC y funciones SECURITY INVOKER. Las pruebas con roles sin privilegios demuestran que incluso conceder por accidente USAGE, SELECT, INSERT, UPDATE, DELETE y EXECUTE no permite leer ni modificar sesiones ajenas. No se prueba TRUNCATE ni roles propietarios/BYPASSRLS: RLS no protege contra esos privilegios.

Tres escenarios nuevos con datos sintéticos en PGlite: acceso sin grants, grants accidentales de tabla, y ejecución accidental de reemplazar. Incluye control de conservación de la revisión. No desplegado ni concedido ningún permiso real. v37 continúa activa. Para producción falta definir el rol interno autorizado y sus políticas, integrar persistencia y confirmar órdenes en una única transacción; estas pruebas no sustituyen concurrencia multiconexión.

## 03/12/2026 — Audios reenviados, v38

El receptor omite audios con context.forwarded o context.frequently_forwarded presentes y distintos de false. No los guarda, descarga, transcribe ni utiliza como instrucciones. Sin marca de reenvío o con false conserva compatibilidad. No identifica al hablante: un audio descargado y vuelto a subir puede carecer de marca, limitación explícita.

482 pruebas pasadas, incluidas tres nuevas de omisión, compatibilidad y conservación del resto del lote. v38 ACTIVE y fuente recuperada idéntica al paquete. No enviamos mensajes de prueba ni modificamos datos reales. Único cambio desplegado: core.mjs; sin cambios de secretos, envío, SQL ni permisos.

Rollback: paquete de v37 en commit 0572b71e4e2f472d5d6a76838cbb90285b1dd708, supabase/releases/agenda-inmediata (js/mjs). Sin validación con un reenvío real en esta ejecución. La omisión no envía aviso por WhatsApp.

## 03/12/2026 — Respuestas posteriores a persistencia (desarrollo)

Nuevo adaptador guardarPasoTurno entre conversación y repositorio inyectado: entrega la pregunta/resumen sólo si el repositorio devuelve exactamente revisión anterior + 1. Conflicto o fallo no expone código recién generado ni datos del error. Confirmación validada no consume sesión por separado: devuelve requiere_transaccion sin intención ejecutable, porque falta unir consumo y orden en la misma transacción.

28 pruebas de conversación/integración pasadas, incluidas tres nuevas con PGlite: revisión obsoleta, error al persistir y confirmación sin consumo independiente. No conectado al receptor v38; el repositorio de producción debe reautorizar, deduplicar evento y comparar revisión atómicamente. No prueba concurrencia PostgreSQL multiconexión. Sin cambios de producción, permisos o mensajes.

## 03/12/2026 — Identidad antes de persistir conversación (desarrollo)

Corregido el adaptador: un rechazo del conversador por identidad inválida devolvía sesión null y podía llegar al repositorio como descarte. Ahora valida identidad y pertenencia/versión de la sesión antes de llamar a guardar; tampoco interpreta una lectura incompleta sin campo sesion como sesión vacía. Reutiliza validadores del conversador. La autorización vigente sigue siendo responsabilidad del repositorio transaccional.

32 pruebas pasadas de identidad, conversación y persistencia SQL aislada. Cuatro pruebas nuevas: identidad inválida, sesión de otro perfil/acceso/versión, lectura incompleta y cancelación propia. No desplegado: v38 permanece activa; el adaptador aún no está integrado al receptor. No modifica datos reales ni permisos ni envía mensajes.

## 03/12/2026 — Repositorio autorizado para pasos de turno (prototipo)

Nuevo SQL turno-sesion-autorizada.sql: valida número privado, permiso agenda.registrar, versión y evento de texto persistido. Mantiene bloqueos compartidos de acceso/perfil durante la transacción; valida pertenencia de sesión, tamaño y vencimiento de 15 minutos. Deduplica evento con contenido exacto y guarda resultado junto con revisión CAS; un reintento idéntico no avanza dos veces. Rechaza reutilización con otro contenido, revisión obsoleta y renovación implícita del vencimiento.

7 pruebas aisladas pasadas con autorización SQL y sesiones del conversador: denegación, idempotencia, conflicto, revocación, rollback conjunto e identidad inyectada. Error de variable SQL detectado y corregido durante pruebas.

No desplegado ni integrado al webhook; v38 sigue activa. SECURITY INVOKER, esquema privado, RLS y sin grants nuevos. El prototipo reutiliza almacenamiento de edición sólo en pruebas: separar dominios antes de conectar ambos flujos. Faltan pruebas multiconexión, cancelación/reinicio, política del rol interno, procedencia de audio persistida y confirmación/orden en transacción única. No tratar este borrador como migración lista. Sin datos reales ni mensajes.


### Cancelación y reinicio de agenda: regresión aislada (03/12/2026)

Se agregaron tres escenarios SQL al repositorio autorizado de pasos: cancelación idempotente con mensajes atrasados, reinicio tras cancelación y rollback de cancelación con reintento. La cancelación debe enviarse como SQL NULL, no como el valor JSON `null`; el adaptador de pruebas ahora preserva esa distinción. El registro de sesión conserva su revisión aunque ya no tenga contenido, evitando que un paso viejo reactive el pedido o una cancelación vieja borre el nuevo.

La reproducción de un evento devuelve su resultado histórico y no indica que ese contexto siga vigente; el receptor futuro debe descartar respuestas de revisiones superadas. No se integró todavía el receptor ni se desplegó esta propuesta. Sigue pendiente separar almacenamiento de alta/edición y unir confirmación exacta con creación de orden en una transacción autorizada. Las pruebas usan PGlite aislado; no acreditan concurrencia multiconexión ni WhatsApp real. Producción verificada en v38 ACTIVE, sin cambios de conexión, CRM o datos reales.

Validación de esta revisión: 506 pruebas pasadas, 0 fallidas; incluye 10 pruebas del repositorio autorizado (contenedor y nueve casos). Sin pruebas reales de WhatsApp ni nuevas escrituras en producción.

### Agenda conversacional: paquete listo para habilitar (03/12/2026)
Nuevo paquete `supabase/releases/agenda-conversacional`: preguntas por los seis datos, continuidad entre texto y transcripción, resolución de cliente y domicilio, confirmación escrita existente y cancelación/corrección que invalida códigos anteriores. Persistencia separada de edición en `laso_agenda_privada`; RPC autorizada y revisión CAS. No modifica conexión Meta ni destino privado.
Validación: 515 pruebas locales pasadas, incluido receptor HMAC + PostgreSQL aislado y rollback. La prueba adicional de PostgreSQL nativo multiconexión no pudo arrancar: el entorno prohíbe crear el socket Unix. No constituye una prueba de concurrencia pasada. Estado de despliegue documentado en `laso-agenda-habilitacion.md`.

Actualización verificada: agenda conversacional desplegada en v40 ACTIVE el 03/12/2026; 516 pruebas locales pasadas, coincidencia exacta de los 11 archivos publicados y rechazo HTTP 403 sin firma. Conserva pedidos completos con «Por favor agendame». Sin prueba real de WhatsApp ni pruebas multiconexión ejecutadas; ver `laso-agenda-habilitacion.md`.


### v41 — Recuperación de identidad en conversación (03/12/2026)
Si el CRM no resuelve un domicilio único, la conversación vuelve a esperar ese dato y acepta el alias como respuesta libre. Si no resuelve el cliente, elimina también el domicilio dependiente y pide ambos nuevamente. Conserva trabajo, fecha, horas y vencimiento original; descarta códigos y resúmenes previos. La invalidez de identidades no crea ninguna orden ni elige entre homónimos.
Dos escenarios de integración añadidos: domicilio incorrecto se resuelve con una respuesta libre; cliente incorrecto, con dos. 518 pruebas locales pasadas (0 fallidas). Desplegada v41 ACTIVE y verificados sus 11 archivos contra el paquete probado. Sin cambios SQL, de conexión Meta, credenciales, destino ni interfaz CRM; sin mensajes reales ni datos de prueba en producción. Continúan pendientes WhatsApp real y prueba multiconexión, bloqueada por sockets del entorno en la ejecución anterior.


### v42 — Inicio con saludo natural (03/12/2026)
«hola laso agéndame un turno» inicia las preguntas de agenda en texto y transcripción. Admite coma, tilde y puntuación final; no extrae un cliente de la frase ni trata el pedido únicamente como saludo. 519 pruebas locales pasadas, incluyendo el webhook firmado con la frase exacta del usuario. v42 ACTIVE y sus 11 archivos verificados contra el paquete probado. No se enviaron mensajes reales ni se alteró configuración Meta.


### Corrección de permiso de bloqueo — v42 (03/12/2026)
El primer uso real reportó el mensaje genérico de error. Se reprodujo en producción con `SET LOCAL ROLE service_role` y sólo lectura: SQLSTATE 42501, falta de UPDATE requerido por FOR SHARE en bot_accesos. Las pruebas anteriores ejecutaban el flujo como dueño de las tablas y no detectaron esta diferencia. No había sesiones ni pasos persistidos y no se prepararon turnos en la ventana auditada.
Se aplicó `laso_agenda_bloqueo_columna_minima`: UPDATE limitado a updated_at, sin permiso sobre id, número, perfil, activo, permisos ni versión. No se modificaron valores ni se elevó la RPC a SECURITY DEFINER. Esta autorización permite modificar la marca temporal al rol interno; el flujo usa únicamente el bloqueo. Rollback documentado en agenda-permiso-bloqueo.sql.
Prueba añadida: reproduce 42501 bajo service_role, aplica el permiso de columna, obtiene estado ok y verifica seis columnas de autorización no editables. 14 pruebas de integración pasadas. La misma lectura de producción bajo el rol real devuelve ok después de aplicar la migración. Continúa receptor v42; no hubo mensajes de prueba ni creación de registros reales. Falta corroborar el intercambio real de WhatsApp posterior a esta corrección.

La revisión completa detectó el mismo requisito FOR SHARE en clientes y direcciones_clientes; se aplicó UPDATE limitado a updated_at también en esas dos tablas. No permite editar nombres, domicilios ni autorización. Se amplió la integración aislada al rol interno con permisos de columnas: preparación y confirmación completas pasadas. Total de esta batería: 15 pruebas pasadas. En producción, lectura de sesión y consulta de bloqueo de identidad sin coincidencias verificadas bajo service_role; cero escrituras de negocio de prueba.


### v43 — Variante de transcripción reportada (03/12/2026)
La frase «Hola Lazo, agenda en turno» se normaliza únicamente como inicio del diálogo. Se admiten Lazo/Lasso y «agenda un turno» sin alterar el texto de campos de cliente, domicilio o trabajo. No se convierten negaciones, consultas de agenda ni frases con instrucciones adicionales en altas. La intención inicial sólo pregunta datos y jamás confirma una escritura.
523 pruebas locales pasadas; incluyen la frase exacta como transcripción en integración SQL y pruebas negativas del normalizador. v43 ACTIVE verificada y archivos idénticos al paquete probado. Sin cambios de SQL, transcriptor, claves, envío ni datos reales. La prueba usa el texto transcrito, no el audio original; no se envió ningún mensaje real.


### Auditoría de correcciones no confirmables — 03/12/2026, Córdoba

Supabase `whatsapp-interno` v43 ACTIVE verificada: sus 11 archivos coinciden exactamente con el paquete local. Se agregaron ocho regresiones SQL aisladas: campo inicio duplicado, fecha inexistente, fin anterior al inicio y corrección libre ambigua, cada una como texto y audio transcrito. Todas verifican ausencia de código nuevo, invalidación del código anterior, rechazo de su confirmación y cantidad de órdenes sin cambios. No se modifica el receptor ni se requiere redespliegue.

Validación: 23 pruebas del archivo de integración y 531 pruebas de la suite completa, cero fallos. Son datos sintéticos en PGlite y transporte simulado; no prueban Whisper real, entrega por WhatsApp ni concurrencia PostgreSQL entre conexiones. No se enviaron mensajes ni se alteraron datos reales, credenciales, permisos Meta o configuración de envío. El CRM visual no cambió. Próximo paso: cubrir fallos de consulta al CRM durante una corrección, además del camino exitoso de invalidación aquí verificado.


### Recuperación de error de lectura al corregir — 03/12/2026, Córdoba

Se reprodujo un HTTP 503 de consulta al CRM durante una corrección: el receptor anterior propagaba el error antes de invalidar el código previo. Ahora, si todavía no intentó persistir la propuesta, guarda por CAS los campos corregidos sin código ni resumen y anula el código anterior. Sólo tras esa escritura exitosa informa que conservó los datos e indica reenviar el último dato. Si la base no responde o cambió la revisión, no declara recuperación exitosa. Una respuesta perdida después de intentar guardar nunca provoca una segunda escritura de recuperación.

Regresiones aisladas: HTTP 503, rechazo del código anterior, conservación del horario corregido, preparación posterior y respuesta perdida después de commit sin segunda escritura. No se modifican SQL, permisos, HMAC, destinatario ni configuración Meta. La recuperación agrega una escritura únicamente ante el error previo a persistencia; el camino normal conserva sus llamadas. Límite: no resuelve una confirmación concurrente que llegue mientras la consulta CRM todavía está en curso; requiere endurecimiento transaccional adicional. Tampoco acredita entrega real de WhatsApp. Rollback técnico: restaurar el paquete del commit 6acde34256a4d5f46f77360d148ff11df3147ece (v43); esto reintroduce el comportamiento ante fallo de lectura aquí corregido, sin alterar el esquema ni las confirmaciones atómicas existentes. CRM visual sin cambios.

Validación final: 533 pruebas aprobadas, cero fallos. Desplegada v44 ACTIVE; sus 11 archivos coinciden con el paquete previsto.


### Matriz de fallos de recuperación v44 — 03/12/2026, Córdoba

Cinco regresiones adicionales aisladas cubren timeout de consulta, JSON inválido, página incompleta de identidad, fallo específico de domicilio y caída de la escritura de recuperación. En los cuatro primeros casos el código anterior queda invalidado sin órdenes nuevas. Si falla también la escritura, se propaga el error sin afirmar recuperación: el código previo permanece vigente. Este límite queda probado explícitamente y requiere endurecimiento adicional, junto con la confirmación concurrente durante la consulta; no se presenta la v44 como solución completa de esos casos.

Suite completa: 538 pruebas aprobadas, cero fallos. Supabase v44 ACTIVE verificada; sólo se versionan pruebas y documentación, sin redespliegue ni cambios en datos reales, transporte, credenciales o CRM visual. Las pruebas usan PGlite y HTTP simulado; no sustituyen concurrencia multiconexión, Whisper ni entrega WhatsApp reales. No se mide una mejora de latencia: el avance es cinco escenarios de regresión cubiertos.


### Reproducción determinista de confirmación adelantada — 04/12/2026

Se confirmó el límite de v44 con transporte detenido deliberadamente: (1) preparar un resumen válido; (2) iniciar una corrección y pausar su consulta CRM; (3) confirmar el código anterior; (4) la RPC registra una orden del resumen anterior; (5) liberar la consulta; (6) la corrección devuelve conflicto de revisión. Todo sucede en PGlite con datos sintéticos dentro de BEGIN/ROLLBACK. No hay mensajes ni órdenes reales. La prueba pasa porque reproduce el defecto esperado; no significa que el defecto esté corregido.

31 pruebas del archivo de integración pasaron. No se repitió la suite completa: únicamente se agregó esta reproducción, sin modificar código desplegado. v44 ACTIVE verificada. Sin cambio visual del CRM ni despliegue nuevo.

Corrección requerida: fase transaccional previa a la consulta externa, autorizada contra el evento y revisión de sesión, que invalide los códigos existentes e incremente la revisión. La preparación posterior debe exigir esa nueva revisión. Un fallo de la fase previa debe impedir consultar/preparar y nunca afirmar invalidación. La fase necesita idempotencia propia por evento, distinta del guardado final, y pruebas de respuesta perdida, reintento, dos correcciones, confirmación antes/después del bloqueo, revocación y rollback. No usar eventos inventados ni mantener transacciones abiertas durante HTTP; no alcanza con invalidar en el catch. Mantener el RPC de confirmación existente y su semántica de reintento consumido. Implementación y despliegue de esa fase pendientes; no presentar v44 como protección completa ante este orden de llegada.


### v45: invalidación previa a consulta CRM — 04/12/2026

Aplicada migración `laso_agenda_inicio_atomico` y desplegada v45 ACTIVE. La nueva acción `iniciar` invalida los códigos vigentes e incrementa revisión bajo el bloqueo transaccional existente antes de consultar cliente/domicilio. `inicios` registra idempotencia por evento independiente del guardado final, con RLS y acceso SELECT/INSERT sólo para service_role. La RPC conserva SECURITY INVOKER y autorización previa. No modifica clientes, órdenes ni configuración de envío durante el despliegue.

La reproducción anterior ahora comprueba rechazo de la confirmación vieja durante la consulta pausada, sin órdenes nuevas. Se verifican rollback de invalidación, reintento idéntico sin incrementar revisión, rechazo de revisión obsoleta y respuesta perdida de inicio sin consulta externa. La caída de recuperación posterior ya no deja vigente el código viejo si la fase previa fue confirmada por la base.

541 pruebas aprobadas, cero fallos; archivos desplegados coinciden y solicitud sin firma devuelve 403. No se enviaron mensajes. Coste: una RPC/transacción adicional por propuesta completa; no se añade a cada pregunta incompleta. No se midió latencia productiva. Límite: una confirmación que obtiene el bloqueo antes de la fase previa puede completar primero; no se puede revocar una orden ya confirmada con esta fase. No acredita concurrencia PostgreSQL multiconexión ni flujo WhatsApp real. CRM visual sin cambios.

Rollback: restaurar receptor v44 desde commit d5b62a4e65aaebd8235198278a6d027b1e5e6d53 manteniendo la migración aditiva; reintroduce la ventana anterior. La definición previa de RPC está versionada en agenda-conversacional.sql. No eliminar tablas de auditoría ni reactivar códigos. Siguiente paso: ampliar verificación de concurrencia y reanudación tras errores sin repetir datos.


### Autorización de fase previa — 04/12/2026

Se agregaron cinco pruebas SQL aisladas para `iniciar`: número ajeno, evento inexistente, acceso revocado, versión incorrecta y revisión negativa. Cada caso verifica rechazo y comparación completa sin cambios de sesiones, códigos e inicios. Pasaron las 38 pruebas del archivo de integración. No se repitió la suite completa porque sólo cambian pruebas y documentación; la última ejecución completa fue de 541 pruebas antes de estos cinco casos nuevos. Supabase v45 ACTIVE y rama de PR verificadas. No hay nuevo despliegue, cambios CRM, mensajes enviados ni modificaciones de datos reales. Esto amplía cobertura de denegaciones, no acredita concurrencia PostgreSQL entre conexiones ni WhatsApp real.


### Preparación de concurrencia PostgreSQL v45 — 04/12/2026

La suite nativa ahora carga agenda-inicio-atomico.sql; antes sólo cargaba la definición previa. Se agregaron tres escenarios con dos conexiones: dos inicios sobre igual revisión, reintento simultáneo del mismo evento y rollback de inicio con otro cliente esperando. Usan pg_stat_activity para comprobar espera real de bloqueo y no asumen que un temporizador prueba concurrencia.

Validación realizada: node --check de la suite nativa y 38 pruebas SQL aisladas aprobadas. Los tres escenarios nuevos NO se ejecutaron: el entorno ya rechazó la apertura del socket Unix requerido por PostgreSQL; no se intentó eludir esa restricción. Deben ejecutarse en un entorno autorizado con PostgreSQL local mediante node --test tests/concurrencia/agenda-dialogo.test.mjs. No acceden a Supabase ni aceptan DATABASE_URL. No se declara concurrencia real validada ni se suma estos casos al total de pruebas pasadas. Supabase sigue v45; no hay despliegue ni cambio en datos reales, mensajes o CRM visual.


### v46: descarte natural del pedido pendiente — 04/12/2026

Admite frases completas como «cancelá el pedido», «Laso, cancelá el turno» y «descartá el borrador» por texto o transcripción. Se normalizan al descarte existente de la sesión y código pendiente; nunca eliminan órdenes registradas. La respuesta ahora explicita «No cancelé ni modifiqué turnos ya registrados». Las negaciones, preguntas, nombres de clientes y órdenes agregadas no se normalizan a cancelación. No se implementó cancelación de turnos registrados.

548 pruebas pasadas, cero fallos. La integración verifica código invalidado, sesión nula y misma cantidad de órdenes antes/después, incluso sin borrador. Verificada v46 ACTIVE y correspondencia de los 11 archivos desplegados; rechazo sin firma comprobado. No hay cambios SQL, Meta, destinatario, clientes, órdenes reales ni interfaz CRM. No se enviaron mensajes de prueba. No se validó transcripción Whisper real; la prueba de audio usa texto transcrito sintético. Mejora: cinco variantes naturales comprobadas sin pedir reformulación; no se midió ahorro de tiempo real. Rollback: paquete v45 del commit 9d625d48dba96aa3f8134e4dffdd18881c28f95e, manteniendo la migración de fase previa.


### Cancelación por receptor completo — 04/12/2026

Ampliada la prueba del webhook firmado: prepara un segundo borrador, rechaza cancelación de número ajeno y firma falsa sin invalidar su código ni responder, acepta «Laso, cancelá el turno» del operador autorizado y rechaza después el código descartado. Comprueba que las cuatro órdenes sintéticas previas permanecen y todas las respuestas simuladas conservan el destino fijo. Pasaron las 39 pruebas del archivo de integración; no se repitió la suite completa ni hubo despliegue. v46 ACTIVE verificada. El transporte Meta es simulado: cero mensajes reales y cero escrituras en producción. No acredita voz ni entrega WhatsApp real; se amplió cobertura del receptor sin cambios funcionales o visuales del CRM.


### v47: comando «Laso crear cliente» — 04/12/2026

Se incorpora el comando exacto solicitado y variantes acotadas con saludo, coma y «crear un cliente». Sólo inicia el alta pendiente existente; no confirma ni escribe clientes/órdenes sin código escrito. Pruebas de cinco entradas positivas, seis negativas y preparación incompleta por texto/audio transcrito. No se amplía el reconocimiento de instrucciones compuestas. No resuelve todavía la conversación libre de alta: sigue necesitando completar datos con etiquetas; el alta existente combina cliente y turno.

550 pruebas aprobadas, cero fallos. Desplegada v47 ACTIVE, archivos verificados. Sin cambios SQL, Meta, credenciales, destino, datos de negocio ni vista CRM. Cero mensajes de prueba. No se verificó Whisper o alta WhatsApp real. Rollback: paquete v46 del commit 080ed0c037f7a152209b97b70bb69969d9bd3831. Próxima prioridad: preguntas de alta de a un dato y continuidad segura, conservando confirmación exacta.


### Laso: alta guiada de cliente y turno (v48, 04/12/2026)

El comando «Laso crear cliente» pide los datos de a uno y admite respuestas breves por texto o transcripción, conservando el borrador privado durante 30 minutos desde la última actualización. Presenta un resumen completo y exige CONFIRMAR ALTA más el código escrito antes de registrar cliente y turno. No crea clientes sin turno. 552 pruebas aprobadas; paquete desplegado ACTIVE y HMAC negativo verificado. Recorrido WhatsApp real pendiente de validación. Consultar laso-agenda-habilitacion.md para límites y rollback.


### Auditoría de alta independiente v50 — 04/12/2026

Producción v50 ACTIVE: alta de cliente sin trabajo; snapshot de 11 archivos y cuatro pruebas locales aprobadas. RPC restringida a service_role. Pendiente vincular confirmación al resumen exacto ante cambios concurrentes; no se acredita aún esa garantía ni funcionamiento WhatsApp integral. Detalles y límites en docs/laso-auditoria-v50.md. Sin nuevo despliegue ni cambios de datos en esta auditoría.


### Confirmación exacta de cliente v51 — 04/12/2026

Alta independiente con código asociado al resumen vigente, validado en el evento persistido por la RPC. SÍ recuerda el código sin escribir. Reemplazar el borrador invalida la confirmación anterior. v51 ACTIVE y 11 archivos verificados; 568 pruebas locales aprobadas incluyendo casos SQL de idempotencia y rollback. Sin prueba integral WhatsApp ni concurrencia multiconexión. Detalles, límites y recuperación segura en docs/laso-confirmacion-cliente-v51.md.


### v52 — Dirección libre durante alta independiente (04/12/2026)

Respuestas como «Calle Prueba 123, Córdoba» completan el domicilio cuando Laso está preguntando dirección, conservando correcciones etiquetadas. Prueba integral aislada del receptor firmado hasta registro único de cliente, sin orden y sin envíos reales. 574 pruebas locales aprobadas; v52 ACTIVE y archivos verificados. Límites y rollback en docs/laso-confirmacion-cliente-v51.md.

### Regresión de alta por voz y continuación hacia agenda (05/12/2026)

Prueba aislada del receptor v52 con variantes texto/audio, corrección, confirmación escrita y deduplicación; la preparación posterior usa los mismos IDs de cliente/domicilio y no registra automáticamente una orden. 574 pruebas pasadas. Solo cambios de pruebas/documentación locales; publicación bloqueada. Detalles y límites: docs/laso-confirmacion-cliente-v51.md.

### Alta → ficha → turno confirmado: regresión SQL aislada

El caso integral de v52 usa ahora persistencia SQL de agenda y confirmación final. Verifica una sola orden por código/evento, rechazo de confirmación hablada, vínculo por IDs y rollback de la orden ante fallo posterior de confirmación. 574 pruebas pasadas; solo pruebas/documentación locales, sin publicación ni cambios productivos. No sustituye prueba visual Safari o WhatsApp real.

### Memoria: regresión de RLS ante grants accidentales

43 pruebas aisladas de memoria pasadas. RLS impide escritura/borrado incluso si se otorgan permisos CRUD al administrador propietario authenticated. Auditoría productiva confirma RLS y ejecución RPC restringida; sigue pendiente revocar TRUNCATE de service_role según propuesta existente. Sin cambios productivos ni lectura de contenido privado.

### Listado privado de clientes — candidato 06/12/2026
- Catálogo local de permisos: `clientes.consultar`, opción explícita de solo lectura, sin asignación automática.
- Reutiliza el formulario y confirmación existentes de accesos del bot; no cambia roles ni concede Caja.
- Requiere ampliación del CHECK de permisos propuesta en `experimental/clientes/permiso.sql`, integración del receptor y verificación antes de publicar. No disponible en producción todavía.

## Candidato: cálculo decimal de presupuestos — 12/12/2026

Módulo único para vista, confirmación CRM y prototipo de Laso. Redondeo por concepto compatible con numeric SQL; borra vista obsoleta y bloquea impresión/guardado CRM si no puede representar centavos exactos. Conserva borrador local. Pruebas de controlador con DOM/servicio interceptados; pendiente verificación visual antes de publicar. Ver experimental/presupuestos/README.md en la raíz del repositorio.

### Candidata: edición de clientes sin domicilio (13/12/2026)
- La ficha permite editar nombre/teléfono de clientes con dirección pendiente sin intentar crear una dirección vacía.
- Una dirección parcial se rechaza antes de guardar el cliente; una dirección existente conserva su actualización.
- Se conserva la validación de domicilio en el alta manual del CRM. El alta rápida por Laso sigue en rama candidata.
- 21 pruebas aisladas de interfaz simulada y recuperación de altas. No publicado; Safari/iPhone real pendiente.
