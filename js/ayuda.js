// =====================================================
// "¿Cómo funciona?": guía de uso de la sección en la que estás, en una ventana dentro de la web.
// Botón en la barra superior (#btnAyuda). La sección actual la deja app.js en window.WL_SECCION.
// =====================================================
const Ayuda = (() => {
  const G = {
    inicio: { t: 'Inicio', i: 'Resumen del día con lo más importante de cada sección. No se edita nada aquí: es para mirar y saltar a donde haga falta.',
      p: ['Arriba ves 6 indicadores: contenedores de hoy, traslados sugeridos, despachos ingresados hoy, NC por emitir, parciales abiertos y compras del mes. Se marcan en <b>amarillo</b> o <b>rojo</b> cuando hay algo que atender.',
        'Haz clic en un indicador o en <b>Ver sección →</b> de cualquier tarjeta para ir directo a esa sección.',
        'Cada tarjeta carga por separado: si una falla, las demás siguen funcionando.',
        'Usa <b>🔄 Actualizar</b> para volver a traer todo.'],
      c: ['Las tarjetas de NC, Traslados, Compras y Kao vienen directo de Softland (se actualizan solas cada 10 minutos).'] },
    descargas: { t: 'Descargas', i: 'Archivos guardados en Drive para verlos o bajarlos desde cualquier computador o celular.',
      p: ['Las <b>Órdenes de Traslado</b> que generas en Reposición se guardan aquí solas.', 'Para subir otro archivo (PDF o imagen), usa el botón de subir y elige el tipo.', 'Haz clic en un archivo para verlo, o descárgalo con su botón.'],
      c: ['Si borras un archivo aquí, se borra también de la carpeta de Drive.'] },
    'control-facturas': { t: 'Control de Despachos', i: 'Registro de cada factura que sale a despacho: bodega, proceso (corte, retiro, transporte, Valparaíso) y documento relacionado.',
      p: ['En <b>Ingresar</b>: escribe el N° de factura y la fecha, marca <b>Prioritario</b> si corresponde, y elige bodega, proceso y documento. Si no marcas bodega, queda en Aldunate.', 'Presiona <b>Registrar factura</b>. A la derecha ves los últimos movimientos.', 'En <b>Facturas</b> buscas, editas o eliminas registros.', 'En <b>Dashboard</b> ves los totales por día, mes, bodega y proceso.', 'En <b>Guía de transporte</b> llenas los datos del cliente y la imprimes.'],
      c: ['Si dice "Esa factura ya está registrada", ya existe: búscala en la pestaña Facturas.', 'Si sale un error al registrar, revisa en Facturas antes de volver a ingresarla, para no duplicarla.'] },
    parciales: { t: 'Despachos parciales', i: 'Una carpeta por cada factura que se despacha por partes: qué se facturó, qué se ha entregado y cuánto falta.',
      p: ['Crea un parcial con el N° de factura, cliente, bodega y fecha de compromiso, y carga los productos facturados.', 'Cada vez que sale una guía, regístrala como <b>entrega</b> con las cantidades y la foto o PDF de la guía.', 'El saldo pendiente se calcula solo. Al lado ves si hoy hay stock (en vivo) para completarlo.', 'Cuando se entrega todo, <b>cierra</b> el parcial.'],
      c: ['Los que pasan su fecha de compromiso aparecen como <b>atrasados</b> (también en el Inicio).', 'En el visor de archivos puedes girar la foto con ⟲ / ⟳.'] },
    'notas-credito': { t: 'Notas de crédito', i: 'Seguimiento de cada NC desde la solicitud hasta que se emite en Softland. Los datos de la factura, la NC y la devolución llegan solos desde Softland.',
      p: ['Las solicitudes llegan del grupo de Telegram o se crean con <b>＋ Nueva solicitud</b> (o <b>Solicitud presencial</b>). Al escribir el N° de factura, se completan solos cliente, bodega, fecha y monto.', 'Flujo: <b>Solicitada → (Esperando devolución) → Registrada en bodega → Emitida</b>. Cada paso guarda quién lo hizo y cuándo.', 'Respaldos: <b>Solicitud</b>, <b>Autorización bodega</b> (foto o PDF timbrado) y <b>Nota de crédito</b>, que muestra la guía de entrada por devolución de Softland.', 'Cuando la NC ya existe en Softland, la ficha pasa sola a <b>Emitida</b>.', 'La pestaña <b>Dashboard</b> muestra gráficos por motivo, bodega, vendedor, tiempos y más.'],
      c: ['<b>Amarillo / ⚠ Analizar</b>: lleva más de 5 días sin NC en Softland.', '<b>Sin NC en Softland</b>: está marcada como emitida, pero Softland no la tiene. Revisa el N°.', 'Si aparece un aviso azul "¿El N° está mal digitado?", revisa la solicitud y usa <b>Corregir</b>.', 'Si la web dice "Factura" pero en Softland es boleta (o al revés), se corrige sola.'] },
    stock: { t: 'Stock', i: 'Stock en vivo de todas las bodegas, directo de la web interna.',
      p: ['Busca por código o nombre y filtra por grupo o bodega.', 'El stock se actualiza solo. Para forzarlo, usa el botón de actualizar.', '<b>⬇ Exportar</b> baja la tabla a Excel.'],
      c: ['<b>Importar Excel</b> es solo un respaldo, por si la conexión en vivo falla.', 'Los productos con ZZ son inactivos.'] },
    reposicion: { t: 'Reposición de productos', i: 'Calcula qué trasladar entre bodegas según el stock en vivo y los niveles mínimos y máximos de cada producto.',
      p: ['En <b>Análisis</b> ves los traslados sugeridos por ruta (ej. Aldunate → SF 918), con la cantidad a mover y el stock del destino.', 'Filtra por ruta o estado, revisa la lista y desmarca lo que no quieras incluir.', 'Si un producto va en pallets, ajusta Pallet / unidad en su fila.', 'Presiona <b>🖨 Generar PDF de orden de traslado</b>: se crea la orden y queda guardada en Descargas.', 'En <b>Niveles Mínimos</b> defines por producto el mínimo (dispara la reposición) y el máximo, para SF 918 y Aldunate. Puedes filtrar por familia para avanzar más rápido.'],
      c: ['Los cambios en Niveles Mínimos se reflejan de inmediato en el Análisis y se comparten con todos.', 'Los más urgentes (destino sin stock) también aparecen en el Inicio.'] },
    'cola-contenedores': { t: 'Control Importaciones', i: 'Contenedores en camino y por llegar, sacados del Excel "Control Contenedores 2026".',
      p: ['Pestañas por estado: los que llegan hoy, mañana, por informar y el resto.', 'Cada contenedor muestra hora, material y bodega de descarga.', 'En <b>Packing lists</b> ves el detalle de productos de cada contenedor y puedes generar su PDF.'],
      c: ['Es de solo lectura: el estado se cambia en el Excel. La web lo toma solo (se sincroniza cada minuto cuando el Excel cambia).'] },
    traslados: { t: 'Control de traslados', i: 'Todas las guías de traslado entre bodegas, directo desde Softland. Se actualiza solo cada 5 minutos.',
      p: ['Elige el <b>año</b> y la <b>bodega de origen</b>.', 'En <b>Dashboard</b> ves guías y valor por mes, por ruta y por bodega.', 'En <b>Guías</b> buscas por folio, bodega, código o producto. Toca una guía para ver sus productos.', 'El ícono 📄 al lado del origen abre la <b>guía de salida</b>; el que está al lado del destino abre la <b>guía de entrada</b>, ambas en el formato de Softland.', 'En el visor puedes <b>🖨️ Imprimir</b> o <b>⬇️ Descargar PDF</b>.'],
      c: ['Si en Softland borran o corrigen una guía, la web también se corrige sola.', 'Al imprimir, si la impresora usa tamaño carta, elige "Escala: Ajustar a la página".'] },
    'compras-nacionales': { t: 'Compras nacionales', i: 'Mercadería recibida con factura de proveedores nacionales, directo desde Softland (guías de recepción "Compra con Factura").',
      p: ['Elige <b>Por año</b> o <b>Por mes</b>, y filtra por bodega si quieres.', 'En <b>Resumen</b> ves compras y recepciones por mes contra el año anterior, proveedores, productos y bodegas. Haz clic en un mes para ver su detalle, o en un proveedor para ver sus recepciones.', 'En <b>Recepciones</b> buscas por proveedor, N° de factura, código o producto, y abres cada una para ver sus líneas.', 'En <b>Productos</b> ves cantidad y monto por producto en el período.'],
      c: ['En las comparaciones de compras, el <b>naranjo</b> indica que se compró más y el <b>verde</b> que se compró menos.'] },
    compras: { t: 'Control de Gas', i: 'Registro de las compras de gas con su boleta o factura.',
      p: ['Agrega un <b>Nuevo registro</b> con la fecha, el proveedor y el monto, y adjunta la foto de la boleta.', 'Para registrar una factura que agrupa compras, usa <b>Registrar factura</b> y marca los registros que incluye.', 'Ve los totales <b>Por fecha</b> o <b>Por proveedor</b>.'],
      c: ['Lo que borras va a la <b>Papelera</b>, desde donde se puede recuperar.'] },
    'produccion-kao': { t: 'Producción · Kao Chimigraf', i: 'Fórmulas, órdenes y producciones de tintas Kao. Las producciones llegan solas desde Softland (producto terminado a bodega).',
      p: ['<b>＋ Nueva orden</b>: elige el cliente, los colores y los kg. La web calcula la fórmula (con merma), el costo y el margen, y la deja lista para imprimir.', 'En <b>Órdenes</b> sigues su estado: pendiente, en producción o producida.', 'En <b>Resumen</b> ves kg y producciones por mes, cliente y color, el valor, el tamaño de los lotes y la comparación entre años. Haz clic en un mes para ver su detalle.', 'En <b>Producciones</b> ves cada una y le asignas cliente si falta.', 'En <b>Colores y fórmulas</b> y <b>Maestro</b> mantienes las fórmulas y las materias primas con sus costos.'],
      c: ['<b>✉️ Clientes desde correos</b> asigna clientes leyendo el CSV de los correos "INGRESAR Y FACTURAR".', 'Abre al instante con la última copia y se actualiza en unos segundos ("actualizando…").'] },
    llegadas: { t: 'Próximas llegadas', i: 'Para el área comercial: qué productos vienen en camino y cuándo llegan, sin costos.',
      p: ['Busca un producto por código o nombre para ver en qué contenedor viene y su fecha estimada.', 'Revisa las llegadas por fecha.'],
      c: ['Es de solo lectura. Sale de Control Importaciones y de los Packing lists.'] },
    bodega: { t: 'Bodega y logística', i: 'Asistencia diaria del personal por sucursal y puesto, y estado de la flota.',
      p: ['En <b>Planograma</b> marca a cada persona (presente, permiso, ausente, licencia…) y cierra la jornada.', 'En <b>Flota</b> registra el estado diario de cada vehículo.', 'En <b>Reportes</b> ves el resumen del día, la semana o el mes, y puedes exportarlo a CSV o PDF.', 'En <b>Personas</b> administras el personal, las sucursales y los puestos (también con carga masiva desde Excel).'],
      c: [] },
    'solicitud-productos': { t: 'Solicitud de productos', i: 'Para las sucursales: pedir productos a otra bodega viendo el stock en vivo de ambas.',
      p: ['Elige tu sucursal (la que recibe) y la bodega a la que le pides.', 'Busca los productos y escribe la cantidad (pallet, caja o unidad).', 'Genera el PDF: el <b>listado</b> para anotar a mano, o la <b>solicitud</b> con las cantidades ingresadas.'],
      c: [] },
    recepcion: { t: 'Recepción de contenedores', i: 'Para bodega, pensada para el celular: registro de la descarga de cada contenedor.',
      p: ['Elige el contenedor que llega hoy (viene de Control Importaciones).', 'Completa los datos de la descarga: horas, patente, sello, estado general y daños.', 'Saca fotos por categoría; se guardan en Drive.', 'Guarda y cierra la recepción.'],
      c: [] }
  };

  let dlg = null;
  const nombreSec = s => (G[s] || {}).t || s;
  function contenido(sec) {
    const g = G[sec];
    if (!g) return `<p>Todavía no hay guía para esta sección.</p>`;
    return `<p class="ay-intro">${g.i}</p>
      <h3>Paso a paso</h3><ol>${g.p.map(x => `<li>${x}</li>`).join('')}</ol>
      ${g.c.length ? `<h3>Consejos</h3><ul>${g.c.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}`;
  }
  function abrir(sec) {
    sec = sec || window.WL_SECCION || 'inicio';
    estilos();
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'ay-dlg';
      dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-ay-cerrar]')) dlg.close(); });
      dlg.addEventListener('change', e => { if (e.target.id === 'ay-sel') pintar(e.target.value); });
      document.body.appendChild(dlg);
    }
    pintar(sec);
    if (!dlg.open) dlg.showModal();
  }
  function pintar(sec) {
    dlg.innerHTML = `<div class="ay-in">
      <div class="ay-head"><div><span class="ay-kicker">¿Cómo funciona?</span><h2>${nombreSec(sec)}</h2></div><button class="ay-x" data-ay-cerrar aria-label="Cerrar">✕</button></div>
      <div class="ay-body">${contenido(sec)}</div>
      <div class="ay-foot"><label>Ver otra sección <select id="ay-sel">${Object.keys(G).map(k => `<option value="${k}" ${k === sec ? 'selected' : ''}>${G[k].t}</option>`).join('')}</select></label>
        <button class="btn-help" data-ay-cerrar>Entendido</button></div></div>`;
  }
  function estilos() {
    if (document.getElementById('ay-styles')) return;
    const s = document.createElement('style'); s.id = 'ay-styles';
    s.textContent = `
      .ay-dlg{border:0;border-radius:14px;padding:0;width:min(640px,94vw);max-height:88vh;box-shadow:0 20px 50px rgba(0,0,0,.25);background:#fff;color:#1f2937}
      .ay-dlg::backdrop{background:rgba(15,23,42,.45)}
      .ay-in{display:flex;flex-direction:column;max-height:88vh}
      .ay-head{display:flex;justify-content:space-between;align-items:flex-start;padding:18px 22px 10px;border-bottom:1px solid #eef0f3}
      .ay-kicker{font-size:12px;font-weight:700;color:#1565c0;text-transform:uppercase;letter-spacing:.05em}
      .ay-head h2{margin:2px 0 0;font-size:20px}
      .ay-x{background:none;border:0;font-size:18px;color:#6b7280;cursor:pointer;padding:4px 8px;border-radius:8px}.ay-x:hover{background:#f3f4f6}
      .ay-body{padding:14px 22px;overflow:auto;font-size:14px;line-height:1.55}
      .ay-intro{background:#eff6ff;border-radius:10px;padding:10px 12px;margin:0 0 6px;color:#1e3a8a}
      .ay-body h3{font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:#6b7280;margin:16px 0 6px}
      .ay-body ol,.ay-body ul{margin:0;padding-left:20px}.ay-body li{margin:6px 0}
      .ay-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 22px;border-top:1px solid #eef0f3;font-size:13px;color:#6b7280}
      .ay-foot select{margin-left:6px;padding:6px 8px;border-radius:8px;border:1px solid #d1d5db;font:inherit;color:#1f2937;background:#fff}
      body.dark .ay-dlg,html.dark .ay-dlg,[data-theme="dark"] .ay-dlg{background:#1f2328;color:#e5e7eb}
      body.dark .ay-intro,html.dark .ay-intro,[data-theme="dark"] .ay-intro{background:#172554;color:#bfdbfe}
      body.dark .ay-head,body.dark .ay-foot,html.dark .ay-head,html.dark .ay-foot,[data-theme="dark"] .ay-head,[data-theme="dark"] .ay-foot{border-color:#2d333b}
      body.dark .ay-foot select,html.dark .ay-foot select,[data-theme="dark"] .ay-foot select{background:#111;color:#e5e7eb;border-color:#374151}`;
    document.head.appendChild(s);
  }
  return { abrir };
})();
