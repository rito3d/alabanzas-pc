// =============================================================
//  ALABANZAS MMM — Biblias para proyectar
//  Vienen incluidas (dominio público):
//    - Reina-Valera 1909 (español)
//    - Louis Segond 1910 (francés)
//  Se pueden agregar otras desde el Control (archivo .json o .xml):
//  se guardan en datos/biblias. Esas (por ejemplo la Reina-Valera 1960, que tiene
//  derechos de autor) son SOLO PARA ESTA PC: no se envían a los celulares, a la nube
//  ni a GitHub; el servidor solo las entrega al Control y a la LED de esta misma PC.
// =============================================================
const fs = require('fs');
const path = require('path');

const NOMBRES_ES = 'Génesis|Éxodo|Levítico|Números|Deuteronomio|Josué|Jueces|Rut|1 Samuel|2 Samuel|1 Reyes|2 Reyes|1 Crónicas|2 Crónicas|Esdras|Nehemías|Ester|Job|Salmos|Proverbios|Eclesiastés|Cantares|Isaías|Jeremías|Lamentaciones|Ezequiel|Daniel|Oseas|Joel|Amós|Abdías|Jonás|Miqueas|Nahúm|Habacuc|Sofonías|Hageo|Zacarías|Malaquías|Mateo|Marcos|Lucas|Juan|Hechos|Romanos|1 Corintios|2 Corintios|Gálatas|Efesios|Filipenses|Colosenses|1 Tesalonicenses|2 Tesalonicenses|1 Timoteo|2 Timoteo|Tito|Filemón|Hebreos|Santiago|1 Pedro|2 Pedro|1 Juan|2 Juan|3 Juan|Judas|Apocalipsis'.split('|');

// abreviaturas comunes → número de libro (0 = Génesis), las mismas que usa la app de los celulares
const ABREV = {
  gn: 0, gen: 0, ex: 1, exo: 1, lv: 2, lev: 2, nm: 3, num: 3, dt: 4, deut: 4, jos: 5, jue: 6, jc: 6, rt: 7,
  '1s': 8, '1sam': 8, '2s': 9, '2sam': 9, '1r': 10, '1re': 10, '2r': 11, '2re': 11, '1cr': 12, '2cr': 13, esd: 14, neh: 15, est: 16,
  sal: 18, salmo: 18, sl: 18, pr: 19, prov: 19, ec: 20, ecl: 20, cnt: 21, cantares: 21, is: 22, isa: 22, jer: 23, lm: 24, lam: 24, ez: 25, eze: 25, dn: 26, dan: 26,
  os: 27, jl: 28, am: 29, abd: 30, jon: 31, mi: 32, miq: 32, nah: 33, hab: 34, sof: 35, hag: 36, zac: 37, mal: 38,
  mt: 39, mat: 39, mr: 40, mc: 40, mar: 40, lc: 41, luc: 41, jn: 42, hch: 43, hech: 43, ro: 44, rom: 44, '1co': 45, '1cor': 45, '2co': 46, '2cor': 46,
  ga: 47, gal: 47, ef: 48, efe: 48, fil: 49, flp: 49, col: 50, '1ts': 51, '1tes': 51, '2ts': 52, '2tes': 52, '1ti': 53, '1tim': 53, '2ti': 54, '2tim': 54,
  tit: 55, flm: 56, he: 57, heb: 57, stg: 58, sant: 58, '1p': 59, '1pe': 59, '1ped': 59, '2p': 60, '2pe': 60, '2ped': 60, '1jn': 61, '2jn': 62, '3jn': 63, jud: 64, ap: 65, apoc: 65
};
const sinTildes = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s.]/g, '');

function crearBiblias({ incluidas, propias }) {
  fs.mkdirSync(propias, { recursive: true });
  const cache = new Map(); // id -> biblia completa (se carga solo cuando se usa)

  function archivos() {
    const l = [];
    for (const [dir, propia] of [[incluidas, false], [propias, true]]) {
      let n = [];
      try { n = fs.readdirSync(dir).filter(f => f.endsWith('.json')); } catch {}
      for (const f of n) l.push({ arch: path.join(dir, f), id: f.replace(/\.json$/, ''), propia });
    }
    return l;
  }
  function cargar(id) {
    if (cache.has(id)) return cache.get(id);
    const a = archivos().find(x => x.id === id);
    if (!a) return null;
    try {
      const b = JSON.parse(fs.readFileSync(a.arch, 'utf8'));
      b.id = id; b.propia = a.propia;
      cache.set(id, b);
      return b;
    } catch (e) { console.log('   ⚠ No se pudo leer la Biblia ' + a.arch + ': ' + e.message); return null; }
  }
  // lista con libros y cuántos versículos tiene cada capítulo (sin el texto)
  let listaCache = null;
  function lista() {
    if (listaCache) return listaCache;
    listaCache = archivos().map(a => {
      const b = cargar(a.id); if (!b) return null;
      return { id: a.id, nombre: b.nombre, abrev: b.abrev || b.nombre, idioma: b.idioma || '', propia: a.propia,
        libros: b.libros.map(l => ({ n: l.n, v: l.c.map(c => c.length) })) };
    }).filter(Boolean).sort((x, y) => (x.propia - y.propia) || ((x.idioma === 'es' ? 0 : 1) - (y.idioma === 'es' ? 0 : 1)) || x.nombre.localeCompare(y.nombre));
    return listaCache;
  }
  function capitulo(id, l, c) {
    const b = cargar(id); if (!b) return null;
    const libro = b.libros[l]; if (!libro) return null;
    const cap = libro.c[c]; if (!cap) return null;
    return { libro: libro.n, capitulo: c + 1, abrev: b.abrev || b.nombre, versiculos: cap };
  }

  // cita que llega de la app ("Juan 3:16", "Romanos 8:28-30 (LSG)", "Salmos 23") → { ver, l, c, v, hasta, todo } (desde 0), o null.
  // Se abre en la Reina-Valera 1960 si esta PC la tiene; si no, en la 1909. Con (LSG), en la Louis Segond.
  function cita(texto) {
    let t = String(texto || '').trim();
    const fr = /\(\s*LSG[^)]*\)$/i.test(t);
    t = t.replace(/\s*\([^)]*\)$/, '');
    const m = /^([123]?\s*[^\d:]+?)\s*(\d+)(?:\s*[:.,\s]\s*(\d+)(?:\s*-\s*(\d+))?)?$/.exec(t);
    const todas = lista(), origen = todas.find(b => b.id === (fr ? 'lsg1910' : 'rv1909'));
    if (!m || !origen) return null;
    const q = sinTildes(m[1]), nombres = origen.libros.map(x => sinTildes(x.n));
    let l = q in ABREV ? ABREV[q] : nombres.indexOf(q);
    if (l < 0 && q) l = nombres.findIndex(n => n.startsWith(q));
    const b = (!fr && todas.find(x => x.propia && x.libros.length === 66 && /1960/.test(x.id + x.nombre + x.abrev))) || origen;
    const c = +m[2] - 1, total = l >= 0 && b.libros[l] && b.libros[l].v[c];
    if (!total) return null;
    const v = Math.max(1, Math.min(+m[3] || 1, total)), hasta = Math.max(v, Math.min(+(m[4] || m[3]) || total, total));
    return { ver: b.id, l, c, v: v - 1, hasta: hasta - 1, todo: !m[3] };
  }

  // ---------- importar una Biblia (varios formatos conocidos) ----------
  function limpiar(t) { return String(t ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); }
  function convertir(texto) {
    texto = texto.replace(/^﻿/, '');
    if (/^\s*</.test(texto)) return desdeXML(texto);
    const d = JSON.parse(texto);
    // formato propio
    if (d && Array.isArray(d.libros)) return { nombre: d.nombre, abrev: d.abrev, idioma: d.idioma, libros: d.libros.map(l => ({ n: l.n, c: l.c.map(c => c.map(limpiar)) })) };
    const libros = Array.isArray(d) ? d : d.books || d.libros || d.Books;
    if (!Array.isArray(libros)) throw new Error('No reconozco el formato del archivo');
    const res = libros.map((b, i) => {
      const caps = b.chapters || b.capitulos || b.Chapters || [];
      return {
        n: b.name && NOMBRES_ES[i] && !/[áéíóú]/i.test(b.name) && libros.length === 66 ? NOMBRES_ES[i] : (b.name || b.nombre || b.book || NOMBRES_ES[i] || 'Libro ' + (i + 1)),
        c: caps.map(c => {
          if (Array.isArray(c)) return c.map(v => limpiar(typeof v === 'object' ? (v.text ?? v.texto) : v));
          const vs = c.verses || c.versiculos || c.Verses || [];
          return vs.slice().sort((a, b) => (+(a.verse ?? a.number ?? a.v) || 0) - (+(b.verse ?? b.number ?? b.v) || 0)).map(v => limpiar(typeof v === 'object' ? (v.text ?? v.texto ?? v.t) : v));
        })
      };
    });
    return { nombre: d.translation || d.name || d.nombre, abrev: d.abbreviation || d.abrev, idioma: d.language || d.idioma, libros: res };
  }
  // Zefania XML (<XMLBIBLE><BIBLEBOOK bname><CHAPTER><VERS vnumber>texto</VERS>)
  function desdeXML(x) {
    const at = (s, n) => { const m = new RegExp(n + '\\s*=\\s*"([^"]*)"', 'i').exec(s); return m ? m[1] : ''; };
    const libros = [];
    const reLibro = /<BIBLEBOOK\b([^>]*)>([\s\S]*?)<\/BIBLEBOOK>/gi; let mb;
    while ((mb = reLibro.exec(x))) {
      const caps = [];
      const reCap = /<CHAPTER\b[^>]*>([\s\S]*?)<\/CHAPTER>/gi; let mc;
      while ((mc = reCap.exec(mb[2]))) {
        const vs = []; const reV = /<VERS\b[^>]*>([\s\S]*?)<\/VERS>/gi; let mv;
        while ((mv = reV.exec(mc[1]))) vs.push(limpiar(mv[1]));
        caps.push(vs);
      }
      const i = libros.length;
      libros.push({ n: at(mb[1], 'bname') || NOMBRES_ES[i] || 'Libro ' + (i + 1), c: caps });
    }
    if (!libros.length) throw new Error('No reconozco el formato del archivo (se aceptan JSON o XML Zefania)');
    const t = /<title>([^<]*)<\/title>/i.exec(x);
    return { nombre: t ? t[1] : '', libros };
  }
  function importar(nombreArchivo, texto) {
    const b = convertir(texto);
    b.libros = (b.libros || []).filter(l => l.c && l.c.length);
    if (!b.libros.length) throw new Error('El archivo no tiene libros');
    const base = String(nombreArchivo || 'biblia').replace(/\.(json|xml)$/i, '');
    b.nombre = String(b.nombre || base).slice(0, 80);
    b.abrev = String(b.abrev || base).slice(0, 16);
    const id = 'propia-' + base.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    fs.writeFileSync(path.join(propias, id + '.json'), JSON.stringify({ nombre: b.nombre, abrev: b.abrev, idioma: b.idioma || '', libros: b.libros }));
    cache.delete(id); listaCache = null;
    return { id, nombre: b.nombre, libros: b.libros.length };
  }
  function borrar(id) {
    const a = archivos().find(x => x.id === id && x.propia);
    if (!a) return false;
    fs.unlinkSync(a.arch); cache.delete(id); listaCache = null;
    return true;
  }
  const esPropia = id => archivos().some(a => a.id === id && a.propia);
  return { lista, capitulo, cita, importar, borrar, esPropia };
}

module.exports = { crearBiblias };
