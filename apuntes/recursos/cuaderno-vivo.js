/* cuaderno-vivo.js — ejemplos interactivos paso a paso (caja :::cuaderno de las fichas).
 *
 * Tres modos:  Ver (el ejemplo resuelto, con lo que se opera resaltado)
 *              Predecir («¿Qué se hace ahora?» → se resalta lo que se opera → se destapa el paso)
 *              Practicar (tocar lo que se opera → elegir qué sale entre la buena y los errores típicos)
 *
 * Lo usan:
 *   · la web de apuntes: app.js lo carga solo si la página tiene alguna caja :::cuaderno
 *   · Node, para comprobar las fichas:  node APUNTES/web/cuaderno-vivo.js   (revisa todos los :::cuaderno)
 *
 * Formato (lo que va dentro de :::cuaderno … :::): ver APUNTES/LEEME.md → «🧮 Cuaderno vivo».
 * Sin dependencias y sin internet.
 */
(function (raiz, fabrica) {
  var CV = fabrica();
  if (typeof module === 'object' && module.exports) {
    module.exports = CV;
    if (require.main === module) CV.cli();
  } else {
    raiz.CuadernoVivo = CV;
    CV.montarTodo();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* =====================================================================
     1. PARSER: texto → árbol (términos, operaciones, grupos, fracciones,
        potencias y raíces) con los marcadores {…} !…! ~…~
     ===================================================================== */
  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '−': '⁻' };
  var UNSUP = {}; Object.keys(SUP).forEach(function (a) { UNSUP[SUP[a]] = a === '−' ? '-' : a; });
  var TERMCH = /[0-9.,a-zA-Zπ⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/;
  var OPS = '+−·×=:<>≤≥±∨';        // ∨ = « o » entre dos soluciones (x = 3 o x = 2)
  var RELS = '=<>≤≥';
  var MARK = ' {}~!';
  function prep(s) { return String(s).replace(/-/g, '−').replace(/\*/g, '·').replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/\s+o\s+/g, ' ∨ '); }
  function displayText(src) {
    return prep(src).replace(/∨/g, 'o').replace(/[{}~!]/g, '').replace(/\^(?:\((−?\d+)\)|(−?\d+))/g, function (m, a, b) {
      return (a || b).split('').map(function (c) { return SUP[c] || c; }).join('');
    });
  }
  function famOf(t) { var m = t.match(/^[0-9.,]*[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]*(.*)$/); return m[1] || 'num'; }

  function parseExpr(src) {
    var s = prep(src), i = 0, uid = 0, st = { focus: false, flip: false, born: false };
    function skip() {
      while (i < s.length && MARK.indexOf(s[i]) >= 0) {
        var c = s[i];
        if (c === '{') st.focus = true; else if (c === '}') st.focus = false;
        else if (c === '~') st.flip = !st.flip; else if (c === '!') st.born = !st.born;
        i++;
      }
    }
    function peek() { var j = i; while (j < s.length && MARK.indexOf(s[j]) >= 0) j++; return s[j]; }
    function leaf(k, t, x) {
      var n = { id: uid++, k: k, t: t, focus: st.focus, flip: st.flip, born: st.born };
      if (x) for (var p in x) n[p] = x[p];
      return n;
    }
    function term(t) { return leaf('term', t, { fam: famOf(t) }); }
    function atom() {
      skip(); var c = s[i]; if (c === undefined) return null;
      if (c === '(' || c === '[') { i++; return { id: uid++, k: 'group', open: c, close: c === '(' ? ')' : ']', items: seq() }; }
      if (c === '√' || c === '∛') { i++; var body = powered(); if (body && body.k === 'group' && body.open === '(') body.hidden = true; return body ? { id: uid++, k: 'root', idx: c === '∛' ? '3' : '', body: body } : null; }
      var j = i; while (j < s.length && TERMCH.test(s[j])) j++;
      if (j === i) return null;
      var t = s.slice(i, j); i = j; return term(t);
    }
    function powered() {
      var a = atom(); if (!a) return null;
      while (peek() === '^') {
        skip(); i++; while (s[i] === ' ') i++;
        if (s[i] === '(') { i++; a = { id: uid++, k: 'pow', base: a, exp: seq() }; continue; }
        var neg = false; if (s[i] === '−') { neg = true; i++; }
        var j = i; while (j < s.length && /[0-9a-zA-Z]/.test(s[j])) j++;
        var e = s.slice(i, j); i = j;
        if (a.k === 'term' && /^\d+$/.test(e)) {
          a.t += (neg ? '⁻' : '') + e.split('').map(function (d) { return SUP[d]; }).join('');
          a.fam = famOf(a.t); continue;
        }
        var ex = []; if (neg) ex.push(leaf('op', '−')); if (e) ex.push(term(e));
        a = { id: uid++, k: 'pow', base: a, exp: ex };
      }
      return a;
    }
    function operand() {
      var a = powered(); if (!a) return null;
      if (peek() === '/') {
        skip(); i++;
        var b = powered();
        if (b) {
          [a, b].forEach(function (n) { if (n.k === 'group' && n.open === '(') n.hidden = true; });
          return { id: uid++, k: 'frac', num: a, den: b };
        }
      }
      return a;
    }
    function seq() {
      var items = [];
      while (true) {
        skip(); if (i >= s.length) break; var c = s[i];
        if (c === ')' || c === ']') { i++; break; }
        if (OPS.indexOf(c) >= 0) { items.push(leaf('op', c)); i++; continue; }
        var a = operand(); if (a) items.push(a); else i++;
      }
      return items;
    }
    var tree = seq();
    markSources(tree);
    return tree;
  }
  function children(n) {
    if (n.k === 'group') return [n.items];
    if (n.k === 'frac') return [[n.num], [n.den]];
    if (n.k === 'pow') return [[n.base], n.exp];
    if (n.k === 'root') return [[n.body]];
    return [];
  }
  function leavesOf(n) {
    if (n.k === 'term' || n.k === 'coef' || n.k === 'op') return [n];
    var out = []; children(n).forEach(function (arr) { arr.forEach(function (c) { out = out.concat(leavesOf(c)); }); });
    return out;
  }
  // Un número, término o signo justo delante de un paréntesis visible «opera» sobre él (distributiva / quitar paréntesis)
  function markSources(items) {
    items.forEach(function (n, k) {
      var nx = items[k + 1];
      if (nx && nx.k === 'group' && !nx.hidden && (n.k === 'term' || (n.k === 'op' && (n.t === '+' || n.t === '−')))) {
        n.bsrc = true; n.bgroup = nx.id;
        var pv = items[k - 1]; n.prevNeg = !!(pv && pv.k === 'op' && pv.t === '−');
        if (n.k === 'term' && n.fam === 'num') n.k = 'coef';
      }
      children(n).forEach(markSources);
    });
  }

  /* =====================================================================
     2. LÍNEA: piezas seleccionables, lo que se opera, arcos y qué otras
        operaciones también serían válidas en ese momento
     ===================================================================== */
  function buildLine(src) {
    var tree = parseExpr(src), units = [];
    function visit(n, pg, sd) {
      if (n.k === 'op') { if (n.bsrc) units.push({ node: n, pg: pg, side: sd, focus: n.focus, flip: n.flip, born: n.born }); return; }
      if (n.k === 'term' || n.k === 'coef') { units.push({ node: n, pg: pg, side: sd, focus: n.focus, flip: n.flip, born: n.born }); return; }
      if (n.k === 'group') { n.items.forEach(function (c) { visit(c, n.hidden ? pg : n.id, sd); }); return; }
      var L = leavesOf(n).filter(function (l) { return l.k !== 'op'; }), F = L.filter(function (l) { return l.focus; });
      if (F.length && F.length < L.length) { children(n).forEach(function (arr) { arr.forEach(function (c) { visit(c, pg, sd); }); }); return; }
      units.push({ node: n, pg: pg, side: sd, comp: true, focus: F.length > 0,
        flip: L.every(function (l) { return l.flip; }), born: L.every(function (l) { return l.born; }) });
    }
    var side = 0;
    tree.forEach(function (n) { if (n.k === 'op' && (RELS.indexOf(n.t) >= 0 || n.t === '∨')) side++; visit(n, 'top', side); });

    var index = {}; units.forEach(function (u, k) { index[u.node.id] = k; });
    var required = new Set(), sources = [], targets = {};
    units.forEach(function (u, k) {
      if (!u.focus) return;
      required.add(k);
      if (u.node.bsrc) {
        sources.push(k);
        targets[k] = [];
        units.forEach(function (v, j) { if (v.pg === u.node.bgroup) targets[k].push(j); });
        targets[k].forEach(function (j) { required.add(j); });
      }
    });
    var cnt = {};
    units.forEach(function (u) { if (u.node.k === 'term') { var key = u.pg + '|' + u.side + '|' + u.node.fam; cnt[key] = (cnt[key] || 0) + 1; } });
    var fams = new Set();
    Object.keys(cnt).forEach(function (k) { if (cnt[k] > 1) fams.add(k.split('|')[2]); });
    return {
      src: src, tree: tree, units: units, index: index, required: required, sources: sources, targets: targets,
      avail: { fams: fams, rep: units.some(function (u) { return u.node.bsrc && u.node.k !== 'op'; }),
               neg: units.some(function (u) { return u.node.bsrc && u.node.k === 'op' && u.node.t === '−'; }) },
      isEq: tree.some(function (n) { return n.k === 'op' && RELS.indexOf(n.t) >= 0; }),   // ecuación o inecuación
      note: '', hint: '', wrong: [], action: '', distract: []
    };
  }

  /* =====================================================================
     3. LECCIÓN (el texto de dentro de :::cuaderno)
     ===================================================================== */
  function parseDoc(text) {
    var doc = { title: '', subtitle: '', pool: [], examples: [], problems: [] };
    var ex = null, line = null;
    String(text).split(/\r?\n/).forEach(function (raw) {
      var s = raw.trim();
      if (!s || s.indexOf('//') === 0) return;
      if (s.indexOf('## ') === 0) {
        var m = s.slice(3).match(/^(ver|practicar)\s*[·:|\-]?\s*(.*)$/i);
        ex = { mode: m ? m[1].toLowerCase() : 'ver', label: m ? m[2] : s.slice(3), lines: [] };
        doc.examples.push(ex); line = null; return;
      }
      if (s.indexOf('# ') === 0) { doc.title = s.slice(2); return; }
      if (s.charAt(0) === '%') { doc.subtitle = s.slice(1).trim(); return; }
      if (s.indexOf('@@') === 0) { doc.pool = s.slice(2).split('|').map(function (x) { return x.trim(); }).filter(Boolean); return; }
      if (!ex) return;
      if (s.charAt(0) === '>') { if (line) line.note += (line.note ? ' ' : '') + s.slice(1).trim(); return; }
      if (s.charAt(0) === '?') { if (line) line.hint = s.slice(1).trim(); return; }
      if (s.charAt(0) === '@') {
        if (line) { var p = s.slice(1).split('|').map(function (x) { return x.trim(); }).filter(Boolean); line.action = p[0] || ''; line.distract = p.slice(1); }
        return;
      }
      if (s.charAt(0) === '✗' || /^mal:/i.test(s)) {
        if (!line) return;
        var partes = s.replace(/^✗|^mal:/i, '').trim().split('|');
        line.wrong.push({ line: buildLine(partes[0].trim()), why: (partes[1] || '').trim() });
        return;
      }
      line = buildLine(s); ex.lines.push(line);
    });
    doc.examples = doc.examples.filter(function (e) { return e.lines.length; });
    doc.examples.forEach(function (e) {
      e.formula = displayText(e.lines[0].src);
      e.isEq = e.lines.some(function (l) { return l.isEq; });
      validate(e, doc);
    });
    return doc;
  }

  /* =====================================================================
     4. VALIDADOR: comprueba con números que cada paso es equivalente
     ===================================================================== */
  function unsup(s) { return s.split('').map(function (c) { return UNSUP[c] != null ? UNSUP[c] : c; }).join(''); }
  function evalTerm(t, env) {
    var m = t.match(/^([0-9.,]*)([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]*)(.*)$/);
    var v = m[1] ? parseFloat(m[1].replace(',', '.')) : 1;
    if (m[2]) v = Math.pow(v, parseFloat(unsup(m[2])));
    var re = /([a-zA-Zπ])([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]*)/g, r;
    while ((r = re.exec(m[3]))) {
      var b = r[1] === 'π' ? Math.PI : (env[r[1]] != null ? env[r[1]] : (env[r[1]] = 1.3 + Math.random() * 1.7));
      v *= Math.pow(b, r[2] ? parseFloat(unsup(r[2])) : 1);
    }
    return v;
  }
  function evalNode(n, env) {
    switch (n.k) {
      case 'term': case 'coef': return evalTerm(n.t, env);
      case 'group': return evalSeq(n.items, env);
      case 'frac': return evalNode(n.num, env) / evalNode(n.den, env);
      case 'pow': return Math.pow(evalNode(n.base, env), evalSeq(n.exp, env));
      case 'root': return Math.pow(evalNode(n.body, env), 1 / (n.idx ? +n.idx : 2));
    }
    return NaN;
  }
  function evalSeq(items, env) {
    var total = 0, cur = null, sign = 1, div = false, mas = env.__pm || 1;
    items.forEach(function (n) {
      if (n.k === 'op') {
        if (n.t === '+' || n.t === '−' || n.t === '±') { if (cur !== null) { total += sign * cur; cur = null; sign = 1; } if (n.t === '−') sign = -sign; if (n.t === '±') sign *= mas; }
        else if (n.t === ':') div = true;
        return;
      }
      var v = evalNode(n, env);
      cur = cur === null ? v : (div ? cur / v : cur * v); div = false;
    });
    if (cur !== null) total += sign * cur;
    return total;
  }
  function close(a, b) { return isFinite(a) && isFinite(b) && Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b)); }
  // Una línea con «=», «<», «≤»… → alternativas (separadas por « o ») de miembros y relaciones: 3 < 2x + 1 ≤ 7 tiene tres miembros
  function alternativas(tree) {
    var alts = [{ m: [[]], r: [] }];
    tree.forEach(function (n) {
      var a = alts[alts.length - 1];
      if (n.k === 'op' && n.t === '∨') alts.push({ m: [[]], r: [] });
      else if (n.k === 'op' && RELS.indexOf(n.t) >= 0) { a.r.push(n.t); a.m.push([]); }
      else a.m[a.m.length - 1].push(n);
    });
    return alts;
  }
  function relacion(a, op, b) {
    if (op === '=') return close(a, b);
    if (!isFinite(a) || !isFinite(b)) return false;
    if (close(a, b)) return op === '≤' || op === '≥';
    return (op === '<' || op === '≤') ? a < b : a > b;
  }
  function conPM(f) { return f(1) || f(-1); }          // ± : vale con + o con −
  function seCumple(tree, letra, valor) {
    return alternativas(tree).some(function (alt) {
      return conPM(function (pm) {
        var env = { __pm: pm }; env[letra] = valor;
        return alt.r.length > 0 && alt.r.every(function (op, k) { return relacion(evalSeq(alt.m[k], env), op, evalSeq(alt.m[k + 1], env)); });
      });
    });
  }
  // «x = 3 o x = −2», «x = ±5» → { letra, valores }; si la línea no está así de despejada, null
  function despejada(tree) {
    var letra = null, valores = [], bien = alternativas(tree).every(function (alt) {
      var L = alt.m[0];
      if (alt.r.length !== 1 || alt.r[0] !== '=' || L.length !== 1 || L[0].k !== 'term' || !/^[a-zA-Z]$/.test(L[0].t)) return false;
      if (letra && letra !== L[0].t) return false;
      letra = L[0].t;
      [1, -1].forEach(function (pm) { var env = { __pm: pm }, v = evalSeq(alt.m[1], env); if (Object.keys(env).length > 1) bien = false; if (!valores.some(function (w) { return close(v, w); })) valores.push(v); });
      return alt.m[1].length > 0 && valores.every(isFinite);
    });
    return bien ? { letra: letra, valores: valores } : null;
  }
  // Inecuaciones: se comparan en muchos puntos con la última línea (x < 3, −2 < x ≤ 3)
  function letraDe(tree) { var l = null; tree.forEach(function (n) { leavesOf(n).forEach(function (h) { var m = h.k === 'op' ? null : String(h.t).match(/[a-zA-Z]/); if (m) l = m[0]; }); }); return l; }
  var MUESTRA = []; for (var _q = -120; _q <= 120; _q++) MUESTRA.push(_q / 4, _q / 3, _q + 0.137);
  function validate(ex, doc) {
    var bad = {}, lines = ex.lines, eqWrong = [];
    var mark = function (w, n) { var f = eqWrong.filter(function (x) { return x.w === w; })[0]; if (f) f.n += n; else eqWrong.push({ w: w, n: n }); };
    if (!ex.isEq) {
      for (var trial = 0; trial < 3; trial++) {
        var env = {}, v0 = evalSeq(lines[0].tree, env);
        lines.forEach(function (l, k) {
          if (!close(evalSeq(l.tree, env), v0)) bad[k] = 1;
          l.wrong.forEach(function (w) { if (close(evalSeq(w.line.tree, env), v0)) mark(w, 1); });
        });
      }
    } else {
      var fin = lines[lines.length - 1].tree, sol = despejada(fin);
      var desig = lines.some(function (l) { return alternativas(l.tree).some(function (a) { return a.r.some(function (op) { return op !== '='; }); }); });
      if (desig) {
        var let_ = letraDe(fin) || letraDe(lines[0].tree);
        var igual = function (tree) { return MUESTRA.every(function (v) { return seCumple(tree, let_, v) === seCumple(fin, let_, v); }); };
        lines.forEach(function (l, k) {
          if (!igual(l.tree)) bad[k] = 1;
          l.wrong.forEach(function (w) { if (igual(w.line.tree)) mark(w, 3); });
        });
      } else if (sol) {
        // Todas las soluciones cumplen cada línea; y una línea ya despejada no puede dar soluciones de más
        var vale = function (tree) {
          var d = despejada(tree);
          return sol.valores.every(function (v) { return seCumple(tree, sol.letra, v); }) &&
            (!d || d.valores.every(function (v) { return sol.valores.some(function (w) { return close(v, w); }); }));
        };
        lines.forEach(function (l, k) {
          if (!vale(l.tree)) bad[k] = 1;
          l.wrong.forEach(function (w) { if (vale(w.line.tree)) mark(w, 3); });
        });
      } else doc.problems.push('«' + ex.label + '»: la ecuación debería terminar en «x = número» (o «x = 3 o x = 2») para poder comprobarla.');
    }
    Object.keys(bad).forEach(function (k) { doc.problems.push('«' + ex.label + '», paso ' + k + ': «' + displayText(lines[k].src) + '» no es equivalente a lo anterior.'); });
    eqWrong.forEach(function (x) { if (x.n >= 3) doc.problems.push('«' + ex.label + '»: la opción incorrecta «' + displayText(x.w.line.src) + '» parece correcta.'); });
    lines.forEach(function (l, k) {
      if (k < lines.length - 1 && !l.required.size) doc.problems.push('«' + ex.label + '», paso ' + k + ': no marca con {…} lo que se opera.');
    });
  }

  /* =====================================================================
     5. ACCIONES («¿Qué se hace ahora?»)
     ===================================================================== */
  var GENERIC = ['Juntar los términos con x', 'Juntar los números', 'Repartir (propiedad distributiva)', 'Quitar el paréntesis con el menos delante'];
  function autoAction(line) {
    var req = []; line.required.forEach(function (i) { req.push(line.units[i].node); });
    var srcs = line.sources.map(function (i) { return line.units[i].node; });
    if (srcs.length) {
      if (srcs.some(function (n) { return n.k === 'op' && n.t === '−'; })) return 'Quitar el paréntesis con el menos delante';
      if (srcs.every(function (n) { return n.k === 'op'; })) return 'Quitar el paréntesis';
      return 'Repartir (propiedad distributiva)';
    }
    if (req.some(function (n) { return n.k === 'pow'; })) return 'Desarrollar la potencia';
    if (req.some(function (n) { return n.k === 'frac'; })) return 'Operar con las fracciones';
    var fams = []; req.forEach(function (n) { if (n.k === 'term' && fams.indexOf(n.fam) < 0) fams.push(n.fam); });
    if (fams.length === 1) return fams[0] === 'num' ? 'Juntar los números' : 'Juntar los términos con ' + fams[0];
    if (fams.length > 1) return 'Juntar términos semejantes';
    return 'Operar';
  }
  function actionOf(line) { return line.action || autoAction(line); }
  function alsoValid(line, label) {
    var av = line.avail, pre = 'Juntar los términos con ';
    if (label === 'Juntar los números') return av.fams.has('num');
    if (label.indexOf(pre) === 0) return av.fams.has(label.slice(pre.length));
    if (label === 'Juntar términos semejantes') return av.fams.size > 0;
    if (label === 'Repartir (propiedad distributiva)') return av.rep;
    if (label === 'Quitar el paréntesis con el menos delante') return av.neg;
    return false;
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function actionOptions(line, ex, doc) {
    var correct = actionOf(line);
    var ds = line.distract.filter(function (d) { return d !== correct; });
    if (ds.length < 2) {
      var pool = [];
      ex.lines.forEach(function (l) { if (l !== line && l.required.size) pool.push(actionOf(l)); });
      pool = pool.concat(doc.pool.length ? doc.pool : GENERIC);
      var uniq = pool.filter(function (p, i) { return pool.indexOf(p) === i; });
      shuffle(uniq).forEach(function (p) {
        if (ds.length >= 3 || p === correct || ds.indexOf(p) >= 0 || alsoValid(line, p)) return;
        ds.push(p);
      });
      if (ds.length < 2) ds.push(ex.isEq ? 'Ya está resuelta' : 'Ya no se puede seguir');
    }
    return shuffle([{ label: correct, ok: true }].concat(ds.slice(0, 3).map(function (d) { return { label: d, ok: false }; })));
  }

  var nucleo = { parseDoc: parseDoc, buildLine: buildLine, displayText: displayText, actionOf: actionOf, evalSeq: evalSeq };

  /* =====================================================================
     6. CLI (Node): comprueba todos los :::cuaderno de las fichas
     ===================================================================== */
  nucleo.cli = function () {
    var fs = require('fs'), path = require('path');
    var A = path.join(__dirname, '..');
    var dirs = [path.join(A, 'fichas')];
    var mat = path.join(A, 'materias');
    if (fs.existsSync(mat)) fs.readdirSync(mat).forEach(function (m) { var d = path.join(mat, m, 'fichas'); if (fs.existsSync(d)) dirs.push(d); });
    var total = 0, malos = 0;
    dirs.forEach(function (d) {
      fs.readdirSync(d).filter(function (f) { return /\.md$/.test(f); }).forEach(function (f) {
        bloques(fs.readFileSync(path.join(d, f), 'utf8')).forEach(function (b) {
          total++;
          var doc = parseDoc(b.texto), pasos = 0;
          doc.examples.forEach(function (e) { pasos += e.lines.length; });
          var etiqueta = f + ' (línea ' + b.linea + ')' + (b.titulo ? ' «' + b.titulo + '»' : '');
          if (doc.problems.length) { malos++; console.log('✗ ' + etiqueta); doc.problems.forEach(function (p) { console.log('    ' + p); }); }
          else console.log('✓ ' + etiqueta + ': ' + doc.examples.length + ' ejemplos, ' + pasos + ' pasos');
        });
      });
    });
    console.log('\n' + total + ' cuadernos, ' + malos + ' con problemas.');
    if (malos) process.exitCode = 1;
  };
  function bloques(src) {
    var out = [], ls = src.split(/\r?\n/), dentro = null;
    ls.forEach(function (l, i) {
      var a = l.match(/^\s*:::\s*cuaderno\b\s*(.*)$/i);
      if (a && !dentro) { dentro = { titulo: a[1].trim(), linea: i + 1, ls: [] }; return; }
      if (dentro && /^\s*:::\s*$/.test(l)) { dentro.texto = dentro.ls.join('\n'); out.push(dentro); dentro = null; return; }
      if (dentro) dentro.ls.push(l);
    });
    return out;
  }
  nucleo.bloques = bloques;

  if (typeof document === 'undefined') { nucleo.montarTodo = function () {}; return nucleo; }

  /* =====================================================================
     7. DIBUJO (navegador)
     ===================================================================== */
  var FIXED = { num: '#9A5B25', 'x²': '#3B4FA3', x: '#2D6A4F' };
  var PALETTE = ['#7A4FA3', '#1F7A80', '#A3456E', '#6B7A2A', '#4A6FA5', '#8A6A1F'];
  var famColor = {}, palI = 0;
  function colorOf(f) { return FIXED[f] || famColor[f] || (famColor[f] = PALETTE[palI++ % PALETTE.length]); }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function renderLine(line, o) {
    o = o || {};
    var els = {}, expr = el('div', 'cv-expr');
    line.tree.forEach(function (n) { expr.appendChild(rn(n, line, o, els)); });
    return { expr: expr, els: els };
  }
  function rn(n, line, o, els) {
    var e;
    if (n.k === 'op') { e = el('span', 'cv-tok cv-op' + (n.t === '∨' ? ' cv-o' : ''), n.t === '∨' ? 'o' : n.t); if (o.marks && n.flip) e.classList.add('cv-flip'); }
    else if (n.k === 'term') {
      e = el('span', 'cv-tok cv-fam', n.t); var c = colorOf(n.fam);
      e.style.setProperty('--c', c); e.style.setProperty('--cb', rgba(c, 0.11)); e.style.setProperty('--cr', rgba(c, 0.32));
    }
    else if (n.k === 'coef') e = el('span', 'cv-tok cv-coef', n.t);
    else if (n.k === 'group') {
      e = el('span', 'cv-grp');
      var tall = n.items.some(function (c) { return c.k === 'frac' || c.k === 'root' || (c.k === 'pow' && c.base.k === 'frac'); });
      if (!n.hidden) e.appendChild(el('span', 'cv-br' + (tall ? ' cv-tall' : ''), n.open));
      n.items.forEach(function (c) { e.appendChild(rn(c, line, o, els)); });
      if (!n.hidden) e.appendChild(el('span', 'cv-br' + (tall ? ' cv-tall' : ''), n.close));
    }
    else if (n.k === 'frac') {
      e = el('span', 'cv-frac'); var a = el('span', 'cv-fnum'), b = el('span', 'cv-fden');
      a.appendChild(rn(n.num, line, o, els)); b.appendChild(rn(n.den, line, o, els));
      e.appendChild(a); e.appendChild(el('span', 'cv-fbar')); e.appendChild(b);
    }
    else if (n.k === 'pow') {
      e = el('span', 'cv-pow'); e.appendChild(rn(n.base, line, o, els));
      var x = el('span', 'cv-pexp'); n.exp.forEach(function (c) { x.appendChild(rn(c, line, o, els)); }); e.appendChild(x);
    }
    else if (n.k === 'root') {
      e = el('span', 'cv-root'); if (n.idx) e.appendChild(el('span', 'cv-ridx', n.idx));
      e.appendChild(el('span', 'cv-rsym', '√')); var bd = el('span', 'cv-rbody'); bd.appendChild(rn(n.body, line, o, els)); e.appendChild(bd);
    }
    if (o.marks && (n.k === 'term' || n.k === 'coef') && n.born) e.classList.add('cv-born');
    var k = line.index[n.id];
    if (k !== undefined) decorate(e, k, line, o, els);
    return e;
  }
  function decorate(e, k, line, o, els) {
    var u = line.units[k], n = u.node; els[k] = e;
    if (u.comp) e.classList.add('cv-cunit');
    if (o.marks && u.flip && n.k !== 'op') e.classList.add('cv-flip');
    if (o.showFocus) {
      if (u.focus) {
        e.classList.add(n.k === 'op' && n.t === '−' ? 'cv-negsrc' : 'cv-focus');
        if (o.onFocus) e.addEventListener('click', function (ev) { ev.stopPropagation(); o.onFocus(); });
      } else if (line.sources.some(function (s) { return line.targets[s].indexOf(k) >= 0; })) e.classList.add('cv-target');
    }
    if (o.select) {
      e.classList.add('cv-clk'); if (o.sel.has(k)) e.classList.add('cv-sel');
      e.addEventListener('click', function (ev) { ev.stopPropagation(); o.select(k, e); });
    }
    if (o.ok && o.ok.has(k)) e.classList.add('cv-okpick');
  }
  function drawArcs(wrap, els, line) {
    if (!line.sources.length) return;
    var cR = wrap.getBoundingClientRect(), NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'cv-arcs');
    line.sources.forEach(function (s) {
      var n = line.units[s].node, negative = (n.k === 'op' && n.t === '−') || n.prevNeg;
      var sR = els[s].getBoundingClientRect();
      var x1 = sR.left + sR.width / 2 - cR.left + wrap.scrollLeft, y1 = sR.top - cR.top + 2;
      line.targets[s].forEach(function (t, idx) {
        if (!els[t]) return;
        var tR = els[t].getBoundingClientRect();
        var x2 = tR.left + tR.width / 2 - cR.left + wrap.scrollLeft, y2 = tR.top - cR.top + 2;
        var h = Math.min(34, 16 + Math.abs(x2 - x1) * 0.14);
        var p = document.createElementNS(NS, 'path');
        p.setAttribute('d', 'M ' + x1 + ' ' + y1 + ' Q ' + (x1 + x2) / 2 + ' ' + (Math.min(y1, y2) - h) + ' ' + x2 + ' ' + y2);
        p.setAttribute('class', 'cv-arc' + (negative ? '' : ' cv-pos'));
        p.style.animationDelay = (idx * 0.2) + 's'; svg.appendChild(p);
      });
    });
    wrap.appendChild(svg);
  }

  /* =====================================================================
     8. WIDGET
     ===================================================================== */
  var esProfe = /^\/profe/.test(location.pathname) || !/^https?:$/.test(location.protocol);
  function tagFor(i, last) { return i === 0 ? 'Enunciado' : (i === last ? 'Resultado' : 'Paso ' + i); }
  function pastCls(step, i) { return step - i === 1 ? 'cv-past cv-near' : 'cv-past'; }

  function Widget(host, texto) {
    var W = this;
    W.doc = parseDoc(texto);
    W.ver = W.doc.examples.filter(function (e) { return e.mode === 'ver'; });
    W.prac = W.doc.examples.filter(function (e) { return e.mode === 'practicar'; });
    W.tab = W.ver.length ? 'ver' : 'practicar';
    W.vex = 0; W.pex = 0; W.askAction = false; W.colors = true;
    W.root = el('div', 'cv'); W.root.tabIndex = 0;
    W.root.innerHTML =
      '<div class="cv-bar"><div class="cv-tabs">' +
      (W.ver.length ? '<button type="button" data-t="ver">👁 Ver</button><button type="button" data-t="predecir">🤔 Predecir</button>' : '') +
      (W.prac.length ? '<button type="button" data-t="practicar">✍️ Practicar</button>' : '') +
      '</div><div class="cv-chips"><button type="button" class="cv-chip" data-c="accion" title="En Practicar, preguntar antes qué se hace">¿Qué se hace?</button>' +
      '<button type="button" class="cv-chip" data-c="color" title="Colores por familias de términos">Colores</button></div></div>' +
      '<div class="cv-picker"></div><div class="cv-warn" hidden></div><div class="cv-nb" aria-live="polite"></div>' +
      '<div class="cv-panel" hidden></div>' +
      '<div class="cv-ctrl"><button type="button" data-v="prev" title="Paso anterior (←)">‹</button><span class="cv-count"></span>' +
      '<button type="button" data-v="next" class="cv-main" title="Siguiente (→)">›</button><button type="button" data-v="reset" title="Empezar de nuevo">↺</button></div>';
    host.appendChild(W.root);
    W.nb = W.root.querySelector('.cv-nb'); W.panel = W.root.querySelector('.cv-panel');
    W.root.querySelector('.cv-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-t]'); if (b) { W.tab = b.dataset.t; W.reset(); W.render(); } });
    W.root.querySelector('.cv-chips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'accion') { W.askAction = !W.askAction; W.startPr(); }
      else W.colors = !W.colors;
      W.render();
    });
    W.root.querySelector('.cv-ctrl').addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]'); if (!b) return;
      var v = b.dataset.v;
      if (v === 'next') W.verNext(); else if (v === 'prev') W.verBack(); else { W.vs = 0; W.renderVer(); }
    });
    W.root.addEventListener('keydown', function (e) {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      var fwd = e.key === 'ArrowRight' || e.key === 'PageDown', back = e.key === 'ArrowLeft' || e.key === 'PageUp';
      if (!fwd && !back) return;
      if (W.tab === 'ver') { e.preventDefault(); if (fwd) W.verNext(); else W.verBack(); }
      else if (W.tab === 'predecir') { e.preventDefault(); if (fwd) W.pdSkip(); else W.pdBack(); }
    });
    W.reset(); W.render();
  }
  var P = Widget.prototype;
  P.curEx = function () { return this.tab === 'practicar' ? this.prac[this.pex] : this.ver[this.vex]; };
  P.reset = function () {
    this.vs = 0;
    this.pd = { step: 0, phase: 'action', opts: null, fb: null };
    this.pr = { step: 0, sel: new Set(), phase: 'select', errors: 0, fb: null, opts: null };
    this.startPd(); this.startPr();
  };
  P.row = function (ex, line, i, cls, o) {
    var row = el('div', 'cv-row ' + cls), wrap = el('div', 'cv-wrap');
    wrap.appendChild(el('span', 'cv-eq', i > 0 && !ex.isEq ? '=' : ''));
    var r = renderLine(line, o); wrap.appendChild(r.expr); row.appendChild(wrap);
    return { row: row, wrap: wrap, expr: r.expr, els: r.els };
  };
  P.note = function (tag, text) { var n = el('div', 'cv-note'); n.appendChild(el('span', 'cv-tag', tag)); if (text) n.appendChild(el('div', null, text)); return n; };
  P.hint = function (note, txt, fn) { var h = el('div', 'cv-hint', '→ ' + txt); h.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); note.appendChild(h); };
  P.scroll = function () {
    var a = this.nb.querySelector('.cv-next') || this.nb.querySelector('.cv-cur');
    if (!a || !this.tocado) return;
    var r = a.getBoundingClientRect();
    if (r.bottom > innerHeight - 20 || r.top < 60) a.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  P.render = function () {
    var W = this;
    W.root.querySelectorAll('.cv-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === W.tab); });
    var ch = W.root.querySelector('[data-c="accion"]');
    ch.hidden = W.tab !== 'practicar'; ch.classList.toggle('on', W.askAction); ch.textContent = '¿Qué se hace?: ' + (W.askAction ? 'sí' : 'no');
    var cc = W.root.querySelector('[data-c="color"]');
    cc.classList.toggle('on', W.colors); cc.textContent = 'Colores: ' + (W.colors ? 'sí' : 'no');
    W.root.classList.toggle('cv-nocolor', !W.colors);
    W.root.querySelector('.cv-ctrl').hidden = W.tab !== 'ver';
    W.panel.hidden = W.tab === 'ver';
    var warn = W.root.querySelector('.cv-warn');
    warn.hidden = !(esProfe && W.doc.problems.length);
    if (!warn.hidden) { warn.innerHTML = ''; warn.appendChild(el('b', null, '⚠ Revisión automática (solo lo ves tú)')); W.doc.problems.forEach(function (p) { warn.appendChild(el('div', null, p)); }); }

    var lista = W.tab === 'practicar' ? W.prac : W.ver, cur = W.tab === 'practicar' ? W.pex : W.vex;
    var pk = W.root.querySelector('.cv-picker'); pk.innerHTML = '';
    pk.hidden = lista.length < 2;
    lista.forEach(function (ex, i) {
      var b = el('button', 'cv-pick' + (i === cur ? ' on' : '')); b.type = 'button';
      b.appendChild(el('span', null, ex.label)); b.appendChild(el('span', 'cv-pf', ex.formula));
      b.addEventListener('click', function () { if (W.tab === 'practicar') W.pex = i; else W.vex = i; W.reset(); W.render(); });
      pk.appendChild(b);
    });
    if (!W.curEx()) { W.nb.innerHTML = ''; return; }
    if (W.tab === 'ver') W.renderVer(); else if (W.tab === 'predecir') W.renderPd(); else W.renderPr();
  };

  /* ----- VER ----- */
  P.verNext = function () { this.tocado = true; if (this.vs < this.curEx().lines.length - 1) { this.vs++; this.renderVer(); } };
  P.verBack = function () { this.tocado = true; if (this.vs > 0) { this.vs--; this.renderVer(); } };
  P.renderVer = function () {
    var W = this, ex = W.curEx(), last = ex.lines.length - 1;
    W.root.querySelector('.cv-count').textContent = (W.vs + 1) + ' / ' + (last + 1);
    W.nb.innerHTML = '';
    for (var i = 0; i <= W.vs; i++) (function (i) {
      var line = ex.lines[i], cur = i === W.vs;
      var r = W.row(ex, line, i, cur ? 'cv-cur' : pastCls(W.vs, i) + ' cv-back', { marks: cur, showFocus: cur && i < last, onFocus: function () { W.verNext(); } });
      if (cur && i === last) r.expr.classList.add('cv-final');
      var note = W.note(tagFor(i, last), line.note);
      if (cur && i < last) W.hint(note, line.required.size ? 'Ahora: ' + actionOf(line) : 'Siguiente', function () { W.verNext(); });
      if (!cur) r.row.addEventListener('click', function () { W.vs = i; W.renderVer(); });
      r.row.appendChild(note); W.nb.appendChild(r.row);
      if (cur && i < last) requestAnimationFrame(function () { drawArcs(r.wrap, r.els, line); });
    })(i);
    W.scroll();
  };

  /* ----- PREDECIR ----- */
  P.startPd = function () {
    var ex = this.ver[this.vex]; if (!ex) return;
    var p = this.pd, line = ex.lines[p.step], last = ex.lines.length - 1;
    p.fb = null; p.opts = null;
    p.phase = p.step >= last ? 'done' : (line.required.size ? 'action' : 'think');
    if (p.phase === 'action') p.opts = actionOptions(line, ex, this.doc);
  };
  P.pdReveal = function () { this.tocado = true; this.pd.step++; this.startPd(); this.renderPd(); };
  P.pdBack = function () { if (this.pd.step > 0) { this.pd.step--; this.pd.phase = 'think'; this.pd.fb = null; this.renderPd(); } };
  P.pdSkip = function () { if (this.pd.phase === 'action') { this.pd.phase = 'think'; this.pd.fb = null; this.renderPd(); } else if (this.pd.phase === 'think') this.pdReveal(); };
  P.renderPd = function () {
    var W = this, ex = W.curEx(), p = W.pd, last = ex.lines.length - 1, arcs = null;
    W.nb.innerHTML = '';
    for (var i = 0; i <= p.step; i++) {
      var line = ex.lines[i], cur = i === p.step, think = cur && p.phase === 'think';
      var r = W.row(ex, line, i, cur ? 'cv-cur' : pastCls(p.step, i), { marks: cur, showFocus: think, onFocus: function () { W.pdReveal(); } });
      if (cur && i === last) r.expr.classList.add('cv-final');
      var note = W.note(tagFor(i, last), line.note);
      if (think && line.required.size) note.appendChild(el('div', 'cv-hint', 'Se opera: ' + actionOf(line)));
      r.row.appendChild(note); W.nb.appendChild(r.row);
      if (think) arcs = { r: r, line: line };
    }
    if (p.phase === 'think') {
      var nr = W.row(ex, ex.lines[p.step + 1], p.step + 1, 'cv-next', {});
      nr.expr.classList.add('cv-veiled');
      var n2 = W.note('¿Qué sale?', 'Pensadlo (o escribidlo en la pizarrita) antes de destapar.');
      W.hint(n2, 'Destapar', function () { W.pdReveal(); });
      nr.row.appendChild(n2); nr.row.addEventListener('click', function () { W.pdReveal(); });
      W.nb.appendChild(nr.row);
    }
    if (arcs) requestAnimationFrame(function () { drawArcs(arcs.r.wrap, arcs.r.els, arcs.line); });
    W.panelPd(); W.scroll();
  };
  P.btns = function () {
    var box = el('div', 'cv-btns');
    box.add = function (t, fn, pri) { var b = el('button', 'cv-btn' + (pri ? ' cv-pri' : ''), t); b.type = 'button'; b.addEventListener('click', fn); box.appendChild(b); };
    return box;
  };
  P.panelPd = function () {
    var W = this, ex = W.curEx(), p = W.pd, line = ex.lines[p.step], b = W.btns();
    W.panel.innerHTML = '';
    if (p.phase === 'done') {
      W.panel.appendChild(el('div', 'cv-done', '¡Terminado!'));
      b.add('Otra vez', function () { W.pd.step = 0; W.startPd(); W.renderPd(); });
      if (W.vex < W.ver.length - 1) b.add('Siguiente ejemplo', function () { W.vex++; W.reset(); W.render(); }, true);
      W.panel.appendChild(b); return;
    }
    if (p.phase === 'action') {
      W.acciones(p, line, function () { p.phase = 'think'; p.fb = { cls: 'ok', msg: '¡Eso es! Mirad qué se opera (resaltado). ¿Qué sale?' }; W.renderPd(); }, function () { W.panelPd(); });
      b.add('Saltar', function () { W.pdSkip(); });
    } else {
      W.panel.appendChild(el('div', 'cv-instr', line.required.size ? '¿Qué sale al operar lo resaltado?' : '¿Cómo queda?'));
      b.add('Destapar', function () { W.pdReveal(); }, true);
    }
    if (p.step > 0) b.add('Paso anterior', function () { W.pdBack(); });
    W.panel.appendChild(b);
    if (p.fb) W.panel.appendChild(el('div', 'cv-fb cv-' + p.fb.cls, p.fb.msg));
  };
  P.acciones = function (p, line, onOk, rerender) {
    var W = this;
    W.panel.appendChild(el('div', 'cv-instr', '¿Qué se hace ahora?'));
    var box = el('div', 'cv-opts');
    p.opts.forEach(function (op) {
      var b = el('button', 'cv-opt' + (op.tried ? ' cv-wrong' : ''), op.label); b.type = 'button';
      b.addEventListener('click', function () {
        if (op.tried) return;
        if (op.ok) { onOk(); return; }
        op.tried = true; if ('errors' in p) p.errors++;
        p.fb = { cls: 'ko', msg: 'Eso no es lo que toca ahora.' + (line.hint ? ' Pista: ' + line.hint : '') };
        rerender();
      });
      box.appendChild(b);
    });
    W.panel.appendChild(box);
  };

  /* ----- PRACTICAR ----- */
  P.startPr = function () {
    var ex = this.prac[this.pex]; if (!ex) return;
    var p = this.pr, line = ex.lines[p.step], last = ex.lines.length - 1;
    p.sel = new Set(); p.fb = null; p.opts = null;
    if (p.step >= last) p.phase = 'done';
    else if (!line.required.size) p.phase = 'order';
    else if (this.askAction) { p.phase = 'action'; p.opts = actionOptions(line, ex, this.doc); }
    else p.phase = 'select';
  };
  P.prNext = function () { this.tocado = true; this.pr.step++; this.startPr(); this.renderPr(); };
  P.prCheck = function () {
    var W = this, p = W.pr, ex = W.curEx(), line = ex.lines[p.step], req = line.required;
    var missing = 0, extra = 0;
    req.forEach(function (i) { if (!p.sel.has(i)) missing++; });
    p.sel.forEach(function (i) { if (!req.has(i)) extra++; });
    if (!missing && !extra) {
      var next = ex.lines[p.step + 1];
      if (next.wrong.length) {
        p.phase = 'choose';
        p.opts = shuffle([{ ok: true, line: next }].concat(next.wrong.map(function (w) { return { ok: false, line: w.line, why: w.why }; })));
        p.fb = { cls: 'ok', msg: '¡Eso es! Ahora, ¿qué sale al operarlos?' };
        W.renderPr();
      } else W.prNext();
      return;
    }
    p.errors++;
    p.fb = { cls: 'ko', msg: !p.sel.size ? 'Selecciona primero algún elemento.' : (missing && extra ? 'No son esos. Revisa la selección.' : (missing ? 'Vas bien, pero te falta algún elemento.' : 'Sobra algún elemento.')) };
    W.panelPr();
  };
  P.renderPr = function () {
    var W = this, ex = W.curEx(), p = W.pr, last = ex.lines.length - 1, arcs = null;
    W.nb.innerHTML = '';
    for (var i = 0; i <= p.step; i++) {
      var line = ex.lines[i], cur = i === p.step, o = { marks: cur };
      if (cur && p.phase === 'select') { o.sel = p.sel; o.select = function (k, e) { if (p.sel.has(k)) p.sel.delete(k); else p.sel.add(k); e.classList.toggle('cv-sel'); }; }
      if (cur && p.phase === 'choose') o.ok = line.required;
      var r = W.row(ex, line, i, cur ? 'cv-cur' : pastCls(p.step, i), o);
      if (cur && i === last) r.expr.classList.add('cv-final');
      r.row.appendChild(W.note(tagFor(i, last), line.note));
      W.nb.appendChild(r.row);
      if (cur && p.phase === 'choose') arcs = { r: r, line: line };
    }
    if (arcs) requestAnimationFrame(function () { drawArcs(arcs.r.wrap, arcs.r.els, arcs.line); });
    W.panelPr(); W.scroll();
  };
  P.panelPr = function () {
    var W = this, p = W.pr, ex = W.curEx(), line = ex.lines[p.step], b = W.btns();
    W.panel.innerHTML = '';
    if (p.phase === 'done') {
      W.panel.appendChild(el('div', 'cv-done', p.errors === 0 ? '¡Perfecto, sin fallos!' : '¡Hecho! Fallos por el camino: ' + p.errors));
      b.add('Repetir', function () { W.reset(); W.render(); });
      if (W.pex < W.prac.length - 1) b.add('Siguiente ejercicio', function () { W.pex++; W.reset(); W.render(); }, true);
      W.panel.appendChild(b); return;
    }
    if (p.phase === 'order') { W.panel.appendChild(el('div', 'cv-instr', 'En este paso solo se reordena.')); b.add('Siguiente', function () { W.prNext(); }, true); W.panel.appendChild(b); return; }
    if (p.phase === 'action') {
      W.acciones(p, line, function () { p.phase = 'select'; p.opts = null; p.fb = { cls: 'ok', msg: '¡Eso es! Ahora toca lo que se opera.' }; W.renderPr(); }, function () { W.panelPr(); });
    } else if (p.phase === 'select') {
      W.panel.appendChild(el('div', 'cv-instr', 'Toca lo que se opera entre sí en este paso.'));
      b.add('Comprobar', function () { W.prCheck(); }, true);
      b.add('Pista', function () { p.fb = { cls: 'info', msg: line.hint || 'Busca un número o un signo delante de un paréntesis, o términos de la misma familia.' }; W.panelPr(); });
      b.add('Borrar selección', function () { p.sel = new Set(); p.fb = null; W.renderPr(); });
      W.panel.appendChild(b);
    } else {
      W.panel.appendChild(el('div', 'cv-instr', '¿Qué sale?'));
      var box = el('div', 'cv-opts');
      p.opts.forEach(function (op) {
        var ob = el('button', 'cv-opt' + (op.tried ? ' cv-wrong' : '')); ob.type = 'button';
        ob.appendChild(renderLine(op.line).expr);
        ob.addEventListener('click', function () {
          if (op.tried) return;
          if (op.ok) { W.prNext(); return; }
          op.tried = true; p.errors++; p.fb = { cls: 'ko', msg: op.why || 'No es eso. Vuelve a probar.' }; W.panelPr();
        });
        box.appendChild(ob);
      });
      W.panel.appendChild(box);
    }
    if (p.fb) W.panel.appendChild(el('div', 'cv-fb cv-' + p.fb.cls, p.fb.msg));
  };

  /* =====================================================================
     9. ESTILOS (se inyectan una vez; usan los colores de la web si existen)
     ===================================================================== */
  var CSS = [
    '.cv{--cv-papel:var(--papel,#fff);--cv-tinta:var(--tinta,#26231F);--cv-suave:var(--tinta-suave,#645E55);--cv-linea:var(--linea,#ECE9E0);--cv-neg:#C04A3B;--cv-negb:rgba(192,74,59,.13);--cv-negr:rgba(192,74,59,.55);--cv-ok:#2D6A4F;--cv-azul:#3B4FA3;outline:none;font-size:1rem}',
    '.cv button{font:inherit;cursor:pointer}',
    '.cv-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:.2rem 0 .6rem}',
    '.cv-tabs{display:inline-flex;background:color-mix(in srgb,var(--cv-tinta) 7%,transparent);border-radius:999px;padding:3px}',
    '.cv-tabs button{border:none;background:transparent;padding:5px 13px;border-radius:999px;font-weight:600;font-size:.86rem;color:var(--cv-suave)}',
    '.cv-tabs button.on{background:var(--cv-papel);color:var(--cv-tinta);box-shadow:0 2px 8px rgba(0,0,0,.1)}',
    '.cv-chips{display:flex;gap:6px}',
    '.cv-chip{border:1px solid var(--cv-linea);background:transparent;color:var(--cv-suave);padding:4px 10px;border-radius:999px;font-size:.78rem}',
    '.cv-chip.on{border-color:var(--cv-suave);color:var(--cv-tinta)}',
    '.cv-picker{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:.5rem}',
    '.cv-pick{border:1px solid var(--cv-linea);background:transparent;color:var(--cv-suave);padding:5px 11px;border-radius:999px;font-size:.82rem;display:inline-flex;gap:7px;align-items:center}',
    '.cv-pick.on{background:var(--cv-tinta);color:var(--cv-papel);border-color:var(--cv-tinta)}',
    '.cv-pf{font-family:Cambria,Georgia,serif;opacity:.9}',
    '.cv-warn{background:#FFF1EE;border:1px solid var(--cv-negr);color:#8E2F23;border-radius:10px;padding:8px 12px;font-size:.85rem;margin-bottom:.6rem}',
    '.cv-nb{display:flex;flex-direction:column;gap:2px}',
    '.cv-row{display:grid;grid-template-columns:1fr;gap:6px;padding:8px 12px;border-radius:14px;position:relative}',
    '@media(min-width:760px){.cv-row{grid-template-columns:minmax(0,1.5fr) minmax(0,.7fr);align-items:center;gap:20px}}',
    '.cv-past{opacity:.5}.cv-near{opacity:.72}.cv-back{cursor:pointer}.cv-back:hover{opacity:.9}',
    '.cv-cur{background:var(--cv-papel);border:1px solid var(--cv-linea);box-shadow:0 8px 24px rgba(0,0,0,.06);margin:6px 0;animation:cvIn .45s cubic-bezier(.22,1,.36,1) both}',
    '.cv-next{border:1.5px dashed var(--cv-linea);cursor:pointer;margin-bottom:6px}',
    '@keyframes cvIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
    '.cv-wrap{position:relative;display:flex;align-items:center;min-height:44px;overflow-x:auto;padding:6px 4px;scrollbar-width:none}',
    '.cv-cur .cv-wrap{padding-top:32px}',
    '.cv-wrap::-webkit-scrollbar{display:none}',
    '.cv-eq{font-family:Cambria,Georgia,serif;color:var(--cv-suave);font-size:1.3em;margin-right:10px;min-width:12px;opacity:.6}',
    '.cv-expr{font-family:Cambria,"Cambria Math",Georgia,serif;font-size:1.55em;display:inline-flex;align-items:center;white-space:nowrap;gap:2px;position:relative}',
    '.cv-past .cv-expr{font-size:1.15em}',
    '.cv-tok{display:inline-block;padding:1px 5px;border-radius:7px;position:relative;transition:transform .3s,box-shadow .3s}',
    '.cv-op{padding:1px 3px;color:var(--cv-suave)}',
    '.cv-o{padding:1px 12px;font-family:inherit;font-size:.72em;font-style:italic}',
    '.cv-fam{color:var(--c);background:var(--cb);box-shadow:inset 0 0 0 1px var(--cr)}',
    '.cv-nocolor .cv-fam{color:var(--cv-tinta);background:transparent;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--cv-tinta) 18%,transparent)}',
    '.cv-br{color:var(--cv-suave);padding:0 1px;display:inline-block}.cv-tall{font-size:1.75em;line-height:1;font-weight:300}',
    '.cv-grp,.cv-frac,.cv-pow,.cv-root,.cv-fnum,.cv-fden,.cv-rbody,.cv-pexp{display:inline-flex;align-items:center}',
    '.cv-frac{flex-direction:column;margin:0 4px;font-size:.84em}.cv-fnum,.cv-fden{justify-content:center;padding:0 2px}',
    '.cv-fbar{align-self:stretch;border-top:1.6px solid currentColor;margin:3px 0;color:var(--cv-tinta)}',
    '.cv-frac .cv-tok{padding:1px 4px}',
    '.cv-pow{align-items:flex-start}.cv-pexp{font-size:.6em;margin-top:-.5em;margin-left:1px}.cv-pexp .cv-tok{padding:0 2px}.cv-pexp .cv-fam{background:none;box-shadow:none}',
    '.cv-rsym{font-size:1.3em;line-height:1;color:var(--cv-suave)}.cv-rbody{border-top:1.6px solid var(--cv-suave);padding:3px 3px 0;margin-top:3px}.cv-ridx{font-size:.5em;align-self:flex-start;margin-right:-5px}',
    '.cv-cunit{border-radius:9px;padding:2px 3px;position:relative;transition:transform .3s,box-shadow .3s}',
    '.cv-op.cv-flip{color:var(--cv-neg);font-weight:700}',
    '.cv-fam.cv-flip{box-shadow:inset 0 0 0 1px var(--cr),0 0 0 2px var(--cv-negr);animation:cvFlash .9s both}',
    '.cv-coef.cv-flip,.cv-cunit.cv-flip{box-shadow:0 0 0 2px var(--cv-negr);animation:cvFlash .9s both}',
    '@keyframes cvFlash{0%{transform:scale(1.15)}100%{transform:scale(1)}}',
    '.cv-born{animation:cvBloom .55s cubic-bezier(.22,1,.36,1) both}',
    '@keyframes cvBloom{0%{opacity:0;transform:scale(.84) translateY(6px)}100%{opacity:1;transform:none}}',
    '.cv-focus{cursor:pointer;font-weight:600;box-shadow:0 0 0 2px color-mix(in srgb,var(--cv-tinta) 25%,transparent),0 6px 14px rgba(0,0,0,.08)!important;transform:translateY(-2px);animation:cvBreath 2.1s ease-in-out infinite}',
    '@keyframes cvBreath{0%,100%{transform:translateY(-2px)}50%{transform:translateY(-3.5px) scale(1.03)}}',
    '.cv-negsrc{cursor:pointer;color:var(--cv-neg)!important;background:var(--cv-negb);font-weight:700;box-shadow:0 0 0 2px var(--cv-negr);animation:cvPulse 1.8s ease-in-out infinite}',
    '@keyframes cvPulse{0%,100%{box-shadow:0 0 0 2px var(--cv-negr)}50%{box-shadow:0 0 0 5px rgba(192,74,59,.14)}}',
    '.cv-target{font-weight:600}',
    '.cv-clk{cursor:pointer}.cv-clk:hover{outline:2px dashed color-mix(in srgb,var(--cv-tinta) 30%,transparent);outline-offset:1px}',
    '.cv-sel{outline:3px solid var(--cv-tinta)!important;outline-offset:1px;transform:translateY(-3px)}',
    '.cv-okpick{outline:3px solid var(--cv-ok)!important;outline-offset:1px;transform:translateY(-3px)}',
    '.cv-veiled *{visibility:hidden}',
    '.cv-veiled::after{content:"¿ … ?";position:absolute;inset:-4px;display:flex;align-items:center;justify-content:center;border-radius:10px;background:repeating-linear-gradient(45deg,color-mix(in srgb,var(--cv-tinta) 5%,transparent) 0 8px,color-mix(in srgb,var(--cv-tinta) 9%,transparent) 8px 16px);color:var(--cv-suave)}',
    '.cv-final{padding:5px 12px;border-radius:12px;border:1.5px solid var(--cv-ok)}',
    '.cv-arcs{position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;overflow:visible}',
    '.cv-arc{fill:none;stroke:var(--cv-neg);stroke-width:1.75;stroke-linecap:round;stroke-dasharray:160;stroke-dashoffset:160;animation:cvDraw .85s forwards;opacity:.8}',
    '.cv-arc.cv-pos{stroke:var(--cv-azul)}@keyframes cvDraw{to{stroke-dashoffset:0}}',
    '.cv-note{font-size:.88rem;color:var(--cv-suave);border-left:2px solid var(--cv-linea);padding-left:12px;line-height:1.45}',
    '.cv-cur .cv-note{color:var(--cv-tinta);border-left-color:var(--cv-suave)}',
    '.cv-tag{display:block;font-size:.66rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--cv-suave);opacity:.8;margin-bottom:2px}',
    '.cv-hint{display:inline-block;margin-top:6px;font-size:.8rem;color:var(--cv-azul);cursor:pointer;font-weight:600}',
    '.cv-panel{margin-top:10px;padding:12px 14px;border-radius:14px;background:var(--cv-papel);border:1px solid var(--cv-linea)}',
    '.cv-instr{font-weight:600;margin-bottom:8px}',
    '.cv-btns{display:flex;flex-wrap:wrap;gap:8px}',
    '.cv-btn{border:1px solid var(--cv-linea);background:transparent;color:var(--cv-tinta);padding:6px 13px;border-radius:10px;font-weight:600;font-size:.86rem}',
    '.cv-pri{background:var(--cv-tinta);color:var(--cv-papel);border-color:var(--cv-tinta)}',
    '.cv-opts{display:flex;flex-direction:column;gap:7px;margin-bottom:8px}',
    '.cv-opt{text-align:left;border:1px solid var(--cv-linea);background:transparent;color:var(--cv-tinta);border-radius:12px;padding:7px 12px;font-size:.95rem}',
    '.cv-opt:hover{border-color:var(--cv-suave)}',
    '.cv-opt.cv-wrong{opacity:.45;border-color:var(--cv-neg);cursor:default;text-decoration:line-through}',
    '.cv-opt .cv-expr{font-size:1.2em}',
    '.cv-fb{margin-top:8px;font-size:.9rem;padding:7px 11px;border-radius:10px}',
    '.cv-ok{background:rgba(45,106,79,.12);color:var(--cv-ok)}.cv-ko{background:var(--cv-negb);color:var(--cv-neg)}.cv-info{background:rgba(59,79,163,.1);color:var(--cv-azul)}',
    '.cv-done{font-family:Cambria,Georgia,serif;font-size:1.15rem;margin-bottom:8px}',
    '.cv-ctrl{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:8px}',
    '.cv-ctrl button{width:36px;height:36px;border-radius:50%;border:1px solid var(--cv-linea);background:transparent;color:var(--cv-tinta);font-size:1.1rem}',
    '.cv-ctrl .cv-main{background:var(--cv-tinta);color:var(--cv-papel);border-color:var(--cv-tinta)}',
    '.cv-count{font-size:.8rem;color:var(--cv-suave);min-width:44px;text-align:center}',
    '.cuaderno-vivo.cv-montado>.cv-estatico{display:none}',
    '@media print{.cuaderno-vivo .cv{display:none}.cuaderno-vivo>.cv-estatico{display:block!important}}'
  ].join('\n');

  function montar(host) {
    if (host.classList.contains('cv-montado')) return;
    var texto = host.getAttribute('data-fuente') || '';
    host.classList.add('cv-montado');
    try { host._cv = new Widget(host, texto); }
    catch (e) { host.classList.remove('cv-montado'); console.error('[Cuaderno vivo]', e); }
  }
  function montarTodo() {
    var ir = function () {
      var hs = document.querySelectorAll('.cuaderno-vivo[data-fuente]');
      if (!hs.length) return;
      if (!document.getElementById('cv-estilos')) { var st = document.createElement('style'); st.id = 'cv-estilos'; st.textContent = CSS; document.head.appendChild(st); }
      hs.forEach(montar);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ir); else ir();
    var t; addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(function () { document.querySelectorAll('.cuaderno-vivo.cv-montado').forEach(function (h) { if (h._cv && h._cv.tab !== 'practicar') h._cv.render(); }); }, 200);
    });
  }
  nucleo.montarTodo = montarTodo;
  nucleo.montar = montar;
  return nucleo;
});
