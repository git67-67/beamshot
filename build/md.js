#!/usr/bin/env node
/* A small Markdown to HTML converter for the manual that the Help tab shows.
   It runs at build time only (build/build.js calls it) and has no dependencies.

   What it understands (this is all the manual uses):
     # ... ####   headings: # is the title, ## starts a chapter, ### a section, #### a sub-heading
     paragraphs, bullet lists (- * +) and numbered lists (1.), nested by indentation, block quotes (>), horizontal rules (---)
     pipe tables with a header row, fenced code blocks (```), `code`, **bold**, *italic*, [text](https://link) and [text](#anchor)
   Everything is HTML-escaped, so the manual text can never add markup of its own. A link that is not https://, http:// or #anchor
   (for example a relative link to another file) loses its link and keeps its text, because such a link would lead nowhere inside the page.

   Output: every ## becomes <section class="help-ch" id="..."> and every ### becomes <section class="help-sec" id="...">, so the Help tab
   can list, search and jump by section. Text between a ## and its first ### sits in <div class="help-intro">.
   Ids: the id of a ## comes from its title ("The Play tab" gives "the-play-tab"); the id of a ### or #### is the id of its chapter, two hyphens
   and its own title ("the-play-tab--controls"). A repeated id gets -2, -3, ... Tables are wrapped in <div class="help-tbl"> so they can scroll sideways.

   As a module:   const { convert } = require('./md.js');  const { html, headings } = convert(markdownText);
   As a program:  node build/md.js docs/MANUAL.md > manual.html */
'use strict';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* the text of a piece of Markdown without its marks (used for ids) */
const plain = s => String(s).replace(/`([^`\n]*)`/g, '$1').replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, '$1').trim();
const slug = s => plain(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';

/* inline marks inside one block of text */
function inline(src) {
  const codes = [];
  let s = String(src).replace(/`([^`\n]+)`/g, (m, c) => { codes.push('<code>' + esc(c) + '</code>'); return '\u0000' + (codes.length - 1) + '\u0000'; });
  s = esc(s);
  s = s.replace(/\[([^\]\n]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (m, text, url) => {      /* the address may hold one level of ( ) */
    const u = url.replace(/&amp;/g, '&');
    if (/^https?:\/\/[^\s"<>]+$/i.test(u)) return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + text + '</a>';
    if (/^#[A-Za-z0-9_-]+$/.test(u)) return '<a href="' + esc(u) + '" data-help-link>' + text + '</a>';
    return text;
  });
  s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\s](?:[^*\n]*[^*\s])?)\*(?![*\w])/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[+i]);
}

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w+-]*)\s*$/;
const HEADING = /^(#{1,4})\s+(.+?)\s*#*\s*$/;
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s*>/;
const LI = /^(\s*)([-*+]|\d{1,4}[.)])\s+(\S.*)$/;
const SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const indentOf = s => s.length - s.trimStart().length;
const isTable = (L, i) => i + 1 < L.length && L[i].includes('|') && L[i + 1].includes('|') && SEP.test(L[i + 1]);

/* the cells of one table row; \| is a literal bar */
function splitRow(line) {
  let s = line.trim();
  if (s[0] === '|') s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = []; let cur = '';
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\' && s[k + 1] === '|') { cur += '|'; k++; }
    else if (c === '|') { cells.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

/* does line i start a block of its own (so that a paragraph ends before it)? */
function startsBlock(L, i, top) {
  const s = L[i];
  if (FENCE.test(s) || HR.test(s) || QUOTE.test(s) || isTable(L, i)) return true;
  if (top && HEADING.test(s)) return true;
  const m = LI.exec(s);
  return !!m && (!/\d/.test(m[2]) || parseInt(m[2], 10) === 1);
}

function convert(markdown) {
  const src = String(markdown).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  const out = [], headings = [], used = new Set();
  const st = { chapter: '', sec: '', openCh: false, openIntro: false, openSec: false };
  const uniq = base => { let id = base, n = 2; while (used.has(id)) id = base + '-' + n++; used.add(id); return id; };
  const closeIntro = () => { if (st.openIntro) { out.push('</div>'); st.openIntro = false; } };
  const closeSec = () => { if (st.openSec) { out.push('</section>'); st.openSec = false; } };
  const closeCh = () => { closeIntro(); closeSec(); if (st.openCh) { out.push('</section>'); st.openCh = false; } };

  function heading(level, raw) {
    const body = inline(raw), text = plain(raw);
    let id;
    if (level === 1) {
      closeCh(); id = uniq(slug(raw)); st.chapter = ''; st.sec = '';
      out.push('<h1 class="help-title" id="' + id + '">' + body + '</h1>');
    } else if (level === 2) {
      closeCh(); id = uniq(slug(raw)); st.chapter = id; st.sec = '';
      out.push('<section class="help-ch" id="' + id + '"><h2>' + body + '</h2>', '<div class="help-intro">');
      st.openCh = st.openIntro = true;
    } else if (level === 3) {
      closeIntro(); closeSec(); id = uniq((st.chapter ? st.chapter + '--' : '') + slug(raw)); st.sec = id;
      out.push('<section class="help-sec" id="' + id + '"><h3>' + body + '</h3>');
      st.openSec = true;
    } else {
      const parent = st.sec || st.chapter;
      id = uniq((parent ? parent + '--' : '') + slug(raw));
      out.push('<h4 id="' + id + '">' + body + '</h4>');
    }
    headings.push({ level, id, text });
  }

  /* one list that starts at line i; returns its html and the index of the first line after it */
  function parseList(L, i) {
    const n = L.length, first = LI.exec(L[i]), base = first[1].length, ordered = /\d/.test(first[2]);
    const start = ordered ? parseInt(first[2], 10) : 1, items = [];
    while (i < n) {
      const m = LI.exec(L[i]);
      if (!m || m[1].length < base || /\d/.test(m[2]) !== ordered) break;
      const cIndent = L[i].length - m[3].length, body = [m[3]];
      let j = i + 1;
      while (j < n) {
        const ln = L[j];
        if (!ln.trim()) {                                   /* a blank line: the item goes on only if the next text is indented deeper */
          let k = j + 1; while (k < n && !L[k].trim()) k++;
          if (k < n && indentOf(L[k]) > base) { for (let t = j; t < k; t++) body.push(''); j = k; continue; }
          break;
        }
        const ind = indentOf(ln);
        if (ind <= base && (LI.test(ln) || startsBlock(L, j, true))) break;   /* the next item, an outer item, or a block that ends the list */
        body.push(ln.slice(Math.min(ind, cIndent))); j++;
      }
      items.push('<li>' + parse(body, { top: false, tight: !body.some(x => !x.trim()) }).join('') + '</li>');
      i = j;
      if (i < n && !L[i].trim()) {                          /* blank lines between two items of the same list */
        let k = i; while (k < n && !L[k].trim()) k++;
        const nm = k < n ? LI.exec(L[k]) : null;
        if (nm && nm[1].length === base && /\d/.test(nm[2]) === ordered) i = k;
      }
    }
    const tag = ordered ? 'ol' : 'ul';
    return { html: '<' + tag + (ordered && start !== 1 ? ' start="' + start + '"' : '') + '>' + items.join('') + '</' + tag + '>', next: i };
  }

  /* blocks of text: o.top = this is the whole document (headings allowed), o.tight = a list item without blank lines (no <p>) */
  function parse(L, o) {
    const res = [], n = L.length, push = o.top ? (x => out.push(x)) : (x => res.push(x));
    let i = 0;
    while (i < n) {
      const s = L[i];
      if (!s.trim()) { i++; continue; }
      let m;
      if ((m = FENCE.exec(s))) {
        const ind = m[1].length, close = new RegExp('^\\s*' + (m[2][0] === '`' ? '`' : '~') + '{' + m[2].length + ',}\\s*$'), body = [];
        i++;
        while (i < n && !close.test(L[i])) { body.push(L[i].slice(Math.min(ind, indentOf(L[i])))); i++; }
        i++;
        push('<pre><code' + (m[3] ? ' class="lang-' + m[3] + '"' : '') + '>' + esc(body.join('\n')) + '</code></pre>');
        continue;
      }
      if (o.top && (m = HEADING.exec(s))) { heading(m[1].length, m[2]); i++; continue; }
      if (HR.test(s)) { push('<hr>'); i++; continue; }
      if (isTable(L, i)) {
        const head = splitRow(s), al = splitRow(L[i + 1]).map(c => /^:-+:$/.test(c) ? 'c' : /-:$/.test(c) ? 'r' : '');
        const rows = [];
        i += 2;
        while (i < n && L[i].trim() && L[i].includes('|')) { rows.push(splitRow(L[i])); i++; }
        const cell = (tag, t, k) => '<' + tag + (al[k] ? ' class="' + al[k] + '"' : '') + '>' + inline(t) + '</' + tag + '>';
        push('<div class="help-tbl"><table><thead><tr>' + head.map((t, k) => cell('th', t, k)).join('') + '</tr></thead><tbody>' +
          rows.map(r => '<tr>' + head.map((t, k) => cell('td', r[k] || '', k)).join('') + (r.length > head.length ? '<td>' + inline(r.slice(head.length).join(' | ')) + '</td>' : '') + '</tr>').join('') +
          '</tbody></table></div>');
        continue;
      }
      if (QUOTE.test(s)) {
        const inner = [];
        while (i < n && QUOTE.test(L[i])) { inner.push(L[i].replace(/^\s*>\s?/, '')); i++; }
        push('<blockquote>' + parse(inner, { top: false }).join('') + '</blockquote>');
        continue;
      }
      if (LI.test(s)) { const r = parseList(L, i); push(r.html); i = r.next; continue; }
      const para = [s.trim()];
      i++;
      while (i < n && L[i].trim() && !startsBlock(L, i, o.top)) { para.push(L[i].trim()); i++; }
      push(o.tight ? inline(para.join(' ')) : '<p>' + inline(para.join(' ')) + '</p>');
    }
    return res;
  }

  parse(src, { top: true });
  closeCh();
  return { html: out.join('\n'), headings };
}

module.exports = { convert, inline, slug };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node build/md.js FILE.md > FILE.html'); process.exit(2); }
  process.stdout.write(convert(require('fs').readFileSync(file, 'utf8')).html + '\n');
}
