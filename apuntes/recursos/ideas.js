/* 💡 Ideas: ocurrencias y cosas por probar, por tema, curso y trimestre (solo /profe).
 *   #ideas        la página entera (/profe/ideas/)
 *   #ideasTema    las de un tema, arriba de su 🗓️ plan (/profe/plan/<tema>)
 * window.IDEAS = {temas, cursos, semilla, tema?} (WEB/ideas.js). Se guardan en /profe/api/ideas.
 * Lo que no se ha podido guardar (sin cobertura) se queda en este dispositivo y se reintenta solo.
 */
(function () {
  'use strict';
  var I = window.IDEAS, raiz = document.getElementById(I && I.tema ? 'ideasTema' : 'ideas');
  if (!I || !raiz) return;
  var API = '/profe/api/ideas', LS = 'mj_ideas_pend';
  var TIPOS = [['', '💭', 'Sin clasificar'], ['arranque', '✨', 'Arranque'], ['sda', '🧩', 'SdA'], ['eeaa', '🧭', 'Estaciones'], ['juego', '🎲', 'Juego'], ['comodin', '🃏', 'Comodín'], ['explicacion', '🧑‍🏫', 'Explicación'], ['recurso', '🔗', 'Recurso']];
  var ESTADOS = [['ocurrencia', 'Ocurrencia'], ['explorar', 'Por explorar'], ['lista', 'Lista para usar'], ['hecha', 'Hecha'], ['descartada', 'Descartada']];
  var TRIM = ['Sin trimestre', '1.er trimestre', '2.º trimestre', '3.er trimestre'];
  var tmap = {}, cmap = {}, D = { v: 0, ideas: {} }, cargado = false, editando = '', enviando = false, esperas = 0, temporiza = null, aviso = '', mal = false;
  I.temas.forEach(function (t) { tmap[t.id] = t; }); I.cursos.forEach(function (c) { cmap[c.id] = c.nombre; });
  var F = { trim: '', curso: '', tipo: '', estado: 'vivas', q: '' };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var llana = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var $ = function (s, e) { return (e || raiz).querySelector(s); };
  var par = function (l, k) { return l.filter(function (x) { return x[0] === k; })[0] || l[0]; };
  var nuevoId = function () { return 'i-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); };

  /* ---------- pendientes de guardar en este dispositivo ---------- */
  var mem = [];
  function pend() { try { var x = JSON.parse(localStorage.getItem(LS) || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return mem; } }
  function ponPend(l) { mem = l; try { if (l.length) localStorage.setItem(LS, JSON.stringify(l)); else localStorage.removeItem(LS); } catch (e) {} }
  function encolar(op) { op.n = nuevoId(); ponPend(pend().filter(function (x) { return x.id !== op.id; }).concat([op])); enviar(); }
  function decir(t, m) { aviso = t; mal = !!m; var e = $('.id-aviso'); if (e) { e.textContent = t; e.classList.toggle('mal', mal); } }
  function luego(ms) { clearTimeout(temporiza); temporiza = setTimeout(enviar, ms); }
  function enviar() {
    if (enviando || !cargado) return;
    var op = pend()[0]; if (!op) return;
    enviando = true; decir('Guardando…');
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: D.v, op: op.op, id: op.id, idea: op.idea }) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        enviando = false;
        if (r.ok && j.ideas) {
          D = j; esperas = 0; ponPend(pend().filter(function (x) { return x.n !== op.n; }));
          if (pend().length) enviar(); else decir('✓ Guardado');
          pintarLista();
        } else if (r.status === 400 || r.status === 413) {      // no se arregla reintentando: se devuelve el texto
          ponPend(pend().filter(function (x) { return x.n !== op.n; }));
          decir('No se ha guardado: ' + (j.error || 'error') + (op.idea ? ' · «' + op.idea.texto.slice(0, 80) + '»' : ''), true); pintarLista();
        } else {
          if (r.status === 409 && ++esperas > 12) { D.v = 0; esperas = 0; }   // más de minuto y medio: ya no es el reparto de Cloudflare
          decir(r.status === 409 ? 'Guardando… (esperando a Cloudflare)' : 'Sin guardar todavía: se reintenta solo.', r.status !== 409); luego(r.status === 409 ? 8000 : 20000); }
      });
    }).catch(function () { enviando = false; decir('Sin conexión: queda en este dispositivo y se guardará solo.', true); luego(20000); });
  }
  addEventListener('online', enviar);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { if (cargado) enviar(); else cargar(); } });
  function cargar() {
    fetch(API).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (j) { D = j; cargado = true; decir(''); pintarLista(); enviar(); })
      .catch(function (e) { decir(e === 503 ? 'Falta el almacén de Cloudflare (KV): solo salen las del repositorio.' : 'No se han podido cargar las que has apuntado. Lo que escribas queda en este dispositivo.', true); pintarLista(); if (e !== 503) { clearTimeout(temporiza); temporiza = setTimeout(cargar, 20000); } });
  }

  /* ---------- las ideas: repositorio + Cloudflare + pendientes ---------- */
  function todas() {
    var m = {};
    I.semilla.forEach(function (x) { m[x.id] = x; });
    Object.keys(D.ideas).forEach(function (k) { m[k] = D.ideas[k]; });
    pend().forEach(function (o) { if (o.op === 'borrar') m[o.id] = { borrada: true }; else m[o.id] = Object.assign({ pendiente: true }, o.idea); });
    return Object.keys(m).map(function (k) { return m[k]; }).filter(function (x) { return !x.borrada; });
  }
  var trimDe = function (x) { return x.trim || (tmap[x.tema] || {}).trim || 0; };

  /* ---------- formulario (nueva o editar) ---------- */
  var ops = function (l, v, ico) { return l.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + (ico ? x[1] + ' ' + x[2] : x[1]) + '</option>'; }).join(''); };
  function opTema(x) {
    var v = x.tema ? 't:' + x.tema : x.curso ? 'c:' + x.curso : '';
    var h = '<option value="">Sin tema ni curso</option>' + I.cursos.map(function (c) {
      return '<optgroup label="' + esc(c.nombre) + '"><option value="c:' + esc(c.id) + '"' + (v === 'c:' + c.id ? ' selected' : '') + '>' + esc(c.nombre) + ' · en general</option>' +
        I.temas.filter(function (t) { return t.curso === c.id; }).map(function (t) { return '<option value="t:' + esc(t.id) + '"' + (v === 't:' + t.id ? ' selected' : '') + '>' + esc(t.titulo) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
    if (x.tema && !tmap[x.tema]) h += '<option value="t:' + esc(x.tema) + '" selected>' + esc(x.tema) + '</option>';
    return h;
  }
  function form(x, nueva) {
    return '<form class="id-form" data-id="' + esc(x.id || '') + '"><textarea name="texto" rows="' + (nueva ? 2 : 5) + '" maxlength="4000" required placeholder="' + (I.tema ? 'Una idea para este tema…' : '¿Qué se te ha ocurrido?') + '" aria-label="La idea">' + esc(x.texto || '') + '</textarea>' +
      '<div class="id-campos">' + (I.tema && nueva ? '' : '<label>Tema o curso<select name="tema">' + opTema(x) + '</select></label>') +
      '<label>Tipo<select name="tipo">' + ops(TIPOS, x.tipo || '', true) + '</select></label>' +
      (nueva ? '' : '<label>Estado<select name="estado">' + ops(ESTADOS, x.estado) + '</select></label>') +
      (I.tema && nueva ? '' : '<label>Trimestre<select name="trim">' + ops([['0', 'El del tema'], ['1', '1.º'], ['2', '2.º'], ['3', '3.º']], String(x.trim || 0)) + '</select></label>') +
      (nueva ? '' : '<label class="id-enl">Enlace<input name="enlace" type="text" inputmode="url" value="' + esc(x.enlace || '') + '" placeholder="https://…"></label>') +
      '</div><p class="id-bot"><button type="submit" class="boton id-si">' + (nueva ? 'Apuntar' : 'Guardar') + '</button>' + (nueva ? '' : '<button type="button" class="boton" data-a="cancelar">Cancelar</button><button type="button" class="boton id-no" data-a="borrar">Borrar</button>') + '</p></form>';
  }
  function deForm(f, base) {
    var val = function (n) { return f.elements[n] ? f.elements[n].value : null; }, t = val('tema'), x = Object.assign({}, base);
    delete x.pendiente;
    x.texto = val('texto').trim(); x.tipo = val('tipo');
    if (t !== null) { x.tema = t.slice(0, 2) === 't:' ? t.slice(2) : ''; x.curso = t.slice(0, 2) === 'c:' ? t.slice(2) : (tmap[x.tema] || {}).curso || (x.tema ? base.curso : '') || ''; }
    if (val('estado') !== null) x.estado = val('estado');
    if (val('trim') !== null) x.trim = +val('trim');
    if (val('enlace') !== null) x.enlace = val('enlace').trim(); 
    else if (!x.enlace) { var m = x.texto.match(/https?:\/\/[^\s"<>]+/); if (m) x.enlace = m[0].replace(/[.,;)]+$/, ''); }   // un enlace pegado en el texto
    return x;
  }

  /* ---------- tarjetas ---------- */
  function tarjeta(x) {
    if (editando === x.id) return '<li class="id-card id-ed">' + form(x, false) + '</li>';
    var tp = par(TIPOS, x.tipo), larga = x.texto.length > 260, i = larga ? x.texto.slice(0, 220).lastIndexOf(' ') : 0;
    var txt = larga ? esc(x.texto.slice(0, i)) + '<details><summary>… más</summary>' + esc(x.texto.slice(i + 1)) + '</details>' : esc(x.texto);
    var enl = /^(https?:\/\/|\/(?!\/))/.test(x.enlace || '') ? '<a href="' + esc(x.enlace) + '" target="_blank" rel="noopener">Abrir enlace ↗</a>' : '';
    return '<li class="id-card id-e-' + esc(x.estado) + '" data-id="' + esc(x.id) + '"><div class="id-txt">' + txt + '</div><p class="id-pie"><span>' + tp[1] + ' ' + esc(tp[2]) + '</span>' +
      '<select data-a="estado" aria-label="Estado">' + ops(ESTADOS, x.estado) + '</select>' + enl + (x.pendiente ? '<em>sin guardar aún</em>' : '') +
      '<button type="button" data-a="editar">Editar</button></p></li>';
  }
  function filtradas() {
    var q = llana(F.q).split(/\s+/).filter(Boolean);
    return todas().filter(function (x) {
      if (I.tema) return x.tema === I.tema && (F.estado === 'todas' || (x.estado !== 'hecha' && x.estado !== 'descartada'));
      if (F.trim !== '' && trimDe(x) !== +F.trim) return false;
      if (F.curso && (x.curso || (tmap[x.tema] || {}).curso) !== F.curso) return false;
      if (F.tipo && x.tipo !== F.tipo) return false;
      if (F.estado === 'vivas' ? (x.estado === 'hecha' || x.estado === 'descartada') : F.estado !== 'todas' && x.estado !== F.estado) return false;
      var t = llana(x.texto + ' ' + ((tmap[x.tema] || {}).titulo || '') + ' ' + (cmap[x.curso] || '') + ' ' + par(TIPOS, x.tipo)[2]);
      return q.every(function (p) { return t.indexOf(p) >= 0; });
    });
  }
  var PESO = { lista: 0, explorar: 1, ocurrencia: 2, hecha: 3, descartada: 4 };
  var orden = function (a, b) { return (PESO[a.estado] - PESO[b.estado]) || String(b.creada || '').localeCompare(String(a.creada || '')); };
  function pintarLista() {
    var c = $('.id-lista'); if (!c) return;
    var abierto = $('.id-lista .id-form'), aMedias = abierto ? { id: abierto.dataset.id, x: deForm(abierto, {}) } : null;   // no perder lo que se está escribiendo
    var l = filtradas().sort(orden);
    if (I.tema) {
      $('.id-n').textContent = l.length ? '(' + l.length + ')' : '';
      c.innerHTML = l.length ? '<ul class="id-ul">' + l.map(tarjeta).join('') + '</ul>' : '<p class="id-nada">Nada apuntado para este tema.</p>';
    } else {
      var gr = {}, claves = [];
      l.forEach(function (x) {
        var t = tmap[x.tema], iC = I.cursos.map(function (k) { return k.id; }).indexOf(x.curso), iT = t ? I.temas.indexOf(t) : -1;
        var k = x.tema || (x.curso ? 'c:' + x.curso : ''), nom = t ? (cmap[t.curso] || t.curso) + ' · ' + t.titulo : x.curso ? (cmap[x.curso] || x.curso) + ' · en general' : 'Sin tema ni curso';
        if (!gr[k]) { gr[k] = { nom: nom, t: t, o: x.curso || x.tema ? iC * 1000 + iT + 1 : -1, xs: [] }; claves.push(k); }
        gr[k].xs.push(x);
      });
      claves.sort(function (a, b) { return gr[a].o - gr[b].o; });
      c.innerHTML = claves.map(function (k) {
        var g = gr[k];
        return '<section class="id-grupo"><h2>' + esc(g.nom) + (g.t && g.t.trim ? ' <small>' + TRIM[g.t.trim] + '</small>' : '') + (g.t ? ' <a href="/profe/plan/' + esc(g.t.archivo) + '">Plan</a>' : '') + '</h2><ul class="id-ul">' + g.xs.map(tarjeta).join('') + '</ul></section>';
      }).join('') || '<p class="id-nada">' + (todas().length ? 'Ninguna idea con esos filtros.' : 'Todavía no hay ninguna.') + '</p>';
      $('.id-cuenta').textContent = l.length + (l.length === 1 ? ' idea' : ' ideas');
    }
    if (aMedias && aMedias.id === editando) {
      var f = $('.id-lista .id-form'); if (!f) return;
      f.elements.texto.value = aMedias.x.texto; f.elements.tipo.value = aMedias.x.tipo; f.elements.estado.value = aMedias.x.estado; f.elements.trim.value = String(aMedias.x.trim); f.elements.enlace.value = aMedias.x.enlace;
      f.elements.tema.value = aMedias.x.tema ? 't:' + aMedias.x.tema : aMedias.x.curso ? 'c:' + aMedias.x.curso : '';
    }
  }
  function versiones() {
    var p = $('.id-vers'); if (!p.hidden) { p.hidden = true; return; }
    p.hidden = false; p.textContent = 'Cargando…';
    fetch(API + '?accion=versiones').then(function (r) { return r.json(); }).then(function (l) {
      p.innerHTML = Array.isArray(l) && l.length ? '<ul>' + l.map(function (v) { return '<li>' + esc(new Date(v.fecha).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })) + ' · ' + esc(v.resumen) + ' <button type="button" class="boton" data-v="' + esc(v.clave) + '">Volver a esta</button></li>'; }).join('') + '</ul>' : 'Todavía no hay versiones guardadas.';
    }).catch(function () { p.textContent = 'No se han podido cargar.'; });
  }

  /* ---------- montar y escuchar ---------- */
  if (I.tema) {
    raiz.innerHTML = '<details open><summary>💡 Ideas para este tema <span class="id-n"></span></summary><div class="id-lista"></div><div class="id-nueva">' + form({}, true) + '</div><p class="id-linea"><span class="id-aviso" role="status"></span> <a href="/profe/ideas/">Todas las ideas</a></p></details>';
    var ref = document.querySelector('#plan .pl-bandeja'); if (ref) ref.parentNode.insertBefore(raiz, ref);   // justo encima de la tira de sesiones
  } else {
    raiz.innerHTML = '<header><h1>💡 Ideas</h1><p>Apunta y sigue. Las de cada tema salen arriba en su 🗓️ plan. Solo las ves tú; sin datos del alumnado.</p></header>' +
      '<div class="id-nueva">' + form({}, true) + '</div><p class="id-aviso" role="status"></p>' +
      '<div class="id-filtros"><div class="id-chips" role="group" aria-label="Trimestre">' + [['', 'Todo'], ['1', '1.er trim.'], ['2', '2.º trim.'], ['3', '3.er trim.']].map(function (x) { return '<button type="button" data-trim="' + x[0] + '" aria-pressed="' + (x[0] === '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<select data-f="curso" aria-label="Curso"><option value="">Todos los cursos</option>' + I.cursos.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nombre) + '</option>'; }).join('') + '</select>' +
      '<select data-f="tipo" aria-label="Tipo"><option value="">Todos los tipos</option>' + ops(TIPOS.slice(1), null, true) + '</select>' +
      '<select data-f="estado" aria-label="Estado"><option value="vivas">Por hacer</option>' + ops(ESTADOS) + '<option value="todas">Todas</option></select>' +
      '<input type="search" data-f="q" placeholder="Buscar…" aria-label="Buscar"></div><p class="id-linea"><b class="id-cuenta"></b> <button type="button" class="boton" data-a="versiones">🕘 Versiones</button></p><div class="id-vers" hidden></div><div class="id-lista"></div>';
    $('.id-filtros').addEventListener('input', function (e) { var k = e.target.dataset.f; if (k) { F[k] = e.target.value; pintarLista(); } });
  }
  var busca = function (id) { return todas().filter(function (x) { return x.id === id; })[0]; };
  raiz.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, id = f.dataset.id, x = deForm(f, id ? busca(id) || { id: id } : I.tema ? { tema: I.tema, curso: (I.temas[0] || {}).curso || '' } : {});
    if (!x.texto) return;
    if (!id) { x.id = nuevoId(); x.estado = 'ocurrencia'; x.creada = new Date().toISOString(); f.elements.texto.value = ''; }
    else editando = '';
    encolar({ op: 'guardar', id: x.id, idea: x }); pintarLista();
  });
  raiz.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.name === 'texto') e.target.form.requestSubmit(); });
  raiz.addEventListener('change', function (e) {
    if (e.target.dataset.a !== 'estado') return;
    var x = Object.assign({}, busca(e.target.closest('[data-id]').dataset.id), { estado: e.target.value }); delete x.pendiente;
    encolar({ op: 'guardar', id: x.id, idea: x }); pintarLista();
  });
  raiz.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.trim !== undefined) { F.trim = b.dataset.trim; raiz.querySelectorAll('[data-trim]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); }); pintarLista(); return; }
    if (b.dataset.v) { if (confirm('¿Volver a esa versión? Lo de ahora se guarda como otra versión.')) fetch(API + '?accion=restaurar&clave=' + encodeURIComponent(b.dataset.v), { method: 'POST' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { D = j; $('.id-vers').hidden = true; decir('✓ Restaurada'); pintarLista(); }).catch(function () { decir('No se ha podido restaurar.', true); }); return; }
    var a = b.dataset.a;
    if (a === 'editar') { editando = b.closest('[data-id]').dataset.id; pintarLista(); var t = $('.id-lista textarea'); if (t) t.focus(); }
    else if (a === 'cancelar') { editando = ''; var f = b.closest('form'); f.remove(); pintarLista(); }
    else if (a === 'borrar') { var id = b.closest('form').dataset.id; if (confirm('¿Borrar esta idea? (Se puede recuperar en 🕘 Versiones durante 60 días)')) { editando = ''; b.closest('form').remove(); encolar({ op: 'borrar', id: id }); pintarLista(); } }
    else if (a === 'versiones') versiones();
  });
  pintarLista(); cargar();
})();
