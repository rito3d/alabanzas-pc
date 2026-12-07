// MMM LED — Control: onda de luz donde se hace clic en un botón (1.9.3).
// No se pone si Windows tiene "reducir animaciones".
(function () {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    var b = e.target.closest && e.target.closest('button, .chip, .diap, #hoyFijo .item');
    if (!b || b.disabled) return;
    var o = document.createElement('span');
    o.className = 'mv-onda'; o.style.left = e.clientX + 'px'; o.style.top = e.clientY + 'px';
    document.body.appendChild(o);
    setTimeout(function () { o.remove(); }, 600);
  }, true);
})();
