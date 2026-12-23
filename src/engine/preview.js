/* BeamShot engine, part 6: real-time preview.
 * The flashlight is treated as a point source with the far-field intensity map produced by tracing its
 * optics (farField in render.js). That is exact for surfaces several head-diameters away and a good
 * guide closer in; the progressive render (render.js) is exact in the near field as well.
 * Everything is shaded in 8 spectral bands of 50 nm that are weighted with the actual spectrum of the
 * light leaving the flashlight and the reflectance of each material, so colours stay honest. */
(function (BS) {
'use strict';
const NBF = 8, CH = BS.CH;
const KM = () => BS.KM;

/* interpolate 41 band-centre values to the 81 point grid */
function to81(a41) { const o = new Float64Array(81); for (let i = 0; i < 81; i++) o[i] = (i & 1) ? 0.5 * (a41[(i - 1) >> 1] + a41[Math.min(40, (i + 1) >> 1)]) : a41[i >> 1]; return o; }

/* CPU reference preview: a scene lit by the far field of a flashlight treated as a point source. The page does not use it; tests/test_preview.js does */
BS.makePreview = function (sceneKey, slotOverrides) {
  const sc = BS.makeScene(sceneKey, slotOverrides), pv = { scene: sc, key: sceneKey, light: null, amb: null, tab: null, ambTab: null };
  const nm = sc.rho.length;

  /* per-material, per-band weights for the light's spectrum: [m][k][channel] such that channels = sum_k E_k * T / pi.
     cells: 80 counts of the exit spectrum in 5 nm cells that line up with the 50 nm bands (ff.spdCell) */
  const mid = a => { const o = new Float64Array(80); for (let i = 0; i < 80; i++) o[i] = 0.5 * (a[i] + a[i + 1]); return o; };
  pv.setLight = function (ff, fluxW, cells, sens) {
    const s = new Float64Array(80); for (let i = 0; i < 80; i++) s[i] = Math.max(0, cells[i]) + 1e-12;
    const xb = mid(BS.xbar), yb = mid(BS.ybar), zb = mid(BS.zbar), vp = mid(BS.vprime);
    const sm = sens ? [mid(to81(sens[0])), mid(to81(sens[1])), mid(to81(sens[2]))] : null;
    const rhoM = sc.rho.map(mid);
    const T = new Float64Array(nm * NBF * CH), yEff = new Float64Array(NBF);
    for (let k = 0; k < NBF; k++) {
      const i0 = k * 10, i1 = i0 + 10; let w = 0; for (let i = i0; i < i1; i++) w += s[i];
      let ye = 0; for (let i = i0; i < i1; i++) ye += s[i] * yb[i]; yEff[k] = BS.KM * ye / w;
      for (let m = 0; m < nm; m++) {
        const rho = rhoM[m]; let X = 0, Y = 0, Z = 0, S = 0, R = 0, G = 0, B = 0;
        for (let i = i0; i < i1; i++) {
          const q = s[i] * rho[i];
          X += q * xb[i]; Y += q * yb[i]; Z += q * zb[i]; S += q * vp[i];
          if (sm) { R += q * sm[0][i]; G += q * sm[1][i]; B += q * sm[2][i]; }
        }
        const o = (m * NBF + k) * CH, kf = 1 / w;
        T[o] = BS.KM * X * kf; T[o + 1] = BS.KM * Y * kf; T[o + 2] = BS.KM * Z * kf; T[o + 3] = BS.KMP * S * kf; T[o + 4] = BS.KM * R * kf; T[o + 5] = BS.KM * G * kf; T[o + 6] = BS.KM * B * kf;
      }
    }
    pv.light = { map: ff.map, G: ff.G, flux: fluxW, T, yEff };
  };

  /* ambient light (moon, stars, street glow...): per-material channels for a surface with full sky visibility */
  pv.setAmbient = function (key, lux, sens) {
    const a = BS.AMBIENTS[key] || BS.AMBIENTS.none, L = lux === undefined || lux === null ? a.lux : lux;
    const tab = new Float64Array(nm * CH);
    if (L > 0 && a.ill) {
      const S = BS.ambientSpectrum(key); let yn = 0; for (let i = 0; i < 81; i++) yn += S[i] * BS.ybar[i]; yn *= BS.WLS;
      const e = L / (BS.KM * yn), s81 = [sens ? to81(sens[0]) : null, sens ? to81(sens[1]) : null, sens ? to81(sens[2]) : null];
      for (let m = 0; m < nm; m++) {
        const rho = sc.rho[m]; let X = 0, Y = 0, Z = 0, Sc = 0, R = 0, G = 0, B = 0;
        for (let i = 0; i < 81; i++) {
          const q = S[i] * rho[i] * e * BS.WLS / Math.PI;
          X += q * BS.xbar[i]; Y += q * BS.ybar[i]; Z += q * BS.zbar[i]; Sc += q * BS.vprime[i];
          if (s81[0]) { R += q * s81[0][i]; G += q * s81[1][i]; B += q * s81[2][i]; }
        }
        const o = m * CH; tab[o] = BS.KM * X; tab[o + 1] = BS.KM * Y; tab[o + 2] = BS.KM * Z; tab[o + 3] = BS.KMP * Sc; tab[o + 4] = BS.KM * R; tab[o + 5] = BS.KM * G; tab[o + 6] = BS.KM * B;
      }
    }
    pv.amb = tab; pv.ambKey = key;
  };

  /* far-field lookup: 8 band intensities (per unit emitted flux, per sr) for the direction (dx, dy) in the light's frame */
  const Ik = new Float64Array(NBF);
  function lookup(dx, dy) {
    const L = pv.light, G = L.G, map = L.map;
    const fx = (dx * 0.5 + 0.5) * G - 0.5, fy = (dy * 0.5 + 0.5) * G - 0.5;
    let x0 = Math.floor(fx), y0 = Math.floor(fy); const tx = fx - x0, ty = fy - y0;
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x0 > G - 2) x0 = G - 2; if (y0 > G - 2) y0 = G - 2;
    const a = (y0 * G + x0) * NBF, b = a + NBF, c = a + G * NBF, d = c + NBF;
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    for (let k = 0; k < NBF; k++) Ik[k] = map[a + k] * w00 + map[b + k] * w10 + map[c + k] * w01 + map[d + k] * w11;
  }

  /* render W x H pixels of cam (BS.makeCamera) lit by the flashlight frame (BS.lightFrame); writes CH channels per pixel into out */
  const rec = { t: 0, nx: 0, ny: 0, nz: 0, mat: 0 }, ray = [0, 0, 0];
  pv.render = function (cam, fr, out, opt) {
    opt = opt || {};
    const W = cam.W, H = cam.H, L = pv.light, amb = pv.amb, shadows = opt.shadows !== false, ox = cam.pos[0], oy = cam.pos[1], oz = cam.pos[2];
    const lx = fr.O[0], ly = fr.O[1], lz = fr.O[2], rx = fr.r, uy = fr.u, fz = fr.f, PI = Math.PI;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = (y * W + x) * CH;
      BS.camRay(cam, x + 0.5, y + 0.5, ray);
      let c0 = 0, c1 = 0, c2 = 0, c3 = 0, c4 = 0, c5 = 0, c6 = 0;
      if (sc.hit(ox, oy, oz, ray[0], ray[1], ray[2], 1e9, rec)) {
        let nx = rec.nx, ny = rec.ny, nz = rec.nz;
        if (nx * ray[0] + ny * ray[1] + nz * ray[2] > 0) { nx = -nx; ny = -ny; nz = -nz; }
        const m = rec.mat, px = ox + ray[0] * rec.t, py = oy + ray[1] * rec.t, pz = oz + ray[2] * rec.t;
        if (amb) {
          const vis = 0.5 + 0.5 * ny, o = m * CH;
          c0 += amb[o] * vis; c1 += amb[o + 1] * vis; c2 += amb[o + 2] * vis; c3 += amb[o + 3] * vis; c4 += amb[o + 4] * vis; c5 += amb[o + 5] * vis; c6 += amb[o + 6] * vis;
        }
        if (L) {
          const vx = px - lx, vy = py - ly, vz = pz - lz, d2 = vx * vx + vy * vy + vz * vz, d = Math.sqrt(d2), id = 1 / d;
          const ux = vx * id, uyy = vy * id, uz = vz * id;
          const dz = ux * fz[0] + uyy * fz[1] + uz * fz[2];
          const cosI = -(nx * ux + ny * uyy + nz * uz);
          if (dz > 0.03 && cosI > 1e-4) {
            const dx = ux * rx[0] + uyy * rx[1] + uz * rx[2], dy = ux * uy[0] + uyy * uy[1] + uz * uy[2];
            let lit = true;
            if (shadows) { const e = 2e-4 + 1e-6 * d; lit = !sc.occluded(px + nx * e, py + ny * e, pz + nz * e, -ux, -uyy, -uz, d - 2 * e); }
            if (lit) {
              lookup(dx, dy);
              const k = L.flux * cosI / (d2 * PI), T = L.T, base = m * NBF * CH;
              for (let b = 0; b < NBF; b++) {
                const e = Ik[b] * k; if (e === 0) continue; const o = base + b * CH;
                c0 += e * T[o]; c1 += e * T[o + 1]; c2 += e * T[o + 2]; c3 += e * T[o + 3]; c4 += e * T[o + 4]; c5 += e * T[o + 5]; c6 += e * T[o + 6];
              }
            }
          }
        }
      }
      out[q] = c0; out[q + 1] = c1; out[q + 2] = c2; out[q + 3] = c3; out[q + 4] = c4; out[q + 5] = c5; out[q + 6] = c6;
    }
    return out;
  };

  /* illuminance (lux) and distance where the beam axis meets the scene */
  pv.aimProbe = function (fr) {
    const r = { hit: false, dist: Infinity, lux: 0, mat: -1, name: '' };
    if (sc.hit(fr.O[0], fr.O[1], fr.O[2], fr.f[0], fr.f[1], fr.f[2], 1e9, rec)) {
      let nx = rec.nx, ny = rec.ny, nz = rec.nz; if (nx * fr.f[0] + ny * fr.f[1] + nz * fr.f[2] > 0) { nx = -nx; ny = -ny; nz = -nz; }
      const cosI = -(nx * fr.f[0] + ny * fr.f[1] + nz * fr.f[2]); r.hit = true; r.dist = rec.t; r.mat = rec.mat; r.name = sc.mats[rec.mat].name;
      if (pv.light) { lookup(0, 0); let s = 0; for (let b = 0; b < NBF; b++) s += Ik[b] * pv.light.yEff[b]; r.lux = pv.light.flux * s * Math.max(0, cosI) / (rec.t * rec.t); r.cosI = cosI; }
    }
    return r;
  };
  return pv;
};
})(BS);
