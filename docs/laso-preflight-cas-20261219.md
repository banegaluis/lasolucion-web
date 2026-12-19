# Control previo de dependencias de la candidata

19/12/2026. Solo lectura de metadatos; sin despliegue.

Se amplió `experimental/contactos/preflight-solo-lectura.sql` para detectar la
firma exacta de `laso_reemplazar_borrador_cliente`, la lectura de la revisión UUID
y search_path vacío en las cuatro RPC requeridas. No basta una función homónima
ni una sobrecarga diferente. Conserva controles INVOKER y ejecución privada.
Este SQL es un diagnóstico: no es un bloqueo automático del proveedor ni acredita
comportamiento, RLS completo o concurrencia.

Prueba ejecutada: `node --test tests/sql-aislado/contactos-preflight.test.mjs`,
una prueba pasada, cero fallos. Cubre ausencia, sobrecarga incorrecta, search_path
heredado/público, configuración vacía, concesión pública y revocación de lectura.
No se repitió la suite funcional: el receptor no cambió en esta revisión; la última
regresión conjunta de su versión anterior registró 191 pruebas pasadas.

Consulta real del control actualizado: 18 resultados, 5 verdaderos y 13 falsos.

| Dependencia | Resultado |
| --- | --- |
| Lectura de id del borrador por service_role | Disponible |
| Lectura de telefono_alternativo por service_role | Falta |
| laso_confirmar_cliente(text,integer,text) | Existe; INVOKER; ejecución privada; search_path vacío |
| laso_reemplazar_borrador_cliente(text,integer,text,uuid,boolean,jsonb,text) | Ausente |
| laso_preparar_turno_domicilio(text,integer,text,bigint,jsonb,jsonb) | Ausente |
| laso_confirmar_turno_domicilio(text,text,integer,text) | Ausente |

Supabase ACTIVE_HEALTHY; whatsapp-interno v64 ACTIVE, hash
`ea3fe0dd7839266482745beadc2316d1d253753aaa093462153c165924c65200`.
GitHub candidato verificado en `730af37da1b957fbc45e49d34137ea80f9390c25`
antes de este cambio. Ningún permiso fue concedido ni ninguna RPC ejecutada.

La publicación sigue pendiente de revisión conjunta de migraciones/permisos,
pruebas multiconexión y reversión. No usar este diagnóstico como sustituto de esas
pruebas ni desplegar solo el receptor. La prueba real de WhatsApp permanece pendiente.
Reversión de este cambio: restaurar el preflight y su prueba desde el commit anterior;
no hay objetos ni datos de producción que revertir.
