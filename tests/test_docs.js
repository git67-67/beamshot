/* The documentation must stay true. This test checks the written documents against the code:
     - docs/API.md is up to date (it is made by tools/gen_api.js from the code),
     - every name, path and link in the documents exists (BS.x, UI.x, BSGL.x, BSHW.x, file paths, snake_case and camelCase names, relative links),
     - no [CHECK ...] marker is left,
     - every file of src, build, tools, tests and .github/workflows is on the map in docs/DEVELOPER.md,
     - every document in docs is listed in the index docs/README.md,
     - every npm script is explained in docs/DEVELOPER.md,
     - every tab of the page has its chapter in the manual (the table CHAPTER in src/ui/ui_help.js).
   The browser part, which compares every control on the screen with the manual, is a separate script: npm run docs:check. */
const assert = require('assert'), fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const { convert } = require('../build/md.js');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const exists = f => fs.existsSync(path.join(ROOT, f));
let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log('ok      ' + name); }
  catch (e) { failed++; console.log('FAILED  ' + name + '\n        ' + String(e.message).split('\n').join('\n        ')); }
};
const none = (problems, what) => assert.ok(problems.length === 0, what + ':\n  - ' + problems.join('\n  - '));

const BS = require('./load').load();

function walk(dir) {
  let out = [];
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', '_site', 'test-output'].includes(e.name)) continue;
    const rel = dir ? dir + '/' + e.name : e.name;
    if (e.isDirectory()) out = out.concat(walk(rel)); else out.push(rel);
  }
  return out;
}
const repoFiles = walk('');
const code = repoFiles.filter(f => /\.(js|json|html|css|py|yml|yaml)$/.test(f) && !f.startsWith('docs/') && fs.statSync(path.join(ROOT, f)).size < 4e6).map(read).join('\n');

/* the names of the interface, graphics and hardware parts that docs/API.md lists (it is made from the code and checked below) */
const apiNames = new Set();
for (const m of read('docs/API.md').matchAll(/`((?:UI|BSGL|BSHW)\.[A-Za-z_][\w.]*)/g)) {
  const parts = m[1].split('.'); for (let i = 2; i <= parts.length; i++) apiNames.add(parts.slice(0, i).join('.'));
}
const apiList = [...apiNames];

/* every problem of one document: names, paths, links, markers */
function problemsOf(file) {
  const md = read(file), dir = path.dirname(file), bad = [];
  const uniq = (re, g) => [...new Set([...md.matchAll(re)].map(m => m[g === undefined ? 0 : g]))];
  for (const m of uniq(/\bBS\.([A-Za-z_][A-Za-z_0-9]*)(\*?)/g, 0).map(s => /^BS\.([A-Za-z_][A-Za-z_0-9]*)(\*?)$/.exec(s))) {
    const n = m[1];
    if (m[2] ? !Object.keys(BS).some(k => k.startsWith(n)) : !(n in BS)) bad.push('BS.' + n + m[2] + ' is not an export of the engine');
  }
  for (const s of uniq(/\b(?:UI|BSGL|BSHW)\.[A-Za-z_][A-Za-z_0-9]*\*?/g)) {
    const star = s.endsWith('*'), n = star ? s.slice(0, -1) : s;
    const known = star ? apiList.some(a => a.startsWith(n)) || code.includes(n) : apiNames.has(n) || code.includes(n);
    if (!known) bad.push(s + ' is not found in the code or in docs/API.md');
  }
  for (const n of uniq(/`((?:src|build|tools|tests|docs|\.github|assets|LICENSES)\/[^`\s*<>]*|(?:README|NOTICE|LICENSE|CONTRIBUTING)(?:\.md)?|package\.json)`/g, 1)) {
    const p = n.replace(/#.*$/, '').replace(/\/$/, '');
    if (!exists(p)) bad.push('the path ' + n + ' does not exist');
  }
  for (const n of uniq(/`([a-z][a-z0-9]*(?:_[a-z0-9]+)+)`/g, 1)) if (!new RegExp('\\b' + n + '\\b').test(code)) bad.push('the name ' + n + ' is not in the code');
  for (const t of uniq(/`([A-Za-z_][\w.]*)(?:\(\))?`/g, 1)) {
    const last = t.split('.').pop();
    if (!(/[a-z][A-Z]/.test(last) || t.includes('.')) || /^(BS|UI|BSGL|BSHW)\b/.test(t) || /^(src|build|tools|tests|docs)\./.test(t) || /\.(js|md|json|html|css|yml|py|zip|png|jpg|f32|hdr|csv)$/.test(t)) continue;
    if (!new RegExp('\\b' + last + '\\b').test(code)) bad.push('the identifier ' + t + ' is not in the code');
  }
  for (const m of md.matchAll(/\]\(([^)\s]+)\)/g)) {
    const u = m[1]; if (/^(https?:|mailto:|#)/.test(u)) continue;
    if (!fs.existsSync(path.resolve(path.join(ROOT, dir), u.replace(/#.*$/, '')))) bad.push('the link ' + u + ' leads nowhere');
  }
  if (/\[CHECK/.test(md.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, ''))) bad.push('a [CHECK ...] marker is left');   /* a marker inside code quotes is only an example */
  return bad;
}

const docFiles = repoFiles.filter(f => /^docs\/[^/]+\.md$/.test(f) && f !== 'docs/API.md').concat(['README.md', 'CONTRIBUTING.md'].filter(exists));   /* NOTICE.md names files of the other two projects, so it is not checked */

test('docs/API.md is up to date with the code (node tools/gen_api.js writes it)', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'gen_api.js'), '--check'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, (r.stdout + r.stderr).trim());
});

for (const f of docFiles) {
  test('every name, path and link in ' + f + ' exists', () => none(problemsOf(f), f));
}

test('every file of the repository is on the map in docs/DEVELOPER.md', () => {
  const dev = read('docs/DEVELOPER.md');
  const files = repoFiles.filter(f => /^(src|build|tools|tests|\.github\/workflows)\//.test(f));
  none(files.filter(f => !dev.includes('`' + f + '`')).map(f => f + ' is not on the map'), 'files without an entry');
});

test('every document in docs is listed in the index docs/README.md', () => {
  const idx = read('docs/README.md');
  none(repoFiles.filter(f => /^docs\/[^/]+\.md$/.test(f) && f !== 'docs/README.md').filter(f => !idx.includes(path.basename(f))).map(f => f + ' is not in the index'), 'documents without an entry');
});

test('every npm script is explained in docs/DEVELOPER.md', () => {
  const dev = read('docs/DEVELOPER.md'), scripts = Object.keys(JSON.parse(read('package.json')).scripts);
  none(scripts.filter(s => !(s === 'test' ? dev.includes('npm test') : dev.includes('npm run ' + s))).map(s => 'npm script ' + s + ' is not explained'), 'scripts');
});

test('every tab has its chapter in the manual (CHAPTER in src/ui/ui_help.js)', () => {
  const m = /const CHAPTER = (\{[^}]*\})/.exec(read('src/ui/ui_help.js')); assert.ok(m, 'the table CHAPTER was not found');
  const chapters = new Function('return ' + m[1])(), html = convert(read('docs/MANUAL.md')).html;
  none(Object.keys(chapters).filter(t => !html.includes('id="' + chapters[t] + '"')).map(t => 'the tab ' + t + ' points to the chapter ' + chapters[t] + ', which the manual does not have'), 'chapters');
});

if (failed) { console.log('\n' + failed + ' documentation test(s) failed'); process.exit(1); }
console.log('\nall documentation tests passed');
