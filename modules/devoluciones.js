// Devoluciones de clientes: cobranzas las registra en la guía; aquí el almacén decide
// si la mercadería vuelve al stock o se descarta.
let devolucionesData = [];
const dvEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dvNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

window.initDevolucionesModule = function () {
  document.getElementById('dv-buscar').addEventListener('input', pintarDevoluciones);
  document.getElementById('dv-filtro').addEventListener('change', pintarDevoluciones);
  document.getElementById('dv-lista').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dv]');
    if (b) decidirDevolucionUI(b.dataset.id, b.dataset.dv, b);
  });
  cargarDevoluciones();
};

function cargarDevoluciones() {
  return fetch(`${API_URL}?action=devoluciones&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((d) => {
      if (!Array.isArray(d)) throw new Error(d && d.error ? d.error : 'Respuesta inesperada del servidor');
      devolucionesData = d;
      pintarDevoluciones();
      if (typeof pintarAvisoDevoluciones === 'function') pintarAvisoDevoluciones(d);
    })
    .catch((err) => {
      const l = document.getElementById('dv-lista');
      if (l) l.innerHTML = `<div class="op-vacio">Error: ${dvEsc(err.message)}</div>`;
    });
}

function pintarDevoluciones() {
  const cont = document.getElementById('dv-lista');
  if (!cont) return;
  const q = dvNorm(document.getElementById('dv-buscar').value.trim());
  const filtro = document.getElementById('dv-filtro').value;
  const hace30 = Date.now() - 30 * 86400000;
  const reciente = (d) => new Date(d.fechaDecision || d.fecha).getTime() >= hace30;
  document.getElementById('dv-metric-pend').textContent = devolucionesData.filter((d) => d.estado === 'POR DECIDIR').length;
  document.getElementById('dv-metric-stock').textContent = devolucionesData.filter((d) => d.estado === 'VUELVE AL STOCK' && reciente(d)).length;
  document.getElementById('dv-metric-desc').textContent = devolucionesData.filter((d) => d.estado === 'DESCARTADA' && reciente(d)).length;

  const lista = devolucionesData.filter((d) => (!filtro || d.estado === filtro || (filtro === 'POR DECIDIR' && d.estado === 'PROCESANDO')) &&
    (!q || dvNorm([d.id, d.cliente, d.idArticulo, d.descripcion, d.guia, d.orden, d.motivo].join(' ')).includes(q)));
  if (!lista.length) {
    cont.innerHTML = `<div class="op-vacio">${filtro === 'POR DECIDIR' ? '✔ No hay devoluciones por decidir.' : 'No hay devoluciones en esta vista.'}</div>`;
    return;
  }
  const fmt = (iso) => { const x = new Date(iso); return isNaN(x) ? '' : x.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
  cont.innerHTML = lista.map((d) => {
    const pendiente = d.estado === 'POR DECIDIR';
    const badge = { 'POR DECIDIR': 'badge-danger', 'PROCESANDO': 'badge-warn', 'VUELVE AL STOCK': 'badge-ok', 'DESCARTADA': 'badge-neutral' }[d.estado] || 'badge-neutral';
    return `<div class="dv-item${pendiente ? ' pendiente' : ''}">
      <div class="dv-head">
        <div>
          <div class="dv-titulo"><b>${Number(d.cantidad).toLocaleString('es-PE')}</b> × ${dvEsc(d.descripcion || d.idArticulo)} ${d.idArticulo ? `<span class="field-help">(${dvEsc(d.idArticulo)})</span>` : ''}</div>
          <div class="dv-sub">Cliente <b>${dvEsc(d.cliente)}</b> · ${dvEsc(d.orden)}${d.guia ? ' · Guía ' + dvEsc(d.guia) : ''} · ${fmt(d.fecha)}${d.registradoPor ? ' · registró ' + dvEsc(d.registradoPor) : ''}</div>
          <div class="dv-sub">Motivo: <b>${dvEsc(d.motivo || '—')}</b> · ${d.reponer ? '🔁 Se repone al cliente' : 'No se repone'}</div>
          ${!pendiente && d.estado !== 'PROCESANDO' ? `<div class="dv-sub">Decidió ${dvEsc(d.decididoPor)} el ${fmt(d.fechaDecision)}${d.notaDecision ? ' · ' + dvEsc(d.notaDecision) : ''}${d.idIngreso ? ' · ingreso ' + dvEsc(d.idIngreso) : ''}</div>` : ''}
        </div>
        <span class="badge ${badge}">${dvEsc(d.id)} · ${dvEsc(d.estado)}</span>
      </div>
      ${pendiente ? `<div class="dv-btns">
        <button class="btn-classic btn-ingreso" data-dv="stock" data-id="${dvEsc(d.id)}" ${d.idArticulo ? '' : 'disabled title="Sin ID de producto: no se puede ingresar al stock"'}>↩ Vuelve al stock</button>
        <button class="btn-classic btn-danger" data-dv="descartar" data-id="${dvEsc(d.id)}">🗑 Descartar</button>
      </div>` : ''}
    </div>`;
  }).join('');
}

function decidirDevolucionUI(id, decision, btn) {
  const d = devolucionesData.find((x) => x.id === id);
  if (!d) return;
  let nota = '';
  if (decision === 'stock') {
    nota = prompt(`¿Ingresar al stock ${Number(d.cantidad).toLocaleString('es-PE')} × ${d.descripcion}?\nEntra en "Palets en piso" como Devolución de cliente.\n\nNota (opcional):`, '');
    if (nota === null) return;
  } else {
    nota = prompt(`¿Descartar ${Number(d.cantidad).toLocaleString('es-PE')} × ${d.descripcion}? No entra al stock.\n\n¿Por qué se descarta?`, '');
    if (nota === null) return;
    if (!nota.trim()) { alert('Escribe por qué se descarta.'); return; }
  }
  const usuario = localStorage.getItem('tk_usuario') || 'almacenero';
  btn.disabled = true;
  btn.parentElement.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'decidir_devolucion', id, decision, nota, usuario }) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) { alert('No se pudo:\n' + (res.error || 'error desconocido')); return; }
      if (typeof setStatus === 'function') setStatus(decision === 'stock' ? `Devolución ${id} ingresada al stock (${res.idIngreso})` : `Devolución ${id} descartada`);
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => cargarDevoluciones());
}
