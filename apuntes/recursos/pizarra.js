/* pizarra.js — 📌 Tablón de clase (página pública /tablon y /<grupo>/tablon).
   El contenido no se publica con la web: llega en vivo de Cloudflare (/pizarra/api) y se pinta aquí
   (en el espejo de GitHub Pages, de la copia _vivo/pizarra-<g>.json que va actualizando el espejo)
   con el MISMO motor que los apuntes (cajas :::, fórmulas $…$, recursos con visor).
   Las líneas que son solo un enlace se convierten en tarjetas (vídeo, GeoGebra, Drive, PDF…). */
window.Pizarra = (function () {
  'use strict';
  var esEnlace = /^\s*(?:[-*]\s*)?(?:\[[^\]]+\]\(\S+?\)|https?:\/\/\S+)\s*(?:[—–-]\s.*)?$/;
  // Agrupa las líneas-enlace seguidas (fuera de cajas :::) en un bloque «:::recursos»
  function prep(md) {
    var out = [], tanda = [], dentro = 0;
    var suelta = function () { if (tanda.length) { out.push('', ':::recursos'); tanda.forEach(function (l) { out.push(l); }); out.push(':::', ''); tanda = []; } };
    String(md || '').replace(/\r/g, '').split('\n').forEach(function (l) {
      if (/^\s*:::\s*\S/.test(l)) { suelta(); dentro++; out.push(l); return; }
      if (/^\s*:::\s*$/.test(l)) { suelta(); dentro = Math.max(0, dentro - 1); out.push(l); return; }
      if (!dentro && esEnlace.test(l) && !/^\s*!\[/.test(l)) { tanda.push(l); return; }
      if (!dentro && !l.trim() && tanda.length) return;      // líneas en blanco entre enlaces: misma tanda
      suelta(); out.push(l);
    });
    suelta();
    return out.join('\n');
  }
  function render(md, profe) {
    if (!String(md || '').trim()) return '<p class="pz-vacia">El tablón está vacío por ahora.</p>';
    try { return ApuntesMotor.ficha(prep(md), { profe: !!profe, imagenes: '/apuntes/imagenes/', solucionesAbiertas: false }).html; }
    catch (e) { return '<pre>' + String(e) + '</pre>'; }
  }
  function driveId(u) {
    var m = String(u || '').match(/\/folders\/([\w-]{10,})/) || String(u || '').match(/[?&]id=([\w-]{10,})/) || String(u || '').match(/^([\w-]{20,})$/);
    return m ? m[1] : '';
  }
  function pintarDrive(sec, url) {
    if (!sec) return;
    var id = driveId(url);
    sec.hidden = !id;
    if (!id) return;
    var f = sec.querySelector('iframe'), src = 'https://drive.google.com/embeddedfolderview?id=' + id + '#grid';
    if (f.getAttribute('src') !== src) f.setAttribute('src', src);
    sec.querySelector('a').href = 'https://drive.google.com/drive/folders/' + id;
  }
  var hora = function (iso) { try { return new Date(iso).toLocaleString('es-ES', { weekday: 'long', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };

  // Página pública: lee y se actualiza sola cada 15 s (solo mientras está a la vista)
  var raiz = document.querySelector('main.pizarra[data-pizarra]');
  if (raiz) {
    var g = raiz.dataset.pizarra, cuerpo = raiz.querySelector('.pz-cuerpo'), v = -1;
    var leer = function () {
      fetch(/\.github\.io$/.test(location.hostname) ? '/_vivo/pizarra-' + encodeURIComponent(g) + '.json?t=' + Date.now() : '/pizarra/api?g=' + encodeURIComponent(g), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (p) {
        if (p.error) { cuerpo.innerHTML = '<p class="pz-vacia">El tablón aún no está listo.</p>'; return; }
        if (p.v === v) return;
        v = p.v;
        cuerpo.innerHTML = render(p.md, false);
        pintarDrive(raiz.querySelector('.pz-drive'), p.drive);
        raiz.querySelector('.pz-act').textContent = p.actualizado ? 'Actualizada el ' + hora(p.actualizado) : '';
      }).catch(function () { if (v < 0) cuerpo.innerHTML = '<p class="pz-vacia">No se ha podido cargar el tablón. Comprueba la conexión.</p>'; });
    };
    leer();
    setInterval(function () { if (document.visibilityState === 'visible') leer(); }, 15000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') leer(); });
  }
  return { prep: prep, render: render, driveId: driveId, pintarDrive: pintarDrive, hora: hora };
})();
