/* BeamShot interface, part 1: helpers, state, workers, saving files, tabs. */
(function () {
'use strict';
const UI = window.UI = {};
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
UI.$ = $; UI.$$ = $$;

/* ---------------- small DOM builder ---------------- */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return el;
}
UI.h = h;
/* remove all child nodes of an element and return it */
UI.clear = el => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

/* ---------------- formatting ---------------- */
/* number with d decimals; very large or very small values in exponent form; a dash when it is not finite */
UI.fmt = function (v, d) {
  if (d === undefined) d = 1;
  if (!isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 0.01)) return v.toExponential(Math.max(0, Math.min(d, 2)));
  return v.toFixed(d);
};
/* number with a k or M prefix and a unit, for example 12.3 klm */
UI.si = function (v, unit, d) {
  if (!isFinite(v)) return '–';
  d = d === undefined ? 1 : d; const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(d) + ' M' + unit; if (a >= 1e4) return (v / 1e3).toFixed(d) + ' k' + unit;
  if (a >= 100) return v.toFixed(0) + ' ' + unit; if (a >= 10) return v.toFixed(Math.min(d, 1)) + ' ' + unit; return v.toFixed(Math.max(d, 1)) + ' ' + unit;
};
/* a luminance or illuminance with a sensible number of decimals */
UI.lum = v => !isFinite(v) ? '–' : v === 0 ? '0' : (v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v >= 0.01 ? v.toFixed(3) : v.toExponential(1));
/* radians to degrees */
UI.deg = r => (r / Math.PI * 180);
/* limit v to the range a to b */
UI.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* seconds as readable time, for example 2 min 5 s */
UI.dur = function (s) { if (!isFinite(s)) return '–'; s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m > 0 ? m + ' min ' + (r < 10 ? '0' : '') + r + ' s' : r + ' s'; };

/* ---------------- storage (per viewer conveniences only) ---------------- */
UI.store = {
  get(k, d) { try { const v = localStorage.getItem('beamshot.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('beamshot.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};

/* ---------------- tiny event bus ---------------- */
const handlers = {};
/* subscribe function f to the named event */
UI.on = (n, f) => { (handlers[n] = handlers[n] || []).push(f); };
/* send the named event with argument a to every subscriber */
UI.emit = (n, a) => { for (const f of handlers[n] || []) { try { f(a); } catch (e) { console.error(n, e); } } };

/* ---------------- toast ---------------- */
let toastTimer = 0;
/* show a short message at the bottom of the screen for ms milliseconds (default 3200) */
UI.toast = function (msg, ms) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms || 3200);
};

/* ---------------- theme colours for canvases ---------------- */
/* the colours of the current theme (read from the CSS variables), for drawing on canvases */
UI.theme = function () {
  const cs = getComputedStyle(document.documentElement), g = n => cs.getPropertyValue(n).trim();
  return { fg: g('--fg'), muted: g('--muted'), line: g('--line'), accent: g('--accent'), bg: g('--plot-bg'), grid: g('--plot-grid'), ink: g('--plot-ink'), panel: g('--panel'), good: g('--good'), warn: g('--warn'), bad: g('--bad') };
};
/* screen colour of a single wavelength in nm */
UI.specRGB = function (nm) {
  const BS = window.BS, x = BS.sampleSpec(BS.xbar, nm), y = BS.sampleSpec(BS.ybar, nm), z = BS.sampleSpec(BS.zbar, nm);
  let rgb = BS.xyz2rgb(x, y, z).map(v => Math.max(0, v)); const m = Math.max(rgb[0], rgb[1], rgb[2], 1e-6);
  const edge = Math.min(1, Math.max(0.12, (nm - 380) / 50), Math.max(0.12, (790 - nm) / 70));
  rgb = rgb.map(v => Math.round(255 * BS.srgbEncode(v / m * edge)));
  return rgb;
};
/* canvas sized to its CSS box at the device pixel ratio; returns the 2D context in CSS pixel units */
UI.fit = function (canvas, aspect) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(160, canvas.clientWidth || canvas.parentNode.clientWidth || 400), hgt = Math.round(aspect ? w / aspect : (canvas.clientHeight || 200));
  if (aspect) canvas.style.height = hgt + 'px';
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hgt * dpr); }
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return { ctx, w, h: hgt };
};

/* ---------------- deep copy that keeps typed arrays ---------------- */
/* deep copy of an object or array; typed arrays are copied too */
UI.clone = function clone(o) {
  if (o && ArrayBuffer.isView(o)) return o.slice();
  if (Array.isArray(o)) return o.map(clone);
  if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = clone(o[k]); return r; }
  return o;
};
UI.plain = function (o) {            /* JSON friendly copy (typed arrays become arrays) */
  return JSON.parse(JSON.stringify(o, (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v));
};

/* ---------------- saving files ---------------- */
UI.dl = null;
/* ask the Claude artifact viewer for its downloads capability (does nothing anywhere else) */
UI.initDownloads = function () {
  try { if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { UI.dl = d || null; }, () => {}); } catch (e) { /* absent */ }
};
/* save a Blob as a file: through the viewer downloads capability when embedded, otherwise through a download link */
UI.saveFile = function (filename, blob) {
  if (UI.dl) {
    return UI.dl.save({ filename, data: blob }).then(() => { UI.toast('Saved ' + filename); return true; }, e => {
      if (e && e.code === 'declined') UI.toast('Save cancelled'); else UI.toast('Could not save ' + filename + (e && e.message ? ': ' + e.message : ''));
      return false;
    });
  }
  try {
    const url = URL.createObjectURL(blob), a = h('a', { href: url, download: filename }); document.body.append(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 3000); UI.toast('Saved ' + filename); return Promise.resolve(true);
  } catch (e) { UI.toast('Saving is not available here'); return Promise.resolve(false); }
};
/* save text as a file */
UI.saveText = (name, text, type) => UI.saveFile(name, new Blob([text], { type: type || 'text/plain' }));
/* minimal ZIP writer (stored, no compression) for files whose extension the viewer cannot save directly (.hdr, .f32) */
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(d) { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = crcT[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/* minimal ZIP writer (stored, no compression): files is a list of {name, data}; returns a Blob */
UI.zip = function (files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data.buffer || f.data), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, tm, true); lh.setUint16(12, dt, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer, name, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, tm, true); ch.setUint16(14, dt, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    central.push(ch.buffer, name); off += 30 + name.length + data.length;
  }
  let csz = 0; for (const c of central) csz += c.byteLength;
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csz, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
};
/* a promise of the PNG Blob of a canvas */
UI.canvasBlob = c => new Promise(res => c.toBlob(b => res(b), 'image/png'));
/* a promise of the text of a File chosen by the user */
UI.readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(f); });

/* ---------------- form controls bound to plain objects ---------------- */
function bind(obj, key, onChange, after) { return v => { obj[key] = v; if (after) after(v); if (onChange) onChange(v); else UI.cfgChanged(); }; }
/* number field bound to obj[key]; o = {min, max, step, unit, title, wide, onChange, after}; the element has refresh() */
UI.num = function (label, obj, key, o) {
  o = o || {};
  const inp = h('input', { type: 'number', step: o.step || 'any', min: o.min, max: o.max, title: o.title || '' });
  const set = () => { const v = obj[key]; inp.value = v === undefined || v === null || !isFinite(v) ? '' : +(+v).toPrecision(6); };
  set();
  const commit = bind(obj, key, o.onChange, o.after);
  inp.addEventListener('input', () => { let v = parseFloat(inp.value); if (!isFinite(v)) return; if (o.min !== undefined && v < o.min) v = o.min; if (o.max !== undefined && v > o.max) v = o.max; commit(v); });
  inp.addEventListener('blur', set);
  const el = h('div', { class: 'field' + (o.wide ? ' wide' : ''), title: o.title || '' }, h('label', null, label, o.unit ? h('span', { class: 'u' }, o.unit) : null), inp);
  el.refresh = set; return el;
};
/* drop-down list bound to obj[key]; options are values or [value, label] pairs */
UI.sel = function (label, obj, key, options, o) {
  o = o || {};
  const s = h('select', { title: o.title || '' }, options.map(op => { const [v, l] = Array.isArray(op) ? op : [op, op]; return h('option', { value: v }, l); }));
  s.value = obj[key] === undefined ? '' : obj[key];
  s.addEventListener('change', () => bind(obj, key, o.onChange, o.after)(s.value));
  const el = h('div', { class: 'field' + (o.wide ? ' wide' : ''), title: o.title || '' }, h('label', null, label), s); el.select = s; return el;
};
/* check box bound to obj[key] */
UI.chk = function (label, obj, key, o) {
  o = o || {};
  const c = h('input', { type: 'checkbox', checked: !!obj[key] });
  c.addEventListener('change', () => bind(obj, key, o.onChange, o.after)(c.checked));
  return h('label', { class: 'field chk', title: o.title || '' }, c, h('span', null, label));
};
UI.range = function (label, o) {            /* o: {min,max,step,value,onInput,fmt} */
  const out = h('span', { class: 'mono small' }), r = h('input', { type: 'range', min: o.min, max: o.max, step: o.step || 'any', value: o.value });
  const upd = () => { out.textContent = o.fmt ? o.fmt(+r.value) : r.value; };
  r.addEventListener('input', () => { upd(); o.onInput(+r.value); }); upd();
  const el = h('div', { class: 'field wide' }, h('div', { class: 'row' }, h('label', { class: 'grow muted small' }, label), out), r);
  el.set = v => { r.value = v; upd(); }; el.input = r; return el;
};
/* row of toggle buttons: options are [value, label] pairs; onPick(value) runs on a click */
UI.seg = function (options, value, onPick) {
  const wrap = h('div', { class: 'seg', role: 'group' });
  const btns = options.map(([v, l]) => { const b = h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => { btns.forEach(x => x.setAttribute('aria-pressed', String(x === b))); onPick(v); } }, l); b.dataset.v = v; return b; });
  wrap.append(...btns); wrap.set = v => btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v)))); return wrap;
};
/* a titled panel; o.collapsible makes it a details box (o.open, o.hint); o.actions adds header content */
UI.panel = function (title, body, o) {
  o = o || {};
  if (o.collapsible) {
    const d = h('details', { class: 'panel', open: o.open !== false }, h('summary', null, title, o.hint ? h('span', { class: 'hint' }, o.hint) : null), h('div', { class: 'body' }, body));
    return d;
  }
  return h('section', { class: 'panel' }, h('header', null, h('h2', null, title), o.actions || null), h('div', { class: 'body' }, body));
};

/* ---------------- workers ---------------- */
UI.Compute = (function () {
  let blobUrl = null, noWorkers = false;
  function sources() {
    const t = id => { const e = document.getElementById(id); return e ? e.textContent : ''; };
    return t('bs-engine') + '\n;\n' + t('bs-data') + '\n;\n' + t('bs-worker');
  }
  function localHandle() {
    const hh = { local: true, onmessage: null };
    const handler = window.BS.makeWorkerHandler(m => { setTimeout(() => { if (hh.onmessage) hh.onmessage(m); }, 0); });
    hh.postMessage = m => { setTimeout(() => handler(m), 0); };
    hh.terminate = () => handler({ cmd: 'cancel' });
    return hh;
  }
  function spawn() {
    if (noWorkers || typeof Worker === 'undefined') return Promise.resolve(localHandle());
    return new Promise(resolve => {
      let w;
      try { if (!blobUrl) blobUrl = URL.createObjectURL(new Blob([sources()], { type: 'text/javascript' })); w = new Worker(blobUrl); }
      catch (e) { noWorkers = true; resolve(localHandle()); return; }
      const hh = { local: false, onmessage: null, postMessage: (m, t) => w.postMessage(m, t || []), terminate: () => w.terminate() };
      const fail = () => { clearTimeout(timer); try { w.terminate(); } catch (e) { /* already gone */ } noWorkers = true; resolve(localHandle()); };
      const timer = setTimeout(fail, 5000);
      w.onerror = fail;
      w.onmessage = e => { if (e.data && e.data.type === 'ready') { clearTimeout(timer); w.onerror = ev => { console.error('worker', ev.message); }; w.onmessage = ev => { if (hh.onmessage) hh.onmessage(ev.data); }; resolve(hh); } };
    });
  }
  /* far-field jobs: a small pool of workers shared by all flashlight slots. A job has a key (its slot); a newer job with the same key
     replaces the older one, and queued jobs run highest priority first, so the flashlight in your hand is always traced first. */
  const pool = { ws: [], spawning: 0, queue: [], seq: 0, max: 0 };
  const poolMax = () => pool.max || (pool.max = noWorkers ? 1 : Math.max(1, Math.min(3, ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) - 1)));
  function ffStart(w, job) {
    w.job = job; job.state = 'running';
    w.h.onmessage = m => {
      const j = w.job; if (!j || m.id !== j.id) return;
      if (m.type === 'ff') { if (m.final) w.job = null; try { j.cb(m.ff, m.stage, m.final); } catch (e) { console.error('far field callback', e); } if (m.final) ffPump(); }
      else if (m.type === 'error') { w.job = null; console.error('far field', m.message); if (j.onError) j.onError(m.message); else UI.toast('Far-field error: ' + m.message); ffPump(); }
    };
    w.h.postMessage({ cmd: 'ff', id: job.id, cfg: UI.clone(job.cfg), steps: job.steps, seed: 7 });
  }
  function ffPump() {
    pool.queue.sort((a, b) => b.prio - a.prio || a.seq - b.seq);
    while (pool.queue.length) {
      const w = pool.ws.find(x => !x.job);
      if (w) { ffStart(w, pool.queue.shift()); continue; }
      if (pool.ws.length + pool.spawning < poolMax()) {
        pool.spawning++;
        spawn().then(hh => { pool.spawning--; if (hh.local) pool.max = 1; pool.ws.push({ h: hh, job: null }); ffPump(); });
      }
      return;
    }
  }
  const api = {
    get usingWorkers() { return !noWorkers; },
    /* a fresh worker handle {postMessage, onmessage, terminate, local}; the hardware check uses it for its speed test */
    spawn,
    /* how many far-field workers the pool may use */
    poolSize() { return poolMax(); },
    /* far field of a flashlight in stages; cb(ff, stage, final). Returns the job id. */
    ffJob(key, cfg, steps, cb, prio, onError) {
      api.ffCancel(key);
      const job = { key, id: ++pool.seq, seq: pool.seq, cfg, steps, cb, prio: prio || 0, onError, state: 'queued' };
      pool.queue.push(job); ffPump(); return job.id;
    },
    ffCancel(key) {
      pool.queue = pool.queue.filter(j => j.key !== key);
      for (const w of pool.ws) if (w.job && w.job.key === key) { try { w.h.postMessage({ cmd: 'cancel' }); } catch (e) { /* worker gone */ } w.job = null; }
    },
    ffPriority(key, prio) { for (const j of pool.queue) if (j.key === key) j.prio = prio; },
    ffPending() { return pool.queue.length + pool.ws.filter(w => w.job).length; },
    /* multi-worker progressive render. Returns a controller. */
    async render(job, n, limit, onSnap, onInfo, o) {
      o = o || {};
      const hs = []; for (let i = 0; i < n; i++) hs.push(await spawn());
      const snaps = new Array(n).fill(null), id = Date.now() % 1e9;
      const ctl = { id, n, hs, snaps, warnings: [], limit };
      hs.forEach((hh, i) => {
        hh.onmessage = m => {
          if (m.id !== id) return;
          if (m.type === 'snap') { m.at = performance.now(); snaps[i] = m; onSnap(ctl); }
          else if (m.type === 'started') { if (i === 0 && onInfo) onInfo(m); }
          else if (m.type === 'error') { UI.toast('Render error: ' + m.message); if (onInfo) onInfo(m); }
        };
        const j = UI.clone(job); j.seed = (job.seed || 1) * 7919 + i * 104729 + 13;
        hh.postMessage({ cmd: 'render', id, job: j, limit: limit / n, snapMs: o.snapMs || 1500 });
      });
      ctl.stop = () => hs.forEach(hh => hh.postMessage({ cmd: 'stop', id }));
      ctl.go = lim => { ctl.limit = lim; hs.forEach(hh => hh.postMessage({ cmd: 'go', id, limit: lim / n })); };
      ctl.terminate = () => hs.forEach(hh => { try { hh.postMessage({ cmd: 'cancel' }); hh.terminate(); } catch (e) { /* done */ } });
      /* merged accumulation of the latest snapshots; pass an old result's array as buf to reuse its memory.
         minAt is the time the slowest worker last reported (0 while one has not reported at all) */
      ctl.totals = function (buf) {
        let emitted = 0, exited = 0, hits = 0, connected = 0, elapsed = 0, running = false, accum = null, minAt = Infinity;
        for (const s of snaps) {
          if (!s) { minAt = 0; continue; }
          emitted += s.emitted; exited += s.exited; hits += s.hits; connected += s.connected; elapsed = Math.max(elapsed, s.elapsed); running = running || s.running; minAt = Math.min(minAt, s.at || 0);
          if (!accum) { if (buf && buf.length === s.accum.length) { accum = buf; accum.fill(0); } else accum = new Float32Array(s.accum.length); }
          const a = s.accum; for (let i = 0; i < a.length; i++) accum[i] += a[i];
        }
        return { accum, emitted, exited, hits, connected, elapsed, running, minAt: isFinite(minAt) ? minAt : 0 };
      };
      return ctl;
    }
  };
  return api;
})();

/* ---------------- tabs ---------------- */
UI.tabs = {};
/* show a tab: builds it on first use (its init), calls show and hide, and puts the name in the address */
UI.showTab = function (name) {
  if (!UI.tabs[name]) name = 'play';
  for (const k in UI.tabs) {
    const on = k === name, t = UI.tabs[k];
    t.panel.hidden = !on; t.button.setAttribute('aria-selected', String(on));
    if (on && !t.shown) { t.shown = true; if (t.init) t.init(); }
    if (on && t.show) t.show(); if (!on && t.hide && UI.current === k) t.hide();
  }
  UI.current = name;
  try { if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name); } catch (e) { /* sandboxed frames may refuse */ }
};
/* register a tab: creates its panel and button; o = {init, show, hide}; returns the panel element */
UI.addTab = function (name, label, o) {
  const panel = h('section', { id: 'tab-' + name, class: 'tab', role: 'tabpanel', hidden: true });
  const button = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', onclick: () => UI.showTab(name) }, label);
  $('#tabs').append(button); $('#panels').append(panel);
  UI.tabs[name] = Object.assign({ panel, button, shown: false }, o || {}); return panel;
};

/* ---------------- shared state ---------------- */
UI.S = { scene: 'field', ambient: 'moon', ambientLux: null, slotSpectra: {}, lensTouched: false, dirty: {} };
UI.user = UI.store.get('user', { leds: {}, reflectors: {}, gaskets: {}, spectra: {} });
/* store the user parts (UI.user: LEDs, reflectors, gaskets, spectra) in this browser */
UI.saveUser = () => UI.store.set('user', UI.user);

/* the flashlight fields of UI.S (cfg, fl, ff, lumens, ...) are redirected to the active flashlight slot by ui_slots.js */
UI.sigOf = function (cfg) { return JSON.stringify(cfg, (k, v) => k === 'drive' ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v); };
let cfgTimer = 0;
/* tell the interface that the configuration of the active light changed; it is rebuilt and traced again after a short pause (140 ms) */
UI.cfgChanged = function () { clearTimeout(cfgTimer); cfgTimer = setTimeout(UI.applyCfg, 140); UI.emit('dirty'); };

/* library selection keeps the other components and their edits */
const BSx = () => window.BS;
UI.lib = {
  ledNames: () => Object.keys(BSx().D.hw.emitters), reflNames: () => Object.keys(BSx().D.hw.reflectors), gasketNames: () => Object.keys(BSx().D.hw.gaskets).filter(n => n !== 'None'),
  led(name) {
    const S = UI.S, BS = BSx();
    if (UI.user.leds[name]) { S.cfg.led = UI.clone(UI.user.leds[name]); BS.reviveCfg({ led: S.cfg.led }); S.cfg.drive.current_a = S.cfg.led.max_current_amps || S.cfg.drive.current_a; }
    else { const c = BS.cfgFromLibrary(BS.D.hw, name, S.reflName && BS.D.hw.reflectors[S.reflName] ? S.reflName : UI.lib.reflNames()[0], null); S.cfg.led = c.led; S.cfg.drive.current_a = c.drive.current_a; }
    S.ledName = name; S.dirty.led = false;
  },
  reflector(name) {
    const S = UI.S, BS = BSx();
    if (UI.user.reflectors[name]) { S.cfg.reflector = UI.clone(UI.user.reflectors[name]); BS.reviveCfg({ reflector: S.cfg.reflector }); }
    else {
      const ln = S.ledName && BS.D.hw.emitters[S.ledName] ? S.ledName : UI.lib.ledNames()[0];
      const c = BS.cfgFromLibrary(BS.D.hw, ln, name, null); S.cfg.reflector = c.reflector; if (!S.lensTouched) S.cfg.lens = c.lens;
    }
    S.reflName = name; S.dirty.reflector = false;
  },
  gasket(name) {
    const S = UI.S, BS = BSx();
    if (!name || name === 'None') S.cfg.gasket = null;
    else if (UI.user.gaskets[name]) S.cfg.gasket = UI.clone(UI.user.gaskets[name]);
    else S.cfg.gasket = Object.assign({ name }, BS.D.hw.gaskets[name]);
    S.gasketName = name || 'None'; S.dirty.gasket = false;
  },
  initial(led, refl) {
    const S = UI.S, BS = BSx(); S.cfg = BS.cfgFromLibrary(BS.D.hw, led, refl, null); S.ledName = led; S.reflName = refl; S.gasketName = 'None'; S.lensTouched = false; S.dirty = {};
  }
};
})();
