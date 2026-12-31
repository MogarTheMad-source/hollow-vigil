/* Hollow Vigil: the Keep on a touchscreen.

   The Keep is the game's own hall, not a separate screen: the knight walks it,
   talks to the keepers and uses the panels the game already draws. This module
   only adds the thumb controls the hall needs and keeps them out of the way:

     - walking the hall or a Keep room: move, jump, roll and a wide USE button
     - talking, or using a panel: UP, DOWN, OK and BACK (SWAP in the hall)
     - the name screen: OK and BACK
     - the combat buttons are hidden inside the Keep

   Every button writes the same key presses the keyboard does, so no Keep rule
   changes. Inside a panel the pad hides, so no thumb button covers an option.

   It also starts a level with the knight clear of the left pad. */
(function () {
  'use strict';
  if (typeof TOUCH_UI === 'undefined' || !TOUCH_UI) return;
  if (typeof document === 'undefined' || !document.body) return;
  const body = document.body;

  // ---------------------------------------------------------------- level start
  // The road starts every level at the far left, right under the left pad.
  // On touch the knight starts a little further in, on the same floor and
  // before the first foe. Physics, foes and the level itself are unchanged.
  const START_X = 190;
  // On a small portrait phone the left pad is wider in game pixels than it
  // is in landscape, so the start moves past the pad by just that much. If
  // the pad is hidden while a level loads, its size still comes from CSS.
  function startForPad() {
    try {
      const f = document.getElementById('frame');
      if (!f) return START_X;
      const fr = f.getBoundingClientRect();
      if (!(fr.width > 0)) return START_X;
      const scale = fr.width / 640;
      let right = 0;
      const c = document.querySelector('.cluster.left');
      const cr = c && c.getBoundingClientRect ? c.getBoundingClientRect() : null;
      if (cr && cr.width > 0) right = (cr.right - fr.left) / scale;
      else {
        const btn = probeBtn.offsetWidth || 0;
        const gap = probeGap.offsetWidth || 0;
        const safe = probeSide.offsetWidth || 0;
        if (btn > 0) right = (Math.max(12, safe) + btn * 2 + gap) / scale;
      }
      if (right <= 0) return START_X;
      return Math.max(START_X, Math.ceil(right) + 8);
    } catch (e) { return START_X; }
  }
  function clearOfPad() {
    try {
      const g = (typeof GAME !== 'undefined') ? GAME : null;
      const p = g && g.player, lv = g && g.level;
      if (!p || !lv || !lv.grounds || !lv.grounds.length) return;
      const startX = startForPad();
      if (p.x >= startX - 1) return;
      const w = p.w || 14;
      const gy = lv.groundY;
      const under = lv.grounds.some(gr =>
        gr.y === gy && startX >= gr.x + 6 && startX + w <= gr.x + gr.w - 6);
      if (!under) return;
      const blocked = (lv.plats || []).some(pl => pl.wall && startX + w > pl.x && startX < pl.x + pl.w);
      if (blocked) return;
      p.x = startX;
      if (typeof p.safeX === 'number') p.safeX = startX;
    } catch (e) { /* never block a level load */ }
  }
  if (typeof window.loadLevel === 'function') {
    const baseLoadLevel = window.loadLevel;
    window.loadLevel = function () {
      const out = baseLoadLevel.apply(this, arguments);
      clearOfPad();
      return out;
    };
  }

  // ---------------------------------------------------------------- styles
  const css =
    'body.has-touch[data-keepui] .pad{display:block}' +
    'body.has-touch[data-keepui="panel"] .pad,' +
    'body.has-touch[data-keepui="talk"] .pad,' +
    'body.has-touch[data-keepui="gatherpanel"] .pad,' +
    'body.has-touch[data-keepui="name"] .pad{display:none !important}' +
    // the hall has no foes: no cast, flask or attack button
    'body.has-touch[data-keepui] #btn-cast,' +
    'body.has-touch[data-keepui] #btn-flask,' +
    'body.has-touch[data-keepui] #btn-attack{display:none !important}' +
    'body.has-touch[data-keepui] .hud-btn{display:none !important}' +
    // right cluster: a wide USE on top, then JUMP and ROLL
    'body.has-touch[data-keepui="explore"] .cluster.right,' +
    'body.has-touch[data-keepui="room"] .cluster.right{grid-template-columns:repeat(2,var(--btn))}' +
    'body.has-touch[data-keepui="explore"] #btn-use,' +
    'body.has-touch[data-keepui="room"] #btn-use{' +
      'grid-column:1 / span 2;order:-1;width:auto;height:var(--btn);' +
      'font-size:calc(var(--btn) * 0.24);border-radius:18px;' +
      'border-color:rgba(232,189,99,0.78);' +
      'background:rgba(58,42,16,var(--pad-alpha));color:#ffe6b0}' +
    'body.has-touch[data-keepui="explore"] #btn-use.pressed,' +
    'body.has-touch[data-keepui="room"] #btn-use.pressed{background:rgba(255,216,132,0.92);color:#12151c}' +
    // the menu bar: fixed, so it sits over the game in landscape and in the
    // free band above the game in portrait
    '#keepmenu,#keeptop{position:fixed;z-index:22;display:none;gap:8px;align-items:center;' +
      'justify-content:center;flex-wrap:wrap;width:max-content;' +
      'max-width:calc(100vw - 16px - env(safe-area-inset-left) - env(safe-area-inset-right));' +
      'pointer-events:none;font-family:"Courier New",monospace}' +
    'body.has-touch[data-keepui="panel"] #keepmenu,' +
    'body.has-touch[data-keepui="talk"] #keepmenu,' +
    'body.has-touch[data-keepui="gatherpanel"] #keepmenu,' +
    'body.has-touch[data-keepui="room"] #keepmenu,' +
    'body.has-touch[data-keepui="name"] #keepmenu,' +
    'body.has-touch[data-keepui="explore"] #keeptop{display:flex}' +
    '#keepmenu button,#keeptop button{pointer-events:auto;appearance:none;-webkit-appearance:none;margin:0;' +
      'box-sizing:border-box;height:46px;min-width:56px;padding:0 14px;border-radius:12px;' +
      'border:1px solid rgba(232,189,99,0.6);background:rgba(9,12,19,0.84);color:#ffe6b0;' +
      'font:bold 13px "Courier New",monospace;letter-spacing:1px;line-height:1;' +
      'display:flex;align-items:center;justify-content:center;' +
      'touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}' +
    // the hall buttons are a little shorter; the HUD below them moves down
    '#keeptop button{height:44px;min-width:56px;padding:0 14px;font-size:13px}' +
    '#keepmenu button[data-act="ok"]{background:rgba(232,189,99,0.88);color:#12151c;border-color:#fff2c0}' +
    '#keepmenu button[data-act="back"]{border-color:rgba(255,150,150,0.65);color:#ffc4c4}' +
    '#keepmenu button.pressed,#keeptop button.pressed{transform:scale(0.94);background:rgba(255,216,132,0.95);color:#12151c}' +
    '#keepmenu button[data-act="swap"],#keeptop button[data-act="return"]{display:none}' +
    'body.has-touch[data-keepui="explore"] #keeptop button[data-act="leave"]{display:flex}' +
    // which buttons each state keeps
    'body.has-touch[data-keepui="talk"] #keepmenu button[data-act="up"],' +
    'body.has-touch[data-keepui="talk"] #keepmenu button[data-act="down"],' +
    'body.has-touch[data-keepui="talk"] #keepmenu button[data-act="swap"],' +
    'body.has-touch[data-keepui="name"] #keepmenu button[data-act="up"],' +
    'body.has-touch[data-keepui="name"] #keepmenu button[data-act="down"],' +
    'body.has-touch[data-keepui="name"] #keepmenu button[data-act="swap"],' +
    'body.has-touch[data-keepui="room"] #keepmenu button[data-act="up"],' +
    'body.has-touch[data-keepui="room"] #keepmenu button[data-act="down"],' +
    'body.has-touch[data-keepui="room"] #keepmenu button[data-act="ok"],' +
    'body.has-touch[data-keepui="room"] #keepmenu button[data-act="swap"]{display:none}' +
    'body.has-touch[data-keepui="gatherpanel"] #keepmenu button[data-act="swap"]{display:flex}' +
    'body.has-touch[data-keepui="explore"] #keeptop button[data-act="return"].wanted{display:flex}' +
    '@media (orientation:portrait){' +
      '#keepmenu,#keeptop{left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 14px)}}' +
    '@media (orientation:landscape){' +
      '#keepmenu,#keeptop{right:max(10px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top))}}' +
    // the five-button bar still fits one row on the narrowest phone
    '@media (max-width:340px){' +
      '#keepmenu button,#keeptop button{min-width:52px;padding:0 10px}}' +
    '#keepprobe{position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top);' +
      'pointer-events:none;visibility:hidden}' +
    '#keepbtnprobe,#keepgapprobe,#keepsafeprobe{position:fixed;top:0;left:0;height:0;' +
      'pointer-events:none;visibility:hidden}' +
    '#keepbtnprobe{width:var(--btn)}' +
    '#keepgapprobe{width:calc(var(--gap) * 1.15)}' +
    '#keepsafeprobe{width:env(safe-area-inset-left)}';

  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  // ---------------------------------------------------------------- the bar
  function makeBar(id, defs) {
    const bar = document.createElement('div');
    bar.id = id;
    const out = {};
    for (const d of defs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.act = d.act;
      b.textContent = d.label;
      b.setAttribute('aria-label', d.aria || d.label);
      bar.appendChild(b);
      out[d.act] = b;
    }
    body.appendChild(bar);
    return out;
  }

  const menu = makeBar('keepmenu', [
    { act: 'up', label: '\u25b2', aria: 'Up' },
    { act: 'down', label: '\u25bc', aria: 'Down' },
    { act: 'swap', label: 'SWAP', aria: 'Switch companions and pets' },
    { act: 'ok', label: 'OK', aria: 'Confirm' },
    { act: 'back', label: 'BACK', aria: 'Back' }
  ]);
  const top = makeBar('keeptop', [
    { act: 'name', label: 'NAME', aria: 'Change the knight name' },
    { act: 'return', label: 'RETURN', aria: 'Return to the game' },
    { act: 'leave', label: 'LEAVE', aria: 'Leave the Keep' }
  ]);

  // one press is one key press: the same keys the keyboard sends. Inside the
  // name screen OK and BACK call the name screen's own confirm and cancel.
  function bindButton(el, act) {
    let held = false;
    const code = { up: 'ArrowUp', down: 'ArrowDown', swap: 'Tab', ok: 'Enter', back: 'Escape', name: 'KeyN', return: 'KeyR', leave: 'Escape' }[act];
    function down(e) {
      if (e.pointerType === 'mouse' && e.button > 0) return;
      if (e.cancelable) e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
      held = true;
      el.classList.add('pressed');
      try { if (navigator.vibrate) navigator.vibrate(5); } catch (err) { /* no haptics */ }
      if (body.dataset.keepui === 'name' && window.__name) {
        if (act === 'ok') { window.__name.confirm(); return; }
        if (act === 'back') { window.__name.cancel(); return; }
      }
      if (!code) return;
      keys[code] = true;
      just[code] = true;
    }
    function up() {
      if (!held) return;
      held = false;
      el.classList.remove('pressed');
      if (code) keys[code] = false;
    }
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('dragstart', e => e.preventDefault());
  }

  for (const k of ['up', 'down', 'swap', 'ok', 'back']) bindButton(menu[k], k);
  for (const k of ['name', 'return', 'leave']) bindButton(top[k], k);

  // ---------------------------------------------------------------- context
  // which Keep controls belong on screen right now
  function currentUI() {
    const g = (typeof GAME !== 'undefined') ? GAME : null;
    if (!g) return '';
    if (g.mode === 'name') return (window.__name && window.__name.editing) ? 'name' : '';
    if (g.mode === 'keep') {
      const k = window.__keep;
      if (!k || !k.isOpen) return '';
      if (k.talking) return 'talk';
      if (k.panel) return 'panel';
      return 'explore';
    }
    if (g.mode === 'trophy') return 'room';
    if (g.mode === 'gatheringhall') {
      const gh = window.__gatheringhall;
      return (gh && gh.panel) ? 'gatherpanel' : 'room';
    }
    return '';
  }

  // measures the top notch inset and the pad sizes without guessing them
  const probe = document.createElement('div');
  probe.id = 'keepprobe';
  body.appendChild(probe);
  function makeProbe(id) {
    const d = document.createElement('div');
    d.id = id;
    body.appendChild(d);
    return d;
  }
  const probeBtn = makeProbe('keepbtnprobe');
  const probeGap = makeProbe('keepgapprobe');
  const probeSide = makeProbe('keepsafeprobe');
  const menuBar = document.getElementById('keepmenu');
  const topBar = document.getElementById('keeptop');

  // In portrait the game is a short band in the middle of the screen, so the
  // bar sits right above that band instead of at the very top of the phone.
  function placeBar() {
    menuBar.style.top = '';
    topBar.style.top = '';
    const ui = lastUI || '';
    if (!ui) return;
    if (window.innerWidth > window.innerHeight) return;
    const bar = ui === 'explore' ? topBar : menuBar;
    const f = document.getElementById('frame');
    const fr = f && f.getBoundingClientRect ? f.getBoundingClientRect() : null;
    if (!fr || !fr.width) return;
    const safe = probe.offsetHeight || 0;
    const y = Math.max(safe + 8, fr.top - bar.offsetHeight - 10);
    bar.style.top = Math.round(y) + 'px';
  }
  window.addEventListener('resize', placeBar);
  window.addEventListener('orientationchange', placeBar);

  let lastUI = null;
  let lastReturn = null;
  function apply() {
    let ui = '';
    try { ui = currentUI(); } catch (e) { ui = ''; }
    if (ui !== lastUI) {
      lastUI = ui;
      if (ui) body.dataset.keepui = ui;
      else body.removeAttribute('data-keepui');
      placeBar();
    }
    // the RETURN button only shows while a paused run waits behind the hall
    const ret = !!(window.__keep && window.__keep.returning);
    if (ret !== lastReturn) {
      lastReturn = ret;
      if (top.return) top.return.classList.toggle('wanted', ret);
    }
  }
  function loop() { apply(); requestAnimationFrame(loop); }
  try { apply(); requestAnimationFrame(loop); } catch (e) { /* no animation frame */ }
  // keeps the right buttons on screen even when the page is in the background
  setInterval(apply, 150);

  window.__keeptouch = {
    get ui() { return lastUI || ''; },
    press(act) {
      const el = menu[act] || top[act];
      if (el) el.dispatchEvent(new Event('pointerdown'));
      return !!el;
    }
  };
})();
