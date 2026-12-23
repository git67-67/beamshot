// Worker message protocol, run through the same handler the page uses without workers.
const BS = require('./load').load();
let fails = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + info : '')); if (!cond) fails++; };
const msgs = [];
const handler = BS.makeWorkerHandler(m => msgs.push(m));
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const cfg = BS.cfgFromLibrary(BS.D.hw, 'Luminus SFT40 6500K', 'Convoy L21A/L21B 11mm', null);
  const plain = JSON.parse(JSON.stringify(Object.assign({}, cfg, { led: Object.assign({}, cfg.led, { spd: Array.from(cfg.led.spd) }) })));   /* as if it had gone through JSON */
  handler({ cmd: 'ff', id: 1, cfg: plain, steps: [20000, 150000], seed: 3 });
  await wait(1200);
  const ffs = msgs.filter(m => m.type === 'ff');
  ok('far field arrives in two stages', ffs.length === 2 && ffs[0].stage === 0 && ffs[1].final === true, ffs.map(m => m.ff.N).join(','));
  ok('far field has sane metrics', ffs[1].ff.efficiency > 0.5 && ffs[1].ff.fwhm > 5 && ffs[1].ff.fwhm < 20, 'eff ' + ffs[1].ff.efficiency.toFixed(3) + ' fwhm ' + ffs[1].ff.fwhm.toFixed(1));
  // a newer request cancels an older one
  msgs.length = 0;
  handler({ cmd: 'ff', id: 2, cfg: plain, steps: [400000, 800000], seed: 3 });
  handler({ cmd: 'ff', id: 3, cfg: plain, steps: [10000], seed: 3 });
  await wait(600);
  ok('older far-field request is dropped', msgs.every(m => m.id === 3) && msgs.length === 1, msgs.map(m => m.id).join(','));
  // render
  msgs.length = 0;
  const job = { flashlight: plain, scene: { key: 'wall' }, camera: { pos: [0, 1.6, 0], yaw: 0, pitch: 0, vfov: 40, W: 40, H: 24 }, light: { O: [0, 1.6, 0], fwd: [0, 0, 1], up: [0, 1, 0] }, seed: 5, maxDepth: 2 };
  handler({ cmd: 'render', id: 10, job, limit: 120000, snapMs: 200 });
  await wait(2500);
  const snaps = msgs.filter(m => m.type === 'snap');
  const last = snaps[snaps.length - 1];
  ok('render reports a final snapshot at the photon limit', last && !last.running && last.emitted >= 120000 && last.emitted < 160000, last ? last.emitted + ' photons, ' + snaps.length + ' snaps' : 'none');
  let tot = 0; for (let i = 0; i < last.accum.length; i++) tot += last.accum[i];
  ok('accumulation is non-empty and finite', tot > 0 && isFinite(tot), tot.toExponential(2));
  // pause / resume
  msgs.length = 0;
  handler({ cmd: 'go', id: 10, limit: 300000 });
  await wait(30); handler({ cmd: 'stop', id: 10 });
  const s1 = msgs.filter(m => m.type === 'snap'); const e1 = s1[s1.length - 1].emitted;
  await wait(300);
  ok('stop pauses the render', msgs.filter(m => m.type === 'snap').length === s1.length && e1 >= 120000, 'emitted ' + e1);
  handler({ cmd: 'go', id: 10, limit: 300000 });
  await wait(2500);
  const s2 = msgs.filter(m => m.type === 'snap'); const l2 = s2[s2.length - 1];
  ok('resume reaches the new limit', l2.emitted >= 300000 && !l2.running, l2.emitted + '');
  handler({ cmd: 'cancel' });
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall worker tests passed'); process.exit(fails ? 1 : 0);
})();
