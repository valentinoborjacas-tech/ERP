const MERMA_MAX_PCT = 5; // ← ajusta: % máximo de merma (tuco / peso manga) antes de marcar en rojo


let opNombre = '';
let opMateriales = [];
let opTarea = null;
let opMisMangas = [];
let opSeleccion = new Set();   // mangas marcadas para llevar al espacio
let opRelojTimer = null;
let opMatTodos = [];           // todos los materiales (para saber color y medida de la manga en proceso)
let opArticulos = null;        // catálogo de bolsas (producto terminado)
const OP_ART_CACHE = 'erp_articulos_cache_v1';
// Piloto: solo estos selladores eligen cliente/empaque/bolsa al terminar (y sus bolsas entran al stock).
// Para activarlo a todos, agrega sus nombres aquí (o cambia opUsaBolsa para que devuelva true).
const OP_BOLSA_PILOTO = ['VALENTINO'];
const opUsaBolsa = () => OP_BOLSA_PILOTO.includes(String(opNombre || '').trim().toUpperCase());
let opPresentacion = 0;        // 10 o 100: cómo empacó el sellador
let opTickets = [];            // tickets de fabricación del sellador (corrida por pedido)
const opTicketDe = (numero) => opTickets.find((t) => t.numero === numero) || null;
const opTicketAbierto = (t) => t && (t.estado === 'PENDIENTE' || t.estado === 'EN PROCESO');

// Pesos siempre con 2 decimales (evita 57.900000000000006)
const opKg = (x) => Math.round((Number(x) || 0) * 100) / 100;
const opEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 75 → "1 h 15 min", 9 → "9 min"
function opDuracionTexto(min) {
  if (min === '' || min == null || isNaN(min)) return '—';
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

window.initOperarioModule = function () {
  document.getElementById('op-select').addEventListener('change', () => {
    const esOtro = document.getElementById('op-select').value === '__otro__';
    document.getElementById('op-otro').style.display = esOtro ? 'block' : 'none';
    if (esOtro) document.getElementById('op-otro').focus();
  });
  document.getElementById('op-confirmar').addEventListener('click', () => {
    const sel = document.getElementById('op-select').value;
    const nombre = sel === '__otro__' ? document.getElementById('op-otro').value.trim() : sel;
    if (!nombre) { alert('Selecciona o escribe tu nombre.'); return; }
    localStorage.setItem('mi_avance_operario', nombre);
    mostrarOperario(nombre);
  });
  document.getElementById('op-cambiar').addEventListener('click', () => {
    localStorage.removeItem('mi_avance_operario');
    detenerReloj();
    document.getElementById('op-main').style.display = 'none';
    document.getElementById('op-selector').style.display = '';
  });
  document.getElementById('op-codigo').addEventListener('input', opSugerir);
  document.getElementById('op-codigo').addEventListener('blur', () => setTimeout(() => {
    const b = document.getElementById('op-sugerencias'); if (b) b.style.display = 'none';
  }, 250));
  document.getElementById('op-reservar').addEventListener('click', reservarSeleccion);
  document.getElementById('op-peso-inicio').addEventListener('input', calcularCierre);
  document.getElementById('op-peso-tuco').addEventListener('input', calcularCierre);
  document.getElementById('op-terminar').addEventListener('click', terminarTarea);
  document.getElementById('op-soltar').addEventListener('click', soltarTarea);
  document.getElementById('op-cliente').addEventListener('change', opElegirCliente);
  document.getElementById('op-articulo').addEventListener('change', opElegirArticulo);
  document.getElementById('op-millares').addEventListener('input', opPintarInfoBolsa);
  document.getElementById('op-pres').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pres]');
    if (!b) return;
    opPresentacion = Number(b.dataset.pres);
    opPintarPresentacion();
    opElegirCliente();
  });

  document.getElementById('op-ticket-pres').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pres]');
    if (!b) return;
    opPresentacion = Number(b.dataset.pres);
    document.querySelectorAll('#op-ticket-pres [data-pres]').forEach((x) => x.classList.toggle('activo', Number(x.dataset.pres) === opPresentacion));
    opPintarInfoTicket();
  });
  document.getElementById('op-millares').addEventListener('input', opPintarInfoTicket);
  document.getElementById('op-tickets').addEventListener('click', (e) => {
    const buscar = e.target.closest('[data-buscar-mat]');
    if (buscar) { opBuscarMaterial(buscar.dataset.buscarMat); return; }
    const b = e.target.closest('[data-tk]');
    if (b) empezarTicket(b.dataset.tk, b.dataset.manga);
  });

  // Botones dentro de las listas (empezar, devolver, marcar)
  document.getElementById('op-mis-mangas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-op]');
    if (!b) return;
    if (b.dataset.op === 'empezar') iniciarTarea(b.dataset.id);
    if (b.dataset.op === 'devolver') devolverManga(b.dataset.id);
  });
  document.getElementById('op-bovinas-lista').addEventListener('change', (e) => {
    const chk = e.target.closest('input[type="checkbox"][data-id]');
    if (!chk) return;
    if (chk.checked) opSeleccion.add(chk.dataset.id); else opSeleccion.delete(chk.dataset.id);
    chk.closest('.op-item').classList.toggle('marcada', chk.checked);
    actualizarBotonReservar();
  });

  const guardado = localStorage.getItem('mi_avance_operario');
  if (guardado) mostrarOperario(guardado);
};

function mostrarOperario(nombre) {
  opNombre = nombre;
  document.getElementById('op-selector').style.display = 'none';
  document.getElementById('op-main').style.display = 'block';
  document.getElementById('op-nombre').textContent = nombre;
  document.getElementById('op-codigo').value = localStorage.getItem('prod_last_codigo') || '';
  refrescarTarea();
}

// Carga a la vez: la tarea en proceso, lo terminado hoy y las mangas reservadas del operario
function refrescarTarea() {
  Promise.all([
    fetch(`${API_URL}?action=produccion&_=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()),
    fetch(`${API_URL}?action=mis_mangas&operario=${encodeURIComponent(opNombre)}&_=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
    fetch(`${API_URL}?action=tickets&operario=${encodeURIComponent(opNombre)}&_=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => [])
  ])
    .then(([data, mis, tks]) => {
      const panelIniciar = document.getElementById('op-panel-iniciar');
      const panelActiva = document.getElementById('op-panel-activa');
      if (!panelIniciar || !panelActiva) return; // el módulo ya no está en pantalla

      const mio = (p) => (p.operario || '').toUpperCase() === opNombre.toUpperCase();
      opTarea = data.find((p) => p.estadoProceso === 'En proceso' && mio(p)) || null;
      opMisMangas = Array.isArray(mis) ? mis : [];
      opTickets = Array.isArray(tks) ? tks : [];
      renderHoy(data.filter((p) => mio(p) && p.estadoProceso === 'Terminado'));

      panelIniciar.style.display = opTarea ? 'none' : 'block';
      panelActiva.style.display = opTarea ? 'block' : 'none';
      if (opTarea) renderTareaActiva(opTarea);
      else { detenerReloj(); renderMisTickets(); renderMisMangas(); cargarBovinasOp(); opCargarMateriales(); }
    })
    .catch((err) => alert('Error al cargar: ' + err.message));
}

// ---------- Mis mangas (reservadas) ----------
function renderMisMangas() {
  const cont = document.getElementById('op-mis-mangas');
  if (!opMisMangas.length) {
    cont.innerHTML = '<div class="op-vacio">No tienes mangas en tu espacio. Llévalas abajo 👇</div>';
    return;
  }
  cont.innerHTML = opMisMangas.map((b, i) => {
    const tk = opTickets.find((t) => opTicketAbierto(t) && (t.mangas || []).some((m) => m.id === b.idBovina)) ||
      opTickets.find((t) => opTicketAbierto(t) && String(t.idMaterial) === String(b.idMaterial));
    return `
    <div class="op-item">
      <div class="op-item-info">
        <div class="op-item-titulo">${opEsc(b.idBovina)} <span class="op-item-mat">${opEsc(b.idMaterial)}</span></div>
        <div class="op-item-sub">${opKg(b.pesoActual).toFixed(2)} kg · ${opEsc(b.proveedor || 'sin proveedor')}</div>
        ${tk ? `<div class="op-item-bolsa">🎫 Sirve para ${opEsc(tk.numero)} → ${opEsc(tk.descripcion)} · ${opEsc(tk.cliente)}</div>` : ''}
      </div>
      <div class="op-item-btns">
        <button class="btn-classic" data-op="devolver" data-id="${opEsc(b.idBovina)}" title="Devolver al almacén">Devolver</button>
        <button class="btn-classic btn-ingreso" data-op="empezar" data-id="${opEsc(b.idBovina)}">▶ Empezar</button>
      </div>
    </div>`;
  }).join('');
}

// ---------- Mis tickets (corrida por pedido) ----------
function renderMisTickets() {
  const box = document.getElementById('op-tickets-box');
  const cont = document.getElementById('op-tickets');
  if (!box || !cont) return;
  const abiertos = opTickets.filter(opTicketAbierto);
  box.style.display = abiertos.length ? '' : 'none';
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  cont.innerHTML = abiertos.map((t) => {
    const pct = t.millaresPedidos > 0 ? Math.min(100, (t.millaresProducidos / t.millaresPedidos) * 100) : 0;
    // Mangas del material del ticket que el sellador ya llevó a su espacio (él elige cuál empezar)
    const enMiEspacio = opMisMangas.filter((b) => String(b.idMaterial) === String(t.idMaterial) && Number(b.pesoActual) > 0);
    const kgEnEspacio = enMiEspacio.reduce((s, b) => s + Number(b.pesoActual), 0);
    const kgNecesita = t.kgPorMillar > 0 ? t.faltan * t.kgPorMillar : 0;
    const lim = t.fechaLimite ? new Date(t.fechaLimite + 'T00:00:00') : null;
    const dias = lim ? Math.round((lim - hoy) / 86400000) : null;
    const textoLim = dias === null ? '' : dias < 0 ? `⚠ Vencido hace ${-dias} día(s)` : dias === 0 ? '⏰ Para HOY' : dias === 1 ? 'Para mañana' : `Para el ${t.fechaLimite.split('-').reverse().join('/')}`;
    return `<div class="op-ticket${dias !== null && dias < 0 ? ' atrasado' : ''}">
      <div class="op-ticket-head">
        <div>
          <div class="op-ticket-num">🎫 ${opEsc(t.numero)}${textoLim ? ' · ' + opEsc(textoLim) : ''}</div>
          <div class="op-ticket-bolsa">${opEsc(t.descripcion)}</div>
          <div class="op-ticket-sub">Cliente: <b>${opEsc(t.cliente)}</b> · Bolsa ${opEsc(t.idArticulo)} · Material ${opEsc(t.idMaterial)}</div>
        </div>
      </div>
      <div class="tk-barra"><div style="width:${pct.toFixed(0)}%"></div></div>
      <div class="op-ticket-sub"><b>${Math.round(t.millaresProducidos * 1000).toLocaleString('es-PE')}</b> de ${Math.round(t.millaresPedidos * 1000).toLocaleString('es-PE')} bolsas · faltan <b>${Math.round(t.faltan * 1000).toLocaleString('es-PE')}</b></div>
      <div class="op-ticket-mangas">Material: <b>${opEsc(t.idMaterial)}</b>${kgNecesita ? ` · para lo que falta necesitas ≈ <b>${opKg(kgNecesita).toFixed(0)} kg</b> de manga` : ''}` +
        `${enMiEspacio.length ? ` · en tu espacio tienes ${opKg(kgEnEspacio).toFixed(1)} kg` : ''}</div>
      ${t.observacion ? `<div class="op-ticket-sub">📝 ${opEsc(t.observacion)}</div>` : ''}
      <div class="op-ticket-btns">
        ${enMiEspacio.map((b) => `<button class="btn-classic btn-ingreso" data-tk="${opEsc(t.numero)}" data-manga="${opEsc(b.idBovina)}">▶ Empezar con ${opEsc(b.idBovina)} (${opKg(b.pesoActual).toFixed(1)} kg)</button>`).join('')}
        <button class="btn-classic" data-buscar-mat="${opEsc(t.idMaterial)}">🔍 ${enMiEspacio.length ? 'Llevar más' : 'Elegir'} mangas de ${opEsc(t.idMaterial)}</button>
      </div>
    </div>`;
  }).join('');
}

// Empieza el ticket con la manga que eligió el sellador
function empezarTicket(numero, idManga) {
  const t = opTicketDe(numero);
  if (!t || !idManga) return;
  iniciarTarea(idManga, t.numero);
}

// Muestra abajo las mangas libres del material del ticket para llevarlas al espacio
function opBuscarMaterial(idMaterial) {
  const input = document.getElementById('op-codigo');
  input.value = idMaterial;
  document.getElementById('op-sugerencias').style.display = 'none';
  cargarBovinasOp();
  const lista = document.getElementById('op-bovinas-lista');
  if (lista && lista.scrollIntoView) lista.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Mangas disponibles para llevar ----------
function cargarBovinasOp() {
  const codigo = document.getElementById('op-codigo').value.trim();
  const cont = document.getElementById('op-bovinas-lista');
  opSeleccion = new Set();
  actualizarBotonReservar();
  if (!codigo) { cont.innerHTML = '<div class="op-vacio">Escribe el código del material para ver sus mangas.</div>'; return; }
  cont.innerHTML = '<div class="op-vacio">Buscando mangas…</div>';
  fetch(`${API_URL}?action=bovinas&id_material=${encodeURIComponent(codigo)}&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => {
      // Solo las que nadie está usando ni tiene reservadas
      const disp = data.filter((b) => Number(b.pesoActual) > 0 && b.estado === 'Disponible');
      // Las más antiguas primero, con sus días en almacén, para usarlas antes
      const dias = (b) => (typeof diasDesdeIngreso === 'function' ? diasDesdeIngreso(b.fecha) : null);
      disp.sort((a, b) => (dias(b) ?? -1) - (dias(a) ?? -1));
      cont.innerHTML = disp.length
        ? disp.map((b) => {
            const d = dias(b);
            const textoDias = d === null ? '' : ' · ' + (d === 0 ? 'ingresó hoy' : d === 1 ? '1 día' : d + ' días');
            return `<label class="op-item op-item-check">
                <input type="checkbox" data-id="${opEsc(b.idBovina)}" />
                <div class="op-item-info">
                  <div class="op-item-titulo">${opEsc(b.idBovina)} <span class="op-item-peso">${opKg(b.pesoActual).toFixed(2)} kg</span></div>
                  <div class="op-item-sub">${opEsc(b.zona || 'sin zona')}${textoDias} · ${opEsc(b.proveedor || 'sin proveedor')}</div>
                </div>
              </label>`;
          }).join('')
        : '<div class="op-vacio">Sin mangas disponibles para este material.</div>';
    })
    .catch(() => { cont.innerHTML = '<div class="op-vacio">Error al buscar mangas.</div>'; });
}

function actualizarBotonReservar() {
  const btn = document.getElementById('op-reservar');
  if (!btn) return;
  const n = opSeleccion.size;
  btn.disabled = n === 0;
  btn.style.opacity = n ? '1' : '.45';
  btn.textContent = n ? `Llevar ${n} manga${n > 1 ? 's' : ''} a mi espacio` : 'Llevar a mi espacio';
}

function reservarSeleccion() {
  const ids = [...opSeleccion];
  if (!ids.length) return;
  const btn = document.getElementById('op-reservar');
  btn.disabled = true; btn.textContent = 'Reservando…';
  fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'reservar_mangas', operario: opNombre, ids }) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) { alert('No se pudo reservar:\n' + res.error); return; }
      localStorage.setItem('prod_last_codigo', document.getElementById('op-codigo').value.trim());
      refrescarTarea();
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => actualizarBotonReservar());
}

function devolverManga(idManga) {
  if (!confirm(`¿Devolver la manga ${idManga} al almacén?\n\nQuedará disponible para los demás.`)) return;
  fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'liberar_manga', operario: opNombre, id_bovina: idManga }) })
    .then((r) => r.json())
    .then((res) => { if (!res.ok) alert('Error: ' + res.error); refrescarTarea(); })
    .catch((err) => alert('Error de conexión: ' + err.message));
}

// ---------- Tarea en proceso ----------
function renderTareaActiva(t) {
  document.getElementById('op-act-manga').textContent = t.idManga;
  document.getElementById('op-act-material').textContent = t.idMaterial;
  document.getElementById('op-act-detalle').textContent = 'Iniciada: ' + formatFechaOp(t.fecha);
  iniciarReloj(t.fecha);

  document.getElementById('op-millares').value = '';
  document.getElementById('op-peso-inicio').value = '';
  document.getElementById('op-peso-tuco').value = '';
  document.getElementById('op-observaciones').value = '';
  document.getElementById('op-estado-final').value = 'Terminado';
  document.getElementById('op-litros').value = localStorage.getItem('prod_last_litros') || '';
  document.getElementById('op-ancho').value = localStorage.getItem('prod_last_ancho') || '';
  document.getElementById('op-largo').value = localStorage.getItem('prod_last_largo') || '';
  document.getElementById('op-espesor').value = localStorage.getItem('prod_last_espesor') || '';
  calcularCierre();
  // Corrida de un ticket: la bolsa ya viene del ticket. Si no, el piloto elige la bolsa a mano.
  const enTicket = !!t.idTicket;
  document.getElementById('op-ticket-box').style.display = enTicket ? '' : 'none';
  document.getElementById('op-bolsa-box').style.display = !enTicket && opUsaBolsa() ? '' : 'none';
  if (enTicket) opPrepararTicket(t);
  else if (opUsaBolsa()) opPrepararBolsa(t);

  // Peso de manga autocompletado con el peso actual de la bovina
  fetch(`${API_URL}?action=bovinas&id_material=${encodeURIComponent(t.idMaterial)}&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((bovs) => {
      const b = bovs.find((x) => x.idBovina === t.idManga);
      if (b) { document.getElementById('op-peso-inicio').value = opKg(b.pesoActual); calcularCierre(); }
    });
}

// Reloj en vivo: cuánto tiempo lleva la manga en proceso
function iniciarReloj(inicioIso) {
  detenerReloj();
  const el = document.getElementById('op-act-tiempo');
  const inicio = new Date(inicioIso).getTime();
  const pintar = () => {
    if (!document.getElementById('op-act-tiempo')) { detenerReloj(); return; }
    el.textContent = isNaN(inicio) ? '—' : opDuracionTexto((Date.now() - inicio) / 60000);
  };
  pintar();
  opRelojTimer = setInterval(pintar, 30000);
}
function detenerReloj() { if (opRelojTimer) { clearInterval(opRelojTimer); opRelojTimer = null; } }

function calcularCierre() {
  const inicio = opKg(document.getElementById('op-peso-inicio').value);
  const tuco = opKg(document.getElementById('op-peso-tuco').value);
  const pct = inicio > 0 ? (tuco / inicio) * 100 : 0;

  document.getElementById('op-peso-utilizado').textContent = opKg(Math.max(inicio - tuco, 0)).toFixed(2);
  document.getElementById('op-merma').textContent = tuco.toFixed(2);
  document.getElementById('op-merma-pct').textContent = pct.toFixed(1);

  const badge = document.getElementById('op-merma-badge');
  if (inicio <= 0 || !document.getElementById('op-peso-tuco').value) {
    badge.textContent = '—';
    badge.className = 'badge badge-neutral';
  } else if (pct <= MERMA_MAX_PCT) {
    badge.textContent = '✔ Merma OK';
    badge.className = 'badge badge-ok';
  } else {
    badge.textContent = '✖ Merma alta';
    badge.className = 'badge badge-danger';
  }
}

function iniciarTarea(idManga, idTicket, confirmarMaterial) {
  const manga = opMisMangas.find((b) => b.idBovina === idManga);
  if (!manga) return;
  // Si la manga es de un ticket abierto, la corrida queda ligada a él
  let tk = idTicket ? opTicketDe(idTicket)
    : opTickets.find((t) => opTicketAbierto(t) && (t.mangas || []).some((m) => m.id === idManga));
  if (!tk && !confirmarMaterial) {
    // Empezó desde "Mis mangas": si tiene un ticket de ese material, se pregunta si es para el ticket
    const candidato = opTickets.find((t) => opTicketAbierto(t) && String(t.idMaterial) === String(manga.idMaterial));
    if (candidato && confirm(`Tienes el ticket ${candidato.numero} con este material:\n${candidato.descripcion} · ${candidato.cliente}\n` +
      `Faltan ${Math.round(candidato.faltan * 1000).toLocaleString('es-PE')} bolsas.\n\n¿Esta manga es para ese ticket?\n\n(Aceptar = sí, para el ticket · Cancelar = corrida normal)`)) tk = candidato;
  }
  if (!confirmarMaterial && !confirm(tk
    ? `¿Empezar el ticket ${tk.numero} con la manga ${idManga}?\n\nBolsa: ${tk.descripcion}\nCliente: ${tk.cliente}\nFaltan ${Math.round(tk.faltan * 1000).toLocaleString('es-PE')} bolsas.`
    : `¿Empezar a sellar la manga ${idManga}?`)) return;

  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({ action: 'iniciar_produccion', operario: opNombre, id_manga: idManga, proveedor: manga.proveedor || '',
      id_ticket: tk ? tk.numero : '', confirmar_material: confirmarMaterial === true })
  })
    .then((r) => r.json())
    .then((res) => {
      if (res.requiereConfirmar) {
        if (confirm(`⚠ ${res.error}\n\n¿Usarla igual para el ticket?`)) iniciarTarea(idManga, tk ? tk.numero : idTicket, true);
        return;
      }
      if (res.ok) {
        opTarea = {
          idProduccion: res.idProduccion, idManga: idManga, idMaterial: manga.idMaterial,
          fecha: new Date().toISOString(), estadoProceso: 'En proceso', operario: opNombre,
          idTicket: res.idTicket || ''
        };
        document.getElementById('op-panel-iniciar').style.display = 'none';
        document.getElementById('op-panel-activa').style.display = 'block';
        renderTareaActiva(opTarea);
      } else {
        alert('Error: ' + res.error);
        refrescarTarea();
      }
    })
    .catch((err) => alert('Error de conexión: ' + err.message));
}

function terminarTarea() {
  if (!opTarea) return;
  const bolsas = Math.round(Number(document.getElementById('op-millares').value) || 0);
  const millares = Math.round(bolsas) / 1000; // internamente se guarda en miles
  const inicio = opKg(document.getElementById('op-peso-inicio').value);
  const tucoTxt = document.getElementById('op-peso-tuco').value;
  const tuco = opKg(tucoTxt);

  if (bolsas <= 0) { alert('Ingresa la cantidad de bolsas selladas.'); return; }
  if (bolsas < 10 && !confirm(`Pusiste solo ${bolsas} bolsas.\n\n¿Es correcto?`)) return;
  if (bolsas >= 50000 && !confirm(`Pusiste ${bolsas.toLocaleString('es-PE')} bolsas.\n\n¿Es correcto?`)) return;
  if (inicio <= 0) { alert('Ingresa el peso de la manga.'); return; }
  if (tucoTxt === '' || tuco < 0 || tuco > inicio) { alert('El peso del tuco no es válido.'); return; }

  // Corrida de un ticket: la bolsa es la del ticket
  const tkAct = opTicketActual();
  if (opTarea.idTicket) {
    const aTk = opArticuloTicket();
    const idArtTk = tkAct ? tkAct.idArticulo : '';
    if (aTk && !opPresentacion) { alert('Elige si la empacas x10 o x100.'); return; }
    if (!confirm(`Ticket ${opTarea.idTicket}\n\nEntran al stock:\n${bolsas.toLocaleString('es-PE')} bolsas de\n${aTk ? aTk.DESCRIPCION : (tkAct ? tkAct.descripcion : 'la bolsa del ticket')}` +
      `${tkAct ? '\nCliente: ' + tkAct.cliente : ''}${opPresentacion ? '\n' + opTextoPaquetes(bolsas) : ''}\n\n¿Correcto?`)) return;
    const pctTk = (tuco / inicio) * 100;
    if (pctTk > MERMA_MAX_PCT && !confirm(`La merma es ${pctTk.toFixed(1)}% (límite ${MERMA_MAX_PCT}%). ¿Cerrar la tarea de todos modos?`)) return;
    return opEnviarCierre({ bolsas, millares, inicio, tuco, idArticulo: idArtTk, presentacion: opPresentacion,
      observaciones: document.getElementById('op-observaciones').value.trim(), sinBolsa: false });
  }

  // Qué bolsa salió (solo selladores del piloto): obligatorio; si no está en la lista, se registra igual y se avisa
  const usaBolsa = opUsaBolsa();
  const cliente = usaBolsa ? document.getElementById('op-cliente').value : '';
  const idArticulo = usaBolsa ? document.getElementById('op-articulo').value : '';
  if (usaBolsa && !cliente) { alert('Elige para qué cliente es la bolsa.'); document.getElementById('op-cliente').focus(); return; }
  if (usaBolsa && !opPresentacion) { alert('Elige si la empacas x10 o x100.'); return; }
  if (usaBolsa && !idArticulo) { alert('Elige qué bolsa salió.'); document.getElementById('op-articulo').focus(); return; }
  const sinBolsa = usaBolsa && idArticulo === '__ninguna__';
  if (sinBolsa && !confirm('La bolsa no está en la lista.\n\nSe registra tu corrida pero NO entra al stock. Avisa al almacén para que la creen.\n\n¿Continuar?')) return;
  const art = usaBolsa && !sinBolsa ? opArticuloPorId(idArticulo) : null;
  if (art && !confirm(`Entran al stock:\n\n${bolsas.toLocaleString('es-PE')} bolsas de\n${art.DESCRIPCION}\nCliente: ${String(art.CLIENTE || '').trim()}\n${opTextoPaquetes(bolsas)}\n\n¿Correcto?`)) return;
  let observaciones = document.getElementById('op-observaciones').value.trim();
  if (sinBolsa) observaciones = ('BOLSA NO ESTÁ EN CATÁLOGO (cliente ' + cliente + ', x' + opPresentacion + ')' + (observaciones ? ' · ' + observaciones : ''));

  const pct = (tuco / inicio) * 100;
  if (pct > MERMA_MAX_PCT &&
      !confirm(`La merma es ${pct.toFixed(1)}% (límite ${MERMA_MAX_PCT}%). ¿Cerrar la tarea de todos modos?`)) {
    return;
  }
  opEnviarCierre({ bolsas, millares, inicio, tuco, observaciones, sinBolsa,
    idArticulo: usaBolsa && !sinBolsa ? idArticulo : '', presentacion: usaBolsa ? opPresentacion : '' });
}

// Envía el cierre de la corrida (normal, del piloto o de un ticket)
function opEnviarCierre({ millares, inicio, tuco, observaciones, sinBolsa, idArticulo, presentacion }) {
  const btn = document.getElementById('op-terminar');
  btn.disabled = true; btn.textContent = 'Cerrando…';

  const litros = document.getElementById('op-litros').value;
  const ancho = document.getElementById('op-ancho').value;
  const largo = document.getElementById('op-largo').value;
  const espesor = document.getElementById('op-espesor').value;

  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({
      action: 'terminar_produccion',
      id_produccion: opTarea.idProduccion,
      millares,
      litros: Number(litros) || '',
      ancho: Number(ancho) || '',
      largo: Number(largo) || '',
      espesor: Number(espesor) || '',
      peso_manga_inicio: inicio,
      peso_tuco: tuco,
      estado_final: document.getElementById('op-estado-final').value,
      observaciones,
      id_articulo: idArticulo || '',
      presentacion: presentacion || '',
      operario: opNombre
    })
  })
    .then((r) => r.json())
    .then((res) => {
      if (res.ok) {
        localStorage.setItem('prod_last_litros', litros);
        localStorage.setItem('prod_last_ancho', ancho);
        localStorage.setItem('prod_last_largo', largo);
        localStorage.setItem('prod_last_espesor', espesor);
        const st = res.stock;
        const lineaStock = st && st.ok
          ? `\n\n✔ Entraron al stock ${Number(st.bolsas).toLocaleString('es-PE')} bolsas de ${st.descripcion} (${st.cliente}) · ${st.idIngreso}`
          : st && !st.ok
            ? `\n\n⚠ La corrida se cerró, pero NO entró al stock: ${st.error}\nAvisa al almacén.`
            : sinBolsa ? '\n\n⚠ No entró al stock (bolsa fuera del catálogo). Avisa al almacén.' : '';
        const tk = res.ticket;
        const lineaTicket = tk && !tk.error
          ? `\n\n🎫 Ticket ${tk.numero}: ${Math.round(tk.producidos * 1000).toLocaleString('es-PE')} de ${Math.round(tk.pedidos * 1000).toLocaleString('es-PE')} bolsas` +
            (tk.completado ? '\n✔ ¡TICKET COMPLETADO!' : ` · faltan ${Math.round(tk.faltan * 1000).toLocaleString('es-PE')}`)
          : '';
        alert(`Tarea cerrada.\nPeso utilizado: ${opKg(res.pesoUtilizado).toFixed(2)} kg\nMerma: ${opKg(res.merma).toFixed(2)} kg (${Number(res.mermaPct).toFixed(1)}%)` +
          (res.duracionMin !== '' && res.duracionMin != null ? `\nTiempo: ${opDuracionTexto(res.duracionMin)}` : '') + lineaStock + lineaTicket);
        opTarea = null;
        detenerReloj();
        refrescarTarea(); // muestra la siguiente manga de su espacio
      } else {
        alert('Error: ' + res.error);
      }
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => { btn.disabled = false; btn.textContent = '■ Terminar y liberar'; });
}

// ---------- Lo terminado hoy ----------
function renderHoy(lista) {
  const cont = document.getElementById('op-hoy');
  if (!cont) return;
  const hoy = new Date().toDateString();
  const deHoy = lista
    .filter((p) => new Date(p.fechaFin || p.fecha).toDateString() === hoy)
    .sort((a, b) => new Date(b.fechaFin || b.fecha) - new Date(a.fechaFin || a.fecha));
  if (!deHoy.length) { cont.innerHTML = '<div class="op-vacio">Todavía no terminas mangas hoy.</div>'; return; }
  const totalKg = deHoy.reduce((s, p) => s + (Number(p.pesoUtilizado) || 0), 0);
  const totalBolsas = deHoy.reduce((s, p) => s + Math.round((Number(p.millares) || 0) * 1000), 0);
  const conTiempo = deHoy.filter((p) => p.duracionMin !== '' && p.duracionMin != null);
  const promedio = conTiempo.length ? conTiempo.reduce((s, p) => s + Number(p.duracionMin), 0) / conTiempo.length : null;
  cont.innerHTML =
    `<div class="op-hoy-resumen">
       <div><span>Mangas</span><b>${deHoy.length}</b></div>
       <div><span>Bolsas</span><b>${totalBolsas.toLocaleString('es-PE')}</b></div>
       <div><span>Kg usados</span><b>${opKg(totalKg).toFixed(2)}</b></div>
       <div><span>Tiempo promedio</span><b>${promedio === null ? '—' : opDuracionTexto(promedio)}</b></div>
     </div>` +
    deHoy.map((p) => `
      <div class="op-item">
        <div class="op-item-info">
          <div class="op-item-titulo">${opEsc(p.idManga)} <span class="op-item-mat">${opEsc(p.idMaterial)}</span></div>
          <div class="op-item-sub">${Math.round((Number(p.millares) || 0) * 1000).toLocaleString('es-PE')} bolsas · ${opKg(p.pesoUtilizado).toFixed(2)} kg · ${opEsc(p.estadoFinal || '')}</div>
          ${p.idArticulo ? `<div class="op-item-bolsa">→ ${opEsc((opArticuloPorId(p.idArticulo) || {}).DESCRIPCION || p.idArticulo)}${p.empaque ? ' · ' + opEsc(p.empaque) : ''}${p.cliente ? ' · ' + opEsc(p.cliente) : ''}</div>` : ''}
        </div>
        <div class="op-item-tiempo">⏱ ${opDuracionTexto(p.duracionMin)}</div>
      </div>`).join('');
}

function formatFechaOp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function actualizarPreviewBolsas() {
  const bolsas = Math.round(Number(document.getElementById('op-millares').value) || 0);
  const el = document.getElementById('op-bolsas-preview');
  if (el) el.textContent = bolsas > 0 ? `= ${bolsas.toLocaleString('es-PE')} bolsas (${(bolsas / 1000).toFixed(3).replace(/\.?0+$/, '')} millares)` : ' ';
}
function soltarTarea() {
  if (!opTarea) return;
  if (!confirm(`¿Soltar la manga ${opTarea.idManga}?\n\nSe cancela esta tarea SIN registrar producción. La manga vuelve a tu espacio (o al almacén si no la habías reservado).\n\nSi ya sellaste algo, NO la sueltes: usa "Terminar y liberar" con estado "No terminado".`)) return;

  const btn = document.getElementById('op-soltar');
  btn.disabled = true; btn.textContent = 'Soltando…';

  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({
      action: 'soltar_produccion',
      id_produccion: opTarea.idProduccion,
      operario: opNombre
    })
  })
    .then((r) => r.json())
    .then((res) => {
      if (res.ok) {
        alert(`Manga ${res.idManga} soltada.`);
        detenerReloj();
        refrescarTarea();
      } else {
        alert('Error: ' + res.error);
      }
    })
    .catch((err) => alert('Error de conexión: ' + err.message))
    .finally(() => { btn.disabled = false; btn.textContent = '↩ Soltar manga (cancelar sin producir)'; });
}
function opCargarMateriales() {
  return fetch(`${API_URL}?action=materia_prima_stock&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((d) => {
      opMatTodos = Array.isArray(d) ? d : [];
      opMateriales = opMatTodos.filter((m) => Number(m.nBovinas) > 0 && Number(m.stockActual) > 0);
    })
    .catch(() => { opMateriales = []; });
}

/* ---------- Producto terminado: qué bolsa salió de la corrida ----------
   El sellador elige primero el cliente y luego la bolsa de ese cliente. Arriba salen las bolsas
   que coinciden con la manga (mismo color, ancho y espesor). Las bolsas entran directo al stock. */
const opNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
const opNum = (x) => {
  const s = String(x == null ? '' : x);
  // Google Sheets convirtió algunos espesores en fecha ("1.8" → 1 de agosto): se recupera día.mes
  const f = s.match(/^\d{4}-(\d{2})-(\d{2})T/);
  if (f) return Number(Number(f[2]) + '.' + Number(f[1]));
  return Number(s.replace(',', '.'));
};

function opArticuloPorId(id) {
  return (opArticulos || []).find((a) => String(a.ID) === String(id)) || null;
}

// "NEGRA(33x0.9)(CF)(B)" / "NEGRO26.5X1(S/F)(B)" → { color:'NEGR', ancho:33, espesor:0.9, cf:'CF' }
function opSpecMaterial(idMaterial) {
  const m = opMatTodos.find((x) => String(x.id) === String(idMaterial));
  const d = opNorm(m ? m.descripcion : '');
  const color = (d.match(/^[A-Z]+/) || [''])[0].slice(0, 4);
  const dims = d.match(/(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)/);
  const cf = /S\s*\/?\s*F/.test(d) ? 'SF' : /C\s*\/?\s*F/.test(d) ? 'CF' : '';
  return dims ? { color, ancho: Number(dims[1]), espesor: Number(dims[2]), cf } : null;
}

function opCoincide(a, spec) {
  if (!spec) return false;
  const cfArt = opNorm(a['C/F']).replace(/[^A-Z]/g, '');
  return opNum(a.ANCHO) === spec.ancho && opNum(a.ESPESOR) === spec.espesor &&
    (!spec.color || opNorm(a.DESCRIPCION).includes(spec.color)) &&
    (!spec.cf || !cfArt || cfArt === spec.cf);
}

// Bolsas por paquete (x10, x100…), del campo PRESENTACION o del final de la descripción
function opPorPaquete(a) {
  const m = (opNorm(a.PRESENTACION) + ' ' + opNorm(a.DESCRIPCION)).match(/X\s?(\d+)\s*$/) || opNorm(a.PRESENTACION).match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}
// Paquetes según el empaque que eligió el sellador (x10 / x100)
function opTextoPaquetes(bolsas) {
  const n = opPresentacion;
  if (!n || !bolsas) return '';
  const paq = Math.floor(bolsas / n), resto = bolsas % n;
  return `${paq.toLocaleString('es-PE')} paquetes x${n}${resto ? ` + ${resto} sueltas` : ''}`;
}
function opPintarPresentacion() {
  document.querySelectorAll('#op-pres [data-pres]').forEach((b) => b.classList.toggle('activo', Number(b.dataset.pres) === opPresentacion));
}

function opCargarArticulos() {
  if (!opArticulos) {
    try { opArticulos = JSON.parse(localStorage.getItem(OP_ART_CACHE) || 'null'); } catch (e) { opArticulos = null; }
  }
  return fetch(`${API_URL}?action=articulos&_=${Date.now()}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((d) => {
      if (!Array.isArray(d)) return;
      opArticulos = d.filter((a) => a.ID !== '' && a.ID != null && opNorm(a.ESTADO) !== 'INACTIVO');
      try { localStorage.setItem(OP_ART_CACHE, JSON.stringify(opArticulos)); } catch (e) {}
    })
    .catch(() => {});
}

let opSpecActual = null;
function opPrepararBolsa(t) {
  const selC = document.getElementById('op-cliente');
  const selA = document.getElementById('op-articulo');
  selA.innerHTML = '<option value="">— Primero elige el cliente —</option>';
  selA.disabled = true;
  selC.value = '';
  opPresentacion = 0;
  opPintarPresentacion();
  document.getElementById('op-bolsa-info').innerHTML = '&nbsp;';
  const pintar = () => {
    if (!document.getElementById('op-cliente')) return;
    opSpecActual = opSpecMaterial(t.idMaterial);
    opPintarClientes();
  };
  if (opArticulos) pintar(); else selC.innerHTML = '<option value="">Cargando clientes…</option>';
  Promise.all([opCargarArticulos(), opMatTodos.length ? null : opCargarMateriales()]).then(pintar);
}

// ---------- Corrida de un ticket: la bolsa viene puesta ----------
function opTicketActual() { return opTarea && opTarea.idTicket ? opTicketDe(opTarea.idTicket) : null; }
function opArticuloTicket() { const tk = opTicketActual(); return tk ? opArticuloPorId(tk.idArticulo) : null; }

function opPrepararTicket(t) {
  const tk = opTicketDe(t.idTicket);
  document.getElementById('op-ticket-titulo').textContent = `🎫 Ticket ${t.idTicket}` + (tk ? ` — ${tk.cliente}` : '');
  opPresentacion = 0;
  document.querySelectorAll('#op-ticket-pres [data-pres]').forEach((x) => x.classList.remove('activo'));
  const pintar = () => {
    if (!document.getElementById('op-ticket-info')) return;
    const a = opArticuloTicket();
    // El empaque sale de la bolsa del catálogo (x10 / x100); si no lo dice, se pregunta
    const porPaq = a ? opPorPaquete(a) : 0;
    if (porPaq) opPresentacion = porPaq;
    document.getElementById('op-ticket-pres-wrap').style.display = a && !porPaq ? '' : 'none';
    if (a) {
      const poner = (id, v) => { if (v !== '' && v != null && !isNaN(opNum(v)) && opNum(v) > 0) document.getElementById(id).value = opNum(v); };
      poner('op-litros', a.LITRAJE); poner('op-ancho', a.ANCHO); poner('op-largo', a.LARGO); poner('op-espesor', a.ESPESOR);
    }
    opPintarInfoTicket();
  };
  const faltaTicket = !tk;
  Promise.all([
    opArticulos ? null : opCargarArticulos(),
    faltaTicket ? fetch(`${API_URL}?action=tickets&operario=${encodeURIComponent(opNombre)}&_=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json()).then((d) => { if (Array.isArray(d)) opTickets = d; }).catch(() => {}) : null
  ]).then(() => {
    const tk2 = opTicketDe(t.idTicket);
    if (tk2) document.getElementById('op-ticket-titulo').textContent = `🎫 Ticket ${t.idTicket} — ${tk2.cliente}`;
    pintar();
  });
  pintar();
}

function opPintarInfoTicket() {
  const info = document.getElementById('op-ticket-info');
  const tk = opTicketActual();
  if (!info || !tk) return;
  const a = opArticuloTicket();
  const bolsas = Math.round(Number(document.getElementById('op-millares').value) || 0);
  const faltan = Math.round(tk.faltan * 1000);
  const paq = opTextoPaquetes(bolsas);
  info.innerHTML = `Bolsa: <b>${opEsc(a ? a.DESCRIPCION : tk.descripcion)}</b> (ID ${opEsc(tk.idArticulo)}) · Faltan ${faltan.toLocaleString('es-PE')} bolsas del ticket` +
    (bolsas > 0 ? `<br>Entran al stock: <b>${bolsas.toLocaleString('es-PE')} bolsas</b>${paq ? ' (' + opEsc(paq) + ')' : ''}` +
      (faltan <= 0 ? ' · el ticket ya llegó a lo pedido'
        : bolsas >= faltan ? ' · <b>con esto se completa el ticket</b>'
        : ` · quedarían ${(faltan - bolsas).toLocaleString('es-PE')}`) : '');
}

function opPintarClientes() {
  const selC = document.getElementById('op-cliente');
  const previo = selC.value;
  const porCliente = {};
  (opArticulos || []).forEach((a) => {
    const c = String(a.CLIENTE || '').trim() || 'SIN CLIENTE';
    if (!porCliente[c]) porCliente[c] = { total: 0, coinciden: 0 };
    porCliente[c].total++;
    if (opCoincide(a, opSpecActual)) porCliente[c].coinciden++;
  });
  const nombres = Object.keys(porCliente).sort((a, b) => a.localeCompare(b, 'es'));
  const conMedida = nombres.filter((c) => porCliente[c].coinciden);
  const otros = nombres.filter((c) => !porCliente[c].coinciden);
  const opt = (c) => `<option value="${opEsc(c)}">${opEsc(c)}${porCliente[c].coinciden ? ` (${porCliente[c].coinciden})` : ''}</option>`;
  selC.innerHTML = '<option value="">— Elige el cliente —</option>' +
    (conMedida.length ? `<optgroup label="Tienen bolsas de esta manga">${conMedida.map(opt).join('')}</optgroup>` : '') +
    `<optgroup label="${conMedida.length ? 'Otros clientes' : 'Clientes'}">${otros.map(opt).join('')}</optgroup>`;
  if (previo && porCliente[previo]) { selC.value = previo; opElegirCliente(); }
}

function opElegirCliente() {
  const cliente = document.getElementById('op-cliente').value;
  const selA = document.getElementById('op-articulo');
  const artPrevio = selA.value;
  document.getElementById('op-bolsa-info').innerHTML = '&nbsp;';
  if (!cliente) { selA.innerHTML = '<option value="">— Primero elige el cliente —</option>'; selA.disabled = true; return; }
  if (!opPresentacion) { selA.innerHTML = '<option value="">— Elige x10 o x100 —</option>'; selA.disabled = true; return; }
  // Bolsas del cliente en ese empaque (las que no tienen empaque en el catálogo también se muestran)
  const delCliente = (opArticulos || []).filter((a) => (String(a.CLIENTE || '').trim() || 'SIN CLIENTE') === cliente &&
    [opPresentacion, 0].includes(opPorPaquete(a)));
  const orden = (a, b) => (opNum(a.LITRAJE) || 0) - (opNum(b.LITRAJE) || 0) || String(a.DESCRIPCION).localeCompare(String(b.DESCRIPCION));
  const coinciden = delCliente.filter((a) => opCoincide(a, opSpecActual)).sort(orden);
  const otras = delCliente.filter((a) => !opCoincide(a, opSpecActual)).sort(orden);
  const valido = (x) => x !== '' && x != null && !isNaN(opNum(x)) && opNum(x) > 0;
  const medida = (a) => [a.ANCHO, a.LARGO].filter(valido).join('×') + (valido(a.ESPESOR) ? ' · ' + opNum(a.ESPESOR) : '');
  const opt = (a) => `<option value="${opEsc(a.ID)}">${opEsc(a.DESCRIPCION)} — ${opEsc(medida(a))}</option>`;
  selA.innerHTML = '<option value="">— Elige la bolsa —</option>' +
    (coinciden.length ? `<optgroup label="Salen de esta manga">${coinciden.map(opt).join('')}</optgroup>` : '') +
    (otras.length ? `<optgroup label="${coinciden.length ? 'Otras medidas de este cliente' : 'Bolsas de este cliente'}">${otras.map(opt).join('')}</optgroup>` : '') +
    (!delCliente.length ? `<option value="" disabled>Este cliente no tiene bolsas x${opPresentacion} en el catálogo</option>` : '') +
    '<option value="__ninguna__">✖ No está en la lista</option>';
  selA.disabled = false;
  // Si se recargó la lista, se conserva lo que ya había elegido; si solo hay una bolsa que coincide, se propone
  if (artPrevio && [...selA.options].some((o) => o.value === artPrevio)) { selA.value = artPrevio; opPintarInfoBolsa(); }
  else if (coinciden.length === 1) { selA.value = String(coinciden[0].ID); opElegirArticulo(); }
}

function opElegirArticulo() {
  const a = opArticuloPorId(document.getElementById('op-articulo').value);
  if (a) {
    // Las medidas de la bolsa elegida llenan los campos (el sellador ya no tiene que escribirlas)
    const poner = (id, v) => { if (v !== '' && v != null && !isNaN(opNum(v))) document.getElementById(id).value = opNum(v); };
    poner('op-litros', a.LITRAJE); poner('op-ancho', a.ANCHO); poner('op-largo', a.LARGO); poner('op-espesor', a.ESPESOR);
  }
  opPintarInfoBolsa();
}

function opPintarInfoBolsa() {
  const info = document.getElementById('op-bolsa-info');
  if (!info) return;
  const id = document.getElementById('op-articulo').value;
  const bolsas = Math.round(Number(document.getElementById('op-millares').value) || 0);
  if (id === '__ninguna__') { info.innerHTML = '⚠ Se registra tu corrida pero <b style="color:#c62828">no entra al stock</b>. Avisa al almacén.'; return; }
  const a = opArticuloPorId(id);
  if (!a) { info.innerHTML = '&nbsp;'; return; }
  const paq = opTextoPaquetes(bolsas);
  info.innerHTML = bolsas > 0
    ? `Entran al stock: <b>${bolsas.toLocaleString('es-PE')} bolsas</b>${paq ? ' (' + opEsc(paq) + ')' : ''} de ${opEsc(a.DESCRIPCION)}`
    : `Bolsa elegida: <b>${opEsc(a.DESCRIPCION)}</b>. Ahora pon la cantidad de bolsas.`;
}

function opSugerir() {
  const input = document.getElementById('op-codigo');
  const box = document.getElementById('op-sugerencias');
  if (!input || !box) return;
  const q = input.value.trim().toUpperCase();
  box.style.display = 'none';
  box.innerHTML = '';
  if (!q) { cargarBovinasOp(); return; }

  const exacto = opMateriales.find((m) => String(m.id).toUpperCase() === q);
  if (exacto) { cargarBovinasOp(); return; }

  const lista = opMateriales
    .filter((m) => String(m.id).toUpperCase().includes(q) || String(m.descripcion || '').toUpperCase().includes(q))
    .sort((a, b) => (String(b.id).toUpperCase().startsWith(q) ? 1 : 0) - (String(a.id).toUpperCase().startsWith(q) ? 1 : 0))
    .slice(0, 8);

  if (!lista.length) {
    box.innerHTML = '<div style="padding:10px; color:#777;">Sin materiales con mangas disponibles</div>';
    box.style.display = 'block';
    return;
  }
  box.innerHTML = lista.map((m) =>
    `<div class="op-sug-item" data-id="${opEsc(m.id)}" style="padding:12px 10px; border-bottom:1px solid #ddd; cursor:pointer; font-size:15px;">
       <b>${opEsc(m.id)}</b> — ${opEsc(m.descripcion || '')} <span style="color:#1a7f37;">· ${m.nBovinas} manga${m.nBovinas > 1 ? 's' : ''}</span>
     </div>`).join('');
  box.style.display = 'block';
  box.querySelectorAll('.op-sug-item').forEach((el) => {
    el.addEventListener('mousedown', (e) => { e.preventDefault(); opElegirMaterial(el.dataset.id); });
    el.addEventListener('touchend', (e) => { e.preventDefault(); opElegirMaterial(el.dataset.id); });
  });
}

function opElegirMaterial(id) {
  document.getElementById('op-codigo').value = id;
  document.getElementById('op-sugerencias').style.display = 'none';
  cargarBovinasOp();
}
