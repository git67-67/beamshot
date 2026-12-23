/* BeamShot interface, part 7a: the Help tab.
   It shows the user manual. The build turns docs/MANUAL.md into HTML (build/md.js) and puts it into a script tag of type text/html with the id bs-help.
   Every chapter is <section class="help-ch" id="..."> and every section <section class="help-sec" id="...">, so this tab can list them,
   search them and jump to them. The round "?" button in the top bar opens the chapter of the tab you are on.
   Chapter ids come from the titles of the "##" headings in the manual: keep the titles in docs/MANUAL.md and the table CHAPTER below in step. */
(function () {
'use strict';
const UI = window.UI, h = UI.h, $ = UI.$, $$ = UI.$$;

/* tab key -> chapter id */
const CHAPTER = { play: 'the-play-tab', lights: 'the-lights-tab', spectra: 'the-spectra-tab', render: 'the-beamshot-tab', hardware: 'the-hardware-tab', help: 'the-help-tab', about: 'the-about-tab' };
const H = { from: 'play', doc: null, input: null, count: null, toc: null, back: null, btn: null, timer: 0, raf: 0, cache: new WeakMap() };

const tabLabel = tab => (UI.tabs[tab] && UI.tabs[tab].button.textContent) || tab;

/* the lower-case text that a search looks in: the chapter title and the text of one unit (a chapter introduction or a section) */
function unitText(u) {
  let t = H.cache.get(u);
  if (t === undefined) {
    const ch = u.closest('section.help-ch'), title = ch && $('h2', ch);
    t = ((title ? title.textContent + ' ' : '') + u.textContent).toLowerCase();
    H.cache.set(u, t);
  }
  return t;
}

function clearMarks() {
  const marks = $$('mark.help-mark', H.doc);
  for (const m of marks) m.parentNode.replaceChild(document.createTextNode(m.textContent), m);
  if (marks.length) H.doc.normalize();
}

/* wraps the search words in <mark>; returns how many marks it made (at most budget) */
function highlight(root, words, budget) {
  const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  const nodes = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let nd; (nd = walker.nextNode());) if (nd.nodeValue.search(re) >= 0) nodes.push(nd);
  let made = 0;
  for (const nd of nodes) {
    if (made >= budget) break;
    const frag = document.createDocumentFragment();
    nd.nodeValue.split(re).forEach((part, k) => {
      if (!part) return;
      if (k % 2) { frag.append(h('mark', { class: 'help-mark' }, part)); made++; } else frag.append(document.createTextNode(part));
    });
    nd.parentNode.replaceChild(frag, nd);
  }
  return made;
}

/* show only the sections that contain every word typed; an empty box shows everything */
function search(q) {
  clearMarks();
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  const units = $$('.help-intro, section.help-sec', H.doc), chapters = $$('section.help-ch', H.doc);
  if (!words.length) { for (const e of units.concat(chapters)) e.hidden = false; H.count.textContent = ''; return; }
  let hits = 0;
  for (const u of units) {
    const ok = u.textContent.trim() !== '' && words.every(w => unitText(u).includes(w));
    u.hidden = !ok; if (ok) hits++;
  }
  for (const c of chapters) c.hidden = !$$('.help-intro, section.help-sec', c).some(u => !u.hidden);
  H.count.textContent = hits ? hits + (hits === 1 ? ' section matches' : ' sections match') : 'Nothing found. Try fewer or different words.';
  let budget = 400;
  for (const u of units) if (!u.hidden && budget > 0) budget -= highlight(u, words, budget);
}

/* scroll to a chapter, section or sub-heading by id */
function go(id) {
  const el = document.getElementById(id);
  if (!el || !H.doc || !H.doc.contains(el)) return false;
  if (H.input.value) { H.input.value = ''; search(''); }
  el.scrollIntoView({ block: 'start' });
  el.classList.remove('help-hit'); void el.offsetWidth; el.classList.add('help-hit');
  return true;
}

/* open the Help tab at the chapter of a tab (the "?" button uses the tab you are on) */
function open(tab) {
  UI.showTab('help');
  const id = CHAPTER[tab];
  requestAnimationFrame(() => { if (!(id && go(id))) window.scrollTo(0, 0); });
}

/* marks the entry of the contents list that belongs to the heading near the top of the window */
function spy() {
  H.raf = 0;
  if (UI.current !== 'help' || !H.doc) return;
  let cur = null;
  for (const el of $$('section.help-ch > h2, section.help-sec > h3', H.doc)) {
    if (el.offsetParent === null) continue;                      /* hidden by the search */
    if (el.getBoundingClientRect().top <= 90) cur = el.parentNode; else break;
  }
  for (const a of $$('a[data-id]', H.toc)) a.classList.toggle('cur', !!cur && a.dataset.id === cur.id);
}

function buildToc() {
  const link = (id, text, cls) => h('a', { href: '#' + id, class: cls, 'data-id': id }, text);
  const list = h('ul');
  for (const ch of $$('section.help-ch', H.doc)) {
    const li = h('li', null, link(ch.id, $('h2', ch).textContent, 'ch'));
    const secs = $$(':scope > section.help-sec', ch);
    if (secs.length) li.append(h('ul', null, secs.map(s => h('li', null, link(s.id, $('h3', s).textContent, 'sec')))));
    list.append(li);
  }
  H.toc.append(list);
}

function init() {
  const root = UI.tabs.help.panel;
  const src = document.getElementById('bs-help'), html = src ? src.textContent.trim() : '';
  H.back = h('button', { class: 'btn sm', type: 'button', onclick: () => UI.showTab(H.from && H.from !== 'help' ? H.from : 'play') }, 'Back');
  H.input = h('input', { type: 'search', id: 'help-search', placeholder: 'Search the manual', 'aria-label': 'Search the manual', autocomplete: 'off', spellcheck: 'false',
    oninput: () => { clearTimeout(H.timer); H.timer = setTimeout(() => search(H.input.value), 120); },
    onkeydown: e => { if (e.key === 'Escape') { H.input.value = ''; search(''); } } });
  H.count = h('div', { class: 'small muted', 'aria-live': 'polite' });
  H.toc = h('details', { class: 'help-toc', open: true }, h('summary', null, 'Contents'));
  H.doc = h('article', { class: 'help-doc panel' });
  if (html) {
    H.doc.innerHTML = html;
    /* the title and the text before the first chapter are one unit, so that a search can hide them like any other part */
    const first = $('section.help-ch', H.doc), pre = h('div', { class: 'help-intro help-preface' });
    while (H.doc.firstChild && H.doc.firstChild !== first) pre.append(H.doc.firstChild);
    if (pre.childNodes.length) H.doc.insertBefore(pre, first);
  } else H.doc.append(h('p', { class: 'muted', style: { padding: '14px' } }, 'The manual is not part of this build. It is the file docs/MANUAL.md in the source code.'));
  buildToc();
  root.append(h('div', { class: 'help' },
    h('aside', { class: 'help-nav panel' }, h('div', { class: 'body' }, h('div', { class: 'row' }, H.back), H.input, H.count, H.toc)),
    H.doc));
  /* links inside the manual and in the contents list scroll; they do not change the address */
  root.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || !root.contains(a)) return;
    const id = a.getAttribute('href').slice(1);
    if (id) { e.preventDefault(); go(id); }
  });
  window.addEventListener('scroll', () => { if (!H.raf && UI.current === 'help') H.raf = requestAnimationFrame(spy); }, { passive: true });
  if (window.matchMedia && window.matchMedia('(max-width: 820px)').matches) H.toc.open = false;
}

function show() {
  const prev = UI.current;                                       /* still the tab we come from: showTab sets UI.current after show() */
  if (prev && prev !== 'help') H.from = prev;
  H.btn.hidden = true;
  H.back.textContent = 'Back to ' + tabLabel(H.from);
  spy();
}
function hide() { H.btn.hidden = false; }

/* the round "?" button at the right end of the top bar */
H.btn = h('button', { class: 'helpbtn', type: 'button', title: 'Help for this tab: opens the manual at the right chapter', 'aria-label': 'Help for this tab', onclick: () => open(UI.current) }, '?');
const top = $('header.top'); if (top) top.append(H.btn);

UI.help = { open, go, search, chapters: CHAPTER };
UI.addTab('help', 'Help', { init, show, hide });
})();
