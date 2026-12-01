// =============================================================
//  Comentarios del directo de Facebook → Saludos
//  Lee los comentarios del video EN VIVO de la página de la iglesia con la
//  API Graph de Meta (app "MMM LED COMMENTS"). Solo los trae: el encargado
//  elige en el Control cuáles salen en pantalla.
//  El permiso (token) se guarda solo en esta PC: datos/facebook.json
// =============================================================
const fs = require('fs');

const VERSION = 'v24.0';
const MAX_COMENTARIOS = 300;

function crearFacebook({ archivo, url, alCambiar, alComentarios }) {
  const GRAPH = (url || 'https://graph.facebook.com').replace(/\/$/, '') + '/' + VERSION;
  let conf = {};
  try { conf = JSON.parse(fs.readFileSync(archivo, 'utf8')) || {}; } catch {}
  const guardar = () => { const tmp = archivo + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(conf, null, 2)); fs.renameSync(tmp, archivo); };

  let escuchando = false, video = null, error = '', ultima = 0, temporizador = null;
  let comentarios = [];          // [{ id, n, m, t, est: ''|'cola'|'mostrado'|'oculto' }] — el más nuevo primero
  const vistos = new Set();

  async function graph(ruta, params = {}, token = conf.token) {
    const q = new URLSearchParams(params);
    if (token) q.set('access_token', token);
    let r, j = {};
    try {
      r = await fetch(`${GRAPH}/${ruta}?${q}`, { signal: AbortSignal.timeout(15000) });
      j = await r.json().catch(() => ({}));
    } catch { const e = new Error('No hay conexión con Facebook (revisa el internet)'); e.red = true; throw e; }
    if (!r.ok || j.error) {
      const fe = j.error || {}, e = new Error(traducir(fe)); e.codigo = fe.code; throw e;
    }
    return j;
  }
  function traducir(fe) {
    if (fe.code === 190) return 'El permiso de Facebook venció o ya no es válido. Vuelve a conectar Facebook.';
    if ([4, 17, 32, 613].includes(fe.code)) return 'Facebook pide esperar un poco (demasiadas lecturas). Se vuelve a intentar solo.';
    if (fe.code === 10 || fe.code === 200) return 'A la app de Facebook le falta un permiso (pages_read_engagement / pages_read_user_content).';
    if (fe.code === 100) return 'Facebook no encontró ese video o publicación (' + (fe.message || '') + ')';
    return 'Facebook: ' + (fe.message || 'error desconocido');
  }

  const resumen = () => ({
    conectado: !!conf.token, pagina: conf.paginaNombre || '', paginaId: conf.paginaId || '', largo: !!conf.largo,
    escuchando, video, error, ultima, auto: !!conf.auto, comentarios
  });
  const avisar = () => alCambiar && alCambiar(resumen());

  // ---- Conectar: se pega un token (de usuario o de página). Con el ID y la clave secreta de la app
  //      se cambia por uno que no vence. La clave secreta se usa una vez y NO se guarda.
  async function conectar({ token, appId, secreto, paginaId }) {
    token = String(token || '').trim();
    if (!/^[A-Za-z0-9_|-]{20,600}$/.test(token)) throw new Error('Pega el token completo (empieza con EAA…)');
    let largo = false;
    appId = String(appId || '').trim(); secreto = String(secreto || '').trim();
    if (appId || secreto) {
      if (!/^\d{5,25}$/.test(appId) || !/^[a-f0-9]{20,64}$/i.test(secreto)) throw new Error('El ID de la app son solo números y la clave secreta son 32 letras y números (Configuración de la app → Básica).');
      const j = await graph('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: appId, client_secret: secreto, fb_exchange_token: token }, null);
      token = j.access_token; largo = true;
    }
    // ¿es un token de usuario (tiene páginas) o ya es de una página?
    let paginas = null;
    try { paginas = (await graph('me/accounts', { fields: 'id,name,access_token', limit: 100 }, token)).data || []; } catch (e) { if (e.red) throw e; }
    let p;
    if (paginas) {
      if (!paginas.length) throw new Error('Ese permiso no administra ninguna página. Al crear el token, marca la página de la iglesia.');
      p = paginaId ? paginas.find(x => x.id === String(paginaId)) : paginas.length === 1 ? paginas[0] : null;
      if (!p) return { elegir: paginas.map(x => ({ id: x.id, nombre: x.name })) };
    } else {
      const me = await graph('me', { fields: 'id,name' }, token);
      p = { id: me.id, name: me.name, access_token: token };
    }
    detener();
    conf = { token: p.access_token, paginaId: p.id, paginaNombre: p.name, largo, auto: !!conf.auto, conectado: new Date().toISOString() };
    guardar(); error = ''; comentarios = []; vistos.clear(); video = null;
    avisar();
    return { ok: true, pagina: p.name };
  }
  function desconectar() { detener(); conf = {}; try { fs.unlinkSync(archivo); } catch {} comentarios = []; vistos.clear(); video = null; error = ''; avisar(); }

  // ---- Qué video leer: el directo en vivo de la página, o uno pegado a mano (enlace o número)
  function idDeEnlace(t) {
    t = String(t || '').trim();
    if (/^\d{5,25}(_\d{5,25})?$/.test(t)) return t;
    let m;
    if ((m = /\/videos\/(?:[^/?#]+\/)?(\d{5,25})/.exec(t)) || (m = /[?&](?:v|video_id|story_fbid)=(\d{5,25})/.exec(t)) || (m = /\/(?:reel|live)\/(\d{5,25})/.exec(t))) return m[1];
    if ((m = /\/posts\/(\d{5,25})/.exec(t))) return conf.paginaId + '_' + m[1];
    return null;
  }
  async function buscarDirecto() {
    const j = await graph(`${conf.paginaId}/live_videos`, { broadcast_status: '["LIVE"]', fields: 'id,title,status', limit: 5 });
    const v = (j.data || [])[0];
    return v ? { id: v.id, titulo: v.title || 'Directo en vivo', auto: true } : null;
  }

  async function leerComentarios() {
    const j = await graph(`${video.id}/comments`, { fields: 'id,message,created_time,from{id,name}', order: 'reverse_chronological', filter: 'stream', limit: 50 });
    const nuevos = [];
    for (const c of (j.data || []).slice().reverse()) {   // del más viejo al más nuevo
      if (!c || !c.id || vistos.has(c.id)) continue;
      vistos.add(c.id);
      const m = String(c.message || '').replace(/\s+/g, ' ').trim();
      if (!m) continue;     // solo stickers o fotos
      const n = String((c.from && c.from.name) || '').trim().slice(0, 60);
      // los comentarios de la propia página no son saludos
      if (c.from && c.from.id && c.from.id === conf.paginaId) continue;
      nuevos.push({ id: c.id, n, m: m.length > 280 ? m.slice(0, 279) + '…' : m, t: c.created_time || '', est: '' });
    }
    if (nuevos.length) {
      comentarios = nuevos.reverse().concat(comentarios).slice(0, MAX_COMENTARIOS);
      if (conf.auto && alComentarios) alComentarios(nuevos.slice().reverse());
    }
    return nuevos.length;
  }

  async function paso() {
    temporizador = null;
    if (!escuchando) return;
    let espera = 5000;
    try {
      if (!video) {
        video = await buscarDirecto();
        if (!video) { error = ''; espera = 15000; ultima = Date.now(); avisar(); return; }
      }
      await leerComentarios();
      // aunque el directo termine se sigue leyendo el mismo video: llegan comentarios tarde
      error = ''; ultima = Date.now();
    } catch (e) {
      error = e.message;
      if (e.codigo === 190) { escuchando = false; avisar(); return; }
      espera = [4, 17, 32, 613].includes(e.codigo) ? 60000 : 15000;
      if (e.codigo === 100 && video && video.auto) video = null;   // el directo ya no existe: se busca otro
    }
    avisar();
    if (escuchando) temporizador = setTimeout(paso, espera);
  }
  function escuchar({ on, enlace }) {
    if (!conf.token) throw new Error('Primero conecta Facebook');
    detener();
    if (!on) { avisar(); return resumen(); }
    if (enlace) {
      const id = idDeEnlace(enlace);
      if (!id) throw new Error('No entendí ese enlace. Copia el enlace del video del directo (…/videos/123…) o escribe solo su número.');
      video = { id, titulo: 'Video elegido', auto: false };
    } else video = null;
    escuchando = true; error = '';
    temporizador = setTimeout(paso, 10);
    avisar();
    return resumen();
  }
  function detener() { escuchando = false; if (temporizador) clearTimeout(temporizador); temporizador = null; }

  function marcar(id, est) {
    const c = comentarios.find(x => x.id === id);
    if (!c || !['', 'cola', 'mostrado', 'oculto'].includes(est)) return false;
    c.est = est; avisar(); return true;
  }
  // vacía la lista (los ya vistos no vuelven a aparecer)
  function limpiar() { comentarios = []; avisar(); }
  function opciones(o) { if ('auto' in o) { conf.auto = !!o.auto; if (conf.token) guardar(); } avisar(); }

  return { resumen, conectar, desconectar, escuchar, marcar, limpiar, opciones, idDeEnlace };
}

module.exports = { crearFacebook };
