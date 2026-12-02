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
