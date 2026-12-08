// =============== 🎙 MODO AUTOMÁTICO (PRUEBA) ===============
// Escucha al cantante por el micrófono y pasa las pantallas de la alabanza solo.
// Es una prueba: si no sirve, se quita borrando este archivo y la línea <script src="/auto-voz.js"> de control.html
// (y la línea de "__navegador" en programa.js).
// Usa el reconocimiento de voz de Chrome/Edge (necesita internet). Dentro del programa (Electron) no funciona,
// por eso ofrece abrir el Control en el navegador.
(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const enPrograma = /Electron/.test(navigator.userAgent);
  const ancla = document.querySelector('#enVivo ~ .botones');
  if (!ancla) return;

  // ---------- botón y panel ----------
  const css = document.createElement('style');
  css.textContent = `
    #avCaja { margin-top: 6px; }
    #avBtn { width: 100%; font-weight: 700; background: linear-gradient(180deg, #a78bfa, #7c3aed) !important; color: #fff; }
    #avBtn.on { background: linear-gradient(180deg, #fb7a72, #e5484d) !important; animation: avLate 1.6s ease-in-out infinite; }
    @keyframes avLate { 50% { box-shadow: 0 0 0 4px rgba(251,122,114,.35); } }
    @media (prefers-reduced-motion: reduce) { #avBtn.on { animation: none; } }
    #avPanel { margin-top: 6px; padding: 8px 10px; border-radius: 8px; background: rgba(0,0,0,.25); font-size: 12px; line-height: 1.45; }
    #avPanel .fila { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 6px; }
    #avPanel select { flex: 1; min-width: 0; font-size: 12px; }
    #avOido { margin-top: 6px; min-height: 2.9em; color: var(--tenue, #aaa); overflow-wrap: anywhere; }
    #avOido b { color: var(--ok, #34d399); font-weight: 600; }
    #avEstado { font-weight: 600; }`;
  document.head.appendChild(css);

  const caja = document.createElement('div');
  caja.id = 'avCaja';
  caja.innerHTML = `
    <button id="avBtn" title="Prueba: escucha al cantante y pasa las pantallas solo. Siempre puedes corregir con las flechas.">🎙 Automático (prueba)</button>
    <div id="avPanel" class="oculto">
      <div id="avEstado"></div>
      <div id="avOido"></div>
      <div class="fila">
        <select id="avSens" title="Cuántas palabras tienen que coincidir para pasar">
          <option value="2">Rápido (2 palabras)</option>
          <option value="3">Seguro (3 palabras)</option>
        </select>
        <select id="avIdioma" title="Idioma en que se canta">
          <option value="es-ES">Español</option>
          <option value="es-419">Español (Latinoamérica)</option>
          <option value="fr-FR">Français</option>
        </select>
      </div>
      <div class="tenue" style="margin-top:6px">Si se adelanta o se atrasa, corrige con ← →: sigue escuchando desde ahí.</div>
    </div>`;
  ancla.after(caja);

  const $a = id => document.getElementById(id);
  const leer = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  $a('avSens').value = leer('avSens', '2');
  $a('avIdioma').value = leer('avIdioma', 'es-ES');
  $a('avSens').onchange = () => guardar('avSens', $a('avSens').value);
  $a('avIdioma').onchange = () => { guardar('avIdioma', $a('avIdioma').value); if (activo) { parar(); empezar(); } };

  const estadoTxt = t => { $a('avEstado').textContent = t; };
  const oido = (t, ok) => { const el = $a('avOido'); el.textContent = ''; const s = document.createElement(ok ? 'b' : 'span'); s.textContent = t; el.appendChild(s); };

  // ---------- comparar palabras ----------
  const pal = s => normalizar(s).replace(/[^a-zñ0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  const igual = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && lev(a, b) <= 1) || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));

  // palabras de la alabanza en vivo: { w, s (pantalla) }
  let claveCanto = '', palabras = [], finDe = [], pos = 0, ultimo = null, ultimaFrase = '';
  function prepararCanto() {
    if (estado.modo !== 'cancion' || !estado.cancionId) { palabras = []; claveCanto = ''; return false; }
    const c = cancion(estado.cancionId); if (!c) return false;
    const clave = c.id + '|' + (c.letra || '').length;
    if (clave !== claveCanto) {
      claveCanto = clave; palabras = []; finDe = [];
      diapositivas(c).forEach((d, s) => { d.texto.forEach(l => pal(l).forEach(w => palabras.push({ w, s }))); finDe[s] = palabras.length - 1; });
      ultimo = null;
    }
    // si alguien pasó la pantalla a mano, seguir escuchando desde ahí
    const k = estado.cancionId + '|' + estado.seccion;
    if (k !== ultimo) { ultimo = k; const i = palabras.findIndex(p => p.s === estado.seccion); pos = i < 0 ? 0 : i; }
    return palabras.length > 0;
  }
  const puntos = (oidas, j) => oidas.reduce((n, w, k) => { const i = j - (oidas.length - 1 - k); return n + (i >= 0 && igual(w, palabras[i].w) ? 1 : 0); }, 0);

  function seguir(oidas) {
    if (!prepararCanto() || !oidas.length) return false;
    const minimo = +$a('avSens').value, fin = oidas[oidas.length - 1];
    let hit = -1;
    // 1) hacia adelante, cerca de donde vamos
    for (let j = Math.max(0, pos - 2); j < Math.min(palabras.length, pos + 40); j++)
      if (igual(fin, palabras[j].w) && puntos(oidas, j) >= minimo) { hit = j; break; }
    // 2) en toda la alabanza (coro repetido o vuelven atrás): pide una palabra más
    if (hit < 0 && oidas.length >= 4) {
      let mejor = 0;
      palabras.forEach((p, j) => {
        if (!igual(fin, p.w)) return;
        const n = puntos(oidas, j);
        if (n >= minimo + 1 && (n > mejor || (n === mejor && Math.abs(j - pos) < Math.abs(hit - pos)))) { mejor = n; hit = j; }
      });
    }
    if (hit < 0) return false;
    pos = hit + 1;
    let s = palabras[hit].s;
    const total = finDe.length;
    // cantando las 2 últimas palabras de la pantalla: mostrar ya la siguiente (no pasa a otra alabanza)
    if (finDe[s] - hit <= 1 && s < total - 1) s++;
    if (s !== estado.seccion) {
      ultimo = estado.cancionId + '|' + s;
      cambiar({ seccion: s });
    }
    return true;
  }

  // ---------- micrófono ----------
  let rec = null, activo = false;
  function empezar() {
    if (!SR) { estadoTxt('⚠ Este navegador no reconoce voz. Usa Google Chrome o Microsoft Edge en la PC.'); return; }
    rec = new SR();
    rec.lang = $a('avIdioma').value; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => {
      let t = '';
      for (let i = Math.max(0, e.results.length - 3); i < e.results.length; i++) t += ' ' + e.results[i][0].transcript;
      const oidas = pal(t).slice(-5), frase = oidas.join(' ');
      if (frase === ultimaFrase) return;
      ultimaFrase = frase;
      const ok = seguir(oidas);
      oido(t.trim().split(/\s+/).slice(-12).join(' '), ok);
      if (estado.modo !== 'cancion') estadoTxt('🎙 Escuchando… (proyecta una alabanza para que avance)');
      else estadoTxt('🎙 Escuchando y siguiendo la letra');
    };
    rec.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { estadoTxt('⚠ No hay permiso para el micrófono. Permítelo en el candado de la barra de direcciones.'); parar(true); }
      else if (e.error === 'network') estadoTxt('⚠ Sin internet: el reconocimiento de voz necesita conexión.');
      else if (e.error === 'audio-capture') { estadoTxt('⚠ No se encontró un micrófono conectado.'); parar(true); }
    };
    rec.onend = () => { if (activo) setTimeout(() => { if (activo) try { rec.start(); } catch {} }, 250); }; // Chrome se corta solo cada rato
    try { rec.start(); } catch {}
    activo = true; ultimaFrase = ''; ultimo = null;
    $a('avBtn').textContent = '⏹ Detener automático'; $a('avBtn').classList.add('on');
    estadoTxt('🎙 Escuchando…'); oido('', false);
  }
  function parar(dejarMensaje) {
    activo = false;
    if (rec) { try { rec.abort(); } catch {} rec = null; }
    $a('avBtn').textContent = '🎙 Automático (prueba)'; $a('avBtn').classList.remove('on');
    if (!dejarMensaje) estadoTxt('Apagado. Las pantallas se pasan a mano como siempre.');
  }

  $a('avBtn').onclick = () => {
    $a('avPanel').classList.remove('oculto');
    if (enPrograma) {
      estadoTxt('Dentro del programa no se puede usar el reconocimiento de voz. Abre el Control en Chrome o Edge (en esta misma PC) y presiona ahí «Automático».');
      $a('avOido').innerHTML = '<button class="chico" id="avNav">🌐 Abrir el Control en el navegador</button>';
      $a('avNav').onclick = () => window.open('/__navegador');
      return;
    }
    if (activo) parar(); else empezar();
  };
})();
