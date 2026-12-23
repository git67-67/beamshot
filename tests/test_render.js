const BS = require('./load').load();
let fails = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + info : '')); if (!cond) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const hw = BS.D.hw;
// a Lambertian-emitting head with no reflector reflectance: only the direct cone (theta < theta_m) leaves
function directCfg() {
  const c = BS.cfgFromLibrary(hw, 'Nichia 519A 5000K', 'Convoy T2/T3', null);
  Object.assign(c.led, { die_length_mm: 0.002, die_width_mm: 0.002, shape: 'square', die_layout: 'monolithic', dome_size_mm: 0, refractive_index: 1, footprint_x_mm: 0.5, footprint_y_mm: 0.5, height_mm: 0 });
  Object.assign(c.reflector, { opening_diameter_mm: 1.0, thickness_height_mm: 0, reflectivity_smooth: 0, reflectivity_op: 0, reflectivity_cylinder: 0, coating: { kind: 'neutral' }, finish: 'smooth' });
  c.lens = { kind: 'none' };
  return c;
}
function job(cfg, camPos, W, H, vfov, key, extra) {
  return Object.assign({
    flashlight: JSON.parse(JSON.stringify(Object.assign({}, cfg, { led: Object.assign({}, cfg.led, { spd: Array.from(cfg.led.spd) }) }))),
    scene: { key: key || 'wall' }, camera: { pos: camPos, yaw: 0, pitch: 0, vfov, W, H }, light: { O: [0, 1.6, 0], fwd: [0, 0, 1], up: [0, 1, 0] }, seed: 5, maxDepth: 1
  }, extra || {});
}
// custom flat scene: wall at z = D with rho 0.5
const D = 3, RHO = 0.5;
BS.SCENES.flatwall = function () { return { name: 'flat', mats: [{ name: 'wall', rho: BS.newSpec(RHO), gloss: 0, rough: 0.3 }], prims: [{ t: 'plane', n: [0, 0, -1], d: -D, mat: 0 }], slots: [], start: { pos: [0, 1.6, 0], yaw: 0, pitch: 0 } }; };
{
  const cfg = directCfg(), fl = BS.buildFlashlight(cfg), thm = Math.atan(fl.geo.Rmax / fl.geo.H), eff = Math.sin(thm) ** 2;
  const W = 61, H = 41, j = job(cfg, [0, 1.6, 0], W, H, 30, 'flatwall');
  const ctx = BS.makeRenderContext(j); const t0 = Date.now(); BS.runBatch(ctx, 1500000); const dt = (Date.now() - t0) / 1000;
  const N = ctx.stats.emitted, tot = (x, y) => { let s = 0; const o = (y * W + x) * BS.NB; for (let b = 0; b < BS.NB; b++) s += ctx.accum[o + b]; return s / N; };
  // average a 5x5 block at the centre
  const avg = (cx, cy, r) => { let s = 0, c = 0; for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { s += tot(x, y); c++; } return s / c; };
  const L0 = avg(30, 20, 2), expect = RHO * eff / (Math.PI * Math.PI * D * D) * 1;   // L = rho * Phi_exit_cos... see below
  // wall radiance for the exiting flux: L(0) = rho * E / pi, E = I(0)/D^2, I(0) = Phi_total/pi (Lambertian, flux fraction eff leaves but the on-axis intensity is unchanged)
  const expectL = RHO / (Math.PI * Math.PI * D * D);
  ok('centre radiance = rho/(pi^2 D^2) per unit emitted flux', near(L0 / expectL, 1, 0.03), (L0 / expectL).toFixed(4) + '  (' + (N / dt / 1000).toFixed(0) + ' kphotons/s)');
  // cos^4 falloff: horizontal angle for pixel x
  const cam = ctx.cam;
  const ang = x => Math.atan(((x + 0.5) / W * 2 - 1) * cam.tanx);
  const x1 = 52, a1 = ang(x1), ratio = avg(x1, 20, 1) / L0, exp4 = Math.pow(Math.cos(a1), 4);
  ok('cos^4 falloff at ' + (a1 / BS.deg).toFixed(1) + ' deg', near(ratio / exp4, 1, 0.05), (ratio / exp4).toFixed(4));
  // moving the camera sideways must not change a Lambertian wall radiance at the same wall point
  const j2 = job(cfg, [1.0, 1.6, 0], W, H, 30, 'flatwall'); j2.camera.yaw = -Math.atan(1.0 / D) * 0 + Math.atan2(-1.0, D);
  const ctx2 = BS.makeRenderContext(j2); BS.runBatch(ctx2, 1500000);
  // find the pixel looking at the wall point (0, 1.6, D)
  const c2 = ctx2.cam, vx = 0 - 1.0, vz = D, dep = vx * c2.fwd[0] + vz * c2.fwd[2], tx = (vx * c2.right[0] + vz * c2.right[2]) / dep;
  const px = Math.round((tx / c2.tanx * 0.5 + 0.5) * W - 0.5);
  let s2 = 0, n2 = 0; for (let y = 19; y <= 21; y++) for (let x = px - 1; x <= px + 1; x++) { const o = (y * W + x) * BS.NB; for (let b = 0; b < BS.NB; b++) s2 += ctx2.accum[o + b]; n2++; }
  const L2 = s2 / n2 / ctx2.stats.emitted;
  ok('Lambertian radiance independent of view angle', near(L2 / L0, 1, 0.05), (L2 / L0).toFixed(4) + ' at pixel ' + px);
  // 1/D^2: wall twice as far
  BS.SCENES.flatwall2 = function () { const d = BS.SCENES.flatwall(); d.prims[0].d = -2 * D; return d; };
  const ctx3 = BS.makeRenderContext(job(cfg, [0, 1.6, 0], W, H, 30, 'flatwall2')); BS.runBatch(ctx3, 1000000);
  let s3 = 0; for (let y = 18; y <= 22; y++) for (let x = 28; x <= 32; x++) { const o = (y * W + x) * BS.NB; for (let b = 0; b < BS.NB; b++) s3 += ctx3.accum[o + b]; }
  const L3 = s3 / 25 / ctx3.stats.emitted; ok('inverse square law', near(L3 / L0, 0.25, 0.01), (L3 / L0).toFixed(4));
  // spectral: the wall radiance spectrum must equal the LED spectrum (flat wall)
  const spec = new Float64Array(BS.NB); for (let y = 15; y <= 25; y++) for (let x = 25; x <= 35; x++) { const o = (y * W + x) * BS.NB; for (let b = 0; b < BS.NB; b++) spec[b] += ctx.accum[o + b]; }
  const S = BS.D.spd.illuminants['LED-B4'].v; let sp = 0, ss = 0, err = 0; for (let b = 0; b < BS.NB; b++) { sp += spec[b]; }
  const led = fl.spd; for (let b = 2; b < BS.NB - 2; b++) { const ref = (led[2 * b - 1] * 0.5 + led[2 * b] + led[2 * b + 1] * 0.5) * 0.5; ss += ref; }
  let maxRel = 0; for (let b = 2; b < BS.NB - 2; b++) { const ref = (led[2 * b - 1] * 0.5 + led[2 * b] + led[2 * b + 1] * 0.5) / 2 * 10 / 5 * 0.5; maxRel = Math.max(maxRel, Math.abs(spec[b] / sp - ref * 5 / 2 * 0.2 / (ss / (NBm(b))) ) ); }
  function NBm() { return 1; }
  // simpler: compare chromaticity of the accumulated spectrum with the LED spectrum
  const acc81 = BS.newSpec(); for (let b = 0; b < BS.NB; b++) { acc81[2 * b] += spec[b]; }
  for (let b = 0; b < BS.NB; b++) if (b > 0 && b < BS.NB - 1) { acc81[2 * b - 1] = 0.5 * (spec[b - 1] + spec[b]); acc81[2 * b + 1] = 0.5 * (spec[b] + spec[b + 1]); }
  const xyA = BS.xyOf(acc81), xyL = BS.xyOf(led);
  ok('wall chromaticity = LED chromaticity', near(xyA[0], xyL[0], 0.003) && near(xyA[1], xyL[1], 0.003), xyA.map(v => v.toFixed(4)) + ' vs ' + xyL.map(v => v.toFixed(4)));
}
// Primary pass sanity and BVH vs brute force agreement on the forest scene
{
  const sc = BS.makeScene('forest'), cam = BS.makeCamera({ pos: [0, 1.6, 0], yaw: 0.2, pitch: -0.05, vfov: 60, W: 64, H: 40 });
  const pp = BS.primaryPass(sc, cam); let sky = 0, hit = 0; for (let i = 0; i < pp.mat.length; i++) pp.mat[i] < 0 ? sky++ : hit++;
  ok('primary pass has hits and sky', hit > 500 && sky > 100, hit + ' hits ' + sky + ' sky');
  // brute-force comparison
  const rng = BS.makeRng(4), rec = { t: 0, nx: 0, ny: 0, nz: 0, mat: 0 }; let bad = 0;
  const prims = sc.prims;
  for (let i = 0; i < 3000; i++) {
    const th = rng() * 2 * Math.PI, el = (rng() - 0.3) * 0.8, d = [Math.cos(el) * Math.sin(th), Math.sin(el), Math.cos(el) * Math.cos(th)];
    const o = [(rng() - 0.5) * 6, 1.6, rng() * 10];
    const h1 = sc.hit(o[0], o[1], o[2], d[0], d[1], d[2], 1e9, rec) ? rec.t : Infinity;
    // brute: use a scene with BVH disabled by testing each prim through buildScene of single prim
    let best = Infinity; for (const p of prims) { const one = BS.buildScene({ mats: sc.mats, prims: [p], slots: [] }); const r2 = { t: 0, nx: 0, ny: 0, nz: 0, mat: 0 }; if (one.hit(o[0], o[1], o[2], d[0], d[1], d[2], 1e9, r2) && r2.t < best) best = r2.t; }
    if (Math.abs(h1 - best) > 1e-6 * Math.max(1, best) && !(h1 === Infinity && best === Infinity)) bad++;
  }
  ok('BVH agrees with brute force (3000 rays, forest)', bad === 0, bad + ' mismatches');
}
// haze: more fog -> some radiance appears off the wall (beam visible), no NaN
{
  const cfg = BS.cfgFromLibrary(hw, 'Nichia 519A 5000K', 'Convoy T2/T3', '9mm 3535');
  const j = job(cfg, [0.3, 1.5, -0.4], 80, 50, 40, 'wall', { maxDepth: 3, haze: { sigma: 0.03, g: 0.7, exp: 0, albedo: 1 } });
  j.camera.yaw = 0.05; const ctx = BS.makeRenderContext(j); BS.runBatch(ctx, 150000);
  let s = 0, nan = 0; for (let i = 0; i < ctx.accum.length; i++) { const v = ctx.accum[i]; if (!isFinite(v)) nan++; s += v; }
  ok('haze render finite and non-zero', nan === 0 && s > 0, 'connected ' + ctx.stats.connected + ' of ' + ctx.stats.emitted);
}
// far field metrics for a few real lights
{
  for (const [e, r, g] of [['Nichia 519A 5000K', 'Convoy T2/T3', '9mm 3535'], ['Luminus SFT40 6500K', 'Convoy L21A/L21B 11mm', '11mm 7070'], ['Cree XHP70.3 HI 4000K', 'Convoy 3x21D', 'None']]) {
    const cfg = BS.cfgFromLibrary(hw, e, r, g), fl = BS.buildFlashlight(cfg), t0 = Date.now(), ff = BS.farField(fl, 400000, 3), lm = BS.ledLumens(cfg.led, cfg.drive.current_a), m = BS.beamMetrics(ff, lm);
    console.log('   ' + e + ' + ' + r + ': ' + lm.toFixed(0) + ' lm led, eff ' + (m.efficiency * 100).toFixed(0) + '%, peak ' + m.peakCd.toFixed(0) + ' cd, throw ' + m.throwM.toFixed(0) + ' m, FWHM ' + m.fwhm.toFixed(1) + ' deg, 10% ' + m.w10.toFixed(1) + ' deg, hot ' + (m.hotFrac * 100).toFixed(0) + '% (' + ((Date.now() - t0) / 400000 * 1000).toFixed(1) + ' us/photon)');
    ok('metrics finite', isFinite(m.peakCd) && m.peakCd > 0 && m.fwhm > 0);
  }
}
console.log(fails ? fails + ' FAILED' : 'all render tests passed');
process.exit(fails ? 1 : 0);
