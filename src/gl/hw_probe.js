/* BeamShot hardware check, part 1: what this device can do, and tests that try each thing out.
 * It all runs in the page: no installs, no native code. It reads what the browser reports, then checks each capability by using it:
 * a floating point render target is written and read back, the picture is timed at several sizes, background workers trace photons,
 * the display refresh rate is sampled, and from a click pointer lock, full screen and controllers are tried.
 * The Play tab supplies the parts that need the real game view (its shader and frame tests); ui_hw.js shows the results. */
(function () {
'use strict';
const H = window.BSHW = window.BSHW || {};
const now = () => (window.performance && performance.now) ? performance.now() : Date.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mm = q => { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
H.sleep = sleep; H.now = now;

/* ---------------- what the browser reports ---------------- */
function cleanGpu(s) {
  s = String(s || '').trim(); const m = /^ANGLE \((.*)\)$/.exec(s); if (m) s = m[1];
  const parts = s.split(',').map(x => x.trim()); if (parts.length >= 2) s = parts[1] || parts[0];
  return s.replace(/^ANGLE Metal Renderer:\s*/i, '').replace(/\s*\(0x[0-9a-f]+\)/ig, '').replace(/\s+Direct3D\d*.*$/i, '').replace(/\s+OpenGL Engine$/i, '').trim() || 'unknown graphics device';
}
/* what the WebGL2 context offers: extensions, limits and the renderer name */
H.glCaps = function () {
  const r = { ok: false };
  try {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const gl = c.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) { r.reason = 'This browser or window does not offer WebGL2.'; return r; }
    r.ok = true; r.version = String(gl.getParameter(gl.VERSION)); r.glsl = String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION));
    r.vendor = String(gl.getParameter(gl.VENDOR)); r.renderer = String(gl.getParameter(gl.RENDERER));
    const d = gl.getExtension('WEBGL_debug_renderer_info');
    if (d) { r.gpuVendor = String(gl.getParameter(d.UNMASKED_VENDOR_WEBGL)); r.gpu = String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)); }
    r.gpuName = cleanGpu(r.gpu || r.renderer);
    r.software = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|mesa offscreen/i.test((r.gpu || '') + ' ' + r.renderer);
    if (r.software) { const m = /swiftshader|llvmpipe|softpipe|lavapipe|basic render/i.exec((r.gpu || '') + ' ' + r.renderer); r.gpuName = 'Software renderer' + (m ? ' (' + m[0].toLowerCase() + ')' : ''); }
    const P = n => gl.getParameter(gl[n]);
    r.limits = { maxTexture: P('MAX_TEXTURE_SIZE'), maxRenderbuffer: P('MAX_RENDERBUFFER_SIZE'), maxViewport: Array.from(P('MAX_VIEWPORT_DIMS')), colorAttachments: P('MAX_COLOR_ATTACHMENTS'),
      drawBuffers: P('MAX_DRAW_BUFFERS'), textureUnits: P('MAX_TEXTURE_IMAGE_UNITS'), fragmentUniforms: P('MAX_FRAGMENT_UNIFORM_VECTORS'), varyings: P('MAX_VARYING_VECTORS'), samples: P('MAX_SAMPLES') };
    const pf = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); r.highp = pf ? { bits: pf.precision, range: pf.rangeMax } : null;
    r.extensions = (gl.getSupportedExtensions() || []).slice().sort();
    const has = n => r.extensions.indexOf(n) >= 0;
    r.f32 = has('EXT_color_buffer_float'); r.f16 = r.f32 || has('EXT_color_buffer_half_float');
    r.timer = has('EXT_disjoint_timer_query_webgl2'); r.parallelCompile = has('KHR_parallel_shader_compile'); r.floatBlend = has('EXT_float_blend');
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  } catch (e) { r.ok = false; r.reason = 'WebGL2 could not start: ' + (e && e.message || e); }
  return r;
};
/* the connected game controllers */
H.pads = function () {
  const out = [];
  try { const l = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of l) if (p && p.connected) out.push({ id: String(p.id).slice(0, 80), index: p.index, buttons: p.buttons.length, axes: p.axes.length, standard: p.mapping === 'standard' }); } catch (e) { /* blocked */ }
  return out;
};
/* everything the browser reports: graphics, processor, display, input, storage and browser */
H.caps = function () {
  const n = navigator, sc = window.screen || {}, el = document.documentElement;
  let storage = false; try { localStorage.setItem('bs_probe', '1'); localStorage.removeItem('bs_probe'); storage = true; } catch (e) { storage = false; }
  const brands = n.userAgentData && n.userAgentData.brands ? n.userAgentData.brands.filter(b => !/not.?a.?brand/i.test(b.brand)).map(b => b.brand + ' ' + b.version).join(', ') : '';
  return {
    when: Date.now(), gl: H.glCaps(),
    cpu: { threads: n.hardwareConcurrency || 0, memoryGB: n.deviceMemory || null, workers: typeof Worker !== 'undefined', blobWorkers: typeof Blob !== 'undefined' && typeof URL !== 'undefined' && !!URL.createObjectURL },
    display: { screen: [sc.width | 0, sc.height | 0], inner: [window.innerWidth | 0, window.innerHeight | 0], dpr: window.devicePixelRatio || 1,
      gamut: mm('(color-gamut: rec2020)') ? 'Rec.2020' : mm('(color-gamut: p3)') ? 'Display P3' : mm('(color-gamut: srgb)') ? 'sRGB' : 'unknown', hdr: mm('(dynamic-range: high)'), reduceMotion: mm('(prefers-reduced-motion: reduce)') },
    input: { touchPoints: n.maxTouchPoints | 0, finePointer: mm('(pointer: fine)'), coarsePointer: mm('(pointer: coarse)'), hover: mm('(hover: hover)'),
      pointerLockApi: !!el.requestPointerLock, fullscreenApi: !!(el.requestFullscreen || el.webkitRequestFullscreen), fullscreenAllowed: document.fullscreenEnabled !== false, gamepadApi: typeof n.getGamepads === 'function', pads: H.pads() },
    browser: { agent: n.userAgent || '', platform: (n.userAgentData && n.userAgentData.platform) || n.platform || '', brands, language: n.language || '', online: n.onLine !== false, secure: !!window.isSecureContext, storage, webgpu: !!n.gpu }
  };
};
/* a short name for "this device", so a saved result is used again only on the same machine and screen */
H.signature = function (caps) {
  caps = caps || H.caps(); const g = caps.gl || {}, d = caps.display || {};
  return [g.gpuName || 'nogl', g.limits ? g.limits.maxTexture : 0, caps.cpu.threads, d.screen.join('x'), Math.round(d.dpr * 100)].join('|');
};

/* ---------------- display refresh rate ---------------- */
function refreshFrom(t) {
  if (t.length < 10) return null;
  const d = []; for (let i = 2; i < t.length; i++) d.push(t[i] - t[i - 1]); d.sort((a, b) => a - b);
  const med = d[d.length >> 1], hz = 1000 / med, rates = [24, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240, 360];
  let best = rates[0]; for (const r of rates) if (Math.abs(r - hz) < Math.abs(best - hz)) best = r;
  return { hz: Math.abs(best - hz) / best < 0.06 ? best : Math.round(hz), measured: +hz.toFixed(1), spread: +(d[Math.floor(d.length * 0.9)] - d[Math.floor(d.length * 0.1)]).toFixed(2), frames: t.length };
}
/* measure the display refresh rate over about ms milliseconds */
H.measureRefresh = function (ms) {
  return new Promise(res => {
    const t = [], limit = ms || 800; let t0 = 0, done = false;
    const fin = () => { if (done) return; done = true; res(refreshFrom(t)); };
    const step = ts => { if (done) return; t.push(ts); if (!t0) t0 = ts; if (ts - t0 >= limit) { fin(); return; } requestAnimationFrame(step); };
    requestAnimationFrame(step);
    setTimeout(fin, limit + 1500);                   /* a hidden tab draws no frames */
  });
};

/* ---------------- graphics tests: each capability is used, not just read ---------------- */
function drain(gl) { let n = 0; while (gl.getError() !== gl.NO_ERROR && n++ < 8) { /* clear */ } }
function targetTest(gl, ifmt, fmt, type, clear, tol) {
  const tex = gl.createTexture(), fbo = gl.createFramebuffer(); drain(gl);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, 4, 4, 0, fmt, type, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const res = { complete: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE, got: null, match: false };
  if (res.complete) {
    gl.viewport(0, 0, 4, 4); gl.clearColor(clear[0], clear[1], clear[2], clear[3]); gl.clear(gl.COLOR_BUFFER_BIT);
    const px = new Float32Array(4); gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.FLOAT, px); res.got = Array.from(px);
    res.match = clear.every((v, i) => i >= (tol.n || 4) || Math.abs(px[i] - v) <= Math.abs(v) * 1e-3 + 1e-6);
  }
  res.error = gl.getError() !== gl.NO_ERROR;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fbo); gl.deleteTexture(tex); drain(gl);
  return res;
}
/* o.onTest(test, count) is called as each result arrives. Returns the list of {id, label, ok (true, false or 'warn'), detail, ms}. */
H.tryGL = async function (o) {
  o = o || {}; const list = [];
  const add = (id, label, ok, detail, ms) => { const t = { id, label, ok, detail, ms: ms === undefined ? null : Math.round(ms * 10) / 10 }; list.push(t); if (o.onTest) o.onTest(t, list.length); return t; };
  const guard = async (id, label, fn) => { const t0 = now(); try { const r = await fn(); add(id, label, r.ok, r.detail, now() - t0); } catch (e) { add(id, label, false, 'The test stopped: ' + (e && e.message || e), now() - t0); } };
  let gl = null; const t0 = now();
  try { const cv = document.createElement('canvas'); cv.width = cv.height = 32; gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
  if (!gl) { add('ctx', 'WebGL2 graphics', false, 'Not available in this browser or window. The live view cannot run here.', now() - t0); return list; }
  add('ctx', 'WebGL2 graphics', true, String(gl.getParameter(gl.VERSION)), now() - t0);
  const f32 = !!gl.getExtension('EXT_color_buffer_float'), f16 = f32 || !!gl.getExtension('EXT_color_buffer_half_float');
  await guard('f32', 'Floating point picture buffer (32 bit)', async () => {
    if (!f32) return { ok: 'warn', detail: 'Not offered. The view falls back to 16 bit buffers, which still works.' };
    const r = targetTest(gl, gl.RGBA32F, gl.RGBA, gl.FLOAT, [1.5, 123456, -2.25, 0.125], { n: 4 });
    return r.complete && r.match && !r.error ? { ok: true, detail: 'Wrote 123456 and read back ' + r.got[1] + ': exact.' } : { ok: false, detail: r.complete ? 'Read back ' + (r.got ? r.got.join(', ') : 'nothing') + ' instead of 1.5, 123456, -2.25, 0.125.' : 'The driver would not make a 32 bit render target.' };
  });
  await guard('f16', 'Floating point picture buffer (16 bit)', async () => {
    if (!f16) return { ok: false, detail: 'No floating point render target at all. The live view needs one.' };
    const r = targetTest(gl, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, [1.5, 2048, -2.25, 0.125], { n: 4 });
    return r.complete && !r.error ? { ok: true, detail: r.match ? 'Wrote 2048 and read back ' + (r.got && r.got[1]) + ': exact.' : 'Works (read back ' + (r.got ? r.got.map(v => +v.toPrecision(5)).join(', ') : 'nothing') + ').' } : { ok: false, detail: 'The driver would not make a 16 bit render target.' };
  });
  await guard('r32', 'One-channel float buffer (shadow map)', async () => {
    if (!f32) return { ok: 'warn', detail: 'Needs the 32 bit option; the view uses 16 bit shadows instead.' };
    const r = targetTest(gl, gl.R32F, gl.RED, gl.FLOAT, [7.5, 0, 0, 1], { n: 1 });
    return r.complete && r.match && !r.error ? { ok: true, detail: 'Wrote 7.5 and read back ' + r.got[0] + '.' } : { ok: false, detail: 'A one-channel float target did not work.' };
  });
  await guard('depth', 'Depth buffer (32 bit float)', async () => {
    drain(gl); const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT32F, 8, 8, 0, gl.DEPTH_COMPONENT, gl.FLOAT, null);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fbo); gl.deleteTexture(tex); drain(gl);
    return ok ? { ok: true, detail: 'Works.' } : { ok: false, detail: 'The driver would not make a float depth buffer.' };
  });
  await guard('big', 'Large textures', async () => {
    const m = gl.getParameter(gl.MAX_TEXTURE_SIZE); return m >= 4096 ? { ok: true, detail: 'Up to ' + m + ' x ' + m + ' pixels.' } : { ok: 'warn', detail: 'Only ' + m + ' x ' + m + ' pixels. The shadow map is made smaller.' };
  });
  await guard('highp', 'Shader precision', async () => {
    const pf = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); return pf && pf.precision >= 23 ? { ok: true, detail: 'Full 32 bit floats in shaders (' + pf.precision + ' bit mantissa).' } : { ok: 'warn', detail: 'Shaders have reduced precision. Very bright or far details may band.' };
  });
  await guard('async', 'Reading results back without stalling', async () => {
    if (!f16) return { ok: 'warn', detail: 'Skipped: needs a float render target.' };
    drain(gl); const tex = gl.createTexture(), fbo = gl.createFramebuffer(), pbo = gl.createBuffer(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const fl = f32; gl.texImage2D(gl.TEXTURE_2D, 0, fl ? gl.RGBA32F : gl.RGBA16F, 4, 4, 0, gl.RGBA, fl ? gl.FLOAT : gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, 4, 4); gl.clearColor(0.5, 1.5, 2.5, 3.5); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, 16, gl.STREAM_READ); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const ts = now(); let state = 0;
    while (now() - ts < 800) { const w = gl.clientWaitSync(fence, 0, 0); if (w === gl.ALREADY_SIGNALED || w === gl.CONDITION_SATISFIED) { state = 1; break; } if (w === gl.WAIT_FAILED) { state = -1; break; } await sleep(3); }
    let val = null, ms = now() - ts;
    if (state === 1) { const out = new Float32Array(4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); val = Array.from(out); }
    gl.deleteSync(fence); gl.deleteBuffer(pbo); gl.deleteFramebuffer(fbo); gl.deleteTexture(tex); drain(gl);
    if (state === 1 && val && Math.abs(val[2] - 2.5) < 0.01) return { ok: true, detail: 'The result arrived after ' + ms.toFixed(1) + ' ms without holding up drawing.' };
    return { ok: false, detail: state === 0 ? 'The result did not arrive within 0.8 s. The eye model could not follow the picture.' : 'The read-back gave a wrong value.' };
  });
  const names = [['EXT_disjoint_timer_query_webgl2', 'GPU timer'], ['KHR_parallel_shader_compile', 'parallel shader compile']];
  const ext = (gl.getSupportedExtensions() || []);
  add('ext', 'Extra features', true, names.map(n => n[1] + ': ' + (ext.indexOf(n[0]) >= 0 ? 'yes' : 'no')).join(' · ') + ' · ' + ext.length + ' extensions in all.', 0);
  const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  return list;
};

/* ---------------- speed of the picture at several sizes ---------------- */
/* o.render(scale, i) draws one frame at that render scale; o.finish() waits until the graphics card has finished everything.
   Returns [{scale, ms, fps}] in the order tested; stops early when a size is already far too slow. */
H.benchScales = async function (o) {
  const scales = o.scales || [0.25, 0.4, 0.55, 0.7, 0.85, 1], out = [], start = now(), perScale = o.perScaleMs || 240, budget = o.budgetMs || 4500, slow = o.slowMs || 40;
  for (let si = 0; si < scales.length; si++) {
    if (o.cancelled && o.cancelled()) break;
    const sc = scales[si];
    o.render(sc, 0); o.finish(); o.render(sc, 1); o.finish();                 /* the first frames allocate and warm up */
    const a = now(); let n = 0;
    while (n < 3 || (now() - a < perScale && n < 40)) { o.render(sc, 2 + n); n++; }
    o.finish(); const ms = (now() - a) / n;
    const p = { scale: sc, ms: +ms.toFixed(2), fps: +(1000 / ms).toFixed(1), frames: n }; out.push(p);
    if (o.onPoint) o.onPoint(p, si, scales.length);
    if (ms > slow && out.length >= 2) break;                                  /* bigger pictures can only be slower */
    if (ms > slow * 2.5) break;
    if (now() - start > budget) break;
    await sleep(0);
  }
  return out;
};
/* choose how sharp the picture can be while the frame time stays near target: ms = fixed + per-pixel cost * scale^2 */
H.recommend = function (R) {
  const caps = R.caps || {}, gl = caps.gl || {}, sw = !!gl.software, target = R.targetMs || 11.5, pxBase = R.pixels || 1.3e6;
  const pts = (R.points || []).filter(p => isFinite(p.ms) && p.ms > 0).sort((a, b) => a.scale - b.scale);
  const rec = { scale: sw ? 0.4 : 0.7, minScale: sw ? 0.25 : 0.4, maxPixels: sw ? 5e5 : 1.3e6, shadowSize: sw ? 1024 : 2048, tier: sw ? 'Basic' : 'Medium', targetMs: target, basis: 'defaults', slow: sw, ms: {} };
  if (!pts.length) return rec;
  let sx = 0, sy = 0, sxx = 0, sxy = 0; const k = pts.length;
  for (const p of pts) { const x = p.scale * p.scale; sx += x; sy += p.ms; sxx += x * x; sxy += x * p.ms; }
  let a = sy / k, b = 0; const den = k * sxx - sx * sx;
  if (k >= 2 && den > 1e-9) { b = (k * sxy - sx * sy) / den; a = (sy - b * sx) / k; }
  if (b < 0) { b = 0; a = sy / k; } if (a < 0) { a = 0; b = sxy / Math.max(sxx, 1e-9); }
  const at = s => a + b * s * s; rec.basis = 'measured'; rec.fit = { fixedMs: +a.toFixed(2), perPixelMs: +b.toFixed(2) };
  const lo = pts[0].scale; let s;
  if (b <= 1e-6) s = a <= target ? 1 : lo; else s = Math.sqrt(Math.max(0, (target - Math.max(0, a)) / b));
  s = clamp(Math.round(s * 20) / 20, lo, 1);
  while (s > lo && at(s) > target * 1.05) s = Math.round((s - 0.05) * 20) / 20;
  rec.scale = s; rec.ms = { at: +at(s).toFixed(1), full: +at(1).toFixed(1) };
  rec.slow = at(lo) > target * 1.3;
  rec.minScale = clamp(Math.min(rec.minScale, lo), 0.25, 0.4);
  /* a card that draws the full picture with plenty to spare may draw a bigger one */
  if (!sw && s >= 1 && b > 0 && a + b * (2.4e6 / pxBase) <= target) { rec.maxPixels = 2.4e6; rec.shadowSize = 2048; rec.ms.big = +(a + b * (2.4e6 / pxBase)).toFixed(1); }
  rec.tier = sw ? 'Basic' : rec.maxPixels > 1.3e6 ? 'Ultra' : s >= 0.9 ? 'High' : s >= 0.7 ? 'Good' : s >= 0.5 ? 'Medium' : 'Low';
  if (!sw && rec.tier === 'Low') rec.shadowSize = 1024;
  return rec;
};

/* ---------------- processor: how fast do background workers trace photons? ---------------- */
/* o.spawn() resolves a worker handle {postMessage, onmessage, terminate, local}; o.cfg is a flashlight configuration; o.workers how many to run together */
H.benchCPU = async function (o) {
  const n = Math.max(1, o.workers | 0 || 1), T = o.photons || 40000, hs = [];
  const out = { workers: n, photons: T, local: false };
  try {
    for (let i = 0; i < n; i++) hs.push(await o.spawn());
    out.local = hs.some(h => h.local);
    const run = list => new Promise((res, rej) => {
      let left = list.length; const t0 = now(), timer = setTimeout(() => rej(new Error('timed out')), 30000);
      list.forEach((hh, i) => {
        const id = 7000 + i;
        hh.onmessage = m => { if (m.id !== id) return; if (m.type === 'ff' && m.final) { if (--left === 0) { clearTimeout(timer); res(now() - t0); } } else if (m.type === 'error') { clearTimeout(timer); rej(new Error(m.message)); } };
        hh.postMessage({ cmd: 'ff', id, cfg: o.cfg(), steps: [T], seed: 5 + i });
      });
    });
    await run([hs[0]]);                                                       /* warm-up: the first run pays for compiling the code */
    const t1 = await run([hs[0]]); out.single = Math.round(T / t1 * 1000);
    if (n > 1 && !out.local) { const tn = await run(hs); out.total = Math.round(n * T / tn * 1000); out.efficiency = +(out.total / (n * out.single)).toFixed(2); } else { out.total = out.single; out.efficiency = 1; }
    out.ok = true;
  } catch (e) { out.ok = false; out.error = String(e && e.message || e); }
  for (const hh of hs) { try { hh.postMessage({ cmd: 'cancel' }); hh.terminate(); } catch (e) { /* gone */ } }
  return out;
};

/* ---------------- controls: these need a click, so the page calls them from a button ---------------- */
/* try pointer lock (needs a click) and report whether it worked */
H.testPointerLock = function () {
  return new Promise(res => {
    const el = document.documentElement; if (!el.requestPointerLock) { res({ ok: false, why: 'This browser has no pointer lock.' }); return; }
    let done = false; const fin = r => { if (done) return; done = true; document.removeEventListener('pointerlockchange', on); document.removeEventListener('pointerlockerror', err); try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ } res(r); };
    const on = () => { if (document.pointerLockElement) fin({ ok: true }); };
    const err = () => fin({ ok: false, why: 'The browser refused pointer lock here.' });
    document.addEventListener('pointerlockchange', on); document.addEventListener('pointerlockerror', err);
    try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => fin({ ok: false, why: 'The browser refused pointer lock here.' })); } catch (e) { fin({ ok: false, why: 'The browser refused pointer lock here.' }); }
    setTimeout(() => fin({ ok: false, why: 'No answer from the browser.' }), 1500);
  });
};
/* try full screen (needs a click) and report whether it worked */
H.testFullscreen = async function () {
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return { ok: false, why: 'This browser has no full screen mode.' };
  if (document.fullscreenEnabled === false) return { ok: false, why: 'Full screen is switched off for this window.' };
  try { await req.call(el); await sleep(120); const ok = !!(document.fullscreenElement || document.webkitFullscreenElement); try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* ignore */ } return ok ? { ok: true } : { ok: false, why: 'The browser did not enter full screen.' }; }
  catch (e) { return { ok: false, why: 'The browser refused full screen here.' }; }
};

/* ---------------- a plain text report ---------------- */
/* plain text report of a check result, to copy */
H.report = function (R) {
  const c = R.caps || {}, g = c.gl || {}, L = [];
  L.push('BeamShot hardware report', new Date(R.when || Date.now()).toISOString(), '');
  L.push('Graphics: ' + (g.ok ? g.gpuName + (g.software ? ' (software drawing)' : '') : 'WebGL2 not available') + (g.version ? ' | ' + g.version : ''));
  if (g.limits) L.push('Limits: texture ' + g.limits.maxTexture + ', color attachments ' + g.limits.colorAttachments + ', texture units ' + g.limits.textureUnits + ', float colour buffer ' + (g.f32 ? '32 bit' : g.f16 ? '16 bit' : 'none'));
  if (c.cpu) L.push('Processor: ' + (c.cpu.threads || '?') + ' threads' + (c.cpu.memoryGB ? ', about ' + c.cpu.memoryGB + ' GB memory' : '') + ', workers ' + (c.cpu.workers ? 'yes' : 'no'));
  if (c.display) L.push('Screen: ' + c.display.screen.join(' x ') + ' at ' + c.display.dpr + 'x, ' + c.display.gamut + (c.display.hdr ? ', HDR' : '') + (R.refresh ? ', ' + R.refresh.hz + ' Hz' : ''));
  if (c.input) L.push('Controls: touch points ' + c.input.touchPoints + ', pointer ' + (c.input.coarsePointer ? 'coarse' : 'fine') + ', gamepads ' + c.input.pads.length);
  if (c.browser) L.push('Browser: ' + (c.browser.brands || c.browser.agent));
  L.push('');
  for (const t of R.tests || []) L.push((t.ok === true ? '[ok]   ' : t.ok === 'warn' ? '[warn] ' : '[FAIL] ') + t.label + ': ' + t.detail);
  if (R.points && R.points.length) { L.push('', 'Speed at several picture sizes (ms per frame):'); for (const p of R.points) L.push('  ' + Math.round(p.scale * 100) + ' %: ' + p.ms + ' ms (' + Math.round(p.fps) + ' fps)'); }
  if (R.rec) L.push('', 'Chosen: ' + R.rec.tier + ', starts at ' + Math.round(R.rec.scale * 100) + ' % sharpness' + (R.rec.maxPixels > 1.3e6 ? ', large picture' : '') + ', shadow map ' + R.rec.shadowSize);
  if (R.cpu && R.cpu.ok) L.push('', 'Photon tracing: ' + (R.cpu.single / 1000).toFixed(0) + ' k photons/s on one worker, ' + (R.cpu.total / 1000).toFixed(0) + ' k/s with ' + R.cpu.workers + ' workers' + (R.cpu.local ? ' (workers unavailable, ran in the page)' : ''));
  return L.join('\n');
};
})();
