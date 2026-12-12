/* Lectura por identificador. Caja conserva su autorización de administrador. */
(function (root) {
    'use strict';
    const centavos = n => Math.round(Number(n) * 100);
    function saldos(clienteId, movimientos) {
        const propios = movimientos.filter(m => m.cliente_id === clienteId);
        const deudas = propios.filter(m => m.tipo === 'por_cobrar');
        const cobros = propios.filter(m => m.tipo === 'cobro');
        return {
            deudas: deudas.map(d => {
                const aplicado = cobros.filter(c => c.deuda_id === d.id).reduce((s,c) => s + centavos(c.monto), 0);
                return {...d, pendiente: (centavos(d.monto) - aplicado) / 100};
            }),
            cobros: cobros.map(c => ({...c, aplicado: deudas.some(d => d.id === c.deuda_id)}))
        };
    }
    async function paginas(db, tabla, campos, clienteId) {
        const filas = [];
        for (let inicio = 0; ; inicio += 500) {
            let q = db.from(tabla).select(campos).order('id').range(inicio, inicio + 499);
            if (clienteId) q = q.eq('cliente_id', clienteId);
            const {data, error} = await q;
            if (error) throw new Error('No se pudo leer ' + tabla);
            filas.push(...data);
            if (data.length < 500) return filas;
        }
    }
    async function sesion() {
        const s = await root.AuthSupabaseService.verificarSesionOperativa();
        if (!s.ok || !s.perfil?.id || !['admin','colaborador'].includes(s.perfil?.rol)) throw new Error('Sesión no autorizada');
        return {db: await root.LaSolucionSupabase.getClient(), rol: s.perfil.rol, perfilId: s.perfil.id};
    }
    async function validarContinuidad(inicial) {
        const vigente = await root.AuthSupabaseService.verificarSesionOperativa();
        if (!vigente.ok || vigente.perfil?.id !== inicial.perfilId || vigente.perfil?.rol !== inicial.rol) {
            throw new Error('La sesión cambió durante la carga. Volvé a abrir la ficha.');
        }
    }
    async function trabajos() {
        const inicial = await sesion();
        const filas = await paginas(inicial.db, 'ordenes', 'id,cliente_id,numero_orden,titulo,estado,fecha_programada,created_at');
        await validarContinuidad(inicial);
        return filas;
    }
    async function cargar(clienteId) {
        if (!/^[0-9a-f-]{36}$/i.test(clienteId)) throw new Error('Cliente inválido');
        const inicial = await sesion();
        const {db, rol} = inicial;
        const tareas = {trabajos: paginas(db, 'ordenes', 'id,cliente_id,numero_orden,titulo,estado,fecha_programada,created_at', clienteId)};
        if (rol === 'admin') {
            tareas.presupuestos = paginas(db, 'presupuestos', 'id,cliente_id,numero_presupuesto,estado,total,created_at', clienteId);
            tareas.movimientos = paginas(db, 'caja_movimientos', 'id,cliente_id,orden_id,deuda_id,fecha,tipo,monto,descripcion', clienteId);
        }
        const resultado = {rol, errores: []};
        await Promise.all(Object.entries(tareas).map(async ([clave,p]) => {
            try { resultado[clave] = (await p).filter(r => r.cliente_id === clienteId); }
            catch (_) { resultado.errores.push(clave); }
        }));
        await validarContinuidad(inicial);
        if (resultado.movimientos) Object.assign(resultado, saldos(clienteId, resultado.movimientos));
        return resultado;
    }
    root.CarpetaClienteService = {cargar, trabajos, saldos};
})(typeof window === 'undefined' ? globalThis : window);
