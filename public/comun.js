// =============================================================
//  Funciones compartidas: acordes, secciones, transposición, API
// =============================================================
// Si la sesión venció o no hay clave, se vuelve a la página de entrada
function irALogin() { location.href = '/login?volver=' + encodeURIComponent(location.pathname); }
async function respuesta(r) {
  if (r.status === 401) { irALogin(); throw new Error('Debes entrar con la clave'); }
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}
var API = {
  async get(url) { return respuesta(await fetch(url, { cache: 'no-store' })); },
  async post(url, datos) {
    return respuesta(await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) }));
  },
  async borrar(url) { return respuesta(await fetch(url, { method: 'DELETE' })); },
  canciones() { return this.get('/api/canciones'); },
  estado() { return this.get('/api/estado'); },
  cambiarEstado(c) { return this.post('/api/estado', c); },
  guardarCancion(c) { return this.post('/api/canciones', c); },
  borrarCancion(id) { return this.borrar('/api/canciones/' + id); },
  fondos() { return this.get('/api/fondos'); }
};

// Conexión en vivo con reconexión automática
function escucharEventos(manejadores) {
  let es;
  const conectar = () => {
    es = new EventSource('/eventos');
    for (const [tipo, fn] of Object.entries(manejadores)) if (tipo !== 'conexion')
      es.addEventListener(tipo, e => fn(JSON.parse(e.data)));
    es.onopen = () => manejadores.conexion && manejadores.conexion(true);
    es.onerror = () => {
      manejadores.conexion && manejadores.conexion(false); es.close();
      fetch('/api/info', { cache: 'no-store' }).then(r => { if (r.status === 401) irALogin(); }).catch(() => {});
      setTimeout(conectar, 3000);
    };
  };
  conectar();
}

// ---------- Acordes ----------
const NOTAS_EN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTAS_ES = ['Do', 'Do#', 'Re', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si'];
const VALOR_NOTA = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11, 'B#': 0,
  Do: 0, 'Do#': 1, Reb: 1, Re: 2, 'Re#': 3, Mib: 3, Mi: 4, Fa: 5, 'Fa#': 6, Solb: 6, Sol: 7, 'Sol#': 8, Lab: 8, La: 9, 'La#': 10, Sib: 10, Si: 11
};
const RAIZ = '(Do|Re|Mi|Fa|Sol|La|Si|[A-G])([#b]?)';
const RE_ACORDE = new RegExp('^' + RAIZ + '((?:maj|min|dim|aug|sus|add|m|M|°|º|\\+|-)?[0-9]*(?:(?:sus|add|maj|b|#)?[0-9]+)*(?:\\([^)]*\\))?)(?:\\/' + RAIZ + ')?$');

function esAcorde(t) { return RE_ACORDE.test(t); }

// Una línea es de acordes si TODAS sus palabras son acordes (o separadores como | - x2)
function esLineaAcordes(linea) {
  const tokens = linea.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  let acordes = 0;
  for (const t of tokens) {
    if (/^(\||-|\/|x\d+|\(x\d+\)|%)$/i.test(t)) continue;
    if (!esAcorde(t)) return false;
    acordes++;
  }
  return acordes > 0;
}

function transponerNota(raiz, alt, pasos, latino) {
  const v = VALOR_NOTA[raiz + alt];
  if (v === undefined) return raiz + alt;
  const n = ((v + pasos) % 12 + 12) % 12;
  return (latino ? NOTAS_ES : NOTAS_EN)[n];
}
function transponerAcorde(acorde, pasos, aLatino) {
  if (!pasos && aLatino === undefined) return acorde;
  const m = RE_ACORDE.exec(acorde);
  if (!m) return acorde;
  const latino = aLatino !== undefined ? aLatino : /^(Do|Re|Mi|Fa|Sol|La|Si)/.test(m[1]);
  let r = transponerNota(m[1], m[2], pasos, latino) + m[3];
  if (m[4]) r += '/' + transponerNota(m[4], m[5], pasos, latino);
  return r;
}
// Transpone una línea de acordes manteniendo las columnas
function transponerLineaAcordes(linea, pasos, aLatino) {
  let salida = '';
  const re = /\S+/g; let m;
  while ((m = re.exec(linea))) {
    const nuevo = esAcorde(m[0]) ? transponerAcorde(m[0], pasos, aLatino) : m[0];
    let col = m.index;
    if (salida.length > col) col = salida.length + (salida.length ? 1 : 0);
    salida = salida.padEnd(col, ' ') + nuevo;
  }
  return salida;
}

// ---------- Secciones ----------
// Etiquetas: "Coro:", "[Coro]", "Verso 1:", "Puente:", "Intro:", etc.
const RE_ETIQUETA = /^\s*(?:\[([^\]]+)\]|((?:intro|verso|estrofa|coro|pre-?coro|precoro|puente|final|outro|interludio|instrumental|tag|solo|vamp|refr[aá]n)[^:]{0,20}):)\s*$/i;

function etiquetaDe(linea) {
  const m = RE_ETIQUETA.exec(linea);
  if (!m) return null;
  const t = (m[1] || m[2]).trim();
  if (m[1] && esLineaAcordes(t.replace(/\]\s*\[/g, ' '))) return null; // "[G]" es acorde, no etiqueta
  return t;
}

// Convierte "[G]Cristo [D]vive" en {acordes:'G     D', letra:'Cristo vive'}
function separarEnLinea(linea) {
  if (!/\[[^\]]+\]/.test(linea)) return null;
  let letra = '', acordes = '';
  const partes = linea.split(/(\[[^\]]+\])/);
  for (const p of partes) {
    const m = /^\[([^\]]+)\]$/.exec(p);
    if (m && esAcorde(m[1].trim())) {
      let col = letra.length;
      if (acordes.length > col) col = acordes.length + 1;
      acordes = acordes.padEnd(col, ' ') + m[1].trim();
      if (letra.length < col) letra = letra.padEnd(col, ' ');
    } else letra += p;
  }
  return { acordes, letra };
}

/**
 * Analiza la letra completa y devuelve secciones:
 * [{ etiqueta, lineas:[{acordes, letra}] }]
 * Cada bloque separado por una línea en blanco = una diapositiva.
 */
function analizarLetra(texto) {
  const secciones = [];
  let actual = null;
  const nueva = (etq) => { actual = { etiqueta: etq || '', lineas: [] }; secciones.push(actual); };
  const lineas = String(texto || '').replace(/\r\n/g, '\n').split('\n');
  let acordesPendientes = null;
  for (const linea of lineas) {
    if (!linea.trim()) {
      if (acordesPendientes !== null && actual) actual.lineas.push({ acordes: acordesPendientes, letra: '' });
      acordesPendientes = null;
      if (actual && actual.lineas.length) actual = null;
      continue;
    }
    const etq = etiquetaDe(linea);
    if (etq) {
      if (acordesPendientes !== null && actual) actual.lineas.push({ acordes: acordesPendientes, letra: '' });
      acordesPendientes = null;
      nueva(etq); continue;
    }
    if (!actual) nueva('');
    if (esLineaAcordes(linea)) {
      if (acordesPendientes !== null) actual.lineas.push({ acordes: acordesPendientes, letra: '' });
      acordesPendientes = linea.replace(/\s+$/, '');
      continue;
    }
    const enLinea = separarEnLinea(linea);
    if (enLinea) { actual.lineas.push(enLinea); acordesPendientes = null; continue; }
    actual.lineas.push({ acordes: acordesPendientes || '', letra: linea.replace(/\s+$/, '') });
    acordesPendientes = null;
  }
  if (acordesPendientes !== null && actual) actual.lineas.push({ acordes: acordesPendientes, letra: '' });
  return secciones.filter(s => s.lineas.length);
}

// Diapositivas para la LED: solo letra, sin acordes
function diapositivas(cancion) {
  return analizarLetra(cancion && cancion.letra)
    .map(s => ({ etiqueta: s.etiqueta, texto: s.lineas.map(l => l.letra.trim()).filter(Boolean) }))
    .filter(d => d.texto.length);
}

// HTML de una sección con acordes encima (vista de músicos)
function htmlSeccionAcordes(sec, pasos, aLatino) {
  const esc = escaparHTML;
  let h = '';
  if (sec.etiqueta) h += `<div class="etq">${esc(sec.etiqueta)}</div>`;
  for (const l of sec.lineas) {
    if (l.acordes) h += `<div class="acordes">${esc(transponerLineaAcordes(l.acordes, pasos, aLatino))}</div>`;
    if (l.letra) h += `<div class="letra">${esc(l.letra)}</div>`;
  }
  return h;
}

function escaparHTML(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function normalizar(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

function aviso(msg, error) {
  let t = document.getElementById('aviso');
  if (!t) { t = document.createElement('div'); t.id = 'aviso'; document.body.appendChild(t); }
  t.textContent = msg; t.className = 'visible' + (error ? ' error' : '');
  clearTimeout(t._t); t._t = setTimeout(() => t.className = '', 2600);
}

// ---------- Saludos del directo (LED y página para OBS) ----------
// Cuatro formas de verse: tarjeta ARRIBA o ABAJO, un saludo EN GRANDE (pantalla completa) o un MURO con varios.
// En la tarjeta todas las medidas van en "em": cambiando --t (tamaño) crece entera, en proporción.
const TAM_SALUDO = { normal: { t: 1, ancho: '72%' }, grande: { t: 1.45, ancho: '86%' }, enorme: { t: 1.9, ancho: '93%' } };
const CSS_SALUDO = `
  .saludo { --t: 1.45; font-size: calc(var(--t) * 1vh); position: absolute; left: 50%; bottom: 5%; display: flex; align-items: center; gap: 1.4em; max-width: 86%;
    background: rgba(10,10,16,.92); border: .25em solid rgba(245,176,65,.6); border-radius: 2em; padding: 1.3em 2.6em 1.3em 1.3em;
    font-family: "Segoe UI", system-ui, Arial, sans-serif; color: #fff; transform: translate(-50%, 160%); opacity: 0;
    transition: transform .45s cubic-bezier(0.23, 1, 0.32, 1), opacity .3s cubic-bezier(0.23, 1, 0.32, 1); z-index: 5; }
  .saludo.arriba { bottom: auto; top: 4%; transform: translate(-50%, -160%); }
  .saludo.on { transform: translate(-50%, 0); opacity: 1; }
  .saludo .av, .sGrande .av, .sMuro .av { flex: none; border-radius: 50%; background: #1877f2; display: flex; align-items: center; justify-content: center; font-weight: 700; color: #fff; }
  .saludo .av { width: 6.4em; height: 6.4em; font-size: 1em; }
  .saludo .av span { font-size: 3em; }
  .saludo .sn { color: #ffd36b; font-weight: 700; font-size: 2.7em; line-height: 1.2; }
  .saludo .sn span, .sGrande .sn span, .sMuro .sn span { color: #d4d4dc; font-weight: 500; }
  .saludo .sm { font-size: 3.1em; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
  /* un saludo a pantalla completa */
  .sGrande, .sMuro { position: absolute; inset: 0; background: rgba(6,8,20,.35); text-shadow: 0 .4vh 1.6vh rgba(0,0,0,.95), 0 0 .5vh #000; font-family: "Segoe UI", system-ui, Arial, sans-serif; color: #fff;
    opacity: 0; transition: opacity .35s cubic-bezier(0.23, 1, 0.32, 1); z-index: 6; }
  .sGrande.on, .sMuro.on { opacity: 1; }
  .sGrande { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 2.2vh; padding: 0 8%; }
  .sTag { color: #9ec5ff; font-weight: 700; font-size: 2.8vh; letter-spacing: .12em; }
  .sGrande .av { width: 15vh; height: 15vh; font-size: 7vh; }
  .sGrande .sn { color: #ffd36b; font-weight: 700; font-size: 5.6vh; }
  .sGrande .sm { font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; max-width: 100%; }
  /* muro: varios saludos a la vez */
  .sMuro { display: flex; flex-direction: column; padding: 4vh 4%; gap: 2.5vh; }
  .sMuro .sTag { text-align: center; }
  .sMuro .g { --k: 1; flex: 1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: minmax(0, 1fr); gap: 2.2vh; min-height: 0; }
  .sMuro .g.uno { grid-template-columns: 1fr; }
  .sMuro .c { display: flex; gap: 1.8vh; align-items: center; background: rgba(10,10,22,.72); border: .2vh solid rgba(255,255,255,.14); border-radius: 2vh; padding: calc(var(--k) * 2vh); min-height: 0; min-width: 0; overflow: hidden; }
  .sMuro .av { width: calc(var(--k) * 8vh); height: calc(var(--k) * 8vh); font-size: calc(var(--k) * 3.8vh); }
  .sMuro .sn { color: #ffd36b; font-weight: 700; font-size: calc(var(--k) * 3vh); }
  .sMuro .sm { font-size: calc(var(--k) * 3.6vh); font-weight: 600; line-height: 1.2; margin-top: .6vh; overflow-wrap: anywhere; }
  /* entrada animada del saludo en grande y de cada tarjeta del muro */
  .sGrande.on .sTag { animation: sBaja .6s cubic-bezier(.23,1,.32,1) .1s both; }
  .sGrande.on .av { animation: sPop .7s cubic-bezier(.34,1.56,.64,1) .25s both, sAro 1.6s ease-out .9s 3; }
  .sGrande.on .sn { animation: sSube .6s cubic-bezier(.23,1,.32,1) .55s both; }
  .sGrande .sm b { display: inline-block; font-weight: inherit; }
  .sGrande.on .sm b { animation: sSube .55s cubic-bezier(.34,1.56,.64,1) both; }
  .sMuro .c.nueva { animation: sPop .6s cubic-bezier(.34,1.56,.64,1) both; }
  @keyframes sBaja { from { opacity: 0; transform: translateY(-4vh); } }
  @keyframes sSube { from { opacity: 0; transform: translateY(5vh) scale(.8); } }
  @keyframes sPop { from { opacity: 0; transform: scale(.3); } }
  @keyframes sAro { from { box-shadow: 0 0 0 0 rgba(255,211,107,.9); } to { box-shadow: 0 0 0 6vh rgba(255,211,107,0); } }
  @media (prefers-reduced-motion: reduce) { .sGrande *, .sMuro * { animation: none !important; }
    .saludo, .saludo.arriba, .saludo.on { transition: opacity .3s; transform: translate(-50%, 0); } }`;
const inicial = n => escaparHTML((String(n || '').trim()[0] || '?').toUpperCase());
const nombreSaludo = s => escaparHTML(s.n) + (s.l ? `<span> · desde ${escaparHTML(s.l)}</span>` : '');
// letra del saludo en grande: más corto = más grande
const tamGrande = m => (m.length < 50 ? 9 : m.length < 110 ? 7 : m.length < 180 ? 5.6 : 4.6) + 'vh';
// letra del mensaje en grande, palabra por palabra
const palabras = m => String(m).split(/\s+/).filter(Boolean).map((w, i) => `<b style="animation-delay:${(.85 + Math.min(i * .12, 3)).toFixed(2)}s">${escaparHTML(w)}</b>`).join(' ');
// muro: columnas según cuántos son, y la letra se achica hasta que todos entren
function pintarMuro(muro, items, antes) {
  const n = items.length, col = n <= 1 ? 1 : n <= 8 ? 2 : n <= 18 ? 3 : 4;
  let k = 0;
  muro.innerHTML = '<div class="sTag">NOS SALUDAN EN EL DIRECTO</div><div class="g">' + items.map(s => {
    const nueva = !antes.includes(s.id);
    return `<div class="c${nueva ? ' nueva' : ''}"${nueva ? ` style="animation-delay:${Math.min(k++ * .12, 2.5).toFixed(2)}s"` : ''}><div class="av">${inicial(s.n)}</div><div class="tx" style="min-width:0"><div class="sn">${nombreSaludo(s)}</div><div class="sm">${escaparHTML(s.m)}</div></div></div>`;
  }).join('') + '</div>';
  const g = muro.querySelector('.g'); g.style.gridTemplateColumns = `repeat(${col}, minmax(0, 1fr))`;
  const noCabe = () => [...g.children].some(c => c.querySelector('.tx').offsetHeight > c.clientHeight - 6);
  for (let t = 1; t > .25 && (g.style.setProperty('--k', t.toFixed(2)), noCabe()); t -= .05);
}
function crearSaludo(cont) {
  const st = document.createElement('style'); st.textContent = CSS_SALUDO; document.head.appendChild(st);
  const card = document.createElement('div'); card.className = 'saludo';
  card.innerHTML = '<div class="av"></div><div style="min-width:0"><div class="sn"></div><div class="sm"></div></div>';
  const grande = document.createElement('div'); grande.className = 'sGrande';
  const muro = document.createElement('div'); muro.className = 'sMuro';
  cont.append(card, grande, muro);
  let actual = '', timers = [], enMuro = [];
  const vigente = (x, desfase) => x && (!x.hasta || x.hasta - (Date.now() - desfase) > 0);
  // d = { saludo, muro, modo, tam, visible, ahora }
  return d => {
    timers.forEach(clearTimeout); timers = [];
    const desfase = d.ahora ? Date.now() - d.ahora : 0;
    const modo = d.modo || 'arriba';
    const x = modo === 'muro' ? d.muro : d.saludo;
    const ver = d.visible && vigente(x, desfase);
    const clave = ver ? modo + ':' + x.id + ':' + (d.tam || '') + (modo === 'muro' ? ':' + x.items.map(s => s.id).join() : '') : '';
    const todos = [card, grande, muro];
    if (!ver) { todos.forEach(e => e.classList.remove('on')); actual = ''; enMuro = []; return; }
    const tm = TAM_SALUDO[d.tam] || TAM_SALUDO.grande;
    card.style.setProperty('--t', tm.t); card.style.maxWidth = tm.ancho;
    const el = modo === 'muro' ? muro : modo === 'grande' ? grande : card;
    if (clave !== actual) {
      const poner = () => {
        actual = clave;
        if (el === card) {
          card.classList.toggle('arriba', modo === 'arriba');
          card.querySelector('.av').innerHTML = `<span>${inicial(x.n)}</span>`;
          card.querySelector('.sn').innerHTML = nombreSaludo(x);
          card.querySelector('.sm').textContent = x.m;
        } else if (el === grande) {
          grande.innerHTML = `<div class="sTag">SALUDO EN EL DIRECTO</div><div class="av">${inicial(x.n)}</div><div class="sn">${nombreSaludo(x)}</div><div class="sm" style="font-size:${tamGrande(x.m)}">${palabras(x.m)}</div>`;
        } else {
          pintarMuro(muro, x.items, enMuro); enMuro = x.items.map(s => s.id);
        }
        el.classList.add('on');
      };
      if (el === muro && muro.classList.contains('on')) poner(); // el muro ya está: solo entran las tarjetas nuevas
      else {
        if (el !== muro) enMuro = [];
        const habia = todos.some(e => e.classList.contains('on'));
        todos.forEach(e => e.classList.remove('on'));
        if (habia) timers.push(setTimeout(poner, 330)); else poner();
      }
    }
    if (x.hasta) timers.push(setTimeout(() => { todos.forEach(e => e.classList.remove('on')); actual = ''; }, x.hasta - (Date.now() - desfase)));
  };
}

// Ventana para escribir un texto (reemplaza a prompt(), que no funciona dentro del programa .exe)
function pedirTexto(titulo, ejemplo, valor) {
  return new Promise(ok => {
    const capa = document.createElement('div');
    capa.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;z-index:9999';
    capa.innerHTML = `<form style="width:min(380px,92vw);background:#17171c;border:1px solid #2c2c33;border-radius:12px;padding:16px;color:#ececf0">
      <div style="font-weight:600;font-size:15px;margin-bottom:10px"></div>
      <input autocomplete="off" style="width:100%">
      <div style="display:flex;gap:8px;margin-top:14px;justify-content:flex-end">
        <button type="button" data-no>Cancelar</button><button type="submit" class="prim">Aceptar</button></div></form>`;
    capa.querySelector('div').textContent = titulo;
    const inp = capa.querySelector('input'); inp.placeholder = ejemplo || ''; inp.value = valor || '';
    const fin = v => { capa.remove(); ok(v); };
    capa.querySelector('form').onsubmit = e => { e.preventDefault(); fin(inp.value.trim() || null); };
    capa.querySelector('[data-no]').onclick = () => fin(null);
    capa.onclick = e => { if (e.target === capa) fin(null); };
    inp.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); fin(null); } };
    document.body.appendChild(capa); inp.focus();
  });
}
