// Historial de guías ingresadas: productos (hoja INGRESOS) y mangas (hoja BOVINAS),
// para tener el registro de cada guía de proveedor y poder cotejarla con el papel.
let hiGuias = [];
let hiVisibles = [];
const hiEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hiNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const hiNum = (n, dec) => Number(n || 0).toLocaleString('es-PE', { maximumFractionDigits: dec == null ? 2 : dec });
const hiDia = (iso) => { const x = new Date(iso); if (isNaN(x)) return ''; return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const hiFecha = (iso, conHora) => {
  if (!iso) return '';
  // "2026-12-10" sin hora: es una fecha de documento, se muestra tal cual (sin correr por la zona horaria)
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) { const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; }
  const x = new Date(iso);
  if (isNaN(x)) return String(iso);
  return x.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    (conHora ? ' ' + x.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) : '');
};
const hiEsProveedor = (g) => g.origen === 'Guía de proveedor';

window.initHistorialModule = function () {
  const desde = new Date(Date.now() - 30 * 86400000);
  document.getElementById('hi-desde').value = hiDia(desde.toISOString());
  ['hi-buscar', 'hi-tipo', 'hi-desde', 'hi-hasta'].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener(id === 'hi-buscar' ? 'input' : 'change', pintarHistorial);
  });
  document.getElementById('hi-tbody').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-i]');
    if (tr) abrirGuiaIngresada(hiVisibles[Number(tr.dataset.i)]);
  });
  document.getElementById('hi-panel-cerrar').addEventListener('click', cerrarGuiaIngresada);
  if (!document.getElementById('hi-backdrop')) {
    const fondo = document.createElement('div');
    fondo.id = 'hi-backdrop';
    fondo.addEventListener('click', cerrarGuiaIngresada);
    document.body.appendChild(fondo);
  }
  cargarHistorial();
};

function cargarHistorial() {
  return fetch(`${API_URL}?action=guias_ingresadas&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((d) => {
      if (!Array.isArray(d)) throw new Error(d && d.error ? d.error : 'Respuesta inesperada del servidor');
      hiGuias = d;
      pintarHistorial();
    })
    .catch((err) => {
      const t = document.getElementById('hi-tbody');
      if (t) t.innerHTML = `<tr><td colspan="7">Error: ${hiEsc(err.message)}</td></tr>`;
    });
}

function pintarHistorial() {
  const tbody = document.getElementById('hi-tbody');
  if (!tbody) return;
  const q = hiNorm(document.getElementById('hi-buscar').value.trim());
  const tipo = document.getElementById('hi-tipo').value;
  const desde = document.getElementById('hi-desde').value;
  const hasta = document.getElementById('hi-hasta').value;

  hiVisibles = hiGuias.filter((g) => {
    if (tipo === 'proveedor' && !hiEsProveedor(g)) return false;
    if ((tipo === 'productos' || tipo === 'mangas') && g.tipo !== tipo) return false;
    const dia = hiDia(g.fechaRegistro);
    if (desde && dia && dia < desde) return false;
    if (hasta && dia && dia > hasta) return false;
    if (!q) return true;
    const texto = [g.id, g.documento, g.proveedor, g.cliente, g.origen, g.usuario, g.observacion]
      .concat(g.lineas.map((l) => [l.id, l.idMaterial, l.descripcion, l.cliente].join(' '))).join(' ');
    return hiNorm(texto).includes(q);
  });

  document.getElementById('hi-metric-guias').textContent = hiVisibles.length;
  document.getElementById('hi-metric-prov').textContent = new Set(hiVisibles.map((g) => hiNorm(g.proveedor)).filter(Boolean)).size;
  document.getElementById('hi-metric-und').textContent = hiNum(hiVisibles.filter((g) => g.tipo === 'productos').reduce((s, g) => s + Number(g.total || 0), 0), 0);
  document.getElementById('hi-metric-kg').textContent = hiNum(hiVisibles.filter((g) => g.tipo === 'mangas').reduce((s, g) => s + Number(g.total || 0), 0));

  if (!hiVisibles.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="hi-vacio">${hiGuias.length ? 'No hay guías con estos filtros.' : 'Todavía no hay guías ingresadas.'}</td></tr>`;
    return;
  }
  tbody.innerHTML = hiVisibles.map((g, i) => {
    const esMangas = g.tipo === 'mangas';
    const resumen = esMangas
      ? [...new Set(g.lineas.map((l) => l.descripcion || l.idMaterial))].join(', ')
      : g.lineas.slice(0, 3).map((l) => l.descripcion || l.id).join(', ') + (g.lineas.length > 3 ? ` y ${g.lineas.length - 3} más` : '');
    return `<tr class="hi-fila" data-i="${i}" title="Ver el detalle de la guía">
      <td>${hiFecha(g.fechaRegistro)}</td>
      <td><b>${hiEsc(g.documento || '—')}</b>${hiEsProveedor(g) ? '' : `<div class="hi-sub">${hiEsc(g.origen)}</div>`}</td>
      <td>${hiEsc(g.proveedor || '—')}</td>
      <td><span class="badge ${esMangas ? 'badge-warn' : 'badge-ok'}">${esMangas ? 'Mangas' : 'Productos'}</span> <span class="hi-sub">${hiEsc(resumen)}</span></td>
      <td class="hi-num">${g.lineas.length}</td>
      <td class="hi-num"><b>${hiNum(g.total, esMangas ? 2 : 0)}</b> ${esMangas ? 'kg' : 'und'}</td>
      <td>${hiEsc(g.usuario || '—')}</td>
    </tr>`;
  }).join('');
  hiEtiquetar(tbody.closest('table'));
}

// En celular las tablas se ven como tarjetas: cada celda muestra el nombre de su columna (data-label)
function hiEtiquetar(tabla) {
  if (!tabla) return;
  const nombres = [...tabla.querySelectorAll('thead th')].map((th) => th.textContent.trim());
  tabla.querySelectorAll('tbody tr').forEach((tr) => {
    if (tr.classList.contains('hi-total')) return;
    [...tr.children].forEach((td, i) => { if (nombres[i]) td.setAttribute('data-label', nombres[i]); });
  });
}

function htmlDetalleGuia(g) {
  const esMangas = g.tipo === 'mangas';
  const dato = (label, valor) => valor ? `<div class="hi-dato"><span>${label}</span><b>${hiEsc(valor)}</b></div>` : '';
  const filas = g.lineas.map((l, i) => esMangas
    ? `<tr><td>${i + 1}</td><td>${hiEsc(l.id)}</td><td>${hiEsc(l.descripcion || l.idMaterial)} <span class="hi-sub">${hiEsc(l.idMaterial)}</span></td>
        <td class="hi-num"><b>${hiNum(l.cantidad)}</b></td><td class="hi-num">${hiNum(l.pesoActual)}</td><td>${hiEsc(l.estado)}</td><td>${hiEsc(l.ubicacion || '—')}</td></tr>`
    : `<tr><td>${i + 1}</td><td>${hiEsc(l.id)}</td><td>${hiEsc(l.descripcion || '—')}</td><td>${hiEsc(l.cliente || '—')}</td>
        <td class="hi-num"><b>${hiNum(l.cantidad, 0)}</b></td><td>${hiEsc(l.ubicacion || '—')}</td></tr>`).join('');
  const cabeza = esMangas
    ? '<tr><th>#</th><th>Manga</th><th>Material</th><th class="hi-num">Peso al ingresar (kg)</th><th class="hi-num">Peso hoy (kg)</th><th>Estado</th><th>Zona</th></tr>'
    : '<tr><th>#</th><th>Código</th><th>Producto</th><th>Cliente</th><th class="hi-num">Cantidad</th><th>Ubicación</th></tr>';
  const pie = `<tr class="hi-total"><td colspan="${esMangas ? 3 : 4}">TOTAL (${g.lineas.length} ${esMangas ? 'mangas' : 'ítems'})</td>
    <td class="hi-num">${hiNum(g.total, esMangas ? 2 : 0)} ${esMangas ? 'kg' : 'und'}</td><td colspan="${esMangas ? 3 : 1}"></td></tr>`;
  return `<div class="hi-datos">
      ${dato('Origen', g.origen)}
      ${dato('N.º de guía / documento', g.documento)}
      ${dato('Proveedor', g.proveedor)}
      ${dato('Fecha de la guía', hiFecha(g.fechaDocumento))}
      ${dato('Ingresado el', hiFecha(g.fechaRegistro, true))}
      ${dato('Registró', g.usuario)}
      ${dato('Cliente(s)', g.cliente)}
      ${dato(esMangas ? 'Mangas' : 'N.º de ingreso', g.id)}
    </div>
    ${g.observacion ? `<div class="hi-obs">📝 ${hiEsc(g.observacion)}</div>` : ''}
    <div class="table-scroll"><table class="data-grid hi-detalle"><thead>${cabeza}</thead><tbody>${filas}${pie}</tbody></table></div>`;
}

function abrirGuiaIngresada(g) {
  if (!g) return;
  document.getElementById('hi-panel-titulo').textContent =
    `${g.tipo === 'mangas' ? 'Mangas' : 'Productos'} · Guía ${g.documento || '—'}${g.proveedor ? ' · ' + g.proveedor : ''}`;
  document.getElementById('hi-panel-cuerpo').innerHTML = htmlDetalleGuia(g) +
    `<div class="hi-acciones"><button class="btn-classic btn-primary" id="hi-imprimir">🖨 Imprimir para cotejar</button></div>`;
  hiEtiquetar(document.querySelector('#hi-panel-cuerpo table'));
  document.getElementById('hi-imprimir').addEventListener('click', () => imprimirGuiaIngresada(g));
  document.getElementById('hi-panel').classList.add('show');
  document.getElementById('hi-backdrop').classList.add('show');
  document.body.classList.add('modal-abierto');
}

function cerrarGuiaIngresada() {
  const p = document.getElementById('hi-panel');
  if (p) p.classList.remove('show');
  const f = document.getElementById('hi-backdrop');
  if (f) f.classList.remove('show');
  document.body.classList.remove('modal-abierto');
}

function imprimirGuiaIngresada(g) {
  const w = window.open('', '_blank');
  if (!w) { alert('El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes para esta página.'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Guía ${hiEsc(g.documento)} · ${hiEsc(g.proveedor)}</title>
    <style>
      body{ font-family: Arial, sans-serif; font-size:12px; color:#111; margin:24px; }
      h1{ font-size:17px; margin:0 0 12px; }
      .hi-datos{ display:grid; grid-template-columns:repeat(3, 1fr); gap:6px 18px; margin-bottom:12px; }
      .hi-dato span{ display:block; font-size:10px; color:#666; text-transform:uppercase; }
      .hi-obs{ margin-bottom:10px; }
      table{ width:100%; border-collapse:collapse; }
      th, td{ border:1px solid #999; padding:5px 6px; text-align:left; }
      th{ background:#eee; } .hi-num{ text-align:right; } .hi-sub{ color:#666; font-size:10px; }
      .hi-total td{ font-weight:bold; background:#f4f4f4; }
      .cotejo{ margin-top:28px; display:flex; gap:40px; } .cotejo div{ flex:1; border-top:1px solid #333; padding-top:4px; text-align:center; }
    </style></head><body>
    <h1>Ingreso de ${g.tipo === 'mangas' ? 'mangas' : 'productos'} — Guía ${hiEsc(g.documento || '—')}</h1>
    ${htmlDetalleGuia(g)}
    <div class="cotejo"><div>Revisado por</div><div>Fecha de cotejo</div></div>
    </body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
