// app.js — comportamiento de la web de apuntes (sin dependencias)
(function () {
  var raiz = document.documentElement;
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // --- Botones de la barra ---
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-accion]');
    if (!b) return;
    var a = b.getAttribute('data-accion');
    if (a === 'tema') {
      var oscuro = raiz.dataset.tema === 'oscuro' ||
        (!raiz.dataset.tema && window.matchMedia('(prefers-color-scheme: dark)').matches);
      raiz.dataset.tema = oscuro ? 'claro' : 'oscuro';
      guardar('apuntes-tema', raiz.dataset.tema);
    } else if (a === 'letra-mas' || a === 'letra-menos' || a === 'letra-normal') {
      letra(a === 'letra-normal' ? 100 : siguienteLetra(a === 'letra-mas'));
    } else if (a === 'imprimir') {
      window.print();
    } else if (a === 'soluciones') {
      soluciones();
    }
  });

  // --- Tamaño de la letra (A− · % · A+). Se guarda en cada dispositivo («apuntes-letra»); la cabecera de la página lo aplica al cargar ---
  var LETRAS = [70, 80, 90, 100, 115, 130, 145, 160, 180, 200, 225].filter(function (x) { return x <= 160 || Math.min(screen.width, screen.height) >= 500; });   // desde 115 %, sin índice lateral (clase «proyector»)
  function letraAhora() { return Math.round((parseFloat(raiz.style.getPropertyValue('--letra-z')) || 1) * 100); }
  function siguienteLetra(mas) {
    var z = letraAhora(), l = LETRAS.filter(function (x) { return mas ? x > z : x < z; });
    return l.length ? (mas ? l[0] : l[l.length - 1]) : z;
  }
  function pintarLetra() {
    var z = letraAhora(), q = function (n) { return document.querySelector('[data-accion="letra-' + n + '"]'); };
    if (!q('normal')) return;
    q('normal').textContent = z + ' %';
    q('menos').disabled = z <= LETRAS[0]; q('mas').disabled = z >= LETRAS[LETRAS.length - 1];
  }
  var fijo = null, finFijo = 0;
  function sujetar() {       // lo que se está leyendo se queda en su sitio, aunque las visualizaciones tarden en recolocarse
    if (!fijo) return;
    var d = fijo.e.getBoundingClientRect().top - fijo.y;
    if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'instant' });
    yAnt = scrollY; acum = 0;
    if (Date.now() < finFijo) requestAnimationFrame(sujetar); else soltar();
  }
  function soltar() { fijo = null; raiz.style.overflowAnchor = ''; }
  ['wheel', 'touchmove', 'keydown'].forEach(function (t) { addEventListener(t, soltar, { passive: true }); });
  function letra(z) {
    var ya = !!fijo;
    if (!ya && scrollY > 80) {
      var l = document.querySelectorAll('main h2, main h3, main h4, main p, main li, main .caja');
      for (var i = 0; i < l.length; i++) { var r = l[i].getBoundingClientRect(); if (r.height && r.top >= 60 && !l[i].closest('details:not([open])')) { fijo = { e: l[i], y: r.top }; break; } }
    }
    raiz.style.overflowAnchor = 'none';
    raiz.style.setProperty('--letra-z', z / 100);
    raiz.classList.toggle('proyector', z >= 115); raiz.classList.toggle('letra-menor', z < 100);
    raiz.classList.remove('barra-oculta');
    guardar('apuntes-letra', String(z)); pintarLetra();
    finFijo = Date.now() + 1500;
    if (!fijo) raiz.style.overflowAnchor = ''; else if (!ya) sujetar();
  }
  pintarLetra();

  // --- Mostrar u ocultar todas las soluciones (botón 👁 o tecla S) ---
  function soluciones() {
    var abrir = !raiz.classList.contains('sol-abiertas');
    raiz.classList.toggle('sol-abiertas', abrir);
    document.querySelectorAll('details.caja-solucion').forEach(function (d) { d.open = abrir; });
    var b = document.querySelector('[data-accion="soluciones"]');
    if (b) b.setAttribute('aria-pressed', abrir ? 'true' : 'false');
  }
  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 's' || ev.key === 'S') && !ev.ctrlKey && !ev.metaKey && !ev.altKey &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) && !ev.target.isContentEditable) {
      ev.preventDefault(); soluciones();
    }
  });
  if (!raiz.dataset.tema && window.matchMedia('(prefers-color-scheme: dark)').matches) raiz.dataset.tema = 'oscuro';

  // --- Barra de progreso de lectura ---
  var barra = document.querySelector('.progreso');
  function progreso() {
    var h = document.documentElement.scrollHeight - innerHeight;
    if (barra) barra.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + '%';
  }
  addEventListener('scroll', progreso, { passive: true });
  progreso();

  // --- La barra de arriba (título y botones) se esconde al bajar y vuelve al subir: más sitio en la pizarra ---
  var yAnt = scrollY, acum = 0;
  addEventListener('scroll', function () {
    var y = scrollY, d = y - yAnt; yAnt = y;
    if (y < 80) { raiz.classList.remove('barra-oculta'); acum = 0; return; }
    acum = (d > 0) === (acum > 0) ? acum + d : d;          // suma solo mientras sigue en la misma dirección
    if (acum > 40) raiz.classList.add('barra-oculta');
    else if (acum < -30) raiz.classList.remove('barra-oculta');
  }, { passive: true });
  // si se abre un menú de la barra o se navega con el teclado, que se vea
  document.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest('.barra')) raiz.classList.remove('barra-oculta'); });

  // --- Índice lateral: abierto en pantalla grande y resaltando la sección actual ---
  var indice = document.querySelector('.indice');
  if (indice && matchMedia('(min-width: 1000px)').matches) indice.open = true;
  var enlaces = {};
  document.querySelectorAll('.indice a').forEach(function (a) { enlaces[a.getAttribute('href').slice(1)] = a; });
  var titulos = Array.prototype.filter.call(document.querySelectorAll('.tema h2[id], .tema h3[id]'), function (h) { return enlaces[h.id]; });
  function marcarActual() {
    var actual = null;
    for (var i = 0; i < titulos.length; i++) { if (titulos[i].getBoundingClientRect().top < 120) actual = titulos[i]; else break; }
    Object.keys(enlaces).forEach(function (k) { enlaces[k].classList.toggle('activo', actual && actual.id === k); });
  }
  if (titulos.length) { addEventListener('scroll', marcarActual, { passive: true }); marcarActual(); }
  if (indice) indice.addEventListener('click', function (e) {
    if (e.target.closest('a') && !matchMedia('(min-width: 1000px)').matches) indice.open = false;
  });

  // --- Copiar enlace a una sección (para mandarlo al alumnado) ---
  var aviso = document.querySelector('.aviso-copiado');
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest('.ancla');
    if (!a) return;
    ev.preventDefault();
    var url = location.href.split('#')[0] + a.getAttribute('href');
    history.replaceState(null, '', a.getAttribute('href'));
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { mostrar('Enlace copiado'); }, function () {});
  });
  function mostrar(texto) {
    if (!aviso) return;
    aviso.textContent = texto;
    aviso.classList.add('visible');
    setTimeout(function () { aviso.classList.remove('visible'); }, 1600);
  }

  // --- Comprobar respuestas (formularios .comprobar; de momento no se generan) ---
  function normalizar(s) {
    return String(s).normalize('NFC').toLowerCase().replace(/\s+/g, '')
      .replace(/[−–]/g, '-').replace(/[×*]/g, '·').replace(/,/g, '.')
      .replace(/²/g, '^2').replace(/³/g, '^3');
  }
  function huella(s) {
    var h = 0x811c9dc5;
    for (var ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36);
  }
  document.querySelectorAll('form.comprobar').forEach(function (f) {
    var intentos = 0;
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = f.querySelector('input').value;
      if (!v.trim()) return;
      var ok = f.dataset.h.split(' ').indexOf(huella(f.dataset.sal + normalizar(v))) >= 0;
      intentos++;
      f.classList.remove('ok', 'mal');
      void f.offsetWidth;
      f.classList.add(ok ? 'ok' : 'mal');
      var sol = f.parentNode.querySelector('details.caja-solucion');
      f.querySelector('.veredicto').textContent = ok ? '✔ ¡Correcto!'
        : (intentos >= 2 && sol ? '✘ No es correcto. Puedes mirar la solución.' : '✘ Revísalo e inténtalo otra vez.');
    });
  });


  // --- Vídeos y applets: se abren en una ventana flotante al pulsar el chip ---
  var visor = document.querySelector('.visor');
  if (visor && typeof visor.showModal === 'function') {
    var marco = visor.querySelector('.visor-marco');
    document.addEventListener('click', function (ev) {
      var c = ev.target.closest('.chip-rec[data-src]');
      if (!c || ev.ctrlKey || ev.metaKey) return;
      ev.preventDefault();
      var f = document.createElement('iframe');
      f.src = c.dataset.src;
      f.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
      f.setAttribute('allowfullscreen', '');
      f.title = c.querySelector('span').textContent;
      if (c.dataset.forma === 'video') f.style.aspectRatio = '16 / 9';
      else f.style.height = 'min(' + c.dataset.alto + 'px, 75vh)';
      marco.innerHTML = '';
      marco.appendChild(f);
      visor.querySelector('.visor-titulo').textContent = f.title;
      visor.querySelector('.visor-abrir').href = c.dataset.url;
      visor.querySelector('.visor-nota').textContent = c.dataset.nota || '';
      visor.showModal();
    });
    function cerrar() { visor.close(); }
    visor.querySelector('.visor-cerrar').addEventListener('click', cerrar);
    visor.addEventListener('click', function (ev) { if (ev.target === visor) cerrar(); });
    visor.addEventListener('close', function () { marco.innerHTML = ''; visor.classList.remove('visor-libro', 'ampliado'); });

    // 📖 ejercicios del libro (/profe): a toda la ventana; ‹ › o las flechas pasan al siguiente, tocar la imagen la amplía al doble
    var grupo = [], cual = 0;
    var verEjercicio = function (i) {
      cual = (i + grupo.length) % grupo.length;
      var a = grupo[cual], n = a.dataset.n, pag = a.dataset.pag;
      visor.classList.remove('ampliado');
      marco.innerHTML = '';
      // si el enunciado sigue en otra columna, son varios trozos: se ven seguidos
      a.parentNode.querySelectorAll('.lib-ej[data-n="' + n + '"]').forEach(function (x) {
        var im = document.createElement('img'), o = x.querySelector('img');
        im.src = x.href; im.alt = o.alt; im.style.flexGrow = o.getAttribute('height') || 1;
        marco.appendChild(im);
      });
      visor.querySelector('.visor-titulo').textContent = 'p. ' + pag + ' · ejercicio ' + n;
      visor.querySelector('.visor-abrir').href = a.href;
      visor.querySelector('.visor-nota').textContent = '';
      if (grupo.length > 1) ['‹', '›'].forEach(function (f, j) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'visor-pasa'; b.textContent = f; b.dataset.paso = j ? 1 : -1; b.setAttribute('aria-label', j ? 'Ejercicio siguiente' : 'Ejercicio anterior');
        marco.appendChild(b);
      });
    };
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest('a.lib-ej');
      if (!a || ev.ctrlKey || ev.metaKey) return;
      ev.preventDefault();
      var vistos = {};
      grupo = Array.prototype.filter.call((a.closest('details') || a.parentNode).querySelectorAll('.lib-ej'), function (x) { var k = x.dataset.pag + '-' + x.dataset.n + x.dataset.serie; return vistos[k] ? false : (vistos[k] = true); });
      visor.classList.add('visor-libro');
      verEjercicio(grupo.findIndex(function (x) { return x.dataset.pag === a.dataset.pag && x.dataset.n === a.dataset.n && x.dataset.serie === a.dataset.serie; }));
      visor.showModal();
    });
    marco.addEventListener('click', function (ev) {
      if (!visor.classList.contains('visor-libro')) return;
      if (ev.target.matches('.visor-pasa')) verEjercicio(cual + +ev.target.dataset.paso);
      else if (ev.target.matches('img')) visor.classList.toggle('ampliado');
      else if (ev.target === marco) cerrar();
    });
    visor.addEventListener('keydown', function (ev) {
      if (!visor.classList.contains('visor-libro') || grupo.length < 2 || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) return;
      ev.preventDefault(); verEjercicio(cual + (ev.key === 'ArrowRight' ? 1 : -1));
    });
  }

  // --- Hoja de ejercicios ---
  var hoja = document.querySelector('.hoja');
  if (hoja) {
    var controles = document.querySelector('.controles-hoja');
    controles.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.name === 'espacio') { hoja.classList.remove('espacio-0', 'espacio-1', 'espacio-2'); hoja.classList.add('espacio-' + t.value); }
      if (t.dataset.opcion === 'soluciones') hoja.classList.toggle('con-soluciones', t.checked);
      if (t.dataset.opcion === 'cabecera') hoja.classList.toggle('con-cabecera', t.checked);
      if (t.dataset.sec !== undefined) {
        hoja.querySelectorAll('[data-sec="' + t.dataset.sec + '"]').forEach(function (n) { n.hidden = !t.checked; });
      }
    });
  }

  // --- Al imprimir: abrir recursos (las soluciones se quedan como estén) ---
  var abiertos = [];
  addEventListener('beforeprint', function () {
    document.querySelectorAll('details.caja-recursos:not([open]), .caja-ejemplo details.caja-solucion:not([open])').forEach(function (d) { d.open = true; abiertos.push(d); });
  });
  addEventListener('afterprint', function () { abiertos.forEach(function (d) { d.open = false; }); abiertos = []; });

  // --- Buscador de la portada ---
  var buscador = document.querySelector('.buscador');
  if (buscador) {
    var sinTildes = function (s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
    buscador.addEventListener('input', function () {
      var q = sinTildes(buscador.value.trim());
      document.querySelectorAll('.temas li, .rec-tema li').forEach(function (li) {
        var tema = li.closest('.rec-tema');
        var texto = li.textContent + (tema ? ' ' + tema.querySelector('h3').textContent : '');
        li.hidden = q && sinTildes(texto).indexOf(q) < 0;
      });
      document.querySelectorAll('.rec-tema').forEach(function (t) { t.hidden = !t.querySelector('li:not([hidden])'); });
      document.querySelectorAll('.curso').forEach(function (c) { c.hidden = !c.querySelector('li:not([hidden])'); });
    });
  }
})();

// --- «Antes de terminar»: casillas para ir tachando (no se guardan: al recargar vuelven a empezar) ---
(function () {
  document.querySelectorAll('.caja-checklist li').forEach(function (li) {
    var c = document.createElement('input');
    c.type = 'checkbox'; c.className = 'marca'; c.setAttribute('aria-label', 'Lo sé hacer');
    li.insertBefore(c, li.firstChild);
    c.addEventListener('change', function () { li.classList.toggle('hecho', c.checked); });
    li.addEventListener('click', function (e) { if (e.target === c || e.target.closest('a')) return; c.checked = !c.checked; li.classList.toggle('hecho', c.checked); });
  });
})();

// --- 🧮 Cuaderno vivo: si la página tiene alguna caja :::cuaderno, se carga cuaderno-vivo.js (de la misma carpeta que este archivo) ---
(function () {
  if (!document.querySelector('.cuaderno-vivo[data-fuente]') || window.CuadernoVivo) return;
  var yo = document.currentScript && document.currentScript.src;
  var s = document.createElement('script');
  s.src = yo ? yo.replace(/app\.js(\?.*)?$/, 'cuaderno-vivo.js') : '/apuntes/recursos/cuaderno-vivo.js';
  document.body.appendChild(s);
})();

// --- 🎛️ Visualizaciones: si la página tiene alguna caja :::visual, se carga visualizaciones.js (misma carpeta que este archivo) ---
(function () {
  if (!document.querySelector('.visual[data-tipo]') || window.Visualizaciones) return;
  var yo = document.currentScript && document.currentScript.src;
  var s = document.createElement('script');
  s.src = yo ? yo.replace(/app\.js(\?.*)?$/, 'visualizaciones.js') : '/apuntes/recursos/visualizaciones.js';
  document.body.appendChild(s);
})();
