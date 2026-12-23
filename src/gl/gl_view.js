/* BeamShot real-time view, part 2: the WebGL2 renderer.
 * One frame = shadow map of the flashlight (only when the light or the scene changed) -> scene pass into a floating point HDR target
 * (X, Y, Z in cd/m2 plus scotopic luminance) -> optional haze march -> field statistics for the eye model (read back a frame late)
 * -> glare pyramid -> final pass that shows the HDR image through the eye model, a camera or a light meter.
 * Light comes from the tables of BS.makeBeamModel, the same ones the lux meter reads, so picture and instruments agree. */
(function () {
'use strict';
const G = window.BSGL = window.BSGL || {};
const BS = window.BS, DEG = Math.PI / 180, D65 = [0.95047, 1, 1.08883];
const NEAR = 0.1, FAR = 4000, PLANE_EXT = 2500, SH_NEAR = 0.03, SH_FAR = 500, STATS_W = 34, STATS_H = 18;

/* ---------- capability probe ---------- */
/* quick test for WebGL2 and floating point render targets: {ok, reason, f32, f16, maxTex, renderer, software} */
G.probe = function () {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 4;
    const gl = c.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false });
    if (!gl) return { ok: false, reason: 'This browser does not offer WebGL2, which the live view needs.' };
    const f32 = !!gl.getExtension('EXT_color_buffer_float'), f16 = f32 || !!gl.getExtension('EXT_color_buffer_half_float');
    let renderer = '';
    try { const d = gl.getExtension('WEBGL_debug_renderer_info'); if (d) renderer = String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)); } catch (e) { /* not offered */ }
    const out = { ok: f16, f32, f16, maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), renderer, software: /swiftshader|llvmpipe|software/i.test(renderer) };
    if (!f16) out.reason = 'This graphics driver cannot render in floating point, which the live view needs.';
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    return out;
  } catch (e) { return { ok: false, reason: 'WebGL2 could not start: ' + (e && e.message || e) }; }
};

/* ---------- small maths ---------- */
function perspective(fovY, aspect, n, f) {
  const t = 1 / Math.tan(fovY / 2), o = new Float32Array(16);
  o[0] = t / aspect; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o;
}
function viewMatrix(e, r, u, f) {          /* world -> x right, y up, -z ahead, for a camera at e looking along f */
  const o = new Float32Array(16);
  o[0] = r[0]; o[1] = u[0]; o[2] = -f[0]; o[4] = r[1]; o[5] = u[1]; o[6] = -f[1]; o[8] = r[2]; o[9] = u[2]; o[10] = -f[2];
  o[12] = -(r[0] * e[0] + r[1] * e[1] + r[2] * e[2]); o[13] = -(u[0] * e[0] + u[1] * e[1] + u[2] * e[2]); o[14] = f[0] * e[0] + f[1] * e[1] + f[2] * e[2]; o[15] = 1; return o;
}
function mul4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
  return o;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mat3cm = m => new Float32Array([m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]]);   /* row major -> column major */

/* ---------- meshes (unit sphere, unit cylinder y in [0,1] with caps, cube [-1,1]^3) ---------- */
function fixWinding(v, idx) {              /* make every triangle counter-clockwise seen from outside, using the vertex normals */
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 6, b = idx[t + 1] * 6, c = idx[t + 2] * 6;
    const n = cross([v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]], [v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]]);
    if (n[0] * (v[a + 3] + v[b + 3] + v[c + 3]) + n[1] * (v[a + 4] + v[b + 4] + v[c + 4]) + n[2] * (v[a + 5] + v[b + 5] + v[c + 5]) < 0) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; }
  }
}
function sphereMesh(nu, nv) {
  const v = [], idx = [];
  for (let j = 0; j <= nv; j++) { const th = Math.PI * j / nv, y = Math.cos(th), s = Math.sin(th); for (let i = 0; i <= nu; i++) { const ph = 2 * Math.PI * i / nu, x = s * Math.cos(ph), z = s * Math.sin(ph); v.push(x, y, z, x, y, z); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  fixWinding(v, idx); return { v: new Float32Array(v), idx: new Uint16Array(idx) };
}
function cylMesh(n) {
  const v = [], idx = [];
  for (let i = 0; i <= n; i++) { const a = 2 * Math.PI * i / n, c = Math.cos(a), s = Math.sin(a); v.push(c, 0, s, c, 0, s, c, 1, s, c, 0, s); }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  for (const top of [0, 1]) {
    const c0 = v.length / 6; v.push(0, top, 0, 0, top ? 1 : -1, 0);
    const r0 = v.length / 6; for (let i = 0; i <= n; i++) { const a = 2 * Math.PI * i / n; v.push(Math.cos(a), top, Math.sin(a), 0, top ? 1 : -1, 0); }
    for (let i = 0; i < n; i++) idx.push(c0, r0 + i, r0 + i + 1);
  }
  fixWinding(v, idx); return { v: new Float32Array(v), idx: new Uint16Array(idx) };
}
function boxMesh() {
  const v = [], idx = [], F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const n of F) {
    const t1 = Math.abs(n[1]) < 0.5 ? [0, 1, 0] : [1, 0, 0], u = norm(cross(n, t1)), w = cross(n, u), b = v.length / 6;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push(n[0] + s * u[0] + t * w[0], n[1] + s * u[1] + t * w[1], n[2] + s * u[2] + t * w[2], n[0], n[1], n[2]);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  fixWinding(v, idx); return { v: new Float32Array(v), idx: new Uint16Array(idx) };
}

/* look of a material by name: gentle albedo variation so that grass, bark and concrete are not flat */
function detailOf(name) {
  const n = String(name || '');
  if (/grass|forest floor|foliage|leaf/i.test(n)) return [0.38, 5];
  if (/bark|trunk/i.test(n)) return [0.3, 9];
  if (/dirt|path/i.test(n)) return [0.3, 4];
  if (/concrete|^floor/i.test(n)) return [0.14, 2.5];
  if (/wood|crate|table/i.test(n)) return [0.18, 5];
  if (/boulder|granite|rock/i.test(n)) return [0.25, 3];
  if (/wall|paint|ceiling/i.test(n)) return [0.04, 1.5];
  return [0, 1];
}

/* ---------- WebGL helpers ---------- */
function injectDefs(src, defs) { return src.replace(/^(#version[^\n]*\n)/, '$1' + defs); }
function makeProg(gl, vs, fs, defs, name) {
  const mk = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, injectDefs(src, defs)); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + (type === gl.VERTEX_SHADER ? ' vertex' : ' fragment') + ' shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ' program: ' + gl.getProgramInfoLog(p));
  const cache = {}; p.u = n => (n in cache) ? cache[n] : (cache[n] = gl.getUniformLocation(p, n));
  return p;
}

/* the WebGL2 renderer of the Play view; options include maxPixels and shadowSize (see INTERFACE.md) */
G.View = function (canvas, opts) {
  opts = opts || {};
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
  if (!gl) throw new Error('WebGL2 is not available');
  this.canvas = canvas; this.gl = gl;
  this.f32 = !!gl.getExtension('EXT_color_buffer_float');
  this.f16 = this.f32 || !!gl.getExtension('EXT_color_buffer_half_float');
  if (!this.f16) throw new Error('This graphics driver cannot render in floating point.');
  this.hdrK = this.f32 ? 1 : 1 / 32; this.hdrMax = this.f32 ? 3.0e38 : 6.0e4;
  this.maxPixels = opts.maxPixels || 1.1e6; this.shadowSize = opts.shadowSize || 2048;
  this.scale = 1; this.baseW = 0; this.baseH = 0; this.w = 0; this.h = 0; this.lost = false;
  this.stats = null; this.statsAt = 0; this.statsFrame = 0; this.sc = null; this.model = null; this.amb = { key: 'none', lux: 0 };
  this.matDirty = true; this.shSig = ''; this.sky = [0, 0, 0, 0]; this.ambWhite = [0, 0, 0, 0]; this.last = null; this.src = null;
  this.timing = { n: 0 };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; if (this.onlost) this.onlost(); });
  canvas.addEventListener('webglcontextrestored', () => { try { this.lost = false; this.build(); if (this.onrestored) this.onrestored(); } catch (err) { this.lost = true; if (this.onerror) this.onerror(err); } });
  this.build();
};
const V = G.View.prototype;

V.build = function () {
  const gl = this.gl, defs = '#define HDR_K ' + this.hdrK.toFixed(8) + '\n#define HDR_MAX ' + (this.f32 ? '3.0e38' : '6.0e4') + '\n';
  const S = G, P = this.P = {};
  P.inst = makeProg(gl, S.VS_INST, S.FS_SCENE, defs, 'scene');
  P.quad = makeProg(gl, S.VS_QUAD, S.FS_SCENE, defs, 'scene quad');
  P.shadow = makeProg(gl, S.VS_INST, S.FS_SHADOW, defs, 'shadow');
  P.lamp = makeProg(gl, S.VS_LAMP, S.FS_LAMP, defs, 'lamp');
  P.haze = makeProg(gl, S.VS_FS, S.FS_HAZE, defs, 'haze');
  P.down = makeProg(gl, S.VS_FS, S.FS_DOWN, defs, 'glare down');
  P.up = makeProg(gl, S.VS_FS, S.FS_UP, defs, 'glare up');
  P.stats = makeProg(gl, S.VS_FS, S.FS_STATS, defs, 'statistics');
  P.fin = makeProg(gl, S.VS_FS, S.FS_FINAL, defs, 'final');
  /* meshes */
  const M = this.meshes = { sphere: sphereMesh(16, 10), cyl: cylMesh(20), box: boxMesh() };
  for (const k of Object.keys(M)) {
    gl.bindVertexArray(null);                       /* the element buffer binding belongs to the bound vertex array: never leave one bound while making buffers */
    const m = M[k]; m.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    m.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    m.n = m.idx.length; m.inst = gl.createBuffer(); m.count = 0;
    m.vao = gl.createVertexArray(); gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(3, 1);
    m.plain = gl.createVertexArray(); gl.bindVertexArray(m.plain);           /* the same mesh without instance data (the flashlight body) */
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
  }
  gl.bindVertexArray(null);
  this.qbuf = gl.createBuffer(); this.qvao = gl.createVertexArray(); this.nPlane = 0; this.nQuad = 0;
  gl.bindVertexArray(this.qvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.qbuf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 28, 24);
  gl.bindVertexArray(null);
  this.fsVao = gl.createVertexArray();
  /* static textures: beam tables, materials, palette, shadow map */
  this.profTex = this.mkTex(512, 29, gl.RGBA32F, gl.RGBA, gl.FLOAT, null);
  this.matTex = this.mkTex(3, 1, gl.RGBA32F, gl.RGBA, gl.FLOAT, null);
  const pal = new Uint8Array(256 * 4); for (let i = 0; i < 256; i++) { pal[i * 4] = pal[i * 4 + 1] = pal[i * 4 + 2] = i; pal[i * 4 + 3] = 255; }
  this.palTex = this.mkTex(256, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pal, true);
  const ss = Math.min(this.shadowSize, gl.getParameter(gl.MAX_TEXTURE_SIZE)); this.shadowSize = ss;
  this.shadowTex = this.f32 ? this.mkTex(ss, ss, gl.R32F, gl.RED, gl.FLOAT, null) : this.mkTex(ss, ss, gl.R16F, gl.RED, gl.HALF_FLOAT, null);
  this.shadowFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.shadowTex, 0);
  this.shadowDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.shadowDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, ss, ss);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.shadowDepth); this.checkFbo('shadow map');
  /* statistics target and its read-back buffer */
  this.statsTex = this.f32 ? this.mkTex(STATS_W * 2, STATS_H, gl.RGBA32F, gl.RGBA, gl.FLOAT, null) : this.mkTex(STATS_W * 2, STATS_H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null);
  this.statsFbo = this.fbo(this.statsTex, null, 'statistics');
  this.statsBuf = new Float32Array(STATS_W * 2 * STATS_H * 4);
  this.pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, this.statsBuf.byteLength, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  this.fence = null;
  /* screen sized targets are made by resize() */
  this.hdrA = null; this.baseW = 0; this.baseH = 0; this.shSig = ''; this.matDirty = true;
  if (this.sc) { const sc = this.sc; this.sc = null; this.setScene(sc); }
  if (this.model) { const m = this.model; this.model = null; this.setBeam(m); }
  if (this.canvas.width > 0) this.resize(this.canvas.width, this.canvas.height);
};

V.mkTex = function (w, h, ifmt, fmt, type, data, linear) {
  const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data || null); return t;
};
V.checkFbo = function (name) {
  const gl = this.gl, st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Framebuffer for the ' + name + ' is incomplete (0x' + st.toString(16) + ').');
};
V.fbo = function (color, depth, name) {
  const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  this.checkFbo(name); return f;
};
V.bind = function (unit, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };

/* ---------- sizes ---------- */
V.free = function () {
  const gl = this.gl; if (!this.hdrA) return;
  for (const t of [this.hdrA, this.hdrB, this.depthTex]) gl.deleteTexture(t);
  for (const f of [this.fboA, this.fboB]) gl.deleteFramebuffer(f);
  for (const l of this.lv) { gl.deleteTexture(l.down); gl.deleteTexture(l.acc); gl.deleteFramebuffer(l.fDown); gl.deleteFramebuffer(l.fAcc); }
  this.hdrA = null;
};
/* cw, ch: size of the canvas in device pixels. The HDR buffers are never bigger than maxPixels. */
V.resize = function (cw, ch) {
  const gl = this.gl; cw = Math.max(16, Math.round(cw)); ch = Math.max(16, Math.round(ch));
  if (this.canvas.width !== cw) this.canvas.width = cw; if (this.canvas.height !== ch) this.canvas.height = ch;
  const k = cw * ch > this.maxPixels ? Math.sqrt(this.maxPixels / (cw * ch)) : 1, bw = Math.max(16, Math.round(cw * k)), bh = Math.max(16, Math.round(ch * k));
  if (bw !== this.baseW || bh !== this.baseH || !this.hdrA) {
    this.free(); this.baseW = bw; this.baseH = bh;
    const fmt = this.f32 ? [gl.RGBA32F, gl.FLOAT, gl.RG32F] : [gl.RGBA16F, gl.HALF_FLOAT, gl.RG16F], ty = fmt[1];
    this.hdrA = this.mkTex(bw, bh, fmt[0], gl.RGBA, ty, null); this.hdrB = this.mkTex(bw, bh, fmt[0], gl.RGBA, ty, null);
    this.depthTex = this.mkTex(bw, bh, gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT, null);
    this.fboA = this.fbo(this.hdrA, this.depthTex, 'scene'); this.fboB = this.fbo(this.hdrB, null, 'haze');
    this.lv = []; let w = bw, h = bh;
    for (let k2 = 1; k2 <= 8; k2++) {
      w >>= 1; h >>= 1; if (w < 1 || h < 1) break;
      const d = this.mkTex(w, h, fmt[2], gl.RG, ty, null), a = this.mkTex(w, h, fmt[2], gl.RG, ty, null);
      this.lv.push({ down: d, acc: a, fDown: this.fbo(d, null, 'glare'), fAcc: this.fbo(a, null, 'glare'), w: 0, h: 0 });
      if (w < 2 || h < 2) break;
    }
  }
  this.setScale(this.scale);
};
V.setScale = function (s) {
  this.scale = clamp(s, 0.25, 1);
  const w = Math.max(16, Math.round(this.baseW * this.scale)), h = Math.max(16, Math.round(this.baseH * this.scale));
  this.w = w; this.h = h; let lw = w, lh = h;
  for (const l of this.lv) { lw = Math.max(1, lw >> 1); lh = Math.max(1, lh >> 1); l.w = lw; l.h = lh; }
};

/* ---------- scene ---------- */
V.setScene = function (sc) {
  const gl = this.gl; this.sc = sc;
  const inst = { sphere: [], cyl: [], box: [] }, q = [];
  const pushV = (a, n, m) => q.push(a[0], a[1], a[2], n[0], n[1], n[2], m);
  const tri = (A, B, C, n, m) => { pushV(A, n, m); pushV(B, n, m); pushV(C, n, m); };
  for (const p of sc.prims) {
    if (p.t === 'sphere') inst.sphere.push(p.c[0], p.c[1], p.c[2], 0, p.r, p.r, p.r, p.mat);
    else if (p.t === 'cyl') inst.cyl.push(p.c[0], p.c[1], p.c[2], 0, p.r, p.h, p.r, p.mat);
    else if (p.t === 'box') inst.box.push(p.c[0], p.c[1], p.c[2], p.ry || 0, p.h[0], p.h[1], p.h[2], p.mat);
  }
  for (const p of sc.prims) if (p.t === 'plane') {
    const n = norm(p.n), a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], t1 = norm(cross(n, a)), t2 = cross(n, t1), c = [n[0] * p.d, n[1] * p.d, n[2] * p.d], E = PLANE_EXT;
    const pt = (s, t) => [c[0] + E * (s * t1[0] + t * t2[0]), c[1] + E * (s * t1[1] + t * t2[1]), c[2] + E * (s * t1[2] + t * t2[2])];
    tri(pt(-1, -1), pt(1, -1), pt(1, 1), n, p.mat); tri(pt(-1, -1), pt(1, 1), pt(-1, 1), n, p.mat);
  }
  this.nPlane = q.length / 7;
  for (const p of sc.prims) if (p.t === 'quad') {
    const n = p._n || norm(cross(p.u, p.v)), pt = (s, t) => [p.o[0] + s * p.u[0] + t * p.v[0], p.o[1] + s * p.u[1] + t * p.v[1], p.o[2] + s * p.u[2] + t * p.v[2]];
    const rect = (s0, s1, t0, t1, m) => { const A = pt(s0, t0), B = pt(s1, t0), C = pt(s1, t1), D = pt(s0, t1); tri(A, B, C, n, m); tri(A, C, D, n, m); };
    if (p.mats) {
      const g = p.gap || 0, fr = p.frame;
      for (let cy = 0; cy < p.rows; cy++) for (let cx = 0; cx < p.cols; cx++) {
        const s0 = cx / p.cols, s1 = (cx + 1) / p.cols, t0 = cy / p.rows, t1 = (cy + 1) / p.rows, ds = (s1 - s0) * g, dt = (t1 - t0) * g;
        rect(s0 + ds, s1 - ds, t0 + dt, t1 - dt, p.mats[cy * p.cols + cx]);
        rect(s0, s0 + ds, t0, t1, fr); rect(s1 - ds, s1, t0, t1, fr); rect(s0 + ds, s1 - ds, t0, t0 + dt, fr); rect(s0 + ds, s1 - ds, t1 - dt, t1, fr);
      }
    } else rect(0, 1, 0, 1, p.mat);
  }
  this.nQuad = q.length / 7 - this.nPlane;
  gl.bindBuffer(gl.ARRAY_BUFFER, this.qbuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.STATIC_DRAW);
  for (const k of Object.keys(inst)) { const m = this.meshes[k]; m.count = inst[k].length / 8; gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst[k]), gl.STATIC_DRAW); }
  this.matDirty = true; this.shSig = '';
};

/* ambient light: key of BS.AMBIENTS and illuminance (lux) */
V.setAmbient = function (key, lux) { this.amb = { key: key || 'none', lux: lux === undefined || lux === null ? undefined : lux }; this.matDirty = true; };

/* the beam: tables from BS.makeBeamModel */
V.setBeam = function (model) {
  const gl = this.gl; this.model = model;
  gl.bindTexture(gl.TEXTURE_2D, this.profTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, model.nth, model.na + 1, 0, gl.RGBA, gl.FLOAT, model.tex);
  const th = i => 90 * (i / (model.nth - 1)) * (i / (model.nth - 1)), cut = lim => { for (let i = model.nth - 1; i > 0; i--) if (model.tex[i * 4] > lim) return th(i); return 5; };
  this.thCut = clamp(cut(1e-4), 8, 85); this.thHaze = clamp(cut(2e-4), 6, 85);
  /* the haze march is cut into pieces at the surface where the beam falls to 0.5 % of its peak: the part of a ray inside it carries most of the glow and is sampled on its own */
  let hot = 1; for (let i = 0; i < model.nth; i++) if (model.tex[i * 4] < 0.005) { hot = th(i); break; }
  this.thHot = clamp(hot, 1.5, this.thHaze * 0.75);
  this.matDirty = true; this.shSig = '';
  /* white of the whole beam, for the camera's automatic white balance */
  const x = BS.xyzOf(model.spdAll); this.beamWhite = x[1] > 0 ? [x[0] / x[1], 1, x[2] / x[1]] : [0.95, 1, 1.09];
};

V.uploadMaterials = function () {
  const gl = this.gl, sc = this.sc; if (!sc) return;
  const n = sc.mats.length, d = new Float32Array(3 * n * 4), model = this.model;
  for (let i = 0; i < n; i++) {
    const m = sc.mats[i], t = model ? BS.beamTint(model, m.rho) : [1, 1, 1, 1], a = BS.ambientRow(this.amb.key, this.amb.lux, m.rho), dt = detailOf(m.name), o = i * 12;
    d[o] = t[0]; d[o + 1] = t[1]; d[o + 2] = t[2]; d[o + 3] = t[3]; d[o + 4] = a[0]; d[o + 5] = a[1]; d[o + 6] = a[2]; d[o + 7] = a[3];
    d[o + 8] = m.gloss || 0; d[o + 9] = m.rough === undefined ? 0.3 : m.rough; d[o + 10] = dt[0]; d[o + 11] = dt[1];
  }
  gl.bindTexture(gl.TEXTURE_2D, this.matTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 3, n, 0, gl.RGBA, gl.FLOAT, d);
  const w = BS.ambientRow(this.amb.key, this.amb.lux, null), lux = this.amb.lux === undefined ? (BS.AMBIENTS[this.amb.key] || { lux: 0 }).lux : this.amb.lux;
  const k = lux < 0.5 ? 0.02 : lux < 3 ? 0.02 + 0.13 * (lux - 0.5) / 2.5 : 0.15;
  this.ambWhite = w; this.sky = [w[0] * k, w[1] * k, w[2] * k, w[3] * k]; this.matDirty = false;
};

V.setPalette = function (bytes) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.palTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes); };

/* ---------- one frame ---------- */
V.fullscreen = function () { const gl = this.gl; gl.bindVertexArray(this.fsVao); gl.drawArrays(gl.TRIANGLES, 0, 3); };
V.setLightUniforms = function (p, F) {
  const gl = this.gl, m = this.model;
  gl.uniform3fv(p.u('uLpos'), F.O); gl.uniform3fv(p.u('uLf'), F.f); gl.uniform1f(p.u('uOn'), F.on ? 1 : 0);
  gl.uniform1f(p.u('uPeakCd'), F.cd); gl.uniform1f(p.u('uApR'), m ? m.apertureR : 0.01);
};

/* f: { cam:{pos,yaw,pitch,vfov}, light:{O,fwd,up,on,lumens,lamp,stand}, haze:{sigma,g,albedo,range}|null, view:'eye'|'camera'|'meter', eye, glare, noise, exposure,
        camera:{iso,shutter,fnum,ev,tone,vignette,noise,glare}, meter:{lo,hi}, time, stats:bool } */
V.render = function (f) {
  if (this.lost || !this.hdrA) return false;
  const gl = this.gl, W = this.w, H = this.h, P = this.P, sc = this.sc, model = this.model;
  if (!sc) return false;
  const nt = Math.floor((f.time || 0) * 15);                 /* noise patterns change 15 times a second, like retinal noise, not at the display rate */
  if (this.matDirty) this.uploadMaterials();
  this.last = f;
  const cam = BS.makeCamera({ pos: f.cam.pos, yaw: f.cam.yaw, pitch: f.cam.pitch, vfov: f.cam.vfov, W, H });
  const proj = perspective(f.cam.vfov * DEG, W / H, NEAR, FAR), vp = mul4(proj, viewMatrix(cam.pos, cam.right, cam.up, cam.fwd));
  const Lt = f.light, fr = BS.lightFrame({ O: Lt.O, fwd: Lt.fwd, up: Lt.up || [0, 1, 0] });
  const on = !!(Lt.on && model && Lt.lumens > 0), cd = model ? model.peakPerLm * Math.max(0, Lt.lumens) : 0;
  const LF = { O: fr.O, f: fr.f, on, cd };
  gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.frontFace(gl.CW);
  /* ---- shadow map ---- */
  let lvp = new Float32Array(16), shInfo = [0, 0, 0.02, 1 / this.shadowSize];
  if (on) {
    const fov = clamp(2 * this.thCut, 12, 140) * DEG, sig = [fr.O.map(v => Math.round(v * 2000)), fr.f.map(v => Math.round(v * 2000)), Math.round(fov * 1000)].join(',') + '|' + this.shGen;
    const sm = mul4(perspective(fov, 1, SH_NEAR, SH_FAR), viewMatrix(fr.O, fr.r, fr.u, fr.f));
    lvp = sm; shInfo = [2 * Math.tan(fov / 2) / this.shadowSize, 1, 0.02, 1 / this.shadowSize];
    if (sig !== this.shSig) {
      this.shSig = sig; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo); gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clearColor(1e6, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.colorMask(true, true, true, true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);                                   /* back faces only: lit front faces never shadow themselves */
      gl.useProgram(P.shadow); gl.uniformMatrix4fv(P.shadow.u('uVP'), false, sm); gl.uniform3fv(P.shadow.u('uLpos'), fr.O);
      for (const k of ['sphere', 'cyl', 'box']) { const m = this.meshes[k]; if (!m.count) continue; gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, m.count); }
      gl.disable(gl.CULL_FACE);
    }
  }
  /* ---- scene ---- */
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA); gl.viewport(0, 0, W, H);
  const sk = this.sky, K = this.hdrK;
  gl.clearColor(sk[0] * K, sk[1] * K, sk[2] * K, sk[3] * K); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  this.bind(0, this.profTex); this.bind(1, this.matTex); this.bind(2, this.shadowTex);
  for (const p of [P.inst, P.quad]) {
    gl.useProgram(p); gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniform3fv(p.u('uCam'), cam.pos); this.setLightUniforms(p, LF);
    gl.uniformMatrix4fv(p.u('uLVP'), false, lvp); gl.uniform4fv(p.u('uShInfo'), shInfo);
    gl.uniform1i(p.u('uProf'), 0); gl.uniform1i(p.u('uMat'), 1); gl.uniform1i(p.u('uShadow'), 2);
    if (p === P.inst) { for (const k of ['sphere', 'cyl', 'box']) { const m = this.meshes[k]; if (!m.count) continue; gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, m.count); } }
    else {
      gl.bindVertexArray(this.qvao);
      if (this.nPlane) gl.drawArrays(gl.TRIANGLES, 0, this.nPlane);
      if (this.nQuad) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2); gl.drawArrays(gl.TRIANGLES, this.nPlane, this.nQuad); gl.disable(gl.POLYGON_OFFSET_FILL); }
    }
  }
  if (Lt.lamp && model) this.drawLamp(f, fr, vp, cam, on, cd);
  /* ---- haze ---- */
  let src = this.hdrA, srcFbo = this.fboA;
  const hz = f.haze;
  if (hz && hz.sigma > 0 && on) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboB); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(P.haze); const u = n => P.haze.u(n);
    this.bind(0, this.hdrA); this.bind(1, this.depthTex); this.bind(2, this.profTex); this.bind(3, this.shadowTex);
    gl.uniform1i(u('uHdr'), 0); gl.uniform1i(u('uDepth'), 1); gl.uniform1i(u('uProf'), 2); gl.uniform1i(u('uShadow'), 3);
    gl.uniform3fv(u('uCam'), cam.pos); gl.uniform3fv(u('uFwd'), cam.fwd); gl.uniform3fv(u('uRight'), cam.right); gl.uniform3fv(u('uUp'), cam.up);
    gl.uniform3fv(u('uLpos'), fr.O); gl.uniform3fv(u('uLf'), fr.f); gl.uniform2f(u('uTan'), cam.tanx, cam.tany); gl.uniform2f(u('uRes'), W, H); gl.uniform2f(u('uNF'), NEAR, FAR);
    const alb = hz.albedo === undefined ? 0.95 : hz.albedo;
    gl.uniform1f(u('uSigT'), hz.sigma); gl.uniform1f(u('uSigS'), hz.sigma * alb); gl.uniform1f(u('uG'), hz.g || 0); gl.uniform1f(u('uPeakCd'), cd); gl.uniform1f(u('uApR'), model.apertureR);
    gl.uniform1f(u('uCosMax'), Math.cos(this.thHaze * DEG)); gl.uniform1f(u('uCosHot'), Math.cos(this.thHot * DEG)); gl.uniform1f(u('uRange'), hz.range || Math.min(400, 6 / hz.sigma)); gl.uniform1f(u('uTime'), nt % 100); gl.uniform1f(u('uOn'), 1);
    gl.uniformMatrix4fv(u('uLVP'), false, lvp); gl.uniform4fv(u('uShInfo'), shInfo);
    this.fullscreen(); src = this.hdrB; srcFbo = this.fboB;
  }
  this.src = src; this.srcFbo = srcFbo;
  gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
  /* ---- statistics for the eye (asynchronous read-back) ---- */
  this.pollStats();
  if (f.stats && !this.fence) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.statsFbo); gl.viewport(0, 0, STATS_W * 2, STATS_H); gl.useProgram(P.stats);
    this.bind(0, src); gl.uniform1i(P.stats.u('uHdr'), 0); gl.uniform2i(P.stats.u('uSize'), W, H); gl.uniform1f(P.stats.u('uPatch'), Math.max(1, Math.round(H * 0.012)));
    this.fullscreen();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.readPixels(0, 0, STATS_W * 2, STATS_H, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); this.statsDims = [W, H];
  }
  /* ---- glare pyramid ---- */
  const mode = f.view === 'camera' ? 1 : f.view === 'meter' ? 2 : 0;
  let veilW = 0, e = null;
  if (mode === 0) { e = f.eye; veilW = f.glare === false ? 0 : BS.EYE_VEIL * (e.P.glare === undefined ? 1 : e.P.glare); }
  else if (mode === 1) { const c = f.camera || {}; veilW = c.glare === false ? 0 : BS.EYE_VEIL * 0.12 * (c.glare === undefined ? 1 : +c.glare); }
  const nl = this.lv.length;
  if (veilW > 0 && nl) {
    gl.useProgram(P.down); gl.uniform1i(P.down.u('uSrc'), 0);
    let sw = W, sh = H, tex = src;
    for (let i = 0; i < nl; i++) {
      const l = this.lv[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, l.fDown); gl.viewport(0, 0, l.w, l.h); this.bind(0, tex);
      gl.uniform1i(P.down.u('uFirst'), i === 0 ? 1 : 0); gl.uniform2i(P.down.u('uSrcSize'), sw, sh); this.fullscreen(); tex = l.down; sw = l.w; sh = l.h;
    }
    gl.useProgram(P.up); gl.uniform1i(P.up.u('uLevel'), 0); gl.uniform1i(P.up.u('uCoarse'), 1); gl.uniform1f(P.up.u('uW'), veilW);
    for (let i = nl - 1; i >= 0; i--) {
      const l = this.lv[i], c = this.lv[i + 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, l.fAcc); gl.viewport(0, 0, l.w, l.h);
      this.bind(0, l.down); this.bind(1, c ? c.acc : l.down); gl.uniform2i(P.up.u('uSize'), l.w, l.h); gl.uniform2i(P.up.u('uCSize'), c ? c.w : 1, c ? c.h : 1); gl.uniform1i(P.up.u('uHasCoarse'), c ? 1 : 0);
      this.fullscreen();
    }
  }
  /* ---- final picture ---- */
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.useProgram(P.fin);
  const u = n => P.fin.u(n), l1 = nl ? this.lv[0] : null;
  this.bind(0, src); this.bind(1, l1 ? l1.acc : src); this.bind(2, this.palTex);
  gl.uniform1i(u('uHdr'), 0); gl.uniform1i(u('uVeil'), 1); gl.uniform1i(u('uPal'), 2);
  gl.uniform2i(u('uSize'), W, H); gl.uniform2i(u('uVSize'), l1 ? l1.w : 1, l1 ? l1.h : 1); gl.uniform2f(u('uOutSize'), this.canvas.width, this.canvas.height);
  gl.uniform1i(u('uMode'), mode); gl.uniform1f(u('uVeilW'), l1 ? veilW : 0); gl.uniform1f(u('uTime'), nt % 1000); gl.uniform1f(u('uDither'), 1 / 255);
  if (mode === 0) {
    const P0 = e.P, cat = BS.catMatrix(e.white, D65, P0.chromaAdapt), wn = [e.white[0] / e.white[1], e.white[2] / e.white[1]];
    gl.uniformMatrix3fv(u('uCat'), false, mat3cm(cat)); gl.uniform2f(u('uWn'), wn[0], wn[1]);
    gl.uniform1f(u('uExpo'), f.exposure === undefined ? 1 : f.exposure); gl.uniform1f(u('uSigCn'), Math.pow(e.sigmaC(), P0.nC)); gl.uniform1f(u('uSigRn'), Math.pow(e.sigmaR(), P0.nR));
    gl.uniform1f(u('uNC'), P0.nC); gl.uniform1f(u('uNR'), P0.nR); gl.uniform1f(u('uFloor'), P0.floor); gl.uniform1f(u('uWM'), e.mesopicWeight());
    gl.uniform1f(u('uA'), Math.PI * Math.pow(BS.pupilDiameter(Math.max(e.Lc, 1e-4)), 2) / 4);
    const pxDeg = f.cam.vfov / Math.max(1, this.canvas.height);          /* the rod noise is calibrated for 0.15 degree elements: finer pixels share one grain */
    gl.uniform1f(u('uPk'), Math.pow(Math.max(pxDeg, 0.15) / 0.15, 2)); gl.uniform1f(u('uGrain'), Math.max(1, 0.15 / pxDeg)); gl.uniform1f(u('uNoise'), f.noise === false ? 0 : P0.noise);
  } else if (mode === 1) {
    const c = f.camera, white = c.white || this.beamWhite || D65, cat = BS.catMatrix(white, D65, 1), wn = [white[0] / white[1], white[2] / white[1]];
    const base = 0.18 * c.shutter * c.iso / (12.5 * c.fnum * c.fnum) * Math.pow(2, c.ev || 0), fwc = 30000 * 100 / Math.max(50, c.iso) * 0.9 + 800, read = 2.5 + 3.0 * Math.sqrt(c.iso / 100);
    gl.uniformMatrix3fv(u('uCat'), false, mat3cm(cat)); gl.uniform2f(u('uWn'), wn[0], wn[1]); gl.uniform4f(u('uCam1'), base, fwc, read, c.vignette === undefined ? 0.3 : c.vignette);
    gl.uniform4f(u('uCam2'), c.tone === 'linear' ? 0 : c.tone === 'srgb' ? 1 : 2, 0, 0, 0); gl.uniform1f(u('uNoise'), c.noise === false ? 0 : 1);
  } else {
    const mt = f.meter || { lo: -3, hi: 3 }; gl.uniform2f(u('uMeter'), mt.lo, 1 / (mt.hi - mt.lo));
  }
  this.fullscreen(); gl.bindVertexArray(null);
  return true;
};

/* the flashlight standing in the scene: a dark body, a lens that shines as seen from the front, optionally a pole */
V.drawLamp = function (f, fr, vp, cam, on, cd) {
  const gl = this.gl, P = this.P, m = this.model, cyl = this.meshes.cyl, p = P.lamp, R = Math.max(0.012, m.apertureRmax);
  gl.useProgram(p); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniform3fv(p.u('uCam'), cam.pos); gl.uniform3fv(p.u('uLpos'), fr.O); gl.uniform3fv(p.u('uLf'), fr.f);
  gl.uniform1f(p.u('uOn'), on ? 1 : 0); gl.uniform1f(p.u('uPeakCd'), cd); gl.uniform1f(p.u('uLensR'), R); gl.uniform4fv(p.u('uAmb'), this.ambWhite);
  this.bind(0, this.profTex); gl.uniform1i(p.u('uProf'), 0); gl.bindVertexArray(cyl.plain);
  const part = (rad, len, off, kind) => {
    const M = new Float32Array([fr.r[0] * rad, fr.r[1] * rad, fr.r[2] * rad, 0, -fr.f[0] * len, -fr.f[1] * len, -fr.f[2] * len, 0, fr.u[0] * rad, fr.u[1] * rad, fr.u[2] * rad, 0, fr.O[0] - fr.f[0] * off, fr.O[1] - fr.f[1] * off, fr.O[2] - fr.f[2] * off, 1]);
    gl.uniformMatrix4fv(p.u('uM'), false, M); gl.uniform1f(p.u('uKind'), kind); gl.drawElements(gl.TRIANGLES, cyl.n, gl.UNSIGNED_SHORT, 0);
  };
  part(R * 1.12, 0.05, 0, 0); part(0.017, 0.13, 0.05, 0); part(R * 0.97, 0.0008, -0.0004, 1);
  if (f.light.stand && fr.O[1] > 0.05) {
    const O = fr.O, put = (rx, h, y) => { gl.uniformMatrix4fv(p.u('uM'), false, new Float32Array([rx, 0, 0, 0, 0, h, 0, 0, 0, 0, rx, 0, O[0], y, O[2], 1])); gl.uniform1f(p.u('uKind'), 0); gl.drawElements(gl.TRIANGLES, cyl.n, gl.UNSIGNED_SHORT, 0); };
    put(0.012, Math.max(0.02, O[1] - 0.045), 0.01); put(0.14, 0.01, 0);
  }
  gl.bindVertexArray(null);
};

/* ---------- statistics read-back ---------- */
V.pollStats = function () {
  const gl = this.gl; if (!this.fence) return;
  const r = gl.clientWaitSync(this.fence, 0, 0);
  if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) {
    gl.deleteSync(this.fence); this.fence = null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.statsBuf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.digestStats();
  }
};
/* centre-weighted mean luminance like BS.fieldStats: the geometric mean of the log average and the arithmetic average */
V.digestStats = function () {
  const b = this.statsBuf, NX = 32, NY = STATS_H, row = STATS_W * 2 * 4, W = this.statsDims[0], H = this.statsDims[1];
  const r2 = 0.25 * (W * W + H * H) * 0.35, cx0 = W / 2, cy0 = H / 2;
  let sl = 0, ss = 0, sw = 0, sa = 0, sb = 0, sx = 0, sy = 0, sz = 0;
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const o = y * row + x * 4, p = y * row + (STATS_W + x) * 4, dx = (x + 0.5) / NX * W - cx0, dy = (y + 0.5) / NY * H - cy0, w = Math.exp(-(dx * dx + dy * dy) / r2);
    sl += w * b[o]; ss += w * b[o + 1]; sa += w * b[o + 2]; sb += w * b[o + 3]; sw += w; sx += w * b[p]; sy += w * b[p + 1]; sz += w * b[p + 2];
  }
  const Lp = Math.sqrt(Math.exp(sl / sw) * (sa / sw + 1e-5)), Ls = Math.sqrt(Math.exp(ss / sw) * (sb / sw + 1e-6));
  const white = sy > 0 ? [sx / sy, 1, sz / sy] : [0.95, 1, 1.09];
  const co = 32 * 4, cp = (STATS_W + 32) * 4, cY = b[co + 2], cS = b[co + 3], cyy = b[cp + 1];
  /* the foreground: the lower part of the picture, where the spill of a light held at your side lands (rows count from the bottom) */
  let fy = 0, fn = 0; for (let y = 0; y < 5; y++) for (let x = 6; x < 26; x++) { fy += b[y * row + x * 4 + 2]; fn++; }
  this.stats = { Lp, Ls, white, centre: { Y: cY, S: cS, white: cyy > 0 ? [b[cp] / cyy, 1, b[cp + 2] / cyy] : white }, mean: { Y: sa / sw, S: sb / sw }, fg: { Y: fn ? fy / fn : 0 }, at: performance.now() };
};

/* HDR value (real units: X, Y, Z, scotopic) of pixels of the last frame, for tests and for pixel probes */
V.readHdr = function (x, y, w, h) {
  const gl = this.gl, out = new Float32Array(w * h * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.srcFbo || this.fboA); gl.readPixels(x, y, w, h, gl.RGBA, gl.FLOAT, out);
  for (let i = 0; i < out.length; i++) out[i] /= this.hdrK; return out;
};
/* copy of what is on screen as a 2D canvas (call straight after render) */
V.snapshot = function () {
  const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height;
  c.getContext('2d').drawImage(this.canvas, 0, 0); return c;
};
V.dispose = function () { try { const e = this.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (err) { /* already gone */ } };
V.shGen = 0;
})();
