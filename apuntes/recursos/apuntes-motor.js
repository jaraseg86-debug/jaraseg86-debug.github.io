/* apuntes-motor.js — convierte las fichas de APUNTES (Markdown con cajas :::) en HTML.
 *
 * Lo usan DOS sitios, para que se vea exactamente igual:
 *   · WEB/apuntes.js (Node, al publicar en Cloudflare)
 *   · profeStudio, panel «📖 Apuntes» (vista previa)
 * Necesita marked y katex: en Node se cargan de profeStudio/app/vendor; en el navegador, como globales.
 *
 * Formato de una ficha: ver APUNTES/LEEME.md
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) {
    var path = require('path');
    var vendor = path.join(__dirname, '..', '..', 'HERRAMIENTAS', 'profeStudio', 'app', 'vendor');
    module.exports = fabrica(require(path.join(vendor, 'marked.umd.js')), require(path.join(vendor, 'katex', 'katex.min.js')));
  } else {
    raiz.ApuntesMotor = fabrica(raiz.marked, raiz.katex);
  }
})(typeof self !== 'undefined' ? self : this, function (markedLib, katex) {
  'use strict';

  var md = new markedLib.Marked({ gfm: true, breaks: false });

  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  };
  function slug(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/<[^>]+>/g, '').replace(/\$[^$]*\$/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'seccion';
  }

  /* ---------- Markdown + fórmulas ---------- */
  function tex(t, display) {
    t = t.replace(/(\d),(?=\d|\\widehat|\\overline|\\overset)/g, '$1{,}');   // coma decimal sin espacio: 4,73 y no 4, 73
    try { return katex.renderToString(t, { displayMode: display, throwOnError: false, strict: 'ignore', output: 'html' }); }
    catch (e) { return '<code class="err">' + esc(t) + '</code>'; }
  }
  function mdHtml(texto, enLinea) {
    var formulas = [];
    var guarda = function (h) { formulas.push(h); return 'KXFORMULA' + (formulas.length - 1) + 'XK'; };
    var t = String(texto)
      .replace(/\$\$([\s\S]+?)\$\$/g, function (_, f) { return guarda(tex(f.trim(), true)); })
      .replace(/(^|[^\\$])\$([^$\n]+?)\$/g, function (_, antes, f) { return antes + guarda(tex(f, false)); });
    var h = enLinea ? md.parseInline(t) : md.parse(t);
    h = h.replace(/<p>\s*(KXFORMULA\d+XK)\s*<\/p>/g, '$1')   // fórmula sola en su línea: sin <p>
      .replace(/KXFORMULA(\d+)XK/g, function (_, i) { return formulas[+i]; });
    // tablas y enlaces externos
    h = h.replace(/<table>/g, '<div class="tabla"><table>').replace(/<\/table>/g, '</table></div>')
      .replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
    return h;
  }

  /* ---------- Cabecera (front matter sencillo: clave: valor) ---------- */
  function cabecera(src) {
    var m = String(src).replace(/^﻿/, '').match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
    var datos = {};
    if (!m) return { datos: datos, cuerpo: String(src), lineas: 0 };
    m[1].split(/\r?\n/).forEach(function (l) {
      var k = l.match(/^\s*([\wáéíóúñ_-]+)\s*:\s*(.*?)\s*$/i);
      if (k) datos[k[1].toLowerCase()] = k[2].replace(/^["']|["']$/g, '');
    });
    return { datos: datos, cuerpo: String(src).slice(m[0].length), lineas: (m[0].match(/\n/g) || []).length };
  }

  /* ---------- Cajas :::tipo ... ::: (se pueden anidar) ---------- */
  function arbol(texto) {
    // Cada trozo de texto y cada caja recuerda en qué línea empieza (para saltar de la vista previa al código)
    var lineas = String(texto).split(/\r?\n/), pila = [{ tipo: 'raiz', hijos: [], linea: 0 }], buf = [], ini = 0;
    var vuelca = function () { if (buf.length) { pila[pila.length - 1].hijos.push({ tipo: 'texto', s: buf.join('\n'), linea: ini }); buf = []; } };
    lineas.forEach(function (l, i) {
      var a = l.match(/^\s*:::\s*([a-záéíóúñ]+)\s*(.*)$/i), c = /^\s*:::\s*$/.test(l);
      if (a) { vuelca(); var n = { tipo: a[1].toLowerCase(), args: a[2].trim(), hijos: [], linea: i }; pila[pila.length - 1].hijos.push(n); pila.push(n); }
      else if (c && pila.length > 1) { vuelca(); pila.pop(); }
      else { if (!buf.length) ini = i; buf.push(l); }
    });
    vuelca();
    return pila[0];
  }
  var CAJAS = {
    definicion: ['caja-definicion', 'Definición'],
    regla: ['caja-propiedad', 'Regla'],
    propiedad: ['caja-propiedad', 'Propiedad'],
    pasos: ['caja-teoria', 'Pasos'],
    teoria: ['caja-teoria', ''],
    importante: ['caja-importante', '‼️ Importante'],
    ojo: ['caja-ojo', '🔥 ¡Ojo!'],
    error: ['caja-ojo', '🚫 Error típico'],
    truco: ['caja-truco', '💡 Truco'],
    ampliacion: ['caja-reto', '⏫ Para saber más'],
    resumen: ['caja-resumen', '⚡ Resumen'],
    checklist: ['caja-resumen caja-checklist', '🎯 Antes de terminar, comprueba que…'],
    explora: ['caja-reto', '🔎 ¡Explora!'],
    profe: ['caja-nota caja-profe', '👩‍🏫 Solo profe']
  };

  function iconoRec(forma) {
    var p = { imagen: 'M3 5h18v14H3zM6 16l4-5 3 4 2-2 3 3', drive: 'M6 2h9l5 5v15H6zM14 3v5h5', video: 'M8 5.5v13l11-6.5z', interactivo: 'M4 4h16v12H4zM2 18h20v2H2z', pdf: 'M6 2h9l5 5v15H6zM14 3v5h5', web: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2c1.2 1.4 2 3.6 2.3 6H9.7C10 7.6 10.8 5.4 12 4zM4.1 13h3.6c.1 1.7.5 3.3 1.1 4.6A8 8 0 0 1 4.1 13z' }[forma];
    return '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="' + p + '"/></svg>';
  }
  /* Un recurso: «- [Título](url) — nota», «- en: [Title](url)», o la URL sola */
  function recurso(linea) {
    var l = linea.replace(/^\s*[-*]\s*/, '').trim();
    if (!l) return null;
    var ingles = /^(en|english|inglés|ingles)\s*:\s*/i.test(l);
    l = l.replace(/^(en|english|inglés|ingles)\s*:\s*/i, '');
    var m = l.match(/^\[([^\]]+)\]\((\S+?)\)\s*(?:[—–-]\s*(.*))?$/) || l.match(/^(?:(.*?)\s+)?(https?:\/\/\S+)\s*(?:[—–-]\s*(.*))?$/);
    if (!m) return null;
    var url = m[2], titulo = m[1], nota = m[3] || '';
    if (!titulo) { try { titulo = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { titulo = url; } }
    var r = { url: url, titulo: titulo, nota: nota, ingles: ingles, forma: 'web', src: '' }, y, g;
    if ((y = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/))) {
      r.forma = 'video'; r.src = 'https://www.youtube-nocookie.com/embed/' + y[1] + '?autoplay=1&rel=0';
    } else if ((g = url.match(/geogebra\.org\/(?:m|classic|material\/show\/id)\/([\w]+)/))) {
      r.forma = 'interactivo'; r.src = 'https://www.geogebra.org/material/iframe/id/' + g[1];
    } else if ((g = url.match(/(?:drive|docs)\.google\.com\/(?:file|document|presentation|spreadsheets)\/d\/([\w-]{10,})/))) {
      r.forma = 'drive'; r.src = url.replace(/\/(edit|view|pub)[^]*$/, '').replace(/[?#].*$/, '') + '/preview';     // vista previa de Drive (si está compartido)
    } else if (/\.pdf($|\?)/i.test(url)) { r.forma = 'pdf'; if (url.charAt(0) === '/') r.src = url; }       // PDF subido a la web: se ve en el visor
    else if (/\.(png|jpe?g|gif|webp)($|\?)/i.test(url) && url.charAt(0) === '/') { r.forma = 'imagen'; r.src = url; }
    else if (/khanacademy\.org\/.*\/e\/|phet\.colorado\.edu|transum\.org/.test(url)) r.forma = 'interactivo';       // ejercicios y simulaciones: se abren en su página
    return r;
  }
  function recursosOcultos(args) { return /\bst\b|\bno\s+visibles?\b/i.test(args || ''); }
  function chip(r) {
    var etiqueta = (r.ingles ? { video: 'Video', interactivo: 'Interactive', pdf: 'PDF', web: 'Web', drive: 'Drive', imagen: 'Image' }
      : { video: 'Vídeo', interactivo: 'Interactivo', pdf: 'PDF', web: 'Web', drive: 'Drive', imagen: 'Imagen' })[r.forma];
    var dura = r.forma === 'video' && String(r.nota).match(/(?:^|\s)(\d{1,2}(?::\d\d){1,2})(?=\s|$)/);
    if (dura) etiqueta += ' ' + dura[1];
    return '<a class="chip-rec chip-' + r.forma + '" href="' + esc(r.url) + '" target="_blank" rel="noopener" data-url="' + esc(r.url) + '"' +
      (r.src ? ' data-src="' + esc(r.src) + '" data-forma="' + (r.forma === 'video' ? 'video' : 'alto') + '" data-alto="560"' : '') +
      (r.nota ? ' title="' + esc(r.nota) + '" data-nota="' + esc(r.nota) + '"' : '') + '>' + iconoRec(r.forma) +
      '<span>' + esc(r.titulo) + '</span><small>' + etiqueta + '</small></a>';
  }

  /* Versión fija de un :::cuaderno: los pasos del primer ejemplo «ver», sin marcas, uno por línea */
  function cuadernoFijo(fuente) {
    var SUPS = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '−': '⁻' };
    var pasos = [], dentro = false, primero = true;
    String(fuente).split(/\r?\n/).forEach(function (l) {
      var s = l.trim();
      if (/^##\s/.test(s)) { dentro = primero && /^##\s*ver\b/i.test(s); if (dentro) primero = false; else if (pasos.length) primero = false; return; }
      if (!dentro || !s || /^[>?@✗#%]|^\/\/|^mal:/i.test(s)) return;
      pasos.push(s.replace(/[{}~!]/g, '').replace(/-/g, '−').replace(/\*/g, '·')
        .replace(/\^(?:\(([−-]?\d+)\)|([−-]?\d+))/g, function (m, a, b) { return (a || b).split('').map(function (c) { return SUPS[c] || c; }).join(''); }));
    });
    if (!pasos.length) return '';
    var eq = pasos.some(function (p) { return /=/.test(p); });
    return '<div class="cv-estatico">' + pasos.map(function (p, i) { return '<p class="formula">' + (i && !eq ? '= ' : '') + esc(p) + '</p>'; }).join('') + '</div>';
  }

  /* ---------- Ficha → HTML ----------
   * op: { numero: '2' (número de la ficha dentro del tema), profe: bool, prefijo: de ids, imagenes: url, cajas: cajas propias de la materia }
   * Devuelve { html, indice:[{id,texto,nivel}], recursos:[], ejemplos:n }
   */
  function ficha(src, op) {
    op = op || {};
    var cab = cabecera(src), d = cab.datos, base = cab.lineas;   // líneas de la cabecera: data-line = línea real del archivo
    var estado = { ejemplo: 0, ejercicio: 0, sub: 0, indice: [], recursos: [], ids: {} };
    var pre = op.prefijo ? op.prefijo + '-' : '';
    var idUnico = function (base) { var id = pre + base, i = 2; while (estado.ids[id]) id = pre + base + '-' + i++; estado.ids[id] = 1; return id; };

    // Texto Markdown → HTML, bloque a bloque, marcando cada bloque con su línea (data-line, desde 0)
    function texto(t, linea0) {
      var formulas = [];
      var guarda = function (h, orig) { formulas.push({ h: h, o: orig, nl: (orig.match(/\n/g) || []).length }); return 'KXFORMULA' + (formulas.length - 1) + 'XK'; };
      var s = String(t)
        .replace(/\$\$([\s\S]+?)\$\$/g, function (m, f) { return guarda(tex(f.trim(), true), m); })
        .replace(/(^|[^\\$])\$([^$\n]+?)\$/g, function (m, antes, f) { return antes + guarda(tex(f, false), m); });
      var toks = md.lexer(s), out = '', l = (linea0 || 0) + base;
      var restaura = function (h) { return h.replace(/KXFORMULA(\d+)XK/g, function (_, k) { return formulas[+k].h; }); };
      var original = function (h) { return h.replace(/KXFORMULA(\d+)XK/g, function (_, k) { return formulas[+k].o.replace(/^[^$]/, ''); }); };   // con su $…$, para los títulos
      var marca = function (h) { return h.replace(/^\s*<([a-z0-9]+)/i, '<$1 data-line="' + l + '"'); };
      toks.forEach(function (tk) {
        var raw = tk.raw || '', nl = (raw.match(/\n/g) || []).length;
        raw.replace(/KXFORMULA(\d+)XK/g, function (_, k) { nl += formulas[+k].nl; return ''; });
        if (tk.type === 'space' || tk.type === 'def') { l += nl; return; }
        var h;
        if (tk.type === 'heading' && tk.depth >= 2) {
          var tit = restaura(md.parseInline(tk.text));
          if (tk.depth === 2) {
            estado.sub++;
            var num = op.numero ? op.numero + '.' + estado.sub + '. ' : '';
            var llano = original(tk.text), id = idUnico(slug(llano));
            estado.indice.push({ id: id, texto: num + llano, nivel: 3 });
            h = '<h3 id="' + id + '" data-line="' + l + '"><a class="ancla" href="#' + id + '" title="Copiar enlace a esta sección">#</a>' + esc(num) + tit + '</h3>\n';
          } else h = '<h4 data-line="' + l + '">' + tit + '</h4>\n';
        } else {
          var sola = tk.type === 'paragraph' && /^\s*KXFORMULA\d+XK\s*$/.test(tk.text);
          if (sola) h = '<div class="formula" data-line="' + l + '">' + restaura(tk.text.trim()) + '</div>\n';
          else { var a = [tk]; a.links = toks.links; h = marca(restaura(md.parser(a))); }
        }
        out += h; l += nl;
      });
      return out.replace(/<table([^>]*)>/g, '<div class="tabla"><table$1>').replace(/<\/table>/g, '</table></div>')
        .replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
    }

    function nodo(n) {
      if (n.tipo === 'texto') return n.s.trim() ? texto(n.s, n.linea) : '';
      var t = n.tipo, interior = function () { return n.hijos.map(nodo).join(''); }, dl = ' data-line="' + (n.linea + base) + '"';
      if (t === 'raiz') return interior();
      if (t === 'profe' && !op.profe) return '';

      if (t === 'ejemplo' || t === 'ejercicio') {
        var num = ++estado[t], nombre = (t === 'ejemplo' ? 'Ejemplo ' : 'Ejercicio ') + num;
        // Lo que va antes de «???» es el enunciado; lo de después, la solución (desplegable)
        var soloTexto = n.hijos.length === 1 && n.hijos[0].tipo === 'texto';
        var enun, sol = '';
        if (soloTexto) {
          var tx = n.hijos[0].s, m = tx.match(/^\s*\?\?\?\s*$/m);
          if (m) {
            var antes = tx.slice(0, m.index), despues = tx.slice(m.index + m[0].length).replace(/^\r?\n/, '');
            enun = texto(antes, n.hijos[0].linea);
            sol = texto(despues, n.hijos[0].linea + (antes.match(/\n/g) || []).length + 1);
          } else enun = texto(tx, n.hijos[0].linea);
        } else enun = interior();
        var id = idUnico(t + '-' + num);
        return '<section class="caja caja-' + t + '" id="' + id + '"' + dl + '><header><span class="etiqueta">' + nombre + '</span>' +
          (n.args ? '<span class="titulo">' + mdHtml(n.args, true) + '</span>' : '') + '</header><div class="cuerpo">' + enun +
          (sol ? '<details class="caja caja-solucion"' + (op.solucionesAbiertas ? ' open' : '') + '><summary><span class="etiqueta">Solución</span></summary><div class="cuerpo">' + sol + '</div></details>' : '') +
          '</div></section>\n';
      }
      if (t === 'visual') {
        // 🎛️ Visualización interactiva: «:::visual tipo Título». El texto de dentro son sus datos (clave: valor).
        // La monta APUNTES/web/visualizaciones.js (lo carga app.js) en un marco con APUNTES/web/vis/<página>.html.
        var va = (n.args || '').trim(), vtipo = (va.match(/^\S+/) || [''])[0].toLowerCase(), vtit = va.slice(vtipo.length).trim();
        var vfuente = n.hijos.filter(function (h) { return h.tipo === 'texto'; }).map(function (h) { return h.s; }).join('\n');
        return '<section class="caja caja-visual"' + dl + '><header><span class="etiqueta">🎛️ Para mover</span>' +
          (vtit ? '<span class="titulo">' + mdHtml(vtit, true) + '</span>' : '') + '</header><div class="cuerpo">' +
          '<div class="visual" data-tipo="' + esc(vtipo) + '" data-fuente="' + esc(vfuente) + '"><p class="visual-fijo nota">🎛️ Visualización interactiva: ábrela en la web.</p></div></div></section>\n';
      }
      if (t === 'cuaderno') {
        // 🧮 Cuaderno vivo: el texto va tal cual a data-fuente y lo monta APUNTES/web/cuaderno-vivo.js (lo carga app.js).
        // Debajo, una versión fija del primer ejemplo (para imprimir o si no hay JavaScript).
        var fuente = n.hijos.filter(function (h) { return h.tipo === 'texto'; }).map(function (h) { return h.s; }).join('\n');
        return '<section class="caja caja-cuaderno"' + dl + '><header><span class="etiqueta">🧮 Cuaderno vivo</span>' +
          (n.args ? '<span class="titulo">' + mdHtml(n.args, true) + '</span>' : '') + '</header><div class="cuerpo">' +
          '<div class="cuaderno-vivo" data-fuente="' + esc(fuente) + '">' + cuadernoFijo(fuente) + '</div></div></section>\n';
      }
      if (t === 'recursos') {
        // «:::recursos no visibles» (antes «st»): son para el profe y solo se ven en profeStudio → 👁 Recursos. Aquí, nunca.
        if (recursosOcultos(n.args)) return '';
        var lista = n.hijos.filter(function (h) { return h.tipo === 'texto'; }).map(function (h) { return h.s; }).join('\n').split(/\r?\n/).map(recurso).filter(Boolean);
        if (!lista.length) return '';
        lista.forEach(function (r) { estado.recursos.push(r); });
        var es = lista.filter(function (r) { return !r.ingles; }), en = lista.filter(function (r) { return r.ingles; });
        return '<div class="recursos"' + dl + '>' +
          (es.length ? '<p class="chips">' + (en.length ? '<b class="idioma" title="En español">ES</b>' : '') + es.map(chip).join('') + '</p>' : '') +
          (en.length ? '<p class="chips chips-en" lang="en"><b class="idioma" title="En inglés">EN</b>' + en.map(chip).join('') + '</p>' : '') + '</div>\n';
      }
      if (t === 'historia') {
        // 🏛️ Un poco de historia: siempre plegada, para no quitar sitio en la pizarra. Con el título a la vista. No se imprime si está cerrada.
        return '<details class="caja caja-historia"' + dl + '><summary><span class="etiqueta">🏛️ Un poco de historia</span>' +
          (n.args ? '<span class="titulo">' + mdHtml(n.args, true) + '</span>' : '') + '</summary><div class="cuerpo">' + interior() + '</div></details>\n';
      }
      var c = CAJAS[t];
      // Cajas propias de una materia (APUNTES/materias/<id>/materia.yaml → cajas): { nombre: {titulo, estilo} }
      var propia = op.cajas && op.cajas[t];
      if (propia) c = [(CAJAS[propia.estilo] || CAJAS.teoria)[0] + ' caja-' + t, propia.titulo || ''];
      if (!c) return '<div class="caja-desconocida"' + dl + '>' + interior() + '</div>';
      return '<section class="caja ' + c[0] + '"' + dl + '><header><span class="etiqueta">' + esc(n.args || c[1]) + '</span></header><div class="cuerpo">' + interior() + '</div></section>\n';
    }

    var html = nodo(arbol(cab.cuerpo)).replace(/(<img[^>]*?src=")imagenes\//g, "$1" + (op.imagenes || "imagenes/"));
    return { datos: d, html: html, indice: estado.indice, recursos: estado.recursos, ejemplos: estado.ejemplo };
  }

  /* ---------- Ejercicios del BANCO → batería «Practica más» ----------
   * ejercicios: lista de ejercicios del YAML del banco (ya filtrados: sin «uso: examen» ni tablas)
   * op.apartados: [{id, titulo, seccion}] del banco de la ficha → los ejercicios se agrupan por «apartado»
   * op.grupos: true → devuelve [{id, titulo, seccion, html}] en vez de un único html (para intercalarlos)
   * Una sola solución por ejercicio (al final), con el botón en la cabecera. Apartados cortos, en columnas.
   */
  function bateria(ejercicios, op) {
    op = op || {};
    if (!ejercicios || !ejercicios.length) return op.grupos ? [] : '';
    var n = 0;
    var corto = function (s) { return String(s || '').replace(/\\(dfrac|frac|tfrac|left|right|mathbf|quad|;|,)/g, '').replace(/[${}\\]/g, '').length <= 34 && !/\n/.test(s); };
    function uno(e) {
      // un ejercicio de un solo ítem puede llevar el problema entero en la consigna (enunciado vacío)
      var items = (e.items || []).filter(function (it) { return it.enunciado || ((e.items || []).length === 1 && e.consigna); });
      if (!items.length) return '';
      n++;
      var marca = e.estado !== 'revisado' ? ' <span class="borrador" title="Aún sin revisar: solo se ve en la zona del profe">borrador</span>' : '';
      if (e.uso === 'entregar') marca += ' <span class="entregar" title="Para entregar: el alumnado no lo ve en su web ni sale en los juegos">para entregar</span>';
      var niv = '<span class="nivel n' + (e.nivel || 1) + '" title="Nivel ' + (e.nivel || 1) + '">' + '●'.repeat(e.nivel || 1) + '</span>';
      var cols = items.length > 1 && items.every(function (it) { return corto(it.enunciado); }) ? ' cols' : '';
      var conSol = items.filter(function (it) { return it.solucion; }).length;
      var sol = !conSol ? '' : '<details class="caja caja-solucion"><summary><span class="etiqueta">Solución</span></summary><div class="cuerpo">' +
        (items.length === 1 ? mdHtml(items[0].solucion) : '<ol class="bat-sols' + (items.every(function (it) { return corto(it.solucion); }) ? ' cols' : '') + '" type="a">' +
          items.map(function (it) { return '<li>' + (it.solucion ? mdHtml(it.solucion) : '—') + '</li>'; }).join('') + '</ol>') + '</div></details>';
      return '<section class="caja caja-ejercicio bat" data-ej="' + esc(e.id || '') + '"' + (e.id ? ' id="ej-' + String(e.id).replace(/[^A-Za-z0-9_-]/g, '-') + '"' : '') + '><header><span class="etiqueta">' + (op.prefijo || '') + n + '</span>' + niv + marca + '</header><div class="cuerpo">' +
        (e.consigna ? mdHtml(e.consigna) : '') +
        (items.length === 1 ? (items[0].enunciado ? '<div class="bat-item">' + mdHtml(items[0].enunciado) + '</div>' : '')
          : '<ol class="bat-items' + cols + '" type="a">' + items.map(function (it) { return '<li>' + mdHtml(it.enunciado) + '</li>'; }).join('') + '</ol>') +
        sol + '</div></section>\n';
    }
    var aps = (op.apartados || []).filter(function (a) { return a && a.id; });
    if (!aps.length) { var plano = ejercicios.map(uno).join(''); return op.grupos ? [{ id: '', titulo: '', html: plano }] : plano; }
    var grupos = aps.map(function (a) { return { id: a.id, titulo: a.titulo || a.id, seccion: a.seccion, lista: [] }; });
    var otros = { id: 'otros', titulo: 'Otros ejercicios', lista: [] };
    ejercicios.forEach(function (e) {
      var g = grupos.filter(function (x) { return x.id === e.apartado; })[0] || otros;
      g.lista.push(e);
    });
    if (otros.lista.length) grupos.push(otros);
    var res = grupos.filter(function (g) { return g.lista.length; }).map(function (g) {
      // dentro de cada apartado, de más fácil a más difícil (respetando el orden del archivo en cada nivel)
      var orden = g.lista.map(function (e, i) { return [e.nivel || 1, i, e]; }).sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
      var cuerpo = orden.map(function (x) { return uno(x[2]); }).join('');
      return { id: g.id, titulo: g.titulo, seccion: g.seccion, n: g.lista.length,
        html: '<h4 class="bat-grupo" data-apartado="' + esc(g.id) + '">' + mdHtml(g.titulo, true) + ' <span class="cuantos">' + g.lista.length + '</span></h4>\n' + cuerpo };
    });
    return op.grupos ? res : res.map(function (g) { return g.html; }).join('');
  }

  return { ficha: ficha, bateria: bateria, md: mdHtml, cabecera: cabecera, slug: slug, esc: esc, recurso: recurso };
});
