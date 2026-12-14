// MMM LED — Control: 📖 Biblia en grande (1.11.0) · textos del culto guardados (1.13.3)
// Ventana casi a pantalla completa: libro → capítulo → versículo → LED. Pensada para el lápiz y la pantalla táctil.
// Usa lo que ya tiene el Control: bib, biblias, verDe, capitulo, proyectarVerso, guardarBib, pintarTodo, irACita, cambiar.
(function () {
  // grupos de los 66 libros, con su color
  var G = [['Ley', 5, '#f0a35c'], ['Históricos', 12, '#e6c86a'], ['Poéticos', 5, '#b8a4ff'], ['Profetas mayores', 5, '#ff8fa3'], ['Profetas menores', 12, '#ffb3c4'],
    ['Evangelios', 4, '#d4f55c'], ['Hechos', 1, '#9ee6b0'], ['Cartas de Pablo', 13, '#8ec5ff'], ['Cartas generales', 8, '#7fd6e6'], ['Apocalipsis', 1, '#c9a7ff']];
  var colores = []; G.forEach(function (g) { for (var i = 0; i < g[1]; i++) colores.push(g[2]); });
  var paso = 'libros', vista = { l: null, c: null }, ultimoV = null, pedido = 0;
  var h = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (id) { return document.getElementById(id); };

  function armar() {
    if ($('bgVelo')) return;
    var d = document.createElement('div');
    d.id = 'bgVelo'; d.className = 'oculto'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Biblia en grande');
    d.innerHTML =
      '<div class="bg-ven">' +
      '<section class="bg-izq">' +
      '<div class="bg-cab"><nav class="bg-migas" id="bgMigas"></nav>' +
      '<input id="bgCita" type="search" placeholder="Cita: Juan 3:16" autocomplete="off">' +
      '<select id="bgVer" title="Biblia"></select>' +
      '<button type="button" class="bg-cerrar" id="bgCerrar" aria-label="Cerrar" title="Cerrar (Esc)">✕</button></div>' +
      '<div class="bg-cont" id="bgCont"></div>' +
      '</section>' +
      '<aside class="bg-der">' +
      '<div class="bg-tit"><span class="bg-punto"></span>En la pantalla LED</div>' +
      '<div class="bg-led"><iframe id="bgLed" title="Vista de la pantalla LED"></iframe></div>' +
      '<div class="bg-flechas"><button type="button" id="bgAnt">‹ Anterior</button><button type="button" class="prim" id="bgSig">Siguiente ›</button></div>' +
      '<button type="button" id="bgQuitar">✖ Quitar de la LED</button>' +
      '<section class="bg-textos" aria-label="Textos del culto">' +
      '<div class="bg-tit2"><b>Textos del culto</b><span id="bgTxtN"></span><button type="button" id="bgTxtVaciar" title="Borrar toda la lista">Vaciar</button></div>' +
      '<form id="bgTxtForm" autocomplete="off"><input id="bgTxtCita" placeholder="Romanos 8:28-30; Salmo 23" aria-label="Citas para guardar">' +
      '<input id="bgTxtQuien" placeholder="Quién lo lee (opcional)" aria-label="Quién lo lee"><button type="submit" class="prim" title="Guardar en la lista">＋</button></form>' +
      '<button type="button" id="bgTxtEste">☆ Guardar el versículo que está en la LED</button>' +
      '<ol id="bgTxtLista"></ol>' +
      '</section>' +
      '<p class="bg-ayuda"><kbd>→</kbd> siguiente · <kbd>←</kbd> anterior · <kbd>Esc</kbd> volver un paso</p>' +
      '</aside></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d) cerrar(); });
    $('bgCerrar').onclick = cerrar;
    $('bgMigas').onclick = function (e) {
      var b = e.target.closest('[data-ir]'); if (!b) return;
      paso = b.dataset.ir; if (paso === 'libros') vista.c = null; if (paso === 'caps') vista.c = null; pintar();
    };
    $('bgVer').onchange = function () {
      bib.ver = $('bgVer').value; if (bib.ver2 === bib.ver) bib.ver2 = '';
      var b = verDe(bib.ver); if (vista.l != null && b && vista.l >= b.libros.length) { vista.l = null; vista.c = null; paso = 'libros'; }
      guardarBib(); pintarTodo(); pintar();
    };
    $('bgCita').onkeydown = function (e) {
      if (e.key !== 'Enter') return;
      var av = $('aviso'); if (av) av.className = '';
      irACita($('bgCita').value); // la misma búsqueda del panel: mueve bib y, si trae versículo, lo proyecta
      av = $('aviso'); if (av && /error/.test(av.className)) return; // cita mal escrita: el aviso ya lo dice
      vista.l = bib.l; vista.c = bib.c; paso = 'vers'; ultimoV = bib.v; $('bgCita').value = ''; pintar();
    };
    $('bgCont').onclick = function (e) {
      var a = e.target.closest('[data-l]'); if (a) { vista.l = +a.dataset.l; vista.c = null; paso = 'caps'; return pintar(); }
      var c = e.target.closest('[data-c]'); if (c) { vista.c = +c.dataset.c; paso = 'vers'; ultimoV = null; return pintar(); }
      // 1.14.3: el ＋ de cada versículo lo guarda en "Textos del culto" sin ponerlo en la LED
      var g = e.target.closest('[data-g]'); if (g) { e.stopPropagation(); return guardarVerso(+g.dataset.g); }
      var v = e.target.closest('[data-v]'); if (v) proyectar(+v.dataset.v);
    };
    $('bgSig').onclick = function () { mover(1); };
    $('bgAnt').onclick = function () { mover(-1); };
    $('bgQuitar').onclick = function () { ultimoV = null; marcar(); $('btnLimpiar').click(); };
    // ----- textos del culto: se guardan antes y se ponen en la LED cuando cada hermano lee -----
    $('bgTxtForm').onsubmit = function (e) {
      e.preventDefault();
      var partes = $('bgTxtCita').value.split(/\s*[;\n]\s*|,\s*(?=\d?\s*[^\d\s,])/).filter(function (x) { return x.trim(); });
      if (!partes.length) return $('bgTxtCita').focus();
      var quien = $('bgTxtQuien').value.trim().slice(0, 40), malas = [];
      partes.forEach(function (p) {
        var r = leerCita(p);
        if (typeof r === 'string') malas.push(r);
        else textos.push(Object.assign(r, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), quien: quien, leido: false }));
      });
      guardarTextos(); pintarTextos();
      if (malas.length) { aviso(malas.join(' · '), true); $('bgTxtCita').value = malas.length === partes.length ? $('bgTxtCita').value : ''; }
      else { $('bgTxtCita').value = ''; $('bgTxtQuien').value = ''; aviso(partes.length > 1 ? partes.length + ' textos guardados ✔' : 'Texto guardado ✔'); }
      $('bgTxtCita').focus();
    };
    $('bgTxtEste').onclick = function () {
      var e = estado.biblia;
      if (estado.modo !== 'biblia' || !e || e.v == null) return aviso('Primero pon un versículo en la LED.', true);
      textos.push({ id: Date.now().toString(36), l: e.l, c: e.c, v1: e.v, v2: e.v, quien: $('bgTxtQuien').value.trim().slice(0, 40), leido: false });
      $('bgTxtQuien').value = ''; guardarTextos(); pintarTextos(); aviso('Texto guardado ✔');
    };
    $('bgTxtVaciar').onclick = function () {
      if (!textos.length || !confirm('¿Borrar todos los textos del culto?')) return;
      textos = []; activo = null; guardarTextos(); pintarTextos(); marcar();
    };
    $('bgTxtLista').onclick = function (e) {
      var li = e.target.closest('[data-t]'); if (!li) return;
      var i = textos.findIndex(function (x) { return x.id === li.dataset.t; }); if (i < 0) return;
      var act = e.target.closest('[data-acc]');
      if (act && act.dataset.acc === 'quitar') { if (activo === textos[i].id) activo = null; textos.splice(i, 1); }
      else if (act && act.dataset.acc === 'subir' && i > 0) textos.splice(i - 1, 0, textos.splice(i, 1)[0]);
      else if (act && act.dataset.acc === 'bajar' && i < textos.length - 1) textos.splice(i + 1, 0, textos.splice(i, 1)[0]);
      else if (!act) return ponerTexto(textos[i]);
      guardarTextos(); pintarTextos(); marcar();
    };
    // las flechas y Esc se quedan en esta ventana mientras está abierta
    document.addEventListener('keydown', function (e) {
      if (d.classList.contains('oculto')) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); } return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); mover(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); mover(-1); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (paso === 'vers') { paso = 'caps'; pintar(); } else if (paso === 'caps') { paso = 'libros'; pintar(); } else cerrar(); }
    }, true);
  }

  // ----- textos del culto (se guardan en esta PC, hasta que se vacía la lista) -----
  var textos = (function () { try { return JSON.parse(localStorage.getItem('textosCulto')) || []; } catch (e) { return []; } })(), activo = null;
  function guardarTextos() { try { localStorage.setItem('textosCulto', JSON.stringify(textos)); } catch (e) {} }
  // «Romanos 8:28-30», «1 Co 13:4», «Salmo 23» → { l, c, v1, v2 }  (o el error en palabras)
  function leerCita(t) {
    var m = /^\s*(\d?)\s*([^\d]+?)\s*(\d+)(?:(?:\s*[:.,]\s*|\s+)(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/.exec(t || '');
    if (!m) return '«' + t.trim() + '»: escríbela así: Juan 3:16';
    var b = verDe(bib.ver); if (!b) return 'Las Biblias todavía se están cargando';
    var q = normalizar((m[1] || '') + m[2]).replace(/[\s.]+/g, '');
    var l = b.libros.findIndex(function (x) { return normalizar(x.n).replace(/\s+/g, '').indexOf(q) === 0; });
    if (l < 0) return 'No encontré el libro «' + m[2].trim() + '»';
    var c = +m[3] - 1, nv = b.libros[l].v[c];
    if (!nv) return b.libros[l].n + ' no tiene capítulo ' + (c + 1);
    var v1 = m[4] ? +m[4] - 1 : 0, v2 = m[5] ? +m[5] - 1 : (m[4] ? v1 : nv - 1);
    if (v1 >= nv) return b.libros[l].n + ' ' + (c + 1) + ' no tiene versículo ' + (v1 + 1);
    return { l: l, c: c, v1: v1, v2: Math.max(v1, Math.min(v2, nv - 1)) };
  }
  function nombreCita(x) {
    var b = verDe(bib.ver), lib = b && b.libros[x.l];
    var v = x.v1 === x.v2 ? (x.v1 + 1) : (x.v1 + 1) + '-' + (x.v2 + 1);
    var todo = lib && x.v1 === 0 && x.v2 === lib.v[x.c] - 1 && lib.v[x.c] > 1;
    return (lib ? lib.n : 'Libro ' + (x.l + 1)) + ' ' + (x.c + 1) + (todo ? '' : ':' + v);
  }
  function pintarTextos() {
    var L = $('bgTxtLista'); if (!L) return;
    marcarGuardados();
    $('bgTxtN').textContent = textos.length ? textos.length : '';
    L.innerHTML = textos.length ? textos.map(function (x, i) {
      return '<li data-t="' + h(x.id) + '" class="' + (x.id === activo ? 'bg-t-on ' : '') + (x.leido ? 'bg-t-leido' : '') + '">' +
        '<button type="button" class="bg-t-ir" title="Poner en la LED"><i>' + (x.leido ? '✓' : i + 1) + '</i><span><b>' + h(nombreCita(x)) + '</b>' + (x.quien ? '<small>' + h(x.quien) + '</small>' : '') + '</span></button>' +
        '<span class="bg-t-acc"><button type="button" data-acc="subir" aria-label="Subir"' + (i ? '' : ' disabled') + '>▲</button><button type="button" data-acc="bajar" aria-label="Bajar"' + (i < textos.length - 1 ? '' : ' disabled') + '>▼</button>' +
        '<button type="button" data-acc="quitar" aria-label="Quitar de la lista">✕</button></span></li>';
    }).join('') : '<li class="bg-t-vacio">Escribe arriba los textos que dio el predicador. Cuando cada hermano lea, toca su texto y sale en la LED.</li>';
  }
  function guardarVerso(v) {
    if (vista.l == null || vista.c == null) return;
    var ya = textos.find(function (x) { return x.l === vista.l && x.c === vista.c && x.v1 === v && x.v2 === v; });
    if (ya) return aviso('Ese versículo ya está en Textos del culto.');
    var q = $('bgTxtQuien');
    textos.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), l: vista.l, c: vista.c, v1: v, v2: v, quien: q ? q.value.trim().slice(0, 40) : '', leido: false });
    if (q) q.value = '';
    guardarTextos(); pintarTextos(); aviso(nombreCita({ l: vista.l, c: vista.c, v1: v, v2: v }) + ' guardado ✔');
  }
  // los versículos que ya están en "Textos del culto" muestran ✓ en lugar de ＋
  function marcarGuardados() {
    document.querySelectorAll('#bgCont .bg-guardar').forEach(function (b) {
      var n = +b.dataset.g, ok = textos.some(function (x) { return x.l === vista.l && x.c === vista.c && n >= x.v1 && n <= x.v2; });
      b.classList.toggle('ok', ok); b.textContent = ok ? '✓' : '＋';
    });
  }
  function ponerTexto(x) {
    var b = verDe(bib.ver); if (!b || !b.libros[x.l] || !b.libros[x.l].v[x.c]) return aviso('Esa cita no está en esta Biblia.', true);
    activo = x.id; x.leido = true; guardarTextos(); pintarTextos();
    vista.l = x.l; vista.c = x.c; paso = 'vers'; bib.l = x.l; bib.c = x.c; ultimoV = x.v1;
    proyectarVerso(x.v1); pintar();
  }

  function migas() {
    var b = verDe(bib.ver), p = ['<button type="button" data-ir="libros">Libros</button>'];
    if (vista.l != null && b && b.libros[vista.l]) p.push('<span>›</span><button type="button" data-ir="caps">' + h(b.libros[vista.l].n) + '</button>');
    if (paso === 'vers' && vista.c != null) p.push('<span>›</span><button type="button" data-ir="vers">Capítulo ' + (vista.c + 1) + '</button>');
    $('bgMigas').innerHTML = p.join('');
  }

  function pintar() {
    var b = verDe(bib.ver), C = $('bgCont'); if (!b) { C.innerHTML = '<div class="bg-vacio">Cargando Biblias…</div>'; return; }
    $('bgVer').innerHTML = biblias.map(function (x) { return '<option value="' + h(x.id) + '"' + (x.id === bib.ver ? ' selected' : '') + '>' + (x.propia ? '🔒 ' : '') + h(x.nombre) + '</option>'; }).join('');
    migas(); C.scrollTop = 0;
    var libs = b.libros, son66 = libs.length === 66;
    if (paso === 'libros') {
      var tarj = function (i, k) {
        return '<button type="button" class="bg-lib' + (i === bib.l ? ' bg-actual' : '') + '" data-l="' + i + '" style="--c:' + (son66 ? colores[i] : '#d4f55c') + ';animation-delay:' + Math.min(k * 10, 280) + 'ms">' +
          '<b>' + h(libs[i].n) + '</b><small>' + libs[i].v.length + ' cap.</small></button>';
      };
      var ley = function (a, z) { return '<div class="bg-grupos">' + G.slice(a, z).map(function (g) { return '<span><i style="background:' + g[2] + '"></i>' + g[0] + '</span>'; }).join('') + '</div>'; };
      var todos = libs.map(function (_, i) { return i; });
      C.innerHTML = son66
        ? '<p class="bg-testa">Antiguo Testamento · 39</p>' + ley(0, 5) + '<div class="bg-libros">' + todos.slice(0, 39).map(function (i) { return tarj(i, i); }).join('') + '</div>' +
          '<p class="bg-testa">Nuevo Testamento · 27</p>' + ley(5, 10) + '<div class="bg-libros">' + todos.slice(39).map(function (i, k) { return tarj(i, k); }).join('') + '</div>'
        : '<p class="bg-testa">Libros · ' + libs.length + '</p><div class="bg-libros">' + todos.map(function (i) { return tarj(i, i); }).join('') + '</div>';
      var act = C.querySelector('.bg-actual'); if (act) act.scrollIntoView({ block: 'center' });
    } else if (paso === 'caps') {
      var lib = libs[vista.l], caps = '';
      for (var k = 0; k < lib.v.length; k++) caps += '<button type="button" class="bg-cap' + (vista.l === bib.l && k === bib.c ? ' bg-actual' : '') + '" data-c="' + k + '" style="animation-delay:' + Math.min(k * 8, 240) + 'ms">' + (k + 1) + '</button>';
      C.innerHTML = '<p class="bg-testa">' + h(lib.n) + ' · elige el capítulo</p><div class="bg-caps">' + caps + '</div>';
    } else {
      var n = ++pedido, l = vista.l, c = vista.c;
      C.innerHTML = '<p class="bg-testa">' + h(libs[l].n) + ' ' + (c + 1) + ' · toca un versículo para ponerlo en la LED</p><div class="bg-vacio">Cargando…</div>';
      capitulo(bib.ver, l, c).then(function (cap) {
        if (n !== pedido) return;
        C.innerHTML = '<p class="bg-testa">' + h(libs[l].n) + ' ' + (c + 1) + ' · toca un versículo para ponerlo en la LED</p><div class="bg-vers">' +
          cap.versiculos.map(function (t, i) { return '<button type="button" class="bg-ver" data-v="' + i + '"><em>' + (i + 1) + '</em><span>' + h(t) + '</span><span class="bg-guardar" data-g="' + i + '" role="button" title="Guardar en Textos del culto (no sale en la LED)" aria-label="Guardar versículo ' + (i + 1) + ' en Textos del culto">＋</span></button>'; }).join('') + '</div>';
        marcar(true); marcarGuardados();
      }).catch(function (e) { if (n === pedido) C.innerHTML = '<div class="bg-vacio">' + h(e.message) + '</div>'; });
    }
  }

  // resalta el versículo que está en la LED
  function marcar(centrar) {
    var e = estado.biblia, vivo = estado.modo === 'biblia' && e && e.ver === bib.ver && e.l === vista.l && e.c === vista.c;
    var v = ultimoV != null ? ultimoV : (vivo ? e.v : null);
    var t = textos.find(function (x) { return x.id === activo; }), r = t && t.l === vista.l && t.c === vista.c ? t : null;
    document.querySelectorAll('#bgCont .bg-ver').forEach(function (b) { var n = +b.dataset.v; b.classList.toggle('bg-on', n === v); b.classList.toggle('bg-rango', !!r && r.v1 !== r.v2 && n >= r.v1 && n <= r.v2); });
    var on = document.querySelector('#bgCont .bg-ver.bg-on'); if (on) on.scrollIntoView({ block: 'center', behavior: centrar ? 'auto' : 'smooth' });
  }
  function proyectar(v) {
    if (vista.l == null || vista.c == null) return;
    bib.l = vista.l; bib.c = vista.c; ultimoV = v;
    proyectarVerso(v); marcar();
  }
  function mover(d) {
    if (paso !== 'vers') return;
    var total = document.querySelectorAll('#bgCont .bg-ver').length; if (!total) return;
    if (ultimoV == null) return proyectar(0);
    var nv = ultimoV + d; if (nv < 0 || nv >= total) return;
    proyectar(nv);
  }

  function abrir() {
    armar();
    var b = verDe(bib.ver);
    vista.l = b && b.libros[bib.l] ? bib.l : null; vista.c = vista.l != null ? bib.c : null;
    paso = 'libros';
    ultimoV = (estado.modo === 'biblia' && estado.biblia && estado.biblia.l === bib.l && estado.biblia.c === bib.c) ? estado.biblia.v : null;
    $('bgLed').src = '/proyector?vista=1';
    $('bgVelo').classList.remove('oculto');
    pintar(); pintarTextos();
    setTimeout(function () { $('bgCita').focus(); }, 200);
  }
  function cerrar() {
    var d = $('bgVelo'); if (!d) return;
    d.classList.add('oculto'); $('bgLed').src = 'about:blank';
    pintarTodo();
  }
  window.abrirBibliaGrande = abrir;
})();
