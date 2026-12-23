#!/usr/bin/env node
/* Writes docs/API.md: a reference of every function and value that BeamShot puts on the page.
     BS      the engine           src/engine/*.js   (runs in the page, in workers and in Node)
     UI      the interface        src/ui/*.js
     BSGL    the graphics module  src/gl/gl_*.js
     BSHW    the hardware probe   src/gl/hw_probe.js

   node tools/gen_api.js           write docs/API.md
   node tools/gen_api.js --check   change nothing; exit code 1 when docs/API.md no longer matches the source code
                                   (tests/test_docs.js runs this check)

   How it works. For the engine the real object is loaded in Node (the same way the tests load it), so the list of names, the kind of each value
   and the argument names of each function are always right. For everything else (the interface and the graphics code need a browser) the
   source text is read: a line that starts in column 0 with  UI.name = ...  (or an alias such as A.name = ... inside ui_play.js, which is UI.aim)
   is one entry. The description is the comment on the same line, or the comment in the lines just above it. So: to improve this reference,
   write a good one-line comment next to the code, then run this script. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'API.md');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* ---------- reading comments ---------- */
const isRule = s => /^\/\*\s*[-=]{3,}/.test(s) || /^\/\/\s*[-=]{3,}/.test(s);          /* a section heading line, not a description */
function clean(s) {
  s = s.replace(/\/\*+/g, ' ').replace(/\*+\//g, ' ').replace(/^\s*\*\s?/gm, ' ').replace(/(^|\s)\/\/+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > 230) { s = s.slice(0, 230); s = s.slice(0, s.lastIndexOf(' ')) + ' …'; }
  return s;
}
function commentFor(lines, i) {
  const line = lines[i];
  /* 1. a comment at the end of the same line */
  let m = /\s\/\*\s*(.+?)\s*\*\/\s*$/.exec(line);
  if (m && line.slice(0, m.index).trim() && !isRule(m[0].trim())) return clean(m[1]);
  m = /\s\/\/\s+(.+)$/.exec(line);
  if (m && (line.slice(0, m.index).match(/['"`]/g) || []).length % 2 === 0) return clean(m[1]);
  /* 2. a comment in the lines just above */
  let j = i - 1; if (j < 0) return '';
  const up = lines[j].trim();
  if (isRule(up)) return '';
  if (/^\/\*.*\*\/$/.test(up)) return clean(up);
  if (/\*\/$/.test(up)) { const buf = []; for (; j >= 0; j--) { buf.unshift(lines[j]); if (/\/\*/.test(lines[j])) break; } const t = buf.join('\n'); return /^\s*\/\*\s*[-=]{3,}/.test(t) ? '' : clean(t); }
  if (/^\/\//.test(up)) { const buf = []; for (; j >= 0 && /^\s*\/\//.test(lines[j]); j--) buf.unshift(lines[j]); return clean(buf.join('\n')); }
  return '';
}
function firstLine(text) {                         /* the first line of the file's header comment, for the sub-heading of a file */
  const m = /^\s*\/\*+\s*([^\n]*)/.exec(text); if (!m) return '';
  return m[1].replace(/\s*\*\/\s*$/, '').replace(/\.\s*$/, '').trim();
}
const esc = s => String(s).replace(/\|/g, '\\|');
const link = (file, line) => '[' + path.basename(file) + ':' + line + '](../' + file + '#L' + line + ')';

/* ---------- reading declarations ---------- */
function describeRhs(rhs) {
  let m = /^(?:async\s+)?function\b[^(]*\(([^)]*)\)/.exec(rhs);
  if (m) return { fn: true, params: m[1].replace(/\s+/g, ' ').trim() };
  m = /^(?:async\s+)?\(([^)]*)\)\s*=>/.exec(rhs); if (m) return { fn: true, params: m[1].replace(/\s+/g, ' ').trim() };
  m = /^(?:async\s+)?([A-Za-z_$][\w$]*)\s*=>/.exec(rhs); if (m) return { fn: true, params: m[1] };
  if (/^\(function\b/.test(rhs)) return { fn: false, note: 'object' };
  if (/^\{/.test(rhs)) return { fn: false, note: 'object' };
  if (/^\[/.test(rhs)) return { fn: false, note: 'list' };
  if (/^new\s+([A-Za-z0-9_.]+)/.test(rhs)) return { fn: false, note: 'new ' + /^new\s+([A-Za-z0-9_.]+)/.exec(rhs)[1] };
  m = /^([A-Za-z_$][\w$.]*)\s*;?\s*(?:\/[*/].*)?$/.exec(rhs); if (m) return { fn: false, note: 'same as ' + m[1] };
  m = /^(-?[0-9][0-9._e+-]*|'[^']*'|"[^"]*"|true|false|null)\s*;/.exec(rhs); if (m) return { fn: false, note: m[1] };
  return { fn: false, note: 'value' };
}
/* all top-level declarations  ALIAS.name = ...  of one file: [{name, line, rhs}] in file order, first one wins */
function scanFile(file, aliases) {
  const lines = read(file).split('\n'), seen = new Set(), out = [];
  const re = new RegExp('(?:^|;\\s*)(' + Object.keys(aliases).join('|') + ')\\.([A-Za-z_$][\\w$]*)\\s*=(?!=)\\s*', 'g');
  lines.forEach((line, i) => {
    if (!line || line[0] === ' ' || line[0] === '\t') return;
    re.lastIndex = 0; let m;
    while ((m = re.exec(line))) {
      const full = aliases[m[1]] + '.' + m[2];
      if (m[2][0] === '_' || seen.has(full)) continue;
      seen.add(full);
      out.push({ full, name: m[2], alias: aliases[m[1]], line: i + 1, rhs: line.slice(m.index + m[0].length), lines, i });
    }
  });
  return { lines, out };
}

/* ---------- the engine, from the real object ---------- */
const ENGINE_FILES = ['core', 'optics', 'scene', 'render', 'post', 'preview', 'lightmodel', 'worker'].map(n => 'src/engine/' + n + '.js').filter(f => fs.existsSync(path.join(ROOT, f)));
function engineSection() {
  const BS = require('../tests/load').load();
  const names = Object.keys(BS).sort((a, b) => a.localeCompare(b));
  const src = ENGINE_FILES.map(f => ({ f, text: read(f), lines: read(f).split('\n') }));
  const where = {};                                   /* name -> {f, i} (first declaration; prefer one that starts in column 0) */
  for (const pass of [0, 1]) for (const n of names) {
    if (where[n]) continue;
    const re = new RegExp(pass === 0 ? '^BS\\.' + n.replace(/\$/g, '\\$') + '\\s*=(?!=)' : '\\bBS\\.' + n.replace(/\$/g, '\\$') + '\\s*=(?!=)');
    for (const s of src) { const i = s.lines.findIndex(l => re.test(l)); if (i >= 0) { where[n] = { f: s.f, i, lines: s.lines }; break; } }
  }
  const kindOf = v => {
    if (typeof v === 'function') { const m = /^(?:async\s+)?function\b[^(]*\(([^)]*)\)/.exec(Function.prototype.toString.call(v)) || /^(?:async\s+)?\(([^)]*)\)\s*=>/.exec(Function.prototype.toString.call(v)) || /^(?:async\s+)?([A-Za-z_$][\w$]*)\s*=>/.exec(Function.prototype.toString.call(v)); return { fn: true, params: m ? m[1].replace(/\s+/g, ' ').trim() : '' }; }
    if (ArrayBuffer.isView(v)) return { fn: false, note: v.constructor.name + ' (' + v.length + ' values)' };
    if (Array.isArray(v)) return { fn: false, note: 'list of ' + v.length };
    if (v && typeof v === 'object') return { fn: false, note: 'object, ' + Object.keys(v).length + ' keys' };
    if (typeof v === 'number') return { fn: false, note: String(v) };
    if (typeof v === 'string') return { fn: false, note: JSON.stringify(v).slice(0, 40) };
    return { fn: false, note: typeof v };
  };
  const groups = new Map(); ENGINE_FILES.forEach(f => groups.set(f, [])); groups.set('', []);
  let nFn = 0, nVal = 0;
  for (const n of names) {
    const k = kindOf(BS[n]), w = where[n];
    if (k.fn) nFn++; else nVal++;
    const row = { name: n, k, desc: w ? commentFor(w.lines, w.i) : '', loc: w ? link(w.f, w.i + 1) : '', line: w ? w.i : -1 };
    groups.get(w ? w.f : '').push(row);
  }
  let md = '## Engine: `BS`\n\n' + 'The engine is plain JavaScript in `src/engine`. One global object, `BS`, holds everything. The same text runs in the page, in the Web Workers and in Node (the tests). It never touches the page (no `document`, no `window`). It has ' + nFn + ' functions and ' + nVal + ' values.\n\n';
  for (const [f, rows] of groups) {
    if (!rows.length) continue;
    rows.sort((a, b) => a.line - b.line);
    md += f ? '### ' + path.basename(f) + '\n\n' + firstLine(read(f)) + '.\n\n' : '### Set up indirectly\n\nThese are filled in by code that runs at start up (for example `BS.setData`), so they have no single line of their own.\n\n';
    md += '| Name | What it is | Source |\n|---|---|---|\n';
    for (const r of rows) md += '| ' + (r.k.fn ? '`BS.' + r.name + '(' + esc(r.k.params) + ')`' : '`BS.' + r.name + '`') + ' | ' + esc((r.desc || (r.k.fn ? '' : r.k.note)) + (r.desc && !r.k.fn ? ' (' + r.k.note + ')' : '')) + ' | ' + r.loc + ' |\n';
    md += '\n';
  }
  return { md, nFn, nVal, names };
}

/* ---------- the interface, the graphics module and the hardware probe, from the source text ---------- */
const UI_FILES = [
  ['src/ui/ui_core.js', { UI: 'UI' }], ['src/ui/ui_slots.js', { UI: 'UI' }], ['src/ui/ui_play.js', { UI: 'UI', A: 'UI.aim' }], ['src/ui/ui_lights.js', { UI: 'UI', F: 'UI.flash', L: 'UI.lights' }],
  ['src/ui/ui_spectra.js', { UI: 'UI' }], ['src/ui/ui_render.js', { UI: 'UI', R: 'UI.render' }], ['src/ui/ui_hw.js', { UI: 'UI', HW: 'UI.hw' }], ['src/ui/ui_help.js', { UI: 'UI' }],
  ['src/ui/ui_about.js', { UI: 'UI' }], ['src/ui/ui_boot.js', { UI: 'UI' }]
];
const GL_FILES = [['src/gl/gl_shaders.js', { G: 'BSGL' }], ['src/gl/gl_view.js', { G: 'BSGL' }], ['src/gl/hw_probe.js', { H: 'BSHW' }]];
function textSection(title, intro, files) {
  let md = '## ' + title + '\n\n' + intro + '\n\n', count = 0, names = [];
  for (const [f, aliases] of files) {
    if (!fs.existsSync(path.join(ROOT, f))) continue;
    const { lines, out } = scanFile(f, aliases);
    if (!out.length) continue;
    md += '### ' + path.basename(f) + '\n\n' + firstLine(lines.join('\n')) + '.\n\n| Name | What it is | Source |\n|---|---|---|\n';
    for (const e of out) {
      const d = describeRhs(e.rhs.trim()), desc = commentFor(e.lines, e.i);
      md += '| ' + (d.fn ? '`' + e.full + '(' + esc(d.params) + ')`' : '`' + e.full + '`') + ' | ' + esc(desc || (d.fn ? '' : d.note)) + ' | ' + link(f, e.line) + ' |\n';
      count++; names.push(e.full);
    }
    md += '\n';
  }
  return { md, count, names };
}

function build() {
  const eng = engineSection();
  const ui = textSection('Interface: `UI`', 'The interface is plain JavaScript in `src/ui` (it needs a browser). One global object, `UI`, holds the shared state and the helpers; `UI.aim` is the state of the Play view, `UI.render` the state of the Beamshot tab, `UI.hw` the hardware check, `UI.lights` and `UI.flash` the Lights tab. Only things declared at the start of a line are listed.', UI_FILES);
  const gl = textSection('Graphics and hardware probe: `BSGL` and `BSHW`', 'The WebGL2 renderer (`BSGL`) and the hardware probe (`BSHW`) are in `src/gl`. `BSGL.View` is the game view; its methods are described in [INTERFACE.md](INTERFACE.md).', GL_FILES);
  const head = '# API reference\n\n' +
    '_This file is generated from the source code by `node tools/gen_api.js`. Do not edit it by hand: write a good one-line comment next to the code and run the script again. `npm test` fails when this file is out of date._\n\n' +
    'Where to find the explanations: [ENGINE.md](ENGINE.md) says what each engine file does and why, [INTERFACE.md](INTERFACE.md) does the same for the screen code, and [PHYSICS.md](PHYSICS.md) gives the formulas. This file is the complete list of names.\n\n' +
    '| Group | Entries |\n|---|---|\n| Engine `BS` | ' + eng.nFn + ' functions, ' + eng.nVal + ' values |\n| Interface `UI` | ' + ui.count + ' |\n| Graphics `BSGL` and hardware probe `BSHW` | ' + gl.count + ' |\n\n';
  return { text: head + eng.md + ui.md + gl.md, engineNames: eng.names, uiNames: ui.names, glNames: gl.names };
}
exports.build = build;

if (require.main === module) {
  const r = build();
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== r.text) { console.error('docs/API.md is out of date. Run: node tools/gen_api.js'); process.exit(1); }
    console.log('docs/API.md is up to date (' + r.engineNames.length + ' engine names, ' + r.uiNames.length + ' interface names, ' + r.glNames.length + ' graphics names).');
  } else {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, r.text);
    console.log('wrote docs/API.md: ' + r.engineNames.length + ' engine names, ' + r.uiNames.length + ' interface names, ' + r.glNames.length + ' graphics names (' + Math.round(r.text.length / 1024) + ' KB).');
  }
}
