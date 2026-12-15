// =============================================================
//  ALABANZAS MMM — Recursos del culto
//  Fotos, videos, presentaciones (PowerPoint / PDF) y audios.
//  Cada recurso puede ser:
//    - temporal: se borra solo después de unas horas (12 h si no se cambia;
//      se ajusta en el Control: "Caducidad", y se guarda en datos/recursos-ajustes.json)
//    - permanente ("Siempre"): el lema de la iglesia, las ofrendas…
//  Se guardan en la carpeta "recursos" y la lista en datos/recursos.json
// =============================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const HORAS_TEMPORAL = 12;           // caducidad si no se cambió nada
const HORAS_MIN = 1, HORAS_MAX = 24 * 30; // de 1 hora a 30 días
const horasValidas = h => Math.min(HORAS_MAX, Math.max(HORAS_MIN, Math.round(Number(h)) || HORAS_TEMPORAL));
const FORMATOS = {
  imagen: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'],
  video: ['.mp4', '.webm', '.mov', '.m4v', '.mkv'],
  audio: ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.opus'],
  presentacion: ['.ppt', '.pptx', '.pps', '.ppsx', '.odp', '.pdf']
};
function tipoDe(nombre) {
  const ext = path.extname(nombre).toLowerCase();
  for (const [t, l] of Object.entries(FORMATOS)) if (l.includes(ext)) return t;
  return null;
}

function crearRecursos({ carpeta, archivoDatos, alCambiar, alBorrar }) {
  fs.mkdirSync(carpeta, { recursive: true });
  let lista = [];
  try { lista = JSON.parse(fs.readFileSync(archivoDatos, 'utf8')); } catch {}
  const guardar = () => {
    const tmp = archivoDatos + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(lista, null, 2)); fs.renameSync(tmp, archivoDatos);
  };
  // caducidad: cuántas horas duran los archivos temporales antes de borrarse solos
  const archivoAjustes = path.join(path.dirname(archivoDatos), 'recursos-ajustes.json');
  let horasTemporal = HORAS_TEMPORAL;
  try { horasTemporal = horasValidas(JSON.parse(fs.readFileSync(archivoAjustes, 'utf8')).horas); } catch {}
  const msHoras = h => h * 3600 * 1000;
  function ajustes() { return { horas: horasTemporal, min: HORAS_MIN, max: HORAS_MAX }; }
  // aplicarATodos: los temporales que ya están en la PC cuentan el nuevo tiempo desde que se subieron
  function ponerAjustes({ horas, aplicarATodos }) {
    horasTemporal = horasValidas(horas);
    try { fs.writeFileSync(archivoAjustes, JSON.stringify({ horas: horasTemporal }, null, 2)); } catch {}
    if (aplicarATodos) {
      for (const r of lista) if (!r.permanente && r.creado) r.expira = new Date(Date.parse(r.creado) + msHoras(horasTemporal)).toISOString();
      guardar(); setTimeout(limpiar, 1000);
    }
    alCambiar();
    return ajustes();
  }
  const buscar = id => lista.find(r => r.id === id);
  const visibles = () => lista.filter(r => r.listo !== false).slice().sort((a, b) => String(b.creado).localeCompare(String(a.creado)));

  function rutaDe(r) { return path.join(carpeta, r.archivo); }
  function borrarArchivos(r) {
    try { fs.rmSync(rutaDe(r), { recursive: true, force: true }); } catch {}
  }
  function borrar(id) {
    const r = buscar(id); if (!r) return false;
    borrarArchivos(r);
    lista = lista.filter(x => x.id !== id);
    guardar(); alBorrar && alBorrar([id]); alCambiar();
    return true;
  }
  // los temporales se borran solos cuando pasa su tiempo (y los que quedaron a medio subir)
  function limpiar() {
    const ahora = Date.now();
    const vencidos = lista.filter(r => (!r.permanente && r.expira && Date.parse(r.expira) < ahora) ||
      (r.listo === false && ahora - Date.parse(r.creado) > 3600 * 1000));
    if (!vencidos.length) return;
    for (const r of vencidos) { borrarArchivos(r); console.log(`   [recursos] se borró "${r.nombre}" (se cumplió su tiempo)`); }
    const ids = vencidos.map(r => r.id);
    lista = lista.filter(r => !ids.includes(r.id));
    guardar(); alBorrar && alBorrar(ids); alCambiar();
  }
  // archivos sueltos en la carpeta que ya no están en la lista
  try {
    const usados = new Set(lista.map(r => r.archivo));
    for (const f of fs.readdirSync(carpeta)) if (!usados.has(f)) fs.rmSync(path.join(carpeta, f), { recursive: true, force: true });
  } catch {}
  setTimeout(limpiar, 3000);
  setInterval(limpiar, 5 * 60 * 1000);

  function nuevo({ nombre, tipo, permanente, cultos, ext }) {
    const id = crypto.randomUUID().slice(0, 12);
    const ahora = new Date();
    const r = {
      id, nombre: String(nombre || 'Recurso').replace(/\.[^.]+$/, '').slice(0, 120), tipo,
      archivo: tipo === 'presentacion' ? id : id + ext, paginas: 0,
      permanente: !!permanente, cultos: Array.isArray(cultos) ? cultos : [],
      creado: ahora.toISOString(), expira: new Date(ahora.getTime() + msHoras(horasTemporal)).toISOString(),
      oscuro: 0, ajuste: 'contener', trans: '', listo: tipo !== 'presentacion'
    };
    lista.push(r);
    return r;
  }
  function cambiar(id, c) {
    const r = buscar(id); if (!r) return null;
    if ('nombre' in c) r.nombre = String(c.nombre || r.nombre).slice(0, 120);
    if ('permanente' in c) {
      r.permanente = !!c.permanente;
      // si se vuelve temporal, tiene el tiempo de la caducidad desde ahora
      if (!r.permanente) r.expira = new Date(Date.now() + msHoras(horasTemporal)).toISOString();
    }
    // tiempo solo para este archivo: se borra dentro de X horas desde ahora
    if ('horas' in c && !r.permanente) r.expira = new Date(Date.now() + msHoras(horasValidas(c.horas))).toISOString();
    if ('cultos' in c && Array.isArray(c.cultos)) r.cultos = c.cultos.map(String).slice(0, 30);
    if ('oscuro' in c) r.oscuro = Math.min(90, Math.max(0, parseInt(c.oscuro) || 0));
    if ('ajuste' in c) r.ajuste = c.ajuste === 'llenar' ? 'llenar' : 'contener';
    // 1.8.0: transición propia de este archivo ('' = usar la general)
    if ('trans' in c) r.trans = ['ninguna', 'fundido', 'barrido', 'zoom', 'pagina', 'negro', 'tarjeta'].includes(c.trans) ? c.trans : '';
    guardar(); alCambiar();
    return r;
  }
  function quitarCulto(cultoId) {
    let n = 0;
    for (const r of lista) if (r.cultos.includes(cultoId)) { r.cultos = r.cultos.filter(x => x !== cultoId); n++; }
    if (n) { guardar(); alCambiar(); }
  }

  // ---------- PowerPoint -> imágenes (en Windows, con PowerPoint o WPS instalado) ----------
  // Cada diapositiva se guarda como 001.png (completa). Si tiene animaciones "al hacer clic"
  // (por ejemplo la pregunta y luego la respuesta), también se guarda cada paso: 001-1.png, 001-2.png…
  // Así en la LED aparece poco a poco, igual que en PowerPoint.
  const SCRIPT_PPT = `
$ErrorActionPreference = 'Stop'
$app = $null
foreach ($p in 'PowerPoint.Application', 'KWPP.Application', 'WPP.Application') {
  try { $app = New-Object -ComObject $p; break } catch {}
}
if (-not $app) { Write-Output 'SIN_PROGRAMA'; exit 2 }
$antes = 0; try { $antes = $app.Presentations.Count } catch {}
$pres = $app.Presentations.Open($env:PPT_ORIGEN, -1, 0, 0)
$i = 1
foreach ($s in $pres.Slides) {
  $base = Join-Path $env:PPT_DESTINO ('{0:D3}' -f $i)
  $pasos = 1
  try {
    # efectos de entrada y salida, con el número de clic en que ocurren
    $efs = @(); $clic = 0
    foreach ($e in $s.TimeLine.MainSequence) {
      if ($e.Timing.TriggerType -eq 1) { $clic++ }
      $tipo = ''
      if ($e.Exit -ne 0) { $tipo = 'salida' } elseif ($e.EffectType -ge 1 -and $e.EffectType -le 53) { $tipo = 'entrada' }
      if ($tipo) {
        $par = 0; try { $par = [int]$e.Paragraph } catch {}
        $efs += [pscustomobject]@{ sh = $e.Shape; id = ('' + $e.Shape.Id + '-' + $par); par = $par; clic = $clic; tipo = $tipo }
      }
    }
    $clics = @($efs | Where-Object { $_.clic -gt 0 } | ForEach-Object { $_.clic } | Sort-Object -Unique)
    if ($clics.Count -gt 0) {
      $ids = @($efs | ForEach-Object { $_.id } | Select-Object -Unique)
      $orig = @{}
      foreach ($k in $ids) {
        $f = $efs | Where-Object { $_.id -eq $k } | Select-Object -First 1
        if ($f.par -gt 0) { try { $orig[$k] = $f.sh.TextFrame2.TextRange.Paragraphs($f.par).Font.Fill.Transparency } catch { $orig[$k] = 0 } }
      }
      $limites = @(0) + $clics
      for ($t = 0; $t -lt $limites.Count; $t++) {
        $lim = $limites[$t]
        foreach ($k in $ids) {
          $mios = @($efs | Where-Object { $_.id -eq $k })
          $ver = ($mios[0].tipo -ne 'entrada')
          foreach ($f in $mios) { if ($f.clic -le $lim) { $ver = ($f.tipo -eq 'entrada') } }
          $f = $mios[0]
          try {
            if ($f.par -gt 0) { $f.sh.TextFrame2.TextRange.Paragraphs($f.par).Font.Fill.Transparency = $(if ($ver) { $orig[$k] } else { 1 }) }
            else { $f.sh.Visible = $(if ($ver) { -1 } else { 0 }) }
          } catch {}
        }
        if ($t -lt $limites.Count - 1) { $s.Export(($base + '-' + ($t + 1) + '.png'), 'PNG', 1920, 1080) }
      }
      $pasos = $limites.Count
    }
  } catch { $pasos = 1 }
  $s.Export(($base + '.png'), 'PNG', 1920, 1080)
  Write-Output ('PASOS ' + $i + ' ' + $pasos)
  $i++
}
$pres.Close()
if ($antes -eq 0) { try { $app.Quit() } catch {} }
Write-Output ('LISTO ' + ($i - 1))
`;
  function convertirPPT(origen, destino) {
    return new Promise(ok => {
      if (process.platform !== 'win32') return ok({ error: 'Solo se puede convertir PowerPoint en Windows' });
      let salida = '';
      const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT_PPT], {
        env: Object.assign({}, process.env, { PPT_ORIGEN: origen, PPT_DESTINO: destino }), windowsHide: true
      });
      const t = setTimeout(() => { try { p.kill(); } catch {} }, 4 * 60 * 1000);
      p.stdout.on('data', d => salida += d); p.stderr.on('data', d => salida += d);
      p.on('error', e => { clearTimeout(t); ok({ error: e.message }); });
      p.on('close', () => {
        clearTimeout(t);
        const m = /LISTO (\d+)/.exec(salida);
        if (m && +m[1] > 0) {
          const pasos = Array(+m[1]).fill(1), re = /PASOS (\d+) (\d+)/g; let x;
          while ((x = re.exec(salida))) if (+x[1] >= 1 && +x[1] <= pasos.length) pasos[+x[1] - 1] = Math.max(1, Math.min(30, +x[2]));
          return ok({ paginas: +m[1], pasos });
        }
        ok({ error: /SIN_PROGRAMA/.test(salida) ? 'sin-programa' : salida.trim().split('\n').pop() || 'No se pudo convertir' });
      });
    });
  }

  // ---------- subir un archivo (llega directo, sin cargar todo en memoria) ----------
  function subir(req, { nombre, permanente, cultos }) {
    return new Promise((ok, mal) => {
      const tipo = tipoDe(nombre);
      if (!tipo) return mal(new Error('Formato no permitido. Usa fotos (JPG, PNG), videos (MP4), audios (MP3, WAV), PowerPoint o PDF.'));
      const ext = path.extname(nombre).toLowerCase();
      const r = nuevo({ nombre, tipo, permanente, cultos, ext });
      let destino = rutaDe(r);
      if (tipo === 'presentacion') { fs.mkdirSync(destino, { recursive: true }); destino = path.join(destino, 'original' + ext); }
      const tmp = destino + '.subiendo';
      const salida = fs.createWriteStream(tmp);
      req.pipe(salida);
      req.on('aborted', () => { salida.destroy(); try { fs.unlinkSync(tmp); } catch {} lista = lista.filter(x => x !== r); });
      salida.on('error', e => { lista = lista.filter(x => x !== r); mal(e); });
      salida.on('finish', async () => {
        fs.renameSync(tmp, destino);
        if (tipo !== 'presentacion') { guardar(); alCambiar(); return ok({ recurso: r }); }
        guardar();
        if (ext === '.pdf') return ok({ recurso: r, convertirPdf: '/recursos/' + r.archivo + '/original.pdf' });
        // PowerPoint: se convierte cada diapositiva en imagen
        const c = await convertirPPT(destino, rutaDe(r));
        if (c.paginas) {
          r.paginas = c.paginas; r.pasos = c.pasos; r.listo = true; guardar(); alCambiar();
          return ok({ recurso: r });
        }
        borrar(r.id);
        mal(new Error(c.error === 'sin-programa'
          ? 'Para usar PowerPoint en esta PC hace falta PowerPoint o WPS instalado. También puedes guardar la presentación como PDF (Archivo → Exportar → PDF) y subir el PDF.'
          : 'No se pudo abrir la presentación: ' + c.error + '. Prueba guardarla como PDF y subir el PDF.'));
      });
    });
  }
  // volver a leer un PowerPoint ya subido (para sacar los pasos de las animaciones)
  async function reconvertir(id) {
    const r = buscar(id);
    if (!r || r.tipo !== 'presentacion') throw new Error('No existe');
    let orig = null;
    try { orig = fs.readdirSync(rutaDe(r)).find(f => /^original\.(pptx?|ppsx?|odp)$/i.test(f)); } catch {}
    if (!orig) throw new Error('Esta presentación vino de un PDF: los PDF no tienen animaciones. Sube el PowerPoint.');
    const tmp = path.join(rutaDe(r), 'nuevo');
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);
    const c = await convertirPPT(path.join(rutaDe(r), orig), tmp);
    if (!c.paginas) { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error(c.error === 'sin-programa' ? 'Hace falta PowerPoint o WPS en esta PC' : 'No se pudo abrir: ' + c.error); }
    for (const f of fs.readdirSync(rutaDe(r))) if (/^\d{3}(-\d+)?\.png$/.test(f)) fs.rmSync(path.join(rutaDe(r), f), { force: true });
    for (const f of fs.readdirSync(tmp)) fs.renameSync(path.join(tmp, f), path.join(rutaDe(r), f));
    fs.rmSync(tmp, { recursive: true, force: true });
    r.paginas = c.paginas; r.pasos = c.pasos; r.v = (r.v || 0) + 1;
    guardar(); alCambiar();
    return r;
  }
  // dónde se quedó una presentación (para seguir en el próximo culto)
  // 1.15.1: bloq = lección guardada (🔒). Mientras esté bloqueada, pasar diapositivas no la mueve:
  // solo cambia con la mano (guardar otra vez o desbloquear)
  function marcar(id, p, manual, bloq) {
    const r = buscar(id); if (!r || r.tipo !== 'presentacion') return null;
    if (r.ultima && r.ultima.bloq && !manual) return r;
    p = Math.max(0, Math.min((r.paginas || 1) - 1, parseInt(p) || 0));
    if (r.ultima && r.ultima.p === p && !manual) return r;
    r.ultima = { p, fecha: new Date().toISOString(), manual: !!manual, bloq: !!bloq };
    guardar(); alCambiar();
    return r;
  }
  // PDF: el Control convierte cada página en imagen y la manda aquí
  function subirPagina(req, id, n) {
    return new Promise((ok, mal) => {
      const r = buscar(id);
      if (!r || r.tipo !== 'presentacion' || !(n >= 1 && n <= 999)) return mal(new Error('No existe'));
      const destino = path.join(rutaDe(r), String(n).padStart(3, '0') + '.png');
      const salida = fs.createWriteStream(destino);
      req.pipe(salida);
      salida.on('finish', () => ok());
      salida.on('error', mal);
    });
  }
  function terminarPaginas(id, paginas) {
    const r = buscar(id); if (!r) return null;
    r.paginas = Math.max(0, Math.min(999, parseInt(paginas) || 0));
    r.listo = r.paginas > 0;
    if (!r.listo) { borrar(id); return null; }
    try { fs.rmSync(path.join(rutaDe(r), 'original.pdf'), { force: true }); } catch {}
    guardar(); alCambiar();
    return r;
  }
  // copiar una foto o un video a "Fondos" (para usarlo detrás de la letra)
  function aFondo(id, carpetaFondos) {
    const r = buscar(id);
    if (!r || !['imagen', 'video'].includes(r.tipo)) return null;
    const ext = path.extname(r.archivo);
    let nombre = r.nombre.replace(/[\\/:*?"<>|]+/g, '_') + ext, i = 2;
    while (fs.existsSync(path.join(carpetaFondos, nombre))) nombre = `${r.nombre} (${i++})${ext}`;
    fs.copyFileSync(rutaDe(r), path.join(carpetaFondos, nombre));
    return nombre;
  }

  return { visibles, buscar, borrar, cambiar, ajustes, ponerAjustes, subir, subirPagina, terminarPaginas, aFondo, quitarCulto, tipoDe, reconvertir, marcar };
}

module.exports = { crearRecursos, FORMATOS, HORAS_TEMPORAL };
