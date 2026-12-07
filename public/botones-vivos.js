// MMM LED — Control: botones con vida (1.10.0). Ver botones-vivos.css.
// No cambia lo que hace cada botón: solo agrega el efecto. La tecla B sigue apagando la LED al instante.
(function () {
  var quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // capa fija encima de un botón, con su misma forma
  function capa(el, ms) {
    var r = el.getBoundingClientRect(), c = document.createElement('div');
    c.className = 'bv-capa';
    c.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-radius:' + getComputedStyle(el).borderRadius;
    document.body.appendChild(c);
    if (ms) setTimeout(function () { c.remove(); }, ms);
    return c;
  }

  // 4 · ripple: en todos los botones y en las filas de la lista
  document.addEventListener('pointerdown', function (e) {
    if (quieto || e.button > 0) return;
    var el = e.target.closest('button, .item, .diap, summary');
    if (!el || el.disabled || el.id === 'btnNegro' || el.id === 'mNegro') return;
    var r = el.getBoundingClientRect(), s = Math.max(r.width, r.height), c = capa(el, 600), o = document.createElement('i');
    o.className = 'bv-onda';
    o.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + (e.clientX - r.left - s / 2) + 'px;top:' + (e.clientY - r.top - s / 2) + 'px';
    c.appendChild(o);
  }, true);

  // 3 · shine: botones principales
  document.addEventListener('click', function (e) {
    if (quieto) return;
    var el = e.target.closest('button.prim, #mSig, #mAnt, #abrirLED');
    if (!el || el.classList.contains('bv-carga')) return;
    var c = capa(el, 650), b = document.createElement('i');
    b.className = 'bv-brillo'; c.appendChild(b);
  }, true);

  // 1 · liquid fill: ⬛ Pantalla negra se mantiene apretado (0,8 s) para apagar; para volver basta un toque
  var DURA = 800;
  function negro(id) {
    var btn = document.getElementById(id); if (!btn) return;
    var dejar = false, tragar = false, t0 = 0, raf = 0, c = null, agua = null;
    btn.title = 'Mantén apretado para poner la pantalla negra (o tecla B)';
    function soltar() {
      cancelAnimationFrame(raf); raf = 0;
      if (c) { var cc = c; cc.style.transition = 'opacity .2s'; cc.style.opacity = '0'; setTimeout(function () { cc.remove(); }, 220); c = null; }
    }
    function paso(t) {
      var p = Math.min(1, (t - t0) / DURA);
      agua.style.height = (p * 115) + '%';
      if (p < 1) { raf = requestAnimationFrame(paso); return; }
      raf = 0; dejar = true; tragar = true; btn.click(); dejar = false;
      setTimeout(soltar, 150);
    }
    btn.addEventListener('pointerdown', function (e) {
      tragar = false;
      if (e.button > 0 || btn.classList.contains('activo')) return; // ya está negra: un toque la vuelve
      e.preventDefault();
      soltar(); c = capa(btn); agua = document.createElement('i'); agua.className = 'bv-agua'; c.appendChild(agua);
      var a = document.createElement('span'); a.className = 'bv-aviso'; a.textContent = 'MANTÉN'; c.appendChild(a);
      t0 = performance.now(); raf = requestAnimationFrame(paso);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { btn.addEventListener(ev, function () { if (raf) soltar(); }); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // el clic normal del mouse no apaga la LED; con Enter/Espacio desde el teclado (detail 0) sí
    btn.addEventListener('click', function (e) {
      if (dejar) return;
      if (tragar && e.detail !== 0) { tragar = false; e.stopImmediatePropagation(); e.preventDefault(); return; } // el clic de soltar después de llenarse
      if (e.detail === 0 || btn.classList.contains('activo')) return;
      e.stopImmediatePropagation(); e.preventDefault();
    }, true);
  }

  // 2 · glow border: la vista previa brilla mientras hay algo en la LED
  function vivo() {
    var t = document.getElementById('enVivo'), p = document.getElementById('previa');
    if (!t || !p) return;
    var mirar = function () { var s = (t.textContent || '').trim(); p.classList.toggle('bv-vivo', !!s && s !== '—' && s.indexOf('Nada en pantalla') !== 0 && s.indexOf('⬛') !== 0); };
    new MutationObserver(mirar).observe(t, { childList: true, characterData: true, subtree: true });
    mirar();
  }

  // 5 · morph → loader → ✔
  var OK = '<svg class="bv-ok" viewBox="0 0 24 24" fill="none" stroke="#1b1f10" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>';
  function morph(btn) {
    var guardado = { w: btn.style.width, p: btn.style.position }, h = btn.offsetHeight;
    btn.classList.add('bv-morph');
    btn.style.width = btn.offsetWidth + 'px';
    if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
    void btn.offsetWidth;
    btn.classList.add('bv-carga'); btn.style.width = h + 'px';
    var g = document.createElement('i'); g.className = 'bv-gira'; btn.appendChild(g);
    return function fin(bien) {
      g.remove();
      var volver = function () {
        var k = btn.querySelector('.bv-ok'); if (k) k.remove();
        btn.classList.remove('bv-carga', 'bv-listo'); btn.style.width = guardado.w;
        setTimeout(function () { btn.classList.remove('bv-morph'); btn.style.position = guardado.p; }, 320);
      };
      if (!bien) return volver();
      btn.classList.replace('bv-carga', 'bv-listo'); btn.insertAdjacentHTML('beforeend', OK);
      setTimeout(volver, 900);
    };
  }
  function morphs() {
    var led = document.getElementById('abrirLED');
    if (led) led.addEventListener('click', function () {
      if (quieto || led.classList.contains('bv-morph')) return;
      var fin = morph(led); setTimeout(function () { fin(true); }, 650);
    });
    // 💾 Guardar alabanza: gira hasta que el editor se cierra (guardado) o sale un aviso de error
    var gu = document.getElementById('edGuardar'), ed = document.getElementById('editor');
    if (gu && ed) gu.addEventListener('click', function () {
      if (quieto || gu.classList.contains('bv-morph')) return;
      var fin = morph(gu), listo = false;
      var terminar = function (bien) { if (listo) return; listo = true; ob.disconnect(); clearTimeout(tt); fin(bien); };
      var ob = new MutationObserver(function () {
        if (ed.classList.contains('oculto')) terminar(true);
        var a = document.getElementById('aviso'); if (a && /error/.test(a.className) && /visible|on|ver/.test(a.className)) terminar(false);
      });
      ob.observe(ed, { attributes: true, attributeFilter: ['class'] });
      var av = document.getElementById('aviso'); if (av) ob.observe(av, { attributes: true, attributeFilter: ['class'] });
      var tt = setTimeout(function () { terminar(false); }, 8000);
      setTimeout(function () { if (!document.getElementById('edTitulo').value.trim()) terminar(false); }, 60);
    });
  }

  // brillo verde que sigue al mouse en la barra de la izquierda (estilo Vidrio lima)
  function luzMenu() {
    var m = document.getElementById('menu'); if (!m) return;
    m.addEventListener('pointermove', function (e) {
      var r = m.getBoundingClientRect();
      m.style.setProperty('--mx', (e.clientX - r.left) + 'px'); m.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  }

  function iniciar() { negro('btnNegro'); negro('mNegro'); vivo(); morphs(); luzMenu(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
