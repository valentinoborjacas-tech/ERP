// @ts-nocheck
/**Code
 * SGA-Almacén — Backend Apps Script (Módulo 1: Stock)
 * ----------------------------------------------------
 * Copia de respaldo del código que corre en Google Apps Script.
 * Si cambias el código en Google, actualiza también este archivo (y al revés).
 *
 * Cómo desplegarlo:
 * 1. Abre tu Google Sheet (con las hojas ARTICULOS, UBICACION, MOVIMIENTOS).
 * 2. Extensiones > Apps Script.
 * 3. Borra el contenido de Code.gs y pega este archivo completo.
 * 4. Reemplaza SHEET_ID por el ID de tu Sheet (está en la URL, entre /d/ y /edit).
 * 5. Implementar > Gestionar implementaciones > (lápiz) Editar > Versión: Nueva versión > Implementar.
 *    (Así se mantiene la misma URL ".../exec". Una "Nueva implementación" crearía otra URL.)
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier usuario
 * 6. Si la URL cambia, pégala en assets/config.js del proyecto.
 *
 * Nombres de columnas esperados (sin tilde, deben coincidir EXACTO con la fila 1 del Sheet):
 *   ARTICULOS:   ID, DESCRIPCION, LITRAJE, COLOR, ANCHO, LARGO, ESPESOR, PRESENTACION,
 *                STOCK_MINIMO, STOCK_MAXIMO, ESTADO
 *   UBICACION:   ID_UBICACION, ID_FILA, MODULO, LADO, NIVEL, ID_ARTICULO,
 *                STOCK_DISPONIBLE, ULTIMA_ACTUALIZACION
 *   MOVIMIENTOS: FECHA/HORA, ID, ID_UBICACION, TIPO, CANTIDAD, MOTIVO, USUARIO
 *   ORDENES:         NUMERO, FECHA, SOLICITANTE, ESTADO, OBSERVACIONES
 *   ORDENES_DETALLE: NUMERO_ORDEN, ID_ARTICULO, DESCRIPCION, CANTIDAD_SOLICITADA,
 *                    CANTIDAD_DESPACHADA, ID_UBICACION, ESTADO_LINEA
 *                    (+ CANTIDAD_PREPARADA y FECHA_AVANCE, que se agregan solas al guardar un avance)
 *   DESPACHOS (se crea sola): ID_DESPACHO, NUMERO_ORDEN, FECHA, ID_ARTICULO, DESCRIPCION,
 *                    CANTIDAD, ID_UBICACION, USUARIO
 */

// ====== CONFIGURACIÓN ======
const SHEET_ID = '14wbZFXccShrswRWJeyZyQSQC5icHJocmXIO1-Sykvt4';
const SHEET_ARTICULOS   = 'ARTICULOS';
const SHEET_UBICACION   = 'UBICACION';
const SHEET_MOVIMIENTOS = 'MOVIMIENTOS';
const SHEET_ORDENES = 'ORDENES';
const SHEET_ORDENES_DETALLE = 'ORDENES_DETALLE';
const SHEET_DESPACHOS = 'DESPACHOS';
const SHEET_MATERIALES = 'MATERIALES';
const SHEET_BOVINAS = 'BOVINAS';
const SHEET_PRODUCCION = 'PRODUCCION';

// ====== RUTAS ======
function doGet(e) {
  const action = e.parameter.action;
  if (action === 'stock') return jsonResponse(getStockDataCached());
  if (action === 'articulos') return jsonResponse(sheetToObjects(getSheet(SHEET_ARTICULOS)));
  if (action === 'movimientos') return jsonResponse(getMovimientosData(e.parameter.id));
  if (action === 'tickets') return jsonResponse(getTicketsData(e.parameter.operario));
  if (action === 'devoluciones') return jsonResponse(getDevoluciones());
  if (action === 'guias_ingresadas') return jsonResponse(getGuiasIngresadas());
  if (action === 'ordenes') return jsonResponse(getOrdenesData());
  if (action === 'orden_detalle') return jsonResponse(getOrdenDetalle(e.parameter.numero));
  if (action === 'despachos') return jsonResponse(getDespachos(e.parameter.numero));
  if (action === 'materiales') return jsonResponse(sheetToObjects(getSheet(SHEET_MATERIALES)));
  if (action === 'materia_prima_stock') return jsonResponse(getMateriaPrimaStock());
  if (action === 'reserva_mp') return jsonResponse(getReservaMp());
  if (action === 'solicitudes_mp') return jsonResponse(getSolicitudesMp());
  if (action === 'bovinas') return jsonResponse(getBovinas(e.parameter.id_material));
  if (action === 'produccion') return jsonResponse(getProduccion(e.parameter.id_manga));
  if (action === 'mis_mangas') return jsonResponse(getMisMangas(e.parameter.operario));
  if (action === 'ticket_calculo') return jsonResponse(calcularAlcanceTicket(e.parameter.id_articulo, e.parameter.id_material,
    e.parameter.millares, String(e.parameter.mangas || '').split(',').filter(Boolean), e.parameter.operario, e.parameter.excluir_ticket));
  return jsonResponse({ error: 'Acción GET no reconocida: ' + action });
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.action === 'movimiento') return jsonResponse(registrarMovimiento(data));
    if (data.action === 'asignar_ubicacion') return jsonResponse(asignarUbicacion(data));
    if (data.action === 'ingreso_mercaderia') return jsonResponse(ingresoMercaderia(data));
    if (data.action === 'crear_articulo') return jsonResponse(crearArticulo(data));
    if (data.action === 'nuevo_ticket') return jsonResponse(nuevoTicket(data));
    if (data.action === 'registrar_devolucion') return jsonResponse(registrarDevolucion(data));
    if (data.action === 'decidir_devolucion') return jsonResponse(decidirDevolucion(data));
    if (data.action === 'eliminar_ticket') return jsonResponse(eliminarTicket(data.numero, data.usuario));
    if (data.action === 'actualizar_ticket') return jsonResponse(actualizarTicket(data));
    if (data.action === 'crear_orden') return jsonResponse(crearOrden(data));
    if (data.action === 'oficializar_orden') return jsonResponse(oficializarOrden(data));
    if (data.action === 'guardar_reparto') return jsonResponse(guardarReparto(data));
    if (data.action === 'despachar_orden') return jsonResponse(despacharOrden(data));
    if (data.action === 'guardar_avance') return jsonResponse(guardarAvanceOrden(data));
    if (data.action === 'cerrar_saldo') return jsonResponse(cerrarSaldoOrden(data));
    if (data.action === 'ingresar_bovinas') return jsonResponse(ingresarBovinas(data));
    if (data.action === 'registrar_produccion') return jsonResponse(registrarProduccion(data));
    if (data.action === 'iniciar_produccion') return jsonResponse(iniciarProduccion(data));
    if (data.action === 'terminar_produccion') return jsonResponse(terminarProduccion(data));
    if (data.action === 'soltar_produccion') return jsonResponse(soltarProduccion(data));
    if (data.action === 'reservar_mangas') return jsonResponse(reservarMangas(data));
    if (data.action === 'liberar_manga') return jsonResponse(liberarManga(data));
    if (data.action === 'marcar_faltante') return jsonResponse(marcarMangaFaltante(data));
    if (data.action === 'leer_orden_imagen') return jsonResponse(leerOrdenImagen(data.imagen_base64, data.mime_type));
    if (data.action === 'conciliar_stock') return jsonResponse(conciliarStock(data));
    if (data.action === 'editar_bovina') return jsonResponse(editarBovina(data));
    if (data.action === 'eliminar_bovina') return jsonResponse(eliminarBovina(data));
    if (data.action === 'asignar_zona') return jsonResponse(asignarZona(data));
    if (data.action === 'guardar_dias_proveedor') return jsonResponse(guardarDiasProveedor(data));
    if (data.action === 'guardar_bobinas_articulos') return jsonResponse(guardarBobinasArticulos(data));
    if (data.action === 'solicitar_mp') return jsonResponse(solicitarMp(data));
    if (data.action === 'decidir_solicitud_mp') return jsonResponse(decidirSolicitudMp(data));
    return jsonResponse({ error: 'Acción POST no reconocida: ' + data.action });
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

// ====== LÓGICA: STOCK (parte de ARTICULOS; UBICACION es opcional por producto) ======
function getStockData() {
  const articulos   = sheetToObjects(getSheet(SHEET_ARTICULOS));
  const ubicaciones = sheetToObjects(getSheet(SHEET_UBICACION));

  // Agrupamos las ubicaciones por ID de artículo UNA sola vez
  // (en vez de recorrer todas las ubicaciones por cada artículo, una y otra vez)
  const ubicacionesPorArticulo = {};
  ubicaciones.forEach(function (u) {
    if (!u.ID) return;
    if (!ubicacionesPorArticulo[u.ID]) ubicacionesPorArticulo[u.ID] = [];
    ubicacionesPorArticulo[u.ID].push(u);
  });

  const resultado = [];

  articulos.forEach(function (art) {
    const ubicacionesDelArticulo = ubicacionesPorArticulo[art.ID] || [];

    if (ubicacionesDelArticulo.length === 0) {
      resultado.push({
        id: art.ID, descripcion: art.DESCRIPCION || '',
        litraje: art.LITRAJE || '', color: art.COLOR || '', cf: art['C/F'] || '',
        ancho: art.ANCHO || '', largo: art.LARGO || '', espesor: art.ESPESOR || '',
        empresa: art.EMPRESA || '', cliente: art.CLIENTE || '',
        almacen: '', ubicacion: 'Sin ubicar', disponible: 0, estado: 'Sin ubicar'
      });
      return;
    }

    ubicacionesDelArticulo.forEach(function (u) {
      const disponible = Number(u.STOCK_DISPONIBLE) || 0;
      const minimo = Number(art.STOCK_MINIMO) || 0;
      let estado = 'Normal';
      if (disponible === 0) estado = 'Sin stock';
      else if (disponible < minimo) estado = 'Bajo mínimo';

      resultado.push({
        id: art.ID, descripcion: art.DESCRIPCION || '',
        litraje: art.LITRAJE || '', color: art.COLOR || '', cf: art['C/F'] || '',
        ancho: art.ANCHO || '', largo: art.LARGO || '', espesor: art.ESPESOR || '',
        empresa: art.EMPRESA || '', cliente: art.CLIENTE || '',
        almacen: u.ALMACEN || '', ubicacion: u.ID_UBICACION,
        disponible: disponible, estado: estado
      });
    });
  });

  return resultado;
}
function getStockDataCached() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('stock_data');
  if (cached) return JSON.parse(cached);

  const data = getStockData();
  try {
    cache.put('stock_data', JSON.stringify(data), 30); // se guarda 30 segundos
  } catch (err) {
    // Si el inventario es muy grande y no cabe en el caché, simplemente no lo guarda (no rompe nada)
  }
  return data;
}

function invalidarCacheStock() {
  CacheService.getScriptCache().removeAll(['stock_data', 'mp_stock']);
}

// ====== LÓGICA: REGISTRAR MOVIMIENTO (ingreso o venta) ======
function registrarMovimiento(data) {
  // data esperado: { id_articulo, id_ubicacion, tipo, cantidad, motivo, usuario }
  const movSheet  = getSheet(SHEET_MOVIMIENTOS);
  const ubicSheet = getSheet(SHEET_UBICACION);

  const cantidad = Number(data.cantidad) || 0;
  const ahora = new Date();

  const values  = ubicSheet.getDataRange().getValues();
  const headers = values[0];
  const colUbic     = headers.indexOf('ID_UBICACION');
  const colArticulo = headers.indexOf('ID');
  const colStock    = headers.indexOf('STOCK_DISPONIBLE');
  const colFecha    = headers.indexOf('ULTIMA_ACTUALIZACION');

  // Se compara como texto: el Sheet guarda IDs como número (22) y la página los envía como texto ("22")
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][colUbic]) === String(data.id_ubicacion) && String(values[i][colArticulo]) === String(data.id_articulo)) {
      const actual = Number(values[i][colStock]) || 0;
      const nuevo = data.tipo === 'Salida'
        ? Math.max(0, actual - cantidad)
        : actual + cantidad;

      ubicSheet.getRange(i + 1, colStock + 1).setValue(nuevo);
      ubicSheet.getRange(i + 1, colFecha + 1).setValue(ahora);

      // El movimiento se registra solo si de verdad se movió stock
      movSheet.appendRow([
        ahora,
        data.id_articulo,
        data.id_ubicacion,
        data.tipo,
        data.tipo === 'Salida' ? -cantidad : cantidad,
        data.motivo,
        data.usuario
      ]);
      invalidarCacheStock();

      return { ok: true, nuevoStock: nuevo };
    }
  }
  return { ok: false, error: 'No se encontró ese producto en esa ubicación' };
}
// Producto en palets en el piso, sin rack (por falta de racks). Se guarda como una ubicación más:
// "PISO" o "PISO-<referencia>" (ej. PISO-JUNTO-A-RACK-F1), así cuenta en el stock y se puede despachar.
const ALMACEN_PISO = 'Palets en piso';

function asignarUbicacion(data) {
  // data esperado: { id_articulo, almacen, fila, modulo, lado, mueble, nivel, referencia, stock_inicial, usuario }
  const ubicSheet = getSheet(SHEET_UBICACION);
  const referencia = String(data.referencia || '').trim().toUpperCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const idUbicacion = data.almacen === ALMACEN_PISO
    ? 'PISO' + (referencia ? '-' + referencia : '')
    : data.almacen === 'Almacén 1'
      ? data.mueble + '-' + data.nivel
      : data.fila + '-' + data.modulo + '-' + data.lado + '-' + data.nivel;
  const stockInicial = Number(data.stock_inicial) || 0;
  const ahora = new Date();
  const registrarIngreso = function (motivo) {
    if (stockInicial <= 0) return;
    getSheet(SHEET_MOVIMIENTOS).appendRow([ahora, data.id_articulo, idUbicacion, 'Entrada', stockInicial, motivo, data.usuario || 'almacenero']);
  };

  const values  = ubicSheet.getDataRange().getValues();
  const headers = values[0];
  const colUbic     = headers.indexOf('ID_UBICACION');
  const colAlmacen  = headers.indexOf('ALMACEN');
  const colFila     = headers.indexOf('FILA');
  const colModulo   = headers.indexOf('MODULO');
  const colLado     = headers.indexOf('LADO');
  const colMueble   = headers.indexOf('MUEBLE');
  const colNivel    = headers.indexOf('NIVEL');
  const colArticulo = headers.indexOf('ID');
  const colStock    = headers.indexOf('STOCK_DISPONIBLE');
  const colFecha    = headers.indexOf('ULTIMA_ACTUALIZACION');

  // Si el producto ya está en esa ubicación, la cantidad se SUMA (es un ingreso más), no se reemplaza.
  // Se compara como texto: el Sheet guarda IDs como número y la página los envía como texto.
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][colUbic]) === String(idUbicacion) && String(values[i][colArticulo]) === String(data.id_articulo)) {
      const nuevo = (Number(values[i][colStock]) || 0) + stockInicial;
      ubicSheet.getRange(i + 1, colStock + 1).setValue(nuevo);
      ubicSheet.getRange(i + 1, colFecha + 1).setValue(ahora);
      registrarIngreso(data.motivo || ('Ingreso en ' + idUbicacion));
      invalidarCacheStock();
      return { ok: true, id_ubicacion: idUbicacion, disponible: nuevo, sumado: true };
    }
  }

  const nuevaFila = [];
  nuevaFila[colUbic] = idUbicacion;
  nuevaFila[colAlmacen] = data.almacen;
  nuevaFila[colFila] = data.fila || '';
  nuevaFila[colModulo] = data.modulo || '';
  nuevaFila[colLado] = data.lado || '';
  nuevaFila[colMueble] = data.mueble || '';
  nuevaFila[colNivel] = data.almacen === ALMACEN_PISO ? '' : data.nivel;
  nuevaFila[colArticulo] = data.id_articulo;
  nuevaFila[colStock] = stockInicial;
  nuevaFila[colFecha] = ahora;
  ubicSheet.appendRow(nuevaFila);
  registrarIngreso(data.motivo || (data.almacen === ALMACEN_PISO ? 'Ingreso a palet en piso' : 'Ingreso con ubicación nueva'));
  invalidarCacheStock();

  return { ok: true, id_ubicacion: idUbicacion, disponible: stockInicial };
}
// ====== INGRESO DE MERCADERÍA (un documento con varias líneas) ======
// Un solo ingreso por guía / parte de producción: encabezado (origen, documento, proveedor, fecha)
// y varias líneas (producto, cantidad, ubicación). Cada línea suma stock en su ubicación y queda
// en MOVIMIENTOS con el número de ingreso; el encabezado queda en la hoja INGRESOS (se crea sola).
const ORIGENES_MERCADERIA = ['Producción propia', 'Guía de proveedor', 'Devolución de cliente', 'Ajuste de inventario'];

function getHojaIngresos() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName('INGRESOS');
  if (!sh) {
    sh = ss.insertSheet('INGRESOS');
    sh.appendRow(['ID_INGRESO', 'FECHA_REGISTRO', 'FECHA_DOCUMENTO', 'ORIGEN', 'DOCUMENTO', 'PROVEEDOR', 'CLIENTE', 'OBSERVACION', 'USUARIO', 'N_LINEAS', 'TOTAL_UNIDADES', 'DETALLE']);
  }
  asegurarColumna(sh, 'CLIENTE');
  return sh;
}

function ingresoMercaderia(data) {
  // data: { origen, documento, proveedor, fecha, observacion, usuario,
  //         lineas: [{ id_articulo, cantidad, almacen, fila, modulo, lado, mueble, nivel, referencia }] }
  const origen = String(data.origen || '');
  const documento = String(data.documento || '').trim();
  const proveedor = String(data.proveedor || '').trim().toUpperCase();
  const lineas = data.lineas || [];
  if (ORIGENES_MERCADERIA.indexOf(origen) === -1) return { ok: false, error: 'Elige el origen del ingreso.' };
  if (!documento) return { ok: false, error: 'Falta el documento (N.º de guía, ticket o motivo).' };
  if (origen === 'Guía de proveedor' && !proveedor) return { ok: false, error: 'Falta el proveedor de la guía.' };
  if (!lineas.length) return { ok: false, error: 'Agrega al menos un producto.' };

  // Validar todo antes de registrar nada
  const articulos = {};
  const clienteArticulo = {};
  sheetToObjects(getSheet(SHEET_ARTICULOS)).forEach(function (a) {
    articulos[String(a.ID)] = a.DESCRIPCION || '';
    clienteArticulo[String(a.ID)] = String(a.CLIENTE || '').trim();
  });
  const errores = [];
  lineas.forEach(function (l, i) {
    if (!articulos.hasOwnProperty(String(l.id_articulo))) errores.push('Línea ' + (i + 1) + ': el producto ' + l.id_articulo + ' no existe en el catálogo');
    if (!(Number(l.cantidad) > 0)) errores.push('Línea ' + (i + 1) + ': cantidad inválida');
    if (!l.almacen) errores.push('Línea ' + (i + 1) + ': falta la ubicación');
  });
  if (errores.length) return { ok: false, error: errores.join('\n') };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const hoja = getHojaIngresos();
    const idIngreso = siguienteNumero(hoja, 'ID_INGRESO', 'ING-');
    const motivo = [idIngreso, origen, (origen === 'Guía de proveedor' ? 'Guía ' : '') + documento].concat(proveedor ? [proveedor] : []).join(' · ');
    const resultados = lineas.map(function (l) {
      const r = asignarUbicacion({
        id_articulo: l.id_articulo, almacen: l.almacen, fila: l.fila, modulo: l.modulo, lado: l.lado,
        mueble: l.mueble, nivel: l.nivel, referencia: l.referencia,
        stock_inicial: Number(l.cantidad), motivo: motivo, usuario: data.usuario
      });
      return { id: l.id_articulo, cliente: clienteArticulo[String(l.id_articulo)] || '', cantidad: Number(l.cantidad), ubicacion: r.id_ubicacion, disponible: r.disponible };
    });
    const total = resultados.reduce(function (s, r) { return s + r.cantidad; }, 0);
    // Clientes del ingreso: los de sus productos (una guía puede traer productos de varios clientes)
    const clientes = resultados.map(function (r) { return r.cliente; }).filter(function (c, i, a) { return c && a.indexOf(c) === i; });
    const valores = {
      ID_INGRESO: idIngreso, FECHA_REGISTRO: new Date(), FECHA_DOCUMENTO: data.fecha || '', ORIGEN: origen,
      DOCUMENTO: documento, PROVEEDOR: proveedor, CLIENTE: clientes.join(', '), OBSERVACION: data.observacion || '',
      USUARIO: data.usuario || 'almacenero', N_LINEAS: resultados.length, TOTAL_UNIDADES: total,
      DETALLE: resultados.map(function (r) { return r.id + (r.cliente ? ' (' + r.cliente + ')' : '') + ' x' + r.cantidad + ' @' + r.ubicacion; }).join('; '),
      // Detalle exacto para el Historial (DETALLE es solo texto para leer en el Sheet)
      LINEAS_JSON: JSON.stringify(resultados.map(function (r) {
        return { id: r.id, descripcion: articulos[String(r.id)] || '', cliente: r.cliente, cantidad: r.cantidad, ubicacion: r.ubicacion };
      }))
    };
    asegurarColumna(hoja, 'LINEAS_JSON');
    const encabezados = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String);
    hoja.appendRow(encabezados.map(function (h) { return valores.hasOwnProperty(h) ? valores[h] : ''; }));
    return { ok: true, idIngreso: idIngreso, total: total, lineas: resultados };
  } finally {
    lock.releaseLock();
  }
}

// ====== HISTORIAL DE GUÍAS INGRESADAS ======
// Junta los ingresos de productos (hoja INGRESOS) y las mangas que entraron con guía (hoja BOVINAS),
// para tener el registro de cada guía de proveedor y poder cotejarla con el papel.
function getGuiasIngresadas() {
  const iso = function (v) { return v instanceof Date ? v.toISOString() : String(v || ''); };
  const out = [];

  // 1) Productos (Stock → Ingreso de mercadería)
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const hojaIng = ss.getSheetByName('INGRESOS');
  if (hojaIng && hojaIng.getLastRow() > 1) {
    const desc = {};
    sheetToObjects(getSheet(SHEET_ARTICULOS)).forEach(function (a) { desc[String(a.ID)] = a.DESCRIPCION || ''; });
    sheetToObjects(hojaIng).forEach(function (r) {
      if (!r.ID_INGRESO) return;
      let lineas = [];
      try { lineas = JSON.parse(r.LINEAS_JSON || '[]'); } catch (e) { lineas = []; }
      if (!lineas.length) lineas = detalleIngresoALineas(r.DETALLE);
      lineas.forEach(function (l) { if (!l.descripcion) l.descripcion = desc[String(l.id)] || ''; });
      out.push({
        tipo: 'productos', id: String(r.ID_INGRESO), origen: String(r.ORIGEN || ''),
        documento: String(r.DOCUMENTO || ''), proveedor: String(r.PROVEEDOR || ''), cliente: String(r.CLIENTE || ''),
        fechaRegistro: iso(r.FECHA_REGISTRO), fechaDocumento: iso(r.FECHA_DOCUMENTO),
        usuario: String(r.USUARIO || ''), observacion: String(r.OBSERVACION || ''),
        total: Number(r.TOTAL_UNIDADES) || lineas.reduce(function (s, l) { return s + (Number(l.cantidad) || 0); }, 0),
        unidad: 'und', lineas: lineas
      });
    });
  }

  // 2) Mangas (Materia prima → Ingresar mangas): una guía = mismo proveedor + N.º de guía + día
  const bovSheet = getSheet(SHEET_BOVINAS);
  if (bovSheet.getLastRow() > 1) {
    const mat = {};
    sheetToObjects(getSheet(SHEET_MATERIALES)).forEach(function (m) { mat[String(m.ID_MATERIAL || m.ID)] = m.DESCRIPCION || ''; });
    const grupos = {};
    sheetToObjects(bovSheet).forEach(function (b) {
      const guia = String(b.GUIA || '').trim();
      const origen = String(b.ORIGEN || '').trim();
      if (!b.ID_BOVINA || (!guia && !origen)) return; // mangas antiguas sin datos de ingreso
      const fecha = fechaIngresoBovina(b);
      const dia = fecha ? String(fecha).slice(0, 10) : '';
      const proveedor = String(b.PROVEEDOR || '').trim();
      const k = [origen, proveedor.toUpperCase(), guia.toUpperCase(), dia].join('|');
      if (!grupos[k]) {
        grupos[k] = {
          tipo: 'mangas', id: '', origen: origen === ORIGEN_GUIA ? 'Guía de proveedor' : (origen || 'Guía de proveedor'),
          documento: guia, proveedor: proveedor, cliente: '', fechaRegistro: fecha, fechaDocumento: '',
          usuario: String(b.ALMACENERO || ''), observacion: String(b.OBSERVACION || ''), total: 0, unidad: 'kg', lineas: []
        };
      }
      const g = grupos[k];
      g.lineas.push({
        id: String(b.ID_BOVINA), idMaterial: String(b.ID_MATERIAL || ''), descripcion: mat[String(b.ID_MATERIAL || '')] || '',
        cantidad: kg(b.PESO_INICIAL), pesoActual: kg(b.PESO_ACTUAL), estado: String(b.ESTADO || ''), ubicacion: String(b.ZONA || '')
      });
      g.total = kg(g.total + (Number(b.PESO_INICIAL) || 0));
    });
    Object.keys(grupos).forEach(function (k) {
      const g = grupos[k];
      g.id = g.lineas[0].id + (g.lineas.length > 1 ? ' … ' + g.lineas[g.lineas.length - 1].id : '');
      out.push(g);
    });
  }

  out.sort(function (a, b) { return String(b.fechaRegistro).localeCompare(String(a.fechaRegistro)); });
  return out;
}

// Ingresos antiguos (sin LINEAS_JSON): "BOL-1 (LAP) x200 @UB-0003; BOL-2 x50 @UB-0004"
function detalleIngresoALineas(detalle) {
  return String(detalle || '').split(';').map(function (t) { return t.trim(); }).filter(Boolean).map(function (t) {
    const m = t.match(/^(.+?)(?: \((.*)\))? x([\d.,]+)(?: @(.*))?$/);
    if (!m) return { id: t, descripcion: '', cliente: '', cantidad: 0, ubicacion: '' };
    return { id: m[1], descripcion: '', cliente: m[2] || '', cantidad: Number(String(m[3]).replace(',', '.')) || 0, ubicacion: m[4] || '' };
  });
}

// ====== LÓGICA: MOVIMIENTOS (historial, opcionalmente filtrado por producto) ======
function getMovimientosData(id) {
  const movimientos = sheetToObjects(getSheet(SHEET_MOVIMIENTOS));

  const resultado = movimientos.map(function (m) {
    const fechaRaw = m['FECHA/HORA'];
    return {
      fecha: fechaRaw instanceof Date ? fechaRaw.toISOString() : fechaRaw,
      id: m.ID,
      id_ubicacion: m.ID_UBICACION,
      tipo: m.TIPO,
      cantidad: m.CANTIDAD,
      motivo: m.MOTIVO,
      usuario: m.USUARIO
    };
  });

  if (id) {
    return resultado.filter(function (m) { return m.id === id; });
  }
  return resultado;
}

// ====== LÓGICA: CREAR ARTÍCULO NUEVO (catálogo) ======
function crearArticulo(data) {
  // data esperado: objeto con las mismas keys que los encabezados de ARTICULOS
  // (ID, DESCRIPCION, LITRAJE, COLOR, ANCHO, LARGO, ESPESOR, PRESENTACION,
  //  STOCK_MINIMO, STOCK_MAXIMO, ESTADO, EMPRESA, CLIENTE)
  const artSheet = getSheet(SHEET_ARTICULOS);
  const values = artSheet.getDataRange().getValues();
  const headers = values[0];

  data.ID = String(data.ID || '').trim();
  if (!data.ID) {
    return { ok: false, error: 'El ID es obligatorio' };
  }
  // En la hoja el ID suele ser número (1002) y desde la página llega como texto ("1002"):
  // se comparan como texto, sin espacios y sin distinguir mayúsculas.
  const colId = headers.indexOf('ID');
  const idNuevo = data.ID.toUpperCase();
  const yaExiste = values.slice(1).some(function (row) {
    return String(row[colId]).trim().toUpperCase() === idNuevo;
  });
  if (yaExiste) {
    return { ok: false, error: 'Ya existe un artículo con el ID "' + data.ID + '". Usa otro ID.' };
  }

  const nuevaFila = headers.map(function (h) { return data[h] !== undefined ? data[h] : ''; });
  artSheet.appendRow(nuevaFila);
    invalidarCacheStock();
  return { ok: true, id: data.ID };
}
// ====== LÓGICA: ÓRDENES DE DESPACHO ======
// Una orden puede despacharse en varias veces (despachos parciales). Cada despacho queda
// registrado en la hoja DESPACHOS con su propio número (DES-0001...), y las cantidades
// despachadas de ORDENES_DETALLE se van SUMANDO hasta completar lo solicitado.
// ====== Tolerancia de producción ======
// En bolsas casi nunca sale la cantidad exacta (piden 10,000 y salen 10,300 o 9,800) y el
// cliente lo acepta dentro de un margen. Por defecto ±10 %; se cambia con la propiedad del
// script TOLERANCIA_ORDENES (ej. 0.05 = ±5 %).
function toleranciaOrdenes() {
  const v = parseFloat(PropertiesService.getScriptProperties().getProperty('TOLERANCIA_ORDENES'));
  return isNaN(v) || v < 0 || v > 0.5 ? 0.10 : v;
}
function maximoConTolerancia(solicitada, tol) { return Math.floor(solicitada * (1 + tol) + 1e-9); }
function minimoConTolerancia(solicitada, tol) { return Math.ceil(solicitada * (1 - tol) - 1e-9); }
// Producto dado por terminado aunque no salió todo (cierre por tolerancia o "Cerrar saldo")
function esLineaCerrada(valor) { return String(valor || '').toUpperCase() === 'SI'; }

// Fila de la orden que corresponde a una línea enviada por el almacén. Se busca por código de artículo;
// si la línea no tiene código (producto escrito a mano en cobranzas) o el código se repite en la orden,
// se distingue por la descripción. Así varias líneas sin código ya no se confunden entre sí.
function filaDeLineaOrden(filasOrden, values, colId, colDesc, l) {
  const idArt = String(l.idArticulo || '').trim();
  const desc = String(l.descripcion || '').trim().toUpperCase();
  const mismaDesc = function (i) { return colDesc >= 0 && String(values[i][colDesc] || '').trim().toUpperCase() === desc; };
  const candidatas = filasOrden.filter(function (i) { return String(values[i][colId] || '').trim() === idArt; });
  if (!idArt) return desc ? candidatas.find(mismaDesc) : undefined;
  if (candidatas.length > 1 && desc) { const exacta = candidatas.find(mismaDesc); if (exacta !== undefined) return exacta; }
  return candidatas[0];
}

function getOrdenesData() {
  const ordenes = sheetToObjects(getSheet(SHEET_ORDENES));
  const conReparto = ordenes.some(function (o) { return o.REPARTO_JSON; });
  const despSede = conReparto ? despachadoPorSede() : {};
  return ordenes
    .filter(function (o) { return o.NUMERO !== '' && o.NUMERO !== null; })
    .map(function (o) {
      const fecha = o.FECHA instanceof Date ? o.FECHA.toISOString() : o.FECHA;
      const reparto = leerReparto(o.REPARTO_JSON);
      return {
        // Reparto por sedes y lo que ya salió a cada sede (por producto)
        reparto: reparto,
        despachadoSede: reparto ? (despSede[String(o.NUMERO)] || {}) : null,
        numero: String(o.NUMERO),
        fecha: fecha,
        solicitante: o.SOLICITANTE || '',
        estado: o.ESTADO || 'Pendiente',
        observaciones: o.OBSERVACIONES || '',
        // Solo si se cerró el saldo a mano ("Cerrar saldo")
        cierreMotivo: o.CIERRE_MOTIVO || '',
        fechaCierre: o.FECHA_CIERRE instanceof Date ? o.FECHA_CIERRE.toISOString() : (o.FECHA_CIERRE || ''),
        cerradaPor: o.CERRADA_POR || '',
        preorden: esTipoPreorden(o.TIPO)
      };
    });
}

// ====== PRE-ÓRDENES ======
// Una pre-orden de cobranzas llega al almacén para que la vean (y puedan ir preparando),
// pero está PROHIBIDO despacharla hasta que cobranzas genere la orden oficial.
const TIPO_PREORDEN = 'PRE-ORDEN';
const ERROR_PREORDEN = '🚫 Esta orden es una PRE-ORDEN: está prohibido despacharla. ' +
  'Primero cobranzas tiene que generar la orden oficial; en cuanto lo haga, aquí se habilita el despacho.';

function esTipoPreorden(tipo) { return String(tipo || '').trim().toUpperCase() === TIPO_PREORDEN; }

function ordenEsPreorden(numero) {
  const o = sheetToObjects(getSheet(SHEET_ORDENES)).find(function (x) { return String(x.NUMERO) === String(numero); });
  return !!o && esTipoPreorden(o.TIPO);
}

// Cobranzas convirtió la pre-orden en orden oficial: la misma orden del almacén pasa a oficial
// (conserva lo que ya se preparó) con la referencia y los datos de la orden oficial.
function oficializarOrden(data) {
  const numero = String(data.numero || '');
  if (!numero) return { ok: false, error: 'Falta el número de orden' };
  if (!data.solicitante) return { ok: false, error: 'Falta la referencia de la orden oficial' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getSheet(SHEET_ORDENES);
    const colTipo = asegurarColumna(sh, 'TIPO');
    const values = sh.getDataRange().getValues();
    const h = values[0].map(String);
    const cNum = h.indexOf('NUMERO'), cSol = h.indexOf('SOLICITANTE'), cObs = h.indexOf('OBSERVACIONES');
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cNum]) !== numero) continue;
      if (!esTipoPreorden(values[i][colTipo - 1])) {
        // Ya es oficial: si es la misma referencia, no hay nada que hacer (se puede reintentar sin problema)
        if (String(values[i][cSol]) === String(data.solicitante)) return { ok: true, numero: numero, yaOficial: true };
        return { ok: false, error: 'La orden ' + numero + ' ya es una orden oficial (' + values[i][cSol] + ').' };
      }
      sh.getRange(i + 1, cSol + 1).setValue(data.solicitante);
      if (data.observaciones) sh.getRange(i + 1, cObs + 1).setValue(data.observaciones);
      sh.getRange(i + 1, colTipo).setValue('');
      return { ok: true, numero: numero };
    }
    return { ok: false, error: 'No se encontró la orden ' + numero + ' en el almacén.' };
  } finally {
    lock.releaseLock();
  }
}

function getOrdenDetalle(numero) {
  const detalle = sheetToObjects(getSheet(SHEET_ORDENES_DETALLE));
  const tol = toleranciaOrdenes();
  return detalle
    .filter(function (d) { return String(d.NUMERO_ORDEN) === String(numero); })
    .map(function (d) {
      const solicitada = Number(d.CANTIDAD_SOLICITADA) || 0;
      const despachada = Number(d.CANTIDAD_DESPACHADA) || 0;
      const cerrada = esLineaCerrada(d.LINEA_CERRADA);
      return {
        cerrada: cerrada,
        tolerancia: tol,
        // Lo máximo que todavía puede salir (pedido + tolerancia − lo ya despachado)
        cantidadMaxima: cerrada ? 0 : Math.max(maximoConTolerancia(solicitada, tol) - despachada, 0),
        idArticulo: d.ID_ARTICULO,
        descripcion: d.DESCRIPCION || '',
        cantidadSolicitada: solicitada,
        cantidadDespachada: despachada,
        cantidadPreparada: Number(d.CANTIDAD_PREPARADA) || 0,
        fechaAvance: d.FECHA_AVANCE instanceof Date ? d.FECHA_AVANCE.toISOString() : (d.FECHA_AVANCE || ''),
        // El material todavía se está sellando en la máquina (no hay cantidad lista aún)
        enSelladora: String(d.EN_SELLADORA || '').toUpperCase() === 'SI',
        cantidadPendiente: cerrada ? 0 : Math.max(solicitada - despachada, 0),
        idUbicacion: d.ID_UBICACION || '',
        estadoLinea: d.ESTADO_LINEA || 'Pendiente'
      };
    });
}

// Siguiente número correlativo (ORD-0001, DES-0001...) a partir del mayor que ya existe.
// No usa la cantidad de filas, para no repetir números si alguien borra una fila.
function siguienteNumero(sheet, columna, prefijo) {
  const values = sheet.getDataRange().getValues();
  const col = values[0].map(String).indexOf(columna);
  let max = 0;
  for (let i = 1; i < values.length; i++) {
    const n = parseInt(String(values[i][col] || '').replace(prefijo, ''), 10);
    if (!isNaN(n) && n > max) max = n;
  }
  return prefijo + String(max + 1).padStart(4, '0');
}

function crearOrden(data) {
  // data esperado: { solicitante, observaciones, lineas: [{idArticulo, descripcion, cantidad}] }
  if (!data.solicitante) return { ok: false, error: 'El solicitante es obligatorio' };
  if (!data.lineas || !data.lineas.length) return { ok: false, error: 'Agrega al menos un producto' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ordenSheet = getSheet(SHEET_ORDENES);
    const detalleSheet = getSheet(SHEET_ORDENES_DETALLE);
    const numero = siguienteNumero(ordenSheet, 'NUMERO', 'ORD-');
    const ahora = new Date();

    const colTipo = asegurarColumna(ordenSheet, 'TIPO');
    ordenSheet.appendRow([numero, ahora, data.solicitante, 'Pendiente', data.observaciones || '']);
    // Pre-orden de cobranzas: se ve en el almacén, pero NO se puede despachar hasta que sea orden oficial
    if (data.preorden === true) ordenSheet.getRange(ordenSheet.getLastRow(), colTipo).setValue(TIPO_PREORDEN);

    data.lineas.forEach(function (l) {
      detalleSheet.appendRow([numero, l.idArticulo, l.descripcion || '', l.cantidad, 0, '', 'Pendiente']);
    });
    // Reparto por sedes (si la orden ya lo trae de cobranzas)
    const reparto = limpiarReparto(data.reparto);
    if (reparto) ordenSheet.getRange(ordenSheet.getLastRow(), asegurarColumna(ordenSheet, 'REPARTO_JSON')).setValue(JSON.stringify(reparto));

    return { ok: true, numero: numero, preorden: data.preorden === true };
  } finally {
    lock.releaseLock();
  }
}

function getHojaDespachos() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(SHEET_DESPACHOS);
  if (!sh) {
    sh = ss.insertSheet(SHEET_DESPACHOS);
    sh.appendRow(['ID_DESPACHO', 'NUMERO_ORDEN', 'FECHA', 'ID_ARTICULO', 'DESCRIPCION', 'CANTIDAD', 'ID_UBICACION', 'USUARIO']);
  }
  return sh;
}

// Despachos registrados (todos, o solo los de una orden). Los usa también la app de cobranzas
// para generar automáticamente sus guías de salida.
function getDespachos(numero) {
  const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_DESPACHOS);
  if (!sh) return [];
  return sheetToObjects(sh)
    .filter(function (d) { return d.ID_DESPACHO && (!numero || String(d.NUMERO_ORDEN) === String(numero)); })
    .map(function (d) {
      return {
        idDespacho: String(d.ID_DESPACHO),
        numero: String(d.NUMERO_ORDEN),
        fecha: d.FECHA instanceof Date ? d.FECHA.toISOString() : d.FECHA,
        idArticulo: d.ID_ARTICULO,
        descripcion: d.DESCRIPCION || '',
        cantidad: Number(d.CANTIDAD) || 0,
        idUbicacion: d.ID_UBICACION || '',
        usuario: d.USUARIO || '',
        sede: d.SEDE || ''
      };
    });
}

// ====== REPARTO POR SEDES ======
// Orden de un cliente (ej. SSAYS) para un cliente suyo (ej. UPN) con varias sedes: la orden es una sola,
// pero el almacén atiende sede por sede (o varias juntas). Lo arma cobranzas:
// { subcliente, sedes:[…], cant:{ ID_ARTICULO:[cantidad por sede] } }
function limpiarReparto(r) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.sedes) || !r.sedes.length) return null;
  const sedes = r.sedes.slice(0, 40).map(function (s) { return String(s || '').trim().slice(0, 60); }).filter(Boolean);
  if (!sedes.length) return null;
  const cant = {};
  Object.keys(r.cant || {}).slice(0, 500).forEach(function (k) {
    const v = Array.isArray(r.cant[k]) ? r.cant[k] : [];
    cant[String(k).trim().toUpperCase()] = sedes.map(function (s, j) { const n = Number(v[j]); return isFinite(n) && n > 0 ? n : 0; });
  });
  return { subcliente: String(r.subcliente || '').trim().slice(0, 80), sedes: sedes, cant: cant };
}
function leerReparto(json) {
  if (!json) return null;
  try { return limpiarReparto(JSON.parse(json)); } catch (e) { return null; }
}

// Cobranzas guardó (o cambió) el reparto de una orden que ya está en el almacén
function guardarReparto(data) {
  const numero = String(data.numero || '');
  if (!numero) return { ok: false, error: 'Falta el número de orden' };
  const reparto = limpiarReparto(data.reparto);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getSheet(SHEET_ORDENES);
    const col = asegurarColumna(sh, 'REPARTO_JSON');
    const values = sh.getDataRange().getValues();
    const cNum = values[0].map(String).indexOf('NUMERO');
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cNum]) !== numero) continue;
      sh.getRange(i + 1, col).setValue(reparto ? JSON.stringify(reparto) : '');
      return { ok: true, numero: numero, sedes: reparto ? reparto.sedes.length : 0 };
    }
    return { ok: false, error: 'No se encontró la orden ' + numero + ' en el almacén.' };
  } finally {
    lock.releaseLock();
  }
}

// Despachado por sede de cada orden: { 'ORD-0010': { 'Lima Norte': { 'B1': 100 } } }
function despachadoPorSede() {
  const m = {};
  getDespachos().forEach(function (d) {
    if (!d.sede) return;
    const o = m[d.numero] = m[d.numero] || {};
    const s = o[d.sede] = o[d.sede] || {};
    const k = String(d.idArticulo).trim().toUpperCase();
    s[k] = (s[k] || 0) + d.cantidad;
  });
  return m;
}

// Avance sin despachar: la almacenera registra lo que ya tiene listo/separado para la orden.
// No mueve stock ni genera guía (la mercadería no ha salido). Se guarda en ORDENES_DETALLE,
// columnas CANTIDAD_PREPARADA y FECHA_AVANCE (se crean solas). Es una cantidad absoluta:
// "hoy hay 3,000 listos", no se suma a lo anterior.
function guardarAvanceOrden(data) {
  // data esperado: { numero, lineas: [{idArticulo, cantidadPreparada, enSelladora}], usuario }
  // enSelladora (opcional, true/false): el producto se está haciendo en la máquina
  const numero = String(data.numero || '');
  if (!numero) return { ok: false, error: 'Falta el número de orden' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const detalleSheet = getSheet(SHEET_ORDENES_DETALLE);
    const colPrep = asegurarColumna(detalleSheet, 'CANTIDAD_PREPARADA');
    const colFechaAv = asegurarColumna(detalleSheet, 'FECHA_AVANCE');
    const colSell = asegurarColumna(detalleSheet, 'EN_SELLADORA');
    const values = detalleSheet.getDataRange().getValues();
    const headers = values[0].map(String);
    const colNumero = headers.indexOf('NUMERO_ORDEN');
    const colId = headers.indexOf('ID_ARTICULO');
    const colCantSol = headers.indexOf('CANTIDAD_SOLICITADA');
    const colCantDesp = headers.indexOf('CANTIDAD_DESPACHADA');

    const filasOrden = [];
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][colNumero]) === numero) filasOrden.push(i);
    }
    if (!filasOrden.length) return { ok: false, error: 'No se encontró la orden ' + numero };

    const errores = [];
    const cambios = [];
    const tol = toleranciaOrdenes();
    const colCerrada = headers.indexOf('LINEA_CERRADA');
    const colDesc = headers.indexOf('DESCRIPCION') >= 0 ? headers.indexOf('DESCRIPCION') : 2;
    (data.lineas || []).forEach(function (l) {
      const idArt = String(l.idArticulo || '').trim() || String(l.descripcion || '(sin código)');
      const fila = filaDeLineaOrden(filasOrden, values, colId, colDesc, l);
      if (fila === undefined) { errores.push(idArt + ': no pertenece a esta orden'); return; }
      const cantidad = Math.max(Number(l.cantidadPreparada) || 0, 0);
      const cerrada = colCerrada >= 0 && esLineaCerrada(values[fila][colCerrada]);
      // Puede quedar listo hasta el pedido + la tolerancia
      const pendiente = cerrada ? 0 : Math.max(maximoConTolerancia(Number(values[fila][colCantSol]) || 0, tol) - (Number(values[fila][colCantDesp]) || 0), 0);
      if (cantidad > pendiente) { errores.push(idArt + (cerrada ? ': ya está cerrado' : ': como máximo pueden quedar ' + pendiente + ' listos')); return; }
      const sellActual = String(values[fila][colSell - 1] || '').toUpperCase() === 'SI';
      const sellNuevo = typeof l.enSelladora === 'boolean' ? l.enSelladora : sellActual;
      if (cantidad === (Number(values[fila][colPrep - 1]) || 0) && sellNuevo === sellActual) return; // sin cambios
      cambios.push({ fila: fila, cantidad: cantidad, enSelladora: sellNuevo });
    });
    if (errores.length) return { ok: false, error: errores.join('\n') };

    const ahora = new Date();
    cambios.forEach(function (c) {
      detalleSheet.getRange(c.fila + 1, colPrep).setValue(c.cantidad);
      detalleSheet.getRange(c.fila + 1, colFechaAv).setValue(ahora);
      detalleSheet.getRange(c.fila + 1, colSell).setValue(c.enSelladora ? 'SI' : '');
      values[c.fila][colPrep - 1] = c.cantidad;
      values[c.fila][colSell - 1] = c.enSelladora ? 'SI' : '';
    });

    // Si la orden aún no tuvo despachos, su estado refleja si ya hay algo listo o en la máquina
    const huboDespachos = filasOrden.some(function (i) { return (Number(values[i][colCantDesp]) || 0) > 0; });
    let estado = null;
    if (!huboDespachos) {
      estado = filasOrden.some(function (i) {
        return (Number(values[i][colPrep - 1]) || 0) > 0 || String(values[i][colSell - 1] || '').toUpperCase() === 'SI';
      }) ? 'En preparación' : 'Pendiente';
      const ordenSheet = getSheet(SHEET_ORDENES);
      const ov = ordenSheet.getDataRange().getValues();
      const oh = ov[0].map(String);
      for (let i = 1; i < ov.length; i++) {
        if (String(ov[i][oh.indexOf('NUMERO')]) === numero) {
          // Una orden cerrada a mano no se reabre por guardar un avance
          if (String(ov[i][oh.indexOf('ESTADO')]) === 'Cerrada') { estado = 'Cerrada'; break; }
          ordenSheet.getRange(i + 1, oh.indexOf('ESTADO') + 1).setValue(estado);
          break;
        }
      }
    }
    return { ok: true, actualizadas: cambios.length, estado: estado };
  } finally {
    lock.releaseLock();
  }
}

// Reparte una salida entre las ubicaciones con stock: si una sola alcanza, sale de la más chica que alcance
// (así no se abren dos rumas); si no, de las más grandes primero. null si no alcanza el stock total.
// La misma regla está en modules/ordenes.js (repartirStockFront) para mostrar de dónde saldrá.
function repartirStock(disponibles, cantidad) {
  const conStock = disponibles.filter(function (d) { return d.hay > 0; });
  const total = conStock.reduce(function (s, d) { return s + d.hay; }, 0);
  if (total < cantidad) return null;
  const alcanza = conStock.filter(function (d) { return d.hay >= cantidad; }).sort(function (a, b) { return a.hay - b.hay; });
  if (alcanza.length) return [{ ubic: alcanza[0].ubic, cant: cantidad }];
  const piezas = [];
  let falta = cantidad;
  conStock.slice().sort(function (a, b) { return b.hay - a.hay; }).forEach(function (d) {
    if (falta <= 0) return;
    const sale = Math.min(d.hay, falta);
    piezas.push({ ubic: d.ubic, cant: sale });
    falta -= sale;
  });
  return piezas;
}

function despacharOrden(data) {
  // data esperado: { numero, lineas: [{idArticulo, descripcion, idUbicacion, cantidadDespachar}], usuario, descontarStock }
  // descontarStock === false: mientras el stock de bolsas aún se está cargando, el despacho se registra
  // (guía, cantidades despachadas, estado) SIN pedir ubicación ni validar/descontar stock.
  const numero = String(data.numero || '');
  const descontarStock = data.descontarStock !== false;
  if (!numero) return { ok: false, error: 'Falta el número de orden' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // Prohibido despachar sin orden oficial (se revisa dentro del candado: no se cuela un despacho)
    if (ordenEsPreorden(numero)) return { ok: false, preorden: true, error: ERROR_PREORDEN };
    const detalleSheet = getSheet(SHEET_ORDENES_DETALLE);
    asegurarColumna(detalleSheet, 'LINEA_CERRADA');
    const values = detalleSheet.getDataRange().getValues();
    const headers = values[0].map(String);
    const colNumero = headers.indexOf('NUMERO_ORDEN');
    const colId = headers.indexOf('ID_ARTICULO');
    const colCantSol = headers.indexOf('CANTIDAD_SOLICITADA');
    const colCantDesp = headers.indexOf('CANTIDAD_DESPACHADA');
    const colUbic = headers.indexOf('ID_UBICACION');
    const colEstadoLinea = headers.indexOf('ESTADO_LINEA');
    const colPrep = headers.indexOf('CANTIDAD_PREPARADA'); // -1 si nunca se guardó un avance
    const colCerrada = headers.indexOf('LINEA_CERRADA');
    const colDescL = headers.indexOf('DESCRIPCION') >= 0 ? headers.indexOf('DESCRIPCION') : 2;
    const tol = toleranciaOrdenes();
    const lineaTerminada = function (i) {
      return esLineaCerrada(values[i][colCerrada]) || (Number(values[i][colCantDesp]) || 0) >= (Number(values[i][colCantSol]) || 0);
    };

    const filasOrden = [];
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][colNumero]) === numero) filasOrden.push(i);
    }
    if (!filasOrden.length) return { ok: false, error: 'No se encontró la orden ' + numero };

    // Stock por artículo y ubicación, para validar antes de mover nada
    const ubicValues = getSheet(SHEET_UBICACION).getDataRange().getValues();
    const uh = ubicValues[0].map(String);
    const uUbic = uh.indexOf('ID_UBICACION'), uArt = uh.indexOf('ID'), uStock = uh.indexOf('STOCK_DISPONIBLE');
    const stock = {};
    const ubicPorArt = {};
    for (let i = 1; i < ubicValues.length; i++) {
      const art = String(ubicValues[i][uArt]), ub = String(ubicValues[i][uUbic]);
      stock[art + '|' + ub] = Number(ubicValues[i][uStock]) || 0;
      ubicPorArt[art] = ubicPorArt[art] || [];
      if (ubicPorArt[art].indexOf(ub) === -1) ubicPorArt[art].push(ub);
    }

    // 1) Validar todo. Si algo falla no se despacha nada (todo o nada).
    const errores = [];
    const sinStock = [];
    const aplicar = [];
    const pendientePorFila = {};
    data.lineas.forEach(function (l) {
      const cantidad = Number(l.cantidadDespachar) || 0;
      if (cantidad <= 0) return;
      const idArt = String(l.idArticulo || '').trim();
      const fila = filaDeLineaOrden(filasOrden, values, colId, colDescL, l);
      // Nombre para los avisos: el código o, si la línea no tiene código, su descripción
      const nombreL = idArt || String(l.descripcion || '(sin código)');
      if (fila === undefined) { errores.push(nombreL + ': no pertenece a esta orden'); return; }
      if (esLineaCerrada(values[fila][colCerrada])) { errores.push(nombreL + ': ya está cerrado, no se puede despachar más'); return; }
      const solicitadaL = Number(values[fila][colCantSol]) || 0;
      const despachadaL = Number(values[fila][colCantDesp]) || 0;
      // Puede salir hasta el pedido + la tolerancia (ej. 10,000 pedidas → hasta 11,000 con ±10 %)
      if (pendientePorFila[fila] === undefined) {
        pendientePorFila[fila] = Math.max(maximoConTolerancia(solicitadaL, tol) - despachadaL, 0);
      }
      if (cantidad > pendientePorFila[fila]) {
        errores.push(nombreL + ': como máximo pueden salir ' + pendientePorFila[fila] + ' (pedido + ' + Math.round(tol * 100) + ' %)'); return;
      }
      // "Dar por completo": solo si con este despacho llega al mínimo aceptado (pedido − tolerancia)
      let cerrar = false;
      if (l.cerrarLinea === true && despachadaL + cantidad < solicitadaL) {
        if (despachadaL + cantidad < minimoConTolerancia(solicitadaL, tol)) {
          errores.push(nombreL + ': para darlo por completo debe llegar al menos a ' + minimoConTolerancia(solicitadaL, tol) + '. Si el cliente ya no quiere el resto, usa "Cerrar saldo".'); return;
        }
        cerrar = true;
      }
      // De dónde sale: la ubicación elegida o, si no se eligió, el sistema la reparte entre las que tienen stock
      let piezas = [{ ubic: '', cant: cantidad }];
      if (descontarStock) {
        if (l.idUbicacion) {
          const clave = idArt + '|' + String(l.idUbicacion);
          if (stock[clave] === undefined) { errores.push(idArt + ': no está en la ubicación ' + l.idUbicacion); return; }
          if (cantidad > stock[clave]) { errores.push(idArt + ': en ' + l.idUbicacion + ' solo hay ' + stock[clave]); return; }
          piezas = [{ ubic: String(l.idUbicacion), cant: cantidad }];
        } else {
          const disponibles = (ubicPorArt[idArt] || []).map(function (u) { return { ubic: u, hay: stock[idArt + '|' + u] }; });
          const r = repartirStock(disponibles, cantidad);
          if (!r) {
            const hay = disponibles.reduce(function (s, d) { return s + Math.max(d.hay, 0); }, 0);
            sinStock.push({ id: idArt, hay: hay, sale: cantidad });
            errores.push(idArt + ': en el sistema solo hay ' + hay + ' y quieren salir ' + cantidad + '. Primero registra el ingreso (Stock → Ingreso de mercadería).');
            return;
          }
          piezas = r;
        }
        piezas.forEach(function (p) { stock[idArt + '|' + p.ubic] -= p.cant; });
      }

      pendientePorFila[fila] -= cantidad;
      piezas.forEach(function (p, k) {
        // "Dar por completo" se aplica una sola vez (en la última parte)
        aplicar.push({ fila: fila, idArticulo: l.idArticulo, descripcion: l.descripcion || '', idUbicacion: p.ubic, cantidad: p.cant, cerrar: cerrar && k === piezas.length - 1, sede: String(l.sede || '').slice(0, 60) });
      });
    });
    if (errores.length) return { ok: false, error: errores.join('\n'), sinStock: sinStock };
    if (!aplicar.length) return { ok: false, error: 'No hay cantidades a despachar.' };

    // 2) Aplicar: descontar stock, sumar lo despachado y registrar el despacho
    const despSheet = getHojaDespachos();
    // Sede del cliente final a la que va cada línea (órdenes con reparto por sedes)
    const colSedeDesp = aplicar.some(function (a) { return a.sede; }) ? asegurarColumna(despSheet, 'SEDE') : 0;
    const idDespacho = siguienteNumero(despSheet, 'ID_DESPACHO', 'DES-');
    const usuario = data.usuario || 'almacenero';
    const ahora = new Date();
    const guia = [];

    aplicar.forEach(function (a) {
      if (descontarStock) {
        const mov = registrarMovimiento({
          id_articulo: a.idArticulo,
          id_ubicacion: a.idUbicacion,
          tipo: 'Salida',
          cantidad: a.cantidad,
          motivo: 'Despacho ' + idDespacho + ' de orden ' + numero + (a.sede ? ' · ' + a.sede : ''),
          usuario: usuario
        });
        if (!mov.ok) throw new Error(a.idArticulo + ': ' + mov.error);
      }

      const solicitada = Number(values[a.fila][colCantSol]) || 0;
      const despachada = (Number(values[a.fila][colCantDesp]) || 0) + a.cantidad;
      values[a.fila][colCantDesp] = despachada;
      const ubicPrevias = String(values[a.fila][colUbic] || '').split(', ').filter(Boolean);
      if (a.idUbicacion && ubicPrevias.indexOf(String(a.idUbicacion)) === -1) ubicPrevias.push(String(a.idUbicacion));
      detalleSheet.getRange(a.fila + 1, colCantDesp + 1).setValue(despachada);
      detalleSheet.getRange(a.fila + 1, colUbic + 1).setValue(ubicPrevias.join(', '));
      // Dado por completo dentro de la tolerancia (ej. salieron 9,800 de 10,000)
      if (a.cerrar) {
        values[a.fila][colCerrada] = 'SI';
        detalleSheet.getRange(a.fila + 1, colCerrada + 1).setValue('SI');
      }
      const terminada = lineaTerminada(a.fila);
      detalleSheet.getRange(a.fila + 1, colEstadoLinea + 1).setValue(terminada ? 'Despachado' : 'Parcial');
      // Si ya salió todo, deja de estar "en selladora"
      const colSell = headers.indexOf('EN_SELLADORA');
      if (colSell >= 0 && terminada) detalleSheet.getRange(a.fila + 1, colSell + 1).setValue('');
      // Lo que estaba listo y ya salió deja de contarse como "listo" (si el producto terminó, no queda nada listo)
      if (colPrep >= 0) {
        const preparada = terminada ? 0 : Math.max((Number(values[a.fila][colPrep]) || 0) - a.cantidad, 0);
        values[a.fila][colPrep] = preparada;
        detalleSheet.getRange(a.fila + 1, colPrep + 1).setValue(preparada);
      }

      despSheet.appendRow([idDespacho, numero, ahora, a.idArticulo, a.descripcion, a.cantidad, a.idUbicacion, usuario]);
      if (colSedeDesp && a.sede) despSheet.getRange(despSheet.getLastRow(), colSedeDesp).setValue(a.sede);
      // En la guía, un producto que salió de varias ubicaciones va en una sola línea (por sede, si la tiene)
      const enGuia = guia.find(function (g) { return String(g.id) === String(a.idArticulo) && (g.sede || '') === a.sede; });
      if (enGuia) {
        enGuia.cantidad += a.cantidad;
        if (a.idUbicacion) enGuia.ubicacion = enGuia.ubicacion ? enGuia.ubicacion + ', ' + a.idUbicacion : a.idUbicacion;
      } else {
        guia.push({ id: a.idArticulo, descripcion: a.descripcion, cantidad: a.cantidad, ubicacion: a.idUbicacion, sede: a.sede });
      }
    });

    // 3) Estado de la orden mirando TODAS sus líneas (no solo las de este despacho)
    const completa = filasOrden.every(lineaTerminada);
    const estado = completa ? 'Despachada' : 'Despachada parcial';

    const ordenSheet = getSheet(SHEET_ORDENES);
    const ordenValues = ordenSheet.getDataRange().getValues();
    const ordenHeaders = ordenValues[0].map(String);
    const colOrdenNumero = ordenHeaders.indexOf('NUMERO');
    const colOrdenEstado = ordenHeaders.indexOf('ESTADO');
    for (let i = 1; i < ordenValues.length; i++) {
      if (String(ordenValues[i][colOrdenNumero]) === numero) {
        ordenSheet.getRange(i + 1, colOrdenEstado + 1).setValue(estado);
        break;
      }
    }

    return { ok: true, idDespacho: idDespacho, estado: estado, guia: guia };
  } finally {
    lock.releaseLock();
  }
}

// "Cerrar saldo": el cliente ya no quiere lo que falta (o se acordó entregar menos).
// Da por terminados los productos con saldo y la orden queda "Cerrada", con motivo, fecha
// y quién la cerró. No borra nada: lo despachado y sus guías se mantienen.
function cerrarSaldoOrden(data) {
  // data esperado: { numero, motivo, usuario }
  const numero = String(data.numero || '');
  const motivo = String(data.motivo || '').trim().slice(0, 300);
  if (!numero) return { ok: false, error: 'Falta el número de orden' };
  if (!motivo) return { ok: false, error: 'Escribe el motivo del cierre' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (ordenEsPreorden(numero)) return { ok: false, preorden: true, error: 'Esta orden es una PRE-ORDEN: no se puede cerrar el saldo hasta que sea orden oficial.' };
    const detalleSheet = getSheet(SHEET_ORDENES_DETALLE);
    asegurarColumna(detalleSheet, 'LINEA_CERRADA');
    const values = detalleSheet.getDataRange().getValues();
    const headers = values[0].map(String);
    const colNumero = headers.indexOf('NUMERO_ORDEN');
    const colCantSol = headers.indexOf('CANTIDAD_SOLICITADA');
    const colCantDesp = headers.indexOf('CANTIDAD_DESPACHADA');
    const colEstadoLinea = headers.indexOf('ESTADO_LINEA');
    const colCerrada = headers.indexOf('LINEA_CERRADA');
    const colPrep = headers.indexOf('CANTIDAD_PREPARADA');
    const colSell = headers.indexOf('EN_SELLADORA');

    const filasOrden = [];
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][colNumero]) === numero) filasOrden.push(i);
    }
    if (!filasOrden.length) return { ok: false, error: 'No se encontró la orden ' + numero };

    let cerradas = 0;
    filasOrden.forEach(function (i) {
      const terminada = esLineaCerrada(values[i][colCerrada]) || (Number(values[i][colCantDesp]) || 0) >= (Number(values[i][colCantSol]) || 0);
      if (terminada) return;
      detalleSheet.getRange(i + 1, colCerrada + 1).setValue('SI');
      detalleSheet.getRange(i + 1, colEstadoLinea + 1).setValue('Cerrada');
      if (colPrep >= 0) detalleSheet.getRange(i + 1, colPrep + 1).setValue(0);
      if (colSell >= 0) detalleSheet.getRange(i + 1, colSell + 1).setValue('');
      cerradas++;
    });
    if (!cerradas) return { ok: false, error: 'Esta orden no tiene saldo pendiente.' };

    const ordenSheet = getSheet(SHEET_ORDENES);
    const colMotivo = asegurarColumna(ordenSheet, 'CIERRE_MOTIVO');
    const colFecha = asegurarColumna(ordenSheet, 'FECHA_CIERRE');
    const colPor = asegurarColumna(ordenSheet, 'CERRADA_POR');
    const ov = ordenSheet.getDataRange().getValues();
    const oh = ov[0].map(String);
    for (let i = 1; i < ov.length; i++) {
      if (String(ov[i][oh.indexOf('NUMERO')]) === numero) {
        ordenSheet.getRange(i + 1, oh.indexOf('ESTADO') + 1).setValue('Cerrada');
        ordenSheet.getRange(i + 1, colMotivo).setValue(motivo);
        ordenSheet.getRange(i + 1, colFecha).setValue(new Date());
        ordenSheet.getRange(i + 1, colPor).setValue(String(data.usuario || 'almacenero'));
        break;
      }
    }
    return { ok: true, estado: 'Cerrada', productosCerrados: cerradas };
  } finally {
    lock.releaseLock();
  }
}

const ZONAS_VALIDAS = ['Zona 1', 'Zona 2', 'Zona 3', 'Zona 4'];
function asegurarColumna(sheet, nombre) {
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const i = headers.indexOf(nombre);
  if (i === -1) { sheet.getRange(1, lastCol + 1).setValue(nombre); return lastCol + 1; }
  return i + 1;
}

// Origen de una manga: llega con guía del proveedor, o se agrega por ajuste de inventario
// (mangas encontradas que no estaban en el sistema y no se sabe de quién vienen).
const ORIGEN_GUIA = 'Guía';
const ORIGEN_AJUSTE = 'Ajuste de inventario';

function ingresarBovinas(data) {
  // data: { id_material, pesos:[...], proveedor, almacenero, zona, origen, guia, observacion }
  if (!data.id_material || !data.pesos || !data.pesos.length) {
    return { ok: false, error: 'Faltan datos (material o pesos)' };
  }
  const zona = String(data.zona || '').trim();
  if (zona && ZONAS_VALIDAS.indexOf(zona) === -1) return { ok: false, error: 'Zona inválida' };
  const origen = String(data.origen || '').trim();
  const guia = String(data.guia || '').trim();
  const observacion = String(data.observacion || '').trim();
  if (origen === ORIGEN_GUIA && (!guia || !String(data.proveedor || '').trim())) {
    return { ok: false, error: 'Para ingresar con guía, indica el N.º de guía y el proveedor.' };
  }
  if (origen === ORIGEN_AJUSTE && !observacion) {
    return { ok: false, error: 'Para un ajuste de inventario, escribe el motivo (dónde se encontró, etc.).' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const bovSheet = getSheet(SHEET_BOVINAS);
    asegurarColumna(bovSheet, 'ZONA');
    asegurarColumna(bovSheet, 'ORIGEN');
    asegurarColumna(bovSheet, 'GUIA');
    asegurarColumna(bovSheet, 'OBSERVACION');
    const colFecha = columnaFechaBovinas(bovSheet);
    const nCols = bovSheet.getLastColumn();
    const headers = bovSheet.getRange(1, 1, 1, nCols).getValues()[0].map(String);
    const lastRow = bovSheet.getLastRow();
    const ahora = new Date();
    const creadas = [];

    const filas = data.pesos.map(function (peso, i) {
      const id = 'BOV-' + String(lastRow + i).padStart(4, '0');
      creadas.push(id);
      const fila = new Array(nCols).fill('');
      const put = function (h, v) { const c = headers.indexOf(h); if (c !== -1) fila[c] = v; };
      put('ID_BOVINA', id); put('ID_MATERIAL', data.id_material);
      put('PESO_INICIAL', kg(peso)); put('PESO_ACTUAL', kg(peso));
      put('PROVEEDOR', data.proveedor || ''); put('ALMACENERO', data.almacenero || '');
      put('ESTADO', 'Disponible'); put('ZONA', zona);
      put('ORIGEN', origen); put('GUIA', guia); put('OBSERVACION', observacion);
      fila[colFecha - 1] = ahora; // fecha de ingreso, para contar los días en almacén
      return fila;
    });
    bovSheet.getRange(lastRow + 1, 1, filas.length, nCols).setValues(filas);

    // Las altas sin guía quedan también en AJUSTES, para auditar cuántas entran así
    if (origen === ORIGEN_AJUSTE) {
      const ajustes = getHojaAjustes();
      creadas.forEach(function (id, i) {
        ajustes.appendRow([ahora, 'ALTA SIN GUIA', data.id_material, id, '', data.pesos[i], data.almacenero || '', observacion]);
      });
    }

    invalidarCacheStock();
    return { ok: true, bovinasCreadas: creadas };
  } finally {
    lock.releaseLock();
  }
}

// La columna de fecha de ingreso de BOVINAS puede llamarse "FECHA Y HORA", "FECHA", "FECHA/HORA"…
// Se acepta cualquier encabezado que empiece por "FECHA" (sin importar mayúsculas ni espacios).
function esEncabezadoFecha(h) {
  return String(h || '').trim().toUpperCase().indexOf('FECHA') === 0;
}

// Número de columna (1-based) de la fecha de ingreso; si no existe ninguna, crea "FECHA Y HORA"
function columnaFechaBovinas(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const i = headers.findIndex(esEncabezadoFecha);
  return i !== -1 ? i + 1 : asegurarColumna(sheet, 'FECHA Y HORA');
}

function fechaIngresoBovina(b) {
  const clave = Object.keys(b).find(esEncabezadoFecha);
  const v = clave ? b[clave] : '';
  return v instanceof Date ? v.toISOString() : (v || '');
}

// Todos los pesos se guardan con 2 decimales. Las restas en JavaScript dejan "colas"
// (59.4 - 1.5 = 57.900000000000006) que luego no cuadran en las fórmulas del Sheet.
function kg(x) { return Math.round((Number(x) || 0) * 100) / 100; }
function millaresRedondo(x) { return Math.round((Number(x) || 0) * 1000) / 1000; }

/**
 * EJECÚTALA UNA SOLA VEZ desde el editor: redondea a 2 decimales los pesos que ya están guardados
 * en BOVINAS (PESO_INICIAL, PESO_ACTUAL) y PRODUCCION (PESO_MANGA_INICIO, PESO_TUCO, PESO_UTILIZADO),
 * y los millares a 3 decimales. No cambia nada más.
 */
function redondearPesosGuardados() {
  const tareas = [
    { hoja: SHEET_BOVINAS, cols: { PESO_INICIAL: kg, PESO_ACTUAL: kg } },
    { hoja: SHEET_PRODUCCION, cols: { PESO_MANGA_INICIO: kg, PESO_TUCO: kg, PESO_UTILIZADO: kg, MILLARES: millaresRedondo } }
  ];
  const resumen = [];
  tareas.forEach(function (t) {
    const sh = getSheet(t.hoja);
    const last = sh.getLastRow();
    if (last < 2) return;
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    Object.keys(t.cols).forEach(function (nombre) {
      const c = headers.indexOf(nombre);
      if (c === -1) return;
      const rango = sh.getRange(2, c + 1, last - 1, 1);
      let cambiados = 0;
      const nuevos = rango.getValues().map(function (r) {
        const v = r[0];
        if (v === '' || v === null || typeof v !== 'number') return [v];
        const nv = t.cols[nombre](v);
        if (nv !== v) cambiados++;
        return [nv];
      });
      rango.setValues(nuevos);
      resumen.push(t.hoja + '.' + nombre + ': ' + cambiados + ' corregidos');
    });
  });
  invalidarCacheStock();
  Logger.log(resumen.join('\n'));
}

function getBovinas(idMaterial) {
  const bovinas = sheetToObjects(getSheet(SHEET_BOVINAS));
  const corridas = {};
  sheetToObjects(getSheet(SHEET_PRODUCCION)).forEach(function (p) {
    if (p.ID_MANGA) corridas[p.ID_MANGA] = (corridas[p.ID_MANGA] || 0) + 1;
  });
  return bovinas
    .filter(function (b) {
      return (!idMaterial || b.ID_MATERIAL === idMaterial) && b.ESTADO !== 'Eliminado' && b.ESTADO !== 'Faltante';
    })
    .map(function (b) {
      const estado = (b.ESTADO === 'En proceso' || b.ESTADO === 'Reservada')
        ? b.ESTADO
        : ((Number(b.PESO_ACTUAL) || 0) > 0 ? 'Disponible' : 'Agotada');
      return {
        idBovina: b.ID_BOVINA, proveedor: b.PROVEEDOR || '', almacenero: b.ALMACENERO || '',
        zona: b.ZONA || '',
        origen: b.ORIGEN || '', guia: b.GUIA || '', observacion: b.OBSERVACION || '',
        fecha: fechaIngresoBovina(b), pesoInicial: kg(b.PESO_INICIAL),
        pesoActual: kg(b.PESO_ACTUAL), nCorridas: corridas[b.ID_BOVINA] || 0, estado: estado,
        reservadaPor: b.ESTADO === 'Reservada' ? (b.RESERVADA_POR || '') : ''
      };
    });
}

function getMateriaPrimaStock() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('mp_stock');
  if (hit) return JSON.parse(hit);

  const materiales = sheetToObjects(getSheet(SHEET_MATERIALES));
  const bovinas = sheetToObjects(getSheet(SHEET_BOVINAS));
  const produccion = sheetToObjects(getSheet(SHEET_PRODUCCION));

  const corridasPorManga = {}, kgPorManga = {};
  produccion.forEach(function (p) {
    const id = p.ID_MANGA; if (!id) return;
    corridasPorManga[id] = (corridasPorManga[id] || 0) + 1;
    kgPorManga[id] = (kgPorManga[id] || 0) + (Number(p.PESO_UTILIZADO) || 0);
  });

  const agg = {};
  bovinas.forEach(function (b) {
    if (b.ESTADO === 'Faltante' || b.ESTADO === 'Eliminado' || !b.ID_MATERIAL) return;
    const a = agg[b.ID_MATERIAL] || (agg[b.ID_MATERIAL] = { n: 0, ing: 0, stock: 0, corr: 0, cons: 0, zonas: [], sinZona: 0 });
    a.n++;
    a.ing += Number(b.PESO_INICIAL) || 0;
    a.stock += Number(b.PESO_ACTUAL) || 0;
    a.corr += corridasPorManga[b.ID_BOVINA] || 0;
    a.cons += kgPorManga[b.ID_BOVINA] || 0;
    if ((Number(b.PESO_ACTUAL) || 0) > 0) {
      const z = String(b.ZONA || '').trim();
      if (z) { if (a.zonas.indexOf(z) === -1) a.zonas.push(z); } else { a.sinZona++; }
    }
  });

  const res = materiales.map(function (m) {
    const a = agg[m.ID] || { n: 0, ing: 0, stock: 0, corr: 0, cons: 0, zonas: [], sinZona: 0 };
    return {
      id: m.ID, descripcion: m.DESCRIPCION || '', unidad: m.UNIDAD || 'kg',
      nBovinas: Math.max(a.n - a.corr, 0), kgIngresados: a.ing,
      kgConsumidos: a.cons, stockActual: a.stock, nSalidas: a.corr,
      zonas: a.zonas.sort(), sinZona: a.sinZona
    };
  });
  try { cache.put('mp_stock', JSON.stringify(res), 60); } catch (e) {}
  return res;
}



function getProduccion(idManga) {
  const resultado = sheetToObjects(getSheet(SHEET_PRODUCCION)).map(function (p) {
    return {
      fecha: p['FECHA/HORA'] instanceof Date ? p['FECHA/HORA'].toISOString() : p['FECHA/HORA'],
      operario: p.OPERARIO, idManga: p.ID_MANGA, idMaterial: p.ID_MATERIAL || '', proveedor: p.PROVEEDOR,
      litros: p.LITROS, ancho: p.ANCHO, largo: p.LARGO, espesor: p.ESPESOR,
      millares: p.MILLARES === '' ? '' : millaresRedondo(p.MILLARES),
      pesoMangaInicio: p.PESO_MANGA_INICIO === '' ? '' : kg(p.PESO_MANGA_INICIO),
      pesoTuco: p.PESO_TUCO === '' ? '' : kg(p.PESO_TUCO),
      pesoUtilizado: p.PESO_UTILIZADO === '' ? '' : kg(p.PESO_UTILIZADO), estadoFinal: p.ESTADO_FINAL,
      idProduccion: p.ID_PRODUCCION || '', estadoProceso: p.ESTADO_PROCESO || '', observaciones: p.OBSERVACIONES || '',
      fechaFin: p.FECHA_FIN instanceof Date ? p.FECHA_FIN.toISOString() : (p.FECHA_FIN || ''),
      duracionMin: p.DURACION_MIN === '' || p.DURACION_MIN == null ? '' : Number(p.DURACION_MIN),
      idArticulo: p.ID_ARTICULO || '', cliente: p.CLIENTE || '', idIngreso: p.ID_INGRESO || '', empaque: p.EMPAQUE || '',
      idTicket: p.ID_TICKET || ''
    };
  });
  return idManga ? resultado.filter(function (p) { return p.idManga === idManga; }) : resultado;
}



function registrarProduccion(data) {
  const bovSheet = getSheet(SHEET_BOVINAS);
  const prodSheet = getSheet(SHEET_PRODUCCION);
  const pesoUtilizado = kg(Number(data.peso_manga_inicio || 0) - Number(data.peso_tuco || 0));
  const ahora = new Date();

  const values = bovSheet.getDataRange().getValues();
  const headers = values[0];
  const colId = headers.indexOf('ID_BOVINA');
  const colMaterial = headers.indexOf('ID_MATERIAL');
  const colPeso = headers.indexOf('PESO_ACTUAL');
  const colEstado = headers.indexOf('ESTADO');
  let encontrada = false;
  let idMaterial = '';

  for (let i = 1; i < values.length; i++) {
    if (values[i][colId] === data.id_manga) {
      idMaterial = values[i][colMaterial];
      const nuevo = kg(Math.max(0, (Number(values[i][colPeso]) || 0) - pesoUtilizado));
      bovSheet.getRange(i + 1, colPeso + 1).setValue(nuevo);
      if (nuevo <= 0) bovSheet.getRange(i + 1, colEstado + 1).setValue('Agotada');
      encontrada = true;
      break;
    }
  }
  if (!encontrada) return { ok: false, error: 'No se encontró la manga ' + data.id_manga };

  prodSheet.appendRow([
    ahora, data.operario, data.id_manga, data.proveedor || '', data.litros || '',
    data.ancho || '', data.largo || '', data.espesor || '', data.millares || '',
    kg(data.peso_manga_inicio), kg(data.peso_tuco), pesoUtilizado, data.estado_final || 'No terminado',
    idMaterial
  ]);

  invalidarCacheStock();
  return { ok: true, pesoUtilizado: pesoUtilizado };
}
// ====== CONCILIACIÓN DE STOCK POR MEDIDA ======
// data: { id_material, operario, cambios:[
//   {tipo:'corregir', id_bovina, peso_nuevo},
//   {tipo:'alta', peso},
//   {tipo:'faltante', id_bovina} ] }
function getHojaAjustes() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName('AJUSTES');
  if (!sh) {
    sh = ss.insertSheet('AJUSTES');
    sh.appendRow(['FECHA/HORA', 'TIPO', 'ID_MATERIAL', 'ID_BOVINA', 'PESO_ANTERIOR', 'PESO_NUEVO', 'OPERARIO', 'NOTA']);
  }
  return sh;
}

function conciliarStock(data) {
  if (!data.id_material || !data.cambios || !data.cambios.length) {
    return { ok: false, error: 'Faltan datos (material o cambios)' };
  }
  const operario = String(data.operario || '').trim();
  if (!operario) return { ok: false, error: 'Falta el nombre del operario' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const bovSheet = getSheet(SHEET_BOVINAS);
    const ajustes = getHojaAjustes();
    const ahora = new Date();
    const res = { corregidas: 0, altas: 0, faltantes: 0 };
    const errores = [];

    const values = bovSheet.getDataRange().getValues();
    const h = values[0];
    const cId = h.indexOf('ID_BOVINA'), cMat = h.indexOf('ID_MATERIAL');
    const cIni = h.indexOf('PESO_INICIAL'), cAct = h.indexOf('PESO_ACTUAL');
    const cEst = h.indexOf('ESTADO');
    if ([cId, cMat, cIni, cAct, cEst].some(function (c) { return c < 0; })) {
      return { ok: false, error: 'Faltan columnas en BOVINAS' };
    }

    function buscarFila(idBovina) {
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][cId]) === String(idBovina)) return i;
      }
      return -1;
    }

    data.cambios.forEach(function (c) {
      if (c.tipo === 'alta') {
        const peso = kg(c.peso);
        if (!(peso > 0)) { errores.push('Alta con peso inválido'); return; }
        const idBovina = 'BOV-' + String(bovSheet.getLastRow()).padStart(4, '0');
        bovSheet.appendRow([idBovina, data.id_material, peso, peso, '', operario + ' (conteo)', ahora, 'Disponible']);
        ajustes.appendRow([ahora, 'ALTA', data.id_material, idBovina, '', peso, operario, data.nota || '']);
        res.altas++;
        return;
      }

      const i = buscarFila(c.id_bovina);
      if (i < 0) { errores.push('No existe ' + c.id_bovina); return; }
      if (String(values[i][cMat]) !== String(data.id_material)) { errores.push(c.id_bovina + ' no es de este material'); return; }
      if (String(values[i][cEst]) === 'En proceso') { errores.push(c.id_bovina + ' está en proceso, no se puede modificar'); return; }

      const pesoAnt = Number(values[i][cAct]) || 0;

      if (c.tipo === 'corregir') {
        const nuevo = kg(c.peso_nuevo);
        if (!(nuevo > 0)) { errores.push(c.id_bovina + ': peso inválido'); return; }
        const delta = nuevo - pesoAnt;
        const ini = kg((Number(values[i][cIni]) || 0) + delta);
        bovSheet.getRange(i + 1, cAct + 1).setValue(nuevo);
        bovSheet.getRange(i + 1, cIni + 1).setValue(ini);
        values[i][cAct] = nuevo; values[i][cIni] = ini;
        ajustes.appendRow([ahora, 'CORRECCION', data.id_material, c.id_bovina, pesoAnt, nuevo, operario, data.nota || '']);
        res.corregidas++;
      } else if (c.tipo === 'faltante') {
        const ini = kg((Number(values[i][cIni]) || 0) - pesoAnt);
        bovSheet.getRange(i + 1, cAct + 1).setValue(0);
        bovSheet.getRange(i + 1, cIni + 1).setValue(ini);
        bovSheet.getRange(i + 1, cEst + 1).setValue('Faltante');
        values[i][cAct] = 0; values[i][cIni] = ini; values[i][cEst] = 'Faltante';
        ajustes.appendRow([ahora, 'FALTANTE', data.id_material, c.id_bovina, pesoAnt, 0, operario, data.nota || '']);
        res.faltantes++;
      } else {
        errores.push('Tipo de cambio desconocido: ' + c.tipo);
      }
    });

    invalidarCacheStock();
    return { ok: true, aplicados: res, errores: errores };
  } finally {
    lock.releaseLock();
  }
}
// ====== EDITAR / ELIMINAR MANGA (solo mangas Disponibles y sin corridas) ======
function _validarBovinaEditable(values, i, h, idBovina) {
  const estado = String(values[i][h.indexOf('ESTADO')]);
  if (estado !== 'Disponible') {
    return 'Solo se pueden modificar mangas Disponibles (estado actual: ' + estado + ').';
  }
  const tieneCorridas = sheetToObjects(getSheet(SHEET_PRODUCCION)).some(function (p) {
    return String(p.ID_MANGA) === String(idBovina);
  });
  if (tieneCorridas) return 'Esta manga ya fue usada en producción, no se puede modificar.';
  return '';
}

function editarBovina(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet(SHEET_BOVINAS);
    const values = sheet.getDataRange().getValues();
    const h = values[0].map(String);
    const cId = h.indexOf('ID_BOVINA'), cIni = h.indexOf('PESO_INICIAL'),
          cAct = h.indexOf('PESO_ACTUAL'), cMat = h.indexOf('ID_MATERIAL');
    if ([cId, cIni, cAct, cMat, h.indexOf('ESTADO')].some(function (c) { return c < 0; })) {
      return { ok: false, error: 'Faltan columnas en BOVINAS' };
    }
    const nuevo = kg(data.peso_nuevo);
    if (!(nuevo > 0)) return { ok: false, error: 'Peso inválido' };

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cId]) !== String(data.id_bovina)) continue;
      const err = _validarBovinaEditable(values, i, h, data.id_bovina);
      if (err) return { ok: false, error: err };
      const anterior = Number(values[i][cAct]) || 0;
      sheet.getRange(i + 1, cAct + 1).setValue(nuevo);
      sheet.getRange(i + 1, cIni + 1).setValue(nuevo);
      getHojaAjustes().appendRow([new Date(), 'EDICION', values[i][cMat], data.id_bovina,
        anterior, nuevo, data.usuario || '', data.nota || '']);
      invalidarCacheStock();
      return { ok: true, pesoAnterior: anterior, pesoNuevo: nuevo };
    }
    return { ok: false, error: 'No se encontró la manga ' + data.id_bovina };
  } finally {
    lock.releaseLock();
  }
}

function eliminarBovina(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet(SHEET_BOVINAS);
    const values = sheet.getDataRange().getValues();
    const h = values[0].map(String);
    const cId = h.indexOf('ID_BOVINA'), cIni = h.indexOf('PESO_INICIAL'),
          cAct = h.indexOf('PESO_ACTUAL'), cEst = h.indexOf('ESTADO'), cMat = h.indexOf('ID_MATERIAL');
    if ([cId, cIni, cAct, cEst, cMat].some(function (c) { return c < 0; })) {
      return { ok: false, error: 'Faltan columnas en BOVINAS' };
    }
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cId]) !== String(data.id_bovina)) continue;
      const err = _validarBovinaEditable(values, i, h, data.id_bovina);
      if (err) return { ok: false, error: err };
      const anterior = Number(values[i][cAct]) || 0;
      sheet.getRange(i + 1, cAct + 1).setValue(0);
      sheet.getRange(i + 1, cIni + 1).setValue(0);
      sheet.getRange(i + 1, cEst + 1).setValue('Eliminado');
      getHojaAjustes().appendRow([new Date(), 'ELIMINACION', values[i][cMat], data.id_bovina,
        anterior, 0, data.usuario || '', data.nota || '']);
      invalidarCacheStock();
      return { ok: true };
    }
    return { ok: false, error: 'No se encontró la manga ' + data.id_bovina };
  } finally {
    lock.releaseLock();
  }
}
// ====== UTILIDADES ======
function getSheet(name) {
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(name);
  if (!sheet) {
    throw new Error('No se encontró la pestaña "' + name + '". Revisa que el nombre coincida exacto (mayúsculas, espacios, tildes).');
  }
  return sheet;
}

function sheetToObjects(sheet) {
  const values = sheet.getDataRange().getValues();
  const headers = values.shift();
  return values.map(function (row) {
    const obj = {};
    headers.forEach(function (h, i) { obj[h] = row[i]; });
    return obj;
  });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
function leerOrdenImagen(base64, mimeType) {
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mimeType, 'orden_temp');
  const resource = { title: 'orden_temp_ocr', mimeType: MimeType.GOOGLE_DOCS };
  const archivoOCR = Drive.Files.insert(resource, blob, { ocr: true, ocrLanguage: 'es' });

  const doc = DocumentApp.openById(archivoOCR.id);
  const texto = doc.getBody().getText();

  DriveApp.getFileById(archivoOCR.id).setTrashed(true);

  return matchearConCatalogo(parsearLineasOrden(texto));
}

function parsearLineasOrden(texto) {
  const lineas = texto.split('\n');
  const resultado = [];

  lineas.forEach(function (linea) {
    const limpio = linea.trim();
    if (!limpio) return;

    const match = limpio.match(/^(.*?)\s+([\d,]+)\s*$/);
    if (!match) return;

    const descripcion = match[1].trim();
    const cantidad = Number(match[2].replace(/,/g, ''));
    if (!descripcion || isNaN(cantidad) || cantidad <= 0) return;

    resultado.push({ lineaOriginal: limpio, descripcionDetectada: descripcion, cantidadDetectada: cantidad });
  });

  return resultado;
}

function matchearConCatalogo(lineas) {
  const articulos = sheetToObjects(getSheet(SHEET_ARTICULOS));
  const stockPorArticulo = {};
  getStockData().forEach(function (s) {
    stockPorArticulo[s.id] = (stockPorArticulo[s.id] || 0) + (Number(s.disponible) || 0);
  });

  return lineas.map(function (l) {
    const palabrasBuscadas = normalizarTexto(l.descripcionDetectada).split(' ').filter(Boolean);
    let mejor = null, mejorPuntaje = 0;

    articulos.forEach(function (a) {
      const palabrasArticulo = normalizarTexto(a.DESCRIPCION || '').split(' ').filter(Boolean);
      const coincidencias = palabrasBuscadas.filter(function (p) { return palabrasArticulo.indexOf(p) !== -1; }).length;
      if (coincidencias > mejorPuntaje) { mejorPuntaje = coincidencias; mejor = a; }
    });

    const stockDisponible = mejor ? (stockPorArticulo[mejor.ID] || 0) : 0;

    return {
      lineaOriginal: l.lineaOriginal,
      descripcionDetectada: l.descripcionDetectada,
      cantidadDetectada: l.cantidadDetectada,
      articuloSugeridoId: mejor ? mejor.ID : '',
      articuloSugeridoDescripcion: mejor ? mejor.DESCRIPCION : '',
      stockDisponible: stockDisponible,
      suficiente: mejor ? stockDisponible >= l.cantidadDetectada : null
    };
  });
}

function normalizarTexto(txt) {
  return (txt || '').toString().toUpperCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function iniciarProduccion(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const bovSheet = getSheet(SHEET_BOVINAS);
    const prodSheet = getSheet(SHEET_PRODUCCION);
    const hit = bovSheet.createTextFinder(String(data.id_manga)).matchEntireCell(true).findNext();
    if (!hit) return { ok: false, error: 'No se encontró la manga ' + data.id_manga };

    const fila = hit.getRow();
    asegurarColumna(bovSheet, 'RESERVADA_POR');
    const lastCol = bovSheet.getLastColumn();
    const headers = bovSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    const row = bovSheet.getRange(fila, 1, 1, lastCol).getValues()[0];
    const colMaterial = headers.indexOf('ID_MATERIAL'), colEstado = headers.indexOf('ESTADO');
    const colRes = headers.indexOf('RESERVADA_POR'), colAct = headers.indexOf('PESO_ACTUAL');
    const estado = String(row[colEstado]);
    const reservadaPor = String(row[colRes] || '').trim();
    const operario = String(data.operario || '').trim();
    if (!operario) return { ok: false, error: 'Falta el nombre del operario.' };
    if (estado === 'En proceso') return { ok: false, error: 'Esa manga ya está siendo usada por otro operario.' };
    if (estado === 'Eliminado' || estado === 'Faltante') return { ok: false, error: 'Esa manga no está disponible.' };
    if (estado === 'Reservada' && reservadaPor.toUpperCase() !== operario.toUpperCase()) {
      return { ok: false, error: 'Esa manga está reservada por ' + reservadaPor + '.' };
    }
    if (!((Number(row[colAct]) || 0) > 0)) return { ok: false, error: 'Esa manga ya no tiene peso.' };

    // Solo una manga en proceso a la vez por operario (las demás esperan reservadas en su espacio)
    const enCurso = sheetToObjects(prodSheet).find(function (p) {
      return String(p.ESTADO_PROCESO) === 'En proceso' && String(p.OPERARIO || '').trim().toUpperCase() === operario.toUpperCase();
    });
    if (enCurso) return { ok: false, error: 'Ya tienes la manga ' + enCurso.ID_MANGA + ' en proceso. Termínala o suéltala primero.' };

    // Corrida por pedido: si la manga es de un ticket abierto del sellador, la corrida queda ligada a él
    let ticket = null;
    if (data.id_ticket) {
      ticket = ticketsAbiertos().find(function (t) { return String(t.NUMERO) === String(data.id_ticket); }) || null;
      if (!ticket) return { ok: false, error: 'El ticket ' + data.id_ticket + ' ya no está abierto.' };
      // El sellador elige sus mangas: se avisa si no es el material del ticket
      const matTicket = String(ticket.ID_MATERIAL || '').trim();
      if (matTicket && String(row[colMaterial]) !== matTicket && data.confirmar_material !== true) {
        return { ok: false, requiereConfirmar: true,
                 error: 'La manga ' + data.id_manga + ' es de ' + row[colMaterial] + ', pero el ticket ' + ticket.NUMERO + ' pide ' + matTicket + '.' };
      }
    } else {
      ticket = ticketDeManga(data.id_manga, operario);
    }

    bovSheet.getRange(fila, colEstado + 1).setValue('En proceso');

    const idProduccion = 'PROD-' + Date.now();
    prodSheet.appendRow([
      new Date(), data.operario, data.id_manga, data.proveedor || '',
      data.litros || '', data.ancho || '', data.largo || '', data.espesor || '', data.millares || '',
      '', '', '', '', row[colMaterial], idProduccion, 'En proceso'
    ]);
    if (ticket) {
      const cTicket = asegurarColumna(prodSheet, 'ID_TICKET');
      prodSheet.getRange(prodSheet.getLastRow(), cTicket).setValue(ticket.NUMERO);
      if (String(ticket.ESTADO) === 'PENDIENTE') ponerEstadoTicket(ticket.NUMERO, 'EN PROCESO');
      agregarMangaATicket(ticket.NUMERO, String(data.id_manga));
    }

    invalidarCacheStock();
    return { ok: true, idProduccion: idProduccion, idTicket: ticket ? ticket.NUMERO : '',
             ticket: ticket ? { numero: ticket.NUMERO, idArticulo: String(ticket.ID_ARTICULO), descripcion: ticket.DESCRIPCION, cliente: ticket.CLIENTE } : null };
  } finally {
    lock.releaseLock();
  }
}

function terminarProduccion(data) {
  const prodSheet = getSheet(SHEET_PRODUCCION);
  const bovSheet = getSheet(SHEET_BOVINAS);

  const hit = prodSheet.createTextFinder(String(data.id_produccion)).matchEntireCell(true).findNext();
  if (!hit) return { ok: false, error: 'No se encontró la tarea de producción.' };

  // Columnas del tiempo de producción (se crean solas la primera vez)
  asegurarColumna(prodSheet, 'FECHA_FIN');
  asegurarColumna(prodSheet, 'DURACION_MIN');

  // Corrida de un ticket: la bolsa es la del ticket (el sellador no tiene que elegirla)
  const headersTk = prodSheet.getRange(1, 1, 1, prodSheet.getLastColumn()).getValues()[0].map(String);
  const cTk = headersTk.indexOf('ID_TICKET');
  const idTicket = cTk !== -1 ? String(prodSheet.getRange(hit.getRow(), cTk + 1).getValue() || '').trim() : '';
  let ticketRow = null;
  if (idTicket) ticketRow = sheetToObjects(getHojaTickets()).find(function (t) { return String(t.NUMERO) === idTicket; }) || null;

  // Bolsa (producto terminado) que salió de esta corrida: la elige el sellador y entra directo al stock.
  // Se valida ANTES de cerrar nada, para no dejar la corrida cerrada con un producto inexistente.
  const idArticulo = String(data.id_articulo || (ticketRow ? ticketRow.ID_ARTICULO : '') || '').trim();
  let articulo = null;
  if (idArticulo) {
    articulo = sheetToObjects(getSheet(SHEET_ARTICULOS)).find(function (a) { return String(a.ID) === idArticulo; });
    if (!articulo) return { ok: false, error: 'La bolsa ' + idArticulo + ' no existe en el catálogo.' };
    asegurarColumna(prodSheet, 'ID_ARTICULO');
    asegurarColumna(prodSheet, 'CLIENTE');
    asegurarColumna(prodSheet, 'ID_INGRESO');
  }
  // Empaque que eligió el sellador (x10 / x100)
  const empaque = Number(data.presentacion) > 0 ? 'x' + Number(data.presentacion) : '';
  if (empaque) asegurarColumna(prodSheet, 'EMPAQUE');

  const filaProd = hit.getRow();
  const nCols = prodSheet.getLastColumn();
  const headers = prodSheet.getRange(1, 1, 1, nCols).getValues()[0].map(String);
  const rowRange = prodSheet.getRange(filaProd, 1, 1, nCols);
  const row = rowRange.getValues()[0];
  const idManga = row[headers.indexOf('ID_MANGA')];
  if (String(row[headers.indexOf('ESTADO_PROCESO')]) === 'Terminado') return { ok: false, error: 'Esa tarea ya fue cerrada.' };

  const pesoInicio = kg(data.peso_manga_inicio);
  const pesoTuco = kg(data.peso_tuco);
  const pesoUtilizado = kg(Math.max(pesoInicio - pesoTuco, 0));

  // Tiempo: desde que se inició (FECHA/HORA) hasta ahora
  const fin = new Date();
  const inicio = row[headers.indexOf('FECHA/HORA')];
  const esFecha = Object.prototype.toString.call(inicio) === '[object Date]' && !isNaN(inicio.getTime());
  const duracionMin = esFecha ? Math.max(0, Math.round((fin.getTime() - inicio.getTime()) / 60000)) : '';

  const set = function (nombre, valor) {
    const c = headers.indexOf(nombre);
    if (c !== -1) row[c] = valor;
  };
  set('LITROS', data.litros || '');
  set('ANCHO', data.ancho || '');
  set('LARGO', data.largo || '');
  set('ESPESOR', data.espesor || '');
  set('MILLARES', data.millares ? millaresRedondo(data.millares) : '');
  set('PESO_MANGA_INICIO', pesoInicio);
  set('PESO_TUCO', pesoTuco);
  set('PESO_UTILIZADO', pesoUtilizado);
  set('ESTADO_FINAL', data.estado_final || 'Terminado');
  set('OBSERVACIONES', data.observaciones || '');
  set('ESTADO_PROCESO', 'Terminado');
  set('FECHA_FIN', fin);
  set('DURACION_MIN', duracionMin);
  if (articulo) {
    set('ID_ARTICULO', idArticulo);
    set('CLIENTE', String(articulo.CLIENTE || '').trim());
  }
  if (empaque) set('EMPAQUE', empaque);
  rowRange.setValues([row]);

  const bhit = bovSheet.createTextFinder(String(idManga)).matchEntireCell(true).findNext();
  if (bhit) {
    const bLast = bovSheet.getLastColumn();
    const bh = bovSheet.getRange(1, 1, 1, bLast).getValues()[0].map(String);
    const bRow = bovSheet.getRange(bhit.getRow(), 1, 1, bLast).getValues()[0];
    const cPeso = bh.indexOf('PESO_ACTUAL'), cEst = bh.indexOf('ESTADO'), cRes = bh.indexOf('RESERVADA_POR');
    const terminada = (data.estado_final || 'Terminado') === 'Terminado';
    const nuevo = terminada ? 0 : kg(Math.max(0, (Number(bRow[cPeso]) || 0) - pesoUtilizado));
    const reservada = cRes !== -1 && String(bRow[cRes] || '').trim();
    bRow[cPeso] = nuevo;
    // Si quedó un resto y estaba en el espacio del operario, sigue reservada para él
    bRow[cEst] = nuevo <= 0 ? 'Agotada' : (reservada ? 'Reservada' : 'Disponible');
    if (nuevo <= 0 && cRes !== -1) bRow[cRes] = '';
    bovSheet.getRange(bhit.getRow(), 1, 1, bLast).setValues([bRow]);
  }

  // Producto terminado: las bolsas selladas entran al stock (en bolsas, la misma unidad de las órdenes)
  // como "Producción propia", en palets en piso "PISO-PRODUCCION", hasta que el almacén las ubique.
  let stock = null;
  const bolsas = Math.round((Number(data.millares) || 0) * 1000);
  if (articulo && bolsas > 0) {
    const operario = String(row[headers.indexOf('OPERARIO')] || data.operario || '').trim();
    try {
      const ing = ingresoMercaderia({
        origen: 'Producción propia', documento: String(data.id_produccion) + ' · ' + operario,
        observacion: 'Manga ' + idManga + (idTicket ? ' · Ticket ' + idTicket : '') + (empaque ? ' · empacado ' + empaque : ''), usuario: operario,
        lineas: [{ id_articulo: idArticulo, cantidad: bolsas, almacen: ALMACEN_PISO, referencia: 'PRODUCCION' }]
      });
      if (ing.ok) {
        prodSheet.getRange(filaProd, headers.indexOf('ID_INGRESO') + 1).setValue(ing.idIngreso);
        stock = { ok: true, idIngreso: ing.idIngreso, bolsas: bolsas, descripcion: articulo.DESCRIPCION || '',
                  cliente: String(articulo.CLIENTE || '').trim(), ubicacion: ing.lineas[0].ubicacion };
      } else {
        stock = { ok: false, error: ing.error };
      }
    } catch (err) {
      stock = { ok: false, error: String(err && err.message || err) };
    }
  }

  // Avance del ticket (y se completa solo si ya llegó a lo pedido)
  let ticket = null;
  if (idTicket) {
    try { ticket = actualizarAvanceTicket(idTicket); } catch (err) { ticket = { numero: idTicket, error: String(err && err.message || err) }; }
  }

  invalidarCacheStock();
  return {
    ok: true,
    ticket: ticket,
    stock: stock,
    pesoUtilizado: pesoUtilizado,
    merma: pesoTuco,
    mermaPct: pesoInicio > 0 ? Math.round((pesoTuco / pesoInicio) * 1000) / 10 : 0,
    duracionMin: duracionMin
  };
}

/* ====== RESERVA DE MANGAS ======
   El operario lleva varias mangas a su espacio: quedan "Reservada" a su nombre y nadie más las ve
   como disponibles. Sella una por una (iniciar → terminar) y puede devolver las que no use. */
function reservarMangas(data) {
  const operario = String(data.operario || '').trim();
  const ids = Array.isArray(data.ids) ? data.ids.map(String).filter(Boolean) : [];
  if (!operario) return { ok: false, error: 'Falta el nombre del operario.' };
  if (!ids.length) return { ok: false, error: 'Elige al menos una manga.' };
  if (ids.length > 20) return { ok: false, error: 'Máximo 20 mangas a la vez.' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getSheet(SHEET_BOVINAS);
    const cRes = asegurarColumna(sh, 'RESERVADA_POR') - 1;
    const cFec = asegurarColumna(sh, 'FECHA_RESERVA') - 1;
    const values = sh.getDataRange().getValues();
    const h = values[0].map(String);
    const cId = h.indexOf('ID_BOVINA'), cEst = h.indexOf('ESTADO'), cAct = h.indexOf('PESO_ACTUAL');

    // Validar todo antes de reservar (todo o nada)
    const filas = [], errores = [];
    ids.forEach(function (id) {
      let i = -1;
      for (let k = 1; k < values.length; k++) { if (String(values[k][cId]) === id) { i = k; break; } }
      if (i === -1) { errores.push(id + ': no existe'); return; }
      const est = String(values[i][cEst]);
      if (est === 'Reservada') { errores.push(id + ': ya está reservada por ' + values[i][cRes]); return; }
      if (est === 'En proceso') { errores.push(id + ': está en proceso'); return; }
      if (['Eliminado', 'Faltante', 'Agotada'].indexOf(est) !== -1 || !((Number(values[i][cAct]) || 0) > 0)) { errores.push(id + ': no está disponible'); return; }
      filas.push(i);
    });
    if (errores.length) return { ok: false, error: errores.join('\n') };

    const ahora = new Date();
    filas.forEach(function (i) {
      sh.getRange(i + 1, cEst + 1).setValue('Reservada');
      sh.getRange(i + 1, cRes + 1).setValue(operario);
      sh.getRange(i + 1, cFec + 1).setValue(ahora);
    });
    invalidarCacheStock();
    return { ok: true, reservadas: filas.length };
  } finally {
    lock.releaseLock();
  }
}

// Devuelve una manga reservada al almacén (vuelve a estar disponible para todos)
// La manga no existe físicamente (se registró de más o se perdió): queda "Faltante" con peso 0,
// se quita cualquier reserva y se deja el ajuste anotado (quién, cuándo, cuánto y por qué).
// No se puede si está en máquina ("En proceso").
function marcarMangaFaltante(data) {
  const id = String(data.id_bovina || '').trim();
  const motivo = String(data.motivo || '').trim().slice(0, 200);
  if (!id) return { ok: false, error: 'Falta la manga.' };
  if (!motivo) return { ok: false, error: 'Escribe el motivo.' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getSheet(SHEET_BOVINAS);
    const values = sh.getDataRange().getValues();
    const h = values[0].map(String);
    const cId = h.indexOf('ID_BOVINA'), cEst = h.indexOf('ESTADO'), cAct = h.indexOf('PESO_ACTUAL'), cMat = h.indexOf('ID_MATERIAL');
    const cRes = h.indexOf('RESERVADA_POR'), cFec = h.indexOf('FECHA_RESERVA');
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cId]) !== id) continue;
      const est = String(values[i][cEst]);
      if (est === 'En proceso') return { ok: false, error: 'Esa manga está en máquina ahora. Primero hay que terminar o soltar la producción.' };
      if (est === 'Faltante' || est === 'Eliminado') return { ok: false, error: 'Esa manga ya figura como ' + est.toLowerCase() + '.' };
      const anterior = Number(values[i][cAct]) || 0;
      const reservadaPor = est === 'Reservada' && cRes !== -1 ? String(values[i][cRes] || '') : '';
      sh.getRange(i + 1, cAct + 1).setValue(0);
      sh.getRange(i + 1, cEst + 1).setValue('Faltante');
      if (cRes !== -1) sh.getRange(i + 1, cRes + 1).setValue('');
      if (cFec !== -1) sh.getRange(i + 1, cFec + 1).setValue('');
      getHojaAjustes().appendRow([new Date(), 'FALTANTE', values[i][cMat], id, anterior, 0, data.usuario || '',
        motivo + (reservadaPor ? ' (estaba reservada por ' + reservadaPor + ')' : '')]);
      invalidarCacheStock();
      return { ok: true, kgDescontados: anterior };
    }
    return { ok: false, error: 'No se encontró la manga ' + id };
  } finally {
    lock.releaseLock();
  }
}

function liberarManga(data) {
  // forzar: el almacén quita la reserva aunque no sea el operario que la tiene
  const forzar = data.forzar === true;
  const operario = String(data.operario || '').trim().toUpperCase();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getSheet(SHEET_BOVINAS);
    const values = sh.getDataRange().getValues();
    const h = values[0].map(String);
    const cId = h.indexOf('ID_BOVINA'), cEst = h.indexOf('ESTADO'), cRes = h.indexOf('RESERVADA_POR'), cFec = h.indexOf('FECHA_RESERVA');
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cId]) !== String(data.id_bovina)) continue;
      if (String(values[i][cEst]) !== 'Reservada') return { ok: false, error: 'Esa manga no está reservada.' };
      if (!forzar && (cRes === -1 || String(values[i][cRes] || '').trim().toUpperCase() !== operario)) return { ok: false, error: 'Esa manga está reservada por otra persona.' };
      sh.getRange(i + 1, cEst + 1).setValue('Disponible');
      sh.getRange(i + 1, cRes + 1).setValue('');
      if (cFec !== -1) sh.getRange(i + 1, cFec + 1).setValue('');
      invalidarCacheStock();
      return { ok: true };
    }
    return { ok: false, error: 'No se encontró la manga ' + data.id_bovina };
  } finally {
    lock.releaseLock();
  }
}

// Mangas reservadas por un operario (las que tiene en su espacio esperando ser selladas)
function getMisMangas(operario) {
  const op = String(operario || '').trim().toUpperCase();
  if (!op) return [];
  return sheetToObjects(getSheet(SHEET_BOVINAS))
    .filter(function (b) { return String(b.ESTADO) === 'Reservada' && String(b.RESERVADA_POR || '').trim().toUpperCase() === op; })
    .map(function (b) {
      return {
        idBovina: b.ID_BOVINA, idMaterial: b.ID_MATERIAL, proveedor: b.PROVEEDOR || '', zona: b.ZONA || '',
        pesoActual: kg(b.PESO_ACTUAL), fecha: fechaIngresoBovina(b),
        fechaReserva: b.FECHA_RESERVA instanceof Date ? b.FECHA_RESERVA.toISOString() : (b.FECHA_RESERVA || '')
      };
    })
    .sort(function (a, b) { return String(a.fechaReserva).localeCompare(String(b.fechaReserva)); });
}
function limpiarTucosTerminados() {
  const bovSheet = getSheet(SHEET_BOVINAS);
  const bov = bovSheet.getDataRange().getValues();
  const bh = bov[0].map(String);
  const cId = bh.indexOf('ID_BOVINA'), cAct = bh.indexOf('PESO_ACTUAL'), cEst = bh.indexOf('ESTADO');
  const ultima = {};
  sheetToObjects(getSheet(SHEET_PRODUCCION)).forEach(function (p) { if (p.ID_MANGA) ultima[p.ID_MANGA] = p; });

  const cambios = [];
  for (let i = 1; i < bov.length; i++) {
    const id = bov[i][cId], est = String(bov[i][cEst]), act = Number(bov[i][cAct]) || 0;
    const p = ultima[id];
    if (!p || act <= 0 || ['En proceso', 'Eliminado', 'Faltante'].indexOf(est) !== -1) continue;
    if (String(p.ESTADO_PROCESO) === 'Terminado' && String(p.ESTADO_FINAL) === 'Terminado') {
      bovSheet.getRange(i + 1, cAct + 1).setValue(0);
      bovSheet.getRange(i + 1, cEst + 1).setValue('Agotada');
      cambios.push(id + ' (' + act + ' kg)');
    }
  }
  invalidarCacheStock();
  Logger.log(cambios.length + ' mangas limpiadas: ' + cambios.join(', '));
}
function soltarProduccion(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const prodSheet = getSheet(SHEET_PRODUCCION);
    const bovSheet = getSheet(SHEET_BOVINAS);
    const pv = prodSheet.getDataRange().getValues();
    const ph = pv[0].map(String);
    const cIdProd = ph.indexOf('ID_PRODUCCION'), cManga = ph.indexOf('ID_MANGA'),
          cProc = ph.indexOf('ESTADO_PROCESO'), cOper = ph.indexOf('OPERARIO'),
          cMat = ph.indexOf('ID_MATERIAL');
    if (cIdProd < 0 || cManga < 0 || cProc < 0) return { ok: false, error: 'Faltan columnas en PRODUCCION' };

    let fila = -1;
    for (let i = 1; i < pv.length; i++) {
      if (String(pv[i][cIdProd]) === String(data.id_produccion)) { fila = i; break; }
    }
    if (fila === -1) return { ok: false, error: 'No se encontró la tarea.' };
    if (String(pv[fila][cProc]) !== 'En proceso') return { ok: false, error: 'Esa tarea ya no está en proceso.' };

    const idManga = pv[fila][cManga];
    const operario = cOper >= 0 ? pv[fila][cOper] : '';
    const idMaterial = cMat >= 0 ? pv[fila][cMat] : '';

    // La manga vuelve a Disponible (o a "Reservada" si estaba en el espacio del operario)
    const bv = bovSheet.getDataRange().getValues();
    const bh = bv[0].map(String);
    const bId = bh.indexOf('ID_BOVINA'), bEst = bh.indexOf('ESTADO'), bAct = bh.indexOf('PESO_ACTUAL'), bRes = bh.indexOf('RESERVADA_POR');
    let pesoManga = '';
    for (let i = 1; i < bv.length; i++) {
      if (String(bv[i][bId]) === String(idManga)) {
        const reservada = bRes !== -1 && String(bv[i][bRes] || '').trim();
        if (String(bv[i][bEst]) === 'En proceso') bovSheet.getRange(i + 1, bEst + 1).setValue(reservada ? 'Reservada' : 'Disponible');
        pesoManga = bv[i][bAct];
        break;
      }
    }

    // Se elimina la fila "En proceso" (no hubo producción)
    prodSheet.deleteRow(fila + 1);

    getHojaAjustes().appendRow([new Date(), 'SOLTAR', idMaterial, idManga, pesoManga, pesoManga,
      data.operario || operario || '', data.nota || 'Manga soltada sin producir']);

    invalidarCacheStock();
    return { ok: true, idManga: idManga };
  } finally {
    lock.releaseLock();
  }
}
function asignarZona(data) {
  // data: { id_material, zona, usuario, solo_sin_zona (por defecto true) }
  const zona = String(data.zona || '').trim();
  if (ZONAS_VALIDAS.indexOf(zona) === -1) return { ok: false, error: 'Zona inválida' };
  if (!data.id_material) return { ok: false, error: 'Falta el material' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet(SHEET_BOVINAS);
    const zonaCol = asegurarColumna(sheet, 'ZONA');
    const last = sheet.getLastRow();
    if (last < 2) return { ok: true, actualizadas: 0 };
    const lastCol = sheet.getLastColumn();
    const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    const cMat = headers.indexOf('ID_MATERIAL'), cEst = headers.indexOf('ESTADO'), cAct = headers.indexOf('PESO_ACTUAL');
    const values = sheet.getRange(2, 1, last - 1, lastCol).getValues();
    const soloSin = data.solo_sin_zona !== false;

    let n = 0;
    const nuevaCol = values.map(function (r) {
      const actual = String(r[zonaCol - 1] || '').trim();
      const aplica = String(r[cMat]) === String(data.id_material)
        && ['Eliminado', 'Faltante'].indexOf(String(r[cEst])) === -1
        && (Number(r[cAct]) || 0) > 0
        && (!soloSin || actual === '');
      if (aplica) { n++; return [zona]; }
      return [r[zonaCol - 1]];
    });
    sheet.getRange(2, zonaCol, nuevaCol.length, 1).setValues(nuevaCol);

    if (n > 0) {
      getHojaAjustes().appendRow([new Date(), 'ZONA', data.id_material, '', '', '', data.usuario || '', n + ' mangas → ' + zona]);
    }
    invalidarCacheStock();
    return { ok: true, actualizadas: n };
  } finally {
    lock.releaseLock();
  }
}

/* ====== TICKETS DE FABRICACIÓN (corrida por pedido) ======
   Un ticket dice: qué bolsa (ID del catálogo, que ya trae el cliente), cuántos millares,
   con qué mangas y qué sellador. Al crearlo:
     - el sistema calcula cuántos kg por millar gasta esa bolsa según las últimas corridas
       y avisa si las mangas elegidas (o todo el stock del material) no alcanzan;
     - las mangas quedan reservadas a nombre del sellador.
   El sellador lo inicia desde su pantalla: cada corrida queda ligada al ticket (ID_TICKET en
   PRODUCCION), lo producido entra al stock como esa bolsa y suma al avance. El ticket se
   completa solo al llegar a lo pedido (con la misma tolerancia que las órdenes). */
const TICKET_HEADERS = ['NUMERO', 'FECHA', 'ID_ARTICULO', 'DESCRIPCION', 'CLIENTE', 'ID_MATERIAL', 'MANGAS',
  'MILLARES_PEDIDOS', 'OPERARIO', 'FECHA_LIMITE', 'ORDEN', 'ESTADO', 'CREADO_POR', 'OBSERVACION',
  'KG_POR_MILLAR', 'FECHA_CIERRE', 'NOTA_CIERRE'];
const TICKET_ESTADOS_ABIERTOS = ['PENDIENTE', 'EN PROCESO'];
const TICKET_MAX_CORRIDAS_CALCULO = 10; // últimas corridas que se usan para el rendimiento

function getHojaTickets() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName('TICKETS');
  if (!sh) {
    sh = ss.insertSheet('TICKETS');
    sh.appendRow(TICKET_HEADERS);
    sh.setFrozenRows(1);
  }
  TICKET_HEADERS.forEach(function (h) { asegurarColumna(sh, h); });
  return sh;
}

function numTk(x) {
  const n = Number(String(x == null ? '' : x).replace(',', '.'));
  return isNaN(n) ? 0 : n;
}
function mediana(arr) {
  const a = arr.filter(function (x) { return isFinite(x) && x > 0; }).sort(function (x, y) { return x - y; });
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function listaMangas(v) {
  return String(v || '').split(/[,\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
}
function fechaIso(v) { return v instanceof Date ? v.toISOString() : (v || ''); }

// Corridas terminadas con datos útiles para calcular rendimiento, de la más nueva a la más antigua
function corridasParaRendimiento(produccion) {
  return produccion
    .filter(function (p) {
      return String(p.ESTADO_PROCESO) === 'Terminado' && numTk(p.MILLARES) > 0 && numTk(p.PESO_UTILIZADO) > 0;
    })
    .sort(function (a, b) {
      const fa = a.FECHA_FIN instanceof Date ? a.FECHA_FIN : a['FECHA/HORA'];
      const fb = b.FECHA_FIN instanceof Date ? b.FECHA_FIN : b['FECHA/HORA'];
      return (fb instanceof Date ? fb.getTime() : 0) - (fa instanceof Date ? fa.getTime() : 0);
    });
}

/**
 * Cuántos kg de manga se gastan por millar de una bolsa, con las últimas corridas:
 *  1) corridas de ESA misma bolsa (lo más exacto);
 *  2) si no hay, corridas del mismo material, ajustadas al largo de la bolsa
 *     (mismo material = mismo ancho y espesor; el peso por bolsa va en proporción al largo).
 * También devuelve la merma típica (tuco / peso de la manga) de esas corridas.
 */
function rendimientoBolsa(idArticulo, idMaterial, produccion, articulo) {
  const corridas = corridasParaRendimiento(produccion);
  const largoArt = articulo ? numTk(articulo.LARGO) : 0;
  let usadas = corridas.filter(function (p) { return String(p.ID_ARTICULO || '') === String(idArticulo); })
    .slice(0, TICKET_MAX_CORRIDAS_CALCULO);
  let base = 'misma bolsa';
  let kgPorMillar = mediana(usadas.map(function (p) { return numTk(p.PESO_UTILIZADO) / numTk(p.MILLARES); }));

  if (!kgPorMillar && idMaterial && largoArt > 0) {
    usadas = corridas.filter(function (p) { return String(p.ID_MATERIAL) === String(idMaterial) && numTk(p.LARGO) > 0; })
      .slice(0, TICKET_MAX_CORRIDAS_CALCULO);
    const porCm = mediana(usadas.map(function (p) { return numTk(p.PESO_UTILIZADO) / (numTk(p.MILLARES) * numTk(p.LARGO)); }));
    kgPorMillar = porCm * largoArt;
    base = 'mismo material, ajustado al largo ' + largoArt;
  }
  const merma = mediana(usadas.map(function (p) {
    const ini = numTk(p.PESO_MANGA_INICIO);
    return ini > 0 ? numTk(p.PESO_TUCO) / ini : 0;
  })) || 0;

  // Materiales con los que ya se hizo esta bolsa (para sugerir la manga)
  const porMaterial = {};
  corridas.forEach(function (p) {
    if (String(p.ID_ARTICULO || '') === String(idArticulo) && p.ID_MATERIAL) {
      porMaterial[p.ID_MATERIAL] = (porMaterial[p.ID_MATERIAL] || 0) + 1;
    }
  });
  return {
    kgPorMillar: kgPorMillar ? Math.round(kgPorMillar * 1000) / 1000 : 0,
    base: kgPorMillar ? base : '',
    nCorridas: kgPorMillar ? usadas.length : 0,
    mermaPct: Math.round(merma * 1000) / 10,
    materialesUsados: Object.keys(porMaterial).map(function (m) { return { id: m, corridas: porMaterial[m] }; })
      .sort(function (a, b) { return b.corridas - a.corridas; }),
    ultimas: kgPorMillar ? usadas.slice(0, 5).map(function (p) {
      return { fecha: fechaIso(p.FECHA_FIN || p['FECHA/HORA']), idManga: p.ID_MANGA, operario: p.OPERARIO,
               millares: millaresRedondo(p.MILLARES), kg: kg(p.PESO_UTILIZADO), largo: numTk(p.LARGO) };
    }) : []
  };
}

/**
 * ¿Alcanzan las mangas para lo pedido? Compara los millares pedidos con:
 *  - lo que rinden las mangas elegidas (peso actual menos la merma típica);
 *  - lo que rinde TODO el stock disponible de ese material.
 * veredicto: 'alcanza' | 'faltan_en_ticket' (agrega mangas: hay en stock) | 'no_alcanza' (no hay mangas suficientes)
 *            | 'sin_historial' (no hay corridas para calcular)
 */
function calcularAlcanceTicket(idArticulo, idMaterial, millares, mangasIds, operario, excluirTicket) {
  idArticulo = String(idArticulo || '').trim();
  const pedido = numTk(millares);
  const articulo = sheetToObjects(getSheet(SHEET_ARTICULOS)).find(function (a) { return String(a.ID) === idArticulo; });
  if (!articulo) return { ok: false, error: 'La bolsa ' + idArticulo + ' no existe en el catálogo.' };

  const bovinas = sheetToObjects(getSheet(SHEET_BOVINAS));
  const elegidas = (mangasIds || []).map(String);
  // El material sale de las mangas elegidas si no se indicó
  if (!idMaterial && elegidas.length) {
    const b0 = bovinas.find(function (b) { return String(b.ID_BOVINA) === elegidas[0]; });
    if (b0) idMaterial = b0.ID_MATERIAL;
  }
  idMaterial = String(idMaterial || '').trim();
  const r = rendimientoBolsa(idArticulo, idMaterial, sheetToObjects(getSheet(SHEET_PRODUCCION)), articulo);
  const factorUtil = 1 - Math.min(r.mermaPct, 50) / 100;
  const op = String(operario || '').trim().toUpperCase();

  // Mangas comprometidas en otros tickets abiertos (no cuentan como disponibles)
  const enOtrosTickets = {};
  ticketsAbiertos().forEach(function (t) {
    if (excluirTicket && t.NUMERO === excluirTicket) return;
    listaMangas(t.MANGAS).forEach(function (m) { enOtrosTickets[m] = t.NUMERO; });
  });

  const problemas = [];
  let kgElegidas = 0;
  const detalleElegidas = elegidas.map(function (id) {
    const b = bovinas.find(function (x) { return String(x.ID_BOVINA) === id; });
    if (!b) { problemas.push(id + ': no existe'); return { id: id, kg: 0, estado: 'No existe' }; }
    const est = String(b.ESTADO);
    const res = String(b.RESERVADA_POR || '').trim();
    if (idMaterial && String(b.ID_MATERIAL) !== idMaterial) problemas.push(id + ' es de otro material (' + b.ID_MATERIAL + ')');
    if (['Eliminado', 'Faltante', 'Agotada'].indexOf(est) !== -1 || !(numTk(b.PESO_ACTUAL) > 0)) problemas.push(id + ': ya no tiene peso o no existe físicamente');
    if (est === 'Reservada' && res.toUpperCase() !== op) problemas.push(id + ': está reservada por ' + res);
    if (est === 'En proceso') problemas.push(id + ': está en máquina ahora');
    if (enOtrosTickets[id]) problemas.push(id + ': ya está en el ticket ' + enOtrosTickets[id]);
    kgElegidas += numTk(b.PESO_ACTUAL);
    return { id: id, kg: kg(b.PESO_ACTUAL), estado: est, reservadaPor: res };
  });

  // Stock libre del material: las disponibles y las que el sellador ya tiene en su espacio
  // (sin contar las elegidas ni las que están en otros tickets)
  let kgLibre = 0, nLibre = 0;
  bovinas.forEach(function (b) {
    const id = String(b.ID_BOVINA);
    if (String(b.ID_MATERIAL) !== idMaterial || elegidas.indexOf(id) !== -1 || enOtrosTickets[id]) return;
    const est = String(b.ESTADO);
    const delSellador = est === 'Reservada' && op && String(b.RESERVADA_POR || '').trim().toUpperCase() === op;
    if ((est !== 'Disponible' && !delSellador) || !(numTk(b.PESO_ACTUAL) > 0)) return;
    kgLibre += numTk(b.PESO_ACTUAL); nLibre++;
  });

  // Lo que todavía necesitan los otros tickets abiertos del mismo material se descuenta del stock libre,
  // para que dos tickets no cuenten con las mismas mangas
  let kgComprometido = 0, ticketsComprometidos = 0;
  if (idMaterial) {
    // Mangas de este material que otros selladores ya tienen en su espacio (no están en el stock libre de este cálculo)
    const enEspacioDe = {};
    bovinas.forEach(function (b) {
      const id = String(b.ID_BOVINA);
      if (String(b.ID_MATERIAL) !== idMaterial || enOtrosTickets[id] || String(b.ESTADO) !== 'Reservada' || !(numTk(b.PESO_ACTUAL) > 0)) return;
      const quien = String(b.RESERVADA_POR || '').trim().toUpperCase();
      if (quien && quien !== op) enEspacioDe[quien] = (enEspacioDe[quien] || 0) + numTk(b.PESO_ACTUAL);
    });
    const necesitaPorSellador = {};
    getTicketsData().forEach(function (t) {
      if (TICKET_ESTADOS_ABIERTOS.indexOf(t.estado) === -1 || String(t.idMaterial) !== idMaterial) return;
      if (excluirTicket && t.numero === excluirTicket) return;
      const kpmT = t.kgPorMillar || r.kgPorMillar;
      if (!(kpmT > 0) || !(t.faltan > 0)) return;
      // Sus mangas listadas ya no cuentan como libres: solo se descuenta lo que les falta aparte de ellas
      const kgPropias = t.mangas.reduce(function (s, m) { return s + (enOtrosTickets[m.id] ? (Number(m.kg) || 0) : 0); }, 0);
      const falta = Math.max(0, (t.faltan * kpmT) / factorUtil - kgPropias);
      if (falta > 0) {
        const quien = String(t.operario || '').trim().toUpperCase();
        necesitaPorSellador[quien] = (necesitaPorSellador[quien] || 0) + falta;
        ticketsComprometidos++;
      }
    });
    // Lo que cada sellador ya tiene en su espacio cubre primero lo de sus tickets
    Object.keys(necesitaPorSellador).forEach(function (quien) {
      kgComprometido += Math.max(0, necesitaPorSellador[quien] - (enEspacioDe[quien] || 0));
    });
  }
  kgComprometido = Math.min(kgComprometido, kgLibre);
  kgLibre -= kgComprometido;

  const kpm = r.kgPorMillar;
  const millaresElegidas = kpm ? (kgElegidas * factorUtil) / kpm : 0;
  const millaresLibres = kpm ? (kgLibre * factorUtil) / kpm : 0;
  const kgNecesarios = kpm ? (pedido * kpm) / factorUtil : 0;
  let veredicto, mensaje;
  if (!kpm) {
    veredicto = 'sin_historial';
    mensaje = 'No hay corridas anteriores de esta bolsa ni de este material para calcular cuánto rinde la manga. Revisa a ojo que alcance.';
  } else if (!elegidas.length) {
    // Sin mangas elegidas (las elige el sellador): se compara con el stock del material
    if (millaresLibres + 1e-9 >= pedido) {
      veredicto = 'alcanza';
      mensaje = 'Hay mangas suficientes de ' + idMaterial + ': rinden ≈ ' + redondear1(millaresLibres) + ' millares para ' + redondear1(pedido) + ' pedidos.';
    } else {
      veredicto = 'no_alcanza';
      mensaje = 'NO HAY SUFICIENTES MANGAS de ' + idMaterial + ': salen ≈ ' + redondear1(millaresLibres) + ' de ' + redondear1(pedido) +
        ' millares. Faltan ≈ ' + kg(kgNecesarios - kgLibre) + ' kg de material.';
    }
  } else if (millaresElegidas + 1e-9 >= pedido) {
    veredicto = 'alcanza';
    mensaje = 'Las mangas elegidas alcanzan: rinden ≈ ' + redondear1(millaresElegidas) + ' millares para ' + redondear1(pedido) + ' pedidos.';
  } else if (millaresElegidas + millaresLibres + 1e-9 >= pedido) {
    veredicto = 'faltan_en_ticket';
    mensaje = 'Las mangas elegidas NO alcanzan: rinden ≈ ' + redondear1(millaresElegidas) + ' de ' + redondear1(pedido) +
      ' millares. Faltan ≈ ' + kg(kgNecesarios - kgElegidas) + ' kg: agrega más mangas (hay ' + nLibre + ' disponibles de ' + idMaterial + ').';
  } else {
    veredicto = 'no_alcanza';
    mensaje = 'NO HAY SUFICIENTES MANGAS: con las elegidas y todo el stock libre de ' + idMaterial + ' salen ≈ ' +
      redondear1(millaresElegidas + millaresLibres) + ' de ' + redondear1(pedido) + ' millares. Faltan ≈ ' +
      kg(kgNecesarios - kgElegidas - kgLibre) + ' kg de material.';
  }
  return {
    ok: true, veredicto: veredicto, mensaje: mensaje, problemas: problemas,
    articulo: { id: idArticulo, descripcion: articulo.DESCRIPCION || '', cliente: String(articulo.CLIENTE || '').trim(), largo: numTk(articulo.LARGO) },
    idMaterial: idMaterial, rendimiento: r,
    millaresPedidos: pedido, kgNecesarios: kg(kgNecesarios),
    mangas: detalleElegidas, kgElegidas: kg(kgElegidas), millaresElegidas: redondear1(millaresElegidas),
    stockLibre: { kg: kg(kgLibre), mangas: nLibre, millares: redondear1(millaresLibres),
                  kgComprometido: kg(kgComprometido), ticketsComprometidos: ticketsComprometidos }
  };
}
function redondear1(x) { return Math.round((Number(x) || 0) * 10) / 10; }

function ticketsAbiertos() {
  return sheetToObjects(getHojaTickets()).filter(function (t) {
    return t.NUMERO && TICKET_ESTADOS_ABIERTOS.indexOf(String(t.ESTADO)) !== -1;
  });
}

// Lista de tickets con su avance (lo producido sale de las corridas ligadas en PRODUCCION)
function getTicketsData(operario) {
  const tickets = sheetToObjects(getHojaTickets()).filter(function (t) { return t.NUMERO; });
  const produccion = sheetToObjects(getSheet(SHEET_PRODUCCION));
  const bovinas = sheetToObjects(getSheet(SHEET_BOVINAS));
  const pesoBov = {};
  bovinas.forEach(function (b) { pesoBov[String(b.ID_BOVINA)] = { kg: kg(b.PESO_ACTUAL), estado: String(b.ESTADO), reservadaPor: String(b.RESERVADA_POR || '') }; });
  const tol = toleranciaOrdenes();
  const op = String(operario || '').trim().toUpperCase();

  return tickets
    .filter(function (t) { return !op || String(t.OPERARIO || '').trim().toUpperCase() === op; })
    .map(function (t) {
      const corridas = produccion.filter(function (p) { return String(p.ID_TICKET || '') === String(t.NUMERO); });
      const terminadas = corridas.filter(function (p) { return String(p.ESTADO_PROCESO) === 'Terminado'; });
      const enCurso = corridas.find(function (p) { return String(p.ESTADO_PROCESO) === 'En proceso'; });
      const producidos = terminadas.reduce(function (s, p) { return s + numTk(p.MILLARES); }, 0);
      const pedidos = numTk(t.MILLARES_PEDIDOS);
      return {
        numero: t.NUMERO, fecha: fechaIso(t.FECHA), idArticulo: String(t.ID_ARTICULO || ''), descripcion: t.DESCRIPCION || '',
        cliente: t.CLIENTE || '', idMaterial: t.ID_MATERIAL || '',
        mangas: listaMangas(t.MANGAS).map(function (m) { return Object.assign({ id: m }, pesoBov[m] || { kg: 0, estado: 'No existe' }); }),
        millaresPedidos: pedidos, millaresProducidos: millaresRedondo(producidos),
        faltan: millaresRedondo(Math.max(pedidos - producidos, 0)),
        minimo: Math.round(pedidos * (1 - tol) * 1000) / 1000,
        operario: t.OPERARIO || '', fechaLimite: t.FECHA_LIMITE instanceof Date
          ? Utilities.formatDate(t.FECHA_LIMITE, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(t.FECHA_LIMITE || ''),
        orden: t.ORDEN || '', estado: String(t.ESTADO || 'PENDIENTE'), creadoPor: t.CREADO_POR || '', observacion: t.OBSERVACION || '',
        kgPorMillar: numTk(t.KG_POR_MILLAR), fechaCierre: fechaIso(t.FECHA_CIERRE), notaCierre: t.NOTA_CIERRE || '',
        nCorridas: terminadas.length,
        enCurso: enCurso ? { operario: enCurso.OPERARIO, idManga: enCurso.ID_MANGA, desde: fechaIso(enCurso['FECHA/HORA']) } : null
      };
    })
    .sort(function (a, b) {
      const abA = TICKET_ESTADOS_ABIERTOS.indexOf(a.estado) !== -1 ? 0 : 1;
      const abB = TICKET_ESTADOS_ABIERTOS.indexOf(b.estado) !== -1 ? 0 : 1;
      if (abA !== abB) return abA - abB;
      return String(a.fechaLimite || '9999').localeCompare(String(b.fechaLimite || '9999')) || String(b.numero).localeCompare(String(a.numero));
    });
}

// Reserva las mangas a nombre del sellador (sin tomar el candado: quien llama ya lo tiene)
function reservarMangasParaTicket(ids, operario) {
  const sh = getSheet(SHEET_BOVINAS);
  const cRes = asegurarColumna(sh, 'RESERVADA_POR') - 1;
  const cFec = asegurarColumna(sh, 'FECHA_RESERVA') - 1;
  const values = sh.getDataRange().getValues();
  const h = values[0].map(String);
  const cId = h.indexOf('ID_BOVINA'), cEst = h.indexOf('ESTADO');
  const ahora = new Date();
  ids.forEach(function (id) {
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cId]) !== id) continue;
      if (String(values[i][cEst]) === 'Disponible') {
        sh.getRange(i + 1, cEst + 1).setValue('Reservada');
        sh.getRange(i + 1, cRes + 1).setValue(operario);
        sh.getRange(i + 1, cFec + 1).setValue(ahora);
      }
      break;
    }
  });
}

// Devuelve al almacén las mangas del ticket que siguen reservadas (y no están en máquina)
function liberarMangasDeTicket(ids, operario) {
  const sh = getSheet(SHEET_BOVINAS);
  const values = sh.getDataRange().getValues();
  const h = values[0].map(String);
  const cId = h.indexOf('ID_BOVINA'), cEst = h.indexOf('ESTADO'), cRes = h.indexOf('RESERVADA_POR'), cFec = h.indexOf('FECHA_RESERVA');
  let n = 0;
  ids.forEach(function (id) {
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cId]) !== id) continue;
      const res = cRes !== -1 ? String(values[i][cRes] || '').trim().toUpperCase() : '';
      if (String(values[i][cEst]) === 'Reservada' && res === String(operario || '').trim().toUpperCase()) {
        sh.getRange(i + 1, cEst + 1).setValue('Disponible');
        sh.getRange(i + 1, cRes + 1).setValue('');
        if (cFec !== -1) sh.getRange(i + 1, cFec + 1).setValue('');
        n++;
      }
      break;
    }
  });
  return n;
}

/**
 * Crea un ticket. data: { id_articulo, millares, mangas:[...], operario, fecha_limite, orden, observacion,
 *                         usuario, confirmado }
 * Si las mangas no alcanzan, devuelve { ok:false, requiereConfirmar:true, advertencia } y no crea nada,
 * salvo que venga confirmado:true (el usuario vio la advertencia y decidió crearlo igual).
 */
function nuevoTicket(data) {
  const idArticulo = String(data.id_articulo || '').trim();
  const millares = numTk(data.millares);
  const operario = String(data.operario || '').trim().toUpperCase();
  const mangas = (Array.isArray(data.mangas) ? data.mangas : listaMangas(data.mangas)).map(String).filter(Boolean);
  if (!idArticulo) return { ok: false, error: 'Elige la bolsa a producir.' };
  if (!(millares > 0)) return { ok: false, error: 'Indica cuántos millares.' };
  if (!operario) return { ok: false, error: 'Elige el sellador.' };
  // Las mangas son opcionales: normalmente las elige el sellador al empezar; basta con el material
  const idMaterialPedido = String(data.id_material || '').trim();
  if (!mangas.length && !idMaterialPedido) return { ok: false, error: 'Elige el material de la manga.' };
  if (mangas.length > 30) return { ok: false, error: 'Máximo 30 mangas por ticket.' };
  const fechaLimite = String(data.fecha_limite || '').trim();
  if (fechaLimite && !/^\d{4}-\d{2}-\d{2}$/.test(fechaLimite)) return { ok: false, error: 'Fecha límite inválida.' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const calc = calcularAlcanceTicket(idArticulo, mangas.length ? '' : idMaterialPedido, millares, mangas, operario);
    if (!calc.idMaterial) return { ok: false, error: 'Elige el material de la manga.' };
    if (!mangas.length && !sheetToObjects(getSheet(SHEET_MATERIALES)).some(function (m) { return String(m.ID_MATERIAL || m.ID) === calc.idMaterial; })) {
      return { ok: false, error: 'El material ' + calc.idMaterial + ' no existe.' };
    }
    if (!calc.ok) return calc;
    if (calc.problemas.length) return { ok: false, error: 'Revisa las mangas:\n' + calc.problemas.join('\n') };
    const materiales = {};
    sheetToObjects(getSheet(SHEET_BOVINAS)).forEach(function (b) { if (mangas.indexOf(String(b.ID_BOVINA)) !== -1) materiales[b.ID_MATERIAL] = true; });
    if (Object.keys(materiales).length > 1) return { ok: false, error: 'Todas las mangas del ticket deben ser del mismo material.' };
    if (calc.veredicto !== 'alcanza' && data.confirmado !== true) {
      return { ok: false, requiereConfirmar: true, advertencia: calc.mensaje, calculo: calc };
    }

    const sh = getHojaTickets();
    const numero = siguienteNumero(sh, 'NUMERO', 'TK-');
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const fila = new Array(headers.length).fill('');
    const put = function (h, v) { const c = headers.indexOf(h); if (c !== -1) fila[c] = v; };
    put('NUMERO', numero); put('FECHA', new Date()); put('ID_ARTICULO', idArticulo);
    put('DESCRIPCION', calc.articulo.descripcion); put('CLIENTE', calc.articulo.cliente);
    put('ID_MATERIAL', calc.idMaterial); put('MANGAS', mangas.join(', ')); put('MILLARES_PEDIDOS', millares);
    put('OPERARIO', operario); put('FECHA_LIMITE', fechaLimite); put('ORDEN', String(data.orden || '').trim());
    put('ESTADO', 'PENDIENTE'); put('CREADO_POR', String(data.usuario || '').trim());
    put('OBSERVACION', String(data.observacion || '').trim().slice(0, 300) +
      (calc.veredicto !== 'alcanza' ? (data.observacion ? ' · ' : '') + 'Creado con advertencia: ' + calc.mensaje : ''));
    put('KG_POR_MILLAR', calc.rendimiento.kgPorMillar || '');
    sh.appendRow(fila);
    reservarMangasParaTicket(mangas, operario);
    invalidarCacheStock();
    return { ok: true, numero: numero, calculo: calc };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Cambios a un ticket. data: { numero, accion, usuario, ... }
 *  - agregar_mangas: { mangas:[...] }  → las suma al ticket y las reserva al sellador
 *  - cerrar: { nota }                  → lo da por terminado aunque falte (devuelve las mangas sin usar)
 *  - cancelar: { nota }                → lo anula (devuelve las mangas sin usar)
 *  - reabrir                           → vuelve a PENDIENTE / EN PROCESO
 *  - cambiar_sellador: { operario }    → pasa el ticket (y sus mangas reservadas) a otro sellador
 */
function actualizarTicket(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getHojaTickets();
    const values = sh.getDataRange().getValues();
    const h = values[0].map(String);
    const c = function (n) { return h.indexOf(n); };
    let i = -1;
    for (let k = 1; k < values.length; k++) { if (String(values[k][c('NUMERO')]) === String(data.numero)) { i = k; break; } }
    if (i === -1) return { ok: false, error: 'No se encontró el ticket ' + data.numero };
    const fila = values[i];
    const estado = String(fila[c('ESTADO')]);
    const abierto = TICKET_ESTADOS_ABIERTOS.indexOf(estado) !== -1;
    const operario = String(fila[c('OPERARIO')] || '').trim().toUpperCase();
    const mangas = listaMangas(fila[c('MANGAS')]);
    const set = function (n, v) { sh.getRange(i + 1, c(n) + 1).setValue(v); };
    const enCurso = sheetToObjects(getSheet(SHEET_PRODUCCION)).some(function (p) {
      return String(p.ID_TICKET || '') === String(data.numero) && String(p.ESTADO_PROCESO) === 'En proceso';
    });

    if (data.accion === 'agregar_mangas') {
      if (!abierto) return { ok: false, error: 'El ticket está ' + estado.toLowerCase() + '.' };
      const nuevas = (Array.isArray(data.mangas) ? data.mangas : listaMangas(data.mangas)).map(String).filter(function (m) { return m && mangas.indexOf(m) === -1; });
      if (!nuevas.length) return { ok: false, error: 'Elige mangas nuevas para agregar.' };
      const calc = calcularAlcanceTicket(fila[c('ID_ARTICULO')], fila[c('ID_MATERIAL')], 0, nuevas, operario, String(data.numero));
      if (!calc.ok) return calc;
      if (calc.problemas.length) return { ok: false, error: 'Revisa las mangas:\n' + calc.problemas.join('\n') };
      set('MANGAS', mangas.concat(nuevas).join(', '));
      reservarMangasParaTicket(nuevas, operario);
      invalidarCacheStock();
      return { ok: true, agregadas: nuevas.length };
    }
    if (data.accion === 'cerrar' || data.accion === 'cancelar') {
      if (!abierto) return { ok: false, error: 'El ticket ya está ' + estado.toLowerCase() + '.' };
      if (enCurso) return { ok: false, error: 'Hay una corrida de este ticket en máquina. Que el sellador la termine primero.' };
      set('ESTADO', data.accion === 'cerrar' ? 'COMPLETADO' : 'CANCELADO');
      set('FECHA_CIERRE', new Date());
      set('NOTA_CIERRE', (data.accion === 'cerrar' ? 'Cerrado a mano' : 'Cancelado') + (data.usuario ? ' por ' + data.usuario : '') +
        (data.nota ? ': ' + String(data.nota).slice(0, 200) : ''));
      const devueltas = liberarMangasDeTicket(mangas, operario);
      invalidarCacheStock();
      return { ok: true, mangasDevueltas: devueltas };
    }
    if (data.accion === 'reabrir') {
      if (abierto) return { ok: false, error: 'El ticket ya está abierto.' };
      const hubo = sheetToObjects(getSheet(SHEET_PRODUCCION)).some(function (p) { return String(p.ID_TICKET || '') === String(data.numero); });
      set('ESTADO', hubo ? 'EN PROCESO' : 'PENDIENTE');
      set('FECHA_CIERRE', ''); set('NOTA_CIERRE', '');
      reservarMangasParaTicket(mangas, operario);
      invalidarCacheStock();
      return { ok: true };
    }
    if (data.accion === 'cambiar_sellador') {
      const nuevo = String(data.operario || '').trim().toUpperCase();
      if (!nuevo) return { ok: false, error: 'Elige el sellador.' };
      if (!abierto) return { ok: false, error: 'El ticket está ' + estado.toLowerCase() + '.' };
      if (enCurso) return { ok: false, error: 'Hay una corrida de este ticket en máquina. Espera a que la termine.' };
      liberarMangasDeTicket(mangas, operario);
      reservarMangasParaTicket(mangas, nuevo);
      set('OPERARIO', nuevo);
      invalidarCacheStock();
      return { ok: true };
    }
    return { ok: false, error: 'Acción no reconocida.' };
  } finally {
    lock.releaseLock();
  }
}

// Solo se borra un ticket sin corridas (si ya se produjo algo, se cancela o se cierra)
function eliminarTicket(numero, usuario) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const hubo = sheetToObjects(getSheet(SHEET_PRODUCCION)).some(function (p) { return String(p.ID_TICKET || '') === String(numero); });
    if (hubo) return { ok: false, error: 'Ese ticket ya tiene corridas registradas. En vez de borrarlo, ciérralo o cancélalo.' };
    const sh = getHojaTickets();
    const values = sh.getDataRange().getValues();
    const h = values[0].map(String);
    for (let k = 1; k < values.length; k++) {
      if (String(values[k][h.indexOf('NUMERO')]) !== String(numero)) continue;
      liberarMangasDeTicket(listaMangas(values[k][h.indexOf('MANGAS')]), values[k][h.indexOf('OPERARIO')]);
      sh.deleteRow(k + 1);
      getHojaAjustes().appendRow([new Date(), 'TICKET ELIMINADO', values[k][h.indexOf('ID_MATERIAL')], numero, '', '', usuario || '', 'Ticket sin corridas eliminado']);
      invalidarCacheStock();
      return { ok: true };
    }
    return { ok: false, error: 'No se encontró el ticket ' + numero };
  } finally {
    lock.releaseLock();
  }
}

// Ticket abierto de un sellador que incluye esta manga (para ligar la corrida sola)
function ticketDeManga(idManga, operario) {
  const op = String(operario || '').trim().toUpperCase();
  return ticketsAbiertos().find(function (t) {
    return listaMangas(t.MANGAS).indexOf(String(idManga)) !== -1 && String(t.OPERARIO || '').trim().toUpperCase() === op;
  }) || null;
}

// Anota en el ticket la manga que el sellador empezó (queda el registro de qué mangas se usaron)
function agregarMangaATicket(numero, idManga) {
  const sh = getHojaTickets();
  const values = sh.getDataRange().getValues();
  const h = values[0].map(String);
  const cM = h.indexOf('MANGAS');
  for (let k = 1; k < values.length; k++) {
    if (String(values[k][h.indexOf('NUMERO')]) !== String(numero)) continue;
    const lista = listaMangas(values[k][cM]);
    if (lista.indexOf(idManga) === -1) sh.getRange(k + 1, cM + 1).setValue(lista.concat([idManga]).join(', '));
    return;
  }
}

function ponerEstadoTicket(numero, estado, nota) {
  const sh = getHojaTickets();
  const values = sh.getDataRange().getValues();
  const h = values[0].map(String);
  for (let k = 1; k < values.length; k++) {
    if (String(values[k][h.indexOf('NUMERO')]) !== String(numero)) continue;
    sh.getRange(k + 1, h.indexOf('ESTADO') + 1).setValue(estado);
    if (estado === 'COMPLETADO') {
      sh.getRange(k + 1, h.indexOf('FECHA_CIERRE') + 1).setValue(new Date());
      if (nota) sh.getRange(k + 1, h.indexOf('NOTA_CIERRE') + 1).setValue(nota);
    }
    return;
  }
}

// Después de cada corrida: suma lo producido y completa el ticket si ya llegó a lo pedido
function actualizarAvanceTicket(numero) {
  const t = getTicketsData().find(function (x) { return x.numero === numero; });
  if (!t) return null;
  let completado = false;
  // Se completa solo al llegar a lo pedido; o si ya está dentro de la tolerancia y al sellador no le quedan
  // mangas con peso de ese material en su espacio
  const op = String(t.operario || '').trim().toUpperCase();
  const quedanMangas = sheetToObjects(getSheet(SHEET_BOVINAS)).some(function (b) {
    return String(b.ID_MATERIAL) === String(t.idMaterial) && String(b.ESTADO) === 'Reservada' &&
      String(b.RESERVADA_POR || '').trim().toUpperCase() === op && numTk(b.PESO_ACTUAL) > 0;
  });
  const llego = t.millaresProducidos + 1e-9 >= t.millaresPedidos;
  const enTolerancia = t.millaresProducidos + 1e-9 >= t.minimo && !quedanMangas;
  if (TICKET_ESTADOS_ABIERTOS.indexOf(t.estado) !== -1 && t.millaresPedidos > 0 && (llego || enTolerancia)) {
    ponerEstadoTicket(numero, 'COMPLETADO', 'Completado solo: ' + t.millaresProducidos + ' de ' + t.millaresPedidos + ' millares');
    // Las mangas que sobraron vuelven al almacén
    liberarMangasDeTicket(t.mangas.map(function (m) { return m.id; }), t.operario);
    completado = true;
  }
  return { numero: numero, pedidos: t.millaresPedidos, producidos: t.millaresProducidos, faltan: t.faltan, completado: completado,
           descripcion: t.descripcion, cliente: t.cliente };
}

// =====================================================================================
// DEVOLUCIONES DE CLIENTES
// Cobranzas registra lo que el cliente devolvió en una guía. Aquí queda "POR DECIDIR" y el almacén
// decide qué hacer con la mercadería: vuelve al stock (ingreso "Devolución de cliente") o se descarta.
// La reposición al cliente es aparte: si cobranzas pide reponer, crea su propia orden de despacho.
// =====================================================================================
const DEVOLUCION_HEADERS = ['ID', 'FECHA', 'CLIENTE', 'ORDEN', 'GUIA', 'ID_ARTICULO', 'DESCRIPCION', 'CANTIDAD', 'MOTIVO',
  'REPONER', 'REGISTRADO_POR', 'ID_COBRANZAS', 'ESTADO', 'DECIDIDO_POR', 'FECHA_DECISION', 'NOTA_DECISION', 'ID_INGRESO'];
const DEV_POR_DECIDIR = 'POR DECIDIR';
const DEV_AL_STOCK = 'VUELVE AL STOCK';
const DEV_DESCARTADA = 'DESCARTADA';

function getHojaDevoluciones() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName('DEVOLUCIONES');
  if (!sh) {
    sh = ss.insertSheet('DEVOLUCIONES');
    sh.appendRow(DEVOLUCION_HEADERS);
    sh.setFrozenRows(1);
  }
  DEVOLUCION_HEADERS.forEach(function (h) { asegurarColumna(sh, h); });
  return sh;
}

function getDevoluciones() {
  return sheetToObjects(getHojaDevoluciones())
    .filter(function (d) { return d.ID; })
    .map(function (d) {
      return {
        id: String(d.ID), fecha: fechaIso(d.FECHA), cliente: d.CLIENTE || '', orden: d.ORDEN || '', guia: d.GUIA || '',
        idArticulo: String(d.ID_ARTICULO || ''), descripcion: d.DESCRIPCION || '', cantidad: Number(d.CANTIDAD) || 0,
        motivo: d.MOTIVO || '', reponer: String(d.REPONER).toUpperCase() === 'SI', registradoPor: d.REGISTRADO_POR || '',
        idCobranzas: String(d.ID_COBRANZAS || ''), estado: String(d.ESTADO || DEV_POR_DECIDIR),
        decididoPor: d.DECIDIDO_POR || '', fechaDecision: fechaIso(d.FECHA_DECISION), notaDecision: d.NOTA_DECISION || '',
        idIngreso: d.ID_INGRESO || ''
      };
    })
    .sort(function (a, b) {
      const pa = a.estado === DEV_POR_DECIDIR ? 0 : 1, pb = b.estado === DEV_POR_DECIDIR ? 0 : 1;
      return pa - pb || String(b.fecha).localeCompare(String(a.fecha));
    });
}

/**
 * data: { cliente, orden, guia, motivo, reponer, usuario, id_cobranzas,
 *         lineas: [{ id_articulo, descripcion, cantidad }] }
 * Si ya se registró esa devolución (mismo id_cobranzas), no la duplica.
 */
function registrarDevolucion(data) {
  const lineas = (data.lineas || []).filter(function (l) { return Number(l.cantidad) > 0; });
  if (!lineas.length) return { ok: false, error: 'No hay productos devueltos.' };
  const idCob = String(data.id_cobranzas || '').trim();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getHojaDevoluciones();
    if (idCob) {
      const ya = sheetToObjects(sh).filter(function (d) { return String(d.ID_COBRANZAS) === idCob; });
      if (ya.length) return { ok: true, ids: ya.map(function (d) { return String(d.ID); }), yaExistia: true };
    }
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    let siguiente = parseInt(siguienteNumero(sh, 'ID', 'DEV-').replace('DEV-', ''), 10);
    const ahora = new Date();
    const ids = [];
    lineas.forEach(function (l) {
      const id = 'DEV-' + String(siguiente++).padStart(4, '0');
      const v = {
        ID: id, FECHA: ahora, CLIENTE: String(data.cliente || '').trim(), ORDEN: String(data.orden || '').trim(),
        GUIA: String(data.guia || '').trim(), ID_ARTICULO: String(l.id_articulo || '').trim(),
        DESCRIPCION: String(l.descripcion || '').trim(), CANTIDAD: Number(l.cantidad),
        MOTIVO: String(data.motivo || '').trim().slice(0, 200), REPONER: data.reponer ? 'SI' : 'NO',
        REGISTRADO_POR: String(data.usuario || '').trim(), ID_COBRANZAS: idCob, ESTADO: DEV_POR_DECIDIR
      };
      sh.appendRow(headers.map(function (h) { return v.hasOwnProperty(h) ? v[h] : ''; }));
      ids.push(id);
    });
    return { ok: true, ids: ids };
  } finally {
    lock.releaseLock();
  }
}

/**
 * El almacén decide qué pasa con la mercadería devuelta.
 * data: { id, decision: 'stock' | 'descartar', usuario, nota }
 *  - stock: entra al stock como "Devolución de cliente" (en Palets en piso, hasta que se ubique)
 *  - descartar: no entra al stock (se anota el motivo)
 */
function decidirDevolucion(data) {
  const id = String(data.id || '').trim();
  const decision = String(data.decision || '');
  const usuario = String(data.usuario || '').trim() || 'almacenero';
  const nota = String(data.nota || '').trim().slice(0, 200);
  if (['stock', 'descartar'].indexOf(decision) === -1) return { ok: false, error: 'Elige si vuelve al stock o se descarta.' };
  if (decision === 'descartar' && !nota) return { ok: false, error: 'Escribe por qué se descarta.' };

  const sh = getHojaDevoluciones();
  let h, c, fila = -1, row;
  // Se toma la devolución con candado (estado PROCESANDO) para que un doble clic no la ingrese dos veces
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const values = sh.getDataRange().getValues();
    h = values[0].map(String);
    c = function (n) { return h.indexOf(n); };
    for (let k = 1; k < values.length; k++) { if (String(values[k][c('ID')]) === id) { fila = k; break; } }
    if (fila === -1) return { ok: false, error: 'No se encontró la devolución ' + id };
    row = values[fila];
    if (String(row[c('ESTADO')]) !== DEV_POR_DECIDIR) return { ok: false, error: 'Esa devolución ya se decidió: ' + row[c('ESTADO')] };
    if (decision === 'stock' && !String(row[c('ID_ARTICULO')] || '').trim()) {
      return { ok: false, error: 'Esta devolución no tiene ID de producto: no se puede ingresar al stock. Descártala o ingrésala a mano.' };
    }
    sh.getRange(fila + 1, c('ESTADO') + 1).setValue('PROCESANDO');
  } finally {
    lock.releaseLock();
  }

  let idIngreso = '';
  if (decision === 'stock') {
    const idArt = String(row[c('ID_ARTICULO')] || '').trim();
    let ing;
    try {
      ing = ingresoMercaderia({
      origen: 'Devolución de cliente', documento: id + (row[c('GUIA')] ? ' · Guía ' + row[c('GUIA')] : ''),
      observacion: 'Devolución de ' + row[c('CLIENTE')] + (row[c('MOTIVO')] ? ' · ' + row[c('MOTIVO')] : '') + (nota ? ' · ' + nota : ''),
      usuario: usuario,
      lineas: [{ id_articulo: idArt, cantidad: Number(row[c('CANTIDAD')]), almacen: ALMACEN_PISO, referencia: 'DEVOLUCION' }]
      });
    } catch (e) {
      ing = { ok: false, error: e.message };
    }
    if (!ing.ok) {
      sh.getRange(fila + 1, c('ESTADO') + 1).setValue(DEV_POR_DECIDIR); // se deja como estaba para volver a intentar
      return ing;
    }
    idIngreso = ing.idIngreso;
    invalidarCacheStock();
  }
  const set = function (n, v) { sh.getRange(fila + 1, c(n) + 1).setValue(v); };
  set('ESTADO', decision === 'stock' ? DEV_AL_STOCK : DEV_DESCARTADA);
  set('DECIDIDO_POR', usuario);
  set('FECHA_DECISION', new Date());
  set('NOTA_DECISION', nota);
  if (idIngreso) set('ID_INGRESO', idIngreso);
  return { ok: true, estado: decision === 'stock' ? DEV_AL_STOCK : DEV_DESCARTADA, idIngreso: idIngreso };
}

// =====================================================================================
// RESERVA DE BOVINAS (materia prima)
// Para cada bovina (material): stock de hoy, consumo real de las selladoras en los últimos 30 días,
// para cuántos días alcanza y si ya hay que pedir, según los días que demora el proveedor.
// El encargado pide con "Solicitar pedido"; la solicitud queda Pendiente hasta que el dueño la
// aprueba o rechaza con su PIN (propiedad del script PIN_APROBACION). Cuando llegan las bovinas,
// se marca Recibida.
// Cada artículo (bolsa de un cliente) puede tener su bovina de producción y una alternativa
// (columnas BOBINA y BOBINA_ALT de ARTICULOS), para saber qué clientes dependen de cada bovina.
// =====================================================================================
const RESERVA_DIAS_CONSUMO = 30;     // ventana para medir el consumo
const RESERVA_COLCHON_DIAS = 5;      // margen extra de seguridad
const RESERVA_DIAS_PEDIDO = 15;      // lo que debe durar cada pedido, además de la reserva
const RESERVA_DIAS_PROVEEDOR = 7;    // si no se ha escrito cuánto demora el proveedor
const SOLICITUD_MP_HEADERS = ['ID', 'FECHA', 'ID_MATERIAL', 'DESCRIPCION', 'KG', 'BOVINAS', 'PROVEEDOR', 'FECHA_ENTREGA',
  'MOTIVO', 'SOLICITADO_POR', 'ESTADO', 'DECIDIDO_POR', 'FECHA_DECISION', 'NOTA_DECISION', 'FECHA_RECIBIDA'];
const SOL_PENDIENTE = 'Pendiente';
const SOL_APROBADA = 'Aprobada';
const SOL_RECHAZADA = 'Rechazada';
const SOL_RECIBIDA = 'Recibida';
const SOL_ANULADA = 'Anulada';

function getHojaSolicitudesMp() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName('SOLICITUDES_MP');
  if (!sh) {
    sh = ss.insertSheet('SOLICITUDES_MP');
    sh.appendRow(SOLICITUD_MP_HEADERS);
    sh.setFrozenRows(1);
  }
  SOLICITUD_MP_HEADERS.forEach(function (h) { asegurarColumna(sh, h); });
  return sh;
}

function getSolicitudesMp() {
  return sheetToObjects(getHojaSolicitudesMp())
    .filter(function (s) { return s.ID; })
    .map(function (s) {
      return {
        id: String(s.ID), fecha: fechaIso(s.FECHA), idMaterial: String(s.ID_MATERIAL || ''), descripcion: s.DESCRIPCION || '',
        kg: Number(s.KG) || 0, bovinas: Number(s.BOVINAS) || 0, proveedor: s.PROVEEDOR || '', fechaEntrega: fechaIso(s.FECHA_ENTREGA),
        motivo: s.MOTIVO || '', solicitadoPor: s.SOLICITADO_POR || '', estado: String(s.ESTADO || SOL_PENDIENTE),
        decididoPor: s.DECIDIDO_POR || '', fechaDecision: fechaIso(s.FECHA_DECISION), notaDecision: s.NOTA_DECISION || '',
        fechaRecibida: fechaIso(s.FECHA_RECIBIDA)
      };
    })
    .reverse();
}

function fechaDeCelda(v) {
  if (v instanceof Date) return v;
  const d = v ? new Date(v) : null;
  return d && !isNaN(d.getTime()) ? d : null;
}

function getReservaMp() {
  const materiales = sheetToObjects(getSheet(SHEET_MATERIALES));
  const bovinas = sheetToObjects(getSheet(SHEET_BOVINAS));
  const produccion = sheetToObjects(getSheet(SHEET_PRODUCCION));
  const desde = new Date(Date.now() - RESERVA_DIAS_CONSUMO * 86400000);

  const materialDeBovina = {};
  const agg = {};
  const nuevoAgg = function () { return { stock: 0, nBov: 0, pesoIni: 0, nIni: 0, cons: 0, corridas: 0, prov: {}, ultimoIngreso: '' }; };
  bovinas.forEach(function (b) {
    if (!b.ID_MATERIAL) return;
    materialDeBovina[b.ID_BOVINA] = b.ID_MATERIAL;
    if (b.ESTADO === 'Faltante' || b.ESTADO === 'Eliminado') return;
    const a = agg[b.ID_MATERIAL] || (agg[b.ID_MATERIAL] = nuevoAgg());
    const peso = Number(b.PESO_ACTUAL) || 0;
    if (peso > 0) { a.stock += peso; a.nBov++; }
    const ini = Number(b.PESO_INICIAL) || 0;
    if (ini > 0) { a.pesoIni += ini; a.nIni++; }
    const p = String(b.PROVEEDOR || '').trim();
    if (p) a.prov[p] = (a.prov[p] || 0) + 1;
    const f = fechaIngresoBovina(b);
    if (f && String(f) > a.ultimoIngreso) a.ultimoIngreso = String(f);
  });
  produccion.forEach(function (p) {
    const usado = Number(p.PESO_UTILIZADO) || 0;
    if (usado <= 0) return;
    const f = fechaDeCelda(p['FECHA/HORA']);
    if (!f || f < desde) return;
    const mat = p.ID_MATERIAL || materialDeBovina[p.ID_MANGA];
    if (!mat) return;
    const a = agg[mat] || (agg[mat] = nuevoAgg());
    a.cons += usado;
    a.corridas++;
  });

  // Lo que todavía falta despachar de las órdenes activas, por artículo
  const ordenesActivas = {};
  sheetToObjects(getSheet(SHEET_ORDENES)).forEach(function (o) {
    if (['Despachada', 'Cerrada', 'Anulada'].indexOf(String(o.ESTADO)) === -1) ordenesActivas[String(o.NUMERO)] = String(o.SOLICITANTE || '');
  });
  const faltaPorArticulo = {};
  sheetToObjects(getSheet(SHEET_ORDENES_DETALLE)).forEach(function (l) {
    const num = String(l.NUMERO_ORDEN);
    if (ordenesActivas[num] === undefined || esLineaCerrada(l.LINEA_CERRADA)) return;
    const falta = (Number(l.CANTIDAD_SOLICITADA) || 0) - (Number(l.CANTIDAD_DESPACHADA) || 0);
    const id = String(l.ID_ARTICULO || '').trim();
    if (falta <= 0 || !id) return;
    (faltaPorArticulo[id] = faltaPorArticulo[id] || []).push({ orden: num, cliente: ordenesActivas[num], falta: falta });
  });

  const props = PropertiesService.getScriptProperties();
  const diasProv = JSON.parse(props.getProperty('RESERVA_DIAS_PROVEEDOR') || '{}');

  const solicitudes = getSolicitudesMp();
  const enCurso = {};
  solicitudes.forEach(function (s) {
    if (s.estado === SOL_PENDIENTE || s.estado === SOL_APROBADA) (enCurso[s.idMaterial] = enCurso[s.idMaterial] || []).push(s);
  });

  const lista = materiales.map(function (m) {
    const a = agg[m.ID] || nuevoAgg();
    const consumoDia = a.cons / RESERVA_DIAS_CONSUMO;
    const dias = Number(diasProv[m.ID]) > 0 ? Number(diasProv[m.ID]) : 0;
    const diasUsar = dias || RESERVA_DIAS_PROVEEDOR;
    const reserva = consumoDia * (diasUsar + RESERVA_COLCHON_DIAS);
    const kgBovina = a.nIni ? a.pesoIni / a.nIni : 65;
    let estado = 'SIN USO';
    if (consumoDia > 0) estado = a.stock < reserva ? 'PEDIR' : (a.stock < reserva + consumoDia * RESERVA_COLCHON_DIAS ? 'PRONTO' : 'OK');
    const kgPedir = estado === 'PEDIR' ? Math.max(reserva + consumoDia * RESERVA_DIAS_PEDIDO - a.stock, 0) : 0;
    let provHabitual = '', maxP = 0;
    Object.keys(a.prov).forEach(function (p) { if (a.prov[p] > maxP) { maxP = a.prov[p]; provHabitual = p; } });
    return {
      id: String(m.ID), descripcion: m.DESCRIPCION || '', stock: kg(a.stock), nBovinas: a.nBov,
      consumo30: kg(a.cons), corridas30: a.corridas, consumoDia: kg(consumoDia),
      alcanzaDias: consumoDia > 0 ? Math.round(a.stock / consumoDia * 10) / 10 : null,
      diasProveedor: dias, diasProveedorUsados: diasUsar, reserva: kg(reserva), estado: estado,
      kgPedir: kg(kgPedir), bovinasPedir: kgPedir > 0 ? Math.ceil(kgPedir / kgBovina) : 0, kgPorBovina: kg(kgBovina),
      proveedor: provHabitual, ultimoIngreso: a.ultimoIngreso, solicitudes: enCurso[m.ID] || []
    };
  });

  // Artículos con su bovina (para ver qué clientes dependen de cada una)
  const articulos = sheetToObjects(getSheet(SHEET_ARTICULOS)).filter(function (x) { return x.ID; }).map(function (x) {
    const id = String(x.ID);
    return {
      id: id, descripcion: x.DESCRIPCION || '', cliente: String(x.CLIENTE || '').trim(), empresa: x.EMPRESA || '',
      ancho: x.ANCHO, largo: x.LARGO, espesor: x.ESPESOR, fuelle: x['C/F'] || '', color: x.COLORES || '', litraje: x.LITRAJE || '',
      bobina: String(x.BOBINA || '').trim(), bobinaAlt: String(x.BOBINA_ALT || '').trim(), pesoMillar: Number(x.PESO_MILLAR) || 0,
      pendiente: faltaPorArticulo[id] || []
    };
  });

  return {
    materiales: lista, articulos: articulos,
    reglas: { diasConsumo: RESERVA_DIAS_CONSUMO, colchon: RESERVA_COLCHON_DIAS, diasPedido: RESERVA_DIAS_PEDIDO, diasProveedor: RESERVA_DIAS_PROVEEDOR },
    pinConfigurado: !!props.getProperty('PIN_APROBACION')
  };
}

function guardarDiasProveedor(data) {
  const id = String(data.id_material || '').trim();
  const dias = Math.round(Number(data.dias) || 0);
  if (!id) return { ok: false, error: 'Falta la bovina' };
  if (dias < 0 || dias > 180) return { ok: false, error: 'Los días deben estar entre 0 y 180' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties();
    const m = JSON.parse(props.getProperty('RESERVA_DIAS_PROVEEDOR') || '{}');
    if (dias) m[id] = dias; else delete m[id];
    props.setProperty('RESERVA_DIAS_PROVEEDOR', JSON.stringify(m));
    return { ok: true, id_material: id, dias: dias };
  } finally {
    lock.releaseLock();
  }
}

// Asigna la bovina de producción (y la alternativa) a los artículos. Se usa para cargar el cruce del
// Excel de medidas y para corregir un artículo desde la pantalla. Solo acepta bovinas que existen.
function guardarBobinasArticulos(data) {
  const lista = Array.isArray(data.asignaciones) ? data.asignaciones.slice(0, 3000) : [];
  if (!lista.length) return { ok: false, error: 'No llegó ninguna asignación' };
  const soloVacios = data.soloVacios === true;
  const materiales = {};
  sheetToObjects(getSheet(SHEET_MATERIALES)).forEach(function (m) { materiales[String(m.ID)] = true; });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getSheet(SHEET_ARTICULOS);
    const colBob = asegurarColumna(sh, 'BOBINA');
    const colAlt = asegurarColumna(sh, 'BOBINA_ALT');
    const colPeso = asegurarColumna(sh, 'PESO_MILLAR');
    const values = sh.getDataRange().getValues();
    const colId = values[0].map(String).indexOf('ID');
    const filaDe = {};
    for (let i = 1; i < values.length; i++) filaDe[String(values[i][colId]).trim()] = i;
    const bob = values.map(function (r) { return [r[colBob - 1]]; });
    const alt = values.map(function (r) { return [r[colAlt - 1]]; });
    const peso = values.map(function (r) { return [r[colPeso - 1]]; });
    let cambiados = 0;
    const errores = [];
    lista.forEach(function (a) {
      const id = String(a.id || '').trim();
      const i = filaDe[id];
      if (i === undefined) { errores.push(id + ': no existe el artículo'); return; }
      const b = String(a.bobina || '').trim(), b2 = String(a.alternativa || '').trim();
      if (b && !materiales[b]) { errores.push(id + ': la bovina ' + b + ' no existe'); return; }
      if (b2 && !materiales[b2]) { errores.push(id + ': la bovina ' + b2 + ' no existe'); return; }
      if (soloVacios && String(bob[i][0] || '').trim()) return;
      if (String(bob[i][0] || '') !== b || String(alt[i][0] || '') !== b2) cambiados++;
      bob[i][0] = b; alt[i][0] = b2;
      if (a.pesoMillar !== undefined && a.pesoMillar !== '' && Number(a.pesoMillar) > 0) peso[i][0] = Number(a.pesoMillar);
    });
    if (values.length > 1) {
      sh.getRange(2, colBob, values.length - 1, 1).setValues(bob.slice(1));
      sh.getRange(2, colAlt, values.length - 1, 1).setValues(alt.slice(1));
      sh.getRange(2, colPeso, values.length - 1, 1).setValues(peso.slice(1));
    }
    return { ok: true, cambiados: cambiados, errores: errores };
  } finally {
    lock.releaseLock();
  }
}

function solicitarMp(data) {
  const idMat = String(data.id_material || '').trim();
  const kgPedido = kg(data.kg);
  const usuario = String(data.usuario || '').trim().slice(0, 60);
  if (!idMat) return { ok: false, error: 'Falta la bovina' };
  if (!(kgPedido > 0)) return { ok: false, error: 'Escribe cuántos kg pedir' };
  if (!usuario) return { ok: false, error: 'Escribe tu nombre' };
  const mat = sheetToObjects(getSheet(SHEET_MATERIALES)).find(function (m) { return String(m.ID) === idMat; });
  if (!mat) return { ok: false, error: 'No existe la bovina ' + idMat };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getHojaSolicitudesMp();
    const id = siguienteNumero(sh, 'ID', 'SOL-');
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const fila = h.map(function () { return ''; });
    const put = function (n, v) { const c = h.indexOf(n); if (c !== -1) fila[c] = v; };
    put('ID', id); put('FECHA', new Date()); put('ID_MATERIAL', idMat); put('DESCRIPCION', mat.DESCRIPCION || '');
    put('KG', kgPedido); put('BOVINAS', Math.max(Math.round(Number(data.bovinas) || 0), 0));
    put('PROVEEDOR', String(data.proveedor || '').trim().slice(0, 80));
    // "2026-12-23" del calendario se guarda como ese día al mediodía (si no, en Lima sale un día antes)
    const ymd = String(data.fecha_entrega || '').match(/^(\d{4})-(\d\d)-(\d\d)$/);
    const fe = ymd ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12) : fechaDeCelda(data.fecha_entrega);
    put('FECHA_ENTREGA', fe || '');
    put('MOTIVO', String(data.motivo || '').trim().slice(0, 300)); put('SOLICITADO_POR', usuario); put('ESTADO', SOL_PENDIENTE);
    sh.appendRow(fila);
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

// estado: Aprobada / Rechazada (necesitan el PIN del dueño), Recibida (llegaron las bovinas), Anulada
function decidirSolicitudMp(data) {
  const id = String(data.id || '').trim();
  const estado = String(data.estado || '');
  const usuario = String(data.usuario || '').trim().slice(0, 60);
  const nota = String(data.nota || '').trim().slice(0, 300);
  if ([SOL_APROBADA, SOL_RECHAZADA, SOL_RECIBIDA, SOL_ANULADA].indexOf(estado) === -1) return { ok: false, error: 'Estado no válido' };
  if (!usuario) return { ok: false, error: 'Escribe tu nombre' };
  if (estado === SOL_APROBADA || estado === SOL_RECHAZADA) {
    const pin = PropertiesService.getScriptProperties().getProperty('PIN_APROBACION');
    if (!pin) return { ok: false, error: 'Falta configurar el PIN de aprobación (propiedad PIN_APROBACION del script).' };
    if (String(data.pin || '') !== String(pin)) return { ok: false, error: 'PIN incorrecto' };
  }
  if (estado === SOL_RECHAZADA && !nota) return { ok: false, error: 'Escribe por qué se rechaza' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getHojaSolicitudesMp();
    const values = sh.getDataRange().getValues();
    const h = values[0].map(String);
    const c = function (n) { return h.indexOf(n); };
    let fila = -1;
    for (let k = 1; k < values.length; k++) { if (String(values[k][c('ID')]) === id) { fila = k; break; } }
    if (fila === -1) return { ok: false, error: 'No se encontró la solicitud ' + id };
    const actual = String(values[fila][c('ESTADO')] || SOL_PENDIENTE);
    const permitido = {};
    permitido[SOL_APROBADA] = [SOL_PENDIENTE];
    permitido[SOL_RECHAZADA] = [SOL_PENDIENTE];
    permitido[SOL_ANULADA] = [SOL_PENDIENTE, SOL_APROBADA];
    permitido[SOL_RECIBIDA] = [SOL_APROBADA];
    if (permitido[estado].indexOf(actual) === -1) return { ok: false, error: 'La solicitud está ' + actual + ': no se puede pasar a ' + estado };
    const set = function (n, v) { sh.getRange(fila + 1, c(n) + 1).setValue(v); };
    set('ESTADO', estado);
    if (estado === SOL_RECIBIDA) {
      set('FECHA_RECIBIDA', new Date());
      if (nota) set('NOTA_DECISION', String(values[fila][c('NOTA_DECISION')] || '') + (values[fila][c('NOTA_DECISION')] ? ' · ' : '') + nota);
    } else {
      set('DECIDIDO_POR', usuario); set('FECHA_DECISION', new Date()); set('NOTA_DECISION', nota);
    }
    return { ok: true, id: id, estado: estado };
  } finally {
    lock.releaseLock();
  }
}
