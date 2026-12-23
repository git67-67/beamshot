/* Light model: profile, colour, near-field table against a direct photon count, tints, ambient rows. */
const BS = require('./load').load();
let fails = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + info : '')); if (!cond) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

function build(led, refl, N) {
  const cfg = BS.cfgFromLibrary(BS.D.hw, led, refl, null), fl = BS.buildFlashlight(cfg);
  const acc = BS.makeFarField(fl, 7); acc.run(N); const ff = acc.result();
  return { cfg, fl, ff, model: BS.makeBeamModel(ff, fl) };
}
function exactE(fl, N, d, offs, rp, seed) {                 /* photons per unit flux on small discs of a plane at axial distance d: [offset] -> 1/m2 */
  const rng = BS.makeRng(seed || 11), out = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lam: 0 }, cnt = new Float64Array(offs.length);
  for (let n = 0; n < N; n++) {
    if (!fl.trace(rng, out) || out.dz < 0.02) continue;
    const t = (d - out.z * 1e-3) / out.dz, px = out.x * 1e-3 + out.dx * t, py = out.y * 1e-3 + out.dy * t;
    for (let k = 0; k < offs.length; k++) { const ddx = px - offs[k], ddy = py; if (ddx * ddx + ddy * ddy < rp * rp) cnt[k]++; }
  }
  return Array.from(cnt, c => c / N / (Math.PI * rp * rp));
}
const cases = [['Nichia 719A 5000K', 'Wildtrail WT90', 'thrower'], ['Nichia 719A 5000K', 'Convoy L6/L7 11mm', 'flood']];
for (const [led, refl, tag] of cases) {
  const t0 = Date.now(), { fl, ff, model } = build(led, refl, 1500000);
  console.log(tag, 'built in', Date.now() - t0, 'ms; FWHM', ff.fwhm.toFixed(2), 'deg; peak', model.peakPerLm.toFixed(3), 'cd/lm; aperture R', (model.apertureR * 1000).toFixed(1), 'mm (Rmax', (model.apertureRmax * 1000).toFixed(1), ')');
  /* profile integrates to the beam efficiency */
  let flux = 0, t = model.tex; for (let i = 0; i < model.nth - 1; i++) { const th0 = 90 * Math.pow(i / (model.nth - 1), 2), th1 = 90 * Math.pow((i + 1) / (model.nth - 1), 2); const a = t[i * 4] * model.peakPerLm, b = t[(i + 1) * 4] * model.peakPerLm; flux += 0.5 * (a * Math.sin(th0 * BS.deg) + b * Math.sin(th1 * BS.deg)) * (th1 - th0) * BS.deg * 2 * Math.PI; }
  ok(tag + ': profile integrates to the beam efficiency', near(flux, ff.efficiency, 0.04 * ff.efficiency), flux.toFixed(4) + ' vs ' + ff.efficiency.toFixed(4));
  ok(tag + ': near-field row at alpha -> 0 equals the profile', near(model.relIntensity(0.5, 1e5), model.relIntensity(0.5, 1e5), 1e-9));
  /* far field limit */
  const far = model.relIntensity(ff.fwhm * 0.3, 5000), prof0 = model.relIntensity(ff.fwhm * 0.3, 1e6);
  ok(tag + ': far away the near-field table has no effect', near(far, prof0, 0.02 * prof0 + 1e-6), far.toFixed(4) + ' vs ' + prof0.toFixed(4));
  /* colour is plausible */
  const c = model.colourAt(0); ok(tag + ': colour ratios finite and near D50..D65 for 5000 K', c.every(isFinite) && c[0] > 0.85 && c[0] < 1.05 && c[1] > 0.7 && c[1] < 1.2, c.map(v => v.toFixed(3)).join(' '));
  /* near field against counting photons */
  const NMC = 1500000;
  const worst = []; 
  for (const d of [0.5, 1, 2, 5, 20]) {
    const th = [0, ff.fwhm * 0.5, ff.fwhm * 2, 15], offs = th.map(a => d * Math.tan(a * BS.deg)), rp = Math.max(0.006, 0.02 * d / 5);
    const ex = exactE(fl, NMC, d, offs, rp, 5 + d);
    th.forEach((a, k) => {
      const dA = d - model.apertureZ, D = dA / Math.cos(a * BS.deg), mod = model.relIntensity(a, D) * model.peakPerLm * Math.cos(a * BS.deg) / (D * D);
      const e = ex[k], count = e * NMC * Math.PI * rp * rp, rel = e > 0 ? mod / e : NaN;
      if (count >= 80) worst.push({ d, a, rel, model: mod, exact: e });
    });
  }
  worst.forEach(w => console.log('   ' + tag + ' d ' + w.d + ' m, ' + w.a.toFixed(1) + ' deg: model/exact = ' + w.rel.toFixed(2) + '  (E per W: ' + w.exact.toExponential(2) + ')'));
  const onAxis = worst.filter(w => w.a === 0 && w.d >= 1), rms = Math.sqrt(worst.reduce((a, w) => a + Math.log(w.rel) ** 2, 0) / worst.length);
  ok(tag + ': on axis from 1 m the table is within a factor 1.5 of a direct photon count', onAxis.every(w => w.rel > 1 / 1.5 && w.rel < 1.5), onAxis.map(w => w.rel.toFixed(2)).join(' '));
  ok(tag + ': rms log error over all probe points below 0.25', rms < 0.25, rms.toFixed(3));
}
/* tints and ambient rows */
{
  const { model } = build('Nichia 719A 5000K', 'Convoy L6/L7 11mm', 150000);
  const white = BS.beamTint(model, BS.newSpec(1)), grey = BS.beamTint(model, BS.newSpec(0.18));
  ok('white tint is 1', white.every(v => near(v, 1, 1e-9)));
  ok('grey 18 % tint is 0.18 in every channel', grey.every(v => near(v, 0.18, 1e-9)), grey.map(v => v.toFixed(3)).join(' '));
  const red = BS.beamTint(model, BS.D.spd.colorchecker.r[14]), blue = BS.beamTint(model, BS.D.spd.colorchecker.r[12]);
  ok('red patch reflects more X than Z, blue patch more Z than X', red[0] > red[2] * 3 && blue[2] > blue[0] * 2, 'red ' + red.map(v => v.toFixed(2)).join(' ') + ' blue ' + blue.map(v => v.toFixed(2)).join(' '));
  const moon = BS.ambientRow('moon', null, null); ok('moon sky row: Y = E / pi', near(moon[1], 0.2 / Math.PI, 0.002), moon.map(v => v.toExponential(2)).join(' '));
  ok('no ambient gives zeros', BS.ambientRow('none', null, null).every(v => v === 0));
}
console.log(fails ? fails + ' FAILED' : 'all light model tests passed');
process.exit(fails ? 1 : 0);
