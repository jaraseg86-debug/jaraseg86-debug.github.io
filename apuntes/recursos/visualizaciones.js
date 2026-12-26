/* visualizaciones.js — monta las cajas :::visual de las fichas.
 * Cada visualización es una página de APUNTES/web/vis/ (construida con APUNTES/visualizaciones/construir.js)
 * dentro de un marco que se ajusta solo a su altura. La caja le pasa su texto (datos) en el #hash.
 * Lo carga app.js solo si la página tiene alguna caja :::visual.
 */
(function () {
  'use strict';
  // tipo de caja → [página, pestaña]
  var TIPOS = {
    'funcion': ['funciones', 'familia'], 'funcion-datos': ['funciones', 'datos'],
    'areas': ['areas', 'producto'], 'identidades': ['areas', 'identidades'],
    'pitagoras': ['geometria', 'pitagoras'], 'pitagoras-demo': ['geometria', 'demostracion'], 'tales': ['geometria', 'tales'],
    'proporcion-tabla': ['proporcionalidad', 'tabla'], 'porcentajes': ['proporcionalidad', 'porcentajes'],
    'estadistica': ['estadistica', ''],
    'simulador': ['probabilidad', 'simulador'], 'arbol': ['probabilidad', 'arbol'],
    'saltos': ['recta', 'saltos'], 'fracciones-recta': ['recta', 'fracciones'], 'intervalos': ['recta', 'intervalos'], 'intervalos-ops': ['recta', 'operaciones']
  };
  var yo = document.currentScript && document.currentScript.src;
  var base = yo ? yo.replace(/visualizaciones\.js(\?.*)?$/, 'vis/') : '/apuntes/recursos/vis/';
  var n = 0;
  if (!document.getElementById('vis-estilos')) {
    var st = document.createElement('style'); st.id = 'vis-estilos';
    st.textContent = '.visual.vis-montado>.visual-fijo{display:none}.visual iframe{width:100%;border:0;display:block;background:transparent;min-height:200px;transition:height .2s}' +
      '@media print{.visual iframe{display:none}.visual>.visual-fijo{display:block!important}}';
    document.head.appendChild(st);
  }
  function montar(h) {
    if (h.classList.contains('vis-montado')) return;
    var t = TIPOS[h.getAttribute('data-tipo')];
    if (!t) { h.querySelector('.visual-fijo').textContent = '⚠ Visualización desconocida: «' + h.getAttribute('data-tipo') + '». Tipos: ' + Object.keys(TIPOS).join(', '); return; }
    var id = 'vis' + (n++), f = document.createElement('iframe');
    f.title = 'Visualización interactiva'; f.setAttribute('data-vis', id); f.style.height = '560px';
    f.src = base + t[0] + '.html#' + encodeURIComponent(JSON.stringify({ vista: t[1], texto: h.getAttribute('data-fuente') || '', id: id }));
    h.appendChild(f); h.classList.add('vis-montado');
  }
  addEventListener('message', function (e) {
    var d = e.data; if (!d || !d.visAltura || !d.id) return;
    var f = document.querySelector('iframe[data-vis="' + d.id + '"]'); if (f) f.style.height = (d.visAltura + 6) + 'px';
  });
  function todo() { document.querySelectorAll('.visual[data-tipo]').forEach(montar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', todo); else todo();
  window.Visualizaciones = { tipos: Object.keys(TIPOS), montar: todo };
})();
