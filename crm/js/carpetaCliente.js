(function () {
    'use strict';
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const dinero = n => new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'}).format(n);
    const fecha = s => s ? esc(String(s).slice(0,10).split('-').reverse().join('/')) : 'Sin fecha';
    function seccion(titulo, filas, render) {
        return `<details open><summary><strong>${titulo}</strong></summary>${filas === undefined ? '<p>No se pudo cargar. Volvé a seleccionar el cliente para reintentar.</p>' : filas.length ? `<ul>${filas.map(r => `<li>${render(r)}</li>`).join('')}</ul>` : '<p>Sin registros vinculados.</p>'}</details>`;
    }
    window.mostrarCarpetaCliente = async function (clienteId, nodo) {
        nodo.textContent = 'Cargando carpeta de trabajo…';
        try {
            const r = await window.CarpetaClienteService.cargar(clienteId);
            if (!nodo.isConnected) return;
            let html = '<h3>Carpeta de trabajo</h3><p>Registros vinculados por identificador de cliente. Los históricos sin vincular no se incluyen.</p>';
            html += seccion('Trabajos', r.trabajos, t => `${fecha(t.fecha_programada || t.created_at)} · Orden ${esc(t.numero_orden)} · ${esc(t.titulo)} · ${esc(t.estado)} · Sin importe propio en la orden`);
            if (r.rol === 'admin') {
                html += seccion('Presupuestos', r.presupuestos, p => `${fecha(p.created_at)} · N.º ${esc(p.numero_presupuesto)} · ${esc(p.estado)} · ${dinero(p.total)} (no genera deuda)`);
                html += seccion('Cobros recibidos', r.cobros, c => `${fecha(c.fecha)} · ${esc(c.descripcion)} · ${dinero(c.monto)} · ${c.aplicado ? 'Aplicado a deuda' : 'Cobro sin deuda vinculada'}`);
                html += seccion('Saldos pendientes', r.deudas?.filter(d => d.pendiente !== 0), d => `${fecha(d.fecha)} · ${esc(d.descripcion)} · ${dinero(d.pendiente)} · ${d.pendiente < 0 ? 'Exceso aplicado: revisar en Caja' : d.pendiente < Number(d.monto) ? 'Pago parcial' : 'Pendiente'}`);
                html += '<p><a href="caja.html">Abrir Caja</a> · <a href="presupuestos.html">Abrir presupuestos</a></p>';
            } else html += '<p>Presupuestos, cobros y saldos: acceso de administrador requerido.</p>';
            nodo.innerHTML = html;
        } catch (_) { if (nodo.isConnected) nodo.textContent = 'No se pudo cargar la carpeta. Verificá tu sesión y volvé a seleccionar el cliente.'; }
    };
})();
