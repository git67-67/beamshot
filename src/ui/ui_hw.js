/* BeamShot interface, part 6: the Hardware tab.
   Runs the checks of hw_probe.js, keeps the result for this device, and tells the Play tab how sharp a picture the device can draw.
   The quick part (graphics tests and the speed test) runs by itself the first time the Play view opens on a device. The full check adds the
   screen refresh rate and the processor test, and can be run again from here at any time. */
(function () {
'use strict';
const UI = window.UI, B = window.BSHW, h = UI.h;
const KEY = 'hw', TARGET_MS = 11.5;

const HW = UI.hw = { caps: null, tests: [], points: [], cpu: null, refresh: null, input: {}, when: 0, sig: '', savedRec: null, state: 'idle', step: '', frac: 0, promise: null };
const thou = n => !isFinite(n) ? '–' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pct = s => Math.round(s * 100) + ' %';

/* ---------------- what we know about this device ---------------- */
/* what the browser reports about this device (kept, unless fresh is true) */
HW.getCaps = function (fresh) { if (!HW.caps || fresh) HW.caps = B ? B.caps() : null; return HW.caps; };
/* short name of this device (screen, graphics, processor), so that a saved result is used only on the same device */
HW.sigNow = function () { const c = HW.getCaps(); return c ? B.signature(c) : 'none'; };
function save() { UI.store.set(KEY, { v: 1, sig: HW.sig, when: HW.when, tests: HW.tests, points: HW.points, cpu: HW.cpu, refresh: HW.refresh, input: HW.input, rec: HW.savedRec }); }
(function load() {
  const s = UI.store.get(KEY, null); if (!s || s.v !== 1) return;
  HW.tests = s.tests || []; HW.points = s.points || []; HW.cpu = s.cpu || null; HW.refresh = s.refresh || null; HW.input = s.input || {}; HW.when = s.when || 0; HW.sig = s.sig || ''; HW.savedRec = s.rec || null;
})();
/* what the Play view should start with: the measured choice for this device, or sensible defaults until it has been measured */
HW.rec = function (pr) {
  if (HW.savedRec && HW.sig === HW.sigNow()) return HW.savedRec;
  const sw = !!(pr && pr.software);
  return { scale: sw ? 0.4 : 0.7, minScale: sw ? 0.25 : 0.4, maxPixels: sw ? 5e5 : 1.3e6, shadowSize: sw ? 1024 : 2048, tier: sw ? 'Basic' : 'Medium', basis: 'defaults' };
};
/* true when no saved check result matches this device */
HW.needsTune = function () { return !(HW.savedRec && HW.sig === HW.sigNow()); };

/* ---------------- the checks ---------------- */
function ensurePlay() { const t = UI.tabs.play; if (t && !t.shown) { t.shown = true; if (t.init) t.init(); } return UI.aim; }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function cpuTest() {
  const slot = UI.slots.find(s => s.cfg); if (!slot) return { ok: false, error: 'No flashlight to trace yet.' };
  for (let i = 0; i < 60 && UI.Compute.ffPending() > 0; i++) await wait(500);              /* let the background beam tracing finish first */
  const threads = (HW.getCaps().cpu.threads) || 4, n = Math.max(2, Math.min(8, threads - 1));
  return B.benchCPU({ spawn: UI.Compute.spawn, cfg: () => UI.clone(slot.cfg), workers: n, photons: 30000 });
}
/* o.quick: only the graphics tests and the speed test (what the Play view does by itself). o.onStep(label, fraction) reports progress. */
HW.run = function (o) {
  o = o || {}; if (HW.state === 'running' && HW.promise) return HW.promise;
  HW.state = 'running'; UI.emit('hw');
  const step = (label, f) => { HW.step = label; HW.frac = f; if (o.onStep) o.onStep(label, f); UI.emit('hw'); };
  HW.promise = (async () => {
    try {
      step('Reading what your device reports…', 0.03);
      const caps = HW.getCaps(true); const sig = B.signature(caps); await wait(30);
      if (!o.quick) { step('Measuring the screen refresh rate…', 0.07); HW.refresh = await B.measureRefresh(700); }
      step('Testing the graphics card…', 0.15);
      let nt = 0; HW.tests = await B.tryGL({ onTest: t => step('Testing the graphics card: ' + t.label, 0.15 + 0.012 * ++nt) });
      const A = ensurePlay(); if (A) A.tuneSkip = A.tuneSkip && !!o.quick;           /* only the first-start screen has a Skip button */
      let skipped = false;
      if (A && A.ready && !A.gl.lost) {
        step('Drawing a test frame with the game’s own shaders…', 0.3);
        HW.tests = HW.tests.concat(await A.selfTest());
        step('Timing the picture at several sizes…', 0.42);
        HW.points = await A.benchPoints({ onPoint: (p, i, n) => step('Timing the picture: ' + pct(p.scale) + ' takes ' + p.ms.toFixed(1) + ' ms', 0.42 + 0.38 * (i + 1) / n) });
        skipped = !!A.tuneSkip;
        const rec = B.recommend({ caps, points: HW.points, pixels: A.benchPixels(), targetMs: TARGET_MS });
        A.applyRec(rec);                                                              /* used now; only kept for next time if the test ran to the end */
        if (!skipped) HW.savedRec = rec;
      } else { HW.points = []; HW.savedRec = B.recommend({ caps, points: [] }); }
      HW.when = Date.now();
      if (!skipped) { HW.sig = sig; save(); }
      if (!o.quick) { step('Testing the processor…', 0.84); HW.cpu = await cpuTest(); HW.when = Date.now(); save(); }
      else if (!skipped) HW.scheduleCpu();
      step('Done', 1);
    } catch (e) { console.error(e); HW.error = String(e && e.message || e); step('The check stopped: ' + HW.error, 1); }
    HW.state = 'idle'; HW.promise = null; UI.emit('hw');
  })();
  return HW.promise;
};
/* run the quick check (graphics tests and speed test) and apply what it recommends */
HW.autoTune = function () { const A = UI.aim; return HW.run({ quick: true, onStep: (l, f) => { if (A && A.tuneProgress) A.tuneProgress(l, f); } }); };
/* measure the processor once, when the background beam tracing is idle */
HW.scheduleCpu = function () {
  if (HW.cpu && HW.cpu.ok && HW.sig === HW.sigNow()) return;
  setTimeout(async function tick() {
    if (HW.state === 'running') { setTimeout(tick, 2500); return; }
    try { HW.cpu = await cpuTest(); save(); UI.emit('hw'); } catch (e) { console.error(e); }
  }, 5000);
};

/* ---------------- the tab ---------------- */
const V = {};          /* view elements */
function chipFor(ok) { return ok === true ? h('span', { class: 'chip good' }, 'Works') : ok === 'warn' ? h('span', { class: 'chip warn' }, 'Limited') : ok === 'skip' ? h('span', { class: 'chip' }, 'Skipped') : h('span', { class: 'chip bad' }, 'Fails'); }
function tile(big, label) { return h('div', { class: 'stat' }, h('b', { title: big }, big), h('span', null, label)); }
function reportData() { return { when: HW.when, caps: HW.getCaps(), tests: HW.tests, points: HW.points, rec: HW.savedRec, cpu: HW.cpu, refresh: HW.refresh }; }

function renderTop() {
  const c = HW.getCaps(), g = c && c.gl || {}, rec = HW.savedRec, running = HW.state === 'running', ran = HW.when > 0;
  V.run.disabled = running; V.run.textContent = running ? 'Checking…' : ran ? 'Run the full check again' : 'Run the full check';
  V.prog.hidden = !running; V.progBar.style.width = Math.round(100 * HW.frac) + '%'; V.step.hidden = !running; V.step.textContent = HW.step;
  V.status.textContent = running ? '' : ran ? 'Last checked ' + new Date(HW.when).toLocaleString() : 'Not checked yet. It starts by itself when the Play view opens.';
  V.copy.disabled = V.save.disabled = !ran;
  const at = rec && HW.points.length && rec.ms ? rec.ms.at : null;
  UI.clear(V.tiles).append(
    tile(g.ok ? g.gpuName : 'No WebGL2', g.software ? 'drawing in software, no graphics card' : 'graphics card'),
    tile(rec && rec.basis === 'measured' ? pct(rec.scale) + ' sharp' + (at ? ' · ' + at + ' ms' : '') : '–', rec && rec.basis === 'measured' ? 'picture quality chosen: ' + rec.tier : 'picture quality not measured yet'),
    tile(c ? (c.cpu.threads || '?') + ' threads' + (HW.cpu && HW.cpu.ok ? ' · ' + (HW.cpu.total / 1e6).toFixed(2) + ' M photons/s' : '') : '–', HW.cpu && HW.cpu.ok ? 'processor, measured' + (HW.cpu.local ? ' (no workers)' : '') : 'processor'),
    tile(c ? c.display.screen.join(' × ') + (HW.refresh ? ' · ' + HW.refresh.hz + ' Hz' : '') : '–', 'screen' + (c ? ' at ' + c.display.dpr + '× scaling' : '')));
  const notes = [];
  if (g.ok === false) notes.push('The live 3D view needs WebGL2. ' + (g.reason || 'This browser or window does not offer it.') + ' The Lights, Spectra and Beamshot tabs still work; the Beamshot tab traces on the processor.');
  if (g.software) notes.push('The browser is drawing in software, so there is no graphics card doing the work. Turn on hardware acceleration in the browser settings if the computer has a graphics card. BeamShot runs at a reduced picture size until then.');
  if (rec && rec.slow && !g.software) notes.push('Even the smallest picture is slow on this device. The view stays at its smallest size, and the Beamshot tab is the better way to look at a beam here.');
  if (HW.tests.some(t => t.ok === false && t.id !== 'ctx')) notes.push('Some graphics tests failed (see below). Update the graphics driver or try another browser if the picture looks wrong.');
  UI.clear(V.notes); notes.forEach(t => V.notes.append(h('div', { class: 'warnbox' }, t))); V.notes.hidden = !notes.length;
  UI.clear(V.chosen);
  if (rec) V.chosen.append(h('p', { class: 'small', style: { margin: 0 } }, rec.basis === 'measured'
    ? ['Chosen for this device: ', h('b', null, rec.tier), '. The Play view starts at ' + pct(rec.scale) + ' sharpness' + (rec.maxPixels > 1.3e6 ? ' on a large picture' : '') + ' with a ' + rec.shadowSize + ' pixel shadow map, and changes the sharpness by itself if the frame rate drifts.']
    : 'Defaults are in use until the speed test has run.'));
  if (V.resSel) V.resSel.select.value = UI.aim.res;
}
function renderTests() {
  UI.clear(V.tests);
  if (!HW.tests.length) { V.tests.append(h('tr', null, h('td', { colspan: 4, class: 'muted' }, 'No results yet.'))); return; }
  for (const t of HW.tests) V.tests.append(h('tr', null, h('td', null, chipFor(t.ok)), h('td', null, h('b', null, t.label)), h('td', { class: 'small' }, t.detail), h('td', { class: 'num muted small' }, t.ms === null || t.ms === undefined ? '' : (t.ms < 10 ? t.ms.toFixed(1) : Math.round(t.ms)) + ' ms')));
}
function renderSpeed() {
  UI.clear(V.speed); const rec = HW.savedRec;
  if (!HW.points.length) { V.speed.append(h('tr', null, h('td', { colspan: 4, class: 'muted' }, 'Not measured yet.'))); V.fit.textContent = ''; return; }
  for (const p of HW.points) {
    const chosen = rec && Math.abs(p.scale - rec.scale) < 0.026, w = Math.min(100, 100 * p.ms / (TARGET_MS * 2.5)), cls = p.ms <= TARGET_MS ? 'good' : p.ms <= TARGET_MS * 1.5 ? 'warn' : 'bad';
    V.speed.append(h('tr', { class: chosen ? 'sel' : '' }, h('td', null, pct(p.scale)), h('td', { class: 'num' }, p.ms.toFixed(1) + ' ms'), h('td', { class: 'num' }, Math.round(p.fps) + ' fps'),
      h('td', { class: 'hwbarcell' }, h('span', { class: 'hwbar ' + cls }, h('i', { style: { width: w + '%' } })))));
  }
  V.fit.textContent = rec && rec.fit ? 'Fitted cost: about ' + rec.fit.fixedMs + ' ms per frame whatever the size, plus ' + rec.fit.perPixelMs + ' ms for a full-size picture. The target is ' + TARGET_MS + ' ms (60 frames per second with room to spare).' : '';
}
function renderCpu() {
  const c = HW.getCaps(), u = HW.cpu; UI.clear(V.cpu);
  const row = (k, v) => V.cpu.append(h('tr', null, h('td', { class: 'muted' }, k), h('td', null, v)));
  row('Threads reported', String(c.cpu.threads || 'unknown')); row('Memory reported', c.cpu.memoryGB ? 'about ' + c.cpu.memoryGB + ' GB' : 'not reported by this browser');
  row('Background workers', c.cpu.workers && c.cpu.blobWorkers ? 'available' : 'not available. Tracing runs inside the page and is slower.');
  if (u && u.ok) {
    row('One worker', thou(u.single) + ' photons per second');
    row(u.workers + ' workers together', u.local ? 'not available' : thou(u.total) + ' photons per second (' + Math.round(100 * u.efficiency) + ' % of perfect scaling)');
  } else row('Speed test', u && u.error ? 'failed: ' + u.error : HW.state === 'running' ? 'running…' : 'runs automatically a few seconds after the first start, or with the full check');
}
function padText() {
  let pads = []; try { pads = B.pads(); } catch (e) { /* blocked */ }
  if (!pads.length) return 'No controller found. Connect one and press a button on it.';
  let p = null; try { p = navigator.getGamepads()[pads[0].index]; } catch (e) { /* ignore */ }
  const ax = p ? Array.from(p.axes).slice(0, 4).map(v => v.toFixed(2)).join(', ') : '', on = p ? Array.from(p.buttons).map((b, i) => b.pressed ? i : -1).filter(i => i >= 0).join(' ') : '';
  return pads[0].id + ' · ' + pads[0].buttons + ' buttons, ' + pads[0].axes + ' sticks/axes' + (pads[0].standard ? '' : ' (non-standard layout)') + '\nSticks: ' + ax + '    Buttons pressed: ' + (on || 'none');
}
function renderInput() {
  const c = HW.getCaps(), i = c.input, d = c.display, I = HW.input || {}; UI.clear(V.input);
  const row = (k, v) => V.input.append(h('tr', null, h('td', { class: 'muted' }, k), h('td', null, v)));
  const res = r => r ? (r.ok ? [h('span', { class: 'chip good' }, 'Works'), ' tested ' + new Date(r.at).toLocaleTimeString()] : [h('span', { class: 'chip warn' }, 'Not here'), ' ' + (r.why || '')]) : 'Not tested yet. Needs a click: use the button below.';
  row('Screen', d.screen.join(' × ') + ' pixels, window ' + d.inner.join(' × ') + ', scaling ' + d.dpr + '×');
  row('Refresh rate', HW.refresh ? HW.refresh.hz + ' Hz (measured ' + HW.refresh.measured + ' Hz)' : 'measured by the full check');
  row('Colour', d.gamut + (d.hdr ? ', HDR capable' : '') + (d.reduceMotion ? ', reduced motion requested' : ''));
  row('Pointer', (i.finePointer ? 'mouse or trackpad' : i.coarsePointer ? 'touch' : 'unknown') + (i.touchPoints ? ', ' + i.touchPoints + ' touch points' : '') + (i.hover ? ', hover works' : ''));
  row('Mouse look (pointer lock)', i.pointerLockApi ? res(I.lock) : 'This browser does not offer it.');
  row('Full screen', i.fullscreenApi && i.fullscreenAllowed ? res(I.fs) : i.fullscreenApi ? 'Switched off for this window.' : 'This browser does not offer it.');
  row('Controllers', i.gamepadApi ? h('span', { class: 'mono small', style: { whiteSpace: 'pre-wrap' } }, padText()) : 'This browser does not offer the controller API.');
  V.padCell = V.input.lastChild.lastChild.firstChild;
}
function renderDetails() {
  const g = (HW.getCaps() || {}).gl || {}; UI.clear(V.details);
  if (!g.ok) { V.details.append(h('p', { class: 'muted' }, g.reason || 'No WebGL2.')); return; }
  const row = (k, v) => h('tr', null, h('td', { class: 'muted' }, k), h('td', { class: 'mono small' }, v));
  const L = g.limits || {};
  V.details.append(h('table', { class: 'lib kv' }, h('tbody', null,
    row('Renderer', g.gpu || g.renderer), row('Vendor', g.gpuVendor || g.vendor), row('Version', g.version), row('Shading language', g.glsl),
    row('Largest texture', L.maxTexture), row('Largest viewport', (L.maxViewport || []).join(' × ')), row('Colour attachments', L.colorAttachments), row('Texture units', L.textureUnits),
    row('Fragment uniforms', L.fragmentUniforms), row('Float colour buffer', g.f32 ? '32 bit' : g.f16 ? '16 bit only' : 'none'),
    row('Extensions (' + (g.extensions || []).length + ')', (g.extensions || []).join(', ')))));
}
function renderAll() {
  if (!V.root) return; renderTop(); renderTests(); renderSpeed(); renderCpu(); renderInput(); renderDetails();
}
let pending = 0;
function schedule() { if (UI.current !== 'hardware') { V.stale = true; return; } if (pending) return; pending = requestAnimationFrame(() => { pending = 0; renderAll(); }); }

function init() {
  const panel = UI.tabs.hardware.panel, c = HW.getCaps();
  V.run = h('button', { class: 'btn primary', type: 'button', onclick: () => HW.run({}) }, 'Run the full check');
  V.status = h('div', { class: 'small muted' }, '');
  V.copy = h('button', { class: 'btn sm', type: 'button', onclick: copyReport }, 'Copy report');
  V.save = h('button', { class: 'btn sm', type: 'button', onclick: () => UI.saveText('BeamShot hardware report.txt', B.report(reportData())) }, 'Save report');
  V.progBar = h('i'); V.prog = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Hardware check progress' }, V.progBar); V.prog.hidden = true;
  V.step = h('div', { class: 'small muted' }, ''); V.step.hidden = true;
  V.tiles = h('div', { class: 'stats hwtiles' }); V.notes = h('div', { class: 'stack', style: { gap: '6px' } }); V.chosen = h('div');
  V.resSel = UI.sel('Picture detail', UI.aim, 'res', [['auto', 'Automatic (chosen for this device)'], ['fast', 'Fast'], ['sharp', 'Sharp']], { wide: true, onChange: () => UI.aim.applyRes() });
  V.reportBox = h('textarea', { class: 'reportbox', readonly: true, rows: 8, 'aria-label': 'Hardware report' }); V.reportBox.hidden = true;
  const top = UI.panel('Hardware check', h('div', { class: 'stack' },
    h('p', { style: { margin: 0 } }, 'BeamShot tests your graphics card, processor, screen and controls by using them, then sets the picture quality for this device. It all happens in the page. Nothing is installed and nothing leaves your computer.'),
    h('div', { class: 'row' }, V.run, h('span', { class: 'grow' }), V.copy, V.save), V.status, V.prog, V.step, V.reportBox, V.tiles, V.notes, V.chosen, V.resSel));
  V.tests = h('tbody'); V.speed = h('tbody'); V.fit = h('p', { class: 'small muted', style: { margin: 0 } }); V.cpu = h('tbody'); V.input = h('tbody'); V.details = h('div');
  const tests = UI.panel('Graphics tests', h('div', { class: 'tbl-wrap' }, h('table', { class: 'lib tests' }, V.tests)));
  const speed = UI.panel('Speed test', h('div', { class: 'stack' }, h('p', { class: 'small muted', style: { margin: 0 } }, 'The real game scene is drawn at several picture sizes and each is timed. The sharpest size that keeps the frame time under the target is chosen.'),
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'lib' }, h('thead', null, h('tr', null, ['Sharpness', 'Time per frame', 'Speed', ''].map((t, k) => h('th', { class: k === 1 || k === 2 ? 'num' : '' }, t)))), V.speed)), V.fit));
  const cpu = UI.panel('Processor', h('div', { class: 'tbl-wrap' }, h('table', { class: 'lib kv' }, V.cpu)));
  V.testLock = h('button', { class: 'btn sm', type: 'button', onclick: () => B.testPointerLock().then(r => { HW.input.lock = Object.assign({ at: Date.now() }, r); if (UI.aim) UI.aim.lockOk = r.ok; save(); renderAll(); }) }, 'Test mouse look');
  V.testFs = h('button', { class: 'btn sm', type: 'button', onclick: () => B.testFullscreen().then(r => { HW.input.fs = Object.assign({ at: Date.now() }, r); save(); renderAll(); }) }, 'Test full screen');
  const input = UI.panel('Screen and controls', h('div', { class: 'stack' }, h('div', { class: 'tbl-wrap' }, h('table', { class: 'lib kv' }, V.input)),
    h('div', { class: 'row' }, V.testLock, V.testFs, h('span', { class: 'small muted' }, 'These two need a click, because browsers only allow them after you ask.')),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Controllers work in the Play view: left stick walks, right stick looks, A switches the light, LB and RB change lights, the triggers change the output level, Y changes the view and Start takes a beamshot.')));
  const details = UI.panel('Everything the browser reports', V.details, { collapsible: true, open: false, hint: 'limits and extensions' });
  panel.append(h('div', { class: 'stack' }, top, tests, speed, cpu, input, details));
  V.root = panel;
  UI.on('hw', schedule); UI.on('res', () => { if (V.resSel) V.resSel.select.value = UI.aim.res; });
  renderAll();
}
function copyReport() {
  const text = B.report(reportData());
  const fallback = () => { V.reportBox.value = text; V.reportBox.hidden = false; V.reportBox.focus(); V.reportBox.select(); UI.toast('Select and copy the report'); };
  try { navigator.clipboard.writeText(text).then(() => UI.toast('Report copied'), fallback); } catch (e) { fallback(); }
}
let padTimer = 0;
function show() { if (V.stale) { V.stale = false; renderAll(); } else renderAll(); clearInterval(padTimer); padTimer = setInterval(() => { if (V.padCell && V.padCell.nodeType === 1) { const t = padText(); if (V.padCell._t !== t) { V.padCell._t = t; V.padCell.textContent = t; } } }, 150); }
function hide() { clearInterval(padTimer); padTimer = 0; }
UI.addTab('hardware', 'Hardware', { init, show, hide });
})();
