/* BeamShot engine, part 7: the message handler that runs in a Web Worker (or, when workers are unavailable, in the page itself).
 * Messages in:  {cmd:'ff', id, cfg, steps:[photons...], seed}          far-field of a flashlight, refined in stages
 *               {cmd:'render', id, job, limit, snapMs}                 start a light-tracing render (fresh accumulation)
 *               {cmd:'go', id, limit}  /  {cmd:'stop', id}             continue to a photon limit / pause and report
 *               {cmd:'cancel'}                                         drop whatever is running
 * Messages out: {type:'ready'}, {type:'ff', id, stage, final, ff}, {type:'snap', id, accum, emitted, exited, hits, connected, elapsed, running} */
(function (BS) {
'use strict';
const now = () => (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

/* typed arrays survive structured cloning but not JSON; accept plain arrays as well */
BS.reviveCfg = function (cfg) {
  const fix = o => (o && Array.isArray(o)) ? Float64Array.from(o) : o;
  if (cfg.led) cfg.led.spd = fix(cfg.led.spd);
  if (cfg.lens && cfg.lens.spectrum) cfg.lens.spectrum = fix(cfg.lens.spectrum);
  if (cfg.reflector && cfg.reflector.coating && cfg.reflector.coating.spectrum) cfg.reflector.coating.spectrum = fix(cfg.reflector.coating.spectrum);
  return cfg;
};

/* the message handler of a worker (and of the in-page fallback); post sends the answers back */
BS.makeWorkerHandler = function (post) {
  if (!BS.D && typeof BS_DATA !== 'undefined') BS.setData(BS_DATA);
  const cur = { ff: 0, render: 0, ctx: null, running: false, limit: 0, t0: 0, tAcc: 0, lastSnap: 0, snapMs: 1500, lastEmitted: -1, batch: 20000, rid: 0 };
  function snapshot(id, running) {
    const c = cur.ctx; if (!c) return;
    const copy = c.accum.slice();                      /* the live buffer keeps accumulating */
    post({ type: 'snap', id, accum: copy, emitted: c.stats.emitted, exited: c.stats.exited, hits: c.stats.hits, connected: c.stats.connected, elapsed: cur.tAcc + (cur.running ? now() - cur.t0 : 0) / 1000, running }, [copy.buffer]);
    cur.lastSnap = now(); cur.lastEmitted = c.stats.emitted;
  }
  function loop(id, rid) {
    if (!cur.running || cur.render !== id || cur.rid !== rid) return;
    const c = cur.ctx, t0 = now();
    const n = Math.max(1000, Math.min(cur.limit - c.stats.emitted, cur.batch));
    if (n <= 0 || c.stats.emitted >= cur.limit) { finish(id); return; }
    BS.runBatch(c, n);
    const dt = now() - t0;
    cur.batch = Math.max(2000, Math.min(400000, Math.round(cur.batch * (120 / Math.max(10, dt)))));      /* aim for ~120 ms slices */
    if (now() - cur.lastSnap >= cur.snapMs) snapshot(id, true);
    setTimeout(() => loop(id, rid), 0);
  }
  function finish(id) {
    if (cur.running) { cur.tAcc += (now() - cur.t0) / 1000; cur.running = false; }
    snapshot(id, false);
  }
  function farTick(id, acc, steps, si) {
    if (cur.ff !== id) return;
    const t0 = now(), target = steps[si];
    while (acc.emitted < target && now() - t0 < 60) acc.run(Math.min(20000, target - acc.emitted));
    if (acc.emitted >= target) {
      const ff = acc.result();
      post({ type: 'ff', id, stage: si, final: si === steps.length - 1, ff }, [ff.map.buffer]);
      si++; if (si >= steps.length) return;
    }
    setTimeout(() => farTick(id, acc, steps, si), 0);
  }
  return function (m) {
    if (m.cmd === 'ff') {
      cur.ff = m.id;
      try { const fl = BS.buildFlashlight(BS.reviveCfg(m.cfg)); farTick(m.id, BS.makeFarField(fl, m.seed || 7), m.steps, 0); }
      catch (err) { post({ type: 'error', id: m.id, message: String(err && err.message || err) }); }
    } else if (m.cmd === 'render') {
      cur.ff = 0; cur.render = m.id; cur.rid++; cur.running = false;
      try {
        m.job.flashlight = BS.reviveCfg(m.job.flashlight);
        cur.ctx = BS.makeRenderContext(m.job);
        cur.limit = m.limit || Infinity; cur.snapMs = m.snapMs || 1500; cur.tAcc = 0; cur.batch = 20000; cur.lastSnap = now(); cur.t0 = now(); cur.running = true;
        post({ type: 'started', id: m.id, warnings: cur.ctx.fl.warnings || [] });
        loop(m.id, cur.rid);
      } catch (err) { post({ type: 'error', id: m.id, message: String(err && err.message || err) }); }
    } else if (m.cmd === 'go') {
      if (!cur.ctx || cur.render !== m.id) return;
      cur.limit = m.limit || Infinity;
      if (!cur.running) { cur.running = true; cur.t0 = now(); cur.rid++; cur.lastSnap = now(); loop(m.id, cur.rid); }
    } else if (m.cmd === 'stop') {
      if (cur.ctx && cur.render === m.id) { cur.rid++; finish(m.id); }
    } else if (m.cmd === 'cancel') {
      cur.ff = 0; cur.render = 0; cur.running = false; cur.rid++; cur.ctx = null;
    }
  };
};

/* install in a real worker */
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
  const handler = BS.makeWorkerHandler((msg, transfer) => self.postMessage(msg, transfer || []));
  self.onmessage = e => handler(e.data);
  self.postMessage({ type: 'ready' });
}
})(BS);
