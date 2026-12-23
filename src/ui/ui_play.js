/* BeamShot interface, part 3: the Play screen.
   A first-person game view drawn by the graphics card (WebGL2): walk around a test scene, hold one of six flashlights, switch between them with the
   number keys, and watch a lux meter (lux, colour temperature, Duv, Ra, S/P), the beam pattern and your own eyes' adaptation react. The picture uses the
   same beam tables as the instruments, so what you see and what the meter reads agree. The Beamshot tab traces the same view photon by photon. */
(function () {
'use strict';
const UI = window.UI, BS = window.BS, h = UI.h, clamp = UI.clamp, CH = BS.CH, DEG = Math.PI / 180;

/* ---------------- settings shared with the Beamshot tab ---------------- */
const SHUTTERS = [1 / 8000, 1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 15, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4, 8, 15, 30, 60, 120, 240];
const FNUMS = [1.2, 1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16];
const ISOS = [100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600];
const shutLabel = t => t >= 1 ? (Math.round(t * 10) / 10) + ' s' : '1/' + Math.round(1 / t) + ' s';
UI.SHUTTERS = SHUTTERS; UI.shutLabel = shutLabel;
UI.HAZES = [
  ['none', 'None (clear air)', null],
  ['haze', 'Light haze, about 10 km visibility', { sigma: 3.9e-4, g: 0.7, exp: 1.3, albedo: 0.95 }],
  ['mist', 'Mist, about 2 km visibility', { sigma: 2e-3, g: 0.8, exp: 0.4, albedo: 0.99 }],
  ['fog', 'Fog, about 200 m visibility', { sigma: 2e-2, g: 0.85, exp: 0, albedo: 0.999 }],
  ['dense', 'Dense fog, about 50 m visibility', { sigma: 8e-2, g: 0.85, exp: 0, albedo: 0.999 }]
];
const VIEWS = [['eye', 'Eye'], ['camera', 'Camera'], ['meter', 'Light meter']];
const saved = UI.store.get('playprefs', null) || UI.store.get('aimprefs', {}) || {};
UI.S.camera = Object.assign({ camKey: 'nikon5100', iso: 1600, shutter: 1 / 15, fnum: 2.8, wbKind: 'led', wbK: 5500, tone: 'filmic', noise: true, vignette: 0.25, glare: 0.6, ev: 0, auto: false }, saved.camera || {}, UI.S.camera || {});
UI.S.eyeSet = Object.assign({ speed: 10, glare: true, noise: true, ev: 0, freeze: false }, saved.eyeSet || {}, UI.S.eyeSet || {});
if (!SHUTTERS.some(s => s === UI.S.camera.shutter)) UI.S.camera.shutter = 1 / 15;

/* parameters for BS.cameraMap (the Beamshot tab) from the camera settings; the white-balance reference is the beam's own spectrum */
UI.camParams = function (cam) {
  const S = UI.S; let spd = S.ff && S.ff.spdAll, ok = false;
  if (spd) { let t = 0; for (let i = 0; i < spd.length; i++) t += spd[i]; ok = t > 0; }
  if (!ok) spd = S.fl ? S.fl.spd : null;
  return { iso: cam.iso, shutter: cam.shutter, fnum: cam.fnum, wbKind: cam.wbKind, wbK: cam.wbK, ledSpd: spd, camKey: cam.camKey, tone: cam.tone, noise: cam.noise ? 1 : 0, vignette: cam.vignette, glare: cam.glare, exposureComp: cam.ev };
};
/* the shutter that puts a field of the given metered luminance at mid grey, snapped to the nearest standard speed */
UI.meterShutter = function (cam, Lp) {
  if (!(Lp > 0)) return cam.shutter;
  const t = 12.5 * cam.fnum * cam.fnum / (cam.iso * Lp); let best = SHUTTERS[0], bd = 1e9;
  for (const s of SHUTTERS) { const d = Math.abs(Math.log2(s / t)); if (d < bd) { bd = d; best = s; } }
  return best;
};
/* camera control grid, used by the Play and Beamshot tabs; returns {el, refresh()}. o.skip lists controls to leave out */
UI.camControls = function (cam, onChange, o) {
  o = o || {}; const skip = o.skip || [];
  const fire = () => { if (onChange) onChange(); };
  const cams = BS.D.spd.cameras, camOpts = Object.keys(cams).map(k => [k, cams[k].name]);
  const sel = (label, key, opts, conv, wide, after) => UI.sel(label, cam, key, opts, { wide, onChange: v => { cam[key] = conv ? conv(v) : v; if (after) after(); fire(); } });
  const c = {};
  c.camKey = sel('Camera', 'camKey', camOpts, null, true);
  c.iso = sel('ISO', 'iso', ISOS.map(v => [String(v), String(v)]), Number);
  c.shutter = sel('Shutter', 'shutter', SHUTTERS.map(v => [String(v), shutLabel(v)]), Number);
  c.fnum = sel('Aperture', 'fnum', FNUMS.map(v => [String(v), 'f/' + v]), Number);
  c.wbKind = sel('White balance', 'wbKind', [['led', 'LED light (as emitted)'], ['daylight', 'Daylight 5500 K'], ['tungsten', 'Tungsten 2856 K'], ['k', 'Custom (K)']], null, false, () => { c.wbK.hidden = cam.wbKind !== 'k'; });
  c.wbK = UI.num('White balance', cam, 'wbK', { unit: 'K', min: 1500, max: 12000, step: 100, onChange: v => { cam.wbK = v; fire(); } });
  c.tone = sel('Tone curve', 'tone', [['filmic', 'Filmic'], ['srgb', 'Plain sRGB'], ['linear', 'Linear (clips)']]);
  c.ev = UI.num('Exposure comp.', cam, 'ev', { unit: 'EV', min: -6, max: 6, step: 0.3, onChange: v => { cam.ev = v; fire(); } });
  c.vignette = UI.num('Vignetting', cam, 'vignette', { min: 0, max: 1, step: 0.05, onChange: v => { cam.vignette = v; fire(); } });
  c.glare = UI.num('Lens glare', cam, 'glare', { min: 0, max: 1, step: 0.1, onChange: v => { cam.glare = v; fire(); } });
  c.noise = UI.chk('Sensor noise', cam, 'noise', { onChange: fire });
  c.auto = UI.chk('Auto shutter', cam, 'auto', { title: 'Keep the shutter on the metered value as the light changes (aperture priority)', onChange: fire });
  c.wbK.hidden = cam.wbKind !== 'k';
  const keys = Object.keys(c).filter(k => !skip.includes(k));
  const el = h('div', { class: 'fgrid' }, keys.map(k => c[k]));
  const refresh = () => {
    for (const k of ['camKey', 'iso', 'shutter', 'fnum', 'wbKind', 'tone']) if (keys.includes(k)) c[k].select.value = String(cam[k]);
    for (const k of ['wbK', 'ev', 'vignette', 'glare']) c[k].refresh();
    c.noise.querySelector('input').checked = !!cam.noise; c.auto.querySelector('input').checked = !!cam.auto; c.wbK.hidden = cam.wbKind !== 'k';
  };
  return { el, refresh };
};
/* store the Play settings (view, field of view, HUD, air, picture size, camera, eye options) in this browser */
UI.savePrefs = function () {
  const A = UI.aim; if (!A) return;
  UI.store.set('playprefs', { view: A.view, vfov: A.vfov, hud: A.hud, haze: A.haze, res: A.res, camera: UI.S.camera, eyeSet: UI.S.eyeSet });
};

/* ---------------- false colour for the light meter view (also used by the Beamshot tab) ---------------- */
const PAL = (function () {
  const stops = [[0, 0, 0, 4], [.14, 27, 12, 65], [.28, 74, 12, 107], [.42, 120, 28, 109], [.56, 165, 44, 96], [.70, 207, 68, 70], [.82, 237, 105, 37], [.92, 251, 155, 6], [.97, 247, 209, 61], [1, 252, 255, 164]];
  const lut = new Uint8Array(768), rgba = new Uint8Array(1024);
  for (let i = 0; i < 256; i++) {
    const t = i / 255; let k = 1; while (k < stops.length - 1 && stops[k][0] < t) k++;
    const a = stops[k - 1], b = stops[k], u = (t - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) { lut[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * u; rgba[i * 4 + c] = lut[i * 3 + c]; } rgba[i * 4 + 3] = 255;
  }
  return { lut, rgba, css: stops.map(s => 'rgb(' + s[1] + ',' + s[2] + ',' + s[3] + ') ' + Math.round(s[0] * 100) + '%').join(',') };
})();
const LMIN = -3, LMAX = 3;
function meterMap(buf) {
  const ch = buf.ch, out = buf.out, n = buf.W * buf.H, k = 255 / (LMAX - LMIN), lut = PAL.lut;
  for (let p = 0; p < n; p++) {
    const Y = ch[p * CH + 1]; let i = Y > 1e-9 ? Math.round((Math.log10(Y) - LMIN) * k) : 0; if (i < 0) i = 0; else if (i > 255) i = 255;
    out[p * 4] = lut[i * 3]; out[p * 4 + 1] = lut[i * 3 + 1]; out[p * 4 + 2] = lut[i * 3 + 2]; out[p * 4 + 3] = 255;
  }
  return out;
}
UI.meterMap = meterMap; UI.meterLegend = { css: PAL.css, lmin: LMIN, lmax: LMAX };

/* ---------------- state ---------------- */
const A = UI.aim = {
  pos: [0, 1.6, 0], eyeH: 1.6, yaw: 0, pitch: 0, vfov: clamp(+saved.vfov || 55, 15, 90),
  mode: 'hand', on: true, fixed: null,
  view: VIEWS.some(v => v[0] === saved.view) ? saved.view : 'eye',
  haze: UI.HAZES.some(x => x[0] === saved.haze) ? saved.haze : 'none',
  res: ['auto', 'fast', 'sharp'].includes(saved.res) ? saved.res : 'auto', hud: saved.hud !== false,
  keys: {}, eye: BS.makeEye(), gl: null, canvas: null, sc: null, scKey: '', ready: false, running: false, raf: 0, last: 0, lastHud: 0, lastCmp: 0, lastRa: NaN,
  ft: 0, scale: 1, frames: 0, adaptT: 0, okFor: 0, errors: 0, ambDirty: true, sizeDirty: true, slotsStale: false, geo: null, pr: null, lp: null, f: [0, 0, 1], ra: NaN, failed: false,
  tuning: false, tuneSkip: false, minScale: 0.4, maxPx: 1.3e6, rec: null, locked: false, lockOk: null, pad: ''
};
A.eye.reset('dark');
Object.defineProperty(A, 'level', { get() { const s = UI.slot(); return s ? s.level : 1; } });
const E = {}, M = {}, Y = {}, Pn = { mode: 'linear', all: false, dirty: true, mk: -1 }, C = { rows: [] };
const rec = { t: 0, nx: 0, ny: 0, nz: 0, mat: 0 };

/* ---------------- small helpers ---------------- */
const setText = (el, t) => { if (el && el._t !== t) { el._t = t; el.textContent = t; } };
const thousands = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const minus = s => s.replace('-', '\u2212');
function luxText(v) {
  if (!isFinite(v)) return '–'; if (v <= 0) return '0';
  if (v >= 1000) return thousands(v); if (v >= 100) return v.toFixed(0); if (v >= 10) return v.toFixed(1); if (v >= 1) return v.toFixed(2); if (v >= 0.01) return v.toFixed(3);
  return v.toExponential(1);
}
const cctText = (cct, duv) => !isFinite(cct) ? '–' : (Math.abs(duv) > 0.05 ? '~' : '') + thousands(cct >= 10000 ? Math.round(cct / 100) * 100 : Math.round(cct / 10) * 10) + ' K';
const duvText = d => !isFinite(d) ? '–' : (d >= 0 ? '+' : '\u2212') + Math.abs(d).toFixed(4);
const lumText = v => !isFinite(v) ? '–' : v >= 1000 ? thousands(v) : v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v >= 0.01 ? v.toFixed(3) : v > 0 ? v.toExponential(1) : '0';
function lightRGB(x, y) {
  if (!(y > 0)) return 'transparent';
  const rgb = BS.xyz2rgb(x / y, 1, (1 - x - y) / y).map(v => Math.max(0, v)), m = Math.max(rgb[0], rgb[1], rgb[2], 1e-6);
  return 'rgb(' + rgb.map(v => Math.round(255 * BS.srgbEncode(v / m))).join(',') + ')';
}
const ambNow = () => { const S = UI.S; return { key: S.ambient, lux: S.ambientLux === null || S.ambientLux === undefined ? (BS.AMBIENTS[S.ambient] || { lux: 0 }).lux : S.ambientLux }; };
const focusScreen = () => { if (A.screen) A.screen.focus({ preventScroll: true }); };

/* ---------------- scene, light, pose ---------------- */
function buildScene(resetPose) {
  const S = UI.S;
  A.sc = BS.makeScene(S.scene, UI.slotOverrides(S.scene)); A.scKey = S.scene;
  if (A.gl) A.gl.setScene(A.sc);
  if (resetPose) {
    const st = A.sc.start; A.pos = st.pos.slice(); A.eyeH = st.pos[1]; A.yaw = st.yaw; A.pitch = st.pitch; A.fixed = null;
    if (A.mode === 'fixed') A.setMode('hand');
  }
  A.ambDirty = true;
}
/* change the test scene, move to its start position and set its usual ambient light */
A.setScene = function (key) {
  const S = UI.S; S.scene = key; buildScene(true);
  S.ambient = A.sc.ambientKey || 'none'; S.ambientLux = null; A.ambDirty = true; syncScene(); UI.store.set('scene', key);
};
/* set the ambient light preset and, optionally, its illuminance in lux */
A.setAmbient = function (key, lux) { const S = UI.S; S.ambient = key; S.ambientLux = lux === undefined ? null : lux; A.ambDirty = true; };
/* switch between a light in the hand ("hand") and a light put down in the scene ("fixed") */
A.setMode = function (m) {
  if (m === 'fixed' && !A.fixed) { const lp = lightPose('hand'); A.fixed = { O: lp.O, fwd: lp.fwd }; }
  A.mode = m; if (A.modeSeg) A.modeSeg.set(m);
};
/* switch the flashlight on or off */
A.setOn = function (on) { A.on = !!on; if (A.onChk) A.onChk.querySelector('input').checked = A.on; if (A.hotbar) A.hotbar.classList.toggle('off', !A.on); if (A.pwBtn) A.pwBtn.setAttribute('aria-pressed', String(A.on)); };
/* change what the picture shows: the eye, a camera or the light meter */
A.setView = function (v) { A.view = v; if (A.viewSeg) A.viewSeg.set(v); syncView(); UI.savePrefs(); };
/* choose the air: clear or one of the haze presets */
A.setHaze = function (k) { A.haze = k; if (A.airSel) A.airSel.select.value = k; UI.savePrefs(); };
/* go back to the start position of the scene */
A.resetPose = function () { const st = A.sc.start; A.pos = st.pos.slice(); A.eyeH = st.pos[1]; A.yaw = st.yaw; A.pitch = st.pitch; };
/* put the light down where it is (switches to the "fixed" mode) */
A.placeLight = function () { const lp = lightPose('hand'); A.fixed = { O: lp.O, fwd: lp.fwd }; A.setMode('fixed'); UI.toast('Light placed here. Walk away and look back at it.'); };
/* point the placed light at the spot under the cross-hair */
A.aimFixedAtCrosshair = function () {
  if (!A.fixed) return; const f = camFwd(); let d = 400;
  if (A.sc.hit(A.pos[0], A.pos[1], A.pos[2], f[0], f[1], f[2], 1e9, rec)) d = Math.max(0.5, rec.t);
  const T = [A.pos[0] + f[0] * d, A.pos[1] + f[1] * d, A.pos[2] + f[2] * d], O = A.fixed.O, v = [T[0] - O[0], T[1] - O[1], T[2] - O[2]], l = Math.hypot(v[0], v[1], v[2]) || 1;
  A.fixed.fwd = [v[0] / l, v[1] / l, v[2] / l];
};
/* brighter (+1) or dimmer (-1) by one output step */
A.stepLevel = function (dir) {
  const s = UI.slot(); if (!s) return; const L = UI.LEVELS.map(x => x[1]); let t;
  if (dir > 0) { t = L.filter(v => v > s.level * 1.05).pop(); if (t === undefined) t = L[0]; }
  else { t = L.filter(v => v < s.level / 1.05)[0]; if (t === undefined) t = L[L.length - 1]; }
  UI.setLevel(s, t);
};
function camFwd() { const cp = Math.cos(A.pitch); return [Math.sin(A.yaw) * cp, Math.sin(A.pitch), Math.cos(A.yaw) * cp]; }
/* what the cross-hair touches this frame */
function aimRay() {
  const f = A.f = camFwd(), p = A.pos;
  if (A.sc.hit(p[0], p[1], p[2], f[0], f[1], f[2], 1e9, rec)) {
    let n = [rec.nx, rec.ny, rec.nz]; if (n[0] * f[0] + n[1] * f[1] + n[2] * f[2] > 0) n = [-n[0], -n[1], -n[2]];
    A.pr = { t: rec.t, P: [p[0] + f[0] * rec.t, p[1] + f[1] * rec.t, p[2] + f[2] * rec.t], n, mat: rec.mat, name: A.sc.mats[rec.mat].name };
  } else A.pr = null;
}
/* where the light is and where it points, for the three ways of holding it */
function lightPose(mode) {
  mode = mode || A.mode;
  const f = A.f, p = A.pos, sy = Math.sin(A.yaw), cy = Math.cos(A.yaw);
  if (mode === 'fixed' && A.fixed) return { O: A.fixed.O.slice(), fwd: A.fixed.fwd.slice() };
  if (mode === 'head') return { O: [p[0] + f[0] * 0.08, p[1] + 0.07 + f[1] * 0.08, p[2] + f[2] * 0.08], fwd: f.slice() };
  const O = [p[0] + cy * 0.22 + sy * 0.30, Math.max(0.03, p[1] - 0.38), p[2] - sy * 0.22 + cy * 0.30];
  const d = A.pr ? clamp(A.pr.t, 1.5, 400) : 400;
  const v = [p[0] + f[0] * d - O[0], p[1] + f[1] * d - O[1], p[2] + f[2] * d - O[2]], l = Math.hypot(v[0], v[1], v[2]) || 1;
  return { O, fwd: [v[0] / l, v[1] / l, v[2] / l] };
}
/* everything the Beamshot tab needs to repeat this view */
A.pose = function () {
  const S = UI.S, sl = UI.slot(); aimRay(); const lp = lightPose();
  return { scene: S.scene, ambient: S.ambient, lux: S.ambientLux, haze: A.haze, camera: { pos: A.pos.slice(), yaw: A.yaw, pitch: A.pitch, vfov: A.vfov },
    light: { O: lp.O.slice(), fwd: lp.fwd.slice(), up: [0, 1, 0], on: A.on, level: sl ? sl.level : 1 }, view: A.view, eye: A.eye.state ? A.eye.state() : { Bc: A.eye.Bc, Br: A.eye.Br, Lc: A.eye.Lc, Lr: A.eye.Lr } };
};
/* a copy of the picture as a 2D canvas (the view is drawn again first, because a graphics canvas is only readable straight after drawing) */
A.snapshot = function () {
  if (!A.gl || A.gl.lost || !A.sc) return null;
  try { aimRay(); A.lp = lightPose(); drawGL(performance.now()); return A.gl.snapshot(); } catch (e) { console.error('snapshot', e); return null; }
};

/* ---------------- walking ---------------- */
const MARGIN = 0.45;
function freeRun(ux, uz, len) {
  const p = A.pos, sc = A.sc; let free = len;
  const hs = [p[1], Math.min(0.6, p[1]), Math.min(0.25, p[1])];
  for (let i = 0; i < hs.length; i++) if (sc.hit(p[0], hs[i], p[2], ux, 0, uz, len + MARGIN, rec)) free = Math.min(free, Math.max(0, rec.t - MARGIN));
  return free;
}
function slide(dx, dz) {                       /* one axis at a time, so a wall is slid along instead of stopping the walk */
  let moved = false;
  for (let ax = 0; ax < 2; ax++) {
    const d = ax === 0 ? dx : dz, len = Math.abs(d); if (len < 1e-9) continue;
    const s = Math.sign(d), free = freeRun(ax === 0 ? s : 0, ax === 1 ? s : 0, len);
    if (free > 1e-6) { A.pos[ax === 0 ? 0 : 2] += s * free; moved = true; }
  }
  return moved;
}
/* a controller: left stick walks, right stick looks, A light on/off, LB/RB switch light, triggers change the output, Y view, X previous light, Start beamshot */
const padPrev = [];
function readPad(dt) {
  if (!navigator.getGamepads) return;
  let p = null; try { const l = navigator.getGamepads(); for (const g of l) if (g && g.connected) { p = g; break; } } catch (e) { return; }
  if (!p) { if (A.pad) A.pad = ''; return; }
  if (A.pad !== p.id) { A.pad = p.id; UI.toast('Controller connected'); }
  const dz = v => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84, ax = i => dz(p.axes[i] || 0), b = i => !!(p.buttons[i] && p.buttons[i].pressed), edge = i => b(i) && !padPrev[i];
  const lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
  if (lx || ly) { const sp = 3 * (b(10) ? 4 : 1) * dt, sy = Math.sin(A.yaw), cy = Math.cos(A.yaw), fz = -ly; slide((sy * fz + cy * lx) * sp, (cy * fz - sy * lx) * sp); }
  if (rx || ry) { const kk = 2.2 * dt * (A.vfov / 55); A.yaw += rx * kk; A.pitch = clamp(A.pitch - ry * kk, -1.45, 1.45); }
  if (b(12)) A.eyeH = clamp(A.eyeH + 0.8 * dt, 0.25, 2.5); if (b(13)) A.eyeH = clamp(A.eyeH - 0.8 * dt, 0.25, 2.5);
  if (edge(0)) A.setOn(!A.on); if (edge(4)) UI.selectSlot((UI.active + UI.slots.length - 1) % UI.slots.length); if (edge(5)) UI.selectSlot((UI.active + 1) % UI.slots.length);
  if (edge(2)) UI.swapSlot(); if (edge(6)) A.stepLevel(-1); if (edge(7)) A.stepLevel(1);
  if (edge(3)) A.setView(A.view === 'eye' ? 'camera' : A.view === 'camera' ? 'meter' : 'eye'); if (edge(9)) beamshot();
  for (let i = 0; i < p.buttons.length; i++) padPrev[i] = b(i);
}
function applyInput(dt) {
  readPad(dt);
  const k = A.keys;
  if (k.left) A.yaw -= 1.5 * dt; if (k.right) A.yaw += 1.5 * dt;
  if (k.up) A.pitch = clamp(A.pitch + 1.1 * dt, -1.45, 1.45); if (k.down) A.pitch = clamp(A.pitch - 1.1 * dt, -1.45, 1.45);
  const fz = (k.w ? 1 : 0) - (k.s ? 1 : 0), rx = (k.d ? 1 : 0) - (k.a ? 1 : 0);
  if (fz || rx) {
    const l = Math.hypot(fz, rx), sp = 3 * (k.shift ? 4 : 1) * (k.slow ? 0.25 : 1) * dt / l, sy = Math.sin(A.yaw), cy = Math.cos(A.yaw);
    slide((sy * fz + cy * rx) * sp, (cy * fz - sy * rx) * sp);
  }
  const ud = (k.e ? 1 : 0) - (k.q ? 1 : 0);
  if (ud) A.eyeH = clamp(A.eyeH + ud * 0.8 * dt * (k.slow ? 0.25 : 1), 0.25, 2.5);
  A.pos[1] = A.eyeH;
}

/* ---------------- the graphics card ---------------- */
function showFail(msg) {
  A.failed = true; if (E.fail) { E.fail.hidden = false; setText(E.failMsg, msg); }
  if (A.screen) A.screen.classList.add('failed');
}
function initGL() {
  const pr = window.BSGL && window.BSGL.probe ? window.BSGL.probe() : { ok: false, reason: 'The graphics module is missing.' };
  A.probeInfo = pr;
  if (!pr.ok) { showFail(pr.reason || 'The live view needs WebGL2.'); return false; }
  /* the quality measured for this device (or defaults until the hardware check has run); the hardware check refines it on first start */
  const rec = UI.hw && UI.hw.rec ? UI.hw.rec(pr) : null;
  A.rec = rec; A.maxPx = rec ? rec.maxPixels : pr.software ? 5e5 : 1.3e6; A.minScale = rec ? rec.minScale : pr.software ? 0.25 : 0.4;
  try { const t0 = performance.now(); A.gl = new window.BSGL.View(A.canvas, { maxPixels: A.pxCap(), shadowSize: rec ? rec.shadowSize : pr.software ? 1024 : 2048 }); A.buildMs = performance.now() - t0; }
  catch (e) { console.error(e); showFail('The live view could not start: ' + e.message); return false; }
  A.gl.setPalette(PAL.rgba);
  A.gl.onlost = () => { setText(E.status, 'Graphics reset, restoring…'); };
  A.gl.onrestored = () => { A.gl.setPalette(PAL.rgba); A.gl.setScene(A.sc); A.gl.model = null; A.ambDirty = true; A.sizeDirty = true; setText(E.status, ''); };
  A.gl.onerror = e => showFail('The graphics driver reset and could not be restored: ' + (e && e.message ? e.message : e));
  A.scale = A.startScale(); A.gl.setScale(A.scale);
  return true;
}
/* the most pixels the picture may have: the measured cap, or more in Sharp mode on a real graphics card */
A.pxCap = function () { const sw = A.probeInfo && A.probeInfo.software; return A.res === 'sharp' && !sw ? Math.max(A.maxPx, 2.4e6) : A.maxPx; };
/* the picture scale to start from: the recommendation of the hardware check or a default, changed by the Picture setting */
A.startScale = function () {
  const base = A.rec ? A.rec.scale : A.probeInfo && A.probeInfo.software ? 0.4 : 0.7;
  return A.res === 'sharp' ? 1 : A.res === 'fast' ? Math.min(base, 0.6) : base;
};
function sizeCanvas() {
  A.sizeDirty = false; const cv = A.canvas, w = cv.clientWidth, hh = cv.clientHeight; if (!A.gl || w < 8 || hh < 8) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5), cap = A.pxCap(); let cw = w * dpr, ch = hh * dpr; const k = Math.min(1, Math.sqrt(cap / (cw * ch)));
  A.gl.maxPixels = cap; A.gl.resize(cw * k, ch * k); A.gl.setScale(A.scale); A.cs = [cw * k, ch * k];
}
/* the white of a manual white balance as [X/Y, 1, Z/Y] */
const whiteCache = {};
function whiteFor(cam) {
  if (cam.wbKind === 'led') return undefined;
  const key = cam.wbKind === 'k' ? 'k' + Math.round(cam.wbK) : cam.wbKind; if (whiteCache[key]) return whiteCache[key];
  const K = cam.wbKind === 'daylight' ? 5500 : cam.wbKind === 'tungsten' ? 2856 : clamp(+cam.wbK || 5500, 1500, 12000);
  const t = BS.xyzOf(cam.wbKind === 'tungsten' || K < 4000 ? BS.blackbody(K) : BS.daylightSpd(K));
  return (whiteCache[key] = [t[0] / t[1], 1, t[2] / t[1]]);
}
function drawGL(now) {
  const S = UI.S, slot = UI.slot(), model = slot && slot.model, gl = A.gl, es = S.eyeSet, cam = S.camera, lp = A.lp;
  if (model && gl.model !== model) gl.setBeam(model);
  const hz = UI.HAZES.find(x => x[0] === A.haze);
  A.eye.P.glare = es.glare ? 1 : 0; A.eye.P.noise = es.noise ? BS.EYE_DEFAULTS.noise : 0;
  return gl.render({
    cam: { pos: A.pos, yaw: A.yaw, pitch: A.pitch, vfov: A.vfov },
    light: { O: lp.O, fwd: lp.fwd, up: [0, 1, 0], on: A.on && !!model, lumens: slot ? UI.slotLumens(slot) : 0, lamp: A.mode !== 'head', stand: A.mode === 'fixed' },
    haze: hz && hz[2] ? { sigma: hz[2].sigma, g: hz[2].g, albedo: hz[2].albedo } : null,
    view: A.view, eye: A.eye, glare: es.glare, noise: es.noise, exposure: Math.pow(2, es.ev),
    camera: { iso: cam.iso, shutter: cam.shutter, fnum: cam.fnum, ev: cam.ev, tone: cam.tone, vignette: cam.vignette, noise: cam.noise, glare: cam.glare, white: whiteFor(cam) },
    meter: { lo: LMIN, hi: LMAX }, time: now / 1000, stats: true
  });
}

/* ---------------- the frame loop ---------------- */
function frame(now) {
  const S = UI.S, raw = (now - A.last) / 1000; A.last = now;
  const dt = clamp(raw, 0, 0.1);
  if (raw > 0) A.ft = A.ft ? A.ft * 0.92 + raw * 1000 * 0.08 : raw * 1000;
  applyInput(dt); aimRay(); A.lp = lightPose();
  if (A.sizeDirty) sizeCanvas();
  if (A.ambDirty) { A.gl.setAmbient(S.ambient, S.ambientLux === null ? undefined : S.ambientLux); A.ambDirty = false; }
  if (A.gl.lost) return;
  drawGL(now);
  const vs = A.gl.stats;
  if (vs && !S.eyeSet.freeze && isFinite(vs.Lp) && isFinite(vs.Ls)) A.eye.update(dt, S.eyeSet.speed, vs.Lp, vs.Ls, vs.white);
  A.frames++; adaptScale(raw * 1000);
  if (now - A.lastHud > 100) { A.lastHud = now; hudTick(now); }
}
function loop() {
  A.raf = 0; if (!A.running) return;
  A.raf = requestAnimationFrame(loop);
  try { frame(performance.now()); A.errors = 0; } catch (e) {
    console.error(e);
    if (++A.errors > 3) { A.running = false; cancelAnimationFrame(A.raf); A.raf = 0; showFail('The live view stopped: ' + e.message); UI.toast('Live view stopped: ' + e.message); }
  }
}
/* keep the frame rate near the display's by changing how many pixels the heavy passes draw */
function adaptScale(ms) {
  if (A.frames < 40 || A.res !== 'auto') return;
  A.adaptT += ms; if (A.adaptT < 600) return;
  const slow = A.ft > 23, fast = A.ft < 18.8; A.adaptT = 0;
  if (slow && A.scale > A.minScale) { A.scale = Math.max(A.minScale, A.scale * 0.87); A.okFor = 0; A.gl.setScale(A.scale); }
  else if (fast && A.scale < 1) { A.okFor += 0.6; if (A.okFor >= 3) { A.okFor = 0; A.scale = Math.min(1, A.scale * 1.1); A.gl.setScale(A.scale); } }
  else if (!fast) A.okFor = 0;
}
/* apply the Picture setting (Auto, Fast or Sharp) */
A.applyRes = function () {
  if (!A.gl) return;
  A.scale = A.res === 'auto' ? (A.rec ? A.rec.scale : A.scale) : A.startScale(); A.gl.setScale(A.scale); A.okFor = 0; A.sizeDirty = true; UI.savePrefs(); UI.emit('res');
};
/* use a recommendation from the hardware check */
A.applyRec = function (rec) {
  if (!rec || !A.gl) return;
  A.rec = rec; A.maxPx = rec.maxPixels; A.minScale = rec.minScale;
  A.scale = A.startScale(); A.gl.setScale(A.scale); A.sizeDirty = true; A.okFor = 0; A.adaptT = 0; A.frames = 0;
};
/* show the progress of the speed test on the start screen */
A.tuneProgress = function (label, frac) { if (!E.tune) return; setText(E.tuneStep, label); if (E.tuneBar) E.tuneBar.style.width = Math.round(100 * clamp(frac, 0, 1)) + '%'; };
/* the size the speed test draws at: the real picture if it is on screen, otherwise the last size used */
A.benchSize = function () {
  const cv = A.canvas, w = cv.clientWidth, hh = cv.clientHeight;
  if (w >= 8 && hh >= 8) { const dpr = Math.min(window.devicePixelRatio || 1, 1.5), cap = A.pxCap(), k = Math.min(1, Math.sqrt(cap / (w * dpr * hh * dpr))); return [w * dpr * k, hh * dpr * k]; }
  return A.cs || [1120, 630];
};
/* number of pixels that the speed test draws */
A.benchPixels = function () { const s = A.benchSize(); return s[0] * s[1]; };
function syncFinish() { const g = A.gl.gl; if (!A._px) A._px = new Uint8Array(4); g.bindFramebuffer(g.FRAMEBUFFER, null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, A._px); }
/* time the real scene at several render scales. Returns [{scale, ms, fps}] */
A.benchPoints = async function (o) {
  o = o || {};
  if (!A.ready || !A.gl || A.gl.lost) return [];
  const gl = A.gl, sc0 = A.scale; A.running = false; if (A.raf) { cancelAnimationFrame(A.raf); A.raf = 0; } A.tuning = true;
  try {
    aimRay(); A.lp = lightPose(); if (A.ambDirty) { gl.setAmbient(UI.S.ambient, UI.S.ambientLux === null ? undefined : UI.S.ambientLux); A.ambDirty = false; }
    const sz = A.benchSize(); gl.maxPixels = A.pxCap(); gl.resize(sz[0], sz[1]);
    const sw = A.probeInfo && A.probeInfo.software;
    return await BSHW.benchScales({ scales: sw ? [0.25, 0.4, 0.55] : [0.25, 0.4, 0.55, 0.7, 0.85, 1], cancelled: () => A.tuneSkip, render: (s, i) => { gl.setScale(s); drawGL(performance.now() + i * 16.7); }, finish: syncFinish, onPoint: o.onPoint });
  } finally { A.scale = sc0; gl.setScale(sc0); A.tuning = false; A.sizeDirty = true; if (UI.current === 'play' && !A.tuneBusy) startLoop(); }
};
/* tests that need the real view: shaders built, a frame drawn, the eye model fed, a picture that is not empty */
A.selfTest = async function () {
  const out = [], add = (id, label, ok, detail, ms) => out.push({ id, label, ok, detail, ms: ms === undefined ? null : Math.round(ms * 10) / 10 });
  if (!A.ready || !A.gl) { add('view', 'The game view', false, 'The live view did not start.'); return out; }
  const gl = A.gl, g = gl.gl;
  add('shaders', 'The game’s shaders build and link', !gl.lost, gl.lost ? 'The graphics context was lost.' : 'Built in ' + Math.round(A.buildMs || 0) + ' ms.', A.buildMs || 0);
  const t0 = performance.now();
  try {
    aimRay(); A.lp = lightPose(); if (A.ambDirty) { gl.setAmbient(UI.S.ambient, UI.S.ambientLux === null ? undefined : UI.S.ambientLux); A.ambDirty = false; }
    const sz = A.benchSize(); gl.maxPixels = A.pxCap(); gl.resize(sz[0], sz[1]); gl.setScale(0.5);
    while (g.getError() !== g.NO_ERROR) { /* clear old errors */ }
    drawGL(performance.now()); syncFinish(); const err = g.getError();
    add('frame', 'A test frame draws', err === g.NO_ERROR, err === g.NO_ERROR ? 'Scene, shadows, haze and the eye pass all ran without a graphics error.' : 'The graphics driver reported error ' + err + '.', performance.now() - t0);
  } catch (e) { add('frame', 'A test frame draws', false, 'The frame failed: ' + (e && e.message || e), performance.now() - t0); }
  const t1 = performance.now(); let st = null;
  for (let i = 0; i < 30; i++) { drawGL(performance.now()); await BSHW.sleep(25); if (gl.stats && isFinite(gl.stats.Lp)) { st = gl.stats; break; } }
  add('stats', 'The eye model can read the picture', !!st, st ? 'Scene luminance read back: centre ' + (st.centre && isFinite(st.centre.Y) ? st.centre.Y.toPrecision(3) + ' cd/m²' : 'n/a') + '.' : 'No luminance reading arrived. Your eyes would not adapt.', performance.now() - t1);
  try {
    const c = A.snapshot(); let mx = 0;
    if (c) { const t = document.createElement('canvas'); t.width = 48; t.height = 27; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 48, 27); const d = x.getImageData(0, 0, 48, 27).data; for (let i = 0; i < d.length; i += 4) mx = Math.max(mx, d[i], d[i + 1], d[i + 2]); }
    add('pixels', 'The picture shows something', mx > 12 ? true : 'warn', mx > 12 ? 'The picture has light and shade (brightest pixel ' + mx + ' of 255).' : 'The picture came out black. Is the light off, or is the driver returning empty frames?');
  } catch (e) { add('pixels', 'The picture shows something', 'warn', 'Could not read the picture back: ' + (e && e.message || e)); }
  A.scale = A.startScale(); gl.setScale(A.scale); A.sizeDirty = true;
  return out;
};

/* ---------------- instruments ---------------- */
/* geometry of the cross-hair point as seen from the light: angle off the beam axis, distance, angle of incidence, shadow test */
function geometry(pr, lp) {
  const O = lp.O, v = [pr.P[0] - O[0], pr.P[1] - O[1], pr.P[2] - O[2]], d = Math.hypot(v[0], v[1], v[2]); if (d < 1e-3) return null;
  const u = [v[0] / d, v[1] / d, v[2] / d], th = Math.acos(clamp(u[0] * lp.fwd[0] + u[1] * lp.fwd[1] + u[2] * lp.fwd[2], -1, 1)) / DEG, n = pr.n, cosI = -(u[0] * n[0] + u[1] * n[1] + u[2] * n[2]);
  let lit = cosI > 0;
  if (lit) lit = !A.sc.occluded(pr.P[0] + n[0] * 0.004, pr.P[1] + n[1] * 0.004, pr.P[2] + n[2] * 0.004, -u[0], -u[1], -u[2], Math.max(0, d - 0.012));
  return { th, d, cosI, lit, ny: n[1] };
}
const BLEACH_OK = 0.01358, TAU_REG = 400;      /* rod bleach below this lifts the threshold by less than 0.3 log units; rod regeneration time constant in the dark */
function recovery(st) { return st.bleachRod > BLEACH_OK ? TAU_REG * Math.log(st.bleachRod / BLEACH_OK) / Math.max(1, UI.S.eyeSet.speed) : 0; }
function hudTick(now) {
  const S = UI.S, slot = UI.slot(), st = A.eye.status(), vs = A.gl && A.gl.stats, pr = A.pr, lp = A.lp, model = slot && slot.model;
  const geo = pr && lp ? geometry(pr, lp) : null; A.geo = geo;
  const geoOn = geo ? (A.on ? geo : Object.assign({}, geo, { lit: false })) : null, amb = ambNow();
  /* ---- light meter ---- */
  const wantRa = now - A.lastRa > 600 || (slot && A.raSlot !== slot.id);
  const m = geoOn && model ? UI.measure(slot, geoOn, amb, wantRa) : null;
  if (m && wantRa) { A.lastRa = now; A.ra = m.ra; A.raSlot = slot.id; }   /* the 600 ms only count once a reading exists, and a new light is measured at once */
  const surfY = vs && vs.centre ? vs.centre.Y : NaN;
  if (m) {
    setText(E.lux, luxText(m.E)); setText(E.cct, cctText(m.cct, m.duv)); setText(E.duv, 'Duv ' + duvText(m.duv));
    setText(M.lux, luxText(m.E)); setText(M.cct, cctText(m.cct, m.duv)); setText(M.duv, duvText(m.duv)); setText(M.ra, isFinite(A.ra) ? Math.round(A.ra) + '' : 'n/a'); setText(M.sp, isFinite(m.sp) ? m.sp.toFixed(2) : '–');
    setText(M.lum, lumText(surfY) + ' cd/m²');
    setText(M.mix, m.Eb > 0 ? 'Beam ' + luxText(m.Eb) + ' lx + surroundings ' + luxText(m.Ea) + ' lx' : (A.on ? 'Not lit by the beam here (shadow or turned away). Surroundings ' + luxText(m.Ea) + ' lx.' : 'Light off. Surroundings ' + luxText(m.Ea) + ' lx.'));
    M.swatch.style.background = lightRGB(m.x, m.y);
  } else {
    const none = !geo ? 'open sky' : '…';
    for (const k of ['lux', 'cct', 'duv']) { setText(E[k], '–'); } setText(E.duv, 'Duv –');
    for (const k of ['lux', 'cct', 'duv', 'ra', 'sp']) setText(M[k], '–'); setText(M.lum, lumText(surfY) + ' cd/m²'); setText(M.mix, model ? 'Aim at a surface to read it (' + none + ').' : 'Tracing the beam…'); M.swatch.style.background = 'transparent';
  }
  setText(E.aim, pr ? UI.fmt(pr.t, pr.t < 10 ? 2 : 1) + ' m · ' + pr.name : (A.on ? 'Aim: open sky' : 'Light off'));
  setText(M.where, pr ? 'At the cross-hair: ' + UI.fmt(pr.t, pr.t < 10 ? 2 : 1) + ' m away, ' + pr.name + (geo && A.on ? ', ' + UI.fmt(geo.th, 1) + '° off the beam axis' : '') : 'The cross-hair points at open sky.');
  /* ---- eyes ---- */
  const lost = Math.log10(Math.max(1e-9, st.thresholdRod / st.thresholdRodDark)), pct = clamp(st.darkAdapt, 0, 1);
  const tg = vs && vs.centre ? { Yt: vs.centre.Y, St: vs.centre.S, Lfg: vs.fg ? vs.fg.Y : vs.mean.Y } : null;
  const vis = tg ? Math.max(tg.Yt / st.thresholdCone, st.mesopic * tg.St / st.thresholdRod) : NaN, ratio = tg ? tg.Lfg / Math.max(1e-6, tg.Yt) : NaN, rc = recovery(st);
  const col = pct > 0.8 ? '#4cc790' : pct > 0.4 ? '#e5b84a' : '#e5654a';
  setText(E.nvPct, Math.round(100 * pct) + ' %'); E.nvBar.style.width = (100 * pct).toFixed(0) + '%'; E.nvBar.style.background = col;
  setText(Y.pct, Math.round(100 * pct) + ' %'); Y.bar.style.width = (100 * pct).toFixed(0) + '%'; Y.bar.style.background = col;
  setText(Y.lost, lost < 0.05 ? 'Fully dark adapted' : 'Lost ' + UI.fmt(lost, 1) + ' log units, ' + UI.fmt(Math.pow(10, lost), lost < 1 ? 1 : 0) + '× less sensitive');
  setText(Y.adapt, 'Adapted to ' + lumText(st.adaptC) + ' cd/m² · pupil ' + UI.fmt(BS.pupilDiameter(Math.max(st.adaptC, 1e-4)), 1) + ' mm');
  setText(Y.bleach, 'Pigment bleached: ' + UI.fmt(100 * st.bleachRod, 1) + ' % rods, ' + UI.fmt(100 * st.bleachCone, 1) + ' % cones');
  setText(Y.target, tg ? 'Target ' + lumText(tg.Yt) + ' cd/m² · ' + (vis >= 1000 ? 'far above your threshold' : vis >= 1 ? UI.fmt(vis, vis < 10 ? 1 : 0) + '× above your threshold' : 'below your threshold (' + UI.fmt(vis, 2) + '×)') : 'Target –');
  setText(Y.spill, tg ? 'Foreground ' + lumText(tg.Lfg) + ' cd/m² (' + (ratio >= 10 ? UI.fmt(ratio, 0) : UI.fmt(ratio, 1)) + '× the target)' : 'Foreground –');
  setText(Y.rec, rc <= 0 ? 'Night vision is intact.' : (A.on ? 'With the light off it would take about ' : 'Recovering: about ') + UI.dur(rc) + (S.eyeSet.speed > 1 ? ' here (' + UI.dur(rc * S.eyeSet.speed) + ' in real time).' : '.'));
  let msg = '';
  if (!model) msg = 'Tracing the beam…';
  else if (A.on && lost > 2) msg = 'Blinded: ' + UI.fmt(lost, 1) + ' log units of night vision lost. Look away or switch the light off.';
  else if (A.on && tg && ratio > 8 && vis < 3) msg = 'Spill near you is masking the far target.';
  else if (lost > 1) msg = A.on ? 'Night vision is reduced. Switch the light off and wait.' : 'Night vision is recovering.';
  else if (pr && pr.t < 0.8 && A.on) msg = 'Very close to the light: the near field is only approximate here.';
  setText(E.msg, msg); E.msg.hidden = !msg; setText(Y.msg, msg); Y.msg.hidden = !msg || A.view === 'meter';
  setText(E.status, A.gl && A.gl.lost ? 'Graphics reset, restoring…' : '');
  setText(E.fps, ({ eye: 'Eye', camera: 'Camera', meter: 'Meter' })[A.view] + ' · ' + (A.ft > 0 ? Math.round(1000 / A.ft) : 0) + ' fps' + (A.scale < 0.97 ? ' · ' + Math.round(A.scale * 100) + ' % res' : ''));
  /* auto shutter for the camera view */
  if (A.view === 'camera' && S.camera.auto && vs && isFinite(vs.Lp)) { const t = UI.meterShutter(S.camera, vs.Lp); if (t !== S.camera.shutter) { S.camera.shutter = t; if (A.camCtl) A.camCtl.refresh(); } }
  /* compare strip and beam pattern */
  if (now - A.lastCmp > 330) { A.lastCmp = now; compareTick(geo, amb); }
  if (Pn.dirty || Math.abs((geo && geo.th > 0.3 && A.on ? geo.th : 0) - Pn.mk) > 0.4) drawPolar();
}
function compareTick(geo, amb) {
  UI.slots.forEach((s, i) => {
    const r = C.rows[i]; if (!r) return;
    const m = geo && s.model ? UI.measure(s, A.on ? geo : Object.assign({}, geo, { lit: false }), amb, false) : null;
    setText(r.val, m ? luxText(m.E) + ' lx' : s.model ? '–' : '…'); setText(r.cct, m && isFinite(m.cct) ? cctText(m.cct, m.duv) : '');
    r.bar.style.width = (m && m.E > 0 ? clamp((Math.log10(m.E) + 2) / 6, 0.01, 1) * 100 : 0).toFixed(1) + '%';
  });
}
function drawPolar() {
  const cv = Pn.cv; Pn.dirty = false; if (!cv || !cv.clientWidth || !UI.slot()) return;
  const sl = UI.slot(), geo = A.geo, mk = geo && geo.th > 0.3 && A.on ? geo.th : 0; Pn.mk = mk;
  const series = Pn.all ? UI.slots.map((s, i) => ({ label: s.label, color: s.color, prof: UI.slotProfile(s), bold: i === UI.active })) : [{ label: sl.label, color: sl.color, prof: UI.slotProfile(sl), bold: true }];
  UI.polar(cv, series, { mode: Pn.mode, norm: Pn.all, marker: mk > 0 ? mk : null, aspect: 1.7 });
}
/* numbers under the polar graph: what the active light does */
function syncBeam() {
  const s = UI.slot(), el = Pn.stats; if (!el) return; UI.clear(el);
  const sm = s && UI.slotSummary(s);
  if (!sm) { el.append(h('p', { class: 'muted small', style: { margin: 0 } }, 'Tracing the beam…')); }
  else {
    const stat = (v, l) => h('div', { class: 'stat' }, h('b', null, v), h('span', null, l));
    el.append(h('div', { class: 'stats' }, stat(UI.si(sm.peakCd, 'cd', 1), 'peak intensity'), stat(UI.fmt(sm.throwM, 0) + ' m', 'throw to 0.25 lx'), stat(UI.fmt(sm.fwhm, 1) + '°', 'hotspot (FWHM)'), stat(UI.fmt(sm.spill, 0) + ' %', 'of the light is spill')));
  }
  Pn.dirty = true;
  if (Pn.legend) { UI.clear(Pn.legend); Pn.legend.hidden = !Pn.all; if (Pn.all) UI.slots.forEach((x, i) => Pn.legend.append(h('span', { class: i === UI.active ? 'on' : '' }, h('i', { style: { background: x.color } }), x.label))); }
}
function syncHotbar() {
  UI.slots.forEach((s, i) => {
    const b = A.slotBtns && A.slotBtns[i]; if (!b) return;
    b.setAttribute('aria-pressed', String(i === UI.active)); b.classList.toggle('tracing', !!s.ffBusy && !s.model);
    setText(b.children[1], s.label); setText(b.children[2], s.model ? thousands(UI.slotLumens(s)) + ' lm' : 'tracing…');
    b.title = s.label + ': ' + s.ledName + ' in a ' + s.reflName + ' reflector. Press ' + (i + 1) + '.';
    const r = C.rows[i]; if (r) { setText(r.name, s.label); r.row.setAttribute('aria-pressed', String(i === UI.active)); }
  });
  const s = UI.slot(); if (!s) return;
  UI.LEVELS.forEach((l, i) => A.lvlBtns[i].setAttribute('aria-pressed', String(Math.abs(Math.log(l[1] / s.level)) < 0.06)));
  if (A.levelRange) A.levelRange.set(Math.log10(s.level));
}
function syncScene() {
  const S = UI.S, sc = A.sc; if (!sc) return;
  if (A.sceneSel) A.sceneSel.select.value = S.scene;
  if (A.ambSel) A.ambSel.select.value = S.ambient;
  if (A.luxIn) A.luxIn.value = S.ambientLux === null || S.ambientLux === undefined ? '' : S.ambientLux;
  if (A.infoEl) A.infoEl.textContent = sc.info;
  if (A.slotsEl) {
    UI.clear(A.slotsEl);
    for (const s of sc.slots) A.slotsEl.append(h('div', { class: 'row' }, h('span', { class: 'grow small' }, s.label + ': ', h('span', { class: 'muted' }, sc.mats[s.mat].name)), h('button', { class: 'btn sm', type: 'button', onclick: () => { UI.showTab('spectra'); if (UI.spectra) UI.spectra.edit('slot:' + s.key); } }, 'Edit reflectance')));
  }
}
function syncView() {
  const v = A.view;
  if (A.eyeBox) A.eyeBox.hidden = v !== 'eye'; if (A.camBox) A.camBox.hidden = v !== 'camera'; if (A.meterBox) A.meterBox.hidden = v !== 'meter';
  if (E.legend) E.legend.hidden = v !== 'meter'; if (E.nvCard) E.nvCard.hidden = v === 'meter';
}

/* ---------------- building the screen ---------------- */
function padBtn(label, key, title) {
  const b = h('button', { type: 'button', class: 'padbtn', title, 'aria-label': title }, label);
  const down = e => { e.preventDefault(); A.keys[key] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (x) { /* optional */ } };
  const up = () => { A.keys[key] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  return b;
}
const KEYS = { KeyW: 'w', KeyS: 's', KeyA: 'a', KeyD: 'd', KeyQ: 'q', KeyE: 'e', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftLeft: 'shift', ShiftRight: 'shift', KeyC: 'slow' };
const typing = t => !!t && (t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(t.type)));
function dismissHint() { if (E.hint) { E.hint.remove(); E.hint = null; } }
function onKeyDown(e) {
  if (UI.current !== 'play' || !A.running || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
  const k = KEYS[e.code]; if (k) { A.keys[k] = true; e.preventDefault(); dismissHint(); return; }
  if (e.repeat) return;
  const dig = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  if (dig) { if (+dig[1] <= UI.slots.length) { UI.selectSlot(+dig[1] - 1); dismissHint(); } e.preventDefault(); return; }
  switch (e.code) {
    case 'KeyF': A.setOn(!A.on); break;
    case 'KeyX': UI.swapSlot(); break;
    case 'BracketRight': case 'Equal': case 'NumpadAdd': A.stepLevel(1); break;
    case 'BracketLeft': case 'Minus': case 'NumpadSubtract': A.stepLevel(-1); break;
    case 'KeyR': A.resetPose(); break;
    case 'KeyV': A.setView(A.view === 'eye' ? 'camera' : A.view === 'camera' ? 'meter' : 'eye'); break;
    case 'KeyG': { const i = UI.HAZES.findIndex(x => x[0] === A.haze); A.setHaze(UI.HAZES[(i + 1) % UI.HAZES.length][0]); UI.toast('Air: ' + UI.HAZES[(i + 1) % UI.HAZES.length][1]); break; }
    case 'KeyH': A.hud = !A.hud; A.screen.classList.toggle('nohud', !A.hud); if (A.hudChk) A.hudChk.querySelector('input').checked = A.hud; UI.savePrefs(); break;
    case 'KeyB': beamshot(); break;
    case 'KeyM': A.setLock(!A.locked); break;
    default: return;
  }
  e.preventDefault();
}
function onKeyUp(e) { const k = KEYS[e.code]; if (k && A.keys[k]) { A.keys[k] = false; if (UI.current === 'play') e.preventDefault(); } }
function bindPointer(canvas) {
  let drag = null;
  canvas.addEventListener('pointerdown', e => { focusScreen(); dismissHint(); drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* optional */ } });
  canvas.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const k = (A.vfov * DEG) / Math.max(120, canvas.clientHeight);
    A.yaw += (e.clientX - drag.x) * k; A.pitch = clamp(A.pitch - (e.clientY - drag.y) * k, -1.45, 1.45); drag.x = e.clientX; drag.y = e.clientY;
  });
  canvas.addEventListener('mousemove', e => { if (!A.locked) return; const k = 0.0022 * (A.vfov / 55); A.yaw += e.movementX * k; A.pitch = clamp(A.pitch - e.movementY * k, -1.45, 1.45); });
  document.addEventListener('pointerlockchange', () => { A.locked = document.pointerLockElement === canvas; if (A.screen) A.screen.classList.toggle('locked', A.locked); if (A.lockBtn) A.lockBtn.setAttribute('aria-pressed', String(A.locked)); if (A.locked) { UI.toast('Mouse look is on. Press Esc to let go.'); dismissHint(); } });
  document.addEventListener('pointerlockerror', () => { A.lockOk = false; if (A.lockBtn) A.lockBtn.hidden = true; UI.toast('Mouse look is not available in this window'); });
  const end = () => { drag = null; }; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', e => { e.preventDefault(); A.vfov = clamp(A.vfov * Math.exp(e.deltaY * 0.001), 15, 90); if (A.fovRange) A.fovRange.set(A.vfov); }, { passive: false });
}
/* start or stop mouse look (pointer lock) */
A.setLock = function (on) {
  if (on) {
    if (!A.canvas.requestPointerLock) { UI.toast('This browser has no mouse look'); return; }
    try { const p = A.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { A.lockOk = false; if (A.lockBtn) A.lockBtn.hidden = true; UI.toast('Mouse look is not available in this window'); }); } catch (e) { UI.toast('Mouse look is not available in this window'); }
  } else if (document.pointerLockElement) document.exitPointerLock();
};
/* enter or leave full screen */
A.toggleFullscreen = function () {
  const el = A.screen; if (!el) return;
  try {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    const p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (p && p.catch) p.catch(() => UI.toast('Full screen is not available in this window'));
  } catch (e) { UI.toast('Full screen is not available in this window'); }
};
function beamshot() {
  if (!UI.tabs.render) { UI.toast('The Beamshot tab is not available'); return; }
  if (UI.render && UI.render.setFromAim) UI.render.setFromAim(A.pose(), true);
  UI.showTab('render');
}
const stat2 = (label, el, cls) => h('div', { class: 'mchip' + (cls ? ' ' + cls : '') }, h('span', null, label), el);

function buildStage() {
  const kb = t => h('kbd', null, t);
  E.status = h('div', { class: 'status' }); E.fps = h('span', null, ''); E.aim = h('div', { class: 'aimline' }, '');
  E.lux = h('b', null, '–'); E.cct = h('span', null, '–'); E.duv = h('span', null, 'Duv –');
  E.msg = h('div', { class: 'hudmsg' }, ''); E.msg.hidden = true;
  E.nvPct = h('b', null, '100 %'); E.nvBar = h('i'); E.nvCard = h('div', { class: 'card nv' }, h('div', null, 'Night vision ', E.nvPct), h('div', { class: 'meter' }, E.nvBar));
  E.legend = h('div', { class: 'card' }, h('div', null, 'Luminance, cd/m²'), h('div', { class: 'legbar', style: { background: 'linear-gradient(90deg,' + PAL.css + ')' } }), h('div', { class: 'legticks' }, [-3, -2, -1, 0, 1, 2, 3].map(v => h('span', null, String(Math.pow(10, v)))))); E.legend.hidden = true;
  E.hint = h('div', { class: 'aimhint', 'aria-hidden': 'true' }, 'Drag to look · W A S D to walk · 1–6 to switch lights · F light on/off');
  E.failMsg = h('p', null, ''); E.fail = h('div', { class: 'glfail', role: 'alert' }, h('h3', null, 'The live 3D view cannot run here'), E.failMsg,
    h('p', { class: 'small' }, 'The Lights, Spectra and Beamshot tabs still work. The Beamshot tab traces the picture on the processor instead of the graphics card.'), h('button', { class: 'btn primary', type: 'button', onclick: beamshot }, 'Open Beamshot')); E.fail.hidden = true;
  E.tuneBar = h('i'); E.tuneStep = h('div', { class: 'small muted', style: { minHeight: '1.4em' } }, 'Starting…');
  E.tune = h('div', { class: 'tune', role: 'status', 'aria-live': 'polite' }, h('h3', null, 'Setting up for your device'),
    h('p', { class: 'small muted', style: { margin: 0, maxWidth: '34em' } }, 'BeamShot is testing your graphics card and timing the picture so the view runs smoothly here. This happens once on each device and takes a few seconds.'),
    h('div', { class: 'progress', style: { width: 'min(320px, 80%)' } }, E.tuneBar), E.tuneStep,
    h('button', { class: 'btn sm', type: 'button', onclick: () => { A.tuneSkip = true; } }, 'Skip')); E.tune.hidden = true;
  A.canvas = h('canvas', { class: 'gl', role: 'img', 'aria-label': 'First-person view of the test scene lit by the flashlight' });
  A.hotbar = h('div', { class: 'hotbar', role: 'group', 'aria-label': 'Flashlights. Press 1 to 6 to switch.' });
  A.slotBtns = UI.slots.map((s, i) => {
    const b = h('button', { type: 'button', class: 'slotbtn', 'aria-pressed': 'false', onclick: () => { UI.selectSlot(i); focusScreen(); } }, h('span', { class: 'sk' }, String(i + 1)), h('b', null, ''), h('small', null, ''));
    b.style.setProperty('--c', s.color); return b;
  });
  A.hotbar.append(...A.slotBtns);
  A.lvlBtns = UI.LEVELS.map(l => h('button', { type: 'button', class: 'lvl', 'aria-pressed': 'false', title: 'Output level: ' + Math.round(l[1] * 1000) / 10 + ' % of the full LED current', onclick: () => { UI.setLevel(UI.slot(), l[1]); focusScreen(); } }, l[0]));
  const lv = h('div', { class: 'levels', role: 'group', 'aria-label': 'Output level of this light' }, A.lvlBtns,
    h('button', { type: 'button', class: 'lvl pw', 'aria-pressed': 'true', title: 'Light on or off (F)', onclick: () => { A.setOn(!A.on); focusScreen(); } }, 'F'));
  A.pwBtn = lv.lastChild;
  const fsOk = document.fullscreenEnabled !== false && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  A.lockBtn = h('button', { type: 'button', class: 'toolbtn', 'aria-pressed': 'false', title: 'Mouse look (M): move the mouse to look around. Esc lets go.', onclick: () => A.setLock(!A.locked) }, 'Mouse look');
  A.fsBtn = h('button', { type: 'button', class: 'toolbtn', title: 'Full screen', onclick: () => A.toggleFullscreen() }, 'Full screen');
  const fine = !window.matchMedia || matchMedia('(pointer: fine)').matches;                   /* mouse look is for a mouse, not a finger */
  A.fsBtn.hidden = !fsOk; A.lockBtn.hidden = !fine || !A.canvas.requestPointerLock || A.lockOk === false;
  const screen = A.screen = h('div', { class: 'screen' + (A.hud ? '' : ' nohud'), tabindex: '0', role: 'application', 'aria-label': 'Live view. Walk with W A S D, look with the arrow keys or by dragging, number keys 1 to 6 switch flashlight, F switches the light on and off, B takes a beamshot.' },
    A.canvas, h('div', { class: 'cross', 'aria-hidden': 'true' }), E.hint, E.fail, E.tune,
    h('div', { class: 'hud top' },
      h('div', { class: 'card meterhud', 'aria-hidden': 'true' }, h('div', { class: 'lx' }, E.lux, h('span', null, 'lx')), h('div', { class: 'sub' }, E.cct, ' · ', E.duv), E.aim),
      h('div', { class: 'card small tools' }, h('span', { class: 'hide-narrow', 'aria-hidden': 'true' }, E.fps), A.lockBtn, A.fsBtn)),
    h('div', { class: 'hud mid', 'aria-hidden': 'true' }, E.msg, E.status),
    h('div', { class: 'hud bottom' }, h('div', { class: 'row2' }, E.nvCard, E.legend, lv), A.hotbar));
  bindPointer(A.canvas);
  const keys = h('div', { class: 'keys' }, h('span', null, kb('W'), kb('A'), kb('S'), kb('D'), ' walk'), h('span', null, 'drag or ', kb('←'), kb('→'), kb('↑'), kb('↓'), ' look'), h('span', null, kb('1'), '–', kb('6'), ' switch light'), h('span', null, kb('X'), ' previous light'),
    h('span', null, kb('F'), ' light on/off'), h('span', null, kb('['), kb(']'), ' output'), h('span', null, kb('G'), ' fog'), h('span', null, kb('Shift'), ' run'), h('span', null, kb('B'), ' beamshot'), h('span', null, kb('M'), ' mouse look'), h('span', null, 'more keys in Advanced'));
  const pad = h('div', { class: 'pad' },
    h('div', { class: 'grid' }, h('span'), padBtn('▲', 'w', 'Walk forward'), h('span'), padBtn('◀', 'a', 'Step left'), padBtn('▼', 's', 'Walk back'), padBtn('▶', 'd', 'Step right')),
    h('div', { class: 'grid2' }, padBtn('Up', 'e', 'Raise the viewpoint'), padBtn('Down', 'q', 'Lower the viewpoint'), padBtn('Run', 'shift', 'Hold to run')));
  return h('div', { class: 'stage' }, screen, keys, pad);
}

function buildSide() {
  const S = UI.S;
  /* take a beamshot */
  const shot = h('div', { class: 'shotbox' }, h('button', { class: 'btn primary big', type: 'button', onclick: beamshot }, 'Take a beamshot'),
    h('span', { class: 'small muted' }, 'Traces this exact view photon by photon. Slow, but physically exact.'));
  /* light meter */
  M.lux = h('b', null, '–'); M.swatch = h('i', { class: 'swatch2', title: 'Colour of the light at the cross-hair' }); M.where = h('p', { class: 'small muted', style: { margin: 0 } }, '');
  M.cct = h('b', null, '–'); M.duv = h('b', null, '–'); M.ra = h('b', null, '–'); M.sp = h('b', null, '–'); M.lum = h('b', null, '–'); M.mix = h('p', { class: 'small muted', style: { margin: 0 } }, '');
  const meter = UI.panel('Light meter', h('div', { class: 'meterbox' },
    h('div', { class: 'lxrow' }, M.lux, h('span', { class: 'u' }, 'lux'), M.swatch), M.where,
    h('div', { class: 'mchips' }, stat2('Colour temperature', M.cct), stat2('Duv', M.duv), stat2('Ra (colour rendering)', M.ra), stat2('S/P ratio', M.sp), stat2('Surface looks like', M.lum, 'wide')), M.mix));
  /* eyes */
  Y.pct = h('b', null, '100 %'); Y.bar = h('i'); Y.lost = h('div', null, ''); Y.adapt = h('div', { class: 'small muted' }, ''); Y.bleach = h('div', { class: 'small muted' }, '');
  Y.target = h('div', { class: 'small' }, ''); Y.spill = h('div', { class: 'small' }, ''); Y.rec = h('div', { class: 'small' }, ''); Y.msg = h('div', { class: 'warnbox' }, ''); Y.msg.hidden = true;
  A.speedSeg = UI.seg([['1', 'Real time'], ['10', '×10'], ['30', '×30'], ['60', '×60']], String(S.eyeSet.speed), v => { S.eyeSet.speed = +v; UI.savePrefs(); });
  const eyes = UI.panel('Your eyes', h('div', { class: 'eyebox' },
    h('div', { class: 'row' }, h('span', { class: 'grow' }, 'Night vision'), Y.pct), h('div', { class: 'bar' }, Y.bar), Y.lost, Y.adapt, Y.bleach, Y.target, Y.spill, Y.rec, Y.msg,
    h('div', { class: 'stack', style: { gap: '4px' } }, h('div', { class: 'small muted' }, 'How fast your eyes adapt'), A.speedSeg,
      h('div', { class: 'small muted' }, 'A real eye needs 20 to 30 minutes in the dark. The faster settings speed up only the slow chemistry of the rods and cones.')),
    h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => { A.eye.reset('dark'); UI.toast('Eyes fully dark adapted'); } }, 'Reset to dark adapted'))));
  /* beam pattern */
  Pn.cv = h('canvas', { class: 'plot', role: 'img', 'aria-label': 'Polar graph of the intensity of the flashlight against the angle from its axis' });
  Pn.stats = h('div'); Pn.legend = h('div', { class: 'plegend' }); Pn.legend.hidden = true;
  Pn.seg = UI.seg([['linear', 'Linear'], ['log', 'Log']], Pn.mode, v => { Pn.mode = v; Pn.dirty = true; });
  Pn.chk = h('label', { class: 'field chk', title: 'Draw all six lights, each scaled to its own peak, to compare the shapes' }, h('input', { type: 'checkbox', onchange: e => { Pn.all = e.target.checked; syncBeam(); } }), h('span', null, 'Compare all six'));
  const beam = UI.panel('Beam pattern', h('div', { class: 'stack', style: { gap: '8px' } }, h('div', { class: 'row' }, Pn.seg, Pn.chk), Pn.cv, Pn.legend, Pn.stats));
  /* compare */
  const rows = UI.slots.map((s, i) => {
    const r = { name: h('b', null, s.label), val: h('span', { class: 'v' }, '…'), cct: h('span', { class: 'c' }, ''), bar: h('i') };
    r.bar.style.background = s.color;
    r.row = h('button', { type: 'button', class: 'cmprow', 'aria-pressed': 'false', onclick: () => { UI.selectSlot(i); focusScreen(); } }, h('span', { class: 'k' }, String(i + 1)), r.name, r.val, r.cct, h('span', { class: 'cbar' }, r.bar));
    C.rows[i] = r; return r.row;
  });
  const compare = UI.panel('Compare lights', h('div', { class: 'stack', style: { gap: '4px' } }, h('p', { class: 'small muted', style: { margin: 0 } }, 'Light on the surface at the cross-hair, from each flashlight held the same way. Click one to pick it up.'), rows), { collapsible: true, open: !(window.matchMedia && matchMedia('(max-width: 700px)').matches), hint: 'lux at the cross-hair' });
  /* scene */
  A.sceneSel = UI.sel('Scene', S, 'scene', BS.SCENE_NAMES, { wide: true, onChange: v => A.setScene(v) });
  A.ambSel = UI.sel('Light around you', S, 'ambient', Object.keys(BS.AMBIENTS).map(k => [k, BS.AMBIENTS[k].name]), { wide: true, onChange: v => { A.setAmbient(v); if (A.luxIn) A.luxIn.value = ''; } });
  A.airSel = UI.sel('Air', A, 'haze', UI.HAZES.map(x => [x[0], x[1]]), { wide: true, onChange: v => A.setHaze(v) });
  A.infoEl = h('p', { class: 'note', style: { margin: 0 } });
  const scene = UI.panel('Scene', h('div', { class: 'stack', style: { gap: '10px' } }, A.sceneSel, A.infoEl, A.ambSel, A.airSel));
  return h('div', { class: 'side stack' }, shot, meter, eyes, beam, compare, scene, buildAdvanced());
}

function buildAdvanced() {
  const S = UI.S;
  A.modeSeg = UI.seg([['hand', 'Hand-held'], ['head', 'Headlamp'], ['fixed', 'On a stand']], A.mode, v => A.setMode(v));
  A.onChk = UI.chk('Light on (F)', A, 'on', { onChange: v => A.setOn(v) });
  A.levelRange = UI.range('Output level (fine)', { min: -3.3, max: 0, step: 0.01, value: 0, fmt: v => { const f = Math.pow(10, v), s = UI.slot(); return (f >= 0.1 ? Math.round(100 * f) : (100 * f).toFixed(1)) + ' % · ' + UI.fmt(s ? BS.ledLumens(s.cfg.led, s.cfg.drive.current_a * f) : 0, 0) + ' lm LED'; }, onInput: v => UI.setLevel(UI.slot(), Math.pow(10, v)) });
  A.viewSeg = UI.seg(VIEWS, A.view, v => A.setView(v));
  A.eyeBox = h('div', { class: 'stack', style: { gap: '8px' } },
    h('div', { class: 'fgrid' }, UI.chk('Veiling glare', S.eyeSet, 'glare', { title: 'Stray light in the eye that lifts the black level around bright areas', onChange: () => UI.savePrefs() }),
      UI.chk('Rod noise', S.eyeSet, 'noise', { onChange: () => UI.savePrefs() }), UI.chk('Freeze adaptation', S.eyeSet, 'freeze', { title: 'Hold the eye at its current state' }),
      UI.num('Display exposure', S.eyeSet, 'ev', { unit: 'EV', min: -4, max: 4, step: 0.5, onChange: v => { S.eyeSet.ev = v; UI.savePrefs(); } })),
    h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => { A.eye.reset('bright'); UI.toast('Eyes adapted to daylight'); } }, 'Daylight adapted'),
      h('button', { class: 'btn sm', type: 'button', title: 'Let five minutes pass in complete darkness', onclick: () => { A.eye.update(300, 1, 1e-6, 1e-7, null); UI.toast('Five minutes in the dark'); } }, 'Wait 5 min in the dark')));
  A.camCtl = UI.camControls(S.camera, () => UI.savePrefs(), { skip: ['camKey'] });
  A.camBox = h('div', { class: 'stack', style: { gap: '8px' } }, A.camCtl.el,
    h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', title: 'Pick the shutter that puts the centre of the view at mid grey', onclick: () => { const vs = A.gl && A.gl.stats; if (vs) { S.camera.shutter = UI.meterShutter(S.camera, vs.Lp); A.camCtl.refresh(); UI.savePrefs(); } } }, 'Meter the shutter')),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'The camera view shows the same scene through a camera. Your eyes keep adapting while you look at it.'));
  A.meterBox = h('p', { class: 'small muted', style: { margin: 0 } }, 'False colour of scene luminance in cd/m² on a log scale from 0.001 to 1000, with no eye model. Shows how the beam falls off and where the spill lands.');
  A.fovRange = UI.range('Field of view (vertical)', { min: 15, max: 90, step: 1, value: A.vfov, fmt: v => Math.round(v) + '°', onInput: v => { A.vfov = v; clearTimeout(A.fovT); A.fovT = setTimeout(UI.savePrefs, 500); } });
  const res = A.resSel = UI.sel('Picture detail', A, 'res', [['auto', 'Automatic (keeps the frame rate up)'], ['fast', 'Fast'], ['sharp', 'Sharp']], { wide: true, onChange: () => A.applyRes() });
  A.hudChk = UI.chk('Show the heads-up display (H)', A, 'hud', { onChange: v => { A.screen.classList.toggle('nohud', !v); UI.savePrefs(); } });
  A.luxIn = h('input', { type: 'number', min: 0, step: 'any', placeholder: 'scene default', 'aria-label': 'Illuminance of the light around you, in lux' });
  A.luxIn.addEventListener('input', () => { const v = parseFloat(A.luxIn.value); A.setAmbient(S.ambient, isFinite(v) && v >= 0 ? v : undefined); });
  A.slotsEl = h('div', { class: 'stack', style: { gap: '4px' } });
  const kb = t => h('kbd', null, t);
  return UI.panel('Advanced settings', h('div', { class: 'stack', style: { gap: '14px' } },
    h('div', { class: 'stack', style: { gap: '6px' } }, h('h3', null, 'Holding the light'), A.modeSeg, A.onChk, A.levelRange,
      h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', title: 'Leave the light standing here, pointing the way it points now, then walk around and look at it from elsewhere', onclick: () => A.placeLight() }, 'Place light here'),
        h('button', { class: 'btn sm', type: 'button', title: 'Point the standing light at the cross-hair', onclick: () => A.aimFixedAtCrosshair() }, 'Aim stand at cross-hair'),
        h('button', { class: 'btn sm', type: 'button', onclick: () => A.resetPose() }, 'Reset position'))),
    h('div', { class: 'stack', style: { gap: '6px' } }, h('h3', null, 'How you see'), A.viewSeg, A.eyeBox, A.camBox, A.meterBox),
    h('div', { class: 'stack', style: { gap: '6px' } }, h('h3', null, 'Surroundings'), h('div', { class: 'field' }, h('label', null, 'Surroundings override', h('span', { class: 'u' }, 'lx')), A.luxIn),
      h('div', { class: 'small muted' }, 'Surface reflectances in this scene'), A.slotsEl),
    h('div', { class: 'stack', style: { gap: '6px' } }, h('h3', null, 'Picture'), A.fovRange, res, A.hudChk),
    h('div', { class: 'small muted' }, 'More keys: ', kb('Q'), kb('E'), ' height · ', kb('C'), ' creep · ', kb('V'), ' eye, camera or meter · ', kb('R'), ' reset position · ', kb('H'), ' hide the display · mouse wheel zooms.')),
  { collapsible: true, open: false, hint: 'hold, view, camera, eye' });
}

/* ---------------- tab ---------------- */
function init() {
  const S = UI.S, panel = UI.tabs.play.panel;
  if (!BS.D.spd.cameras[S.camera.camKey]) S.camera.camKey = Object.keys(BS.D.spd.cameras)[0];     /* the data tables are loaded by now */
  const stage = buildStage(), side = buildSide();
  panel.append(h('div', { class: 'play' }, stage, side));
  /* controls give the keyboard back to the game after use */
  side.addEventListener('change', e => { if (e.target.tagName === 'SELECT') e.target.blur(); });
  side.addEventListener('pointerup', e => { if (e.target.type === 'range') e.target.blur(); });
  window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', () => { A.keys = {}; });
  const sv = UI.store.get('scene', null); if (sv && BS.SCENES[sv]) S.scene = sv;
  if (!BS.SCENES[S.scene]) S.scene = 'field';
  buildScene(true); S.ambient = A.sc.ambientKey || 'none'; S.ambientLux = null;
  if (initGL()) { A.gl.setScene(A.sc); A.ready = true; } else A.ready = false;
  if (window.ResizeObserver) new ResizeObserver(() => { A.sizeDirty = true; }).observe(A.screen); else window.addEventListener('resize', () => { A.sizeDirty = true; });
  syncScene(); syncView(); A.airSel.select.value = A.haze; A.camCtl.refresh();
  A.setOn(true); syncHotbar(); syncBeam();
  UI.on('res', () => { if (A.resSel && A.resSel.select) A.resSel.select.value = A.res; });
  UI.on('slot', () => { syncHotbar(); if (UI.current === 'play') syncBeam(); else Pn.dirty = true; });
  UI.on('active', () => { syncHotbar(); syncBeam(); });
  UI.on('level', () => { syncHotbar(); Pn.dirty = true; });
  UI.on('slots', () => { if (UI.current === 'play') { buildScene(false); syncScene(); } else A.slotsStale = true; });
}
function startLoop() {
  if (!A.ready || A.failed || A.tuning || A.tuneBusy) return;
  A.running = true; A.last = performance.now(); A.ft = 0; A.frames = 0; A.adaptT = 0; if (!A.raf) A.raf = requestAnimationFrame(loop);
  if (E.hint && !A.hintT) A.hintT = setTimeout(dismissHint, 12000);
}
/* the first time on a device: test the graphics, time the picture at several sizes, choose the quality. The loop starts when it is done. */
async function runTune() {
  A.tuneDone = true; A.tuneBusy = true; A.tuneSkip = false; E.tune.hidden = false; A.tuneProgress('Starting…', 0.02);
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 40)));                /* let the overlay paint before the work begins */
  try { await UI.hw.autoTune(); } catch (e) { console.error(e); }
  A.tuneBusy = false; E.tune.hidden = true;
  if (UI.current === 'play') { A.sizeDirty = true; startLoop(); }
}
function show() {
  const S = UI.S;
  if (A.sc && A.scKey !== S.scene) { buildScene(true); S.ambient = A.sc.ambientKey || 'none'; S.ambientLux = null; A.slotsStale = false; }
  else if (A.slotsStale) { A.slotsStale = false; buildScene(false); }
  syncScene(); syncView(); syncHotbar(); syncBeam(); A.camCtl.refresh(); A.speedSeg.set(String(S.eyeSet.speed)); A.ambDirty = true; A.sizeDirty = true; A.okFor = 0;
  if (!A.ready) return;
  if (A.tuneBusy || A.tuning) return;                                                     /* the check is using the picture; it starts the loop itself */
  if (!A.tuneDone && UI.hw && UI.hw.needsTune()) { runTune(); return; }
  A.tuneDone = true; startLoop();
}
function hide() { A.running = false; if (A.raf) { cancelAnimationFrame(A.raf); A.raf = 0; } A.keys = {}; if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* gone */ } } UI.savePrefs(); }
UI.addTab('play', 'Play', { init, show, hide });
})();
