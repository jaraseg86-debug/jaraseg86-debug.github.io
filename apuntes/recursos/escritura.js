/* escritura.js — ✍️ Pizarra: para escribir (con el dedo o un rotulador táctil) y su vista para el alumnado.
 *
 *   window.ESCRITURA = {modo: 'profe', grupos: [{id, nombre}]}   /profe/pizarra/   (?g=<grupo>&f=<AAAA-MM-DD>)
 *   window.ESCRITURA = {modo: 'ver', g, nombre}                  /<grupo>/pizarra/ (#AAAA-MM-DD)
 *
 * Una pizarra por grupo y día, con varias páginas de 16:9 (1920×1080 «puntos»). Lo escrito se guarda como TRAZOS
 * (no como foto): ocupa poco y se puede seguir escribiendo otro día.
 *   trazo = {t: 'l' lápiz | 'f' fluorescente | 'g' goma, c: color, w: grosor, p: [x0, y0, x1, y1, …]}
 *   pizarra = {v, privada, paginas: [{fondo: 'blanco'|'cuadricula'|'pauta'|'ejes', trazos: [...]}]}
 * Se guarda sola en Cloudflare (functions/profe/api/escritura.js, claves «es:<grupo>:<fecha>») a los pocos segundos
 * de dejar de escribir, y al momento en este navegador por si se va la conexión.
 * El alumnado la ve en /<grupo>/pizarra/ (functions/escritura/api.js), salvo las marcadas «🔒 Solo para mí».
 */
(function () {
  'use strict';
  var CFG = window.ESCRITURA || {};
  var W = 1920, H = 1080;
  var ESPEJO = /\.github\.io$/.test(location.hostname);
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var lee = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var guarda = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  var pad = function (n) { return ('0' + n).slice(-2); };
  var hoy = function () { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var aFecha = function (f) { var p = f.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var DSEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var larga = function (f) { var d = aFecha(f); return DSEM[d.getDay()] + ' ' + d.getDate() + ' de ' + MES[d.getMonth()]; };
  var corta = function (f) { var d = aFecha(f); return DSEM[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MES[d.getMonth()].slice(0, 3); };

  /* =====================================================================
   * Dibujo (lo usan el editor y la vista del alumnado)
   * ===================================================================== */
  var FONDOS = [['blanco', '⬜', 'En blanco'], ['cuadricula', '▦', 'Cuadrícula'], ['pauta', '☰', 'Pauta'], ['ejes', '✚', 'Ejes cartesianos'], ['dos', '◫', 'En 2 partes'], ['tres', '▥', 'En 3 partes']];
  function pintarFondo(ctx, fondo) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    var linea = function (x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    var x, y, P = 60;
    if (fondo === 'cuadricula' || fondo === 'ejes') {
      ctx.strokeStyle = '#dfe6ef'; ctx.lineWidth = 1.5;
      for (x = W / 2 % P; x <= W; x += P) linea(x, 0, x, H);
      for (y = H / 2 % P; y <= H; y += P) linea(0, y, W, y);
    }
    if (fondo === 'dos' || fondo === 'tres') {   // 👥 en 2 o 3 columnas (equipos, juegos…), con un tono suave alterno
      var n = fondo === 'dos' ? 2 : 3, an = W / n;
      for (var k = 0; k < n; k++) { ctx.fillStyle = ['#ffffff', '#f3f6fb', '#ffffff'][k]; ctx.fillRect(k * an, 0, an, H); }
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4;
      for (k = 1; k < n; k++) linea(k * an, 24, k * an, H - 24);
    }
    if (fondo === 'pauta') {
      ctx.strokeStyle = '#d6e2f0'; ctx.lineWidth = 2;
      for (y = 120; y < H; y += 72) linea(0, y, W, y);
      ctx.strokeStyle = '#f2b8b8'; linea(150, 0, 150, H);
    }
    if (fondo === 'ejes') {
      var cx = W / 2, cy = H / 2;
      ctx.strokeStyle = '#475569'; ctx.fillStyle = '#475569'; ctx.lineWidth = 3;
      linea(16, cy, W - 16, cy); linea(cx, H - 16, cx, 16);
      ctx.beginPath(); ctx.moveTo(W - 10, cy); ctx.lineTo(W - 30, cy - 9); ctx.lineTo(W - 30, cy + 9); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx, 10); ctx.lineTo(cx - 9, 30); ctx.lineTo(cx + 9, 30); ctx.fill();
      ctx.font = '600 22px system-ui, sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.strokeStyle = '#475569';
      for (var i = -15; i <= 15; i++) {
        if (!i) continue;
        x = cx + i * P; if (x < 30 || x > W - 40) continue;
        linea(x, cy - 7, x, cy + 7); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(String(i).replace('-', '−'), x, cy + 12);
      }
      for (i = -8; i <= 8; i++) {
        if (!i) continue;
        y = cy - i * P; if (y < 40 || y > H - 20) continue;
        linea(cx - 7, y, cx + 7, y); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(String(i).replace('-', '−'), cx - 14, y);
      }
      ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText('0', cx - 10, cy + 10);
      ctx.font = 'italic 600 28px Georgia, serif'; ctx.fillStyle = '#475569';
      ctx.textAlign = 'right'; ctx.fillText('x', W - 20, cy + 16); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText('y', cx + 16, 14);
    }
    ctx.restore();
  }
  function trazar(ctx, st) {
    var p = st.p; if (!p || p.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = st.w;
    if (st.t === 'g') { ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = ctx.fillStyle = '#000'; }
    else if (st.t === 'f') { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.42; ctx.strokeStyle = ctx.fillStyle = st.c; }
    else ctx.strokeStyle = ctx.fillStyle = st.c;
    if (p.length === 2) { ctx.beginPath(); ctx.arc(p[0], p[1], st.w / 2, 0, Math.PI * 2); ctx.fill(); }
    else {
      ctx.beginPath(); ctx.moveTo(p[0], p[1]);
      if (p.length === 4 || st.r) for (var j = 2; j < p.length; j += 2) ctx.lineTo(p[j], p[j + 1]);   // rectas y figuras: sin suavizar
      else {
        for (var i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
        ctx.lineTo(p[p.length - 2], p[p.length - 1]);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  /* ---------- ✋ qué está tocando: punta fina, punta gruesa, dedo o palma ----------
   * Por el TAMAÑO del contacto que da la pantalla (PointerEvent width/height). Se calibra en ✍️ Pizarra → ⋯ →
   * «🎯 Rotulador y mano»: se toca unas veces con cada cosa y se guarda la medida típica de cada una (en este
   * dispositivo, «es_contacto»). Luego cada contacto se asigna a la más parecida, y cada una hace lo elegido:
   * 'herr' (la herramienta elegida), 'goma', 'fluor' o 'nada'. Sin calibrar: contacto grande (≥ 55 px) = palma = goma. */
  var TIPOS = [['fina', '✏️ Punta fina'], ['gruesa', '🖍️ Punta gruesa'], ['dedo', '☝️ Dedo'], ['palma', '✋ Palma o puño']];
  var ACCIONES = [['herr', 'La herramienta elegida'], ['goma', 'Borrar (goma)'], ['fluor', 'Fluorescente'], ['nada', 'Nada (no pinta)']];
  function leeContacto() { try { return JSON.parse(localStorage.getItem('es_contacto') || 'null'); } catch (e) { return null; } }
  var tamano = function (e) { return Math.max(e.width || 0, e.height || 0); };
  /** → 'raton' | 'fina' | 'gruesa' | 'dedo' | 'palma' | 'otro' */
  function clasificar(e) {
    if (e.pointerType === 'mouse') return 'raton';
    var k = CONTACTO, t = tamano(e);
    if (!k || !k.medias || !Object.keys(k.medias).length) return e.pointerType === 'touch' && t >= 55 ? 'palma' : 'otro';
    var mejor = 'otro', d = 1e9;
    Object.keys(k.medias).forEach(function (c) { var dd = Math.abs(Math.log((t + 1) / (k.medias[c] + 1))); if (dd < d) { d = dd; mejor = c; } });
    return mejor;
  }
  /** lo que hace ese contacto: 'herr' | 'goma' | 'fluor' | 'nada' (y si es la palma, para la goma ancha) */
  function accionDe(e) {
    if (CONTACTO && CONTACTO.desactivado) return { a: 'herr', c: 'otro' };
    var c = clasificar(e), acc = (CONTACTO && CONTACTO.acciones) || {};
    var a = c === 'raton' || c === 'otro' ? 'herr' : acc[c] || (c === 'palma' ? 'goma' : 'herr');
    if (c === 'palma' && a === 'goma' && CONTACTO && CONTACTO.palma === false) a = 'herr';
    return { a: a, c: c };
  }

  /** una página entera (fondo + trazos) en un lienzo de anchura «ancho» píxeles */
  function lienzoPagina(pag, ancho) {
    var s = ancho / W, c = document.createElement('canvas'), t = document.createElement('canvas');
    c.width = t.width = Math.round(W * s); c.height = t.height = Math.round(H * s);
    var cx = c.getContext('2d'), tx = t.getContext('2d');
    cx.setTransform(s, 0, 0, s, 0, 0); pintarFondo(cx, pag.fondo);
    tx.setTransform(s, 0, 0, s, 0, 0); (pag.trazos || []).forEach(function (st) { trazar(tx, st); });
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(t, 0, 0);
    return c;
  }
  function descargar(canvas, nombre) {
    canvas.toBlob(function (b) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nombre;
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }, 'image/png');
  }
  /** imprimir / guardar como PDF: una página apaisada por hoja */
  function imprimir(paginas, titulo) {
    var caja = document.createElement('div'); caja.className = 'es-imprimir';
    caja.innerHTML = paginas.map(function (p, i) { return '<figure><img alt="Página ' + (i + 1) + '" src="' + lienzoPagina(p, 1600).toDataURL('image/png') + '"><figcaption>' + esc(titulo) + ' · ' + (i + 1) + '/' + paginas.length + '</figcaption></figure>'; }).join('');
    document.body.appendChild(caja); document.documentElement.classList.add('es-imprimiendo');
    var fin = function () { caja.remove(); document.documentElement.classList.remove('es-imprimiendo'); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    setTimeout(function () { window.print(); setTimeout(fin, 60000); }, 200);
  }

  // (estas variables, aquí arriba: las funciones de abajo se usan también en las páginas de tema)
  var INL = null, CACHE = {}, clicListo = false, CONTACTO = leeContacto();
  window.MJ_ESCRITURA = { lienzoPagina: lienzoPagina, inline: inline, insertar: insertar, anotar: anotar };
  // 🖊 «Anotar encima» en las páginas de tema, en la zona del profe o en la pizarra de clase
  if (document.querySelector('.ficha-cont') && (/^\/profe\//.test(location.pathname) || lee('mj_profe') === '1')) botonAnotar();
  if (CFG.modo === 'ver') { ver(); return; }
  if (CFG.modo === 'inline') { inline({ g: CFG.g, tema: CFG.tema || temaDeUrl(), profe: false }); return; }
  if (CFG.modo !== 'profe') return;

  /* =====================================================================
   * ✍️ Editor (zona del profe)
   * ===================================================================== */
  var COLORES = [['#1f2937', 'Negro'], ['#1d4ed8', 'Azul'], ['#dc2626', 'Rojo'], ['#15803d', 'Verde'], ['#ea580c', 'Naranja'], ['#7c3aed', 'Morado']];
  var FLUOR = [['#facc15', 'Amarillo'], ['#4ade80', 'Verde'], ['#f472b6', 'Rosa'], ['#60a5fa', 'Azul'], ['#fb923c', 'Naranja']];
  var GROSOR = { l: [3, 6, 12], f: [22, 34, 52], g: [28, 60, 130], b: [10, 18, 34] };
  var HERR = [['l', '✏️', 'Lápiz'], ['f', '🖍️', 'Fluorescente'], ['r', '📐', 'Rectas y figuras (tócalo otra vez para elegir)'], ['g', '🧽', 'Goma (por zona)'], ['b', '✂️', 'Borrar trazos enteros']];
  var FORMAS = [['recta', '／', 'Recta'], ['flecha', '→', 'Flecha'], ['rect', '▭', 'Rectángulo'], ['elipse', '◯', 'Círculo o elipse'], ['tri', '△', 'Triángulo']];
  /** los puntos de una figura arrastrada de (x0, y0) a (x1, y1) */
  function figura(forma, x0, y0, x1, y1) {
    var R = function (v) { return Math.round(v * 10) / 10; };
    if (forma === 'rect') return [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0];
    if (forma === 'tri') return [R((x0 + x1) / 2), y0, x1, y1, x0, y1, R((x0 + x1) / 2), y0];
    if (forma === 'elipse') {
      var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2, o = [];
      for (var i = 0; i <= 72; i++) { var a = i / 72 * 2 * Math.PI; o.push(R(cx + rx * Math.cos(a)), R(cy + ry * Math.sin(a))); }
      return o;
    }
    if (forma === 'flecha') {
      var dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy) || 1, h = Math.min(40, L * 0.35), ux = dx / L, uy = dy / L;
      return [x0, y0, x1, y1, R(x1 - ux * h - uy * h * 0.6), R(y1 - uy * h + ux * h * 0.6), x1, y1, R(x1 - ux * h + uy * h * 0.6), R(y1 - uy * h - ux * h * 0.6)];
    }
    return [x0, y0, x1, y1];
  }
  var PALMA = 55;   // px de contacto: a partir de ahí, se entiende que es la palma (o el puño) y borra

  var urlP = new URLSearchParams(location.search);
  // ✍️ dentro de los apuntes (abierta en una ventana encima del tema): ?embed=1, y para crear una página ligada a un
  // sitio: &nueva=1&tema=<tema>&ancla=<clave>&tit=<texto>; para seguir una: &p=<página>; 📚 de los apuntes: &apuntes=<tema>
  var EMBED = urlP.get('embed') === '1', AP = (urlP.get('apuntes') || '').toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(AP)) AP = '';
  var NUEVA = urlP.get('nueva') === '1' ? { tema: urlP.get('tema') || AP, k: urlP.get('ancla') || '', tit: urlP.get('tit') || '' } : null, PAG0 = urlP.get('p');
  if (EMBED) document.documentElement.classList.add('es-embed');
  var grupos = (CFG.grupos || []).concat([{ id: 'profe', nombre: '🔒 Solo para mí (sin grupo)' }]);
  var existeG = function (g) { return grupos.some(function (x) { return x.id === g; }); };
  var G = urlP.get('g'), F = urlP.get('f') || hoy();
  if (!existeG(G)) G = (window.MJ_HORA && window.MJ_HORA.grupoAhora()) || lee('rg_g') || (grupos[0] || {}).id;
  if (!existeG(G)) G = grupos[0].id;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(F)) F = hoy();
  var nombreG = function (g) { return AP ? '📚 Apuntes de ' + AP.toUpperCase() : (grupos.filter(function (x) { return x.id === g; })[0] || {}).nombre || g; };

  var est = JSON.parse(lee('es_ajustes') || '{}');
  var forma = est.forma || 'recta';
  var herr = est.herr || 'l', color = est.color || COLORES[0][0], colorF = est.colorF || FLUOR[0][0], gros = est.gros || { l: 1, f: 1, g: 1, b: 1, r: 1 };
  var palma = est.palma !== false;
  var guardarAjustes = function () { guarda('es_ajustes', JSON.stringify({ forma: forma, herr: herr, color: color, colorF: colorF, gros: gros, palma: palma, fondo: est.fondo })); };

  var DOC = null, PAG = 0, DESH = [], REH = [], INDICE = [];
  var sucio = false, cambios = 0, guardando = false, tGuardar = null, primerCambio = 0;

  /* ---------- montaje ---------- */
  var app = document.createElement('div'); app.className = 'es-app';
  app.innerHTML = '<nav class="es-herr" aria-label="Herramientas"></nav>' +
    '<div class="es-zona"><div class="es-hoja"><canvas class="es-c-fondo"></canvas><canvas class="es-c-tinta"></canvas><canvas class="es-c-vivo"></canvas></div>' +
    '<button type="button" class="es-estado" data-a="menu"></button></div><div class="es-pop" hidden></div>';
  document.body.appendChild(app);
  document.documentElement.classList.add('es-activa');
  var barra = $('.es-herr', app), zona = $('.es-zona', app), hoja = $('.es-hoja', app), pop = $('.es-pop', app), estadoEl = $('.es-estado', app);
  var cF = $('.es-c-fondo', app), cT = $('.es-c-tinta', app), cV = $('.es-c-vivo', app);
  var xF = cF.getContext('2d'), xT = cT.getContext('2d'), xV = cV.getContext('2d', { desynchronized: true }) || cV.getContext('2d');
  var S = 1, DPR = 1;

  function pagina() { return DOC.paginas[PAG]; }
  function medir() {
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    var r = zona.getBoundingClientRect();
    S = Math.max(0.05, Math.min((r.width - 8) / W, (r.height - 8) / H));
    hoja.style.width = Math.round(W * S) + 'px'; hoja.style.height = Math.round(H * S) + 'px';
    [cF, cT, cV].forEach(function (c) { c.width = Math.round(W * S * DPR); c.height = Math.round(H * S * DPR); });
    [xF, xT, xV].forEach(function (x) { x.setTransform(S * DPR, 0, 0, S * DPR, 0, 0); });
    repintar();
  }
  function repintar() {
    if (!DOC) return;
    xF.save(); xF.setTransform(1, 0, 0, 1, 0, 0); xF.clearRect(0, 0, cF.width, cF.height); xF.restore();
    pintarFondo(xF, pagina().fondo);
    repintarTinta();
  }
  function repintarTinta() {
    xT.save(); xT.setTransform(1, 0, 0, 1, 0, 0); xT.clearRect(0, 0, cT.width, cT.height); xT.restore();
    pagina().trazos.forEach(function (st) { trazar(xT, st); });
  }

  /* ---------- barra de herramientas ---------- */
  function pintarBarra() {
    var col = herr === 'f' ? colorF : color;
    barra.innerHTML =
      '<button type="button" data-a="volver" title="Volver">←</button><span class="es-sep"></span>' +
      HERR.map(function (h) { return '<button type="button" data-h="' + h[0] + '" class="' + (herr === h[0] ? 'on' : '') + '" title="' + h[2] + '">' + (h[0] === 'r' ? '<span class="es-forma">' + (FORMAS.filter(function (f) { return f[0] === forma; })[0] || FORMAS[0])[1] + '</span>' : h[1]) + '</button>'; }).join('') +
      '<button type="button" data-a="color" title="Color y grosor"><i class="es-punto" style="background:' + col + ';width:' + (6 + 6 * (gros[herr] || 1)) + 'px;height:' + (6 + 6 * (gros[herr] || 1)) + 'px"></i></button>' +
      '<button type="button" data-a="fondo" title="Fondo de la página">' + (FONDOS.filter(function (f) { return f[0] === (DOC ? pagina().fondo : 'blanco'); })[0] || FONDOS[0])[1] + '</button>' +
      '<span class="es-sep"></span>' +
      '<button type="button" data-a="deshacer" title="Deshacer (Ctrl+Z)"' + (DESH.length ? '' : ' disabled') + '>↶</button>' +
      '<button type="button" data-a="rehacer" title="Rehacer (Ctrl+Y)"' + (REH.length ? '' : ' disabled') + '>↷</button>' +
      '<button type="button" data-a="vaciar" title="Borrar toda esta página">🧹</button>' +
      '<span class="es-sep"></span>' +
      '<button type="button" data-a="ant" title="Página anterior"' + (PAG > 0 ? '' : ' disabled') + '>▲</button>' +
      '<span class="es-npag">' + (DOC ? (PAG + 1) + '/' + DOC.paginas.length : '') + '</span>' +
      '<button type="button" data-a="sig" title="Página siguiente"' + (DOC && PAG < DOC.paginas.length - 1 ? '' : ' disabled') + '>▼</button>' +
      '<button type="button" data-a="nueva" title="Página nueva">＋</button>' +
      '<span class="es-sep"></span><button type="button" data-a="menu" title="Grupo, día, exportar…">⋯</button>';
  }
  function estado(txt) {
    estadoEl.innerHTML = '<b>' + esc(nombreG(G)) + '</b>' + (AP ? '' : ' · ' + esc(F === hoy() ? 'hoy' : corta(F))) + (DOC && DOC.privada && G !== 'profe' ? ' · 🔒' : '') + ' · <span>' + esc(txt || '') + '</span>';
  }

  /* ---------- ventanitas (color, fondo, menú) ---------- */
  function abrirPop(tipo, boton) {
    if (!pop.hidden && pop.dataset.tipo === tipo) { cerrarPop(); return; }
    pop.dataset.tipo = tipo;
    var h = '';
    if (tipo === 'forma') {
      h = '<p class="es-pop-t">Figura</p><div class="es-fondos">' + FORMAS.map(function (f) { return '<button type="button" data-forma="' + f[0] + '" class="' + (forma === f[0] ? 'on' : '') + '"><span>' + f[1] + '</span>' + f[2] + '</button>'; }).join('') + '</div>' +
        '<p class="es-pop-t">Arrastra para dibujarla (del punto de partida al de llegada). El color y el grosor, los del lápiz.</p>';
    } else if (tipo === 'color') {
      var lista = herr === 'f' ? FLUOR : COLORES, actual = herr === 'f' ? colorF : color, gk = herr === 'r' ? 'l' : herr;
      h = (herr === 'g' || herr === 'b' ? '' : '<p class="es-pop-t">Color</p><div class="es-colores">' + lista.map(function (c) { return '<button type="button" data-color="' + c[0] + '" title="' + c[1] + '" class="' + (c[0] === actual ? 'on' : '') + '" style="background:' + c[0] + '"></button>'; }).join('') + '</div>') +
        '<p class="es-pop-t">Grosor</p><div class="es-grosores">' + [0, 1, 2].map(function (i) { var w = Math.max(4, Math.min(34, GROSOR[gk][i] * (gk === 'l' ? 1.6 : 0.45))); return '<button type="button" data-gros="' + i + '" class="' + ((gros[herr] || 1) === i ? 'on' : '') + '"><i style="width:' + w + 'px;height:' + w + 'px;background:' + (herr === 'g' || herr === 'b' ? '#94a3b8' : actual) + '"></i></button>'; }).join('') + '</div>';
    } else if (tipo === 'fondo') {
      h = '<p class="es-pop-t">Fondo de esta página</p><div class="es-fondos">' + FONDOS.map(function (f) { return '<button type="button" data-fondo="' + f[0] + '" class="' + (pagina().fondo === f[0] ? 'on' : '') + '"><span>' + f[1] + '</span>' + f[2] + '</button>'; }).join('') + '</div>';
    } else {
      var otras = INDICE.filter(function (x) { return x.f !== F; }).sort(function (a, b) { return a.f < b.f ? 1 : -1; }).slice(0, 30);
      h = AP ? '<p class="es-pop-t">📚 Pizarra de los apuntes</p><p class="es-chips"><small>Ligada al tema ' + esc(AP.toUpperCase()) + ': la ven todos los grupos, también otros cursos.</small></p>' +
        '<p class="es-chips"><button type="button" data-m="png">⬇ Imagen de esta página</button><button type="button" data-m="pdf">🖨 PDF (todas)</button></p>' : '<p class="es-pop-t">Grupo</p><select data-m="grupo">' + grupos.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === G ? ' selected' : '') + '>' + esc(x.nombre) + '</option>'; }).join('') + '</select>' +
        '<p class="es-pop-t">Día</p><p class="es-chips">' + (F !== hoy() ? '<button type="button" data-dia="' + hoy() + '">Hoy</button>' : '<b>Hoy, ' + esc(larga(F)) + '</b>') + '</p>' +
        (otras.length ? '<p class="es-pop-t">Pizarras anteriores de ' + esc(nombreG(G)) + '</p><p class="es-chips">' + otras.map(function (x) { return '<button type="button" data-dia="' + x.f + '"' + (x.f === F ? ' class="on"' : '') + '>' + esc(corta(x.f)) + ' <small>' + x.n + ' pág.' + (x.privada && G !== 'profe' ? ' 🔒' : '') + '</small></button>'; }).join('') + '</p>' : '') +
        (G !== 'profe' ? '<label class="es-chk"><input type="checkbox" data-m="privada"' + (DOC.privada ? ' checked' : '') + '> 🔒 Solo para mí (el alumnado no la ve)</label>' +
          '<p class="es-chips"><a href="/' + encodeURIComponent(G) + '/pizarra/#' + F + '" target="_blank" rel="noopener">👀 Ver como el alumnado</a></p>' : '') +
        '<label class="es-chk"><input type="checkbox" data-m="palma"' + (palma ? ' checked' : '') + '> ✋ Borrar con la palma o el puño</label>' +
        '<p class="es-chips"><button type="button" data-m="calibrar">🎯 Rotulador y mano…</button>' + (CONTACTO && CONTACTO.medias ? '<small>calibrado</small>' : '') + '</p>' +
        '<p class="es-chips"><button type="button" data-m="png">⬇ Imagen de esta página</button><button type="button" data-m="pdf">🖨 PDF (todas)</button><button type="button" data-m="pantalla">⛶ Pantalla completa</button></p>' +
        '<p class="es-chips"><button type="button" data-m="quitarpag"' + (DOC.paginas.length > 1 ? '' : ' disabled') + '>Quitar esta página</button><button type="button" data-m="borrar" class="peligro">🗑 Borrar esta pizarra</button></p>';
    }
    pop.innerHTML = h; pop.hidden = false;
    var r = boton.getBoundingClientRect(), ra = app.getBoundingClientRect();
    if (app.classList.contains('vertical')) { pop.style.left = (r.right - ra.left + 8) + 'px'; pop.style.top = Math.max(8, Math.min(r.top - ra.top, ra.height - pop.offsetHeight - 8)) + 'px'; }
    else { pop.style.top = (r.bottom - ra.top + 8) + 'px'; pop.style.left = Math.max(8, Math.min(r.left - ra.left, ra.width - pop.offsetWidth - 8)) + 'px'; }
  }
  function cerrarPop() { pop.hidden = true; pop.dataset.tipo = ''; }

  barra.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b || b.disabled) return;
    if (!DOC && b.dataset.a !== 'volver') return;   // aún cargando
    if (b.dataset.h === 'r' && herr === 'r') { abrirPop('forma', b); return; }   // 📐 otra vez: elegir la figura
    if (b.dataset.h) { herr = b.dataset.h; guardarAjustes(); cerrarPop(); pintarBarra(); if (herr === 'r') abrirPop('forma', b); return; }
    var a = b.dataset.a;
    if (a === 'volver' && EMBED) { estado('Guardando…'); guardar().then(function () { parent.postMessage({ es: 'cerrar' }, location.origin); }); return; }
    if (a === 'volver') { guardar(); if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) history.back(); else location.href = '/profe/'; }
    else if (a === 'color' || a === 'fondo' || a === 'menu') abrirPop(a, b);
    else if (a === 'deshacer') deshacer();
    else if (a === 'rehacer') rehacer();
    else if (a === 'vaciar') { if (!pagina().trazos.length) return; accion({ tipo: 'vaciar', pag: PAG, trazos: pagina().trazos.slice() }); }
    else if (a === 'ant') irPagina(PAG - 1);
    else if (a === 'sig') irPagina(PAG + 1);
    else if (a === 'nueva') { DOC.paginas.splice(PAG + 1, 0, { fondo: pagina().fondo, trazos: [] }); cambio(); irPagina(PAG + 1); }
  });
  estadoEl.addEventListener('click', function () { if (DOC) abrirPop('menu', estadoEl); });
  pop.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.color) { if (herr === 'f') colorF = b.dataset.color; else { color = b.dataset.color; if (herr !== 'r') herr = 'l'; } guardarAjustes(); pintarBarra(); cerrarPop(); return; }
    if (b.dataset.forma) { forma = b.dataset.forma; herr = 'r'; guardarAjustes(); pintarBarra(); cerrarPop(); return; }
    if (b.dataset.gros) { gros[herr] = +b.dataset.gros; guardarAjustes(); pintarBarra(); cerrarPop(); return; }
    if (b.dataset.fondo) { var antes = pagina().fondo; if (antes !== b.dataset.fondo) accion({ tipo: 'fondo', pag: PAG, antes: antes, despues: b.dataset.fondo }); if (!/^(dos|tres)$/.test(b.dataset.fondo)) est.fondo = b.dataset.fondo; guardarAjustes(); cerrarPop(); return; }
    if (b.dataset.dia) { cerrarPop(); abrir(G, b.dataset.dia); return; }
    var m = b.dataset.m;
    if (m === 'calibrar') { cerrarPop(); calibrar(); return; }
    if (m === 'png') descargar(lienzoPagina(pagina(), W), 'pizarra-' + G + '-' + F + '-p' + (PAG + 1) + '.png');
    else if (m === 'pdf') { cerrarPop(); imprimir(DOC.paginas, nombreG(G) + ' · ' + larga(F)); }
    else if (m === 'pantalla') { cerrarPop(); if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {}); }
    else if (m === 'quitarpag') { if (confirm('¿Quitar la página ' + (PAG + 1) + '? No se puede deshacer.')) { DOC.paginas.splice(PAG, 1); DESH = DESH.filter(function (x) { return x.pag !== PAG; }); REH = []; DESH.forEach(function (x) { if (x.pag > PAG) x.pag--; }); cambio(); cerrarPop(); irPagina(Math.min(PAG, DOC.paginas.length - 1)); } }
    else if (m === 'borrar') { if (confirm('¿Borrar la pizarra de ' + nombreG(G) + ' del ' + larga(F) + ' entera? No se puede deshacer.')) { cerrarPop(); borrarPizarra(); } }
  });
  pop.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.dataset.m === 'grupo') { cerrarPop(); abrir(t.value, F); }
    else if (t.dataset.m === 'privada') { DOC.privada = t.checked; cambio(); estado('…'); }
    else if (t.dataset.m === 'palma') { palma = t.checked; guardarAjustes(); }
  });
  document.addEventListener('pointerdown', function (ev) { if (!pop.hidden && !pop.contains(ev.target) && !ev.target.closest('[data-a="color"],[data-a="fondo"],[data-a="menu"]')) cerrarPop(); }, true);

  /* ---------- páginas, deshacer ---------- */
  function irPagina(i) { if (!DOC.paginas[i]) return; PAG = i; repintar(); pintarBarra(); }
  function aplicar(x) {
    var pg = DOC.paginas[x.pag]; if (!pg) return;
    if (x.tipo === 'add') pg.trazos.push(x.st);
    else if (x.tipo === 'del') x.items.forEach(function (it) { var i = pg.trazos.indexOf(it.st); if (i >= 0) pg.trazos.splice(i, 1); });
    else if (x.tipo === 'vaciar') pg.trazos = [];
    else if (x.tipo === 'fondo') pg.fondo = x.despues;
  }
  function revertir(x) {
    var pg = DOC.paginas[x.pag]; if (!pg) return;
    if (x.tipo === 'add') { var i = pg.trazos.lastIndexOf(x.st); if (i >= 0) pg.trazos.splice(i, 1); }
    else if (x.tipo === 'del') x.items.slice().sort(function (a, b) { return a.i - b.i; }).forEach(function (it) { pg.trazos.splice(Math.min(it.i, pg.trazos.length), 0, it.st); });
    else if (x.tipo === 'vaciar') pg.trazos = x.trazos.slice();
    else if (x.tipo === 'fondo') pg.fondo = x.antes;
  }
  /** acción nueva (los trazos de lápiz ya están en la página: solo se apuntan) */
  function accion(x, yaHecha) {
    if (!yaHecha) aplicar(x);
    DESH.push(x); if (DESH.length > 300) DESH.shift(); REH = [];
    if (x.tipo !== 'add') repintar();
    cambio(); pintarBarra();
  }
  function deshacer() { var x = DESH.pop(); if (!x) return; if (x.pag !== PAG) PAG = x.pag; revertir(x); REH.push(x); repintar(); cambio(); pintarBarra(); }
  function rehacer() { var x = REH.pop(); if (!x) return; if (x.pag !== PAG) PAG = x.pag; aplicar(x); DESH.push(x); repintar(); cambio(); pintarBarra(); }
  document.addEventListener('keydown', function (ev) {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); if (ev.shiftKey) rehacer(); else deshacer(); }
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); rehacer(); }
    else if (ev.key === 'PageDown') irPagina(PAG + 1);
    else if (ev.key === 'PageUp') irPagina(PAG - 1);
  });

  /* ---------- escribir ---------- */
  var activos = {}, borrando = {}, pedido = false;
  var punto = function (ev) { var r = cV.getBoundingClientRect(); return [Math.round((ev.clientX - r.left) / S * 10) / 10, Math.round((ev.clientY - r.top) / S * 10) / 10]; };
  var esPalma = function (ev) { var x = accionDe(ev); return palma && x.c === 'palma' && x.a === 'goma'; };
  function grosorDe(t) { var k = t === 'r' ? 'l' : t; return GROSOR[k][gros[t] != null ? gros[t] : 1]; }
  cV.addEventListener('pointerdown', function (ev) {
    if (!DOC || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    ev.preventDefault(); cerrarPop();
    try { cV.setPointerCapture(ev.pointerId); } catch (e) {}
    var ac = accionDe(ev);
    if (ac.a === 'nada') return;
    if (ac.c === 'palma' && ac.a === 'goma' && !palma) ac.a = 'herr';
    var p = punto(ev), t = ac.a === 'goma' ? (ac.c === 'palma' ? 'palma' : 'g') : ac.a === 'fluor' ? 'f' : herr;
    if (t === 'b') { borrando[ev.pointerId] = []; borrarEn(ev.pointerId, p); return; }
    var st = t === 'palma' ? { t: 'g', c: '', w: 140, p: p } : t === 'g' ? { t: 'g', c: '', w: grosorDe('g'), p: p } :
      { t: t === 'f' ? 'f' : 'l', c: t === 'f' ? colorF : color, w: grosorDe(t), p: p };
    if (t === 'r') st.r = 1;
    activos[ev.pointerId] = { st: st, recta: t === 'r', forma: forma, x0: p[0], y0: p[1] };
    if (st.t === 'g') trazar(xT, st);
    pedirVivo();
  });
  cV.addEventListener('pointermove', function (ev) {
    var a = activos[ev.pointerId];
    if (borrando[ev.pointerId]) { (ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev]).forEach(function (e) { borrarEn(ev.pointerId, punto(e)); }); return; }
    if (!a) { if (herr === 'g' && ev.pointerType === 'mouse') { cursorGoma = punto(ev); pedirVivo(); } return; }
    ev.preventDefault();
    var evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev]; if (!evs.length) evs = [ev];
    evs.forEach(function (e) {
      var p = punto(e), q = a.st.p;
      if (a.recta) { a.st.p = figura(a.forma, a.x0, a.y0, p[0], p[1]); return; }
      // si la palma se apoya ya empezado el trazo, pasa a borrar
      if (a.st.t !== 'g' && esPalma(e) && q.length <= 8) { a.st = { t: 'g', c: '', w: 140, p: [p[0], p[1]] }; return; }
      var dx = p[0] - q[q.length - 2], dy = p[1] - q[q.length - 1];
      if (dx * dx + dy * dy < 2.2) return;
      q.push(p[0], p[1]);
      if (a.st.t === 'g') trazar(xT, { t: 'g', w: a.st.w, p: q.slice(-4) });
    });
    if (a.st.t === 'g') cursorGoma = a.st.p.slice(-2);
    pedirVivo();
  });
  var punto0 = function (st) { var q = st.p, mx = 0; for (var i = 2; i < q.length; i += 2) mx = Math.max(mx, Math.abs(q[i] - q[0]) + Math.abs(q[i + 1] - q[1])); return mx; };
  function terminar(ev) {
    if (borrando[ev.pointerId]) {
      var items = borrando[ev.pointerId]; delete borrando[ev.pointerId];
      if (items.length) accion({ tipo: 'del', pag: PAG, items: items }, true);
      return;
    }
    var a = activos[ev.pointerId]; if (!a) return;
    delete activos[ev.pointerId];
    var st = a.st;
    if (a.recta && punto0(st) < 4) st.p = [a.x0, a.y0];   // un toque sin arrastrar: un punto
    pagina().trazos.push(st);
    if (st.t !== 'g') trazar(xT, st);
    cursorGoma = null;
    accion({ tipo: 'add', pag: PAG, st: st }, true);
    pedirVivo();
  }
  cV.addEventListener('pointerup', terminar);
  cV.addEventListener('pointercancel', terminar);
  cV.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') { cursorGoma = null; pedirVivo(); } });
  cV.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
  var cursorGoma = null;
  function pedirVivo() { if (pedido) return; pedido = true; requestAnimationFrame(dibujarVivo); }
  function dibujarVivo() {
    pedido = false;
    xV.save(); xV.setTransform(1, 0, 0, 1, 0, 0); xV.clearRect(0, 0, cV.width, cV.height); xV.restore();
    Object.keys(activos).forEach(function (k) { var st = activos[k].st; if (st.t !== 'g') trazar(xV, st); });
    var goma = Object.keys(activos).map(function (k) { return activos[k].st; }).filter(function (st) { return st.t === 'g'; })[0];
    if (cursorGoma && (goma || herr === 'g')) {
      xV.save(); xV.strokeStyle = 'rgba(100,116,139,.8)'; xV.lineWidth = 2 / S; xV.setLineDash([6 / S, 5 / S]);
      xV.beginPath(); xV.arc(cursorGoma[0], cursorGoma[1], (goma ? goma.w : grosorDe('g')) / 2, 0, Math.PI * 2); xV.stroke(); xV.restore();
    }
  }
  /** ✂️ borra los trazos enteros que toca */
  function borrarEn(id, p) {
    var pg = pagina(), r = grosorDe('b'), quitados = false;
    for (var i = pg.trazos.length - 1; i >= 0; i--) {
      var st = pg.trazos[i]; if (st.t === 'g') continue;
      if (toca(st, p[0], p[1], r + st.w / 2)) { borrando[id].push({ st: st, i: i }); pg.trazos.splice(i, 1); quitados = true; }
    }
    if (quitados) repintarTinta();
  }
  function toca(st, x, y, r) {
    var q = st.p, r2 = r * r;
    if (q.length === 2) return (q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y) <= r2;
    for (var i = 0; i < q.length - 2; i += 2) {
      var ax = q[i], ay = q[i + 1], bx = q[i + 2], by = q[i + 3], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      var t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0, px = ax + t * dx - x, py = ay + t * dy - y;
      if (px * px + py * py <= r2) return true;
    }
    return false;
  }

  /* ---------- guardar y abrir ---------- */
  var claveLocal = function () { return AP ? 'es_ap_' + AP : 'es_' + G + '_' + F; };
  var api = function (g, f) { return AP ? '/profe/api/escritura?t=' + encodeURIComponent(AP) : '/profe/api/escritura?g=' + encodeURIComponent(g) + (f ? '&f=' + encodeURIComponent(f) : ''); };
  function cambio() {
    sucio = true; cambios++;
    if (!primerCambio) primerCambio = Date.now();
    guarda(claveLocal(), JSON.stringify({ doc: DOC, sucio: true }));
    estado('✎ sin guardar');
    clearTimeout(tGuardar);
    tGuardar = setTimeout(guardar, Date.now() - primerCambio > 40000 ? 300 : 7000);
  }
  function guardar() {
    if (!sucio || guardando || !DOC) return Promise.resolve();
    // si aún se está escribiendo, esperar a soltar
    if (Object.keys(activos).length) { clearTimeout(tGuardar); tGuardar = setTimeout(guardar, 1500); return Promise.resolve(); }
    guardando = true;
    var n = cambios, g = G, f = F, doc = DOC;
    doc.v = (doc.v || 0) + 1;
    estado('Guardando…');
    return fetch(api(g, f), { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc: doc }) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || ('Error ' + r.status)); return d; }); })
      .then(function (d) {
        guardando = false;
        if (g !== G || f !== F) return;
        INDICE = d.indice || INDICE;
        if (cambios === n) { sucio = false; primerCambio = 0; guarda(claveLocal(), JSON.stringify({ doc: DOC, sucio: false })); var a = new Date(); estado('✓ Guardado ' + a.getHours() + ':' + pad(a.getMinutes())); }
        else { clearTimeout(tGuardar); tGuardar = setTimeout(guardar, 3000); }
      }).catch(function (e) {
        guardando = false;
        if (g === G && f === F) estado('⚠️ ' + (/403|JSON/.test(e.message) ? 'vuelve a entrar en /profe' : 'sin conexión') + ': guardado en este dispositivo');
        clearTimeout(tGuardar); tGuardar = setTimeout(guardar, 20000);
      });
  }
  function nuevaPizarra() { return { v: 0, privada: !AP && G === 'profe', paginas: [{ fondo: est.fondo || 'blanco', trazos: [] }] }; }
  function abrir(g, f) {
    var seguir = sucio ? guardar() : Promise.resolve();
    seguir.then(function () {
      G = g; F = f; DOC = null; DESH = []; REH = []; PAG = 0; sucio = false; primerCambio = 0;
      guarda('rg_g', g === 'profe' ? lee('rg_g') : g);
      if (!EMBED) history.replaceState(null, '', location.pathname + '?g=' + encodeURIComponent(g) + (f !== hoy() ? '&f=' + f : ''));
      estado('Abriendo…');
      Promise.all([
        fetch(api(g, f), { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
        AP ? Promise.resolve(null) : fetch(api(g), { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      ]).then(function (res) {
        if (g !== G || f !== F) return;
        var nube = res[0] && res[0].doc, local = null;
        INDICE = (res[1] && res[1].pizarras) || [];
        try { local = JSON.parse(lee(claveLocal()) || 'null'); } catch (e) {}
        if (local && local.sucio && local.doc && (!nube || (local.doc.v || 0) >= (nube.v || 0))) { DOC = local.doc; cambio(); }
        else DOC = nube || (local && local.doc) || nuevaPizarra();
        if (!DOC.paginas || !DOC.paginas.length) DOC.paginas = [{ fondo: 'blanco', trazos: [] }];
        DOC.paginas.forEach(function (p) { p.trazos = p.trazos || []; p.fondo = p.fondo || 'blanco'; });
        PAG = DOC.paginas.length - 1;   // se sigue por la última página
        if (PAG0 != null && DOC.paginas[+PAG0]) PAG = +PAG0;
        if (NUEVA && NUEVA.k) {
          // ✍️ página nueva ligada a un sitio de los apuntes (si la única que hay está vacía y sin ligar, se usa esa)
          var u = DOC.paginas[DOC.paginas.length - 1], pg = { fondo: est.fondo || 'blanco', trazos: [], ancla: { tema: NUEVA.tema, k: NUEVA.k, tit: NUEVA.tit } };
          if (DOC.paginas.length === 1 && !u.trazos.length && !u.ancla) DOC.paginas[0] = pg; else DOC.paginas.push(pg);
          PAG = DOC.paginas.length - 1; NUEVA = null; cambio();
          history.replaceState(null, '', location.pathname + location.search.replace(/([?&])nueva=1&?/, '$1') + '&p=' + PAG);
        }
        if (!sucio) estado(res[0] ? (nube ? '✓ Guardada' : 'Nueva') : '⚠️ sin conexión: lo que escribas se guarda en este dispositivo');
        medir(); pintarBarra();
      });
    });
  }
  function borrarPizarra() {
    var g = G, f = F;
    fetch(api(g, f), { method: 'DELETE', credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      guarda('es_' + g + '_' + f, null); sucio = false; INDICE = d.indice || [];
      DOC = nuevaPizarra(); DESH = []; REH = []; PAG = 0; medir(); pintarBarra(); estado('Borrada');
    }).catch(function () { estado('⚠️ No se pudo borrar (sin conexión)'); });
  }
  // antes de irse (o de que el candado mande a otra página), guardar
  document.addEventListener('visibilitychange', function () { if (document.hidden) guardar(); });
  window.addEventListener('pagehide', function () {
    if (!sucio || !DOC) return;
    var body = JSON.stringify({ doc: Object.assign({}, DOC, { v: (DOC.v || 0) + 1 }) });
    if (body.length < 60000) { try { fetch(api(G, F), { method: 'PUT', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: body }); } catch (e) {} }
  });

  /* ---------- tamaño y orientación ---------- */
  function orientar() {
    var r = app.getBoundingClientRect();
    app.classList.toggle('vertical', r.width / Math.max(1, r.height) > 1.25);
  }
  var tMedir = null;
  window.addEventListener('resize', function () { clearTimeout(tMedir); tMedir = setTimeout(function () { orientar(); medir(); }, 120); });
  // la barra del ⏱ (arriba o abajo) cambia el hueco
  new MutationObserver(function () { clearTimeout(tMedir); tMedir = setTimeout(function () { orientar(); medir(); }, 260); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  orientar(); pintarBarra(); estado('Abriendo…');
  abrir(G, F);

  /* =====================================================================
   * 👀 Vista del alumnado: /<grupo>/pizarra/
   * ===================================================================== */
  function ver() {
    var caja = $('#esVer'); if (!caja) return;
    var g = CFG.g;
    var url = function (f) { return ESPEJO ? '/_vivo/escritura-' + encodeURIComponent(g) + (f ? '-' + f : '') + '.json?t=' + Date.now() : '/escritura/api?g=' + encodeURIComponent(g) + (f ? '&f=' + f : ''); };
    var lista = [], actual = null;
    caja.innerHTML = '<p class="es-ver-cargando">Cargando…</p>';
    fetch(url()).then(function (r) { return r.ok ? r.json() : { pizarras: [] }; }).catch(function () { return { pizarras: [] }; }).then(function (d) {
      lista = (d.pizarras || []).slice().sort(function (a, b) { return a.f < b.f ? 1 : -1; });
      if (!lista.length) { caja.innerHTML = '<p class="es-ver-nada">Todavía no hay nada escrito en la pizarra.</p>'; return; }
      var f = (location.hash || '').slice(1);
      mostrar(lista.some(function (x) { return x.f === f; }) ? f : lista[0].f);
    });
    window.addEventListener('hashchange', function () { var f = location.hash.slice(1); if (f && f !== actual && lista.some(function (x) { return x.f === f; })) mostrar(f); });
    function mostrar(f) {
      actual = f;
      if (location.hash.slice(1) !== f) history.replaceState(null, '', '#' + f);
      caja.innerHTML = '<nav class="es-ver-dias">' + lista.map(function (x) { return '<a href="#' + x.f + '" class="' + (x.f === f ? 'on' : '') + '">' + esc(corta(x.f)) + '</a>'; }).join('') + '</nav>' +
        '<h2 class="es-ver-tit">' + esc(larga(f)) + '</h2><div class="es-ver-pags"><p class="es-ver-cargando">Cargando…</p></div>';
      fetch(url(f)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (d) {
        if (actual !== f) return;
        var cont = $('.es-ver-pags', caja), doc = d && d.doc;
        if (!doc) { cont.innerHTML = '<p class="es-ver-nada">No se ha podido cargar' + (ESPEJO ? ' (en esta copia solo están las más recientes: prueba en mates-jaras.pages.dev)' : '') + '.</p>'; return; }
        var pags = doc.paginas || [];
        cont.innerHTML = pags.map(function (p, i) { return '<figure class="es-ver-pag"><div class="es-ver-lienzo" data-i="' + i + '"></div><figcaption>Página ' + (i + 1) + ' de ' + pags.length + ' <button type="button" data-png="' + i + '">⬇ Imagen</button></figcaption></figure>'; }).join('') +
          '<p class="es-ver-bot"><button type="button" class="boton" data-pdf>🖨 Imprimir o guardar en PDF</button></p>';
        var ancho = Math.min(1920, Math.round(cont.clientWidth * Math.min(window.devicePixelRatio || 1, 2)));
        $$('.es-ver-lienzo', cont).forEach(function (el) { var c = lienzoPagina(pags[+el.dataset.i], ancho); c.style.width = '100%'; c.style.height = 'auto'; el.appendChild(c); });
        cont.onclick = function (ev) {
          var b = ev.target.closest('button'); if (!b) return;
          if (b.dataset.png != null) descargar(lienzoPagina(pags[+b.dataset.png], W), 'pizarra-' + g + '-' + f + '-p' + (+b.dataset.png + 1) + '.png');
          if (b.hasAttribute('data-pdf')) imprimir(pags, (CFG.nombre || g) + ' · ' + larga(f));
        };
      });
    }
  }

  /* =====================================================================
   * ✍️ Pizarras DENTRO de los apuntes (páginas de tema: /profe/apuntes/<tema> y /<grupo>/<tema>)
   *   Una página de pizarra con «ancla» = {tema, k, tit} sale en ese sitio del tema como un enlace plegado
   *   («✍️ Pizarra · lun 21 dic»): al tocarlo se despliega ahí mismo, con «⤢ En grande» (y, en /profe, «✏️ Seguir escribiendo»).
   *   k es la misma clave que usa el 📒 registro (ficha, ficha#apartado o ej:código).
   *   - De la clase: páginas de la pizarra del día del grupo (las anclas vienen en el índice del grupo).
   *   - 📚 De los apuntes: una pizarra por tema que ven todos los grupos (/escritura/api?t=<tema>).
   * ===================================================================== */
  function temaDeUrl() { return (location.pathname.split('/').pop() || '').replace(/\.html$/, '').toLowerCase(); }
  function claveDe(el) {
    var cont = el.closest('.ficha-cont'); if (!cont) return '';
    var ficha = cont.getAttribute('data-ficha');
    if (el.matches('h2.ficha')) return ficha;
    if (el.matches('.bat')) return el.getAttribute('data-ej') ? 'ej:' + el.getAttribute('data-ej') : '';
    return el.id ? ficha + '#' + el.id.replace(/^f\d+-/, '') : '';
  }
  function marcables() { return $$('.ficha-cont h2.ficha, .ficha-cont h3[id], .ficha-cont section.caja-ejercicio'); }
  /** dónde va: tras un ejercicio, justo debajo; tras un título (ficha o apartado), al final de su parte */
  function puntoDe(el) {
    if (!el.matches('h2, h3')) return { padre: el.parentNode, antes: el.nextSibling };
    var n = el.nextElementSibling, nivel = el.tagName === 'H2' ? /^H2$/ : /^H[23]$/;
    while (n && !nivel.test(n.tagName)) n = n.nextElementSibling;
    return { padre: el.parentNode, antes: n };
  }
  function inline(o) {
    INL = o; escucharClics();
    $$('.es-inline').forEach(function (x) { x.remove(); });
    if (!o || !o.tema) return;
    var pide = function (u) { return fetch(u, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    var uIndice = !o.g ? null : o.profe ? '/profe/api/escritura?g=' + encodeURIComponent(o.g) : ESPEJO ? '/_vivo/escritura-' + encodeURIComponent(o.g) + '.json?t=' + Date.now() : '/escritura/api?g=' + encodeURIComponent(o.g);
    var uApuntes = ESPEJO ? null : (o.profe ? '/profe/api/escritura?t=' : '/escritura/api?t=') + encodeURIComponent(o.tema);
    Promise.all([uIndice ? pide(uIndice) : null, uApuntes ? pide(uApuntes) : null]).then(function (res) {
      if (INL !== o) return;
      var lista = [];
      ((res[0] || {}).pizarras || []).forEach(function (e) {
        (e.anclas || []).forEach(function (a) { if (String(a.tema).toLowerCase() === o.tema) lista.push({ tipo: 'g', g: o.g, f: e.f, p: a.p, k: a.k }); });
      });
      var dap = res[1] && res[1].doc;
      if (dap) { CACHE['ap|' + o.tema] = dap; (dap.paginas || []).forEach(function (pg, i) { if (pg.ancla && pg.ancla.k) lista.push({ tipo: 'ap', p: i, k: pg.ancla.k }); }); }
      if (!lista.length) return;
      var porK = {};
      lista.forEach(function (x) { (porK[x.k] = porK[x.k] || []).push(x); });
      var porEl = {};
      marcables().forEach(function (el) { var k = claveDe(el); if (k) porEl[k] = el; });
      Object.keys(porK).forEach(function (k) {
        var el = porEl[k] || porEl[k.split('#')[0]]; if (!el) return;   // si cambió el título del apartado, al final de su ficha
        var caja = document.createElement('div'); caja.className = 'es-inline';
        var items = porK[k].sort(function (a, b) { return a.tipo === b.tipo ? ((a.f || '') < (b.f || '') ? -1 : 1) : a.tipo === 'ap' ? -1 : 1; });
        caja.innerHTML = items.map(function (x, i) {
          return '<div class="es-in-item" data-i="' + i + '"><button type="button" class="es-in-chip">' + (x.tipo === 'ap' ? '📚 Pizarra de los apuntes' : '✍️ Pizarra · ' + esc(corta(x.f))) + ' <span>▾</span></button><div class="es-in-cuerpo" hidden></div></div>';
        }).join('');
        caja._items = items;
        var pt = puntoDe(el); pt.padre.insertBefore(caja, pt.antes);
      });
    });
  }
  function docDe(x) {
    var c = x.tipo === 'ap' ? 'ap|' + INL.tema : x.g + '|' + x.f;
    if (CACHE[c]) return Promise.resolve(CACHE[c]);
    var u = x.tipo === 'ap' ? (INL.profe ? '/profe/api/escritura?t=' : '/escritura/api?t=') + encodeURIComponent(INL.tema)
      : INL.profe ? '/profe/api/escritura?g=' + encodeURIComponent(x.g) + '&f=' + x.f
      : ESPEJO ? '/_vivo/escritura-' + encodeURIComponent(x.g) + '-' + x.f + '.json?t=' + Date.now() : '/escritura/api?g=' + encodeURIComponent(x.g) + '&f=' + x.f;
    return fetch(u, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d && d.doc) CACHE[c] = d.doc; return d && d.doc; }).catch(function () { return null; });
  }
  function escucharClics() {
  if (clicListo) return; clicListo = true;
  document.addEventListener('click', function (ev) {
    var chip = ev.target.closest('.es-in-chip'), acc = ev.target.closest('[data-in]');
    if (!chip && !acc) return;
    var item = ev.target.closest('.es-in-item'), caja = item && item.closest('.es-inline'), x = caja && caja._items[+item.dataset.i];
    if (!x) return;
    var cuerpo = $('.es-in-cuerpo', item);
    if (chip) {
      if (!cuerpo.hidden) { cuerpo.hidden = true; chip.classList.remove('abierto'); return; }
      cuerpo.hidden = false; chip.classList.add('abierto'); cuerpo.innerHTML = '<p class="es-in-cargando">Cargando…</p>';
      docDe(x).then(function (doc) {
        var pg = doc && doc.paginas && doc.paginas[x.p];
        if (!pg) { cuerpo.innerHTML = '<p class="es-in-cargando">No se ha podido cargar.</p>'; return; }
        var c = lienzoPagina(pg, Math.min(1920, Math.round(cuerpo.clientWidth * Math.min(window.devicePixelRatio || 1, 2)) || 1200));
        c.className = 'es-in-lienzo';
        cuerpo.innerHTML = '<p class="es-in-bot">' + (INL.profe ? '<button type="button" data-in="seguir">✏️ Seguir escribiendo</button>' : '') + '<button type="button" data-in="grande">⤢ En grande</button></p>';
        cuerpo.insertBefore(c, cuerpo.firstChild);
      });
      return;
    }
    var a = acc.dataset.in;
    if (a === 'grande') docDe(x).then(function (doc) { var pg = doc && doc.paginas[x.p]; if (pg) enGrande(pg); });
    if (a === 'seguir') abrirEditor(x.tipo === 'ap' ? { apuntes: INL.tema, p: x.p } : { g: x.g, f: x.f, p: x.p });
  });
  }
  function enGrande(pg) {
    var caja = document.createElement('div'); caja.className = 'es-grande';
    var c = lienzoPagina(pg, Math.min(1920, Math.round(window.innerWidth * Math.min(window.devicePixelRatio || 1, 2))));
    caja.appendChild(c);
    caja.insertAdjacentHTML('beforeend', '<button type="button" class="es-grande-x" aria-label="Cerrar">✕</button>');
    caja.addEventListener('click', function () { caja.remove(); document.removeEventListener('keydown', tecla); });
    var tecla = function (e) { if (e.key === 'Escape') { caja.remove(); document.removeEventListener('keydown', tecla); } };
    document.addEventListener('keydown', tecla);
    document.body.appendChild(caja);
    if (caja.requestFullscreen) caja.requestFullscreen().catch(function () {});
  }
  /** abre el editor en una ventana encima de los apuntes; al cerrarla, se recargan las pizarras del tema */
  function abrirEditor(q) {
    var params = ['embed=1'];
    Object.keys(q).forEach(function (k) { if (q[k] != null && q[k] !== '') params.push(k + '=' + encodeURIComponent(q[k])); });
    var capa = document.createElement('div'); capa.className = 'es-capa';
    capa.innerHTML = '<iframe title="Pizarra" src="/profe/pizarra/?' + params.join('&') + '" allow="fullscreen"></iframe>';
    document.body.appendChild(capa); document.documentElement.classList.add('es-capa-abierta');
    var alMensaje = function (ev) {
      if (ev.origin !== location.origin || !ev.data || ev.data.es !== 'cerrar') return;
      window.removeEventListener('message', alMensaje);
      capa.remove(); document.documentElement.classList.remove('es-capa-abierta');
      CACHE = {}; if (INL) inline(INL);
    };
    window.addEventListener('message', alMensaje);
  }
  /** ✍️ modo «insertar pizarra aquí» (en /profe): un botón «＋✍️» en cada apartado, ejemplo y ejercicio */
  function insertar(on, o) {
    document.documentElement.classList.toggle('es-insertando', !!on);
    $$('.es-mas').forEach(function (b) { b.remove(); });
    $$('.es-mas-pop').forEach(function (b) { b.remove(); });
    if (!on) return;
    marcables().forEach(function (el) {
      var k = claveDe(el); if (!k) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'es-mas'; b.textContent = '＋✍️'; b.title = 'Poner aquí una pizarra';
      b.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        $$('.es-mas-pop').forEach(function (x) { x.remove(); });
        var tit = (el.querySelector('.etiqueta') || el).textContent.replace(/[＋✍️✓📝◐].*$/, '').replace(/^#\s*/, '').trim().slice(0, 80);
        var pop = document.createElement('div'); pop.className = 'es-mas-pop';
        pop.innerHTML = '<button type="button" data-tipo="g" class="principal">✍️ De esta clase · ' + esc(o.nombre || o.g) + '</button>' +
          '<button type="button" data-tipo="ap">📚 De los apuntes <small>(la ven todos los grupos)</small></button>';
        pop.addEventListener('click', function (e2) {
          var t = e2.target.closest('[data-tipo]'); if (!t) return;
          insertar(false);
          if (o.alSalir) o.alSalir();
          abrirEditor(t.dataset.tipo === 'ap' ? { apuntes: o.tema, nueva: 1, tema: o.tema, ancla: k, tit: tit } : { g: o.g, f: hoy(), nueva: 1, tema: o.tema, ancla: k, tit: tit });
        });
        b.after(pop);
      });
      ((el.matches('section') && $('header', el)) || el).appendChild(b);
    });
  }


  /* =====================================================================
   * 🖊 Anotar encima de los apuntes: tinta TEMPORAL (no se guarda) que va pegada al texto: si bajas o subes,
   * las anotaciones se mueven con los apuntes. Al cerrar (✕) se borra todo, como la capa de la SMART.
   *   ✏️ escribir / ✋ mover (para hacer scroll con el dedo; con dos dedos también se mueve sin cambiar de modo),
   *   colores, fluorescente, goma, palma = goma, deshacer y borrar.
   *   Los trazos se guardan en coordenadas del documento y se pintan en un lienzo del tamaño de la pantalla.
   * ===================================================================== */
  function botonAnotar() {
    if (document.querySelector('.es-an-fab')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'es-an-fab'; b.textContent = '🖊'; b.title = 'Anotar encima de los apuntes (tecla A)';
    b.addEventListener('click', function () { anotar(!AN); });
    document.body.appendChild(b);
    document.addEventListener('keydown', function (ev) {
      if ((ev.key === 'a' || ev.key === 'A') && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) && !ev.target.isContentEditable) { ev.preventDefault(); anotar(!AN); }
    });
  }
  var AN = null;
  function anotar(on) {
    if (!on) {
      if (!AN) return;
      AN.quitar(); AN = null; document.documentElement.classList.remove('es-anotando');
      var f = $('.es-an-fab'); if (f) f.classList.remove('on');
      return;
    }
    if (AN) return;
    var COL = [['#1f2937', 'Negro'], ['#1d4ed8', 'Azul'], ['#dc2626', 'Rojo'], ['#15803d', 'Verde']];
    var st = { herr: 'l', color: '#dc2626', escribir: true }, trazos = [], hechos = [], activos = {}, toques = {}, dos = null, pedido = false;
    var c = document.createElement('canvas'); c.className = 'es-an-lienzo';
    var bar = document.createElement('div'); bar.className = 'es-an-barra';
    document.body.appendChild(c); document.body.appendChild(bar);
    document.documentElement.classList.add('es-anotando');
    var fab = $('.es-an-fab'); if (fab) fab.classList.add('on');
    var x = c.getContext('2d'), DPR = 1;
    function pintarBarra() {
      bar.innerHTML = '<button type="button" data-an="modo" class="es-an-modo" title="Escribir o mover la página">' + (st.escribir ? '✏️ Escribir' : '✋ Mover') + '</button>' +
        COL.map(function (k) { return '<button type="button" data-col="' + k[0] + '" title="' + k[1] + '" class="es-an-col' + (st.herr === 'l' && st.color === k[0] ? ' on' : '') + '" style="background:' + k[0] + '"></button>'; }).join('') +
        '<button type="button" data-an="f" class="' + (st.herr === 'f' ? 'on' : '') + '" title="Fluorescente">🖍️</button>' +
        '<button type="button" data-an="g" class="' + (st.herr === 'g' ? 'on' : '') + '" title="Goma">🧽</button>' +
        '<button type="button" data-an="deshacer" title="Deshacer"' + (hechos.length ? '' : ' disabled') + '>↶</button>' +
        '<button type="button" data-an="borrar" title="Borrar todo">🗑</button>' +
        '<button type="button" data-an="cerrar" title="Cerrar (se borra)">✕</button>';
      c.classList.toggle('mover', !st.escribir);
    }
    bar.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.col) { st.color = b.dataset.col; st.herr = 'l'; st.escribir = true; }
      var a = b.dataset.an;
      if (a === 'modo') st.escribir = !st.escribir;
      else if (a === 'f' || a === 'g') { st.herr = a; st.escribir = true; }
      else if (a === 'deshacer') { var h = hechos.pop(); if (h) { var i = trazos.lastIndexOf(h); if (i >= 0) trazos.splice(i, 1); } pedir(); }
      else if (a === 'borrar') { trazos = []; hechos = []; pedir(); }
      else if (a === 'cerrar') { anotar(false); return; }
      pintarBarra();
    });
    function medir() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(innerWidth * DPR); c.height = Math.round(innerHeight * DPR);
      pedir();
    }
    function pedir() { if (pedido) return; pedido = true; requestAnimationFrame(dibujar); }
    function dibujar() {
      pedido = false;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
      var sx = scrollX, sy = scrollY, y0 = sy - 200, y1 = sy + innerHeight + 200;
      x.setTransform(DPR, 0, 0, DPR, -sx * DPR, -sy * DPR);
      trazos.concat(Object.keys(activos).map(function (k) { return activos[k]; })).forEach(function (t) {
        if (t.y1 < y0 || t.y0 > y1) return;   // solo lo que se ve
        trazar(x, t);
      });
    }
    var punto = function (e) { return [Math.round((e.clientX + scrollX) * 10) / 10, Math.round((e.clientY + scrollY) * 10) / 10]; };
    var caja = function (t) { var ys = t.p.filter(function (v, i) { return i % 2; }); t.y0 = Math.min.apply(null, ys) - t.w; t.y1 = Math.max.apply(null, ys) + t.w; };
    var palma = function (e) { var x = accionDe(e); return x.c === 'palma' && x.a === 'goma'; };
    function abajo(e) {
      if (!st.escribir || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      if (e.pointerType === 'touch') {
        toques[e.pointerId] = e.clientY;
        var ids = Object.keys(toques);
        if (ids.length === 2) {   // dos dedos: mover la página, sin escribir
          ids.forEach(function (k) { delete activos[k]; });
          dos = { y: (toques[ids[0]] + toques[ids[1]]) / 2 }; pedir(); return;
        }
        if (dos) return;
      }
      try { c.setPointerCapture(e.pointerId); } catch (er) {}
      var ac = accionDe(e); if (ac.a === 'nada') return;
      var h = ac.a === 'goma' ? 'g' : ac.a === 'fluor' ? 'f' : st.herr;
      var p = punto(e), t = h === 'g' ? { t: 'g', w: ac.c === 'palma' ? 140 : 46, p: p } : h === 'f' ? { t: 'f', c: '#facc15', w: 26, p: p } : { t: 'l', c: st.color, w: 4, p: p };
      activos[e.pointerId] = t; caja(t); pedir();
    }
    function mueve(e) {
      if (e.pointerType === 'touch' && toques[e.pointerId] != null) {
        if (dos) {
          toques[e.pointerId] = e.clientY;
          var v = Object.keys(toques).map(function (k) { return toques[k]; }), m = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
          scrollBy(0, dos.y - m); dos.y = m; return;
        }
      }
      var t = activos[e.pointerId]; if (!t) return;
      e.preventDefault();
      (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach(function (ev) {
        var p = punto(ev), q = t.p, dx = p[0] - q[q.length - 2], dy = p[1] - q[q.length - 1];
        if (t.t !== 'g' && palma(ev) && q.length <= 8) { t.t = 'g'; t.w = 140; delete t.c; }
        if (dx * dx + dy * dy >= 2) q.push(p[0], p[1]);
      });
      caja(t); pedir();
    }
    function arriba(e) {
      if (toques[e.pointerId] != null) { delete toques[e.pointerId]; if (!Object.keys(toques).length) dos = null; }
      var t = activos[e.pointerId]; if (!t) return;
      delete activos[e.pointerId];
      trazos.push(t); hechos.push(t); if (hechos.length > 200) hechos.shift();
      pintarBarra(); pedir();
    }
    c.addEventListener('pointerdown', abajo);
    c.addEventListener('pointermove', mueve);
    c.addEventListener('pointerup', arriba);
    c.addEventListener('pointercancel', arriba);
    c.addEventListener('wheel', function (e) { e.preventDefault(); scrollBy(e.deltaX, e.deltaY); }, { passive: false });
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    var alScroll = function () { pedir(); };
    addEventListener('scroll', alScroll, { passive: true });
    addEventListener('resize', medir);
    var tecla = function (e) { if (e.key === 'Escape') anotar(false); };
    document.addEventListener('keydown', tecla);
    AN = { quitar: function () { removeEventListener('scroll', alScroll); removeEventListener('resize', medir); document.removeEventListener('keydown', tecla); c.remove(); bar.remove(); } };
    pintarBarra(); medir();
  }


  /* =====================================================================
   * 🎯 Calibrar: tocar unas veces con la punta fina, la gruesa, el dedo y la palma, y elegir qué hace cada una
   * ===================================================================== */
  function calibrar() {
    var N = 5, paso = 0, med = {}, vivos = {};
    var capa = document.createElement('div'); capa.className = 'es-cal';
    document.body.appendChild(capa);
    var guardar = function (k) { try { if (k) localStorage.setItem('es_contacto', JSON.stringify(k)); else localStorage.removeItem('es_contacto'); } catch (e) {} CONTACTO = k; };
    function cerrar() { capa.remove(); }
    function mediana(l) { var o = l.slice().sort(function (a, b) { return a - b; }); return o[Math.floor(o.length / 2)]; }
    function pantallaToques() {
      var tp = TIPOS[paso], hechas = (med[tp[0]] || []).length;
      capa.innerHTML = '<div class="es-cal-caja"><p class="es-cal-paso">Paso ' + (paso + 1) + ' de ' + TIPOS.length + '</p><h2>Toca ' + N + ' veces la zona con: ' + tp[1] + '</h2>' +
        '<div class="es-cal-zona" tabindex="0"><span class="es-cal-n">' + hechas + ' / ' + N + '</span><span class="es-cal-vivo">Toca aquí</span></div>' +
        '<p class="es-chips">' + (paso > 0 || hechas ? '<button type="button" data-c="repetir">↺ Repetir este paso</button>' : '') +
        '<button type="button" data-c="saltar">Saltar (no lo uso)</button><button type="button" data-c="cancelar">Cancelar</button>' +
        (CONTACTO ? '<button type="button" data-c="quitar">Quitar la calibración</button>' : '') + '</p></div>';
      var zona = $('.es-cal-zona', capa), vivo = $('.es-cal-vivo', capa);
      zona.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      zona.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        vivos[e.pointerId] = tamano(e);
      });
      zona.addEventListener('pointermove', function (e) { if (vivos[e.pointerId] != null) vivos[e.pointerId] = Math.max(vivos[e.pointerId], tamano(e)); });
      zona.addEventListener('pointerup', function (e) {
        if (vivos[e.pointerId] == null) return;
        var t = Math.max(vivos[e.pointerId], tamano(e)); delete vivos[e.pointerId];
        (med[tp[0]] = med[tp[0]] || []).push(t);
        vivo.textContent = 'Medida: ' + Math.round(t * 10) / 10 + ' px · ' + e.pointerType + (e.pressure && e.pressure !== 0.5 ? ' · presión ' + e.pressure.toFixed(2) : '');
        $('.es-cal-n', capa).textContent = med[tp[0]].length + ' / ' + N;
        if (med[tp[0]].length >= N) setTimeout(siguiente, 450);
      });
    }
    function siguiente() { paso++; if (paso >= TIPOS.length) resultado(); else pantallaToques(); }
    function resultado() {
      var medias = {};
      Object.keys(med).forEach(function (k) { if (med[k].length) medias[k] = mediana(med[k]); });
      var todos = [].concat.apply([], Object.keys(med).map(function (k) { return med[k]; }));
      var max = Math.max.apply(null, todos.concat([0])), min = Math.min.apply(null, todos.concat([1e9]));
      var sinTamano = !todos.length || max <= 1.5 || max / Math.max(min, 0.5) < 1.25;
      var orden = Object.keys(medias).sort(function (a, b) { return medias[a] - medias[b]; }), avisos = [];
      for (var i = 1; i < orden.length; i++) {
        var a = orden[i - 1], b = orden[i];
        if (Math.max.apply(null, med[a]) >= Math.min.apply(null, med[b]) || medias[b] / Math.max(medias[a], 0.5) < 1.3) avisos.push(nombreTipo(a) + ' y ' + nombreTipo(b));
      }
      var def = { fina: 'herr', gruesa: 'goma', dedo: 'herr', palma: 'goma' }, prev = (CONTACTO && CONTACTO.acciones) || {};
      capa.innerHTML = '<div class="es-cal-caja"><h2>' + (sinTamano ? '😕 Tu pantalla no dice el tamaño del contacto' : '✅ Medidas') + '</h2>' +
        (sinTamano ? '<p>Todas las medidas salen iguales (' + Math.round(max * 10) / 10 + ' px), así que el navegador no puede distinguir rotulador, dedo y palma. Se queda como antes: todo escribe con la herramienta elegida.</p>'
          : '<table class="es-cal-tabla"><tr><th></th><th>Tamaño típico</th><th>De… a…</th><th>Qué hace</th></tr>' + orden.map(function (k) {
            var l = med[k];
            return '<tr><td>' + nombreTipo(k) + '</td><td>' + Math.round(medias[k] * 10) / 10 + ' px</td><td>' + Math.round(Math.min.apply(null, l) * 10) / 10 + '–' + Math.round(Math.max.apply(null, l) * 10) / 10 + '</td><td><select data-acc="' + k + '">' +
              ACCIONES.map(function (x) { return '<option value="' + x[0] + '"' + ((prev[k] || def[k]) === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></td></tr>';
          }).join('') + '</table>' +
          (avisos.length ? '<p class="es-cal-aviso">⚠️ Se parecen mucho: ' + avisos.join('; ') + '. La pizarra puede confundirlas; prueba a repetir o deja que hagan lo mismo.</p>' : '<p>Se distinguen bien. Elige qué hace cada una.</p>')) +
        '<p class="es-chips">' + (sinTamano ? '' : '<button type="button" class="principal" data-c="guardar">✓ Guardar</button>') + '<button type="button" data-c="otra">↺ Medir otra vez</button><button type="button" data-c="cancelar">' + (sinTamano ? 'Cerrar' : 'Cancelar') + '</button></p>' +
        '<p class="es-cal-nota">Vale para la ✍️ Pizarra y para 🖊 Anotar encima de los apuntes, en este dispositivo.</p></div>';
      capa._medias = medias;
    }
    function nombreTipo(k) { return (TIPOS.filter(function (t) { return t[0] === k; })[0] || [k, k])[1]; }
    capa.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]'); if (!b) return;
      var c = b.dataset.c;
      if (c === 'cancelar') cerrar();
      else if (c === 'saltar') siguiente();
      else if (c === 'repetir') { med[TIPOS[paso][0]] = []; pantallaToques(); }
      else if (c === 'otra') { paso = 0; med = {}; pantallaToques(); }
      else if (c === 'quitar') { guardar(null); cerrar(); estado('Calibración quitada'); }
      else if (c === 'guardar') {
        var acc = {}; $$('[data-acc]', capa).forEach(function (s) { acc[s.dataset.acc] = s.value; });
        guardar({ medias: capa._medias, acciones: acc, fecha: hoy() }); cerrar(); estado('🎯 Rotulador y mano calibrados');
      }
    });
    pantallaToques();
  }

})();
