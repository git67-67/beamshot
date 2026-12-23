#!/usr/bin/env node
/* Lists every control in the page: for each tab the panels, fields, buttons and readouts with their label, unit, type, range, default and hint.
     node tests/browser/inventory.js > docs/ui-inventory.json
   The documentation check (npm run docs:check) uses the same function to see which labels the manual does not mention yet.
   Needs the built page (npm run build) and Playwright. */
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');

const TABS = ['play', 'lights', 'spectra', 'render', 'hardware', 'about'];

/* runs inside the page: returns the controls of one tab panel */
function collectInPage(tab) {
  const root = document.getElementById('tab-' + tab);
  const txt = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const out = [];
  const ctxOf = el => {
    const chain = [];
    for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
      if (p.matches('details.panel')) { const s = p.querySelector(':scope > summary'); if (s) chain.unshift(txt(s).replace(txt(s.querySelector('.hint')), '').trim()); }
      else if (p.matches('section.panel')) { const h = p.querySelector(':scope > header h2'); if (h) chain.unshift(txt(h)); }
      else if (p.matches('details') ) { const s = p.querySelector(':scope > summary'); if (s) chain.unshift(txt(s)); }
    }
    return chain;
  };
  const sel = 'h2, h3, summary, .field, .seg, button, th, .stat, .chip, .kv > *, label.chk';
  const seen = new Set();
  root.querySelectorAll(sel).forEach(el => {
    if (seen.has(el)) return; seen.add(el);
    const rec = { ctx: ctxOf(el), hidden: !!el.closest('[hidden]:not(#tab-' + tab + ')') };
    if (el.matches('.field')) {
      const c = el.querySelector('input, select, textarea'); if (!c) return;
      const lab = el.querySelector('label'); const u = lab && lab.querySelector('.u');
      let label = lab ? txt(lab) : ''; if (u && label.endsWith(txt(u))) label = label.slice(0, label.length - txt(u).length).trim();   /* the unit is the end of the label text */
      rec.kind = 'field'; rec.label = label; rec.unit = u ? txt(u) : '';
      rec.type = c.tagName === 'SELECT' ? 'select' : (c.type || c.tagName.toLowerCase());
      if (rec.type === 'number' || rec.type === 'range') { rec.min = c.min === '' ? null : +c.min; rec.max = c.max === '' ? null : +c.max; rec.step = c.step || null; }
      if (rec.type === 'checkbox') rec.value = c.checked; else if (rec.type !== 'file') rec.value = c.value;
      if (rec.type === 'select') rec.options = Array.from(c.options).map(o => o.value === o.textContent ? o.textContent : o.value + ' = ' + o.textContent);
      if (el.title) rec.title = el.title; else if (c.title) rec.title = c.title;
      const lc = el.closest('label.chk'); if (lc) rec.kind = 'checkbox';
    } else if (el.matches('label.chk')) {
      const c = el.querySelector('input'); if (!c || el.closest('.field:not(.chk)')) return;
      rec.kind = 'checkbox'; rec.label = txt(el); rec.value = c.checked; if (el.title) rec.title = el.title;
    } else if (el.matches('.seg')) {
      rec.kind = 'choice'; rec.options = Array.from(el.querySelectorAll('button')).map(b => txt(b)); rec.value = txt(el.querySelector('button[aria-pressed="true"]'));
      const prev = el.previousElementSibling || el.parentElement; rec.label = txt(prev && prev !== el ? prev.querySelector('label, .muted') || prev : '').slice(0, 60);
    } else if (el.matches('button')) {
      if (el.closest('.seg') || el.closest('#tabs')) return;
      rec.kind = 'button'; rec.label = txt(el) || el.getAttribute('aria-label') || ''; if (el.title) rec.title = el.title;
    } else if (el.matches('summary')) {
      rec.kind = 'section'; rec.label = txt(el); const hint = el.querySelector('.hint'); if (hint) { rec.hint = txt(hint); rec.label = rec.label.replace(rec.hint, '').trim(); }
    } else if (el.matches('h2, h3')) {
      rec.kind = el.tagName.toLowerCase(); rec.label = txt(el);
    } else if (el.matches('th')) {
      rec.kind = 'column'; rec.label = txt(el);
    } else {
      rec.kind = 'readout'; rec.label = txt(el).slice(0, 80);
    }
    if (rec.label || rec.kind === 'choice') out.push(rec);
  });
  return out;
}

async function collect(page) {
  const result = {};
  for (const t of TABS) {
    await page.evaluate(t => window.BeamShot.UI.showTab(t), t);
    await page.waitForTimeout(700);
    result[t] = await page.evaluate(collectInPage, t);
  }
  return result;
}
module.exports = { collect, TABS };

if (require.main === module) (async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright is not installed. Run: npm install && npx playwright install chromium'); process.exit(2); }
  const FILE = path.resolve(__dirname, '..', '..', 'dist', 'BeamShot.html');
  if (!fs.existsSync(FILE)) { console.error('dist/BeamShot.html is missing. Run: npm run build'); process.exit(2); }
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.goto(pathToFileURL(FILE).href);
    await page.waitForFunction(() => { const B = window.BeamShot; return B && B.UI && B.UI.aim && ((B.UI.aim.running && !B.UI.aim.tuneBusy) || B.UI.aim.failed); }, null, { timeout: 120000 });
    process.stdout.write(JSON.stringify(await collect(page), null, 1) + '\n');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
