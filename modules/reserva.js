// Reserva de bovinas: stock vs. consumo real de las selladoras, cuándo pedir, solicitudes de pedido
// (el dueño las aprueba con su PIN) y qué bovina hace cada bolsa de cada cliente.
let reservaData = null;      // { materiales, articulos, reglas, pinConfigurado }
let reservaSolicitudes = [];
let rvVista = 'bovinas';
let rvAbiertos = {};         // tarjetas con la lista de clientes desplegada
const rvEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rvNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const rvKg = (n) => Number(n || 0).toLocaleString('es-PE', { maximumFractionDigits: 1 });
const rvFecha = (iso) => { const x = new Date(iso); return iso && !isNaN(x) ? x.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''; };
const RV_ESTADOS = {
  PEDIR: { badge: 'badge-danger', txt: 'PEDIR YA', borde: '#d64545' },
  PRONTO: { badge: 'badge-warn', txt: 'PEDIR PRONTO', borde: '#e0a100' },
  OK: { badge: 'badge-ok', txt: 'OK', borde: '#2f9e5b' },
  'SIN USO': { badge: 'badge-neutral', txt: 'SIN USO (30 días)', borde: '#9aa4b2' }
};

window.initReservaModule = function () {
  document.querySelectorAll('[data-rv-tab]').forEach((b) => b.addEventListener('click', () => rvCambiarVista(b.dataset.rvTab)));
  document.getElementById('rv-buscar').addEventListener('input', pintarReserva);
  document.getElementById('rv-filtro').addEventListener('change', pintarReserva);
  document.getElementById('rv-sol-filtro').addEventListener('change', pintarSolicitudesMp);
  document.getElementById('rv-cliente').addEventListener('change', pintarPorCliente);
  document.getElementById('rv-cli-buscar').addEventListener('input', pintarPorCliente);
  document.getElementById('rv-archivo').addEventListener('change', rvCargarArchivo);
  document.getElementById('rv-lista').addEventListener('click', rvClickLista);
  document.getElementById('rv-lista').addEventListener('change', (e) => {
    const inp = e.target.closest('.rv-dias');
    if (inp) rvGuardarDias(inp.dataset.id, inp.value, inp);
  });
  document.getElementById('rv-sol-lista').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sol]');
    if (b) rvDecidir(b.dataset.id, b.dataset.sol, b);
  });
  document.getElementById('rv-cli-lista').addEventListener('click', (e) => {
    const b = e.target.closest('[data-asignar]');
    if (b) rvGuardarBobinaArticulo(b.dataset.asignar, b);
  });
  document.getElementById('rv-f-cancelar').addEventListener('click', () => { document.getElementById('rv-modal').style.display = 'none'; });
  document.getElementById('rv-f-enviar').addEventListener('click', rvEnviarSolicitud);
  document.getElementById('rv-f-kg').addEventListener('input', () => {
    const m = rvMaterial(document.getElementById('rv-modal').dataset.id);
    if (m) document.getElementById('rv-f-bov').value = Math.ceil((Number(document.getElementById('rv-f-kg').value) || 0) / (m.kgPorBovina || 65)) || '';
  });
  rvCambiarVista(rvVista);
  cargarReserva();
};

function cargarReserva() {
  return fetch(`${API_URL}?action=reserva_mp&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((d) => {
      if (!d || !Array.isArray(d.materiales)) throw new Error(d && d.error ? d.error : 'Respuesta inesperada del servidor');
      reservaData = d;
      return fetch(`${API_URL}?action=solicitudes_mp&_=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json());
    })
    .then((sols) => {
      reservaSolicitudes = Array.isArray(sols) ? sols : [];
      rvLlenarClientes();
      rvPintarTodo();
    })
    .catch((err) => {
      ['rv-lista', 'rv-sol-lista', 'rv-cli-lista'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<div class="op-vacio">Error: ${rvEsc(err.message)}</div>`;
      });
    });
}

function rvPintarTodo() {
  if (!reservaData) return;
  const mats = reservaData.materiales;
  document.getElementById('rv-m-pedir').textContent = mats.filter((m) => m.estado === 'PEDIR').length;
  document.getElementById('rv-m-pronto').textContent = mats.filter((m) => m.estado === 'PRONTO').length;
  const pend = reservaSolicitudes.filter((s) => s.estado === 'Pendiente').length;
  document.getElementById('rv-m-pend').textContent = pend;
  document.getElementById('rv-m-camino').textContent = reservaSolicitudes.filter((s) => s.estado === 'Aprobada').length;
  document.getElementById('rv-n-sol').textContent = pend;
  const r = reservaData.reglas || {};
  document.getElementById('rv-reglas').innerHTML = `<b>Cómo se calcula:</b> consumo = lo que gastaron las selladoras en los últimos ${r.diasConsumo} días. ` +
    `<b>Reserva mínima</b> = consumo por día × (días que demora el proveedor + ${r.colchon} de colchón). ` +
    `<b>PEDIR YA</b> si el stock está por debajo de la reserva; <b>PRONTO</b> si le faltan menos de ${r.colchon} días para llegar ahí. ` +
    `Lo sugerido alcanza para la reserva + ${r.diasPedido} días más. Escribe en cada bovina cuántos días demora su proveedor (si está vacío se usan ${r.diasProveedor}).`;
  pintarReserva();
  pintarSolicitudesMp();
  pintarPorCliente();
  if (typeof pintarAvisoDevoluciones === 'function') pintarAvisoDevoluciones(); // también pinta el contador del menú
}

function rvCambiarVista(v) {
  rvVista = v;
  document.querySelectorAll('[data-rv-tab]').forEach((b) => b.classList.toggle('active', b.dataset.rvTab === v));
  ['bovinas', 'solicitudes', 'clientes'].forEach((x) => { document.getElementById('rv-vista-' + x).style.display = x === v ? '' : 'none'; });
}

function rvMaterial(id) { return reservaData && reservaData.materiales.find((m) => m.id === id); }

// Bolsas (de qué clientes) que se hacen con esta bovina
function rvBolsasDe(idMat) {
  return (reservaData.articulos || []).filter((a) => a.bobina === idMat || a.bobinaAlt === idMat)
    .map((a) => ({ ...a, esAlternativa: a.bobina !== idMat }));
}

function rvMedida(a) {
  const v = (x) => (typeof x === 'number' ? x : (/^\d{4}-\d\d-\d\d/.test(String(x || '')) ? '?' : (x || '?')));
  return `${v(a.ancho)} x ${v(a.largo)} x ${v(a.espesor)}${a.fuelle ? ' ' + a.fuelle : ''}`;
}

function pintarReserva() {
  const cont = document.getElementById('rv-lista');
  if (!cont || !reservaData) return;
  const q = rvNorm(document.getElementById('rv-buscar').value.trim());
  const filtro = document.getElementById('rv-filtro').value;
  const orden = { PEDIR: 0, PRONTO: 1, OK: 2, 'SIN USO': 3 };
  const lista = reservaData.materiales.filter((m) => {
    if (filtro === 'pedir' && m.estado !== 'PEDIR' && m.estado !== 'PRONTO') return false;
    if (filtro === 'uso' && m.estado === 'SIN USO') return false;
    if (!q) return true;
    const clientes = rvBolsasDe(m.id).map((a) => a.cliente + ' ' + a.descripcion).join(' ');
    return q.split(/\s+/).every((w) => rvNorm(`${m.id} ${m.descripcion} ${m.proveedor} ${clientes}`).includes(w));
  }).sort((a, b) => (orden[a.estado] - orden[b.estado]) || ((a.alcanzaDias == null ? 1e9 : a.alcanzaDias) - (b.alcanzaDias == null ? 1e9 : b.alcanzaDias)) || b.consumo30 - a.consumo30);

  if (!lista.length) {
    cont.innerHTML = `<div class="op-vacio">${filtro === 'pedir' ? '✔ Ninguna bovina necesita pedido por ahora.' : 'Nada coincide con la búsqueda.'}</div>`;
    return;
  }
  cont.innerHTML = lista.map((m) => {
    const e = RV_ESTADOS[m.estado] || RV_ESTADOS['SIN USO'];
    const bolsas = rvBolsasDe(m.id);
    const clientes = [...new Set(bolsas.map((a) => a.cliente))];
    const pendientes = bolsas.flatMap((a) => a.pendiente.map((p) => ({ ...p, bolsa: a.descripcion })));
    const enCurso = (m.solicitudes || []).map((s) => `<div class="rv-encurso">📦 ${rvEsc(s.id)} · ${s.estado === 'Pendiente' ? 'esperando aprobación' : 'aprobado, en camino'} · ${rvKg(s.kg)} kg${s.fechaEntrega ? ' · llega ' + rvFecha(s.fechaEntrega) : ''}</div>`).join('');
    const abierto = !!rvAbiertos[m.id];
    const porCliente = {};
    bolsas.forEach((a) => { (porCliente[a.cliente || 'Sin cliente'] = porCliente[a.cliente || 'Sin cliente'] || []).push(a); });
    return `<div class="dv-item" style="border-left-color:${e.borde};">
      <div class="dv-head">
        <div>
          <div class="dv-titulo"><b>${rvEsc(m.descripcion)}</b> <span class="field-help">(${rvEsc(m.id)})</span></div>
          <div class="dv-sub">Stock <b>${rvKg(m.stock)} kg</b> (${m.nBovinas} bovinas) · Gastó <b>${rvKg(m.consumo30)} kg</b> en 30 días (${m.corridas30} corridas) = ${rvKg(m.consumoDia)} kg/día</div>
          <div class="dv-sub">${m.alcanzaDias == null ? 'Sin consumo en 30 días' : `Alcanza para <b>${rvKg(m.alcanzaDias)} días</b>`} · Reserva mínima ${rvKg(m.reserva)} kg${m.proveedor ? ' · Proveedor habitual <b>' + rvEsc(m.proveedor) + '</b>' : ''}</div>
          <div class="dv-sub">Demora del proveedor: <input type="number" min="0" max="180" class="input-classic rv-dias" data-id="${rvEsc(m.id)}" value="${m.diasProveedor || ''}" placeholder="${reservaData.reglas.diasProveedor}" /> días</div>
          ${m.kgPedir > 0 ? `<div class="dv-sub rv-sugerido">Sugerido pedir: <b>${rvKg(m.kgPedir)} kg</b> (≈ ${m.bovinasPedir} bovinas de ${rvKg(m.kgPorBovina)} kg)</div>` : ''}
          ${enCurso}
        </div>
        <span class="badge ${e.badge}">${e.txt}</span>
      </div>
      <div class="dv-btns">
        ${m.estado !== 'SIN USO' || m.stock === 0 ? `<button class="btn-classic btn-ingreso" data-rv="solicitar" data-id="${rvEsc(m.id)}">🛒 Solicitar pedido</button>` : ''}
        <button class="btn-classic" data-rv="clientes" data-id="${rvEsc(m.id)}" ${bolsas.length ? '' : 'disabled'}>${bolsas.length ? `👥 ${bolsas.length} bolsa(s) de ${clientes.length} cliente(s)${pendientes.length ? ' · ' + pendientes.length + ' por despachar' : ''} ${abierto ? '▴' : '▾'}` : 'Sin bolsas asignadas'}</button>
      </div>
      ${abierto ? `<div class="rv-clientes">${Object.keys(porCliente).sort().map((c) => `
        <div class="rv-cli"><b>${rvEsc(c)}</b>${porCliente[c].map((a) => `
          <div class="rv-bolsa">${rvEsc(a.descripcion)} <span class="field-help">${rvEsc(rvMedida(a))} · ${rvEsc(a.id)}</span>${a.esAlternativa ? ' <span class="badge badge-neutral">alternativa</span>' : ''}
          ${a.pendiente.map((p) => `<div class="rv-pend">🚚 Falta despachar ${Number(p.falta).toLocaleString('es-PE')} · ${rvEsc(p.orden)}</div>`).join('')}</div>`).join('')}
        </div>`).join('')}</div>` : ''}
    </div>`;
  }).join('');
}

function rvClickLista(e) {
  const b = e.target.closest('[data-rv]');
  if (!b) return;
  if (b.dataset.rv === 'clientes') { rvAbiertos[b.dataset.id] = !rvAbiertos[b.dataset.id]; pintarReserva(); return; }
  if (b.dataset.rv === 'solicitar') rvAbrirSolicitud(b.dataset.id);
}

function rvGuardarDias(id, valor, inp) {
  const dias = Math.round(Number(valor) || 0);
  inp.disabled = true;
  fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'guardar_dias_proveedor', id_material: id, dias }) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) throw new Error(res.error || 'No se guardó');
      setStatus(`Guardado: el proveedor de ${id} demora ${dias || reservaData.reglas.diasProveedor} días`);
      return cargarReserva();
    })
    .catch((err) => { alert('No se guardó: ' + err.message); inp.disabled = false; });
}

function rvAbrirSolicitud(id) {
  const m = rvMaterial(id);
  if (!m) return;
  const enCurso = (m.solicitudes || [])[0];
  if (enCurso && !confirm(`Ya hay una solicitud de esta bovina (${enCurso.id}, ${enCurso.estado}, ${rvKg(enCurso.kg)} kg).\n¿Hacer otra de todas formas?`)) return;
  const modal = document.getElementById('rv-modal');
  modal.dataset.id = id;
  document.getElementById('rv-f-bovina').innerHTML = `<b>${rvEsc(m.descripcion)}</b> (${rvEsc(m.id)}) · stock ${rvKg(m.stock)} kg · alcanza ${m.alcanzaDias == null ? '—' : rvKg(m.alcanzaDias) + ' días'}`;
  const kgSug = Math.ceil(m.kgPedir || m.consumoDia * (reservaData.reglas.diasPedido + m.diasProveedorUsados) || 0);
  document.getElementById('rv-f-kg').value = kgSug || '';
  document.getElementById('rv-f-bov').value = kgSug ? Math.ceil(kgSug / (m.kgPorBovina || 65)) : '';
  document.getElementById('rv-f-prov').value = m.proveedor || '';
  const llega = new Date(Date.now() + m.diasProveedorUsados * 86400000);
  document.getElementById('rv-f-fecha').value = `${llega.getFullYear()}-${String(llega.getMonth() + 1).padStart(2, '0')}-${String(llega.getDate()).padStart(2, '0')}`;
  document.getElementById('rv-f-motivo').value = m.alcanzaDias == null ? 'Sin stock' : `Alcanza para ${rvKg(m.alcanzaDias)} días; el proveedor demora ${m.diasProveedorUsados}`;
  document.getElementById('rv-f-nombre').value = localStorage.getItem('rv_nombre') || '';
  modal.style.display = 'flex';
  document.getElementById('rv-f-kg').focus();
}

function rvEnviarSolicitud() {
  const modal = document.getElementById('rv-modal');
  const nombre = document.getElementById('rv-f-nombre').value.trim();
  const kgPedir = Number(document.getElementById('rv-f-kg').value) || 0;
  if (!(kgPedir > 0)) { alert('Escribe cuántos kg pedir.'); return; }
  if (!nombre) { alert('Escribe tu nombre.'); return; }
  localStorage.setItem('rv_nombre', nombre);
  const btn = document.getElementById('rv-f-enviar');
  btn.disabled = true; btn.textContent = 'Enviando…';
  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({
      action: 'solicitar_mp', id_material: modal.dataset.id, kg: kgPedir, bovinas: Number(document.getElementById('rv-f-bov').value) || 0,
      proveedor: document.getElementById('rv-f-prov').value, fecha_entrega: document.getElementById('rv-f-fecha').value,
      motivo: document.getElementById('rv-f-motivo').value, usuario: nombre
    })
  })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) throw new Error(res.error || 'No se envió');
      modal.style.display = 'none';
      setStatus(`Solicitud ${res.id} enviada: queda esperando aprobación`);
      return cargarReserva();
    })
    .catch((err) => alert('No se envió: ' + err.message))
    .finally(() => { btn.disabled = false; btn.textContent = 'Enviar para aprobación'; });
}

function pintarSolicitudesMp() {
  const cont = document.getElementById('rv-sol-lista');
  if (!cont || !reservaData) return;
  document.getElementById('rv-pin-aviso').innerHTML = reservaData.pinConfigurado ? '' :
    `<div class="help-banner" style="margin-bottom:10px;"><span>🔒</span><span>Para aprobar hace falta un PIN. El dueño lo configura una sola vez en Apps Script → Configuración del proyecto → Propiedades del script: <b>PIN_APROBACION</b>.</span></div>`;
  const filtro = document.getElementById('rv-sol-filtro').value;
  const lista = reservaSolicitudes.filter((s) => !filtro || s.estado === 'Pendiente' || s.estado === 'Aprobada');
  if (!lista.length) { cont.innerHTML = `<div class="op-vacio">${filtro ? '✔ No hay solicitudes pendientes ni pedidos en camino.' : 'Todavía no hay solicitudes.'}</div>`; return; }
  const badge = { Pendiente: 'badge-warn', Aprobada: 'badge-ok', Rechazada: 'badge-danger', Recibida: 'badge-neutral', Anulada: 'badge-neutral' };
  cont.innerHTML = lista.map((s) => {
    const m = rvMaterial(s.idMaterial);
    const ingreso = m && m.ultimoIngreso && s.estado === 'Aprobada' && new Date(m.ultimoIngreso) > new Date(s.fechaDecision || s.fecha)
      ? `<div class="dv-sub rv-sugerido">📥 Ya ingresaron bovinas de esta medida el ${rvFecha(m.ultimoIngreso)}. Si es este pedido, márcalo como recibido.</div>` : '';
    return `<div class="dv-item${s.estado === 'Pendiente' ? ' pendiente' : ''}">
      <div class="dv-head">
        <div>
          <div class="dv-titulo"><b>${rvKg(s.kg)} kg</b>${s.bovinas ? ` (≈ ${s.bovinas} bovinas)` : ''} de <b>${rvEsc(s.descripcion || s.idMaterial)}</b> <span class="field-help">(${rvEsc(s.idMaterial)})</span></div>
          <div class="dv-sub">Pidió <b>${rvEsc(s.solicitadoPor)}</b> el ${rvFecha(s.fecha)}${s.proveedor ? ' · Proveedor ' + rvEsc(s.proveedor) : ''}${s.fechaEntrega ? ' · Entrega ' + rvFecha(s.fechaEntrega) : ''}</div>
          ${s.motivo ? `<div class="dv-sub">Motivo: ${rvEsc(s.motivo)}</div>` : ''}
          ${m ? `<div class="dv-sub">Hoy: stock ${rvKg(m.stock)} kg · alcanza ${m.alcanzaDias == null ? '—' : rvKg(m.alcanzaDias) + ' días'}</div>` : ''}
          ${s.decididoPor ? `<div class="dv-sub">${s.estado === 'Rechazada' ? 'Rechazó' : 'Decidió'} ${rvEsc(s.decididoPor)} el ${rvFecha(s.fechaDecision)}${s.notaDecision ? ' · ' + rvEsc(s.notaDecision) : ''}</div>` : ''}
          ${s.fechaRecibida ? `<div class="dv-sub">Recibido el ${rvFecha(s.fechaRecibida)}</div>` : ''}
          ${ingreso}
        </div>
        <span class="badge ${badge[s.estado] || 'badge-neutral'}">${rvEsc(s.id)} · ${rvEsc(s.estado)}</span>
      </div>
      ${s.estado === 'Pendiente' ? `<div class="dv-btns">
        <button class="btn-classic btn-ingreso" data-sol="Aprobada" data-id="${rvEsc(s.id)}">✔ Aprobar</button>
        <button class="btn-classic btn-danger" data-sol="Rechazada" data-id="${rvEsc(s.id)}">✖ Rechazar</button>
        <button class="btn-classic" data-sol="Anulada" data-id="${rvEsc(s.id)}">Anular</button>
      </div>` : ''}
      ${s.estado === 'Aprobada' ? `<div class="dv-btns">
        <button class="btn-classic btn-ingreso" data-sol="Recibida" data-id="${rvEsc(s.id)}">📥 Ya llegó</button>
        <button class="btn-classic" data-sol="Anulada" data-id="${rvEsc(s.id)}">Anular</button>
      </div>` : ''}
    </div>`;
  }).join('');
}

function rvDecidir(id, estado, btn) {
  const s = reservaSolicitudes.find((x) => x.id === id);
  if (!s) return;
  const nombre = prompt('Tu nombre:', localStorage.getItem('rv_nombre') || '');
  if (nombre === null || !nombre.trim()) return;
  localStorage.setItem('rv_nombre', nombre.trim());
  let pin = '', nota = '';
  if (estado === 'Aprobada' || estado === 'Rechazada') {
    pin = prompt(`${estado === 'Aprobada' ? 'Aprobar' : 'Rechazar'} ${rvKg(s.kg)} kg de ${s.descripcion}.\n\nPIN de aprobación:`, '');
    if (pin === null) return;
  }
  if (estado === 'Rechazada') { nota = prompt('¿Por qué se rechaza?', ''); if (nota === null) return; }
  else if (estado === 'Aprobada') { nota = prompt('Nota (opcional, ej. "pedir a otro proveedor"):', '') || ''; }
  else if (estado === 'Recibida') { nota = prompt('Nota (opcional, ej. "llegaron 15 bovinas"):', '') || ''; }
  else if (!confirm(`¿Anular la solicitud ${id}?`)) return;
  btn.disabled = true;
  fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'decidir_solicitud_mp', id, estado, usuario: nombre.trim(), pin, nota }) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) throw new Error(res.error || 'No se guardó');
      setStatus(`Solicitud ${id}: ${estado}`);
      return cargarReserva();
    })
    .catch((err) => { alert('No se guardó: ' + err.message); btn.disabled = false; });
}

function rvLlenarClientes() {
  const sel = document.getElementById('rv-cliente');
  if (!sel || !reservaData) return;
  const actual = sel.value;
  const conteo = {};
  reservaData.articulos.forEach((a) => { if (a.cliente) conteo[a.cliente] = (conteo[a.cliente] || 0) + 1; });
  const clientes = Object.keys(conteo).sort((a, b) => conteo[b] - conteo[a] || a.localeCompare(b));
  sel.innerHTML = '<option value="">Todos los clientes</option>' + clientes.map((c) => `<option value="${rvEsc(c)}">${rvEsc(c)} (${conteo[c]})</option>`).join('');
  if (actual && conteo[actual]) sel.value = actual;
  else if (clientes.length) sel.value = clientes[0];
}

function pintarPorCliente() {
  const cont = document.getElementById('rv-cli-lista');
  if (!cont || !reservaData) return;
  const cli = document.getElementById('rv-cliente').value;
  const q = rvNorm(document.getElementById('rv-cli-buscar').value.trim());
  const lista = reservaData.articulos.filter((a) => (!cli || a.cliente === cli) &&
    (!q || q.split(/\s+/).every((w) => rvNorm(`${a.descripcion} ${a.id} ${rvMedida(a)} ${a.color} ${a.litraje}`).replace(/\s/g, '').includes(w.replace(/x/gi, 'X')) || rvNorm(`${a.descripcion} ${a.id} ${rvMedida(a)}`).includes(w))))
    .sort((a, b) => String(a.descripcion).localeCompare(String(b.descripcion)));
  if (!lista.length) { cont.innerHTML = '<div class="op-vacio">No hay bolsas en esta vista.</div>'; return; }
  const opciones = reservaData.materiales.slice().sort((a, b) => a.descripcion.localeCompare(b.descripcion))
    .map((m) => `<option value="${rvEsc(m.id)}">${rvEsc(m.descripcion)} (${rvEsc(m.id)})</option>`).join('');
  const chip = (id) => {
    const m = rvMaterial(id);
    if (!m) return `<span class="badge badge-danger">${rvEsc(id)} no existe</span>`;
    const e = RV_ESTADOS[m.estado] || RV_ESTADOS['SIN USO'];
    return `<b>${rvEsc(m.descripcion)}</b> <span class="field-help">(${rvEsc(m.id)})</span> · ${rvKg(m.stock)} kg <span class="badge ${e.badge}">${e.txt}</span>`;
  };
  const sinBobina = lista.filter((a) => !a.bobina).length;
  cont.innerHTML = (sinBobina ? `<div class="help-banner"><span>⚠</span><span>${sinBobina} de ${lista.length} bolsas no tienen bovina asignada. Elige la bovina y toca Guardar.</span></div>` : '') +
    lista.map((a) => `<div class="dv-item" style="border-left-color:${a.bobina ? (RV_ESTADOS[(rvMaterial(a.bobina) || {}).estado] || RV_ESTADOS['SIN USO']).borde : '#d64545'};">
      <div class="dv-titulo"><b>${rvEsc(a.descripcion)}</b> <span class="field-help">${rvEsc(a.id)}${cli ? '' : ' · ' + rvEsc(a.cliente)}</span></div>
      <div class="dv-sub">Medida ${rvEsc(rvMedida(a))}${a.pesoMillar ? ' · ' + rvKg(a.pesoMillar) + ' kg por millar' : ''}</div>
      <div class="dv-sub">Bovina: ${a.bobina ? chip(a.bobina) : '<b style="color:var(--danger);">sin asignar</b>'}</div>
      ${a.bobinaAlt ? `<div class="dv-sub">Si no hay: ${chip(a.bobinaAlt)}</div>` : ''}
      ${a.pendiente.length ? `<div class="dv-sub">🚚 Falta despachar: ${a.pendiente.map((p) => Number(p.falta).toLocaleString('es-PE') + ' (' + rvEsc(p.orden) + ')').join(', ')}</div>` : ''}
      <details class="rv-editar"><summary>Cambiar bovina</summary>
        <div class="rv-form">
          <label>Bovina de producción<select class="input-classic" id="rv-b1-${rvEsc(a.id)}"><option value="">— sin asignar —</option>${opciones}</select></label>
          <label>Alternativa<select class="input-classic" id="rv-b2-${rvEsc(a.id)}"><option value="">— ninguna —</option>${opciones}</select></label>
        </div>
        <button class="btn-classic btn-ingreso" data-asignar="${rvEsc(a.id)}">Guardar</button>
      </details>
    </div>`).join('');
  lista.forEach((a) => {
    const s1 = document.getElementById('rv-b1-' + a.id), s2 = document.getElementById('rv-b2-' + a.id);
    if (s1) s1.value = a.bobina; if (s2) s2.value = a.bobinaAlt;
  });
}

function rvGuardarBobinaArticulo(id, btn) {
  const bobina = document.getElementById('rv-b1-' + id).value;
  const alternativa = document.getElementById('rv-b2-' + id).value;
  btn.disabled = true; btn.textContent = 'Guardando…';
  fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'guardar_bobinas_articulos', asignaciones: [{ id, bobina, alternativa }] }) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok || (res.errores && res.errores.length)) throw new Error(res.error || res.errores.join('\n'));
      setStatus(`Bovina de ${id} guardada`);
      return cargarReserva();
    })
    .catch((err) => { alert('No se guardó: ' + err.message); btn.disabled = false; btn.textContent = 'Guardar'; });
}

// Carga el archivo con la bovina de cada artículo (cruce del Excel de medidas por cliente)
function rvCargarArchivo(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  f.text().then((txt) => {
    let d;
    try { d = JSON.parse(txt); } catch (err) { throw new Error('El archivo no es válido'); }
    const lista = d && d.tipo === 'bobinas_articulos' && Array.isArray(d.asignaciones) ? d.asignaciones : null;
    if (!lista || !lista.length) throw new Error('Este archivo no trae bovinas por artículo');
    const ya = reservaData ? reservaData.articulos.filter((a) => a.bobina).length : 0;
    const reemplazar = ya ? confirm(`El archivo trae la bovina de ${lista.length} bolsas.\n${ya} bolsas ya tienen bovina en el sistema.\n\nAceptar = reemplazarlas con las del archivo.\nCancelar = solo llenar las que están vacías.`) : true;
    if (!ya && !confirm(`¿Cargar la bovina de ${lista.length} bolsas?`)) return null;
    setStatus('Cargando bovinas…');
    return fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'guardar_bobinas_articulos', asignaciones: lista, soloVacios: !reemplazar }) })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) throw new Error(res.error || 'No se guardó');
        alert(`Listo: ${res.cambiados} bolsas actualizadas.${res.errores && res.errores.length ? '\n\nNo se pudieron cargar ' + res.errores.length + ':\n' + res.errores.slice(0, 15).join('\n') : ''}`);
        return cargarReserva();
      });
  }).catch((err) => alert('No se cargó: ' + err.message));
}
