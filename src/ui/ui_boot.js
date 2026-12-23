/* BeamShot startup: load the data, build the six flashlights, open the first tab. */
(function () {
'use strict';
const UI = window.UI, BS = window.BS;
function fail(e) {
  console.error(e);
  const b = document.getElementById('boot'); if (b) { b.className = 'warnbox'; b.textContent = 'BeamShot could not start: ' + (e && e.message ? e.message : e); }
}
try {
  BS.setData(window.BS_DATA || BS_DATA);
  UI.initDownloads();
  UI.initSlots();
  const boot = document.getElementById('boot'); if (boot) boot.remove();
  const want = (location.hash || '').slice(1);
  UI.showTab(UI.tabs[want] ? want : 'play');
  UI.startAllFarFields();
  window.addEventListener('hashchange', () => { const n = (location.hash || '').slice(1); if (UI.tabs[n] && n !== UI.current) UI.showTab(n); });
  const cl = document.getElementById('credits-link');
  if (cl) cl.addEventListener('click', e => { e.preventDefault(); UI.showTab('about'); window.scrollTo(0, 0); });
  window.BeamShot = { BS, UI };
} catch (e) { fail(e); }
})();
