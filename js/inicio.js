// =====================================================
// SECCIÓN: INICIO — resumen del día (v2: franja de indicadores + NC, Parciales, Compras y Kao)
// Junta en una vista lo más importante de cada sección. No tiene datos
// propios: reutiliza la lógica de Contenedores y Reposición y lee las
// mismas fuentes que Traslados y Control de Facturas. Cada tarjeta carga
// por separado, así un error en una no bloquea las demás.
// =====================================================

const InicioSection = (() => {
  const FACTURAS_API = 'https://script.google.com/macros/s/AKfycbxchbWwNZnnx72MF5d_NZockO1XD56He_Ti-nIb3Hx7HLb_0u-gpqRTh0Vy3c23BrXl/exec';
  const TRASLADOS_API = '/api/traslados';
  const DESPACHOS_API = '/api/despachos';   // Parciales y Notas de Crédito
  const POR_EMITIR = ['SOLICITADA', 'PEND_DEVOLUCION', 'EN_BODEGA'];
  const EST_NC = { SOLICITADA: 'Solicitadas', PEND_DEVOLUCION: 'Esperando devolución', EN_BODEGA: 'En bodega', EMITIDA: 'Sin NC en Softland' };
  const MES3 = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const plata = v => '$' + Math.round(Number(v) || 0).toLocaleString('es-CL');
  const millones = v => '$' + (Number(v || 0) / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M';
  const dia = iso => Math.floor(new Date(String(iso).slice(0, 10) + 'T12:00:00') / 864e5);
  const varPct = (a, b) => b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a / b - 1) * 100))}%` : '';
  // barritas simples (sin librería): [{l, v, on}]
  const barras = (arr, fmt = v => nf(v)) => { const mx = Math.max(1, ...arr.map(a => a.v));
    return `<div class="in-cols">${arr.map(a => `<div class="in-col${a.on ? ' on' : ''}" title="${esc(a.l)}: ${fmt(a.v)}"><b>${a.v ? fmt(a.v) : ''}</b><i style="height:${a.v / mx * 100}%"></i><span>${esc(a.l)}</span></div>`).join('')}</div>`; };

  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const BOD_CORTA = { 'SAN FRANCISCO 918': 'SF 918', VIEL: 'Viel', ALDUNATE: 'Aldunate' };

  let root = null;

  // ---------- utilidades ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n, d = 0) => Number(n || 0).toLocaleString('es-CL', { maximumFractionDigits: d });
  const pad = n => String(n).padStart(2, '0');
  const isoLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fCorta = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—';
  const horaAhora = () => new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  function diaHabilAnterior(iso) {
    const d = new Date(iso + 'T12:00:00');
    do { d.setDate(d.getDate() - 1); } while (d.getDay() === 0 || d.getDay() === 6);
    return isoLocal(d);
  }

  const bodCls = b => { const u = String(b || '').toUpperCase(); return u.includes('ALDUNATE') ? 'ald' : u.includes('VIEL') ? 'viel' : ''; };
  const irA = sec => `<button class="in-link" data-ir="${sec}">Ver sección →</button>`;

  function tarjeta(id, icono, titulo, seccion) {
    return `<section class="in-card" id="${id}">
      <header><h3>${icono} ${titulo}</h3>${irA(seccion)}</header>
      <div class="in-body"><p class="in-cargando">Cargando…</p></div>
    </section>`;
  }

  function pintar(id, html) {
    const el = root && root.querySelector(`#${id} .in-body`);
    if (el) el.innerHTML = html;
  }

  function pintarError(id, err) {
    console.error(id, err);
    pintar(id, `<p class="in-err">No se pudo cargar: ${esc(err.message || err)}</p>`);
  }

  // franja superior: valor grande + detalle
  function kpi(id, valor, detalle, cls = '') {
    const el = root && root.querySelector('#' + id); if (!el) return;
    el.className = 'in-kpi' + (cls ? ' ' + cls : '');
    el.querySelector('strong').innerHTML = valor; el.querySelector('small').innerHTML = detalle || '';
  }

  const mini = (label, valor, cls = '') => `<div class="in-mini ${cls}"><strong>${valor}</strong><span>${label}</span></div>`;

  // =====================================================
  // RENDER
  // =====================================================
  function render(container) {
    root = container;
    injectStyles();
    const hoy = new Date();
    const h = hoy.getHours();
    const saludo = h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
    const nombre = (document.querySelector('.user-name')?.textContent || '').trim().split(' ')[0];
    const hoyIso = isoLocal(hoy);

    // Redibujo (datos nuevos en segundo plano o botón Actualizar): si el Inicio ya está en pantalla,
    // no se vuelve a armar ni se pone "Cargando…"; solo se refrescan los datos encima de lo que ya se ve.
    if (container.querySelector(':scope > .in #in-grid')) {
      const hora = container.querySelector('#in-hora');
      if (hora) hora.textContent = 'actualizado a las ' + horaAhora();
      cargarTodo(hoyIso);
      return;
    }

    root.innerHTML = `
      <div class="in">
        <div class="in-head">
          <div>
            <h1>${saludo}${nombre ? ', ' + esc(nombre) : ''}</h1>
            <p>Resumen del ${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES[hoy.getMonth()]} · <span id="in-hora">actualizado a las ${horaAhora()}</span></p>
          </div>
          <button class="btn-outline" id="in-actualizar" type="button">🔄 Actualizar</button>
        </div>
        <div class="in-kpis" id="in-kpis">
          ${[['k-cont', '📦', 'Contenedores hoy', 'cola-contenedores'], ['k-repo', '🔄', 'Traslados sugeridos', 'reposicion'], ['k-fact', '🧾', 'Despachos ingresados hoy', 'control-facturas'],
             ['k-nc', '↩️', 'NC por emitir', 'notas-credito'], ['k-par', '📋', 'Parciales abiertos', 'parciales'], ['k-comp', '🛒', 'Compras del mes', 'compras-nacionales']]
            .map(([id, ic, l, sec]) => `<button class="in-kpi" id="${id}" data-ir="${sec}"><span class="in-kpi-ic">${ic}</span><div><strong>…</strong><span>${l}</span><small></small></div></button>`).join('')}
        </div>
        <div class="in-grid" id="in-grid">
          <div class="in-colm">
            ${tarjeta('in-cont', '📦', 'Importaciones', 'cola-contenedores')}
            ${tarjeta('in-repo', '🔄', 'Reposición sugerida', 'reposicion')}
            ${tarjeta('in-nc', '↩️', 'Notas de crédito', 'notas-credito')}
            ${tarjeta('in-tras', '🚚', 'Traslados', 'traslados')}
          </div>
          <div class="in-colm">
            ${tarjeta('in-fact', '🧾', 'Despachos', 'control-facturas')}
            ${tarjeta('in-par', '📋', 'Despachos parciales', 'parciales')}
            ${tarjeta('in-comp', '🛒', 'Compras nacionales', 'compras-nacionales')}
            ${tarjeta('in-kao', '🧪', 'Producción Kao', 'produccion-kao')}
          </div>
        </div>
      </div>`;

    root.querySelector('#in-actualizar').addEventListener('click', () => render(container));
    root.querySelector('.in').addEventListener('click', e => {
      const b = e.target.closest('[data-ir]');
      if (b) document.querySelector(`.nav-item[data-section="${b.dataset.ir}"]`)?.click();
    });

    cargarTodo(hoyIso);
  }

  function cargarTodo(hoyIso) {
    cargarContenedores().catch(err => pintarError('in-cont', err));
    cargarReposicion().catch(err => pintarError('in-repo', err));
    cargarTraslados(hoyIso).catch(err => pintarError('in-tras', err));
    cargarFacturas(hoyIso).catch(err => pintarError('in-fact', err));
    cargarNC(hoyIso).catch(err => { pintarError('in-nc', err); kpi('k-nc', '—', ''); });
    cargarParciales(hoyIso).catch(err => { pintarError('in-par', err); kpi('k-par', '—', ''); });
    cargarCompras(hoyIso).catch(err => { pintarError('in-comp', err); kpi('k-comp', '—', ''); });
    cargarKao(hoyIso).catch(err => pintarError('in-kao', err));
  }

  // ---------- Contenedores ----------
  async function cargarContenedores() {
    const g = await ContendedoresSection.obtenerResumen();
    const atrasados = g.hoy.filter(r => r.tagCls === 'late');
    const hoyAntes = g.hoy.filter(r => r.tagCls !== 'late');
    const manana = g.dias.filter(r => r.tagCls === 'next');
    const porInformar = g.dias.filter(r => r.tagCls === 'pend');
    // recepcionados hoy: se quedan en la lista, en verde
    const listos = (g.hoyOk || []).slice().sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
    const delDia = hoyAntes.length + listos.length;

    const item = (r, extra = '') => `<li class="in-cont-item${r.__ok ? ' in-ok' : bodCls(r.bodega) ? ' in-b-' + bodCls(r.bodega) : ''}">
        <b>${esc(r.contenedor)}</b>${extra}
        <span>${r.hora ? esc(r.hora) + ' · ' : ''}${esc(r.material || '')} · ${esc(r.bodega || 'sin bodega')}</span>
      </li>`;

    const lista = (titulo, arr, extra) => arr.length
      ? `<h4>${titulo}</h4><ul class="in-list">${arr.map(r => item(r, extra ? extra(r) : '')).join('')}</ul>` : '';

    kpi('k-cont', listos.length ? `${listos.length}/${delDia}` : nf(hoyAntes.length + atrasados.length),
      atrasados.length ? `${atrasados.length} atrasados` : listos.length ? `recepcionados · ${hoyAntes.length} por llegar` : `${manana.length} mañana`, atrasados.length ? 'bad' : '');
    pintar('in-cont', `
      <div class="in-minis">
        ${mini('Hoy antes de ' + g.horaLimite, delDia)}
        ${listos.length ? mini('Recepcionados', `${listos.length}/${delDia}`, 'ok') : ''}
        ${mini('Mañana', manana.length)}
        ${mini('Por informar', porInformar.length, porInformar.length ? 'warn' : '')}
        ${atrasados.length ? mini('Atrasados', atrasados.length, 'bad') : ''}
      </div>
      ${lista('Atrasados', atrasados, () => ' <em class="tag-late">atrasado</em>')}
      ${delDia ? `<h4>Llegan hoy</h4><ul class="in-list">${hoyAntes.map(r => item(r)).join('')}${listos.map(r => item({ ...r, __ok: true }, ` <em class="tag-ok">✅ N° ${esc(r.n)}</em>`)).join('')}</ul>` : ''}
      ${!delDia && !atrasados.length ? '<p class="in-vacio">No hay contenedores para hoy antes de las ' + g.horaLimite + '.</p>' : ''}
      ${lista('Mañana', manana.slice(0, 6))}
      ${manana.length > 6 ? `<p class="in-mas">y ${manana.length - 6} más…</p>` : ''}`);
  }

  // ---------- Reposición ----------
  async function cargarReposicion() {
    const { filas, origen } = await ReposicionSection.analisisParaInicio();
    const resueltas = filas.filter(f => f.resuelto);
    const porRuta = {};
    resueltas.forEach(f => {
      const k = `${BOD_CORTA[f.origenLabel] || f.origenLabel} → ${BOD_CORTA[f.destinoLabel] || f.destinoLabel}`;
      porRuta[k] = (porRuta[k] || 0) + 1;
    });
    // Más urgentes: el destino con menos stock primero
    const urgentes = [...resueltas].sort((a, b) => a.stockDestino - b.stockDestino || b.cantidad - a.cantidad).slice(0, 6);

    kpi('k-repo', nf(resueltas.length), urgentes.filter(f => f.stockDestino <= 0).length ? `${urgentes.filter(f => f.stockDestino <= 0).length} sin stock en destino` : '', resueltas.length ? 'warn' : 'ok');
    pintar('in-repo', `
      <p class="in-sub">${esc(origen)}</p>
      <div class="in-minis">
        ${mini('Traslados sugeridos', nf(resueltas.length), resueltas.length ? 'ok' : '')}
        ${Object.entries(porRuta).sort((a, b) => b[1] - a[1]).map(([k, v]) => mini(k, nf(v))).join('')}
      </div>
      ${urgentes.length ? `<h4>Más urgentes</h4>
        <ul class="in-list">${urgentes.map(f => `<li>
          <b>${esc(f.codigo)}</b> <span class="in-nombre">${esc(f.nombre)}</span>
          <span>${esc(BOD_CORTA[f.origenLabel] || f.origenLabel)} → ${esc(BOD_CORTA[f.destinoLabel] || f.destinoLabel)}: <strong>${nf(f.cantidad, 2)} ${esc(f.unidad)}</strong> · stock destino ${nf(f.stockDestino, 2)}</span>
        </li>`).join('')}</ul>` : '<p class="in-vacio">Sin traslados sugeridos por ahora.</p>'}`);
  }

  // ---------- Traslados ----------
  async function cargarTraslados(hoyIso) {
    const r = await fetch(TRASLADOS_API, { cache: 'no-store' });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error || 'Respuesta inválida');
    const guias = d.guias || [];
    if (!guias.length) { pintar('in-tras', '<p class="in-vacio">Todavía no llegan guías desde Softland.</p>'); return; }

    const ultima = guias.reduce((m, g) => g.fecha > m ? g.fecha : m, '');
    const ayerIso = diaHabilAnterior(hoyIso);
    const delDia = iso => guias.filter(g => g.fecha === iso);
    const gHoy = delDia(hoyIso), gAyer = delDia(ayerIso);
    const rutas = arr => {
      const m = {};
      arr.forEach(g => { const k = `${g.origen} → ${g.destino}`; m[k] = (m[k] || 0) + 1; });
      return Object.entries(m).sort((a, b) => b[1] - a[1]);
    };
    const desactualizado = ultima < ayerIso;
    const bloque = (titulo, arr) => `<h4>${titulo} · ${nf(arr.length)} guías</h4>` +
      (arr.length ? `<div class="in-chips">${rutas(arr).map(([k, v]) => `<span>${esc(k)} <b>${v}</b></span>`).join('')}</div>` : '<p class="in-vacio">Sin guías registradas.</p>');

    // últimos 10 días hábiles
    const habiles = []; let d0 = hoyIso; const esHabil = iso => ![0, 6].includes(new Date(iso + 'T12:00:00').getDay());
    if (esHabil(d0)) habiles.push(d0); while (habiles.length < 10) { d0 = diaHabilAnterior(d0); habiles.unshift(d0); }
    habiles.sort();
    pintar('in-tras', `
      ${desactualizado ? `<p class="in-warn">⚠️ La última guía en Softland es del ${fCorta(ultima)}.</p>` : `<p class="in-sub">Directo desde Softland · última guía ${fCorta(ultima)}</p>`}
      <h4>Guías por día · últimos 10 días hábiles</h4>
      ${barras(habiles.map(x => ({ l: fCorta(x), v: delDia(x).length, on: x === hoyIso })))}
      ${bloque('Hoy', gHoy)}
      ${bloque('Día hábil anterior (' + fCorta(ayerIso) + ')', gAyer)}`);
  }

  // ---------- Facturas ----------
  async function cargarFacturas(hoyIso) {
    const r = await fetch(`${FACTURAS_API}?action=listado`);
    const d = await r.json();
    if (!d.ok) throw new Error(d.error || 'Respuesta inválida');
    const regs = d.registros || [];
    const hoy = regs.filter(x => x.fechaISO === hoyIso);
    const porTipo = {};
    hoy.forEach(x => String(x.proceso || 'Normal').split(',').map(s => s.trim()).filter(Boolean).forEach(t => { porTipo[t] = (porTipo[t] || 0) + 1; }));

    const ayer = regs.filter(x => x.fechaISO === diaHabilAnterior(hoyIso)).length;
    kpi('k-fact', nf(hoy.length), `${ayer} el día hábil anterior`);
    pintar('in-fact', `
      <div class="in-minis">
        ${mini('Ingresadas hoy', nf(hoy.length), hoy.length ? 'ok' : '')}
        ${Object.entries(porTipo).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => mini(k.charAt(0) + k.slice(1).toLowerCase(), v)).join('')}
      </div>
      <h4>Últimas ingresadas</h4>
      ${regs.length ? `<ul class="in-list">${regs.slice(0, 5).map(x => `<li><b>N° ${esc(x.numero)}</b>
        <span>${esc(x.fecha)}${x.hora ? ' · ' + esc(x.hora) : ''}${x.observacion ? ' · ' + esc(x.observacion) : ''}</span></li>`).join('')}</ul>` : '<p class="in-vacio">Sin registros.</p>'}`);
  }

  // ---------- Notas de crédito ----------
  async function cargarNC(hoyIso) {
    const [d, sf] = await Promise.all([
      fetch(`${DESPACHOS_API}?m=nc`, { cache: 'no-store' }).then(r => r.json()),
      fetch('/api/guia?lista=nc', { cache: 'no-store' }).then(r => r.json()).catch(() => null)]);
    if (!d.ok) throw new Error(d.error || 'Respuesta inválida');
    const notas = (d.notas || []).filter(n => n.estado !== 'ANULADA');
    // igual que en Notas de Crédito: "emitida" en la web pero sin NC en Softland también cuenta como por emitir
    const conNc = new Set(sf && sf.ok ? (sf.filas || sf.nc || []).map(f => String(f[2]) + String(f[3]).trim()) : []);
    const sinSf = n => !!(sf && sf.ok) && n.estado === 'EMITIDA' && String(n.fechaEmision || n.fechaSolicitud || '') >= '2025-01-01'
      && !conNc.has('F' + String(n.docNum).trim()) && !conNc.has('B' + String(n.docNum).trim());
    const pend = notas.filter(n => POR_EMITIR.includes(n.estado) || sinSf(n));
    const edad = n => Math.max(0, dia(hoyIso) - dia(n.fechaSolicitud || hoyIso));
    const viejas = pend.filter(n => edad(n) > 5).sort((a, b) => edad(b) - edad(a));
    const mes = hoyIso.slice(0, 7);
    const emitMes = notas.filter(n => n.estado === 'EMITIDA' && String(n.fechaEmision || '').startsWith(mes));
    const solMes = notas.filter(n => String(n.fechaSolicitud || '').startsWith(mes));
    const porEst = {}; pend.forEach(n => { porEst[n.estado] = (porEst[n.estado] || 0) + 1; });
    const ORDEN_EST = [...POR_EMITIR, 'EMITIDA'];
    kpi('k-nc', nf(pend.length), viejas.length ? `${viejas.length} con más de 5 días` : 'al día', viejas.length ? 'bad' : pend.length ? 'warn' : 'ok');
    pintar('in-nc', `
      <div class="in-minis">
        ${mini('Por emitir', nf(pend.length), pend.length ? 'warn' : 'ok')}
        ${viejas.length ? mini('Más de 5 días', nf(viejas.length), 'bad') : ''}
        ${mini('Solicitadas este mes', nf(solMes.length))}
        ${mini('Emitidas este mes', nf(emitMes.length), 'ok')}
      </div>
      ${pend.length ? `<div class="in-chips in-mt">${ORDEN_EST.filter(e => porEst[e]).map(e => `<span>${EST_NC[e]} <b>${porEst[e]}</b></span>`).join('')}</div>` : ''}
      ${viejas.length ? `<h4>Para analizar (más antiguas)</h4><ul class="in-list">${viejas.slice(0, 5).map(n => `<li class="in-warnli"><b>${esc(n.docTipo === 'Boleta' ? 'B' : 'F')} ${esc(n.docNum)}</b> <span class="in-nombre">${esc(n.cliente || '')}</span>
        <span>${esc(EST_NC[n.estado] || n.estado)} · ${edad(n)} días · ${esc(n.bodega || '')}${n.motivo ? ' · ' + esc(n.motivo) : ''}</span></li>`).join('')}</ul>` : '<p class="in-vacio">Ninguna lleva más de 5 días sin emitir. 👍</p>'}`);
  }

  // ---------- Despachos parciales ----------
  async function cargarParciales(hoyIso) {
    const d = await (await fetch(DESPACHOS_API, { cache: 'no-store' })).json();
    if (!d.ok) throw new Error(d.error || 'Respuesta inválida');
    const ps = d.parciales || [];
    const ab = ps.filter(p => p.estado === 'ABIERTO');
    const atr = ab.filter(p => p.compromiso && dia(p.compromiso) < dia(hoyIso)).sort((a, b) => dia(a.compromiso) - dia(b.compromiso));
    const prox = ab.filter(p => p.compromiso && dia(p.compromiso) >= dia(hoyIso) && dia(p.compromiso) - dia(hoyIso) <= 3);
    const pct = p => { const fac = (p.lineas || []).reduce((s, l) => s + (Number(l.cantidad) || 0), 0); let ent = 0; (p.entregas || []).forEach(e => { try { Object.values(JSON.parse(e.cantidades || '{}')).forEach(v => { ent += Number(v) || 0; }); } catch (_) {} }); return fac ? Math.min(100, Math.round(ent / fac * 100)) : 0; };
    kpi('k-par', nf(ab.length), atr.length ? `${atr.length} atrasados` : prox.length ? `${prox.length} vencen en 3 días` : 'sin atrasos', atr.length ? 'bad' : '');
    const item = p => `<li class="${atr.includes(p) ? 'in-badli' : ''}"><b>F ${esc(p.factura)}</b> <span class="in-nombre">${esc(p.cliente || '')}</span>
      <span>${p.compromiso ? 'Compromiso ' + fCorta(p.compromiso) : 'Sin compromiso'} · ${esc(p.bodega || '')} · ${pct(p)}% entregado</span><div class="in-prog"><i style="width:${pct(p)}%"></i></div></li>`;
    pintar('in-par', `
      <div class="in-minis">
        ${mini('Abiertos', nf(ab.length))}
        ${mini('Atrasados', nf(atr.length), atr.length ? 'bad' : 'ok')}
        ${mini('Vencen en 3 días', nf(prox.length), prox.length ? 'warn' : '')}
      </div>
      ${atr.length ? `<h4>Atrasados</h4><ul class="in-list">${atr.slice(0, 5).map(item).join('')}</ul>` : ''}
      ${prox.length ? `<h4>Próximos a vencer</h4><ul class="in-list">${prox.slice(0, 4).map(item).join('')}</ul>` : ''}
      ${!atr.length && !prox.length ? '<p class="in-vacio">Sin parciales atrasados ni por vencer.</p>' : ''}`);
  }

  // ---------- Compras nacionales ----------
  async function cargarCompras(hoyIso) {
    const d = await (await fetch('/api/guia?recepciones=02', { cache: 'no-store' })).json();
    if (!d.ok) throw new Error(d.error || 'Respuesta inválida');
    const docs = (d.docs || []).filter(x => x.estado !== 'Nula');
    const ym = hoyIso.slice(0, 7), [y, m] = ym.split('-').map(Number);
    const ymAnt = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`, ymAA = `${y - 1}-${pad(m)}`;
    const delMes = k => docs.filter(x => String(x.fecha).startsWith(k));
    const sum = l => l.reduce((a, x) => a + (Number(x.total) || 0), 0);
    const act = delMes(ym), tot = sum(act), totAnt = sum(delMes(ymAnt)), totAA = sum(delMes(ymAA));
    const prov = {}; act.forEach(x => { prov[x.origen] = (prov[x.origen] || 0) + (Number(x.total) || 0); });
    const ult6 = []; for (let i = 5; i >= 0; i--) { const dd = new Date(y, m - 1 - i, 1); ult6.push(`${dd.getFullYear()}-${pad(dd.getMonth() + 1)}`); }
    kpi('k-comp', millones(tot), totAA ? `${varPct(tot, totAA)} vs ${MES3[m - 1].toLowerCase()} ${y - 1}` : `${act.length} recepciones`);
    pintar('in-comp', `
      <div class="in-minis">
        ${mini('Compras de ' + MESES[m - 1], millones(tot))}
        ${mini('Recepciones', nf(act.length))}
        ${totAnt ? mini('vs mes anterior', varPct(tot, totAnt), tot >= totAnt ? 'warn' : 'ok') : ''}
        ${totAA ? mini('vs ' + MES3[m - 1].toLowerCase() + ' ' + (y - 1), varPct(tot, totAA), tot >= totAA ? 'warn' : 'ok') : ''}
      </div>
      <h4>Últimos 6 meses</h4>
      ${barras(ult6.map(k => ({ l: MES3[Number(k.slice(5)) - 1], v: sum(delMes(k)), on: k === ym })), millones)}
      ${Object.keys(prov).length ? `<h4>Principales proveedores del mes</h4><ul class="in-list">${Object.entries(prov).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `<li><b>${esc(k)}</b><span>${plata(v)} · ${tot ? Math.round(v / tot * 100) : 0}% del mes</span></li>`).join('')}</ul>` : '<p class="in-vacio">Sin recepciones este mes.</p>'}`);
  }

  // ---------- Producción Kao ----------
  async function cargarKao(hoyIso) {
    // Si la planilla de Kao falla o tarda, se usa la copia que guarda la sección Kao en este navegador
    let d = null, copia = '';
    try { const t = await (await fetch('/api/kao', { cache: 'no-store' })).text(); d = JSON.parse(t); if (!d.ok) throw new Error(d.error || 'Respuesta inválida'); }
    catch (err) {
      const c = (() => { try { return JSON.parse(localStorage.getItem('wl_kao_cache_v1') || 'null'); } catch (_) { return null; } })();
      if (!c || !c.D) throw new Error('La planilla de Kao no respondió. Intenta con 🔄 Actualizar.');
      d = c.D; copia = new Date(c.at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    }
    const ps = (d.producciones || []).slice();
    const fecha = p => (p.fecha instanceof Date ? isoLocal(p.fecha) : String(p.fecha)).slice(0, 10);
    // Producciones de Softland (guías E-10) que aún no se agregan a la planilla: la sección Kao las guarda
    // recién al abrirla, así que aquí se suman para que el Inicio muestre lo de hoy sin tener que entrar a Kao.
    try {
      const desde = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
      const r = await (await fetch('/api/guia?recepciones=10&desde=' + desde, { cache: 'no-store' })).json();
      if (r.ok) {
        const num = v => { const n = typeof v === 'number' ? v : Number(String(v).replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
        const codigos = new Set((d.colores || []).map(c => c.codigo).filter(Boolean));
        const ya = new Set(ps.map(p => [p.folio, p.codigo, num(p.kg)].join('|')));
        (r.docs || []).filter(x => x.estado !== 'Nula').forEach(x => (x.lineas || []).forEach(l => {
          const it = { fecha: String(x.fecha).slice(0, 10), folio: String(x.folio), codigo: String(l.codigo), descripcion: l.descripcion, kg: Number(l.cantidad) || 0, cliente: '' };
          const k = [it.folio, it.codigo, num(it.kg)].join('|');
          if (codigos.has(it.codigo) && !ya.has(k)) { ya.add(k); ps.push(it); }
        }));
      }
    } catch (_) { /* sin Softland: se muestra solo la planilla */ }
    const ym = hoyIso.slice(0, 7), [y, m] = ym.split('-').map(Number);
    const ymAnt = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
    const delMes = k => ps.filter(p => fecha(p).startsWith(k));
    const kg = l => l.reduce((a, p) => a + (Number(p.kg) || 0), 0);
    const act = delMes(ym), ant = delMes(ymAnt);
    const ult6 = []; for (let i = 5; i >= 0; i--) { const dd = new Date(y, m - 1 - i, 1); ult6.push(`${dd.getFullYear()}-${pad(dd.getMonth() + 1)}`); }
    const nombre = {}; (d.colores || []).forEach(c => { nombre[c.codigo] = c.nombre; });
    const ultimas = ps.slice().sort((a, b) => fecha(b).localeCompare(fecha(a))).slice(0, 4);
    const ords = (d.ordenes || []).filter(o => ['pendiente', 'produccion'].includes(o.estado));
    pintar('in-kao', `${copia ? `<p class="in-sub">⚠️ Mostrando la copia de las ${copia} (la planilla no respondió)</p>` : ''}
      <div class="in-minis">
        ${mini('Kg en ' + MESES[m - 1], nf(kg(act)))}
        ${mini('Producciones', nf(act.length))}
        ${kg(ant) ? mini('vs mes anterior', varPct(kg(act), kg(ant)), kg(act) >= kg(ant) ? 'ok' : 'warn') : ''}
        ${mini('Órdenes abiertas', nf(ords.length), ords.length ? 'warn' : '')}
      </div>
      <h4>Kg por mes · últimos 6 meses</h4>
      ${barras(ult6.map(k => ({ l: MES3[Number(k.slice(5)) - 1], v: kg(delMes(k)), on: k === ym })))}
      ${ultimas.length ? `<h4>Últimas producciones</h4><ul class="in-list">${ultimas.map(p => `<li><b>${esc(nombre[p.codigo] || p.descripcion || p.codigo)}</b><span>${fCorta(fecha(p))} · ${nf(p.kg, 1)} kg${p.cliente ? ' · ' + esc(p.cliente) : ''}</span></li>`).join('')}</ul>` : ''}`);
  }

  // =====================================================
  // ESTILOS
  // =====================================================
  function injectStyles() {
    if (document.getElementById('in-styles')) return;
    const s = document.createElement('style');
    s.id = 'in-styles';
    s.textContent = `
      .in-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:18px}
      .in-head h1{margin:0;font-size:22px}
      .in-head p{margin:4px 0 0;color:#6b7280;font-size:13px}
      .in-grid{display:flex;gap:16px;align-items:flex-start}.in-colm{flex:1 1 0;min-width:0}
      .in-card{background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:16px 18px;min-width:0;margin:0 0 16px;display:block;width:100%;box-sizing:border-box;border-top:3px solid #e5e7eb}
      #in-cont{border-top-color:#0891b2}#in-repo{border-top-color:#2563eb}#in-nc{border-top-color:#dc2626}#in-tras{border-top-color:#ea580c}
      #in-fact{border-top-color:#16a34a}#in-par{border-top-color:#9333ea}#in-comp{border-top-color:#0d9488}#in-kao{border-top-color:#4f46e5}
      .in-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin-bottom:18px}
      .in-kpi{display:flex;gap:10px;align-items:flex-start;text-align:left;background:#fff;border:0;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:12px 14px;cursor:pointer;font:inherit;color:inherit;border-left:4px solid #cbd5e1;transition:transform .1s}
      .in-kpi:hover{transform:translateY(-1px);box-shadow:0 3px 8px rgba(0,0,0,.1)}
      .in-kpi-ic{font-size:20px;line-height:1.2}
      .in-kpi strong{display:block;font-size:22px;line-height:1.1}
      .in-kpi span{display:block;font-size:12px;color:#6b7280;margin-top:2px}
      .in-kpi small{display:block;font-size:11.5px;color:#6b7280;margin-top:3px}
      .in-kpi.ok{border-left-color:#16a34a}.in-kpi.warn{border-left-color:#f59e0b}.in-kpi.bad{border-left-color:#dc2626}.in-kpi.bad small{color:#b91c1c;font-weight:600}
      .in-cols{display:flex;gap:6px;align-items:flex-end;height:110px;padding-top:4px}
      .in-col{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;min-width:0}
      .in-col i{display:block;width:70%;background:#c7d2fe;border-radius:4px 4px 0 0;min-height:2px}
      .in-col.on i{background:#4f46e5}
      .in-col b{font-size:10.5px;color:#374151;margin-bottom:2px;white-space:nowrap}
      .in-col span{font-size:10.5px;color:#6b7280;margin-top:3px;white-space:nowrap}
      .in-mt{margin-top:10px}
      .in-list li.in-warnli{background:#fffbeb;border-left-color:#f59e0b}
      .in-list li.in-badli{background:#fef2f2;border-left-color:#dc2626}
      .in-prog{height:4px;background:#e5e7eb;border-radius:2px;margin-top:5px;overflow:hidden}.in-prog i{display:block;height:100%;background:#9333ea}
      .in-card header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
      .in-card h3{margin:0;font-size:16px}
      .in-card h4{margin:14px 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#6b7280}
      .in-link{background:none;border:0;color:#2563eb;font-weight:600;font-size:13px;cursor:pointer;padding:4px}
      .in-link:hover{text-decoration:underline}
      .in-cargando,.in-vacio,.in-mas{color:#9ca3af;font-size:13px;margin:6px 0}
      .in-err{color:#b91c1c;font-size:13px}
      .in-warn{background:#fef3c7;color:#92400e;border-radius:8px;padding:8px 10px;font-size:13px;margin:0 0 6px}
      .in-sub{color:#6b7280;font-size:12px;margin:0 0 8px}
      .in-minis{display:flex;flex-wrap:wrap;gap:8px}
      .in-mini{background:#f5f7fa;border-radius:8px;padding:8px 12px;min-width:90px}
      .in-mini strong{display:block;font-size:20px}
      .in-mini span{display:block;font-size:11px;color:#6b7280}
      .in-mini.ok strong{color:#15803d}.in-mini.warn strong{color:#b45309}.in-mini.bad strong{color:#b91c1c}
      .in-list{list-style:none;margin:0;padding:0}
      .in-list li{padding:7px 10px;border-radius:8px;background:#f9fafb;margin-bottom:5px;font-size:13px;border-left:4px solid transparent}
      .in-list li span{display:block;color:#6b7280;font-size:12px;margin-top:1px}
      .in-list li .in-nombre{display:inline;color:#374151;font-size:12px}
      .in-list li strong{color:#1f2937}
      .in-b-ald{background:#fce7f3 !important;border-left-color:#ec4899 !important}
      .in-b-viel{background:#fef9c3 !important;border-left-color:#eab308 !important}
      .in-ok{background:#dcfce7 !important;border-left-color:#16a34a !important}
      .in-ok b{color:#166534}
      .tag-ok{font-style:normal;background:#bbf7d0;color:#166534;border-radius:8px;padding:1px 7px;font-size:11px;margin-left:4px;font-weight:600}
      .tag-late{font-style:normal;background:#fee2e2;color:#b91c1c;border-radius:8px;padding:1px 7px;font-size:11px;margin-left:4px}
      .in-chips{display:flex;flex-wrap:wrap;gap:6px}
      .in-chips span{background:#eef2ff;color:#3730a3;border-radius:999px;padding:3px 10px;font-size:12px}
      @media (max-width:1300px){.in-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}
      @media (max-width:900px){.in-grid{flex-direction:column;gap:0}.in-colm{width:100%}}
      @media (max-width:600px){.in-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media (max-width:700px){.in-head h1{font-size:19px}.in-card{padding:14px}.in-mini{flex:1 1 40%}}
    `;
    document.head.appendChild(s);
  }

  return { render };
})();
