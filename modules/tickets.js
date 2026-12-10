// Tickets de Fabricación — corrida por pedido.
// Se crea el ticket con: bolsa (ID del catálogo, que ya trae el cliente), millares, material y sellador.
// Las mangas las elige el sellador al empezar. El servidor calcula con las últimas corridas cuántos kg por
// millar gasta esa bolsa y avisa si el stock libre del material no alcanza.
let ticketsData = [];
let tkArticulos = [];
let tkMateriales = [];
let tkBolsaActual = null;       // bolsa para la que se armó la lista de materiales
let tkCalculo = null;           // último cálculo del servidor
let tkCalcTimer = null;
let tkCalcSeq = 0;
let tkDetalle = null;           // ticket abierto en el panel de detalle

const TK_SELLADORES = ['HECTOR', 'MAURO', 'SAMIR', 'NELSON', 'ERIKA', 'GRACIELA', 'VALENTINO'];
const tkEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tkNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
const tkNum = (x) => {
  const s = String(x == null ? '' : x);
  const f = s.match(/^\d{4}-(\d{2})-(\d{2})T/); // espesores que el Sheet volvió fecha ("1.8" → 1 de agosto)
  if (f) return Number(Number(f[2]) + '.' + Number(f[1]));
  const n = Number(s.replace(',', '.'));
  return isNaN(n) ? 0 : n;
};
const tkKg = (x) => (Math.round((Number(x) || 0) * 100) / 100).toFixed(2);
const tkMil = (x) => (Math.round((Number(x) || 0) * 1000) / 1000).toLocaleString('es-PE', { maximumFractionDigits: 3 });
const tkHoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

window.initTicketsModule = function () {
  const opSel = (id, primero) => {
    document.getElementById(id).innerHTML = `<option value="">${primero}</option>` + TK_SELLADORES.map((s) => `<option value="${s}">${s}</option>`).join('');
  };
  opSel('tk-filter-operario', 'Todos los selladores');
  opSel('nt-operario', '— Elige —');
  document.getElementById('nt-usuario').value = localStorage.getItem('tk_usuario') || '';

  fetchTickets();

  document.getElementById('tk-search-input').addEventListener('keyup', renderTicketsFiltered);
  document.getElementById('tk-filter-estado').addEventListener('change', renderTicketsFiltered);
  document.getElementById('tk-filter-operario').addEventListener('change', renderTicketsFiltered);

  document.getElementById('btn-nuevo-ticket').addEventListener('click', abrirNuevoTicket);
  document.getElementById('new-ticket-close').addEventListener('click', () => document.getElementById('new-ticket-panel').classList.remove('show'));
  document.getElementById('new-ticket-confirm').addEventListener('click', () => crearTicketNuevo(false));

  document.getElementById('nt-cliente').addEventListener('change', tkPintarBolsas);
  // El ID se puede escribir a mano o elegir de la lista (filtra por cliente si se eligió)
  document.getElementById('nt-articulo').addEventListener('input', () => { if (tkArticuloSel() !== tkBolsaActual) tkElegirBolsa(); });
  document.getElementById('nt-articulo').addEventListener('change', () => { if (tkArticuloSel() !== tkBolsaActual) tkElegirBolsa(); else tkAyudaBolsa(); });
  document.getElementById('nt-material').addEventListener('change', () => tkPedirCalculo(true));
  document.getElementById('nt-millares').addEventListener('input', () => { tkAyudaMillares(); tkPedirCalculo(); });
  document.getElementById('nt-operario').addEventListener('change', () => tkPedirCalculo());

  document.getElementById('tickets-tbody').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-numero]');
    if (tr) abrirDetalle(tr.dataset.numero);
  });
  document.getElementById('tk-detalle-close').addEventListener('click', () => { document.getElementById('tk-detalle-panel').classList.remove('show'); tkDetalle = null; });
  document.getElementById('tk-detalle-body').addEventListener('click', manejarDetalleClick);
};

/* ---------------- Lista ---------------- */
function fetchTickets() {
  return fetch(`${API_URL}?action=tickets&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => {
      if (!Array.isArray(data)) throw new Error(data && data.error ? data.error : 'Respuesta inesperada del servidor');
      ticketsData = data;
      renderTicketsFiltered();
      if (tkDetalle) abrirDetalle(tkDetalle.numero, true);
    })
    .catch((err) => {
      const tb = document.getElementById('tickets-tbody');
      if (tb) tb.innerHTML = `<tr><td colspan="7">Error: ${tkEsc(err.message)}</td></tr>`;
    });
}

function tkAbierto(t) { return t.estado === 'PENDIENTE' || t.estado === 'EN PROCESO'; }
function tkAtrasado(t) { return tkAbierto(t) && t.fechaLimite && t.fechaLimite < tkHoy(); }

function tkUrgencia(t) {
  if (!t.fechaLimite) return '<span class="field-help">sin fecha</span>';
  const [y, m, d] = t.fechaLimite.split('-');
  const txt = `${d}/${m}/${y}`;
  if (!tkAbierto(t)) return txt;
  const dias = Math.round((new Date(t.fechaLimite + 'T00:00:00') - new Date(tkHoy() + 'T00:00:00')) / 86400000);
  if (dias < 0) return `${txt} <span class="badge badge-danger">Vencido ${-dias}d</span>`;
  if (dias === 0) return `${txt} <span class="badge badge-danger">Hoy</span>`;
  if (dias === 1) return `${txt} <span class="badge badge-warn">Mañana</span>`;
  return `${txt} <span class="badge badge-ok">${dias} días</span>`;
}

function tkBadgeEstado(t) {
  const cls = { 'PENDIENTE': 'badge-neutral', 'EN PROCESO': 'badge-preparacion', 'COMPLETADO': 'badge-ok', 'CANCELADO': 'badge-danger' }[t.estado] || 'badge-neutral';
  return `<span class="badge ${cls}">${tkEsc(t.estado)}</span>` + (t.enCurso ? ' <span class="badge badge-warn">en máquina</span>' : '');
}

function tkBarra(t) {
  const pct = t.millaresPedidos > 0 ? Math.min(100, (t.millaresProducidos / t.millaresPedidos) * 100) : 0;
  return `<div class="tk-avance"><div class="tk-avance-txt"><b>${tkMil(t.millaresProducidos)}</b> de ${tkMil(t.millaresPedidos)}${tkAbierto(t) && t.faltan > 0 ? ` · faltan ${tkMil(t.faltan)}` : ''}</div>
    <div class="tk-barra"><div style="width:${pct.toFixed(0)}%"></div></div></div>`;
}

function renderTicketsFiltered() {
  const tb = document.getElementById('tickets-tbody');
  if (!tb) return;
  const term = tkNorm(document.getElementById('tk-search-input').value);
  const est = document.getElementById('tk-filter-estado').value;
  const op = document.getElementById('tk-filter-operario').value;
  const lista = ticketsData.filter((t) => {
    const txt = tkNorm([t.numero, t.idArticulo, t.descripcion, t.cliente, t.idMaterial, t.orden, ...(t.mangas || []).map((m) => m.id)].join(' '));
    return (!term || txt.includes(term)) &&
      (est === '' || (est === 'ABIERTOS' ? tkAbierto(t) : t.estado === est)) &&
      (!op || String(t.operario).toUpperCase() === op);
  });
  tb.innerHTML = lista.length ? lista.map((t) => `
    <tr class="selectable${tkDetalle && tkDetalle.numero === t.numero ? ' row-selected' : ''}" data-numero="${tkEsc(t.numero)}">
      <td data-label="N° Ticket"><b>${tkEsc(t.numero)}</b>${t.orden ? `<div class="field-help">${tkEsc(t.orden)}</div>` : ''}</td>
      <td data-label="Bolsa"><b>${tkEsc(t.idArticulo)}</b> ${tkEsc(t.descripcion)}<div class="field-help">${tkEsc(t.cliente)}</div></td>
      <td data-label="Mangas">${tkEsc(t.idMaterial)} · ${(t.mangas || []).length} manga(s)<div class="field-help">${(t.mangas || []).filter((m) => m.kg > 0).length} con peso</div></td>
      <td data-label="Sellador">${tkEsc(t.operario)}</td>
      <td data-label="Avance">${tkBarra(t)}</td>
      <td data-label="Fecha límite">${tkUrgencia(t)}</td>
      <td data-label="Estado">${tkBadgeEstado(t)}</td>
    </tr>`).join('') : '<tr><td colspan="7">No hay tickets en esta vista.</td></tr>';

  const hace7 = Date.now() - 7 * 86400000;
  document.getElementById('tk-metric-abiertos').textContent = ticketsData.filter(tkAbierto).length;
  document.getElementById('tk-metric-proceso').textContent = ticketsData.filter((t) => t.estado === 'EN PROCESO').length;
  document.getElementById('tk-metric-atrasados').textContent = ticketsData.filter(tkAtrasado).length;
  document.getElementById('tk-metric-completados').textContent = ticketsData.filter((t) => t.estado === 'COMPLETADO' && new Date(t.fechaCierre).getTime() >= hace7).length;
}

/* ---------------- Nuevo ticket ---------------- */
function abrirNuevoTicket() {
  document.getElementById('tk-detalle-panel').classList.remove('show');
  tkDetalle = null;
  document.getElementById('new-ticket-panel').classList.add('show');
  const carga = [];
  if (!tkArticulos.length) carga.push(fetch(`${API_URL}?action=articulos&_=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json())
    .then((d) => { tkArticulos = (Array.isArray(d) ? d : []).filter((a) => a.ID !== '' && a.ID != null && tkNorm(a.ESTADO) !== 'INACTIVO'); }));
  if (!tkMateriales.length) carga.push(fetch(`${API_URL}?action=materia_prima_stock&_=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json())
    .then((d) => { tkMateriales = Array.isArray(d) ? d : []; }));
  Promise.all(carga).then(tkPintarClientes).catch((err) => alert('Error al cargar el catálogo: ' + err.message));
}

function tkPintarClientes() {
  const sel = document.getElementById('nt-cliente');
  const previo = sel.value;
  const clientes = [...new Set(tkArticulos.map((a) => String(a.CLIENTE || '').trim() || 'SIN CLIENTE'))].sort((a, b) => a.localeCompare(b, 'es'));
  sel.innerHTML = '<option value="">— Elige el cliente —</option>' + clientes.map((c) => `<option value="${tkEsc(c)}">${tkEsc(c)}</option>`).join('');
  if (previo && clientes.includes(previo)) sel.value = previo;
  tkPintarBolsas();
}

function tkMedida(a) {
  const v = (x) => tkNum(x) > 0;
  return [a.ANCHO, a.LARGO].filter(v).map(tkNum).join('×') + (v(a.ESPESOR) ? ' · ' + tkNum(a.ESPESOR) : '') + (v(a.LITRAJE) ? ' · ' + tkNum(a.LITRAJE) + ' L' : '');
}

const tkClienteDe = (a) => String(a.CLIENTE || '').trim() || 'SIN CLIENTE';

// Lista de sugerencias del ID: las bolsas del cliente elegido, o todas si no hay cliente
function tkPintarBolsas() {
  const cliente = document.getElementById('nt-cliente').value;
  const lista = tkArticulos.filter((a) => !cliente || tkClienteDe(a) === cliente)
    .sort((a, b) => tkNum(a.LITRAJE) - tkNum(b.LITRAJE) || String(a.DESCRIPCION).localeCompare(String(b.DESCRIPCION)));
  document.getElementById('nt-articulos-lista').innerHTML =
    lista.map((a) => `<option value="${tkEsc(a.ID)}">${tkEsc(a.DESCRIPCION)} — ${tkEsc(tkMedida(a))}${cliente ? '' : ' · ' + tkEsc(tkClienteDe(a))}</option>`).join('');
  // Si la bolsa escrita es de otro cliente, se limpia
  const a = tkArticuloSel();
  if (a && cliente && tkClienteDe(a) !== cliente) document.getElementById('nt-articulo').value = '';
  if (tkArticuloSel() !== tkBolsaActual) tkElegirBolsa(); else tkAyudaBolsa();
}

function tkAyudaBolsa() {
  const txt = document.getElementById('nt-articulo').value.trim();
  const a = tkArticuloSel();
  const ayuda = document.getElementById('nt-articulo-ayuda');
  if (a) ayuda.innerHTML = `✔ <b>${tkEsc(a.DESCRIPCION)}</b> — ${tkEsc(tkMedida(a))} · Cliente: <b>${tkEsc(tkClienteDe(a))}</b>`;
  else ayuda.innerHTML = txt ? '<span style="color:var(--danger)">No hay una bolsa con ese ID en el catálogo.</span>' : '&nbsp;';
}

// "NEGRA(33x0.9)(CF)(B)" → { color:'NEGR', ancho:33, espesor:0.9, cf:'CF' }
function tkSpecMaterial(m) {
  const d = tkNorm(m ? m.descripcion : '');
  const dims = d.match(/(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)/);
  if (!dims) return null;
  return { color: (d.match(/^[A-Z]+/) || [''])[0].slice(0, 4), ancho: Number(dims[1]), espesor: Number(dims[2]),
           cf: /S\s*\/?\s*F/.test(d) ? 'SF' : /C\s*\/?\s*F/.test(d) ? 'CF' : '' };
}
function tkMaterialSirve(a, m) {
  const s = tkSpecMaterial(m);
  if (!s) return false;
  const cfArt = tkNorm(a['C/F']).replace(/[^A-Z]/g, '');
  return tkNum(a.ANCHO) === s.ancho && tkNum(a.ESPESOR) === s.espesor &&
    (!s.color || tkNorm(a.DESCRIPCION).includes(s.color)) && (!s.cf || !cfArt || cfArt === s.cf);
}

// Acepta el ID escrito a mano (sin importar mayúsculas ni espacios)
function tkArticuloSel() {
  const id = tkNorm(document.getElementById('nt-articulo').value);
  return id ? tkArticulos.find((a) => tkNorm(a.ID) === id) || null : null;
}

function tkElegirBolsa() {
  const a = tkArticuloSel();
  tkBolsaActual = a;
  const sel = document.getElementById('nt-material');
  tkCalculo = null;
  tkAyudaMillares();
  tkAyudaBolsa();
  if (!a) {
    sel.innerHTML = '<option value="">— Primero elige la bolsa —</option>'; sel.disabled = true;
    tkPintarCalculo(); return;
  }
  // Escribió el ID a mano: el cliente pasa a ser el de la bolsa
  const selC = document.getElementById('nt-cliente');
  if (selC.value !== tkClienteDe(a) && [...selC.options].some((o) => o.value === tkClienteDe(a))) {
    selC.value = tkClienteDe(a);
    tkPintarBolsas();
  }
  // Primero el rendimiento (trae los materiales con los que ya se hizo esta bolsa); luego se sugiere el material
  sel.innerHTML = '<option value="">Buscando materiales…</option>'; sel.disabled = true;
  fetch(`${API_URL}?action=ticket_calculo&id_articulo=${encodeURIComponent(a.ID)}&millares=0&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .catch(() => null)
    .then((calc) => {
      if (tkArticuloSel() !== a) return;
      const usados = calc && calc.ok ? calc.rendimiento.materialesUsados.map((m) => m.id) : [];
      const conStock = (m) => Number(m.stockActual) > 0;
      const yaUsados = tkMateriales.filter((m) => usados.includes(String(m.id)));
      const coinciden = tkMateriales.filter((m) => !usados.includes(String(m.id)) && tkMaterialSirve(a, m));
      const resto = tkMateriales.filter((m) => !usados.includes(String(m.id)) && !tkMaterialSirve(a, m) && conStock(m));
      const opt = (m) => `<option value="${tkEsc(m.id)}">${tkEsc(m.id)} — ${tkEsc(m.descripcion)} · ${tkKg(m.stockActual)} kg</option>`;
      sel.innerHTML = '<option value="">— Elige el material —</option>' +
        (yaUsados.length ? `<optgroup label="Ya se hizo esta bolsa con">${yaUsados.map(opt).join('')}</optgroup>` : '') +
        (coinciden.length ? `<optgroup label="Coinciden color, ancho y espesor">${coinciden.map(opt).join('')}</optgroup>` : '') +
        `<optgroup label="Otros materiales con stock">${resto.map(opt).join('')}</optgroup>`;
      sel.disabled = false;
      const sugerido = yaUsados.find(conStock) || coinciden.find(conStock);
      if (sugerido) sel.value = String(sugerido.id);
      tkPedirCalculo(true);
    });
}

function tkAyudaMillares() {
  const a = tkArticuloSel();
  const mil = Number(document.getElementById('nt-millares').value) || 0;
  document.getElementById('nt-millares-ayuda').textContent = mil > 0
    ? `= ${Math.round(mil * 1000).toLocaleString('es-PE')} bolsas${a ? '' : ''}` : ' ';
}

function tkPedirCalculo(inmediato) {
  clearTimeout(tkCalcTimer);
  tkCalcTimer = setTimeout(tkCalcular, inmediato ? 0 : 450);
}

function tkCalcular() {
  const a = tkArticuloSel();
  const mat = document.getElementById('nt-material').value;
  const mil = Number(document.getElementById('nt-millares').value) || 0;
  if (!a || !mat) { tkCalculo = null; tkPintarCalculo(); return; }
  const seq = ++tkCalcSeq;
  const caja = document.getElementById('nt-calculo');
  caja.className = 'tk-calculo tk-calculo-vacio';
  caja.innerHTML = '<span class="spinner"></span> Calculando con las últimas corridas…';
  const q = new URLSearchParams({ action: 'ticket_calculo', id_articulo: a.ID, id_material: mat, millares: mil,
    operario: document.getElementById('nt-operario').value, _: Date.now() });
  fetch(`${API_URL}?${q}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((calc) => { if (seq === tkCalcSeq) { tkCalculo = calc; tkPintarCalculo(); } })
    .catch((err) => { if (seq === tkCalcSeq) { caja.className = 'tk-calculo tk-calculo-mal'; caja.textContent = 'Error al calcular: ' + err.message; } });
}

function tkPintarCalculo() {
  const caja = document.getElementById('nt-calculo');
  const c = tkCalculo;
  const mil = Number(document.getElementById('nt-millares').value) || 0;
  if (!c) { caja.className = 'tk-calculo tk-calculo-vacio'; caja.textContent = 'El cálculo aparece cuando elijas bolsa, millares y material. Las mangas las elige el sellador al empezar.'; return; }
  if (!c.ok) { caja.className = 'tk-calculo tk-calculo-mal'; caja.textContent = c.error || 'No se pudo calcular.'; return; }
  const r = c.rendimiento;
  const base = r.kgPorMillar
    ? `<div class="tk-calc-fila">Rendimiento: <b>${r.kgPorMillar.toLocaleString('es-PE', { maximumFractionDigits: 3 })} kg por millar</b> · merma típica ${r.mermaPct}% · según ${r.nCorridas} corrida(s) (${tkEsc(r.base)})</div>`
    : '<div class="tk-calc-fila">Sin corridas anteriores de esta bolsa ni de este material para calcular el rendimiento.</div>';
  const ultimas = r.ultimas && r.ultimas.length
    ? `<details class="tk-calc-det"><summary>Ver las corridas usadas</summary>${r.ultimas.map((u) =>
        `<div>${tkEsc(new Date(u.fecha).toLocaleDateString('es-PE'))} · ${tkEsc(u.idManga)} · ${tkEsc(u.operario)} · ${tkMil(u.millares)} millares con ${tkKg(u.kg)} kg${u.largo ? ' · largo ' + u.largo : ''}</div>`).join('')}</details>` : '';
  const stock = `<div class="tk-calc-fila">Stock de ${tkEsc(c.idMaterial)} para este ticket: <b>${tkKg(c.stockLibre.kg)} kg</b> en ${c.stockLibre.mangas} manga(s)` +
    `${r.kgPorMillar ? ` · ≈ <b>${c.stockLibre.millares} millares</b>` : ''}` +
    (c.stockLibre.kgComprometido > 0 ? ` <span class="field-help">(ya se descontaron ${tkKg(c.stockLibre.kgComprometido)} kg que necesitan ${c.stockLibre.ticketsComprometidos} ticket(s) abierto(s) de este material)</span>` : '') + '</div>';
  if (!(mil > 0)) {
    caja.className = 'tk-calculo tk-calculo-vacio';
    caja.innerHTML = base + '<div class="tk-calc-fila">Pon los millares para saber si alcanza.</div>' + stock + ultimas;
    return;
  }
  const clase = { alcanza: 'tk-calculo-ok', faltan_en_ticket: 'tk-calculo-aviso', no_alcanza: 'tk-calculo-mal', sin_historial: 'tk-calculo-aviso' }[c.veredicto] || 'tk-calculo-vacio';
  const icono = { alcanza: '✔', faltan_en_ticket: '⚠', no_alcanza: '✖', sin_historial: '⚠' }[c.veredicto] || '';
  caja.className = 'tk-calculo ' + clase;
  caja.innerHTML = `<div class="tk-calc-veredicto">${icono} ${tkEsc(c.mensaje)}</div>` + base +
    (r.kgPorMillar ? `<div class="tk-calc-fila">Necesitas ≈ <b>${tkKg(c.kgNecesarios)} kg</b> de manga.</div>` : '') + stock + ultimas;
}

function crearTicketNuevo(confirmado) {
  const a = tkArticuloSel();
  const datos = {
    action: 'nuevo_ticket',
    id_articulo: a ? String(a.ID) : '',
    millares: Number(document.getElementById('nt-millares').value) || 0,
    id_material: document.getElementById('nt-material').value,
    operario: document.getElementById('nt-operario').value,
    fecha_limite: document.getElementById('nt-fecha').value,
    orden: document.getElementById('nt-orden').value.trim(),
    observacion: document.getElementById('nt-obs').value.trim(),
    usuario: document.getElementById('nt-usuario').value.trim(),
    confirmado: confirmado === true
  };
  if (!datos.id_articulo) { alert('Escribe o elige el ID de la bolsa a producir.'); return; }
  if (!(datos.millares > 0)) { alert('Pon cuántos millares hay que producir.'); return; }
  if (!datos.id_material) { alert('Elige el material de la manga.'); return; }
  if (!datos.operario) { alert('Elige el sellador.'); return; }
  if (datos.usuario) localStorage.setItem('tk_usuario', datos.usuario);

  const btn = document.getElementById('new-ticket-confirm');
  btn.disabled = true; btn.textContent = 'Creando…';
  fetch(API_URL, { method: 'POST', body: JSON.stringify(datos) })
    .then((r) => r.json())
    .then((res) => {
      if (res.requiereConfirmar) {
        if (confirm(`⚠ ADVERTENCIA\n\n${res.advertencia}\n\n¿Crear el ticket de todos modos?`)) crearTicketNuevo(true);
        return;
      }
      if (!res.ok) { alert('No se pudo crear:\n' + (res.error || 'error desconocido')); return; }
      alert(`Ticket ${res.numero} creado.\n\n${datos.operario} lo verá en su pantalla de Producción y elegirá las mangas de ${datos.id_material}.`);
      document.getElementById('new-ticket-panel').classList.remove('show');
      ['nt-millares', 'nt-fecha', 'nt-orden', 'nt-obs'].forEach((id) => { document.getElementById(id).value = ''; });
      document.getElementById('nt-articulo').value = '';
      tkElegirBolsa();
      fetchTickets();
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => { btn.disabled = false; btn.textContent = '✔ Crear ticket'; });
}

/* ---------------- Detalle de un ticket ---------------- */
function abrirDetalle(numero, refrescando) {
  const t = ticketsData.find((x) => x.numero === numero);
  if (!t) return;
  tkDetalle = t;
  document.getElementById('new-ticket-panel').classList.remove('show');
  document.getElementById('tk-detalle-panel').classList.add('show');
  document.getElementById('tk-detalle-titulo').textContent = `Ticket ${t.numero} — ${t.estado}`;
  renderTicketsFiltered();
  pintarDetalle();
}

function pintarDetalle() {
  const t = tkDetalle;
  const body = document.getElementById('tk-detalle-body');
  if (!t || !body) return;
  const abierto = tkAbierto(t);
  body.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div><div class="field-label">Bolsa</div><b>${tkEsc(t.idArticulo)}</b> ${tkEsc(t.descripcion)}<div class="field-help">${tkEsc(t.cliente)}</div></div>
      <div><div class="field-label">Avance</div>${tkBarra(t)}<div class="field-help">${t.nCorridas} corrida(s) terminada(s)${t.enCurso ? ` · <b>en máquina:</b> ${tkEsc(t.enCurso.idManga)} (${tkEsc(t.enCurso.operario)})` : ''}</div></div>
      <div><div class="field-label">Sellador · fecha límite</div>${tkEsc(t.operario)} · ${tkUrgencia(t)}<div class="field-help">Creado ${tkEsc(new Date(t.fecha).toLocaleDateString('es-PE'))}${t.creadoPor ? ' por ' + tkEsc(t.creadoPor) : ''}${t.orden ? ' · ' + tkEsc(t.orden) : ''}</div></div>
    </div>
    ${t.observacion ? `<div class="field-help" style="margin-top:6px;">📝 ${tkEsc(t.observacion)}</div>` : ''}
    ${t.notaCierre ? `<div class="field-help" style="margin-top:4px;">🔒 ${tkEsc(t.notaCierre)}</div>` : ''}
    <div class="groupbox" style="margin-top:10px;">
      <span class="groupbox-label">Mangas que usó el sellador (material ${tkEsc(t.idMaterial)})</span>
      <div class="op-lista">${t.mangas.length ? t.mangas.map((m) => `<div class="op-item"><div class="op-item-info">
        <div class="op-item-titulo">${tkEsc(m.id)} <span class="op-item-peso">${tkKg(m.kg)} kg</span></div>
        <div class="op-item-sub">${tkEsc(m.kg > 0 ? m.estado + (m.reservadaPor ? ' · ' + m.reservadaPor : '') : 'Usada / sin peso')}</div></div></div>`).join('')
        : '<div class="op-vacio">Todavía no empieza ninguna manga.</div>'}</div>
      ${abierto && t.kgPorMillar > 0 && t.faltan > 0 ? `<div class="field-help" style="margin-top:6px;">Para lo que falta (${tkMil(t.faltan)} millares) se necesitan ≈ <b>${tkKg(t.faltan * t.kgPorMillar)} kg</b> de manga.</div>` : ''}
    </div>
    <div class="flex gap-2 mt-3" style="flex-wrap:wrap;">
      ${abierto ? `
        <select class="input-classic" id="tk-det-operario" style="width:160px;">${TK_SELLADORES.map((s) => `<option value="${s}"${s === String(t.operario).toUpperCase() ? ' selected' : ''}>${s}</option>`).join('')}</select>
        <button class="btn-classic" data-acc="cambiar_sellador">Cambiar sellador</button>
        <button class="btn-classic btn-ingreso" data-acc="cerrar">✔ Dar por terminado</button>
        <button class="btn-classic btn-danger" data-acc="cancelar">Cancelar ticket</button>`
        : `<button class="btn-classic" data-acc="reabrir">↺ Reabrir</button>`}
      ${t.nCorridas === 0 && !t.enCurso ? '<button class="btn-classic btn-danger" data-acc="eliminar">🗑 Eliminar</button>' : ''}
    </div>`;
}

function manejarDetalleClick(e) {
  const b = e.target.closest('[data-acc]');
  if (!b || !tkDetalle) return;
  const t = tkDetalle;
  const acc = b.dataset.acc;
  const usuario = document.getElementById('nt-usuario').value.trim() || localStorage.getItem('tk_usuario') || '';
  let datos = { action: 'actualizar_ticket', numero: t.numero, accion: acc, usuario };
  if (acc === 'cambiar_sellador') {
    datos.operario = document.getElementById('tk-det-operario').value;
    if (datos.operario === String(t.operario).toUpperCase()) return;
    if (!confirm(`¿Pasar el ticket ${t.numero} y sus mangas a ${datos.operario}?`)) return;
  } else if (acc === 'cerrar') {
    const nota = prompt(`¿Dar por terminado el ticket ${t.numero}?\nSe produjeron ${tkMil(t.millaresProducidos)} de ${tkMil(t.millaresPedidos)} millares. Las mangas sin usar vuelven al almacén.\n\nMotivo (opcional):`, '');
    if (nota === null) return;
    datos.nota = nota;
  } else if (acc === 'cancelar') {
    const nota = prompt(`¿Cancelar el ticket ${t.numero}? Las mangas sin usar vuelven al almacén.\n\nMotivo:`, '');
    if (nota === null) return;
    datos.nota = nota;
  } else if (acc === 'reabrir') {
    if (!confirm(`¿Reabrir el ticket ${t.numero}? Sus mangas con peso se vuelven a reservar para ${t.operario}.`)) return;
  } else if (acc === 'eliminar') {
    if (!confirm(`¿Eliminar el ticket ${t.numero}? No tiene corridas. Sus mangas vuelven al almacén.`)) return;
    datos = { action: 'eliminar_ticket', numero: t.numero, usuario };
  }
  b.disabled = true;
  fetch(API_URL, { method: 'POST', body: JSON.stringify(datos) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) { alert('No se pudo:\n' + (res.error || 'error desconocido')); return; }
      if (acc === 'eliminar') { document.getElementById('tk-detalle-panel').classList.remove('show'); tkDetalle = null; }
      return fetchTickets().then(() => { if (tkDetalle) abrirDetalle(tkDetalle.numero); });
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => { b.disabled = false; });
}
