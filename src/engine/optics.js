/* BeamShot engine, part 2: flashlight optics.
 * A forward (light) tracer for the LED die, silicone dome, gasket, bore, paraboloid reflector
 * (smooth, micro-rough or orange peel) and the lens. Units are millimetres, z points out of the
 * head, the paraboloid vertex is at z = 0 and its focus at z = f (same convention as the
 * flashlight-sim project's geometry). Every interaction is analog Monte Carlo: a photon either
 * survives with probability equal to the reflectance or transmittance, or is absorbed, so all
 * photons keep equal power and carry one wavelength each. */
(function (BS) {
'use strict';
const NW = BS.NW, WL0 = BS.WL0, WLS = BS.WLS;

/* ---------------- Fresnel and dispersion ---------------- */
/* unpolarised Fresnel reflectance from the cosines of the angle of incidence (ci) and of transmission (ct) and the two refractive indices */
BS.fres = function (ci, ct, n1, n2) {
  const rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct), rp = (n2 * ci - n1 * ct) / (n2 * ci + n1 * ct);
  return 0.5 * (rs * rs + rp * rp);
};
/* reflectance at a boundary between two clear media, from the cosine of incidence; 1 for total internal reflection */
BS.fresnelDielectric = function (ci, n1, n2) {
  const s2 = (n1 / n2) * (n1 / n2) * (1 - ci * ci);
  if (s2 >= 1) return 1;
  return BS.fres(ci, Math.sqrt(1 - s2), n1, n2);
};
/* two-term dispersion from the d-line index and Abbe number */
BS.indexFn = function (nd, Vd) {
  const inv = l => 1 / (l * l), den = inv(486.13) - inv(656.27), B = (Vd > 0 ? (nd - 1) / Vd : 0) / den, i0 = inv(587.56);
  return nm => nd + B * (inv(nm) - i0);
};
BS.LENS_MATERIALS = [
  { id: 'crown', name: 'Crown glass (library default)', nd: 1.52, abbe: 60 },
  { id: 'bk7', name: 'N-BK7 borosilicate', nd: 1.5168, abbe: 64.2 },
  { id: 'silica', name: 'Fused silica', nd: 1.4585, abbe: 67.8 },
  { id: 'pmma', name: 'Acrylic (PMMA)', nd: 1.4917, abbe: 57.4 },
  { id: 'pc', name: 'Polycarbonate', nd: 1.5855, abbe: 29.9 },
  { id: 'sf11', name: 'Dense flint SF11', nd: 1.7847, abbe: 25.7 }
];

/* ---------------- metals (Lorentz-Drude fits of Rakic et al., Appl. Opt. 37, 5271, 1998) ---------------- */
const METALS = {
  chrome:    { name: 'Chromium', wp: 10.75, osc: [[0.168, 0, 0.047], [0.151, 0.121, 3.175], [0.150, 0.543, 1.305], [1.149, 1.970, 2.676], [0.825, 8.775, 1.335]] },
  aluminium: { name: 'Aluminium', wp: 14.98, osc: [[0.523, 0, 0.047], [0.227, 0.162, 0.333], [0.050, 1.544, 0.312], [0.166, 1.808, 1.351], [0.030, 3.473, 3.382]] },
  silver:    { name: 'Silver', wp: 9.01, osc: [[0.845, 0, 0.048], [0.065, 0.816, 3.886], [0.124, 4.481, 0.452], [0.011, 8.185, 0.065], [0.840, 9.083, 0.916], [5.646, 20.29, 2.419]] },
  gold:      { name: 'Gold', wp: 9.03, osc: [[0.760, 0, 0.053], [0.024, 0.415, 0.241], [0.010, 0.830, 0.345], [0.071, 2.969, 0.870], [0.601, 4.304, 2.494], [4.384, 13.32, 2.214]] },
  copper:    { name: 'Copper', wp: 10.83, osc: [[0.575, 0, 0.030], [0.061, 0.291, 0.378], [0.104, 2.957, 1.056], [0.723, 5.300, 3.213], [0.638, 11.18, 4.305]] }
};
BS.METALS = METALS;
/* complex refractive index [n, k] of a metal at a wavelength in nm (Lorentz-Drude fit) */
BS.metalNK = function (id, nm) {
  const m = METALS[id], w = 1239.841984 / nm; let re = 1, im = 0;
  for (let j = 0; j < m.osc.length; j++) {
    const f = m.osc[j][0], w0 = m.osc[j][1], g = m.osc[j][2], s = f * m.wp * m.wp;
    if (j === 0) { const a = w * w, b = g * w, d = a * a + b * b; re -= s * a / d; im += s * b / d; }
    else { const a = w0 * w0 - w * w, b = g * w, d = a * a + b * b; re += s * a / d; im += s * b / d; }
  }
  const mag = Math.hypot(re, im);
  return [Math.sqrt(Math.max(0, (mag + re) / 2)), Math.sqrt(Math.max(0, (mag - re) / 2))];
};
function metalRUnpol(n, k, ci) {
  const s2 = 1 - ci * ci, a = n * n - k * k, b = 2 * n * k, d = a * a + b * b;
  const re = 1 - s2 * a / d, im = s2 * b / d, mag = Math.hypot(re, im);
  const tr = Math.sqrt((mag + re) / 2); let ti = Math.sqrt(Math.max(0, (mag - re) / 2)); if (im < 0) ti = -ti;
  const Nr = n * tr - k * ti, Ni = n * ti + k * tr;
  const rs = ((ci - Nr) * (ci - Nr) + Ni * Ni) / ((ci + Nr) * (ci + Nr) + Ni * Ni);
  const Pr = n * ci - tr, Pi = k * ci - ti, Qr = n * ci + tr, Qi = k * ci + ti;
  const rp = (Pr * Pr + Pi * Pi) / (Qr * Qr + Qi * Qi);
  return 0.5 * (rs + rp);
}
const NC = 65, metalCache = {};
/* table of the unpolarised reflectance of a metal: 81 wavelengths by 65 cosines of the angle of incidence (cached) */
BS.metalTable = function (id) {
  if (metalCache[id]) return metalCache[id];
  const t = new Float32Array(NW * NC);
  for (let i = 0; i < NW; i++) {
    const nk = BS.metalNK(id, WL0 + WLS * i);
    for (let j = 0; j < NC; j++) t[i * NC + j] = metalRUnpol(nk[0], nk[1], Math.max(j / (NC - 1), 1e-4));
  }
  return (metalCache[id] = t);
};
function metalLookup(tab, lam, ci) {
  let f = (lam - WL0) / WLS; if (f < 0) f = 0; else if (f > NW - 1.001) f = NW - 1.001;
  const i = f | 0, u = f - i, g = ci * (NC - 1), j = Math.min(NC - 2, g | 0), v = g - j;
  const a = tab[i * NC + j] * (1 - v) + tab[i * NC + j + 1] * v, b = tab[(i + 1) * NC + j] * (1 - v) + tab[(i + 1) * NC + j + 1] * v;
  return a * (1 - u) + b * u;
}
/* reflectance function R(lambda, cos incidence) of a coating, scaled to the catalogue reflectivity */
BS.makeReflectance = function (coat, target) {
  if (!coat || coat.kind === 'neutral') return () => target;
  if (coat.kind === 'spectrum') {
    const sp = coat.spectrum;
    let k = 1; if (coat.scaleToLibrary) { const p = photopicMean(sp); k = p > 0 ? target / p : 1; }
    return lam => Math.min(0.9995, BS.sampleSpec(sp, lam) * k);
  }
  const tab = BS.metalTable(coat.metal || 'aluminium');
  let k = 1;
  if (coat.scaleToLibrary !== false) {
    let s = 0, w = 0; for (let i = 0; i < NW; i++) { s += tab[i * NC + NC - 1] * BS.ybar[i]; w += BS.ybar[i]; }
    k = s > 0 ? target / (s / w) : 1;
  }
  return (lam, ci) => Math.min(0.9995, metalLookup(tab, lam, ci) * k);
};
function photopicMean(sp) { let s = 0, w = 0; for (let i = 0; i < NW; i++) { s += sp[i] * BS.ybar[i]; w += BS.ybar[i]; } return s / w; }
BS.coatingSpectrum = function (coat, target) {      /* normal-incidence curve for the editor */
  const f = BS.makeReflectance(coat, target), a = new Float64Array(NW);
  for (let i = 0; i < NW; i++) a[i] = f(WL0 + WLS * i, 1);
  return a;
};

/* ---------------- LED electrical model (flashlight-sim formulas) ---------------- */
/* forward voltage in V of an LED at a current in A */
BS.ledVf = function (led, I) {
  if (led.output_mode === 'simple') return led.forward_voltage_v || 0;
  return (led.vf_turn_on_v || 0) + (led.vf_scale || 0) * Math.log(I + 1);
};
/* luminous flux in lm of an LED at a current in A (efficacy droop included) */
BS.ledLumens = function (led, I) {
  if (led.output_mode === 'simple') { const m = led.max_current_amps || 1; return (led.max_lumens || 0) * (I / m); }
  const P = I * BS.ledVf(led, I);
  return P * (led.base_efficacy_lm_w || 0) * Math.exp(-(led.droop_factor || 0) * I);
};
/* ---------------- LED spectra ----------------
   The part library (flashlight-sim) has no spectra at all, only geometry and electrical data, so every emitter gets one from the data in this
   page, with a label that says where it came from:
     measured  a measurement from the colorchecker data set (Nichia 519A)
     blend     two measured high colour-quality LEDs (3000 K and 5000 K) mixed to reach the CCT, with a little blue or red outside that range
     typical   the CIE LED-B1..B5 phosphor LED series, mixed to the CCT in the name (Ra about 77 to 85, like most high-power LEDs)
     modelled  a generated phosphor-converted amber
     assumed   the name carries no CCT, so 5700 K is assumed (typical series spectrum)
   Edit spectrum replaces any of them with your own. */
function measuredLed(id) { const L = BS.D.spd.leds.find(l => l.id === id); return L ? BS.normalizeEmission(Float64Array.from(L.spd)) : null; }
function bisect(f, lo, hi, target, it) {         /* f increases with its argument; returns x with f(x) = target */
  for (let i = 0; i < (it || 24); i++) { const m = 0.5 * (lo + hi); if (f(m) < target) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}
BS.amberSpectrum = function (cct) {         /* phosphor-converted amber: one broad orange phosphor and about 2 % blue pump leakage */
  const blue = BS.normalizeEmission(BS.gaussianSpec(451, 22));
  const make = pk => { const a = BS.normalizeEmission(BS.skewGaussianSpec(pk, 95, 1.15)), s = new Float64Array(NW); for (let i = 0; i < NW; i++) s[i] = 0.98 * a[i] + 0.02 * blue[i]; return s; };
  const pk = bisect(p => -BS.cctDuv(make(p)).cct, 570, 640, -cct, 22);       /* a longer peak gives a lower CCT */
  return BS.normalizeEmission(make(pk));
};
/* high colour-quality spectrum for a colour temperature, mixed from two measured LEDs; null when the data are missing */
BS.highCriSpectrum = function (cct) {
  const nv = measuredLed('led:nv1010'), e3 = measuredLed('led:e3a'); if (!nv || !e3) return null;
  const c0 = BS.cctDuv(nv).cct, c1 = BS.cctDuv(e3).cct;
  if (cct >= c0 && cct <= c1) { const t = bisect(x => BS.cctDuv(BS.mixSpec(nv, e3, x)).cct, 0, 1, cct, 22); return BS.normalizeEmission(BS.mixSpec(nv, e3, t)); }
  if (cct > c1) { const blue = BS.normalizeEmission(BS.gaussianSpec(451, 22)), a = bisect(x => BS.cctDuv(BS.mixSpec(e3, blue, x)).cct, 0, 0.2, cct, 22); return BS.normalizeEmission(BS.mixSpec(e3, blue, a)); }
  const red = BS.normalizeEmission(BS.skewGaussianSpec(630, 70, 1.2)), a = bisect(x => -BS.cctDuv(BS.mixSpec(nv, red, x)).cct, 0, 0.35, -cct, 22);
  return BS.normalizeEmission(BS.mixSpec(nv, red, a));
};
BS.typicalLedSpectrum = function (cct) {       /* CIE LED-B1..B5 blended in mired */
  const ill = BS.D.spd.illuminants, B = [['LED-B1', 2733], ['LED-B2', 3000], ['LED-B3', 4103], ['LED-B4', 5109], ['LED-B5', 6598]];
  const get = id => BS.normalizeEmission(Float64Array.from(ill[id].v));
  if (cct <= B[0][1]) return { v: get('LED-B1'), label: ill['LED-B1'].name };
  if (cct >= B[4][1]) return { v: get('LED-B5'), label: ill['LED-B5'].name };
  for (let i = 0; i < B.length - 1; i++) if (cct <= B[i + 1][1]) {
    const m0 = 1e6 / B[i][1], m1 = 1e6 / B[i + 1][1], t = (1e6 / cct - m0) / (m1 - m0);
    return { v: BS.normalizeEmission(BS.mixSpec(get(B[i][0]), get(B[i + 1][0]), t)), label: 'blend of ' + ill[B[i][0]].name + ' and ' + ill[B[i + 1][0]].name };
  }
  return { v: get('LED-B4'), label: ill['LED-B4'].name };
};
const HICRI = /519A|719A|219F/i;
/* choose the default spectrum for a library LED name: {name, v, kind, note} where kind says where it came from */
BS.ledSpectrumFor = function (name) {
  name = name || '';
  const m = /(\d{4})\s*K/i.exec(name), has = !!m, cct = has ? +m[1] : 5700, assumed = has ? '' : ' (no CCT in the name, ' + cct + ' K assumed)';
  if (/519A/i.test(name)) {
    const mv = measuredLed('led:e3a');
    if (mv && Math.abs(BS.cctDuv(mv).cct - cct) < 700) return { name: 'Measured Nichia 519A', v: mv, kind: 'measured', note: 'A real measurement of a Nichia 519A (colorchecker data set).' };
  }
  if (cct < 2400) return { name: 'Phosphor amber model, ' + cct + ' K', v: BS.amberSpectrum(cct), kind: 'modelled', note: 'No amber measurement is available, so this is a generated phosphor-converted amber with 2 % blue leakage. Replace it with a measured one in Edit spectrum.' };
  if (HICRI.test(name) && cct >= 2400 && cct <= 7000) { const v = BS.highCriSpectrum(cct); if (v) return { name: 'High-CRI blend, ' + cct + ' K', v, kind: 'blend', note: 'Mixed from two measured high colour-quality LEDs (3000 K and 5000 K) to reach ' + cct + ' K. This LED family is sold in Ra 90+ bins; if yours is a standard bin, switch to a typical spectrum with Edit spectrum.' }; }
  const t = BS.typicalLedSpectrum(cct);
  return { name: 'Typical LED, ' + t.label + (assumed || ''), v: t.v, kind: has ? 'typical' : 'assumed', note: has ? 'Typical high-power white LED spectrum (CIE LED-B series) for ' + cct + ' K, Ra about 80.' : 'The part name has no colour temperature, so ' + cct + ' K was assumed. Edit spectrum to change it.' };
};
/* the default spectrum of an LED name, with a label that says whether it is measured, a blend, typical, modelled or assumed */
BS.defaultLedSpectrum = function (name) { const r = BS.ledSpectrumFor(name); return { name: r.name, v: r.v, kind: r.kind, note: r.note }; };

/* ---------------- emitter sampling ---------------- */
function pointInPoly(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function makeDieSampler(led) {
  const shape = led.shape || 'square';
  const L = +led.die_length_mm || 1, W = shape === 'round' ? L : (+led.die_width_mm || L);
  const arr = led.die_layout === 'array';
  const rows = arr ? Math.max(1, Math.round(+led.die_rows || 1)) : 1, cols = arr ? Math.max(1, Math.round(+led.die_columns || 1)) : 1;
  const gap = arr ? Math.max(0, +led.die_gap_mm || 0) : 0;
  const gout = arr ? BS.clamp(led.die_gap_output === undefined ? 0.5 : +led.die_gap_output, 0, 1) : 0;
  const cw = (L - (cols - 1) * gap) / cols, ch = (W - (rows - 1) * gap) / rows;
  let poly = led.die_outline;
  if (typeof poly === 'string') { try { poly = JSON.parse(poly); } catch (e) { poly = null; } }
  if (shape === 'polygon' && (!poly || poly.length < 3)) poly = null;
  let area = L * W;
  return function (rng, o) {
    for (let k = 0; k < 200; k++) {
      let x = (rng() - 0.5) * L, y = (rng() - 0.5) * W, w = 1;
      if (arr && (cols > 1 || rows > 1)) {
        const u = x + L / 2, v = y + W / 2, i = Math.min(cols - 1, Math.floor(u / (cw + gap))), j = Math.min(rows - 1, Math.floor(v / (ch + gap)));
        const inx = u - i * (cw + gap) <= cw, iny = v - j * (ch + gap) <= ch;
        if (!(inx && iny)) w = gout;
        if (shape === 'round' && inx && iny) {
          const cx = i * (cw + gap) + cw / 2 - L / 2, cy = j * (ch + gap) + ch / 2 - W / 2, rr = Math.min(cw, ch) / 2;
          if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > rr * rr) continue;
        } else if (shape === 'round') continue;
      } else if (shape === 'round') { if (x * x + y * y > L * L / 4) continue; }
      else if (shape === 'polygon' && poly) { if (!pointInPoly(poly, x, y)) continue; }
      if (w >= 1 || rng() < w) { o.x = x; o.y = y; return; }
    }
    o.x = 0; o.y = 0;
  };
}

/* ---------------- the flashlight ---------------- */
/* build the traceable flashlight (LED, dome, gasket, reflector, lens) from a configuration; returns {trace, propagate, geo, warnings, ler, spd} */
BS.buildFlashlight = function (cfg) {
  const led = cfg.led, rf = cfg.reflector, ln = cfg.lens || { kind: 'none' }, gk = cfg.gasket || null;
  const warnings = [];
  const num = (v, d) => (v === undefined || v === null || isNaN(+v)) ? d : +v;

  /* geometry: same construction as flashlight-sim */
  const Rmax = (num(rf.diameter_mm, 30) - 2 * num(rf.wall_thickness_mm, 1)) / 2;
  const H = num(rf.height_mm, 20), off = num(rf.focus_offset_mm, 0), base = num(rf.thickness_height_mm, 0.5);
  const eh = H - off, f = (-eh + Math.sqrt(eh * eh + Rmax * Rmax)) / 2;
  const zBottom = f - off, zMin = zBottom + base, zTop = zBottom + H;
  const diag = Math.hypot(num(led.footprint_x_mm, 3.5), num(led.footprint_y_mm, 3.5));
  const boreIn = num(rf.opening_diameter_mm, 0);
  const rHole = (boreIn <= 0 ? diag : (rf.use_opening === false ? Math.max(boreIn, diag) : boreIn)) / 2;
  if (boreIn > 0 && boreIn < diag - 1e-6) warnings.push('The bore (' + boreIn.toFixed(1) + ' mm) is narrower than the LED package diagonal (' + diag.toFixed(1) + ' mm); the catalogue value is used as given.');
  const zIntersect = rHole * rHole / (4 * f);
  const zHoleTop = Math.max(zIntersect, zMin);
  const rStart = Math.sqrt(4 * f * zHoleTop);
  const ledge = rStart > rHole + 1e-6;
  if (zHoleTop >= zTop - 1e-6) warnings.push('The bore reaches the mouth: the reflector is too shallow for this opening.');

  /* gasket */
  let gOn = false, rG = 0, rGo = 0, zGTop = zBottom, gRect = false, gHx = 0, gHy = 0, gRho = 0, gSpec = 0, gThick = 0;
  if (gk) {
    gThick = num(gk.thickness_mm, 0);
    const prot = Math.max(0, num(gk.total_height_mm, 0) - gThick);
    gOn = prot > 1e-6;
    zGTop = zBottom + prot;
    const inner = num(gk.inner_diameter_mm, 0);
    if (inner > 0 && gk.wall_shape !== 'square') { rG = inner / 2; } else { gRect = true; gHx = inner > 0 ? inner / 2 : num(led.footprint_x_mm, 3.5) / 2; gHy = inner > 0 ? inner / 2 : num(led.footprint_y_mm, 3.5) / 2; rG = Math.hypot(gHx, gHy); }
    rGo = Math.min(num(gk.outer_diameter_mm, 2 * rG + 1) / 2, rHole);
    gRho = BS.clamp(num(gk.reflectivity, 0), 0, 1); gSpec = BS.clamp(num(gk.specularity, 0), 0, 1);
    if (rGo <= rG) gOn = false;
  }
  const ezRaw = zBottom + (num(led.height_mm, 0.8) - (gk ? gThick : 0));
  const ez = Math.max(ezRaw, zBottom + 0.01);
  const domeR = Math.max(0, num(led.dome_size_mm, 0)) / 2, nMed = domeR > 0 ? Math.max(1, num(led.refractive_index, 1.41)) : 1;
  const ox = num(led.offset_x_mm, 0), oy = num(led.offset_y_mm, 0);
  const dieSample = makeDieSampler(led);
  if (domeR > 0) {
    const dl = num(led.die_length_mm, 1), dw = led.shape === 'round' ? dl : num(led.die_width_mm, dl);
    if (Math.hypot(dl / 2, dw / 2) + Math.hypot(ox, oy) >= domeR && led.shape !== 'round') warnings.push('The die corners lie outside the dome; photons from there are discarded.');
  }
  if (ezRaw < zBottom - 1e-6) warnings.push('LED height is smaller than the gasket thickness, so the emitting surface would sit below the reflector floor; it is placed on the floor instead.');
  if (gk && !gOn && num(gk.total_height_mm, 0) - gThick > 1e-6) warnings.push('The gasket does not fit inside the bore and is ignored.');

  /* reflector surfaces */
  const finish = rf.finish === 'orange_peel' ? 'orange_peel' : 'smooth';
  const target = finish === 'orange_peel' ? num(rf.reflectivity_op, 0.8) : num(rf.reflectivity_smooth, 0.85);
  const Rpar = BS.makeReflectance(rf.coating, target);
  const Rcyl = BS.makeReflectance(rf.coating, num(rf.reflectivity_cylinder, 0.8));
  const roughSlope = finish === 'smooth' ? (num(rf.surface_correlation_um, 25) > 0 ? Math.SQRT2 * num(rf.surface_roughness_nm, 0) * 1e-9 / (num(rf.surface_correlation_um, 25) * 1e-6) : 0) : 0;
  const opPitch = Math.max(0.05, num(rf.op_dimple_pitch_mm, 1)), opDepth = Math.min(num(rf.op_dimple_depth_um, 20) * 1e-3, 0.45 * opPitch);
  const opOn = finish === 'orange_peel' && opDepth > 0;
  const opRc = opOn ? ((opPitch / 2) * (opPitch / 2) + opDepth * opDepth) / (2 * opDepth) : 1;
  const twoF = 2 * f;

  /* lens */
  const lensOn = ln.kind !== 'none';
  const lThick = Math.max(0.05, num(ln.thickness_mm, 2)), nLfn = BS.indexFn(num(ln.n_d, 1.52), num(ln.abbe, 60));
  const kAR = BS.clamp(num(ln.ar, 0.12), 0, 1);
  const lensRadius = Rmax;
  const lensFinish = ln.finish || 'clear';
  const sigDiff = (lensFinish !== 'clear') ? Math.max(0, num(ln.diffusion_fwhm_deg, 10)) * BS.deg / 2.354820045 : 0;
  const Rf = num(ln.front_radius_mm, 0), kap = num(ln.conic, 0), curved = Math.abs(Rf) > 1e-6;
  const alphaTab = new Float64Array(NW), nTab = new Float64Array(NW);
  for (let i = 0; i < NW; i++) {
    const n = nLfn(WL0 + WLS * i); nTab[i] = n;
    const R = kAR * BS.fresnelDielectric(1, 1, n);
    let T = ln.spectrum ? ln.spectrum[i] : num(ln.net_T, 0.98);
    T = BS.clamp(T, 1e-4, 0.9999);
    let a;
    if (R < 1e-9) a = T; else a = (-(1 - R) * (1 - R) + Math.sqrt(Math.pow(1 - R, 4) + 4 * T * T * R * R)) / (2 * T * R * R);
    a = BS.clamp(a, 1e-4, 1);
    alphaTab[i] = -Math.log(a) / lThick;
  }
  const nAt = lam => { let x = (lam - WL0) / WLS; if (x < 0) x = 0; else if (x > NW - 1.001) x = NW - 1.001; const i = x | 0, u = x - i; return nTab[i] * (1 - u) + nTab[i + 1] * u; };
  const aAt = lam => { let x = (lam - WL0) / WLS; if (x < 0) x = 0; else if (x > NW - 1.001) x = NW - 1.001; const i = x | 0, u = x - i; return alphaTab[i] * (1 - u) + alphaTab[i + 1] * u; };
  if (lensOn && curved) {
    const sag = (Rf - Math.sqrt(Math.max(0, Rf * Rf - (1 + kap) * lensRadius * lensRadius))) / (1 + kap);
    if (!(Rf * Rf >= (1 + kap) * lensRadius * lensRadius) || lThick - sag < 0.05) warnings.push('The lens front surface is too strongly curved for its thickness and diameter.');
  }

  /* LED spectrum and angular emission */
  const spd = BS.normalizeEmission(led.spd || BS.D.spd.illuminants['LED-B4'].v);
  const mExp = Math.max(0.1, num(led.emission_exponent, 1));
  const tau = Math.max(0, num(led.color_tau, 0)), split = num(led.color_split_nm, 490);
  let sampB = null, sampY = null, sampAll = null, Bt = 0, Yt = 0, muTab = null, ler;
  const ybar = BS.ybar;
  if (tau > 0) {
    const B = new Float64Array(NW), Y = new Float64Array(NW);
    for (let i = 0; i < NW; i++) { const s = 1 / (1 + Math.exp(((WL0 + WLS * i) - split) / 7)); B[i] = spd[i] * s; Y[i] = spd[i] - B[i]; }
    Bt = BS.integrate(B); Yt = BS.integrate(Y);
    sampB = BS.makeWavelengthSampler(B); sampY = BS.makeWavelengthSampler(Y);
    const N = 1024; muTab = new Float64Array(N + 1); let acc = 0;
    muTab[0] = 0;
    for (let i = 0; i < N; i++) { const mu = (i + 0.5) / N, g = Math.exp(-tau * (1 / Math.max(mu, 0.04) - 1)); acc += Math.pow(mu, mExp) * (g * Bt + Yt); muTab[i + 1] = acc; }
    for (let i = 0; i <= N; i++) muTab[i] /= acc;
    let eB = 0, yB = 0, eY = 0, yY = 0; for (let i = 0; i < NW; i++) { eB += B[i]; yB += B[i] * ybar[i]; eY += Y[i]; yY += Y[i] * ybar[i]; }
    let num_ = 0, den_ = 0;
    for (let i = 0; i < N; i++) { const mu = (i + 0.5) / N, g = Math.exp(-tau * (1 / Math.max(mu, 0.04) - 1)), w = Math.pow(mu, mExp); num_ += w * (g * yB + yY); den_ += w * (g * eB + eY); }
    ler = BS.KM * num_ / den_;
  } else {
    sampAll = BS.makeWavelengthSampler(spd);
    ler = BS.luminousEfficacyOfRadiation(spd);
  }

  const fl = { cfg, warnings, ler, spd, geo: { f, Rmax, H, zBottom, zMin, zTop, zHoleTop, rHole, rStart, ledge, ez, domeR, nMed, zGTop, rG, rGo, gOn, finish, lensOn, lThick, diag, fOverD: f / (2 * Rmax) } };

  /* orange peel: hex lattice of spherical dimples laid out on the unfolded paraboloid */
  const rowH = opPitch * 0.8660254;
  function opTilt(r, phi, out) {
    const root = Math.sqrt(1 + (r / twoF) * (r / twoF));
    const s = (r / 2) * root + f * Math.asinh(r / twoF), drds = 1 / root;
    const k0 = Math.round(s / rowH);
    let best = 1e30, ba = 0, bs = 0;
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const sk = k * rowH, rk = Math.max(r + (sk - s) * drds, opPitch * 0.5);
      const n = Math.max(6, Math.round(2 * Math.PI * rk / opPitch)), dphi = 2 * Math.PI / n, shift = (k & 1) ? 0.5 : 0;
      const jf = phi / dphi - shift, j = Math.round(jf);
      for (let q = -1; q <= 1; q++) {
        let da = (jf - (j + q)) * dphi * rk; const ds = s - sk, d2 = da * da + ds * ds;
        if (d2 < best) { best = d2; ba = da; bs = ds; }
      }
    }
    out.a = -ba / opRc; out.s = -bs / opRc;
  }
  const tilt = { a: 0, s: 0 };
  const gauss = function (rng) { return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng()); };

  /* propagate from a point inside the cavity until the photon leaves through the lens or is lost */
  fl.propagate = function (px, py, pz, dx, dy, dz, lam, rng, out, path) {
    for (let bounce = 0; bounce < 60; bounce++) {
      let tB = Infinity, kind = 0;
      if (dz > 1e-12) { const t = (zTop - pz) / dz; if (t > 1e-9) { tB = t; kind = 1; } }
      /* paraboloid x^2 + y^2 = 4 f z */
      {
        const a = dx * dx + dy * dy, bq = 2 * (px * dx + py * dy) - 4 * f * dz, cq = px * px + py * py - 4 * f * pz;
        const disc = bq * bq - 4 * a * cq;
        if (disc >= 0) {
          const sq = Math.sqrt(disc), q = -0.5 * (bq + (bq >= 0 ? sq : -sq));
          for (let r = 0; r < 2; r++) {
            const t = r === 0 ? (a > 0 ? q / a : Infinity) : (q !== 0 ? cq / q : Infinity);
            if (t > 1e-9 && t < tB) { const z = pz + t * dz; if (z >= zHoleTop - 1e-9 && z <= zTop + 1e-9) { tB = t; kind = 2; } }
          }
        }
      }
      if (ledge && dz < -1e-12 && pz > zHoleTop + 1e-9) {
        const t = (zHoleTop - pz) / dz;
        if (t > 1e-9 && t < tB) { const hx = px + t * dx, hy = py + t * dy, rr = hx * hx + hy * hy; if (rr >= rHole * rHole - 1e-9 && rr <= rStart * rStart + 1e-9) { tB = t; kind = 3; } }
      }
      {
        const a = dx * dx + dy * dy;
        if (a > 1e-14) {
          const b = 2 * (px * dx + py * dy), c = px * px + py * py - rHole * rHole;
          if (c <= 1e-9) { const disc = b * b - 4 * a * c; if (disc > 0) { const t = (-b + Math.sqrt(disc)) / (2 * a); if (t > 1e-9 && t < tB) { const z = pz + t * dz; if (z <= zHoleTop + 1e-9 && z >= zBottom - 1e-9) { tB = t; kind = 4; } } } }
        }
      }
      if (dz < -1e-12 && pz > zBottom + 1e-9) { const t = (zBottom - pz) / dz; if (t > 1e-9 && t < tB) { tB = t; kind = 5; } }
      let gnx = 0, gny = 0, gnz = 0;
      if (gOn) {
        if (!gRect) {
          const a = dx * dx + dy * dy;
          if (a > 1e-14) {
            const b = 2 * (px * dx + py * dy), c = px * px + py * py - rG * rG;
            if (c <= 1e-9) { const disc = b * b - 4 * a * c; if (disc > 0) { const t = (-b + Math.sqrt(disc)) / (2 * a); if (t > 1e-9 && t < tB) { const z = pz + t * dz; if (z <= zGTop + 1e-9 && z >= zBottom - 1e-9) { tB = t; kind = 6; } } } }
          }
        } else {
          /* rectangular aperture, seen from inside */
          let tx = Infinity, ty = Infinity, sx = 0, sy = 0;
          if (dx > 1e-12) { tx = (gHx - px) / dx; sx = -1; } else if (dx < -1e-12) { tx = (-gHx - px) / dx; sx = 1; }
          if (dy > 1e-12) { ty = (gHy - py) / dy; sy = -1; } else if (dy < -1e-12) { ty = (-gHy - py) / dy; sy = 1; }
          if (Math.abs(px) <= gHx + 1e-9 && Math.abs(py) <= gHy + 1e-9) {
            const t = Math.min(tx, ty);
            if (t > 1e-9 && t < tB) { const z = pz + t * dz; if (z <= zGTop + 1e-9 && z >= zBottom - 1e-9) { tB = t; kind = 7; gnx = tx < ty ? sx : 0; gny = tx < ty ? 0 : sy; } }
          }
        }
        if (dz < -1e-12 && pz > zGTop + 1e-9) {
          const t = (zGTop - pz) / dz;
          if (t > 1e-9 && t < tB) {
            const hx = px + t * dx, hy = py + t * dy;
            const inside = gRect ? (Math.abs(hx) <= gHx && Math.abs(hy) <= gHy) : (hx * hx + hy * hy <= rG * rG);
            if (!inside && hx * hx + hy * hy <= rGo * rGo) { tB = t; kind = 8; }
          }
        }
      }
      if (kind === 0) return false;
      px += tB * dx; py += tB * dy; pz += tB * dz;
      if (path) path.push(px, py, pz);

      if (kind === 5) return false;
      if (kind === 1) {
        /* ---- lens ---- */
        if (px * px + py * py > lensRadius * lensRadius) return false;
        if (!lensOn) { out.x = px; out.y = py; out.z = 0; out.dx = dx; out.dy = dy; out.dz = dz; out.lam = lam; if (path) path.push(px, py, pz); return true; }
        const n = nAt(lam), al = aAt(lam), ci0 = dz;
        const ct0 = Math.sqrt(1 - (1 - ci0 * ci0) / (n * n));
        if (rng() < kAR * BS.fres(ci0, ct0, 1, n)) { dz = -dz; continue; }
        let gx = dx / n, gy = dy / n, gz = ct0, qx = px, qy = py, qz = 0, up = true;
        for (let it = 0; it < 10; it++) {
          if (up) {
            let t, nx, ny, nz;
            if (!curved) { t = (lThick - qz) / gz; nx = 0; ny = 0; nz = 1; }
            else {
              const wv = qz - lThick, A = gx * gx + gy * gy + (1 + kap) * gz * gz;
              const B = 2 * (qx * gx + qy * gy + (1 + kap) * wv * gz + Rf * gz), C = qx * qx + qy * qy + (1 + kap) * wv * wv + 2 * Rf * wv;
              const disc = B * B - 4 * A * C; t = Infinity;
              if (disc >= 0) {
                const sq = Math.sqrt(disc), qq = -0.5 * (B + (B >= 0 ? sq : -sq));
                for (let r = 0; r < 2; r++) {
                  const tt = r === 0 ? (Math.abs(A) > 1e-14 ? qq / A : Infinity) : (qq !== 0 ? C / qq : Infinity);
                  if (tt > 1e-9 && tt < t) { const w2 = wv + tt * gz; if (Rf > 0 ? w2 <= 1e-9 : w2 >= -1e-9) t = tt; }
                }
              }
              if (!isFinite(t)) return false;
              const hx = qx + t * gx, hy = qy + t * gy, hw = wv + t * gz;
              nx = hx; ny = hy; nz = (1 + kap) * hw + Rf; const sg = Rf > 0 ? 1 : -1, il = sg / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= il; ny *= il; nz *= il;
            }
            if (rng() > Math.exp(-al * t)) return false;
            qx += t * gx; qy += t * gy; qz += t * gz;
            if (qx * qx + qy * qy > lensRadius * lensRadius) return false;
            const ci = gx * nx + gy * ny + gz * nz;
            if (ci <= 1e-6) return false;
            const s2 = n * n * (1 - ci * ci);
            let R = 1, ct = 0;
            if (s2 < 1) { ct = Math.sqrt(1 - s2); R = kAR * BS.fres(ci, ct, n, 1); }
            if (rng() < R) { gx += 2 * ci * -nx; gy += 2 * ci * -ny; gz += 2 * ci * -nz; up = false; continue; }
            /* transmit into air */
            let ax = n * gx + (ct - n * ci) * nx, ay = n * gy + (ct - n * ci) * ny, az = n * gz + (ct - n * ci) * nz;
            if (sigDiff > 0) {
              let ok = false;
              for (let k = 0; k < 6 && !ok; k++) {
                const th = sigDiff * Math.sqrt(-2 * Math.log(1 - rng())), ph = 2 * Math.PI * rng(), st = Math.sin(th), ctt = Math.cos(th);
                let ux, uy, uz; if (Math.abs(az) < 0.9) { ux = ay; uy = -ax; uz = 0; } else { ux = 0; uy = az; uz = -ay; }
                const ul = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= ul; uy /= ul; uz /= ul;
                const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
                const cp = Math.cos(ph) * st, sp = Math.sin(ph) * st;
                const bx = ax * ctt + ux * cp + vx * sp, by = ay * ctt + uy * cp + vy * sp, bz = az * ctt + uz * cp + vz * sp;
                if (bz > 0.02) { ax = bx; ay = by; az = bz; ok = true; }
              }
              if (!ok) return false;
            }
            out.x = qx; out.y = qy; out.z = curved ? (qz - lThick) : 0; out.dx = ax; out.dy = ay; out.dz = az; out.lam = lam;
            if (path) path.push(qx, qy, zTop + qz);
            return true;
          } else {
            /* travelling down to the flat back surface */
            const t = -qz / gz;                      /* gz < 0 */
            if (!(t > 0)) return false;
            if (rng() > Math.exp(-al * t)) return false;
            qx += t * gx; qy += t * gy; qz = 0;
            const ci = -gz, s2 = n * n * (1 - ci * ci);
            let R = 1, ct = 0;
            if (s2 < 1) { ct = Math.sqrt(1 - s2); R = kAR * BS.fres(ci, ct, n, 1); }
            if (rng() < R) { gz = -gz; up = true; continue; }
            px = qx; py = qy; pz = zTop; dx = n * gx; dy = n * gy; dz = -ct;
            break;
          }
        }
        if (up) return false;
        continue;
      }
      /* ---- reflecting surfaces ---- */
      let nx, ny, nz, R, ci;
      if (kind === 2) {
        const il = 1 / Math.sqrt(px * px + py * py + twoF * twoF);
        nx = -px * il; ny = -py * il; nz = twoF * il;
        gnx = nx; gny = ny; gnz = nz;
        if (opOn) {
          const r = Math.sqrt(px * px + py * py);
          if (r > 1e-6) {
            opTilt(r, Math.atan2(py, px), tilt);
            const cp = px / r, sp = py / r, rt = Math.sqrt(1 + (r / twoF) * (r / twoF)), sx = cp / rt, sy = sp / rt, sz = r / twoF / rt;
            nx += tilt.a * -sp + tilt.s * sx; ny += tilt.a * cp + tilt.s * sy; nz += tilt.s * sz;
            const l2 = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l2; ny *= l2; nz *= l2;
          }
        } else if (roughSlope > 0) {
          const g1 = gauss(rng) * roughSlope, g2 = gauss(rng) * roughSlope;
          let ux, uy, uz; if (Math.abs(nz) < 0.9) { ux = ny; uy = -nx; uz = 0; } else { ux = 0; uy = nz; uz = -ny; }
          const ul = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= ul; uy /= ul; uz /= ul;
          const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
          nx += g1 * ux + g2 * vx; ny += g1 * uy + g2 * vy; nz += g1 * uz + g2 * vz;
          const l2 = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l2; ny *= l2; nz *= l2;
        }
        ci = -(dx * nx + dy * ny + dz * nz);
        if (ci <= 1e-6) return false;
        R = Rpar(lam, ci);
      } else if (kind === 3) { nx = 0; ny = 0; nz = 1; gnx = 0; gny = 0; gnz = 1; ci = -dz; R = Rpar(lam, ci); }
      else if (kind === 4) { const il = 1 / rHole; nx = -px * il; ny = -py * il; nz = 0; gnx = nx; gny = ny; gnz = 0; ci = -(dx * nx + dy * ny); if (ci <= 1e-6) return false; R = Rcyl(lam, ci); }
      else {
        /* gasket: wall or top, lossy and partly diffuse */
        if (kind === 6) { const il = 1 / Math.sqrt(px * px + py * py); nx = -px * il; ny = -py * il; nz = 0; }
        else if (kind === 7) { nx = gnx; ny = gny; nz = 0; }
        else { nx = 0; ny = 0; nz = 1; }
        ci = -(dx * nx + dy * ny + dz * nz);
        if (ci <= 1e-6) return false;
        if (rng() > gRho) return false;
        if (rng() < gSpec) { dx += 2 * ci * nx; dy += 2 * ci * ny; dz += 2 * ci * nz; }
        else {
          const u1 = rng(), u2 = rng(), r = Math.sqrt(u1), ph = 2 * Math.PI * u2;
          let ux, uy, uz; if (Math.abs(nz) < 0.9) { ux = ny; uy = -nx; uz = 0; } else { ux = 0; uy = nz; uz = -ny; }
          const ul = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= ul; uy /= ul; uz /= ul;
          const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, z = Math.sqrt(1 - u1);
          dx = ux * r * Math.cos(ph) + vx * r * Math.sin(ph) + nx * z; dy = uy * r * Math.cos(ph) + vy * r * Math.sin(ph) + ny * z; dz = uz * r * Math.cos(ph) + vz * r * Math.sin(ph) + nz * z;
        }
        continue;
      }
      if (rng() > R) return false;
      dx += 2 * ci * nx; dy += 2 * ci * ny; dz += 2 * ci * nz;
      if (kind === 2 && (dx * gnx + dy * gny + dz * gnz) <= 0) return false;
    }
    return false;
  };

  /* one photon from the die to the lens exit. Returns true and fills out when it leaves the head. */
  const pt = { x: 0, y: 0 };
  fl.trace = function (rng, out, path) {
    dieSample(rng, pt);
    let lam, mu;
    if (muTab) {
      const u = rng(); let a = 0, b = muTab.length - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (muTab[m] <= u) a = m; else b = m; }
      mu = (a + (u - muTab[a]) / (muTab[b] - muTab[a] + 1e-30)) / (muTab.length - 1);
      const g = Math.exp(-tau * (1 / Math.max(mu, 0.04) - 1));
      lam = rng() < g * Bt / (g * Bt + Yt) ? sampB(rng(), rng()) : sampY(rng(), rng());
    } else {
      mu = mExp === 1 ? Math.sqrt(rng()) : Math.pow(rng(), 1 / (mExp + 1));
      lam = sampAll(rng(), rng());
    }
    const st = Math.sqrt(Math.max(0, 1 - mu * mu)), ph = 2 * Math.PI * rng();
    let dx = st * Math.cos(ph), dy = st * Math.sin(ph), dz = mu;
    let px = pt.x + ox, py = pt.y + oy, pz = ez;
    if (path) path.push(px, py, pz);
    if (domeR > 0) {
      const rx = px - ox, ry = py - oy, oo = rx * rx + ry * ry;
      if (oo >= domeR * domeR) return false;
      const ob = rx * dx + ry * dy, disc = ob * ob - (oo - domeR * domeR);
      const t = -ob + Math.sqrt(disc);
      px += t * dx; py += t * dy; pz += t * dz;
      const nx = (px - ox) / domeR, ny = (py - oy) / domeR, nz = (pz - ez) / domeR;
      const ci = dx * nx + dy * ny + dz * nz, s2 = nMed * nMed * (1 - ci * ci);
      if (s2 >= 1) return false;
      const ct = Math.sqrt(1 - s2);
      if (rng() < BS.fres(ci, ct, nMed, 1)) return false;
      const k = ct - nMed * ci;
      dx = nMed * dx + k * nx; dy = nMed * dy + k * ny; dz = nMed * dz + k * nz;
      if (path) path.push(px, py, pz);
    }
    return fl.propagate(px, py, pz, dx, dy, dz, lam, rng, out, path);
  };
  return fl;
};

/* ---------------- catalogue -> configuration ---------------- */
/* configuration object {led, reflector, lens, gasket, drive} for named entries of the part library */
BS.cfgFromLibrary = function (hw, ledName, reflName, gasketName) {
  const e = hw.emitters[ledName], r = hw.reflectors[reflName], g = gasketName ? hw.gaskets[gasketName] : null;
  const sp = BS.defaultLedSpectrum(ledName);
  const led = Object.assign({}, e, { name: ledName, spd: sp.v, spdName: sp.name, spdKind: sp.kind, spdNote: sp.note, offset_x_mm: 0, offset_y_mm: 0, emission_exponent: 1, color_tau: 0, color_split_nm: 490 });
  const libDepth = r.op_dimple_depth_um;
  const reflector = {
    name: reflName, diameter_mm: r.diameter_mm, height_mm: r.height_mm, opening_diameter_mm: r.opening_diameter_mm, focus_offset_mm: r.focus_offset_mm,
    wall_thickness_mm: r.wall_thickness_mm, thickness_height_mm: r.thickness_height_mm, finish: r.surface_finish,
    reflectivity_smooth: r.reflectivity_smooth, reflectivity_op: r.reflectivity_op, reflectivity_cylinder: r.reflectivity_cylinder,
    surface_roughness_nm: r.surface_roughness_nm, surface_correlation_um: r.surface_correlation_um,
    op_dimple_pitch_mm: r.op_dimple_pitch_mm, op_dimple_depth_um: Math.abs(libDepth - 140) < 1 ? 20 : libDepth, op_dimple_depth_lib: libDepth,
    coating: { kind: 'metal', metal: 'aluminium', scaleToLibrary: true }, use_opening: true
  };
  const lens = {
    kind: 'window', thickness_mm: 2, n_d: r.lens_refractive_index, abbe: 60, ar: 0.12, net_T: r.transmissivity_lens,
    finish: r.lens_finish, diffusion_fwhm_deg: r.lens_diffusion_fwhm_deg, front_radius_mm: 0, conic: 0, spectrum: null
  };
  return { led, reflector, lens, gasket: g ? Object.assign({ name: gasketName }, g) : null, drive: { current_a: e.max_current_amps } };
};
})(BS);
