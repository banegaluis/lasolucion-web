// Proyección local para revisión; NO autoriza, cifra, versiona ni restaura datos.
// La fuente debe estar previamente autorizada en servidor para el administrador.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function prepararListasParaRevision(ctx, filas, seleccionIds) {
  if (ctx?.rol !== 'admin' || ctx?.activo !== true || !uuid.test(ctx?.perfilId ?? '')) throw Error('Permiso requerido');
  if (!Array.isArray(filas) || filas.length > 1000 || !Array.isArray(seleccionIds) || seleccionIds.length > 1000) throw Error('Selección inválida');
  const seleccion = new Set();
  for (const id of seleccionIds) {
    if (typeof id !== 'string' || !uuid.test(id) || seleccion.has(id)) throw Error('Selección inválida');
    seleccion.add(id);
  }
  const origen = new Map();
  for (const fila of filas) {
    if (!fila || typeof fila.id !== 'string' || !uuid.test(fila.id) || origen.has(fila.id) || fila.perfil_id !== ctx.perfilId) throw Error('Origen inválido');
    origen.set(fila.id, fila);
  }
  return seleccionIds.map(id => {
    const fila = origen.get(id);
    if (!fila || typeof fila.nombre !== 'string' || !fila.nombre.trim() || fila.nombre.length > 120 || !Array.isArray(fila.items) || fila.items.length > 150) throw Error('Lista inválida');
    const items = [];
    for (const item of fila.items) {
      if (!item || !['pendiente', 'comprado', 'quitado'].includes(item.estado)) throw Error('Estado inválido');
      // No copiar siquiera el texto de un elemento quitado.
      if (item.estado === 'quitado') continue;
      if (typeof item.texto !== 'string' || !item.texto.trim() || item.texto.length > 240) throw Error('Item inválido');
      items.push({ texto: item.texto, estado: item.estado });
    }
    const texto = JSON.stringify({ nombre: fila.nombre, items });
    // Compatible con el límite del prototipo; nunca truncar silenciosamente.
    if (texto.length > 10000) throw Error('Lista demasiado grande para esta copia');
    return { id, tipo: 'lista', texto };
  });
}
