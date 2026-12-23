/* Every LED in the library must come with an explicit, labelled spectrum, and a spectrum labelled by colour temperature must have that colour temperature. */
const BS = require('./load').load();
let fails = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + info : '')); if (!cond) fails++; };
const KINDS = ['measured', 'blend', 'typical', 'modelled', 'assumed'];
const names = Object.keys(BS.D.hw.emitters), count = {};
let worst = 0, worstName = '';
for (const n of names) {
  const s = BS.defaultLedSpectrum(n);
  const good = s && s.v && s.v.length === 81 && Array.from(s.v).every(x => isFinite(x) && x >= 0) && Array.from(s.v).some(x => x > 0);
  ok(n + ': has a spectrum', !!good);
  ok(n + ': is labelled', KINDS.indexOf(s.kind) >= 0 && typeof s.note === 'string' && s.note.length > 10, s.kind);
  count[s.kind] = (count[s.kind] || 0) + 1;
  const m = /(\d{4})\s*K\b/.exec(n);
  if (m && (s.kind === 'typical' || s.kind === 'blend' || s.kind === 'measured')) {
    const cct = BS.cctDuv(s.v).cct, rel = Math.abs(cct - +m[1]) / +m[1];
    if (rel > worst) { worst = rel; worstName = n + ' ' + Math.round(cct) + ' K'; }
    ok(n + ': colour temperature matches the name', rel < 0.12, Math.round(cct) + ' K vs ' + m[1] + ' K');
  }
}
console.log('LEDs: ' + names.length + '  kinds: ' + JSON.stringify(count) + '  worst CCT mismatch ' + (100 * worst).toFixed(1) + '% (' + worstName + ')');
ok('no LED is left without a label', Object.values(count).reduce((a, b) => a + b, 0) === names.length);
if (fails) { console.log(fails + ' FAILED'); process.exit(1); } else console.log('all LED spectrum tests passed');
