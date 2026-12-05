(function () {
    'use strict';
    function solicitudPersistida(storage, clave, huella, crearId) {
        const previo = JSON.parse(storage.getItem(clave) || 'null');
        const entradas = previo === null ? [] : Array.isArray(previo) ? previo : [previo];
        if (entradas.some(e => !e || typeof e.huella !== 'string' || !/^[0-9a-f-]{36}$/i.test(e.id))) {
            throw new Error('No se pudo validar el historial de guardado. Revisá el CRM antes de reintentar.');
        }
        const existente = entradas.find(e => e.huella === huella);
        if (existente) return existente;
        const nueva = {huella, id: crearId()};
        // No descartar solicitudes: una respuesta perdida puede ocultar un guardado.
        storage.setItem(clave, JSON.stringify([...entradas, nueva]));
        return nueva;
    }
    async function cliente() {
        const s = await window.AuthSupabaseService.verificarSesionOperativa();
        if (!s.ok || s.perfil?.rol !== 'admin') throw new Error('Se requiere administrador activo.');
        return window.LaSolucionSupabase.getClient();
    }
    async function listarClientes() {
        const db = await cliente(), filas = [];
        for (let i=0;;i+=500) {
            const {data,error}=await db.from('clientes').select('id,nombre_completo').order('id').range(i,i+499);
            if(error) throw new Error('No se pudieron cargar los clientes.');
            filas.push(...data);if(data.length<500)return filas;
        }
    }
    async function guardar(id, clienteId, documento) {
        const db=await cliente();
        const {data,error}=await db.rpc('guardar_presupuesto_cliente',{p_id:id,p_cliente:clienteId,p_documento:documento});
        if(error || data !== id) throw new Error('No se pudo verificar el guardado. Conservá el borrador y reintentá sin cambiar los datos.');
        return data;
    }
    window.PresupuestosClienteService={listarClientes,guardar,solicitudPersistida};
})();
