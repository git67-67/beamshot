#!/usr/bin/env node
/* Checks the manual (docs/MANUAL.md) against the real page. Run it with: npm run docs:check
     1. Every control that has a name on the screen (input, check box, button, choice, section title, table column, panel heading)
        must be named in the manual. This is how a new control that nobody described gets found.
     2. Every term the manual writes in bold (up to six words) is looked for on the screen (text, tooltip, label, option) and in the text of the
        interface code, because some controls only appear in some situations. A term that is found nowhere is listed for a person to look at.
        Most of them are lead-in words of the manual, not names, so this list does not change the exit code. A renamed control shows up here.
        Words on the short list NOT_NAMES below are not listed.
   Names that contain digits (the names of the six lights, readings) change while the page runs and are skipped. --verbose lists them.
   Exit code 0: every name is in the manual. 1: a name is missing from the manual. 2: the built page or Playwright is not there.
   Needs the built page (npm run build) and Playwright (npm install, then npx playwright install chromium). */
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright is not installed. Run: npm install && npx playwright install chromium'); process.exit(2); }
const { collect } = require('./inventory.js');

const ROOT = path.resolve(__dirname, '..', '..');
const FILE = path.join(ROOT, 'dist', 'BeamShot.html');
if (!fs.existsSync(FILE)) { console.error('dist/BeamShot.html is missing. Run: npm run build'); process.exit(2); }
const verbose = process.argv.includes('--verbose');

/* Bold words in the manual that are emphasis, not names on the screen. Add a word here only when it really is not a name. */
const NOT_NAMES = new Set([
]);

const clean = s => s.replace(/[`*_]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const norm = s => clean(s).replace(/[:…]+$/g, '').replace(/\.\.\.$/, '').trim();
const dynamic = s => /\d/.test(s) || !/[a-z]/.test(s);   /* names with digits change while the page runs; a name with no letter is a symbol such as an arrow */

(async () => {
  const manualText = fs.readFileSync(path.join(ROOT, 'docs', 'MANUAL.md'), 'utf8');
  const manual = clean(manualText);
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  let inv, screen;
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.goto(pathToFileURL(FILE).href);
    await page.waitForFunction(() => { const B = window.BeamShot; return B && B.UI && B.UI.aim && ((B.UI.aim.running && !B.UI.aim.tuneBusy) || B.UI.aim.failed); }, null, { timeout: 120000 });
    inv = await collect(page);
    /* everything that can be read on the screen, outside the Help tab (which holds the manual itself) */
    screen = await page.evaluate(() => {
      const root = document.body.cloneNode(true), help = root.querySelector('#tab-help'); if (help) help.remove();
      root.querySelectorAll('script, style, noscript, template').forEach(e => e.remove());   /* the page's own code is text too, and must not count */
      const parts = [root.textContent];
      root.querySelectorAll('[aria-label],[title],[placeholder]').forEach(e => { for (const a of ['aria-label', 'title', 'placeholder']) { const v = e.getAttribute(a); if (v) parts.push(v); } });
      root.querySelectorAll('option').forEach(o => parts.push(o.textContent));
      return parts.join('\n');
    });
  } finally { await browser.close(); }

  /* 1. screen -> manual */
  const missing = [], skipped = []; let checked = 0;
  for (const tab in inv) for (const r of inv[tab]) {
    if (r.kind === 'readout') continue;
    for (const raw of (r.kind === 'choice' ? (r.options || []) : [r.label])) {
      const n = norm(raw || ''); if (!n) continue;
      if (dynamic(n)) { skipped.push(tab + ': ' + raw); continue; }
      checked++;
      if (!manual.includes(n)) missing.push(tab + ' / ' + r.kind + ': ' + raw + (r.ctx && r.ctx.length ? '   [' + r.ctx.join(' > ') + ']' : ''));
    }
  }
  /* 2. manual -> screen */
  const bold = new Set(); let m; const re = /\*\*([^*\n]+?)\*\*/g;
  while ((m = re.exec(manualText))) bold.add(m[1].trim());
  const code = ['src/ui', 'src/gl'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => /\.(js|html)$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, d, f), 'utf8'))).join('\n');
  const onScreen = clean(screen + '\n' + code), stale = []; let boldChecked = 0;
  for (const b of bold) {
    const n = norm(b); if (!n || n.split(' ').length > 6 || NOT_NAMES.has(n) || /[.!?]$/.test(b.trim())) continue;   /* a bold sentence is emphasis, not a name */
    boldChecked++;
    if (!onScreen.includes(n)) stale.push(b);
  }

  console.log('Names on the screen checked against the manual: ' + checked + ', missing: ' + missing.length + ' (' + skipped.length + ' skipped because the name has digits).');
  missing.forEach(x => console.log('  MISSING in the manual  ' + x));
  console.log('Bold terms of the manual looked for on the screen and in the interface code: ' + boldChecked + ', found nowhere: ' + stale.length + (stale.length ? ' (to look at, not an error)' : '') + '.');
  stale.forEach(x => console.log('  not found  ' + x));
  if (verbose) skipped.forEach(x => console.log('  skipped  ' + x));
  process.exit(missing.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
