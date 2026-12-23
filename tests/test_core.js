const BS = require('./load').load();
let fails = 0;
const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + info : '')); if (!cond) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const ill = BS.D.spd.illuminants;
// white points
let xy = BS.xyOf(ill.D65.v); ok('D65 xy', near(xy[0], 0.3127, 0.0008) && near(xy[1], 0.3290, 0.0008), xy.map(v => v.toFixed(4)).join(','));
xy = BS.xyOf(ill.E.v); ok('E xy', near(xy[0], 1 / 3, 0.002) && near(xy[1], 1 / 3, 0.002), xy.map(v => v.toFixed(4)).join(','));
xy = BS.xyOf(ill.A.v); ok('A xy', near(xy[0], 0.4476, 0.001) && near(xy[1], 0.4074, 0.001), xy.map(v => v.toFixed(4)).join(','));
// CCT
let c = BS.cctDuv(ill.D65.v); ok('D65 CCT ~6504', near(c.cct, 6504, 40), c.cct.toFixed(0) + ' duv ' + c.duv.toFixed(4));
c = BS.cctDuv(ill.A.v); ok('A CCT ~2856', near(c.cct, 2856, 25), c.cct.toFixed(0) + ' duv ' + c.duv.toFixed(4));
c = BS.cctDuv(BS.blackbody(4000)); ok('Planck 4000K CCT', near(c.cct, 4000, 10) && Math.abs(c.duv) < 1e-4, c.cct.toFixed(1) + ' duv ' + c.duv.toExponential(1));
c = BS.cctDuv(ill['F2'].v); ok('F2 CCT ~4230', near(c.cct, 4230, 60), c.cct.toFixed(0));
// CRI
let r = BS.cri(ill.A.v); ok('CRI of A = 100', near(r.ra, 100, 0.3), r.ra.toFixed(1));
r = BS.cri(ill.D65.v); ok('CRI of D65 = 100', near(r.ra, 100, 0.5), r.ra.toFixed(1));
r = BS.cri(ill.F2.v); ok('CRI of F2 ~64', near(r.ra, 64, 2.5), r.ra.toFixed(1));
r = BS.cri(ill.F7.v); ok('CRI of F7 ~90', near(r.ra, 90, 2.5), r.ra.toFixed(1));
r = BS.cri(ill.F11.v); ok('CRI of F11 ~83', near(r.ra, 83, 3), r.ra.toFixed(1));
// luminous efficacy of equal-energy-ish: 555nm monochromatic -> 683
const m = BS.gaussianSpec(555, 2); ok('LER of 555nm line ~683', near(BS.luminousEfficacyOfRadiation(m), 683, 12), BS.luminousEfficacyOfRadiation(m).toFixed(1));
// scotopic: V' peak, S/P of D65 ~ 2.4
ok('V prime peak near 505-510', BS.vprime[26] > 0.99 || BS.vprime[27] > 0.99, 'v(505)=' + BS.vprime[25].toFixed(3));
console.log('S/P D65', BS.scotopicRatio(ill.D65.v).toFixed(2), ' A', BS.scotopicRatio(ill.A.v).toFixed(2), ' (literature ~2.47, ~1.41)');
// pc LED generator
const l5000 = BS.pcLedForCct(5000); c = BS.cctDuv(l5000); ok('pcLED fit 5000K', near(c.cct, 5000, 60), c.cct.toFixed(0) + ' duv ' + c.duv.toFixed(4) + ' Ra ' + BS.cri(l5000).ra.toFixed(0));
// wavelength sampler reproduces the spectrum
const S = ill['LED-B4'].v, samp = BS.makeWavelengthSampler(S), rng = BS.makeRng(7), hist = new Float64Array(81), N = 400000;
for (let i = 0; i < N; i++) { const w = samp(rng(), rng()); hist[Math.round((w - 380) / 5)]++; }
let maxErr = 0, tot = BS.integrate(S) / 5; for (let i = 0; i < 81; i++) maxErr = Math.max(maxErr, Math.abs(hist[i] / N - S[i] / tot / 1) / Math.max(S[i] / tot, 0.004));
ok('wavelength sampler matches SPD', maxErr < 0.06, 'max rel err ' + maxErr.toFixed(3));
// resampling dense data
const nm = [], v = []; for (let w = 300; w <= 900; w += 1) { nm.push(w); v.push(Math.exp(-0.5 * Math.pow((w - 550) / 10, 2))); }
const rs = BS.specFromPairs(nm, v, 'zero'); ok('specFromPairs peak', near(rs[34], 1, 0.02), rs[34].toFixed(3));
const pt = BS.parseSpectrumText('# comment\nnm,value\n400, 0.5\n500; 1.0\n600\t0.25\n'); ok('parse text', pt.nm.length === 3 && pt.v[2] === 0.25);
console.log(fails ? fails + ' FAILED' : 'all core tests passed');
process.exit(fails ? 1 : 0);
