/* BeamShot interface, part 2: the flashlight slots (the hotbar), what a light meter reads, and the polar graph. */
(function () {
'use strict';
const UI = window.UI, BS = window.BS, clamp = UI.clamp;

/* ---------------- the six flashlights ---------------- */
UI.PRESETS = [
  { key: 'thrower', label: 'Thrower', led: 'Nichia 719A 5000K', refl: 'Wildtrail WT90', info: 'A 90 mm reflector: a very tight beam that reaches far, with almost nothing to the sides.' },
  { key: 'flood', label: 'Flood', led: 'Nichia 719A 5000K', refl: 'Convoy L6/L7 11mm', info: 'A wide, even wash of light. Great up close, hardly any reach.' },
  { key: 'allround', label: 'All-round', led: 'Luminus SFT40 6500K', refl: 'Convoy M1/M21B 10mm', info: 'A medium reflector: a clear hotspot with enough spill to see where you walk.' },
  { key: 'edc', label: 'Pocket EDC', led: 'Nichia 219F 5700K', refl: 'Skilhunt M200 V4', info: 'A small, shallow reflector. Short throw, lots of spill, fits in a pocket.' },
  { key: 'warm', label: 'Warm high-CRI', led: 'Nichia 519A 4000K', refl: 'Convoy S2+/S3/T4', info: 'Warm white with very good colour rendering. Colours look natural, not blue.' },
  { key: 'amber', label: 'Amber', led: 'Lumen Pioneer LHP531 1800K', refl: 'Convoy M1/M21B 9mm', info: 'Amber light barely bleaches your night vision. Fog and haze scatter it much less than white.' }
];
UI.SLOT_COLORS = ['#4aa3ff', '#ff8a3d', '#37c78a', '#f2c94c', '#c77dff', '#ff5d73'];
UI.LEVELS = [['Turbo', 1], ['High', 0.4], ['Medium', 0.1], ['Low', 0.02], ['Moon', 0.003]];
UI.slots = []; UI.active = 0; UI.prevActive = 1;
/* the active slot: the flashlight in your hand */
UI.slot = () => UI.slots[UI.active];
/* luminous flux of a slot now: the LED lumens times its output level */
UI.slotLumens = s => s.lumens * s.level;

/* UI.S.cfg, UI.S.fl, UI.S.ff ... always mean "the flashlight in your hand", so every older panel keeps working */
['cfg', 'fl', 'ff', 'model', 'lumens', 'fluxW', 'ledName', 'reflName', 'gasketName', 'lensTouched', 'dirty', 'ffBusy', 'ffStage', 'flError'].forEach(k => {
  Object.defineProperty(UI.S, k, { configurable: true, enumerable: true, get() { const s = UI.slots[UI.active]; return s ? s[k] : undefined; }, set(v) { const s = UI.slots[UI.active]; if (s) s[k] = v; } });
});
function withSlot(i, fn) { const p = UI.active; UI.active = i; try { return fn(UI.slots[i]); } finally { UI.active = p; } }

let idSeq = 0;
function newSlotObject(spec, i) {
  return { id: ++idSeq, label: spec.label || ('Light ' + (i + 1)), preset: spec.key || null, color: UI.SLOT_COLORS[i % UI.SLOT_COLORS.length], cfg: null, fl: null, ff: null, model: null, lumens: 0, fluxW: 0,
    ledName: '', reflName: '', gasketName: 'None', lensTouched: false, dirty: {}, ffBusy: false, ffStage: -1, flError: null, level: clamp(+spec.level || 1, 0.0005, 1), mver: 0, sig: '', ffGen: 0 };
}
const okLed = n => n && (BS.D.hw.emitters[n] || UI.user.leds[n]), okRefl = n => n && (BS.D.hw.reflectors[n] || UI.user.reflectors[n]);
function fillSlot(i, spec) {
  withSlot(i, s => {
    const P = UI.PRESETS[i % UI.PRESETS.length], led = okLed(spec.led) ? spec.led : P.led, refl = okRefl(spec.refl) ? spec.refl : P.refl;
    UI.lib.initial(BS.D.hw.emitters[led] ? led : P.led, BS.D.hw.reflectors[refl] ? refl : P.refl);
    if (UI.user.leds[led]) UI.lib.led(led); else s.ledName = led;
    if (UI.user.reflectors[refl]) UI.lib.reflector(refl); else s.reflName = refl;
    if (spec.gasket && spec.gasket !== 'None' && (BS.D.hw.gaskets[spec.gasket] || UI.user.gaskets[spec.gasket])) UI.lib.gasket(spec.gasket);
    if (spec.amps > 0) s.cfg.drive.current_a = Math.min(spec.amps, s.cfg.led.max_current_amps || spec.amps);
  });
}
/* build the traceable flashlight of a slot from its configuration and set its lumens and radiant flux; false on error */
UI.buildSlot = function (s) {
  try { s.fl = BS.buildFlashlight(s.cfg); s.flError = null; } catch (e) { s.flError = e.message; console.error(e); return false; }
  s.lumens = BS.ledLumens(s.cfg.led, s.cfg.drive.current_a); s.fluxW = s.lumens / s.fl.ler; return true;
};
/* create the six slots from the saved list or from the six presets, and build them */
UI.initSlots = function () {
  let saved = UI.store.get('slots', null);
  if (!saved || !Array.isArray(saved.list) || saved.list.length !== UI.PRESETS.length) saved = null;
  const specs = saved ? saved.list : UI.PRESETS.map(p => ({ label: p.label, key: p.key, led: p.led, refl: p.refl }));
  UI.slots = specs.map(newSlotObject);
  UI.active = saved ? clamp(saved.active | 0, 0, UI.slots.length - 1) : 0;
  UI.prevActive = UI.active === 0 ? 1 : 0;
  specs.forEach((sp, i) => fillSlot(i, sp));
  UI.slots.forEach(s => UI.buildSlot(s));
};
/* store the six slots (labels, parts, current, output level) in this browser */
UI.saveSlots = function () {
  UI.store.set('slots', { active: UI.active, list: UI.slots.map(s => ({ label: s.label, key: s.preset, led: s.ledName, refl: s.reflName, gasket: s.gasketName, level: s.level, amps: s.cfg ? s.cfg.drive.current_a : 0 })) });
};
/* put a preset flashlight into slot i and trace it */
UI.loadPreset = function (i, key) {
  const P = UI.PRESETS.find(p => p.key === key); if (!P) return;
  UI.ffCancelSlot(UI.slots[i]);
  fillSlot(i, { led: P.led, refl: P.refl }); const s = UI.slots[i]; s.label = P.label; s.preset = P.key; s.level = 1; s.ff = null; s.model = null; s.mver++; s.sig = '';
  UI.buildSlot(s); UI.requestFarField(s); UI.emit('slot', s); if (i === UI.active) { UI.afterSwitch(); } UI.saveSlots();
};
/* cancel the far-field jobs of a slot */
UI.ffCancelSlot = s => { s.ffGen++; UI.Compute.ffCancel(s.id); UI.Compute.ffCancel(s.id + ':first'); s.ffBusy = false; };
/* change the LED or the reflector of one light, whether or not it is the one in your hand */
UI.changePart = function (i, kind, name) {
  const s = UI.slots[i]; if (!s) return;
  UI.ffCancelSlot(s);
  withSlot(i, () => { if (kind === 'led') UI.lib.led(name); else UI.lib.reflector(name); });
  s.preset = null; s.ff = null; s.model = null; s.mver++; s.sig = '';
  if (UI.buildSlot(s)) UI.requestFarField(s);
  UI.emit('slot', s); if (i === UI.active) UI.afterSwitch(); UI.saveSlots();
};

/* ---------------- far field and beam model of a slot ---------------- */
function prioOf(s) { return s === UI.slot() ? 10 : 5 - UI.slots.indexOf(s) * 0.1; }
/* trace the far field of a slot in stages (30 000, 250 000 and 1 500 000 photons) and build its beam model after each stage; the active light goes first */
UI.requestFarField = function (s) {
  s = s || UI.slot(); s.ffBusy = true; const gen = ++s.ffGen; s.sig = UI.sigOf(s.cfg); UI.emit('ffbusy', s);
  const fl = s.fl;
  /* a first rough look at every light before any light is traced in full, so each one can be picked up at once whatever the order */
  if (!s.model) UI.Compute.ffJob(s.id + ':first', s.cfg, [30000], ff => {
    if (gen !== s.ffGen || s.model) return;
    try { s.ff = ff; s.model = BS.makeBeamModel(ff, fl || s.fl); s.mver++; } catch (e) { console.error('beam model', e); return; }
    UI.emit('slot', s); if (s === UI.slot()) UI.emit('ff');
  }, 20 + prioOf(s));
  UI.Compute.ffJob(s.id, s.cfg, [30000, 250000, 1500000], (ff, stage, final) => {
    if (gen !== s.ffGen) return;
    s.ff = ff; s.ffBusy = !final; s.ffStage = stage;
    if (final || s === UI.slot() || !s.model) { try { s.model = BS.makeBeamModel(ff, fl || s.fl); s.mver++; } catch (e) { console.error('beam model', e); } }
    UI.emit('slot', s); if (s === UI.slot()) UI.emit('ff');
  }, prioOf(s), msg => { s.ffBusy = false; UI.toast('Could not trace ' + s.label + ': ' + msg); });
};
/* rebuild the active light after an edit and trace it again when the configuration really changed */
UI.applyCfg = function (force) {
  const s = UI.slot(); if (!s) return;
  if (!UI.buildSlot(s)) { UI.emit('fl'); return; }
  UI.emit('fl');
  if (force || UI.sigOf(s.cfg) !== s.sig) UI.requestFarField(s); else UI.emit('ff');
  UI.saveSlots();
};
/* set the LED current of the active light; the lumens change at once and no new trace is needed */
UI.setDrive = function (amps) {
  const s = UI.slot(); s.cfg.drive.current_a = amps; s.lumens = BS.ledLumens(s.cfg.led, amps); s.fluxW = s.fl ? s.lumens / s.fl.ler : 0;
  UI.emit('drive'); UI.emit('ff'); UI.emit('slot', s); clearTimeout(UI.setDrive.t); UI.setDrive.t = setTimeout(UI.saveSlots, 600);
};
/* set the output level of a slot (1 is Turbo, 0.003 is Moon) */
UI.setLevel = function (s, level) { s.level = clamp(level, 0.0005, 1); UI.emit('level', s); UI.emit('slot', s); };
/* start the far-field trace of every slot that has none */
UI.startAllFarFields = function () { UI.slots.forEach(s => { if (s.fl && !s.ff && !s.ffBusy) UI.requestFarField(s); }); };
/* refresh the editors and tell everything that the active light changed */
UI.afterSwitch = function () {
  if (UI.flash && UI.flash.rebuildEditors) UI.flash.rebuildEditors();
  UI.emit('fl'); UI.emit('ff'); UI.emit('drive'); UI.emit('active', UI.slot());
};
/* make slot i the active light and remember the previous one */
UI.selectSlot = function (i) {
  if (!(i >= 0 && i < UI.slots.length) || i === UI.active) return;
  UI.prevActive = UI.active; UI.active = i;
  const s = UI.slot(); UI.Compute.ffPriority(s.id, 10);
  if (!s.fl) UI.buildSlot(s);
  if (s.ff && !s.model) { try { s.model = BS.makeBeamModel(s.ff, s.fl); s.mver++; } catch (e) { console.error(e); } }
  UI.afterSwitch(); UI.saveSlots();
};
/* switch back to the light that was active before */
UI.swapSlot = () => UI.selectSlot(UI.prevActive);

/* ---------------- what is in a light: spectrum facts ---------------- */
UI.KINDS = {
  measured: ['measured', 'A measured spectrum of this exact LED.'],
  blend: ['blend', 'Built from measured spectra of similar LEDs, matched to this LED\'s colour temperature.'],
  typical: ['typical', 'A typical spectrum for this kind of LED at its colour temperature. The library lists no spectrum for it.'],
  modelled: ['modelled', 'A physical model of this LED type (phosphor-converted, narrow band).'],
  assumed: ['assumed', 'The library has no colour temperature for this LED, so a common one was assumed.'],
  custom: ['custom', 'A spectrum you loaded or edited.']
};
const spdCache = new Map();
/* facts about a spectrum (CCT, Duv, Ra, S/P, peak, efficacy), cached under key */
UI.spdInfo = function (v, key) {
  const k = key || null; if (k && spdCache.has(k)) return spdCache.get(k);
  const S = BS.normalizeEmission(v), st = BS.specStats(S); if (k) spdCache.set(k, st); return st;
};
/* spectrum facts of a library or user LED: kind, note, CCT, Duv, Ra, S/P, peak and efficacy */
UI.ledInfo = function (name) {
  const u = UI.user.leds[name];
  let sp; if (u && u.spd) sp = { v: Float64Array.from(u.spd), kind: u.spdKind || 'custom', note: u.spdNote || 'Your own LED' }; else sp = BS.ledSpectrumFor(name);
  const st = UI.spdInfo(sp.v, (u ? 'u:' : 'l:') + name);
  return { kind: sp.kind, note: sp.note, v: sp.v, cct: st.cct, duv: st.duv, ra: st.ra, sp: st.sp, peak: st.peak, ler: st.ler };
};
/* small badge element for a spectrum kind (measured, blend, typical, modelled, assumed, custom) */
UI.kindBadge = function (kind) {
  const k = UI.KINDS[kind] || UI.KINDS.assumed;
  return UI.h('span', { class: 'chip ' + (kind === 'measured' ? 'good' : kind === 'blend' || kind === 'typical' ? 'info' : 'warn'), title: k[1] }, k[0]);
};

/* ---------------- numbers for the cards and the compare table ---------------- */
/* beam numbers of a slot (lumens, candela, throw, beam angles, spill share) from its far field; null while it has none */
UI.slotSummary = function (s) {
  if (!s.ff || !s.fl) return null;
  const lm = UI.slotLumens(s);
  if (s._sum && s._sum.ff === s.ff && s._sum.lm === lm) return s._sum;
  const m = BS.beamMetrics(s.ff, lm), st = BS.specStats(BS.normalizeEmission(s.ff.spdAll));
  s._sum = { ff: s.ff, lm, out: m.lumensOut, eff: m.efficiency, peakCd: m.peakCd, throwM: m.throwM, fwhm: m.fwhm, w10: m.w10, spill: 100 * m.spillFrac / Math.max(1e-9, m.efficiency), lm10: m.lm10, lm30: m.lm30, spd: st };
  return s._sum;
};
/* intensity profile on a 0.25 degree grid, in candela at the slot's current output */
UI.slotProfile = function (s) {
  const m = s.model; if (!m) return null;
  const lm = UI.slotLumens(s);
  if (s._prof && s._prof.m === m && s._prof.lm === lm) return s._prof;
  const N = 361, I = new Float32Array(N); let pk = 0;
  for (let i = 0; i < N; i++) { I[i] = m.candela(i * 0.25, 1e6, lm); if (I[i] > pk) pk = I[i]; }
  s._prof = { m, lm, I, peak: pk }; return s._prof;
};

/* ---------------- the light meter ---------------- */
/* geo: {th: degrees off the beam axis, d: metres from the light, cosI: cosine of the angle of incidence, lit: true when not in shadow, ny: surface normal height}
   amb: {key, lux}.  Returns what a lux meter with a spectrometer would show at that spot. */
const ambCache = {};
function ambInfo(key) {
  if (ambCache[key]) return ambCache[key];
  const S = BS.ambientSpectrum(key); let sum = 0; for (let i = 0; i < S.length; i++) sum += S[i];
  if (!(sum > 0)) return (ambCache[key] = null);
  const t = BS.xyzOf(S), Y = t[1], r = { S, Y, x: t[0] / Y, z: t[2] / Y, sp: BS.scotopicRatio(S) };
  return (ambCache[key] = r);
}
/* what a lux meter with a spectrometer reads at a spot: lux from the beam and from the ambient light, CCT, Duv, Ra and S/P (geo and amb as described above) */
UI.measure = function (s, geo, amb, withCri) {
  const m = s && s.model; if (!m) return null;
  const lm = UI.slotLumens(s), th = geo.th, K = BS.KM;
  const Eb = geo.lit ? m.lux(th, geo.d, lm) * Math.max(0, geo.cosI) : 0;
  const a = amb && amb.lux > 0 ? ambInfo(amb.key) : null, Ea = a ? amb.lux * (0.5 + 0.5 * (geo.ny || 0)) : 0, E = Eb + Ea;
  const out = { Eb, Ea, E, th, d: geo.d, cct: NaN, duv: NaN, ra: NaN, sp: NaN, x: NaN, y: NaN };
  if (!(E > 0)) return out;
  const c = m.colourAt(th), X = Eb * c[0] + (a ? Ea * a.x : 0), Z = Eb * c[1] + (a ? Ea * a.z : 0);
  const cd = BS.cctDuvXYZ(X, E, Z); out.cct = cd.cct; out.duv = cd.duv; out.x = X / (X + E + Z); out.y = E / (X + E + Z);
  out.sp = (Eb * c[2] + (a ? Ea * a.sp : 0)) / E;
  if (withCri) {
    const Sb = m.spectrumAt(th), Yb = BS.xyzOf(Sb)[1], mix = new Float64Array(Sb.length);
    for (let i = 0; i < mix.length; i++) mix[i] = (Eb > 0 ? Eb * Sb[i] / (K * Yb) : 0) + (a ? Ea * a.S[i] / (K * a.Y) : 0);
    const ri = BS.cri(mix); out.ra = ri ? ri.ra : NaN;
  }
  return out;
};

/* ---------------- polar graph of the beam ---------------- */
/* series: [{label, color, prof: UI.slotProfile(), bold}], o: {mode:'linear'|'log', norm:true|false, marker: degrees|null, mini:true|false, aspect} */
function nice(v) { const e = Math.pow(10, Math.floor(Math.log10(v))), f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; }
/* draw the polar intensity graph of one or more beams on a canvas (series and options as described above) */
UI.polar = function (cv, series, o) {
  o = o || {}; const mini = !!o.mini, fit = UI.fit(cv, o.aspect || (mini ? 1.9 : 1.75)), ctx = fit.ctx, w = fit.w, hh = fit.h, T = UI.theme();
  ctx.clearRect(0, 0, w, hh); ctx.fillStyle = T.bg; ctx.fillRect(0, 0, w, hh);
  const padX = mini ? 14 : 30, padT = mini ? 12 : 22, padB = mini ? 10 : 20, cx = w / 2, cy = hh - padB, R = Math.max(30, Math.min(w / 2 - padX, hh - padT - padB));
  const list = series.filter(s => s && s.prof); if (!list.length) { ctx.fillStyle = T.muted; ctx.font = '12px ' + getComputedStyle(document.body).fontFamily; ctx.textAlign = 'center'; ctx.fillText('Tracing the beam...', cx, cy - R / 2); return; }
  const log = o.mode === 'log', D = 4, norm = !!o.norm;
  let top = 1; if (!norm) { let pk = 0; for (const s of list) pk = Math.max(pk, s.prof.peak); top = nice(Math.max(pk, 1e-6) * 1.001); }
  const scaleOf = s => norm ? s.prof.peak : 1, topOf = () => norm ? 1 : top;
  const rad = (I, s) => { const v = I / (scaleOf(s) * topOf()); if (v <= 0) return 0; return log ? R * clamp(1 + Math.log10(v) / D, 0, 1) : R * clamp(v, 0, 1); };
  const font = (mini ? 9 : 10) + 'px ' + getComputedStyle(document.body).fontFamily;
  ctx.font = font; ctx.lineWidth = 1; ctx.strokeStyle = T.grid; ctx.fillStyle = T.muted;
  /* spokes */
  for (let a = -90; a <= 90; a += 15) { const r = a * Math.PI / 180; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.sin(r), cy - R * Math.cos(r)); ctx.stroke(); }
  /* rings */
  const rings = log ? [0, 1, 2, 3, 4].map(k => ({ f: 1 - k / D, v: Math.pow(10, -k) })) : [0.25, 0.5, 0.75, 1].map(f => ({ f, v: f }));
  ctx.textAlign = 'left';
  for (const g of rings) {
    if (g.f <= 0.001) continue;
    ctx.beginPath(); ctx.arc(cx, cy, R * g.f, Math.PI, 2 * Math.PI); ctx.stroke();
    if (!mini || g.f === 1 || g.f === 0.5) { const val = norm ? g.v : g.v * top, lab = norm ? (Math.round(g.v * 1000) / 10) + ' %' : (val >= 1000 ? (val / 1000 >= 100 ? Math.round(val / 1000) : +(val / 1000).toPrecision(2)) + 'k' : +val.toPrecision(2) + ''); ctx.fillStyle = T.muted; ctx.fillText(lab, cx + 3, cy - R * g.f + 10); }
  }
  /* angle labels */
  ctx.textAlign = 'center'; ctx.fillStyle = T.muted;
  for (const a of (mini ? [-90, 0, 90] : [-90, -60, -30, 0, 30, 60, 90])) { const r = a * Math.PI / 180, x = cx + (R + (mini ? 9 : 12)) * Math.sin(r), y = cy - (R + (mini ? 6 : 8)) * Math.cos(r) + 3; ctx.fillText(a + '°', x, a === 0 ? y - 1 : y); }
  /* the curves: both sides, closed through the centre */
  const sorted = list.slice().sort((p, q) => (p.bold ? 1 : 0) - (q.bold ? 1 : 0));
  for (const s of sorted) {
    const I = s.prof.I, N = I.length;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    for (let i = N - 1; i >= 0; i--) { const r = rad(I[i], s), a = i * 0.25 * Math.PI / 180; ctx.lineTo(cx - r * Math.sin(a), cy - r * Math.cos(a)); }
    for (let i = 1; i < N; i++) { const r = rad(I[i], s), a = i * 0.25 * Math.PI / 180; ctx.lineTo(cx + r * Math.sin(a), cy - r * Math.cos(a)); }
    ctx.closePath(); ctx.globalAlpha = s.bold ? 0.3 : 0.14; ctx.fillStyle = s.color; ctx.fill(); ctx.globalAlpha = 1;
    ctx.lineWidth = s.bold ? 2 : 1.4; ctx.strokeStyle = s.color; ctx.stroke();
  }
  /* the angle you are aiming at */
  if (o.marker != null && isFinite(o.marker) && o.marker <= 90) {
    const r = o.marker * Math.PI / 180, ex = cx + R * Math.sin(r), ey = cy - R * Math.cos(r);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = T.fg; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
    const s0 = sorted[sorted.length - 1], idx = clamp(Math.round(o.marker / 0.25), 0, s0.prof.I.length - 1), rr = rad(s0.prof.I[idx], s0);
    ctx.fillStyle = T.fg; ctx.beginPath(); ctx.arc(cx + rr * Math.sin(r), cy - rr * Math.cos(r), 3, 0, 2 * Math.PI); ctx.fill();
  }
  if (!mini) { ctx.textAlign = 'left'; ctx.fillStyle = T.muted; ctx.fillText(log ? 'log scale, intensity in cd' : norm ? 'each light scaled to its own peak' : 'intensity in cd', 8, 12); }
};
})();
