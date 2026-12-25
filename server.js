// =============================================================
//  ALABANZAS MMM — Servidor local para la pantalla LED
//  Sin dependencias: solo necesita Node.js instalado en la PC.
//  Ejecutar:  node server.js   (o doble clic en INICIAR.bat)
//  Se sincroniza con la nube (Firebase) para que los hermanos suban
//  alabanzas desde sus casas. Configuración en config.js
// =============================================================
const http = require('http');
const vm = require('vm');
const { crearNube, masNuevo } = require('./sync');
const { crearRecursos } = require('./recursos');
const { crearBiblias } = require('./biblias');
const { crearFacebook } = require('./facebook');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

// 1.14.1: si el 3000 ya lo usa otro programa de la PC (pasa en PCs con vMix u otros programas), se usa el siguiente libre
let PUERTO = +process.env.PUERTO || 3000;
const PUERTO_FIJO = !!process.env.PUERTO;
let intentosPuerto = 0;
// Programa (.exe): los datos, los fondos y config.js viven en Documentos\Alabanzas MMM
// (ALABANZAS_CARPETA). Con INICIAR.bat siguen en esta misma carpeta, como siempre.
const RAIZ = process.env.ALABANZAS_CARPETA || __dirname;
const PUBLICO = path.join(__dirname, 'public');
const FONDOS = path.join(RAIZ, 'fondos');
const DATOS = path.join(RAIZ, 'datos');
const ARCH_CANCIONES = path.join(DATOS, 'canciones.json');
const ARCH_ESTADO = path.join(DATOS, 'estado.json');
const RESPALDOS = path.join(DATOS, 'respaldos');
const RECURSOS = path.join(RAIZ, 'recursos');   // fotos, videos, presentaciones y audios del culto

for (const d of [FONDOS, DATOS, RESPALDOS, RECURSOS]) fs.mkdirSync(d, { recursive: true });

// ---------- Configuración (config.js) ----------
function leerConfig() {
  const arch = path.join(RAIZ, 'config.js');
  if (!fs.existsSync(arch)) return {};
  try {
    const codigo = fs.readFileSync(arch, 'utf8') + `
;({ firebaseConfig: typeof firebaseConfig !== 'undefined' ? firebaseConfig : null,
    CLAVE_HERMANOS: typeof CLAVE_HERMANOS !== 'undefined' ? CLAVE_HERMANOS : undefined,
    CLAVE_CONTROL: typeof CLAVE_CONTROL !== 'undefined' ? CLAVE_CONTROL : undefined,
    DIRECCION_WEB: typeof DIRECCION_WEB !== 'undefined' ? DIRECCION_WEB : '',
    CODIGO_GRUPO: typeof CODIGO_GRUPO !== 'undefined' ? CODIGO_GRUPO : '',
    NOMBRE_GRUPO: typeof NOMBRE_GRUPO !== 'undefined' ? NOMBRE_GRUPO : '' })`;
    return vm.runInNewContext(codigo, {}, { timeout: 1000 }) || {};
  } catch (e) {
    console.log('\n   ⚠ Hay un error en config.js: ' + e.message + '\n');
    return {};
  }
}
const CONFIG = leerConfig();

// Código secreto del grupo en la nube: se crea solo la primera vez y se guarda en datos/codigo-grupo.txt
function codigoGrupo() {
  if (CONFIG.CODIGO_GRUPO && String(CONFIG.CODIGO_GRUPO).length >= 16) return String(CONFIG.CODIGO_GRUPO).trim();
  const arch = path.join(DATOS, 'codigo-grupo.txt');
  try { const c = fs.readFileSync(arch, 'utf8').trim(); if (c.length >= 16) return c; } catch {}
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  let c = 'mmm-';
  for (const b of crypto.randomBytes(20)) c += letras[b % letras.length];
  fs.writeFileSync(arch, c);
  return c;
}
const CODIGO = codigoGrupo();
const ENLACE_GRUPO = CONFIG.DIRECCION_WEB ? String(CONFIG.DIRECCION_WEB).replace(/#.*$/, '') + '#' + CODIGO : '';

// ---------- Claves de acceso (para la red WiFi de la iglesia) ----------
//  CLAVE_HERMANOS: para agregar/editar alabanzas y ver acordes (se comparte con el grupo)
//  CLAVE_CONTROL:  para manejar la pantalla LED y los fondos (solo el encargado)
//  Las claves cambiadas desde el Control (botón "Cambiar claves") se guardan en datos/claves.json
const ARCH_CLAVES = path.join(DATOS, 'claves.json');
const clavesGuardadas = (() => { try { return JSON.parse(fs.readFileSync(ARCH_CLAVES, 'utf8')) || {}; } catch { return {}; } })();
let CLAVE_HERMANOS = String(process.env.CLAVE_HERMANOS || clavesGuardadas.hermanos || CONFIG.CLAVE_HERMANOS || 'alabanzas');
let CLAVE_CONTROL = String(process.env.CLAVE_CONTROL || clavesGuardadas.control || CONFIG.CLAVE_CONTROL || 'control');
const clavesPorDefecto = () => CLAVE_HERMANOS === 'alabanzas' || CLAVE_CONTROL === 'control';
const CLAVES_POR_DEFECTO = clavesPorDefecto();
if (CLAVE_HERMANOS === CLAVE_CONTROL) console.log('   ⚠ CLAVE_HERMANOS y CLAVE_CONTROL deben ser distintas.');
const ARCH_SECRETO = path.join(DATOS, 'secreto.key');
let SECRETO;
try { SECRETO = fs.readFileSync(ARCH_SECRETO, 'utf8').trim(); } catch {}
if (!SECRETO) { SECRETO = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(ARCH_SECRETO, SECRETO); }
const DURACION_SESION = 365 * 24 * 3600 * 1000; // un año: entran una vez y queda recordado

function firmar(rol, expira) {
  const clave = rol === 'control' ? CLAVE_CONTROL : CLAVE_HERMANOS; // si cambias la clave, se cierran las sesiones
  return crypto.createHmac('sha256', SECRETO).update(`${rol}.${expira}.${clave}`).digest('base64url');
}
function crearSesion(rol) { const exp = Date.now() + DURACION_SESION; return `${rol}.${exp}.${firmar(rol, exp)}`; }
function rolDe(req) {
  const m = /(?:^|;\s*)sesion=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const [rol, exp, firma] = decodeURIComponent(m[1]).split('.');
  if (!['hermano', 'control'].includes(rol) || !(+exp > Date.now())) return null;
  const esperada = firmar(rol, exp);
  if (!firma || firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return null;
  return rol;
}
function igualSeguro(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest(), hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
// la última IP de X-Forwarded-For es la que puso el proxy del Synology (no se puede falsificar)
function ipDe(req) { const l = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean); return l.length ? l[l.length - 1] : req.socket.remoteAddress; }
function esHttps(req) { return req.headers['x-forwarded-proto'] === 'https' || !!req.socket.encrypted; }

// Bloqueo contra quien intenta adivinar la clave: 8 intentos fallidos = 15 minutos bloqueado
const intentos = new Map();
function bloqueado(ip) { const x = intentos.get(ip); return x && x.hasta > Date.now(); }
function fallo(ip) {
  const x = intentos.get(ip) || { n: 0, hasta: 0 };
  x.n++; if (x.n >= 8) { x.hasta = Date.now() + 15 * 60 * 1000; x.n = 0; }
  intentos.set(ip, x);
}
setInterval(() => { const ahora = Date.now(); for (const [ip, x] of intentos) if (x.hasta < ahora && x.n === 0) intentos.delete(ip); }, 3600 * 1000);

// ---------- Datos ----------
function leerJSON(arch, porDefecto) {
  try { return JSON.parse(fs.readFileSync(arch, 'utf8')); } catch { return porDefecto; }
}
function guardarJSON(arch, datos) {
  const tmp = arch + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(datos, null, 2), 'utf8');
  fs.renameSync(tmp, arch);
}

let canciones = leerJSON(ARCH_CANCIONES, []);
// cultos armados en la app de los celulares (c_ culto, t_ alabanza del culto, b_ bloque), tal como vienen de la nube
const ARCH_PROGRAMA = path.join(DATOS, 'programa.json');
let programa = leerJSON(ARCH_PROGRAMA, {});
let estado = Object.assign({
  cancionId: null,      // canción en pantalla
  seccion: 0,           // número de diapositiva
  fondo: null,          // archivo de video/imagen en /fondos
  negro: false,         // pantalla en negro
  ocultarTexto: false,  // solo fondo, sin letra
  mostrarCantante: true,
  tamanoLetra: 100,     // % del tamaño automático
  listaCulto: [],       // ids de canciones del culto de hoy
  modo: 'cancion',      // qué se ve: 'cancion' | 'recurso' | 'biblia'
  recurso: null,        // { id, p }  foto / video / página de presentación en pantalla
  medio: { play: true, n: 0 },          // video en pantalla: reproduciendo y n.º de reinicios
  audio: null,          // { id, play, n }  audio sonando en la PC
  biblia: null,         // { ver, ver2, l, c, v }  versículo en pantalla (libro, capítulo, versículo desde 0)
  brillo: 100,          // brillo de toda la pantalla LED (para que no encandile)
  recursosHoy: [],      // recursos y pasajes del culto de hoy: [{ t:'r', id } | { t:'b', ver, l, c, v }] (los de la app llevan además app, ref…)
  anuncios: [],         // anuncios guardados: [{ id, titulo, texto }]
  anuncio: null,        // { titulo, texto }  anuncio en pantalla completa (modo 'anuncio')
  cinta: null,          // texto que corre abajo de la pantalla, encima de todo
  crono: null           // { total, resto, corre, fin, como:'grande'|'esquina', titulo }  cuenta regresiva
}, leerJSON(ARCH_ESTADO, {}));
if (!Array.isArray(estado.recursosHoy)) estado.recursosHoy = [];

// ---------- Cultos (Dominical, Enseñanza…) para ordenar los recursos ----------
const ARCH_CULTOS = path.join(DATOS, 'cultos.json');
let cultos = leerJSON(ARCH_CULTOS, null) || [{ id: 'dominical', nombre: 'Dominical' }, { id: 'ensenanza', nombre: 'Enseñanza' }];

// ---------- Recursos y Biblias ----------
const recursos = crearRecursos({
  carpeta: RECURSOS, archivoDatos: path.join(DATOS, 'recursos.json'),
  alCambiar: () => emitir('recursos', {}),
  // si se borra un recurso, sale de la pantalla y de la lista de hoy
  alBorrar: ids => {
    let c = false;
    const antes = estado.recursosHoy.length;
    estado.recursosHoy = estado.recursosHoy.filter(x => !(x.t === 'r' && ids.includes(x.id)));
    if (antes !== estado.recursosHoy.length) c = true;
    if (estado.recurso && ids.includes(estado.recurso.id)) { estado.recurso = null; if (estado.modo === 'recurso') estado.modo = 'cancion'; c = true; }
    if (estado.audio && ids.includes(estado.audio.id)) { estado.audio = null; c = true; }
    if (c) { guardarEstado(); emitir('estado', estado); }
  }
});
const biblias = crearBiblias({ incluidas: path.join(__dirname, 'biblias'), propias: path.join(DATOS, 'biblias') });

function guardarCanciones() {
  guardarJSON(ARCH_CANCIONES, canciones);
  // respaldo diario
  const hoy = new Date().toISOString().slice(0, 10);
  const resp = path.join(RESPALDOS, `canciones-${hoy}.json`);
  try {
    fs.copyFileSync(ARCH_CANCIONES, resp);
    // se guardan los últimos 60 días
    const viejos = fs.readdirSync(RESPALDOS).filter(f => /^canciones-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().slice(0, -60);
    for (const f of viejos) fs.unlinkSync(path.join(RESPALDOS, f));
  } catch {}
}
function guardarEstado() { guardarJSON(ARCH_ESTADO, estado); }

// Cuando el cronómetro llega a 0:00, la pantalla no se queda vacía: pasa sola al mensaje o la imagen elegida.
// Lo hace el servidor, así funciona aunque nadie esté mirando el Control.
setInterval(() => {
  // el saludo se quita solo cuando se cumple su tiempo
  let quitar = false;
  if (estado.saludo && estado.saludo.hasta && Date.now() >= estado.saludo.hasta) { estado.saludo = null; quitar = true; }
  if (estado.muro && estado.muro.hasta && Date.now() >= estado.muro.hasta) { estado.muro = null; quitar = true; }
  if (estado.avisoFlot && estado.avisoFlot.hasta && Date.now() >= estado.avisoFlot.hasta) { estado.avisoFlot = null; quitar = true; }
  if (quitar) { guardarEstado(); emitir('estado', estado); }
  const c = estado.crono;
  if (!c || !c.corre || Date.now() < c.fin) return;
  c.corre = false; c.resto = 0; c.fin = 0;
  const f = c.alFin;
  if (f && f.tipo === 'mensaje' && f.texto) {
    Object.assign(estado, { modo: 'anuncio', anuncio: { titulo: '', texto: f.texto }, negro: false, ocultarTexto: false });
    c.oculto = true;
  } else if (f && f.tipo === 'imagen' && recursos.buscar(f.id)) {
    Object.assign(estado, { modo: 'recurso', recurso: { id: f.id, p: 0 }, negro: false });
    c.oculto = true;
  }
  guardarEstado();
  emitir('estado', estado);
}, 500);
// las borradas se guardan marcadas (para avisar a la nube), pero no se muestran
const visibles = () => canciones.filter(c => !c.borrada).map(({ _pendiente, ...c }) => c);
const existe = id => canciones.some(c => c.id === id && !c.borrada);

// ---------- Eventos en vivo (SSE) ----------
const clientes = new Set();
// Página de saludos para OBS (solo desde esta misma PC): recibe únicamente el saludo en pantalla
const clientesSaludo = new Set();
const datosSaludo = () => JSON.stringify({ saludo: estado.saludo || null, muro: estado.muro || null, modo: estado.saludoModo || 'arriba', donde: estado.saludoDonde || 'led', tam: estado.saludoTam || 'grande', ahora: Date.now() });
function emitir(tipo, datos) {
  const msg = `event: ${tipo}\ndata: ${JSON.stringify(datos)}\n\n`;
  for (const res of clientes) { try { res.write(msg); } catch {} }
  if (tipo === 'estado') { const m = `event: saludo\ndata: ${datosSaludo()}\n\n`; for (const res of clientesSaludo) { try { res.write(m); } catch {} } }
}
setInterval(() => { for (const res of [...clientes, ...clientesSaludo]) { try { res.write(': ping\n\n'); } catch {} } }, 20000);
// solo para el Control (los comentarios de Facebook no van a los celulares de los hermanos)
function emitirControl(tipo, datos) {
  const msg = `event: ${tipo}\ndata: ${JSON.stringify(datos)}\n\n`;
  for (const res of clientes) if (res.esControl) { try { res.write(msg); } catch {} }
}
const LECTURA_VMIX = /^\/(vmix|eventos|crono-estilos\.(css|js)|fuentes\/[\w.-]+|api\/(canciones|recursos|estado|biblias(\/\d+)?(\/[\w-]+\/\d+\/\d+)?|biblias\/[\w-]+\/\d+\/\d+)|fondos\/.*|recursos\/.*)$/;
const esEstaPC = req => !req.headers['x-forwarded-for'] && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

// ---------- Comentarios del directo de Facebook ----------
const facebook = crearFacebook({
  archivo: path.join(DATOS, 'facebook.json'), url: process.env.URL_GRAPH,
  alCambiar: r => emitirControl('facebook', r),
  // opción "pasar solos a la cola": los comentarios nuevos entran a la cola de saludos
  alComentarios(nuevos) {
    const cola = (estado.saludos || []).slice();
    for (const c of nuevos) {
      if (cola.length >= 50) break;
      cola.push({ id: 'fb' + c.id.replace(/\W/g, '').slice(-30), n: c.n || 'Desde Facebook', l: '', m: c.m });
      c.est = 'cola';
    }
    estado.saludos = cola; guardarEstado(); emitir('estado', estado);
  }
});

// ---------- Nube ----------
const nube = crearNube({
  config: CONFIG, datosDir: DATOS, codigo: CODIGO,
  urlAuth: process.env.URL_AUTH, urlToken: process.env.URL_TOKEN, urlFirestore: process.env.URL_FIRESTORE,
  obtenerCanciones: () => canciones,
  guardar: () => guardarCanciones(),
  // llegan alabanzas desde la nube: se queda la versión más nueva
  aplicarRemotas(remotas) {
    let n = 0;
    for (const r of remotas) {
      const local = canciones.find(c => c.id === r.id);
      const limpia = {
        id: r.id, titulo: String(r.titulo || 'Sin título'), cantante: r.cantante || '', tono: r.tono || '', autor: r.autor || '',
        letra: r.letra || '', notas: r.notas || '', creada: r.creada || r.actualizada || '', actualizada: r.actualizada || '', borrada: !!r.borrada
      };
      if (!local) { canciones.push(limpia); n++; continue; }
      if (local._pendiente && local.actualizada > limpia.actualizada) continue; // lo de la PC es más nuevo
      const igual = ['titulo', 'cantante', 'tono', 'autor', 'letra', 'notas', 'borrada'].every(k => (local[k] ?? '') === (limpia[k] ?? '') || (k === 'borrada' && !!local[k] === limpia[k]));
      Object.assign(local, limpia); delete local._pendiente;
      if (!igual) n++;
    }
    if (n) {
      guardarCanciones();
      const antes = estado.listaCulto.length;
      estado.listaCulto = estado.listaCulto.filter(existe);
      if (estado.cancionId && !existe(estado.cancionId)) { estado.cancionId = null; estado.seccion = 0; }
      if (antes !== estado.listaCulto.length) guardarEstado();
      emitir('canciones', {}); emitir('estado', estado);
    }
    return n;
  },
  obtenerCulto: () => estado.listaCulto.slice(),
  aplicarPrograma(docs) {
    for (const d of docs) {
      const local = programa[d.id];
      if (local && local._pendiente && local.actualizada > (d.actualizada || '')) continue; // lo de la PC es más nuevo
      programa[d.id] = d;
    }
    guardarJSON(ARCH_PROGRAMA, programa);
    return docs.length;
  },
  revisarCulto: () => revisarCulto(),
  obtenerProgramaPendiente: () => Object.values(programa).filter(d => d._pendiente),
  programaSubido(subidos) {
    for (const [id, actualizada] of subidos) if (programa[id] && programa[id].actualizada === actualizada) delete programa[id]._pendiente;
    guardarJSON(ARCH_PROGRAMA, programa);
  },
  aplicarCulto(lista) {
    estado.listaCulto = lista.filter(existe).filter((id, i, a) => a.indexOf(id) === i);
    guardarEstado(); emitir('estado', estado);
  },
  obtenerEnVivo: () => ({ cancionId: estado.cancionId || '', seccion: estado.seccion || 0 }),
  alBajar: n => console.log(`   [nube] ${n} alabanza(s) nueva(s) o cambiada(s) guardadas en la PC`),
  alCambiarEstado: e => emitir('nube', e)
});

// ---------- Culto de hoy armado en la app ----------
// Si en la app hay un culto con fecha de hoy, sus alabanzas (en el orden de la app, con quién canta y el tono)
// pasan solas a la lista "Culto de hoy" del Control. Se puede cambiar a mano; si en la app lo cambian, se vuelve a poner.
function hoyLocal() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
// 1.14.0: partes del culto compartidas con la app. El "tipo" de cada alabanza del culto es 'adoracion', 'coros', ''
// o el nombre de otra parte (Ofrendas, Especiales, Especial Damas…). El culto guarda en "partes" el orden de sus partes;
// si no lo tiene, vale "primero" (Adoración o Coros primero). Lo de "sin parte" ('') va al final.
const CLAVE_PARTE = { 'Adoración': 'adoracion', 'Coros': 'coros' };
const claveParte = n => CLAVE_PARTE[n] || String(n == null ? '' : n).trim().slice(0, 30);
function ordenPartes(cu, tipos) {
  const l = (cu && Array.isArray(cu.partes) && cu.partes.length ? cu.partes : (cu && cu.primero === 'coros' ? ['coros', 'adoracion'] : ['adoracion', 'coros']))
    .map(x => String(x == null ? '' : x)).filter((x, i, a) => a.indexOf(x) === i);
  for (const t of tipos || []) if (t && !l.includes(t)) l.push(t);
  if (!l.includes('')) l.push('');
  return l;
}
function ordenarTurnos(cu, ts) {
  const o = ordenPartes(cu, ts.map(t => t.tipo || '')), r = t => o.indexOf(t.tipo || '');
  return ts.sort((a, b) => r(a) - r(b) || (+a.orden || 0) - (+b.orden || 0));
}
function cultoDeApp() {
  const hoy = hoyLocal();
  const cultos = Object.values(programa).filter(d => d.id.startsWith('c_') && !d.borrada && d.fecha === hoy)
    .sort((a, b) => String(a.actualizada || '').localeCompare(String(b.actualizada || '')));
  if (!cultos.length) return null;
  const turnos = [];
  for (const cu of cultos) {
    ordenarTurnos(cu, Object.values(programa).filter(t => t.id.startsWith('t_') && !t.borrada && t.cultoId === cu.id)).forEach(t => turnos.push(t));
  }
  return { nombre: cultos.map(c => c.nombre || 'Culto').join(' + '), fecha: hoy, turnos };
}
// 1.7.6: cultos de la app con sus alabanzas en orden (desde una semana atrás), para ensayarlos
// desde la pestaña Alabanzas. Solo se miran: no cambian la lista de "Hoy".
function cultosDeApp() {
  const d = new Date(); d.setDate(d.getDate() - 7);
  const desde = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return Object.values(programa).filter(c => c.id.startsWith('c_') && !c.borrada && c.fecha >= desde)
    .sort((a, b) => a.fecha.localeCompare(b.fecha)).map(c => {
      const turnos = ordenarTurnos(c, Object.values(programa).filter(t => t.id.startsWith('t_') && !t.borrada && t.cultoId === c.id && existe(t.cancionId)))
        .map(t => ({ cancionId: t.cancionId, cantante: t.cantante || '', tono: t.tono || '', tipo: t.tipo || '' }));
      return { id: c.id, fecha: c.fecha, nombre: c.nombre || 'Culto', turnos };
    });
}
// 1.17.0: los versículos que agregan en la app al culto de hoy aparecen en "Culto de hoy" (nunca salen solos a la LED).
// estado.versApp recuerda lo que ya se puso: si el encargado quita uno, no vuelve salvo que lo cambien en la app.
function revisarVersiculos() {
  const hoy = hoyLocal(), vivos = Object.values(programa).filter(d => !d.borrada);
  const bloques = vivos.filter(d => d.id.startsWith('c_') && d.fecha === hoy)
    .sort((a, b) => String(a.actualizada || '').localeCompare(String(b.actualizada || '')))
    .flatMap(cu => ordenarTurnos(cu, vivos.filter(b => b.id.startsWith('b_') && b.clase === 'versiculo' && b.cultoId === cu.id)));
  const antes = estado.versApp || {}, ahora = {}, deApp = new Map();
  for (const b of bloques) {
    const ref = String(b.ref || ''), titulo = String(b.titulo || ''), texto = String(b.texto || '');
    const p = biblias.cita(ref) || (!ref && !texto ? biblias.cita(titulo) : null);
    ahora[b.id] = JSON.stringify([ref, texto, titulo, b.responsable || '']);
    // si la cita no se entiende, se guarda el texto que llegó del celular para poder proyectarlo
    deApp.set(b.id, Object.assign({ t: 'b', app: b.id, ref, titulo, responsable: String(b.responsable || '') }, p || { ver: '', texto }));
  }
  const estan = new Set();
  const lista = estado.recursosHoy.flatMap(x => {
    if (!x.app) return [x]; // lo puesto a mano no se toca
    const nuevo = deApp.get(x.app);
    if (!nuevo) return [];
    estan.add(x.app); return [nuevo];
  });
  for (const [id, x] of deApp) if (!estan.has(id) && antes[id] !== ahora[id]) lista.push(x);
  if (JSON.stringify([lista, ahora]) === JSON.stringify([estado.recursosHoy, antes])) return;
  estado.recursosHoy = lista; estado.versApp = ahora;
  guardarEstado(); emitir('estado', estado);
}
function revisarCulto(vaciarSiNada) {
  // 1.14.2: la lista de "Culto de hoy" vale solo para su día. Al día siguiente se vacía,
  // aunque hoy no haya culto en la app (antes quedaban las alabanzas de ayer).
  const hoy = hoyLocal();
  if (!estado.listaDia) estado.listaDia = (estado.cultoApp && estado.cultoApp.fecha) || hoy;
  if (estado.listaDia !== hoy) {
    estado.listaDia = hoy;
    estado.listaCulto = []; estado.partesCulto = {}; estado.cultoApp = null; estado.cultoAppFirma = '-';
    console.log('   [culto] cambió el día: se vació "Culto de hoy"');
  }
  revisarVersiculos();
  const c = cultoDeApp();
  const ids = c ? c.turnos.map(t => t.cancionId).filter(existe).filter((id, i, a) => a.indexOf(id) === i) : [];
  const info = {};
  if (c) for (const t of c.turnos) if (!info[t.cancionId]) info[t.cancionId] = { cantante: t.cantante || '', tono: t.tono || '', tipo: t.tipo || '' };
  const firma = c ? JSON.stringify([c.nombre, c.fecha, ids, info]) : '';
  if (firma === (estado.cultoAppFirma || '')) return;
  estado.cultoAppFirma = firma;
  // 1.13.0: las partes puestas a mano (Ofrendas, Especiales…) valen para un día: con un culto de otra fecha empiezan de cero
  if (c && (!estado.cultoApp || estado.cultoApp.fecha !== c.fecha)) estado.partesCulto = {};
  estado.cultoApp = c ? { nombre: c.nombre, fecha: c.fecha, info } : null;
  if (c) estado.listaCulto = ids; else if (vaciarSiNada) estado.listaCulto = [];
  guardarEstado(); emitir('estado', estado);
  if (c) console.log(`   [nube] culto de hoy de la app: ${c.nombre} (${ids.length} alabanzas)`);
}
// 1.8.4: lo que se agrega, quita u ordena en "Hoy" desde la PC también cambia el culto de hoy en la app.
// "Vaciar" solo limpia la lista de la PC: no borra nada del culto de la app.
function llevarCultoALaApp(antes, lista) {
  const c = cultoDeApp();
  if (!c || (!lista.length && antes.length > 1)) return;
  const ahora = new Date().toISOString();
  const poner = (t, cambios) => { programa[t.id] = { ...t, ...cambios, actualizada: ahora, _pendiente: true }; };
  const quitadas = antes.filter(id => !lista.includes(id));
  for (const t of c.turnos) if (quitadas.includes(t.cancionId)) poner(t, { borrada: true });
  const quedan = c.turnos.filter(t => !quitadas.includes(t.cancionId));
  const cultos = Object.values(programa).filter(d => d.id.startsWith('c_') && !d.borrada && d.fecha === c.fecha)
    .sort((a, b) => String(a.actualizada || '').localeCompare(String(b.actualizada || '')));
  // 1.14.0: la parte puesta en la PC (🏷 o ▲▼ en el borde) pasa a la app
  const pcs = estado.partesCulto || {}, tipoPC = id => id in pcs ? claveParte(pcs[id]) : null;
  // un turno por alabanza, en el orden de la PC (las que faltan en la app se crean)
  const orden = lista.map(id => quedan.find(t => t.cancionId === id) || { cancionId: id, nuevo: true });
  const valores = orden.filter(t => !t.nuevo).map(t => +t.orden || 0).sort((a, b) => a - b);
  let ultimo = valores.length ? valores[valores.length - 1] : 0;
  while (valores.length < orden.length) { ultimo = Math.max(ultimo + 1, Date.now()); valores.push(ultimo); }
  let previo = null;
  orden.forEach((t, i) => {
    const vecino = previo || orden.find(x => !x.nuevo);
    let cu = cultos.findIndex(x => x.id === (t.nuevo ? vecino && vecino.cultoId : t.cultoId));
    if (cu < 0) cu = cultos.length - 1;
    // cada alabanza se queda en su parte (la que se le puso en la PC, o la que ya tenía); una nueva toma la de la de arriba.
    // El orden de las partes sale del orden de la PC (más abajo).
    let tipo = tipoPC(t.cancionId);
    if (tipo === null) tipo = t.nuevo ? (vecino && vecino.tipo) || '' : t.tipo || '';
    if (previo) { const cp = cultos.findIndex(x => x.id === previo.cultoId); if (cu < cp) cu = cp; }
    const cultoId = cultos[cu].id;
    if (t.nuevo) {
      const song = canciones.find(x => x.id === t.cancionId) || {};
      const nuevo = { id: 't_' + crypto.randomBytes(6).toString('hex'), cultoId, cancionId: t.cancionId, cantante: song.cantante || '', tono: song.tono || '', tipo, orden: valores[i], borrada: false };
      poner(nuevo, {}); previo = nuevo;
    } else {
      if (t.cultoId !== cultoId || (t.tipo || '') !== tipo || (+t.orden || 0) !== valores[i]) poner(t, { cultoId, tipo, orden: valores[i] });
      previo = { ...t, cultoId, tipo };
    }
    orden[i] = { ...orden[i], cultoId, tipo };
  });
  // el orden de las partes de la PC (▲▼ de la franja) queda guardado en cada culto de la app
  for (const cu of cultos) {
    const enPC = orden.filter(t => t.cultoId === cu.id).map(t => t.tipo || '').filter((x, k, a) => a.indexOf(x) === k);
    if (!enPC.length) continue;
    const partes = enPC.concat(ordenPartes(cu, []).filter(x => !enPC.includes(x)));
    const viejo = JSON.stringify(ordenPartes(cu, enPC));
    if (JSON.stringify(partes) === viejo) continue;
    const ia = partes.indexOf('adoracion'), ic = partes.indexOf('coros');
    poner(cu, { partes, primero: ic >= 0 && (ia < 0 || ic < ia) ? 'coros' : 'adoracion' });
  }
  estado.partesCulto = {}; // ya están en la app: desde ahora salen de ahí
  guardarJSON(ARCH_PROGRAMA, programa);
  revisarCulto();
  guardarEstado(); emitir('estado', estado);
  nube.marcarCancion(); // sube los cambios pronto
}
// 1.7.6: si quedó un ensayo elegido con la 1.7.5, se quita y "Hoy" vuelve a ser solo el culto de hoy
if ('cultoElegido' in estado) { delete estado.cultoElegido; delete estado.cultoElegidoDia; estado.cultoAppFirma = '-'; revisarCulto(true); }
revisarCulto();
setInterval(() => revisarCulto(), 60000); // por si cambia el día con el programa abierto

// Si copias videos directamente a la carpeta "fondos" (por ejemplo desde Windows a la carpeta del Synology),
// el Control los muestra solo, sin recargar.
let tFondos;
try { fs.watch(FONDOS, () => { clearTimeout(tFondos); tFondos = setTimeout(() => emitir('fondos', {}), 1500); }); } catch {}

// ---------- Utilidades HTTP ----------
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.mkv': 'video/x-matroska',
  '.bmp': 'image/bmp', '.pdf': 'application/pdf', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.opus': 'audio/ogg'
};
const EXT_FONDO = ['.mp4', '.webm', '.mov', '.m4v', '.jpg', '.jpeg', '.png', '.gif', '.webp'];

function json(res, codigo, datos) {
  res.writeHead(codigo, { 'Content-Type': TIPOS['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(datos));
}
function leerCuerpo(req, limite = 2e6) {
  return new Promise((ok, mal) => {
    let datos = ''; let tam = 0;
    req.on('data', c => { tam += c.length; if (tam > limite) { mal(new Error('Demasiado grande')); req.destroy(); } else datos += c; });
    req.on('end', () => { try { ok(datos ? JSON.parse(datos) : {}); } catch (e) { mal(e); } });
    req.on('error', mal);
  });
}
function servirArchivo(req, res, arch) {
  fs.stat(arch, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('No encontrado'); }
    const tipo = TIPOS[path.extname(arch).toLowerCase()] || 'application/octet-stream';
    const rango = req.headers.range;
    if (rango) { // necesario para que los videos se reproduzcan en bucle sin cortes
      const m = /bytes=(\d*)-(\d*)/.exec(rango);
      let ini = m && m[1] ? parseInt(m[1]) : 0;
      let fin = m && m[2] ? parseInt(m[2]) : st.size - 1;
      if (ini >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      fin = Math.min(fin, st.size - 1);
      res.writeHead(206, { 'Content-Type': tipo, 'Content-Range': `bytes ${ini}-${fin}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': fin - ini + 1 });
      fs.createReadStream(arch, { start: ini, end: fin }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': tipo.startsWith('text/') ? 'no-cache' : 'max-age=3600' });
      fs.createReadStream(arch).pipe(res);
    }
  });
}
function dentroDe(base, rel) {
  const p = path.normalize(path.join(base, rel));
  return p.startsWith(base + path.sep) || p === base ? p : null;
}
function normalizarId(n) { return String(n).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'culto'; }
function leerTexto(req, limite) {
  return new Promise((ok, mal) => {
    const partes = []; let tam = 0;
    req.on('data', c => { tam += c.length; if (tam > limite) { mal(new Error('Archivo demasiado grande')); req.destroy(); } else partes.push(c); });
    req.on('end', () => ok(Buffer.concat(partes).toString('utf8')));
    req.on('error', mal);
  });
}
function nombreSeguro(n) {
  return String(n || '').replace(/[\\/:*?"<>|]+/g, '_').replace(/^\.+/, '').slice(0, 120);
}
function ipsLocales() {
  const ips = [];
  for (const lista of Object.values(os.networkInterfaces()))
    for (const i of lista || []) if (i.family === 'IPv4' && !i.internal) ips.push(i.address);
  return ips;
}
function listarFondos() {
  return fs.readdirSync(FONDOS)
    .filter(f => EXT_FONDO.includes(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b))
    .map(f => ({ nombre: f, tipo: /\.(mp4|webm|mov|m4v)$/i.test(f) ? 'video' : 'imagen' }));
}

// ---------- Rutas ----------
const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let ruta;
  try { ruta = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  try {
    // ===== Acceso =====
    if (ruta === '/api/login' && req.method === 'POST') {
      const ip = ipDe(req);
      if (bloqueado(ip)) return json(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
      const { clave } = await leerCuerpo(req, 2000);
      let rol = null;
      if (igualSeguro(clave, CLAVE_CONTROL)) rol = 'control';
      else if (igualSeguro(clave, CLAVE_HERMANOS)) rol = 'hermano';
      if (!rol) { fallo(ip); return json(res, 401, { error: 'Clave incorrecta' }); }
      intentos.delete(ip);
      res.setHeader('Set-Cookie', `sesion=${crearSesion(rol)}; Path=/; Max-Age=${DURACION_SESION / 1000}; HttpOnly; SameSite=Lax${esHttps(req) ? '; Secure' : ''}`);
      return json(res, 200, { rol });
    }
    if (ruta === '/api/salir') {
      res.setHeader('Set-Cookie', 'sesion=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
      res.writeHead(302, { Location: '/login' }); return res.end();
    }
    // OBS (en esta misma PC) entra sin clave a la página de saludos con fondo transparente
    if ((ruta === '/saludos' || ruta === '/comun.js') && esEstaPC(req)) return servirArchivo(req, res, path.join(PUBLICO, ruta === '/saludos' ? 'saludos.html' : 'comun.js'));
    if (ruta === '/eventos-saludo' && esEstaPC(req)) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`event: saludo\ndata: ${datosSaludo()}\n\n`);
      clientesSaludo.add(res); req.on('close', () => clientesSaludo.delete(res));
      return;
    }
    const libres = ['/login', '/estilo.css', '/icono.svg', '/manifest.json'];
    if (libres.includes(ruta)) {
      return servirArchivo(req, res, path.join(PUBLICO, ruta === '/login' ? 'login.html' : ruta.slice(1)));
    }
    // 1.16.0: vMix (en esta misma PC) entra sin clave a /vmix y a lo que esa página necesita, solo para leer
    let rol = rolDe(req);
    if (!rol && req.method === 'GET' && esEstaPC(req) && LECTURA_VMIX.test(ruta)) rol = 'pantalla';
    const esPagina = !ruta.startsWith('/api/') && ruta !== '/eventos' && !ruta.startsWith('/fondos/') && !ruta.startsWith('/recursos/') && !/\.\w+$/.test(ruta);
    const necesitaControl = ruta === '/control' || ruta === '/api/respaldo' ||
      (/^\/api\/(fondos|recursos|cultos|biblias)/.test(ruta) && req.method !== 'GET');
    if (!rol || (necesitaControl && rol !== 'control')) {
      if (esPagina) {
        res.writeHead(302, { Location: '/login?volver=' + encodeURIComponent(ruta) + (necesitaControl ? '&control=1' : '') });
        return res.end();
      }
      return json(res, rol ? 403 : 401, { error: rol ? 'Solo el encargado de la pantalla puede hacer esto' : 'Debes entrar con la clave' });
    }

    // --- eventos en vivo
    if (ruta === '/eventos') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(`event: estado\ndata: ${JSON.stringify(estado)}\n\n`);
      res.esControl = rol === 'control';
      clientes.add(res);
      req.on('close', () => clientes.delete(res));
      return;
    }

    // --- canciones
    if (ruta === '/api/canciones' && req.method === 'GET') return json(res, 200, visibles());
    if (ruta === '/api/canciones' && req.method === 'POST') {
      const c = await leerCuerpo(req);
      if (!c.titulo || !String(c.titulo).trim()) return json(res, 400, { error: 'Falta el título' });
      const ahora = new Date().toISOString();
      const limpia = {
        titulo: String(c.titulo).trim().slice(0, 150),
        cantante: String(c.cantante || '').trim().slice(0, 80),
        tono: String(c.tono || '').trim().slice(0, 12),
        autor: String(c.autor || '').trim().slice(0, 100),
        letra: String(c.letra || '').replace(/\r\n/g, '\n').slice(0, 30000),
        notas: String(c.notas || '').trim().slice(0, 500)
      };
      let cancion = c.id && canciones.find(x => x.id === c.id);
      if (cancion) Object.assign(cancion, limpia, { actualizada: ahora, borrada: false, _pendiente: true });
      else { cancion = Object.assign({ id: crypto.randomUUID(), creada: ahora, actualizada: ahora, borrada: false, _pendiente: true }, limpia); canciones.push(cancion); }
      guardarCanciones();
      emitir('canciones', { id: cancion.id });
      nube.marcarCancion();
      const { _pendiente, ...sin } = cancion;
      return json(res, 200, sin);
    }
    if (ruta.startsWith('/api/canciones/') && req.method === 'DELETE') {
      const id = ruta.split('/').pop();
      const c = canciones.find(x => x.id === id && !x.borrada);
      if (!c) return json(res, 404, { error: 'No existe' });
      Object.assign(c, { borrada: true, actualizada: new Date().toISOString(), _pendiente: true });
      const enCulto = estado.listaCulto.includes(id);
      estado.listaCulto = estado.listaCulto.filter(x => x !== id);
      if (estado.cancionId === id) { estado.cancionId = null; estado.seccion = 0; }
      guardarCanciones(); guardarEstado();
      emitir('canciones', { id }); emitir('estado', estado);
      nube.marcarCancion(); if (enCulto) nube.marcarCulto();
      return json(res, 200, { ok: true });
    }

    // --- estado de la pantalla
    if (ruta === '/api/estado' && req.method === 'GET') return json(res, 200, estado);
    if (ruta === '/api/estado' && req.method === 'POST') {
      const cambios = await leerCuerpo(req);
      // los hermanos solo pueden armar la lista del culto; la pantalla la maneja el control
      const permitidos = rol === 'control'
        ? ['cancionId', 'seccion', 'fondo', 'negro', 'ocultarTexto', 'mostrarCantante', 'tamanoLetra', 'listaCulto',
           'modo', 'recurso', 'medio', 'audio', 'biblia', 'brillo', 'recursosHoy', 'anuncios', 'anuncio', 'cinta', 'crono', 'animacion', 'animCoro', 'efectos', 'saludo', 'saludos', 'saludoDonde', 'saludoDur', 'saludoTam', 'saludoModo', 'muro',
           'avisoLugar', 'avisoEntra', 'avisoTam', 'avisoDur', 'avisoFlot', 'partesCulto', 'partesNombres', 'partesOcultas']
        : ['listaCulto'];
      if (Object.keys(cambios).some(k => !permitidos.includes(k))) return json(res, 403, { error: 'Solo el encargado de la pantalla puede hacer esto' });
      if ('listaCulto' in cambios) cambios.listaCulto = (Array.isArray(cambios.listaCulto) ? cambios.listaCulto : [])
        .filter(existe).filter((id, i, a) => a.indexOf(id) === i);
      const antes = { culto: JSON.stringify(estado.listaCulto), partes: JSON.stringify(estado.partesCulto || {}), id: estado.cancionId, sec: estado.seccion };
      for (const k of permitidos) if (k in cambios) estado[k] = cambios[k];
      if (!Array.isArray(estado.listaCulto)) estado.listaCulto = [];
      // 1.13.0: partes del culto de hoy (Adoración, Coros, Ofrendas, Especiales o una propia) por alabanza
      { const pc = estado.partesCulto && typeof estado.partesCulto === 'object' ? estado.partesCulto : {}, limpio = {};
        for (const id of estado.listaCulto) if (id in pc) limpio[id] = String(pc[id] == null ? '' : pc[id]).trim().slice(0, 30);
        estado.partesCulto = limpio;
        estado.partesNombres = (Array.isArray(estado.partesNombres) ? estado.partesNombres : [])
          .map(x => String(x || '').trim().slice(0, 30)).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 20);
        // 1.13.1: partes fijas (Adoración, Coros…) que el encargado quitó de la lista
        estado.partesOcultas = (Array.isArray(estado.partesOcultas) ? estado.partesOcultas : [])
          .map(x => String(x || '').trim().slice(0, 30)).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 20); }
      estado.seccion = Math.max(0, parseInt(estado.seccion) || 0);
      estado.tamanoLetra = Math.min(200, Math.max(40, parseInt(estado.tamanoLetra) || 100));
      if (!['cancion', 'recurso', 'biblia', 'anuncio'].includes(estado.modo)) estado.modo = 'cancion';
      const txt = (x, max) => String(x == null ? '' : x).slice(0, max);
      const TRANS = ['ninguna', 'fundido', 'barrido', 'zoom', 'pagina', 'negro', 'tarjeta'];
      const ANIMS = ['desvanecer', 'subir', 'acercar', 'enfocar', 'palabras', 'maquina', 'brillo', 'coro', 'barrido'];
      if (!ANIMS.includes(estado.animacion)) estado.animacion = 'desvanecer';
      if (estado.animCoro && !ANIMS.includes(estado.animCoro)) estado.animCoro = '';
      // efectos de la LED (1.7.4): rótulo del cantante, versículo animado, anuncio en tarjeta, anillo del cronómetro
      const ef = estado.efectos || {};
      estado.efectos = {
        cantante: ['rotulo', 'fijo', 'simple'].includes(ef.cantante) ? ef.cantante : 'rotulo',
        biblia: ['versiculo', 'simple'].includes(ef.biblia) ? ef.biblia : 'versiculo',
        anuncio: ['tarjeta', 'simple'].includes(ef.anuncio) ? ef.anuncio : 'tarjeta',
        anillo: ef.anillo !== false,
        // 1.9.3: estilo del cronómetro en pantalla completa ('' = el de siempre)
        cronoEstilo: ['rodillo', 'degradado', 'flip', 'esfera', 'tarjeta', 'naranja', 'neon', 'barra', 'vidrio'].includes(ef.cronoEstilo) ? ef.cronoEstilo : '',
        estilo: ef.estilo === 'cristal' ? 'cristal' : 'clasico',
        // 1.8.0: transición general entre fotos, videos, presentaciones y el resto de la LED
        transicion: TRANS.includes(ef.transicion) ? ef.transicion : 'fundido',
        transDur: Math.min(2000, Math.max(300, parseInt(ef.transDur) || 600))
      };
      estado.anuncios = (Array.isArray(estado.anuncios) ? estado.anuncios : []).filter(a => a && a.id)
        .map(a => ({ id: txt(a.id, 40), titulo: txt(a.titulo, 120), texto: txt(a.texto, 2000) })).slice(0, 100);
      const unAviso = a => ({ titulo: txt(a && a.titulo, 120), texto: txt(a && a.texto, 2000) });
      // en pantalla puede haber varios avisos juntos: el primero y los de "mas"
      estado.anuncio = estado.anuncio ? Object.assign(unAviso(estado.anuncio), { mas: (Array.isArray(estado.anuncio.mas) ? estado.anuncio.mas : []).slice(0, 7).map(unAviso) }) : null;
      if (estado.modo === 'anuncio' && !estado.anuncio) estado.modo = 'cancion';
      estado.cinta = estado.cinta ? txt(estado.cinta, 500) : null;
      // 1.9.1: cómo salen los anuncios: dónde (pantalla completa, arriba, abajo, a un costado), por dónde entran, tamaño y tiempo
      estado.avisoLugar = ['centro', 'arriba', 'abajo', 'izquierda', 'derecha'].includes(estado.avisoLugar) ? estado.avisoLugar : 'centro';
      estado.avisoEntra = ['auto', 'arriba', 'abajo', 'izquierda', 'derecha', 'zoom', 'fundido'].includes(estado.avisoEntra) ? estado.avisoEntra : 'auto';
      estado.avisoTam = ['chico', 'normal', 'grande', 'enorme'].includes(estado.avisoTam) ? estado.avisoTam : 'grande';
      estado.avisoDur = [0, 10, 20, 30, 60, 120].includes(+estado.avisoDur) ? +estado.avisoDur : 30;
      // aviso flotante: encima de la letra, foto o video, sin quitarlos (hasta 4 juntos)
      if ('avisoFlot' in cambios) {
        const items = (cambios.avisoFlot && Array.isArray(cambios.avisoFlot.items) ? cambios.avisoFlot.items : []).map(unAviso).filter(a => a.titulo || a.texto).slice(0, 4);
        estado.avisoFlot = items.length ? { id: crypto.randomUUID(), items, hasta: estado.avisoDur ? Date.now() + estado.avisoDur * 1000 : 0 } : null;
      } else if (estado.avisoFlot && !Array.isArray(estado.avisoFlot.items)) estado.avisoFlot = null;
      // saludos del directo (Facebook): uno en pantalla + una cola de espera
      estado.saludoDonde = ['led', 'obs', 'ambos'].includes(estado.saludoDonde) ? estado.saludoDonde : 'led';
      // segundos que se queda; 0 = hasta que el encargado lo quite
      estado.saludoDur = [0, 6, 10, 15, 20, 30, 60].includes(+estado.saludoDur) ? +estado.saludoDur : 10;
      estado.saludoTam = ['normal', 'grande', 'enorme'].includes(estado.saludoTam) ? estado.saludoTam : 'grande';
      // cómo se ve: tarjeta arriba o abajo, un saludo a pantalla completa, o un muro con varios
      estado.saludoModo = ['arriba', 'abajo', 'grande', 'muro'].includes(estado.saludoModo) ? estado.saludoModo : 'arriba';
      const limpiarSaludo = s => s && txt(s.n, 60).trim() && txt(s.m, 280).trim() ? { id: txt(s.id || crypto.randomUUID(), 40), n: txt(s.n, 60).trim(), l: txt(s.l, 60).trim(), m: txt(s.m, 280).trim() } : null;
      estado.saludos = (Array.isArray(estado.saludos) ? estado.saludos : []).map(limpiarSaludo).filter(Boolean).slice(0, 100);
      if ('saludo' in cambios) {
        const s = limpiarSaludo(cambios.saludo);
        // la hora en que se va la pone el servidor, igual para la LED y para OBS
        estado.saludo = s ? Object.assign(s, { hasta: estado.saludoDur ? Date.now() + estado.saludoDur * 1000 : 0 }) : null;
      }
      if ('muro' in cambios) {
        const items = (cambios.muro && Array.isArray(cambios.muro.items) ? cambios.muro.items : []).map(limpiarSaludo).filter(Boolean).slice(0, 40);
        estado.muro = items.length ? { id: txt(cambios.muro.id || crypto.randomUUID(), 40), items, hasta: estado.saludoDur ? Date.now() + estado.saludoDur * 1000 : 0 } : null;
      }
      if ('crono' in cambios && estado.crono) {
        const c = estado.crono, resto = Math.min(86400, Math.max(0, parseInt(c.resto) || 0));
        // la hora de fin la pone el servidor, así la pantalla LED y el control cuentan igual
        estado.crono = { total: Math.min(86400, Math.max(0, parseInt(c.total) || resto)), resto, corre: !!c.corre && resto > 0,
          fin: c.corre && resto > 0 ? Date.now() + resto * 1000 : 0, como: c.como === 'esquina' ? 'esquina' : 'grande',
          titulo: txt(c.titulo, 80), oculto: !!c.oculto, hasta: /^\d{1,2}:\d{2}$/.test(c.hasta || '') ? c.hasta : '',
          alFin: c.alFin && ['mensaje', 'imagen'].includes(c.alFin.tipo) ? { tipo: c.alFin.tipo, texto: txt(c.alFin.texto, 300), id: txt(c.alFin.id, 40) } : null };
      }
      estado.brillo = Math.min(100, Math.max(20, parseInt(estado.brillo) || 100));
      if (!Array.isArray(estado.recursosHoy)) estado.recursosHoy = [];
      estado.recursosHoy = estado.recursosHoy.filter(x => x && (x.t === 'b' || (x.t === 'r' && recursos.buscar(x.id)))).slice(0, 200);
      const entero = (x, max) => Math.min(max, Math.max(0, parseInt(x) || 0));
      if (estado.recurso) estado.recurso = recursos.buscar(String(estado.recurso.id)) ? { id: String(estado.recurso.id), p: entero(estado.recurso.p, 998), s: entero(estado.recurso.s, 30) } : null;
      // presentación en pantalla: se recuerda dónde quedó, para seguir en el próximo culto
      if (estado.modo === 'recurso' && estado.recurso && !estado.negro) {
        const rp = recursos.buscar(estado.recurso.id);
        if (rp && rp.tipo === 'presentacion') recursos.marcar(rp.id, estado.recurso.p);
      }
      if (estado.biblia) { const b = estado.biblia; estado.biblia = b.ver ? { ver: String(b.ver), ver2: String(b.ver2 || ''), l: entero(b.l, 200), c: entero(b.c, 200), v: entero(b.v, 200) } : null; }
      if (estado.audio) estado.audio = { id: String(estado.audio.id), play: !!estado.audio.play, n: entero(estado.audio.n, 1e9) };
      const md = estado.medio || {};
      estado.medio = { play: md.play !== false, n: entero(md.n, 1e9), t: Math.max(0, Number(md.t) || 0),
        vol: md.vol == null ? 100 : entero(md.vol, 100), mudo: !!md.mudo, repetir: !!md.repetir };
      if (estado.audio && !recursos.buscar(estado.audio.id)) estado.audio = null;

      guardarEstado();
      emitir('estado', estado);
      if (JSON.stringify(estado.listaCulto) !== antes.culto || JSON.stringify(estado.partesCulto || {}) !== antes.partes) {
        llevarCultoALaApp(JSON.parse(antes.culto), estado.listaCulto.slice());
        nube.marcarCulto();
      }
      if (estado.cancionId !== antes.id || estado.seccion !== antes.sec) nube.marcarEnVivo();
      return json(res, 200, estado);
    }

    // --- fondos (videos animados / imágenes)
    if (ruta === '/api/fondos' && req.method === 'GET') return json(res, 200, listarFondos());
    if (ruta === '/api/fondos' && req.method === 'POST') {
      const nombre = nombreSeguro(url.searchParams.get('nombre'));
      if (!nombre || !EXT_FONDO.includes(path.extname(nombre).toLowerCase()))
        return json(res, 400, { error: 'Formato no permitido. Usa MP4, WEBM, MOV, JPG o PNG.' });
      const destino = path.join(FONDOS, nombre);
      const tmp = destino + '.subiendo';
      const salida = fs.createWriteStream(tmp);
      req.pipe(salida);
      salida.on('finish', () => { fs.renameSync(tmp, destino); emitir('fondos', {}); json(res, 200, { ok: true, nombre }); });
      salida.on('error', e => json(res, 500, { error: e.message }));
      return;
    }
    if (ruta.startsWith('/api/fondos/') && req.method === 'DELETE') {
      const arch = dentroDe(FONDOS, nombreSeguro(ruta.slice('/api/fondos/'.length)));
      if (arch && fs.existsSync(arch)) fs.unlinkSync(arch);
      emitir('fondos', {});
      return json(res, 200, { ok: true });
    }
    if (ruta.startsWith('/fondos/')) {
      const arch = dentroDe(FONDOS, ruta.slice('/fondos/'.length));
      return arch ? servirArchivo(req, res, arch) : (res.writeHead(403), res.end());
    }

    // --- recursos del culto (fotos, videos, presentaciones, audios)
    if (ruta === '/api/recursos' && req.method === 'GET') return json(res, 200, recursos.visibles());
    // caducidad de los archivos temporales (cuántas horas duran)
    if (ruta === '/api/recursos-ajustes' && req.method === 'GET') return json(res, 200, recursos.ajustes());
    if (ruta === '/api/recursos-ajustes' && req.method === 'POST') return json(res, 200, recursos.ponerAjustes(await leerCuerpo(req, 2000)));
    if (ruta === '/api/recursos' && req.method === 'POST') {
      const nombre = nombreSeguro(url.searchParams.get('nombre'));
      try {
        const r = await recursos.subir(req, {
          nombre, permanente: url.searchParams.get('permanente') === '1',
          cultos: (url.searchParams.get('cultos') || '').split(',').filter(Boolean)
        });
        return json(res, 200, r);
      } catch (e) { return json(res, 400, { error: e.message }); }
    }
    let m;
    if ((m = /^\/api\/recursos\/([\w-]+)\/pagina\/(\d+)$/.exec(ruta)) && req.method === 'POST') {
      await recursos.subirPagina(req, m[1], +m[2]); return json(res, 200, { ok: true });
    }
    if ((m = /^\/api\/recursos\/([\w-]+)\/listo$/.exec(ruta)) && req.method === 'POST') {
      const { paginas } = await leerCuerpo(req, 2000);
      const r = recursos.terminarPaginas(m[1], paginas);
      return r ? json(res, 200, r) : json(res, 400, { error: 'No se pudo leer el PDF' });
    }
    if ((m = /^\/api\/recursos\/([\w-]+)\/reconvertir$/.exec(ruta)) && req.method === 'POST') {
      try { return json(res, 200, await recursos.reconvertir(m[1])); } catch (e) { return json(res, 400, { error: e.message }); }
    }
    if ((m = /^\/api\/recursos\/([\w-]+)\/marcar$/.exec(ruta)) && req.method === 'POST') {
      const { p, bloquear } = await leerCuerpo(req, 2000);
      const r = recursos.marcar(m[1], p, true, !!bloquear);
      return r ? json(res, 200, r) : json(res, 400, { error: 'No existe' });
    }
    if ((m = /^\/api\/recursos\/([\w-]+)\/a-fondo$/.exec(ruta)) && req.method === 'POST') {
      const n = recursos.aFondo(m[1], FONDOS);
      if (n) emitir('fondos', {});
      return n ? json(res, 200, { nombre: n }) : json(res, 400, { error: 'Solo fotos y videos pueden ser fondo' });
    }
    if ((m = /^\/api\/recursos\/([\w-]+)$/.exec(ruta))) {
      if (req.method === 'POST') { const r = recursos.cambiar(m[1], await leerCuerpo(req, 10000)); return r ? json(res, 200, r) : json(res, 404, { error: 'No existe' }); }
      if (req.method === 'DELETE') { recursos.borrar(m[1]); return json(res, 200, { ok: true }); }
    }
    if (ruta.startsWith('/recursos/')) {
      const arch = dentroDe(RECURSOS, ruta.slice('/recursos/'.length));
      return arch ? servirArchivo(req, res, arch) : (res.writeHead(403), res.end());
    }

    // --- cultos (Dominical, Enseñanza, …)
    if (ruta === '/api/cultos' && req.method === 'GET') return json(res, 200, cultos);
    if (ruta === '/api/cultos-app' && req.method === 'GET') return json(res, 200, cultosDeApp());
    if (ruta === '/api/cultos' && req.method === 'POST') {
      const { nombre } = await leerCuerpo(req, 2000);
      const n = String(nombre || '').trim().slice(0, 40);
      if (!n) return json(res, 400, { error: 'Escribe el nombre del culto' });
      let id = normalizarId(n), i = 2;
      while (cultos.some(c => c.id === id)) id = normalizarId(n) + '-' + i++;
      cultos.push({ id, nombre: n }); guardarJSON(ARCH_CULTOS, cultos); emitir('cultos', {});
      return json(res, 200, { id, nombre: n });
    }
    if ((m = /^\/api\/cultos\/([\w-]+)$/.exec(ruta)) && req.method === 'DELETE') {
      cultos = cultos.filter(c => c.id !== m[1]); guardarJSON(ARCH_CULTOS, cultos);
      recursos.quitarCulto(m[1]); emitir('cultos', {});
      return json(res, 200, { ok: true });
    }

    // --- Biblias
    // las Biblias agregadas a mano (con derechos de autor, como la RVR1960) son solo para esta PC:
    // no se muestran ni se entregan a los celulares ni a otro equipo, aunque entre con la clave de control
    const bibliaPC = (rol === 'control' || rol === 'pantalla') && esEstaPC(req); // 'pantalla' = vMix en esta PC, solo lectura
    if (ruta === '/api/biblias' && req.method === 'GET') return json(res, 200, biblias.lista().filter(b => !b.propia || bibliaPC));
    if (ruta === '/api/biblias' && req.method === 'POST') {
      if (!bibliaPC) return json(res, 403, { error: 'Las Biblias con derechos de autor solo se agregan en la PC de la iglesia, desde el programa MMM LED.' });
      try {
        const texto = await leerTexto(req, 60e6);
        const r = biblias.importar(nombreSeguro(url.searchParams.get('nombre')), texto);
        emitir('biblias', {}); revisarVersiculos(); return json(res, 200, r);
      } catch (e) { return json(res, 400, { error: 'No se pudo agregar la Biblia: ' + e.message }); }
    }
    if ((m = /^\/api\/biblias\/([\w-]+)$/.exec(ruta)) && req.method === 'DELETE') {
      if (!bibliaPC) return json(res, 403, { error: 'Solo desde la PC de la iglesia' });
      biblias.borrar(m[1]); emitir('biblias', {}); revisarVersiculos(); return json(res, 200, { ok: true });
    }
    if ((m = /^\/api\/biblias\/([\w-]+)\/(\d+)\/(\d+)$/.exec(ruta))) {
      const propia = biblias.esPropia(m[1]);
      if (propia && !bibliaPC) return json(res, 404, { error: 'No existe' });
      const c = biblias.capitulo(m[1], +m[2], +m[3]);
      if (!c) return json(res, 404, { error: 'No existe' });
      res.setHeader('Cache-Control', propia ? 'private, no-store' : 'max-age=86400');
      res.writeHead(200, { 'Content-Type': TIPOS['.json'] }); return res.end(JSON.stringify(c));
    }

    // --- comentarios del directo de Facebook (solo el encargado)
    if (ruta.startsWith('/api/facebook')) {
      if (rol !== 'control') return json(res, 403, { error: 'Solo el encargado de la pantalla puede hacer esto' });
      try {
        if (ruta === '/api/facebook' && req.method === 'GET') return json(res, 200, facebook.resumen());
        if (req.method !== 'POST') return json(res, 404, { error: 'No existe' });
        const b = await leerCuerpo(req, 8000);
        if (ruta === '/api/facebook/conectar') return json(res, 200, await facebook.conectar(b));
        if (ruta === '/api/facebook/desconectar') { facebook.desconectar(); return json(res, 200, { ok: true }); }
        if (ruta === '/api/facebook/escuchar') return json(res, 200, facebook.escuchar({ on: !!b.on, enlace: b.enlace }));
        if (ruta === '/api/facebook/marcar') return facebook.marcar(String(b.id || ''), String(b.est || '')) ? json(res, 200, { ok: true }) : json(res, 404, { error: 'Ese comentario ya no está' });
        if (ruta === '/api/facebook/limpiar') { facebook.limpiar(); return json(res, 200, { ok: true }); }
        if (ruta === '/api/facebook/opciones') { facebook.opciones(b); return json(res, 200, { ok: true }); }
        return json(res, 404, { error: 'No existe' });
      } catch (e) { return json(res, 400, { error: e.message }); }
    }

    // --- conectar esta PC al grupo de los celulares (mismo código = mismas alabanzas)
    if (ruta === '/api/grupo' && req.method === 'POST') {
      if (rol !== 'control') return json(res, 403, { error: 'Solo el encargado de la pantalla puede hacer esto' });
      const t = String((await leerCuerpo(req, 4000)).codigo || '').trim();
      let nuevo = t.includes('#') ? t.split('#').pop() : t;
      try { nuevo = decodeURIComponent(nuevo).trim(); } catch { nuevo = nuevo.trim(); }
      if (!/^[A-Za-z0-9_-]{16,64}$/.test(nuevo)) return json(res, 400, { error: 'Ese enlace o código no es válido. Cópialo completo del WhatsApp del grupo.' });
      if (nuevo === CODIGO) return json(res, 200, { ok: true, igual: true });
      if (CONFIG.CODIGO_GRUPO && String(CONFIG.CODIGO_GRUPO).length >= 16) return json(res, 400, { error: 'config.js tiene un CODIGO_GRUPO fijo. Bórralo de config.js (Carpetas → Configuración) y vuelve a intentar.' });
      let existe;
      try { existe = await nube.probarGrupo(nuevo); } catch (e) { return json(res, 502, { error: 'No se pudo revisar el grupo en la nube: ' + e.message }); }
      if (!existe) return json(res, 404, { error: 'No encontré ese grupo en la nube. Revisa que sea el enlace de los celulares.' });
      // se guarda el código anterior por si acaso, y la nube empieza de cero con el grupo nuevo
      try { fs.copyFileSync(path.join(DATOS, 'codigo-grupo.txt'), path.join(DATOS, 'codigo-grupo-anterior.txt')); } catch {}
      fs.writeFileSync(path.join(DATOS, 'codigo-grupo.txt'), nuevo);
      fs.writeFileSync(path.join(DATOS, 'nube.json'), JSON.stringify({ inicializado: true }, null, 2)); // no sube al grupo nuevo lo que había en esta PC
      json(res, 200, { ok: true, reinicia: !!module.exports.alReiniciar });
      if (module.exports.alReiniciar) setTimeout(() => module.exports.alReiniciar(), 800);
      return;
    }

    // --- cambiar las claves (solo el encargado; hay que escribir la clave de control actual)
    if (ruta === '/api/claves' && req.method === 'POST') {
      if (rol !== 'control') return json(res, 403, { error: 'Solo el encargado de la pantalla puede hacer esto' });
      const ip = ipDe(req);
      if (bloqueado(ip)) return json(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
      const b = await leerCuerpo(req, 4000);
      if (!igualSeguro(b.actual || '', CLAVE_CONTROL)) { fallo(ip); return json(res, 400, { error: 'La clave de control actual no es correcta' }); } // 400 y no 401: un 401 saca al usuario a la pantalla de entrada
      const h = String(b.hermanos || '').trim(), c = String(b.control || '').trim();
      if (h.length < 4 || c.length < 4) return json(res, 400, { error: 'Cada clave debe tener al menos 4 letras o números' });
      if (h.length > 60 || c.length > 60) return json(res, 400, { error: 'Las claves son demasiado largas' });
      if (h.toLowerCase() === c.toLowerCase()) return json(res, 400, { error: 'La clave de los hermanos y la de control deben ser distintas' });
      fs.writeFileSync(ARCH_CLAVES, JSON.stringify({ hermanos: h, control: c, cambiadas: new Date().toISOString() }, null, 2));
      CLAVE_HERMANOS = h; CLAVE_CONTROL = c; // las sesiones anteriores se cierran solas (la firma usa la clave)
      intentos.delete(ip);
      res.setHeader('Set-Cookie', `sesion=${crearSesion('control')}; Path=/; Max-Age=${DURACION_SESION / 1000}; HttpOnly; SameSite=Lax${esHttps(req) ? '; Secure' : ''}`);
      return json(res, 200, { ok: true });
    }
    // --- código QR (para entrar desde el celular sin escribir la dirección)
    if (ruta === '/api/qr') {
      if (rol !== 'control') return json(res, 403, { error: 'Solo el encargado de la pantalla puede hacer esto' });
      const t = String(url.searchParams.get('t') || '');
      if (!/^https?:\/\/[^\s]{3,300}$/.test(t)) return json(res, 400, { error: 'Dirección no válida' });
      const svg = await require('qrcode').toString(t, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
      return res.end(svg);
    }

    // --- información (direcciones para conectarse)
    if (ruta === '/api/info') return json(res, 200, {
      ips: ipsLocales(), puerto: PUERTO, rol, clavesPorDefecto: clavesPorDefecto(),
      nube: nube.estado(), enlaceGrupo: rol === 'control' ? ENLACE_GRUPO : '', codigoGrupo: rol === 'control' ? CODIGO : '',
      direccionWeb: CONFIG.DIRECCION_WEB || ''
    });

    // --- respaldo descargable
    if (ruta === '/api/respaldo') {
      res.writeHead(200, { 'Content-Type': TIPOS['.json'], 'Content-Disposition': 'attachment; filename="alabanzas-respaldo.json"' });
      return res.end(JSON.stringify(visibles(), null, 2));
    }

    // --- páginas
    const paginas = { '/': 'index.html', '/control': 'control.html', '/proyector': 'proyector.html', '/vmix': 'proyector.html', '/musicos': 'musicos.html' };
    if (paginas[ruta]) return servirArchivo(req, res, path.join(PUBLICO, paginas[ruta]));
    const arch = dentroDe(PUBLICO, ruta.slice(1));
    if (arch) return servirArchivo(req, res, arch);
    res.writeHead(404); res.end('No encontrado');
  } catch (e) {
    console.error(e);
    json(res, 500, { error: e.message });
  }
});

servidor.on('error', e => {
  if (e.code === 'EADDRINUSE' && !PUERTO_FIJO && intentosPuerto < 10 && !servidor.listening) {
    intentosPuerto++;
    console.log(`   ⚠ El puerto ${PUERTO} ya lo usa otro programa: se prueba el ${PUERTO + 1}.`);
    PUERTO++; module.exports.PUERTO = PUERTO;
    return setTimeout(escuchar, 150);
  }
  if (e.code === 'EADDRINUSE') console.log(`\n   ⚠ El puerto ${PUERTO} ya está en uso: el programa ya está abierto (¿quedó abierta la ventana negra de INICIAR.bat?).\n`);
  else console.error(e);
  if (process.send) process.send({ tipo: 'error', codigo: e.code });
  module.exports.alError && module.exports.alError(e);
});
module.exports = { PUERTO, CARPETA: RAIZ, servidor, nube, crearSesion, DURACION_SESION };
function escuchar() { servidor.listen(PUERTO, '0.0.0.0', alEscuchar); }
function alEscuchar() {
  module.exports.alListo && module.exports.alListo();
  const ips = ipsLocales();
  console.log('\n  ==============================================');
  console.log('   ALABANZAS MMM  —  servidor encendido');
  console.log('  ==============================================\n');
  console.log(`   En esta PC:`);
  console.log(`     Control .......... http://localhost:${PUERTO}/control`);
  console.log(`     Pantalla LED ..... http://localhost:${PUERTO}/proyector\n`);
  console.log('   Para los hermanos (mismo WiFi), desde el celular:');
  for (const ip of ips) console.log(`     App alabanzas .... http://${ip}:${PUERTO}`);
  for (const ip of ips) console.log(`     Músicos .......... http://${ip}:${PUERTO}/musicos`);
  console.log(`\n   Canciones guardadas en: ${ARCH_CANCIONES}`);
  console.log(`   Videos de fondo en:     ${FONDOS}`);
  console.log(`   Recursos del culto en:  ${RECURSOS}\n`);
  if (CLAVES_POR_DEFECTO) console.log('   ⚠ Se usan las claves de ejemplo (alabanzas / control). Puedes cambiarlas en config.js\n');
  if (nube.habilitada) {
    console.log('   ☁  Nube conectada (Firebase). Las alabanzas de los hermanos se guardan aqui solas.');
    if (ENLACE_GRUPO) console.log(`   Enlace para el grupo: ${ENLACE_GRUPO}\n`);
    else console.log(`   Codigo del grupo: ${CODIGO}\n`);
  } else console.log('   ☁  Nube sin configurar: solo funciona dentro de la iglesia (ver LEEME.txt)\n');
  nube.iniciar();
  console.log('   No cierres esta ventana mientras se usa la app.\n');
}
escuchar();
