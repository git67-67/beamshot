/* BeamShot engine, part 7: the light model used by the real-time game view and by the instruments.
 * It condenses the traced far field of a flashlight into small tables:
 *   - the intensity profile I(theta), normalised to its peak, and the colour of the beam against the angle off the axis;
 *   - a near-field table: a surface that is only a few head diameters away does not see a point source but the whole aperture, which
 *     softens the hotspot. The table holds the profile averaged over a disc of angular radius alpha, for alpha = atan(R / d);
 *   - the tint of any surface material under the beam's own spectrum.
 * The same tables are used by the GPU shaders (as a float texture) and by the CPU readouts, so the lux meter and the picture agree. */
(function (BS) {
'use strict';
const NTH = 512, NA = 28, A_MIN = 0.15, A_MAX = 75, NCOL = 40;
BS.LM = { NTH, NA, A_MIN, A_MAX };
const th2i = th => (NTH - 1) * Math.sqrt(Math.min(90, Math.max(0, th)) / 90);        /* table index of an angle (degrees); the grid is quadratic in angle */
const i2th = i => 90 * (i / (NTH - 1)) * (i / (NTH - 1));
const mid = a => { const o = new Float64Array(80); for (let i = 0; i < 80; i++) o[i] = 0.5 * (a[i] + a[i + 1]); return o; };
let cmfMid = null;
function cmf() { return cmfMid || (cmfMid = { x: mid(BS.xbar), y: mid(BS.ybar), z: mid(BS.zbar), s: mid(BS.vprime) }); }

/* X, Y, Z (lm/W-like) and scotopic channels of each 50 nm band of a white diffuser, for the in-band spectral shape of the beam; 8 bands x 4 */
function bandChannels(cells) {
  const c = cmf(), s = new Float64Array(80), o = new Float64Array(32);
  for (let i = 0; i < 80; i++) s[i] = Math.max(0, cells[i]) + 1e-12;
  for (let b = 0; b < 8; b++) {
    let w = 0, X = 0, Y = 0, Z = 0, S = 0;
    for (let i = b * 10; i < b * 10 + 10; i++) { w += s[i]; X += s[i] * c.x[i]; Y += s[i] * c.y[i]; Z += s[i] * c.z[i]; S += s[i] * c.s[i]; }
    o[b * 4] = BS.KM * X / w; o[b * 4 + 1] = BS.KM * Y / w; o[b * 4 + 2] = BS.KM * Z / w; o[b * 4 + 3] = BS.KMP * S / w;
  }
  return o;
}

/* ff: result of BS.makeFarField().result(); fl: the built flashlight (for the aperture size). Returns the model. */
BS.makeBeamModel = function (ff, fl, opt) {
  opt = opt || {};
  const nth = ff.Ith.length, dth = ff.dth;
  /* 1. smoothed intensity profile per unit emitted flux, with a window that grows with the angle (few photons per bin near the axis) */
  const pre = new Float64Array(nth + 1); for (let i = 0; i < nth; i++) pre[i + 1] = pre[i] + ff.Ith[i];
  const sm = new Float64Array(nth);
  const base = Math.max(1, Math.min(8, Math.round(0.1 * (ff.fwhm / 2) / dth)));            /* about a tenth of the hotspot radius: little bias on the peak, enough photons per window */
  for (let i = 0; i < nth; i++) { const hw = Math.max(base, Math.min(30, Math.round(i * 0.04))), a = Math.max(0, i - hw), b = Math.min(nth - 1, i + hw); sm[i] = (pre[b + 1] - pre[a]) / (b - a + 1); }
  const prof = new Float64Array(NTH);
  for (let i = 0; i < NTH; i++) { const f = i2th(i) / dth - 0.5, i0 = Math.max(0, Math.min(nth - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i0)); prof[i] = sm[i0] * (1 - t) + sm[i0 + 1] * t; }
  let peak = 0, pi = 0; for (let i = 0; i < NTH; i++) if (prof[i] > peak) { peak = prof[i]; pi = i; }
  if (!(peak > 0)) peak = 1e-12;
  const inv = 1 / peak;
  /* 2. colour against the angle: azimuthal average of the 8 band intensities, weighted with the in-band spectrum of the whole beam */
  const T = bandChannels(ff.spdCell), G = ff.G, NB = ff.NBF, cell = 2 / G;
  const sumI = new Float64Array(NCOL * NB), sumW = new Float64Array(NCOL);
  for (let iy = 0; iy < G; iy++) for (let ix = 0; ix < G; ix++) {
    const dx = (ix + 0.5) * cell - 1, dy = (iy + 0.5) * cell - 1, r2 = dx * dx + dy * dy; if (r2 >= 1) continue;
    const dz = Math.sqrt(1 - r2), th = Math.asin(Math.sqrt(r2)) * 180 / Math.PI, j = Math.min(NCOL - 1, Math.round((NCOL - 1) * Math.sqrt(th / 90))), w = cell * cell / dz, o = (iy * G + ix) * NB;
    for (let b = 0; b < NB; b++) sumI[j * NB + b] += ff.map[o + b] * w; sumW[j] += w;
  }
  const colX = new Float64Array(NCOL), colZ = new Float64Array(NCOL), colS = new Float64Array(NCOL), have = new Uint8Array(NCOL);
  let gX = 0, gZ = 0, gS = 0, gY = 0;
  for (let b = 0; b < NB; b++) { let t = 0; for (let j = 0; j < NCOL; j++) t += sumI[j * NB + b]; gX += t * T[b * 4]; gY += t * T[b * 4 + 1]; gZ += t * T[b * 4 + 2]; gS += t * T[b * 4 + 3]; }
  const dX = gY > 0 ? gX / gY : 0.95, dZ = gY > 0 ? gZ / gY : 1.09, dS = gY > 0 ? gS / gY : 1;        /* whole-beam colour, used where a ring has no photons */
  for (let j = 0; j < NCOL; j++) {
    let X = 0, Y = 0, Z = 0, S = 0;
    for (let b = 0; b < NB; b++) { const v = sumI[j * NB + b]; X += v * T[b * 4]; Y += v * T[b * 4 + 1]; Z += v * T[b * 4 + 2]; S += v * T[b * 4 + 3]; }
    if (sumW[j] > 0 && Y > 0) { colX[j] = X / Y; colZ[j] = Z / Y; colS[j] = S / Y; have[j] = 1; }
  }
  let first = -1; for (let j = 0; j < NCOL; j++) if (have[j]) { first = j; break; }
  for (let j = 0; j < NCOL; j++) {
    if (have[j]) continue;
    let k = -1; for (let d = 1; d < NCOL && k < 0; d++) { if (j - d >= 0 && have[j - d]) k = j - d; else if (j + d < NCOL && have[j + d]) k = j + d; }
    if (k >= 0) { colX[j] = colX[k]; colZ[j] = colZ[k]; colS[j] = colS[k]; } else { colX[j] = dX; colZ[j] = dZ; colS[j] = dS; }
  }
  /* 3. texture: row 0 = profile and colour; rows 1..NA = profile averaged over a disc of angular radius alpha_j (near field) */
  const tex = new Float32Array((NA + 1) * NTH * 4);
  const profAt = th => { const f = th2i(th), i0 = Math.min(NTH - 2, Math.floor(f)), t = f - i0; return (prof[i0] * (1 - t) + prof[i0 + 1] * t) * inv; };
  for (let i = 0; i < NTH; i++) {
    const f = (NCOL - 1) * Math.sqrt(i2th(i) / 90), j0 = Math.min(NCOL - 2, Math.floor(f)), t = f - j0, o = i * 4;
    tex[o] = prof[i] * inv; tex[o + 1] = colX[j0] * (1 - t) + colX[j0 + 1] * t; tex[o + 2] = colZ[j0] * (1 - t) + colZ[j0 + 1] * t; tex[o + 3] = colS[j0] * (1 - t) + colS[j0 + 1] * t;
  }
  const NR = 5, NP = 12, aOff = new Float64Array(NR * NP * 2);
  const alphas = new Float64Array(NA);
  for (let j = 0; j < NA; j++) alphas[j] = A_MIN * Math.pow(A_MAX / A_MIN, j / (NA - 1));
  for (let j = 0; j < NA; j++) {
    const al = alphas[j]; let q = 0;
    for (let k = 0; k < NR; k++) { const rr = al * Math.sqrt((k + 0.5) / NR); for (let p = 0; p < NP; p++) { const ps = (p + 0.5 + (k & 1) * 0.5) * 2 * Math.PI / NP; aOff[q++] = rr * Math.cos(ps); aOff[q++] = rr * Math.sin(ps); } }
    for (let i = 0; i < NTH; i++) {
      const th = i2th(i); let s = 0;
      for (let k = 0; k < NR * NP; k++) { const ex = th + aOff[2 * k], ey = aOff[2 * k + 1]; s += profAt(Math.sqrt(ex * ex + ey * ey)); }
      tex[((j + 1) * NTH + i) * 4] = s / (NR * NP);
    }
  }
  /* aperture radius: the exit points of the photons say how much of the head really shines. The factor 1.0 was fitted on seven reflectors;
     tests/test_lightmodel.js compares the table with a direct photon count: on axis it agrees within about 16 % from 0.5 m on (rms error over all probe points: 0.15 to 0.23 in ln) */
  const Rmax = fl && fl.geo ? fl.geo.Rmax : 20;
  const R = Math.min(Rmax, Math.max(1, (opt.apertureK || 1.0) * (ff.meanExitRadius || Rmax * 0.65))) * 1e-3;
  const m = {
    nth: NTH, na: NA, aMin: A_MIN, aMax: A_MAX, tex, peakPerLm: peak, peakTheta: i2th(pi), apertureR: R, apertureRmax: Rmax * 1e-3, apertureZ: (ff.meanExitZ || 0) * 1e-3, alphas,
    fwhm: ff.fwhm, w10: ff.w10, efficiency: ff.efficiency, cells: Float64Array.from(ff.spdCell), spdAll: ff.spdAll, spdHot: ff.spdHot, spdSpill: ff.spdSpill, N: ff.N
  };
  /* effective intensity per unit of peak, for a surface at distance d (m) from the aperture centre (apertureZ ahead of the light's origin) in the direction theta (degrees) off the axis */
  m.relIntensity = function (th, d) {
    const al = Math.atan2(R, Math.max(d, 1e-4)) * 180 / Math.PI;
    const f = th2i(th), i0 = Math.min(NTH - 2, Math.floor(f)), t = f - i0;
    if (al <= A_MIN) return tex[i0 * 4] * (1 - t) + tex[(i0 + 1) * 4] * t;
    const g = (NA - 1) * Math.log(Math.min(al, A_MAX) / A_MIN) / Math.log(A_MAX / A_MIN), j0 = Math.min(NA - 2, Math.floor(g)), u = g - j0;
    const at = j => tex[(j * NTH + i0) * 4] * (1 - t) + tex[(j * NTH + i0 + 1) * 4] * t;
    const lo = at(j0 + 1), hi = at(j0 + 2);
    return lo * (1 - u) + hi * u;
  };
  m.colourAt = function (th) { const f = th2i(th), i0 = Math.min(NTH - 2, Math.floor(f)), t = f - i0, o = i0 * 4, p = o + 4; return [tex[o + 1] * (1 - t) + tex[p + 1] * t, tex[o + 2] * (1 - t) + tex[p + 2] * t, tex[o + 3] * (1 - t) + tex[p + 3] * t]; };
  m.candela = (th, d, lumens) => m.relIntensity(th, d) * peak * lumens;                 /* luminous intensity towards a surface at that distance */
  m.lux = (th, d, lumens) => m.candela(th, d, lumens) / (d * d);                        /* illuminance on a plane facing the light */
  /* the spectrum (81 values, unit power) that arrives at an angle: hotspot, whole beam or spill */
  m.spectrumAt = function (th) {
    const pick = th <= ff.fwhm * 0.5 ? ff.spdHot : th > ff.fwhm ? ff.spdSpill : ff.spdAll;
    let s = 0; for (let i = 0; i < pick.length; i++) s += pick[i];
    return BS.normalizeEmission(s > 20 ? pick : ff.spdAll);
  };
  return m;
};

/* X, Y, Z and scotopic luminance of a surface (reflectance rho, 81 values) relative to a white one, under the beam's own spectrum */
BS.beamTint = function (model, rho) {
  const c = cmf(), s = model.cells; let wx = 0, wy = 0, wz = 0, ws = 0, X = 0, Y = 0, Z = 0, S = 0;
  for (let i = 0; i < 80; i++) {
    const q = Math.max(0, s[i]) + 1e-12, r = 0.5 * (rho[i] + rho[i + 1]);
    wx += q * c.x[i]; wy += q * c.y[i]; wz += q * c.z[i]; ws += q * c.s[i]; X += q * r * c.x[i]; Y += q * r * c.y[i]; Z += q * r * c.z[i]; S += q * r * c.s[i];
  }
  return [X / wx, Y / wy, Z / wz, S / ws];
};
/* radiance of a surface (cd/m2, X Y Z and scotopic) lit by the sky of an ambient preset with full visibility of the sky; rho = 81 values or null for white */
BS.ambientRow = function (key, lux, rho) {
  const a = BS.AMBIENTS[key] || BS.AMBIENTS.none, L = lux === undefined || lux === null ? a.lux : lux, o = [0, 0, 0, 0];
  if (!(L > 0) || !a.ill) return o;
  const S = BS.ambientSpectrum(key); let yn = 0; for (let i = 0; i < BS.NW; i++) yn += S[i] * BS.ybar[i]; yn *= BS.WLS;
  const e = L / (BS.KM * yn);
  for (let i = 0; i < BS.NW; i++) {
    const q = S[i] * (rho ? rho[i] : 1) * e * BS.WLS / Math.PI;
    o[0] += q * BS.xbar[i]; o[1] += q * BS.ybar[i]; o[2] += q * BS.zbar[i]; o[3] += q * BS.vprime[i];
  }
  o[0] *= BS.KM; o[1] *= BS.KM; o[2] *= BS.KM; o[3] *= BS.KMP;
  return o;
};
})(BS);
