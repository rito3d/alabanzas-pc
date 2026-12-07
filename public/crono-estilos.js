// =============================================================
//  MMM LED — Estilos del cronómetro en la LED (1.9.3)
//  rodillo, degradado, flip, esfera, tarjeta, naranja, neon, barra, vidrio
//  proyector.html llama a CronoEstilos.pintar(caja, estilo, datos) cada 250 ms.
// =============================================================
(function () {
  const ESTILOS = ['rodillo', 'degradado', 'flip', 'esfera', 'tarjeta', 'naranja', 'neon', 'barra', 'vidrio'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

  // partes del tiempo: [texto, etiqueta]
  function partes(s) {
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
    return h ? [[pad(h), 'Horas'], [pad(m), 'Minutos'], [pad(x), 'Segundos']] : [[pad(Math.floor(s / 60)), 'Minutos'], [pad(x), 'Segundos']];
  }
  const textoReloj = s => partes(s).map(p => p[0]).join(':');

  // ---- tarjeta que se voltea ----
  const flHTML = () => '<div class="fl"><div class="u"><span></span></div><div class="d"><span></span></div><div class="fu"><span></span></div><div class="fd"><span></span></div></div>';
  function flPoner(el, v) {
    if (el._v === v) return;
    const old = el._v; el._v = v;
    const [u, d, fu, fd] = [...el.children].map(c => c.firstChild);
    if (old == null) { u.textContent = d.textContent = fu.textContent = fd.textContent = v; return; }
    u.textContent = v; fd.textContent = v; fu.textContent = old; d.textContent = old;
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    clearTimeout(el._t); el._t = setTimeout(() => { d.textContent = v; fu.textContent = v; el.classList.remove('go'); }, 620);
  }

  // ---- red de líneas para el fondo naranja (siempre la misma) ----
  function redSVG() {
    let semilla = 7; const r = () => (semilla = (semilla * 9301 + 49297) % 233280) / 233280;
    const p = Array.from({ length: 34 }, () => [Math.round(r() * 1600), Math.round(r() * 900)]);
    let l = '';
    p.forEach((a, i) => p.slice(i + 1).forEach(b => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < 300) l += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`; }));
    return `<svg class="red" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><g stroke="rgba(255,255,255,.45)" stroke-width="1.2">${l}</g><g fill="rgba(255,255,255,.75)">${p.map(a => `<circle cx="${a[0]}" cy="${a[1]}" r="${3 + (a[0] % 4)}"/>`).join('')}</g></svg>`;
  }

  // ---- cada estilo: arma(n) devuelve el HTML; poner(caja, d) cambia los números ----
  const grupos = (n, cuerpo, sep) => Array.from({ length: n }, (_, i) => (i ? sep : '') + cuerpo(i)).join('');
  const E = {
    rodillo: {
      arma: n => `<div class="ttl vacio"></div><div class="marco pulso"><div class="ventana">${grupos(n, () =>
        `<div class="col"><div class="tira">${[0,1,2,3,4,5,6,7,8,9].map(d => `<b>${d}</b>`).join('')}</div></div>`.repeat(2), '<div class="col sep">:</div>')}</div></div><div class="hasta vacio"></div><div class="boton"></div>`,
      poner(c, d) {
        const dig = d.p.map(p => p[0]).join('').split('');
        c.querySelectorAll('.tira').forEach((t, i) => {
          const v = +dig[i], ant = t._v;
          if (ant === v) return;
          // el rodillo baja; al pasar de 0 a 9 salta sin animación
          if (ant === 0 && v === 9) { t.style.transition = 'none'; requestAnimationFrame(() => { t.style.transition = ''; }); }
          t._v = v; t.style.transform = `translateY(calc(5vh - ${v * 24}vh))`;
        });
      }
    },
    degradado: {
      arma: () => `<div class="tarj"><div class="sub"></div><div class="ttl">Tiempo</div><div class="aro pulso">
        <svg viewBox="0 0 100 100"><defs><linearGradient id="cxDeg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ee8"/><stop offset="1" stop-color="#7fa2ff"/></linearGradient>
        <filter id="cxBrillo" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
        <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="3.2"/>
        <circle class="arco" cx="50" cy="50" r="44" fill="none" stroke="url(#cxDeg)" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="276.46" filter="url(#cxBrillo)"/></svg>
        <div class="num"></div></div><div class="hasta vacio"></div></div>`,
      poner(c, d) {
        c.querySelector('.sub').textContent = d.titulo || '';
        c.querySelector('.arco').style.strokeDashoffset = (276.46 * (1 - d.frac)).toFixed(2);
        c.querySelector('.num').innerHTML = d.p.map(p => p[0]).join('<i>:</i>');
      }
    },
    flip: {
      arma: n => `<div class="ttl vacio"></div><div class="caja pulso">${grupos(n, () => `<div class="grupo"><div class="par">${flHTML()}${flHTML()}</div><div class="lbl"></div></div>`, '')}</div><div class="hasta vacio"></div>`,
      poner(c, d) {
        const dig = d.p.map(p => p[0]).join('').split('');
        c.querySelectorAll('.fl').forEach((f, i) => flPoner(f, dig[i]));
        c.querySelectorAll('.lbl').forEach((l, i) => { l.textContent = d.p[i][1]; });
      }
    },
    esfera: {
      arma: () => {
        let marcas = '';
        for (let i = 0; i < 60; i++) {
          const g = i * 6 * Math.PI / 180, grande = i % 5 === 0, r1 = grande ? 41 : 42.5, r2 = 45;
          marcas += `<line x1="${(50 + r1 * Math.sin(g)).toFixed(2)}" y1="${(50 - r1 * Math.cos(g)).toFixed(2)}" x2="${(50 + r2 * Math.sin(g)).toFixed(2)}" y2="${(50 - r2 * Math.cos(g)).toFixed(2)}" stroke="${grande ? '#e2ad5a' : '#5a5a5a'}" stroke-width="${grande ? .9 : .5}" stroke-linecap="round"/>`;
        }
        let puntos = '';
        for (let i = 0; i < 12; i++) { const g = i * 30 * Math.PI / 180, gr = i % 3 === 0; puntos += `<circle cx="${(50 + 42 * Math.sin(g)).toFixed(2)}" cy="${(50 - 42 * Math.cos(g)).toFixed(2)}" r="${gr ? 1.6 : .9}" fill="${gr ? '#9fc4a8' : '#777'}"/>`; }
        return `<div class="izq"><div class="ttl"></div><div class="ttl2 vacio"></div><div class="dial pulso"><svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="49" fill="none" stroke="#2c2c2c" stroke-width=".8"/>${marcas}
          <circle class="arco" cx="50" cy="50" r="49" fill="none" stroke="#e2ad5a" stroke-width=".9" stroke-linecap="round" stroke-dasharray="307.88" transform="rotate(-90 50 50)"/>
          <circle class="halo" r="4.2" fill="rgba(80,80,80,.55)" stroke="#5a5a5a" stroke-width=".3"/><circle class="perilla" r="2.4" fill="#e2ad5a"/></svg>
          <div class="centro"><div class="eti"></div><div class="num"></div></div></div></div>
          <div class="relojT"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="none" stroke="#4a4a4a" stroke-width=".7"/>${puntos}
          <line class="mh" x1="50" y1="50" x2="50" y2="26" stroke="#f2f2f2" stroke-width="2" stroke-linecap="round"/>
          <line class="mm" x1="50" y1="50" x2="50" y2="12" stroke="#9fc4a8" stroke-width="1.1" stroke-linecap="round"/>
          <line class="ms" x1="50" y1="56" x2="50" y2="10" stroke="#9fc4a8" stroke-width=".5" stroke-linecap="round"/><circle cx="50" cy="50" r="1.8" fill="#9fc4a8"/></svg>
          <div class="hora"></div><div class="fecha"></div></div>`;
      },
      poner(c, d) {
        c.querySelector('.ttl').textContent = d.titulo || 'Cuenta regresiva';
        const f = d.frac, g = f * 2 * Math.PI;
        c.querySelector('.arco').style.strokeDashoffset = (307.88 * (1 - f)).toFixed(2);
        const x = (50 + 49 * Math.sin(g)).toFixed(2), y = (50 - 49 * Math.cos(g)).toFixed(2);
        ['.halo', '.perilla'].forEach(k => { const e = c.querySelector(k); e.setAttribute('cx', x); e.setAttribute('cy', y); });
        const s = d.s;
        c.querySelector('.eti').textContent = s >= 60 ? Math.ceil(s / 60) + ' MIN' : s + ' SEG';
        c.querySelector('.num').textContent = d.p.map(p => p[0]).join(':');
        const a = new Date(), h = a.getHours(), m = a.getMinutes(), sg = a.getSeconds();
        const rot = (k, gr) => c.querySelector(k).setAttribute('transform', `rotate(${gr.toFixed(1)} 50 50)`);
        rot('.mh', (h % 12 + m / 60) * 30); rot('.mm', (m + sg / 60) * 6); rot('.ms', sg * 6);
        c.querySelector('.hora').textContent = `${pad(h)}:${pad(m)}:${pad(sg)}`;
        c.querySelector('.fecha').textContent = `${DIAS[a.getDay()]}, ${a.getDate()} ${MESES[a.getMonth()]}`;
      }
    },
    tarjeta: {
      arma: () => `<div class="ttl vacio"></div><div class="bisel pulso"><div class="caja">${flHTML()}<div class="unidad"></div></div></div><div class="hasta vacio"></div>`,
      poner(c, d) {
        const s = d.s, min = s >= 60, n = min ? Math.floor(s / 60) : s;
        flPoner(c.querySelector('.fl'), String(n));
        c.querySelector('.unidad').textContent = min ? (n === 1 ? 'Minuto' : 'Minutos') : (n === 1 ? 'Segundo' : 'Segundos');
      }
    },
    naranja: {
      arma: n => `${redSVG()}<div class="fila pulso">${grupos(n, () => `<div class="grupo">${flHTML()}<div class="lbl"></div></div>`, '<div class="dos">:</div>')}</div><div class="ttl vacio"></div><div class="hasta vacio"></div>`,
      poner(c, d) {
        c.querySelectorAll('.fl').forEach((f, i) => flPoner(f, d.p[i][0]));
        c.querySelectorAll('.lbl').forEach((l, i) => { l.textContent = d.p[i][1]; });
      }
    },
    neon: {
      arma: n => `<div class="aros"></div><div class="ttl">Cuenta regresiva</div><div class="fila pulso">${grupos(n, () => `<div class="grupo"><div class="lbl"></div>${flHTML()}</div>`, '<div class="dos"><i></i><i></i></div>')}</div><div class="hasta vacio"></div>`,
      poner(c, d) {
        c.querySelector('.ttl').textContent = d.titulo || 'Cuenta regresiva';
        c.querySelectorAll('.fl').forEach((f, i) => flPoner(f, d.p[i][0]));
        c.querySelectorAll('.lbl').forEach((l, i) => { l.textContent = d.p[i][1]; });
      }
    },
    barra: {
      arma: () => `<div class="piso"></div><div class="brillo"></div><div class="vid pulso"><div class="ttl"></div><div class="num"></div><div class="riel"><div class="llena"></div></div><div class="pie"><span class="ini"></span><span class="hasta2"></span></div></div>`,
      poner(c, d) {
        c.querySelector('.ttl').textContent = d.titulo || 'Tiempo';
        c.querySelector('.num').textContent = d.p.map(p => p[0]).join(':');
        c.querySelector('.llena').style.width = (d.frac * 100).toFixed(2) + '%';
        c.querySelector('.ini').textContent = 'Quedan ' + (d.s >= 60 ? Math.ceil(d.s / 60) + ' min' : d.s + ' s');
        c.querySelector('.hasta2').textContent = d.hasta ? d.hasta : 'de ' + textoReloj(d.total);
      }
    },
    vidrio: {
      arma: n => `<div class="ttl vacio"></div><div class="fila pulso">${grupos(n, () => `<div class="grupo">${flHTML()}<div class="lbl"></div></div>`, '<div class="dos"><i></i><i></i></div>')}</div><div class="hasta vacio"></div>`,
      poner(c, d) {
        c.querySelectorAll('.fl').forEach((f, i) => flPoner(f, d.p[i][0]));
        c.querySelectorAll('.lbl').forEach((l, i) => { l.textContent = d.p[i][1]; });
      }
    }
  };

  function pintar(caja, estilo, datos) {
    const d = Object.assign({}, datos);
    d.s = Math.max(0, d.s | 0); d.frac = Math.min(1, Math.max(0, d.frac || 0)); d.total = Math.max(1, d.total | 0);
    d.p = partes(d.s);
    const clave = estilo + ':' + d.p.length;
    if (caja._clave !== clave) { caja._clave = clave; caja.className = 'cx ' + estilo; caja.innerHTML = E[estilo].arma(d.p.length); }
    const t = caja.querySelector('.ttl.vacio'); if (t) t.textContent = d.titulo || '';
    const h = caja.querySelector('.hasta.vacio'); if (h) h.textContent = d.hasta || '';
    E[estilo].poner(caja, d);
  }

  window.CronoEstilos = { ESTILOS, es: e => ESTILOS.includes(e), pintar };
})();
