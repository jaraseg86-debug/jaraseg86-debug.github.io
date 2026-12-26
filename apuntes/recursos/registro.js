/* registro.js — 📒 Registro de clase: qué se da cada día y qué se manda, marcado sobre los propios apuntes.
 *
 * Cada página dice qué es en window.REGISTRO (lo pone WEB/apuntes.js):
 *   {modo: 'profe', tema, titulo, grupos, indice}  /profe/apuntes/<tema>: «✓ Dado», «📝 Mandar», «✔ Corregir» y «📖 Libro» (con «📒 Registro» activado)
 *   {modo: 'tema', g}                              /<grupo>/<tema>: «✓ Visto el…» y «📝 Para el…» sobre los apuntes
 *   {modo: 'grupo', g}                             /<grupo>/: «📝 Deberes» y «🗓️ Lo que hemos hecho»
 *   {modo: 'resumen', grupos}                      /profe/registro: todo, por días (corregir, notas, copia de seguridad)
 *   {modo: 'plan', tema, bloques, grupos, festivos} /profe/plan/<tema>: 🗓️ la tira de bloques del tema cortada en sesiones
 * Se guarda en Cloudflare (functions/profe/api/registro.js); el alumnado lo lee de /registro/api, sin las notas del profe.
 * Si Cloudflare no responde, los apuntes funcionan igual: solo faltan las marcas.
 * En el espejo (jaraseg86-debug.github.io) se lee la copia _vivo/registro-<g>.json (ver .github/workflows/espejo-github.yml).
 */
(function () {
  'use strict';
  var R = window.REGISTRO;
  if (!R) return;
  var API = '/profe/api/registro';
  // En el espejo de GitHub Pages (días de fútbol) no hay Cloudflare: se lee la copia que guarda el espejo
  var lectura = function (g) {
    return /\.github\.io$/.test(location.hostname) ? '/_vivo/registro-' + encodeURIComponent(g) + '.json?t=' + Date.now() : '/registro/api?g=' + encodeURIComponent(g);
  };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var guardaLS = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var leeLS = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };

  /* ---------- fechas ---------- */
  var HOY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
  var aFecha = function (f) { return new Date(f + 'T12:00:00'); };
  var iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  var corta = function (f) { return aFecha(f).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '').replace(/\.(?=\s|$)/g, ''); };
  var diaMes = function (f) { return aFecha(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace(/\./g, ''); };
  var larga = function (f) { var s = aFecha(f).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); return s.charAt(0).toUpperCase() + s.slice(1); };
  /** Siguiente día con clase del grupo (horario: 1 = lunes … 5 = viernes). Sin horario: el siguiente día de diario. */
  function siguienteClase(f, horario) {
    var d = aFecha(f);
    for (var i = 0; i < 21; i++) {
      d.setDate(d.getDate() + 1);
      var w = d.getDay();
      if (horario && horario.length ? horario.indexOf(w) >= 0 : (w >= 1 && w <= 5)) return iso(d);
    }
    return '';
  }

  /* ---------- 🕘 versiones: deshacer cualquier cambio o borrado (functions/profe/api/registro.js y plan.js) ---------- */
  /** Abre/cierra el panel de versiones dentro de «caja». url: la API con ?g= o ?tema=; alVolver(d): lo restaurado */
  function versiones(caja, url, alVolver, aviso) {
    if (!caja.hidden) { caja.hidden = true; return; }
    caja.hidden = false; caja.innerHTML = '<p>Cargando versiones…</p>';
    var cuando = function (iso) { return new Date(iso).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(/,/g, ''); };
    fetch(url + '&accion=versiones', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (l) {
      if (l.error) throw new Error(l.mensaje || l.error);
      caja.innerHTML = '<p><b>🕘 Versiones</b> <small>Se guarda cómo estaba antes de cada cambio (como mucho una cada 10 minutos) y se borran solas a los 60 días. ' +
        'Volver a una no pierde nada: lo de ahora queda también como versión. Copia permanente: la nocturna de GitHub.</small></p>' +
        (l.length ? '<ul>' + l.map(function (v) { return '<li><button type="button" class="boton" data-volver="' + esc(v.clave) + '">↩️ Volver aquí</button> <b>' + esc(cuando(v.fecha)) + '</b> <small>' + esc(v.resumen) + '</small></li>'; }).join('') + '</ul>'
          : '<p class="rg-vacio">Todavía no hay versiones: se irán guardando a medida que hagas cambios.</p>');
    }).catch(function (e) { caja.innerHTML = '<p class="mal">⚠️ ' + esc(e.message) + '</p>'; });
    if (caja._listo) return;
    caja._listo = true;
    caja.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-volver]'); if (!b) return;
      if (!confirm('¿Volver a como estaba el ' + b.nextElementSibling.textContent + '? Lo de ahora se guarda como versión, por si acaso.')) return;
      aviso('Restaurando…');
      fetch(url + '&accion=restaurar&clave=' + encodeURIComponent(b.getAttribute('data-volver')), { method: 'POST', credentials: 'same-origin' })
        .then(function (r) { return r.json(); }).then(function (d) {
          if (d.error) throw new Error(d.mensaje || d.error);
          caja.hidden = true; aviso('✔ Restaurado'); alVolver(d);
        }).catch(function (e) { aviso('⚠️ No se restauró: ' + e.message, true); });
    });
  }

  /* ---------- qué se puede marcar y con qué clave (la misma en /profe y en el grupo; ver WEB/registro-comun.js) ---------- */
  function claveDe(el) {
    var cont = el.closest('.ficha-cont'); if (!cont) return '';
    var ficha = cont.getAttribute('data-ficha');
    if (el.matches('h2.ficha')) return ficha;
    if (el.matches('.bat')) return el.getAttribute('data-ej') ? 'ej:' + el.getAttribute('data-ej') : '';
    return el.id ? ficha + '#' + el.id.replace(/^f\d+-/, '') : '';
  }
  var marcables = function () { return $$('.ficha-cont h2.ficha, .ficha-cont h3[id], .ficha-cont section.caja-ejercicio'); };
  var esEjercicio = function (el) { return el.matches('section.caja-ejercicio'); };

  /** De un registro {dias:{f:{dado,mandado}}} → por clave: {dado:[fechas], mandado:[{fecha, entrega}]} */
  function porClave(D) {
    var out = {};
    Object.keys((D && D.dias) || {}).sort().forEach(function (f) {
      var d = D.dias[f];
      Object.keys(d.dado || {}).forEach(function (k) { var o = out[k] = out[k] || { dado: [], proceso: [], mandado: [] }; (d.dado[k].estado === 'proceso' ? o.proceso : o.dado).push(f); });
      Object.keys(d.mandado || {}).forEach(function (k) { (out[k] = out[k] || { dado: [], proceso: [], mandado: [] }).mandado.push({ fecha: f, entrega: d.mandado[k].entrega || '', corregido: d.mandado[k].corregido || '' }); });
    });
    return out;
  }
  /** «corregido» vale una fecha o 'no:<fecha>' (✕ ese día decidiste no corregirlo): el día, solo si se corrigió de verdad */
  var diaCorr = function (it) { return /^\d/.test(it.corregido || '') ? it.corregido : ''; };
  var noCorr = function (it) { return /^no:/.test(it.corregido || ''); };
  /** 📖 Autoevaluación del libro (al final del tema): los más representativos = los de este tema que no son repaso ni ampliación.
   *  quitados(libro, página) → [números]. Sin nada marcado todavía no se dice nada */
  function representativos(quitados, antes) {
    $$('.ae').forEach(function (c) {
      var q = quitados(c.getAttribute('data-libro'), c.getAttribute('data-pagina')) || [], p = $('.ae-rep', c);
      var l = (c.getAttribute('data-nums') || '').split(',').filter(function (n) { return n && q.indexOf(+n) < 0; });
      p.hidden = !q.length || !l.length;
      if (!p.hidden) p.innerHTML = antes + (l.length === 1 ? 'El ejercicio más representativo de la Autoevaluación es el <b>' + l[0] + '</b>.' : 'Los ejercicios más representativos de la Autoevaluación son: <b>' + esc(compacta(l)) + '</b>.');
      else if (antes) { p.hidden = false; p.innerHTML = antes + (q.length ? 'solo la página (están todos marcados).' : 'solo la página, hasta que marques alguno como repaso o ampliación.'); }
    });
  }
  /** Todo lo mandado (también lo del libro), de un vistazo: [{fecha, k, it}] */
  function mandados(D) {
    var out = [];
    Object.keys((D && D.dias) || {}).sort().forEach(function (f) { var m = D.dias[f].mandado || {}; Object.keys(m).forEach(function (k) { out.push({ fecha: f, k: k, it: m[k] }); }); });
    return out;
  }
  /** «1, 2, 3, 5, 7, 8» → «1-3, 5, 7, 8» (los números van en rangos; lo demás, tal cual) */
  function compacta(lista) {
    var nums = lista.filter(function (x) { return /^\d+$/.test(x); }).map(Number).sort(function (a, b) { return a - b; }), otros = lista.filter(function (x) { return !/^\d+$/.test(x); }), out = [];
    for (var i = 0; i < nums.length; i++) {
      var j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
      out.push({ n: nums[i], s: j - i >= 2 ? nums[i] + '-' + nums[j] : (j > i ? nums[i] + ', ' + nums[j] : String(nums[i])) });
      i = j;
    }
    // «7abc» va en su sitio, entre los números; lo que no empieza por número, al final
    otros.forEach(function (x) { var m = /^\d+/.exec(x); out.push({ n: m ? +m[0] : Infinity, s: x }); });
    return out.sort(function (a, b) { return a.n === b.n ? 0 : a.n - b.n; }).map(function (x) { return x.s; }).join(', ');
  }
  var listaFechas = function (fs) {
    var t = fs.map(diaMes);
    return t.length < 2 ? t.join('') : t.slice(0, -1).join(', ') + ' y ' + t[t.length - 1];
  };

  /* =====================================================================
   * 🗓️ PLAN: cálculos compartidos (página del plan y panel del registro)
   * ===================================================================== */
  var esToken = function (x) { return x && typeof x === 'object'; };
  // el icono de la app de Classroom (el mismo que la app: APUNTES/web/icono-classroom.png)
  var CR = '<img class="rg-ico-cr" src="/apuntes/recursos/icono-classroom.png" alt="Classroom" width="16" height="16">';
  /** Lo que identifica un elemento del plan para 📝/📤: la clave del bloque o el id del token */
  var idDe = function (x) { return esToken(x) ? (x.a || x.l || x.r || '') : x; };
  var esTeoria = function (b) { return b && (b.tipo === 'ficha' || b.tipo === 'apartado'); };
  /** La tira completa: el orden guardado + los bloques nuevos del tema (detrás de su anterior natural) − los que ya no existen */
  function tira(P, bloques) {
    var hay = {}; bloques.forEach(function (b) { hay[b.k] = b; });
    var seq = (P.seq || []).filter(function (x) { return esToken(x) || hay[x]; });
    var dentro = {}; seq.forEach(function (x) { if (!esToken(x)) dentro[x] = 1; });
    bloques.forEach(function (b, i) {
      if (dentro[b.k]) return;
      var pos = 0;
      for (var j = i - 1; j >= 0; j--) { var at = seq.indexOf(bloques[j].k); if (at >= 0) { pos = at + 1; break; } }
      seq.splice(pos, 0, b.k); dentro[b.k] = 1;
    });
    return seq;
  }
  /** Sesiones: [{ini, fin, items:[{x, i}]}] (i = posición en la tira; los cortes quedan fuera) */
  function sesiones(seq) {
    var out = [{ ini: 0, items: [] }];
    seq.forEach(function (x, i) {
      if (esToken(x) && x.c) { out[out.length - 1].fin = i; out.push({ ini: i + 1, items: [] }); }
      else out[out.length - 1].items.push({ x: x, i: i });
    });
    out[out.length - 1].fin = seq.length;
    return out;
  }
  /** Días de clase a partir de «desde» (incluido): n fechas, con el horario del grupo y sin festivos */
  function diasClase(desde, n, horario, festivos) {
    var out = [], d = aFecha(desde), fest = {};
    (festivos || []).forEach(function (f) { fest[f] = 1; });
    for (var i = 0; out.length < n && i < 800; i++) {
      var f = iso(d), w = d.getDay();
      if ((horario && horario.length ? horario.indexOf(w) >= 0 : (w >= 1 && w <= 5)) && !fest[f]) out.push(f);
      d.setDate(d.getDate() + 1);
    }
    return out;
  }
  /** Estado de cada sesión para un grupo, según su registro: hecha / en curso / pendiente, y su fecha (real o prevista) */
  function progreso(ses, bmap, D, horario, festivos) {
    var pk = porClave(D), ultima = -1, hoyApuntado = false;
    Object.keys((D && D.dias) || {}).forEach(function (f) { if (f === HOY) hoyApuntado = true; });
    var info = ses.map(function (s, n) {
      var teo = s.items.filter(function (it) { return !esToken(it.x) && esTeoria(bmap[it.x]); });
      var dados = 0, proc = 0, fechas = [];
      teo.forEach(function (it) { var p = pk[it.x]; if (!p) return; if (p.dado.length) { dados++; fechas = fechas.concat(p.dado); } else if (p.proceso.length) { proc++; fechas = fechas.concat(p.proceso); } });
      if (dados || proc) ultima = n;
      return { teo: teo.length, dados: dados, proc: proc, fechas: fechas.sort() };
    });
    // lo anterior a la última sesión con algo apuntado se da por pasado; la siguiente pendiente es «la próxima»
    var proxima = 0;
    if (ultima >= 0) proxima = (info[ultima].dados === info[ultima].teo && info[ultima].teo) ? ultima + 1 : ultima;
    var desde = hoyApuntado && proxima > ultima ? iso(new Date(aFecha(HOY).getTime() + 864e5)) : HOY;
    var futuras = diasClase(desde, Math.max(0, ses.length - proxima), horario, festivos);
    info.forEach(function (x, n) {
      if (n < proxima) { x.estado = 'hecha'; x.fecha = x.fechas[x.fechas.length - 1] || ''; x.falta = x.teo - x.dados; }
      else { x.estado = n === proxima ? (x.dados || x.proc ? 'encurso' : 'proxima') : 'pendiente'; x.fecha = futuras[n - proxima] || ''; }
    });
    return { info: info, proxima: proxima };
  }

  /* ---------- 📖 A la vista hoy: tarjeta fija (abajo a la izquierda) con los deberes del libro marcados para hoy ---------- */
  function deHoyAVista(D) {
    var d = D && D.dias && D.dias[HOY], m = (d && d.mandado) || {};
    return Object.keys(m).filter(function (k) { return m[k].fijo; }).map(function (k) { return { k: k, it: m[k] }; });
  }
  /** quitar(k): solo en /profe (✕ para dejar de mostrarlo) */
  function pintarVista(D, quitar) {
    var l = deHoyAVista(D), el = $('.rg-vista');
    if (!l.length) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('aside'); el.className = 'rg-vista';
      document.body.appendChild(el);
      el.addEventListener('click', function (ev) {
        var x = ev.target.closest('[data-desfijar]');
        if (x && el._quitar) { ev.stopPropagation(); el._quitar(x.getAttribute('data-desfijar')); return; }
        if (ev.target.closest('.rg-vista-cab')) { el.classList.toggle('min'); try { sessionStorage.setItem('rg_vista_min', el.classList.contains('min') ? HOY : ''); } catch (e) {} }
      });
      try { if (sessionStorage.getItem('rg_vista_min') === HOY) el.classList.add('min'); } catch (e) {}
    }
    el._quitar = quitar || null;
    el.innerHTML = '<div class="rg-vista-cab" title="Plegar / desplegar">📖 Para hacer ya <span class="rg-vista-n">' + l.length + '</span></div><ul>' + l.map(function (x) {
      return '<li>' + esc(x.it.texto) + (x.it.entrega ? ' <small>· para el ' + esc(corta(x.it.entrega)) + '</small>' : '') +
        (quitar ? ' <button type="button" class="rg-x" data-desfijar="' + esc(x.k) + '" title="Dejar de mostrarlo">✕</button>' : '') + '</li>';
    }).join('') + '</ul>';
  }

  /** Lista de actividades de un día, con ✕ para quitarlas */
  function liAct(o) {
    return Object.keys(o || {}).map(function (k) {
      var a = o[k];
      return '<li>' + esc(a.icono) + ' ' + esc(a.texto) + (a.detalle ? ' <small>· ' + esc(a.detalle) + '</small>' : '') + (a.privada ? ' 🔒' : '') +
        ' <button type="button" class="rg-x" data-quitar="' + esc(k) + '" data-tipo="hecho" title="Quitar">✕</button></li>';
    }).join('');
  }
  // 🔓 «Modo profe» en las páginas del grupo, solo en dispositivos donde se ha usado /profe con candado (la pizarra de clase)
  if ((R.modo === 'tema' || R.modo === 'grupo') && leeLS('mj_profe') === '1' && !/\.github\.io$/.test(location.hostname)) {
    var tm = R.modo === 'tema' ? (location.pathname.match(/\/([a-z0-9-]+?)(?:\.html)?\/?$/i) || [])[1] : '';
    var bp = document.createElement('a');
    bp.className = 'mj-profe'; bp.textContent = '🔓'; bp.title = 'Modo profe (pide el PIN)'; bp.setAttribute('aria-label', 'Modo profe');
    bp.href = '/profe/apuntes/' + (tm ? encodeURIComponent(tm) : '');
    bp.addEventListener('click', function () { guardaLS('rg_g', R.g); if (tm) guardaLS('rg_g_' + tm, R.g); });
    document.body.appendChild(bp);
  }
  if (R.modo === 'profe') profe();
  else if (R.modo === 'tema') tema();
  else if (R.modo === 'grupo') grupo();
  else if (R.modo === 'resumen') resumen();
  else if (R.modo === 'plan') plan();

  /* =====================================================================
   * /profe/apuntes/<tema>: marcar sobre los apuntes
   * ===================================================================== */
  function profe() {
    var cab = $('.cabecera-tema'); if (!cab) return;
    var grupos = R.grupos || [], indice = R.indice || {};
    var g = leeLS('rg_g') || leeLS('rg_g_' + R.tema) || ((grupos.filter(function (x) { return x.tiene; })[0] || grupos[0] || {}).id || '');
    if (!grupos.some(function (x) { return x.id === g; })) g = (grupos.filter(function (x) { return x.tiene; })[0] || grupos[0] || {}).id || '';
    // 🕐 el grupo que tiene clase ahora según el horario (grupos.yaml: «horario: [L2, X4…]» y los timbres de calendario.yaml),
    // salvo que en esta misma clase hayas elegido otro a mano
    var HORA = window.MJ_HORA, gAhora = HORA && HORA.grupoAhora();
    if (gAhora && grupos.some(function (x) { return x.id === gAhora; }) && leeLS('rg_g_manual') !== HORA.clave()) { g = gAhora; guardaLS('rg_g', g); }
    // 🏫 desde /profe/clase/<grupo>: ?g=<grupo> elige ese grupo (cuenta como elegido a mano en esta clase)
    var gUrl = new URLSearchParams(location.search).get('g');
    if (gUrl && grupos.some(function (x) { return x.id === gUrl; })) { g = gUrl; guardaLS('rg_g', g); guardaLS('rg_g_' + R.tema, g); if (HORA) guardaLS('rg_g_manual', HORA.clave()); }
    var fecha = HOY, D = null, activo = leeLS('rg_on') === '1', cola = Promise.resolve();
    var raiz = document.documentElement;

    var barra = document.createElement('div');
    barra.className = 'rg-barra';
    barra.innerHTML =
      '<button type="button" class="rg-on" title="Marcar lo que se da y lo que se manda en un grupo">📒 Registro</button>' +
      '<button type="button" class="rg-min" title="Plegar (los botones siguen en los apuntes)" aria-label="Plegar">▾</button>' +
      '<span class="rg-ctl">' +
      (grupos.length ? '<select class="rg-g" aria-label="Grupo">' + grupos.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === g ? ' selected' : '') + '>' + esc(x.nombre) + (x.tiene ? '' : ' (sin este tema)') + '</option>'; }).join('') + '</select>' : '') +
      '<input type="date" class="rg-f" aria-label="Día" value="' + HOY + '">' +
      '<button type="button" class="rg-dia">Hoy: —</button>' +
      '<button type="button" class="rg-uc" title="Resumen de la última clase de este grupo">🕘 Última clase</button>' +
      '<button type="button" class="rg-esc" title="Poner una pizarra en un sitio de los apuntes: sale un ＋✍️ en cada apartado y ejercicio">✍️ Pizarra aquí</button>' +
      '<button type="button" class="rg-libro" title="Mandar ejercicios del libro">📖 Libro</button>' +
      '<button type="button" class="rg-act" title="Apuntar otra actividad: repaso, EEAA, un juego…">🎯 Actividad</button>' +
      '<a class="rg-informe" title="Lo mandado, lo dado y tus notas de este tema, para guardar (CSV o PDF)">📄 Informe</a>' +
      '<a class="rg-informe" href="/profe/plan/' + esc(R.tema) + '" title="Planificar las sesiones de este tema">🗓️ Plan</a>' +
      '<button type="button" class="rg-bloq" title="Bloquear: la pizarra pasa a los apuntes del grupo y para volver hace falta el PIN">🔒 Bloquear</button>' +
      '<span class="rg-estado" role="status"></span></span>';
    // 📒 botón flotante discreto en la esquina: abre el panel ahí mismo, sin volver arriba ni quitar sitio a los apuntes
    var flota = document.createElement('div');
    flota.className = 'rg-flota';
    flota.innerHTML = '<button type="button" class="rg-fab" title="Registro de clase" aria-label="Registro de clase">📒</button>';
    barra.hidden = true;
    flota.insertBefore(barra, flota.firstChild);
    document.body.appendChild(flota);
    var panel = document.createElement('div');
    panel.className = 'rg-panel'; panel.hidden = true;
    // los paneles van dentro de la barra, que se queda fija arriba al bajar por el tema (así se abren donde estás)
    barra.appendChild(panel);
    var libro = document.createElement('div');
    libro.className = 'rg-panel rg-lib'; libro.hidden = true;
    barra.appendChild(libro);
    var act = document.createElement('div');
    act.className = 'rg-panel rg-actp'; act.hidden = true;
    barra.appendChild(act);
    var abrir = function (si) {
      barra.hidden = !si; flota.classList.toggle('abierta', si);
      if (!si) { panel.hidden = true; libro.hidden = true; act.hidden = true; }
    };
    flota.querySelector('.rg-fab').addEventListener('click', function () {
      if (!activo) { activo = true; guardaLS('rg_on', '1'); if (!D) cargar(); pintar(); abrir(true); }
      else abrir(barra.hidden);
    });
    var estado = $('.rg-estado', barra);
    var aviso = function (t, mal) { estado.textContent = t || ''; estado.classList.toggle('mal', !!mal); };

    if (!grupos.length) { $('.rg-ctl', barra).innerHTML = '<span class="rg-estado mal">No hay grupos en APUNTES/grupos.yaml.</span>'; }
    var horario = function () { return ((grupos.filter(function (x) { return x.id === g; })[0]) || {}).horario || []; };

    // botones sobre los apuntes (se crean una vez; se ven solo con «📒 Registro» activado)
    marcables().forEach(function (el) {
      var k = claveDe(el); if (!k) return;
      el.setAttribute('data-rg', k);
      var cont = document.createElement('span');
      cont.className = 'rg-marcas';
      cont.innerHTML = (esEjercicio(el)
        ? '<button type="button" class="rg-b rg-mandar" title="Mandar este ejercicio ese día">📝 Mandar</button><label class="rg-entrega" hidden>para <input type="date"></label>' +
          '<button type="button" class="rg-b rg-corr" hidden title="Marcar como corregido ese día">✔ Corregir</button>' +
          '<button type="button" class="rg-b rg-nocorr" hidden title="No se va a corregir: deja de salir como pendiente">✕ No se corrige</button>'
        : '<button type="button" class="rg-b rg-dar" title="Marcar como dado ese día">✓ Dado</button><button type="button" class="rg-b rg-proc" title="En proceso: empezado ese día, sin terminar">◐</button>') + '<span class="rg-hist"></span>';
      if (esEjercicio(el)) { var h = $('header', el); (h || el).appendChild(cont); }
      else el.appendChild(cont);
    });

    function itemDe(k, el) {
      var it = indice[k];
      if (it) return it;
      var t = (el.querySelector('.etiqueta') || el).textContent.replace(/[#✓📌📝].*$/, '').trim();
      return { tema: R.tema, id: el.id || '', texto: t.slice(0, 200), titulo: R.titulo || '' };
    }
    function pintar() {
      raiz.classList.toggle('rg-activo', activo);
      $('.rg-on', barra).classList.toggle('on', activo);
      $('.rg-on', barra).textContent = activo ? '📒 Registro: sí' : '📒 Registro: no';
      flota.classList.toggle('on', activo);
      $('.rg-ctl', barra).hidden = !activo;
      var inf = $('.rg-informe', barra); if (inf && !/plan/.test(inf.getAttribute('href') || '')) inf.href = '/profe/registro/?g=' + encodeURIComponent(g) + '&tema=' + encodeURIComponent(R.tema);
      if (!activo) { panel.hidden = true; libro.hidden = true; act.hidden = true; }
      var dia = (D && D.dias && D.dias[fecha]) || { dado: {}, mandado: {} }, pk = porClave(D);
      $$('[data-rg]').forEach(function (el) {
        var k = el.getAttribute('data-rg'), p = pk[k] || { dado: [], proceso: [], mandado: [] };
        var b = $('.rg-b', el), ent = $('.rg-entrega', el), hist = $('.rg-hist', el);
        if (!b) return;
        if (b.classList.contains('rg-dar')) {
          var dd = dia.dado[k], enProc = !!dd && dd.estado === 'proceso', dado = !!dd && !enProc, bp = $('.rg-proc', el);
          b.classList.toggle('on', dado); b.textContent = dado ? '✓ Dado' : '✓ Dar';
          bp.classList.toggle('on', enProc); bp.textContent = enProc ? '◐ En proceso' : '◐';
          var otros = p.dado.filter(function (f) { return f !== fecha; }), otrosP = p.proceso.filter(function (f) { return f !== fecha; });
          hist.textContent = (otrosP.length ? '◐ ' + listaFechas(otrosP) + ' ' : '') + (otros.length ? '✓ ' + listaFechas(otros) : '');
        } else {
          var m = dia.mandado[k];
          b.classList.toggle('on', !!m); b.textContent = m ? '📝 Mandado' : '📝 Mandar';
          ent.hidden = !m; if (m) $('input', ent).value = m.entrega || '';
          var om = p.mandado.filter(function (x) { return x.fecha !== fecha; });
          hist.textContent = om.length ? '📝 ' + listaFechas(om.map(function (x) { return x.fecha; })) : '';
          // ✔ Corregir: lo último que se mandó de este ejercicio (este día u otro)
          var ul = p.mandado[p.mandado.length - 1], bc = $('.rg-corr', el);
          bc.hidden = !ul;
          if (ul) {
            var dc = diaCorr(ul);
            bc.classList.toggle('on', !!dc);
            bc.textContent = dc ? '✔ Corregido' + (dc !== fecha ? ' ' + diaMes(dc) : '') : '✔ Corregir';
            bc.setAttribute('data-dia', ul.fecha);
          }
          var bn = $('.rg-nocorr', el);
          bn.hidden = !ul || !!diaCorr(ul) || (!noCorr(ul) && ul.fecha >= fecha);     // solo en lo mandado otros días
          if (ul) { bn.classList.toggle('on', noCorr(ul)); bn.setAttribute('data-dia', ul.fecha); }
        }
      });
      var nd = Object.keys(dia.dado || {}).length, nm = Object.keys(dia.mandado || {}).length;
      var np = mandados(D).filter(function (x) { return x.fecha < fecha && !x.it.corregido; }).length;
      $('.rg-dia', barra).textContent = (fecha === HOY ? 'Hoy' : corta(fecha)) + ': ' + nd + ' dado' + (nd === 1 ? '' : 's') + ' · ' + nm + ' mandado' + (nm === 1 ? '' : 's') + (np ? ' · ✔ ' + np + ' por corregir' : '');
      if (!panel.hidden) pintarPanel();
      pintarMarcas();
      pintarVista(D, function (k) { fijar(k, false); });
    }
    /** 📖 a la vista hoy (o no) un deber del libro mandado HOY */
    function fijar(k, si) {
      var d = D && D.dias && D.dias[HOY]; if (!d || !d.mandado[k]) return;
      local(function (dd) { if (si) dd.mandado[k].fijo = true; else delete dd.mandado[k].fijo; }, HOY);
      cambiar({ fecha: HOY, op: 'fijar', clave: k, fijo: !!si });
    }
    function pintarPanel() {
      var dia = (D && D.dias && D.dias[fecha]) || { dado: {}, mandado: {}, nota: '' };
      var li = function (o, tipo) {
        return Object.keys(o).map(function (k) {
          var it = o[k];
          return '<li>' + (it.estado === 'proceso' ? '◐ ' : '') + esc(it.texto) + (it.titulo && it.titulo !== R.titulo ? ' <small>· ' + esc(it.titulo) + '</small>' : '') +
            (tipo === 'mandado' ? ' <small>' + (it.entrega ? '→ para el ' + esc(corta(it.entrega)) : '(sin fecha)') + '</small>' : '') +
            (tipo === 'mandado' && k.indexOf('libro:') === 0 && fecha === HOY ? ' <button type="button" class="rg-x" data-fijar="' + esc(k) + '" title="' + (it.fijo ? 'A la vista: quitar' : 'Dejar a la vista hoy') + '">' + (it.fijo ? '👁' : '◌') + '</button>' : '') +
            ' <button type="button" class="rg-x" data-quitar="' + esc(k) + '" data-tipo="' + tipo + '" title="Quitar">✕</button></li>';
        }).join('');
      };
      var grupoSel = (grupos.filter(function (x) { return x.id === g; })[0] || {});
      // ✔ lo pendiente de corregir (mandado hasta este día) y lo corregido este día
      var pc = mandados(D).filter(function (x) { return x.fecha <= fecha && (!x.it.corregido || x.it.corregido.replace('no:', '') === fecha); })
        .sort(function (a, b) { return (a.it.entrega || a.fecha) < (b.it.entrega || b.fecha) ? -1 : 1; });
      var corr = pc.length ? '<div class="rg-corregir"><h4>✔ Para corregir</h4><ul>' + pc.map(function (x) {
        return '<li><button type="button" class="rg-b rg-corr' + (diaCorr(x.it) ? ' on' : '') + '" data-corregir="' + esc(x.k) + '" data-dia="' + x.fecha + '">' + (diaCorr(x.it) ? '✔ Corregido' : '✔ Corregir') + '</button> ' +
          (noCorr(x.it) || (x.fecha < fecha && !x.it.corregido) ? '<button type="button" class="rg-b rg-nocorr' + (noCorr(x.it) ? ' on' : '') + '" data-corregir="' + esc(x.k) + '" data-dia="' + x.fecha + '" title="No se va a corregir: deja de salir como pendiente">✕ No se corrige</button> ' : '') +
          esc(x.it.texto) + (x.it.titulo && x.it.titulo !== R.titulo ? ' <small>· ' + esc(x.it.titulo) + '</small>' : '') +
          ' <small>(mandado el ' + esc(diaMes(x.fecha)) + (x.it.entrega ? ', para el ' + esc(corta(x.it.entrega)) : '') + ')</small></li>';
      }).join('') + '</ul></div>' : '';
      panel.innerHTML = '<h3>' + esc(grupoSel.nombre || g) + ' · ' + esc(larga(fecha)) + '</h3>' + segunPlan() + corr +
        '<div class="rg-cols"><div><h4>✓ Teoría</h4><ul>' + (li(dia.dado || {}, 'dado') || '<li class="rg-vacio">Nada todavía</li>') + '</ul></div>' +
        '<div><h4>📝 Ejercicios</h4><ul>' + (li(dia.mandado || {}, 'mandado') || '<li class="rg-vacio">Nada todavía</li>') + '</ul></div>' +
        (Object.keys(dia.hecho || {}).length ? '<div><h4>🎯 Actividades</h4><ul>' + liAct(dia.hecho) + '</ul></div>' : '') + '</div>' +
        '<label class="rg-nota">Nota para el alumnado <small>(la ven en «Lo que hemos hecho»)</small><textarea rows="2" data-nota="notaAl" placeholder="Hoy hemos…, traed el compás…">' + esc(dia.notaAl || '') + '</textarea></label>' +
        '<label class="rg-nota">Nota privada <small>(solo tú)</small><textarea rows="2" data-nota="nota" placeholder="No dio tiempo a…, repasar…, incidencias…">' + esc(dia.nota || '') + '</textarea></label>' +
        '<p class="rg-enlaces"><a href="/' + esc(g) + '/' + esc(R.tema) + '" target="_blank" rel="noopener">Ver como el alumnado ↗</a> · <a href="/profe/registro/#' + esc(g) + '">Registro completo</a></p>';
      $$('textarea[data-nota]', panel).forEach(function (ta) {
        var op = ta.getAttribute('data-nota'), tNota = null, guardado = dia[op] || '';
        var guarda = function () { clearTimeout(tNota); if (ta.value !== guardado) { guardado = ta.value; cambiar({ op: op, nota: ta.value }, true); } };
        ta.addEventListener('input', function () { clearTimeout(tNota); tNota = setTimeout(guarda, 900); });
        ta.addEventListener('blur', guarda);
      });
    }

    function cargar() {
      if (!g) return;
      aviso('Cargando…');
      fetch(API + '?g=' + encodeURIComponent(g), { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
        if (d.error) throw new Error(d.mensaje || d.error);
        D = d; aviso(''); pintar(); ultimaSiToca();
      }).catch(function (e) { aviso('⚠️ ' + (e.message || 'Sin conexión') + (/403|JSON/.test(e.message) ? ' (vuelve a entrar en /profe)' : ''), true); });
    }
    // los cambios van en fila (uno detrás de otro) y la pantalla se adelanta sin esperar
    function cambiar(op, sinRepintar) {
      op.fecha = op.fecha || fecha;
      var gg = g;
      aviso('Guardando…');
      cola = cola.then(function () {
        return fetch(API + '?g=' + encodeURIComponent(gg), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op) })
          .then(function (r) { return r.json().catch(function () { return { error: 'HTTP ' + r.status + (r.status === 403 ? ': vuelve a entrar en /profe' : '') }; }); })
          .then(function (d) {
            if (d.error) throw new Error(d.mensaje || d.error);
            // la nota no repinta (se perdería lo que estás escribiendo)
            if (gg === g) { D = d; if (!sinRepintar) pintar(); }
            try { window.dispatchEvent(new Event('mj-grupo')); } catch (e) {}   // la lista «📋 Hoy» se pone al día
            aviso('✔ Guardado'); setTimeout(function () { if (estado.textContent === '✔ Guardado') aviso(''); }, 1500);
          }).catch(function (e) { aviso('⚠️ No se guardó: ' + e.message, true); cargar(); });
      });
    }
    // cambio local inmediato (para que el botón responda al momento)
    function local(fn, dia) {
      D = D || { dias: {} }; D.dias = D.dias || {};
      var f = dia || fecha, d = D.dias[f] = D.dias[f] || { dado: {}, mandado: {}, nota: '' };
      d.dado = d.dado || {}; d.mandado = d.mandado || {};
      fn(d); pintar();
    }

    /* ---------- 🎯 Otras actividades: un toque en la que sea (con detalle opcional) ---------- */
    function abrirAct() {
      var lista = R.actividades || [];
      act.innerHTML = '<h3>🎯 Otra actividad · ' + esc(corta(fecha)) + '</h3>' +
        '<p class="rg-lfila"><input type="text" class="rg-adet" placeholder="Detalle (opcional): tema 2, por parejas…"> <label><input type="checkbox" class="rg-apriv"> 🔒 Solo para mí</label> ' + '<label title="Crear también en Classroom (la app de Classroom lo recoge)">' + CR + ' Classroom <select class="rg-crm"><option value="">no</option><option value="borrador">borrador</option><option value="publicar">publicar</option></select></label>' + '</p>' +
        ((R.recursos || []).length ? '<p class="rg-lfila"><small>📦 Preparado en profeStudio:</small></p><div class="rg-chips">' + R.recursos.map(function (r, i) { return '<button type="button" data-rcs="' + i + '">' + esc(r.icono + ' ' + r.texto) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="rg-chips">' + lista.map(function (a, i) { return '<button type="button" data-a="' + i + '">' + esc(a.icono) + ' ' + esc(a.texto) + '</button>'; }).join('') + '</div>' +
        '<p class="rg-lfila"><input type="text" class="rg-aotra" placeholder="Otra…"> <button type="button" class="rg-aotrab">Añadir</button> <button type="button" class="rg-lcerrar">Cerrar</button></p>' +
        '<p class="rg-lvista"></p>';
      act.hidden = false;
    }
    function apuntaAct(a) {
      if (!D) { aviso('⚠️ Aún no se ha cargado el registro', true); return; }
      var it = { texto: a.texto, icono: a.icono || '🎯', enlace: a.enlace || '', detalle: $('.rg-adet', act).value.trim(), privada: $('.rg-apriv', act).checked, tema: R.tema };
      var k = 'act:' + Date.now().toString(36), crm = $('.rg-crm', act).value;   // 📤 a Classroom como material (con su archivo)
      local(function (d) { d.hecho = d.hecho || {}; d.hecho[k] = it; });
      cambiar({ op: 'actividad', clave: k, item: it, classroom: crm ? { modo: crm, titulo: (a.codigo ? String(a.texto).replace(/^[A-Z]{2}-\w{2}-\d{3}\s*·\s*/, '') : a.texto) + (it.detalle ? ' · ' + it.detalle : ''), descripcion: R.titulo || '', enlace: a.enlace ? location.origin + a.enlace : '', codigo: a.codigo || '' } : undefined });
      $('.rg-lvista', act).textContent = '✔ Apuntado: ' + it.icono + ' ' + it.texto + (it.detalle ? ' · ' + it.detalle : '') + (it.privada ? ' 🔒' : '');
      $('.rg-adet', act).value = ''; $('.rg-aotra', act).value = '';
    }
    act.addEventListener('click', function (ev) {
      var t = ev.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-a')) apuntaAct((R.actividades || [])[+t.getAttribute('data-a')]);
      else if (t.hasAttribute('data-rcs')) apuntaAct((R.recursos || [])[+t.getAttribute('data-rcs')]);
      else if (t.matches('.rg-aotrab')) { var v = $('.rg-aotra', act).value.trim(); if (v) apuntaAct({ texto: v, icono: '🎯' }); }
      else if (t.matches('.rg-lcerrar')) act.hidden = true;
    });
    act.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.matches('.rg-aotra')) $('.rg-aotrab', act).click(); });

    /* ---------- 📖 Mandar del libro: página(s) + números tocando (pizarra o móvil) ---------- */
    // la página de la ficha que se está viendo («(p. 62-64)» junto a su título), o la última que usaste
    function paginaVisible() {
      var pag = '';
      // la del apartado que se está viendo (📖 Libro: p. …) o, si no tiene, la de la ficha
      $$('h2.ficha, .libro-ref[data-pag]').forEach(function (h) { if (h.getBoundingClientRect().top < window.innerHeight * 0.5) { var m = /(\d+)/.exec(h.getAttribute('data-pag') || ($('.pag', h) || {}).textContent || ''); if (m) pag = m[1]; } });
      return pag || leeLS('rg_lpag_' + R.tema) || '';
    }
    function filaPagina(pag) {
      var f = document.createElement('div');
      f.className = 'rg-pag';
      f.innerHTML = '<div class="rg-pcab"><span>Página</span><button type="button" data-d="-1" aria-label="Página anterior">−</button>' +
        '<input type="number" inputmode="numeric" min="1" class="rg-pnum" value="' + esc(pag) + '" aria-label="Página"><button type="button" data-d="1" aria-label="Página siguiente">+</button>' +
        '<button type="button" class="rg-x rg-pquitar" title="Quitar esta página">✕</button></div>' +
        '<div class="rg-nums"></div><input type="text" class="rg-potros" placeholder="Otros: 3a, 7b, problema 2…">';
      ponNumeros(f, 20);
      return f;
    }
    function ponNumeros(f, hasta) {
      var caja = $('.rg-nums', f), hay = $$('[data-n]', caja).length;
      var mas = $('.rg-mas', caja); if (mas) mas.remove();
      for (var i = hay + 1; i <= hasta; i++) caja.insertAdjacentHTML('beforeend', '<button type="button" data-n="' + i + '">' + i + '</button>');
      if (hasta < 80) caja.insertAdjacentHTML('beforeend', '<button type="button" class="rg-mas" data-hasta="' + (hasta + 20) + '">…</button>');
    }
    function leerLibro() {
      var partes = [], pags = [], sinPag = false;
      $$('.rg-pag', libro).forEach(function (f) {
        var p = $('.rg-pnum', f).value.trim();
        var ej = $$('[data-n].on', f).map(function (b) { return b.getAttribute('data-n'); })
          .concat($('.rg-potros', f).value.split(/[,;]+/).map(function (x) { return x.trim(); }).filter(Boolean));
        if (ej.length) { partes.push((p ? 'p. ' + p + ': ' : '') + compacta(ej)); if (p) pags.push(p); else sinPag = true; }
      });
      var sel = $('.rg-lnombre', libro).value, nombre = (sel === '+' ? $('.rg-lotro', libro).value.replace(/\s+/g, ' ').trim() : sel) || 'Libro';
      return { texto: partes.length ? nombre + ' ' + partes.join(' · ') : '', nombre: nombre, pags: pags, sinPag: sinPag && /^libro$/i.test(nombre) };
    }
    function vistaLibro() {
      $('.rg-lotro', libro).hidden = $('.rg-lnombre', libro).value !== '+';
      var l = leerLibro(); $('.rg-lvista', libro).textContent = l.texto ? '📝 ' + l.texto + (l.sinPag ? '   ⚠️ ¿falta la página?' : '') : (hayEnunciados() ? 'Toca los ejercicios en los apuntes (abre «📖 Libro» en su apartado).' : 'Toca los números de los ejercicios.');
      marcaEnunciados();
    }
    /* Con el panel abierto, tocar el enunciado de un ejercicio del libro (📖 bajo cada apartado) lo elige o lo quita, igual que tocar su número */
    function hayEnunciados() { return !!$('a.lib-ej'); }
    function marcaEnunciados() {
      var on = libro.hidden ? {} : elegidos();
      raiz.classList.toggle('rg-eligiendo', !libro.hidden);
      $$('a.lib-ej').forEach(function (a) {
        var x = on[claveLib(a)];
        a.classList.toggle('on', !!x);
        a.setAttribute('data-elegido', x && x !== '*' ? '📝 ' + x : '📝');
      });
    }
    var claveLib = function (a) { return a.getAttribute('data-pag') + '-' + a.getAttribute('data-n'); };
    /** Lo elegido en el panel: { '49-6': '*' (entero), '49-7': 'abc' } */
    function elegidos() {
      var on = {};
      $$('.rg-pag', libro).forEach(function (f) {
        var p = $('.rg-pnum', f).value.trim();
        $('.rg-potros', f).value.split(/[,;]+/).forEach(function (x) { var m = /^\s*(\d+)\s*([a-z]+)\s*$/i.exec(x); if (m) on[p + '-' + m[1]] = juntaLetras(on[p + '-' + m[1]], m[2].toLowerCase()); });
        $$('[data-n].on', f).forEach(function (b) { on[p + '-' + b.getAttribute('data-n')] = '*'; });
      });
      return on;
    }
    var juntaLetras = function (a, b) { return a === '*' || b === '*' ? '*' : (a || '').concat(b).split('').filter(function (x, i, l) { return l.indexOf(x) === i; }).sort().join(''); };
    /** Toca un ejercicio: sin «letras», lo pone entero o lo quita; con «letras» ('abc', o '*' = entero), lo deja así */
    function tocaEnunciado(pag, n, letras) {
      var antes = elegidos()[pag + '-' + n], nuevo = letras || (antes ? '' : '*');
      var filas = $$('.rg-pag', libro), num = function (x) { return +$('.rg-pnum', x).value || 0; };
      var f = filas.filter(function (x) { return num(x) === +pag; })[0];
      if (!f) {
        // la fila que siga vacía se aprovecha; si no, una nueva, en su orden de página
        f = filas.filter(function (x) { return !$('[data-n].on', x) && !$('.rg-potros', x).value.trim(); })[0] || filaPagina(pag);
        $('.rg-pnum', f).value = pag;
        $('.rg-paginas', libro).insertBefore(f, filas.filter(function (x) { return x !== f && num(x) > +pag; })[0] || null);
      }
      if (!$('[data-n="' + n + '"]', f)) ponNumeros(f, Math.ceil(n / 20) * 20);
      $('[data-n="' + n + '"]', f).classList.toggle('on', nuevo === '*');
      var otros = $('.rg-potros', f).value.split(/[,;]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x && !new RegExp('^' + n + '\\s*[a-z]*$', 'i').test(x); });
      if (nuevo && nuevo !== '*') otros.push(n + nuevo);
      $('.rg-potros', f).value = otros.join(', ');
      $('.rg-lnombre', libro).value = 'Libro';     // son del libro, aunque lo último mandado fuera de otra cosa
      vistaLibro();
    }
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('a.lib-ej');
      if (!a) return;
      if (larga1) { larga1 = false; ev.preventDefault(); ev.stopPropagation(); return; }     // era una pulsación larga: ya ha salido su ficha
      if (libro.hidden || barra.hidden || !activo) return;     // con el panel cerrado, se amplía (app.js)
      ev.preventDefault(); ev.stopPropagation();
      tocaEnunciado(a.getAttribute('data-pag'), a.getAttribute('data-n'));
    }, true);
    // se cierre como se cierre el panel, las marcas de los enunciados se quitan
    new MutationObserver(marcaEnunciados).observe(libro, { attributes: true, attributeFilter: ['hidden'] });

    /* ---------- 📌 Pulsación larga (o botón derecho) en un ejercicio del libro: apartados, programarlo, repaso o ampliación ----------
     * Las marcas son del libro, para todos los grupos (functions/profe/api/libro.js); «✓ Mandado» sale del registro del grupo elegido. */
    var larga1 = false, MARCAS = {}, LIB = (function () { var a = $('a.lib-ej'); return a ? a.getAttribute('href').split('/')[3] : ''; })();
    var TIPO = { r: 'Repaso', a: 'Ampliación' }, partes = function (p) { return p && p !== '*' ? ' ' + p : ''; };
    /** Lo mandado del libro al grupo, por ejercicio: { '49-7': { l: 'abc', fecha } } (lee «Libro p. 49: 6, 7abc · p. 55: 28-30») */
    function mandadoLib() {
      var out = {};
      mandados(D).forEach(function (x) {
        if (x.k.indexOf('libro:') !== 0 || !/^libro /i.test(x.it.texto || '')) return;
        x.it.texto.slice(6).split('·').forEach(function (t) {
          var m = /p\.\s*(\d+)\s*:\s*(.+)/.exec(t); if (!m) return;
          m[2].split(',').forEach(function (e) {
            var r = /^\s*(\d+)(?:\s*-\s*(\d+)|\s*([a-z]+))?\s*$/i.exec(e); if (!r) return;
            for (var i = +r[1]; i <= +(r[2] || r[1]) && i < +r[1] + 100; i++) { var k = m[1] + '-' + i, y = out[k]; out[k] = { l: juntaLetras(y && y.l, r[3] ? r[3].toLowerCase() : '*'), fecha: x.fecha }; }
          });
        });
      });
      return out;
    }
    /** ¿Queda algo de lo programado por mandar a este grupo? */
    function pendiente(k, man) {
      var p = (MARCAS[k] || {}).p, y = man[k]; if (!p) return '';
      if (!y) return p;
      if (y.l === '*' || p === '*') return '';
      return p.split('').filter(function (c) { return y.l.indexOf(c) < 0; }).join('');
    }
    function pintarMarcas() {
      if (!LIB) return;
      var man = mandadoLib();
      $$('a.lib-ej').forEach(function (a) {
        var k = claveLib(a), m = MARCAS[k] || {}, y = man[k], c = $('.lib-chips', a), h = '';
        a.classList.toggle('lib-p', !!pendiente(k, man)); a.classList.toggle('lib-r', m.t === 'r'); a.classList.toggle('lib-a', m.t === 'a'); a.classList.toggle('lib-m', !!y && y.l === '*' && !pendiente(k, man));
        if (pendiente(k, man)) h += '<b class="p">📌 Programado' + esc(partes(m.p)) + '</b>';
        if (m.t) h += '<b class="' + m.t + '">' + TIPO[m.t] + '</b>';
        if (y) h += '<b class="m">✓ Mandado' + esc(partes(y.l)) + ' · ' + esc(diaMes(y.fecha)) + '</b>';
        if (c) c.remove();
        if (h) a.insertAdjacentHTML('afterbegin', '<span class="lib-chips">' + h + '</span>');
      });
      $$('details.libro-ref').forEach(function (d) {
        var v = {}, n = 0, s = $('.lib-cuenta', d); $$('a.lib-ej.lib-p', d).forEach(function (a) { if (!v[claveLib(a)]) { v[claveLib(a)] = 1; n++; } });
        if (s) s.remove(); if (n) $('summary', d).insertAdjacentHTML('beforeend', ' <b class="lib-cuenta" title="Programados sin mandar">📌 ' + n + '</b>');
      });
      representativos(function (l, p) { return Object.keys(MARCAS).filter(function (k) { return k.split('-')[0] === p && MARCAS[k].t; }).map(function (k) { return +k.split('-')[1]; }); }, '👀 Al alumnado le sale: ');
      var t = $('.rg-ltraer', libro); if (t) { var q = Object.keys(porMandar()).length; t.hidden = !q; t.textContent = '📌 Poner lo programado (' + q + ')'; }
    }
    /** Lo programado de esta página que falta por mandar al grupo: { '49-7': 'abc' } */
    function porMandar() {
      var man = mandadoLib(), out = {};
      $$('a.lib-ej').forEach(function (a) { var k = claveLib(a), p = pendiente(k, man); if (p) out[k] = p; });
      return out;
    }
    function guardaMarcas(cambios) {
      Object.keys(cambios).forEach(function (k) { MARCAS[k] = cambios[k] || {}; });
      pintarMarcas(); aviso('Guardando…');
      cola = cola.then(function () {
        return fetch('/profe/api/libro?l=' + LIB, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cambios: cambios }) })
          .then(function (r) { return r.json(); }).then(function (d) { if (d.error) throw new Error(d.mensaje || d.error); aviso('✔ Guardado'); })
          .catch(function (e) { aviso('⚠️ No se guardó: ' + e.message, true); alert('No se ha guardado la marca del ejercicio: ' + e.message); cargaMarcas(); });
      });
    }
    function cargaMarcas() {
      return fetch('/profe/api/libro?l=' + LIB, { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) { if (d.marcas) { MARCAS = d.marcas; pintarMarcas(); } }).catch(function () {});
    }
    function fichaEjercicio(a) {
      var pag = a.getAttribute('data-pag'), n = a.getAttribute('data-n'), k = claveLib(a), hasta = a.getAttribute('data-hasta'), m = MARCAS[k] || {};
      var ya = (!libro.hidden && elegidos()[k]) || m.p || '', dl = document.createElement('dialog'), bot = '';
      if (hasta) for (var c = 97; c <= hasta.charCodeAt(0); c++) { var l = String.fromCharCode(c); bot += '<button type="button" data-l="' + l + '"' + (ya !== '*' && ya.indexOf(l) >= 0 ? ' class="on"' : '') + '>' + l + '</button>'; }
      dl.className = 'lib-ficha';
      dl.innerHTML = '<p class="lf-t"><b>p. ' + esc(pag) + ' · ejercicio ' + esc(n) + '</b><button type="button" data-f="x" aria-label="Cerrar">✕</button></p>' +
        (bot ? '<p>¿Qué apartados? <small>Sin elegir ninguno, va entero.</small></p><div class="lf-l">' + bot + '</div>' : '') +
        '<div class="lf-b"><button type="button" class="lf-m" data-f="mandar">📝 Elegir para mandar</button><button type="button" class="lf-p" data-f="p">📌 Programar</button>' +
        (m.p ? '<button type="button" data-f="np">Quitar 📌</button>' : '') + '</div>' +
        '<div class="lf-b"><button type="button" class="lf-r' + (m.t === 'r' ? ' on' : '') + '" data-f="r">Repaso</button><button type="button" class="lf-a' + (m.t === 'a' ? ' on' : '') + '" data-f="a">Ampliación</button></div>';
      document.body.appendChild(dl);
      dl.addEventListener('close', function () { dl.remove(); });
      dl.addEventListener('click', function (ev) {
        if (larga1) { larga1 = false; return; }     // el dedo (o el ratón) que se levanta tras la pulsación larga
        var t = ev.target, f = t.getAttribute('data-f'), let1 = $$('.lf-l .on', dl).map(function (x) { return x.getAttribute('data-l'); }).join('');
        if (t.hasAttribute('data-l')) { t.classList.toggle('on'); return; }
        if (t !== dl && !f) return;
        if (let1.length === $$('.lf-l button', dl).length) let1 = '';
        var c = {}; c[k] = Object.assign({}, MARCAS[k]);
        if (f === 'p') c[k].p = let1 || '*'; else if (f === 'np') delete c[k].p; else if (f === 'r' || f === 'a') c[k].t = c[k].t === f ? '' : f;
        dl.close();
        if (f === 'mandar') {
          if (!activo) $('.rg-fab', flota).click(); else abrir(true);
          act.hidden = true; if (libro.hidden) abrirLibro();
          tocaEnunciado(pag, n, let1 || '*');
        } else if (/^(p|np|r|a)$/.test(f || '')) guardaMarcas(c);
      });
      dl.showModal();
    }
    if (LIB) {
      cargaMarcas();
      var reloj = 0, px = 0, py = 0, para = function () { clearTimeout(reloj); };
      $$('a.lib-ej, a.lib-ej img').forEach(function (x) { x.draggable = false; });
      document.addEventListener('pointerdown', function (ev) {
        larga1 = false; para();
        var a = ev.target.closest && ev.target.closest('a.lib-ej'); if (!a || ev.button) return;
        px = ev.clientX; py = ev.clientY;
        reloj = setTimeout(function () { larga1 = true; if (navigator.vibrate) navigator.vibrate(15); fichaEjercicio(a); }, 500);
      }, true);
      document.addEventListener('pointermove', function (ev) { if (Math.abs(ev.clientX - px) + Math.abs(ev.clientY - py) > 12) para(); }, true);
      ['pointerup', 'pointercancel', 'scroll'].forEach(function (e) { document.addEventListener(e, para, true); });
      document.addEventListener('pointerup', function () { if (larga1) setTimeout(function () { larga1 = false; }, 350); }, true);
      document.addEventListener('contextmenu', function (ev) {
        var a = ev.target.closest && ev.target.closest('a.lib-ej, dialog.lib-ficha'); if (!a) return;
        ev.preventDefault(); para();
        if (a.matches('a') && !$('dialog.lib-ficha')) fichaEjercicio(a);
      });
    }
    /* Nombres para los deberes de este tema («Libro» siempre; luego Ficha 3, Apuntes en Classroom…), guardados con el plan del tema */
    var FUENTES = null;
    function fuentes() {
      if (FUENTES) return Promise.resolve(FUENTES);
      return fetch('/profe/api/plan?tema=' + encodeURIComponent(R.tema), { credentials: 'same-origin' }).then(function (r) { return r.json(); })
        .then(function (d) { FUENTES = (d && d.fuentes) || []; return FUENTES; }).catch(function () { return []; });
    }
    function opcionesFuente(lista, elegida) {
      return ['Libro'].concat(lista).map(function (n) { return '<option' + (n === elegida ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '<option value="+">＋ Otro nombre…</option>';
    }
    function nuevaFuente(n) {
      if (!n || /^libro$/i.test(n) || (FUENTES || []).some(function (x) { return x.toLowerCase() === n.toLowerCase(); })) return;
      FUENTES = (FUENTES || []).concat(n);
      fetch('/profe/api/plan?tema=' + encodeURIComponent(R.tema) + '&accion=fuente', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: n }) })
        .then(function (r) { return r.json(); }).then(function (d) { if (d && d.fuentes) FUENTES = d.fuentes; }).catch(function () {});
    }
    function abrirLibro() {
      panel.hidden = true;
      libro.innerHTML = '<h3>📖 Mandar del libro</h3>' +
        '<p class="rg-lfila rg-lde"><label>De: <select class="rg-lnombre"><option>Libro</option><option value="+">＋ Otro nombre…</option></select></label>' +
        ' <input type="text" class="rg-lotro" placeholder="Ficha 3, Apuntes en Classroom…" hidden></p>' +
        '<div class="rg-paginas"></div>' +
        '<p class="rg-lfila rg-lotrap"><button type="button" class="rg-otra">+ Otra página</button></p>' +
        '<p class="rg-lvista"></p>' + (hayEnunciados() ? '<p class="rg-lfila"><button type="button" class="rg-ltraer" hidden></button></p>' : '') +
        '<p class="rg-lfila"><label title="Una tarjeta fija en la pantalla (y en las páginas del grupo) durante hoy, para que empiecen a hacerlos">' +
        '<input type="checkbox" class="rg-lfijo"' + (leeLS('rg_lfijo') === '0' ? '' : ' checked') + '> 📖 Dejar a la vista hoy</label>' + (hayEnunciados() ? ' <button type="button" class="rg-lnumeros" title="Páginas y números, u otra fuente">🔢 Por números</button>' : '') + '</p>' +
        '<p class="rg-lfila"><label>Para el <input type="date" class="rg-lentrega" value="' + siguienteClase(fecha, horario()) + '"></label> ' +
        '<button type="button" class="rg-lmandar">📝 Mandar</button> ' + (hayEnunciados() ? '<button type="button" class="rg-lprog" title="Guardarlos para mandarlos otro día">📌 Programar</button> ' : '') + '<button type="button" class="rg-lcerrar">Cancelar</button></p>';
      $('.rg-paginas', libro).appendChild(filaPagina(paginaVisible()));
      libro.classList.toggle('rg-compacto', hayEnunciados());     // con los enunciados a la vista, el panel no los tapa
      libro.hidden = false; vistaLibro(); pintarMarcas();
      fuentes().then(function (lista) {
        var ult = leeLS('rg_lnombre_' + R.tema) || 'Libro', s = $('.rg-lnombre', libro);
        if (s && s.value !== '+' && !$('[data-n].on', libro)) { s.innerHTML = opcionesFuente(lista, lista.indexOf(ult) >= 0 ? ult : 'Libro'); vistaLibro(); }
      });
    }
    libro.addEventListener('click', function (ev) {
      var t = ev.target, f = t.closest('.rg-pag');
      if (t.matches('[data-n]')) t.classList.toggle('on');
      else if (t.matches('.rg-mas')) ponNumeros(f, +t.getAttribute('data-hasta'));
      else if (t.matches('[data-d]')) { var i = $('.rg-pnum', f); i.value = Math.max(1, (+i.value || 0) + +t.getAttribute('data-d')); }
      else if (t.matches('.rg-pquitar')) { if ($$('.rg-pag', libro).length > 1) f.remove(); else { $$('[data-n].on', f).forEach(function (b) { b.classList.remove('on'); }); $('.rg-potros', f).value = ''; } }
      else if (t.matches('.rg-otra')) { var ps = $$('.rg-pnum', libro), ult = ps.length ? +ps[ps.length - 1].value : 0; $('.rg-paginas', libro).appendChild(filaPagina(ult ? ult + 1 : '')); }
      else if (t.matches('.rg-ltraer')) { var pm = porMandar(); Object.keys(pm).forEach(function (k) { var q = k.split('-'); tocaEnunciado(q[0], q[1], pm[k]); }); }
      else if (t.matches('.rg-lprog')) {
        var el = elegidos(), cs = {}; Object.keys(el).forEach(function (k) { if (/^\d+-\d+$/.test(k)) cs[k] = Object.assign({}, MARCAS[k], { p: el[k] }); });
        if ($('.rg-lnombre', libro).value !== 'Libro' || !Object.keys(cs).length) { aviso('⚠️ Elige antes ejercicios del libro', true); return; }
        guardaMarcas(cs); libro.hidden = true; return;
      }
      else if (t.matches('.rg-lnumeros')) libro.classList.toggle('rg-compacto');
      else if (t.matches('.rg-lcerrar')) { libro.hidden = true; return; }
      else if (t.matches('.rg-lmandar')) {
        var l = leerLibro(); if (!l.texto) { vistaLibro(); return; }
        if (!D) { aviso('⚠️ Aún no se ha cargado el registro', true); return; }
        guardaLS('rg_lnombre_' + R.tema, l.nombre); nuevaFuente(l.nombre); if (l.pags.length) guardaLS('rg_lpag_' + R.tema, l.pags[l.pags.length - 1]);
        var k = 'libro:' + Date.now().toString(36), it = { tema: R.tema, id: '', texto: l.texto.slice(0, 200), titulo: R.titulo || '' }, ent = $('.rg-lentrega', libro).value;
        var fijo = $('.rg-lfijo', libro).checked && fecha === HOY;
        guardaLS('rg_lfijo', $('.rg-lfijo', libro).checked ? '1' : '0');
        local(function (d) { d.mandado[k] = Object.assign({}, it, { entrega: ent }, fijo ? { fijo: true } : {}); });
        cambiar({ op: 'mandar', clave: k, item: it, entrega: ent, fijo: fijo });
        libro.hidden = true; return;
      } else return;
      vistaLibro();
    });
    libro.addEventListener('input', vistaLibro);
    libro.addEventListener('change', function (ev) { if (ev.target.matches('.rg-lnombre')) { vistaLibro(); if (ev.target.value === '+') $('.rg-lotro', libro).focus(); } });

    /* ---------- 🗓️ Según el plan: la sesión de hoy (o la próxima), y apuntarla de un toque ---------- */
    var PLAN = null, bmapP = {};
    (R.bloques || []).forEach(function (b) { bmapP[b.k] = b; });
    function cargarPlan() {
      if (PLAN || !(R.bloques || []).length) return;
      PLAN = { cargando: true };
      fetch('/profe/api/plan?tema=' + encodeURIComponent(R.tema), { credentials: 'same-origin' }).then(function (r) { return r.json(); })
        .then(function (d) { PLAN = d.error ? null : d; if (!panel.hidden) pintarPanel(); }).catch(function () { PLAN = null; });
    }
    function sesionPrevista() {
      if (!PLAN || PLAN.cargando || !(PLAN.seq || []).length) return null;
      var ses = sesiones(tira(PLAN, R.bloques || [])), pr = progreso(ses, bmapP, D, horario(), R.festivos);
      var n = -1;
      pr.info.forEach(function (x, i) { if (x.fecha === fecha && x.estado !== 'hecha') n = i; });
      if (n < 0) n = pr.proxima;
      return ses[n] ? { n: n, s: ses[n], deb: (PLAN.deb || []) } : null;
    }
    function segunPlan() {
      cargarPlan();
      var sp = sesionPrevista(); if (!sp) return '';
      var pk = porClave(D), dia = (D && D.dias && D.dias[fecha]) || {};
      var li = sp.s.items.map(function (it) {
        var x = it.x;
        var crm = esToken(x) && (x.a || x.r) && (PLAN.cr || {})[idDe(x)] ? ' ' + CR : '';
        if (esToken(x)) return x.c ? '' : '<li>' + esc(x.a ? (x.icono || '🎯') + ' ' + x.texto + (x.detalle ? ' · ' + x.detalle : '') : x.r ? (x.icono || '📦') + ' ' + x.texto : '📖 ' + x.texto) + crm + '</li>';
        var b = bmapP[x]; if (!b) return '';
        var ok = esTeoria(b) ? (pk[x] && pk[x].dado.length) : (sp.deb.indexOf(x) >= 0 && pk[x] && pk[x].mandado.length);
        return '<li class="' + (ok ? 'rg-hecho-ya' : '') + '">' + (esTeoria(b) ? '' : (sp.deb.indexOf(x) >= 0 ? '📝 ' : '✏️ ')) + esc(b.texto) + (ok ? ' ✓' : '') + crm + '</li>';
      }).join('');
      return '<div class="rg-plan"><h4>🗓️ Según el plan: sesión ' + (sp.n + 1) + '</h4><ul>' + li + '</ul>' +
        '<p class="rg-lfila"><button type="button" class="rg-b rg-apuntar">✓ Apuntar lo previsto</button> <small>teoría como dada, 📝 como mandado, actividades. ✏️ = en clase (no se apunta). ' + CR + ' = actividad que va también a Classroom.</small></p></div>';
    }
    function apuntarPrevisto() {
      var sp = sesionPrevista(); if (!sp || !D) return;
      apuntarCon();
    }
    function apuntarCon() {
      var sp = sesionPrevista(); if (!sp || !D) return;
      var crs = PLAN.cr || {}, web = location.origin;
      var pk = porClave(D), ent = siguienteClase(fecha, horario()), ops = [];
      // 📤 lo que va a Classroom (solo actividades y recursos): título, descripción y enlace, o código del archivo de Drive
      var aCR = function (x, o) { var m = esToken(x) && (x.a || x.r) && crs[idDe(x)]; return m ? Object.assign({ modo: m }, o) : undefined; };
      sp.s.items.forEach(function (it) {
        var x = it.x;
        if (esToken(x)) {
          if (x.a) ops.push({ fecha: fecha, op: 'actividad', clave: 'act:p' + x.a, item: { texto: x.texto, icono: x.icono || '🎯', detalle: x.detalle || '', enlace: x.enlace || '', tema: R.tema },
            classroom: aCR(x, { titulo: x.texto + (x.detalle ? ' · ' + x.detalle : ''), descripcion: R.titulo || '', enlace: x.enlace ? web + x.enlace : '' }) });
          else if (x.l) ops.push({ fecha: fecha, op: 'mandar', clave: 'libro:p' + x.l, item: { tema: R.tema, id: '', texto: x.texto, titulo: R.titulo || '' }, entrega: ent });
          else if (x.r) {
            var tit = String(x.texto || '').replace(/^[A-Z]{2}-\w{2}-\d{3}\s*·\s*/, '');
            ops.push({ fecha: fecha, op: 'actividad', clave: 'act:p' + x.r, item: { texto: x.texto, icono: x.icono || '📦', detalle: '', tema: R.tema },
              classroom: aCR(x, { titulo: tit || x.codigo, descripcion: R.titulo || '', codigo: x.codigo }) });
          }
          return;
        }
        var b = bmapP[x], it2 = indice[x] || { tema: R.tema, id: '', texto: b ? b.texto : x, titulo: R.titulo || '' };
        if (!b) return;
        if (esTeoria(b)) { if (!(pk[x] && pk[x].dado.length)) ops.push({ fecha: fecha, op: 'dar', clave: x, item: it2 }); }
        else if (sp.deb.indexOf(x) >= 0) ops.push({ fecha: fecha, op: 'mandar', clave: x, item: it2, entrega: ent });   // los deberes no van a Classroom
      });
      if (!ops.length) { aviso('Ya estaba todo apuntado'); return; }
      cambiar({ op: 'lote', ops: ops });
    }
    panel.addEventListener('click', function (ev) { if (ev.target.closest('.rg-apuntar')) { ev.stopPropagation(); apuntarPrevisto(); } });

    /** ✔ marca/desmarca como corregido (el día elegido arriba) lo mandado el día «dia»; con «no», como ✕ no se corrige */
    function corregir(dia, k, no) {
      var m = D && D.dias && D.dias[dia] && D.dias[dia].mandado[k]; if (!m) return;
      var nuevo = (no ? noCorr(m) : diaCorr(m)) ? '' : (no ? 'no:' : '') + fecha;
      local(function (d) { d.mandado[k].corregido = nuevo; }, dia);
      cambiar({ fecha: dia, op: 'corregir', clave: k, corregido: nuevo });
    }
    barra.addEventListener('click', function (ev) {
      if (ev.target.closest('.rg-on')) { activo = !activo; guardaLS('rg_on', activo ? '1' : '0'); if (activo && !D) cargar(); pintar(); if (!activo) abrir(false); }
      else if (ev.target.closest('.rg-min')) abrir(false);
      else if (ev.target.closest('.rg-uc')) abrirUltima(true);
      else if (ev.target.closest('.rg-esc')) modoPizarra(!document.documentElement.classList.contains('es-insertando'));
      else if (ev.target.closest('.rg-bloq')) { if (window.mjBloquear) cola.then(window.mjBloquear); }   // primero termina de guardar
      else if (ev.target.closest('.rg-dia')) { panel.hidden = !panel.hidden; libro.hidden = true; act.hidden = true; if (!panel.hidden) pintarPanel(); }
      else if (ev.target.closest('.rg-libro')) { act.hidden = true; if (libro.hidden) abrirLibro(); else libro.hidden = true; }
      else if (ev.target.closest('.rg-act')) { panel.hidden = true; libro.hidden = true; if (act.hidden) abrirAct(); else act.hidden = true; }
    });
    barra.addEventListener('change', function (ev) {
      if (ev.target.matches('.rg-g')) { g = ev.target.value; guardaLS('rg_g_' + R.tema, g); guardaLS('rg_g', g); if (HORA) guardaLS('rg_g_manual', HORA.clave()); D = null; pintar(); cargar(); pizarrasDelTema(); try { window.dispatchEvent(new Event('mj-grupo')); } catch (e) {} }
      if (ev.target.matches('.rg-f')) { fecha = ev.target.value || HOY; pintar(); }
    });
    panel.addEventListener('click', function (ev) {
      var fj = ev.target.closest('[data-fijar]');
      if (fj) { ev.stopPropagation(); var kf = fj.getAttribute('data-fijar'), itf = D.dias[HOY].mandado[kf]; fijar(kf, !(itf && itf.fijo)); return; }
      var c = ev.target.closest('[data-corregir]');
      if (c) { ev.stopPropagation(); corregir(c.getAttribute('data-dia'), c.getAttribute('data-corregir'), c.classList.contains('rg-nocorr')); return; }
      var x = ev.target.closest('[data-quitar]'); if (!x) return;
      var k = x.getAttribute('data-quitar'), tipo = x.getAttribute('data-tipo');
      local(function (d) { delete d[tipo][k]; });
      cambiar({ op: 'quitar', clave: k, tipo: tipo });
    });
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest('.rg-b'); if (!b || !D || !b.closest('[data-rg]')) return;
      ev.preventDefault(); ev.stopPropagation();
      var el = b.closest('[data-rg]'), k = el.getAttribute('data-rg'), dia = (D.dias && D.dias[fecha]) || { dado: {}, mandado: {} };
      if (b.matches('.rg-corr, .rg-nocorr')) { corregir(b.getAttribute('data-dia'), k, b.matches('.rg-nocorr')); return; }
      if (b.classList.contains('rg-dar') || b.classList.contains('rg-proc')) {
        // ✓ y ◐ son excluyentes: tocar el que ya está quita la marca; tocar el otro la cambia
        var quiere = b.classList.contains('rg-proc') ? 'proceso' : '', ya = (dia.dado || {})[k];
        if (ya && (ya.estado || '') === quiere) { local(function (d) { delete d.dado[k]; }); cambiar({ op: 'quitar', clave: k, tipo: 'dado' }); }
        else {
          var it = Object.assign({}, itemDe(k, el)); delete it.estado; if (quiere) it.estado = quiere;
          local(function (d) { d.dado[k] = it; }); cambiar({ op: 'dar', clave: k, item: it });
        }
      } else {
        if ((dia.mandado || {})[k]) { local(function (d) { delete d.mandado[k]; }); cambiar({ op: 'quitar', clave: k, tipo: 'mandado' }); }
        else {
          var it2 = itemDe(k, el), ent = siguienteClase(fecha, horario());
          local(function (d) { d.mandado[k] = Object.assign({}, it2, { entrega: ent }); });
          cambiar({ op: 'mandar', clave: k, item: it2, entrega: ent });
        }
      }
    }, true);
    document.addEventListener('change', function (ev) {
      var i = ev.target.closest('.rg-entrega input'); if (!i) return;
      var k = i.closest('[data-rg]').getAttribute('data-rg');
      local(function (d) { if (d.mandado[k]) d.mandado[k].entrega = i.value; });
      cambiar({ op: 'entrega', clave: k, entrega: i.value });
    });
    // que pulsar los botones de un ejercicio dentro de «Practica más» no pliegue/despliegue nada
    document.addEventListener('click', function (ev) { if (ev.target.closest('.rg-entrega')) ev.stopPropagation(); }, true);

    /* ---------- 🕘 Última clase: al entrar con un grupo por primera vez en el día ----------
     * Tarjeta con lo que se dio, lo que se mandó (y lo que toca corregir hoy), las actividades y la nota para el alumnado
     * (la privada, plegada: la pizarra la ve la clase), más el mapa del tema como barra de progreso.
     * «Seguir donde lo dejamos» cierra y lleva a lo siguiente por dar (o a lo que quedó a medias). */
    var UC = null;
    var hayAlgo = function (d) { return d && (Object.keys(d.dado || {}).length || Object.keys(d.mandado || {}).length || Object.keys(d.hecho || {}).length || d.notaAl || d.nota); };
    function ultimoDia() {
      var l = Object.keys((D && D.dias) || {}).filter(function (f) { return f < HOY && hayAlgo(D.dias[f]); }).sort();
      return l[l.length - 1] || '';
    }
    function ultimaSiToca() {
      if (!D || !g || UC || leeLS('rg_uc_' + g) === HOY || !ultimoDia()) return;
      guardaLS('rg_uc_' + g, HOY);
      abrirUltima();
    }
    /** El tema de esta página como fichas → apartados, con su estado (0 nada, 1 en proceso, 2 dado) y dónde seguir */
    function mapaTema() {
      var pk = porClave(D), fichas = [], cur = null;
      var est = function (k) { var p = pk[k]; return !p ? 0 : p.dado.length ? 2 : p.proceso.length ? 1 : 0; };
      (R.bloques || []).forEach(function (b) {
        if (b.tipo === 'ficha') { cur = { k: b.k, texto: String(b.texto || '').replace(/^\d+\.\s*/, ''), aps: [] }; fichas.push(cur); }
        else if (b.tipo === 'apartado' && cur) cur.aps.push({ k: b.k, texto: b.texto });
      });
      var unidades = [], hechas = 0;
      fichas.forEach(function (f) {
        var ef = est(f.k);
        f.aps.forEach(function (a) { a.e = ef === 2 ? 2 : est(a.k); a.ficha = f; });
        var us = f.aps.length ? f.aps : [{ k: f.k, e: ef, texto: f.texto, ficha: f }];
        f.e = us.every(function (u) { return u.e === 2; }) ? 2 : (ef || us.some(function (u) { return u.e; })) ? 1 : 0;
        us.forEach(function (u) { unidades.push(u); hechas += u.e === 2 ? 1 : u.e === 1 ? 0.5 : 0; });
      });
      var ult = -1;
      unidades.forEach(function (u, i) { if (u.e) ult = i; });
      var aqui = ult < 0 ? unidades[0] : unidades[ult].e === 1 ? unidades[ult] : unidades[ult + 1] || null;
      return { fichas: fichas, unidades: unidades, hechas: hechas, ultimo: ult >= 0 ? unidades[ult] : null, aqui: aqui, terminado: ult >= 0 && !aqui };
    }
    function svgMapa(m) {
      var nodos = [], pos = 0;
      m.fichas.forEach(function (f, i) {
        if (i) pos += 1.9;
        nodos.push({ f: f, n: i + 1, x: pos, k: f.k, e: f.e });
        f.aps.forEach(function (a) { pos += 1; nodos.push({ x: pos, k: a.k, e: a.e }); });
      });
      if (!nodos.length) return '';
      var L = 46, RR = 954, Y = 74, s = pos ? (RR - L) / pos : 0;
      nodos.forEach(function (n) { n.x = pos ? L + n.x * s : 500; });
      var xDe = function (u) { var n = u && nodos.filter(function (x) { return x.k === u.k; })[0]; return n ? n.x : null; };
      var fx = nodos.filter(function (n) { return n.f; }).map(function (n) { return n.x; }), minDx = 1000;
      for (var i = 1; i < fx.length; i++) minDx = Math.min(minDx, fx[i] - fx[i - 1]);
      var alterna = minDx < 150, hueco = Math.min(alterna ? 2 * minDx : minDx, 300) - 16;
      var xh = xDe(m.ultimo), xa = xDe(m.aqui), h = '';
      h += '<defs><linearGradient id="ucg" x1="0" x2="1"><stop offset="0" style="stop-color:var(--teoria)"/><stop offset="1" style="stop-color:var(--acento)"/></linearGradient></defs>';
      h += '<line x1="' + L + '" y1="' + Y + '" x2="' + RR + '" y2="' + Y + '" style="stroke:var(--linea)" stroke-width="8" stroke-linecap="round"/>';
      if (xh != null) h += '<line x1="' + L + '" y1="' + Y + '" x2="' + xh.toFixed(1) + '" y2="' + Y + '" stroke="url(#ucg)" stroke-width="8" stroke-linecap="round"/>';
      nodos.forEach(function (n) {
        var x = n.x.toFixed(1);
        if (n.f) {
          var r = 18, st = n.e === 2 ? 'fill:var(--acento);stroke:var(--acento)' : n.e === 1 ? 'fill:var(--acento-suave);stroke:var(--acento)' : 'fill:var(--papel);stroke:var(--linea)';
          h += '<circle cx="' + x + '" cy="' + Y + '" r="' + r + '" style="' + st + '" stroke-width="3"><title>' + esc(n.f.texto) + '</title></circle>';
          h += '<text x="' + x + '" y="' + (Y + 1) + '" text-anchor="middle" dominant-baseline="middle" font-size="16" font-weight="750" style="fill:' + (n.e === 2 ? '#fff' : n.e === 1 ? 'var(--acento)' : 'var(--tinta-suave)') + '">' + n.n + '</text>';
          var max = Math.max(6, Math.floor(hueco / 8.6)), t = n.f.texto.length > max ? n.f.texto.slice(0, max - 1) + '…' : n.f.texto;
          var ancho = t.length * 8.2, ty = Y + 44 + (alterna && n.n % 2 === 0 ? 22 : 0), tx = Math.max(ancho / 2 + 4, Math.min(996 - ancho / 2, n.x));
          h += '<text x="' + tx.toFixed(1) + '" y="' + ty + '" text-anchor="middle" font-size="15" style="fill:' + (n.e ? 'var(--tinta)' : 'var(--tinta-suave)') + '"' + (n.e === 2 ? ' font-weight="600"' : '') + '>' + esc(t) + '</text>';
        } else {
          var sa = n.e === 2 ? 'fill:var(--acento);stroke:var(--acento)' : n.e === 1 ? 'fill:var(--papel);stroke:var(--acento)' : 'fill:var(--papel);stroke:var(--linea)';
          h += '<circle cx="' + x + '" cy="' + Y + '" r="6" style="' + sa + '" stroke-width="3"/>';
        }
      });
      if (xa != null) {
        var xm = xa.toFixed(1);
        h += '<circle cx="' + xm + '" cy="' + Y + '" r="22" fill="none" style="stroke:var(--acento)" stroke-width="3"><animate attributeName="r" values="20;30;20" dur="2.2s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0;.9" dur="2.2s" repeatCount="indefinite"/></circle>';
        h += '<path d="M' + (xa - 7).toFixed(1) + ',' + (Y - 40) + ' L' + (xa + 7).toFixed(1) + ',' + (Y - 40) + ' L' + xm + ',' + (Y - 31) + ' Z" style="fill:var(--acento)"/>';
        h += '<text x="' + Math.max(70, Math.min(930, xa)).toFixed(1) + '" y="' + (Y - 47) + '" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--acento)">seguimos aquí</text>';
      }
      return '<svg viewBox="0 0 1000 ' + (alterna ? 150 : 128) + '" role="img" aria-label="Avance del tema">' + h + '</svg>';
    }
    function cerrarUltima() { if (UC) { UC.remove(); UC = null; document.removeEventListener('keydown', teclaUltima); } }
    function teclaUltima(ev) { if (ev.key === 'Escape') cerrarUltima(); }
    function irA(k) {
      var el = $$('[data-rg]').filter(function (x) { return x.getAttribute('data-rg') === k; })[0];
      if (!el) return;
      var arriba = document.documentElement.classList.contains('mj-barra-arriba') ? 46 : 0;
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80 - arriba, behavior: 'smooth' });
      el.classList.remove('uc-destello'); void el.offsetWidth; el.classList.add('uc-destello');
      setTimeout(function () { el.classList.remove('uc-destello'); }, 2600);
    }
    function abrirUltima(aMano) {
      cerrarUltima();
      var f = ultimoDia(), grupoSel = (grupos.filter(function (x) { return x.id === g; })[0] || {});
      if (!f) { if (aMano) { aviso('No hay clases anteriores apuntadas en ' + (grupoSel.nombre || g)); } return; }
      var d = D.dias[f], m = mapaTema(), hace = Math.round((aFecha(HOY) - aFecha(f)) / 864e5);
      var otro = function (it) { return it.titulo && it.titulo !== R.titulo ? ' <small>· ' + esc(it.titulo) + '</small>' : ''; };
      var teo = Object.keys(d.dado || {}).map(function (k) { var it = d.dado[k]; return '<li>' + esc(it.texto) + (it.estado === 'proceso' ? ' <small>(a medias)</small>' : '') + otro(it) + '</li>'; }).join('');
      var mand = Object.keys(d.mandado || {}).map(function (k) { var it = d.mandado[k]; return '<li>' + esc(it.texto) + otro(it) + (it.entrega ? ' <small>→ para el ' + esc(corta(it.entrega)) + '</small>' : '') + '</li>'; }).join('');
      var hecho = d.hecho || {}, act = Object.keys(hecho).filter(function (k) { return !hecho[k].privada; }).map(function (k) { var a = hecho[k]; return '<li>' + esc(a.icono) + ' ' + esc(a.texto) + (a.detalle ? ' <small>· ' + esc(a.detalle) + '</small>' : '') + '</li>'; }).join('');
      var privAct = Object.keys(hecho).filter(function (k) { return hecho[k].privada; }).map(function (k) { return hecho[k].icono + ' ' + hecho[k].texto; });
      var corr = mandados(D).filter(function (x) { return !x.it.corregido && x.it.entrega && x.it.entrega <= HOY; })
        .map(function (x) { return '<li>' + esc(x.it.texto) + otro(x.it) + ' <small>(del ' + esc(diaMes(x.fecha)) + ')</small></li>'; }).join('');
      // dónde seguir: en este tema, lo siguiente por dar; si la última clase fue en otro tema, allí
      var dadosUlt = Object.keys(d.dado || {}).map(function (k) { return d.dado[k]; });
      var deEste = dadosUlt.some(function (it) { return it.tema === R.tema; }), fuera = !deEste && dadosUlt.filter(function (it) { return it.tema && it.tema !== R.tema; }).pop();
      var seguir = '';
      if (fuera) seguir = '<a class="uc-seguir" href="/profe/apuntes/' + encodeURIComponent(fuera.tema) + (fuera.id ? '#' + encodeURIComponent(fuera.id) : '') + '">Ir a ' + esc(fuera.titulo || fuera.tema) + ' →<small>' + esc(fuera.texto) + '</small></a>';
      else if (m.aqui) seguir = '<button type="button" class="uc-seguir" data-uc-ir="' + esc(m.aqui.k) + '">Seguir donde lo dejamos ↓<small>' + esc(m.aqui.ficha && m.aqui.ficha.aps.length ? m.aqui.ficha.texto + ' · ' + m.aqui.texto : m.aqui.texto) + '</small></button>';
      var pct = m.unidades.length ? Math.round(m.hechas / m.unidades.length * 100) : 0;
      var mapa = m.fichas.length ? '<section class="uc-mapa"><h3>' + esc(R.titulo || '') + ' <span><b class="uc-pct">' + pct + ' %</b> · ' +
        Math.floor(m.hechas) + ' de ' + m.unidades.length + ' apartados' + (m.terminado ? ' · ¡tema terminado!' : '') + '</span></h3>' + svgMapa(m) + '</section>' : '';
      var col = function (t, l, cls) { return l ? '<div class="uc-col' + (cls ? ' ' + cls : '') + '"><h4>' + t + '</h4><ul>' + l + '</ul></div>' : ''; };
      var cols = col('✓ Vimos', teo) + col('📝 Mandamos', mand) + col('✔ Toca corregir hoy', corr, 'uc-corr') + col('🎯 Hicimos', act);
      UC = document.createElement('div');
      UC.className = 'uc-fondo';
      UC.innerHTML = '<div class="uc-tarjeta" role="dialog" aria-label="Resumen de la última clase"><button type="button" class="uc-x" data-uc="x" aria-label="Cerrar">✕</button>' +
        '<p class="uc-sub">Última clase · ' + esc(grupoSel.nombre || g) + '</p><h2>' + esc(larga(f)) + '</h2>' +
        '<p class="uc-hace">' + (hace === 1 ? 'Ayer' : 'Hace ' + hace + ' días') + '</p>' + mapa +
        (cols ? '<div class="uc-cols">' + cols + '</div>' : '') +
        (d.notaAl ? '<p class="uc-notaal">💬 ' + esc(d.notaAl) + '</p>' : '') +
        (d.nota || privAct.length ? '<details class="uc-priv"><summary>🔒 Lo privado (solo tú)</summary>' + (d.nota ? '<p>' + esc(d.nota) + '</p>' : '') + (privAct.length ? '<p>' + esc(privAct.join(' · ')) + '</p>' : '') + '</details>' : '') +
        '<div class="uc-pie"><button type="button" data-uc="x">Cerrar</button>' + seguir + '</div></div>';
      UC.addEventListener('click', function (ev) {
        if (ev.target === UC || ev.target.closest('[data-uc="x"]')) { cerrarUltima(); return; }
        var ir = ev.target.closest('[data-uc-ir]');
        if (ir) { var k = ir.getAttribute('data-uc-ir'); cerrarUltima(); irA(k); }
      });
      document.addEventListener('keydown', teclaUltima);
      document.body.appendChild(UC);
      // 🔔 los recordatorios del profe que tocan hoy (utilidades.js → 📋 Recordatorios)
      if (window.MJ_RECORDATORIOS) window.MJ_RECORDATORIOS().then(function (l) {
        var hoyL = (l || []).filter(function (x) { return (x.g === '*' || x.g === g) && x.fecha <= HOY && !x.hecho; }), cols = UC && $('.uc-cols', UC);
        if (!hoyL.length || !UC) return;
        var div = document.createElement('div'); div.className = 'uc-col uc-rec';
        div.innerHTML = '<h4>🔔 Recordatorios (solo tú)</h4><ul>' + hoyL.map(function (x) { return '<li>' + esc(x.texto) + (x.fecha < HOY ? ' <small>(desde el ' + esc(diaMes(x.fecha)) + ')</small>' : '') + '</li>'; }).join('') + '</ul>';
        if (cols) cols.insertBefore(div, cols.firstChild); else { var m = $('.uc-mapa', UC) || $('h2', UC); m.parentNode.insertBefore(div, m.nextSibling); }
      });
      // ✍️ si ese día se escribió en la pizarra, enlace para abrirla (y seguir escribiendo en ella)
      fetch('/profe/api/escritura?g=' + encodeURIComponent(g), { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        var e = d && (d.pizarras || []).filter(function (x) { return x.f === f; })[0], pie = UC && $('.uc-pie', UC);
        if (!e || !pie) return;
        var a = document.createElement('a'); a.href = '/profe/pizarra/?g=' + encodeURIComponent(g) + '&f=' + f;
        a.textContent = '✍️ Pizarra de ese día' + (e.n > 1 ? ' (' + e.n + ' pág.)' : '');
        pie.insertBefore(a, pie.firstChild);
      }).catch(function () {});
      var bs = $('.uc-seguir', UC); if (bs) bs.focus({ preventScroll: true });
    }

    /* ---------- ✍️ pizarras dentro de los apuntes (escritura.js): las del grupo elegido y las «de los apuntes» ---------- */
    var nombreDe = function (id) { return (grupos.filter(function (x) { return x.id === id; })[0] || {}).nombre || id; };
    function pizarrasDelTema() { if (window.MJ_ESCRITURA) window.MJ_ESCRITURA.inline({ g: g, tema: String(R.tema).toLowerCase(), profe: true }); }
    function modoPizarra(on) {
      if (!window.MJ_ESCRITURA) return;
      var b = $('.rg-esc', barra);
      window.MJ_ESCRITURA.insertar(on, { g: g, nombre: nombreDe(g), tema: String(R.tema).toLowerCase(), alSalir: function () { if (b) { b.classList.remove('on'); b.textContent = '✍️ Pizarra aquí'; } } });
      if (b) { b.classList.toggle('on', on); b.textContent = on ? '✕ Dejar de poner pizarras' : '✍️ Pizarra aquí'; }
      if (on) aviso('Toca ＋✍️ donde quieras la pizarra');
    }
    pizarrasDelTema();
    // 📋 si se tacha un deber en la lista «Hoy» (utilidades.js), el registro de esta página se pone al día
    window.addEventListener('mj-registro', function (ev) { if (ev.detail && ev.detail.g === g && ev.detail.D) { D = ev.detail.D; pintar(); } });

    pintar();
    cargar();   // también con el registro apagado: así sale la tarjeta «📖 Para hacer ya»
  }

  /* =====================================================================
   * /<grupo>/<tema>: lo visto y lo mandado, sobre los apuntes del alumnado
   * ===================================================================== */
  function tema() {
    fetch(lectura(R.g)).then(function (r) { return r.ok ? r.json() : null; }).then(function (D) {
      if (!D || !D.dias) return;
      pintarVista(D);
      representativos(function (l, p) { return ((D.auto || {})[l] || {})[p]; }, '');
      var pk = porClave(D);
      marcables().forEach(function (el) {
        var p = pk[claveDe(el)]; if (!p) return;
        var s = document.createElement('span');
        if (!esEjercicio(el) && (p.dado.length || p.proceso.length)) {
          var fin = p.dado.length > 0;
          s.className = 'rg-sello ' + (fin ? 'rg-visto' : 'rg-proceso');
          s.textContent = fin ? '✓ Visto el ' + listaFechas(p.proceso.concat(p.dado).sort()) : '◐ Empezado el ' + listaFechas(p.proceso);
          el.appendChild(s);
          var a = el.id && $('.indice a[href="#' + el.id + '"]'); if (a) a.classList.add(fin ? 'rg-ok' : 'rg-medio');
        } else if (esEjercicio(el) && p.mandado.length) {
          var m = p.mandado[p.mandado.length - 1], corrDia = diaCorr(m), pendiente = !corrDia && m.entrega && m.entrega >= HOY;
          s.className = 'rg-sello rg-mandado' + (pendiente ? ' rg-pendiente' : '') + (corrDia ? ' rg-corregido' : '');
          s.textContent = corrDia ? '✔ Corregido el ' + diaMes(corrDia) : m.entrega ? '📝 Para el ' + corta(m.entrega) : '📝 Mandado el ' + diaMes(m.fecha);
          ($('header', el) || el).appendChild(s);
          el.classList.add('rg-tiene');
        } else return;
      });
      // 📖 deberes del libro de este tema (aún sin corregir), debajo del título
      var tema = (location.pathname.split('/').pop() || '').replace(/\.html$/, ''), cab = $('.cabecera-tema');
      var lib = mandados(D).filter(function (x) { return x.k.indexOf('libro:') === 0 && x.it.tema === tema && !diaCorr(x.it) && (!x.it.entrega || x.it.entrega >= HOY); });
      if (lib.length && cab) cab.insertAdjacentHTML('afterend', '<div class="rg-libro-al"><b>📖 Deberes del libro</b><ul>' + lib.map(function (x) {
        return '<li>' + esc(x.it.texto) + (x.it.entrega ? ' <small>· para el ' + esc(corta(x.it.entrega)) + '</small>' : '') + '</li>';
      }).join('') + '</ul></div>');
      // «Practica más» plegado con deberes dentro: que se note desde fuera
      $$('details.practica').forEach(function (det) {
        var n = $$('.rg-pendiente', det).length; if (!n) return;
        var s = document.createElement('span'); s.className = 'rg-sello rg-mandado rg-pendiente'; s.textContent = '📝 ' + n + ' para hacer';
        $('summary', det).appendChild(s);
      });
    }).catch(function () {});
  }

  /* =====================================================================
   * /<grupo>/: «📝 Deberes» y «🗓️ Lo que hemos hecho»
   * ===================================================================== */
  function grupo() {
    var caja = $('.registro-grupo'); if (!caja) return;
    var base = '/' + R.g + '/';
    Promise.all([
      fetch(lectura(R.g)).then(function (r) { return r.ok ? r.json() : null; }),
      fetch(base + 'indice-registro.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }),
      fetch(/\.github\.io$/.test(location.hostname) ? '/_vivo/escritura-' + encodeURIComponent(R.g) + '.json?t=' + Date.now() : '/escritura/api?g=' + encodeURIComponent(R.g))
        .then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
    ]).then(function (res) {
      var D = res[0], ind = res[1] || {}, escritas = {};
      ((res[2] || {}).pizarras || []).forEach(function (x) { escritas[x.f] = x.n; });
      if (!D || !D.dias) return;
      pintarVista(D);
      var dias = Object.keys(D.dias).sort().reverse();
      if (!dias.length) return;
      // con el nombre y el enlace de ESTA página del grupo (la numeración del profe puede ser otra)
      var enlace = function (k, it) {
        var x = ind[k];
        return x ? '<a href="' + base + esc(x.tema) + '#' + esc(x.id) + '">' + esc(x.texto) + '</a>' : '<span>' + esc(it.texto) + '</span>';
      };
      var pendientes = {};
      dias.forEach(function (f) { var m = D.dias[f].mandado || {}; Object.keys(m).forEach(function (k) { var e = m[k].entrega; if (e && e >= HOY && !diaCorr(m[k])) (pendientes[e] = pendientes[e] || []).push([k, m[k]]); }); });
      // lo corregido cada día (puede ser un día sin nada más marcado)
      var corregidos = {};
      mandados(D).forEach(function (x) { var c = diaCorr(x.it); if (c) (corregidos[c] = corregidos[c] || []).push([x.k, x.it]); });
      dias = dias.filter(function (f) { var d = D.dias[f] || {}; return Object.keys(d.dado || {}).length || Object.keys(d.mandado || {}).length || Object.keys(d.hecho || {}).length || d.notaAl || escritas[f]; });
      dias = dias.concat(Object.keys(escritas).filter(function (f) { return dias.indexOf(f) < 0; })).sort().reverse();
      dias = dias.concat(Object.keys(corregidos).filter(function (c) { return dias.indexOf(c) < 0; })).sort().reverse();
      var h = '';
      var ents = Object.keys(pendientes).sort();
      if (ents.length) h += '<div class="rg-deberes"><h2>📝 Deberes</h2><ul>' + ents.map(function (e) {
        return '<li><time>' + (e === HOY ? 'Para hoy' : 'Para el ' + esc(corta(e))) + '</time><span>' + pendientes[e].map(function (x) { return enlace(x[0], x[1]); }).join(' · ') + '</span></li>';
      }).join('') + '</ul></div>';
      var unDia = function (f) {
        var d = D.dias[f] || {}, dado = Object.keys(d.dado || {}), man = Object.keys(d.mandado || {}), hecho = d.hecho || {};
        // la teoría, agrupada por tema
        var porTema = {};
        dado.forEach(function (k) { var t = (ind[k] || d.dado[k]).titulo || ''; (porTema[t] = porTema[t] || []).push((d.dado[k].estado === 'proceso' ? '◐ ' : '') + enlace(k, d.dado[k])); });
        var entregas = {};
        man.forEach(function (k) { var e = d.mandado[k].entrega || ''; (entregas[e] = entregas[e] || []).push(enlace(k, d.mandado[k])); });
        return '<li><time>' + esc(larga(f)) + '</time>' +
          (d.notaAl ? '<p class="rg-notaal">💬 ' + esc(d.notaAl).replace(/\n/g, '<br>') + '</p>' : '') +
          Object.keys(hecho).map(function (k) { var a = hecho[k]; return '<p>' + esc(a.icono) + ' ' + (a.enlace ? '<a href="' + esc(a.enlace) + '">' + esc(a.texto) + '</a>' : esc(a.texto)) + (a.detalle ? ' <small>· ' + esc(a.detalle) + '</small>' : '') + '</p>'; }).join('') +
          Object.keys(porTema).map(function (t) { return '<p>✓ ' + (t ? '<b>' + esc(t) + ':</b> ' : '') + porTema[t].join(' · ') + '</p>'; }).join('') +
          Object.keys(entregas).map(function (e) { return '<p>📝 ' + entregas[e].join(' · ') + (e ? ' <small>(para el ' + esc(corta(e)) + ')</small>' : '') + '</p>'; }).join('') +
          (escritas[f] ? '<p>✍️ <a href="' + base + 'pizarra/#' + f + '">Pizarra del día</a>' + (escritas[f] > 1 ? ' <small>(' + escritas[f] + ' páginas)</small>' : '') + '</p>' : '') +
          (corregidos[f] ? '<p>✔ Corregimos: ' + corregidos[f].map(function (x) { return enlace(x[0], x[1]); }).join(' · ') + '</p>' : '') + '</li>';
      };
      // plegado: así los temas quedan a mano; dice cuál fue el último día
      var N = 6;
      h += '<details class="rg-hecho"><summary><h2>🗓️ Lo que hemos hecho</h2><span>Último: ' + esc(larga(dias[0])) + '</span></summary><ul>' + dias.slice(0, N).map(unDia).join('') + '</ul>' +
        (dias.length > N ? '<details><summary>Días anteriores (' + (dias.length - N) + ')</summary><ul>' + dias.slice(N).map(unDia).join('') + '</ul></details>' : '') + '</details>';
      caja.innerHTML = h; caja.hidden = false;
    }).catch(function () {});
  }

  /* =====================================================================
   * /profe/registro: todo lo marcado, para revisar y corregir
   * ===================================================================== */
  function resumen() {
    var raiz = $('#rgResumen'), grupos = R.grupos || [];
    var qs = new URLSearchParams(location.search), temaSel = qs.get('tema') || '';
    var g = qs.get('g') || (location.hash || '').slice(1) || leeLS('rg_resumen_g') || (grupos[0] || {}).id || '';
    if (!grupos.some(function (x) { return x.id === g; })) g = (grupos[0] || {}).id || '';
    var D = null, cola = Promise.resolve();
    raiz.innerHTML = '<header><h1>📒 Registro de clase</h1><p>Lo que has marcado en los apuntes, por días. El alumnado ve la teoría y los ejercicios en la página de su grupo; las notas, no.</p></header>' +
      '<p class="rg-barra-res">' + (grupos.length ? '<select class="rg-g" aria-label="Grupo">' + grupos.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === g ? ' selected' : '') + '>' + esc(x.nombre) + '</option>'; }).join('') + '</select>' : 'No hay grupos en APUNTES/grupos.yaml.') +
      ' <select class="rg-tema" aria-label="Tema"><option value="">Todos los temas</option></select>' +
      ' <button type="button" class="boton rg-csv" title="Para abrir en Excel">⬇️ CSV</button> <button type="button" class="boton rg-pdf" title="Hoja para imprimir o guardar como PDF">🖨️ PDF</button>' +
      ' <a class="rg-ver" target="_blank" rel="noopener">Ver como el alumnado ↗</a> <button type="button" class="boton rg-vers" title="Deshacer cambios o borrados: volver a como estaba">🕘 Versiones</button> <a class="boton" href="' + API + '?accion=exportar" download>⬇️ Copia de seguridad (todos los grupos)</a> <span class="rg-estado" role="status"></span></p>' +
      '<div class="rg-versiones rg-panel" hidden></div><div class="rg-lista"></div>';
    var lista = $('.rg-lista', raiz), estado = $('.rg-estado', raiz);
    var aviso = function (t, mal) { estado.textContent = t || ''; estado.classList.toggle('mal', !!mal); };
    var deTema = function (it) { return !temaSel || it.tema === temaSel; };
    /** El registro en filas (por días), solo del tema elegido: para el CSV y el PDF */
    function filas() {
      var out = [];
      Object.keys((D && D.dias) || {}).sort().forEach(function (f) {
        var d = D.dias[f], fil = [];
        Object.keys(d.dado || {}).forEach(function (k) { var it = d.dado[k]; if (deTema(it)) fil.push([f, it.estado === 'proceso' ? 'Teoría (en proceso)' : 'Teoría', it.texto, it.titulo, '', '']); });
        Object.keys(d.mandado || {}).forEach(function (k) { var it = d.mandado[k]; if (deTema(it)) fil.push([f, 'Mandado', it.texto, it.titulo, it.entrega || '', noCorr(it) ? 'No se corrige' : it.corregido || '']); });
        Object.keys(d.hecho || {}).forEach(function (k) { var a = d.hecho[k]; if (deTema(a)) fil.push([f, a.privada ? 'Actividad (solo yo)' : 'Actividad', a.texto + (a.detalle ? ' · ' + a.detalle : ''), '', '', '']); });
        // las notas van con su día si ese día hubo algo de este tema (o si no hay tema elegido)
        if (fil.length || !temaSel) {
          if (d.notaAl) fil.push([f, 'Nota para el alumnado', d.notaAl, '', '', '']);
          if (d.nota) fil.push([f, 'Nota privada', d.nota, '', '', '']);
        }
        out = out.concat(fil);
      });
      return out;
    }
    var nombreTema = function () { var o = $('.rg-tema', raiz); return temaSel && o ? o.options[o.selectedIndex].text : 'Todos los temas'; };
    var nombreGrupo = function () { return ((grupos.filter(function (x) { return x.id === g; })[0]) || {}).nombre || g; };
    var archivo = function (ext) { return ('registro-' + g + (temaSel ? '-' + temaSel : '') + '-' + HOY + '.' + ext); };
    function csv() {
      var cab = ['Fecha', 'Tipo', 'Contenido', 'Tema', 'Entrega', 'Corregido'];
      var q = function (v) { v = String(v == null ? '' : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var txt = '\ufeff' + [cab].concat(filas()).map(function (r) { return r.map(q).join(';'); }).join('\r\n');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = archivo('csv');
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
    function pdf() {
      var fs = filas(), dias = {}, orden = [];
      fs.forEach(function (r) { if (!dias[r[0]]) { dias[r[0]] = []; orden.push(r[0]); } dias[r[0]].push(r); });
      var n = function (t) { return fs.filter(function (r) { return r[1] === t; }).length; };
      var corr = fs.filter(function (r) { return r[1] === 'Mandado' && /^\d/.test(r[5]); }).length;
      var w = window.open('', '_blank');
      if (!w) { aviso('⚠️ El navegador ha bloqueado la ventana: permite las ventanas emergentes', true); return; }
      w.document.write('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' + esc(archivo('pdf').replace(/\.pdf$/, '')) + '</title><style>' +
        'body{font:11pt/1.4 system-ui,sans-serif;margin:1.5cm;color:#111}h1{font-size:16pt;margin:0}p.sub{color:#555;margin:.2em 0 1em}' +
        'table{width:100%;border-collapse:collapse;margin-top:.5em}td,th{border-bottom:1px solid #ccc;padding:4px 6px;text-align:left;vertical-align:top}' +
        'th{background:#f2f2f2}td.f{white-space:nowrap;font-weight:600}td.t{white-space:nowrap;color:#555}.res{display:flex;gap:1.5em;flex-wrap:wrap;margin:.3em 0}' +
        '@page{size:A4;margin:1.2cm}@media print{body{margin:0}}</style></head><body>' +
        '<h1>📒 Registro · ' + esc(nombreGrupo()) + '</h1><p class="sub">' + esc(nombreTema()) + ' · ' + orden.length + (orden.length === 1 ? ' día' : ' días') + ' · sacado el ' + esc(larga(HOY)) + '</p>' +
        '<div class="res"><span>✓ Teoría: ' + n('Teoría') + '</span><span>◐ En proceso: ' + n('Teoría (en proceso)') + '</span><span>📝 Mandado: ' + n('Mandado') + ' (✔ corregido: ' + corr + ')</span><span>🎯 Actividades: ' + (n('Actividad') + n('Actividad (solo yo)')) + '</span></div>' +
        '<table><thead><tr><th>Día</th><th>Tipo</th><th>Contenido</th><th>Entrega</th><th>Corregido</th></tr></thead><tbody>' +
        orden.map(function (f) {
          return dias[f].map(function (r, i) {
            return '<tr>' + (i ? '<td></td>' : '<td class="f">' + esc(corta(f)) + '</td>') + '<td class="t">' + esc(r[1]) + '</td><td>' + esc(r[2]).replace(/\n/g, '<br>') +
              (r[3] && !temaSel ? ' <small>(' + esc(r[3]) + ')</small>' : '') + '</td><td>' + (r[4] ? esc(corta(r[4])) : '') + '</td><td>' + (/^\d/.test(r[5]) ? esc(corta(r[5])) : esc(r[5])) + '</td></tr>';
          }).join('');
        }).join('') + '</tbody></table><script>setTimeout(function(){print()},300)<\/script></body></html>');
      w.document.close();
    }
    // los temas que aparecen en el registro de este grupo
    function pintarTemas() {
      var t = {};
      Object.keys((D && D.dias) || {}).forEach(function (f) { var d = D.dias[f]; ['dado', 'mandado'].forEach(function (c) { Object.keys(d[c] || {}).forEach(function (k) { var it = d[c][k]; if (it.tema) t[it.tema] = t[it.tema] || it.titulo || it.tema; }); }); });
      if (temaSel && !t[temaSel]) t[temaSel] = temaSel;
      $('.rg-tema', raiz).innerHTML = '<option value="">Todos los temas</option>' + Object.keys(t).sort().map(function (k) { return '<option value="' + esc(k) + '"' + (k === temaSel ? ' selected' : '') + '>' + esc(t[k]) + '</option>'; }).join('');
    }
    function pintar() {
      $('.rg-ver', raiz).href = '/' + g + '/';
      pintarTemas();
      var dias = Object.keys((D && D.dias) || {}).sort().reverse().filter(function (f) {
        if (!temaSel) return true;
        var d = D.dias[f];
        return ['dado', 'mandado', 'hecho'].some(function (c) { return Object.keys(d[c] || {}).some(function (k) { return deTema(d[c][k]); }); });
      });
      if (!dias.length) { lista.innerHTML = '<p class="rg-vacio">Aún no hay nada marcado en este grupo. Ábrelo desde un tema de <a href="/profe/apuntes/">/profe/apuntes</a> con «📒 Registro».</p>'; return; }
      lista.innerHTML = dias.map(function (f) {
        var d = D.dias[f];
        var li = function (o, tipo) {
          return Object.keys(o || {}).filter(function (k) { return deTema(o[k]); }).map(function (k) {
            var it = o[k];
            return '<li>' + (it.estado === 'proceso' ? '◐ ' : '') + (it.tema && it.id ? '<a href="/profe/apuntes/' + esc(it.tema) + '#' + esc(it.id) + '">' + esc(it.texto) + '</a>' : esc(it.texto)) +
              (it.titulo ? ' <small>· ' + esc(it.titulo) + '</small>' : '') +
              (tipo === 'mandado' ? ' <label class="rg-entrega">para <input type="date" data-entrega="' + esc(k) + '" value="' + esc(it.entrega || '') + '"></label>' +
                ' <label class="rg-entrega">✔ corregido <input type="date" data-corregido="' + esc(k) + '" value="' + esc(diaCorr(it)) + '"></label>' +
                (f < HOY && !diaCorr(it) ? ' <button type="button" class="rg-b rg-nocorr' + (noCorr(it) ? ' on' : '') + '" data-nocorr="' + esc(k) + '">✕ No se corrige</button>' : '') : '') +
              ' <button type="button" class="rg-x" data-quitar="' + esc(k) + '" data-tipo="' + tipo + '" title="Quitar">✕</button></li>';
          }).join('');
        };
        var hechoT = {}; Object.keys(d.hecho || {}).forEach(function (k) { if (deTema(d.hecho[k])) hechoT[k] = d.hecho[k]; });
        return '<section class="rg-diares" data-fecha="' + f + '"><h2>' + esc(larga(f)) + '</h2>' +
          '<div class="rg-cols"><div><h4>✓ Teoría</h4><ul>' + (li(d.dado, 'dado') || '<li class="rg-vacio">—</li>') + '</ul></div>' +
          '<div><h4>📝 Ejercicios</h4><ul>' + (li(d.mandado, 'mandado') || '<li class="rg-vacio">—</li>') + '</ul></div>' +
          (Object.keys(hechoT).length ? '<div><h4>🎯 Actividades</h4><ul>' + liAct(hechoT) + '</ul></div>' : '') + '</div>' +
          '<label class="rg-nota">Nota para el alumnado<textarea rows="2" data-nota="notaAl">' + esc(d.notaAl || '') + '</textarea></label>' +
          '<label class="rg-nota">Nota privada<textarea rows="2" data-nota="nota">' + esc(d.nota || '') + '</textarea></label></section>';
      }).join('');
    }
    function cargar() {
      aviso('Cargando…');
      fetch(API + '?g=' + encodeURIComponent(g), { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
        if (d.error) throw new Error(d.mensaje || d.error);
        D = d; aviso(''); pintar();
      }).catch(function (e) { aviso('⚠️ ' + e.message, true); });
    }
    function cambiar(op) {
      aviso('Guardando…');
      cola = cola.then(function () {
        return fetch(API + '?g=' + encodeURIComponent(g), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op) })
          .then(function (r) { return r.json(); }).then(function (d) {
            if (d.error) throw new Error(d.mensaje || d.error);
            D = d; aviso('✔ Guardado');
          }).catch(function (e) { aviso('⚠️ No se guardó: ' + e.message, true); cargar(); });
      });
      return cola;
    }
    raiz.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.matches('.rg-g')) { g = t.value; guardaLS('rg_resumen_g', g); temaSel = ''; history.replaceState(null, '', '?g=' + encodeURIComponent(g)); $('.rg-versiones', raiz).hidden = true; cargar(); }
      else if (t.matches('.rg-tema')) { temaSel = t.value; history.replaceState(null, '', '?g=' + encodeURIComponent(g) + (temaSel ? '&tema=' + encodeURIComponent(temaSel) : '')); pintar(); }
      else if (t.matches('[data-corregido]')) cambiar({ fecha: t.closest('[data-fecha]').getAttribute('data-fecha'), op: 'corregir', clave: t.getAttribute('data-corregido'), corregido: t.value });
      else if (t.matches('[data-entrega]')) cambiar({ fecha: t.closest('[data-fecha]').getAttribute('data-fecha'), op: 'entrega', clave: t.getAttribute('data-entrega'), entrega: t.value });
      else if (t.matches('.rg-nota textarea')) cambiar({ fecha: t.closest('[data-fecha]').getAttribute('data-fecha'), op: t.getAttribute('data-nota') || 'nota', nota: t.value }).then(pintar);
    });
    raiz.addEventListener('click', function (ev) {
      var nc = ev.target.closest('[data-nocorr]');
      if (nc) { cambiar({ fecha: nc.closest('[data-fecha]').getAttribute('data-fecha'), op: 'corregir', clave: nc.getAttribute('data-nocorr'), corregido: nc.classList.contains('on') ? '' : 'no:' + HOY }).then(pintar); return; }
      if (ev.target.closest('.rg-csv')) { if (D) csv(); return; }
      if (ev.target.closest('.rg-pdf')) { if (D) pdf(); return; }
      if (ev.target.closest('.rg-vers')) { versiones($('.rg-versiones', raiz), API + '?g=' + encodeURIComponent(g), function (d) { D = d; pintar(); }, aviso); return; }
      var x = ev.target.closest('[data-quitar]'); if (!x) return;
      if (!confirm('¿Quitar «' + x.parentNode.firstChild.textContent + '» de este día?')) return;
      cambiar({ fecha: x.closest('[data-fecha]').getAttribute('data-fecha'), op: 'quitar', clave: x.getAttribute('data-quitar'), tipo: x.getAttribute('data-tipo') }).then(pintar);
    });
    if (g) cargar();
  }
  /* =====================================================================
   * /profe/plan/<tema>: la tira de bloques, cortada en sesiones
   * ===================================================================== */
  function plan() {
    var raiz = $('#plan'), bloques = R.bloques || [], bmap = {}, grupos = R.grupos || [];
    bloques.forEach(function (b) { bmap[b.k] = b; });
    var g = leeLS('rg_g_' + R.tema) || ((grupos.filter(function (x) { return x.tiene; })[0] || grupos[0] || {}).id || '');
    var P = null, seq = [], deb = {}, cr = {}, D = null, sel = -1, selRec = '', tGuardar = null, guardando = Promise.resolve(), comp = -1;
    var recursos = R.recursos || [], comparar = R.comparar || [];
    var API_P = '/profe/api/plan?tema=' + encodeURIComponent(R.tema);

    raiz.innerHTML = '<header><h1>🗓️ ' + esc(R.titulo) + '</h1><p>' + esc(R.curso) + ' · un plan para todos los grupos del curso; cada uno va a su ritmo.</p></header>' +
      '<p class="pl-barra">Fechas de: <select class="rg-g">' + grupos.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === g ? ' selected' : '') + '>' + esc(x.nombre) + '</option>'; }).join('') + '</select>' +
      ' <a href="/profe/apuntes/' + esc(R.tema) + '">Abrir los apuntes ↗</a>' +
      (comparar.length ? ' · Comparar con: <select class="pl-comp"><option value="-1">—</option>' + comparar.map(function (c, i) { return '<option value="' + i + '">' + esc(c.curso.replace(/^20(\d\d)-/, '$1/') + ' · ' + c.g) + '</option>'; }).join('') + '</select>' : '') +
      ' <button type="button" class="boton pl-vers" title="Deshacer cambios: volver a como estaba el plan">🕘 Versiones</button>' +
      ' <span class="rg-estado" role="status"></span></p><div class="rg-versiones rg-panel" hidden></div><p class="pl-resumen"></p>' +
      '<details class="pl-ayuda"><summary>Cómo se usa</summary><ul>' +
      '<li><b>Toca un hueco</b> (la raya fina entre bloques) para <b>✂ cortar la sesión</b> ahí, o para poner una <b>🎯 actividad</b> o <b>📖 deberes del libro</b>.</li>' +
      '<li><b>Mover</b>: toca un bloque (se marca) y luego el hueco donde lo quieras. En el ordenador también puedes <b>arrastrarlo</b>.</li>' +
      '<li>En un ejercicio marcado, <b>📝 Deberes</b> lo manda para casa en esa sesión (si no, se hace en clase).</li>' +
      '<li><b>📦 Preparado en profeStudio</b>: los UROBORO, 4 en raya, recursos con código… de este tema. Toca uno y luego el hueco de su sesión.</li>' +
      '<li><b>' + CR + ' Classroom</b> (solo en actividades y recursos de profeStudio; los deberes no van): al apuntar la sesión con «✓ Apuntar lo previsto», la app de Classroom lo crea como material en <b>borrador</b> (o lo <b>publica</b>), con su archivo de Drive o su enlace.</li>' +
      '<li>Las fechas salen del horario del grupo, los festivos (APUNTES/calendario.yaml) y su 📒 Registro: si un día no llegas, lo que falta pasa solo a la clase siguiente.</li></ul></details>' +
      '<div class="pl-bandeja"></div><div class="pl-tira"></div><div class="pl-acciones" hidden></div><div class="pl-menu rg-panel" hidden></div>';
    var tiraEl = $('.pl-tira', raiz), acc = $('.pl-acciones', raiz), menu = $('.pl-menu', raiz), estado = $('.rg-estado', raiz);
    var aviso = function (t, mal) { estado.textContent = t || ''; estado.classList.toggle('mal', !!mal); };
    var horario = function () { return ((grupos.filter(function (x) { return x.id === g; })[0]) || {}).horario || []; };

    function textoDe(x) {
      if (esToken(x)) return x.a ? (x.icono || '🎯') + ' ' + x.texto + (x.detalle ? ' · ' + x.detalle : '') : x.l ? '📖 ' + x.texto : x.r ? (x.icono || '📦') + ' ' + x.texto : '';
      var b = bmap[x]; return b ? b.texto : x;
    }
    function pintarBandeja() {
      var puestos = {}; seq.forEach(function (x) { if (esToken(x) && x.r) puestos[x.codigo] = 1; });
      var sin = recursos.filter(function (r) { return !puestos[r.codigo]; });
      $('.pl-bandeja', raiz).innerHTML = recursos.length ? '<b>📦 Preparado en profeStudio</b> <small>' + (sin.length ? sin.length + ' sin colocar: toca uno y luego su hueco' : 'todo colocado') + '</small> ' +
        sin.map(function (r) { return '<button type="button" class="pl-rec' + (selRec === r.codigo ? ' sel' : '') + '" data-rec="' + esc(r.codigo) + '">' + esc(r.icono + ' ' + r.texto) + '</button>'; }).join('') : '';
    }
    // 📚 cómo fue en otro curso: cuándo y en cuántas clases se dieron los bloques de cada sesión
    function enOtroCurso(s) {
      var c = comparar[comp]; if (!c) return '';
      var fs = {}; s.items.forEach(function (it) { var f = !esToken(it.x) && c.bloques[it.x]; if (f) fs[f] = 1; });
      var l = Object.keys(fs).sort(); if (!l.length) return '<span class="pl-comp-s">' + esc(c.curso.replace(/^20(\d\d)-/, '$1/')) + ': —</span>';
      return '<span class="pl-comp-s">' + esc(c.curso.replace(/^20(\d\d)-/, '$1/')) + ': ' + esc(diaMes(l[0])) + (l.length > 1 ? '–' + esc(diaMes(l[l.length - 1])) : '') + ' · ' + l.length + (l.length === 1 ? ' clase' : ' clases') + '</span>';
    }
    function pintar() {
      pintarBandeja();
      var ses = sesiones(seq), pr = D ? progreso(ses, bmap, D, horario(), R.festivos) : null, pk = D ? porClave(D) : {};
      var c = comparar[comp];
      $('.pl-resumen', raiz).innerHTML = '<b>' + ses.length + '</b> sesiones previstas' + (pr && pr.info.length ? ' · fin previsto: ' + esc(corta(pr.info[pr.info.length - 1].fecha || HOY)) : '') +
        (c ? ' · <span class="pl-comp-s">' + esc(c.curso.replace(/^20(\d\d)-/, '$1/') + ' · ' + c.g) + ': ' + c.clases + ' clases (' + esc(diaMes(c.desde)) + ' – ' + esc(diaMes(c.hasta)) + ')' + (c.planSesiones ? ', previstas ' + c.planSesiones : '') + '</span>' : '');
      var hueco = function (pos) { return '<li class="pl-hueco" data-pos="' + pos + '"><span></span></li>'; };
      tiraEl.innerHTML = ses.map(function (s, n) {
        var inf = pr ? pr.info[n] : null;
        var nTeo = 0, nEj = 0, nDeb = 0, nAct = 0;
        s.items.forEach(function (it) { var x = it.x; if (esToken(x)) { if (x.a) nAct++; if (x.l) nDeb++; } else if (esTeoria(bmap[x])) nTeo++; else { nEj++; if (deb[x]) nDeb++; } });
        var cab = '<header><b>Sesión ' + (n + 1) + '</b>' + (inf && inf.fecha ? ' · ' + esc(corta(inf.fecha)) : '') +
          (inf ? ' <span class="pl-est pl-' + inf.estado + '">' + ({ hecha: '✓ hecha', encurso: '◐ en curso', proxima: '▶ próxima', pendiente: '' })[inf.estado] + (inf.estado === 'hecha' && inf.falta > 0 ? ' · falta ' + inf.falta : '') + '</span>' : '') +
          '<small>' + [nTeo ? nTeo + ' teoría' : '', nEj ? nEj + ' ej.' : '', nDeb ? '📝 ' + nDeb : '', nAct ? '🎯 ' + nAct : ''].filter(Boolean).join(' · ') + '</small>' +
          enOtroCurso(s) +
          (n ? '<button type="button" class="rg-x pl-unir" data-corte="' + (s.ini - 1) + '" title="Quitar este corte (unir con la sesión anterior)">⤒ unir</button>' : '') + '</header>';
        var lis = hueco(s.ini) + s.items.map(function (it) {
          var x = it.x, b = esToken(x) ? null : bmap[x], cls = 'pl-b ' + (esToken(x) ? (x.a ? 'pl-act' : 'pl-lib') : 'pl-' + b.tipo);
          var marca = '';
          if (b && esTeoria(b) && pk[x]) marca = pk[x].dado.length ? ' <span class="pl-ok">✓</span>' : pk[x].proceso.length ? ' <span class="pl-medio">◐</span>' : '';
          if (b && !esTeoria(b) && pk[x] && pk[x].mandado.length) marca = ' <span class="pl-ok">📝✓</span>';
          var crm = cr[idDe(x)];
          if (esToken(x) && x.r) cls = 'pl-b pl-recb';
          return '<li class="' + cls + (it.i === sel ? ' sel' : '') + (b && !esTeoria(b) && deb[x] ? ' deb' : '') + '" data-i="' + it.i + '" draggable="true">' +
            (b && !esTeoria(b) && deb[x] ? '📝 ' : '') + esc(textoDe(x)) + marca + (crm ? ' <span class="pl-cr" title="Classroom: ' + crm + '">' + CR + (crm === 'publicar' ? '!' : '') + '</span>' : '') + '</li>' + hueco(it.i + 1);
        }).join('');
        return '<section class="pl-ses' + (inf ? ' pl-s-' + inf.estado : '') + '">' + cab + '<ol>' + lis + '</ol></section>';
      }).join('<div class="pl-corte">✂</div>');
      pintarAcciones();
    }
    function pintarAcciones() {
      if (sel < 0) { acc.hidden = true; return; }
      var x = seq[sel], b = esToken(x) ? null : bmap[x];
      acc.innerHTML = '<span>Toca un hueco para mover <b>' + esc(textoDe(x)) + '</b></span>' +
        (b && !esTeoria(b) ? '<button type="button" data-acc="deb">' + (deb[x] ? '📝 Deberes: sí' : '📝 Deberes: no') + '</button>' : '') +
        (esToken(x) && (x.a || x.r) ? '<button type="button" data-acc="cr" title="Al apuntarlo, crear en Classroom como material (con su archivo)">' + CR + ' Classroom: ' + ({ borrador: 'borrador', publicar: 'publicar' }[cr[idDe(x)]] || 'no') + '</button>' : '') +
        (esToken(x) ? '<button type="button" data-acc="quitar">✕ Quitar</button>' : '') +
        '<button type="button" data-acc="cancelar">Listo</button>';
      acc.hidden = false;
    }
    function mover(de, a) {
      var x = seq.splice(de, 1)[0];
      if (de < a) a--;
      seq.splice(a, 0, x); sel = -1; cambiado();
    }
    function insertar(pos, x) { seq.splice(pos, 0, x); cambiado(); }
    function cambiado() { pintar(); clearTimeout(tGuardar); aviso('…'); tGuardar = setTimeout(guardar, 900); }
    function guardar() {
      var vale = {}; seq.forEach(function (x) { if (esToken(x) && (x.a || x.r)) vale[idDe(x)] = 1; });
      Object.keys(cr).forEach(function (k) { if (!vale[k]) delete cr[k]; });   // 📤 solo actividades y recursos
      var cuerpo = JSON.stringify({ v: P.v, plan: { seq: seq, deb: Object.keys(deb).filter(function (k) { return deb[k]; }), cr: cr } });
      guardando = guardando.then(function () {
        aviso('Guardando…');
        return fetch(API_P, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: cuerpo }).then(function (r) {
          return r.json().then(function (d) {
            if (r.status === 409) { P = d; usar(); aviso('⚠️ Se había cambiado en otro dispositivo: cargado lo último. Repite el cambio.', true); return; }
            if (d.error) throw new Error(d.error);
            P.v = d.v; aviso('✔ Guardado'); setTimeout(function () { if (estado.textContent === '✔ Guardado') aviso(''); }, 1500);
          });
        }).catch(function (e) { aviso('⚠️ No se guardó: ' + e.message, true); });
      });
    }
    function usar() { seq = tira(P, bloques); deb = {}; (P.deb || []).forEach(function (k) { deb[k] = true; }); cr = Object.assign({}, P.cr || {}); sel = -1; selRec = ''; pintar(); }
    function cargarRegistro() {
      D = null;
      if (!g) { pintar(); return; }
      fetch(API + '?g=' + encodeURIComponent(g), { credentials: 'same-origin' }).then(function (r) { return r.json(); })
        .then(function (d) { if (!d.error) D = d; pintar(); }).catch(function () { pintar(); });
    }
    function abrirMenu(pos, hueco) {
      menu.innerHTML = '<p class="rg-lfila"><button type="button" data-m="corte">✂ Fin de sesión aquí</button> <button type="button" data-m="cerrar">Cancelar</button></p>' +
        '<p class="rg-lfila"><input type="text" class="pl-det" placeholder="Detalle (opcional)"></p>' +
        '<div class="rg-chips">' + (R.actividades || []).map(function (a, i) { return '<button type="button" data-act="' + i + '">' + esc(a.icono) + ' ' + esc(a.texto) + '</button>'; }).join('') + '</div>' +
        (recursos.length ? '<div class="rg-chips">' + recursos.map(function (r, i) { return '<button type="button" data-recm="' + i + '">' + esc(r.icono + ' ' + r.texto) + '</button>'; }).join('') + '</div>' : '') +
        '<p class="rg-lfila"><input type="text" class="pl-otra" placeholder="Otra actividad…"> <button type="button" data-m="otra">🎯 Añadir</button></p>' +
        '<p class="rg-lfila"><select class="pl-lfuente">' + ['Libro'].concat(P.fuentes || []).map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '<option value="+">＋ Otro nombre…</option></select>' +
        '<input type="text" class="pl-lotro" placeholder="Ficha 3, Apuntes en Classroom…" hidden>' +
        '<input type="text" class="pl-libro" placeholder="p. 34: 1-3, 5"> <button type="button" data-m="libro">📖 Añadir deberes</button></p>';
      menu.setAttribute('data-pos', pos);
      hueco.parentNode.insertBefore(menu, hueco.nextSibling);
      menu.hidden = false;
    }
    var id = function () { return Date.now().toString(36); };
    menu.addEventListener('change', function (ev) { if (ev.target.matches('.pl-lfuente')) { $('.pl-lotro', menu).hidden = ev.target.value !== '+'; if (ev.target.value === '+') $('.pl-lotro', menu).focus(); } });
    menu.addEventListener('click', function (ev) {
      var t = ev.target.closest('button'); if (!t) return;
      var pos = +menu.getAttribute('data-pos'), det = $('.pl-det', menu).value.trim(), m = t.getAttribute('data-m');
      if (t.hasAttribute('data-act')) { var a = R.actividades[+t.getAttribute('data-act')]; insertar(pos, { a: id(), texto: a.texto, icono: a.icono, detalle: det, enlace: a.enlace || '' }); }
      else if (t.hasAttribute('data-recm')) { var rc = recursos[+t.getAttribute('data-recm')]; insertar(pos, { r: id(), codigo: rc.codigo, texto: rc.texto, icono: rc.icono }); }
      else if (m === 'corte') insertar(pos, { c: 1 });
      else if (m === 'otra') { var v = $('.pl-otra', menu).value.trim(); if (!v) return; insertar(pos, { a: id(), texto: v, icono: '🎯', detalle: det }); }
      else if (m === 'libro') {
        var l = $('.pl-libro', menu).value.trim(), fs = $('.pl-lfuente', menu).value, nom = (fs === '+' ? $('.pl-lotro', menu).value.replace(/\s+/g, ' ').trim() : fs) || 'Libro';
        if (!l) return;
        if (!/^libro$/i.test(nom) && (P.fuentes || []).map(function (x) { return x.toLowerCase(); }).indexOf(nom.toLowerCase()) < 0) {
          P.fuentes = (P.fuentes || []).concat(nom);
          fetch(API_P + '&accion=fuente', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: nom }) }).catch(function () {});
        }
        insertar(pos, { l: id(), texto: nom + ' ' + l });
      }
      menu.hidden = true; raiz.appendChild(menu);
    });
    tiraEl.addEventListener('click', function (ev) {
      var u = ev.target.closest('.pl-unir');
      if (u) { seq.splice(+u.getAttribute('data-corte'), 1); sel = -1; cambiado(); return; }
      var h = ev.target.closest('.pl-hueco');
      if (h) {
        var pos = +h.getAttribute('data-pos');
        if (selRec) { var rc = recursos.filter(function (r) { return r.codigo === selRec; })[0]; selRec = ''; if (rc) insertar(pos, { r: id(), codigo: rc.codigo, texto: rc.texto, icono: rc.icono }); }
        else if (sel >= 0) mover(sel, pos); else abrirMenu(pos, h);
        return;
      }
      var b = ev.target.closest('.pl-b');
      if (b) { var i = +b.getAttribute('data-i'); sel = sel === i ? -1 : i; selRec = ''; menu.hidden = true; pintar(); }
    });
    $('.pl-bandeja', raiz).addEventListener('click', function (ev) {
      var r = ev.target.closest('[data-rec]'); if (!r) return;
      selRec = selRec === r.getAttribute('data-rec') ? '' : r.getAttribute('data-rec'); sel = -1; pintar();
    });
    acc.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-acc]'); if (!t || sel < 0) return;
      var a = t.getAttribute('data-acc'), x = seq[sel];
      if (a === 'deb') { deb[x] = !deb[x]; cambiado(); return; }
      if (a === 'cr') { var k = idDe(x), sig = { '': 'borrador', borrador: 'publicar', publicar: '' }[cr[k] || '']; if (sig) cr[k] = sig; else delete cr[k]; cambiado(); return; }
      if (a === 'quitar') { seq.splice(sel, 1); sel = -1; cambiado(); return; }
      sel = -1; pintar();
    });
    // ratón: arrastrar y soltar en un hueco
    tiraEl.addEventListener('dragstart', function (ev) { var b = ev.target.closest('.pl-b'); if (!b) return; sel = +b.getAttribute('data-i'); ev.dataTransfer.setData('text/plain', String(sel)); ev.dataTransfer.effectAllowed = 'move'; tiraEl.classList.add('arrastrando'); });
    tiraEl.addEventListener('dragend', function () { tiraEl.classList.remove('arrastrando'); });
    tiraEl.addEventListener('dragover', function (ev) { var h = ev.target.closest('.pl-hueco, .pl-b'); if (!h) return; ev.preventDefault(); $$('.pl-hueco.sobre', tiraEl).forEach(function (x) { x.classList.remove('sobre'); }); var hh = h.classList.contains('pl-hueco') ? h : h.nextElementSibling; if (hh) hh.classList.add('sobre'); });
    tiraEl.addEventListener('drop', function (ev) {
      var h = ev.target.closest('.pl-hueco, .pl-b'); if (!h) return; ev.preventDefault(); tiraEl.classList.remove('arrastrando');
      var hh = h.classList.contains('pl-hueco') ? h : h.nextElementSibling; if (!hh) return;
      var de = +ev.dataTransfer.getData('text/plain'); if (!isNaN(de)) mover(de, +hh.getAttribute('data-pos'));
    });
    raiz.addEventListener('click', function (ev) {
      if (!ev.target.closest('.pl-vers')) return;
      if (estado.textContent === '…') { clearTimeout(tGuardar); guardar(); }   // si había un cambio esperando, primero se guarda
      guardando.then(function () { versiones($('.rg-versiones', raiz), API_P, function (d) { P = d; usar(); }, aviso); });
    });
    raiz.addEventListener('change', function (ev) {
      if (ev.target.matches('.rg-g')) { g = ev.target.value; guardaLS('rg_g_' + R.tema, g); cargarRegistro(); }
      if (ev.target.matches('.pl-comp')) { comp = +ev.target.value; pintar(); }
    });

    aviso('Cargando…');
    fetch(API_P, { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      if (d.error) throw new Error(d.mensaje || d.error);
      P = d; aviso(''); usar(); cargarRegistro();
    }).catch(function (e) { aviso('⚠️ ' + e.message, true); });
  }

})();
