/* utilidades.js — ⏱ Utilidades de clase (zona del profe y pizarra de clase).
 *
 *   ⏱ Tiempo:  modos de x fases de un toque (por defecto «Clase en 4 fases», que llega hasta 2 min antes del timbre),
 *              temporizadores rápidos y cronómetro. Se ve como una barra fina abajo (o arriba) mientras sigues con los
 *              apuntes y sigue corriendo aunque cambies de página (el estado va en este navegador).
 *   🎲 Azar:   alumno al azar por número de lista (sin repetir, quitando a los ausentes), parejas o grupos al azar,
 *              dado, moneda y ruletas.
 *   🔔 Avisos: a una hora concreta (hoy, de lunes a viernes o ciertos días), con sonido.
 *
 * Datos de partida en window.MJ_UTIL (lo genera WEB/apuntes.js → /apuntes/recursos/utilidades-datos.js):
 *   { timbres: ['08:30', …], margen: 2, grupos: [{id, nombre, alumnos, clases: [{dia: 1, tramo: 2}]}] }
 *   timbres y margen vienen de APUNTES/calendario.yaml; las clases de cada grupo, de «horario: [L2, X4…]» en grupos.yaml.
 * Tus modos, avisos, ruletas y ajustes se guardan en Cloudflare (/profe/api/ajustes?k=utilidades): los mismos en
 * todas tus pizarras y ordenadores. Si no hay conexión, en este navegador.
 *
 * También deja window.MJ_HORA (tramo actual y grupo que tiene clase ahora) para el 📒 Registro.
 */
(function () {
  'use strict';
  if (window.MJ_HORA) return;
  if (window.top !== window.self) return;   // dentro de la ✍️ pizarra abierta sobre los apuntes: ya está la de la página de fuera
  var DAT = window.MJ_UTIL || {};
  var PROFE = /^\/profe(\/|$)/.test(location.pathname);
  var ESPEJO = /\.github\.io$/.test(location.hostname);
  var noop = function () {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var leeJ = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  var guardaJ = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var lee = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var pad = function (n) { return ('0' + n).slice(-2); };
  var hoy = function () { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var hhmm = function (ms) { var d = new Date(ms); return d.getHours() + ':' + pad(d.getMinutes()); };
  var deMin = function (m) { return Math.floor(m / 60) + ':' + pad(Math.round(m % 60)); };
  /** segundos → «4:05» o «1:02:03» */
  function reloj(s) {
    s = Math.max(0, Math.floor(s));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + pad(m) : m) + ':' + pad(x);
  }
  var nid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 5); };
  var DIAS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

  /* =====================================================================
   * Ajustes (sincronizados con Cloudflare)
   * ===================================================================== */
  var MODOS_DEF = [
    { id: 'm4', nombre: 'Clase en 4 fases', icono: '🧭', dur: 'timbre', fases: [{ n: 'Repaso', p: 1 }, { n: 'Explicación', p: 1 }, { n: 'Práctica', p: 1 }, { n: 'Cierre', p: 1 }] },
    { id: 'mg', nombre: 'Trabajo en grupos', icono: '👥', dur: 'timbre', fases: [{ n: 'Explicar la tarea', p: 1 }, { n: 'Trabajo en grupos', p: 3 }, { n: 'Puesta en común', p: 1 }] },
    { id: 'mx', nombre: 'Examen', icono: '📝', dur: 'timbre', fases: [{ n: 'Examen', p: 1 }] },
    { id: 'mp', nombre: 'Pensar, parejas, compartir', icono: '💬', dur: 9, fases: [{ n: 'Pensar solos', p: 1 }, { n: 'Comentar en pareja', p: 1 }, { n: 'Compartir', p: 1 }] }
  ];
  var DEF = {
    v: 0, barra: 'abajo', sonido: true, despierta: true, presets: [1, 2, 3, 5, 10, 15],
    modos: MODOS_DEF, avisos: [], alumnos: {},
    ruletas: [{ id: 'r1', nombre: 'Ejemplo', opciones: ['Repaso', 'Pregunta', 'Reto', 'Ejercicio', 'A la pizarra'] }]
    // timbres y margen: solo si los cambias aquí (si no, los de APUNTES/calendario.yaml)
  };
  var copia = function (o) { return JSON.parse(JSON.stringify(o)); };
  var CFG = Object.assign(copia(DEF), leeJ('mj_util_cfg') || {});
  var tSubir = null, SYNC = PROFE && !ESPEJO;
  function guardarCfg() {
    CFG.v = Date.now(); guardaJ('mj_util_cfg', CFG);
    clearTimeout(tSubir); tSubir = setTimeout(subir, 1200);
  }
  function subir() {
    if (!SYNC) return;
    fetch('/profe/api/ajustes?k=utilidades', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datos: CFG }) }).catch(noop);
  }
  function bajar() {
    if (!SYNC) return;
    fetch('/profe/api/ajustes?k=utilidades', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var nube = d && d.datos;
      if (nube && (nube.v || 0) > (CFG.v || 0)) { CFG = Object.assign(copia(DEF), nube); guardaJ('mj_util_cfg', CFG); if (PANEL) pintarPanel(); pintarBarra(true); }
      else if ((CFG.v || 0) > ((nube && nube.v) || 0)) subir();
    }).catch(noop);
  }

  /* =====================================================================
   * Horario del centro: timbres y tramos
   * ===================================================================== */
  var TIMBRES_DEF = ['08:30', '09:30', '10:30', '11:30', '12:00', '13:00', '14:00', '15:00'];
  function minDe(h) { var m = /^(\d{1,2})[:.h](\d{2})$/.exec(String(h == null ? '' : h).trim()); return m ? +m[1] * 60 + +m[2] : null; }
  function timbres() { return (CFG.timbres || DAT.timbres || TIMBRES_DEF).map(minDe).filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; }); }
  function margen() { var m = CFG.margen != null ? CFG.margen : (DAT.margen != null ? DAT.margen : 2); return Math.max(0, Math.min(15, +m || 0)); }
  /** tramos entre timbres; los de menos de 40 min son recreo y no se numeran */
  function tramos() {
    var t = timbres(), out = [], n = 0;
    for (var i = 0; i < t.length - 1; i++) { var rec = t[i + 1] - t[i] < 40; out.push({ ini: t[i], fin: t[i + 1], recreo: rec, n: rec ? 0 : ++n }); }
    return out;
  }
  var minAhora = function () { var d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
  var aMs = function (min) { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() + min * 60000; };
  function tramoActual() { var m = minAhora(); return tramos().filter(function (t) { return m >= t.ini && m < t.fin; })[0] || null; }
  /** fin de la clase actual (el timbre menos el margen), o null si no hay clase o queda menos de un minuto */
  function hastaTimbre() {
    var t = tramoActual(); if (!t) return null;
    var fin = aMs(t.fin - margen());
    return fin - Date.now() < 60000 ? null : { tramo: t, fin: fin, timbre: aMs(t.fin) };
  }
  function grupoAhora() {
    var t = tramoActual(); if (!t || !t.n) return null;
    var w = new Date().getDay();
    var g = (DAT.grupos || []).filter(function (x) { return (x.clases || []).some(function (c) { return c.dia === w && c.tramo === t.n; }); })[0];
    return g ? g.id : null;
  }
  window.MJ_HORA = {
    tramos: tramos, tramoActual: tramoActual, grupoAhora: grupoAhora, timbres: timbres,
    /** identifica «este tramo de hoy» (para recordar elecciones solo durante esta clase) */
    clave: function () { var t = tramoActual(); return hoy() + '|' + (t ? t.ini : 'fuera'); }
  };
  var nombreTramo = function (t) { return t.recreo ? 'Recreo' : t.n + '.ª hora'; };

  /* =====================================================================
   * Sonido, pantalla encendida y avisos en pantalla
   * ===================================================================== */
  var AC = null;
  function audio() {
    if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (C) { try { AC = new C(); } catch (e) { AC = null; } } }
    if (AC && AC.state === 'suspended') AC.resume().catch(noop);
    return AC;
  }
  // los navegadores solo dejan sonar después de tocar la página: se prepara con el primer toque
  document.addEventListener('pointerdown', function () { audio(); }, { passive: true });
  function pitar(n, f, largo) {
    if (CFG.sonido === false) return;
    var a = audio(); if (!a) return;
    for (var i = 0; i < (n || 1); i++) {
      var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + 0.05 + i * (largo ? 0.6 : 0.32);
      o.type = 'sine'; o.frequency.value = f || 880;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (largo ? 0.5 : 0.24));
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.55);
    }
  }
  var WL = null;
  function despertar() {
    if (!T || CFG.despierta === false || !('wakeLock' in navigator) || document.hidden || WL) return;
    navigator.wakeLock.request('screen').then(function (w) { WL = w; w.addEventListener('release', function () { WL = null; }); }).catch(noop);
  }
  function dormir() { if (WL) { WL.release().catch(noop); WL = null; } }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && T) despertar(); });

  var tAviso = null;
  /** aviso grande arriba; «fijo» = se queda hasta tocarlo */
  function avisar(html, fijo) {
    var el = $('#mj-aviso');
    if (!el) {
      el = document.createElement('div'); el.id = 'mj-aviso'; el.setAttribute('role', 'status');
      el.addEventListener('click', function () { el.classList.remove('visible'); });
      document.body.appendChild(el);
    }
    el.innerHTML = html + (fijo ? '<small>Toca para cerrar</small>' : '');
    el.classList.toggle('fijo', !!fijo);
    el.classList.add('visible');
    clearTimeout(tAviso);
    if (!fijo) tAviso = setTimeout(function () { el.classList.remove('visible'); }, 5000);
  }

  /* =====================================================================
   * ⏱ Temporizador por fases y cronómetro (estado en este navegador: sigue al cambiar de página)
   *   T = {tipo: 'cuenta', nombre, icono, ini, fin, fases: [{n, ini, fin}], timbre, avisada, pausa}
   *     | {tipo: 'crono', nombre, ini, pausa}
   * ===================================================================== */
  var T = leeJ('mj_util_t');
  function guardaT() { guardaJ('mj_util_t', T); pintarBarra(true); if (PANEL && TAB === 'tiempo') pintarPanel(); }
  var ahoraT = function () { return T && T.pausa ? T.pausa : Date.now(); };
  function faseIdx() {
    var a = ahoraT();
    for (var i = 0; i < T.fases.length; i++) if (a < T.fases[i].fin) return i;
    return T.fases.length;   // terminado
  }
  /** duración en ms de un modo (y su fin): «hasta el timbre» o x minutos */
  function finDeModo(m) {
    if (m.dur !== 'timbre') return { fin: Date.now() + Math.max(0.25, +m.dur || 10) * 60000, nota: '' };
    var h = hastaTimbre();
    if (h) return { fin: h.fin, nota: 'hasta las ' + hhmm(h.fin) + ' (' + margen() + ' min antes del timbre de las ' + hhmm(h.timbre) + ')', timbre: true };
    return { fin: Date.now() + 50 * 60000, nota: 'fuera del horario de timbres: 50 minutos', timbre: false };
  }
  function repartir(fases, ini, fin) {
    var suma = fases.reduce(function (s, f) { return s + Math.max(0.1, +f.p || 1); }, 0), t = ini;
    return fases.map(function (f, i) {
      var a = t;
      t = i === fases.length - 1 ? fin : t + (fin - ini) * Math.max(0.1, +f.p || 1) / suma;
      return { n: String(f.n || 'Fase ' + (i + 1)), ini: a, fin: t };
    });
  }
  function empezarModo(m) {
    var ini = Date.now(), d = finDeModo(m), fases = (m.fases && m.fases.length) ? m.fases : [{ n: m.nombre, p: 1 }];
    T = { tipo: 'cuenta', nombre: m.nombre, icono: m.icono || '⏱', ini: ini, fin: d.fin, fases: repartir(fases, ini, d.fin), timbre: !!d.timbre, avisada: 0, pausa: null };
    guardaT(); despertar(); cerrarPanel();
    avisar('▶ <b>' + esc(T.fases[0].n) + '</b> · ' + reloj((T.fases[0].fin - ini) / 1000) + (d.nota ? '<small>' + esc(m.nombre) + ': ' + esc(d.nota) + '</small>' : ''));
  }
  function empezarMin(min) {
    var ini = Date.now(), fin = ini + min * 60000, nombre = reloj(min * 60);
    T = { tipo: 'cuenta', nombre: nombre, icono: '⏳', ini: ini, fin: fin, fases: [{ n: 'Temporizador ' + nombre, ini: ini, fin: fin }], avisada: 0, pausa: null };
    guardaT(); despertar(); cerrarPanel();
  }
  function empezarCrono() { T = { tipo: 'crono', nombre: 'Cronómetro', icono: '⏱', ini: Date.now(), pausa: null }; guardaT(); despertar(); cerrarPanel(); }
  function pausar() {
    if (!T) return;
    if (T.pausa) {
      var d = Date.now() - T.pausa;
      T.ini += d; if (T.fin) T.fin += d;
      (T.fases || []).forEach(function (f) { f.ini += d; f.fin += d; });
      T.pausa = null;
    } else T.pausa = Date.now();
    guardaT();
  }
  /** salta a la fase siguiente ahora (lo que queda se reparte entre las demás según su peso) */
  function siguienteFase() {
    if (!T || T.tipo !== 'cuenta') return;
    var i = faseIdx(), a = ahoraT(); if (i >= T.fases.length - 1) return;
    // lo que queda hasta el final se reparte entre las fases siguientes en la misma proporción que tenían
    var resto = T.fases.slice(i + 1), durs = resto.map(function (f) { return Math.max(1, f.fin - f.ini); }),
      suma = durs.reduce(function (s, d) { return s + d; }, 0), total = Math.max(0, T.fin - a), t = a;
    T.fases[i].fin = a;
    resto.forEach(function (f, k) { f.ini = t; t = k === resto.length - 1 ? T.fin : t + total * durs[k] / suma; f.fin = t; });
    guardaT();
  }
  function sumarMin(min) {
    if (!T || T.tipo !== 'cuenta') return;
    var u = T.fases[T.fases.length - 1]; u.fin += min * 60000; T.fin += min * 60000;
    if (T.avisada >= T.fases.length && ahoraT() < T.fin) T.avisada = T.fases.length - 1;
    guardaT();
  }
  function parar() { T = null; guardaT(); dormir(); var el = $('#mj-aviso'); if (el) el.classList.remove('visible'); cerrarGrande(); }

  function tick() {
    if (T && T.tipo === 'cuenta' && !T.pausa) {
      var i = faseIdx();
      if (i > (T.avisada || 0)) {
        T.avisada = i; guardaJ('mj_util_t', T);   // así otra pestaña no avisa dos veces
        if (i >= T.fases.length) {
          pitar(3, 660, true);
          if (!GRANDE) avisar(T.timbre ? '⏰ <b>Quedan ' + margen() + ' min para el timbre</b><small>Recoged y apuntad los deberes</small>' : '⏰ <b>¡Tiempo!</b><small>' + esc(T.nombre) + '</small>', true);
        } else {
          pitar(2, 880);
          if (!GRANDE) avisar('▶ <b>' + esc(T.fases[i].n) + '</b> · ' + reloj((T.fases[i].fin - Date.now()) / 1000) + '<small>Fase ' + (i + 1) + ' de ' + T.fases.length + '</small>');
        }
      }
    }
    pintarBarra();
    if (GRANDE) pintarGrande();
  }

  /* ---------- la barra fina (abajo o arriba) ---------- */
  var BARRA = null, firmaBarra = '';
  function pintarBarra(rehacer) {
    var raiz = document.documentElement;
    if (!T) { if (BARRA) { BARRA.remove(); BARRA = null; } raiz.classList.remove('mj-barra-on', 'mj-barra-arriba', 'mj-barra-abajo'); return; }
    var arriba = CFG.barra === 'arriba';
    raiz.classList.add('mj-barra-on'); raiz.classList.toggle('mj-barra-arriba', arriba); raiz.classList.toggle('mj-barra-abajo', !arriba);
    var firma = T.tipo + T.ini + (T.fases || []).map(function (f) { return f.n + f.fin; }).join('|') + !!T.pausa;
    if (!BARRA) {
      BARRA = document.createElement('div'); BARRA.id = 'mj-barra'; BARRA.className = 'mj-barra';
      BARRA.addEventListener('click', clicBarra);
      document.body.appendChild(BARRA); rehacer = true;
    }
    if (rehacer || firma !== firmaBarra) {
      firmaBarra = firma;
      BARRA.innerHTML = '<button type="button" class="mj-binfo" data-u="grande" title="Ver en grande"><span class="mj-bfase"></span><b class="mj-bt"></b></button>' +
        '<div class="mj-segs" data-u="grande" title="Ver en grande">' + (T.tipo === 'crono' ? '<div class="mj-seg mj-crono"><i></i></div>' :
          T.fases.map(function (f) { return '<div class="mj-seg" style="flex-grow:' + Math.max(1, f.fin - f.ini) + '"><i></i><span>' + esc(f.n) + '</span></div>'; }).join('')) + '</div>' +
        '<small class="mj-bfin"></small>' +
        '<span class="mj-bbot">' + (T.tipo === 'cuenta' && T.fases.length > 1 ? '<button type="button" data-u="sig" title="Pasar a la fase siguiente">⏭</button>' : '') +
        '<button type="button" data-u="pausa" title="Pausar / seguir">' + (T.pausa ? '▶' : '⏸') + '</button>' +
        '<button type="button" data-u="pos" title="Barra arriba / abajo">' + (arriba ? '⤓' : '⤒') + '</button>' +
        '<button type="button" data-u="parar" title="Parar (dos toques)">✕</button></span>';
    }
    var a = ahoraT(), bf = $('.mj-bfase', BARRA), bt = $('.mj-bt', BARRA), fin = $('.mj-bfin', BARRA);
    BARRA.classList.toggle('pausa', !!T.pausa);
    if (T.tipo === 'crono') {
      bf.textContent = '⏱ Cronómetro'; bt.textContent = reloj((a - T.ini) / 1000);
      fin.textContent = T.pausa ? 'en pausa' : 'desde las ' + hhmm(T.ini);
      return;
    }
    var i = faseIdx(), segs = $$('.mj-seg', BARRA), acabado = i >= T.fases.length;
    segs.forEach(function (s, k) {
      var f = T.fases[k], p = a >= f.fin ? 100 : a <= f.ini ? 0 : (a - f.ini) / (f.fin - f.ini) * 100;
      $('i', s).style.width = p + '%';
      s.classList.toggle('actual', k === i); s.classList.toggle('hecha', k < i);
    });
    BARRA.classList.toggle('acabado', acabado);
    if (acabado) { bf.textContent = '⏰ ¡Tiempo!'; bt.textContent = '+' + reloj((a - T.fin) / 1000); fin.textContent = T.timbre ? 'timbre a las ' + hhmm(T.fin + margen() * 60000) : ''; return; }
    var f = T.fases[i];
    bf.textContent = (T.fases.length > 1 ? (i + 1) + '/' + T.fases.length + ' · ' : '') + f.n;
    bt.textContent = reloj(Math.ceil((f.fin - a) / 1000));
    fin.textContent = (T.pausa ? 'en pausa · ' : '') + (T.fases.length > 1 ? 'total ' + reloj(Math.ceil((T.fin - a) / 1000)) + ' · ' : '') + 'fin ' + hhmm(T.fin);
  }
  var tParar = 0;
  function clicBarra(ev) {
    var b = ev.target.closest('[data-u]'); if (!b) return;
    var u = b.getAttribute('data-u');
    if (u === 'grande') abrirGrande();
    else if (u === 'pausa') pausar();
    else if (u === 'sig') siguienteFase();
    else if (u === 'pos') { CFG.barra = CFG.barra === 'arriba' ? 'abajo' : 'arriba'; guardarCfg(); pintarBarra(true); }
    else if (u === 'parar') {
      if (Date.now() - tParar < 3000) { tParar = 0; parar(); return; }
      tParar = Date.now(); b.textContent = '¿Parar?'; b.classList.add('confirma');
      setTimeout(function () { if (b.isConnected) { b.textContent = '✕'; b.classList.remove('confirma'); } }, 3000);
    }
  }

  /* ---------- en grande (para que lo vea la clase) ---------- */
  var GRANDE = null;
  function abrirGrande() {
    if (!T) return;
    GRANDE = document.createElement('div'); GRANDE.id = 'mj-grande'; GRANDE.className = 'mj-grande';
    GRANDE.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-g]');
      if (!b) { if (ev.target === GRANDE) cerrarGrande(); return; }
      var g = b.getAttribute('data-g');
      if (g === 'cerrar') cerrarGrande(); else if (g === 'pausa') pausar(); else if (g === 'sig') siguienteFase();
      else if (g === 'mas') sumarMin(1); else if (g === 'parar') parar();
    });
    document.body.appendChild(GRANDE);
    pintarGrande(true);
  }
  function cerrarGrande() { if (GRANDE) { GRANDE.remove(); GRANDE = null; } }
  var firmaGrande = '';
  function pintarGrande(rehacer) {
    if (!GRANDE) return;
    if (!T) { cerrarGrande(); return; }
    var firma = firmaBarra + (T.avisada || 0);
    if (rehacer || firma !== firmaGrande) {
      firmaGrande = firma;
      GRANDE.innerHTML = '<div class="mj-g-caja"><p class="mj-g-nombre"></p><div class="mj-g-t"></div><div class="mj-g-pista"></div><ol class="mj-g-fases"></ol>' +
        '<p class="mj-g-bot">' + (T.tipo === 'cuenta' && T.fases.length > 1 ? '<button type="button" class="boton" data-g="sig">⏭ Siguiente fase</button>' : '') +
        (T.tipo === 'cuenta' ? '<button type="button" class="boton" data-g="mas">＋1 min</button>' : '') +
        '<button type="button" class="boton" data-g="pausa">' + (T.pausa ? '▶ Seguir' : '⏸ Pausa') + '</button>' +
        '<button type="button" class="boton" data-g="parar">✕ Parar</button><button type="button" class="boton principal" data-g="cerrar">Volver a los apuntes</button></p></div>';
    }
    var a = ahoraT(), nombre = $('.mj-g-nombre', GRANDE), t = $('.mj-g-t', GRANDE), pista = $('.mj-g-pista', GRANDE), ol = $('.mj-g-fases', GRANDE);
    if (T.tipo === 'crono') { nombre.textContent = '⏱ Cronómetro' + (T.pausa ? ' · en pausa' : ''); t.textContent = reloj((a - T.ini) / 1000); pista.innerHTML = ''; ol.innerHTML = ''; return; }
    var i = faseIdx(), acabado = i >= T.fases.length;
    GRANDE.classList.toggle('acabado', acabado);
    nombre.innerHTML = acabado ? '⏰ ¡Tiempo!' : esc(T.icono || '') + ' ' + esc(T.fases[i].n) + (T.fases.length > 1 ? ' <small>fase ' + (i + 1) + ' de ' + T.fases.length + '</small>' : '') + (T.pausa ? ' <small>· en pausa</small>' : '');
    t.textContent = acabado ? '0:00' : reloj(Math.ceil((T.fases[i].fin - a) / 1000));
    pista.innerHTML = T.fases.map(function (f, k) {
      var p = a >= f.fin ? 100 : a <= f.ini ? 0 : (a - f.ini) / (f.fin - f.ini) * 100;
      return '<div class="mj-seg' + (k === i ? ' actual' : '') + (k < i ? ' hecha' : '') + '" style="flex-grow:' + Math.max(1, f.fin - f.ini) + '"><i style="width:' + p + '%"></i></div>';
    }).join('');
    ol.innerHTML = T.fases.map(function (f, k) {
      return '<li class="' + (k === i ? 'actual' : k < i ? 'hecha' : '') + '"><b>' + esc(f.n) + '</b><span>' + hhmm(f.ini) + '–' + hhmm(f.fin) + ' · ' + Math.round((f.fin - f.ini) / 60000) + ' min</span></li>';
    }).join('') + '<li class="mj-g-total"><b>Total</b><span>queda ' + reloj(Math.ceil(Math.max(0, T.fin - a) / 1000)) + ' · termina a las ' + hhmm(T.fin) + '</span></li>';
  }

  /* =====================================================================
   * 🔔 Avisos a una hora: {id, hora: 'HH:MM', texto, rep: 'hoy'|'lv'|'dias', fecha (si 'hoy'), dias: [1..5], off}
   * ===================================================================== */
  function tocaHoy(a) {
    var w = new Date().getDay();
    if (a.off) return false;
    if (a.rep === 'hoy') return a.fecha === hoy();
    if (a.rep === 'dias') return (a.dias || []).indexOf(w) >= 0;
    return w >= 1 && w <= 5;
  }
  function comprobarAvisos() {
    var m = minAhora(), hechos = leeJ('mj_util_av') || {};
    if (hechos.f !== hoy()) hechos = { f: hoy(), ids: [] };
    (CFG.avisos || []).forEach(function (a) {
      var am = minDe(a.hora);
      if (am == null || !tocaHoy(a) || hechos.ids.indexOf(a.id) >= 0) return;
      if (m >= am && m < am + 3) {
        hechos.ids.push(a.id); guardaJ('mj_util_av', hechos);
        pitar(3, 988, true);
        avisar('🔔 <b>' + esc(a.texto || 'Aviso') + '</b><small>' + esc(a.hora) + '</small>', true);
      }
    });
  }

  /* =====================================================================
   * 🎲 Azar: estado por grupo {f, aus: [nº], sal: [nº]} (ausentes de hoy; los que ya han salido, hasta completar la vuelta)
   * ===================================================================== */
  var grupos = function () { return DAT.grupos || []; };
  var AZ_G = lee('rg_g') || grupoAhora() || ((grupos()[0] || {}).id) || 'clase';
  if (grupoAhora()) AZ_G = grupoAhora();
  function numAlumnos(g) {
    var n = (CFG.alumnos || {})[g];
    if (!n) n = (grupos().filter(function (x) { return x.id === g; })[0] || {}).alumnos;
    return Math.max(2, Math.min(40, +n || 30));
  }
  function estadoAz(g) {
    var e = leeJ('mj_util_az_' + g) || { f: hoy(), aus: [], sal: [] };
    if (e.f !== hoy()) { e.f = hoy(); e.aus = []; }
    var n = numAlumnos(g);
    e.aus = (e.aus || []).filter(function (x) { return x <= n; }); e.sal = (e.sal || []).filter(function (x) { return x <= n; });
    return e;
  }
  var guardaAz = function (g, e) { guardaJ('mj_util_az_' + g, e); };
  /** 🔢 números que ya no están en clase (alumnos que se fueron): nunca salen. Los números son fijos todo el curso. */
  function bajas(g) { return ((CFG.bajas || {})[g] || []).filter(function (n) { return n >= 1 && n <= numAlumnos(g); }); }
  function presentes(g) { var e = estadoAz(g), b = bajas(g), out = []; for (var i = 1; i <= numAlumnos(g); i++) if (e.aus.indexOf(i) < 0 && b.indexOf(i) < 0) out.push(i); return out; }
  var azar = function (n) { return Math.floor(Math.random() * n); };
  function barajar(l) { l = l.slice(); for (var i = l.length - 1; i > 0; i--) { var j = azar(i + 1), t = l[i]; l[i] = l[j]; l[j] = t; } return l; }

  /* =====================================================================
   * Panel ⏱ Utilidades
   * ===================================================================== */
  var PANEL = null, TAB = lee('mj_util_tab') || 'tiempo', SUB = lee('mj_util_sub') || 'alumno', EDIT = null, PAGINA = null, RUL = null;
  function abrirPanel(tab) {
    if (tab) TAB = tab;
    if (!PANEL) {
      if (PAGINA) PANEL = PAGINA;
      else {
        var fondo = document.createElement('div'); fondo.className = 'mj-u-fondo'; fondo.id = 'mj-util';
        fondo.innerHTML = '<div class="mj-u-caja" role="dialog" aria-label="Utilidades de clase"></div>';
        fondo.addEventListener('click', function (ev) { if (ev.target === fondo) cerrarPanel(); });
        document.body.appendChild(fondo);
        PANEL = $('.mj-u-caja', fondo);
      }
      PANEL.addEventListener('click', clicPanel);
      PANEL.addEventListener('input', inputPanel);
      PANEL.addEventListener('change', cambioPanel);
    }
    pintarPanel();
  }
  function cerrarPanel() { if (PANEL && !PAGINA) { PANEL.parentNode.remove(); PANEL = null; EDIT = null; } }
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { if (GRANDE) cerrarGrande(); else if (PANEL && !PAGINA) cerrarPanel(); }
  });

  var TABS = [['tiempo', '⏱ Tiempo'], ['azar', '🎲 Azar'], ['rec', '📋 Recordatorios'], ['avisos', '🔔 Avisos'], ['ajustes', '⚙️ Ajustes']];
  function pintarPanel() {
    if (!PANEL) return;
    var h = '<header class="mj-u-cab"><nav class="mj-u-tabs">' + TABS.map(function (t) { return '<button type="button" data-tab="' + t[0] + '" class="' + (TAB === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</nav>' +
      (PROFE ? '<a class="mj-u-escribir" href="/profe/pizarra/" title="Pizarra: escribir con el dedo o un rotulador">✍️ Pizarra</a>' : '') +
      (PAGINA ? '' : '<button type="button" class="mj-u-x" data-u="cerrar" aria-label="Cerrar">✕</button>') + '</header><div class="mj-u-cuerpo">';
    if (TAB === 'tiempo') h += EDIT ? htmlEditor() : htmlTiempo();
    else if (TAB === 'azar') h += htmlAzar();
    else if (TAB === 'avisos') h += htmlAvisos();
    else if (TAB === 'rec') h += htmlRecordatorios();
    else h += htmlAjustes();
    PANEL.innerHTML = h + '</div>';
    if (TAB === 'azar' && SUB === 'ruleta') dibujarRuleta();
  }

  /* ---------- ⏱ pestaña Tiempo ---------- */
  function htmlTiempo() {
    var tr = tramoActual(), h = hastaTimbre(), info;
    if (h) info = '🕐 <b>' + nombreTramo(h.tramo) + '</b> (' + deMin(h.tramo.ini) + '–' + deMin(h.tramo.fin) + ') · paro a las <b>' + hhmm(h.fin) + '</b>, ' + margen() + ' min antes del timbre · quedan <b>' + Math.round((h.fin - Date.now()) / 60000) + ' min</b>';
    else if (tr) info = '🕐 ' + nombreTramo(tr) + ': queda menos de un minuto para el timbre de las ' + deMin(tr.fin) + '.';
    else info = '🕐 Ahora no hay clase según los timbres: los modos «hasta el timbre» duran 50 minutos.';
    var ga = grupoAhora(), gn = ga && (grupos().filter(function (x) { return x.id === ga; })[0] || {}).nombre;
    var en = T ? '<p class="mj-u-encurso">En marcha: <b>' + esc(T.nombre) + '</b> <button type="button" class="boton" data-u="grande">⤢ Ver en grande</button> <button type="button" class="boton" data-u="parart">✕ Parar</button></p>' : '';
    return en + '<p class="mj-u-info">' + info + (gn ? ' · 👥 ' + esc(gn) : '') + '</p>' +
      '<h3>Un toque y empieza</h3><div class="mj-modos">' + (CFG.modos || []).map(function (m, i) {
        var dur = m.dur === 'timbre' ? (h ? 'hasta las ' + hhmm(h.fin) : 'hasta el timbre') : m.dur + ' min';
        var tot = m.dur === 'timbre' ? (h ? (h.fin - Date.now()) / 60000 : 50) : +m.dur || 10, suma = (m.fases || []).reduce(function (s, f) { return s + (+f.p || 1); }, 0) || 1;
        return '<div class="mj-modo"><button type="button" class="mj-modo-go" data-modo="' + i + '"><span class="mj-modo-ico">' + esc(m.icono || '⏱') + '</span><b>' + esc(m.nombre) + '</b><small>' + esc(dur) + ' · ' + (m.fases || []).length + (m.fases.length === 1 ? ' fase' : ' fases') + '</small>' +
          '<span class="mj-modo-fases">' + (m.fases || []).map(function (f) { return '<i style="flex-grow:' + (+f.p || 1) + '" title="' + esc(f.n) + ' · ' + Math.round(tot * (+f.p || 1) / suma) + ' min">' + esc(f.n) + '</i>'; }).join('') + '</span></button>' +
          '<button type="button" class="mj-modo-ed" data-editar="' + i + '" title="Cambiar este modo">✎</button></div>';
      }).join('') + '<button type="button" class="mj-modo mj-modo-nuevo" data-editar="nuevo">＋ Nuevo modo</button></div>' +
      '<h3>Temporizador rápido</h3><p class="mj-chips">' + (CFG.presets || []).map(function (p) { return '<button type="button" data-min="' + p + '">' + p + ' min</button>'; }).join('') +
      '<span class="mj-otro"><input type="text" inputmode="decimal" class="mj-min" placeholder="7 o 2:30" aria-label="Minutos"><button type="button" data-u="minotro">▶</button></span></p>' +
      '<h3>Cronómetro</h3><p class="mj-chips"><button type="button" data-u="crono">⏱ Empezar a contar</button></p>' +
      '<p class="mj-u-nota">La barra se queda abajo (o arriba, con ⤒) mientras sigues con los apuntes, aunque cambies de página. Tócala para verla en grande. Para que suene, toca la página al menos una vez.</p>';
  }
  function htmlEditor() {
    var m = EDIT.m, h = hastaTimbre();
    var tot = m.dur === 'timbre' ? (h ? (h.fin - Date.now()) / 60000 : 50) : +m.dur || 10;
    return '<h3>' + (EDIT.i === 'nuevo' ? 'Nuevo modo' : 'Cambiar modo') + '</h3><div class="mj-ed">' +
      '<p class="mj-fila"><label>Nombre <input type="text" data-ed="nombre" value="' + esc(m.nombre) + '" maxlength="40"></label>' +
      '<label>Icono <input type="text" data-ed="icono" value="' + esc(m.icono || '') + '" maxlength="4" class="mj-ico-in"></label></p>' +
      '<p class="mj-fila"><b>Duración:</b> <label><input type="radio" name="mjdur" value="timbre"' + (m.dur === 'timbre' ? ' checked' : '') + '> hasta ' + margen() + ' min antes del timbre</label>' +
      '<label><input type="radio" name="mjdur" value="min"' + (m.dur !== 'timbre' ? ' checked' : '') + '> <input type="number" min="1" max="240" data-ed="min" value="' + (m.dur !== 'timbre' ? esc(m.dur) : 20) + '" class="mj-num"> minutos</label></p>' +
      '<p class="mj-u-nota">Cada fase lleva un <b>peso</b>: con 1, 1, 2 la última dura el doble que las otras. Los minutos son de ejemplo, con ' + Math.round(tot) + ' min.</p>' +
      '<ol class="mj-ed-fases">' + m.fases.map(function (f, i) {
        return '<li><input type="text" data-fase="' + i + '" value="' + esc(f.n) + '" maxlength="40" aria-label="Nombre de la fase"> <label>peso <input type="number" min="1" max="20" step="1" data-peso="' + i + '" value="' + esc(f.p || 1) + '" class="mj-num"></label> <span class="mj-prev" data-prev="' + i + '"></span>' +
          ' <button type="button" class="mj-mini" data-subir="' + i + '" title="Subir">↑</button><button type="button" class="mj-mini" data-quitarf="' + i + '" title="Quitar">✕</button></li>';
      }).join('') + '</ol>' +
      '<p class="mj-chips"><button type="button" data-u="masfase">＋ Fase</button><button type="button" data-u="igualar">⚖️ Todas iguales</button></p>' +
      '<p class="mj-chips"><button type="button" class="principal" data-u="edguardar">✓ Guardar</button><button type="button" data-u="edprobar">▶ Guardar y empezar</button>' +
      (EDIT.i !== 'nuevo' ? '<button type="button" data-u="edborrar">🗑 Borrar</button>' : '') + '<button type="button" data-u="edcancelar">Cancelar</button></p></div>';
  }
  function previsualizar() {
    if (!EDIT || !PANEL) return;
    var m = EDIT.m, h = hastaTimbre(), tot = m.dur === 'timbre' ? (h ? (h.fin - Date.now()) / 60000 : 50) : +m.dur || 10;
    var suma = m.fases.reduce(function (s, f) { return s + (+f.p || 1); }, 0) || 1;
    m.fases.forEach(function (f, i) { var el = $('[data-prev="' + i + '"]', PANEL); if (el) el.textContent = '≈ ' + (Math.round(tot * (+f.p || 1) / suma * 10) / 10) + ' min'; });
  }
  function leerEditor() {
    var m = EDIT.m;
    var v = function (s) { var el = $(s, PANEL); return el ? el.value : ''; };
    m.nombre = v('[data-ed="nombre"]').trim() || 'Modo';
    m.icono = v('[data-ed="icono"]').trim();
    var r = $('input[name="mjdur"]:checked', PANEL);
    m.dur = r && r.value === 'timbre' ? 'timbre' : Math.max(1, Math.min(240, +v('[data-ed="min"]') || 20));
    m.fases.forEach(function (f, i) { f.n = v('[data-fase="' + i + '"]').trim() || 'Fase ' + (i + 1); f.p = Math.max(1, Math.min(20, +v('[data-peso="' + i + '"]') || 1)); });
  }
  function guardarEditor() {
    leerEditor();
    var m = EDIT.m;
    if (!m.fases.length) m.fases = [{ n: m.nombre, p: 1 }];
    if (EDIT.i === 'nuevo') { m.id = nid(); CFG.modos.push(m); } else CFG.modos[EDIT.i] = m;
    guardarCfg();
    return m;
  }

  /* ---------- 🎲 pestaña Azar ---------- */
  var SUBS = [['alumno', '🎯 Alumno'], ['grupos', '👥 Grupos'], ['dado', '🎲 Dado'], ['moneda', '🪙 Moneda'], ['ruleta', '🎡 Ruleta']];
  var AZ_RES = { alumno: '', grupos: '', dado: '', moneda: '' };
  function selGrupo() {
    var gs = grupos();
    if (!gs.some(function (x) { return x.id === AZ_G; })) gs = gs.concat([{ id: AZ_G, nombre: AZ_G === 'clase' ? 'Clase' : AZ_G }]);
    return '<label class="mj-gsel">👥 <select data-az="g">' + gs.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === AZ_G ? ' selected' : '') + '>' + esc(x.nombre) + '</option>'; }).join('') + '</select></label>' +
      '<label class="mj-gsel">último nº <input type="number" min="2" max="40" data-az="n" value="' + numAlumnos(AZ_G) + '" class="mj-num"></label>' +
      '<label class="mj-gsel" title="Números de quien ya no está en clase (no salen nunca). Separados por comas.">bajas <input type="text" data-az="bajas" value="' + esc(bajas(AZ_G).join(', ')) + '" placeholder="—" class="mj-min"></label>';
  }
  function rejillaNumeros(marcarSalidos) {
    var e = estadoAz(AZ_G), n = numAlumnos(AZ_G), b = bajas(AZ_G), h = '';
    for (var i = 1; i <= n; i++) if (b.indexOf(i) < 0) h += '<button type="button" data-num="' + i + '" class="' + (e.aus.indexOf(i) >= 0 ? 'aus' : '') + (marcarSalidos && e.sal.indexOf(i) >= 0 ? ' sal' : '') + '">' + i + '</button>';
    return '<div class="mj-nums" title="Toca un número para marcarlo como ausente hoy">' + h + '</div><p class="mj-u-nota">Toca los números de quien falta hoy (se olvidan solos mañana). ' + (e.aus.length ? '<b>' + e.aus.length + ' ausente' + (e.aus.length === 1 ? '' : 's') + '</b> · <button type="button" class="mj-enlace" data-u="sinaus">ninguno falta</button>' : '') + '</p>';
  }
  function htmlAzar() {
    var h = '<nav class="mj-subs">' + SUBS.map(function (s) { return '<button type="button" data-sub="' + s[0] + '" class="' + (SUB === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; }).join('') + '</nav>';
    if (SUB === 'alumno') {
      var e = estadoAz(AZ_G), quedan = presentes(AZ_G).filter(function (x) { return e.sal.indexOf(x) < 0; }).length;
      h += '<p class="mj-fila">' + selGrupo() + '</p><div class="mj-gordo" id="mjRes">' + (AZ_RES.alumno || '<span class="mj-tenue">?</span>') + '</div>' +
        '<p class="mj-chips mj-centro"><button type="button" class="principal grande" data-u="alumno">🎯 Sacar a alguien</button>' +
        '<label><input type="checkbox" data-az="norep"' + (CFG.norep !== false ? ' checked' : '') + '> sin repetir</label>' +
        (CFG.norep !== false ? '<small>quedan ' + quedan + ' por salir</small> <button type="button" class="mj-enlace" data-u="vuelta">empezar otra vuelta</button>' : '') + '</p>' +
        rejillaNumeros(CFG.norep !== false);
    } else if (SUB === 'grupos') {
      var mg = CFG.modoGrupos || { tipo: 'de', n: 2 };
      h += '<p class="mj-fila">' + selGrupo() + '</p><p class="mj-fila mj-chips">' +
        [['de', 2, 'Parejas'], ['de', 3, 'Tríos'], ['de', 4, 'De 4']].map(function (x) { return '<button type="button" data-gr="' + x[0] + ':' + x[1] + '" class="' + (mg.tipo === x[0] && mg.n === x[1] ? 'on' : '') + '">' + x[2] + '</button>'; }).join('') +
        '<label>de <input type="number" min="2" max="15" data-gr-n="de" value="' + (mg.tipo === 'de' ? mg.n : 5) + '" class="mj-num"></label>' +
        '<label>en <input type="number" min="2" max="15" data-gr-n="en" value="' + (mg.tipo === 'en' ? mg.n : 6) + '" class="mj-num"> grupos</label></p>' +
        '<p class="mj-chips mj-centro"><button type="button" class="principal grande" data-u="grupos">🔀 Hacer ' + (mg.tipo === 'de' && mg.n === 2 ? 'parejas' : 'grupos') + '</button> <small>con ' + presentes(AZ_G).length + ' presentes</small></p>' +
        '<div id="mjRes">' + AZ_RES.grupos + '</div>' + '<details class="mj-det"><summary>Ausentes de hoy</summary>' + rejillaNumeros(false) + '</details>';
    } else if (SUB === 'dado') {
      var dd = CFG.dado || { n: 1, c: 6 };
      h += '<p class="mj-fila mj-chips">' + [1, 2, 3, 4].map(function (n) { return '<button type="button" data-dn="' + n + '" class="' + (dd.n === n ? 'on' : '') + '">' + n + (n === 1 ? ' dado' : ' dados') + '</button>'; }).join('') +
        ' <label>caras <select data-az="caras">' + [4, 6, 8, 10, 12, 20].map(function (c) { return '<option' + (dd.c === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label></p>' +
        '<div class="mj-dados" id="mjRes">' + (AZ_RES.dado || dadosHtml(new Array(dd.n).fill(0), dd.c)) + '</div>' +
        '<p class="mj-chips mj-centro"><button type="button" class="principal grande" data-u="dado">🎲 Tirar</button></p>';
    } else if (SUB === 'moneda') {
      h += '<div class="mj-monedas" id="mjRes">' + (AZ_RES.moneda || '<div class="mj-moneda"><span>?</span></div>') + '</div><p class="mj-chips mj-centro"><button type="button" class="principal grande" data-u="moneda">🪙 Lanzar</button></p>';
    } else {
      var rs = CFG.ruletas || [], ri = Math.min(+(CFG.rulSel || 0), rs.length);
      var r = ri < rs.length ? rs[ri] : null;
      h += '<p class="mj-fila mj-chips">' + rs.map(function (x, i) { return '<button type="button" data-rul="' + i + '" class="' + (i === ri ? 'on' : '') + '">' + esc(x.nombre) + '</button>'; }).join('') +
        '<button type="button" data-rul="' + rs.length + '" class="' + (ri === rs.length ? 'on' : '') + '">🔢 Números de lista</button><button type="button" data-u="rulnueva">＋ Nueva</button></p>' +
        '<div class="mj-rul"><div class="mj-rul-rueda"><div class="mj-rul-flecha"></div><div class="mj-rul-giro" id="mjGiro"></div><button type="button" class="mj-rul-go" data-u="girar">GIRAR</button></div>' +
        '<div class="mj-rul-lado"><div class="mj-rul-res" id="mjRes"></div>' +
        (r ? '<label>Nombre <input type="text" data-rul-nom value="' + esc(r.nombre) + '" maxlength="30"></label><label>Opciones (una por línea)<textarea rows="8" data-rul-ops>' + esc((r.opciones || []).join('\n')) + '</textarea></label>' +
          '<p class="mj-chips"><button type="button" data-u="rulguardar">✓ Guardar</button><button type="button" data-u="rulborrar">🗑 Borrar</button><label><input type="checkbox" data-az="rulquita"' + (CFG.rulQuita ? ' checked' : '') + '> quitar lo que sale</label></p>'
          : '<p class="mj-u-nota">Los números de los presentes de ' + esc((grupos().filter(function (x) { return x.id === AZ_G; })[0] || {}).nombre || AZ_G) + ' (los ausentes se marcan en 🎯 Alumno).</p>') + '</div></div>';
    }
    return h;
  }
  function dadosHtml(vals, caras) {
    var PIP = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    return vals.map(function (v) {
      if (caras === 6 && v) { var p = ''; for (var i = 0; i < 9; i++) p += '<i class="' + (PIP[v].indexOf(i) >= 0 ? 'on' : '') + '"></i>'; return '<div class="mj-dado d6">' + p + '</div>'; }
      return '<div class="mj-dado"><span>' + (v || '?') + '</span>' + (caras !== 6 ? '<small>d' + caras + '</small>' : '') + '</div>';
    }).join('') + (vals.length > 1 && vals[0] ? '<p class="mj-suma">Suma: <b>' + vals.reduce(function (s, x) { return s + x; }, 0) + '</b></p>' : '');
  }
  function sacarAlumno() {
    var e = estadoAz(AZ_G), pres = presentes(AZ_G), norep = CFG.norep !== false;
    if (!pres.length) { AZ_RES.alumno = '<span class="mj-tenue">Nadie</span>'; pintarPanel(); return; }
    var cand = norep ? pres.filter(function (x) { return e.sal.indexOf(x) < 0; }) : pres, vuelta = false;
    if (!cand.length) { e.sal = []; cand = pres; vuelta = true; }
    var elegido = cand[azar(cand.length)], res = $('#mjRes', PANEL), t0 = Date.now();
    var iv = setInterval(function () {
      if (res) res.innerHTML = '<span class="mj-giro">' + pres[azar(pres.length)] + '</span>';
      if (Date.now() - t0 > 900) {
        clearInterval(iv);
        if (norep) e.sal.push(elegido);
        guardaAz(AZ_G, e);
        AZ_RES.alumno = '<span class="mj-sale">' + elegido + '</span>' + (vuelta ? '<small>Ya habían salido todos: empieza otra vuelta</small>' : '');
        pitar(1, 1046); pintarPanel();
      }
    }, 70);
  }
  function hacerGrupos() {
    var mg = CFG.modoGrupos || { tipo: 'de', n: 2 }, pres = barajar(presentes(AZ_G));
    if (pres.length < 2) { AZ_RES.grupos = '<p class="mj-u-nota">Hacen falta al menos 2 presentes.</p>'; pintarPanel(); return; }
    var ng = mg.tipo === 'en' ? Math.min(mg.n, pres.length) : Math.max(1, Math.floor(pres.length / mg.n)), gs = [];
    for (var i = 0; i < ng; i++) gs.push([]);
    pres.forEach(function (x, k) { gs[k % ng].push(x); });
    gs.forEach(function (g) { g.sort(function (a, b) { return a - b; }); });
    AZ_RES.grupos = '<div class="mj-grupos">' + gs.map(function (g, i) { return '<div class="mj-grupo"><small>' + (mg.tipo === 'de' && mg.n === 2 ? 'Pareja ' : 'Grupo ') + (i + 1) + '</small><b>' + g.join(' · ') + '</b></div>'; }).join('') + '</div>';
    pitar(1, 784); pintarPanel();
  }
  function tirarDado() {
    var dd = CFG.dado || { n: 1, c: 6 }, res = $('#mjRes', PANEL), vals = [];
    for (var i = 0; i < dd.n; i++) vals.push(1 + azar(dd.c));
    if (res) { res.classList.remove('rueda'); void res.offsetWidth; res.classList.add('rueda'); }
    var t0 = Date.now(), iv = setInterval(function () {
      var tmp = vals.map(function () { return 1 + azar(dd.c); });
      if (res) res.innerHTML = dadosHtml(tmp, dd.c).replace(/<p class="mj-suma">[\s\S]*$/, '');
      if (Date.now() - t0 > 700) { clearInterval(iv); AZ_RES.dado = dadosHtml(vals, dd.c); pitar(1, 660); pintarPanel(); }
    }, 80);
  }
  function lanzarMoneda() {
    var cara = Math.random() < 0.5, res = $('#mjRes', PANEL);
    if (res) res.innerHTML = '<div class="mj-moneda girando"><span>…</span></div>';
    setTimeout(function () { AZ_RES.moneda = '<div class="mj-moneda ' + (cara ? 'cara' : 'cruz') + '"><span>' + (cara ? 'CARA' : 'CRUZ') + '</span></div>'; pitar(1, 880); pintarPanel(); }, 1100);
  }

  /* ---------- 🎡 ruleta ---------- */
  var COLORES = ['#3d6fb6', '#2e8a63', '#c9711c', '#a2448f', '#7a52c7', '#b08a1e', '#c23b3b', '#56619b', '#2b8a8a'];
  var ROT = 0;
  function opcionesRuleta() {
    var rs = CFG.ruletas || [], ri = Math.min(+(CFG.rulSel || 0), rs.length);
    if (ri === rs.length) return presentes(AZ_G).map(String);
    return ((rs[ri] || {}).opciones || []).filter(function (x) { return String(x).trim(); });
  }
  function dibujarRuleta() {
    var cont = $('#mjGiro', PANEL); if (!cont) return;
    var ops = opcionesRuleta(), n = ops.length, R = 200, C = 210, h = '';
    if (!n) { cont.innerHTML = '<p class="mj-u-nota">Escribe alguna opción.</p>'; return; }
    var pt = function (a, r) { return (C + r * Math.sin(a)).toFixed(2) + ',' + (C - r * Math.cos(a)).toFixed(2); };
    var A = 2 * Math.PI / n, fs = n > 24 ? 11 : n > 14 ? 14 : n > 8 ? 17 : 21;
    ops.forEach(function (o, i) {
      var a0 = i * A, a1 = (i + 1) * A, col = COLORES[i % COLORES.length];
      if (i === n - 1 && n > 1 && col === COLORES[0]) col = COLORES[(i + 1) % COLORES.length];
      h += n === 1 ? '<circle cx="' + C + '" cy="' + C + '" r="' + R + '" fill="' + col + '"/>' :
        '<path d="M' + C + ',' + C + ' L' + pt(a0, R) + ' A' + R + ',' + R + ' 0 ' + (A > Math.PI ? 1 : 0) + ',1 ' + pt(a1, R) + ' Z" fill="' + col + '"/>';
      var am = (a0 + a1) / 2 * 180 / Math.PI, txt = String(o).length > 16 ? String(o).slice(0, 15) + '…' : String(o);
      h += '<text x="' + C + '" y="' + (C - R * 0.6) + '" transform="rotate(' + am.toFixed(2) + ' ' + C + ' ' + C + ')" text-anchor="middle" dominant-baseline="middle" font-size="' + fs + '" fill="#fff" font-weight="650">' + esc(txt) + '</text>';
    });
    cont.innerHTML = '<svg viewBox="0 0 420 420" aria-hidden="true"><circle cx="210" cy="210" r="206" fill="var(--papel)" stroke="var(--linea)" stroke-width="4"/>' + h + '<circle cx="210" cy="210" r="34" fill="var(--papel)" stroke="var(--linea)" stroke-width="3"/></svg>';
    cont.style.transition = 'none'; cont.style.transform = 'rotate(' + ROT + 'deg)';
  }
  function girar() {
    var cont = $('#mjGiro', PANEL), ops = opcionesRuleta(); if (!cont || !ops.length) return;
    var n = ops.length, w = azar(n), A = 360 / n, centro = (w + 0.5) * A + (Math.random() - 0.5) * A * 0.7;
    var destino = ((360 - centro) % 360 + 360) % 360;
    ROT = ROT + 360 * 5 + ((destino - ROT % 360) + 360) % 360;
    void cont.offsetWidth;
    cont.style.transition = 'transform 4.2s cubic-bezier(.12,.7,.1,1)'; cont.style.transform = 'rotate(' + ROT + 'deg)';
    var res = $('#mjRes', PANEL); if (res) res.innerHTML = '';
    setTimeout(function () {
      var r = $('#mjRes', PANEL); if (r) r.innerHTML = '<span>' + esc(ops[w]) + '</span>';
      pitar(2, 988);
      var rs = CFG.ruletas || [], ri = Math.min(+(CFG.rulSel || 0), rs.length);
      if (CFG.rulQuita && ri < rs.length) {   // «quitar lo que sale»: se quita de la ruleta (no de la lista guardada hasta pulsar Guardar)
        var ta = $('[data-rul-ops]', PANEL);
        if (ta) { var l = ta.value.split('\n'), k = l.map(function (x) { return x.trim(); }).indexOf(String(ops[w]).trim()); if (k >= 0) { l.splice(k, 1); ta.value = l.join('\n'); rs[ri].opciones = l; setTimeout(dibujarRuleta, 1200); } }
      }
    }, 4300);
  }

  /* ---------- 🔔 pestaña Avisos ---------- */
  function htmlAvisos() {
    var lista = (CFG.avisos || []).filter(function (a) { return a.rep !== 'hoy' || a.fecha >= hoy(); })
      .sort(function (a, b) { return (minDe(a.hora) || 0) - (minDe(b.hora) || 0); });
    var cuando = function (a) { return a.rep === 'hoy' ? 'solo hoy' : a.rep === 'dias' ? (a.dias || []).map(function (d) { return DIAS[d]; }).join(' ') : 'de lunes a viernes'; };
    return '<h3>Nuevo aviso</h3><p class="mj-fila mj-chips"><label>A las <input type="time" data-av="hora" value=""></label>' +
      '<input type="text" data-av="texto" placeholder="Recordar los deberes, salir al recreo…" maxlength="80" class="mj-av-texto">' +
      '<select data-av="rep"><option value="hoy">solo hoy</option><option value="lv">de lunes a viernes</option><option value="dias">estos días:</option></select>' +
      '<span class="mj-av-dias">' + [1, 2, 3, 4, 5].map(function (d) { return '<label><input type="checkbox" data-avd="' + d + '"> ' + DIAS[d] + '</label>'; }).join('') + '</span>' +
      '<button type="button" class="principal" data-u="avnuevo">＋ Añadir</button></p>' +
      '<p class="mj-chips"><small>Rápidos:</small>' + tramos().filter(function (t) { return !t.recreo && t.fin > minAhora() + 5; }).slice(0, 4).map(function (t) { return '<button type="button" data-avrap="' + (t.fin - 5) + '">' + deMin(t.fin - 5) + ' · 5 min para el timbre</button>'; }).join('') + '</p>' +
      '<h3>Avisos</h3>' + (lista.length ? '<ul class="mj-avisos">' + lista.map(function (a) {
        return '<li class="' + (a.off ? 'off' : '') + '"><b>' + esc(a.hora) + '</b> ' + esc(a.texto) + ' <small>· ' + cuando(a) + (tocaHoy(a) ? '' : ' (hoy no)') + '</small>' +
          ' <button type="button" class="mj-mini" data-avoff="' + esc(a.id) + '" title="Activar / desactivar">' + (a.off ? '○' : '●') + '</button><button type="button" class="mj-mini" data-avx="' + esc(a.id) + '" title="Borrar">✕</button></li>';
      }).join('') + '</ul>' : '<p class="mj-u-nota">Sin avisos. Suenan y salen en grande en cualquier página de la zona del profe (o de la pizarra de clase) que tengas abierta a esa hora.</p>') +
      '<p class="mj-chips"><button type="button" data-u="probar">🔊 Probar el sonido</button></p>';
  }

  /* ---------- ⚙️ pestaña Ajustes ---------- */
  function htmlAjustes() {
    var ts = (CFG.timbres || DAT.timbres || TIMBRES_DEF).join(', ');
    return '<h3>Horario</h3><p class="mj-fila"><label>Timbres <input type="text" data-aj="timbres" value="' + esc(ts) + '" class="mj-largo"></label></p>' +
      '<p class="mj-fila"><label>Parar <input type="number" min="0" max="15" data-aj="margen" value="' + margen() + '" class="mj-num"> min antes del timbre</label></p>' +
      '<p class="mj-u-nota">Tramos: ' + tramos().map(function (t) { return (t.recreo ? 'recreo' : t.n + '.ª') + ' ' + deMin(t.ini) + '–' + deMin(t.fin); }).join(' · ') + '. ' +
      (CFG.timbres ? '<button type="button" class="mj-enlace" data-u="timbresdef">usar los de calendario.yaml</button>' : 'Vienen de APUNTES/calendario.yaml.') + '</p>' +
      '<h3>Barra y sonido</h3><p class="mj-fila mj-chips"><label><input type="radio" name="mjbarra" value="abajo"' + (CFG.barra !== 'arriba' ? ' checked' : '') + '> barra abajo</label><label><input type="radio" name="mjbarra" value="arriba"' + (CFG.barra === 'arriba' ? ' checked' : '') + '> arriba</label>' +
      '<label><input type="checkbox" data-aj="sonido"' + (CFG.sonido !== false ? ' checked' : '') + '> sonido</label><button type="button" data-u="probar">🔊 Probar</button>' +
      '<label><input type="checkbox" data-aj="despierta"' + (CFG.despierta !== false ? ' checked' : '') + '> pantalla siempre encendida mientras corre el tiempo</label></p>' +
      '<p class="mj-fila"><label>Temporizadores rápidos (min) <input type="text" data-aj="presets" value="' + esc((CFG.presets || []).join(', ')) + '"></label></p>' +
      '<h3>Pantalla</h3><p class="mj-fila mj-chips"><label><input type="checkbox" data-aj="pantalla"' + (lee('mj_pantalla') === '1' ? ' checked' : '') + '> 📺 Este dispositivo es una pizarra de clase: pantalla completa al primer toque en cada página</label>' +
      (INSTALAR ? '<button type="button" data-u="instalar">📲 Instalar como app (sin barras, a pantalla completa)</button>' : '') + '</p>' +
      '<p class="mj-u-nota">' + (ENAPP ? 'Ya está abierta como app.' : 'Lo mejor es <b>instalarla como app</b> en tu usuario de la pizarra: se abre siempre a pantalla completa, también al cambiar de página. En Chrome: menú ⋮ → «Instalar aplicación» o «Añadir a pantalla de inicio». Si el navegador no lo ofrece, usa la casilla de arriba.') + ' (Esta casilla se guarda solo en este dispositivo.)</p>' +
      (window.MJ_NOTAS ? '<p class="mj-fila"><label>👩‍🏫 Notas «Solo profe» <select data-aj="notas">' + [['', 'Automático: solo en el móvil'], ['1', 'Verlas en este dispositivo'], ['0', 'No verlas en este dispositivo']].map(function (o) { return '<option value="' + o[0] + '"' + ((lee('mj_notas') || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></p>' : '') +
      '<h3>Números por grupo</h3><p class="mj-fila mj-chips">' + grupos().map(function (g) { return '<label>' + esc(g.nombre) + ' · último nº <input type="number" min="2" max="40" data-alum="' + esc(g.id) + '" value="' + numAlumnos(g.id) + '" class="mj-num"></label>'; }).join('') + '</p>' +
      '<p class="mj-u-nota">Cada alumno tiene su número fijo todo el curso (como en CUADERNO): quien llega coge el siguiente y el de quien se va queda vacío. Esos se ponen como <b>bajas</b> en 🎲 Azar y no salen nunca. Solo números: los nombres no salen nunca de aquí.</p>' +
      '<h3>Modos</h3><p class="mj-chips"><button type="button" data-u="modosdef">↺ Volver a los modos de fábrica</button></p>' +
      '<p class="mj-u-nota">' + (SYNC ? 'Modos, avisos, ruletas y ajustes se guardan en Cloudflare: los mismos en todas tus pizarras y ordenadores.' : 'Aquí se guarda solo en este navegador.') + '</p>';
  }

  /* ---------- eventos del panel ---------- */
  function clicPanel(ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var d = function (k) { return b.getAttribute('data-' + k); };
    if (d('tab')) { TAB = d('tab'); EDIT = null; try { localStorage.setItem('mj_util_tab', TAB); } catch (e) {} pintarPanel(); return; }
    if (d('sub')) { SUB = d('sub'); try { localStorage.setItem('mj_util_sub', SUB); } catch (e) {} pintarPanel(); return; }
    if (d('modo') != null) { empezarModo(CFG.modos[+d('modo')]); return; }
    if (d('editar') != null) { var i = d('editar'); EDIT = { i: i, m: i === 'nuevo' ? { nombre: 'Nuevo modo', icono: '⏱', dur: 'timbre', fases: [{ n: 'Fase 1', p: 1 }, { n: 'Fase 2', p: 1 }, { n: 'Fase 3', p: 1 }, { n: 'Fase 4', p: 1 }] } : copia(CFG.modos[+i]) }; pintarPanel(); previsualizar(); return; }
    if (d('min')) { empezarMin(+d('min')); return; }
    if (d('num')) { var e = estadoAz(AZ_G), n = +d('num'), k = e.aus.indexOf(n); if (k >= 0) e.aus.splice(k, 1); else e.aus.push(n); guardaAz(AZ_G, e); pintarPanel(); return; }
    if (d('gr')) { var p = d('gr').split(':'); CFG.modoGrupos = { tipo: p[0], n: +p[1] }; guardarCfg(); pintarPanel(); return; }
    if (d('dn')) { CFG.dado = Object.assign(CFG.dado || { c: 6 }, { n: +d('dn') }); AZ_RES.dado = ''; guardarCfg(); pintarPanel(); return; }
    if (d('rul') != null) { CFG.rulSel = +d('rul'); guardarCfg(); pintarPanel(); return; }
    if (d('subir') != null) { leerEditor(); var si = +d('subir'); if (si > 0) { var f = EDIT.m.fases.splice(si, 1)[0]; EDIT.m.fases.splice(si - 1, 0, f); } pintarPanel(); previsualizar(); return; }
    if (d('quitarf') != null) { leerEditor(); EDIT.m.fases.splice(+d('quitarf'), 1); pintarPanel(); previsualizar(); return; }
    if (d('avrap')) { var m0 = +d('avrap'); CFG.avisos.push({ id: nid(), hora: pad(Math.floor(m0 / 60)) + ':' + pad(m0 % 60), texto: '5 minutos para el timbre', rep: 'hoy', fecha: hoy() }); guardarCfg(); pintarPanel(); return; }
    if (d('avoff')) { CFG.avisos.forEach(function (a) { if (a.id === d('avoff')) a.off = !a.off; }); guardarCfg(); pintarPanel(); return; }
    if (d('avx')) { CFG.avisos = CFG.avisos.filter(function (a) { return a.id !== d('avx'); }); guardarCfg(); pintarPanel(); return; }
    if (d('recx')) { cambiarRec(function (l) { return l.filter(function (x) { return x.id !== d('recx'); }); }); return; }
    var u = d('u'); if (!u) return;
    if (u === 'recnuevo') {
      var tx = (($('[data-rec="texto"]', PANEL) || {}).value || '').trim(), fe = (($('[data-rec="fecha"]', PANEL) || {}).value || hoy()), gr = (($('[data-rec="g"]', PANEL) || {}).value || '*');
      if (!tx) { avisar('Escribe el recordatorio'); return; }
      cambiarRec(function (l) { return l.concat([{ id: nid(), g: gr, fecha: fe, texto: tx.slice(0, 200), hecho: '' }]); });
      return;
    }
    if (u === 'cerrar') cerrarPanel();
    else if (u === 'grande') { cerrarPanel(); abrirGrande(); }
    else if (u === 'parart') parar();
    else if (u === 'crono') empezarCrono();
    else if (u === 'minotro') { var v = String(($('.mj-min', PANEL) || {}).value || '').replace(',', '.'), mm = /^(\d+):(\d{1,2})$/.exec(v), min = mm ? +mm[1] + +mm[2] / 60 : +v; if (min > 0) empezarMin(Math.min(min, 600)); }
    else if (u === 'masfase') { leerEditor(); EDIT.m.fases.push({ n: 'Fase ' + (EDIT.m.fases.length + 1), p: 1 }); pintarPanel(); previsualizar(); }
    else if (u === 'igualar') { leerEditor(); EDIT.m.fases.forEach(function (f) { f.p = 1; }); pintarPanel(); previsualizar(); }
    else if (u === 'edguardar') { guardarEditor(); EDIT = null; pintarPanel(); }
    else if (u === 'edprobar') { var mo = guardarEditor(); EDIT = null; empezarModo(mo); }
    else if (u === 'edborrar') { CFG.modos.splice(+EDIT.i, 1); EDIT = null; guardarCfg(); pintarPanel(); }
    else if (u === 'edcancelar') { EDIT = null; pintarPanel(); }
    else if (u === 'alumno') sacarAlumno();
    else if (u === 'vuelta') { var e2 = estadoAz(AZ_G); e2.sal = []; guardaAz(AZ_G, e2); AZ_RES.alumno = ''; pintarPanel(); }
    else if (u === 'sinaus') { var e3 = estadoAz(AZ_G); e3.aus = []; guardaAz(AZ_G, e3); pintarPanel(); }
    else if (u === 'grupos') hacerGrupos();
    else if (u === 'dado') tirarDado();
    else if (u === 'moneda') lanzarMoneda();
    else if (u === 'girar') girar();
    else if (u === 'rulnueva') { CFG.ruletas.push({ id: nid(), nombre: 'Ruleta ' + (CFG.ruletas.length + 1), opciones: ['Opción 1', 'Opción 2', 'Opción 3'] }); CFG.rulSel = CFG.ruletas.length - 1; guardarCfg(); pintarPanel(); }
    else if (u === 'rulguardar' || u === 'rulborrar') {
      var ri = +(CFG.rulSel || 0), r = CFG.ruletas[ri]; if (!r) return;
      if (u === 'rulborrar') { CFG.ruletas.splice(ri, 1); CFG.rulSel = 0; }
      else { r.nombre = (($('[data-rul-nom]', PANEL) || {}).value || '').trim() || r.nombre; r.opciones = (($('[data-rul-ops]', PANEL) || {}).value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 60); }
      guardarCfg(); pintarPanel();
    }
    else if (u === 'avnuevo') {
      var hora = (($('[data-av="hora"]', PANEL) || {}).value || ''), texto = (($('[data-av="texto"]', PANEL) || {}).value || '').trim(), rep = (($('[data-av="rep"]', PANEL) || {}).value || 'hoy');
      if (minDe(hora) == null) { avisar('Pon la hora del aviso'); return; }
      var dias = $$('[data-avd]:checked', PANEL).map(function (x) { return +x.getAttribute('data-avd'); });
      CFG.avisos.push({ id: nid(), hora: hora, texto: texto || 'Aviso', rep: rep, fecha: rep === 'hoy' ? hoy() : '', dias: rep === 'dias' ? dias : [] });
      guardarCfg(); pintarPanel();
    }
    else if (u === 'probar') { pitar(2, 880); }
    else if (u === 'instalar' && INSTALAR) { INSTALAR.prompt(); INSTALAR.userChoice.then(function () { INSTALAR = null; pintarPanel(); }).catch(noop); }
    else if (u === 'timbresdef') { delete CFG.timbres; delete CFG.margen; guardarCfg(); pintarPanel(); }
    else if (u === 'modosdef') { CFG.modos = copia(MODOS_DEF); guardarCfg(); avisar('Modos de fábrica restaurados'); pintarPanel(); }
  }
  function inputPanel(ev) {
    var t = ev.target;
    if (EDIT && (t.matches('[data-peso]') || t.matches('[data-ed="min"]'))) { leerEditor(); previsualizar(); }
  }
  function cambioPanel(ev) {
    var t = ev.target, a = function (k) { return t.getAttribute(k); };
    if (EDIT && t.name === 'mjdur') { leerEditor(); previsualizar(); return; }
    if (a('data-az') === 'g') { AZ_G = t.value; AZ_RES.alumno = ''; AZ_RES.grupos = ''; pintarPanel(); }
    else if (a('data-az') === 'n') { CFG.alumnos = CFG.alumnos || {}; CFG.alumnos[AZ_G] = Math.max(2, Math.min(40, +t.value || 30)); guardarCfg(); pintarPanel(); }
    else if (a('data-az') === 'bajas') { CFG.bajas = CFG.bajas || {}; CFG.bajas[AZ_G] = t.value.split(/[^0-9]+/).map(Number).filter(function (x) { return x >= 1 && x <= 40; }); guardarCfg(); pintarPanel(); }
    else if (a('data-az') === 'norep') { CFG.norep = t.checked; guardarCfg(); pintarPanel(); }
    else if (a('data-az') === 'caras') { CFG.dado = Object.assign(CFG.dado || { n: 1 }, { c: +t.value }); AZ_RES.dado = ''; guardarCfg(); pintarPanel(); }
    else if (a('data-az') === 'rulquita') { CFG.rulQuita = t.checked; guardarCfg(); }
    else if (a('data-gr-n')) { CFG.modoGrupos = { tipo: a('data-gr-n'), n: Math.max(2, Math.min(15, +t.value || 2)) }; guardarCfg(); pintarPanel(); }
    else if (a('data-alum')) { CFG.alumnos = CFG.alumnos || {}; CFG.alumnos[a('data-alum')] = Math.max(2, Math.min(40, +t.value || 30)); guardarCfg(); }
    else if (a('data-aj') === 'timbres') { var l = t.value.split(/[\s,;]+/).filter(function (x) { return minDe(x) != null; }); if (l.length >= 2) { CFG.timbres = l; guardarCfg(); pintarPanel(); } else avisar('Escribe al menos dos horas, p. ej. 08:30, 09:30'); }
    else if (a('data-aj') === 'margen') { CFG.margen = Math.max(0, Math.min(15, +t.value || 0)); guardarCfg(); pintarPanel(); }
    else if (a('data-aj') === 'notas') { try { localStorage.setItem('mj_notas', t.value); } catch (e) {} if (window.MJ_NOTAS) window.MJ_NOTAS(); }
    else if (a('data-aj') === 'pantalla') { try { localStorage.setItem('mj_pantalla', t.checked ? '1' : '0'); } catch (e) {} if (t.checked) completa(); }
    else if (a('data-aj') === 'sonido') { CFG.sonido = t.checked; guardarCfg(); }
    else if (a('data-aj') === 'despierta') { CFG.despierta = t.checked; guardarCfg(); if (!t.checked) dormir(); else despertar(); }
    else if (a('data-aj') === 'presets') { var ps = t.value.split(/[\s,;]+/).map(Number).filter(function (x) { return x > 0 && x <= 600; }).slice(0, 10); if (ps.length) { CFG.presets = ps; guardarCfg(); } }
    else if (t.name === 'mjbarra') { CFG.barra = t.value; guardarCfg(); pintarBarra(true); }
  }

  /* =====================================================================
   * 📋 Recordatorios del profe y lista de HOY para ir tachando
   *   - Recordatorios: {id, g (grupo o '*' = todos), fecha, texto, hecho (fecha en que se tachó)}, en Cloudflare
   *     (/profe/api/ajustes?k=recordatorios): solo la zona del profe; el alumnado no los ve nunca.
   *   - En las páginas de /profe sale una lista flotante «📋 Hoy» (arriba a la derecha) con los recordatorios que
   *     tocan (desde su fecha, hasta que se tachan) y los deberes por corregir del grupo de ahora (entrega hasta hoy,
   *     o mandados la última clase). Tachar un deber lo marca ✔ corregido hoy en el 📒 registro.
   * ===================================================================== */
  var RECS = [], REG = null, GHOY = null, HOY_ABIERTO = lee('mj_hoy_min') !== hoy() && window.innerWidth >= 1100;   // en pantallas estrechas empieza plegada
  var api = function (u, o) { return fetch(u, Object.assign({ credentials: 'same-origin' }, o || {})).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
  function cargarRecs() { return SYNC ? api('/profe/api/ajustes?k=recordatorios').then(function (d) { RECS = (d && d.datos && d.datos.items) || []; }) : Promise.resolve(); }
  /** cambia la lista leyendo antes la de Cloudflare (por si se tocó desde otro sitio) */
  function cambiarRec(fn) {
    return cargarRecs().then(function () {
      RECS = fn(RECS.slice());
      return api('/profe/api/ajustes?k=recordatorios', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datos: { v: Date.now(), items: RECS } }) });
    }).then(function () { if (PANEL && TAB === 'rec') pintarPanel(); pintarHoy(); });
  }
  var nombreDe = function (g) { return g === '*' ? 'Todos los grupos' : (grupos().filter(function (x) { return x.id === g; })[0] || {}).nombre || g; };
  var fechaCorta = function (f) { var p = f.split('-'); return +p[2] + '/' + +p[1]; };
  function htmlRecordatorios() {
    var g0 = GHOY || lee('rg_g') || '*';
    var lista = RECS.filter(function (x) { return !x.hecho || x.hecho >= hoy(); }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    return '<h3>Nuevo recordatorio</h3><p class="mj-fila mj-chips"><input type="text" data-rec="texto" placeholder="Recordar el examen, llevar la calculadora…" maxlength="200" class="mj-av-texto">' +
      '<label>el día <input type="date" data-rec="fecha" value="' + hoy() + '"></label>' +
      '<select data-rec="g">' + [{ id: '*', nombre: 'Todos los grupos' }].concat(grupos()).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === g0 ? ' selected' : '') + '>' + esc(x.nombre) + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="principal" data-u="recnuevo">＋ Añadir</button></p>' +
      '<p class="mj-u-nota">Solo para ti: el alumnado no lo ve nunca. Desde ese día sale en la lista «📋 Hoy» de la zona del profe (y en la 🕘 Última clase) hasta que lo taches.</p>' +
      '<h3>Recordatorios</h3>' + (lista.length ? '<ul class="mj-avisos">' + lista.map(function (x) {
        return '<li class="' + (x.hecho ? 'off' : '') + '"><b>' + esc(fechaCorta(x.fecha)) + '</b> ' + esc(x.texto) + ' <small>· ' + esc(nombreDe(x.g)) + (x.hecho ? ' · tachado' : '') + '</small> <button type="button" class="mj-mini" data-recx="' + esc(x.id) + '" title="Borrar">✕</button></li>';
      }).join('') + '</ul>' : '<p class="mj-u-nota">Ninguno pendiente.</p>');
  }
  /** lo que toca hoy: [{tipo: 'rec'|'deber', id, texto, nota, hecho}] */
  function itemsHoy() {
    var H = hoy(), out = [];
    RECS.forEach(function (x) {
      if ((x.g !== '*' && x.g !== GHOY) || x.fecha > H || (x.hecho && x.hecho < H)) return;
      out.push({ tipo: 'rec', id: x.id, texto: x.texto, nota: x.fecha < H ? 'desde el ' + fechaCorta(x.fecha) : (x.g === '*' ? '' : ''), hecho: !!x.hecho });
    });
    if (REG && REG.dias) {
      var dias = Object.keys(REG.dias).filter(function (f) { return f < H; }).sort(), ult = dias.filter(function (f) { return Object.keys(REG.dias[f].mandado || {}).length; }).pop();
      Object.keys(REG.dias).sort().forEach(function (f) {
        var m = REG.dias[f].mandado || {};
        Object.keys(m).forEach(function (k) {
          var it = m[k], toca = (it.entrega && it.entrega <= H) || (!it.entrega && f === ult);
          if (!toca || (it.corregido && it.corregido !== H)) return;
          out.push({ tipo: 'deber', id: k, dia: f, texto: it.texto + (it.titulo ? ' · ' + it.titulo : ''), nota: 'mandado el ' + fechaCorta(f), hecho: !!it.corregido });
        });
      });
    }
    return out;
  }
  var HOYEL = null;
  function pintarHoy() {
    if (!PROFE || ESPEJO || PAGINA) return;   // en la página de ⏱ Utilidades, no (ya está la pestaña 📋)
    var l = itemsHoy();
    if (!l.length) { if (HOYEL) { HOYEL.remove(); HOYEL = null; } return; }
    if (!HOYEL) {
      HOYEL = document.createElement('aside'); HOYEL.className = 'mj-hoy';
      HOYEL.addEventListener('click', clicHoy);
      document.body.appendChild(HOYEL);
    }
    var pend = l.filter(function (x) { return !x.hecho; }).length;
    HOYEL.classList.toggle('min', !HOY_ABIERTO);
    HOYEL.innerHTML = '<button type="button" class="mj-hoy-cab" data-hoy="plegar" title="Plegar / desplegar">📋 Hoy' + (GHOY ? ' · ' + esc(nombreDe(GHOY)) : '') + ' <span>' + pend + '</span></button>' +
      '<ul>' + l.map(function (x) {
        return '<li class="' + (x.hecho ? 'hecho' : '') + '"><label><input type="checkbox" data-tipo="' + x.tipo + '" data-id="' + esc(x.id) + '"' + (x.dia ? ' data-dia="' + x.dia + '"' : '') + (x.hecho ? ' checked' : '') + '> <span>' + (x.tipo === 'rec' ? '🔔 ' : '📝 ') + esc(x.texto) + (x.nota ? ' <small>' + esc(x.nota) + '</small>' : '') + '</span></label></li>';
      }).join('') + '</ul>';
  }
  function clicHoy(ev) {
    var b = ev.target.closest('[data-hoy]');
    if (b) { HOY_ABIERTO = !HOY_ABIERTO; try { localStorage.setItem('mj_hoy_min', HOY_ABIERTO ? '' : hoy()); } catch (e) {} pintarHoy(); return; }
    var c = ev.target.closest('input[type=checkbox]'); if (!c) return;
    var marcado = c.checked, id = c.dataset.id;
    c.closest('li').classList.toggle('hecho', marcado);
    if (c.dataset.tipo === 'rec') cambiarRec(function (l) { l.forEach(function (x) { if (x.id === id) x.hecho = marcado ? hoy() : ''; }); return l; });
    else {
      var g = GHOY;
      api('/profe/api/registro?g=' + encodeURIComponent(g), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fecha: c.dataset.dia, op: 'corregir', clave: id, corregido: marcado ? hoy() : '' }) })
        .then(function (d) {
          if (!d || d.error) { avisar('⚠️ No se pudo marcar como corregido'); return cargarHoy(); }
          REG = d; pintarHoy();
          try { window.dispatchEvent(new CustomEvent('mj-registro', { detail: { g: g, D: d } })); } catch (e) {}   // el 📒 de la página se pone al día
        });
    }
  }
  function cargarHoy() {
    if (!PROFE || ESPEJO) return Promise.resolve();
    GHOY = grupoAhora() || lee('rg_g');
    if (!grupos().some(function (x) { return x.id === GHOY; })) GHOY = null;
    return Promise.all([cargarRecs(), GHOY ? api('/profe/api/registro?g=' + encodeURIComponent(GHOY)).then(function (d) { REG = d; }) : (REG = null)]).then(pintarHoy);
  }
  window.MJ_RECORDATORIOS = function () { return cargarRecs().then(function () { return RECS; }); };
  // si en la página se cambia de grupo en el 📒 registro, la lista sigue a ese grupo
  window.addEventListener('mj-grupo', function () { cargarHoy(); });

  /* =====================================================================
   * 📺 Pantalla completa en la pizarra de clase (Android): instalar como app (profe.webmanifest) o, en los
   * dispositivos marcados como «pizarra de clase», pantalla completa al primer toque en cada página
   * (el navegador no deja ponerla sin que se toque algo, y se sale al cambiar de página).
   * ===================================================================== */
  var INSTALAR = null;
  var ENAPP = window.matchMedia && (matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches);
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); INSTALAR = e; if (PANEL && TAB === 'ajustes') pintarPanel(); });
  function completa() {
    var d = document.documentElement;
    if (ENAPP || document.fullscreenElement || !d.requestFullscreen) return;
    d.requestFullscreen({ navigationUI: 'hide' }).catch(noop);
  }
  ['pointerup', 'click'].forEach(function (t) { document.addEventListener(t, function () { if (lee('mj_pantalla') === '1') completa(); }, { passive: true }); });

  /* =====================================================================
   * Arranque
   * ===================================================================== */
  function arrancar() {
    PAGINA = document.getElementById('mjUtilPagina');
    if (!PROFE) document.documentElement.classList.add('mj-publico');
    var fab = document.createElement('button');
    fab.type = 'button'; fab.className = 'mj-u-fab'; fab.textContent = '⏱'; fab.title = 'Utilidades: temporizador, azar, avisos (tecla U)'; fab.setAttribute('aria-label', 'Utilidades de clase');
    fab.addEventListener('click', function () { if (PANEL && !PAGINA) cerrarPanel(); else abrirPanel(); });
    navegacion();
    if (!PAGINA) document.body.appendChild(fab);
    else { PAGINA.innerHTML = ''; PAGINA.classList.add('mj-u-caja', 'mj-u-pagina'); abrirPanel(); }
    document.addEventListener('keydown', function (ev) {
      if ((ev.key === 'u' || ev.key === 'U') && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) && !ev.target.isContentEditable) { ev.preventDefault(); if (PANEL && !PAGINA) cerrarPanel(); else abrirPanel(); }
    });
    window.addEventListener('storage', function (e) {
      if (e.key === 'mj_util_t') { T = leeJ('mj_util_t'); pintarBarra(true); if (!T) cerrarGrande(); }
      if (e.key === 'mj_util_cfg') { CFG = Object.assign(copia(DEF), leeJ('mj_util_cfg') || {}); if (PANEL && !EDIT) pintarPanel(); }
    });
    pintarBarra(true);
    if (T) despertar();
    setInterval(tick, 250);
    setInterval(comprobarAvisos, 10000); comprobarAvisos();
    // en la pestaña Tiempo, los minutos que quedan para el timbre se actualizan solos
    setInterval(function () { if (PANEL && TAB === 'tiempo' && !EDIT && !(document.activeElement && PANEL.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName))) pintarPanel(); }, 30000);
    bajar();
    cargarHoy();
    setInterval(cargarHoy, 10 * 60000);   // por si cambia el día o la clase con la página abierta
  }
  /* ---------- ← → 🏠 🏫 botoncitos de navegación (abajo a la izquierda), sobre todo para la app instalada sin barras ---------- */
  function navegacion() {
    if (document.documentElement.classList.contains('es-activa')) return;   // la ✍️ pizarra ya tiene su «←»
    var gs = grupos(), g = grupoAhora() || lee('rg_g');
    if (!gs.some(function (x) { return x.id === g; })) g = null;
    var nav = document.createElement('nav'); nav.className = 'mj-nav'; nav.setAttribute('aria-label', 'Navegación');
    nav.innerHTML = '<button type="button" data-n="atras" title="Atrás">‹</button><button type="button" data-n="adelante" title="Adelante">›</button>' +
      '<a href="/profe/" title="Menú del profe">⌂</a>' + (g ? '<a href="/profe/clase/' + encodeURIComponent(g) + '/" title="Mi clase de ahora: ' + esc((gs.filter(function (x) { return x.id === g; })[0] || {}).nombre || g) + '">🏫</a>' : '');
    nav.addEventListener('click', function (ev) { var b = ev.target.closest('[data-n]'); if (!b) return; if (b.dataset.n === 'atras') history.back(); else history.forward(); });
    document.body.appendChild(nav); document.documentElement.classList.add('mj-nav-on');
  }
  window.mjUtilidades = { abrir: abrirPanel, empezarModo: empezarModo };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();
