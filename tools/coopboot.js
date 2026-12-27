// Boot the real Hollow Vigil scripts in a node sandbox, in index.html order.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

function scriptList() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const out = [];
  const re = /<script src="js\/([^"]+)"><\/script>/g;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

function makeStore(seed) {
  const data = Object.assign({}, seed || {});
  const api = {
    data,
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    key(i) { return Object.keys(data)[i]; },
    clear() { for (const k of Object.keys(data)) delete data[k]; }
  };
  Object.defineProperty(api, 'length', { get() { return Object.keys(data).length; } });
  return api;
}

function fakePad(index) {
  const buttons = [];
  for (let i = 0; i < 17; i++) buttons.push({ pressed: false, value: 0 });
  return { index, connected: true, buttons, axes: [0, 0] };
}

function boot(ls, opts) {
  const noop = () => {};
  const ctxStub = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 24 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return () => ({ addColorStop: noop });
      }
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  const canvasStub = {
    width: 640, height: 360, getContext: () => ctxStub, style: {},
    addEventListener: noop, appendChild: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
  };
  function fakeEl(id) {
    return {
      id: id || '', style: {}, dataset: {}, textContent: '', innerHTML: '', value: '',
      classList: { add: noop, remove: noop, contains: () => false, toggle: noop },
      appendChild: noop, addEventListener: noop, removeEventListener: noop, setAttribute: noop, focus: noop,
      parentNode: null, cloneNode: function () { return fakeEl(this.id); }
    };
  }
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = {
    getElementById: id => (id === 'game' ? canvasStub : fakeEl(id)),
    createElement: tag => fakeEl(tag),
    querySelector: () => null,
    addEventListener: noop,
    head: { appendChild: noop },
    body: {
      dataset: {}, classList: { add: noop, remove: noop, contains: () => false },
      appendChild: node => { if (node && node.src) dynamic.push(node.src); }
    }
  };
  const dynamic = [];
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.cancelAnimationFrame = noop;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.clearTimeout = clearTimeout;
  sandbox.setInterval = () => 0;
  sandbox.clearInterval = noop;
  sandbox.localStorage = ls || makeStore();
  sandbox.__pads = [fakePad(0), fakePad(1), fakePad(2), fakePad(3)];
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads, userAgent: 'node' };
  sandbox.matchMedia = () => ({ matches: false });
  sandbox.location = { search: '', href: 'http://localhost/', hash: '' };
  sandbox.history = { replaceState: noop, pushState: noop };
  vm.createContext(sandbox);
  const files = (opts && opts.files) || scriptList();
  const loaded = [];
  for (const f of files) {
    const p = path.join(ROOT, 'js', f);
    if (!fs.existsSync(p)) { console.log('MISSING ' + f); continue; }
    vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
    loaded.push(f);
  }
  // scripts that save.js adds to the page (the event modules), in page order
  const extra = (opts && opts.noDynamic) ? [] : dynamic.slice();
  for (const src of extra) {
    if (src.indexOf('http') === 0) continue;
    const f = src.replace(/^js\//, '');
    if (loaded.indexOf(f) >= 0) continue;
    const p = path.join(ROOT, 'js', f);
    if (!fs.existsSync(p)) { console.log('MISSING ' + f); continue; }
    vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
    loaded.push(f);
  }
  sandbox.__t = function (n) { for (let i = 0; i < n; i++) sandbox.__tick(1 / 60); };
  return { sandbox, run: code => vm.runInContext(code, sandbox), files: loaded };
}

module.exports = { boot, makeStore, fakePad, scriptList, ROOT };
