/* BeamShot engine, part 4: light tracing with deterministic camera connection.
 * Photons leave the flashlight (optics.js), travel through the scene and at every scattering event
 * (surface, or haze) are connected to a pinhole camera. The image stores spectral radiance in 41
 * bands of 10 nm per unit emitted radiant flux, so LED current, exposure, eye adaptation and camera
 * model are all applied afterwards without tracing again. */
(function (BS) {
'use strict';
const NB = 41, BW = 10, B0 = 380;
BS.NB = NB; BS.BW = BW; BS.B0 = B0;
/* centre wavelength in nm of band b of the 41-band spectral image */
BS.bandCenter = b => B0 + BW * b;

/* ---------------- camera ---------------- */
/* pinhole camera from {pos, yaw, pitch, roll, vfov, W, H} */
BS.makeCamera = function (o) {
  const cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0), cp = Math.cos(o.pitch || 0), sp = Math.sin(o.pitch || 0);
  const fwd = [sy * cp, sp, cy * cp];
  let right = [cy, 0, -sy], up = [-sp * sy, cp, -sp * cy];
  if (o.roll) {
    const c = Math.cos(o.roll), s = Math.sin(o.roll), r2 = right.map((v, i) => v * c + up[i] * s), u2 = up.map((v, i) => v * c - right[i] * s);
    right = r2; up = u2;
  }
  const tany = Math.tan(0.5 * (o.vfov || 50) * BS.deg), W = o.W, H = o.H, tanx = tany * W / H;
  return { pos: o.pos.slice(), fwd, right, up, tanx, tany, W, H, pw: 2 * tanx / W, ph: 2 * tany / H };
};
BS.camRay = function (cam, sx, sy, out) {          /* sx, sy in pixels (0..W, 0..H) */
  const x = ((sx / cam.W) * 2 - 1) * cam.tanx, y = (1 - (sy / cam.H) * 2) * cam.tany;
  let dx = cam.fwd[0] + x * cam.right[0] + y * cam.up[0], dy = cam.fwd[1] + x * cam.right[1] + y * cam.up[1], dz = cam.fwd[2] + x * cam.right[2] + y * cam.up[2];
  const il = 1 / Math.hypot(dx, dy, dz); out[0] = dx * il; out[1] = dy * il; out[2] = dz * il;
};
BS.lightFrame = function (L) {                      /* local x -> right, y -> up, z -> forward */
  const f = L.fwd, il = 1 / Math.hypot(f[0], f[1], f[2]), fw = [f[0] * il, f[1] * il, f[2] * il];
  let up = L.up || [0, 1, 0];
  let r = [up[1] * fw[2] - up[2] * fw[1], up[2] * fw[0] - up[0] * fw[2], up[0] * fw[1] - up[1] * fw[0]];
  let rl = Math.hypot(r[0], r[1], r[2]); if (rl < 1e-6) { r = [1, 0, 0]; rl = 1; }
  r = [r[0] / rl, r[1] / rl, r[2] / rl];
  const u = [fw[1] * r[2] - fw[2] * r[1], fw[2] * r[0] - fw[0] * r[2], fw[0] * r[1] - fw[1] * r[0]];
  return { O: L.O.slice(), r, u, f: fw };
};

/* ---------------- render context (shared by workers, tests and the main-thread fallback) ---------------- */
/* everything one tracer needs: flashlight, scene, camera, accumulation image, random numbers and counters */
BS.makeRenderContext = function (job) {
  const ctx = { job };
  const cfg = job.flashlight;
  /* typed arrays travel as plain arrays through JSON; restore them */
  const fix = o => { if (o && Array.isArray(o)) return Float64Array.from(o); return o; };
  cfg.led.spd = fix(cfg.led.spd);
  if (cfg.lens && cfg.lens.spectrum) cfg.lens.spectrum = fix(cfg.lens.spectrum);
  if (cfg.reflector.coating && cfg.reflector.coating.spectrum) cfg.reflector.coating.spectrum = fix(cfg.reflector.coating.spectrum);
  ctx.fl = BS.buildFlashlight(cfg);
  ctx.scene = BS.makeScene(job.scene.key, job.scene.slots || null);
  ctx.cam = BS.makeCamera(job.camera);
  ctx.frame = BS.lightFrame(job.light);
  ctx.haze = job.haze && job.haze.sigma > 0 ? job.haze : null;
  ctx.maxDepth = job.maxDepth || 4;
  ctx.W = ctx.cam.W; ctx.H = ctx.cam.H;
  ctx.accum = new Float32Array(ctx.W * ctx.H * NB);
  ctx.rng = BS.makeRng(job.seed || 1);
  ctx.stats = { emitted: 0, exited: 0, hits: 0, connected: 0 };
  return ctx;
};

/* ---------------- the tracing loop ---------------- */
const INV_PI = 1 / Math.PI;
function rhoAt(rho, lam) {
  let f = (lam - 380) / 5; if (f < 0) f = 0; else if (f > 79.999) f = 79.999;
  const i = f | 0, u = f - i; return rho[i] * (1 - u) + rho[i + 1] * u;
}
/* trace nPhotons photons from the flashlight; every scattering event is connected to the camera and added to ctx.accum */
BS.runBatch = function (ctx, nPhotons) {
  const fl = ctx.fl, sc = ctx.scene, cam = ctx.cam, fr = ctx.frame, rng = ctx.rng, st = ctx.stats, acc = ctx.accum, W = ctx.W, H = ctx.H;
  const haze = ctx.haze, maxDepth = ctx.maxDepth, mats = sc.mats, rhoTab = sc.rho;
  const ex = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lam: 0 }, rec = { t: 0, nx: 0, ny: 0, nz: 0, mat: 0 };
  const cx = cam.pos[0], cy = cam.pos[1], cz = cam.pos[2];
  const camScale = 1;
  const rx = fr.r, uy = fr.u, fz = fr.f;
  function splat(sx, sy, lam, c) {
    const xf = sx - 0.5, yf = sy - 0.5, x0 = Math.floor(xf), y0 = Math.floor(yf), fx = xf - x0, fy = yf - y0;
    let fb = (lam - B0) / BW; if (fb < 0) fb = 0; else if (fb > NB - 1.0001) fb = NB - 1.0001;
    const b0 = fb | 0, ub = fb - b0;
    for (let j = 0; j < 2; j++) {
      const yy = y0 + j; if (yy < 0 || yy >= H) continue; const wy = j ? fy : 1 - fy;
      for (let i = 0; i < 2; i++) {
        const xx = x0 + i; if (xx < 0 || xx >= W) continue; const w = c * wy * (i ? fx : 1 - fx), o = (yy * W + xx) * NB + b0;
        acc[o] += w * (1 - ub); acc[o + 1] += w * ub;
      }
    }
  }
  /* returns true when the point is in view and the contribution was added */
  function connect(px, py, pz, nx, ny, nz, lam, kind, mat, wix, wiy, wiz, sigT, g) {
    const vx = cx - px, vy = cy - py, vz = cz - pz, d2 = vx * vx + vy * vy + vz * vz, d = Math.sqrt(d2), id = 1 / d;
    const wx = vx * id, wy = vy * id, wz = vz * id;
    let co = 1;
    if (kind === 0) { co = nx * wx + ny * wy + nz * wz; if (co <= 1e-5) return; }
    const depth = -(vx * cam.fwd[0] + vy * cam.fwd[1] + vz * cam.fwd[2]);
    if (depth <= 1e-3) return;
    const tx = -(vx * cam.right[0] + vy * cam.right[1] + vz * cam.right[2]) / depth, ty = -(vx * cam.up[0] + vy * cam.up[1] + vz * cam.up[2]) / depth;
    const ndx = tx / cam.tanx, ndy = ty / cam.tany;
    if (ndx < -1.0 - 2 / W || ndx > 1.0 + 2 / W || ndy < -1.0 - 2 / H || ndy > 1.0 + 2 / H) return;
    const eps = 2e-4 + 2e-7 * d;
    if (kind === 0) { if (sc.occluded(px + nx * eps, py + ny * eps, pz + nz * eps, wx, wy, wz, d - 2 * eps)) return; }
    else if (sc.occluded(px, py, pz, wx, wy, wz, d - eps)) return;
    let f;
    if (kind === 0) {
      const m = mats[mat], rho = rhoAt(rhoTab[mat], lam);
      f = rho * INV_PI;
      if (m.gloss > 0) {
        const hx = wx + wix, hy = wy + wiy, hz = wz + wiz, hl = Math.hypot(hx, hy, hz);
        if (hl > 1e-9) {
          const nh = (nx * hx + ny * hy + nz * hz) / hl, ci = nx * wix + ny * wiy + nz * wiz;
          if (nh > 0 && ci > 1e-4) {
            const a = m.rough * m.rough, a2 = a * a, dd = nh * nh * (a2 - 1) + 1, D = a2 / (Math.PI * dd * dd);
            const k = a / 2, G = (ci / (ci * (1 - k) + k)) * (co / (co * (1 - k) + k));
            const vh = Math.max(0, (hx * wx + hy * wy + hz * wz) / hl), F = m.gloss + (1 - m.gloss) * Math.pow(1 - vh, 5);
            f = f * (1 - F) + F * D * G / (4 * ci * co);
          }
        }
      }
      f *= co;
    } else {
      const mu = wix * wx + wiy * wy + wiz * wz, gg = g * g;      /* wi here is the propagation direction */
      f = (1 - gg) / (4 * Math.PI * Math.pow(1 + gg - 2 * g * mu, 1.5));
    }
    if (sigT > 0) f *= Math.exp(-sigT * d);
    const omega = cam.pw * cam.ph / Math.pow(1 + tx * tx + ty * ty, 1.5);
    const c = f / (d2 * omega);
    if (c > 0 && isFinite(c)) { splat((ndx * 0.5 + 0.5) * W, (0.5 - ndy * 0.5) * H, lam, c); st.connected++; }
  }
  for (let n = 0; n < nPhotons; n++) {
    st.emitted++;
    if (!fl.trace(rng, ex)) continue;
    st.exited++;
    let px = fr.O[0] + (ex.x * rx[0] + ex.y * uy[0] + ex.z * fz[0]) * 1e-3, py = fr.O[1] + (ex.x * rx[1] + ex.y * uy[1] + ex.z * fz[1]) * 1e-3, pz = fr.O[2] + (ex.x * rx[2] + ex.y * uy[2] + ex.z * fz[2]) * 1e-3;
    let dx = ex.dx * rx[0] + ex.dy * uy[0] + ex.dz * fz[0], dy = ex.dx * rx[1] + ex.dy * uy[1] + ex.dz * fz[1], dz = ex.dx * rx[2] + ex.dy * uy[2] + ex.dz * fz[2];
    const lam = ex.lam;
    const sigT = haze ? haze.sigma * Math.pow(550 / lam, haze.exp || 0) : 0, g = haze ? (haze.g || 0) : 0;
    for (let depth = 0; depth < maxDepth; depth++) {
      const found = sc.hit(px, py, pz, dx, dy, dz, 1e9, rec), th = found ? rec.t : Infinity;
      if (sigT > 0) {
        const ts = -Math.log(1 - rng()) / sigT;
        if (ts < th) {
          px += dx * ts; py += dy * ts; pz += dz * ts;
          connect(px, py, pz, 0, 0, 0, lam, 1, 0, dx, dy, dz, sigT, g);
          /* Henyey-Greenstein scattering */
          const u1 = rng(), u2 = rng();
          let mu; if (Math.abs(g) < 1e-3) mu = 1 - 2 * u1; else { const s = (1 - g * g) / (1 - g + 2 * g * u1); mu = (1 + g * g - s * s) / (2 * g); }
          const sn = Math.sqrt(Math.max(0, 1 - mu * mu)), ph = 2 * Math.PI * u2;
          let ux, uy2, uz; if (Math.abs(dz) < 0.9) { ux = dy; uy2 = -dx; uz = 0; } else { ux = 0; uy2 = dz; uz = -dy; }
          const ul = Math.hypot(ux, uy2, uz); ux /= ul; uy2 /= ul; uz /= ul;
          const vx = dy * uz - dz * uy2, vy = dz * ux - dx * uz, vz = dx * uy2 - dy * ux;
          const nd = [dx * mu + (ux * Math.cos(ph) + vx * Math.sin(ph)) * sn, dy * mu + (uy2 * Math.cos(ph) + vy * Math.sin(ph)) * sn, dz * mu + (uz * Math.cos(ph) + vz * Math.sin(ph)) * sn];
          dx = nd[0]; dy = nd[1]; dz = nd[2];
          if (haze.albedo !== undefined && rng() > haze.albedo) break;
          continue;
        }
      }
      if (!found) break;
      st.hits++;
      px += dx * th; py += dy * th; pz += dz * th;
      let nx = rec.nx, ny = rec.ny, nz = rec.nz;
      if (nx * dx + ny * dy + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz; }
      connect(px, py, pz, nx, ny, nz, lam, 0, rec.mat, -dx, -dy, -dz, sigT, 0);
      if (depth + 1 >= maxDepth) break;
      const m = mats[rec.mat];
      const rho = rhoAt(rhoTab[rec.mat], lam);
      let ndx, ndy, ndz;
      if (m.gloss > 0 && rng() < Math.min(0.9, m.gloss + 0.04)) {
        /* GGX specular bounce */
        const a = m.rough * m.rough, u1 = rng(), u2 = rng(), ct = Math.sqrt((1 - u1) / (1 + (a * a - 1) * u1)), s = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * Math.PI * u2;
        let ux, uy2, uz; if (Math.abs(nz) < 0.9) { ux = ny; uy2 = -nx; uz = 0; } else { ux = 0; uy2 = nz; uz = -ny; }
        const ul = Math.hypot(ux, uy2, uz); ux /= ul; uy2 /= ul; uz /= ul;
        const vx = ny * uz - nz * uy2, vy = nz * ux - nx * uz, vz = nx * uy2 - ny * ux;
        const hx = ux * s * Math.cos(ph) + vx * s * Math.sin(ph) + nx * ct, hy = uy2 * s * Math.cos(ph) + vy * s * Math.sin(ph) + ny * ct, hz = uz * s * Math.cos(ph) + vz * s * Math.sin(ph) + nz * ct;
        const dh = dx * hx + dy * hy + dz * hz;
        ndx = dx - 2 * dh * hx; ndy = dy - 2 * dh * hy; ndz = dz - 2 * dh * hz;
        if (ndx * nx + ndy * ny + ndz * nz <= 0) break;
      } else {
        if (rng() > rho) break;
        const u1 = rng(), u2 = rng(), r = Math.sqrt(u1), ph = 2 * Math.PI * u2, z = Math.sqrt(1 - u1);
        let ux, uy2, uz; if (Math.abs(nz) < 0.9) { ux = ny; uy2 = -nx; uz = 0; } else { ux = 0; uy2 = nz; uz = -ny; }
        const ul = Math.hypot(ux, uy2, uz); ux /= ul; uy2 /= ul; uz /= ul;
        const vx = ny * uz - nz * uy2, vy = nz * ux - nx * uz, vz = nx * uy2 - ny * ux;
        ndx = ux * r * Math.cos(ph) + vx * r * Math.sin(ph) + nx * z; ndy = uy2 * r * Math.cos(ph) + vy * r * Math.sin(ph) + ny * z; ndz = uz * r * Math.cos(ph) + vz * r * Math.sin(ph) + nz * z;
      }
      const eps = 1e-5 + 1e-7 * Math.abs(th);
      px += nx * eps; py += ny * eps; pz += nz * eps; dx = ndx; dy = ndy; dz = ndz;
    }
  }
};

/* ---------------- primary visibility (for ambient light and sky) ---------------- */
/* first hit of every camera ray: material, sky visibility and depth per pixel (used for ambient light and the sky) */
BS.primaryPass = function (scene, cam) {
  const W = cam.W, H = cam.H, mat = new Int16Array(W * H).fill(-1), vis = new Float32Array(W * H), depth = new Float32Array(W * H);
  const rec = { t: 0, nx: 0, ny: 0, nz: 0, mat: 0 }, d = [0, 0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    BS.camRay(cam, x + 0.5, y + 0.5, d);
    if (scene.hit(cam.pos[0], cam.pos[1], cam.pos[2], d[0], d[1], d[2], 1e9, rec)) {
      let ny = rec.ny; if (rec.nx * d[0] + rec.ny * d[1] + rec.nz * d[2] > 0) ny = -ny;
      mat[y * W + x] = rec.mat; vis[y * W + x] = 0.5 + 0.5 * ny; depth[y * W + x] = rec.t;
    } else { depth[y * W + x] = 1e9; }
  }
  return { mat, vis, depth };
};

/* ---------------- far-field of the flashlight (for the game preview and the numbers) ---------------- */
BS.FF_G = 160; BS.FF_BANDS = 8;
/* Incremental far-field accumulator: run(n) traces more photons, result() builds the maps and metrics from everything so far. */
BS.makeFarField = function (fl, seed) {
  const G = BS.FF_G, NBF = BS.FF_BANDS, cnt = new Float64Array(G * G * NBF), rng = BS.makeRng(seed || 7), out = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lam: 0 };
  const nth = 720, dth = 90 / nth, hist = new Float64Array(nth), spec = new Float64Array(BS.NW), cellHist = new Float64Array(80);   /* cellHist: 5 nm cells aligned with the 50 nm bands, used for in-band weights */
  const KEEP = 300000, keepTh = new Float32Array(KEEP), keepLam = new Float32Array(KEEP);
  let nk = 0, exited = 0, emitted = 0, sumR = 0, sumZ = 0, stride = 1;
  const self = {
    get emitted() { return emitted; },
    run(n) {
      for (let i = 0; i < n; i++) {
        emitted++;
        if (!fl.trace(rng, out)) continue;
        exited++;
        const ix = Math.min(G - 1, Math.max(0, Math.floor((out.dx * 0.5 + 0.5) * G))), iy = Math.min(G - 1, Math.max(0, Math.floor((out.dy * 0.5 + 0.5) * G)));
        const band = Math.min(NBF - 1, Math.max(0, Math.floor((out.lam - 380) / 50)));
        cnt[(iy * G + ix) * NBF + band]++;
        const th = Math.acos(Math.min(1, out.dz)) / BS.deg, bi = Math.min(nth - 1, Math.floor(th / dth));
        hist[bi]++; spec[Math.max(0, Math.min(80, Math.round((out.lam - 380) / 5)))]++; cellHist[Math.max(0, Math.min(79, Math.floor((out.lam - 380) / 5)))]++;
        /* reservoir-like thinning: keep every stride-th exit photon; when full, drop every other one and double the stride */
        if ((exited % stride) === 0) {
          if (nk >= KEEP) { let j = 0; for (let k = 0; k < nk; k += 2) { keepTh[j] = keepTh[k]; keepLam[j] = keepLam[k]; j++; } nk = j; stride *= 2; }
          if ((exited % stride) === 0) { keepTh[nk] = th; keepLam[nk] = out.lam; nk++; }
        }
        sumR += Math.hypot(out.x, out.y); sumZ += out.z;
      }
    },
    result() {
      const N = emitted, map = new Float32Array(G * G * NBF), cell = 2 / G;
      /* intensity per unit emitted flux: counts / (N * solid angle of the bin) */
      for (let iy = 0; iy < G; iy++) for (let ix = 0; ix < G; ix++) {
        const dxm = (ix + 0.5) * cell - 1, dym = (iy + 0.5) * cell - 1, r2 = dxm * dxm + dym * dym;
        const dz = r2 < 1 ? Math.sqrt(1 - r2) : 0, o = (iy * G + ix) * NBF;
        if (dz < 0.03 || N === 0) continue;
        const k = dz / (N * cell * cell);
        for (let b = 0; b < NBF; b++) map[o + b] = cnt[o + b] * k;
      }
      /* polar intensity I(theta) per unit emitted flux (1/sr) */
      const Ith = new Float64Array(nth);
      for (let i = 0; i < nth; i++) { const t0 = i * dth * BS.deg, t1 = (i + 1) * dth * BS.deg, om = 2 * Math.PI * (Math.cos(t0) - Math.cos(t1)); Ith[i] = N ? hist[i] / (N * om) : 0; }
      /* smoothed peak, beam widths */
      const sm = new Float64Array(nth), w = 4;
      for (let i = 0; i < nth; i++) { let s = 0, c = 0; for (let k = -w; k <= w; k++) { const j = i + k; if (j >= 0 && j < nth) { s += Ith[j]; c++; } } sm[i] = s / c; }
      let pk = 0, pki = 0; for (let i = 0; i < nth; i++) if (sm[i] > pk) { pk = sm[i]; pki = i; }
      const center = (Ith[0] + Ith[1] + Ith[2] + Ith[3] + Ith[4] + Ith[5]) / 6;
      const peak = Math.max(pk, center);
      const widthAt = frac => { for (let i = pki; i < nth; i++) if (sm[i] < frac * pk) return 2 * (i - 1 + (sm[i - 1] - frac * pk) / Math.max(1e-30, sm[i - 1] - sm[i])) * dth; return 2 * 90; };
      const fwhm = widthAt(0.5), w10 = widthAt(0.1), half = fwhm / 2;
      let inHot = 0, inCore = 0; for (let i = 0; i < nth; i++) { if ((i + 0.5) * dth <= half) inHot += hist[i]; if ((i + 0.5) * dth <= 2 * half) inCore += hist[i]; }
      /* beam spectra: hotspot vs spill */
      const sH = BS.newSpec(), sS = BS.newSpec(), sA = BS.newSpec();
      for (let i = 0; i < nk; i++) { const k = Math.max(0, Math.min(80, Math.round((keepLam[i] - 380) / 5))); sA[k]++; if (keepTh[i] <= half) sH[k]++; else if (keepTh[i] > 2 * half) sS[k]++; }
      return {
        G, NBF, map, N, exited, efficiency: N ? exited / N : 0, Ith, dth, peak, peakTheta: (pki + 0.5) * dth, center, fwhm, w10,
        hotFrac: N ? inHot / N : 0, coreFrac: N ? inCore / N : 0, spillFrac: N ? (exited - inCore) / N : 0, spdCell: Float64Array.from(cellHist), spdAll: sA, spdHot: sH, spdSpill: sS, meanExitRadius: exited ? sumR / exited : 0, meanExitZ: exited ? sumZ / exited : 0
      };
    }
  };
  return self;
};
/* far field of a flashlight from N photons in one go (makeFarField, run and result together) */
BS.farField = function (fl, N, seed) { const f = BS.makeFarField(fl, seed); f.run(N); return f.result(); };
/* turn per-unit-flux numbers into candela/lumens for a given LED luminous flux (lm) */
BS.beamMetrics = function (ff, lumens) {
  const cd = ff.peak * lumens;
  const dist = t => { let s = 0; const hist = ff.Ith; for (let i = 0; i < hist.length; i++) { if ((i + 0.5) * ff.dth <= t) s += hist[i] * 2 * Math.PI * (Math.cos(i * ff.dth * BS.deg) - Math.cos((i + 1) * ff.dth * BS.deg)); } return s; };
  return {
    lumensOut: lumens * ff.efficiency, efficiency: ff.efficiency, peakCd: cd, throwM: 2 * Math.sqrt(Math.max(0, cd)), fwhm: ff.fwhm, w10: ff.w10,
    hotLm: lumens * ff.hotFrac, spillLm: lumens * ff.spillFrac, hotFrac: ff.hotFrac, spillFrac: ff.spillFrac,
    lm10: lumens * dist(10), lm30: lumens * dist(30)
  };
};
})(BS);
