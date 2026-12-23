// The preview (far-field point source) must agree with the full light-tracing renderer where the point-source assumption holds.
const BS = require('./load').load();
let fails = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + info : '')); if (!cond) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const hw = BS.D.hw;
const cfg = BS.cfgFromLibrary(hw, 'Luminus SFT40 6500K', 'Convoy L21A/L21B 11mm', null);
const fl = BS.buildFlashlight(cfg);
const lm = BS.ledLumens(cfg.led, cfg.drive.current_a), flux = lm / fl.ler;
let t0 = Date.now();
const ff = BS.farField(fl, 4000000, 11);
console.log('farField', ((Date.now() - t0) / 1000).toFixed(1) + ' s', 'peak cd', (ff.peak * lm).toFixed(0), 'fwhm', ff.fwhm.toFixed(1));
const sens = BS.cameraSens('nikon5100');
BS.SCENES.flat12 = function () { return { name: 'flat', mats: [{ name: 'wall', rho: BS.newSpec(0.8), gloss: 0, rough: 0.3 }], prims: [{ t: 'plane', n: [0, 0, -1], d: -12, mat: 0 }], slots: [], start: { pos: [0, 1.6, 0], yaw: 0, pitch: 0 }, ambient: 'moon' }; };

// 1. wall at 12 m, flashlight at the camera, direct light only: compare with the light-tracing render
const W = 48, H = 32;
const camDef = { pos: [0, 1.6, 0], yaw: 0, pitch: 0, vfov: 12, W, H };
const light = { O: [0, 1.6, 0], fwd: [0, 0, 1], up: [0, 1, 0] };
const pv = BS.makePreview('flat12'); pv.setLight(ff, flux, ff.spdCell, sens); pv.setAmbient('none', 0, sens);
const cam = BS.makeCamera(camDef), fr = BS.lightFrame(light), out = new Float32Array(W * H * BS.CH);
t0 = Date.now(); pv.render(cam, fr, out, {}); const tp = Date.now() - t0;
const job = { flashlight: JSON.parse(JSON.stringify(Object.assign({}, cfg, { led: Object.assign({}, cfg.led, { spd: Array.from(cfg.led.spd) }) }))), scene: { key: 'flat12' }, camera: camDef, light, seed: 9, maxDepth: 1 };
const ctx = BS.makeRenderContext(job); t0 = Date.now(); BS.runBatch(ctx, 10000000); const tr = (Date.now() - t0) / 1000;
const ch = BS.composeChannels({ accum: ctx.accum, N: ctx.stats.emitted, flux, W, H, sens });
const px = (a, x, y, c) => a[(y * W + x) * BS.CH + c];
const avg = (a, cx, cy, r, c) => { let s = 0, n = 0; for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { s += px(a, x, y, c); n++; } return s / n; };
const Yp = avg(out, W / 2, H / 2, 3, 1), Yr = avg(ch, W / 2, H / 2, 3, 1);
ok('wall centre luminance, preview vs path traced (' + (tr).toFixed(0) + ' s render)', near(Yp / Yr, 1, 0.05), Yp.toFixed(3) + ' vs ' + Yr.toFixed(3) + ' cd/m2 ratio ' + (Yp / Yr).toFixed(4));
const xyP = [avg(out, W / 2, H / 2, 3, 0), Yp, avg(out, W / 2, H / 2, 3, 2)], xyR = [avg(ch, W / 2, H / 2, 3, 0), Yr, avg(ch, W / 2, H / 2, 3, 2)];
const cc = v => [v[0] / (v[0] + v[1] + v[2]), v[1] / (v[0] + v[1] + v[2])];
ok('wall chromaticity agrees', near(cc(xyP)[0], cc(xyR)[0], 0.004) && near(cc(xyP)[1], cc(xyR)[1], 0.004), cc(xyP).map(v => v.toFixed(4)) + ' vs ' + cc(xyR).map(v => v.toFixed(4)));
const Rp = avg(out, W / 2, H / 2, 3, 5), Rr = avg(ch, W / 2, H / 2, 3, 5);
ok('camera G channel agrees', near(Rp / Rr, 1, 0.05), (Rp / Rr).toFixed(4));
// off-axis points along the row (angles 2.4, 4.7, 6.9 deg)
for (const xx of [30, 36, 42]) {
  const a1 = avg(out, xx, H / 2, 1, 1), a2 = avg(ch, xx, H / 2, 1, 1);
  ok('off-axis luminance at pixel ' + xx + ' agrees', near(a1 / a2, 1, 0.05), a1.toFixed(2) + ' vs ' + a2.toFixed(2) + ' ratio ' + (a1 / a2).toFixed(3));
}
// beam axis probe: lux at 12 m = cd / d^2
const pr = pv.aimProbe(fr), expectLux = ff.peak * lm / 144;
ok('aim probe: distance and lux', near(pr.dist, 12, 1e-6) && near(pr.lux / expectLux, 1, 0.12), pr.dist.toFixed(2) + ' m, ' + pr.lux.toFixed(1) + ' lx vs ' + expectLux.toFixed(1));
// ambient: moon on a white wall, luminance = rho * E / pi * vis(0.5)
pv.setAmbient('moon', 0.2, sens); pv.setLight(ff, 0, ff.spdCell, sens); pv.light = null;
const o2 = new Float32Array(W * H * BS.CH); pv.render(cam, fr, o2, {});
const Ym = avg(o2, W / 2, H / 2, 3, 1), wallRho = 0.8, expectY = wallRho * 0.2 / Math.PI * 0.5;
ok('moonlit wall luminance', near(Ym / expectY, 1, 0.05), Ym.toFixed(5) + ' vs ' + expectY.toFixed(5));
// timing: a 192 x 120 frame of the forest
const pvf = BS.makePreview('forest'); pvf.setLight(ff, flux, ff.spdCell, sens); pvf.setAmbient('star', 0.002, sens);
const camf = BS.makeCamera({ pos: [0, 1.6, 0], yaw: 0.1, pitch: -0.02, vfov: 60, W: 192, H: 120 }), of = new Float32Array(192 * 120 * BS.CH);
t0 = Date.now(); for (let i = 0; i < 3; i++) pvf.render(camf, fr, of, {}); const tf = (Date.now() - t0) / 3;
let mx = 0, nz = 0; for (let i = 0; i < 192 * 120; i++) { mx = Math.max(mx, of[i * BS.CH + 1]); if (of[i * BS.CH + 1] > 1e-4) nz++; }
ok('forest frame 192x120 renders in a sane time', tf < 400, tf.toFixed(0) + ' ms, max ' + mx.toFixed(2) + ' cd/m2, lit px ' + nz);
// eye pipeline end to end
const eye = BS.makeEye({}); eye.reset('dark');
const st = BS.fieldStats(of, 192, 120); for (let i = 0; i < 20; i++) eye.update(0.1, 1, st.Lp, st.Ls, st.white);
const rgba = BS.eyeMap(of, 192, 120, eye, {});
let s = 0; for (let i = 0; i < 192 * 120; i++) s += rgba[i * 4 + 1]; s /= 192 * 120;
ok('eye pipeline produces an image', s > 2 && s < 250, 'mean G ' + s.toFixed(1) + ', adapt ' + st.Lp.toExponential(2));
console.log(fails ? '\n' + fails + ' FAILED' : '\nall preview tests passed'); process.exit(fails ? 1 : 0);
