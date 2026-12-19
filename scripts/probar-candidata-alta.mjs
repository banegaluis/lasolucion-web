// Regresión aislada explícita. No instala dependencias, despliega ni inicia PostgreSQL nativo.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const pruebas=[
 'tests/alta-resumen-incompleto.test.mjs',
 'tests/alta-respuesta-vigente.test.mjs',
 'tests/alta-con-turno-pendiente.test.mjs',
 'tests/alta-turno-webhook.test.mjs',
 'tests/alta-vigencia-temporal.test.mjs',
 'tests/retomar-identidad-agenda.test.mjs',
 'tests/sql-aislado/contacto-conflicto-insert.test.mjs',
 'tests/sql-aislado/contactos-unicos-propuesta.test.mjs',
 'tests/sql-aislado/escrituras-coordinadas.test.mjs',
 'tests/sql-aislado/borrador-cas.test.mjs',
 'tests/sql-aislado/borrador-receptor.test.mjs',
 'tests/sql-aislado/contacto-sin-domicilio.test.mjs',
 'tests/sql-aislado/cliente-exacto.test.mjs',
 'tests/sql-aislado/domicilio-sesion.test.mjs',
 'tests/sql-aislado/turno-domicilio-atomico.test.mjs',
 'tests/sql-aislado/agenda-dialogo.test.mjs',
 'tests/sql-aislado/contactos-preflight.test.mjs',
 'tests/contactos-alta-simple.test.mjs',
 'tests/clientes-listado-webhook.test.mjs',
 'tests/clientes-listado-sin-ruta-antigua.test.mjs',
 'tests/deudores-webhook.test.mjs',
 'tests/clientes-alta-natural.test.mjs',
 'tests/clientes-sin-domicilio-ui.test.cjs',
 'tests/alta-cliente-recuperable.test.cjs',
 'tests/consulta-carpeta-revocacion.test.mjs',
 'tests/memoria/respaldo.test.mjs',
];
console.log('Regresión aislada de candidata. No acredita concurrencia multiconexión, producción ni WhatsApp real.');
const resultado=spawnSync(process.execPath,['--test',...pruebas],{
 cwd:fileURLToPath(new URL('../',import.meta.url)),
 env:{...process.env,LASO_CONTACTO_CANDIDATO:'1',LASO_TEST_RELEASE:'consulta-carpeta'},
 stdio:'inherit',
});
if(resultado.error)console.error('No se pudo ejecutar la regresión:',resultado.error.message);
if(resultado.signal)console.error('Regresión interrumpida:',resultado.signal);
process.exitCode=resultado.status??1;
