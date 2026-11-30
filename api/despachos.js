// api/despachos.js
//
// Proxy único para el anexo de Despachos (Despachos Parciales + Notas de Crédito).
// El navegador llama a esta función (mismo dominio, sin CORS) y ella llama al
// Apps Script "Despachos — anexo" de servidor a servidor.
//   GET  /api/despachos         -> parciales
//   GET  /api/despachos?m=nc    -> notas de crédito
//   POST /api/despachos         -> { action, ... } (la acción decide el módulo)

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyQNbwJAgl_wY5O5lh1jp7ouTvjyFlq4MLNPwbV0F-UXCRbuNSR3cHDj4mqfrRdMREPdQ/exec'; // termina en /exec

module.exports = async (req, res) => {
  try {
    if (APPS_SCRIPT_URL.startsWith('PEGAR')) {
      res.status(500).json({ ok: false, error: 'Falta configurar APPS_SCRIPT_URL en api/despachos.js' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'GET') {
      // pasa todos los parámetros (m, tipo, …) al Apps Script
      const qs = new URLSearchParams(Object.assign({ action: 'list' }, req.query || {})).toString();
      const r = await fetch(`${APPS_SCRIPT_URL}?${qs}`);
      const d = await r.json();
      // Informes cargados a mano (Compras nacionales): ?antes=YYYY-MM-DD deja solo lo anterior a esa fecha
      // (lo posterior ya viene directo de Softland; así se mandan ~3,6 MB menos)
      const antes = String((req.query && req.query.antes) || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(antes) && d && Array.isArray(d.informes)) {
        d.informes = d.informes.map(inf => ({ ...inf, docs: (inf.docs || []).filter(x => String(x.fecha || '') < antes) })).filter(inf => inf.docs.length);
      }
      res.status(200).json(d);
      return;
    }

    if (req.method === 'POST') {
      const r = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body),
      });
      res.status(200).json(await r.json());
      return;
    }

    res.status(405).json({ ok: false, error: 'Método no permitido' });
  } catch (err) {
    console.error('Error en proxy despachos:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
};

// La usa también api/telegram.js
module.exports.APPS_SCRIPT_URL = APPS_SCRIPT_URL;

// Fotos y PDF se suben como base64 dentro del JSON (las fotos se comprimen en el navegador)
module.exports.config = { api: { bodyParser: { sizeLimit: '4mb' } } };
