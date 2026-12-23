#!/usr/bin/env node
/* Browser smoke test. Opens dist/BeamShot.html in Chromium and checks that
     - the page starts (with WebGL2 the live view runs; without it the page says so and the other tabs still work),
     - every tab opens and has content,
     - nothing logs an error,
     - nothing scrolls sideways at phone width,
     - in the Play tab all six lights get a beam model and the light meter shows a reading,
     - the Help tab shows the manual: the "?" button opens the chapter of the tab you are on, every link leads somewhere, search works,
     - the source link is there when the page was built by GitHub Actions.
   Needs the built page (npm run build) and Playwright (npm install, then npx playwright install chromium).
   Set SMOKE_SHOTS=some/folder to also save a screenshot of each tab. Exit code 0 means everything passed. */
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(2);
}
const FILE = path.resolve(__dirname, '..', '..', 'dist', 'BeamShot.html');
if (!fs.existsSync(FILE)) { console.error('dist/BeamShot.html is missing. Run: npm run build'); process.exit(2); }
const SHOTS = process.env.SMOKE_SHOTS ? path.resolve(process.env.SMOKE_SHOTS) : '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const TABS = ['play', 'lights', 'spectra', 'render', 'hardware', 'help', 'about'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const check = (name, cond, info) => { console.log((cond ? 'ok      ' : 'FAILED  ') + name + (info ? '   ' + info : '')); if (!cond) bad++; };
const until = async (fn, ms, step = 250) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return v; await sleep(step); } };

(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, colorScheme: 'dark' });
    const page = await ctx.newPage();
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());      /* the web fonts are optional; keep the test independent of the network */
    page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|net::ERR/.test(m.text())) errors.push('console.error: ' + m.text().slice(0, 300)); });
    page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message).slice(0, 500)));
    await page.goto(pathToFileURL(FILE).href);

    /* 1. start: the live view is running (WebGL2 found) or it has said that it cannot run */
    const state = () => page.evaluate(() => {
      const B = window.BeamShot; if (!B || !B.UI || !B.UI.aim) return null;
      const A = B.UI.aim; return { running: !!A.running, busy: !!A.tuneBusy, failed: !!A.failed, ready: !!A.ready };
    });
    const st = await until(async () => { const s = await state(); return s && ((s.running && !s.busy) || s.failed) ? s : null; }, 120000);
    check('the page starts', !!st, JSON.stringify(st || await state()));
    const gl = !!st && st.running && !st.failed;
    console.log('        WebGL2 live view: ' + (gl ? 'running' : 'not available here (the page shows its fallback)'));

    /* 2. every tab opens and has content */
    for (const t of TABS) {
      await page.evaluate(t => window.BeamShot.UI.showTab(t), t);
      await sleep(600);
      const info = await page.evaluate(t => { const p = document.getElementById('tab-' + t); return { found: !!p, shown: !!p && !p.hidden, chars: p ? p.innerText.length : 0 }; }, t);
      check('tab "' + t + '" opens with content', info.found && info.shown && info.chars > 40, info.chars + ' characters');
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'tab_' + t + '.png') });
    }

    /* 3. nothing scrolls sideways at phone width */
    await page.setViewportSize({ width: 400, height: 800 });
    for (const t of TABS) {
      await page.evaluate(t => window.BeamShot.UI.showTab(t), t);
      await sleep(500);
      const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      check('tab "' + t + '" fits a 400 px wide screen', w.sw <= w.cw + 1, 'content ' + w.sw + ' px, window ' + w.cw + ' px');
    }
    await page.setViewportSize({ width: 1100, height: 800 });

    /* 4. Play: beam models for all six lights, and a reading on the light meter */
    if (gl) {
      await page.evaluate(() => window.BeamShot.UI.showTab('play'));
      const models = await until(() => page.evaluate(() => window.BeamShot.UI.slots.every(s => !!s.model)), 180000, 500);
      check('all six lights get a beam model', !!models);
      const before = await page.evaluate(() => window.BeamShot.UI.active);
      await page.keyboard.press('3'); await sleep(400);
      const after = await page.evaluate(() => window.BeamShot.UI.active);
      await page.keyboard.press('1'); await sleep(400);
      check('keys 1 to 6 switch the flashlight', after !== before, 'light ' + before + ' to ' + after);
      const lux = await until(() => page.evaluate(() => { const b = document.querySelector('.lxrow b'); return b && /^[0-9]/.test(b.textContent.trim()) ? b.textContent.trim() : ''; }), 60000, 500);
      check('the light meter shows a reading', !!lux, lux ? lux + ' lx' : '');
    }

    /* 5. Help: the manual is there, the "?" button opens the chapter of the tab you are on, links lead somewhere, search works */
    await page.evaluate(() => window.BeamShot.UI.showTab('lights'));
    await sleep(300);
    await page.click('.helpbtn');
    await sleep(800);
    const hp = await page.evaluate(() => {
      const ch = document.getElementById('the-lights-tab');
      return { cur: window.BeamShot.UI.current, chapters: document.querySelectorAll('.help-doc section.help-ch').length, sections: document.querySelectorAll('.help-doc section.help-sec').length,
        top: ch ? Math.round(ch.getBoundingClientRect().top) : null,
        broken: Array.from(document.querySelectorAll('.help a[href^="#"]')).filter(a => !document.getElementById(a.getAttribute('href').slice(1))).length };
    });
    check('the "?" button opens the manual at the chapter of the tab you are on', hp.cur === 'help' && hp.top !== null && hp.top >= 0 && hp.top < 200, 'tab ' + hp.cur + ', chapter top ' + hp.top + ' px');
    check('the manual has its chapters and sections', hp.chapters >= 10 && hp.sections >= 40, hp.chapters + ' chapters, ' + hp.sections + ' sections');
    check('every link in the manual and its contents list leads somewhere', hp.broken === 0, hp.broken + ' broken');
    const searchState = () => page.evaluate(() => ({ shown: Array.from(document.querySelectorAll('.help-doc section.help-sec')).filter(e => !e.hidden).length, marks: document.querySelectorAll('mark.help-mark').length, hidden: document.querySelectorAll('.help-doc [hidden]').length }));
    await page.fill('#help-search', 'orange peel'); await sleep(500);
    const s1 = await searchState();
    check('searching the manual finds and marks the words', s1.shown > 0 && s1.marks > 0, s1.shown + ' sections, ' + s1.marks + ' marks');
    await page.fill('#help-search', 'zzzqqxx'); await sleep(500);
    const s2 = await searchState();
    check('searching for nonsense shows nothing', s2.shown === 0 && s2.marks === 0);
    await page.fill('#help-search', ''); await sleep(500);
    const s3 = await searchState();
    check('clearing the search shows the whole manual again', s3.hidden === 0 && s3.marks === 0);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'help_manual.png') });

    /* 6. source link (only when the page was built by GitHub Actions) */
    const link = await page.evaluate(() => { const a = document.getElementById('source-link'); return { src: (window.BS_BUILD || {}).source || '', shown: !!a && !a.hidden, href: a ? a.getAttribute('href') : '' }; });
    if (link.src) check('the footer links to the source repository', link.shown && link.href === link.src, link.href);
    else check('no source link when the page is not built by GitHub Actions', !link.shown);

    check('no errors in the console or the page', errors.length === 0, errors.join(' | '));
  } catch (e) {
    console.log('FAILED  the test itself stopped: ' + (e && e.stack || e)); bad++;
  } finally {
    await browser.close();
  }
  console.log('\n' + (bad ? bad + ' check(s) FAILED' : 'all checks passed'));
  process.exit(bad ? 1 : 0);
})();
