/* The Markdown converter behind the Help tab (build/md.js): structure, escaping, lists, tables, links, and the real manual. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { convert, inline, slug } = require('../build/md.js');

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log('ok      ' + name); }
  catch (e) { failed++; console.log('FAILED  ' + name + '\n        ' + String(e.message).split('\n').join('\n        ')); }
};
const has = (html, text) => assert.ok(html.includes(text), 'expected to find: ' + text + '\nin: ' + html);
const lacks = (html, text) => assert.ok(!html.includes(text), 'expected NOT to find: ' + text + '\nin: ' + html);

test('headings become chapters and sections with ids', () => {
  const { html, headings } = convert('# Manual\n\nfront\n\n## The Play tab\n\nintro text\n\n### What it is\n\nbody\n\n#### Sub part\n\nmore\n\n### What it is\n\nagain\n\n## Next chapter\n');
  has(html, '<h1 class="help-title" id="manual">Manual</h1>');
  has(html, '<section class="help-ch" id="the-play-tab"><h2>The Play tab</h2>');
  has(html, '<div class="help-intro">');
  has(html, '<section class="help-sec" id="the-play-tab--what-it-is"><h3>What it is</h3>');
  has(html, '<h4 id="the-play-tab--what-it-is--sub-part">Sub part</h4>');
  has(html, 'id="the-play-tab--what-it-is-2"');             /* a repeated title gets -2 */
  has(html, '<section class="help-ch" id="next-chapter">');
  assert.strictEqual((html.match(/<section/g) || []).length, (html.match(/<\/section>/g) || []).length, 'sections are balanced');
  assert.strictEqual((html.match(/<div class="help-intro">/g) || []).length, (html.match(/<\/div>/g) || []).length, 'divs are balanced');
  assert.deepStrictEqual(headings.map(h => h.level), [1, 2, 3, 4, 3, 2]);
  assert.strictEqual(new Set(headings.map(h => h.id)).size, headings.length, 'ids are unique');
});

test('text is escaped, nothing can add markup', () => {
  const { html } = convert('## A\n\nhello <script>alert(1)</script> & "quotes" <!-- x -->\n\n```\n</script><b>x</b>\n```\n');
  lacks(html, '<script'); lacks(html, '</script'); lacks(html, '<!--'); lacks(html, '<b>');
  has(html, '&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quotes&quot;');
});

test('inline marks', () => {
  assert.strictEqual(inline('**bold** and *italic* and `a<b`'), '<strong>bold</strong> and <em>italic</em> and <code>a&lt;b</code>');
  assert.strictEqual(inline('2 * 3 * 4 and a*b*c'), '2 * 3 * 4 and a*b*c');
  assert.strictEqual(inline('**`code` in bold**'), '<strong><code>code</code> in bold</strong>');
  assert.strictEqual(inline('`**not bold**`'), '<code>**not bold**</code>');
  assert.strictEqual(slug('The `Play` tab: 5 µm'), 'the-play-tab-5-m');
});

test('links: https opens in a new tab, #anchor stays inside, everything else loses its link', () => {
  has(inline('[x](https://example.com/a?b=1&c=2)'), '<a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">x</a>');
  has(inline('[x](#the-play-tab)'), '<a href="#the-play-tab" data-help-link>x</a>');
  assert.strictEqual(inline('[x](docs/ENGINE.md)'), 'x');
  assert.strictEqual(inline('[x](javascript:alert(1))'), 'x');
  assert.strictEqual(inline('[x](data:text/html,hi)'), 'x');
});

test('bullet and numbered lists, nested', () => {
  const { html } = convert('- one\n- two\n  - two a\n  - two b\n- three\n\n1. first\n2. second\n   - note under second\n3. third\n');
  has(html, '<ul><li>one</li><li>two<ul><li>two a</li><li>two b</li></ul></li><li>three</li></ul>');
  has(html, '<ol><li>first</li><li>second<ul><li>note under second</li></ul></li><li>third</li></ol>');
});

test('list items with several paragraphs, code and lazy lines', () => {
  const { html } = convert('1. Step one\n   continues here\n\n   second paragraph\n2. Step two\n\n   ```\n   a < b\n   ```\n');
  has(html, '<li><p>Step one continues here</p><p>second paragraph</p></li>');
  has(html, '<pre><code>a &lt; b</code></pre>');
  has(html, '<ol start="1">'.replace(' start="1"', ''));
});

test('a numbered list that does not start at 1 keeps its number', () => {
  has(convert('3. three\n4. four\n').html, '<ol start="3">');
});

test('a list ends at a heading, a table or a blank line plus text', () => {
  const { html } = convert('## A\n\n- a\n- b\n\ntext after\n\n- c\n### B\n');
  has(html.replace(/\n/g, ''), '<ul><li>a</li><li>b</li></ul><p>text after</p><ul><li>c</li></ul>');
  has(html, '<section class="help-sec" id="a--b"><h3>B</h3>');
});

test('tables: header, alignment, escaped bar, inline marks, short rows', () => {
  const { html } = convert('| Control | Unit | Note |\n|---|:---:|---:|\n| **Width** | mm | a \\| b |\n| `x<y` | s |\n');
  has(html, '<div class="help-tbl"><table><thead><tr><th>Control</th><th class="c">Unit</th><th class="r">Note</th></tr></thead>');
  has(html, '<td><strong>Width</strong></td><td class="c">mm</td><td class="r">a | b</td>');
  has(html, '<td><code>x&lt;y</code></td><td class="c">s</td><td class="r"></td>');
});

test('a paragraph with a bar is not a table', () => {
  const { html } = convert('a | b\nc | d\n');
  lacks(html, '<table'); has(html, '<p>a | b c | d</p>');
});

test('block quotes and rules', () => {
  const { html } = convert('> Note: be careful\n> second line\n\n---\n\nend\n');
  has(html, '<blockquote><p>Note: be careful second line</p></blockquote>'); has(html, '<hr>');
});

test('code fences keep blank lines and indentation, and a language class', () => {
  const { html } = convert('```js\nconst a = 1;\n\n  b();\n```\n');
  has(html, '<pre><code class="lang-js">const a = 1;\n\n  b();</code></pre>');
});

test('empty input and input without headings', () => {
  assert.strictEqual(convert('').html, '');
  has(convert('just text').html, '<p>just text</p>');
});

test('the real manual (docs/MANUAL.md), when it exists', () => {
  const f = path.join(__dirname, '..', 'docs', 'MANUAL.md');
  if (!fs.existsSync(f)) { console.log('        (docs/MANUAL.md does not exist yet: skipped)'); return; }
  const { html, headings } = convert(fs.readFileSync(f, 'utf8'));
  lacks(html, '</script'); lacks(html, '<!--');
  assert.ok(headings.length > 20, 'the manual has headings');
  assert.strictEqual(new Set(headings.map(h => h.id)).size, headings.length, 'ids are unique');
  const chapters = headings.filter(h => h.level === 2).map(h => h.id);
  for (const id of ['the-play-tab', 'the-lights-tab', 'the-spectra-tab', 'the-beamshot-tab', 'the-hardware-tab', 'the-help-tab', 'the-about-tab', 'saved-data-files-and-privacy'])
    assert.ok(chapters.includes(id), 'chapter missing: ' + id);
  assert.strictEqual((html.match(/<section/g) || []).length, (html.match(/<\/section>/g) || []).length, 'sections are balanced');
  assert.ok(!/\[CHECK/.test(fs.readFileSync(f, 'utf8')), 'no [CHECK ...] markers are left in the manual');
});

if (failed) { console.log('\n' + failed + ' test(s) failed'); process.exit(1); }
console.log('\nall markdown converter tests passed');
