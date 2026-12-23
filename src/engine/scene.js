/* BeamShot engine, part 3: test scenes and ray queries.
 * Metres, y up. Primitives: plane, sphere, vertical cylinder, Y-rotated box, chart quad (a grid of
 * patches with their own spectra). Finite primitives sit in a BVH; planes are tested directly. */
(function (BS) {
'use strict';
const NW = BS.NW;

/* ---------------- material library ---------------- */
/* a constant reflectance spectrum (the same as newSpec) */
BS.flatSpec = function (rho) { return BS.newSpec(rho); };
/* list of all material spectra {group, name, rho}: neutral greys, ColorChecker, skin, leaves, paint, Munsell, clothes, food */
BS.materialLibrary = function () {
  const D = BS.D, L = [];
  const add = (group, name, r) => L.push({ group, name, rho: Float64Array.from(r) });
  [['Neutral 3% (black)', 0.03], ['Neutral 10%', 0.10], ['Neutral 18% (grey card)', 0.18], ['Neutral 35%', 0.35], ['Neutral 60%', 0.60], ['Neutral 90% (white)', 0.90]].forEach(a => add('Neutral', a[0], BS.newSpec(a[1])));
  const cc = D.spd.colorchecker; cc.names.forEach((n, i) => add('ColorChecker', n, cc.r[i]));
  const ch = D.charts;
  const pick = (grp, key, cnt, label) => { const c = ch[key]; if (!c) return; for (let i = 0; i < Math.min(cnt, c.names.length); i++) add(grp, (label || c.names[i]) + (label ? ' ' + (i + 1) : ''), c.r[i]); };
  pick('Skin', 'skin', 33); pick('Vegetation', 'leaves', 8, 'Leaf'); pick('Paint chips', 'dupont', 120, 'Paint'); pick('Munsell', 'munsell', 64, 'Munsell'); pick('Clothes', 'clothes', 41, 'Fabric'); pick('Food', 'food', 27, 'Food');
  return L;
};
let _lib = null;
/* the material library, built once and then reused */
BS.matLib = function () { return _lib || (_lib = BS.materialLibrary()); };
/* a material of the library by its name */
BS.matByName = function (name) { return BS.matLib().find(m => m.name === name); };
/* reflectance spectrum multiplied by k, capped at 1 */
BS.tint = function (r, k) { const a = new Float64Array(NW); for (let i = 0; i < NW; i++) a[i] = Math.min(1, r[i] * k); return a; };

/* ---------------- primitives ---------------- */
function bounds(p) {
  switch (p.t) {
    case 'sphere': return [p.c[0] - p.r, p.c[1] - p.r, p.c[2] - p.r, p.c[0] + p.r, p.c[1] + p.r, p.c[2] + p.r];
    case 'cyl': return [p.c[0] - p.r, p.c[1], p.c[2] - p.r, p.c[0] + p.r, p.c[1] + p.h, p.c[2] + p.r];
    case 'box': {
      const cs = Math.abs(Math.cos(p.ry || 0)), sn = Math.abs(Math.sin(p.ry || 0)), ex = cs * p.h[0] + sn * p.h[2], ez = sn * p.h[0] + cs * p.h[2];
      return [p.c[0] - ex, p.c[1] - p.h[1], p.c[2] - ez, p.c[0] + ex, p.c[1] + p.h[1], p.c[2] + ez];
    }
    case 'quad': {
      const xs = [], ys = [], zs = [];
      for (const a of [0, 1]) for (const b of [0, 1]) { xs.push(p.o[0] + a * p.u[0] + b * p.v[0]); ys.push(p.o[1] + a * p.u[1] + b * p.v[1]); zs.push(p.o[2] + a * p.u[2] + b * p.v[2]); }
      const e = 1e-4; return [Math.min.apply(null, xs) - e, Math.min.apply(null, ys) - e, Math.min.apply(null, zs) - e, Math.max.apply(null, xs) + e, Math.max.apply(null, ys) + e, Math.max.apply(null, zs) + e];
    }
  }
  return null;
}
function prep(p) {
  if (p.t === 'box') { p._c = Math.cos(p.ry || 0); p._s = Math.sin(p.ry || 0); }
  if (p.t === 'quad') {
    const u = p.u, v = p.v, nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], l = Math.hypot(nx, ny, nz);
    p._n = [nx / l, ny / l, nz / l]; p._uu = u[0] * u[0] + u[1] * u[1] + u[2] * u[2]; p._vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  }
}
/* returns t > eps or Infinity, and fills rec normal / material when it is the closest so far */
function hitPrim(p, ox, oy, oz, dx, dy, dz, tmax, rec) {
  switch (p.t) {
    case 'plane': {
      const dn = p.n[0] * dx + p.n[1] * dy + p.n[2] * dz; if (Math.abs(dn) < 1e-12) return Infinity;
      const t = (p.d - (p.n[0] * ox + p.n[1] * oy + p.n[2] * oz)) / dn; if (t < 1e-6 || t >= tmax) return Infinity;
      rec.nx = p.n[0]; rec.ny = p.n[1]; rec.nz = p.n[2]; rec.mat = p.mat; return t;
    }
    case 'sphere': {
      const mx = ox - p.c[0], my = oy - p.c[1], mz = oz - p.c[2], b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - p.r * p.r;
      const disc = b * b - c; if (disc < 0) return Infinity; const sq = Math.sqrt(disc);
      let t = -b - sq; if (t < 1e-6) t = -b + sq; if (t < 1e-6 || t >= tmax) return Infinity;
      const il = 1 / p.r; rec.nx = (mx + t * dx) * il; rec.ny = (my + t * dy) * il; rec.nz = (mz + t * dz) * il; rec.mat = p.mat; return t;
    }
    case 'cyl': {
      const mx = ox - p.c[0], mz = oz - p.c[2], a = dx * dx + dz * dz; let best = Infinity, nx = 0, ny = 0, nz = 0;
      if (a > 1e-14) {
        const b = mx * dx + mz * dz, c = mx * mx + mz * mz - p.r * p.r, disc = b * b - a * c;
        if (disc >= 0) {
          const sq = Math.sqrt(disc);
          for (const t of [(-b - sq) / a, (-b + sq) / a]) { if (t > 1e-6 && t < tmax && t < best) { const y = oy + t * dy - p.c[1]; if (y >= 0 && y <= p.h) { best = t; nx = (mx + t * dx) / p.r; ny = 0; nz = (mz + t * dz) / p.r; break; } } }
        }
      }
      if (Math.abs(dy) > 1e-12) {
        for (const yy of [0, p.h]) {
          const t = (p.c[1] + yy - oy) / dy;
          if (t > 1e-6 && t < tmax && t < best) { const hx = mx + t * dx, hz = mz + t * dz; if (hx * hx + hz * hz <= p.r * p.r) { best = t; nx = 0; ny = yy === 0 ? -1 : 1; nz = 0; } }
        }
      }
      if (best === Infinity) return Infinity; rec.nx = nx; rec.ny = ny; rec.nz = nz; rec.mat = p.mat; return best;
    }
    case 'box': {
      const px = ox - p.c[0], py = oy - p.c[1], pz = oz - p.c[2], c = p._c, s = p._s;
      const lx = c * px - s * pz, lz = s * px + c * pz, ldx = c * dx - s * dz, ldz = s * dx + c * dz;
      let t0 = 1e-6, t1 = tmax, ax = -1, sgn = 0;
      const o = [lx, py, lz], d = [ldx, dy, ldz];
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) < 1e-14) { if (Math.abs(o[k]) > p.h[k]) return Infinity; continue; }
        let a = (-p.h[k] - o[k]) / d[k], b = (p.h[k] - o[k]) / d[k], sg = -1;
        if (a > b) { const tt = a; a = b; b = tt; sg = 1; }
        if (a > t0) { t0 = a; ax = k; sgn = sg; }
        if (b < t1) t1 = b;
        if (t0 > t1) return Infinity;
      }
      if (ax < 0) return Infinity;                       /* starting inside: no entry */
      const ln = [0, 0, 0]; ln[ax] = sgn;
      rec.nx = c * ln[0] + s * ln[2]; rec.ny = ln[1]; rec.nz = -s * ln[0] + c * ln[2]; rec.mat = p.mat; return t0;
    }
    case 'quad': {
      const n = p._n, dn = n[0] * dx + n[1] * dy + n[2] * dz; if (Math.abs(dn) < 1e-12) return Infinity;
      const t = ((p.o[0] - ox) * n[0] + (p.o[1] - oy) * n[1] + (p.o[2] - oz) * n[2]) / dn; if (t < 1e-6 || t >= tmax) return Infinity;
      const hx = ox + t * dx - p.o[0], hy = oy + t * dy - p.o[1], hz = oz + t * dz - p.o[2];
      const s = (hx * p.u[0] + hy * p.u[1] + hz * p.u[2]) / p._uu, tt = (hx * p.v[0] + hy * p.v[1] + hz * p.v[2]) / p._vv;
      if (s < 0 || s > 1 || tt < 0 || tt > 1) return Infinity;
      let m = p.frame;
      if (p.mats) {
        const cx = Math.min(p.cols - 1, Math.floor(s * p.cols)), cy = Math.min(p.rows - 1, Math.floor(tt * p.rows));
        const fx = s * p.cols - cx, fy = tt * p.rows - cy, g = p.gap || 0;
        m = (fx < g || fx > 1 - g || fy < g || fy > 1 - g) ? p.frame : p.mats[cy * p.cols + cx];
      } else m = p.mat;
      rec.nx = n[0]; rec.ny = n[1]; rec.nz = n[2]; rec.mat = m; return t;
    }
  }
  return Infinity;
}

/* ---------------- BVH ---------------- */
function buildBVH(prims) {
  const items = prims.map((p, i) => ({ i, b: bounds(p) }));
  const nodes = [];       /* {b, l, r, first, count} */
  const order = [];
  function build(list) {
    const b = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30];
    for (const it of list) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], it.b[k]); b[k + 3] = Math.max(b[k + 3], it.b[k + 3]); }
    const idx = nodes.length; nodes.push({ b, l: -1, r: -1, first: 0, count: 0 });
    if (list.length <= 2) { nodes[idx].first = order.length; nodes[idx].count = list.length; for (const it of list) order.push(it.i); return idx; }
    let ax = 0, ext = b[3] - b[0]; for (let k = 1; k < 3; k++) if (b[k + 3] - b[k] > ext) { ext = b[k + 3] - b[k]; ax = k; }
    list.sort((p, q) => (p.b[ax] + p.b[ax + 3]) - (q.b[ax] + q.b[ax + 3]));
    const m = list.length >> 1;
    nodes[idx].l = build(list.slice(0, m)); nodes[idx].r = build(list.slice(m));
    return idx;
  }
  if (items.length) build(items);
  const n = nodes.length, bb = new Float64Array(n * 6), L = new Int32Array(n), R = new Int32Array(n), F = new Int32Array(n), C = new Int32Array(n);
  nodes.forEach((nd, i) => { for (let k = 0; k < 6; k++) bb[i * 6 + k] = nd.b[k]; L[i] = nd.l; R[i] = nd.r; F[i] = nd.first; C[i] = nd.count; });
  return { bb, L, R, F, C, order: Int32Array.from(order), n };
}

/* build a scene (BVH, planes, material tables) from a scene definition; returns an object with hit, occluded, mats and rho */
BS.buildScene = function (def) {
  const sc = { name: def.name, mats: def.mats, prims: def.prims, slots: def.slots || [], start: def.start, ambient: def.ambient || null, haze: def.haze || null, info: def.info || '', sky: def.sky || null };
  const planes = [], finite = [];
  for (const p of def.prims) { prep(p); if (p.t === 'plane') planes.push(p); else finite.push(p); }
  const bvh = buildBVH(finite), stack = new Int32Array(128);
  sc.rho = def.mats.map(m => m.rho);
  /* closest hit. rec: t, nx, ny, nz, mat */
  sc.hit = function (ox, oy, oz, dx, dy, dz, tmax, rec) {
    let best = tmax, found = false;
    const tmp = { nx: 0, ny: 0, nz: 0, mat: 0 };
    for (let i = 0; i < planes.length; i++) { const t = hitPrim(planes[i], ox, oy, oz, dx, dy, dz, best, tmp); if (t < best) { best = t; rec.nx = tmp.nx; rec.ny = tmp.ny; rec.nz = tmp.nz; rec.mat = tmp.mat; found = true; } }
    if (bvh.n) {
      const ix = 1 / (Math.abs(dx) < 1e-300 ? 1e-300 : dx), iy = 1 / (Math.abs(dy) < 1e-300 ? 1e-300 : dy), iz = 1 / (Math.abs(dz) < 1e-300 ? 1e-300 : dz);
      let sp = 0; stack[sp++] = 0;
      while (sp > 0) {
        const ni = stack[--sp], o = ni * 6;
        let t0 = 0, t1 = best;
        let a = (bvh.bb[o] - ox) * ix, b = (bvh.bb[o + 3] - ox) * ix; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b;
        a = (bvh.bb[o + 1] - oy) * iy; b = (bvh.bb[o + 4] - oy) * iy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b;
        a = (bvh.bb[o + 2] - oz) * iz; b = (bvh.bb[o + 5] - oz) * iz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b;
        if (t0 > t1) continue;
        if (bvh.C[ni] > 0) {
          for (let k = 0; k < bvh.C[ni]; k++) { const t = hitPrim(finite[bvh.order[bvh.F[ni] + k]], ox, oy, oz, dx, dy, dz, best, tmp); if (t < best) { best = t; rec.nx = tmp.nx; rec.ny = tmp.ny; rec.nz = tmp.nz; rec.mat = tmp.mat; found = true; } }
        } else { stack[sp++] = bvh.L[ni]; stack[sp++] = bvh.R[ni]; }
      }
    }
    if (found) rec.t = best;
    return found;
  };
  sc.occluded = function (ox, oy, oz, dx, dy, dz, tmax) {
    const tmp = { nx: 0, ny: 0, nz: 0, mat: 0 };
    for (let i = 0; i < planes.length; i++) if (hitPrim(planes[i], ox, oy, oz, dx, dy, dz, tmax, tmp) < tmax) return true;
    if (!bvh.n) return false;
    const ix = 1 / (Math.abs(dx) < 1e-300 ? 1e-300 : dx), iy = 1 / (Math.abs(dy) < 1e-300 ? 1e-300 : dy), iz = 1 / (Math.abs(dz) < 1e-300 ? 1e-300 : dz);
    let sp = 0; stack[sp++] = 0;
    while (sp > 0) {
      const ni = stack[--sp], o = ni * 6;
      let t0 = 0, t1 = tmax;
      let a = (bvh.bb[o] - ox) * ix, b = (bvh.bb[o + 3] - ox) * ix; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b;
      a = (bvh.bb[o + 1] - oy) * iy; b = (bvh.bb[o + 4] - oy) * iy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b;
      a = (bvh.bb[o + 2] - oz) * iz; b = (bvh.bb[o + 5] - oz) * iz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b;
      if (t0 > t1) continue;
      if (bvh.C[ni] > 0) { for (let k = 0; k < bvh.C[ni]; k++) if (hitPrim(finite[bvh.order[bvh.F[ni] + k]], ox, oy, oz, dx, dy, dz, tmax, tmp) < tmax) return true; }
      else { stack[sp++] = bvh.L[ni]; stack[sp++] = bvh.R[ni]; }
    }
    return false;
  };
  return sc;
};

/* ---------------- preset scenes ---------------- */
function Builder() {
  const mats = [], prims = [], slots = [];
  const b = {
    mats, prims, slots,
    mat(name, rho, o) { mats.push(Object.assign({ name, rho: Float64Array.from(rho), gloss: 0, rough: 0.3 }, o || {})); return mats.length - 1; },
    slot(key, label, idx) { slots.push({ key, label, mat: idx }); return idx; },
    plane(n, d, mat) { prims.push({ t: 'plane', n, d, mat }); },
    sphere(c, r, mat) { prims.push({ t: 'sphere', c, r, mat }); },
    cyl(c, r, h, mat) { prims.push({ t: 'cyl', c, r, h, mat }); },
    box(c, h, mat, ry) { prims.push({ t: 'box', c, h, mat, ry: ry || 0 }); },
    quad(o, u, v, o2) { prims.push(Object.assign({ t: 'quad', o, u, v }, o2)); }
  };
  return b;
}
const CCN = 24;
function colorChecker(b, cx, cy, z, w, frame) {          /* 6 x 4 ColorChecker facing -z (towards the viewer) */
  const cc = BS.D.spd.colorchecker, ids = [];
  for (let i = 0; i < CCN; i++) ids.push(b.mat('CC ' + cc.names[i], cc.r[i]));
  const h = w * 4 / 6;
  /* patch row 0 on top: v runs upward, so reverse the rows */
  const order = []; for (let r = 3; r >= 0; r--) for (let c = 0; c < 6; c++) order.push(ids[r * 6 + c]);
  b.quad([cx - w / 2, cy - h / 2, z], [w, 0, 0], [0, h, 0], { cols: 6, rows: 4, mats: order, gap: 0.06, frame });
}
function treeAt(b, rng, x, z, hgt, trunk, leaf) {
  const r = 0.12 + rng() * 0.12 * hgt / 8;
  b.cyl([x, 0, z], r, hgt * 0.55, trunk);
  for (let k = 0; k < 4; k++) b.sphere([x + (rng() - 0.5) * hgt * 0.35, hgt * (0.62 + rng() * 0.35), z + (rng() - 0.5) * hgt * 0.35], hgt * (0.2 + rng() * 0.12), leaf);
}
const AMB = {
  none: { name: 'None (dark)', lux: 0 },
  star: { name: 'Starlight, 0.002 lx', lux: 0.002, ill: 'D75' },
  moon: { name: 'Full moon, 0.2 lx', lux: 0.2, ill: 'D50' },
  twi: { name: 'Deep twilight, 3 lx', lux: 3, ill: 'D75' },
  hps: { name: 'Sodium street lamp glow, 2 lx', lux: 2, ill: 'm:HPS' },
  dim: { name: 'Dim room, 15 lx', lux: 15, ill: 'A' }
};
BS.AMBIENTS = AMB;
/* unit-power spectrum of an ambient light preset (starlight, moon, twilight, sodium glow, dim room); all zero for none */
BS.ambientSpectrum = function (key) {
  const a = AMB[key] || AMB.none; if (!a.ill) return BS.newSpec(0);
  return BS.normalizeEmission(Float64Array.from(BS.D.spd.illuminants[a.ill].v));
};

BS.SCENES = {
  wall: function () {
    const b = Builder(), cc = BS.D.spd.colorchecker, rng = BS.makeRng(3);
    const floor = b.slot('floor', 'Floor', b.mat('Floor (concrete)', BS.newSpec(0.22)));
    const wall = b.slot('wall', 'Wall', b.mat('Wall (white paint)', BS.newSpec(0.80)));
    const grey = b.mat('Grey card 18%', BS.newSpec(0.18)), dark = b.mat('Black felt', BS.newSpec(0.025)), frame = dark;
    b.plane([0, 1, 0], 0, floor); b.plane([0, 0, -1], -12, wall);
    colorChecker(b, -0.9, 1.35, 11.97, 1.0, frame);
    b.quad([0.5, 0.95, 11.97], [0.5, 0, 0], [0, 0.8, 0], { mat: grey });
    const munsell = BS.D.charts.munsell, mm = [];
    for (let i = 0; i < 24; i++) mm.push(b.mat('Munsell ' + (i + 1), munsell.r[i * 2 % munsell.r.length]));
    b.quad([1.2, 1.0, 11.97], [1.0, 0, 0], [0, 0.667, 0], { cols: 6, rows: 4, mats: mm, gap: 0.06, frame });
    const post = b.slot('post', 'Posts', b.mat('Painted posts', BS.tint(BS.D.spd.colorchecker.r[11], 1)));
    b.cyl([-2.5, 0, 6], 0.12, 1.6, post); b.cyl([2.0, 0, 9], 0.12, 1.6, post);
    const crate = b.mat('Wooden crate', BS.D.spd.colorchecker.r[0].map(v => v * 1.4));
    b.box([1.4, 0.3, 4.5], [0.3, 0.3, 0.3], crate, 0.4); b.box([-1.2, 0.25, 3.0], [0.25, 0.25, 0.25], crate, -0.3);
    const skinSpec = BS.D.charts.skin.r[4], ball = b.mat('Skin-tone ball', skinSpec); b.sphere([0.3, 0.3, 7.0], 0.3, ball);
    return { name: 'Test wall', info: 'White wall 12 m away with a ColorChecker, grey card and Munsell board; posts and crates at 3-9 m.', mats: b.mats, prims: b.prims, slots: b.slots, start: { pos: [0, 1.6, 0], yaw: 0, pitch: 0 }, ambient: 'none' };
  },
  field: function () {
    const b = Builder(), rng = BS.makeRng(21), leaves = BS.D.charts.leaves, cc = BS.D.spd.colorchecker;
    const ground = b.slot('ground', 'Ground', b.mat('Grass', leaves.r[0].map(v => v * 0.55)));
    const trunk = b.mat('Bark', cc.r[0].map(v => v * 0.55));
    const leaf = b.slot('leaf', 'Foliage', b.mat('Foliage', leaves.r[1].map(v => v * 0.8)));
    const post = b.mat('Fence post', cc.r[0].map(v => v * 1.2));
    const board = b.mat('White target board', BS.newSpec(0.85)), dark = b.mat('Black', BS.newSpec(0.03));
    b.plane([0, 1, 0], 0, ground);
    for (const z of [10, 20, 40, 70]) { b.cyl([-3.5, 0, z], 0.09, 1.3, post); b.cyl([3.5, 0, z], 0.09, 1.3, post); }
    for (let i = 0; i < 26; i++) { const z = 55 + rng() * 120, x = (rng() - 0.5) * 140; treeAt(b, rng, x, z, 6 + rng() * 6, trunk, leaf); }
    for (let i = 0; i < 8; i++) { const z = 14 + rng() * 40, x = (i % 2 ? 1 : -1) * (7 + rng() * 14); treeAt(b, rng, x, z, 5 + rng() * 4, trunk, leaf); }
    b.quad([-1.5, 0.6, 110], [3, 0, 0], [0, 2.4, 0], { mat: board }); b.quad([-0.5, 1.3, 109.98], [1, 0, 0], [0, 1.0, 0], { mat: dark });
    return { name: 'Throw field', info: 'Open grass with fence posts at 10-70 m, trees from 14 m to 175 m and a white target board at 110 m.', mats: b.mats, prims: b.prims, slots: b.slots, start: { pos: [0, 1.6, 0], yaw: 0, pitch: 0 }, ambient: 'moon' };
  },
  room: function () {
    const b = Builder(), cc = BS.D.spd.colorchecker, rng = BS.makeRng(8);
    const floor = b.slot('floor', 'Floor', b.mat('Wood floor', cc.r[0].map(v => v * 1.5), { gloss: 0.12, rough: 0.2 }));
    const wall = b.slot('wall', 'Walls', b.mat('Walls (cream)', BS.D.charts.dupont.r[10]));
    const ceil = b.mat('Ceiling', BS.newSpec(0.85));
    b.plane([0, 1, 0], 0, floor); b.plane([0, -1, 0], -2.6, ceil); b.plane([0, 0, -1], -4.5, wall); b.plane([-1, 0, 0], -2.6, wall); b.plane([1, 0, 0], -2.6, wall); b.plane([0, 0, 1], -0.8, wall);
    const sofa = b.slot('sofa', 'Sofa', b.mat('Sofa fabric', BS.D.charts.clothes.r[6]));
    b.box([-1.3, 0.25, 3.6], [0.9, 0.25, 0.45], sofa); b.box([-1.3, 0.62, 4.05], [0.9, 0.2, 0.12], sofa);
    const wood = b.mat('Table wood', cc.r[11].map(v => v * 0.9)); b.box([1.1, 0.38, 3.2], [0.6, 0.02, 0.4], wood); b.cyl([0.65, 0, 2.95], 0.04, 0.38, wood); b.cyl([1.55, 0, 2.95], 0.04, 0.38, wood); b.cyl([0.65, 0, 3.45], 0.04, 0.38, wood); b.cyl([1.55, 0, 3.45], 0.04, 0.38, wood);
    const books = []; for (let i = 0; i < 6; i++) books.push(b.mat('Book ' + (i + 1), BS.D.charts.munsell.r[(i * 9 + 3) % 64]));
    for (let i = 0; i < 12; i++) b.box([1.42 + 0.19 * (i % 4), 0.5 + Math.floor(i / 4) * 0.5, 4.3], [0.09, 0.22, 0.14], books[i % 6]);
    b.box([2.15, 0.75, 4.35], [0.05, 0.75, 0.3], wood);
    const skin = b.mat('Skin', BS.D.charts.skin.r[2]), cloth = b.mat('Shirt', BS.D.charts.clothes.r[12]);
    b.sphere([0.2, 1.62, 3.9], 0.11, skin); b.cyl([0.2, 0.75, 3.9], 0.18, 0.78, cloth);
    colorChecker(b, -1.3, 1.5, 4.47, 0.6, b.mat('Frame', BS.newSpec(0.03)));
    return { name: 'Room corner', info: 'Furnished room 5 m deep: sofa, table, bookshelf, a person and a ColorChecker. Light bounces off the cream walls.', mats: b.mats, prims: b.prims, slots: b.slots, start: { pos: [0, 1.5, 0.2], yaw: 0, pitch: -0.05 }, ambient: 'dim' };
  },
  forest: function () {
    const b = Builder(), rng = BS.makeRng(55), leaves = BS.D.charts.leaves, cc = BS.D.spd.colorchecker;
    const ground = b.slot('ground', 'Forest floor', b.mat('Forest floor', cc.r[0].map(v => v * 0.8)));
    const trunk = b.mat('Bark', cc.r[0].map(v => v * 0.5));
    const leaf = b.slot('leaf', 'Foliage', b.mat('Foliage', leaves.r[2].map(v => v * 0.9)));
    const rock = b.mat('Granite boulder', BS.newSpec(0.28)), path = b.mat('Dirt path', cc.r[11].map(v => v * 0.8));
    b.plane([0, 1, 0], 0, ground);
    b.quad([-1.2, 0.005, 0], [2.4, 0, 0], [0, 0, 120], { mat: path });
    for (let i = 0; i < 90; i++) { const z = 4 + rng() * 110, side = rng() < 0.5 ? -1 : 1, x = side * (2.5 + rng() * 22); treeAt(b, rng, x, z, 7 + rng() * 8, trunk, leaf); }
    for (let i = 0; i < 6; i++) b.sphere([(rng() - 0.5) * 6, 0.25, 8 + rng() * 35], 0.3 + rng() * 0.3, rock);
    return { name: 'Forest path', info: 'Dirt path through woods: trunks and foliage from 4 m to 115 m, boulders on the track.', mats: b.mats, prims: b.prims, slots: b.slots, start: { pos: [0, 1.6, 0], yaw: 0, pitch: -0.02 }, ambient: 'star' };
  },
  close: function () {
    const b = Builder();
    const floor = b.slot('floor', 'Floor', b.mat('Floor', BS.newSpec(0.2)));
    const wall = b.slot('wall', 'Wall', b.mat('Wall (white paint)', BS.newSpec(0.80)));
    const dark = b.mat('Black felt', BS.newSpec(0.025)), grey = b.mat('Grey card 18%', BS.newSpec(0.18));
    b.plane([0, 1, 0], 0, floor); b.plane([0, 0, -1], -1.2, wall); b.plane([-1, 0, 0], -1.4, wall); b.plane([1, 0, 0], -1.4, wall);
    colorChecker(b, -0.3, 1.45, 1.19, 0.5, dark); b.quad([0.1, 1.2, 1.19], [0.25, 0, 0], [0, 0.4, 0], { mat: grey });
    const skin = b.mat('Skin', BS.D.charts.skin.r[8]); b.sphere([0.55, 1.05, 0.9], 0.1, skin);
    return { name: 'Close-up', info: 'Wall 1.2 m away with a ColorChecker: shows how near-field spill and hotspot size look and how far the eye is pushed.', mats: b.mats, prims: b.prims, slots: b.slots, start: { pos: [0, 1.45, 0], yaw: 0, pitch: 0 }, ambient: 'none' };
  }
};
BS.SCENE_NAMES = [['wall', 'Test wall'], ['field', 'Throw field'], ['room', 'Room corner'], ['forest', 'Forest path'], ['close', 'Close-up']];
/* build a preset scene by key, optionally replacing the reflectance of its named material slots */
BS.makeScene = function (key, slotOverrides) {
  const def = BS.SCENES[key]();
  if (slotOverrides) for (const s of def.slots) { const o = slotOverrides[s.key]; if (o) def.mats[s.mat].rho = Float64Array.from(o); }
  const sc = BS.buildScene(def); sc.key = key; sc.ambientKey = def.ambient; return sc;
};
})(BS);
