// MMM LED — Control: 📖 Biblia en grande (1.11.0)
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
      '<p class="bg-ayuda">Toca un versículo para ponerlo en la LED.<br><kbd>→</kbd> siguiente · <kbd>←</kbd> anterior · <kbd>Esc</kbd> volver un paso</p>' +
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
      var v = e.target.closest('[data-v]'); if (v) proyectar(+v.dataset.v);
    };
    $('bgSig').onclick = function () { mover(1); };
    $('bgAnt').onclick = function () { mover(-1); };
    $('bgQuitar').onclick = function () { ultimoV = null; marcar(); $('btnLimpiar').click(); };
    // las flechas y Esc se quedan en esta ventana mientras está abierta
    document.addEventListener('keydown', function (e) {
      if (d.classList.contains('oculto')) return;
      if (e.target && e.target.id === 'bgCita') { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); } return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); mover(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); mover(-1); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (paso === 'vers') { paso = 'caps'; pintar(); } else if (paso === 'caps') { paso = 'libros'; pintar(); } else cerrar(); }
    }, true);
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
          cap.versiculos.map(function (t, i) { return '<button type="button" class="bg-ver" data-v="' + i + '"><em>' + (i + 1) + '</em><span>' + h(t) + '</span></button>'; }).join('') + '</div>';
        marcar(true);
      }).catch(function (e) { if (n === pedido) C.innerHTML = '<div class="bg-vacio">' + h(e.message) + '</div>'; });
    }
  }

  // resalta el versículo que está en la LED
  function marcar(centrar) {
    var e = estado.biblia, vivo = estado.modo === 'biblia' && e && e.ver === bib.ver && e.l === vista.l && e.c === vista.c;
    var v = ultimoV != null ? ultimoV : (vivo ? e.v : null);
    document.querySelectorAll('#bgCont .bg-ver').forEach(function (b) { b.classList.toggle('bg-on', +b.dataset.v === v); });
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
    pintar();
    setTimeout(function () { $('bgCita').focus(); }, 200);
  }
  function cerrar() {
    var d = $('bgVelo'); if (!d) return;
    d.classList.add('oculto'); $('bgLed').src = 'about:blank';
    pintarTodo();
  }
  window.abrirBibliaGrande = abrir;
})();
