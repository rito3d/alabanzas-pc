// =============================================================
//  ALABANZAS MMM — Programa de Windows (.exe)
//  Abre el servidor dentro del programa (sin ventana negra) y muestra
//  el Control en su propia ventana. La pantalla LED se abre sola en el
//  segundo monitor (la LED), en pantalla completa.
//  Los datos, los videos de fondo y config.js quedan en:
//      Documentos\Alabanzas MMM
// =============================================================
const { app, BrowserWindow, Menu, shell, screen, dialog, session, powerSaveBlocker, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// El programa ahora se llama "MMM LED", pero sus ajustes internos siguen en la carpeta de siempre
// (así no se pierden las horas de culto guardadas ni otras preferencias del Control)
app.setPath('userData', path.join(app.getPath('appData'), 'Alabanzas MMM'));
if (!app.requestSingleInstanceLock()) { app.quit(); return; }
// videos y audios del culto suenan en la pantalla LED sin tener que hacer clic antes
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const NOMBRE = 'MMM LED';
// los datos se quedan en la misma carpeta de antes (alabanzas, fotos, código del grupo)
const CARPETA = path.join(app.getPath('documents'), 'Alabanzas MMM');
const ORIGEN = __dirname; // archivos que vienen con el programa
let ventana = null, led = null, puerto = 3000, saliendo = false;

// ---------- primera vez: carpeta en Documentos y datos del programa anterior ----------
function copiarCarpeta(de, a) {
  if (!fs.existsSync(de)) return;
  fs.mkdirSync(a, { recursive: true });
  for (const n of fs.readdirSync(de)) {
    const x = path.join(de, n), y = path.join(a, n);
    if (fs.statSync(x).isDirectory()) copiarCarpeta(x, y);
    else if (!fs.existsSync(y)) fs.copyFileSync(x, y);
  }
}
// busca la carpeta "pc" del programa viejo (la que tiene datos/codigo-grupo.txt) en Escritorio, Documentos y Descargas
function buscarAnterior() {
  const lugares = ['desktop', 'documents', 'downloads'].map(k => { try { return app.getPath(k); } catch { return null; } })
    .concat([path.join(os.homedir(), 'OneDrive', 'Escritorio'), path.join(os.homedir(), 'OneDrive', 'Desktop'), path.join(os.homedir(), 'OneDrive', 'Documentos')])
    .filter(Boolean);
  const vistos = new Set();
  const buscar = (dir, nivel) => {
    if (nivel > 4 || vistos.has(dir)) return null;
    vistos.add(dir);
    if (path.resolve(dir) === path.resolve(CARPETA)) return null;
    if (fs.existsSync(path.join(dir, 'datos', 'codigo-grupo.txt')) && fs.existsSync(path.join(dir, 'server.js'))) return dir;
    let hijos = [];
    try { hijos = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && !/^(\.|node_modules|AppData|\$)/i.test(d.name)); } catch {}
    for (const h of hijos) { const r = buscar(path.join(dir, h.name), nivel + 1); if (r) return r; }
    return null;
  };
  for (const l of lugares) { const r = buscar(l, 0); if (r) return r; }
  return null;
}
function traerAnterior(dir) {
  copiarCarpeta(path.join(dir, 'datos'), path.join(CARPETA, 'datos'));
  copiarCarpeta(path.join(dir, 'fondos'), path.join(CARPETA, 'fondos'));
  const cfg = path.join(dir, 'config.js');
  if (fs.existsSync(cfg)) fs.copyFileSync(cfg, path.join(CARPETA, 'config.js'));
}
async function prepararCarpeta() {
  const nueva = !fs.existsSync(path.join(CARPETA, 'datos', 'codigo-grupo.txt'));
  fs.mkdirSync(CARPETA, { recursive: true });
  if (nueva) {
    // si ya se usaba el programa con INICIAR.bat, se traen sus datos para seguir en el MISMO grupo
    let anterior = buscarAnterior();
    if (anterior) {
      const r = await dialog.showMessageBox({
        type: 'question', title: NOMBRE, buttons: ['Sí, traer mis datos', 'Elegir otra carpeta', 'Empezar de cero'], defaultId: 0, cancelId: 2,
        message: 'Encontré el programa que usabas antes',
        detail: `${anterior}\n\n¿Traigo de ahí las alabanzas, los videos de fondo, la configuración y el código del grupo? Así los celulares de los hermanos siguen conectados igual.`
      });
      if (r.response === 1) anterior = null;
      if (r.response === 2) anterior = '';
    }
    if (anterior === null) {
      const r = await dialog.showMessageBox({
        type: 'question', title: NOMBRE, buttons: ['Buscar la carpeta "pc"', 'Empezar de cero'], defaultId: 0, cancelId: 1,
        message: '¿Ya usabas Alabanzas MMM (MMM LED) en esta PC?',
        detail: 'Si antes lo abrías con INICIAR.bat, elige esa carpeta "pc" para seguir con las mismas alabanzas y el mismo grupo de los celulares.\n\nSi es la primera vez, elige "Empezar de cero".'
      });
      if (r.response === 0) {
        const e = await dialog.showOpenDialog({ title: 'Elige la carpeta "pc" del programa anterior', properties: ['openDirectory'] });
        const d = e.filePaths && e.filePaths[0];
        if (d && fs.existsSync(path.join(d, 'datos'))) anterior = d;
        else if (d) await dialog.showMessageBox({ type: 'warning', title: NOMBRE, message: 'Esa carpeta no tiene la carpeta "datos". Se empieza de cero.' });
      }
    }
    if (anterior) traerAnterior(anterior);
  }
  // lo que falte (config.js, video de fondo de ejemplo) se copia del programa
  if (!fs.existsSync(path.join(CARPETA, 'config.js'))) fs.copyFileSync(path.join(ORIGEN, 'config.js'), path.join(CARPETA, 'config.js'));
  copiarCarpeta(path.join(ORIGEN, 'fondos'), path.join(CARPETA, 'fondos'));
}

// ---------- servidor ----------
function encenderServidor() {
  return new Promise((ok, mal) => {
    process.env.ALABANZAS_CARPETA = CARPETA;
    const s = require('./server.js');
    puerto = s.PUERTO;
    // el programa está en la PC de la iglesia: entra solo como Control, sin escribir la clave
    s.alListo = () => { puerto = s.PUERTO; return session.defaultSession.cookies.set({
      url: `http://localhost:${puerto}`, name: 'sesion', value: s.crearSesion('control'),
      expirationDate: Math.floor((Date.now() + s.DURACION_SESION) / 1000), sameSite: 'lax'
    }).then(ok, ok); };
    s.alError = mal;
    // al conectar la PC a otro grupo de la nube, el programa se vuelve a abrir solo
    s.alReiniciar = () => { saliendo = true; cerrarLED(); app.relaunch(); app.exit(0); };
  });
}

// ---------- actualizaciones automáticas (GitHub: rito3d/alabanzas-pc) ----------
// Se descargan solas en segundo plano y se instalan al CERRAR el programa: nunca en medio del culto.
let actualizador = null, buscandoAMano = false, avisoListo = false;
function prepararActualizador() {
  if (!app.isPackaged) return;
  try { actualizador = require('electron-updater').autoUpdater; } catch { return; }
  actualizador.autoDownload = true;
  actualizador.autoInstallOnAppQuit = true;
  actualizador.on('update-downloaded', info => {
    if (avisoListo) return; avisoListo = true;
    dialog.showMessageBox(ventana, {
      type: 'info', title: NOMBRE, buttons: ['Después (al cerrar el programa)', 'Instalar ahora'], defaultId: 0, cancelId: 0,
      message: `Hay una versión nueva lista: ${info.version}`,
      detail: 'Se instalará sola cuando cierres el programa.\nSi estás en pleno culto, elige «Después».'
    }).then(r => { if (r.response === 1) { saliendo = true; cerrarLED(); actualizador.quitAndInstall(true, true); } });
  });
  actualizador.on('update-not-available', () => {
    if (buscandoAMano) dialog.showMessageBox(ventana, { type: 'info', title: NOMBRE, message: `Ya tienes la última versión (${app.getVersion()}).` });
    buscandoAMano = false;
  });
  actualizador.on('error', e => {
    console.log('Actualización: ' + (e && e.message));
    if (buscandoAMano) dialog.showMessageBox(ventana, { type: 'warning', title: NOMBRE, message: 'No se pudo buscar actualizaciones', detail: 'Revisa que la PC tenga internet e inténtalo otra vez.' });
    buscandoAMano = false;
  });
  const buscar = () => actualizador.checkForUpdates().catch(() => {});
  setTimeout(buscar, 15000);              // al abrir
  setInterval(buscar, 6 * 60 * 60 * 1000); // y cada 6 horas
}
function buscarActualizacion() {
  if (!actualizador) return dialog.showMessageBox(ventana, { type: 'info', title: NOMBRE, message: 'Las actualizaciones automáticas funcionan en el programa instalado.' });
  buscandoAMano = true;
  actualizador.checkForUpdates().catch(() => {});
}

// ---------- firewall de Windows: que los celulares puedan entrar al Control y a la app por WiFi ----------
// Windows permite o bloquea por la ruta del programa. Al cambiar de carpeta o de nombre (MMM LED), la regla
// vieja ya no sirve y los celulares no cargan nada. Aquí se revisa y, con permiso del administrador, se arregla.
const { execFile } = require('child_process');
const comillas = s => "'" + String(s).replace(/'/g, "''") + "'";
function powershell(cmd) {
  return new Promise(ok => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, timeout: 30000 },
    (err, out) => ok({ err, out: String(out || '').trim() })));
}
async function estadoFirewall() {
  const exe = comillas(process.execPath);
  const r = await powershell(`$r = @(Get-NetFirewallApplicationFilter -Program ${exe} -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' }); ` +
    `'{0}|{1}' -f @($r | Where-Object { $_.Action -eq 'Allow' }).Count, @($r | Where-Object { $_.Action -eq 'Block' }).Count`);
  const m = /^(\d+)\|(\d+)$/.exec(r.out);
  if (!m) return 'desconocido';
  return +m[2] > 0 ? 'bloqueado' : +m[1] > 0 ? 'ok' : 'sin-regla';
}
async function arreglarFirewall() {
  const exe = comillas(process.execPath);
  const script = `Get-NetFirewallApplicationFilter -Program ${exe} -ErrorAction SilentlyContinue | Get-NetFirewallRule | Remove-NetFirewallRule -ErrorAction SilentlyContinue; ` +
    `New-NetFirewallRule -DisplayName 'MMM LED' -Description 'Permite que los celulares de la iglesia se conecten a MMM LED por WiFi' -Direction Inbound -Program ${exe} -Action Allow -Profile Any | Out-Null`;
  const b64 = Buffer.from(script, 'utf16le').toString('base64');
  // Windows pide confirmación de administrador (ventana azul de UAC)
  const r = await powershell(`try { Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','${b64}'; 'hecho' } catch { 'cancelado' }`);
  return r.out === 'hecho' && (await estadoFirewall()) === 'ok';
}
const ARCH_NO_FIREWALL = () => path.join(CARPETA, 'datos', 'no-preguntar-firewall.txt');
async function revisarFirewall(aMano) {
  if (process.platform !== 'win32' || !app.isPackaged) {
    if (aMano) dialog.showMessageBox(ventana, { type: 'info', title: NOMBRE, message: 'Esto funciona en el programa instalado.' });
    return;
  }
  if (!aMano && fs.existsSync(ARCH_NO_FIREWALL())) return;
  const e = await estadoFirewall();
  if (e === 'ok') {
    if (aMano) dialog.showMessageBox(ventana, { type: 'info', title: NOMBRE, message: 'Los celulares ya pueden conectarse ✔', detail: 'Windows permite que los celulares de la iglesia entren al Control y a la app por WiFi.' });
    return;
  }
  if (e === 'desconocido' && !aMano) return;
  const r = await dialog.showMessageBox(ventana, {
    type: 'warning', title: NOMBRE, defaultId: 0, cancelId: 1,
    buttons: aMano ? ['Permitir', 'Ahora no'] : ['Permitir', 'Ahora no', 'No volver a preguntar'],
    message: 'Windows no deja que los celulares se conecten a MMM LED',
    detail: (e === 'bloqueado' ? 'El firewall de Windows tiene BLOQUEADO este programa. ' : 'El firewall de Windows todavía no permite este programa. ') +
      'Por eso, desde el celular, el Control y la app por WiFi se quedan en blanco.\n\n' +
      'Pulsa «Permitir»: Windows pedirá permiso de administrador una sola vez.'
  });
  if (r.response === 2) { try { fs.writeFileSync(ARCH_NO_FIREWALL(), 'El usuario eligió no volver a preguntar por el firewall.'); } catch {} return; }
  if (r.response !== 0) return;
  const ok = await arreglarFirewall();
  dialog.showMessageBox(ventana, ok
    ? { type: 'info', title: NOMBRE, message: 'Listo ✔ Los celulares ya pueden conectarse', detail: 'Abre el Control o la app en el celular otra vez (conectado al WiFi de la iglesia).' }
    : { type: 'warning', title: NOMBRE, message: 'No se pudo cambiar el firewall', detail: 'Hace falta aceptar el permiso de administrador. Puedes intentarlo otra vez en Ayuda → Permitir conexión de los celulares.' });
}

// ---------- ventanas ----------
// Pantalla elegida para la LED (se guarda para la próxima vez)
const ARCH_PANTALLA = () => path.join(CARPETA, 'pantalla-led.json');
function leerAjustes() { try { return JSON.parse(fs.readFileSync(ARCH_PANTALLA(), 'utf8')) || {}; } catch { return {}; } }
function guardarAjustes(c) { try { fs.writeFileSync(ARCH_PANTALLA(), JSON.stringify(Object.assign(leerAjustes(), c))); } catch {} }
const leerEleccion = () => leerAjustes().id;
const guardarEleccion = id => guardarAjustes({ id });

function pantallaLED() {
  const todas = screen.getAllDisplays();
  if (todas.length < 2) return null;                     // solo una pantalla (o Windows está en "Duplicar")
  const elegida = todas.find(d => d.id === leerEleccion());
  if (elegida) return elegida;
  // la que NO tiene la ventana del Control; si no, la que no es la principal
  const delControl = ventana && !ventana.isDestroyed() ? screen.getDisplayMatching(ventana.getBounds()) : screen.getPrimaryDisplay();
  return todas.find(d => d.id !== delControl.id) || null;
}
// Pone la ventana LED exactamente sobre su pantalla, sin bordes y en pantalla completa
function encajarLED() {
  if (!led || led.isDestroyed()) return;
  const d = pantallaLED(); if (!d) return;
  // Si ya está bien puesta en su pantalla, no se toca: sacarla de pantalla completa
  // hace que la LED parpadee y muestre el escritorio por un momento.
  const b = led.getBounds(), p = d.bounds;
  if (led.isFullScreen() && b.x === p.x && b.y === p.y && b.width === p.width && b.height === p.height) return;
  encajando = true;
  led.setFullScreen(false);
  led.setBounds(d.bounds);
  led.setFullScreen(true);
  setTimeout(() => { encajando = false; }, 1000);
}
let encajando = false;
function abrirLED(prueba) {
  guardarAjustes({ soloCrono: false }); cerrarCrono();
  if (led && !led.isDestroyed()) { encajarLED(); led.showInactive(); return; }
  const d = pantallaLED();
  if (!d && prueba !== true) {
    const r = dialog.showMessageBoxSync(ventana, {
      type: 'warning', title: NOMBRE, buttons: ['Entendido', 'Abrir ventana de prueba'], defaultId: 0, cancelId: 0,
      message: 'No encuentro la pantalla LED',
      detail: 'Windows ve una sola pantalla. Revisa que el cable HDMI y el convertidor estén encendidos, presiona las teclas Windows + P y elige «Extender». La pantalla LED se abrirá sola cuando Windows la detecte.'
    });
    if (r === 1) abrirLED(true);
    return;
  }
  const b = d ? d.bounds : { x: 80, y: 80, width: 960, height: 540 };
  led = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, title: NOMBRE + ' — Pantalla LED', show: false,
    backgroundColor: '#000000', autoHideMenuBar: true, frame: !d, skipTaskbar: !!d,
    icon: path.join(ORIGEN, 'icono.png'), webPreferences: { backgroundThrottling: false }
  });
  led.setMenu(null);
  led.loadURL(`http://localhost:${puerto}/proyector${d ? '?led=1' : ''}`);
  led.once('ready-to-show', () => { if (d) encajarLED(); led.showInactive(); avisarLED(); });
  led.on('closed', () => { led = null; avisarLED(); });
  if (d) {
    // En el culto la LED nunca debe desaparecer: queda siempre encima en su pantalla y,
    // si Windows la minimiza o la esconde (Windows + D, "mostrar escritorio"…), vuelve sola.
    led.setAlwaysOnTop(true, 'screen-saver');
    led.setMinimizable(false);
    const volver = () => setTimeout(() => {
      if (!led || led.isDestroyed() || saliendo) return;
      if (led.isMinimized()) led.restore();
      if (!led.isVisible()) led.showInactive();
      led.setAlwaysOnTop(true, 'screen-saver');
    }, 150);
    led.on('minimize', volver);
    led.on('hide', volver);
    led.on('leave-full-screen', () => setTimeout(() => { if (!encajando && led && !led.isDestroyed() && pantallaLED()) led.setFullScreen(true); }, 300));
  }
  if (!d) led.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'Escape') led.close(); });
  // Si la página de la LED se cuelga o se cierra sola, se recarga sola
  led.webContents.on('render-process-gone', () => reabrirLED('La pantalla LED se cerró sola'));
  led.on('unresponsive', () => setTimeout(() => { if (led && !led.isDestroyed()) reabrirLED('La pantalla LED no respondía'); }, 4000));
}
let reabriendo = false;
function reabrirLED(motivo) {
  if (reabriendo || saliendo) return; reabriendo = true;
  console.log('⚠ ' + motivo + ' — se vuelve a abrir');
  try { if (led && !led.isDestroyed()) led.destroy(); } catch {}
  led = null;
  cerrarCrono();
  setTimeout(() => { reabriendo = false; if (pantallaLED()) abrirSegunModo(); }, 1500);
}
function cerrarLED() { cerrarCrono(); if (led && !led.isDestroyed()) led.close(); }

// ---------- 1.18.0: solo cronómetro (deja ver vMix) ----------
// En vez de la LED a pantalla completa, una ventanita transparente en la esquina de arriba a la derecha
// de esa pantalla. No toma el teclado ni el mouse, y debajo se sigue viendo vMix.
let crono = null, cronoEncima = null;
const abrirSegunModo = () => leerAjustes().soloCrono ? abrirCrono() : abrirLED();
// tamaño elegido en el Control; la letra va en vh de la ventanita, así que crece junto con ella
const TAM_CRONO = { chico: .7, normal: 1, grande: 1.4, enorme: 1.8 };
const tamCrono = () => { const t = leerAjustes().tamCrono; return TAM_CRONO[t] ? t : 'normal'; };
function lugarCrono(d) {
  const b = d.bounds, k = TAM_CRONO[tamCrono()], width = Math.round(b.width * 0.32 * k), height = Math.round(b.height * 0.22 * k);
  return { x: b.x + b.width - width - Math.round(b.width * 0.025), y: b.y + Math.round(b.height * 0.035), width, height };
}
function encajarCrono() {
  const d = pantallaLED();
  if (crono && !crono.isDestroyed() && d) crono.setBounds(lugarCrono(d));
}
function abrirCrono() {
  const d = pantallaLED();
  if (!d) {
    dialog.showMessageBox(ventana, { type: 'warning', title: NOMBRE, message: 'No encuentro la pantalla LED',
      detail: 'Windows ve una sola pantalla. Revisa el cable HDMI, presiona Windows + P y elige «Extender».' });
    return;
  }
  guardarAjustes({ soloCrono: true });
  if (led && !led.isDestroyed()) led.destroy();   // quita la LED completa, que tapaba a vMix
  if (crono && !crono.isDestroyed()) { encajarCrono(); avisarLED(); return; }
  const v = crono = new BrowserWindow({
    ...lugarCrono(d), title: NOMBRE + ' — Cronómetro', show: false, frame: false, transparent: true, backgroundColor: '#00000000',
    hasShadow: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    focusable: false, skipTaskbar: true, webPreferences: { backgroundThrottling: false }
  });
  v.setMenu(null);
  v.setIgnoreMouseEvents(true);
  v.setAlwaysOnTop(true, 'screen-saver');
  v.loadURL(`http://localhost:${puerto}/proyector?led=1&solo=crono`);
  v.once('ready-to-show', () => { encajarCrono(); v.showInactive(); avisarLED(); });
  v.on('closed', () => { if (crono !== v) return; crono = null; clearInterval(cronoEncima); avisarLED(); });
  v.webContents.on('render-process-gone', () => reabrirLED('El cronómetro se cerró solo'));
  // si vMix se pone en pantalla completa después, el cronómetro vuelve a quedar encima (sin robar el teclado)
  clearInterval(cronoEncima);
  cronoEncima = setInterval(() => {
    if (v.isDestroyed() || saliendo) return;
    if (!v.isVisible()) v.showInactive();
    v.setAlwaysOnTop(true, 'screen-saver');
    v.moveTop();
  }, 1000);
}
function cerrarCrono() { if (crono && !crono.isDestroyed()) crono.destroy(); }
// 1.13.1: el botón del Control dice «Prender» o «Apagar» según si la LED está abierta
function avisarLED() {
  if (!ventana || ventana.isDestroyed()) return;
  ventana.webContents.executeJavaScript(`window.estadoLED && window.estadoLED(${!!(led && !led.isDestroyed())}, ${!!(crono && !crono.isDestroyed())}, '${tamCrono()}')`).catch(() => {});
}
function menuPantallas() {
  const todas = screen.getAllDisplays(), actual = pantallaLED();
  if (todas.length < 2) return [{ label: 'Solo hay una pantalla (Windows + P → Extender)', enabled: false }];
  return todas.map((d, i) => ({
    label: `Pantalla ${i + 1}: ${d.size.width}×${d.size.height}${d.id === screen.getPrimaryDisplay().id ? ' (principal)' : ''}`,
    type: 'radio', checked: !!actual && actual.id === d.id,
    click: () => { guardarEleccion(d.id); if (led) encajarLED(); else abrirSegunModo(); menu(); }
  }));
}

function menu() {
  const abrir = p => () => shell.openPath(p);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Pantalla LED', submenu: [
      { label: 'Abrir pantalla LED', accelerator: 'F5', click: abrirLED },
      { label: 'Solo cronómetro (deja ver vMix)', accelerator: 'F7', click: abrirCrono },
      { label: 'Cerrar pantalla LED', accelerator: 'Shift+F5', click: cerrarLED },
      { label: 'Recargar pantalla LED (si se congela)', accelerator: 'F6', click: () => led ? reabrirLED('Recarga pedida') : abrirLED() },
      { type: 'separator' },
      { label: 'Mostrar la LED en…', submenu: menuPantallas() },
      { type: 'separator' },
      { label: 'Abrir el Control en el navegador', click: () => shell.openExternal(`http://localhost:${puerto}/control`) }
    ] },
    { label: 'Carpetas', submenu: [
      { label: 'Videos de fondo', click: abrir(path.join(CARPETA, 'fondos')) },
      { label: 'Recursos del culto (fotos, videos, presentaciones, audios)', click: abrir(path.join(CARPETA, 'recursos')) },
      { label: 'Datos y respaldos', click: abrir(path.join(CARPETA, 'datos')) },
      { label: 'Configuración (config.js)', click: () => shell.openPath(path.join(CARPETA, 'config.js')) },
      { label: 'Carpeta de datos (Documentos\\Alabanzas MMM)', click: abrir(CARPETA) }
    ] },
    { label: 'Ver', submenu: [
      { label: 'Recargar', accelerator: 'Ctrl+R', click: () => ventana && ventana.reload() },
      { label: 'Pantalla completa', accelerator: 'F11', click: () => ventana && ventana.setFullScreen(!ventana.isFullScreen()) },
      { type: 'separator' },
      { label: 'Más grande', accelerator: 'Ctrl+Plus', role: 'zoomIn' },
      { label: 'Más pequeño', accelerator: 'Ctrl+-', role: 'zoomOut' },
      { label: 'Tamaño normal', accelerator: 'Ctrl+0', role: 'resetZoom' }
    ] },
    { label: 'Ayuda', submenu: [
      { label: 'Direcciones para los celulares (WiFi)', click: () => {
        const ips = Object.values(os.networkInterfaces()).flat().filter(x => x && x.family === 'IPv4' && !x.internal).map(x => x.address);
        dialog.showMessageBox(ventana, { type: 'info', title: NOMBRE, message: 'Dentro de la iglesia (mismo WiFi)',
          detail: ips.map(ip => `App de alabanzas:  http://${ip}:${puerto}\nMúsicos:  http://${ip}:${puerto}/musicos`).join('\n\n') || 'No hay red conectada.' });
      } },
      { label: 'Permitir conexión de los celulares (firewall)', click: () => revisarFirewall(true) },
      { label: 'Buscar actualizaciones', click: buscarActualizacion },
      { type: 'separator' },
      { label: 'Acerca de', click: () => dialog.showMessageBox(ventana, { type: 'info', title: NOMBRE, message: `${NOMBRE} ${app.getVersion()}`, detail: `Datos en: ${CARPETA}` }) }
    ] }
  ]));
}

function abrirControl() {
  ventana = new BrowserWindow({
    width: 1360, height: 860, minWidth: 900, minHeight: 600, title: NOMBRE, show: false,
    backgroundColor: '#0D0F1C', icon: path.join(ORIGEN, 'icono.png'), webPreferences: { backgroundThrottling: false },
    autoHideMenuBar: true   // todo oscuro: el menú se esconde (aparece con Alt o con el botón ☰ del Control)
  });
  ventana.loadURL(`http://localhost:${puerto}/control`);
  ventana.webContents.on('did-finish-load', avisarLED);
  // corrector ortográfico en español (para corregir las alabanzas) con sugerencias al hacer clic derecho
  try { session.defaultSession.setSpellCheckerLanguages(['es-ES', 'es']); } catch {}
  ventana.webContents.on('context-menu', (e, p) => {
    const m = [];
    (p.dictionarySuggestions || []).slice(0, 6).forEach(s => m.push({ label: s, click: () => ventana.webContents.replaceMisspelling(s) }));
    if (p.misspelledWord) m.push({ label: 'Agregar al diccionario', click: () => session.defaultSession.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
    if (p.isEditable) m.push({ label: 'Cortar', role: 'cut' }, { label: 'Copiar', role: 'copy' }, { label: 'Pegar', role: 'paste' }, { type: 'separator' }, { label: 'Seleccionar todo', role: 'selectAll' });
    else if (p.selectionText) m.push({ label: 'Copiar', role: 'copy' });
    if (m.length) Menu.buildFromTemplate(m).popup({ window: ventana });
  });
  ventana.once('ready-to-show', () => { ventana.maximize(); ventana.show(); });
  // enlaces externos (WhatsApp, GitHub…) se abren en el navegador
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/\/__menu$/.test(url)) { const m = Menu.getApplicationMenu(); if (m) m.popup({ window: ventana }); return { action: 'deny' }; }
    if (/\/proyector(\?|$)/.test(url)) { abrirLED(); return { action: 'deny' }; }
    if (/\/__solo-crono$/.test(url)) { abrirCrono(); return { action: 'deny' }; }
    const tam = /\/__tam-crono-(chico|normal|grande|enorme)$/.exec(url);
    if (tam) { guardarAjustes({ tamCrono: tam[1] }); encajarCrono(); avisarLED(); return { action: 'deny' }; }
    if (/\/__apagar-led$/.test(url)) { cerrarLED(); return { action: 'deny' }; }
    if (/\/__reenfocar$/.test(url)) { const el = ventana; setTimeout(() => { if (el && !el.isDestroyed()) { el.blur(); el.focus(); el.webContents.focus(); } }, 50); return { action: 'deny' }; }
    if (url.startsWith(`http://localhost:${puerto}`)) return { action: 'allow' };
    shell.openExternal(url); return { action: 'deny' };
  });
  ventana.on('close', e => {
    if (saliendo) return;
    const r = dialog.showMessageBoxSync(ventana, {
      type: 'question', buttons: ['Cerrar', 'Cancelar'], defaultId: 1, cancelId: 1, title: NOMBRE,
      message: '¿Cerrar MMM LED?', detail: 'Se apaga la pantalla LED y los celulares de la iglesia dejan de conectarse a esta PC. (La app de los hermanos por internet sigue funcionando.)'
    });
    if (r !== 0) e.preventDefault(); else { saliendo = true; cerrarLED(); }
  });
  ventana.on('closed', () => { ventana = null; app.quit(); });
}

app.on('second-instance', () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } });
app.on('window-all-closed', () => app.quit());

app.whenReady().then(async () => {
  try { nativeTheme.themeSource = 'dark'; } catch {}   // barra de título oscura en Windows
  try {
    await prepararCarpeta();
    await encenderServidor();
  } catch (e) {
    await dialog.showMessageBox({
      type: 'error', title: NOMBRE, message: 'No se pudo encender MMM LED',
      detail: e && e.code === 'EADDRINUSE'
        ? `Los puertos 3000 a 3010 ya los usan otros programas de esta PC. Cierra la ventana negra del programa antiguo (INICIAR.bat) si está abierta, o reinicia la PC, y vuelve a abrir MMM LED.`
        : String(e && e.message || e)
    });
    return app.quit();
  }
  menu();
  abrirControl();
  prepararActualizador();
  setTimeout(() => revisarFirewall(false), 6000); // después de que se abra todo
  // si hay una segunda pantalla (la LED), la pantalla se abre sola en ella
  if (pantallaLED()) setTimeout(abrirSegunModo, 1500);
  // que Windows no apague ni suspenda la pantalla durante el culto
  powerSaveBlocker.start('prevent-display-sleep');
  // si se desconecta o se reconecta el convertidor HDMI, la LED se acomoda sola
  screen.on('display-added', () => { menu(); setTimeout(() => { if (!led) abrirSegunModo(); else encajarLED(); }, 2000); });
  screen.on('display-removed', () => { menu(); if ((led || crono) && !pantallaLED()) cerrarLED(); else setTimeout(() => { encajarLED(); encajarCrono(); }, 1000); });
  // Solo si cambia el tamaño o la posición de una pantalla. Windows también avisa cuando la barra
  // de tareas aparece o se esconde (al escribir o hacer clic en el Control), y eso no debe mover la LED.
  screen.on('display-metrics-changed', (e, d, cambios) => {
    if (cambios.includes('bounds') || cambios.includes('scaleFactor') || cambios.includes('rotation')) setTimeout(() => { encajarLED(); encajarCrono(); }, 800);
  });
  // si se cae la parte gráfica (GPU) del programa, se vuelve a abrir la LED
  app.on('child-process-gone', (e, d) => { if (d.type === 'GPU' && d.reason !== 'clean-exit') reabrirLED('Falló la parte gráfica'); });
});
