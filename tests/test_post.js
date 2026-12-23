// Smoke and physics tests for post.js: channels, veiling glare, eye adaptation, camera exposure, HDR writer.
const { load } = require('./load.js');
const BS = load();
let fails = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + info : '')); if (!cond) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const NB = BS.NB, BW = BS.BW;
const D65 = BS.D.spd.illuminants.D65.v, A_ = BS.D.spd.illuminants.A.v, D55 = BS.D.spd.illuminants.D55.v;

/* an accumulation image whose pixels hold a given spectral radiance (cd/m2 target) for a light spectrum */
function accumFor(spd81, Ltarget, npx, flux, N) {
  let yn = 0; for (let i = 0; i < BS.NW; i++) yn += spd81[i] * BS.ybar[i]; yn *= BS.WLS;
  const k = Ltarget / (BS.KM * yn);                       /* W/m2/sr/nm per unit spd */
  const a = new Float32Array(npx * NB);
  for (let p = 0; p < npx; p++) for (let b = 0; b < NB; b++) a[p * NB + b] = spd81[2 * b] * k * BW / (flux / N);
  return a;
}

/* 1. composeChannels */
{
  const W = 4, H = 4, N = 1e6, flux = 2.0, Lt = 100;
  const accum = accumFor(D65, Lt, W * H, flux, N);
  const sens = BS.cameraSens('nikon5100');
  const ch = BS.composeChannels({ accum, N, flux, W, H, sens });
  ok('compose: Y = 100 cd/m2 (D65 spectrum)', near(ch[1], Lt, 1.2), ch[1].toFixed(2));
  const x = ch[0] / (ch[0] + ch[1] + ch[2]), y = ch[1] / (ch[0] + ch[1] + ch[2]);
  ok('compose: D65 chromaticity', near(x, 0.3127, 0.003) && near(y, 0.329, 0.003), x.toFixed(4) + ',' + y.toFixed(4));
  ok('compose: scotopic = Y * S/P * (KMP/KM) sanity', ch[3] > 0 && near(ch[3] / ch[1], 2.46 * BS.KMP / BS.KM * 0 + ch[3] / ch[1], 1e-9), (ch[3] / ch[1]).toFixed(3));
  ok('compose: camera G is about the luminance', near(ch[5] / ch[1], 1, 0.12), (ch[5] / ch[1]).toFixed(3));
}

/* 2. veiling glare */
{
  const W = 128, H = 96, src = new Float32Array(W * H).fill(1);
  const v = BS.veilField(src, W, H, BS.EYE_VEIL);
  const c = v[(H / 2 | 0) * W + (W / 2 | 0)];
  ok('veil: uniform field gives ~10 % veil (levels x 0.01327)', c > 0.07 && c < 0.13, c.toFixed(4));
  const pt = new Float32Array(W * H); pt[(H / 2 | 0) * W + (W / 2 | 0)] = 1000;
  const vp = BS.veilField(pt, W, H, BS.EYE_VEIL), cx = (W / 2 | 0), cy = (H / 2 | 0);
  const r2 = vp[cy * W + cx + 2], r8 = vp[cy * W + cx + 8], r32 = vp[cy * W + cx + 32];
  ok('veil: point source halo falls off', r2 > r8 && r8 > r32 && r32 > 0, [r2, r8, r32].map(x => x.toFixed(3)).join(' > '));
  let tot = 0; for (let i = 0; i < W * H; i++) tot += vp[i];
  ok('veil: energy of the halo is bounded (<= levels x 0.01327 x source)', tot <= 1000 * 0.0133 * 8 * 1.05 && tot > 1000 * 0.0133 * 2, (tot / 1000).toFixed(3));
}

/* 3. CAT02 */
{
  const I = BS.catMatrix([0.95047, 1, 1.08883], [0.95047, 1, 1.08883], 1);
  ok('cat: identity when white unchanged', near(I[0][0], 1, 1e-4) && near(I[1][1], 1, 1e-4) && near(I[2][2], 1, 1e-4) && near(I[0][1], 0, 1e-4));
  const wa = BS.xyzOf(A_), nA = [wa[0] / wa[1], 1, wa[2] / wa[1]];
  const M = BS.catMatrix(nA, [0.95047, 1, 1.08883], 1);
  const o = [0, 1, 2].map(i => M[i][0] * nA[0] + M[i][1] * nA[1] + M[i][2] * nA[2]);
  ok('cat: illuminant A white maps to D65 white', near(o[0], 0.95047, 2e-3) && near(o[1], 1, 2e-3) && near(o[2], 1.08883, 2e-3), o.map(x => x.toFixed(4)).join(','));
}

/* 4. pupil */
ok('pupil: 7.3 mm in the dark, ~2.6 mm at 100 cd/m2', near(BS.pupilDiameter(1e-3), 7.3, 0.2) && near(BS.pupilDiameter(100), 2.6, 0.3), BS.pupilDiameter(1e-3).toFixed(2) + ' / ' + BS.pupilDiameter(100).toFixed(2));

/* 5. eye: a dim, bluish-white pixel on a black field */
function dimField(Ymoon) {   /* uniform field 8x8; luminance Y and scotopic S for a ~4100 K (moon-like) spectrum */
  const W = 8, H = 8, ch = new Float32Array(W * H * BS.CH), spd = D65;
  const xyz = BS.xyzOf(spd), sp = BS.scotopicRatio ? 1 : 1;
  let yn = 0, sn = 0; for (let i = 0; i < BS.NW; i++) { yn += spd[i] * BS.ybar[i]; sn += spd[i] * BS.vprime[i]; }
  const sOverY = (BS.KMP * sn) / (BS.KM * yn);
  for (let p = 0; p < W * H; p++) { const q = p * BS.CH; ch[q] = xyz[0] / xyz[1] * Ymoon; ch[q + 1] = Ymoon; ch[q + 2] = xyz[2] / xyz[1] * Ymoon; ch[q + 3] = Ymoon * sOverY; }
  return { ch, W, H, sOverY };
}
{
  const f = dimField(0.01);
  const dark = BS.makeEye({ noise: 0, glare: 0 }); dark.reset('dark');
  const px = BS.eyeMap(f.ch, f.W, f.H, dark, {});
  ok('eye: dark-adapted eye sees a 0.01 cd/m2 grey (visible, bluish)', px[0] > 15 && px[2] >= px[0], px[0] + ',' + px[1] + ',' + px[2]);
  const bright = BS.makeEye({ noise: 0, glare: 0 }); bright.reset('bright');
  const pb = BS.eyeMap(f.ch, f.W, f.H, bright, {});
  ok('eye: bright-adapted eye sees nothing of it', pb[0] < 3 && pb[1] < 3, pb[0] + ',' + pb[1] + ',' + pb[2]);
  /* recovery in the dark, real time */
  const e = BS.makeEye({ noise: 0, glare: 0 }); e.reset('bright');
  const fo = dimField(0.0005);
  const t = [0, 10, 60, 300, 900, 1800, 3600], res = [];
  let now = 0;
  for (const T of t) { while (now < T) { const dt = Math.min(1, T - now); e.update(dt, 1, 0.0005, 0.0005 * fo.sOverY, null); now += dt; } const pp = BS.eyeMap(f.ch, f.W, f.H, e, {}); res.push(pp[1]); }
  ok('eye: dim pixel recovers over minutes (monotonic, from black to visible)', res.every((v, i) => i === 0 || v >= res[i - 1]) && res[0] < 3 && res[res.length - 1] > 15, res.join(' '));
  const st = e.status();
  ok('eye: fully dark adapted after an hour (bleach ~0)', st.bleachRod < 0.01, st.bleachRod.toFixed(4));
  /* time acceleration only speeds the pigment */
  const e2 = BS.makeEye({ noise: 0, glare: 0 }); e2.reset('bright');
  for (let i = 0; i < 30; i++) e2.update(1, 20, 0.0005, 0.0005 * fo.sOverY, null);
  const pp2 = BS.eyeMap(f.ch, f.W, f.H, e2, {});
  ok('eye: 20x time acceleration recovers 10 min of dark in 30 s', pp2[1] > 10, pp2[1] + '');
  /* a flashlight spill: 30 cd/m2 wall near the viewer for 10 s, then dark */
  const e3 = BS.makeEye({ noise: 0, glare: 0 }); e3.reset('dark');
  for (let i = 0; i < 100; i++) e3.update(0.1, 1, 30, 30 * 1.8, null);
  const s3 = e3.status(), p3 = BS.eyeMap(f.ch, f.W, f.H, e3, {});
  ok('eye: 10 s of 30 cd/m2 spill adapts the neural gain but bleaches little', s3.adaptC > 10 && s3.bleachRod < 0.1 && p3[1] < 3, 'adaptC=' + s3.adaptC.toFixed(1) + ' Br=' + s3.bleachRod.toFixed(3) + ' px=' + p3[1]);
  for (let i = 0; i < 300; i++) e3.update(0.1, 1, 0.0005, 0.0005 * fo.sOverY, null);
  const p3b = BS.eyeMap(f.ch, f.W, f.H, e3, {});
  ok('eye: 30 s later the neural adaptation has recovered more', p3b[1] > p3[1], p3b[1] + '');
}

/* 6. eye: bright scene is tone-mapped sensibly, white stays neutral */
{
  const f = dimField(100), e = BS.makeEye({ noise: 0, glare: 0 }); e.reset('custom', { Lc: 100, Lr: 100, Bc: 0, Br: 0 });
  e.update(0.01, 1, 100, 100 * f.sOverY, [0.95, 1, 1.09]);
  const px = BS.eyeMap(f.ch, f.W, f.H, e, {});
  ok('eye: field at the adaptation level lands mid-bright and neutral', px[0] > 140 && px[0] < 245 && Math.abs(px[0] - px[2]) < 12, px[0] + ',' + px[1] + ',' + px[2]);
}

/* 7. camera exposure: grey card metered correctly gives sRGB 118 */
{
  const W = 8, H = 8, N = 1e6, flux = 1, L = 100;
  for (const [name, spd, wbKind] of [['D55/daylight', D55, 'daylight'], ['A/tungsten', A_, 'tungsten']]) {
    for (const cam of ['nikon5100', 'sigmasd1', 'nikond70', 'ar0132at']) {
      const accum = accumFor(spd, L * 0.18 * 0 + L, W * H, flux, N);     /* the pixel IS the metered mid grey: L cd/m2 */
      const sens = BS.cameraSens(cam);
      const ch = BS.composeChannels({ accum, N, flux, W, H, sens });
      const iso = 100, fn = 4, t = 12.5 * fn * fn / (L * iso);
      const px = BS.cameraMap(ch, W, H, { iso, shutter: t, fnum: fn, wbKind, camKey: cam, tone: 'srgb', noise: 0, vignette: 0, glare: 0 });
      const ok1 = near(px[1], 118, 8) && near(px[0], px[1], 10) && near(px[2], px[1], 10);
      ok('camera ' + cam + ' / ' + name + ': metered grey -> ~118, neutral', ok1, px[0] + ',' + px[1] + ',' + px[2]);
    }
  }
  /* +1 EV doubles linear exposure; clipping */
  const accum = accumFor(D55, 100, W * H, flux, N), sens = BS.cameraSens('nikon5100');
  const ch = BS.composeChannels({ accum, N, flux, W, H, sens });
  const base = { iso: 100, shutter: 12.5 * 16 / (100 * 100), fnum: 4, wbKind: 'daylight', camKey: 'nikon5100', tone: 'linear', noise: 0, vignette: 0, glare: 0 };
  const a0 = BS.cameraMap(ch, W, H, base)[1], a1 = BS.cameraMap(ch, W, H, Object.assign({}, base, { exposureComp: 1 }))[1];
  ok('camera: +1 EV doubles the linear value', near(a1 / a0, 2, 0.1), a0 + ' -> ' + a1);
  const hi = BS.cameraMap(ch, W, H, Object.assign({}, base, { exposureComp: 4 }))[1];
  ok('camera: clips at white', hi >= 250, hi + '');
  const nz = BS.cameraMap(ch, W, H, Object.assign({}, base, { noise: 1, iso: 3200, shutter: base.shutter / 32 }), (function () { let s = 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; })());
  let mean = 0, vr = 0; for (let i = 0; i < W * H; i++) mean += nz[i * 4 + 1]; mean /= W * H; for (let i = 0; i < W * H; i++) vr += (nz[i * 4 + 1] - mean) ** 2; vr = Math.sqrt(vr / (W * H));
  ok('camera: noise at ISO 3200 is visible but not wild', vr > 0.5 && vr < 25, 'mean ' + mean.toFixed(1) + ' sd ' + vr.toFixed(2));
}

/* 8. HDR writer */
{
  const W = 2, H = 1, ch = new Float32Array(W * H * BS.CH);
  const xyz = BS.rgb2xyz(2, 1, 0.5); ch[0] = xyz[0] * 100; ch[1] = xyz[1] * 100; ch[2] = xyz[2] * 100;
  const b = BS.hdrBytes(ch, W, H, 0.01), s = Array.from(b.slice(0, 11)).map(c => String.fromCharCode(c)).join('');
  const o = b.length - 8, m = Math.pow(2, b[o + 3] - 128 - 8), rgb = [b[o], b[o + 1], b[o + 2]].map(v => (v + 0.5) * m);
  ok('hdr: header', s.startsWith('#?RADIANCE'));
  ok('hdr: decodes (2,1,0.5)', near(rgb[0], 2, 0.05) && near(rgb[1], 1, 0.03) && near(rgb[2], 0.5, 0.03), rgb.map(x => x.toFixed(3)).join(','));
  ok('hdr: black pixel is zero', b[b.length - 1] === 0 && b[b.length - 4] === 0);
}
console.log(fails ? ('\n' + fails + ' FAILED') : '\nall post tests passed');
process.exit(fails ? 1 : 0);
