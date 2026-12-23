/* BeamShot engine, part 1: spectra, colorimetry, random numbers.
 * Everything is a function of wavelength on the 380-780 nm / 5 nm grid (81 values)
 * used by the source data. Plain top-level code attaching to the global BS so the same
 * text runs in the page, in Web Workers and in Node tests. */
var BS = (typeof BS !== 'undefined') ? BS : {};
(function (BS) {
'use strict';
const WL0 = 380, WLS = 5, NW = 81;
BS.WL0 = WL0; BS.WLS = WLS; BS.NW = NW; BS.WL1 = WL0 + WLS * (NW - 1);
/* wavelength in nm of grid point i (380 + 5 i) */
BS.wlAt = i => WL0 + WLS * i;

/* ---------- random numbers (sfc32, seeded through splitmix32) ---------- */
function splitmix32(a) {
  return function () {
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16); t = Math.imul(t, 0x21f0aaad);
    t = t ^ (t >>> 15); t = Math.imul(t, 0x735a2d97);
    return (t ^ (t >>> 15)) >>> 0;
  };
}
/* seeded random number generator: returns a function that gives numbers in [0, 1) */
BS.makeRng = function (seed) {
  const sm = splitmix32(seed | 0);
  let a = sm(), b = sm(), c = sm(), d = sm();
  const next = function () {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0; t = (t + d) | 0; c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  return next;
};

/* ---------- spectrum helpers ---------- */
/* a new 81-value spectrum with every value set to fill (default 0) */
BS.newSpec = function (fill) { const a = new Float64Array(NW); if (fill) a.fill(fill); return a; };
/* copy of a spectrum */
BS.cloneSpec = a => Float64Array.from(a);
/* value of a spectrum at a wavelength in nm, by linear interpolation */
BS.sampleSpec = function (a, nm) {
  const f = (nm - WL0) / WLS;
  if (f <= 0) return a[0];
  if (f >= NW - 1) return a[NW - 1];
  const i = f | 0, t = f - i;
  return a[i] + (a[i + 1] - a[i]) * t;
};
/* Resample (nm[], v[]) pairs onto the grid. Denser data is box-averaged over the 5 nm cell,
   sparser data is interpolated linearly. edge: 'zero' outside the data range, or 'clamp'. */
BS.specFromPairs = function (nm, v, edge) {
  const n = nm.length, out = new Float64Array(NW);
  if (n === 0) return out;
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => nm[a] - nm[b]);
  const X = idx.map(i => nm[i]), Y = idx.map(i => v[i]);
  const lo = X[0], hi = X[n - 1];
  const at = function (x) {
    if (x < lo) return edge === 'clamp' ? Y[0] : 0;
    if (x > hi) return edge === 'clamp' ? Y[n - 1] : 0;
    let a = 0, b = n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (X[m] <= x) a = m; else b = m; }
    const dx = X[b] - X[a];
    return dx > 0 ? Y[a] + (Y[b] - Y[a]) * (x - X[a]) / dx : Y[a];
  };
  const spacing = n > 1 ? (hi - lo) / (n - 1) : WLS;
  const dense = spacing < WLS * 0.8;
  for (let i = 0; i < NW; i++) {
    const c = WL0 + WLS * i;
    if (dense) { let s = 0; for (let k = -5; k <= 5; k++) s += at(c + k * 0.5); out[i] = s / 11; }
    else out[i] = at(c);
  }
  return out;
};
/* Parse pasted or loaded text: any mix of comma, semicolon, tab or space separated numbers,
   wavelength first. Headers and comments are skipped. Returns {nm, v, note}. */
BS.parseSpectrumText = function (text) {
  const nm = [], v = [];
  const lines = String(text).split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line[0] === '#' || line[0] === '/' ) continue;
    const parts = line.split(/[\s,;]+/).filter(s => s.length);
    if (parts.length < 2) continue;
    const a = parseFloat(parts[0].replace(',', '.')), b = parseFloat(parts[1].replace(',', '.'));
    if (!isFinite(a) || !isFinite(b)) continue;
    nm.push(a); v.push(b);
  }
  let note = '';
  if (nm.length && Math.max.apply(null, nm) < 3) { for (let i = 0; i < nm.length; i++) nm[i] *= 1000; note = 'wavelengths read as micrometres'; }
  return { nm, v, note };
};

/* ---------- data binding ---------- */
/* bind the data set (BS_DATA): CIE tables, scotopic V-prime, daylight components, spectral locus. Call it once before anything else */
BS.setData = function (D) {
  BS.D = D;
  const c = D.spd.cie1931;
  BS.xbar = Float64Array.from(c[0]); BS.ybar = Float64Array.from(c[1]); BS.zbar = Float64Array.from(c[2]);
  /* CIE 1951 scotopic V'(lambda), 10 nm table, interpolated to the 5 nm grid */
  const t10 = [0.000589, 0.002209, 0.00929, 0.03484, 0.0966, 0.1998, 0.3281, 0.455, 0.567, 0.676, 0.793, 0.904, 0.982, 0.997,
    0.935, 0.811, 0.650, 0.481, 0.3288, 0.2076, 0.1212, 0.0655, 0.03315, 0.01593, 0.00737, 0.003335, 0.001497, 0.000677,
    0.0003129, 0.000148, 0.0000715, 0.00003533, 0.0000178, 0.00000914, 0.00000478, 0.000002546, 0.000001379, 0.00000076,
    0.000000425, 0.000000241, 0.000000139];
  BS.vprime = new Float64Array(NW);
  for (let i = 0; i < NW; i++) BS.vprime[i] = (i % 2 === 0) ? t10[i / 2] : 0.5 * (t10[(i - 1) / 2] + t10[(i + 1) / 2]);
  BS.dayS = D.spd.daylight;
  BS.buildLocus();
};
BS.KM = 683.002;          /* lm per W at 555 nm */
BS.KMP = 1700.06;         /* scotopic lm per W at 507 nm */

/* ---------- colorimetry ---------- */
BS.xyzOf = function (S) {            /* integral of S * cmf, per nm (no K) */
  let X = 0, Y = 0, Z = 0;
  for (let i = 0; i < NW; i++) { const s = S[i]; X += s * BS.xbar[i]; Y += s * BS.ybar[i]; Z += s * BS.zbar[i]; }
  return [X * WLS, Y * WLS, Z * WLS];
};
/* CIE 1931 chromaticity [x, y] of a spectrum */
BS.xyOf = function (S) { const t = BS.xyzOf(S), s = t[0] + t[1] + t[2]; return s > 0 ? [t[0] / s, t[1] / s] : [0.3127, 0.329]; };
/* CIE 1960 chromaticity [u, v] of a colour given as X, Y, Z */
BS.uvOfXYZ = function (X, Y, Z) { const d = X + 15 * Y + 3 * Z; return d > 0 ? [4 * X / d, 6 * Y / d] : [0.198, 0.312]; };
/* integral of a spectrum over wavelength (the 81 values added up, times 5 nm) */
BS.integrate = function (S) { let s = 0; for (let i = 0; i < NW; i++) s += S[i]; return s * WLS; };
BS.photopicFraction = function (S) { const t = BS.xyzOf(S), e = BS.integrate(S); return e > 0 ? t[1] / e : 0; };   /* Y per unit energy */
BS.luminousEfficacyOfRadiation = function (S) { return BS.KM * BS.photopicFraction(S); };
BS.scotopicRatio = function (S) {       /* S/P ratio of the spectrum */
  let p = 0, s = 0;
  for (let i = 0; i < NW; i++) { p += S[i] * BS.ybar[i]; s += S[i] * BS.vprime[i]; }
  return p > 0 ? (BS.KMP * s) / (BS.KM * p) : 0;
};
/* Planck law: spectral exitance of a black body (W per m3) at a wavelength in nm and a temperature in K */
BS.planck = function (nm, T) {
  const l = nm * 1e-9;
  return 3.741771852e-16 / (Math.pow(l, 5) * (Math.exp(1.438776877e-2 / (l * T)) - 1));
};
/* black-body spectrum at temperature T (K) on the 81-point grid */
BS.blackbody = function (T) { const a = new Float64Array(NW); for (let i = 0; i < NW; i++) a[i] = BS.planck(WL0 + WLS * i, T); return a; };
/* CIE daylight (D series) spectrum for a correlated colour temperature, built from the S0, S1 and S2 components */
BS.daylightSpd = function (T) {
  const x = T <= 7000 ? 0.244063 + 0.09911e3 / T + 2.9678e6 / (T * T) - 4.6070e9 / (T * T * T)
                      : 0.237040 + 0.24748e3 / T + 1.9018e6 / (T * T) - 2.0064e9 / (T * T * T);
  const y = -3.0 * x * x + 2.87 * x - 0.275;
  const m = 0.0241 + 0.2562 * x - 0.7341 * y;
  const M1 = (-1.3515 - 1.7703 * x + 5.9114 * y) / m, M2 = (0.0300 - 31.4424 * x + 30.0717 * y) / m;
  const a = new Float64Array(NW), d = BS.dayS;
  for (let i = 0; i < NW; i++) a[i] = d.S0[i] + M1 * d.S1[i] + M2 * d.S2[i];
  return a;
};
/* tabulate the Planckian locus in (u, v), 420 points from 900 K to 30 000 K, for the colour temperature search */
BS.buildLocus = function () {
  const N = 420, T0 = 900, T1 = 30000, uv = new Float64Array(N * 2), T = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    T[i] = T0 * Math.pow(T1 / T0, i / (N - 1));
    const p = BS.uvOfXYZ.apply(null, BS.xyzOf(BS.blackbody(T[i])));
    uv[2 * i] = p[0]; uv[2 * i + 1] = p[1];
  }
  BS.locus = { N, T, uv };
};
/* (u, v) of the black body at temperature T */
BS.planckUV = T => BS.uvOfXYZ.apply(null, BS.xyzOf(BS.blackbody(T)));
/* correlated colour temperature and Duv (signed, positive above the Planckian locus) */
BS.cctDuv = function (S) { const t = BS.xyzOf(S); return BS.cctDuvXYZ(t[0], t[1], t[2]); };
/* correlated colour temperature and Duv of a colour given as X, Y, Z (the same search as cctDuv) */
BS.cctDuvXYZ = function (X, Y, Z) {
  const p = BS.uvOfXYZ(X, Y, Z), L = BS.locus;
  let best = 0, bd = 1e9;
  for (let i = 0; i < L.N; i++) { const du = p[0] - L.uv[2 * i], dv = p[1] - L.uv[2 * i + 1], d = du * du + dv * dv; if (d < bd) { bd = d; best = i; } }
  let lo = L.T[Math.max(0, best - 1)], hi = L.T[Math.min(L.N - 1, best + 1)];
  const dist = T => { const q = BS.planckUV(T), du = p[0] - q[0], dv = p[1] - q[1]; return du * du + dv * dv; };
  for (let it = 0; it < 28; it++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (dist(m1) < dist(m2)) hi = m2; else lo = m1;
  }
  const T = 0.5 * (lo + hi), q = BS.planckUV(T);
  return { cct: T, duv: (p[1] >= q[1] ? 1 : -1) * Math.sqrt(dist(T)), u: p[0], v: p[1] };
};
/* CIE 13.3-1995 colour rendering index Ra (first eight samples) */
BS.cri = function (S) {
  const tcs = BS.D.spd.tcs;
  if (!tcs || tcs.length < 8) return null;
  const cd = BS.cctDuv(S);
  if (cd.cct < 1500 || cd.cct > 20000 || Math.abs(cd.duv) > 0.054) return { ra: NaN, ri: [], cct: cd.cct };
  const ref = cd.cct < 5000 ? BS.blackbody(cd.cct) : BS.daylightSpd(cd.cct);
  const norm = function (src) { let k = 0; for (let i = 0; i < NW; i++) k += src[i] * BS.ybar[i]; return 100 / (k * 1); };
  const sam = function (src, R) {
    let X = 0, Y = 0, Z = 0;
    for (let i = 0; i < NW; i++) { const s = src[i] * R[i]; X += s * BS.xbar[i]; Y += s * BS.ybar[i]; Z += s * BS.zbar[i]; }
    const k = norm(src); return [X * k, Y * k, Z * k];
  };
  const white = src => { const k = norm(src); let X = 0, Y = 0, Z = 0; for (let i = 0; i < NW; i++) { X += src[i] * BS.xbar[i]; Y += src[i] * BS.ybar[i]; Z += src[i] * BS.zbar[i]; } return [X * k, Y * k, Z * k]; };
  const cdOf = (u, v) => [(4 - u - 10 * v) / v, (1.708 * v + 0.404 - 1.481 * u) / v];
  const wt = white(S), wr = white(ref);
  const uvk = BS.uvOfXYZ(wt[0], wt[1], wt[2]), uvr = BS.uvOfXYZ(wr[0], wr[1], wr[2]);
  const ck = cdOf(uvk[0], uvk[1]), cr = cdOf(uvr[0], uvr[1]);
  const ri = []; let sum = 0;
  for (let j = 0; j < 8; j++) {
    const t = sam(S, tcs[j]), r = sam(ref, tcs[j]);
    const ut = BS.uvOfXYZ(t[0], t[1], t[2]), ur = BS.uvOfXYZ(r[0], r[1], r[2]);
    const cdt = cdOf(ut[0], ut[1]);
    const a = cr[0] / ck[0] * cdt[0], b = cr[1] / ck[1] * cdt[1];
    const den = 16.518 + 1.481 * a - b;
    const uA = (10.872 + 0.404 * a - 4 * b) / den, vA = 5.520 / den;
    const W1 = 25 * Math.cbrt(t[1]) - 17, W0 = 25 * Math.cbrt(r[1]) - 17;
    const U1 = 13 * W1 * (uA - uvr[0]), V1 = 13 * W1 * (vA - uvr[1]);
    const U0 = 13 * W0 * (ur[0] - uvr[0]), V0 = 13 * W0 * (ur[1] - uvr[1]);
    const dE = Math.sqrt((U1 - U0) * (U1 - U0) + (V1 - V0) * (V1 - V0) + (W1 - W0) * (W1 - W0));
    const R = 100 - 4.6 * dE; ri.push(R); sum += R;
  }
  return { ra: sum / 8, ri, cct: cd.cct, ref: cd.cct < 5000 ? 'Planckian' : 'Daylight' };
};
/* XYZ -> linear sRGB (D65) and back */
BS.xyz2rgb = function (X, Y, Z) {
  return [3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z, -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z, 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z];
};
/* linear sRGB (D65) to XYZ */
BS.rgb2xyz = function (r, g, b) {
  return [0.4124564 * r + 0.3575761 * g + 0.1804375 * b, 0.2126729 * r + 0.7151522 * g + 0.0721750 * b, 0.0193339 * r + 0.1191920 * g + 0.9503041 * b];
};
/* linear value from 0 to 1 to the sRGB transfer curve */
BS.srgbEncode = function (c) { c = c < 0 ? 0 : c > 1 ? 1 : c; return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };
/* the sRGB transfer curve back to a linear value */
BS.srgbDecode = function (c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
/* display colour (CSS string) of a spectrum viewed as a light of unit luminance, or of a reflectance under D65 */
BS.swatchEmission = function (S) {
  const t = BS.xyzOf(S); if (t[1] <= 0) return '#000';
  const rgb = BS.xyz2rgb(t[0] / t[1] * 0.8, 0.8, t[2] / t[1] * 0.8);
  return BS.css(rgb);
};
/* CSS colour of a surface with reflectance R lit by an illuminant (default D65) */
BS.swatchReflectance = function (R, illum) {
  const S = illum || BS.D.spd.illuminants.D65.v, xyz = [0, 0, 0]; let k = 0;
  for (let i = 0; i < NW; i++) { k += S[i] * BS.ybar[i]; xyz[0] += S[i] * R[i] * BS.xbar[i]; xyz[1] += S[i] * R[i] * BS.ybar[i]; xyz[2] += S[i] * R[i] * BS.zbar[i]; }
  return BS.css(BS.xyz2rgb(xyz[0] / k, xyz[1] / k, xyz[2] / k));
};
/* CSS colour string from linear RGB (scaled down when brighter than 1) */
BS.css = function (rgb) {
  const m = Math.max(rgb[0], rgb[1], rgb[2], 1e-9), s = m > 1 ? 1 / m : 1;
  const c = rgb.map(v => Math.round(255 * BS.srgbEncode(Math.max(0, v) * s)));
  return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
};

/* ---------- spectrum generators ---------- */
/* emission curve with a Gaussian shape: centre and full width at half maximum in nm, peak value */
BS.gaussianSpec = function (center, fwhm, peak) {
  const a = new Float64Array(NW), s = fwhm / 2.354820045;
  for (let i = 0; i < NW; i++) { const d = (WL0 + WLS * i - center) / s; a[i] = (peak || 1) * Math.exp(-0.5 * d * d); }
  return a;
};
BS.skewGaussianSpec = function (center, fwhm, asym) {      /* split Gaussian: wider on the long side when asym > 1 */
  const a = new Float64Array(NW), s = fwhm / 2.354820045 / ((1 + asym) / 2);
  for (let i = 0; i < NW; i++) { const x = WL0 + WLS * i - center, d = x / (x < 0 ? s / asym : s * asym); a[i] = Math.exp(-0.5 * d * d); }
  return a;
};
/* phosphor-converted LED: blue pump line + broad phosphor, ratio = phosphor / pump radiant power */
BS.pcLedSpec = function (o) {
  o = Object.assign({ pump: 451, pumpFwhm: 20, peak: 565, fwhm: 118, asym: 1.3, ratio: 3 }, o || {});
  const b = BS.gaussianSpec(o.pump, o.pumpFwhm), y = BS.skewGaussianSpec(o.peak, o.fwhm, o.asym);
  const eb = BS.integrate(b), ey = BS.integrate(y), a = new Float64Array(NW);
  for (let i = 0; i < NW; i++) a[i] = b[i] / eb + o.ratio * y[i] / ey;
  return a;
};
/* generated phosphor-converted white LED spectrum (blue pump plus phosphor) for a correlated colour temperature */
BS.pcLedForCct = function (cct, o) {
  let lo = 0.15, hi = 40;
  const f = r => BS.cctDuv(BS.pcLedSpec(Object.assign({}, o, { ratio: r }))).cct;
  for (let it = 0; it < 40; it++) { const m = Math.sqrt(lo * hi); if (f(m) > cct) lo = m; else hi = m; }
  return BS.pcLedSpec(Object.assign({}, o, { ratio: Math.sqrt(lo * hi) }));
};
BS.normalizeEmission = function (S) {       /* unit radiant power */
  const e = BS.integrate(S), a = new Float64Array(NW);
  if (e > 0) for (let i = 0; i < NW; i++) a[i] = S[i] / e;
  return a;
};
/* weighted mix of two spectra: (1 - t) A + t B */
BS.mixSpec = function (A, B, t) { const a = new Float64Array(NW); for (let i = 0; i < NW; i++) a[i] = A[i] * (1 - t) + B[i] * t; return a; };
/* spectrum A multiplied by k */
BS.scaleSpec = function (A, k) { const a = new Float64Array(NW); for (let i = 0; i < NW; i++) a[i] = A[i] * k; return a; };
/* two spectra multiplied value by value (a light times a reflectance, for example) */
BS.mulSpec = function (A, B) { const a = new Float64Array(NW); for (let i = 0; i < NW; i++) a[i] = A[i] * B[i]; return a; };
/* facts about an emission spectrum: chromaticity, CCT, Duv, Ra, S/P ratio, peak wavelength, luminous efficacy of radiation */
BS.specStats = function (S) {
  const xy = BS.xyOf(S), cd = BS.cctDuv(S), cri = BS.cri(S);
  let pk = 0, pi = 0; for (let i = 0; i < NW; i++) if (S[i] > pk) { pk = S[i]; pi = i; }
  return { x: xy[0], y: xy[1], cct: cd.cct, duv: cd.duv, ra: cri ? cri.ra : NaN, ler: BS.luminousEfficacyOfRadiation(S), peak: WL0 + WLS * pi, sp: BS.scotopicRatio(S) };
};

/* ---------- sampling tables ---------- */
/* Discrete wavelength sampler over the grid: piecewise-constant 5 nm cells, uniform inside a cell. */
BS.makeWavelengthSampler = function (S) {
  const cdf = new Float64Array(NW + 1); let acc = 0;
  for (let i = 0; i < NW; i++) { acc += Math.max(0, S[i]); cdf[i + 1] = acc; }
  if (acc <= 0) { for (let i = 0; i < NW; i++) cdf[i + 1] = i + 1; acc = NW; }
  for (let i = 0; i <= NW; i++) cdf[i] /= acc;
  return function (u, v) {
    let a = 0, b = NW;
    while (b - a > 1) { const m = (a + b) >> 1; if (cdf[m] <= u) a = m; else b = m; }
    return WL0 + WLS * (a + v - 0.5);
  };
};

/* ---------- misc math ---------- */
/* limit x to the range a to b */
BS.clamp = (x, a, b) => x < a ? a : x > b ? b : x;
/* linear interpolation from a to b */
BS.lerp = (a, b, t) => a + (b - a) * t;
BS.deg = Math.PI / 180;
})(BS);
if (typeof module !== 'undefined' && module.exports) module.exports = BS;
