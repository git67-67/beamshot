/* BeamShot interface, part 5: the Beamshot tab.
   Traces the view you were playing in photon by photon in background workers (light tracing, with a camera connection at every scattering
   event) and develops the growing spectral image through the eye or a camera. The traced image stores spectral radiance per unit of emitted
   flux, so LED current, output level, ambient light, exposure and adaptation can be changed afterwards without tracing again. */
(function () {
'use strict';
const UI = window.UI, BS = window.BS, h = UI.h, clamp = UI.clamp, CH = BS.CH, NB = BS.NB, BW = BS.BW, DEG = Math.PI / 180;

/* ---------------- choices ---------------- */
const LEVELS = UI.LEVELS.map(l => [String(l[1]), l[0]]);          /* the same five output steps as the Play view (100, 40, 10, 2 and 0.3 %) */
const SHAPES = [['1.7778', '16:9 (as in the game)'], ['1.6', '16:10'], ['1.5', '3:2 (camera)'], ['1.3333', '4:3'], ['1', 'Square']];
const WIDTHS = [['320', '320 px wide'], ['480', '480 px wide'], ['640', '640 px wide'], ['800', '800 px wide']];
const TARGETS = [['2000000', '2 M photons (draft)'], ['20000000', '20 M photons (good)'], ['200000000', '200 M photons (fine)'], ['2000000000', '2 G photons (very fine)'], ['0', 'Until I stop it']];
const HAZES = UI.HAZES;          /* the same table as the Play view */
const VIEWS = [['eye', 'Eye'], ['camera', 'Camera'], ['meter', 'Light meter']];
const PX_BYTES = 41 * 4;          /* one 41-band float image costs this much per pixel; a render holds one per worker, the latest snapshot of each, and the merged sum */
const MEM_BUDGET = (window.matchMedia && matchMedia('(pointer: coarse)').matches) ? 350e6 : 700e6;      /* phones and tablets get a smaller budget */

/* ---------------- state ---------------- */
const saved = UI.store.get('renderprefs', {}) || {};
const oneOf = (v, list, d) => list.some(o => String(o[0]) === String(v)) ? +v : d;
const hc = Math.max(1, +navigator.hardwareConcurrency || 4);
const defWorkers = Math.max(2, Math.min(8, hc >= 4 ? hc - 1 : hc));
const R = UI.render = {
  set: {
    width: oneOf(saved.width, WIDTHS, 480), shape: oneOf(saved.shape, SHAPES, 1.7778), target: oneOf(saved.target, TARGETS, 20000000),
    workers: clamp(Math.round(+saved.workers) || defWorkers, 2, 16), depth: clamp(Math.round(+saved.depth) || 4, 1, 12),
    haze: HAZES.some(x => x[0] === saved.haze) ? saved.haze : 'none', seed: 1,
    view: VIEWS.some(v => v[0] === saved.view) ? saved.view : 'eye',
    eyeStart: ['dark', 'bright', 'aim', 'lum'].includes(saved.eyeStart) ? saved.eyeStart : 'dark', eyeLum: +saved.eyeLum > 0 ? +saved.eyeLum : 1, eyeTime: +saved.eyeTime >= 0 && saved.eyeTime !== null ? +saved.eyeTime : 10,
    glare: saved.glare !== false, noise: saved.noise !== false, ev: +saved.ev || 0
  },
  F: { cx: 0, cy: 1.6, cz: 0, cyaw: 0, cpitch: 0, vfov: 46, lx: 0.2, ly: 1.2, lz: 0.3, lyaw: 0, lpitch: 0 },      /* editable view, angles in degrees */
  sceneKey: 'field', on: true, level: 1, ambKey: 'moon', ambLux: null, eyeAim: null, view0: null,
  havePose: false, autoStart: false, built: false, aimShot: null,
  state: 'idle', token: 0, run: null, ctl: null, live: null, stale: false, cmdAt: 0,
  ch: null, stats: null, tot: null, eye: null, amb: null, accBuf: null, rgba: null, zero: null, probe: null, noise: null,
  lastCompose: 0, interval: 1500, composeMs: 0, mapMs: 0, lastNoise: 0, finalDev: false, needDev: 0, sensKey: null, err: ''
};
const savePrefs = () => UI.store.set('renderprefs', { width: R.set.width, shape: R.set.shape, target: R.set.target, workers: R.set.workers, depth: R.set.depth, haze: R.set.haze,
  view: R.set.view, eyeStart: R.set.eyeStart, eyeLum: R.set.eyeLum, eyeTime: R.set.eyeTime, glare: R.set.glare, noise: R.set.noise, ev: R.set.ev });
const dirOf = (yaw, pitch) => { const cp = Math.cos(pitch * DEG); return [Math.sin(yaw * DEG) * cp, Math.sin(pitch * DEG), Math.cos(yaw * DEG) * cp]; };
const anglesOf = d => { const l = Math.hypot(d[0], d[1], d[2]) || 1; return [Math.atan2(d[0], d[2]) / DEG, Math.asin(clamp(d[1] / l, -1, 1)) / DEG]; };
const sizeNow = () => { const W = R.set.width; return [W, Math.max(40, Math.round(W / R.set.shape))]; };
const fmtN = n => !isFinite(n) ? 'unlimited' : n >= 1e9 ? (n / 1e9).toFixed(2) + ' G' : n >= 1e8 ? (n / 1e6).toFixed(0) + ' M' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n >= 1e3 ? (n / 1e3).toFixed(0) + ' k' : String(Math.round(n));
const fileSafe = s => String(s).replace(/[^A-Za-z0-9 ._-]+/g, '-');
const workersFor = (W, H) => { const cap = Math.max(2, Math.floor((MEM_BUDGET / (W * H * PX_BYTES) - 1) / 2)); return clamp(R.set.workers, 2, cap); };

/* ---------------- taking over the aimed view ---------------- */
/* take over the view you were playing in (scene, camera, light, ambient light); with auto, the trace starts at once */
R.setFromAim = function (pose, auto) {
  if (!pose) return;
  const F = R.F, c = pose.camera, l = pose.light;
  R.sceneKey = pose.scene; R.on = l.on !== false; R.level = clamp(+l.level || 1, 0.0005, 1);
  R.ambKey = pose.ambient || 'none'; R.ambLux = pose.lux === undefined || pose.lux === null ? null : pose.lux;
  const rd = (v, d) => { const k = Math.pow(10, d), r = Math.round(v * k) / k; return r === 0 ? 0 : r; };   /* the fields show millimetres and hundredths of a degree */
  F.cx = rd(c.pos[0], 3); F.cy = rd(c.pos[1], 3); F.cz = rd(c.pos[2], 3); F.cyaw = rd(c.yaw / DEG, 2); F.cpitch = rd(c.pitch / DEG, 2); F.vfov = rd(c.vfov, 1);
  F.lx = rd(l.O[0], 3); F.ly = rd(l.O[1], 3); F.lz = rd(l.O[2], 3); const a = anglesOf(l.fwd); F.lyaw = rd(a[0], 2); F.lpitch = rd(a[1], 2);
  R.eyeAim = pose.eye ? Object.assign({}, pose.eye) : null;
  if (pose.view && VIEWS.some(v => v[0] === pose.view)) R.set.view = pose.view;
  if (pose.haze && HAZES.some(x => x[0] === pose.haze)) R.set.haze = pose.haze;
  R.havePose = true; R.autoStart = !!auto;
  const shot = UI.aim && UI.aim.snapshot ? UI.aim.snapshot() : null;
  if (shot && shot.width > 0) R.aimShot = shot;
  if (R.built) { syncFields(); checkStale(); if (!R.run) drawPlaceholder(); }
};

/* ---------------- what makes a running render out of date ---------------- */
const jsonCfg = (o, skipDrive) => JSON.stringify(o, (k, v) => skipDrive && k === 'drive' ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v);
function sigNow() {
  const set = R.set, S = UI.S;
  return JSON.stringify([R.sceneKey, R.on, R.F, set.width, set.shape, set.depth, set.haze, set.seed]) + jsonCfg(S.cfg, true) + jsonCfg(UI.slotOverrides(R.sceneKey));
}
function checkStale() {
  R.stale = !!R.run && R.run.sig !== sigNow();
  if (R.built) { updateButtons(); updateStatus(); }
}

/* ---------------- run control ---------------- */
function buildJob() {
  const F = R.F, S = UI.S, set = R.set, [W, H] = sizeNow(), hz = HAZES.find(x => x[0] === set.haze);
  return {
    flashlight: UI.clone(S.cfg), scene: { key: R.sceneKey, slots: UI.clone(UI.slotOverrides(R.sceneKey)) },
    camera: { pos: [F.cx, F.cy, F.cz], yaw: F.cyaw * DEG, pitch: F.cpitch * DEG, vfov: F.vfov, W, H },
    light: { O: [F.lx, F.ly, F.lz], fwd: dirOf(F.lyaw, F.lpitch), up: [0, 1, 0] },
    haze: hz && hz[2] ? Object.assign({}, hz[2]) : null, maxDepth: set.depth, seed: set.seed
  };
}
const limitNow = () => R.set.target > 0 ? R.set.target : Infinity;
function stopWorkers() { if (R.ctl) { try { R.ctl.terminate(); } catch (e) { /* already gone */ } R.ctl = null; } }
function buildAmbient() {
  const run = R.run; if (!run) return;
  const t = BS.ambientTables(run.scene, R.ambKey, R.ambLux === null ? undefined : R.ambLux);
  R.amb = { Eb: t.Eb, rho: t.rho, mat: run.pp.mat, vis: run.pp.vis };
}
function fail(msg) {
  stopWorkers(); R.token++; R.state = 'idle'; R.err = msg; R.run = null; R.ch = null; R.tot = null; R.accBuf = null; R.stale = false;
  UI.toast('Render stopped: ' + msg, 6000); updateButtons(); updateStatus(); drawPlaceholder();
}
async function start() {
  const S = UI.S;
  if (R.state === 'starting' || R.state === 'pausing') return;
  if (!S.fl) { UI.toast(S.flError ? 'Fix the flashlight first: ' + S.flError : 'The flashlight is not ready yet.'); return; }
  stopWorkers(); const tok = ++R.token;
  R.err = ''; R.state = 'starting'; R.ch = null; R.tot = null; R.noise = null; R.live = null; R.finalDev = false; R.zero = null; R.accBuf = null;
  const job = buildJob(), W = job.camera.W, H = job.camera.H;
  R.run = { job, W, H, sig: sigNow(), sceneKey: R.sceneKey, ler: S.fl.ler, amps: S.cfg.drive.current_a, ledSig: R.ledSig, scene: null, pp: null, t0: performance.now() };
  R.stale = false; updateButtons(); updateStatus();
  await new Promise(r => setTimeout(r, 30));              /* let the page show "preparing" before the first heavy step */
  if (tok !== R.token) return;
  try {
    R.run.scene = BS.makeScene(job.scene.key, job.scene.slots);
    R.run.pp = BS.primaryPass(R.run.scene, BS.makeCamera(job.camera));
    buildAmbient();
  } catch (e) { console.error(e); fail(e.message); return; }
  setCanvasSize(W, H); R.rgba = new Uint8ClampedArray(W * H * 4); R.badge.hidden = true;
  if (!R.on) {                                            /* light switched off: only the ambient light is rendered, nothing to trace */
    R.state = 'done'; R.live = { emitted: 0, elapsed: 0, running: false }; R.finalDev = true; updateButtons(); updateStatus(); kick(); return;
  }
  const n = workersFor(W, H), snapMs = clamp(1500 + W * H / 64, 1500, 6000);
  R.cmdAt = performance.now();
  let ctl;
  try { ctl = await UI.Compute.render(job, n, limitNow(), c => { if (tok === R.token) { R.ctl = c; onSnapshot(); } }, m => onInfo(tok, m), { snapMs }); }
  catch (e) { console.error(e); if (tok === R.token) fail(e.message); return; }
  if (tok !== R.token) { ctl.terminate(); return; }
  R.ctl = ctl; R.state = 'running'; updateButtons(); updateStatus(); announce('Rendering started');
}
function onInfo(tok, m) {
  if (tok !== R.token) return;
  if (m.type === 'error') { fail(m.message); return; }
  if (m.type === 'started' && m.warnings && m.warnings.length) { R.warn = m.warnings.slice(); if (R.warnBox) { UI.clear(R.warnBox); R.warnBox.append(...R.warn.map(w => h('div', null, w))); R.warnBox.hidden = false; } }
}
function scan(c) {
  let emitted = 0, elapsed = 0, running = false, settled = true;
  for (const s of c.snaps) {
    if (!s) { settled = false; continue; }
    emitted += s.emitted; elapsed = Math.max(elapsed, s.elapsed); if (s.running) running = true; if (!(s.at > R.cmdAt)) settled = false;
  }
  return { emitted, elapsed, running, settled };
}
function onSnapshot() {
  const c = R.ctl; if (!c || !R.run) return;
  const sc = R.live = scan(c);
  if ((R.state === 'running' || R.state === 'pausing') && sc.settled && !sc.running) {
    const was = R.state; R.state = was === 'running' ? 'done' : 'paused'; R.finalDev = true; updateButtons(); announce(was === 'running' ? 'Render finished' : 'Render paused');
  }
  updateStatus(); kick();
}
function pauseOrContinue() {
  const c = R.ctl; if (!c) return;
  if (R.state === 'running') { R.state = 'pausing'; R.cmdAt = performance.now(); c.stop(); }
  else if (R.state === 'paused' || R.state === 'done') {
    const lim = limitNow(); if (R.state === 'done' && !(lim > (R.live ? R.live.emitted : 0))) return;
    R.state = 'running'; R.cmdAt = performance.now(); c.go(lim);
  }
  updateButtons(); updateStatus();
}
function discard() {
  stopWorkers(); R.token++; R.state = 'idle'; R.run = null; R.ch = null; R.tot = null; R.accBuf = null; R.zero = null; R.live = null; R.noise = null; R.stale = false; R.amb = null; R.err = '';
  clearTimeout(timer); timer = 0; pend = 0;
  if (R.warnBox) R.warnBox.hidden = true;
  updateButtons(); updateStatus(); drawPlaceholder(); updateProbe(); updateEyePanel();
}
function onTarget(v) {
  R.set.target = +v; savePrefs();
  const c = R.ctl; if (!c) { updateStatus(); return; }
  if (R.state === 'running') c.go(limitNow());
  else if (R.state === 'done' && limitNow() > (R.live ? R.live.emitted : 0)) { R.state = 'running'; R.cmdAt = performance.now(); c.go(limitNow()); }
  updateButtons(); updateStatus();
}

/* ---------------- developing the picture ---------------- */
let timer = 0, timerAt = 0, pend = 0;
function schedule(level, delay) {
  if (!R.run) return; pend = Math.max(pend, level);
  if (UI.current !== 'render') { R.needDev = Math.max(R.needDev, pend); pend = 0; return; }
  const at = performance.now() + delay;
  if (timer && at >= timerAt) return;
  clearTimeout(timer); timerAt = at; timer = setTimeout(runDev, Math.max(0, delay));
}
function kick() { if (R.run) schedule(2, R.finalDev ? 0 : Math.max(0, R.lastCompose + R.interval - performance.now())); }
const fluxW = () => {
  const run = R.run, S = UI.S;
  const amps = run.ledSig === R.ledSig && S.cfg.drive.current_a > 0 ? S.cfg.drive.current_a : run.amps;
  return BS.ledLumens(run.job.flashlight.led, amps * R.level) / run.ler;
};
function lumensNow() { const run = R.run; if (!run) return 0; return fluxW() * run.ler; }
function compose() {
  const run = R.run, W = run.W, H = run.H, c = R.ctl; let tot;
  if (c) { tot = c.totals(R.accBuf); if (!tot.accum) return false; R.accBuf = tot.accum; }
  else { if (!R.zero) R.zero = new Float32Array(W * H * NB); tot = { accum: R.zero, emitted: 0, exited: 0, hits: 0, connected: 0, elapsed: 0, running: false }; }
  const camKey = UI.S.camera.camKey; R.sensKey = camKey;
  R.ch = BS.composeChannels({ W, H, N: tot.emitted, flux: fluxW(), accum: tot.accum, sens: BS.cameraSens(camKey), ambient: R.amb });
  R.stats = BS.fieldStats(R.ch, W, H); R.tot = tot;
  return true;
}
function eyeStart() {
  const e = BS.makeEye(), k = R.set.eyeStart;
  if (k === 'dark') e.reset('dark'); else if (k === 'bright') e.reset('bright');
  else if (k === 'aim' && R.eyeAim) e.reset('custom', R.eyeAim);
  else if (k === 'lum') {
    const L = Math.max(1e-6, R.set.eyeLum), d = BS.pupilDiameter(Math.max(L, 1e-4)), A = Math.PI * d * d / 4, bl = (I, I0) => { const r = I / I0; return r / (1 + r); };
    e.reset('custom', { Bc: bl(L * A, e.P.I0), Br: bl(L * A, e.P.I0rod), Lc: L, Lr: L });
  } else e.reset('dark');
  return e;
}
function eyeAfter(stats) {
  const e = eyeStart();
  if (R.set.eyeTime > 0 && stats && isFinite(stats.Lp) && isFinite(stats.Ls)) e.update(R.set.eyeTime, 1, stats.Lp, stats.Ls, stats.white);
  return e;
}
function map() {
  const run = R.run, W = run.W, H = run.H, set = R.set, S = UI.S; let rgba;
  R.eye = eyeAfter(R.stats);
  if (set.view === 'eye') {
    R.eye.P.glare = set.glare ? 1 : 0; R.eye.P.noise = set.noise ? 1 : 0;
    rgba = BS.eyeMap(R.ch, W, H, R.eye, { exposure: Math.pow(2, set.ev), out: R.rgba, pixelDeg: R.F.vfov / H, rng: BS.makeRng(12345) });
  } else if (set.view === 'camera') {
    const cam = S.camera;
    if (cam.auto) { const t = UI.meterShutter(cam, R.stats.Lp); if (t !== cam.shutter) { cam.shutter = t; if (R.camCtl) R.camCtl.refresh(); } }
    rgba = BS.cameraMap(R.ch, W, H, UI.camParams(cam), BS.makeRng(4242));
  } else rgba = UI.meterMap({ ch: R.ch, out: R.rgba, W, H });
  setCanvasSize(W, H); R.ctx.putImageData(new ImageData(rgba, W, H), 0, 0);
}
function runDev() {
  timer = 0; const lv = pend; pend = 0; if (!R.run) return;
  try {
    const t0 = performance.now(), fin = R.finalDev; let composed = false;
    if (lv >= 2 || !R.ch) { if (!compose()) return; composed = true; }
    const t1 = performance.now(); map(); const t2 = performance.now();
    if (composed) { R.lastCompose = t2; R.composeMs = t1 - t0; }
    R.mapMs = t2 - t1; R.interval = clamp(4 * (R.composeMs + R.mapMs), 1500, 10000); R.finalDev = false;
    if (composed && R.ctl && (fin || t2 - R.lastNoise > 6000)) { R.noise = noiseNow(); R.lastNoise = t2; }
    R.badge.hidden = true; updateStatus(); updateEyePanel(); updateProbe();
  } catch (e) { console.error(e); UI.toast('Could not develop the picture: ' + e.message); }
}
/* convergence: the workers are independent, so two halves of them give an estimate of the standard error of the whole image */
function noiseNow() {
  const c = R.ctl, run = R.run; if (!c || c.n < 2) return null;
  const n = run.W * run.H, wy = new Float64Array(NB); for (let b = 0; b < NB; b++) wy[b] = BS.ybar[2 * b];
  const YA = new Float32Array(n), YB = new Float32Array(n); let NA = 0, NBn = 0;
  c.snaps.forEach((s, i) => {
    if (!s) return; const Y = (i & 1) ? YB : YA; if (i & 1) NBn += s.emitted; else NA += s.emitted;
    const a = s.accum; for (let p = 0, o = 0; p < n; p++, o += NB) { let v = 0; for (let b = 0; b < NB; b++) v += a[o + b] * wy[b]; Y[p] += v; }
  });
  if (NA < 1 || NBn < 1) return null;
  let d = 0, m = 0; for (let p = 0; p < n; p++) { const a = YA[p] / NA, b = YB[p] / NBn; d += Math.abs(a - b); m += (YA[p] + YB[p]) / (NA + NBn); }
  if (!(m > 0)) return null;
  return (d / m) / (0.798 * Math.sqrt((NA + NBn) * (1 / NA + 1 / NBn)));
}

/* ---------------- canvas ---------------- */
function setCanvasSize(W, H) { if (R.cv.width !== W || R.cv.height !== H) { R.cv.width = W; R.cv.height = H; } R.ctx = R.cv.getContext('2d'); }
function drawPlaceholder() {
  if (!R.built || R.run) return;
  const [W, H] = sizeNow(); setCanvasSize(W, H); const ctx = R.ctx; ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, W, H);
  const s = R.aimShot;
  if (s && s.width) { const k = Math.max(W / s.width, H / s.height), sw = W / k, sh = H / k; ctx.drawImage(s, (s.width - sw) / 2, (s.height - sh) / 2, sw, sh, 0, 0, W, H); }
  R.badge.hidden = false; R.badge.textContent = R.havePose && s ? 'Preview from the game. Press Render to trace this view.' : 'Press Render to trace the view set below, or take a beamshot from the Play tab.';
}

/* ---------------- status text and buttons ---------------- */
let announceT = 0;
function announce(t) { if (!R.live_) return; clearTimeout(announceT); R.live_.textContent = ''; announceT = setTimeout(() => { R.live_.textContent = t; }, 60); }
function updateButtons() {
  if (!R.built) return; const st = R.state, c = R.ctl;
  R.btnGo.textContent = R.run ? 'Restart' : 'Render'; R.btnGo.disabled = st === 'starting' || st === 'pausing';
  let label = 'Pause', dis = true;
  if (st === 'running') { label = 'Pause'; dis = false; } else if (st === 'pausing') label = 'Pausing…';
  else if (st === 'paused') { label = 'Continue'; dis = false; }
  else if (st === 'done' && c) { label = 'Continue'; dis = !(limitNow() > (R.live ? R.live.emitted : 0)); }
  R.btnPause.textContent = label; R.btnPause.disabled = dis;
  R.btnPause.title = st === 'done' && dis ? 'Raise the photon target to trace more' : '';
  R.btnDiscard.disabled = !R.run && st !== 'starting';
  const have = !!R.ch; for (const b of [R.btnPng, R.btnHdr, R.btnJson, R.btnCsv, R.btnCube]) b.disabled = !have;
  if (R.run) R.btnCube.textContent = 'Spectral image (' + Math.round(R.run.W * R.run.H * PX_BYTES / 1e6) + ' MB .zip)';
  R.btnCsv.disabled = !have || !R.probe;
}
function updateStatus() {
  if (!R.built) return;
  const st = R.state, L = R.live, [W, H] = sizeNow(), target = limitNow(); let msg = '', pct = 0;
  const rate = L && L.elapsed > 0 ? L.emitted / L.elapsed : 0, nz = R.noise !== null && R.noise !== undefined && isFinite(R.noise) ? ' · noise about ' + (R.noise >= 0.1 ? Math.round(100 * R.noise) : (100 * R.noise).toFixed(R.noise >= 0.01 ? 1 : 2)) + ' %' : '';
  if (st === 'idle') msg = R.err ? 'Stopped: ' + R.err : 'Ready: ' + W + '×' + H + ' pixels, up to ' + fmtN(target) + ' photons.' + (R.on ? '' : ' The light is off, so only the ambient light will show.');
  else if (st === 'starting') msg = 'Preparing the scene and starting ' + workersFor(W, H) + ' workers…';
  else if (!L) msg = 'Tracing… the first picture appears in a few seconds.';
  else if (st === 'running') {
    const eta = isFinite(target) && rate > 0 ? ' · about ' + UI.dur((target - L.emitted) / rate) + ' left' : '';
    msg = 'Tracing: ' + fmtN(L.emitted) + (isFinite(target) ? ' of ' + fmtN(target) : '') + ' photons · ' + fmtN(rate) + '/s' + eta + nz;
  } else if (st === 'pausing') msg = 'Pausing…';
  else if (st === 'paused') msg = 'Paused at ' + fmtN(L.emitted) + ' photons (' + UI.dur(L.elapsed) + ')' + nz + '.';
  else msg = L && L.emitted ? 'Finished: ' + fmtN(L.emitted) + ' photons in ' + UI.dur(L.elapsed) + ' (' + fmtN(rate) + '/s)' + nz + '.' : 'Ambient light only. No photons were traced.';
  if (isFinite(target) && L && L.emitted) pct = clamp(100 * L.emitted / target, 0, 100); else if (st === 'done') pct = 100;
  R.status.textContent = msg; R.bar.style.width = pct.toFixed(1) + '%'; R.prog.setAttribute('aria-valuenow', String(Math.round(pct))); R.prog.hidden = !isFinite(target) && st !== 'done';
  R.staleBox.hidden = !R.stale;
  const busy = st === 'starting' || st === 'running' || st === 'pausing';
  R.busyDot.hidden = !busy;
}

/* ---------------- the eye after this view ---------------- */
function recoveryCurve(eye) {
  const e = BS.makeEye(eye.P); e.Bc = eye.Bc; e.Br = eye.Br; e.Lc = eye.Lc; e.Lr = eye.Lr; e.white = eye.white.slice();
  const dark = e.status().thresholdRodDark, t = [0], rod = [e.thresholdRod()], cone = [e.thresholdCone()]; let tt = 0, tRec = rod[0] <= 2 * dark ? 0 : null;
  while (tt < 1800) {
    const dt = tt < 30 ? 1 : tt < 300 ? 5 : 15; e.update(dt, 1, 1e-6, 1e-7, null); tt += dt; t.push(tt); rod.push(e.thresholdRod()); cone.push(e.thresholdCone());
    if (tRec === null && rod[rod.length - 1] <= 2 * dark) tRec = tt;
  }
  return { t, rod, cone, dark, tRec };
}
function plotRecovery(rc) {
  const cv = R.cvRec; if (!cv || UI.current !== 'render') return;
  const { ctx, w, h: hh } = UI.fit(cv, 2.8), T = UI.theme(); ctx.clearRect(0, 0, w, hh); ctx.fillStyle = T.bg; ctx.fillRect(0, 0, w, hh);
  if (!rc) { ctx.fillStyle = T.muted; ctx.font = '12px ' + getComputedStyle(document.body).fontFamily; ctx.textAlign = 'center'; ctx.fillText('Appears once the picture is developed', w / 2, hh / 2); return; }
  const L = 44, Rr = 10, Tp = 10, B = 28, pw = w - L - Rr, ph = hh - Tp - B;
  let lo = Infinity, hi = -Infinity; for (const a of [rc.rod, rc.cone]) for (const v of a) { const l = Math.log10(Math.max(v, 1e-9)); lo = Math.min(lo, l); hi = Math.max(hi, l); }
  lo = Math.min(lo, Math.log10(rc.dark)); lo = Math.floor(lo - 0.05); hi = Math.max(lo + 2, Math.ceil(hi + 0.05));
  const X = s => L + s / 1800 * pw, Y = v => Tp + ph * (1 - (Math.log10(Math.max(v, 1e-9)) - lo) / (hi - lo)), font = '10px ' + getComputedStyle(document.body).fontFamily;
  ctx.strokeStyle = T.grid; ctx.fillStyle = T.muted; ctx.font = font; ctx.lineWidth = 1; ctx.textAlign = 'right';
  for (let e = lo; e <= hi; e++) { const y = Tp + ph * (1 - (e - lo) / (hi - lo)); ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke(); ctx.fillText('1e' + e, L - 4, y + 3); }
  for (let m = 0; m <= 30; m += 5) { const x = X(m * 60); ctx.beginPath(); ctx.moveTo(x, Tp); ctx.lineTo(x, Tp + ph); ctx.stroke(); ctx.textAlign = m === 30 ? 'right' : 'center'; ctx.fillText(m === 0 ? '0' : m === 30 ? '30 min' : String(m), m === 30 ? x + 2 : x, hh - 10); }
  ctx.setLineDash([4, 3]); ctx.strokeStyle = T.good; ctx.beginPath(); ctx.moveTo(L, Y(rc.dark)); ctx.lineTo(L + pw, Y(rc.dark)); ctx.stroke(); ctx.setLineDash([]);
  const line = (a, col, wd) => { ctx.beginPath(); for (let i = 0; i < a.length; i++) { const x = X(rc.t[i]), y = Y(a[i]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.stroke(); };
  line(rc.cone, T.warn, 1.3); line(rc.rod, T.accent, 2);
  if (rc.tRec !== null && rc.tRec > 0) { const x = X(rc.tRec); ctx.setLineDash([2, 3]); ctx.strokeStyle = T.fg; ctx.beginPath(); ctx.moveTo(x, Tp); ctx.lineTo(x, Tp + ph); ctx.stroke(); ctx.setLineDash([]); }
}
function updateEyePanel() {
  if (!R.built) return; const K = R.ro;
  if (!R.run || !R.ch || !R.eye) { for (const k in K) K[k].textContent = '–'; plotRecovery(null); return; }
  const e = R.eye, st = e.status(), lost = Math.log10(Math.max(1e-9, st.thresholdRod / st.thresholdRodDark)), rc = recoveryCurve(e);
  K.adapt.textContent = UI.lum(st.adaptC) + ' cd/m²'; K.pupil.textContent = UI.fmt(BS.pupilDiameter(Math.max(st.adaptC, 1e-4)), 1) + ' mm';
  K.bleach.textContent = UI.fmt(100 * st.bleachRod, 1) + ' % rods · ' + UI.fmt(100 * st.bleachCone, 1) + ' % cones';
  K.lost.textContent = lost < 0.05 ? 'none' : UI.fmt(lost, 1) + ' log units (' + UI.fmt(Math.pow(10, lost), lost < 1 ? 1 : 0) + '× less sensitive)';
  K.thr.textContent = UI.lum(st.thresholdRod) + ' cd/m² scotopic (' + UI.lum(st.thresholdRodDark) + ' when fully adapted)';
  K.rec.textContent = rc.tRec === null ? 'more than 30 min in the dark' : rc.tRec <= 0 ? 'not lost' : UI.dur(rc.tRec) + ' in the dark';
  K.field.textContent = UI.lum(R.stats.Lp) + ' / ' + UI.lum(R.stats.Ls) + ' cd/m²';
  plotRecovery(rc);
}

/* ---------------- pixel inspector ---------------- */
function probeData() {
  const run = R.run, p = R.probe, tot = R.tot; if (!run || !p || !R.ch || !tot) return null;
  const W = run.W, H = run.H, r = 2, acc = tot.accum, amb = R.amb, scale = tot.emitted > 0 ? fluxW() / tot.emitted / BW : 0;
  const fl = new Float64Array(NB), am = new Float64Array(NB); let X = 0, Y = 0, Z = 0, S = 0, n = 0;
  for (let yy = Math.max(0, p.y - r); yy <= Math.min(H - 1, p.y + r); yy++) for (let xx = Math.max(0, p.x - r); xx <= Math.min(W - 1, p.x + r); xx++) {
    const i = yy * W + xx, q = i * CH, o = i * NB, m = amb.mat[i];
    X += R.ch[q]; Y += R.ch[q + 1]; Z += R.ch[q + 2]; S += R.ch[q + 3]; n++;
    for (let b = 0; b < NB; b++) fl[b] += acc[o + b] * scale;
    if (m >= 0) { const k = amb.vis[i] / Math.PI, rho = amb.rho[m]; for (let b = 0; b < NB; b++) am[b] += amb.Eb[b] * rho[b] * k; }
  }
  const tt = new Float64Array(NB); for (let b = 0; b < NB; b++) { fl[b] /= n; am[b] /= n; tt[b] = fl[b] + am[b]; }
  X /= n; Y /= n; Z /= n; S /= n;
  let yf = 0; for (let b = 0; b < NB; b++) yf += BS.KM * BS.ybar[2 * b] * fl[b] * BW;
  const s81 = new Float64Array(81); for (let i = 0; i < 81; i++) s81[i] = i % 2 === 0 ? tt[i >> 1] : 0.5 * (tt[i >> 1] + tt[Math.min(NB - 1, (i >> 1) + 1)]);
  let cct = null; if (Y > 0) { try { const cd = BS.cctDuv(s81); if (isFinite(cd.cct) && Math.abs(cd.duv) < 0.025) cct = cd.cct; } catch (e) { /* not defined for this spectrum */ } }
  const sum = X + Y + Z;
  return { x: p.x, y: p.y, fl, am, tot: tt, X, Y, Z, S, xy: sum > 0 ? [X / sum, Y / sum] : null, cct, share: Y > 0 ? clamp(yf / Y, 0, 1) : 0 };
}
function visibilityText(pd) {
  if (!R.eye) return '–'; const st = R.eye.status(), cone = pd.Y / st.thresholdCone, rod = st.mesopic * pd.S / st.thresholdRod, v = Math.max(cone, rod);
  return v >= 1000 ? 'far above the eye’s threshold' : v >= 1 ? UI.fmt(v, v < 10 ? 1 : 0) + '× above the eye’s threshold' : 'below the eye’s threshold (' + UI.fmt(v, 2) + '×)';
}
function updateProbe() {
  if (!R.built) return; const K = R.rp, pd = probeData();
  R.marker.hidden = !pd || !R.run;
  if (pd && R.run) { R.marker.style.left = ((pd.x + 0.5) / R.run.W * 100) + '%'; R.marker.style.top = ((pd.y + 0.5) / R.run.H * 100) + '%'; }
  if (!pd) { for (const k in K) K[k].textContent = '–'; plotSpectrum(null); R.btnCsv.disabled = true; return; }
  K.pos.textContent = pd.x + ', ' + pd.y + ' px'; K.Y.textContent = UI.lum(pd.Y) + ' cd/m²'; K.S.textContent = UI.lum(pd.S) + ' cd/m²';
  K.xy.textContent = pd.xy ? pd.xy[0].toFixed(3) + ', ' + pd.xy[1].toFixed(3) : '–'; K.cct.textContent = pd.cct ? Math.round(pd.cct) + ' K' : 'not near white';
  K.share.textContent = pd.Y > 0 ? UI.fmt(100 * pd.share, pd.share > 0.1 ? 0 : 1) + ' % flashlight, ' + UI.fmt(100 * (1 - pd.share), (1 - pd.share) > 0.1 ? 0 : 1) + ' % ambient' : '–';
  K.vis.textContent = visibilityText(pd); R.btnCsv.disabled = false; plotSpectrum(pd);
}
function plotSpectrum(pd) {
  const cv = R.cvSpec; if (!cv || UI.current !== 'render') return;
  const { ctx, w, h: hh } = UI.fit(cv, 3), T = UI.theme(), font = '10px ' + getComputedStyle(document.body).fontFamily;
  ctx.clearRect(0, 0, w, hh); ctx.fillStyle = T.bg; ctx.fillRect(0, 0, w, hh);
  let mx = 0; if (pd) for (let b = 0; b < NB; b++) mx = Math.max(mx, pd.tot[b]);
  if (!(mx > 0)) { ctx.fillStyle = T.muted; ctx.font = '12px ' + getComputedStyle(document.body).fontFamily; ctx.textAlign = 'center'; ctx.fillText(pd ? 'No light reaches this pixel yet' : 'Click the picture to read a pixel', w / 2, hh / 2); return; }
  mx *= 1.1;
  const L = 50, Rr = 10, Tp = 10, B = 34, pw = w - L - Rr, ph = hh - Tp - B, X = nm => L + (nm - 380) / 400 * pw, Y = v => Tp + ph * (1 - v / mx);
  for (let i = 0; i < pw; i += 2) { const c = UI.specRGB(380 + i / pw * 400); ctx.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; ctx.fillRect(L + i, Tp + ph + 6, 2, 6); }
  ctx.strokeStyle = T.grid; ctx.fillStyle = T.muted; ctx.font = font; ctx.lineWidth = 1; ctx.textAlign = 'center';
  for (let nm = 400; nm <= 750; nm += 50) { ctx.beginPath(); ctx.moveTo(X(nm), Tp); ctx.lineTo(X(nm), Tp + ph); ctx.stroke(); ctx.fillText(nm, X(nm), hh - 6); }
  ctx.textAlign = 'right'; for (const f of [0, 0.5, 1]) { const v = mx * f / 1.1; ctx.beginPath(); ctx.moveTo(L, Y(mx * f / 1.1)); ctx.lineTo(L + pw, Y(mx * f / 1.1)); ctx.stroke(); ctx.fillText(f === 0 ? '0' : v.toExponential(1), L - 4, Y(v) + 3); }
  const draw = (a, col, wd, dash) => { ctx.beginPath(); for (let b = 0; b < NB; b++) { const x = X(380 + 10 * b), y = Y(a[b]); if (b) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]); };
  draw(pd.am, T.muted, 1.2, [3, 3]); draw(pd.fl, T.warn, 1.4, [5, 3]); draw(pd.tot, T.accent, 2);
}
function pickAt(e) {
  const run = R.run; if (!run || !R.ch) return; const r = R.cv.getBoundingClientRect(); if (!r.width) return;
  R.probe = { x: clamp(Math.floor((e.clientX - r.left) / r.width * run.W), 0, run.W - 1), y: clamp(Math.floor((e.clientY - r.top) / r.height * run.H), 0, run.H - 1) }; updateProbe();
}

/* ---------------- saving ---------------- */
const baseName = () => fileSafe('BeamShot-' + R.run.sceneKey + '-' + R.set.view + '-' + R.run.W + 'x' + R.run.H);
function settingsObject() {
  const run = R.run, S = UI.S, hz = HAZES.find(x => x[0] === R.set.haze);
  return {
    app: 'BeamShot', format: 1, saved: new Date().toISOString(),
    scene: run.sceneKey, ambient: { key: R.ambKey, lux: R.ambLux }, camera: { pos: [R.F.cx, R.F.cy, R.F.cz], yawDeg: R.F.cyaw, pitchDeg: R.F.cpitch, verticalFovDeg: R.F.vfov }, light: { position_m: [R.F.lx, R.F.ly, R.F.lz], yawDeg: R.F.lyaw, pitchDeg: R.F.lpitch, on: R.on, outputLevel: R.level, lumens: lumensNow() },
    image: { width: run.W, height: run.H }, tracing: { photons: R.tot ? R.tot.emitted : 0, bounces: R.set.depth, haze: R.set.haze, hazeParameters: hz ? hz[2] : null, seed: R.set.seed, workers: R.ctl ? R.ctl.n : 0, seconds: R.live ? R.live.elapsed : 0, noiseEstimate: R.noise },
    development: { view: R.set.view, eye: { start: R.set.eyeStart, adaptedLuminance: R.set.eyeLum, secondsLooking: R.set.eyeTime, glare: R.set.glare, noise: R.set.noise, ev: R.set.ev }, camera: UI.plain(S.camera) },
    flashlight: UI.plain(S.cfg), sceneMaterialOverrides: UI.plain(UI.slotOverrides(run.sceneKey))
  };
}
function cubeData() {
  const run = R.run, n = run.W * run.H, tot = R.tot, amb = R.amb, scale = tot.emitted > 0 ? fluxW() / tot.emitted / BW : 0, out = new Float32Array(n * NB);
  for (let p = 0; p < n; p++) {
    const m = amb.mat[p], o = p * NB, rho = m >= 0 ? amb.rho[m] : null, k = m >= 0 ? amb.vis[p] / Math.PI : 0;
    for (let b = 0; b < NB; b++) out[o + b] = tot.accum[o + b] * scale + (rho ? amb.Eb[b] * rho[b] * k : 0);
  }
  return out;
}
const enc = new TextEncoder();
async function savePng() { if (!R.run) return; const b = await UI.canvasBlob(R.cv); if (b) UI.saveFile(baseName() + '.png', b); else UI.toast('Could not encode the picture'); }
function saveHdr() {
  if (!R.ch) return; const run = R.run, bytes = BS.hdrBytes(R.ch, run.W, run.H, 0.01);
  const readme = 'BeamShot scene luminance as a Radiance RGBE picture (.hdr).\nLinear sRGB primaries. The header says EXPOSURE=0.01, so luminance in cd/m2 = (0.2126 R + 0.7152 G + 0.0722 B) / 0.01.\nIt contains the scene as traced, without any eye or camera model.\n';
  UI.saveFile(baseName() + '-hdr.zip', UI.zip([{ name: baseName() + '.hdr', data: bytes }, { name: 'README.txt', data: enc.encode(readme) }]));
}
function saveJson() { if (R.run) UI.saveText(baseName() + '-settings.json', JSON.stringify(settingsObject(), null, 1), 'application/json'); }
function saveCsv() {
  const pd = probeData(); if (!pd) return;
  let t = 'wavelength_nm,flashlight_W_m2_sr_nm,ambient_W_m2_sr_nm,total_W_m2_sr_nm\n';
  for (let b = 0; b < NB; b++) t += (380 + 10 * b) + ',' + pd.fl[b].toExponential(5) + ',' + pd.am[b].toExponential(5) + ',' + pd.tot[b].toExponential(5) + '\n';
  UI.saveText(fileSafe('BeamShot-pixel-' + pd.x + '-' + pd.y + '-mean5x5') + '.csv', t, 'text/csv');
}
function saveCube() {
  if (!R.ch || !R.tot) return; const run = R.run, cube = cubeData();
  const meta = { app: 'BeamShot', width: run.W, height: run.H, bands: NB, wavelengths_nm: Array.from({ length: NB }, (_, b) => 380 + 10 * b), unit: 'W m^-2 sr^-1 nm^-1 (spectral radiance, flashlight plus ambient light)', dtype: 'float32 little-endian', layout: 'row-major from the top left; index = (y * width + x) * 41 + band', photons: R.tot.emitted, settings: settingsObject() };
  UI.saveFile(baseName() + '-spectral.zip', UI.zip([{ name: baseName() + '.f32', data: new Uint8Array(cube.buffer) }, { name: 'meta.json', data: enc.encode(JSON.stringify(meta, null, 1)) }]));
}

/* ---------------- fields ---------------- */
function syncFields() {
  if (!R.built) return;
  for (const el of R.fieldEls) el.refresh();
  R.sceneLbl.textContent = (BS.SCENE_NAMES.find(s => s[0] === R.sceneKey) || [R.sceneKey, R.sceneKey])[1];
  R.ambSel.select.value = R.ambKey; R.luxIn.value = R.ambLux === null ? '' : R.ambLux;
  R.levelSeg.set(String(R.level)); R.levelRange.set(Math.log10(R.level)); R.onChk.querySelector('input').checked = R.on;
  R.viewSeg.set(R.set.view); syncView();
  if (R.camCtl) R.camCtl.refresh();
}
function syncView() { R.eyeBox.hidden = R.set.view !== 'eye'; R.camBox.hidden = R.set.view !== 'camera'; R.meterBox.hidden = R.set.view !== 'meter'; R.lumField.hidden = R.set.eyeStart !== 'lum'; R.aimOpt.hidden = !R.eyeAim; R.aimOpt.disabled = !R.eyeAim; }
function updateMem() {
  if (!R.built) return; const [W, H] = sizeNow(), n = workersFor(W, H), asked = R.set.workers;
  R.memNote.textContent = 'Uses about ' + Math.round((2 * n + 1) * W * H * PX_BYTES / 1e6) + ' MB of memory with ' + n + ' workers' + (n < asked ? ' (reduced from ' + asked + ' to fit the memory budget)' : '') + '.';
}
const devChanged = () => { savePrefs(); schedule(1, 40); };
const qualChanged = () => { savePrefs(); checkStale(); updateMem(); updateStatus(); if (!R.run) drawPlaceholder(); };
const poseEdited = () => checkStale();
function setLevel(f, fromSlider) {
  R.level = clamp(f, 0.0005, 1); R.levelSeg.set(String(R.level)); if (!fromSlider) R.levelRange.set(Math.log10(R.level)); schedule(2, 60);
}
function ambientChanged() { if (R.run) { buildAmbient(); schedule(2, 40); } }

/* ---------------- tab ---------------- */
function init() {
  const S = UI.S, F = R.F, set = R.set; R.fieldEls = [];
  const num = (label, obj, key, o) => { const el = UI.num(label, obj, key, o); R.fieldEls.push(el); return el; };
  const unitTxt = t => h('div', { class: 'small muted span2' }, t);

  /* ---- left: picture, run controls, readouts ---- */
  R.cv = h('canvas', { width: 480, height: 300, role: 'img', 'aria-label': 'Rendered picture. Click or tap a point to read its spectrum and luminance.', style: { touchAction: 'pan-y pinch-zoom' } });
  R.marker = h('div', { class: 'probemark', 'aria-hidden': 'true' }); R.marker.hidden = true;
  R.badge = h('div', { class: 'badge' }, '');
  const wrap = R.wrap = h('div', { class: 'outwrap', tabindex: '0', 'aria-label': 'Picture. Arrow keys move the pixel reader.' }, R.cv, R.marker, R.badge);
  R.rp = {}; R.ro = {};
  let dragging = false;
  R.cv.addEventListener('pointerdown', e => { dragging = true; pickAt(e); try { R.cv.setPointerCapture(e.pointerId); } catch (x) { /* optional */ } });
  R.cv.addEventListener('pointermove', e => { if (dragging || e.pointerType === 'mouse') pickAt(e); });
  R.cv.addEventListener('pointerup', () => { dragging = false; }); R.cv.addEventListener('pointercancel', () => { dragging = false; });
  wrap.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || !R.run || !R.ch) return;
    const k = e.shiftKey ? 10 : 1, p = R.probe || { x: R.run.W >> 1, y: R.run.H >> 1 };
    R.probe = { x: clamp(p.x + d[0] * k, 0, R.run.W - 1), y: clamp(p.y + d[1] * k, 0, R.run.H - 1) }; updateProbe(); e.preventDefault();
  });
  R.bar = h('i'); R.prog = h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'aria-label': 'Render progress' }, R.bar);
  R.busyDot = h('span', { class: 'busy', 'aria-hidden': 'true' }); R.busyDot.hidden = true;
  R.status = h('span', null, ''); R.live_ = h('div', { class: 'sr', 'aria-live': 'polite' });
  R.staleBox = h('div', { class: 'warnbox' }, h('div', null, 'The view, the flashlight or the scene has changed since this render started. Press Restart to use the changes. Output level, ambient light and the eye or camera settings update by themselves.')); R.staleBox.hidden = true;
  R.warnBox = h('div', { class: 'warnbox' }); R.warnBox.hidden = true;
  R.btnGo = h('button', { class: 'btn primary', type: 'button', onclick: () => start() }, 'Render');
  R.btnPause = h('button', { class: 'btn', type: 'button', onclick: pauseOrContinue }, 'Pause');
  R.btnDiscard = h('button', { class: 'btn danger', type: 'button', onclick: discard }, 'Discard');
  const sv = (label, fn, title) => h('button', { class: 'btn sm', type: 'button', title, onclick: fn }, label);
  R.btnPng = sv('Picture (.png)', savePng, 'The picture as shown, through the eye or camera model');
  R.btnHdr = sv('HDR (.hdr in a .zip)', saveHdr, 'Radiance RGBE scene luminance without any eye or camera model');
  R.btnJson = sv('Settings (.json)', saveJson, 'Everything needed to repeat this render, including the flashlight and the scene materials');
  R.btnCsv = sv('Pixel spectrum (.csv)', saveCsv, 'Spectral radiance per 10 nm band, the mean of the 5×5 pixels around the pixel being read');
  R.btnCube = sv('Spectral image (.zip)', saveCube, 'Float32 spectral radiance for every pixel and 41 bands from 380 to 780 nm, with a meta.json');

  const probePanel = UI.panel('Pixel reader', [
    h('dl', { class: 'kv' }, ...[['pos', 'Pixel'], ['Y', 'Luminance'], ['S', 'Scotopic luminance'], ['xy', 'Chromaticity x, y'], ['cct', 'Colour temperature'], ['share', 'Light from'], ['vis', 'Visible to this eye']].flatMap(([k, l]) => { R.rp[k] = h('dd', null, '–'); return [h('dt', null, l), R.rp[k]]; })),
    R.cvSpec = h('canvas', { class: 'plot', role: 'img', 'aria-label': 'Spectral radiance of the selected pixel' }),
    h('div', { class: 'legend' }, h('span', null, h('i', { style: { background: 'var(--accent)' } }), 'total'), h('span', null, h('i', { style: { background: 'var(--warn)' } }), 'flashlight'), h('span', null, h('i', { style: { background: 'var(--muted)' } }), 'ambient'), h('span', null, 'W/m²/sr/nm, mean of 5×5 pixels'))
  ], { collapsible: true, open: true, hint: 'click the picture' });
  const eyePanel = UI.panel('Night vision after this view', [
    h('dl', { class: 'kv' }, ...[['field', 'Field (photopic / scotopic)'], ['adapt', 'Eye adapted to'], ['pupil', 'Pupil'], ['bleach', 'Pigment bleached'], ['lost', 'Night vision lost'], ['thr', 'Detection threshold'], ['rec', 'Back within 0.3 log units']].flatMap(([k, l]) => { R.ro[k] = h('dd', null, '–'); return [h('dt', null, l), R.ro[k]]; })),
    R.cvRec = h('canvas', { class: 'plot', role: 'img', 'aria-label': 'Detection threshold of the eye over thirty minutes in the dark after this view' }),
    h('div', { class: 'legend' }, h('span', null, h('i', { style: { background: 'var(--accent)' } }), 'rods (dim light)'), h('span', null, h('i', { style: { background: 'var(--warn)' } }), 'cones'), h('span', null, h('i', { style: { background: 'var(--good)' } }), 'fully adapted rods')),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Smallest luminance the eye can just see (cd/m², log scale) as the light is switched off and the eye recovers in the dark. The higher the curve starts, the more night vision this view cost.')
  ], { collapsible: true, open: true });
  const left = h('div', { class: 'stack' }, wrap, R.prog, h('div', { class: 'row small', style: { minHeight: '18px' } }, R.busyDot, h('span', { class: 'grow' }, R.status)), R.live_, R.staleBox, R.warnBox,
    h('div', { class: 'row' }, R.btnGo, R.btnPause, R.btnDiscard),
    h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Save'), R.btnPng, R.btnHdr, R.btnJson, R.btnCsv, R.btnCube),
    probePanel, eyePanel);

  /* ---- right: quality, view, light, development ---- */
  R.memNote = h('p', { class: 'small muted', style: { margin: 0 } });
  R.hazeNote = h('p', { class: 'small muted', style: { margin: 0 } });
  const hazeText = v => v === 'none' ? '' : 'Haze and fog scatter the beam toward the camera, so the beam itself becomes visible. Only the flashlight lights the haze, and fog needs more light bounces (8 or more).';
  const hazeSel = UI.sel('Air', set, 'haze', HAZES.map(x => [x[0], x[1]]), { wide: true, onChange: v => { set.haze = v; R.hazeNote.textContent = hazeText(v); qualChanged(); } });
  R.hazeNote.textContent = hazeText(set.haze);
  const quality = UI.panel('Quality', [
    h('div', { class: 'fgrid' },
      UI.sel('Size', set, 'width', WIDTHS, { onChange: v => { set.width = +v; qualChanged(); } }),
      UI.sel('Shape', set, 'shape', SHAPES, { onChange: v => { set.shape = +v; qualChanged(); } })),
    UI.sel('Photons to trace', set, 'target', TARGETS, { wide: true, onChange: v => onTarget(v) }),
    h('div', { class: 'fgrid' },
      num('Light bounces', set, 'depth', { min: 1, max: 12, step: 1, title: '1 is direct light only. Each extra bounce adds light that has already bounced off a surface or scattered in the air.', onChange: v => { set.depth = clamp(Math.round(v), 1, 12); qualChanged(); } }),
      num('Workers', set, 'workers', { min: 2, max: 16, step: 1, title: 'Background threads that trace photons. More use more memory.', onChange: v => { set.workers = clamp(Math.round(v), 2, 16); qualChanged(); } }),
      num('Random seed', set, 'seed', { min: 1, max: 99999, step: 1, onChange: v => { set.seed = Math.max(1, Math.round(v)); qualChanged(); } })),
    hazeSel, R.hazeNote, R.memNote,
    h('p', { class: 'small muted', style: { margin: 0 } }, 'About 100 to 300 thousand photons per second per processor core. A few million give a draft. A beam that lights a distant target in a few pixels needs hundreds of millions.')]);

  R.sceneLbl = h('b', null, '');
  const view = UI.panel('View', [
    h('div', { class: 'row' }, h('span', { class: 'grow small' }, 'Scene: ', R.sceneLbl), h('button', { class: 'btn sm', type: 'button', title: 'Take the position, aim, light and eye state from the Play view', onclick: () => { if (UI.aim && UI.aim.pose) { R.setFromAim(UI.aim.pose()); UI.toast('Took over the view from the game'); } } }, 'Use the game view')),
    h('div', { class: 'fgrid' },
      unitTxt('Camera (your eye position)'),
      num('x', F, 'cx', { unit: 'm', step: 0.1, onChange: v => { F.cx = v; poseEdited(); } }), num('height y', F, 'cy', { unit: 'm', step: 0.1, onChange: v => { F.cy = v; poseEdited(); } }), num('z', F, 'cz', { unit: 'm', step: 0.1, onChange: v => { F.cz = v; poseEdited(); } }),
      num('Turn (yaw)', F, 'cyaw', { unit: '°', step: 1, onChange: v => { F.cyaw = v; poseEdited(); } }), num('Tilt (pitch)', F, 'cpitch', { unit: '°', min: -89, max: 89, step: 1, onChange: v => { F.cpitch = v; poseEdited(); } }), num('Vertical field of view', F, 'vfov', { unit: '°', min: 10, max: 120, step: 1, onChange: v => { F.vfov = v; poseEdited(); } }),
      unitTxt('Flashlight (lens centre) and where it points'),
      num('x', F, 'lx', { unit: 'm', step: 0.1, onChange: v => { F.lx = v; poseEdited(); } }), num('height y', F, 'ly', { unit: 'm', step: 0.1, onChange: v => { F.ly = v; poseEdited(); } }), num('z', F, 'lz', { unit: 'm', step: 0.1, onChange: v => { F.lz = v; poseEdited(); } }),
      num('Aim turn (yaw)', F, 'lyaw', { unit: '°', step: 0.5, onChange: v => { F.lyaw = v; poseEdited(); } }), num('Aim tilt (pitch)', F, 'lpitch', { unit: '°', min: -89, max: 89, step: 0.5, onChange: v => { F.lpitch = v; poseEdited(); } })),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Yaw 0° looks along +z, 90° along +x. Pitch is up from level. The scene and the flashlight come from the Play and Lights tabs.')]);

  R.onChk = UI.chk('Light on', R, 'on', { onChange: v => { R.on = !!v; checkStale(); } });
  R.levelSeg = UI.seg(LEVELS, String(R.level), v => setLevel(+v));
  R.levelRange = UI.range('Output level', { min: -3.3, max: 0, step: 0.01, value: Math.log10(R.level), fmt: v => { const f = Math.pow(10, v); return (f >= 0.1 ? Math.round(100 * f) : (100 * f).toFixed(1)) + ' % · ' + UI.fmt(S.cfg ? BS.ledLumens(S.cfg.led, S.cfg.drive.current_a * f) : 0, 0) + ' lm LED'; }, onInput: v => setLevel(Math.pow(10, v), true) });
  R.ambSel = UI.sel('Ambient light', R, 'ambKey', Object.keys(BS.AMBIENTS).map(k => [k, BS.AMBIENTS[k].name]), { wide: true, onChange: v => { R.ambKey = v; R.ambLux = null; R.luxIn.value = ''; ambientChanged(); } });
  R.luxIn = h('input', { type: 'number', min: 0, step: 'any', placeholder: 'scene default', 'aria-label': 'Ambient illuminance override in lux' });
  R.luxIn.addEventListener('input', () => { const v = parseFloat(R.luxIn.value); R.ambLux = isFinite(v) && v >= 0 ? v : null; ambientChanged(); });
  const light = UI.panel('Light and ambient', [R.onChk, h('div', { class: 'stack', style: { gap: '6px' } }, h('div', { class: 'small muted' }, 'Output'), R.levelSeg), R.levelRange,
    R.ambSel, h('div', { class: 'field' }, h('label', null, 'Ambient override', h('span', { class: 'u' }, 'lx')), R.luxIn),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Output level and ambient light are applied after tracing, so you can change them without starting over.')]);

  R.viewSeg = UI.seg(VIEWS, set.view, v => { set.view = v; syncView(); devChanged(); });
  R.lumField = num('Adapted to', set, 'eyeLum', { unit: 'cd/m²', min: 1e-6, step: 'any', onChange: v => { set.eyeLum = Math.max(1e-6, v); devChanged(); } });
  R.aimOpt = h('option', { value: 'aim' }, 'As at the end of the game');
  const startSel = UI.sel('Eyes before this view', set, 'eyeStart', [['dark', 'Fully dark adapted'], ['bright', 'Adapted to daylight'], ['lum', 'Adapted to a luminance…']], { wide: true, onChange: v => { set.eyeStart = v; syncView(); devChanged(); } });
  startSel.select.insertBefore(R.aimOpt, startSel.select.lastChild); startSel.select.value = set.eyeStart;
  R.eyeBox = h('div', { class: 'stack' }, startSel, R.lumField,
    num('Time looking at this view', set, 'eyeTime', { unit: 's', min: 0, max: 3600, step: 5, title: 'The eye adapts to the scene for this long before the picture is taken. 0 is the first instant.', onChange: v => { set.eyeTime = Math.max(0, v); devChanged(); } }),
    h('div', { class: 'fgrid' },
      UI.chk('Veiling glare', set, 'glare', { title: 'Stray light in the eye that lifts the black level around bright areas', onChange: devChanged }), UI.chk('Rod noise', set, 'noise', { onChange: devChanged }),
      num('Display exposure', set, 'ev', { unit: 'EV', min: -6, max: 6, step: 0.5, onChange: v => { set.ev = v; devChanged(); } })),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Adaptation follows the light in the picture for the time given, then the picture is drawn through the adapted eye. See the night vision panel for what this view cost.'));
  R.camCtl = UI.camControls(S.camera, () => { savePrefs(); schedule(S.camera.camKey !== R.sensKey ? 2 : 1, 40); UI.savePrefs && UI.savePrefs(); });
  R.camBox = h('div', { class: 'stack' }, R.camCtl.el,
    h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', title: 'Pick the shutter that puts the centre of the picture at mid grey', onclick: () => { if (R.stats) { S.camera.shutter = UI.meterShutter(S.camera, R.stats.Lp); R.camCtl.refresh(); schedule(1, 20); } } }, 'Meter the shutter')),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'These camera settings are the ones used in the Play view. Sensor noise is simulated from the photon count of each pixel.'));
  R.meterBox = h('div', { class: 'stack' }, h('div', null, h('div', { class: 'small muted' }, 'Luminance, cd/m²'), h('div', { class: 'legbar', style: { background: 'linear-gradient(90deg,' + UI.meterLegend.css + ')', width: '100%' } }), h('div', { class: 'legticks', style: { width: '100%', color: 'var(--muted)' } }, [-3, -2, -1, 0, 1, 2, 3].map(v => h('span', null, String(Math.pow(10, v)))))),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'False colour of scene luminance on a log scale from 0.001 to 1000, with no eye model.'));
  const develop = UI.panel('Develop the picture as', [R.viewSeg, R.eyeBox, R.camBox, R.meterBox]);
  const right = h('div', { class: 'stack' }, quality, view, light, develop);

  UI.tabs.render.panel.append(h('div', { class: 'cols wide' }, left, right));
  R.built = true; R.ledSig = jsonCfg(S.cfg.led);
  syncFields(); updateMem(); updateButtons(); updateStatus(); updateEyePanel(); updateProbe(); drawPlaceholder();

  UI.on('fl', () => { R.ledSig = jsonCfg(UI.S.cfg.led); if (R.built) { checkStale(); if (R.run && UI.current === 'render') schedule(2, 100); } });
  UI.on('slots', checkStale);
  UI.on('drive', () => { if (R.run) schedule(2, 120); });
  let rz = 0; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (UI.current === 'render') { updateEyePanel(); updateProbe(); } }, 150); });
}
function show() {
  if (!R.havePose) {
    const t = UI.tabs.play; if (t && !t.shown) { t.shown = true; if (t.init) t.init(); }
    if (UI.aim && UI.aim.pose) R.setFromAim(UI.aim.pose());
  }
  R.ledSig = jsonCfg(UI.S.cfg.led); checkStale(); syncFields(); updateMem(); updateButtons(); updateStatus();
  if (R.needDev) { const lv = R.needDev; R.needDev = 0; schedule(lv, 30); } else { updateEyePanel(); updateProbe(); }
  if (!R.run) drawPlaceholder();
  if (R.autoStart) {
    R.autoStart = false;
    if (!['running', 'pausing', 'starting'].includes(R.state)) { if (!R.run || R.stale) start(); }
    else if (R.stale) UI.toast('A render is in progress. Press Restart to use the new view.', 5000);
  }
}
function hide() { savePrefs(); }
UI.addTab('render', 'Beamshot', { init, show, hide });
})();
