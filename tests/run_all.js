#!/usr/bin/env node
/* Runs the engine tests one after another and prints one line for each.
     node tests/run_all.js             all tests (about two minutes)
     node tests/run_all.js --quick     the fast ones only (a few seconds)
     node tests/run_all.js --verbose   also print everything each test prints
   Exit code 0 when every test passed, 1 otherwise. The browser test is separate: npm run test:browser. */
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');

const QUICK = ['test_core.js', 'test_leds.js', 'test_post.js', 'test_optics.js'];
const quick = process.argv.includes('--quick'), verbose = process.argv.includes('--verbose');
const all = fs.readdirSync(__dirname).filter(f => /^test_.*\.js$/.test(f)).sort();
const files = quick ? all.filter(f => QUICK.includes(f)) : all;
if (!files.length) { console.error('no test files found in ' + __dirname); process.exit(1); }

let failed = 0;
const t0 = Date.now();
for (const f of files) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 10 * 60 * 1000 });
  const ok = r.status === 0, secs = ((Date.now() - t) / 1000).toFixed(1);
  console.log((ok ? 'ok      ' : 'FAILED  ') + f.padEnd(22) + secs.padStart(7) + ' s');
  const out = ((r.stdout || '') + (r.stderr || '') + (r.error ? '\n' + r.error.message : '')).split('\n');
  if (verbose) console.log(out.map(l => '    ' + l).join('\n'));
  else if (!ok) console.log(out.slice(-80).map(l => '    ' + l).join('\n'));
  if (!ok) failed++;
}
console.log('\n' + (failed ? failed + ' of ' + files.length + ' test files FAILED' : 'all ' + files.length + ' test files passed') + ' in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
process.exit(failed ? 1 : 0);
