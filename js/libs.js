// Librerías pesadas (Excel y PDF) se cargan solo cuando se necesitan, no al abrir la web.
// Uso: await Libs.xlsx();  await Libs.pdf();
// Además se precargan en segundo plano unos segundos después de abrir, para que ya estén listas.
const Libs = (() => {
  const URLS = {
    xlsx: ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'],
    pdf: ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
          'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'] // autotable va después de jspdf
  };
  const LISTA = { xlsx: () => !!window.XLSX, pdf: () => !!(window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API.autoTable) };
  const prom = {};
  const script = src => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = false;
    s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ' + src.split('/').pop() + ' (revisa la conexión)'));
    document.head.appendChild(s);
  });
  function cargar(nombre) {
    if (LISTA[nombre]()) return Promise.resolve();
    if (!prom[nombre]) prom[nombre] = URLS[nombre].reduce((p, u) => p.then(() => script(u)), Promise.resolve())
      .catch(e => { delete prom[nombre]; throw e; });
    return prom[nombre];
  }
  const precargar = () => { cargar('xlsx').catch(() => {}); cargar('pdf').catch(() => {}); };
  window.addEventListener('load', () => setTimeout(() => (window.requestIdleCallback || setTimeout)(precargar), 4000));
  return { xlsx: () => cargar('xlsx'), pdf: () => cargar('pdf') };
})();
