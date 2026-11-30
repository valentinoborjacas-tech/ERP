let mpStockData = [];
let prodLogData = [];
let mpMateriales = [];
let mpMaterialEncontrado = null;
let mpDetalleActual = '';


window.initMateriaprimaModule = function () {
  fetchMpStock();
  fetchProduccionLog();

  document.getElementById('mp-search-input').addEventListener('input', renderMpFiltered);
  // Filtros rápidos: con stock (por defecto), sin zona, todos
  document.querySelectorAll('#mp-filtros .chip').forEach((c) => c.addEventListener('click', () => {
    mpFiltro = c.dataset.filtro;
    document.querySelectorAll('#mp-filtros .chip').forEach((x) => x.classList.toggle('on', x === c));
    renderMpFiltered();
  }));
  // Filtro de las mangas en el detalle de un material
  document.querySelectorAll('#mp-bov-filtros .chip').forEach((c) => c.addEventListener('click', () => {
    mpBovFiltro = c.dataset.filtro;
    renderBovinasDetalle();
  }));

  document.getElementById('btn-ingresar-bovinas').addEventListener('click', abrirIngresoPanel);
   const _on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  _on('btn-importar-mangas', 'click', abrirImportarPanel);
  _on('mp-imp-cerrar', 'click', (e) => { e.preventDefault(); document.getElementById('mp-importar-panel').classList.remove('show'); });
  _on('mp-imp-file', 'change', mpImpManejarArchivo);
  _on('mp-imp-confirmar', 'click', mpImpConfirmar);
  _on('mp-imp-plantilla', 'click', mpImpPlantilla);
  _on('mp-imp-origen', 'change', () => {
    const conGuia = document.getElementById('mp-imp-origen').value === 'Guía';
    document.getElementById('mp-imp-guia-box').style.display = conGuia ? '' : 'none';
    document.getElementById('mp-imp-motivo-box').style.display = conGuia ? 'none' : '';
  });
  _on('mp-asig-zona-btn', 'click', mpAsignarZona);
  document.getElementById('mp-ingreso-close').addEventListener('click', () => {
    document.getElementById('mp-zona-select').value = '';
    document.getElementById('mp-ingreso-panel').classList.remove('show');
  });
  document.querySelectorAll('input[name="mp-origen"]').forEach((r) => r.addEventListener('change', actualizarOrigenIngreso));
  document.getElementById('mp-guia').addEventListener('input', actualizarComparacionGuia);
  document.getElementById('mp-peso-guia').addEventListener('input', actualizarComparacionGuia);
  document.getElementById('mp-ingreso-panel').addEventListener('input', (e) => {
    if (e.target.classList.contains('mp-peso-input')) actualizarComparacionGuia();
  });
  document.getElementById('mp-codigo').addEventListener('keyup', buscarMaterialPorCodigo);
  document.getElementById('mp-cantidad-bovinas').addEventListener('input', renderCamposPeso);
  document.getElementById('mp-ingreso-confirm').addEventListener('click', confirmarIngresoBovinas);

  document.getElementById('mp-tbody').addEventListener('click', handleMpTablaClick);
  document.getElementById('mp-bovinas-tbody').addEventListener('click', handleMpBovinasClick);
  document.getElementById('mp-bovinas-close').addEventListener('click', () => {
  document.getElementById('mp-bovinas-panel').classList.remove('show');
  });

  
  document.getElementById('mp-produccion-close').addEventListener('click', () => {
    document.getElementById('mp-produccion-panel').classList.remove('show');
  });
  document.getElementById('prod-peso-inicio').addEventListener('input', calcularPesoUtilizadoProduccion);
  document.getElementById('prod-peso-tuco').addEventListener('input', calcularPesoUtilizadoProduccion);
  document.getElementById('prod-codigo-material').addEventListener('keyup', cargarBovinasDisponibles);
  document.getElementById('prod-operario-select').addEventListener('change', () => {
  const esOtro = document.getElementById('prod-operario-select').value === '__otro__';
  document.getElementById('prod-operario-otro').style.display = esOtro ? 'block' : 'none';
  if (esOtro) document.getElementById('prod-operario-otro').focus();
});
  document.getElementById('prod-bovina-select').addEventListener('change', autocompletarProveedorBovina);
  document.getElementById('mp-produccion-confirm').addEventListener('click', confirmarRegistrarProduccion);
  document.getElementById('mp-almacenero-select').addEventListener('change', () => {
    const esOtro = document.getElementById('mp-almacenero-select').value === '__otro__';
  document.getElementById('mp-almacenero-otro').style.display = esOtro ? 'block' : 'none';
    if (esOtro) document.getElementById('mp-almacenero-otro').focus();
  });
  document.getElementById('mp-proveedor-select').addEventListener('change', () => {
    const esOtro = document.getElementById('mp-proveedor-select').value === '__otro__';
  document.getElementById('mp-proveedor-otro').style.display = esOtro ? 'block' : 'none';
    if (esOtro) document.getElementById('mp-proveedor-otro').focus();
  });
};


function fetchMpStock() {
  return fetch(`${API_URL}?action=materia_prima_stock&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => { mpStockData = data; renderMpFiltered(); })
    .catch((err) => {
      document.getElementById('mp-tbody').innerHTML = `<tr><td colspan="6">Error: ${err.message}</td></tr>`;
    });
}

let mpFiltro = 'stock';
const mpKg = (n) => Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const mpEsc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Resumen de arriba: stock total, bovinas en stock, sin zona y kilos consumidos
function renderMpResumen() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
  const conStock = mpStockData.filter((m) => Number(m.stockActual) > 0);
  const sinZona = mpStockData.reduce((s, m) => s + (Number(m.sinZona) || 0), 0);
  set('mp-kpi-stock', `${Math.round(conStock.reduce((s, m) => s + Number(m.stockActual || 0), 0)).toLocaleString('es-PE')}<small>kg</small>`);
  set('mp-kpi-bovinas', mpStockData.reduce((s, m) => s + (Number(m.nBovinas) || 0), 0).toLocaleString('es-PE'));
  set('mp-kpi-sinzona', sinZona ? `${sinZona}<small>bovinas</small>` : '0');
  set('mp-kpi-consumido', `${Math.round(mpStockData.reduce((s, m) => s + Number(m.kgConsumidos || 0), 0)).toLocaleString('es-PE')}<small>kg</small>`);
  set('mp-n-stock', conStock.length);
  set('mp-n-sinzona', mpStockData.filter((m) => Number(m.sinZona) > 0).length);
  set('mp-n-todos', mpStockData.length);
}

function renderMpFiltered() {
  renderMpResumen();
  const term = (document.getElementById('mp-search-input').value || '').toLowerCase();
  const filtrados = mpStockData.filter((m) => {
    if (term && !(m.id.toLowerCase().includes(term) || m.descripcion.toLowerCase().includes(term))) return false;
    // Al buscar algo concreto se muestra aunque no tenga stock
    if (term) return true;
    if (mpFiltro === 'stock') return Number(m.stockActual) > 0;
    if (mpFiltro === 'sinzona') return Number(m.sinZona) > 0;
    return true;
  });
  // Primero lo que tiene más stock
  filtrados.sort((a, b) => Number(b.stockActual || 0) - Number(a.stockActual || 0));
  const maxStock = Math.max(1, ...filtrados.map((m) => Number(m.stockActual || 0)));

  document.getElementById('mp-tbody').innerHTML = filtrados.length
    ? filtrados.map((m) => {
        const stock = Number(m.stockActual || 0);
        // Qué parte de lo ingresado queda (barra)
        const pct = Number(m.kgIngresados) > 0 ? Math.min(100, Math.round(stock / Number(m.kgIngresados) * 100)) : 0;
        return `
        <tr class="selectable${stock > 0 ? '' : ' fila-cero'}" data-id="${mpEsc(m.id)}">
          <td data-label="ID" class="mp-id">${mpEsc(m.id)}</td>
          <td data-label="Material" class="mp-desc">${mpEsc(m.descripcion)}${stock > 0 ? `<div class="barra-stock" title="Queda el ${pct} % de lo ingresado"><i style="width:${Math.max(3, Math.round(stock / maxStock * 100))}%"></i></div>` : ''}</td>
          <td data-label="Bovinas" class="num">${m.nBovinas}</td>
          <td data-label="Kg ingresados" class="num">${mpKg(m.kgIngresados)}</td>
          <td data-label="Kg consumidos" class="num">${mpKg(m.kgConsumidos)}</td>
          <td data-label="Stock actual" class="num mp-stock">${mpKg(stock)} kg</td>
          <td data-label="Zonas">${mpZonasTxt(m)}</td>
        </tr>`;
      }).join('')
    : `<tr><td colspan="7" class="mp-vacio">${term ? 'Ningún material coincide con la búsqueda.' : mpFiltro === 'sinzona' ? 'Todas las bovinas tienen zona asignada.' : 'No hay materiales para mostrar.'}</td></tr>`;
}

function handleMpTablaClick(e) {
  const row = e.target.closest('tr[data-id]');
  if (!row) return;
  abrirDetalleBovinas(row.dataset.id);
}

function abrirDetalleBovinas(idMaterial) {
  const material = mpStockData.find((m) => m.id === idMaterial);
  mpDetalleActual = idMaterial;

  document.getElementById('mp-bovinas-material').textContent = idMaterial;
  document.getElementById('mp-bovinas-descripcion').textContent = material ? material.descripcion : '';
  document.getElementById('mp-resumen-salidas').textContent = material ? material.nSalidas : 0;
  document.getElementById('mp-resumen-stock-mangas').textContent = material ? material.nBovinas : 0;
  document.getElementById('mp-resumen-kg-ingresados').textContent = material ? material.kgIngresados.toFixed(1) : '0.0';
  document.getElementById('mp-resumen-kg-salientes').textContent = material ? material.kgConsumidos.toFixed(1) : '0.0';
  document.getElementById('mp-resumen-stock-kilos').textContent = material ? material.stockActual.toFixed(1) : '0.0';

  document.getElementById('mp-bovinas-panel').classList.add('show');
  document.getElementById('mp-bovinas-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });

  const tbodyIngresos = document.getElementById('mp-bovinas-tbody');
  const tbodyProduccion = document.getElementById('mp-bovinas-produccion-tbody');
  tbodyIngresos.innerHTML = '<tr><td colspan="11">Cargando…</td></tr>';
  mpBovinasDetalle = [];
  mpBovFiltro = 'disponibles';
  document.getElementById('mp-bov-resumen').textContent = '';
  document.querySelectorAll('#mp-bov-filtros .chip b').forEach((b) => { b.textContent = ''; });
  tbodyProduccion.innerHTML = '<tr><td colspan="8">Cargando…</td></tr>';

  fetch(`${API_URL}?action=bovinas&id_material=${encodeURIComponent(idMaterial)}&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => {
      document.getElementById('mp-ingresos-count').textContent = data.length;
              const sinZonaN = data.filter((b) => Number(b.pesoActual) > 0 && !b.zona).length;
        const barra = document.getElementById('mp-zona-bar');
        barra.style.display = sinZonaN > 0 ? 'flex' : 'none';
        document.getElementById('mp-sin-zona-txt').textContent = `${sinZonaN} manga${sinZonaN > 1 ? 's' : ''} sin zona`;
        document.getElementById('mp-asig-zona').value = '';

      mpBovinasDetalle = Array.isArray(data) ? data : [];
      renderBovinasDetalle();

      const produccionesDelMaterial = prodLogData.filter((p) => p.idMaterial === idMaterial);

      tbodyProduccion.innerHTML = produccionesHtml(produccionesDelMaterial);
    });
}

// ---------- Mangas de un material: disponibles juntas ----------
// Por defecto se ven solo las que se pueden usar, agrupadas por zona y de la más antigua a la
// más nueva (la primera de cada zona es la que conviene usar primero). Las que tiene un operario
// y las agotadas quedan en sus propios filtros.
let mpBovinasDetalle = [];
let mpBovFiltro = 'disponibles';

function tipoBovina(b) {
  if (b.estado === 'Reservada' || b.estado === 'En proceso') return 'enuso';
  return Number(b.pesoActual) > 0 ? 'disponibles' : 'agotadas';
}

function renderBovinasDetalle() {
  const tbody = document.getElementById('mp-bovinas-tbody');
  if (!tbody) return;
  const data = mpBovinasDetalle;
  const kgDe = (arr) => arr.reduce((s, b) => s + (Number(b.pesoActual) || 0), 0);
  const grupos = { disponibles: [], enuso: [], agotadas: [] };
  data.forEach((b) => grupos[tipoBovina(b)].push(b));
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('mp-bov-n-disp', grupos.disponibles.length);
  set('mp-bov-n-uso', grupos.enuso.length);
  set('mp-bov-n-agot', grupos.agotadas.length);
  set('mp-bov-n-todas', data.length);
  document.querySelectorAll('#mp-bov-filtros .chip').forEach((c) => c.classList.toggle('on', c.dataset.filtro === mpBovFiltro));

  const lista = mpBovFiltro === 'todas' ? data.slice() : grupos[mpBovFiltro].slice();
  const resumen = document.getElementById('mp-bov-resumen');
  if (resumen) {
    resumen.innerHTML = mpBovFiltro === 'disponibles'
      ? `<b>${grupos.disponibles.length}</b> mangas disponibles · <b>${mpKg(kgDe(grupos.disponibles))} kg</b>` +
        (grupos.enuso.length ? ` · ${grupos.enuso.length} con operario (${mpKg(kgDe(grupos.enuso))} kg)` : '')
      : mpBovFiltro === 'enuso' ? `${grupos.enuso.length} mangas reservadas o en máquina · ${mpKg(kgDe(grupos.enuso))} kg`
      : mpBovFiltro === 'agotadas' ? `${grupos.agotadas.length} mangas ya usadas por completo`
      : `${data.length} mangas ingresadas en total`;
  }

  // Orden: zona (1→4, sin zona al final) y dentro, la más antigua primero
  const ordenZona = (z) => ({ 'Zona 1': 1, 'Zona 2': 2, 'Zona 3': 3, 'Zona 4': 4 })[z] || 9;
  const porFecha = (a, b) => (Date.parse(a.fecha) || 0) - (Date.parse(b.fecha) || 0);
  const agrupar = mpBovFiltro === 'disponibles' || mpBovFiltro === 'enuso';
  if (agrupar) lista.sort((a, b) => ordenZona(a.zona) - ordenZona(b.zona) || porFecha(a, b));
  else lista.sort((a, b) => porFecha(b, a));

  if (!lista.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="mp-vacio">${{ disponibles: 'No hay mangas disponibles de este material.', enuso: 'Ningún operario tiene mangas de este material.', agotadas: 'Todavía no se agotó ninguna manga.', todas: 'Sin ingresos registrados.' }[mpBovFiltro]}</td></tr>`;
    return;
  }

  let zonaAnt = null, html = '';
  lista.forEach((b) => {
    const zona = b.zona || 'Sin zona';
    let primera = false;
    if (agrupar && zona !== zonaAnt) {
      const deZona = lista.filter((x) => (x.zona || 'Sin zona') === zona);
      html += `<tr class="mp-bov-zona"><td colspan="11">${mpEsc(zona)}<span>${deZona.length} manga${deZona.length === 1 ? '' : 's'} · ${mpKg(kgDe(deZona))} kg</span></td></tr>`;
      zonaAnt = zona;
      primera = mpBovFiltro === 'disponibles';
    }
    html += filaBovinaHtml(b, primera);
  });
  tbody.innerHTML = html;
}

function filaBovinaHtml(b, usarPrimero) {
  const tipo = tipoBovina(b);
  const empezada = Number(b.nCorridas) > 0;
  const etiqueta = tipo === 'enuso'
    ? (b.estado === 'En proceso' ? 'En máquina' : `Reservada${b.reservadaPor ? ' · ' + b.reservadaPor : ''}`)
    : tipo === 'agotadas' ? 'Agotada' : (empezada ? 'Disponible · empezada' : 'Disponible');
  const clase = tipo === 'enuso' ? 'badge-preparacion' : tipo === 'agotadas' ? 'badge-neutral' : (empezada ? 'badge-warn' : 'badge-ok');
  const editable = !empezada && b.estado === 'Disponible';
  return `
      <tr${tipo === 'agotadas' ? ' class="fila-cero"' : ''}>
        <td data-label="Fecha" title="${mpEsc(formatFecha(b.fecha))}">${b.fecha && !isNaN(Date.parse(b.fecha)) ? new Date(b.fecha).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : ''}</td>
        <td data-label="Días en almacén">${diasCeldaHtml(b, tipo !== 'agotadas')}</td>
        <td data-label="ID Bovina"><b>${mpEsc(b.idBovina)}</b>${usarPrimero ? '<span class="mp-primero" title="La más antigua de esta zona">Usar primero</span>' : ''}</td>
        <td data-label="Almacenero">${mpEsc(b.almacenero || '')}</td>
        <td data-label="Proveedor">${mpEsc(b.proveedor)}</td>
        <td data-label="Guía / origen">${b.guia ? 'Guía ' + mpEsc(b.guia) : b.origen === 'Ajuste de inventario' ? `<span class="badge badge-warn" title="${mpEsc(b.observacion || '')}">Ajuste</span>` : '<span style="color:var(--texto-3);">—</span>'}</td>
        <td data-label="Zona">${b.zona ? mpEsc(b.zona) : '<span style="color:var(--rojo);">Sin zona</span>'}</td>
        <td data-label="Peso ingresado">${b.pesoInicial}</td>
        <td data-label="Peso actual"><b>${b.pesoActual}</b></td>
        <td data-label="Estado"><span class="badge ${clase}">${mpEsc(etiqueta)}</span></td>
        <td class="mp-meta">${[b.zona || 'Sin zona', diasTexto(diasDesdeIngreso(b.fecha)), b.proveedor && b.proveedor !== '-' ? b.proveedor : '', b.guia ? 'Guía ' + b.guia : ''].filter(Boolean).map(mpEsc).join(' · ')}</td>
        <td data-label="Acciones" class="mp-acc">${accionesBovinaHtml(b, tipo, editable)}</td>
      </tr>`;
}

// Corridas de producción del material: la más reciente arriba, con millares, bolsas aprox.
// y rendimiento (millares por cada 10 kg de manga). Al final, el total y el promedio.
function produccionesHtml(lista) {
  if (!lista.length) return '<tr><td colspan="8">Sin producciones registradas.</td></tr>';
  const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
  const fmt = (n, dec = 1) => n == null ? '—' : n.toLocaleString('es-PE', { minimumFractionDigits: 0, maximumFractionDigits: dec });
  const filas = lista.slice().sort((a, b) => (Date.parse(b.fecha) || 0) - (Date.parse(a.fecha) || 0));
  let kgTot = 0, milTot = 0, kgConMil = 0;
  const html = filas.map((p) => {
    const kgU = num(p.pesoUtilizado), mil = num(p.millares);
    if (kgU) kgTot += kgU;
    if (mil) { milTot += mil; if (kgU) kgConMil += kgU; }
    const rend = mil && kgU ? mil / kgU * 10 : null;
    const enCurso = String(p.estadoProceso || '') === 'En proceso';
    return `
      <tr>
        <td data-label="Fecha">${formatFecha(p.fecha)}</td>
        <td data-label="Operario">${mpEsc(p.operario || '')}</td>
        <td data-label="ID Manga">${mpEsc(p.idManga || '')}</td>
        <td data-label="Peso utilizado" class="num">${kgU == null ? '—' : fmt(kgU) + ' kg'}</td>
        <td data-label="Millares" class="num"><b>${fmt(mil, 2)}</b></td>
        <td data-label="Bolsas aprox." class="num">${mil == null ? '—' : Math.round(mil * 1000).toLocaleString('es-PE')}</td>
        <td data-label="Mill. / 10 kg" class="num">${fmt(rend, 2)}</td>
        <td data-label="Estado">${enCurso ? '<span class="badge badge-preparacion">En máquina</span>' : mpEsc(p.estadoFinal || '')}</td>
      </tr>`;
  }).join('');
  const rendProm = milTot && kgConMil ? milTot / kgConMil * 10 : null;
  return html + `
      <tr class="mp-prod-total">
        <td colspan="3"><b>Total · ${filas.length} corrida${filas.length === 1 ? '' : 's'}</b></td>
        <td class="num" data-label="Peso utilizado"><b>${fmt(kgTot)} kg</b></td>
        <td class="num" data-label="Millares"><b>${fmt(milTot, 2)}</b></td>
        <td class="num" data-label="Bolsas aprox."><b>${milTot ? Math.round(milTot * 1000).toLocaleString('es-PE') : '—'}</b></td>
        <td class="num" data-label="Mill. / 10 kg" title="Promedio"><b>${fmt(rendProm, 2)}</b></td>
        <td></td>
      </tr>`;
}

// Botones de cada manga:
// · Disponible entera: editar peso / eliminar / no existe
// · Disponible empezada: no existe
// · Reservada por un operario: quitar reserva / no existe
// · En máquina o agotada: nada
function accionesBovinaHtml(b, tipo, editable) {
  const id = mpEsc(b.idBovina), peso = b.pesoActual;
  const btn = (clase, icono, titulo, extra = '') =>
    `<button type="button" class="btn-classic btn-icon-sm ${clase}" data-id="${id}" data-peso="${peso}" data-por="${mpEsc(b.reservadaPor || '')}" title="${titulo}" aria-label="${titulo} ${id}"${extra}><i class="ti ${icono}"></i></button>`;
  const faltante = btn('mp-faltante-btn', 'ti-ghost', 'No existe (marcar faltante)', ' style="color:var(--ambar);"');
  if (tipo === 'enuso') return b.estado === 'Reservada' ? `${btn('mp-liberar-btn', 'ti-arrow-back-up', 'Quitar reserva')} ${faltante}` : '';
  if (tipo !== 'disponibles') return '';
  return (editable
    ? `${btn('mp-edit-btn', 'ti-pencil', 'Editar peso')} ${btn('mp-del-btn', 'ti-trash', 'Eliminar', ' style="color:var(--rojo);"')} `
    : '') + faltante;
}

// El almacén quita la reserva de un operario (la manga vuelve a estar disponible)
function mpQuitarReserva(btn) {
  const id = btn.dataset.id, por = btn.dataset.por || 'un operario';
  if (!confirm(`${id} está reservada por ${por}.\n\n¿Quitar la reserva? La manga vuelve a "Disponible" y ${por} ya no la verá en su espacio.`)) return;
  btn.disabled = true;
  fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'liberar_manga', id_bovina: id, forzar: true, usuario: 'almacenero' }) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) { alert('Error: ' + (res.error || 'no se pudo quitar la reserva')); btn.disabled = false; return; }
      return fetchMpStock().then(() => abrirDetalleBovinas(mpDetalleActual));
    })
    .catch((err) => { alert('Error de conexión: ' + err.message); btn.disabled = false; });
}

// La manga no existe físicamente: queda como faltante (peso 0) y se guarda el motivo
function mpMarcarFaltante(btn) {
  const id = btn.dataset.id, peso = Number(btn.dataset.peso) || 0, por = btn.dataset.por;
  const motivo = prompt(`${id} (${peso} kg${por ? ', reservada por ' + por : ''})\n\nSe marcará como FALTANTE: sale del stock y se descuentan ${peso} kg.\nQueda registrado en AJUSTES con el motivo.\n\nMotivo:`, 'No se encontró en el almacén');
  if (motivo === null) return;
  if (!motivo.trim()) { alert('Escribe el motivo.'); return; }
  btn.disabled = true;
  fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'marcar_faltante', id_bovina: id, motivo: motivo.trim(), usuario: 'almacenero' }) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) {
        const viejo = /acci[oó]n|desconocid|no v[aá]lid/i.test(res.error || '');
        alert('Error: ' + (viejo ? 'el servidor del ERP aún no tiene esta función. Hay que publicar la nueva versión del Apps Script (Codigo.gs).' : (res.error || 'no se pudo marcar')));
        btn.disabled = false; return;
      }
      return fetchMpStock().then(() => abrirDetalleBovinas(mpDetalleActual));
    })
    .catch((err) => { alert('Error de conexión: ' + err.message); btn.disabled = false; });
}

// ---------- Ingreso de bovinas ----------
// Kilos ya registrados con cada guía en esta sesión: una guía puede traer varios materiales,
// que se registran uno por uno; así la comparación con el total de la guía es por guía completa.
const mpKgPorGuia = {};

function origenIngreso() {
  const r = document.querySelector('input[name="mp-origen"]:checked');
  return r ? r.value : 'Guía';
}

function actualizarOrigenIngreso() {
  const conGuia = origenIngreso() === 'Guía';
  document.getElementById('mp-campos-guia').style.display = conGuia ? '' : 'none';
  document.getElementById('mp-campos-ajuste').style.display = conGuia ? 'none' : '';
  document.getElementById('mp-proveedor-obligatorio').style.display = conGuia ? '' : 'none';
  actualizarComparacionGuia();
}

function pesosIngresados() {
  return Array.from(document.querySelectorAll('.mp-peso-input')).map((inp) => Number(inp.value) || 0);
}

// "Guía: 1,100 kg · Pesado: 1,050 kg · Faltan 50 kg"
function actualizarComparacionGuia() {
  const caja = document.getElementById('mp-comparacion-guia');
  const pesoGuia = Number(document.getElementById('mp-peso-guia').value) || 0;
  if (origenIngreso() !== 'Guía' || pesoGuia <= 0) { caja.style.display = 'none'; return; }
  const guia = document.getElementById('mp-guia').value.trim().toUpperCase();
  const previo = mpKgPorGuia[guia] || 0;
  const pesado = previo + pesosIngresados().reduce((s, p) => s + p, 0);
  const dif = pesado - pesoGuia;
  const fmt = (n) => n.toLocaleString('es-PE', { maximumFractionDigits: 1 });
  const cuadra = Math.abs(dif) <= Math.max(0.5, pesoGuia * 0.005);
  caja.className = 'md:col-span-2 mp-comp ' + (cuadra ? 'mp-comp-ok' : 'mp-comp-dif');
  caja.innerHTML = `Guía: <b>${fmt(pesoGuia)} kg</b> · Pesado: <b>${fmt(pesado)} kg</b>` +
    (previo ? ` (incluye ${fmt(previo)} kg ya registrados con esta guía)` : '') + ' · ' +
    (cuadra ? '✔ Cuadra' : dif < 0 ? `<b>Faltan ${fmt(-dif)} kg</b>` : `<b>Sobran ${fmt(dif)} kg</b>`);
  caja.style.display = '';
}

function abrirIngresoPanel() {
  document.querySelector('input[name="mp-origen"][value="Guía"]').checked = true;
  document.getElementById('mp-guia').value = '';
  document.getElementById('mp-peso-guia').value = '';
  document.getElementById('mp-motivo-ajuste').value = '';
  actualizarOrigenIngreso();
  document.getElementById('mp-codigo').value = '';
  document.getElementById('mp-descripcion').value = '';
  document.getElementById('mp-codigo-resultados').innerHTML = '';
  document.getElementById('mp-cantidad-bovinas').value = 1;
  mpMaterialEncontrado = null;

  document.getElementById('mp-almacenero-select').value = localStorage.getItem('mp_last_almacenero') || '';
  document.getElementById('mp-almacenero-otro').value = localStorage.getItem('mp_last_almacenero_otro') || '';
  document.getElementById('mp-almacenero-otro').style.display =
    document.getElementById('mp-almacenero-select').value === '__otro__' ? 'block' : 'none';

  document.getElementById('mp-proveedor-select').value = localStorage.getItem('mp_last_proveedor') || '';
  document.getElementById('mp-proveedor-otro').value = localStorage.getItem('mp_last_proveedor_otro') || '';
  document.getElementById('mp-proveedor-otro').style.display =
    document.getElementById('mp-proveedor-select').value === '__otro__' ? 'block' : 'none';

  document.getElementById('mp-ingreso-panel').classList.add('show');
  renderCamposPeso();

  if (!mpMateriales.length) {
    fetch(`${API_URL}?action=materiales&_=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => { mpMateriales = data; });
  }
}

async function buscarMaterialPorCodigo() {
  const input = document.getElementById('mp-codigo');
  const lista = document.getElementById('mp-codigo-resultados');
  const desc  = document.getElementById('mp-descripcion');
  if (!input || !lista || !desc) return;

  const q = input.value.trim().toUpperCase();
  mpMaterialEncontrado = null;
  desc.value = '';
  lista.innerHTML = '';
  lista.style.display = 'none';
  if (!q) return;

  if (!Array.isArray(mpMateriales) || mpMateriales.length === 0) {
    try {
      const r = await fetch(`${API_URL}?action=materiales`);
      const d = await r.json();
      mpMateriales = Array.isArray(d) ? d : (d.data || d.materiales || []);
    } catch (e) { console.error('materiales', e); return; }
  }
  if (!document.getElementById('mp-codigo')) return;

  const getId   = m => String(m.id ?? m.ID ?? m.codigo ?? '').trim();
  const getDesc = m => String(m.descripcion ?? m.DESCRIPCION ?? '').trim();

  const exacto = mpMateriales.find(m => getId(m).toUpperCase() === q);
  if (exacto) {
    mpMaterialEncontrado = exacto;
    desc.value = getDesc(exacto);
    return;
  }

  const parciales = mpMateriales
    .filter(m => getId(m).toUpperCase().includes(q) || getDesc(m).toUpperCase().includes(q))
    .slice(0, 6);
  if (!parciales.length) return;

  lista.innerHTML = parciales.map(m =>
    `<div data-id="${getId(m)}" style="padding:4px 8px;cursor:pointer;border-bottom:1px solid #ddd;">
       <b>${getId(m)}</b> — ${getDesc(m)}</div>`).join('');
  lista.style.display = 'block';
  lista.querySelectorAll('[data-id]').forEach(el => {
    el.addEventListener('click', () => {
      input.value = el.dataset.id;
      buscarMaterialPorCodigo();
    });
  });
}

function renderCamposPeso() {
  const cantEl = document.getElementById('mp-cantidad-bovinas');
  if (!cantEl) return;
  let contenedor = document.getElementById('mp-pesos-container');
  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.id = 'mp-pesos-container';
    cantEl.insertAdjacentElement('afterend', contenedor);
  }
  const cantidad = parseInt(cantEl.value, 10) || 0;
  let html = '<label class="field-label">Peso de cada bovina (kg)</label><div class="flex gap-2 flex-wrap">';
  for (let i = 0; i < cantidad; i++) {
    html += `<input type="number" class="input-classic mp-peso-input" placeholder="Bovina ${i + 1}" style="width:110px;" min="0" step="0.1" />`;
  }
  html += '</div>';
  contenedor.innerHTML = html;
}

function confirmarIngresoBovinas() {
  if (!mpMaterialEncontrado) { alert('Escribe un código de material válido (debe existir en el catálogo).'); return; }

  const pesos = Array.from(document.querySelectorAll('.mp-peso-input')).map((inp) => Number(inp.value) || 0);
  if (pesos.some((p) => p <= 0)) { alert('Completa el peso de todas las bovinas.'); return; }

  const almaceneroSelect = document.getElementById('mp-almacenero-select').value;
  const almacenero = almaceneroSelect === '__otro__'
    ? document.getElementById('mp-almacenero-otro').value.trim()
    : almaceneroSelect;
  if (!almacenero) { alert('Selecciona o escribe el almacenero.'); return; }

  const proveedorSelect = document.getElementById('mp-proveedor-select').value;
  const proveedor = proveedorSelect === '__otro__'
    ? document.getElementById('mp-proveedor-otro').value.trim()
    : proveedorSelect;

    const zona = document.getElementById('mp-zona-select').value;
  if (!zona) { alert('Selecciona la zona donde se guardan estas mangas.'); return; }

  // Con guía: N.º de guía y proveedor obligatorios. Ajuste: motivo obligatorio.
  const origen = origenIngreso();
  const guia = document.getElementById('mp-guia').value.trim().toUpperCase();
  let observacion = '';
  if (origen === 'Guía') {
    if (!guia) { alert('Escribe el N.º de guía del proveedor.'); return; }
    if (!proveedor) { alert('Selecciona el proveedor de la guía.'); return; }
    const pesoGuia = Number(document.getElementById('mp-peso-guia').value) || 0;
    if (pesoGuia > 0) {
      const pesado = (mpKgPorGuia[guia] || 0) + pesos.reduce((s, p) => s + p, 0);
      const dif = pesado - pesoGuia;
      if (Math.abs(dif) > Math.max(0.5, pesoGuia * 0.005)) {
        observacion = `Guía ${pesoGuia} kg / pesado ${pesado.toFixed(1)} kg (${dif > 0 ? '+' : ''}${dif.toFixed(1)} kg)`;
      }
    }
  } else {
    observacion = document.getElementById('mp-motivo-ajuste').value.trim();
    if (!observacion) { alert('Escribe el motivo del ajuste (dónde se encontró la manga).'); return; }
  }

  const confirmBtn = document.getElementById('mp-ingreso-confirm');
  confirmBtn.textContent = 'Guardando…';
  confirmBtn.disabled = true;

  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({
      action: 'ingresar_bovinas',
            id_material: mpMaterialEncontrado.ID,
      pesos, proveedor, almacenero, zona,
      origen, guia: origen === 'Guía' ? guia : '', observacion
    })
  })
    .then((r) => r.json())
    .then((resultado) => {
      if (resultado.ok) {
        localStorage.setItem('mp_last_almacenero', almaceneroSelect);
        localStorage.setItem('mp_last_almacenero_otro', almaceneroSelect === '__otro__' ? almacenero : '');
        localStorage.setItem('mp_last_proveedor', proveedorSelect);
        localStorage.setItem('mp_last_proveedor_otro', proveedorSelect === '__otro__' ? proveedor : '');

        const ids = (resultado.bovinasCreadas || []).join(', ');
        const totalKg = pesos.reduce((s, p) => s + p, 0).toFixed(1);
        if (origen === 'Guía') mpKgPorGuia[guia] = (mpKgPorGuia[guia] || 0) + pesos.reduce((s, p) => s + p, 0);
        mpToast(`✔ ${pesos.length} manga${pesos.length > 1 ? 's' : ''} registrada${pesos.length > 1 ? 's' : ''}<br><span style="font-size:15px;font-weight:normal;">${mpMaterialEncontrado.ID} · ${ids} · ${totalKg} kg` +
          `${origen === 'Guía' ? ' · Guía ' + guia : ' · Ajuste de inventario'}</span>`);

        // La guía y su peso se mantienen: una guía puede traer varios materiales
        document.getElementById('mp-cantidad-bovinas').value = 1;
        document.getElementById('mp-codigo').value = '';
        document.getElementById('mp-descripcion').value = '';
        mpMaterialEncontrado = null;
        renderCamposPeso();
        actualizarComparacionGuia();
        fetchMpStock();
      } else {
        alert('Error: ' + resultado.error);
      }
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => {
      confirmBtn.textContent = '✔ Registrar ingreso';
      confirmBtn.disabled = false;
    });
}
function abrirPanelProduccion() {
  document.getElementById('prod-operario-select').value = localStorage.getItem('prod_last_operario') || '';
  document.getElementById('prod-operario-otro').value = localStorage.getItem('prod_last_operario_otro') || '';
  document.getElementById('prod-operario-otro').style.display =
    document.getElementById('prod-operario-select').value === '__otro__' ? 'block' : 'none';

  document.getElementById('prod-codigo-material').value = localStorage.getItem('prod_last_codigo') || '';
  document.getElementById('prod-litros').value = localStorage.getItem('prod_last_litros') || '';
  document.getElementById('prod-largo').value = localStorage.getItem('prod_last_largo') || '';
  document.getElementById('prod-espesor').value = localStorage.getItem('prod_last_espesor') || '';

  ['prod-proveedor', 'prod-ancho', 'prod-millares', 'prod-peso-inicio', 'prod-peso-tuco']
    .forEach((id) => document.getElementById(id).value = '');
  document.getElementById('prod-estado-final').value = 'Terminado';
  document.getElementById('prod-peso-utilizado').textContent = '0.00';
  document.getElementById('prod-bovina-select').innerHTML = '<option value="">— Escribe el código del material —</option>';
  document.getElementById('mp-produccion-panel').classList.add('show');
  document.getElementById('mp-produccion-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });

  if (document.getElementById('prod-codigo-material').value) {
    cargarBovinasDisponibles();
  }
}


function calcularPesoUtilizadoProduccion() {
  const inicio = Number(document.getElementById('prod-peso-inicio').value) || 0;
  const tuco = Number(document.getElementById('prod-peso-tuco').value) || 0;
  const utilizado = Math.max(inicio - tuco, 0);
  document.getElementById('prod-peso-utilizado').textContent = utilizado.toFixed(2);
}

function confirmarRegistrarProduccion() {
  const operarioSelect = document.getElementById('prod-operario-select').value;
const operario = operarioSelect === '__otro__'
  ? document.getElementById('prod-operario-otro').value.trim()
  : operarioSelect;
  const idManga = document.getElementById('prod-bovina-select').value;
  const proveedor = document.getElementById('prod-proveedor').value.trim();
  const pesoInicio = Number(document.getElementById('prod-peso-inicio').value) || 0;
  const pesoTuco = Number(document.getElementById('prod-peso-tuco').value) || 0;

  if (!operario) { alert('Escribe el nombre del operario.'); return; }
  if (!idManga) { alert('Selecciona una bovina disponible.'); return; }
  if (!proveedor) { alert('Ingresa el proveedor.'); return; }
  if (pesoInicio <= 0) { alert('Ingresa el peso de manga al inicio.'); return; }
  if (pesoTuco < 0 || pesoTuco > pesoInicio) { alert('El peso del tuco no es válido.'); return; }

  const confirmBtn = document.getElementById('mp-produccion-confirm');
  confirmBtn.textContent = 'Guardando…';
  confirmBtn.disabled = true;

  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({
      action: 'registrar_produccion',
      operario, id_manga: idManga, proveedor,
      litros: document.getElementById('prod-litros').value,
      ancho: document.getElementById('prod-ancho').value,
      largo: document.getElementById('prod-largo').value,
      espesor: document.getElementById('prod-espesor').value,
      millares: document.getElementById('prod-millares').value,
      peso_manga_inicio: pesoInicio,
      peso_tuco: pesoTuco,
      estado_final: document.getElementById('prod-estado-final').value
    })
  })
    .then((r) => r.json())
    .then((resultado) => {
      if (resultado.ok) {
  localStorage.setItem('prod_last_operario', operarioSelect);
  localStorage.setItem('prod_last_operario_otro', operarioSelect === '__otro__' ? operario : '');
  localStorage.setItem('prod_last_codigo', document.getElementById('prod-codigo-material').value.trim());
  localStorage.setItem('prod_last_litros', document.getElementById('prod-litros').value);
  localStorage.setItem('prod_last_largo', document.getElementById('prod-largo').value);
  localStorage.setItem('prod_last_espesor', document.getElementById('prod-espesor').value);

  document.getElementById('mp-produccion-panel').classList.remove('show');
  fetchMpStock();
  fetchProduccionLog();
} else {
        alert('Error: ' + resultado.error);
      }
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => {
      confirmBtn.textContent = '✔ Registrar producción';
      confirmBtn.disabled = false;
    });
}
  
  function cargarBovinasDisponibles() {
  const codigo = document.getElementById('prod-codigo-material').value.trim();
  const select = document.getElementById('prod-bovina-select');
  if (!codigo) {
    select.innerHTML = '<option value="">— Escribe el código del material —</option>';
    return;
  }
  fetch(`${API_URL}?action=bovinas&id_material=${encodeURIComponent(codigo)}&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => {
      const disponibles = data.filter((b) => Number(b.pesoActual) > 0);
      select.innerHTML = disponibles.length
        ? '<option value="">Selecciona una bovina...</option>' +
          disponibles.map((b) =>
                       `<option value="${b.idBovina}" data-proveedor="${b.proveedor}" data-peso="${Number(b.pesoActual)}">${b.idBovina} — ${Number(b.pesoActual).toFixed(1)} kg disponibles (${b.proveedor})</option>`
          ).join('')
        : '<option value="">Sin bovinas disponibles para este material</option>';
    })
    .catch(() => {
      select.innerHTML = '<option value="">Error al buscar bovinas</option>';
    });
}  

function autocompletarProveedorBovina() {
  const opcion = document.getElementById('prod-bovina-select').selectedOptions[0];
  if (opcion && opcion.dataset.proveedor) {
    document.getElementById('prod-proveedor').value = opcion.dataset.proveedor;
  }
  if (opcion && opcion.dataset.peso) {
    document.getElementById('prod-peso-inicio').value = opcion.dataset.peso;
    calcularPesoUtilizadoProduccion();
  }
}
function fetchProduccionLog() {
  fetch(`${API_URL}?action=produccion&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => { prodLogData = data; renderProduccionLogFiltrado(); })
    .catch((err) => {
      document.getElementById('prod-log-tbody').innerHTML = `<tr><td colspan="13">Error: ${err.message}</td></tr>`;
    });
}

function fetchProduccionLog() {
  fetch(`${API_URL}?action=produccion&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => { prodLogData = data; })
    .catch(() => { prodLogData = []; });
}
function formatFecha(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Días calendario desde el ingreso de una manga hasta hoy (trazabilidad). null si no hay fecha válida.
// También lo usa operario.js al listar las mangas para elegir.
function diasDesdeIngreso(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const hoy = new Date();
  const inicio = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.max(Math.round((fin - inicio) / 86400000), 0);
}

function diasTexto(dias) {
  if (dias === null) return '—';
  return dias === 0 ? 'Hoy' : dias === 1 ? '1 día' : dias + ' días';
}

// Mangas disponibles: naranja desde 30 días y rojo desde 60, para usar primero las más antiguas
function diasCeldaHtml(b, disponible) {
  const dias = diasDesdeIngreso(b.fecha);
  if (dias === null || !disponible) return `<span style="color:#888;">${diasTexto(dias)}</span>`;
  const color = dias >= 60 ? 'var(--danger)' : dias >= 30 ? 'var(--warn)' : 'inherit';
  return `<strong style="color:${color};">${diasTexto(dias)}</strong>`;
}
// ===== Importar mangas desde Excel =====
let mpImpFilas = [];

async function mpImpAsegurarMateriales() {
  if (Array.isArray(mpMateriales) && mpMateriales.length) return;
  try {
    const r = await fetch(`${API_URL}?action=materiales&_=${Date.now()}`, { cache: 'no-store' });
    const d = await r.json();
    mpMateriales = Array.isArray(d) ? d : (d.data || d.materiales || []);
  } catch (e) { console.error('materiales', e); }
}
const mpImpId   = (m) => String(m.ID ?? m.id ?? '').trim().toUpperCase();
const mpImpDesc = (m) => String(m.DESCRIPCION ?? m.descripcion ?? '').trim();

function abrirImportarPanel() {
  document.getElementById('mp-ingreso-panel').classList.remove('show');
  document.getElementById('mp-imp-almacenero').value = localStorage.getItem('mp_last_almacenero') || '';
  document.getElementById('mp-imp-proveedor').value = localStorage.getItem('mp_last_proveedor') || '';
  document.getElementById('mp-importar-panel').classList.add('show');
  document.getElementById('mp-importar-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  mpImpAsegurarMateriales();
}

function mpImpPlantilla() {
  const ws = XLSX.utils.aoa_to_sheet([['ID_BOVINA', 'PESO_KG'], ['Z3310CFB', 25.4], ['Z3310CFB', 26.1]]);
  ws['!cols'] = [{ wch: 20 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mangas');
  XLSX.writeFile(wb, 'Plantilla_Ingreso_Mangas.xlsx');
}

async function mpImpManejarArchivo(ev) {
  const file = ev.target.files[0];
  if (!file) return;
  await mpImpAsegurarMateriales();
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });

    let hIdx = -1, cId = -1, cPeso = -1;
    for (let i = 0; i < Math.min(filas.length, 30); i++) {
      const f = filas[i].map((c) => String(c).trim().toUpperCase());
      const a = f.findIndex((c) => c.startsWith('ID'));
      const b = f.findIndex((c) => c.startsWith('PESO'));
      if (a >= 0 && b >= 0) { hIdx = i; cId = a; cPeso = b; break; }
    }
    if (hIdx < 0) { alert('No encontré las columnas ID_BOVINA y PESO_KG. Usa la plantilla.'); return; }

    const mapa = {};
    mpMateriales.forEach((m) => { mapa[mpImpId(m)] = m; });

    mpImpFilas = [];
    for (let i = hIdx + 1; i < filas.length; i++) {
      const codigo = String(filas[i][cId] ?? '').trim().toUpperCase();
      const raw = filas[i][cPeso];
      if (!codigo && raw === '') continue;
      const peso = Number(String(raw).replace(',', '.'));
      const mat = mapa[codigo];
      const estado = (!codigo || !mat) ? 'sin_codigo' : (!(peso > 0) ? 'sin_peso' : 'ok');
      mpImpFilas.push({ codigo, peso, desc: mat ? mpImpDesc(mat) : '', idReal: mat ? String(mat.ID ?? mat.id) : '', estado });
    }
    mpImpRender();
  } catch (e) { alert('No se pudo leer el archivo: ' + e.message); }
}

function mpImpRender() {
  const tbody = document.getElementById('mp-imp-tbody');
  if (!tbody) return;
  const validas = mpImpFilas.filter((f) => f.estado === 'ok');
  const kg = validas.reduce((s, f) => s + f.peso, 0);

  tbody.innerHTML = mpImpFilas.length ? mpImpFilas.map((f, i) => {
    const badge = f.estado === 'ok' ? '<span class="badge-ok">✅ OK</span>'
      : f.estado === 'sin_codigo' ? '<span class="badge-danger">❌ Código no existe</span>'
      : '<span class="badge-danger">❌ Peso inválido</span>';
    return `<tr><td>${i + 1}</td><td>${f.codigo || '—'}</td><td>${f.desc}</td><td>${isNaN(f.peso) ? '—' : f.peso}</td><td>${badge}</td></tr>`;
  }).join('') : '<tr><td colspan="5">El archivo no tiene filas.</td></tr>';

  document.getElementById('mp-imp-resumen').innerHTML =
    `<b>${validas.length}</b> mangas válidas (${kg.toFixed(1)} kg) · <b>${mpImpFilas.length - validas.length}</b> con error (se omiten)`;
  document.getElementById('mp-imp-confirmar').disabled = validas.length === 0;
}

async function mpImpConfirmar() {
  const almacenero = document.getElementById('mp-imp-almacenero').value.trim();
  const proveedor = document.getElementById('mp-imp-proveedor').value.trim();
    if (!almacenero) { alert('Selecciona el almacenero.'); return; }
  const zonaImp = document.getElementById('mp-imp-zona').value;
  if (!zonaImp) { alert('Selecciona la zona.'); return; }
  const origenImp = document.getElementById('mp-imp-origen').value;
  const guiaImp = document.getElementById('mp-imp-guia').value.trim().toUpperCase();
  const motivoImp = document.getElementById('mp-imp-motivo').value.trim();
  if (origenImp === 'Guía' && (!guiaImp || !proveedor)) { alert('Para importar con guía, escribe el N.º de guía y elige el proveedor.'); return; }
  if (origenImp !== 'Guía' && !motivoImp) { alert('Escribe el motivo del ajuste de inventario.'); return; }

  const validas = mpImpFilas.filter((f) => f.estado === 'ok');
  if (!validas.length) return;

  const grupos = {};
  validas.forEach((f) => { (grupos[f.idReal] = grupos[f.idReal] || []).push(f.peso); });

  const btn = document.getElementById('mp-imp-confirmar');
  btn.disabled = true; btn.textContent = 'Importando…';

  let okCount = 0; const errores = [];
  for (const [idMat, pesos] of Object.entries(grupos)) {
    try {
      const r = await fetch(API_URL, {
        method: 'POST',
             body: JSON.stringify({ action: 'ingresar_bovinas', id_material: idMat, pesos, proveedor, almacenero, zona: zonaImp,
               origen: origenImp, guia: origenImp === 'Guía' ? guiaImp : '', observacion: origenImp === 'Guía' ? '' : motivoImp })
      });
      const res = await r.json();
      if (res.ok) okCount += pesos.length; else errores.push(`${idMat}: ${res.error}`);
    } catch (e) { errores.push(`${idMat}: ${e.message}`); }
  }

  localStorage.setItem('mp_last_almacenero', almacenero);
  if (proveedor) localStorage.setItem('mp_last_proveedor', proveedor);
  alert(`Importadas ${okCount} mangas.` + (errores.length ? `\n\nErrores:\n${errores.join('\n')}` : ''));

  if (!document.getElementById('mp-imp-confirmar')) return;
  btn.textContent = '✔ Importar mangas válidas';
  if (!errores.length) {
    mpImpFilas = [];
    document.getElementById('mp-imp-file').value = '';
    mpImpRender();
  } else btn.disabled = false;
  fetchMpStock();
}
// ===== Editar peso de una manga Disponible =====
function handleMpBovinasClick(e) {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.classList.contains('mp-edit-btn')) return mpIniciarEdicion(btn);
  if (btn.classList.contains('mp-del-btn')) return mpEliminarBovina(btn);
  if (btn.classList.contains('mp-liberar-btn')) return mpQuitarReserva(btn);
  if (btn.classList.contains('mp-faltante-btn')) return mpMarcarFaltante(btn);
  if (btn.classList.contains('mp-edit-cancelar')) return abrirDetalleBovinas(mpDetalleActual);
  if (btn.classList.contains('mp-edit-guardar')) return mpGuardarEdicion(btn);
}

function mpIniciarEdicion(btn) {
  const tr = btn.closest('tr');
  const id = btn.dataset.id, peso = btn.dataset.peso;
  tr.querySelector('td[data-label="Peso actual"]').innerHTML =
    `<input type="number" class="input-classic mp-edit-input" value="${peso}" min="0" step="0.1" style="width:90px;" />`;
  tr.querySelector('td[data-label="Acciones"]').innerHTML =
    `<button type="button" class="btn-classic btn-primary mp-edit-guardar" data-id="${id}" data-peso="${peso}">💾 Guardar</button> ` +
    `<button type="button" class="btn-classic mp-edit-cancelar">Cancelar</button>`;
  const inp = tr.querySelector('.mp-edit-input');
  inp.focus(); inp.select();
}

function mpGuardarEdicion(btn) {
  const tr = btn.closest('tr');
  const id = btn.dataset.id;
  const pesoOrig = Number(btn.dataset.peso);
  const nuevo = Number(tr.querySelector('.mp-edit-input').value);

  if (!(nuevo > 0)) { alert('Ingresa un peso válido (mayor a 0).'); return; }
  if (nuevo === pesoOrig) { abrirDetalleBovinas(mpDetalleActual); return; }
  if (!confirm(`¿Cambiar el peso de ${id} de ${pesoOrig} kg a ${nuevo} kg?`)) return;

  btn.disabled = true; btn.textContent = 'Guardando…';
  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({
      action: 'editar_bovina',
      id_bovina: id,
      peso_nuevo: nuevo,
      usuario: localStorage.getItem('mp_last_almacenero') || '',
      nota: 'Edición desde Materia Prima'
    })
  })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) { alert('No se pudo editar: ' + (res.error || 'error desconocido')); btn.disabled = false; btn.textContent = '💾 Guardar'; return; }
      mpToast(`✔ ${id}: peso cambiado de ${pesoOrig} a ${nuevo} kg`);
      return fetchMpStock().then(() => abrirDetalleBovinas(mpDetalleActual));
      
    })
    .catch((err) => { alert('Error de conexión: ' + err.message); btn.disabled = false; btn.textContent = '💾 Guardar'; });
}
function mpEliminarBovina(btn) {
  const id = btn.dataset.id, peso = btn.dataset.peso;
  const motivo = prompt(`¿Eliminar la manga ${id} (${peso} kg)?\n\nEscribe el motivo (ej. "ingresada por duplicado") y acepta, o cancela para no eliminar:`);
  if (motivo === null) return;
  if (!motivo.trim()) { alert('Escribe un motivo para eliminar.'); return; }

  btn.disabled = true; btn.textContent = 'Eliminando…';
  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({
      action: 'eliminar_bovina',
      id_bovina: id,
      usuario: localStorage.getItem('mp_last_almacenero') || '',
      nota: motivo.trim()
    })
  })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) { alert('No se pudo eliminar: ' + (res.error || 'error desconocido')); btn.disabled = false; btn.textContent = '🗑️ Eliminar'; return; }
      mpToast(`🗑️ Manga ${id} eliminada`);
      return fetchMpStock().then(() => abrirDetalleBovinas(mpDetalleActual));
            
    })
    .catch((err) => { alert('Error de conexión: ' + err.message); btn.disabled = false; btn.textContent = '🗑️ Eliminar'; });
}
function mpToast(msg, tipo) {
  let el = document.getElementById('mp-toast');
  if (!el) { el = document.createElement('div'); el.id = 'mp-toast'; document.body.appendChild(el); }
  el.style.cssText = `position:fixed; left:50%; bottom:40px; transform:translateX(-50%); z-index:10000;
    max-width:90vw; padding:16px 24px; border-radius:8px; font-size:20px; font-weight:bold; color:#fff;
    text-align:center; box-shadow:0 4px 16px rgba(0,0,0,.35);
    background:${tipo === 'error' ? '#c62828' : '#1a7f37'};`;
  el.innerHTML = msg;
  el.style.display = 'block';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.display = 'none'; }, 4500);
  try { if (navigator.vibrate) navigator.vibrate(tipo === 'error' ? [200, 100, 200] : 120); } catch (e) {}
}
function mpZonasTxt(m) {
  const zonas = (m.zonas || []).map((z) => z.replace('Zona ', 'Z')).join(', ');
  const sin = Number(m.sinZona) > 0 ? ` <span class="badge badge-warn">${m.sinZona} sin zona</span>` : '';
  return (zonas || sin) ? `${zonas}${sin}` : '—';
}

function mpAsignarZona() {
  const zona = document.getElementById('mp-asig-zona').value;
  if (!zona) { alert('Elige una zona.'); return; }
  const n = document.getElementById('mp-sin-zona-txt').textContent;
  if (!confirm(`${mpDetalleActual}: ${n}.\n\n¿Asignarles la ${zona}?`)) return;

  const btn = document.getElementById('mp-asig-zona-btn');
  btn.disabled = true; btn.textContent = 'Asignando…';
  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({
      action: 'asignar_zona',
      id_material: mpDetalleActual,
      zona: zona,
      usuario: localStorage.getItem('mp_last_almacenero') || ''
    })
  })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) { alert('No se pudo asignar: ' + (res.error || 'error desconocido')); return; }
      if (typeof mpToast === 'function') mpToast(`✔ ${res.actualizadas} mangas → ${zona}`);
      return fetchMpStock().then(() => abrirDetalleBovinas(mpDetalleActual));
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => { btn.disabled = false; btn.textContent = '📍 Asignar zona a las que no tienen'; });
}
