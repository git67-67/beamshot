const BS = require('./load').load();
let fails = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + info : '')); if (!cond) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const hw = BS.D.hw;
// ---- metals
const R = (id, nm) => { const nk = BS.metalNK(id, nm); return ((nk[0] - 1) ** 2 + nk[1] ** 2) / ((nk[0] + 1) ** 2 + nk[1] ** 2); };
ok('Al R(550) ~0.91', near(R('aluminium', 550), 0.91, 0.02), R('aluminium', 550).toFixed(3));
ok('Ag R(550) 0.95-0.99 (LD fit)', near(R('silver', 550), 0.97, 0.025), R('silver', 550).toFixed(3));
ok('Au R(450) low, R(650) high', R('gold', 450) < 0.5 && R('gold', 650) > 0.9, R('gold', 450).toFixed(2) + ' / ' + R('gold', 650).toFixed(2));
ok('Cu R(650) > R(450)', R('copper', 650) > 0.9 && R('copper', 450) < 0.7, R('copper', 450).toFixed(2) + ' / ' + R('copper', 650).toFixed(2));
// ---- helper: ideal point-source config at the focus
function idealCfg(over) {
  const base = BS.cfgFromLibrary(hw, 'Nichia 519A 5000K', 'Convoy T2/T3', null);
  base.led = Object.assign(base.led, { die_length_mm: 0.002, die_width_mm: 0.002, shape: 'square', die_layout: 'monolithic', dome_size_mm: 0, refractive_index: 1, footprint_x_mm: 0.5, footprint_y_mm: 0.5, height_mm: 0 });
  base.reflector = Object.assign(base.reflector, { opening_diameter_mm: 1.0, thickness_height_mm: 0, reflectivity_smooth: 1, reflectivity_op: 1, reflectivity_cylinder: 1, coating: { kind: 'neutral' }, finish: 'smooth', surface_roughness_nm: 0 });
  base.lens = { kind: 'none' };
  return Object.assign(base, over || {});
}
function run(fl, N, seed) {
  const rng = BS.makeRng(seed || 1), out = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lam: 0 }, ex = [];
  let n = 0;
  for (let i = 0; i < N; i++) if (fl.trace(rng, out)) { n++; ex.push([out.x, out.y, out.dx, out.dy, out.dz, out.lam]); }
  return { n, ex, N };
}
// ---- collimation by a perfect parabola
{
  const fl = BS.buildFlashlight(idealCfg()), g = fl.geo;
  const thm = Math.atan(g.Rmax / g.H), res = run(fl, 200000);
  let col = 0, tot = 0, maxd = 0;
  for (const e of res.ex) { const th = Math.acos(e[4]); if (th < 0.3 * BS.deg) col++; }
  const expect = Math.cos(thm) ** 2;
  console.log('   f=' + g.f.toFixed(3) + ' ez=' + g.ez.toFixed(3) + ' zBottom=' + g.zBottom.toFixed(3) + ' Rmax=' + g.Rmax.toFixed(2) + ' H=' + g.H + ' theta_m=' + (thm / BS.deg).toFixed(2));
  ok('all photons exit (R=1, no lens)', res.n / res.N > 0.995, (res.n / res.N).toFixed(4));
  ok('collimated fraction = cos^2(theta_m)', near(col / res.n, expect, 0.01), (col / res.n).toFixed(4) + ' vs ' + expect.toFixed(4));
}
// ---- lens: slab transmission
function slab(kAR, nT) {
  const cfg = idealCfg(); cfg.lens = { kind: 'window', thickness_mm: 2, n_d: 1.52, abbe: 60, ar: kAR, net_T: nT, finish: 'clear' };
  const fl = BS.buildFlashlight(cfg), rng = BS.makeRng(5), out = {}; let ex = 0; const N = 200000, z0 = fl.geo.zTop - 0.5;
  for (let i = 0; i < N; i++) if (fl.propagate(0, 0, z0, 0, 0, 1, 550, rng, out)) ex++;
  return ex / N;
}
{
  const R0 = ((1.52 - 1) / 2.52) ** 2, T0 = (1 - R0) / (1 + R0);
  const t = slab(1, 0.98); ok('uncoated slab T = (1-R)/(1+R)', near(t, T0, 0.003), t.toFixed(4) + ' vs ' + T0.toFixed(4));
  const t2 = slab(0.12, 0.98); ok('AR-coated slab reaches library T = 0.98', near(t2, 0.98, 0.003), t2.toFixed(4));
  const t3 = slab(0.12, 0.90); ok('AR-coated slab reaches T = 0.90', near(t3, 0.90, 0.004), t3.toFixed(4));
}
// ---- gasket: "round" is a circular hole of the inner diameter, "square" a square hole whose side is the inner diameter
{
  const mk = shape => {
    const c = idealCfg(); c.reflector.opening_diameter_mm = 4; c.led.height_mm = 0.5;
    c.gasket = { name: 'test', wall_shape: shape, outer_diameter_mm: 3.4, inner_diameter_mm: 1.6, thickness_mm: 0.3, total_height_mm: 0.8, reflectivity: 0, specularity: 0 };
    return BS.buildFlashlight(c);
  };
  const fr = mk('round'), fq = mk('square');
  ok('gasket: round hole, radius = inner / 2', fr.geo.gOn && near(fr.geo.rG, 0.8, 1e-9), fr.geo.rG.toFixed(3));
  ok('gasket: square hole, half diagonal = inner / 2 x sqrt 2', fq.geo.gOn && near(fq.geo.rG, 0.8 * Math.SQRT2, 1e-9), fq.geo.rG.toFixed(3));
  const er = run(fr, 40000, 3).n / 40000, eq = run(fq, 40000, 3).n / 40000;
  ok('gasket: a square hole of the same size lets more light out than a round one', eq > er + 0.01, 'exit share ' + eq.toFixed(3) + ' (square) vs ' + er.toFixed(3) + ' (round)');
}
// ---- dome: point source at dome centre
{
  const cfg = idealCfg(); cfg.led.dome_size_mm = 3.1; cfg.led.refractive_index = 1.41; cfg.led.footprint_x_mm = 3.5; cfg.led.footprint_y_mm = 3.5;
  cfg.reflector.opening_diameter_mm = 5.1;
  const fl = BS.buildFlashlight(cfg), res = run(fl, 200000), T = 1 - ((1.41 - 1) / 2.41) ** 2;
  ok('dome centre source: Fresnel transmission 1-R', near(res.n / res.N, T, 0.004), (res.n / res.N).toFixed(4) + ' vs ' + T.toFixed(4));
}
// ---- frosted lens spread
{
  const cfg = idealCfg(); cfg.lens = { kind: 'window', thickness_mm: 2, n_d: 1.52, abbe: 60, ar: 0.12, net_T: 0.98, finish: 'frosted', diffusion_fwhm_deg: 10 };
  const fl = BS.buildFlashlight(cfg), rng = BS.makeRng(9), out = {}; let s = 0, s2 = 0, n = 0;
  for (let i = 0; i < 100000; i++) if (fl.propagate(0, 0, fl.geo.zTop - 0.5, 0, 0, 1, 550, rng, out)) { s += out.dx; s2 += out.dx * out.dx; n++; }
  const sd = Math.sqrt(s2 / n - (s / n) ** 2) / BS.deg;
  ok('frosted lens: 1-D sigma = FWHM/2.355 = 4.25 deg', near(sd, 4.246, 0.15), sd.toFixed(3));
}
// ---- orange peel widens the beam and conserves energy
{
  const smooth = run(BS.buildFlashlight(idealCfg()), 100000, 3);
  const c2 = idealCfg(); c2.reflector.finish = 'orange_peel'; c2.reflector.op_dimple_depth_um = 20; c2.reflector.op_dimple_pitch_mm = 1.0;
  const op = run(BS.buildFlashlight(c2), 100000, 3);
  const frac = r => r.ex.filter(e => Math.acos(e[4]) < 0.3 * BS.deg).length / r.n;
  const m50 = r => { const a = r.ex.map(e => Math.acos(e[4]) / BS.deg).sort((x, y) => x - y); return a[Math.floor(a.length * 0.5)]; };
  console.log('   smooth collimated ' + frac(smooth).toFixed(3) + ', OP collimated ' + frac(op).toFixed(3) + ', median angle smooth ' + m50(smooth).toFixed(2) + ' OP ' + m50(op).toFixed(2));
  ok('orange peel: fewer photons in the 0.3 deg core', frac(op) < 0.35 * frac(smooth));
  ok('orange peel: energy kept (R=1)', op.n / op.N > 0.97, (op.n / op.N).toFixed(4));
}
// ---- colour over angle: yellow ring (direct photons, reflector absorbing so exit angle = emission angle)
{
  const cfg = idealCfg(); cfg.led.color_tau = 0.5; cfg.reflector.reflectivity_smooth = 0; cfg.reflector.reflectivity_cylinder = 0; cfg.lens = { kind: 'none' };
  cfg.led.spd = BS.D.spd.illuminants['LED-B5'].v.slice();
  const fl = BS.buildFlashlight(cfg), res = run(fl, 600000, 11);
  const bins = [[0, 8], [14, 22], [26, 32]], cct = [];
  for (const b of bins) { const S = BS.newSpec(); for (const e of res.ex) { const th = Math.acos(e[4]) / BS.deg; if (th >= b[0] && th < b[1]) S[Math.round((e[5] - 380) / 5)]++; } cct.push(BS.cctDuv(S).cct); }
  console.log('   CCT by emission angle bins 0-8, 14-22, 26-32: ' + cct.map(c => c.toFixed(0)).join(', '));
  ok('colour over angle: CCT drops with angle', cct[2] < cct[1] && cct[1] < cct[0] - 30);
}
// ---- every library emitter x several reflectors: no crash, sane efficiency, unit directions
{
  const emitters = Object.keys(hw.emitters), refl = Object.keys(hw.reflectors), gk = Object.keys(hw.gaskets);
  let bad = 0, worst = '', minEff = 1, maxEff = 0, count = 0, warn = 0;
  for (let i = 0; i < emitters.length; i++) {
    for (let j = 0; j < refl.length; j += 7) {
      const cfg = BS.cfgFromLibrary(hw, emitters[i], refl[(j + i) % refl.length], gk[(i + j) % gk.length]);
      const fl = BS.buildFlashlight(cfg); warn += fl.warnings.length ? 1 : 0;
      const rng = BS.makeRng(100 + i), out = {}; let n = 0, nan = 0;
      for (let k = 0; k < 6000; k++) if (fl.trace(rng, out)) { n++; const L = Math.hypot(out.dx, out.dy, out.dz); if (!(Math.abs(L - 1) < 1e-6) || !isFinite(out.x) || out.dz <= 0) nan++; }
      const eff = n / 6000; count++;
      if (nan) { bad++; worst = emitters[i] + ' / ' + refl[(j + i) % refl.length]; }
      minEff = Math.min(minEff, eff); maxEff = Math.max(maxEff, eff);
    }
  }
  ok('library sweep: ' + count + ' combos, no bad photons', bad === 0, worst);
  console.log('   efficiency range ' + minEff.toFixed(2) + ' - ' + maxEff.toFixed(2) + ', combos with a geometry warning: ' + warn);
}
console.log(fails ? fails + ' FAILED' : 'all optics tests passed');
process.exit(fails ? 1 : 0);
