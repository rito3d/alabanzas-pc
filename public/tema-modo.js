// MMM LED — Control: modo oscuro / claro (botón ☀️/🌙 en la barra de arriba).
// Se recuerda en este equipo. No cambia nada de la pantalla LED.
(function () {
  var H = document.documentElement;
  function leer() { try { return localStorage.getItem('modoControl') === 'claro' ? 'claro' : 'oscuro'; } catch (e) { return 'oscuro'; } }
  function aplicar(m) {
    H.classList.toggle('claro', m === 'claro');
    var b = document.getElementById('btnTema');
    if (b) {
      b.textContent = m === 'claro' ? '🌙' : '☀️';
      b.title = m === 'claro' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro';
      b.setAttribute('aria-label', b.title);
    }
  }
  aplicar(leer());
  function poner() {
    var cab = document.querySelector('header.barra');
    if (!cab || document.getElementById('btnTema')) return;
    var b = document.createElement('button');
    b.id = 'btnTema'; b.type = 'button'; b.className = 'c-indigo';
    b.onclick = function () {
      var m = H.classList.contains('claro') ? 'oscuro' : 'claro';
      try { localStorage.setItem('modoControl', m); } catch (e) {}
      aplicar(m);
    };
    cab.insertBefore(b, document.getElementById('abrirLED') || document.getElementById('conexion') || null);
    aplicar(leer());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner); else poner();
})();

// 1.9.3: estilo del Control (botón 🎨): Clásico, Vidrio azul-morado o Azul noche.
// 1.10.0: + Vidrio lima (barra de vidrio y verde lima). Se pone una sola vez sola; después manda lo que elija el usuario.
// Se recuerda en este equipo. Solo cambia el Control, no la pantalla LED.
(function () {
  var H = document.documentElement;
  var ESTILOS = { lima: 'Vidrio lima (nuevo)', clasico: 'Clásico (el de siempre)', vidrio: 'Vidrio azul-morado', noche: 'Azul noche con brillo' };
  try { if (!localStorage.getItem('estiloLimaPuesto')) { localStorage.setItem('estiloLimaPuesto', '1'); localStorage.setItem('estiloControl', 'lima'); } } catch (e) {}
  function leer() { try { var e = localStorage.getItem('estiloControl'); return ESTILOS[e] ? e : 'clasico'; } catch (e) { return 'clasico'; } }
  function aplicar(e) {
    H.classList.remove('t-vidrio', 't-noche', 't-lima');
    if (e !== 'clasico') H.classList.add('t-' + e);
    var s = document.getElementById('selEstilo'); if (s) s.value = e;
  }
  aplicar(leer());
  function poner() {
    var cab = document.querySelector('header.barra');
    if (!cab || document.getElementById('selEstilo')) return;
    var s = document.createElement('select');
    s.id = 'selEstilo'; s.title = 'Estilo del Control (no cambia la pantalla LED)'; s.setAttribute('aria-label', s.title);
    s.style.cssText = 'width:auto;flex:none;font-size:13px;padding:6px 8px;margin-right:6px';
    for (var k in ESTILOS) { var o = document.createElement('option'); o.value = k; o.textContent = '🎨 ' + ESTILOS[k]; s.appendChild(o); }
    s.onchange = function () { try { localStorage.setItem('estiloControl', s.value); } catch (e) {} aplicar(s.value); };
    cab.insertBefore(s, document.getElementById('btnTema') || document.getElementById('abrirLED') || null);
    aplicar(leer());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner); else poner();
})();
