/* pizarra-profe.js — /profe/pizarra: escribir en las pizarras de clase como en Notion.
   · Ctrl+V de un enlace (o 📋 Pegar en la pantalla táctil) → tarjeta con su título.
   · Arrastrar o pegar archivos/capturas → se suben (máx. 25 MB) y aparecen en la pizarra.
   · El texto es Markdown, como los apuntes (cajas :::, fórmulas $…$). Se guarda solo.
   · 🧹 Nueva clase: guarda lo de hoy en «Anteriores» y deja la pizarra limpia. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var API = '/profe/api/pizarra', GR = window.PIZARRA_GRUPOS || [{ id: 'general', nombre: 'General' }];
  var raiz = $('#pzProfe'), g = 'general', D = null, tGuardar = null, verTexto = true;
  try { g = localStorage.getItem('pz_grupo') || 'general'; verTexto = localStorage.getItem('pz_texto') !== '0'; } catch (e) {}
  if (!GR.some(function (x) { return x.id === g; })) g = 'general';
  var urlPublica = function () { return g === 'general' ? '/tablon' : '/' + g + '/tablon'; };

  raiz.innerHTML =
    '<div class="pz-barra">' +
    '<select id="pzG" aria-label="Tablón">' + GR.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nombre) + '</option>'; }).join('') + '</select>' +
    '<button id="pzPegar" title="Pegar lo copiado (enlace, captura o archivo)">📋 Pegar</button>' +
    '<label class="pz-boton" title="Subir archivos (o arrástralos a la página)">📎 Archivo<input id="pzFich" type="file" multiple hidden></label>' +
    '<button id="pzNueva" title="Guardar lo de hoy en «Anteriores» y dejar el tablón limpio">🧹 Nueva clase</button>' +
    '<button id="pzHist">🕘 Anteriores</button><button id="pzArch">📦 Archivos</button>' +
    '<button id="pzDrive" title="Carpeta de Google Drive que se ve debajo del tablón">📁 Drive</button>' +
    '<button id="pzTexto" title="Mostrar u ocultar el texto">✏️ Texto</button>' +
    '<a id="pzPub" target="_blank" rel="noopener">Ver como el alumnado ↗</a><span id="pzEstado" class="pz-estado"></span></div>' +
    '<div id="pzPanel" class="pz-panel" hidden></div>' +
    '<div class="pz-zona"><textarea id="pzMd" spellcheck="false" placeholder="Pega aquí enlaces (Ctrl+V), arrastra archivos o escribe. Markdown como en los apuntes."></textarea>' +
    '<div class="pz-vista"><article class="tema pz-cuerpo"></article><section class="pz-drive" hidden><h2>📁 Carpeta de clase</h2><iframe title="Carpeta de Google Drive" loading="lazy"></iframe><p><a target="_blank" rel="noopener">Abrir la carpeta en Drive ↗</a></p></section></div></div>' +
    '<div class="pz-soltar" hidden>Suelta aquí para añadirlo al tablón</div>';
  var ta = $('#pzMd'), cuerpo = $('.pz-cuerpo', raiz), estado = $('#pzEstado');
  var aviso = function (t, mal) { estado.textContent = t; estado.classList.toggle('mal', !!mal); };
  var pintar = function () { cuerpo.innerHTML = Pizarra.render(ta.value, true); Pizarra.pintarDrive($('.pz-drive', raiz), D && D.drive); };
  var pintarTexto = function () { raiz.classList.toggle('sin-texto', !verTexto); $('#pzTexto').classList.toggle('on', verTexto); };

  function pedir(metodo, q, cuerpoPet, tipo) {
    var op = { method: metodo, headers: {}, credentials: 'same-origin' };
    if (cuerpoPet != null) { op.body = cuerpoPet; op.headers['Content-Type'] = tipo || 'application/json'; }
    return fetch(API + '?g=' + encodeURIComponent(g) + (q || ''), op).then(function (r) {
      return r.json().catch(function () { return { error: 'HTTP ' + r.status + (r.status === 403 ? ': vuelve a entrar en /profe (sesión caducada)' : '') }; });
    });
  }
  function sinKV() {
    raiz.innerHTML = '<div class="caja caja-importante"><header><span class="etiqueta">Falta un paso en Cloudflare</span></header><div class="cuerpo">' +
      '<p>El tablón guarda lo que pegas en un espacio <b>KV</b> de Cloudflare que aún no está enlazado:</p><ol>' +
      '<li>Cloudflare → <b>Storage &amp; Databases → Workers KV → Create</b> · nombre: <code>pizarra</code>.</li>' +
      '<li><b>Workers &amp; Pages → mates-jaras → Settings → Bindings → Add → KV namespace</b> · Variable name: <code>PIZARRA</code> · KV namespace: <code>pizarra</code>.</li>' +
      '<li>Vuelve a publicar (cualquier cambio, o «Retry deployment»).</li></ol></div></div>';
  }
  function cargar() {
    aviso('Cargando…');
    $('#pzG').value = g; $('#pzPub').href = urlPublica();
    return pedir('GET').then(function (d) {
      if (d.error === 'sin-kv') return sinKV();
      if (d.error) return aviso(d.error, true);
      D = d; ta.value = d.md || ''; pintar(); aviso(d.actualizado ? 'Guardado · ' + Pizarra.hora(d.actualizado) : 'Vacía');
      if (!$('#pzPanel').hidden) $('#pzPanel').dataset.ver === 'hist' ? verHistorial() : verArchivos();
    });
  }
  function guardar(ya) {
    clearTimeout(tGuardar);
    var hacer = function () {
      aviso('Guardando…');
      return pedir('POST', '', JSON.stringify({ md: ta.value })).then(function (d) {
        if (d.error) return aviso('✖ ' + d.error, true);
        D.v = d.v; aviso('✓ Guardado · ya se ve en ' + urlPublica());
      });
    };
    if (ya) return hacer();
    aviso('Escribiendo…'); tGuardar = setTimeout(hacer, 900);
  }
  function anadir(linea) {
    var t = ta.value.replace(/\s+$/, ''), ult = t.split('\n').pop();
    ta.value = (t ? t + (/^\s*([-*]\s|https?:)/.test(ult) && /^\s*([-*]\s|https?:)/.test(linea) ? '\n' : '\n\n') : '') + linea + '\n';
    ta.scrollTop = ta.scrollHeight; pintar(); return guardar(true);
  }
  var esUrl = function (s) { return /^https?:\/\/\S+$/i.test(String(s || '').trim()); };
  function anadirEnlace(url) {
    url = url.trim(); aviso('Añadiendo enlace…');
    return fetch(API + '?accion=titulo&url=' + encodeURIComponent(url), { credentials: 'same-origin' }).then(function (r) { return r.json(); })
      .catch(function () { return {}; }).then(function (d) {
        var t = (d.titulo || '').replace(/[\[\]]/g, '');
        return anadir(t ? '- [' + t + '](' + url + ')' : '- ' + url);
      });
  }
  function subir(f, nombre) {
    nombre = nombre || f.name || 'archivo';
    if (f.size > 25 * 1024 * 1024) { aviso('✖ «' + nombre + '» pasa de 25 MB: déjalo en la carpeta de Drive.', true); return Promise.resolve(); }
    aviso('Subiendo «' + nombre + '»…');
    return pedir('PUT', '&nombre=' + encodeURIComponent(nombre), f, f.type || 'application/octet-stream').then(function (d) {
      if (d.error) return aviso('✖ ' + d.error, true);
      var limpio = nombre.replace(/[\[\]]/g, '');
      return anadir(/^image\//.test(d.tipo) ? '![' + limpio + '](' + d.url + ')' : '- [📎 ' + limpio + '](' + d.url + ')');
    });
  }
  var nombreCaptura = function (tipo) { var d = new Date(); return 'captura ' + d.toTimeString().slice(0, 5).replace(':', '.') + '.' + ((tipo || 'image/png').split('/')[1] || 'png'); };
  function variosArchivos(lista) { return Array.from(lista).reduce(function (p, f) { return p.then(function () { return subir(f, f.name && !/^image\.(png|jpe?g)$/i.test(f.name) ? f.name : nombreCaptura(f.type)); }); }, Promise.resolve()); }

  // Pegar (Ctrl+V): archivos y capturas se suben; un enlace suelto se convierte en tarjeta; el resto, texto normal
  document.addEventListener('paste', function (e) {
    var cd = e.clipboardData; if (!cd) return;
    if (cd.files && cd.files.length) { e.preventDefault(); variosArchivos(cd.files); return; }
    var txt = cd.getData('text/plain');
    if (esUrl(txt)) { e.preventDefault(); anadirEnlace(txt); return; }
    if (document.activeElement !== ta && txt) { e.preventDefault(); anadir(txt); }
  });
  // Botón 📋 Pegar (pantalla táctil, sin teclado)
  $('#pzPegar').onclick = function () {
    if (!navigator.clipboard) return aviso('Este navegador no deja leer el portapapeles: usa Ctrl+V.', true);
    (navigator.clipboard.read ? navigator.clipboard.read() : Promise.reject()).then(function (items) {
      var p = Promise.resolve(), hecho = false;
      items.forEach(function (it) {
        var bin = it.types.filter(function (t) { return !/^text\//.test(t); })[0];
        if (bin) { hecho = true; p = p.then(function () { return it.getType(bin).then(function (b) { return subir(b, nombreCaptura(bin)); }); }); }
        else if (it.types.indexOf('text/plain') >= 0) { hecho = true; p = p.then(function () { return it.getType('text/plain').then(function (b) { return b.text(); }).then(function (t) { return esUrl(t) ? anadirEnlace(t) : anadir(t); }); }); }
      });
      if (!hecho) aviso('No hay nada copiado.');
      return p;
    }).catch(function () {
      return navigator.clipboard.readText().then(function (t) { return !t ? aviso('No hay nada copiado.') : esUrl(t) ? anadirEnlace(t) : anadir(t); })
        .catch(function () { aviso('Permite al navegador leer el portapapeles (o usa Ctrl+V).', true); });
    });
  };
  // Arrastrar archivos o enlaces a cualquier parte
  var soltar = $('.pz-soltar', raiz), n = 0;
  document.addEventListener('dragenter', function (e) { if (e.dataTransfer && Array.from(e.dataTransfer.types).some(function (t) { return t === 'Files' || t === 'text/uri-list'; })) { n++; soltar.hidden = false; } });
  document.addEventListener('dragleave', function () { if (--n <= 0) { n = 0; soltar.hidden = true; } });
  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    e.preventDefault(); n = 0; soltar.hidden = true;
    var dt = e.dataTransfer; if (!dt) return;
    if (dt.files && dt.files.length) return variosArchivos(dt.files);
    var u = (dt.getData('text/uri-list') || dt.getData('text/plain') || '').split('\n')[0];
    if (esUrl(u)) anadirEnlace(u);
  });
  $('#pzFich').onchange = function (e) { variosArchivos(e.target.files).then(function () { e.target.value = ''; }); };
  ta.addEventListener('input', function () { pintar(); guardar(); });
  $('#pzG').onchange = function (e) {
    var cambiar = function () { g = e.target.value; try { localStorage.setItem('pz_grupo', g); } catch (er) {} cargar(); };
    if (tGuardar) guardar(true).then(cambiar); else cambiar();
  };
  $('#pzTexto').onclick = function () { verTexto = !verTexto; try { localStorage.setItem('pz_texto', verTexto ? '1' : '0'); } catch (e) {} pintarTexto(); };
  $('#pzNueva').onclick = function () {
    if (!ta.value.trim()) return aviso('El tablón ya está vacío.');
    if (!confirm('¿Empezar una clase nueva? Lo de ahora se guarda en «🕘 Anteriores» (los archivos siguen en 📦 Archivos).')) return;
    pedir('POST', '&accion=archivar').then(function (d) { if (d.error) return aviso('✖ ' + d.error, true); cargar(); });
  };
  $('#pzDrive').onclick = function () {
    var u = prompt('Enlace de la carpeta de Google Drive que se verá debajo de este tablón (vacío = ninguna).\n\nPara que el alumnado la vea, compártela como «Cualquier persona con el enlace · Lector» (o con todo educaand, si tu cuenta no deja compartir fuera).', (D && D.drive) || '');
    if (u === null) return;
    if (u.trim() && !Pizarra.driveId(u)) return alert('Eso no parece el enlace de una carpeta de Drive (…/drive/folders/…).');
    pedir('POST', '', JSON.stringify({ drive: u.trim() })).then(function (d) { if (d.error) return aviso('✖ ' + d.error, true); D.drive = d.drive; pintar(); aviso('✓ Carpeta guardada'); });
  };
  function panel(tipo, html) { var p = $('#pzPanel'); p.hidden = false; p.dataset.ver = tipo; p.innerHTML = html + '<p><button data-cerrar>Cerrar</button></p>'; $('[data-cerrar]', p).onclick = function () { p.hidden = true; }; return p; }
  function verHistorial() {
    var p = panel('hist', '<h2>🕘 Clases anteriores</h2>' + ((D.historial || []).map(function (h) {
      return '<div class="pz-fila"><b>' + esc(Pizarra.hora(h.fecha)) + '</b><span>' + esc(h.resumen) + '</span><button data-rec="' + esc(h.clave) + '">↩ Recuperar</button><button data-borrar="' + esc(h.clave) + '">🗑</button></div>';
    }).join('') || '<p>Aún no hay ninguna.</p>'));
    p.querySelectorAll('[data-rec]').forEach(function (b) { b.onclick = function () { if (confirm('¿Volver a poner esa clase? Lo que hay ahora se guarda en Anteriores.')) pedir('POST', '&accion=recuperar&clave=' + encodeURIComponent(b.dataset.rec)).then(cargar); }; });
    p.querySelectorAll('[data-borrar]').forEach(function (b) { b.onclick = function () { if (confirm('¿Borrar esa clase anterior? No se puede deshacer.')) pedir('DELETE', '&accion=historial&clave=' + encodeURIComponent(b.dataset.borrar)).then(cargar); }; });
  }
  var tam = function (b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; };
  function verArchivos() {
    var a = D.archivos || [], total = a.reduce(function (s, x) { return s + (x.tam || 0); }, 0);
    var p = panel('arch', '<h2>📦 Archivos de este tablón · ' + tam(total) + '</h2><p class="pz-nota">Siguen en la web aunque los quites del texto. Bórralos aquí cuando ya no hagan falta.</p>' + (a.map(function (x) {
      return '<div class="pz-fila"><a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.nombre) + '</a><span>' + tam(x.tam || 0) + ' · ' + esc(Pizarra.hora(x.fecha)) + '</span><button data-borrar="' + esc(x.id) + '">🗑</button></div>';
    }).join('') || '<p>No hay archivos.</p>'));
    p.querySelectorAll('[data-borrar]').forEach(function (b) { b.onclick = function () { if (confirm('¿Borrar el archivo? Si sigue enlazado en el tablón, el enlace dejará de funcionar.')) pedir('DELETE', '&accion=archivo&id=' + b.dataset.borrar).then(cargar); }; });
  }
  $('#pzHist').onclick = function () { verHistorial(); };
  $('#pzArch').onclick = function () { verArchivos(); };
  window.addEventListener('beforeunload', function (e) { if (tGuardar) { guardar(true); e.preventDefault(); } });
  pintarTexto();
  cargar();
})();
