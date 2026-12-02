// =====================================================
// GUÍAS DE ENTRADA DE IMPORTACIÓN (Softland, concepto 10 "Producto Terminado de Producción a Bodega")
// Fuente: /api/guia?recepciones=10 (mismo origen que Producción Kao).
// Cruce: N° de GE del Excel de Importaciones (columna GE°) = folio de la guía en Softland.
// Se usa en Control Importaciones (ver la GE) y en Packing Lists (armar el PL desde la GE).
// =====================================================
const GESoftland = (() => {
  let docs = null;          // documentos cargados (concepto 10)
  let docs02 = null;        // respaldo: guías de recepción concepto 02 "Compra con Factura" (todo el historial)
  let cargando02 = null;
  let desdeCargado = null;  // '' = todo el historial; 'YYYY-MM-DD' = desde esa fecha
  let cargando = null;
  let tplP = null;
  let visor = null;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (v, d = 0) => (v === null || v === '' || v === undefined || isNaN(v)) ? '' : Number(v).toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fLarga = iso => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
  const soloNum = v => String(v ?? '').replace(/\D/g, '').replace(/^0+/, '');
  // "51406" · "51406, 51407" · "51406/51407" -> ['51406', '51407'] · "1657-58" -> ['1657', '1658']
  const listaGE = ge => String(ge ?? '').split(/[,/;\s]+/).flatMap(p => {
    const m = p.match(/^(\d+)-(\d+)$/);
    if (!m) return [soloNum(p)];
    const fin = m[2].length < m[1].length ? m[1].slice(0, m[1].length - m[2].length) + m[2] : m[2];
    return +fin > +m[1] && +fin - +m[1] < 10 ? Array.from({ length: +fin - +m[1] + 1 }, (_, i) => String(+m[1] + i)) : [soloNum(m[1]), soloNum(fin)];
  }).filter(Boolean);

  // ¿Lo ya cargado alcanza para "desde"?
  const cubre = desde => docs && (desdeCargado === '' || (desde && desde >= desdeCargado));

  // desde: 'YYYY-MM-DD' para traer solo lo reciente; '' para todo el historial
  async function cargar(desde = '') {
    if (cubre(desde)) return docs;
    if (cargando) { await cargando; if (cubre(desde)) return docs; }
    cargando = (async () => {
      const url = '/api/guia?recepciones=10' + (desde ? '&desde=' + desde : '');
      const r = await fetch(url, { cache: 'no-store' });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || 'No se pudieron leer las guías de Softland');
      docs = (d.docs || []).filter(x => x.estado !== 'Nula');
      desdeCargado = desde;
    })();
    try { await cargando; } finally { cargando = null; }
    return docs;
  }

  // Respaldo: algunas GE de importación no son concepto 10 (ej. las que van directo a cliente o a otra bodega)
  async function cargar02() {
    if (docs02) return docs02;
    if (!cargando02) cargando02 = fetch('/api/guia?recepciones=02', { cache: 'no-store' }).then(r => r.json()).then(d => {
      if (!d.ok) throw new Error(d.error || 'No se pudieron leer las guías de compra de Softland');
      docs02 = (d.docs || []).filter(x => x.estado !== 'Nula').map(x => ({ ...x, concepto: '02' }));
      return docs02;
    }).finally(() => { cargando02 = null; });
    return cargando02;
  }

  // Busca la guía de un N° de GE. Si hay más de un folio igual (distintas bodegas),
  // prefiere la de la misma bodega y la de fecha más cercana a la llegada.
  function buscar(ge, row) {
    if (!docs && !docs02) return null;
    const n = soloNum(ge); if (!n) return null;
    let cand = (docs || []).filter(x => soloNum(x.folio) === n);
    if (!cand.length && docs02) cand = docs02.filter(x => soloNum(x.folio) === n);
    if (cand.length <= 1) return cand[0] || null;
    const bod = String(row && row.bodega || '').toUpperCase();
    const ref = String(row && (row.llegada || row.eta) || '');
    const dias = f => ref && f ? Math.abs(Date.parse(String(f).slice(0, 10)) - Date.parse(ref)) / 864e5 : 9999;
    const pts = x => (bod && String(x.bodega || '').toUpperCase().includes(bod.split(' ')[0]) ? 1000 : 0) - Math.min(dias(x.fecha), 999);
    return cand.slice().sort((a, b) => pts(b) - pts(a))[0];
  }
  const buscarTodas = row => listaGE(row && row.ge).map(g => buscar(g, row)).filter(Boolean);

  // ---------- Packing list desde la GE ----------
  // Líneas en el formato de Packing Lists: [cod, prod, nPallet, kg, bultos, unXbulto, cantidad, vb, costo]
  // kg = cantidad × peso unitario del producto (data/productos-pesos.json) cuando se conoce.
  let pesos = null;
  async function cargarPesos() {
    if (pesos) return pesos;
    try { const d = await fetch('data/productos-pesos.json').then(r => r.json()); pesos = d.productos || {}; }
    catch (_) { pesos = {}; }
    return pesos;
  }
  function lineasPL(guias) {
    const out = [];
    guias.forEach(doc => (doc.lineas || []).forEach(l => {
      const cant = Number(l.cantidad) || 0;
      const p = pesos && pesos[String(l.codigo).trim()];
      const kg = p && cant ? Math.round(cant * p * 1000) / 1000 : null;
      out.push([String(l.codigo || '').trim(), String(l.descripcion || '').trim(), '', kg, null, null, cant || null, '', Number(l.precio) || null]);
    }));
    return out;
  }

  // ---------- Visor ----------
  // Plantilla "entrada" de Softland + columnas de costo, valor total y neto, con el concepto de importación.
  async function plantilla() {
    if (!tplP) tplP = fetch('data/guias-plantillas.json').then(r => r.json()).then(t => {
      const base = JSON.parse(JSON.stringify(t.entrada));
      const fila = base.els.find(e => e.key === 'cantidad');
      base.els.forEach(e => { if (e.text === 'Transferencia desde otra Bodega') { e.text = 'Producto Terminado de Producción a Bodega'; e.key = 'concepto'; } });
      const der = (key, cx0, cx1, extra = {}) => ({ ...fila, key, align: 'right', cx0, cx1, w: undefined, ...extra });
      base.els.push(der('precio', 440, 500), der('total', 505, 578));
      const tn = base.els.find(e => e.text && e.text.replace(/\s+/g, ' ') === 'Total Neto');
      base.els.push(der('neto', 505, 578, { row: false, y: tn ? tn.y : 528.5 }));
      return base;
    });
    return tplP;
  }

  function datosGuia(doc, row) {
    const lineas = (doc.lineas || []).map(l => ({
      codigo: l.codigo, desc: l.descripcion, um: l.um,
      cantidad: nf(l.cantidad), precio: nf(l.precio), total: nf(l.total)
    }));
    const glosa = doc.glosa || doc.descripcion ||
      (row ? [row.proveedor, row.orden, row.contenedor, row.llegada ? fLarga(row.llegada).slice(0, 6).replace(/\//g, '-') : ''].filter(Boolean).join(' ') : '');
    const neto = doc.total != null ? doc.total : (doc.lineas || []).reduce((s, l) => s + (Number(l.total) || 0), 0);
    return { concepto: doc.concepto === '02' ? 'Compra con Factura' : 'Producto Terminado de Producción a Bodega', folio: doc.folio, fecha: fLarga(doc.fecha), usuario: doc.usuario || doc.digitador || '', estado: doc.estado || 'Vigente',
      glosa, destino: doc.bodega || '', lineas, neto: nf(neto) };
  }

  function abrirVisor(titulo, html) {
    if (!visor) {
      visor = document.createElement('dialog');
      visor.className = 'ge-visor';
      visor.addEventListener('click', e => { if (e.target === visor || e.target.closest('[data-ge-cerrar]')) visor.close(); });
      document.body.appendChild(visor);
      const st = document.createElement('style');
      st.textContent = `
        .ge-visor{border:0;border-radius:14px;padding:0;width:min(860px,96vw);max-height:92vh;box-shadow:0 20px 60px rgba(0,0,0,.35);color:#1c2733;overflow:hidden}
        .ge-visor::backdrop{background:rgba(17,24,39,.6)}
        .ge-in{display:flex;flex-direction:column;max-height:92vh}
        .ge-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-bottom:1px solid #e5e7eb}
        .ge-head h2{font-size:15px;margin:0}
        .ge-acts{display:flex;gap:6px;align-items:center}
        .ge-b{border:1px solid #d1d5db;background:#fff;border-radius:6px;padding:5px 10px;font:inherit;font-size:13px;cursor:pointer}
        .ge-x{border:0;background:none;font-size:18px;cursor:pointer;padding:2px 6px}
        .ge-body{overflow:auto;background:#f3f4f6;padding:12px;display:flex;flex-direction:column;align-items:center;gap:12px}
        .ge-body .pag{box-shadow:0 1px 4px rgba(0,0,0,.2);flex:none}
        .ge-body .t{position:absolute;white-space:pre}
        .ge-msg{padding:30px;text-align:center;color:#6b7280}
        @media print{body>*:not(.ge-visor){display:none!important}.ge-visor{position:static;box-shadow:none;max-height:none;width:auto}.ge-head{display:none}.ge-body{background:none;padding:0}.ge-body .pag{box-shadow:none;zoom:1!important}}`;
      document.head.appendChild(st);
    }
    visor.innerHTML = `<div class="ge-in"><div class="ge-head"><h2>${esc(titulo)}</h2>
      <div class="ge-acts"><button class="ge-b" data-ge-print>🖨 Imprimir</button><button class="ge-x" data-ge-cerrar aria-label="Cerrar">✕</button></div></div>
      <div class="ge-body">${html}</div></div>`;
    visor.querySelector('[data-ge-print]').addEventListener('click', () => window.print());
    if (!visor.open) visor.showModal();
    // en pantallas angostas la hoja se achica para caber a lo ancho
    const bodyEl = visor.querySelector('.ge-body');
    visor.querySelectorAll('.pag').forEach(p => { const z = Math.min(1, (bodyEl.clientWidth - 24) / p.offsetWidth); p.style.zoom = z < 1 ? z : ''; });
  }

  // Muestra la(s) GE de una fila de Importaciones
  async function ver(row) {
    const ges = listaGE(row && row.ge);
    const titulo = `Guía de entrada ${ges.join(' / ')} · ${row.contenedor || ''}`;
    if (!ges.length) return abrirVisor(titulo, '<p class="ge-msg">Este contenedor no tiene N° de GE en el Excel.</p>');
    abrirVisor(titulo, '<p class="ge-msg">Cargando guía desde Softland…</p>');
    try {
      // primero solo lo cercano a la llegada (rápido); si no aparece, todo el historial
      const ref = row.llegada || row.eta;
      const desde = ref ? new Date(Date.parse(ref) - 20 * 864e5).toISOString().slice(0, 10) : '';
      await cargar(desde);
      let gs = buscarTodas(row);
      if (gs.length < ges.length && desde) { await cargar(''); gs = buscarTodas(row); }
      if (gs.length < ges.length) { await cargar02(); gs = buscarTodas(row); }
      if (!gs.length) throw new Error(`Softland no tiene la GE N° ${ges.join(' / ')} (ni en concepto 10 ni en Compra con Factura). Revisa el N° en el Excel; si la guía es de hoy, puede tardar unos minutos en llegar.`);
      if (!window.GuiaSoftland) throw new Error('Falta cargar js/guiaSoftland.js');
      const tpl = await plantilla();
      abrirVisor(titulo, gs.map(doc => GuiaSoftland.renderGuia(tpl, datosGuia(doc, row))).join(''));
    } catch (err) {
      abrirVisor(titulo, `<p class="ge-msg">⚠️ ${esc(err.message)}</p>`);
    }
  }

  return { cargar, cargar02, buscar, buscarTodas, listaGE, cargarPesos, lineasPL, ver };
})();
window.GESoftland = GESoftland; // visible para las otras secciones (los const de nivel superior no quedan en window)
