// Loads the engine text exactly as the page and workers do (one shared global BS).
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ORDER = ['core.js', 'optics.js', 'scene.js', 'render.js', 'post.js', 'preview.js', 'lightmodel.js', 'worker.js'];
exports.engineSource = function () {
  return ORDER.filter(f => fs.existsSync(path.join(ROOT, 'src/engine', f)))
    .map(f => fs.readFileSync(path.join(ROOT, 'src/engine', f), 'utf8')).join('\n;\n');
};
exports.load = function () {
  const ctx = { console, Math, Float64Array, Float32Array, Int32Array, Uint32Array, Uint8Array, Uint8ClampedArray, Array, Object, JSON, Date, Number, String, isFinite, parseFloat, performance: { now: () => Date.now() }, setTimeout, clearTimeout };
  vm.createContext(ctx);
  vm.runInContext(exports.engineSource(), ctx, { filename: 'engine.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'build/data.js'), 'utf8') + ';this.__D = BS_DATA;', ctx);
  vm.runInContext('BS.setData(this.__D)', ctx);
  return ctx.BS;
};
