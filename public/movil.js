// 1.15.0 — Control en el celular, ordenado (ver movil.css). En la PC no hace nada.
(function () {
  var celular = matchMedia('(max-width: 820px)');
  var $ = function (id) { return document.getElementById(id); };

  // ---- abajo: qué hay en la LED (tocarlo lleva a "En vivo") ----
  var barra = $('barraMovil'), enVivo = $('enVivo');
  var mv = document.createElement('button');
  mv.type = 'button'; mv.id = 'mVivo'; mv.setAttribute('aria-label', 'Ver lo que está en la pantalla LED');
  mv.innerHTML = '<i></i><small>EN LA LED</small><span>—</span><b>Ver ›</b>';
  barra.insertBefore(mv, barra.firstChild);
  function copiar() {
    var t = (enVivo.textContent || '').replace(/^\s*🔴\s*/u, '').trim();
    mv.querySelector('span').textContent = t || 'Nada';
    mv.classList.toggle('negro', $('mNegro').classList.contains('activo'));
  }
  new MutationObserver(copiar).observe(enVivo, { childList: true, characterData: true, subtree: true });
  new MutationObserver(copiar).observe($('mNegro'), { attributes: true, attributeFilter: ['class'] });
  copiar();
  mv.onclick = function () { var b = document.querySelector('#tabsMovil [data-mv="vivo"]'); if (b) b.click(); };

  // ---- la sección elegida siempre a la vista en la fila de arriba ----
  var tabs = $('tabsMovil');
  function centrarTab() {
    var b = tabs.querySelector('button.sel');
    if (b && celular.matches) tabs.scrollTo({ left: b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
  }
  tabs.addEventListener('click', function () { setTimeout(centrarTab, 30); });
  setTimeout(centrarTab, 300);

  // ---- al elegir algo de una lista, bajar solo hasta sus pantallas ----
  function irAPantallas() {
    var c = $('centro'); if (!c || !celular.matches) return;
    var y = c.getBoundingClientRect().top + scrollY - tabs.offsetHeight - 8;
    if (Math.abs(y - scrollY) > 40) scrollTo({ top: y, behavior: 'smooth' });
  }
  function alElegir(e) {
    if (!celular.matches) return;
    var t = e.target;
    if (t.closest('.caps button')) return setTimeout(irAPantallas, 150);          // capítulo de la Biblia
    if (t.closest('button, input, select, textarea, a, label')) return;           // ⭐ ▲ ▼ ✖ y demás no mueven la pantalla
    if (t.closest('.item')) setTimeout(irAPantallas, 150);                        // alabanza, foto, video…
  }
  $('lado').addEventListener('click', alElegir);
  $('hoyFijo').addEventListener('click', alElegir);

  // ---- Anuncios: las opciones (dónde sale, cómo entra, tamaño…) en un desplegable ----
  function ordenarAnuncio() {
    if (!celular.matches) return;
    var L = $('lado'), lugar = $('anLugar');
    if (!lugar || L.querySelector('details.mOpciones')) return;
    var desde = lugar.previousElementSibling;
    if (!desde || !desde.classList.contains('sub')) return;
    var d = document.createElement('details');
    d.className = 'mOpciones';
    d.innerHTML = '<summary>⚙ Dónde sale, cómo entra y tamaño</summary>';
    desde.parentNode.insertBefore(d, desde);
    while (d.nextSibling) d.appendChild(d.nextSibling);
  }
  new MutationObserver(ordenarAnuncio).observe($('lado'), { childList: true });
  ordenarAnuncio();

  // ---- el estilo del Control (🎨) se elige en Efectos, no en la barra de arriba ----
  function moverEstilo() {
    var s = $('selEstilo'); if (!s) return;
    var fila = $('mEstiloFila');
    if (celular.matches) {
      if (!fila) {
        var dest = $('masEfectos'); if (!dest) return;
        fila = document.createElement('div');
        fila.className = 'rango'; fila.id = 'mEstiloFila';
        fila.innerHTML = '<span>🎨 Control</span>';
        dest.parentNode.insertBefore(fila, dest);
      }
      if (s.parentNode !== fila) { s.dataset.antes = '1'; fila.appendChild(s); }
    } else if (fila) {
      var cab = document.querySelector('header.barra');
      cab.insertBefore(s, $('btnTema') || $('abrirLED') || null);
      fila.remove();
    }
  }
  celular.addEventListener('change', function () { moverEstilo(); ordenarAnuncio(); });
  if (document.readyState === 'complete') moverEstilo(); else addEventListener('load', moverEstilo);
})();
