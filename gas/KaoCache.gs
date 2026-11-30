// ===================================================================
// Caché de lectura para Producción Kao (archivo aparte: "Cache").
// doGet arma TODA la base (colores, fórmulas, materias, producciones…) y tarda 4–6 s.
// Ahora la respuesta queda guardada 20 min en CacheService y se entrega en ~1 s.
// Cualquier cambio hecho desde la web (doPost) borra el caché, así que nunca se ve un dato viejo
// por cambios de la web. Si editas la planilla A MANO, el cambio se ve en máx. 20 min.
// Requiere: en Código.gs renombrar  doGet() -> doGet_VIEJO()  y  doPost(e) -> doPost_VIEJO(e)
// ===================================================================
const KAO_CACHE_SEG = 20 * 60;
const KAO_TROZO = 45000;          // CacheService admite ~100 KB por clave; 45.000 caracteres deja margen para tildes

function doGet(e) {
  const c = CacheService.getScriptCache();
  try {
    const n = Number(c.get('kao_n') || 0);
    if (n) {
      const claves = Array.from({ length: n }, (_, i) => 'kao_' + i);
      const partes = c.getAll(claves);
      if (claves.every(k => partes[k] != null)) {
        return ContentService.createTextOutput(claves.map(k => partes[k]).join('')).setMimeType(ContentService.MimeType.JSON);
      }
    }
  } catch (err) { /* sin caché: se lee la planilla */ }
  const txt = JSON.stringify(todo_());
  try {
    const obj = {}; let n = 0;
    for (let i = 0; i < txt.length; i += KAO_TROZO) obj['kao_' + n++] = txt.slice(i, i + KAO_TROZO);
    c.putAll(obj, KAO_CACHE_SEG);
    c.put('kao_n', String(n), KAO_CACHE_SEG);   // el contador al final: si algo falla antes, no queda un caché a medias
  } catch (err) { /* demasiado grande para el caché: se responde igual */ }
  return ContentService.createTextOutput(txt).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try { return doPost_VIEJO(e); }
  finally { try { CacheService.getScriptCache().remove('kao_n'); } catch (err) {} }
}

// Para ejecutar a mano desde el editor si editaste la planilla y quieres verlo al tiro en la web
function limpiarCacheKao() { CacheService.getScriptCache().remove('kao_n'); Logger.log('Caché de Kao borrado'); }
