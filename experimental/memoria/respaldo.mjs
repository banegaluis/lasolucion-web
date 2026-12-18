// Prototipo aislado: sin red, almacenamiento persistente ni restauración de producción.
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
const header = 'LASO-MEMORIA-1';
function admin(ctx) {
  if (ctx?.rol !== 'admin' || ctx?.activo !== true || !ctx?.perfilId) throw Error('Permiso requerido');
}
function records(rows) {
  if (!Array.isArray(rows) || rows.length > 1000) throw Error('Contenido inválido');
  const ids = new Set();
  return rows.map(r => {
    if (!r || !['lista', 'alias', 'preferencia'].includes(r.tipo) ||
        typeof r.id !== 'string' || !r.id || ids.has(r.id) ||
        typeof r.texto !== 'string' || !r.texto.trim() || r.texto.length > 10000 ||
        !Number.isSafeInteger(r.version) || r.version < 1 ||
        r.elegido !== true || r.vigente !== true) throw Error('Registro no exportable');
    ids.add(r.id);
    // Proyección explícita: nunca serializar un objeto de base de datos completo.
    return { id: r.id, tipo: r.tipo, texto: r.texto, version: r.version, elegido: true, vigente: true };
  });
}
function bytes(hex, length) {
  if (typeof hex !== 'string' || !/^(?:[a-f0-9]{2})+$/.test(hex) || hex.length !== length * 2) throw Error('Archivo inválido');
  return Uint8Array.from(hex.match(/../g), v => parseInt(v, 16));
}
const hex = b => Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, '0')).join('');
async function key(password, salt) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024) throw Error('Usá una contraseña de al menos 12 caracteres');
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function crearRespaldo(ctx, seleccionVigente, password) {
  admin(ctx);
  const payload = enc.encode(JSON.stringify({ propietario: ctx.perfilId, registros: records(seleccionVigente) }));
  if (payload.length > 2_000_000) throw Error('Copia demasiado grande');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(header) }, await key(password, salt), payload);
  return new Blob([JSON.stringify({ formato: header, salt: hex(salt), iv: hex(iv), datos: hex(ciphertext) })], { type: 'application/octet-stream' });
}
export async function abrirRespaldo(ctx, blob, password) {
  admin(ctx);
  if (!(blob instanceof Blob) || blob.size > 4_100_000) throw Error('Archivo inválido');
  const f = JSON.parse(await blob.text());
  if (f.formato !== header || typeof f.datos !== 'string' || f.datos.length < 32) throw Error('Archivo inválido');
  const salt = bytes(f.salt, 16), iv = bytes(f.iv, 12), data = bytes(f.datos, f.datos.length / 2);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(header) }, await key(password, salt), data);
  const p = JSON.parse(dec.decode(plain));
  if (p.propietario !== ctx.perfilId) throw Error('Propietario diferente');
  return records(p.registros);
}
// Toda selección exige revisión del texto exacto. Nunca escribe: devuelve candidatos.
// El manifiesto DEBE venir del estado vigente autorizado, no del archivo antiguo.
export function prepararRestauracion(ctx, recuperados, manifiestoActual, revisados) {
  admin(ctx);
  if (!Array.isArray(manifiestoActual) || !Array.isArray(revisados)) throw Error('Revisión actual requerida');
  const actuales = new Map();
  for (const r of manifiestoActual) {
    if (!r || typeof r.id !== 'string' || !r.id || actuales.has(r.id) ||
        !Number.isSafeInteger(r.version) || r.version < 1) throw Error('Manifiesto inválido');
    actuales.set(r.id, r);
  }
  const aprobados = new Set(revisados);
  return records(recuperados).filter(r => {
    const actual = actuales.get(r.id);
    return actual?.vigente === true && actual?.elegido === true &&
      actual?.tipo === r.tipo && actual?.version === r.version &&
      aprobados.has(JSON.stringify(r));
  });
}
