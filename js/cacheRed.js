// =====================================================
// Copia local de las lecturas (GET) de la web: cada sección abre AL INSTANTE con lo último
// que se vio en este navegador y se actualiza sola en segundo plano.
// Cómo: envuelve window.fetch. Para las URLs de datos (lista de abajo):
//   - si hay copia guardada (IndexedDB) -> responde con ella al tiro y en paralelo pide la real;
//     si la real trae algo distinto, la guarda y avisa con el evento 'wl:datos-nuevos'
//     (app.js redibuja la sección si recién se abrió).
//   - si no hay copia -> va a la red normal y guarda la respuesta.
// Después de un cambio (POST) a una API, sus lecturas van directo a la red por 2 min,
// para que nunca se vea un dato viejo justo después de guardar algo.
// Se usa IndexedDB y no localStorage porque las copias suman varios MB.
// Botones "Actualizar": durante 20 s todas las lecturas van directo a la red (sin copia).
// Si la actualización en segundo plano falla, se avisa abajo a la derecha de qué datos se están
// mostrando guardados y de cuándo son (antes fallaba en silencio y se veían datos viejos por días).
// =====================================================
(() => {
  if (!window.indexedDB || !window.fetch) return;
  const DB = 'wl-cache', STORE = 'r', MAX_DIAS = 7;
  // lecturas que se copian (GET). Kao tiene su propia copia; Control de Despachos también.
  const CACHEAR = [
    /^\/api\/despachos(\?|$)/, /^\/api\/guia\?(lista|recepciones)=/, /^\/api\/traslados(\?|$)/, /^\/api\/llegadas(\?|$)/,
    /^\/api\/packing-lists(\?|$)/, /^\/api\/stock-live$/, /^\/api\/stock-niveles(\?|$)/, /^\/api\/descargas(\?|$)/, /^\/api\/parciales(\?|$)/,
    /^https:\/\/script\.google\.com\/macros\/s\/AKfycbx7bJ0YhnRKBF7pEO3OgOUcBPq82C4yO37TC2FmQFwNCZmOG_uDt5uzDkWiNFkWAr-GBQ\/exec/  // Contenedores
  ];
  const nativo = window.fetch.bind(window);
  const base = u => u.split('?')[0];
  const sucio = new Map();   // base de API -> hasta cuándo (ms) leer directo de la red
  let directoHasta = 0;      // botón "Actualizar": todo directo de la red hasta esta hora (ms)
  const directo = (ms = 20000) => { directoHasta = Date.now() + ms; };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button');
    if (b && /actualizar/i.test(b.textContent || '')) directo();
  }, true);

  // ---------- Aviso de datos sin actualizar ----------
  const FUENTES = [[/script\.google\.com/, 'Importaciones'], [/despachos/, 'Despachos'], [/traslados/, 'Traslados'], [/guia\?recepciones/, 'Guías de Softland'],
    [/guia\?lista/, 'Guías de Softland'], [/packing-lists/, 'Packing lists'], [/stock/, 'Stock'], [/parciales/, 'Parciales'], [/llegadas/, 'Llegadas'], [/descargas/, 'Descargas']];
  const nombre = rel => (FUENTES.find(([re]) => re.test(rel)) || [0, 'Datos'])[1];
  const fallas = new Map();  // nombre -> { at, error }
  const hace = ms => { const m = Math.round(ms / 60000); return m < 60 ? `hace ${m} min` : m < 48 * 60 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
  const fecha = t => new Date(t).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  function pintarAviso() {
    let el = document.getElementById('wl-aviso-red');
    if (!fallas.size) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'wl-aviso-red';
      el.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9999;max-width:380px;background:#fff7ed;border:1px solid #fdba74;color:#7c2d12;border-radius:10px;padding:10px 12px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.15)';
      el.addEventListener('click', e => {
        if (e.target.closest('[data-x]')) { fallas.clear(); el.remove(); }
        if (e.target.closest('[data-re]')) { fallas.clear(); el.remove(); directo(); location.reload(); }
      });
      document.body.appendChild(el);
    }
    const lis = [...fallas].map(([n, f]) => `<li><b>${n}</b>: se muestra lo guardado del ${fecha(f.at)} (${hace(Date.now() - f.at)})${f.error ? ` · <i>${String(f.error).replace(/[<>&]/g, '').slice(0, 90)}</i>` : ''}</li>`).join('');
    el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px"><b>⚠️ No se pudo actualizar</b><button data-x style="border:0;background:none;cursor:pointer;font-size:15px;line-height:1">✕</button></div>
      <ul style="margin:6px 0 8px;padding-left:18px">${lis}</ul>
      <button data-re style="border:1px solid #fb923c;background:#fff;border-radius:6px;padding:4px 10px;cursor:pointer;font:inherit">🔄 Reintentar</button>`;
  }
  const avisar = (rel, at, error) => { fallas.set(nombre(rel), { at, error }); pintarAviso(); };
  const resuelto = rel => { if (fallas.delete(nombre(rel))) pintarAviso(); };

  let dbP = null;
  const db = () => dbP || (dbP = new Promise((res, rej) => {
    const o = indexedDB.open(DB, 1);
    o.onupgradeneeded = () => o.result.createObjectStore(STORE);
    o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error);
  }).catch(() => null));
  const tx = async (modo, fn) => { const d = await db(); if (!d) return null; return new Promise(res => { try { const t = d.transaction(STORE, modo); const r = fn(t.objectStore(STORE)); t.oncomplete = () => res(r && r.result); t.onerror = () => res(null); } catch (_) { res(null); } }); };
  const leer = k => tx('readonly', s => s.get(k));
  const guardar = (k, v) => tx('readwrite', s => s.put(v, k));

  const respuesta = c => new Response(c.body, { status: c.status, headers: { 'Content-Type': c.tipo || 'application/json', ...(c.gen ? { 'X-Stock-Generado': c.gen } : {}) } });
  async function deRed(url, init, clave) {
    const r = await nativo(url, init);
    if (r.ok) {
      const body = await r.clone().text();
      // no se guardan respuestas de error de las APIs ({"ok":false…})
      if (!/^\s*\{\s*"ok"\s*:\s*false/.test(body)) await guardar(clave, { at: Date.now(), body, status: r.status, tipo: r.headers.get('Content-Type'), gen: r.headers.get('X-Stock-Generado') });
    }
    return r;
  }

  window.fetch = async function (input, init) {
    try {
      const url = typeof input === 'string' ? input : input && input.url;
      const metodo = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      if (!url) return nativo(input, init);
      const rel = url.startsWith(location.origin) ? url.slice(location.origin.length) : url;
      if (metodo !== 'GET') {
        if (rel.startsWith('/api/') || rel.startsWith('https://script.google.com/')) sucio.set(base(rel), Date.now() + 2 * 60 * 1000);
        return nativo(input, init);
      }
      if (!CACHEAR.some(re => re.test(rel))) return nativo(input, init);
      const clave = rel;
      if (directoHasta > Date.now() || (sucio.get(base(rel)) || 0) > Date.now()) {
        // directo de la red; si falla y hay copia, se usa la copia pero se avisa
        try {
          const r = await deRed(input, init, clave);
          const txt = await r.clone().text();
          if (r.ok && !/^\s*\{\s*"ok"\s*:\s*false/.test(txt)) { resuelto(rel); return r; }
          const c = await leer(clave);
          if (!c) return r;
          avisar(rel, c.at, r.ok ? (JSON.parse(txt).error || 'respuesta con error') : 'HTTP ' + r.status);
          return respuesta(c);
        } catch (err) {
          const c = await leer(clave);
          if (!c) throw err;
          avisar(rel, c.at, err.message); return respuesta(c);
        }
      }
      const c = await leer(clave);
      if (!c || Date.now() - c.at > MAX_DIAS * 864e5) return deRed(input, init, clave);
      // copia al instante + actualización en segundo plano
      deRed(input, init, clave).then(async r => {
        const body = await r.clone().text();
        if (!r.ok || /^\s*\{\s*"ok"\s*:\s*false/.test(body)) {
          let e = 'HTTP ' + r.status; try { e = JSON.parse(body).error || e; } catch (_) {}
          avisar(rel, c.at, e); return;
        }
        resuelto(rel);
        if (body !== c.body) window.dispatchEvent(new CustomEvent('wl:datos-nuevos', { detail: { url: rel } }));
      }).catch(err => avisar(rel, c.at, err && err.message));
      return respuesta(c);
    } catch (_) { return nativo(input, init); }
  };
  window.WLCache = { borrar: () => tx('readwrite', s => s.clear()), directo };
})();
