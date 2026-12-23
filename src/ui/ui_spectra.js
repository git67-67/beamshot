/* BeamShot interface, part 3: the Spectra tab.
   Draw or brush a curve, load library spectra, import and export files, generate and transform curves,
   then apply the result to the LED, the reflector coating, the lens or a scene material. */
(function () {
'use strict';
const UI = window.UI, BS = window.BS, h = UI.h, $ = UI.$;
const NW = 81, X0 = 380, DX = 5, X1 = 780;
const E = { target: 'led', kind: 'emission', what: 'Relative power', data: new Float64Array(NW), orig: new Float64Array(NW), name: '', undo: [], redo: [], mode: 'draw', brush: 20, ymax: 1.15, hover: null, cursor: 40, edited: false, drawing: false, last: null, scratch: {}, raf: 0, cv: null };
UI.spectra = { E };

/* overrides of scene materials, stored under "scene:slot" so a floor in one scene does not change another scene */
UI.slotOverrides = function (sceneKey) {
  const o = {}, p = sceneKey + ':';
  for (const k in UI.S.slotSpectra) if (k.indexOf(p) === 0) o[k.slice(p.length)] = UI.S.slotSpectra[k];
  return o;
};

/* ---------------- small spectrum helpers ---------------- */
const nmOf = i => X0 + DX * i;
const peakOf = a => { let m = 0; for (let i = 0; i < NW; i++) if (a[i] > m) m = a[i]; return m; };
const toPeak = a => { const m = peakOf(a), o = new Float64Array(NW); if (m > 0) for (let i = 0; i < NW; i++) o[i] = a[i] / m; return o; };
const clampArr = (a, lo, hi) => { const o = new Float64Array(NW); for (let i = 0; i < NW; i++) o[i] = Math.min(hi, Math.max(lo, +a[i] || 0)); return o; };
const smooth1 = a => { const o = new Float64Array(NW); for (let i = 0; i < NW; i++) o[i] = (a[Math.max(0, i - 1)] + 2 * a[i] + a[Math.min(NW - 1, i + 1)]) / 4; return o; };
const photopicMean = a => { let s = 0, w = 0; for (let i = 0; i < NW; i++) { s += a[i] * BS.ybar[i]; w += BS.ybar[i]; } return w > 0 ? s / w : 0; };
const safeName = s => (String(s || 'spectrum').replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'spectrum').slice(0, 60);

/* ---------------- targets ---------------- */
function sceneInfo() { try { return BS.makeScene(UI.S.scene); } catch (e) { return null; } }
function listTargets() {
  const S = UI.S, T = [];
  T.push({ id: 'led', kind: 'emission', what: 'Relative power', label: 'LED emission: ' + (S.ledName || 'LED') });
  T.push({ id: 'coat', kind: 'fraction', what: 'Reflectance', label: 'Reflector coating: reflectance' });
  T.push({ id: 'lens', kind: 'fraction', what: 'Transmission', label: 'Lens: transmission' });
  const sc = sceneInfo();
  if (sc) for (const s of sc.slots) T.push({ id: 'slot:' + s.key, kind: 'fraction', what: 'Reflectance', label: 'Scene "' + sc.name + '": ' + sc.mats[s.mat].name });
  T.push({ id: 'scratch-e', kind: 'emission', what: 'Relative power', label: 'Scratch pad: emission' }, { id: 'scratch-f', kind: 'fraction', what: 'Value', label: 'Scratch pad: reflectance or transmission' });
  return T;
}
const targetById = id => (E.targets || (E.targets = listTargets())).find(t => t.id === id);
const INFO = {
  led: 'Relative emitted power per nanometre. The lumen output stays as set on the Lights tab, only the colour changes.',
  coat: 'Reflectance at normal incidence. A custom curve replaces the measured metal, so its angle dependence is no longer modelled.',
  lens: 'Net transmission of the lens at normal incidence, both surfaces included.',
  slot: 'Diffuse reflectance of this surface in the selected test scene. It changes the live view and the beamshot.',
  scratch: 'A pad for preparing and converting spectra. Nothing is applied. Use Save or the export buttons.'
};
function coatLabel(c) { return !c ? 'neutral' : c.kind === 'metal' ? (BS.METALS[c.metal] ? BS.METALS[c.metal].name : c.metal) : c.kind === 'spectrum' ? 'custom curve' : 'neutral grey'; }
function currentOf(id) {
  const S = UI.S, c = S.cfg;
  if (id === 'led') return { v: toPeak(c.led.spd), name: c.led.spdName || S.ledName || 'LED' };
  if (id === 'coat') { const rf = c.reflector, tgt = rf.finish === 'orange_peel' ? rf.reflectivity_op : rf.reflectivity_smooth; return { v: BS.coatingSpectrum(rf.coating, tgt), name: 'Coating: ' + coatLabel(rf.coating) }; }
  if (id === 'lens') { const ln = c.lens; return { v: ln.spectrum ? Float64Array.from(ln.spectrum) : BS.newSpec(+ln.net_T || 0.98), name: ln.spectrum ? (ln.spectrumName || 'Lens curve') : 'Lens, flat ' + Math.round(100 * (+ln.net_T || 0.98)) + ' %' }; }
  if (id.indexOf('slot:') === 0) {
    const key = id.slice(5), ov = S.slotSpectra[S.scene + ':' + key];
    if (ov) return { v: Float64Array.from(ov), name: 'Custom ' + key };
    const sc = sceneInfo(), s = sc && sc.slots.find(x => x.key === key);
    if (s) return { v: Float64Array.from(sc.mats[s.mat].rho), name: sc.mats[s.mat].name };
  }
  const sv = E.scratch[id]; if (sv) return { v: Float64Array.from(sv.v), name: sv.name };
  return id === 'scratch-e' ? { v: toPeak(BS.D.spd.illuminants.D65.v), name: 'D65 daylight' } : { v: BS.newSpec(0.5), name: 'Flat 50 %' };
}

/* ---------------- editing state ---------------- */
function setYmax() {
  if (E.kind === 'fraction') E.ymax = 1;
  else { const p = peakOf(E.data); E.ymax = Math.max(1.15, p * 1.15); }
}
function autoY() { if (E.kind === 'emission') { const p = peakOf(E.data); if (p > E.ymax * 0.93) E.ymax = p * 1.25; } }
/* the first edit of a freshly loaded curve adds " (edited)" to its name, unless the person typed a name of their own */
function markEdited() {
  const n = E.nameInput; if (!E.nameFresh || !n || !E.name || E.userNamed || n.value !== E.name) return;
  E.nameFresh = false; E.baseName = E.name; E.name = E.name + ' (edited)'; n.value = E.name;
}
function unmarkEdited() {
  if (E.baseName && E.name === E.baseName + ' (edited)') { E.name = E.baseName; if (E.nameInput) E.nameInput.value = E.name; }
  E.nameFresh = true;
}
function nameLoaded(name) { E.baseName = name; E.nameFresh = true; E.userNamed = false; }
function pushUndo() { E.undo.push(Float64Array.from(E.data)); if (E.undo.length > 80) E.undo.shift(); E.redo.length = 0; E.edited = true; markEdited(); syncButtons(); }
function undo() { if (!E.undo.length) return; E.redo.push(Float64Array.from(E.data)); E.data = E.undo.pop(); changed(); }
function redo() { if (!E.redo.length) return; E.undo.push(Float64Array.from(E.data)); E.data = E.redo.pop(); changed(); }
function changed() { autoY(); schedule(); syncButtons(); }
function schedule() { if (E.raf) return; E.raf = requestAnimationFrame(() => { E.raf = 0; draw(); readouts(); }); }
function loadTarget(id) {
  const t = targetById(id) || targetById('led'); id = t.id;
  E.target = id; E.kind = t.kind; E.what = t.what;
  const cur = currentOf(id);
  E.data = Float64Array.from(cur.v); E.orig = Float64Array.from(cur.v); E.name = cur.name; nameLoaded(cur.name); E.undo = []; E.redo = []; E.edited = false; E.cursor = 40; E.msg = '';
  if (E.scaleBox) { const c = UI.S.cfg.reflector.coating; E.scaleBox.checked = !!(c && c.kind === 'spectrum' && c.scaleToLibrary); }
  setYmax(); fillTargets(); if (E.nameInput) E.nameInput.value = E.name;
  say(''); info(); syncButtons(); schedule();
}
function adopt(v, name, srcKind, note) {
  pushUndo();
  let a = Float64Array.from(v);
  if (E.kind === 'emission') { for (let i = 0; i < NW; i++) a[i] = Math.max(0, a[i] || 0); a = toPeak(a); }
  else { if (srcKind === 'emission') a = toPeak(a); a = clampArr(a, 0, 1); }
  E.data = a; if (name) { E.name = name; if (E.nameInput) E.nameInput.value = name; nameLoaded(name); }
  setYmax(); say(note || ''); changed();
}
function say(msg) { E.msg = msg || ''; const m = $('#sp-msg'); if (m) m.textContent = E.msg; }

/* ---------------- drawing ---------------- */
function box(w, hh) { return { L: 50, R: 12, T: 12, B: 44, w, h: hh, pw: w - 62, ph: hh - 56 }; }
function draw() {
  const cv = E.cv; if (!cv || UI.current !== 'spectra') return;
  const w0 = cv.clientWidth || 600, { ctx, w, h: hh } = UI.fit(cv, w0 < 520 ? 1.25 : 1.9), T = UI.theme(), b = box(w, hh), ff = getComputedStyle(document.body).fontFamily;
  const X = nm => b.L + (nm - X0) / (X1 - X0) * b.pw, Y = v => b.T + b.ph * (1 - v / E.ymax);
  ctx.clearRect(0, 0, w, hh); ctx.fillStyle = T.bg; ctx.fillRect(0, 0, w, hh);
  ctx.font = '10.5px ' + ff; ctx.lineWidth = 1;
  /* grid */
  ctx.strokeStyle = T.grid; ctx.fillStyle = T.muted; ctx.textAlign = 'right';
  const yt = E.kind === 'fraction' ? [0, 0.2, 0.4, 0.6, 0.8, 1] : [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3].filter(v => v <= E.ymax + 1e-9);
  for (const v of yt) { const y = Y(v); ctx.beginPath(); ctx.moveTo(b.L, y); ctx.lineTo(b.L + b.pw, y); ctx.stroke(); ctx.fillText(E.kind === 'fraction' ? Math.round(v * 100) + ' %' : (+v.toFixed(2)) + '', b.L - 6, y + 3.5); }
  ctx.textAlign = 'center';
  for (let nm = 400; nm <= 780; nm += 50) { const x = X(nm); ctx.beginPath(); ctx.moveTo(x, b.T); ctx.lineTo(x, b.T + b.ph); ctx.stroke(); ctx.fillText(nm, x, hh - 8); }
  /* spectral colour strip */
  for (let i = 0; i < b.pw; i += 2) { const c = UI.specRGB(X0 + i / b.pw * (X1 - X0)); ctx.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; ctx.fillRect(b.L + i, b.T + b.ph + 6, 2.5, 7); }
  ctx.save(); ctx.translate(11, b.T + b.ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = T.muted; ctx.textAlign = 'center'; ctx.fillText(E.what, 0, 0); ctx.restore();
  /* original curve (ghost) */
  const path = (a) => { ctx.beginPath(); for (let i = 0; i < NW; i++) { const x = X(nmOf(i)), y = Y(Math.min(E.ymax, a[i])); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } };
  if (E.edited) { path(E.orig); ctx.setLineDash([4, 3]); ctx.strokeStyle = T.muted; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]); }
  /* current curve: tinted by wavelength for emission, plain fill for fractions */
  path(E.data); ctx.lineTo(X(X1), Y(0)); ctx.lineTo(X(X0), Y(0)); ctx.closePath();
  if (E.kind === 'emission') { ctx.save(); ctx.clip(); for (let i = 0; i < b.pw; i += 2) { const c = UI.specRGB(X0 + i / b.pw * (X1 - X0)); ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',.55)'; ctx.fillRect(b.L + i, b.T, 2.5, b.ph + 1); } ctx.restore(); }
  else { ctx.globalAlpha = 0.16; ctx.fillStyle = T.accent; ctx.fill(); ctx.globalAlpha = 1; }
  path(E.data); ctx.strokeStyle = T.accent; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  if (b.pw / (NW - 1) > 6.5) { ctx.fillStyle = T.accent; for (let i = 0; i < NW; i++) { ctx.beginPath(); ctx.arc(X(nmOf(i)), Y(Math.min(E.ymax, E.data[i])), 2, 0, 2 * Math.PI); ctx.fill(); } }
  /* brush footprint and hover readout */
  const hv = E.hover;
  if (hv && hv.inside) {
    const r = Math.max(DX * 0.55, E.brush / 2); ctx.globalAlpha = 0.12; ctx.fillStyle = T.fg; ctx.fillRect(X(hv.nm - r), b.T, X(hv.nm + r) - X(hv.nm - r), b.ph); ctx.globalAlpha = 1;
  }
  const ci = hv && hv.inside ? hv.i : E.cursor, cx = X(nmOf(ci)), val = E.data[ci];
  ctx.strokeStyle = T.fg; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.moveTo(cx, b.T); ctx.lineTo(cx, b.T + b.ph); ctx.stroke(); ctx.globalAlpha = 1;
  const label = nmOf(ci) + ' nm   ' + (E.kind === 'fraction' ? (val * 100).toFixed(1) + ' %' : val.toFixed(3)), tw = ctx.measureText(label).width + 10, lx = Math.min(b.L + b.pw - tw, Math.max(b.L, cx - tw / 2));
  ctx.fillStyle = T.bg; ctx.globalAlpha = 0.9; ctx.fillRect(lx, b.T + 2, tw, 17); ctx.globalAlpha = 1; ctx.strokeStyle = T.line; ctx.strokeRect(lx + 0.5, b.T + 2.5, tw, 16);
  ctx.fillStyle = T.fg; ctx.textAlign = 'left'; ctx.fillText(label, lx + 5, b.T + 14.5);
}

/* ---------------- readouts ---------------- */
function row(k, v) { return [h('dt', null, k), h('dd', null, v)]; }
function readouts() {
  const box = $('#sp-readout'); if (!box || UI.current !== 'spectra') return;
  UI.clear(box);
  const a = E.data;
  if (E.kind === 'emission') {
    if (peakOf(a) <= 0) { box.append(h('p', { class: 'muted small' }, 'The curve is empty. Draw or load a spectrum.')); return; }
    let st; try { st = BS.specStats(BS.normalizeEmission(a)); } catch (e) { box.append(h('p', { class: 'muted small' }, 'Colour readouts are not available for this curve.')); return; }
    const white = isFinite(st.duv) && Math.abs(st.duv) <= 0.05;
    const sw = h('span', { class: 'swatch', style: { background: BS.swatchEmission(a) }, title: 'Colour of the light, shown at fixed brightness' });
    box.append(h('div', { class: 'row' }, sw, h('dl', { class: 'kv grow' },
      row('CIE x, y', st.x.toFixed(4) + ', ' + st.y.toFixed(4)), row('CCT, Duv', white ? Math.round(st.cct) + ' K, ' + st.duv.toFixed(4) : 'not near the white locus'),
      row('Colour rendering Ra', white && isFinite(st.ra) ? st.ra.toFixed(0) : '–'), row('Scotopic / photopic', st.sp.toFixed(2)),
      row('Efficacy of radiation', st.ler.toFixed(0) + ' lm/W'), row('Peak', st.peak + ' nm'))));
  } else {
    let mn = 1, mx = 0, s4 = 0, n4 = 0; for (let i = 0; i < NW; i++) { mn = Math.min(mn, a[i]); mx = Math.max(mx, a[i]); const nm = nmOf(i); if (nm >= 400 && nm <= 700) { s4 += a[i]; n4++; } }
    const sw = h('span', { class: 'swatch', style: { background: BS.swatchReflectance(a) }, title: 'Appearance of a flat sample with this curve under D65 daylight' });
    box.append(h('div', { class: 'row' }, sw, h('dl', { class: 'kv grow' },
      row('Photopic mean', (100 * photopicMean(a)).toFixed(1) + ' %'), row('Mean 400 to 700 nm', (100 * s4 / n4).toFixed(1) + ' %'), row('Lowest, highest', (100 * mn).toFixed(1) + ' %, ' + (100 * mx).toFixed(1) + ' %'))));
  }
}

/* ---------------- pointer and keyboard editing ---------------- */
function evPos(e) {
  const cv = E.cv, r = cv.getBoundingClientRect(), b = box(r.width, r.height), x = e.clientX - r.left, y = e.clientY - r.top;
  const nm = Math.min(X1, Math.max(X0, X0 + (x - b.L) / b.pw * (X1 - X0)));
  return { nm, v: (1 - (y - b.T) / b.ph) * E.ymax, i: Math.min(NW - 1, Math.max(0, Math.round((nm - X0) / DX))), inside: x >= b.L - 4 && x <= b.L + b.pw + 4 && y >= b.T - 4 && y <= b.T + b.ph + 14 };
}
function brushAt(nm, v) {
  const r = Math.max(DX * 0.55, E.brush / 2), hi = E.kind === 'fraction' ? 1 : E.ymax;
  v = Math.min(hi, Math.max(0, v));
  const i0 = Math.max(0, Math.floor((nm - r - X0) / DX)), i1 = Math.min(NW - 1, Math.ceil((nm + r - X0) / DX)), src = Float64Array.from(E.data);
  for (let i = i0; i <= i1; i++) {
    const d = Math.abs(nmOf(i) - nm); if (d > r) continue;
    const w = d <= 0.5 * r ? 1 : 0.5 * (1 + Math.cos(Math.PI * (d - 0.5 * r) / (0.5 * r)));
    if (E.drawMode === 'smooth') { const avg = (src[Math.max(0, i - 2)] + 2 * src[Math.max(0, i - 1)] + 3 * src[i] + 2 * src[Math.min(NW - 1, i + 1)] + src[Math.min(NW - 1, i + 2)]) / 9; E.data[i] = src[i] + (avg - src[i]) * w * 0.7; }
    else E.data[i] = src[i] + (v - src[i]) * w;
  }
}
function stroke(p) {
  if (E.last) { const steps = Math.max(1, Math.ceil(Math.abs(p.nm - E.last.nm) / (DX * 0.5))); for (let s = 1; s <= steps; s++) { const t = s / steps; brushAt(E.last.nm + (p.nm - E.last.nm) * t, E.last.v + (p.v - E.last.v) * t); } }
  else brushAt(p.nm, p.v);
  E.last = p;
}
function wireCanvas(cv) {
  cv.addEventListener('pointerdown', e => {
    if (e.button !== undefined && e.button !== 0) return;
    try { cv.setPointerCapture(e.pointerId); } catch (x) { /* optional */ }
    const p = evPos(e); E.drawMode = e.shiftKey ? 'smooth' : E.mode; E.drawing = true; E.last = null; pushUndo(); E.hover = p; stroke(p); changed(); e.preventDefault(); cv.focus({ preventScroll: true });
  });
  cv.addEventListener('pointermove', e => { const p = evPos(e); E.hover = p; if (E.drawing) { stroke(p); changed(); } else schedule(); });
  const end = () => { if (!E.drawing) return; E.drawing = false; E.last = null; autoY(); schedule(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', () => { if (!E.drawing) { E.hover = null; schedule(); } });
  cv.addEventListener('keydown', e => {
    const k = e.key, big = e.shiftKey ? 10 : 1, hi = E.kind === 'fraction' ? 1 : E.ymax, step = hi * 0.01 * big;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if ((e.ctrlKey || e.metaKey) && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
    if (k === 'ArrowLeft') E.cursor = Math.max(0, E.cursor - big);
    else if (k === 'ArrowRight') E.cursor = Math.min(NW - 1, E.cursor + big);
    else if (k === 'ArrowUp' || k === 'ArrowDown') { pushUndo(); E.data[E.cursor] = Math.min(hi, Math.max(0, E.data[E.cursor] + (k === 'ArrowUp' ? step : -step))); autoY(); }
    else if (k === 'Delete' || k === 'Backspace') { pushUndo(); E.data[E.cursor] = 0; }
    else return;
    e.preventDefault(); E.hover = null; changed();
  });
  cv.addEventListener('dragover', e => { e.preventDefault(); cv.classList.add('dropping'); });
  cv.addEventListener('dragleave', () => cv.classList.remove('dropping'));
  cv.addEventListener('drop', e => { e.preventDefault(); cv.classList.remove('dropping'); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) importFile(f); });
}

/* ---------------- import and export ---------------- */
function fromJson(j, depth) {
  const num = x => typeof x === 'number' && isFinite(x), grid = Array.from({ length: NW }, (_, i) => nmOf(i));
  const pick = (o, keys) => { for (const k of keys) if (Array.isArray(o[k])) return o[k]; return null; };
  if (Array.isArray(j)) {
    if (j.length > 1 && j.every(num)) return j.length === NW ? { nm: grid, v: j, note: '81 values read as 380 to 780 nm in 5 nm steps.' } : { nm: j.map((_, i) => X0 + (X1 - X0) * i / (j.length - 1)), v: j, note: j.length + ' values without wavelengths, spread evenly over 380 to 780 nm.' };
    if (j.length > 1 && j.every(x => Array.isArray(x) && x.length >= 2)) return { nm: j.map(x => +x[0]), v: j.map(x => +x[1]), note: '' };
    if (j.length > 1 && j.every(x => x && typeof x === 'object')) {
      const nk = ['nm', 'wavelength', 'wavelength_nm', 'lambda', 'wl', 'x'], vk = ['v', 'value', 'spd', 'power', 'intensity', 'y', 'r', 't', 'reflectance', 'transmission'];
      const gk = (o, ks) => { for (const k of ks) if (num(o[k])) return o[k]; return null; };
      const nm = j.map(o => gk(o, nk)), v = j.map(o => gk(o, vk));
      if (nm.every(x => x !== null) && v.every(x => x !== null)) return { nm, v, note: '' };
    }
  } else if (j && typeof j === 'object') {
    const a = pick(j, ['nm', 'wavelength', 'wavelengths', 'wavelength_nm', 'lambda', 'wl', 'x']), b = pick(j, ['v', 'values', 'value', 'spd', 'power', 'intensity', 'y', 'r', 't', 'reflectance', 'transmission', 'data']);
    if (a && b && a.length === b.length) return { nm: a.map(Number), v: b.map(Number), note: '' };
    if (b && !a) return fromJson(b, 1);
    const ks = Object.keys(j).filter(k => num(+k) && num(j[k]));
    if (ks.length > 3) return { nm: ks.map(Number), v: ks.map(k => j[k]), note: '' };
    if (!depth) for (const k of ['spd', 'spectrum', 'data', 'curve']) if (j[k] && typeof j[k] === 'object') { const r = fromJson(j[k], 1); if (r.nm) return r; }
  }
  return { nm: null, v: null, note: '' };
}
function importText(text, fname) {
  const t = String(text).trim(); let p = null;
  if (t[0] === '{' || t[0] === '[') { let j = null; try { j = JSON.parse(t); } catch (e) { j = null; } if (j) { p = fromJson(j, 0); if (j && typeof j === 'object' && !Array.isArray(j) && typeof j.name === 'string' && !fname) fname = j.name; if (p.nm && j && typeof j.name === 'string') fname = j.name; } }
  if (!p || !p.nm) p = BS.parseSpectrumText(t);
  if (!p.nm || p.nm.length < 2) { say('No wavelength and value pairs were found. Expected two numeric columns (wavelength in nm, value) or a JSON file.'); UI.toast('Could not read that spectrum'); return false; }
  const nm = p.nm.map(Number), v = p.v.map(Number); let notes = [p.note].filter(Boolean);
  const lo = Math.min.apply(null, nm), hi = Math.max.apply(null, nm);
  let vals = v;
  if (E.kind === 'fraction') { const mx = Math.max.apply(null, v); if (mx > 1.5 && mx <= 100.5) { vals = v.map(x => x / 100); notes.push('Values looked like percent and were divided by 100.'); } }
  const a = BS.specFromPairs(nm, vals, E.kind === 'fraction' ? 'clamp' : 'zero');
  if (lo > X0 + 0.5 || hi < X1 - 0.5) notes.push('Data covers ' + Math.round(lo) + ' to ' + Math.round(hi) + ' nm; outside that range the curve is ' + (E.kind === 'fraction' ? 'held at the end values.' : 'set to zero.'));
  const nice = safeName((fname || 'Imported spectrum').replace(/\.[A-Za-z0-9]+$/, ''));
  adopt(a, nice, E.kind, nm.length + ' points from ' + Math.round(lo) + ' to ' + Math.round(hi) + ' nm resampled onto the 5 nm grid. ' + notes.join(' '));
  UI.toast('Loaded ' + nice);
  return true;
}
function importFile(f) { UI.readFile(f).then(t => importText(t, f.name), () => UI.toast('Could not read that file')); }
function csvText() {
  const lines = ['# BeamShot spectrum', '# name: ' + safeName(E.name), '# kind: ' + (E.kind === 'emission' ? 'emission, relative power per nm' : E.what.toLowerCase() + ', fraction 0 to 1'), '# wavelength_nm,value'];
  for (let i = 0; i < NW; i++) lines.push(nmOf(i) + ',' + (+E.data[i].toPrecision(7)));
  return lines.join('\n') + '\n';
}
function jsonText() {
  return JSON.stringify({ name: safeName(E.name), kind: E.kind === 'emission' ? 'emission' : E.what.toLowerCase(), unit: E.kind === 'emission' ? 'relative power per nm' : 'fraction', nm: Array.from({ length: NW }, (_, i) => nmOf(i)), v: Array.from(E.data, x => +x.toPrecision(7)) }, null, 1) + '\n';
}

/* ---------------- apply ---------------- */
function apply() {
  const S = UI.S, id = E.target, name = (E.nameInput && E.nameInput.value.trim()) || E.name || 'custom spectrum';
  if (id === 'led') {
    if (peakOf(E.data) <= 0) { UI.toast('The curve is empty'); return; }
    S.cfg.led.spd = BS.normalizeEmission(E.data); S.cfg.led.spdName = name; S.cfg.led.spdKind = 'custom'; S.cfg.led.spdNote = 'A spectrum you loaded or edited.'; S.dirty.led = true;
    UI.cfgChanged(); if (UI.flash && UI.flash.rebuildEditors) UI.flash.rebuildEditors(); UI.toast('Applied to the LED. The beam is re-tracing.');
  } else if (id === 'coat') {
    const rf = S.cfg.reflector; rf.coating = { kind: 'spectrum', spectrum: clampArr(E.data, 0, 0.9995), scaleToLibrary: !!(E.scaleBox && E.scaleBox.checked), name };
    S.dirty.reflector = true; UI.cfgChanged(); if (UI.flash && UI.flash.rebuildEditors) UI.flash.rebuildEditors(); UI.toast('Applied to the reflector coating.');
  } else if (id === 'lens') {
    const ln = S.cfg.lens; ln.kind = 'window'; ln.spectrum = clampArr(E.data, 0.0001, 0.9999); ln.spectrumName = name; S.lensTouched = true; S.dirty.lens = true;
    UI.cfgChanged(); if (UI.flash && UI.flash.rebuildEditors) UI.flash.rebuildEditors(); UI.toast('Applied to the lens.');
  } else if (id.indexOf('slot:') === 0) {
    S.slotSpectra[S.scene + ':' + id.slice(5)] = clampArr(E.data, 0, 0.99); UI.emit('slots'); UI.toast('Applied to the scene material.');
  } else { E.scratch[id] = { v: Float64Array.from(E.data), name }; UI.toast('Kept on the scratch pad.'); }
  E.orig = Float64Array.from(E.data); E.undo = []; E.redo = []; E.edited = false; E.name = name; nameLoaded(name); syncButtons(); schedule();
}
function revertTarget() {
  const S = UI.S, id = E.target, isSlot = id.indexOf('slot:') === 0;
  if (id === 'led') {
    const u = UI.user.leds[S.ledName]; let sp;
    if (u && u.spd) sp = { v: Float64Array.from(u.spd), name: u.spdName || S.ledName, kind: u.spdKind || 'custom', note: u.spdNote || 'Your own LED' }; else sp = BS.defaultLedSpectrum(S.ledName);
    S.cfg.led.spd = sp.v; S.cfg.led.spdName = sp.name; S.cfg.led.spdKind = sp.kind; S.cfg.led.spdNote = sp.note;
  } else if (id === 'coat') {
    const u = UI.user.reflectors[S.reflName];
    S.cfg.reflector.coating = u && u.coating ? UI.clone(u.coating) : { kind: 'metal', metal: 'aluminium', scaleToLibrary: true };
    BS.reviveCfg({ reflector: S.cfg.reflector });
  } else if (id === 'lens') { S.cfg.lens.spectrum = null; delete S.cfg.lens.spectrumName; }
  else if (isSlot) { delete S.slotSpectra[S.scene + ':' + id.slice(5)]; UI.emit('slots'); }
  else return;
  if (!isSlot) { UI.cfgChanged(); if (UI.flash && UI.flash.rebuildEditors) UI.flash.rebuildEditors(); }
  loadTarget(id); UI.toast('Back to the library value.');
}

/* ---------------- left column panels ---------------- */
function fillTargets() {
  const sel = E.targetSel; if (!sel) return;
  const T = E.targets = listTargets(); UI.clear(sel);
  const groups = [['Parts of the flashlight', T.filter(t => /^(led|coat|lens)$/.test(t.id))], ['Test scene materials', T.filter(t => t.id.indexOf('slot:') === 0)], ['Scratch pads', T.filter(t => t.id.indexOf('scratch') === 0)]];
  for (const [g, items] of groups) if (items.length) sel.append(h('optgroup', { label: g }, items.map(t => h('option', { value: t.id }, t.label))));
  sel.value = T.some(t => t.id === E.target) ? E.target : 'led';
}
function info() {
  const el = $('#sp-info'); if (!el) return;
  const id = E.target, k = id.indexOf('slot:') === 0 ? 'slot' : id.indexOf('scratch') === 0 ? 'scratch' : id;
  el.textContent = INFO[k] || '';
}
function targetPanel() {
  const sel = h('select', { id: 'sp-target', 'aria-label': 'What to edit' }); E.targetSel = sel;
  sel.addEventListener('change', () => loadTarget(sel.value));
  return UI.panel('What to edit', [sel, h('p', { id: 'sp-info', class: 'small muted', style: { margin: 0 } }),
    h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => loadTarget(E.target) }, 'Reload current value'))]);
}

function libGroups() {
  const D = BS.D, ill = D.spd.illuminants, G = [];
  G.push({ id: 'ill', label: 'Light sources (CIE, fluorescent, LED, HPS, measured)', kind: 'emission', items: Object.keys(ill).map(k => ({ name: ill[k].name || k, desc: (ill[k].group ? ill[k].group + '. ' : '') + (ill[k].desc || ''), get: () => Float64Array.from(ill[k].v) })) });
  G.push({ id: 'led', label: 'White LED spectra (library)', kind: 'emission', items: D.spd.leds.map(l => ({ name: l.name, desc: 'Measured white LED', get: () => Float64Array.from(l.spd) })) });
  const mine = UI.user.spectra || {}; G.push({ id: 'mine', label: 'My saved spectra', kind: 'any', items: Object.keys(mine).map(k => ({ name: k, desc: mine[k].kind === 'emission' ? 'Saved emission spectrum' : 'Saved ' + (mine[k].what || 'fraction'), srcKind: mine[k].kind, get: () => Float64Array.from(mine[k].v) })) });
  G.push({ id: 'metal', label: 'Metals, normal-incidence reflectance', kind: 'fraction', items: Object.keys(BS.METALS).map(id => ({ name: BS.METALS[id].name, desc: 'Lorentz-Drude fit (Rakic 1998)', get: () => BS.coatingSpectrum({ kind: 'metal', metal: id, scaleToLibrary: false }, 1) })) });
  G.push({ id: 'cc', label: 'ColorChecker patches', kind: 'fraction', items: D.spd.colorchecker.names.map((n, i) => ({ name: n, desc: 'Reflectance of a ColorChecker patch', get: () => Float64Array.from(D.spd.colorchecker.r[i]) })) });
  for (const k of ['leaves', 'skin', 'dupont', 'munsell', 'food', 'clothes', 'sg']) { const c = D.charts[k]; G.push({ id: k, label: c.label, kind: 'fraction', items: c.names.map((n, i) => ({ name: n, desc: c.label, get: () => Float64Array.from(c.r[i]) })) }); }
  const g = D.charts.gels; G.push({ id: 'gels', label: g.label, kind: 'fraction', items: g.names.map((n, i) => ({ name: n, desc: 'Transmission of a lighting gel', get: () => Float64Array.from(g.t[i]) })) });
  return G;
}
function libraryPanel() {
  let groups = libGroups(), gi = 0, shown = [];
  const gsel = h('select', { id: 'sp-libgroup', 'aria-label': 'Library group' }), filter = h('input', { type: 'search', id: 'sp-libfilter', placeholder: 'Filter by name', 'aria-label': 'Filter the list' });
  const list = h('select', { id: 'sp-liblist', size: '8', 'aria-label': 'Library items' }), desc = h('p', { class: 'small muted', style: { margin: 0, minHeight: '2.6em' } });
  const loadBtn = h('button', { class: 'btn primary', type: 'button' }, 'Load into editor');
  function fillGroups() { UI.clear(gsel); groups = libGroups(); groups.forEach((g, i) => gsel.append(h('option', { value: i }, g.label + (g.id === 'mine' ? ' (' + g.items.length + ')' : '')))); gsel.value = gi; }
  function fillList() {
    const g = groups[gi], q = filter.value.trim().toLowerCase(); UI.clear(list); shown = [];
    g.items.forEach((it, i) => { if (!q || it.name.toLowerCase().indexOf(q) >= 0) { shown.push(it); list.append(h('option', { value: shown.length - 1 }, it.name)); } });
    desc.textContent = g.kind === 'emission' ? 'Light source spectra. Good for the LED emission target.' : g.kind === 'fraction' ? 'Reflectance or transmission curves. Good for coatings, lenses and scene materials.' : 'Spectra you saved earlier.';
    if (!shown.length) desc.textContent = g.id === 'mine' ? 'Nothing saved yet. Use "Save to my spectra" below.' : 'No match.';
  }
  function pick() { const it = shown[+list.value]; if (it) desc.textContent = it.name + ': ' + (it.desc || ''); }
  function load() { const it = shown[+list.value]; if (!it) { UI.toast('Pick an item first'); return; } const g = groups[gi]; adopt(it.get(), it.name, it.srcKind || g.kind, 'Loaded "' + it.name + '".'); }
  gsel.addEventListener('change', () => { gi = +gsel.value; filter.value = ''; fillList(); });
  filter.addEventListener('input', fillList); list.addEventListener('change', pick); list.addEventListener('dblclick', load); loadBtn.addEventListener('click', load);
  fillGroups(); fillList();
  E.refreshLib = () => { fillGroups(); fillList(); };
  return UI.panel('Library', [gsel, filter, list, desc, h('div', { class: 'row' }, loadBtn),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Data from the colorchecker project (illuminants, LED spectra, colour charts, gels) and the Rakic metal fits.')]);
}

const GEN = {
  emission: [
    { id: 'gauss', label: 'Gaussian line', p: [['Centre', 'nm', 520, 380, 780, 1], ['FWHM', 'nm', 30, 2, 300, 1]], make: p => BS.gaussianSpec(p[0], p[1]) },
    { id: 'bb', label: 'Blackbody', p: [['Temperature', 'K', 2800, 1000, 20000, 10]], make: p => BS.blackbody(p[0]) },
    { id: 'day', label: 'Daylight (CIE D series)', p: [['CCT', 'K', 6500, 4000, 25000, 50]], make: p => BS.daylightSpd(p[0]) },
    { id: 'pc', label: 'Phosphor-converted white LED', p: [['CCT', 'K', 4000, 2000, 10000, 50], ['Pump peak', 'nm', 451, 420, 480, 1], ['Phosphor peak', 'nm', 565, 520, 640, 1], ['Phosphor FWHM', 'nm', 118, 60, 200, 1]], make: p => BS.pcLedForCct(p[0], { pump: p[1], peak: p[2], fwhm: p[3] }) },
    { id: 'eq', label: 'Equal energy', p: [], make: () => BS.newSpec(1) }
  ],
  fraction: [
    { id: 'flat', label: 'Flat', p: [['Value', '', 0.5, 0, 1, 0.01]], make: p => BS.newSpec(p[0]) },
    { id: 'edge', label: 'Edge or step (filter edge)', p: [['Edge', 'nm', 550, 380, 780, 1], ['Width', 'nm', 20, 1, 200, 1], ['Below the edge', '', 0.02, 0, 1, 0.01], ['Above the edge', '', 0.9, 0, 1, 0.01]],
      make: p => { const a = new Float64Array(NW), k = Math.max(0.5, p[1]) / 4.4; for (let i = 0; i < NW; i++) a[i] = p[2] + (p[3] - p[2]) / (1 + Math.exp(-(nmOf(i) - p[0]) / k)); return a; } },
    { id: 'band', label: 'Band or notch', p: [['Centre', 'nm', 550, 380, 780, 1], ['FWHM', 'nm', 40, 2, 300, 1], ['Base', '', 0.05, 0, 1, 0.01], ['Peak', '', 0.9, 0, 1, 0.01]],
      make: p => { const g = BS.gaussianSpec(p[0], p[1]), a = new Float64Array(NW); for (let i = 0; i < NW; i++) a[i] = p[2] + (p[3] - p[2]) * g[i]; return a; } }
  ]
};
function generatePanel() {
  const gsel = h('select', { id: 'sp-gen', 'aria-label': 'Generator' }), pbox = h('div', { class: 'fgrid' }), share = h('input', { type: 'number', min: 1, max: 90, step: 1, value: 15, 'aria-label': 'Share of power in percent' });
  let cur = null, vals = [];
  const shareRow = h('div', { class: 'field' }, h('label', null, 'Share when adding', h('span', { class: 'u' }, '%')), share);
  function build() {
    const list = GEN[E.kind] || GEN.fraction; const keep = gsel.value; UI.clear(gsel);
    list.forEach(g => gsel.append(h('option', { value: g.id }, g.label))); gsel.value = list.some(g => g.id === keep) ? keep : list[0].id; params();
  }
  function params() {
    const list = GEN[E.kind] || GEN.fraction; cur = list.find(g => g.id === gsel.value) || list[0]; vals = cur.p.map(p => p[2]); UI.clear(pbox);
    cur.p.forEach((p, i) => {
      const inp = h('input', { type: 'number', min: p[3], max: p[4], step: p[5], value: p[2], 'aria-label': p[0] });
      inp.addEventListener('input', () => { const v = parseFloat(inp.value); if (isFinite(v)) vals[i] = Math.min(p[4], Math.max(p[3], v)); });
      pbox.append(h('div', { class: 'field' }, h('label', null, p[0], p[1] ? h('span', { class: 'u' }, p[1]) : null), inp));
    });
    shareRow.hidden = E.kind !== 'emission' || cur.id === 'eq' ? true : false;
  }
  gsel.addEventListener('change', params);
  E.rebuildGen = build;
  const replace = h('button', { class: 'btn primary', type: 'button', onclick: () => { if (!cur) return; adopt(cur.make(vals), cur.label, E.kind, 'Generated: ' + cur.label + '.'); } }, 'Replace curve');
  const add = h('button', { class: 'btn', type: 'button', onclick: () => {
    if (!cur || E.kind !== 'emission') return; const s = Math.min(0.9, Math.max(0.01, (parseFloat(share.value) || 15) / 100));
    const a = BS.normalizeEmission(E.data), g = BS.normalizeEmission(cur.make(vals)), o = new Float64Array(NW); for (let i = 0; i < NW; i++) o[i] = a[i] * (1 - s) + g[i] * s;
    adopt(o, E.name, 'emission', 'Added ' + cur.label + ' with ' + Math.round(s * 100) + ' % of the power.');
  } }, 'Add to curve');
  build();
  const addBtn = add; E.addBtn = addBtn;
  const panel = UI.panel('Generate', [gsel, pbox, shareRow, h('div', { class: 'row' }, replace, addBtn)]);
  return panel;
}

function transformPanel() {
  const mult = h('input', { type: 'number', value: 1.2, step: 0.05, min: 0, 'aria-label': 'Scale factor' });
  const shift = h('input', { type: 'number', value: 10, step: 1, 'aria-label': 'Shift in nanometres' });
  const op = (fn, msg) => () => { pushUndo(); fn(); changed(); say(msg || ''); };
  const b = (t, f, title) => h('button', { class: 'btn sm', type: 'button', title: title || '', onclick: f }, t);
  const lab = t => h('label', { class: 'small muted', style: { width: '78px' } }, t);
  return UI.panel('Adjust', [
    h('div', { class: 'row' },
      b('Normalise', op(() => { E.data = toPeak(E.data); setYmax(); }), 'Scale so the highest point is 1'),
      b('Smooth', op(() => { E.data = smooth1(E.data); }), 'Average neighbouring points'),
      b('Smooth x4', op(() => { let a = E.data; for (let i = 0; i < 4; i++) a = smooth1(a); E.data = a; })),
      b('Clamp', op(() => { E.data = clampArr(E.data, 0, E.kind === 'fraction' ? 1 : 1e9); }), 'Limit values to the range 0 to 1 (emission: remove negative values)'),
      b('Invert', op(() => { const a = new Float64Array(NW), m = E.kind === 'fraction' ? 1 : peakOf(E.data); for (let i = 0; i < NW; i++) a[i] = Math.max(0, m - E.data[i]); E.data = a; }), 'Turn the curve upside down (1 minus value)'),
      b('Clear', op(() => { E.data = new Float64Array(NW); }), 'Set every point to zero')),
    h('div', { class: 'row' }, lab('Multiply by'), h('div', { style: { width: '76px' } }, mult),
      b('Multiply', op(() => { const f = parseFloat(mult.value); if (!isFinite(f) || f < 0) return; const a = new Float64Array(NW); for (let i = 0; i < NW; i++) a[i] = E.data[i] * f; E.data = E.kind === 'fraction' ? clampArr(a, 0, 1) : a; autoY(); }), 'Multiply every point')),
    h('div', { class: 'row' }, lab('Shift by'), h('div', { style: { width: '76px' } }, shift), h('span', { class: 'small muted' }, 'nm'),
      b('Shift', op(() => { const nm = parseFloat(shift.value); if (!isFinite(nm)) return; const src = E.data, a = new Float64Array(NW); for (let i = 0; i < NW; i++) { const x = nmOf(i) - nm; a[i] = x < X0 || x > X1 ? (E.kind === 'fraction' ? (x < X0 ? src[0] : src[NW - 1]) : 0) : BS.sampleSpec(src, x); } E.data = a; }), 'Move the curve along the wavelength axis'))
  ]);
}

function filesPanel() {
  const file = h('input', { type: 'file', id: 'sp-file', accept: '.csv,.txt,.tsv,.dat,.spd,.json,text/plain,text/csv,application/json', 'aria-label': 'Import a spectrum file' });
  file.addEventListener('change', () => { const f = file.files && file.files[0]; if (f) importFile(f); file.value = ''; });
  const paste = h('textarea', { id: 'sp-paste', rows: '4', placeholder: 'Paste two columns here: wavelength in nm, then the value. Commas, tabs, spaces or semicolons all work.', spellcheck: 'false', 'aria-label': 'Paste spectrum text' });
  const mineSel = h('select', { id: 'sp-mine', 'aria-label': 'My saved spectra' });
  function fillMine() {
    UI.clear(mineSel); const m = UI.user.spectra || {}, ks = Object.keys(m);
    if (!ks.length) mineSel.append(h('option', { value: '' }, 'Nothing saved yet')); else ks.forEach(k => mineSel.append(h('option', { value: k }, k)));
  }
  fillMine(); E.fillMine = fillMine;
  E.saveMine = () => { const nm = safeName(E.nameInput.value || E.name); UI.user.spectra = UI.user.spectra || {}; UI.user.spectra[nm] = { kind: E.kind, what: E.what, v: Array.from(E.data) }; UI.saveUser(); fillMine(); mineSel.value = nm; if (E.refreshLib) E.refreshLib(); UI.toast('Saved "' + nm + '" to my spectra'); };
  const loadMine = () => { const m = (UI.user.spectra || {})[mineSel.value]; if (m) adopt(Float64Array.from(m.v), mineSel.value, m.kind, 'Loaded "' + mineSel.value + '".'); };
  const delMine = () => { if (UI.user.spectra && UI.user.spectra[mineSel.value]) { delete UI.user.spectra[mineSel.value]; UI.saveUser(); fillMine(); if (E.refreshLib) E.refreshLib(); UI.toast('Deleted'); } };
  const exp = (kind) => () => { const nm = safeName(E.nameInput.value || E.name); if (kind === 'csv') UI.saveText(nm + '.csv', csvText(), 'text/csv'); else UI.saveText(nm + '.json', jsonText(), 'application/json'); };
  return UI.panel('Import, export and save', [
    h('div', { class: 'field wide' }, h('label', null, 'Import a CSV, TXT or JSON file'), file),
    paste, h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => { const t = paste.value; if (t.trim()) importText(t, 'Pasted spectrum'); else UI.toast('Paste some numbers first'); } }, 'Use pasted values'),
      h('span', { class: 'small muted' }, 'or drop a file onto the curve')),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: exp('csv') }, 'Export CSV'), h('button', { class: 'btn', type: 'button', onclick: exp('json') }, 'Export JSON')),
    h('h4', null, 'My spectra'),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, mineSel), h('button', { class: 'btn sm', type: 'button', onclick: loadMine }, 'Load'), h('button', { class: 'btn sm danger', type: 'button', onclick: delMine }, 'Delete')),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Save the current curve under the name on the right. Saved spectra stay in this browser. Imported curves are resampled onto the 380 to 780 nm grid with 5 nm steps.')
  ]);
}

/* ---------------- right column ---------------- */
function syncButtons() {
  if (!E.applyBtn) return;
  const id = E.target, scratch = id.indexOf('scratch') === 0, T = targetById(id), short = id === 'led' ? 'the LED' : id === 'coat' ? 'the coating' : id === 'lens' ? 'the lens' : scratch ? 'the pad' : 'the scene material';
  E.applyBtn.textContent = scratch ? 'Keep on the pad' : 'Apply to ' + short; E.applyBtn.disabled = false;
  E.revertBtn.hidden = scratch; E.revertBtn.textContent = id.indexOf('slot:') === 0 ? 'Remove the override' : 'Restore library value';
  E.undoBtn.disabled = !E.undo.length; E.redoBtn.disabled = !E.redo.length; E.resetBtn.disabled = !E.edited;
  if (E.scaleRow) E.scaleRow.hidden = id !== 'coat';
  if (E.rebuildGen && E.genKind !== E.kind) { E.genKind = E.kind; E.rebuildGen(); }
  if (E.addBtn) E.addBtn.hidden = E.kind !== 'emission';
  const ov = id.indexOf('slot:') === 0 ? UI.S.slotSpectra[UI.S.scene + ':' + id.slice(5)] : null;
  const st = $('#sp-status'); if (st) {
    let t = '';
    if (id === 'led') t = UI.S.cfg.led.spdName ? 'In use: ' + UI.S.cfg.led.spdName : '';
    else if (id === 'coat') t = 'In use: ' + coatLabel(UI.S.cfg.reflector.coating);
    else if (id === 'lens') t = UI.S.cfg.lens.spectrum ? 'In use: ' + (UI.S.cfg.lens.spectrumName || 'custom curve') : 'In use: flat ' + Math.round(100 * (+UI.S.cfg.lens.net_T || 0.98)) + ' %';
    else if (id.indexOf('slot:') === 0) t = ov ? 'In use: custom curve' : 'In use: library material';
    st.textContent = t;
  }
  if (T && E.kind !== T.kind) E.kind = T.kind;
}
function rightColumn() {
  const cv = h('canvas', { id: 'sp-canvas', class: 'plot', tabindex: '0', role: 'img', 'aria-label': 'Spectrum editor. Drag to draw. With the keyboard, use the arrow keys to move along the curve and up or down to change a value.' });
  E.cv = cv; wireCanvas(cv);
  const modeSeg = UI.seg([['draw', 'Draw'], ['smooth', 'Smooth']], 'draw', v => { E.mode = v; schedule(); });
  const brush = h('input', { type: 'range', min: 5, max: 80, step: 1, value: E.brush, 'aria-label': 'Brush width in nanometres' }), brushOut = h('span', { class: 'mono small' }, E.brush + ' nm');
  brush.addEventListener('input', () => { E.brush = +brush.value; brushOut.textContent = E.brush + ' nm'; schedule(); });
  E.undoBtn = h('button', { class: 'btn sm', type: 'button', onclick: undo, 'aria-label': 'Undo' }, 'Undo'); E.redoBtn = h('button', { class: 'btn sm', type: 'button', onclick: redo, 'aria-label': 'Redo' }, 'Redo');
  E.resetBtn = h('button', { class: 'btn sm', type: 'button', onclick: () => { pushUndo(); E.data = Float64Array.from(E.orig); E.edited = false; unmarkEdited(); setYmax(); say('Curve reset to the loaded value.'); changed(); } }, 'Reset curve');
  const tools = h('div', { class: 'row' }, modeSeg, h('label', { class: 'small muted' }, 'Brush'), h('div', { style: { width: '110px' } }, brush), brushOut, h('span', { class: 'grow' }), E.undoBtn, E.redoBtn, E.resetBtn);
  E.applyBtn = h('button', { class: 'btn primary', type: 'button', onclick: apply }, 'Apply');
  E.revertBtn = h('button', { class: 'btn', type: 'button', onclick: revertTarget }, 'Restore library value');
  const scaleBox = h('input', { type: 'checkbox', id: 'sp-scale' }); E.scaleBox = scaleBox;
  E.scaleRow = h('label', { class: 'small', style: { display: 'flex', gap: '8px', alignItems: 'flex-start' }, hidden: true }, scaleBox, h('span', null, 'Scale to the reflector’s catalogue reflectivity. Keeps the colour of the curve but uses the library value as the average brightness.'));
  const nameIn = h('input', { type: 'text', id: 'sp-name', 'aria-label': 'Name of this spectrum', placeholder: 'Name' }); E.nameInput = nameIn; nameIn.addEventListener('input', () => { E.name = nameIn.value; E.userNamed = true; });
  const saveBtn = h('button', { class: 'btn', type: 'button', onclick: () => E.saveMine && E.saveMine() }, 'Save to my spectra');
  const apply_ = h('div', { class: 'stack', style: { gap: '8px' } }, h('div', { class: 'row' }, h('div', { class: 'grow' }, nameIn), saveBtn), h('div', { class: 'row' }, E.applyBtn, E.revertBtn, h('span', { id: 'sp-status', class: 'small muted' })), E.scaleRow, h('p', { id: 'sp-msg', class: 'small muted', style: { margin: 0 }, role: 'status' }));
  return h('div', { class: 'stack' },
    UI.panel('Spectrum', [tools, cv, h('p', { class: 'small muted', style: { margin: 0 } }, 'Drag across the curve to draw. Hold Shift to smooth. Arrow keys work when the curve has focus.'), h('div', { id: 'sp-readout' })]),
    UI.panel('Use this spectrum', [apply_]));
}

/* ---------------- tab ---------------- */
function init() {
  const panel = UI.tabs.spectra.panel;
  const right = rightColumn();
  const left = h('div', { class: 'stack' }, targetPanel(), libraryPanel(), generatePanel(), transformPanel(), filesPanel());
  panel.append(h('div', { class: 'cols wide spectra-cols' }, right, left));
  fillTargets(); loadTarget(E.target);
  UI.on('slots', () => { syncButtons(); });
  UI.on('fl', () => {
    if (!UI.tabs.spectra.shown) return;
    fillTargets();
    if (!E.edited && /^(led|coat|lens)$/.test(E.target)) loadTarget(E.target); else syncButtons();
  });
  let rz = 0; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(schedule, 100); });
  try { new MutationObserver(() => setTimeout(schedule, 50)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) { /* optional */ }
  const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)'); if (mq && mq.addEventListener) mq.addEventListener('change', () => setTimeout(schedule, 50));
}
UI.spectra.edit = function (id) {
  UI.showTab('spectra');
  if (id && targetById(id)) loadTarget(id);
};
UI.addTab('spectra', 'Spectra', { init, show() { fillTargets(); if (E.refreshLib) E.refreshLib(); if (E.fillMine) E.fillMine(); syncButtons(); setTimeout(() => { draw(); readouts(); }, 0); } });
})();
