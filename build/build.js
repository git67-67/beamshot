// Builds dist/BeamShot.html (standalone document) and dist/beamshot_artifact.html (page fragment for the Artifact tool).
// Usage: node build/build.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), R = p => fs.readFileSync(path.join(root, p), 'utf8'), has = p => fs.existsSync(path.join(root, p));
const { convert } = require('./md.js');
const engineFiles = ['core', 'optics', 'scene', 'render', 'post', 'preview', 'lightmodel'].map(f => 'src/engine/' + f + '.js');
/* order matters: the GL files and the hardware probe load before the Play tab uses them; tabs appear in the order their files register them */
const uiFiles = ['src/ui/ui_core.js', 'src/ui/ui_slots.js', 'src/gl/gl_shaders.js', 'src/gl/gl_view.js', 'src/gl/hw_probe.js', 'src/ui/ui_play.js', 'src/ui/ui_lights.js', 'src/ui/ui_spectra.js',
  'src/ui/ui_render.js', 'src/ui/ui_hw.js', 'src/ui/ui_help.js', 'src/ui/ui_about.js', 'src/ui/ui_boot.js'].filter(has);
/* Build info for the credits. AGPL-3.0 asks that people who use a hosted copy can get the source, so a build made in GitHub Actions links back to its repository.
   Set BEAMSHOT_REPO=owner/name to do the same on your own machine. Outside CI both stay empty. */
const repo = process.env.BEAMSHOT_REPO || process.env.GITHUB_REPOSITORY || '';
const server = (process.env.GITHUB_SERVER_URL || 'https://github.com').replace(/\/+$/, '');
const sha = process.env.GITHUB_SHA || '';
const build = {
  source: /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) && /^https:\/\/[A-Za-z0-9.-]+$/.test(server) ? server + '/' + repo : '',
  commit: /^[0-9a-f]{7,40}$/i.test(sha) ? sha.slice(0, 7).toLowerCase() : ''
};
/* The manual shown in the Help tab: docs/MANUAL.md converted to HTML (see build/md.js). */
function manualHtml() {
  if (!has('docs/MANUAL.md')) return '<p>The manual is not part of this build: docs/MANUAL.md is missing.</p>';
  return convert(R('docs/MANUAL.md')).html;
}
const parts = {
  BUILD: JSON.stringify(build).replace(/</g, '\\u003c'),
  CSS: R('src/ui/style.css'),
  ENGINE: engineFiles.map(R).join('\n;\n'),
  DATA: R('build/data.js'),
  WORKER: R('src/engine/worker.js'),
  HELP: manualHtml(),
  UI: uiFiles.map(R).join('\n;\n')
};
for (const k of ['ENGINE', 'DATA', 'WORKER', 'UI', 'HELP']) if (/<\/script/i.test(parts[k])) throw new Error('source for ' + k + ' contains a closing script tag');
if (/<\/style/i.test(parts.CSS)) throw new Error('CSS contains a closing style tag');
let shell = R('src/ui/shell.html');
const fill = s => s.replace(/\{\{(BUILD|CSS|ENGINE|DATA|WORKER|HELP|UI)\}\}/g, (m, k) => parts[k]);
const fragment = fill(shell);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/beamshot_artifact.html'), fragment);
// standalone: everything up to the end of <style> goes to <head>, the rest to <body>
const cut = fragment.indexOf('</style>') + '</style>'.length;
const desc = 'Walk around a night scene with six flashlights, compare them with a lux meter and a polar beam graph, watch your eyes adapt, then trace an exact spectral beamshot. Runs in your browser.';
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230b1220'/%3E%3Cpath d='M16 32 58 12v40z' fill='%23ffe6a0' opacity='.85'/%3E%3Ccircle cx='15' cy='32' r='8' fill='%23ffffff'/%3E%3C/svg%3E";
const standalone = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' +
  '<meta name="description" content="' + desc + '">\n<meta property="og:type" content="website">\n<meta property="og:title" content="BeamShot, a spectral flashlight beam simulator">\n<meta property="og:description" content="' + desc + '">\n<link rel="icon" href="' + icon + '">\n' +
  fragment.slice(0, cut) + '\n</head>\n<body>' + fragment.slice(cut) + '\n</body>\n</html>\n';
fs.writeFileSync(path.join(root, 'dist/BeamShot.html'), standalone);
const kb = s => (Buffer.byteLength(s) / 1024).toFixed(0) + ' KB';
console.log('UI files:', uiFiles.map(f => path.basename(f)).join(', '));
console.log('artifact fragment', kb(fragment), '| standalone', kb(standalone), build.source ? '| source link ' + build.source + (build.commit ? ' @ ' + build.commit : '') : '| no source link (not built in GitHub Actions)');
if (/\{\{[A-Z]+\}\}/.test(standalone)) throw new Error('a placeholder was left unfilled');
