/* BeamShot engine, part 5: from spectral radiance to what an eye or a camera records.
 * Channel layout of a composed image (per pixel): X, Y, Z (cd/m2), scotopic luminance (scot cd/m2),
 * then camera R, G, B (relative to the camera's own sensitivities). */
(function (BS) {
'use strict';
const NB = BS.NB, BW = BS.BW;
const CH = 7;
BS.CH = CH;

/* ---------------- spectral image -> channels ---------------- */
BS.bandSample = function (arr81) { const o = new Float64Array(NB); for (let b = 0; b < NB; b++) o[b] = arr81[2 * b]; return o; };   /* band centres sit on every second grid point */
BS.composeChannels = function (o) {
  const W = o.W, H = o.H, npx = W * H, out = new Float32Array(npx * CH);
  const kx = new Float64Array(NB), ky = new Float64Array(NB), kz = new Float64Array(NB), ks = new Float64Array(NB), kc = [new Float64Array(NB), new Float64Array(NB), new Float64Array(NB)];
  const scale = o.N > 0 ? o.flux / o.N : 0;                /* accum is per unit emitted flux; per-nm radiance = accum*flux/(N*BW) */
  for (let b = 0; b < NB; b++) {
    kx[b] = BS.KM * BS.xbar[2 * b] * scale; ky[b] = BS.KM * BS.ybar[2 * b] * scale; kz[b] = BS.KM * BS.zbar[2 * b] * scale; ks[b] = BS.KMP * BS.vprime[2 * b] * scale;
    if (o.sens) for (let c = 0; c < 3; c++) kc[c][b] = o.sens[c][b] * scale * BS.KM;     /* camera channels carry cd/m2-like units: G of a neutral patch equals its luminance */
  }
  const A = o.accum, amb = o.ambient;
  /* ambient: per band irradiance (W/m2/nm) times reflectance / pi, in the same channel weights but per nm (times BW) */
  let ax, ay, az, as, ac;
  if (amb) {
    ax = new Float64Array(NB); ay = new Float64Array(NB); az = new Float64Array(NB); as = new Float64Array(NB); ac = [new Float64Array(NB), new Float64Array(NB), new Float64Array(NB)];
    for (let b = 0; b < NB; b++) {
      const e = amb.Eb[b] * BW / Math.PI;
      ax[b] = BS.KM * BS.xbar[2 * b] * e; ay[b] = BS.KM * BS.ybar[2 * b] * e; az[b] = BS.KM * BS.zbar[2 * b] * e; as[b] = BS.KMP * BS.vprime[2 * b] * e;
      if (o.sens) for (let c = 0; c < 3; c++) ac[c][b] = o.sens[c][b] * BS.KM * amb.Eb[b] * BW / Math.PI;
    }
  }
  for (let p = 0; p < npx; p++) {
    let X = 0, Y = 0, Z = 0, S = 0, R = 0, G = 0, B = 0; const base = p * NB;
    for (let b = 0; b < NB; b++) {
      const v = A[base + b]; if (v === 0) continue;
      X += v * kx[b]; Y += v * ky[b]; Z += v * kz[b]; S += v * ks[b];
      if (o.sens) { R += v * kc[0][b]; G += v * kc[1][b]; B += v * kc[2][b]; }
    }
    if (amb) {
      const m = amb.mat[p];
      if (m >= 0) {
        const rho = amb.rho[m], vis = amb.vis[p];
        for (let b = 0; b < NB; b++) {
          const r = rho[b] * vis; if (r === 0) continue;
          X += r * ax[b]; Y += r * ay[b]; Z += r * az[b]; S += r * as[b];
          if (o.sens) { R += r * ac[0][b]; G += r * ac[1][b]; B += r * ac[2][b]; }
        }
      }
    }
    const q = p * CH; out[q] = X; out[q + 1] = Y; out[q + 2] = Z; out[q + 3] = S; out[q + 4] = R; out[q + 5] = G; out[q + 6] = B;
  }
  return out;
};
/* ambient light for composing an image: per-band irradiance and the per-band reflectance of every scene material */
BS.ambientTables = function (scene, key, luxOverride) {
  const a = BS.AMBIENTS[key] || BS.AMBIENTS.none, lux = luxOverride !== undefined ? luxOverride : a.lux;
  const S = BS.ambientSpectrum(key), Eb = new Float64Array(NB);
  let yn = 0; for (let i = 0; i < BS.NW; i++) yn += S[i] * BS.ybar[i]; yn *= BS.WLS;
  if (lux > 0 && yn > 0) for (let b = 0; b < NB; b++) Eb[b] = lux / (BS.KM * yn) * S[2 * b];
  const rho = scene.rho.map(r => BS.bandSample(r));
  return { Eb, rho };
};

/* ---------------- glare / veiling luminance (Holladay-Stiles 10 E / theta^2 as a sum over octaves) ---------------- */
function binomial(src, w, h, dst) {
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = src[y * w + Math.max(0, x - 1)], c = src[y * w + x], r = src[y * w + Math.min(w - 1, x + 1)]; tmp[y * w + x] = 0.25 * l + 0.5 * c + 0.25 * r; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = tmp[Math.max(0, y - 1) * w + x], c = tmp[y * w + x], d = tmp[Math.min(h - 1, y + 1) * w + x]; dst[y * w + x] = 0.25 * u + 0.5 * c + 0.25 * d; }
}
/* Pyramid of blurred, 2x2-averaged copies of the image; octave k holds the light scattered over about 2^k pixels. The octaves are summed from the
   coarsest to the finest with a bilinear 2x upsample at each step, so the whole sum costs about 1.3 full-resolution passes instead of one per octave. */
BS.veilField = function (src, W, H, wOct) {
  const lv = []; let cur = Float32Array.from(src), cw = W, ch = H;
  while (cw >= 2 && ch >= 2 && lv.length < 11) {
    const bl = new Float32Array(cw * ch); binomial(cur, cw, ch, bl); lv.push({ bl, w: cw, h: ch });
    const nw = cw >> 1, nh = ch >> 1, nxt = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) nxt[y * nw + x] = 0.25 * (bl[2 * y * cw + 2 * x] + bl[2 * y * cw + 2 * x + 1] + bl[(2 * y + 1) * cw + 2 * x] + bl[(2 * y + 1) * cw + 2 * x + 1]);
    cur = nxt; cw = nw; ch = nh;
  }
  let acc = null;
  for (let k = lv.length - 1; k >= 0; k--) {
    const { bl, w, h } = lv[k], out = new Float32Array(w * h);
    if (!acc) { for (let i = 0; i < w * h; i++) out[i] = wOct * bl[i]; }
    else {
      const w1 = lv[k + 1].w, h1 = lv[k + 1].h, sx = w1 / w, sy = h1 / h;
      const x0s = new Int32Array(w), txs = new Float32Array(w);
      for (let x = 0; x < w; x++) { const fx = Math.min(w1 - 1.001, Math.max(0, (x + 0.5) * sx - 0.5)), x0 = fx | 0; x0s[x] = x0; txs[x] = fx - x0; }
      for (let y = 0; y < h; y++) {
        const fy = Math.min(h1 - 1.001, Math.max(0, (y + 0.5) * sy - 0.5)), y0 = fy | 0, ty = fy - y0, r0 = y0 * w1, r1 = r0 + w1, row = y * w;
        for (let x = 0; x < w; x++) {
          const i = x0s[x], tx = txs[x];
          out[row + x] = wOct * bl[row + x] + ((acc[r0 + i] * (1 - tx) + acc[r0 + i + 1] * tx) * (1 - ty) + (acc[r1 + i] * (1 - tx) + acc[r1 + i + 1] * tx) * ty);
        }
      }
    }
    acc = out;
  }
  return acc || new Float32Array(W * H);
};
/* sRGB encoding through a table (the sRGB curve is smooth enough that linear interpolation of 4096 steps is exact to far below one 8 bit level) */
const SRGB_N = 4096, SRGB_LUT = (function () { const t = new Float32Array(SRGB_N + 2); for (let i = 0; i < t.length; i++) t[i] = BS.srgbEncode(i / SRGB_N); return t; })();
function srgb8(v) { if (!(v > 0)) return 0; if (v >= 1) return 255; const f = v * SRGB_N, i = f | 0, t = f - i; return 255 * (SRGB_LUT[i] * (1 - t) + SRGB_LUT[i + 1] * t); }
/* linear value (0 to 1) to an 8-bit sRGB value, through a table */
BS.srgb8 = srgb8;
BS.EYE_VEIL = 0.01327;       /* weight per octave for a 10/theta^2 kernel (see derivation in the docs panel) */

/* ---------------- the eye ---------------- */
/* Two receptor systems. Each has a neural adaptation level that follows the field luminance with
   a lag, and (for the pigments) a bleached fraction B that follows dB/dt = ((1-B) I/I0 - B)/tau
   with I the retinal illuminance in trolands. Bleaching acts like an equivalent background: the
   threshold is raised by K (1 - exp(-4.5 B)) / (1 - exp(-4.5)) log units. */
/* noise: how strong the rod noise looks on a screen. The retina pools many receptors, so what is seen is weaker than the per receptor shot noise. */
BS.EYE_DEFAULTS = {
  tauRegRod: 400, tauRegCone: 110, I0: 10 ** 4.3, I0rod: 10 ** 4.1, Krod: 5.0, Kcone: 3.5,
  sigC0: 0.8, sigR0: 0.12, nC: 0.75, nR: 0.6, kC: 0.8, kR: 0.5,
  tauUpC: 0.15, tauDnC: 1.8, tauUpR: 0.4, tauDnR: 6.0, tauChroma: 6, chromaAdapt: 0.7, glare: 1, noise: 0.4, floor: 0.02
};
BS.pupilDiameter = function (L) {          /* Stanley & Davies (1995), 10^4 deg2 field */
  const x = Math.pow(L * 10000 / 846, 0.41); return 7.75 - 5.75 * (x / (x + 2));
};
/* the eye: adaptation state with reset, update, sigmaC, sigmaR, thresholdRod, thresholdCone, mesopicWeight and status */
BS.makeEye = function (opt) {
  const P = Object.assign({}, BS.EYE_DEFAULTS, opt || {});
  const e = { P, Bc: 0, Br: 0, Lc: 1e-5, Lr: 1e-6, white: [0.9505, 1, 1.089], t: 0 };
  e.threshElev = (B, K) => K * (1 - Math.exp(-4.5 * B)) / (1 - Math.exp(-4.5));
  e.reset = function (kind, custom) {            /* 'dark' | 'bright' | 'custom' */
    if (kind === 'dark') { e.Bc = 0; e.Br = 0; e.Lc = 1e-5; e.Lr = 1e-6; }
    else if (kind === 'bright') { e.Bc = 0.02; e.Br = 0.25; e.Lc = 100; e.Lr = 100; }
    else if (custom) { e.Bc = custom.Bc || 0; e.Br = custom.Br || 0; e.Lc = custom.Lc || 1e-5; e.Lr = custom.Lr || 1e-6; }
  };
  /* advance by dt real seconds; speed multiplies the slow (pigment) processes only. Lp, Ls: field luminance (photopic cd/m2, scotopic cd/m2) */
  e.update = function (dt, speed, Lp, Ls, whiteXYZ) {
    const approach = (cur, tgt, tu, td) => { const tau = tgt > cur ? tu : td; return tgt + (cur - tgt) * Math.exp(-dt / tau); };
    /* neural adaptation in log domain so it follows over many decades */
    const lc = approach(Math.log(e.Lc), Math.log(Math.max(Lp, 1e-6)), P.tauUpC, P.tauDnC), lr = approach(Math.log(e.Lr), Math.log(Math.max(Ls, 1e-7)), P.tauUpR, P.tauDnR);
    e.Lc = Math.exp(lc); e.Lr = Math.exp(lr);
    const A = Math.PI * Math.pow(BS.pupilDiameter(Math.max(Lp, 1e-4)), 2) / 4, ds = dt * speed;
    const Ic = Lp * A, Ir = Ls * A;
    const step = (B, I, I0, tau) => { const r = I / I0, Bss = r / (1 + r), teff = tau / (1 + r); return Bss + (B - Bss) * Math.exp(-ds / teff); };
    e.Bc = step(e.Bc, Ic, P.I0, P.tauRegCone); e.Br = step(e.Br, Ir, P.I0rod, P.tauRegRod);
    if (whiteXYZ) { const k = 1 - Math.exp(-dt / P.tauChroma); for (let i = 0; i < 3; i++) e.white[i] += (whiteXYZ[i] - e.white[i]) * k; }
    e.t += dt;
  };
  e.sigmaC = () => (P.sigC0 * Math.pow(10, e.threshElev(e.Bc, P.Kcone)) + P.kC * e.Lc);
  e.sigmaR = () => (P.sigR0 * Math.pow(10, e.threshElev(e.Br, P.Krod)) + P.kR * e.Lr);
  /* smallest scotopic / photopic luminance (cd/m2) that gives a response above the visibility floor in the current state */
  e.thresholdRod = () => e.sigmaR() * Math.pow(P.floor / (1 - P.floor), 1 / P.nR);
  e.thresholdCone = () => e.sigmaC() * Math.pow(P.floor / (1 - P.floor), 1 / P.nC);
  e.mesopicWeight = function () { const l = Math.log10(Math.max(e.Lc, 1e-6)); return Math.max(0, Math.min(1, 1 - (l - Math.log10(0.01)) / (Math.log10(3) - Math.log10(0.01)))); };
  e.status = function () {
    const tr = e.thresholdRod(), tr0 = P.sigR0 * Math.pow(P.floor / (1 - P.floor), 1 / P.nR);
    return { bleachRod: e.Br, bleachCone: e.Bc, rodLogElev: e.threshElev(e.Br, P.Krod), coneLogElev: e.threshElev(e.Bc, P.Kcone), adaptC: e.Lc, adaptR: e.Lr, sigmaC: e.sigmaC(), sigmaR: e.sigmaR(),
      thresholdRod: tr, thresholdCone: e.thresholdCone(), thresholdRodDark: tr0, mesopic: e.mesopicWeight(),
      /* 1 = fully dark adapted, 0 = six or more log units less sensitive than that */
      darkAdapt: Math.max(0, Math.min(1, 1 - Math.log10(tr / tr0) / 6)) };
  };
  return e;
};
/* chromatic adaptation: von Kries in the CAT02 space, from the eye's adapted white to D65, degree D */
const CAT02 = [[0.7328, 0.4296, -0.1624], [-0.7036, 1.6975, 0.0061], [0.0030, 0.0136, 0.9834]];
const CAT02i = [[1.096124, -0.278869, 0.182745], [0.454369, 0.473533, 0.072098], [-0.009628, -0.005698, 1.015326]];
/* von Kries chromatic adaptation matrix in CAT02 space from one white to another, with degree of adaptation D */
BS.catMatrix = function (whiteSrc, whiteDst, D) {
  const m = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
  const s = m(CAT02, whiteSrc), d = m(CAT02, whiteDst), g = [0, 1, 2].map(i => 1 + D * (d[i] / s[i] - 1));
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let a = 0; for (let k = 0; k < 3; k++) a += CAT02i[i][k] * g[k] * CAT02[k][j]; out[i][j] = a; }
  return out;
};
const D65XYZ = [0.95047, 1, 1.08883];
/* map composed channels to display sRGB (Uint8ClampedArray RGBA) for the current eye state */
BS.eyeMap = function (ch, W, H, eye, opt) {
  opt = opt || {};
  const P = eye.P, npx = W * H, rgba = opt.out || new Uint8ClampedArray(npx * 4);
  const sigC = eye.sigmaC(), sigR = eye.sigmaR(), nC = P.nC, nR = P.nR, rnd = opt.rng || Math.random;
  const sigCn = Math.pow(sigC, nC), sigRn = Math.pow(sigR, nR);
  /* glare: veil on Y and on scotopic luminance */
  let vy = null, vs = null;
  if (P.glare > 0) {
    const Y = new Float32Array(npx), S = new Float32Array(npx);
    for (let p = 0; p < npx; p++) { Y[p] = ch[p * CH + 1]; S[p] = ch[p * CH + 3]; }
    vy = BS.veilField(Y, W, H, BS.EYE_VEIL * P.glare); vs = BS.veilField(S, W, H, BS.EYE_VEIL * P.glare);
  }
  const wsrc = eye.white, cat = BS.catMatrix(wsrc, D65XYZ, P.chromaAdapt), wn0 = eye.white[0] / eye.white[1], wn2 = eye.white[2] / eye.white[1];
  const c00 = cat[0][0], c01 = cat[0][1], c02 = cat[0][2], c10 = cat[1][0], c11 = cat[1][1], c12 = cat[1][2], c20 = cat[2][0], c21 = cat[2][1], c22 = cat[2][2];
  const A = Math.PI * Math.pow(BS.pupilDiameter(Math.max(eye.Lc, 1e-4)), 2) / 4;
  /* photons per picture element grow with its solid angle: the noise model is calibrated for 0.15 degree elements */
  const pk = opt.pixelDeg ? Math.pow(opt.pixelDeg / 0.15, 2) : 1;
  const expo = opt.exposure === undefined ? 1 : opt.exposure, fl = P.floor, wm = eye.mesopicWeight(), fk = 1 / (1 - fl), noise = P.noise;
  for (let p = 0; p < npx; p++) {
    const q = p * CH;
    let X = ch[q], Y = ch[q + 1], Z = ch[q + 2], S = ch[q + 3];
    if (vy) { const v = vy[p]; X += v * wn0; Z += v * wn2; Y += v; S += vs[p]; }
    X *= expo; Y *= expo; Z *= expo; S *= expo;
    let Rc = 0, Rr = 0;
    if (Y > 0) { const a = Math.pow(Y, nC); Rc = a / (a + sigCn); }
    if (S > 0) { const a = Math.pow(S, nR); Rr = a / (a + sigRn); }
    Rc = Rc > fl ? (Rc - fl) * fk : 0;
    /* shot noise of the rod signal */
    if (noise > 0 && Rr > 0) { const Ts = Math.max(S, 1e-9) * A * pk; const rel = Math.min(1, 0.45 / Math.sqrt(Ts)) * noise; Rr = Math.max(0, Rr * (1 + 0.8 * rel * (rnd() + rnd() + rnd() - 1.5) * 1.15)); }
    Rr = Rr > fl ? (Rr - fl) * fk : 0;
    /* cone colour: adapt chromaticity, keep relative luminance */
    let r = 0, g = 0, b = 0;
    if (Y > 1e-12) {
      const cx = c00 * X + c01 * Y + c02 * Z, cy = c10 * X + c11 * Y + c12 * Z, cz = c20 * X + c21 * Y + c22 * Z;
      let ix, iz; if (cy > 1e-12) { ix = cx / cy; iz = cz / cy; } else { ix = X / Y; iz = Z / Y; }
      let lr = 3.2404542 * ix - 1.5371385 - 0.4985314 * iz, lg = -0.9692660 * ix + 1.8760108 + 0.0415560 * iz, lb = 0.0556434 * ix - 0.2040259 + 1.0572252 * iz;
      const mn = Math.min(lr, lg, lb);
      if (mn < 0) { const l = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb, t = Math.min(1, -mn / (l - mn + 1e-9)); lr += (l - lr) * t; lg += (l - lg) * t; lb += (l - lb) * t; }
      r = lr * Rc; g = lg * Rc; b = lb * Rc;
    }
    /* rod contribution: achromatic with the blue-ish scotopic tint, fades as cones take over */
    const wr = Rr * (1 - Rc) * 0.85 * wm;
    r += wr * 0.80; g += wr * 0.92; b += wr * 1.0;
    const o = p * 4;
    rgba[o] = srgb8(r); rgba[o + 1] = srgb8(g); rgba[o + 2] = srgb8(b); rgba[o + 3] = 255;
  }
  return rgba;
};
/* field statistics used to drive adaptation: centre-weighted mean luminance, taken as the geometric mean of the log-average
   (what a wide dim surround does) and the arithmetic average (what a bright patch around the fovea does), and the mean chromaticity */
BS.fieldStats = function (ch, W, H) {
  let sl = 0, ss = 0, sw = 0, sa = 0, sb = 0, sx = 0, sy = 0, sz = 0;
  const cx = (W - 1) / 2, cy = (H - 1) / 2, r2 = 0.25 * (W * W + H * H) * 0.35;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const q = (y * W + x) * CH, w = Math.exp(-((x - cx) * (x - cx) + (y - cy) * (y - cy)) / r2);
    sl += w * Math.log(ch[q + 1] + 1e-5); ss += w * Math.log(ch[q + 3] + 1e-6); sw += w; sa += w * ch[q + 1]; sb += w * ch[q + 3];
    const Y = ch[q + 1]; sx += w * ch[q] * Y; sy += w * Y * Y; sz += w * ch[q + 2] * Y;
  }
  const Lp = Math.sqrt(Math.exp(sl / sw) * (sa / sw + 1e-5)), Ls = Math.sqrt(Math.exp(ss / sw) * (sb / sw + 1e-6));
  const wh = sy > 0 ? [sx / sy, 1, sz / sy] : [0.95, 1, 1.09];
  return { Lp, Ls, white: wh };
};

/* ---------------- cameras ---------------- */
BS.cameraSens = function (key) {              /* sensitivities sampled at the 41 band centres, normalised so G responds like Y to equal-energy light */
  const c = BS.D.spd.cameras[key], s = [0, 1, 2].map(i => BS.bandSample(c.s[i]));
  let g = 0, y = 0; for (let b = 0; b < NB; b++) { g += s[1][b]; y += BS.ybar[2 * b]; }
  const k = g > 0 ? y / g : 1; return s.map(a => a.map(v => v * k));
};
/* white balance multipliers for a light of given spectrum (81 values) so that it records as neutral */
BS.whiteBalance = function (sens, spd81) {
  const r = [0, 0, 0]; for (let b = 0; b < NB; b++) for (let c = 0; c < 3; c++) r[c] += sens[c][b] * spd81[2 * b];
  return [r[1] / r[0], 1, r[1] / r[2]];
};
/* 3x3 matrix WB'd camera RGB -> XYZ (D65-adapted), fitted by least squares on the 24 ColorChecker patches lit by the white-balance light.
   Both sides are normalised so that a perfect white diffuser under that light is (1,1,1) in camera space and Y = 1 in XYZ. */
BS.cameraMatrix = function (sens, wb, spd81) {
  const cc = BS.D.spd.colorchecker.r, A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const rw = [0, 0, 0], xw = [0, 0, 0];
  for (let b = 0; b < NB; b++) { const e = spd81[2 * b]; for (let c = 0; c < 3; c++) rw[c] += sens[c][b] * e * wb[c]; xw[0] += BS.xbar[2 * b] * e; xw[1] += BS.ybar[2 * b] * e; xw[2] += BS.zbar[2 * b] * e; }
  const gW = rw[1], yW = xw[1], cat = BS.catMatrix([xw[0] / yW, 1, xw[2] / yW], D65XYZ, 1);
  for (const r of cc) {
    const raw = [0, 0, 0], x0 = [0, 0, 0];
    for (let b = 0; b < NB; b++) { const e = spd81[2 * b] * r[2 * b]; for (let c = 0; c < 3; c++) raw[c] += sens[c][b] * e * wb[c]; x0[0] += BS.xbar[2 * b] * e; x0[1] += BS.ybar[2 * b] * e; x0[2] += BS.zbar[2 * b] * e; }
    for (let c = 0; c < 3; c++) { raw[c] /= gW; x0[c] /= yW; }
    const xyz = [0, 1, 2].map(i => cat[i][0] * x0[0] + cat[i][1] * x0[1] + cat[i][2] * x0[2]);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { A[i][j] += raw[i] * raw[j]; B[i][j] += raw[i] * xyz[j]; }
  }
  const inv = inv3(A), M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { let s = 0; for (let k = 0; k < 3; k++) s += inv[i][k] * B[k][j]; M[j][i] = s; }
  return M;
};
function inv3(m) {
  const a = m[0][0], b = m[0][1], c = m[0][2], d = m[1][0], e = m[1][1], f = m[1][2], g = m[2][0], h = m[2][1], i = m[2][2];
  const A = e * i - f * h, Bq = -(d * i - f * g), C = d * h - e * g, det = a * A + b * Bq + c * C;
  return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [Bq / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]];
}
/* tone curves act on linear display-referred values (white = 1) before the sRGB transfer function */
BS.TONE = {
  linear: x => x,
  srgb: x => x,
  /* ACES filmic fit by K. Narkowicz (2016), applied to 0.8 x */
  filmic: x => { const v = x * 0.8, a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return Math.max(0, Math.min(1, (v * (a * v + b)) / (v * (c * v + d) + e))); }
};
/* White-balance light spectrum (81 values) for a camera setting */
BS.wbSpectrum = function (p) {
  const I = BS.D.spd.illuminants;
  if (p.wbKind === 'tungsten') return I.A.v;
  if (p.wbKind === 'daylight') return I.D55.v;
  if (p.wbKind === 'led' && p.ledSpd) return p.ledSpd;
  const k = p.wbK || 5500;
  return k >= 4500 ? BS.daylightSpd(k) : BS.blackbody(k);
};
/* sensor and processing. p: {iso, shutter (s), fnum, wbKind, wbK, ledSpd, camKey, tone, noise (0/1), vignette (0..1), glare (0..1), exposureComp (EV)}
   Exposure follows the reflected-light meter equation: a pixel whose luminance L satisfies L t S / (12.5 N^2) = 1 records 18 % of the clip level. */
BS.cameraMap = function (ch, W, H, p, rng) {
  const npx = W * H, rgba = new Uint8ClampedArray(npx * 4), rnd = rng || Math.random;
  const sens = BS.cameraSens(p.camKey), wbSpd = BS.wbSpectrum(p);
  const wb = BS.whiteBalance(sens, wbSpd), M = BS.cameraMatrix(sens, wb, wbSpd);
  let gl = 0, yl = 0; for (let b = 0; b < NB; b++) { gl += sens[1][b] * wbSpd[2 * b]; yl += BS.ybar[2 * b] * wbSpd[2 * b]; }
  const K = 12.5, base = 0.18 * p.shutter * p.iso / (K * p.fnum * p.fnum) * Math.pow(2, p.exposureComp || 0) * (gl > 0 ? yl / gl : 1);   /* G tracks luminance only for the white-balance light, so calibrate on that */
  const fwc = 30000 * 100 / Math.max(50, p.iso) * 0.9 + 800;         /* effective full well in electrons at this ISO */
  const read = 2.5 + 3.0 * Math.sqrt(p.iso / 100);
  const raw = new Float32Array(npx * 3);
  for (let i = 0; i < npx; i++) for (let c = 0; c < 3; c++) raw[i * 3 + c] = ch[i * CH + 4 + c] * wb[c];
  if (p.glare > 0) for (let c = 0; c < 3; c++) {
    const pl = new Float32Array(npx); for (let i = 0; i < npx; i++) pl[i] = raw[i * 3 + c];
    const v = BS.veilField(pl, W, H, BS.EYE_VEIL * 0.12 * p.glare); for (let i = 0; i < npx; i++) raw[i * 3 + c] += v[i];
  }
  const tone = BS.TONE[p.tone] || BS.TONE.filmic, cx = (W - 1) / 2, cy = (H - 1) / 2, rr = Math.hypot(cx, cy), lin = p.tone === 'linear', vgn = p.vignette || 0, noisy = !!p.noise;
  const m00 = M[0][0], m01 = M[0][1], m02 = M[0][2], m10 = M[1][0], m11 = M[1][1], m12 = M[1][2], m20 = M[2][0], m21 = M[2][1], m22 = M[2][2];
  for (let i = 0; i < npx; i++) {
    const x = i % W, y = (i / W) | 0, rad = Math.hypot(x - cx, y - cy) / rr, vig = 1 - vgn * rad * rad * 0.7;
    let s0 = raw[i * 3] * base * vig, s1 = raw[i * 3 + 1] * base * vig, s2 = raw[i * 3 + 2] * base * vig;
    if (noisy) {
      let e = s0 * fwc; s0 = Math.max(0, (e + Math.sqrt(e > 0 ? e : 0) * gauss(rnd) + read * gauss(rnd)) / fwc);
      e = s1 * fwc; s1 = Math.max(0, (e + Math.sqrt(e > 0 ? e : 0) * gauss(rnd) + read * gauss(rnd)) / fwc);
      e = s2 * fwc; s2 = Math.max(0, (e + Math.sqrt(e > 0 ? e : 0) * gauss(rnd) + read * gauss(rnd)) / fwc);
    }
    if (s0 > 1) s0 = 1; if (s1 > 1) s1 = 1; if (s2 > 1) s2 = 1;        /* sensor clips at full well; 1.0 = clip, 0.18 = metered mid grey */
    /* a white diffuser at the metered exposure of an 18 % card sits at 1.0, which is what the colour matrix assumes */
    const X = m00 * s0 + m01 * s1 + m02 * s2, Yv = m10 * s0 + m11 * s1 + m12 * s2, Z = m20 * s0 + m21 * s1 + m22 * s2;
    const lr = 3.2404542 * X - 1.5371385 * Yv - 0.4985314 * Z, lg = -0.9692660 * X + 1.8760108 * Yv + 0.0415560 * Z, lb = 0.0556434 * X - 0.2040259 * Yv + 1.0572252 * Z, o = i * 4;
    const tr = tone(lr > 0 ? lr : 0), tg = tone(lg > 0 ? lg : 0), tb = tone(lb > 0 ? lb : 0);
    if (lin) { rgba[o] = 255 * (tr < 1 ? tr : 1); rgba[o + 1] = 255 * (tg < 1 ? tg : 1); rgba[o + 2] = 255 * (tb < 1 ? tb : 1); }
    else { rgba[o] = srgb8(tr); rgba[o + 1] = srgb8(tg); rgba[o + 2] = srgb8(tb); }
    rgba[o + 3] = 255;
  }
  return rgba;
};
/* unit normal from four uniforms (Irwin-Hall); plenty for sensor noise and several times cheaper than Box-Muller */
function gauss(r) { return (r() + r() + r() + r() - 2) * 1.7320508; }

/* ---------------- Radiance .hdr (RGBE) writer: linear sRGB primaries, scene luminance in cd/m2 / 100 ---------------- */
/* the bytes of a Radiance .hdr picture (RGBE) made from composed channels */
BS.hdrBytes = function (ch, W, H, scale) {
  const head = '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\nEXPOSURE=' + (scale || 0.01) + '\n\n-Y ' + H + ' +X ' + W + '\n';
  const out = new Uint8Array(head.length + W * H * 4); for (let i = 0; i < head.length; i++) out[i] = head.charCodeAt(i);
  let o = head.length;
  for (let p = 0; p < W * H; p++) {
    const q = p * CH, rgb = BS.xyz2rgb(ch[q] * (scale || 0.01), ch[q + 1] * (scale || 0.01), ch[q + 2] * (scale || 0.01));
    const m = Math.max(rgb[0], rgb[1], rgb[2]);
    if (m < 1e-32) { out[o++] = 0; out[o++] = 0; out[o++] = 0; out[o++] = 0; continue; }
    const e = Math.floor(Math.log2(m)) + 1, f = Math.pow(2, -e) * 256;
    out[o++] = Math.max(0, Math.min(255, rgb[0] * f)); out[o++] = Math.max(0, Math.min(255, rgb[1] * f)); out[o++] = Math.max(0, Math.min(255, rgb[2] * f)); out[o++] = e + 128;
  }
  return out;
};
})(BS);
