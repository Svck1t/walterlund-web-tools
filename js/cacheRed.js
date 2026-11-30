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

  let dbP = null;
  const db = () => dbP || (dbP = new Promise((res, rej) => {
    const o = indexedDB.open(DB, 1);
    o.onupgradeneeded = () => o.result.createObjectStore(STORE);
    o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error);
  }).catch(() => null));
  const tx = async (modo, fn) => { const d = await db(); if (!d) return null; return new Promise(res => { try { const t = d.transaction(STORE, modo); const r = fn(t.objectStore(STORE)); t.oncomplete = () => res(r && r.result); t.onerror = () => res(null); } catch (_) { res(null); } }); };
  const leer = k => tx('readonly', s => s.get(k));
  const guardar = (k, v) => tx('readwrite', s => s.put(v, k));

  const respuesta = c => new Response(c.body, { status: c.status, headers: { 'Content-Type': c.tipo || 'application/json' } });
  async function deRed(url, init, clave) {
    const r = await nativo(url, init);
    if (r.ok) {
      const body = await r.clone().text();
      // no se guardan respuestas de error de las APIs ({"ok":false…})
      if (!/^\s*\{\s*"ok"\s*:\s*false/.test(body)) guardar(clave, { at: Date.now(), body, status: r.status, tipo: r.headers.get('Content-Type') });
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
      if ((sucio.get(base(rel)) || 0) > Date.now()) return deRed(input, init, clave);
      const c = await leer(clave);
      if (!c || Date.now() - c.at > MAX_DIAS * 864e5) return deRed(input, init, clave);
      // copia al instante + actualización en segundo plano
      deRed(input, init, clave).then(async r => {
        if (!r.ok) return;
        const body = await r.clone().text();
        if (body !== c.body) window.dispatchEvent(new CustomEvent('wl:datos-nuevos', { detail: { url: rel } }));
      }).catch(() => {});
      return respuesta(c);
    } catch (_) { return nativo(input, init); }
  };
  window.WLCache = { borrar: () => tx('readwrite', s => s.clear()) };
})();
