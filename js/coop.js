/* Hollow Vigil: two-player co-op.
   Two knights, two input sets, one adventure.

   Player 1 is GAME.player. Player 2 is GAME.p2. They are allies: no attack of
   one can touch the other, and enemies and bosses hunt the nearest of the two.

   Local co-op: both knights on one screen. Player 2 drives a second Xbox pad
   (js/gamepad.js) or the second key set (js/keymap.js, defaults: arrow keys to
   move and jump, , . / ; ' for the actions).

   Network co-op: the host runs the world, the guest sends input. The guest
   keeps its own knight (GAME.player on its screen) and sees the host's knight.
*/
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof document === 'undefined') return;

  const ROOM = 'hvg-';
  const STATE_HZ = 20;
  const INPUT_HZ = 20;
  const NAME_KEY = 'hv-p2-name-v1';
  const REVIVE_RANGE = 46;      // how close a friend must stand
  const REVIVE_TIME = 2.2;      // seconds beside a fallen friend
  const HP_SCALE = 1.5;         // two blades, tougher enemies
  const JOIN_TIMEOUT_MS = 15000; // how long a guest waits for the host's first word

  let role = null;              // 'host', 'guest' or 'local'
  let peer = null;
  let conn = null;
  let p2 = null;                // the second knight (host and local)
  let other = null;             // guest: the host's knight
  let remote = false;           // guest: the world comes from the host
  let sendT = 0, inputT = 0;
  let seq = 1, lastInN = -1;
  let lastHostMode = 'play';       // the guest says so when the host pauses or enters an event
  let guestIn = null;
  let guestEdge = {};
  let reviveT = 0;
  let lastLevel = -1;
  let padSwap = readPadSwap();
  let statusEl = null, passEl = null, panel = null, toastEl = null;
  let statusTxt = '', statusHide = null;
  let joinTimer = null, helloTimer = null;
  let tok = 0;                  // one number for the live session; stale callbacks stop
  // guest: the character and world it left behind. host: the guest's own
  // character sheet, so its gear and upgrades fight in the host's world.
  let guestHome = null;
  let guestPack = null;
  let hostNg = null;

  function clone(v) {
    try { return JSON.parse(JSON.stringify(v)); } catch (e) { return null; }
  }

  function worldNg() {
    if (role === 'guest' && hostNg !== null) return Math.max(0, hostNg | 0);
    if (GAME.run && GAME.run.ng !== undefined && GAME.run.ng !== null) return Math.max(0, GAME.run.ng | 0);
    return (window.__ng && window.__ng.level) ? Math.max(0, window.__ng.level() | 0) : 0;
  }

  function setWorld(n) {
    if (window.__ng && window.__ng.setWorldLevel) window.__ng.setWorldLevel(n);
  }

  // A guest sends its own character sheet once. The host uses these numbers
  // for the guest knight, but never writes them into the host's run.
  function packOfRun(run) {
    if (!run) return null;
    const st = computeStats(run);
    st.dmg += (run.boons && run.boons.dmg) || 0;
    const eq = run.equipped || {};
    return {
      v: 1,
      name: p1Name(),
      ng: runCycle(run),
      slots: relicSlotsFor(run),
      boons: clone(run.boons || {}),
      equipped: clone({
        weapon: eq.weapon || null,
        armor: eq.armor || null,
        relic: eq.relic || null,
        relics: (typeof relicList === 'function' ? relicList(run) : [])
      }),
      stats: clone(st),
      maxHp: maxHpFor(run, st),
      maxMp: 70 + ((run.boons && run.boons.mana) || 0) + st.mana,
      bosses: (window.__ng && window.__ng.state) ? (window.__ng.state().bosses | 0) : 0,
      odinBuff: !!run.odinBuff
    };
  }

  function applyGuestPack(g) {
    if (!p2 || !guestPack || !guestPack.stats) return;
    const first = !p2.guestPack;
    const eq = guestPack.equipped || {};
    p2.guestPack = guestPack;
    p2.equipped = {
      weapon: eq.weapon || null,
      armor: eq.armor || null,
      relic: eq.relic || null,
      relics: Array.isArray(eq.relics) ? eq.relics.slice() : (eq.relic ? [eq.relic] : [])
    };
    p2.stats = guestPack.stats;
    p2.maxHp = Math.max(1, Number(guestPack.maxHp) || p2.maxHp);
    p2.maxMp = Math.max(1, Number(guestPack.maxMp) || p2.maxMp);
    p2.hp = first ? p2.maxHp : Math.min(p2.hp || p2.maxHp, p2.maxHp);
    p2.mp = first ? p2.maxMp : Math.min(p2.mp || p2.maxMp, p2.maxMp);
    p2.ng = guestPack.ng | 0;
    p2.slots = guestPack.slots | 0;
    p2.odinBuff = !!guestPack.odinBuff;
    if (guestPack.name) p2.name = String(guestPack.name).slice(0, 18);
  }

  function returnHome() {
    const home = guestHome;
    guestHome = null;
    hostNg = null;
    setWorld(null);
    remote = false;
    if (!home || !home.run) return false;
    GAME.run = clone(home.run);
    if (!GAME.run) return false;
    GAME.run.equipped = GAME.run.equipped || { weapon: null, armor: null, relic: null, relics: [] };
    if (typeof normalizeRelics === 'function') normalizeRelics(GAME.run);
    GAME.corpses = clone(home.corpses) || [];
    GAME.deaths = home.deaths || 0;
    GAME.kills = home.kills || 0;
    GAME.levelIndex = clamp(home.level | 0, 0, LEVEL_TOTAL - 1);
    GAME.player = null;
    loadLevel(GAME.levelIndex, false);
    const p = GAME.player;
    if (p) {
      refreshStats();
      p.hp = clamp(home.hp || p.maxHp, 1, p.maxHp);
      p.mp = clamp(home.mp || p.maxMp, 0, p.maxMp);
    }
    GAME.mode = 'play';
    role = null;
    banner('WELCOME BACK', 'YOUR OWN ROAD IS WAITING', '#e8bd63');
    return true;
  }

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3, color: c || '#a8ecff' };
  }

  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function roomId(pass) { return ROOM + hash('hollow-vigil:' + pass.trim().toLowerCase()); }

  // ---------------------------------------------------------------- the panel
  function buildUI() {
    const frame = document.getElementById('frame');
    if (!frame) return;

    const style = document.createElement('style');
    style.textContent =
      '#coop-btn{position:absolute;z-index:20;top:8px;right:8px;min-height:38px;padding:0 14px;' +
      'font:bold 12px "Courier New",monospace;letter-spacing:1px;color:#a8ecff;' +
      'background:rgba(10,26,40,0.86);border:1px solid rgba(168,236,255,0.6);border-radius:10px;' +
      'display:none;cursor:pointer;touch-action:manipulation}' +
      'body[data-mode="title"] #coop-btn{display:block}' +
      '#coop-btn:active{transform:scale(0.96)}' +
      // The panel covers the whole screen, not the short game frame, so it
      // fits a phone held upright as well as one on its side.
      '#coop-panel{position:fixed;inset:0;z-index:60;display:none;align-items:center;' +
      'justify-content:center;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));' +
      'box-sizing:border-box;background:rgba(4,6,10,0.9);' +
      'overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
      '#coop-panel.show{display:flex}' +
      '#coop-box{width:min(430px,100%);max-height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch;' +
      'box-sizing:border-box;padding:14px 16px;background:#0b0f16;border:1px solid #2a3446;' +
      'border-radius:12px;font:bold 13px "Courier New",monospace;color:#c3cad8}' +
      '#coop-box h2{margin:0 0 6px;font-size:19px;color:#a8ecff;letter-spacing:2px}' +
      '#coop-box p{margin:0 0 10px;font-size:12px;line-height:1.45;color:#9aa3b6}' +
      '#coop-name,#coop-pass{width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;' +
      'margin-bottom:8px;font:bold 16px "Courier New",monospace;color:#e8edf7;background:#060a10;' +
      'border:1px solid #2a3446;border-radius:8px;letter-spacing:1px}' +
      '#coop-name::placeholder,#coop-pass::placeholder{color:#6f7a90;font-size:13px;letter-spacing:0}' +
      '#coop-row{display:flex;gap:8px;flex-wrap:wrap}' +
      '#coop-row button{flex:1 1 44%;min-height:48px;padding:8px 4px;font:bold 14px "Courier New",monospace;' +
      'letter-spacing:1px;border-radius:10px;cursor:pointer;touch-action:manipulation}' +
      '#coop-local{color:#0a1a12;background:#e8bd63;border:1px solid #e8bd63}' +
      '#coop-host{color:#0a1a12;background:#7fd2a0;border:1px solid #7fd2a0}' +
      '#coop-join{color:#0a1620;background:#a8ecff;border:1px solid #a8ecff}' +
      '#coop-close{color:#c3cad8;background:#151b26;border:1px solid #2a3446}' +
      '#coop-status{margin-top:10px;min-height:16px;font-size:12px;color:#e8bd63;line-height:1.4}' +
      '#coop-pads{display:flex;gap:8px;margin-top:8px}' +
      '#coop-pads button{flex:1;min-height:46px;padding:8px 0;font:bold 12px "Courier New",monospace;' +
      'letter-spacing:1px;border-radius:10px;cursor:pointer;color:#c3cad8;background:#151b26;' +
      'border:1px solid #2a3446;touch-action:manipulation}' +
      '#coop-toast{position:absolute;z-index:26;left:50%;top:6px;transform:translateX(-50%);' +
      'max-width:88%;padding:8px 12px;display:none;text-align:center;font:bold 11px "Courier New",monospace;' +
      'letter-spacing:1px;line-height:1.35;color:#a8ecff;background:rgba(6,10,16,0.92);' +
      'border:1px solid rgba(168,236,255,0.45);border-radius:8px;pointer-events:none}' +
      '#coop-toast.show{display:block}' +
      '#coop-toast.bad{color:#ff9a6a;border-color:rgba(255,154,106,0.55)}' +
      '#coop-box button.focus{outline:2px solid #e8bd63;outline-offset:1px}' +
      '#coop-box input:focus{outline:2px solid #a8ecff;outline-offset:1px}' +
      '#coop-box button:focus{outline:2px solid #e8bd63;outline-offset:1px}' +
      // a phone on its side is short: the same controls, a little closer
      // together, so the whole panel fits without scrolling
      '@media (max-height:520px){' +
      '#coop-box{padding:8px 12px}' +
      '#coop-box h2{margin:0 0 2px;font-size:16px}' +
      '#coop-box p{margin:0 0 5px;font-size:10.5px;line-height:1.3}' +
      '#coop-name,#coop-pass{min-height:42px;padding:7px 9px;margin-bottom:5px}' +
      '#coop-row{gap:6px;flex-wrap:nowrap}' +
      '#coop-row button{flex:1 1 0;min-width:0;min-height:42px;padding:6px 2px;font-size:11px;letter-spacing:0}' +
      '#coop-pads{margin-top:5px}' +
      '#coop-pads button{min-height:38px;padding:5px 0}' +
      '#coop-status{margin-top:5px;min-height:14px}' +
      '}';
    document.head.appendChild(style);

    const btn = document.createElement('button');
    btn.id = 'coop-btn';
    btn.type = 'button';
    btn.textContent = 'CO-OP';
    btn.setAttribute('aria-label', 'Play with a friend');
    frame.appendChild(btn);

    panel = document.createElement('div');
    panel.id = 'coop-panel';
    panel.innerHTML =
      '<div id="coop-box">' +
      '<h2>CO-OP</h2>' +
      '<p>Two players, one adventure. ' + ((typeof TOUCH_UI !== 'undefined' && TOUCH_UI)
        ? 'On this phone: Player 1 uses the first pad of buttons and Player 2 gets their own blue P2 buttons.'
        : 'On this computer: one player on the keyboard, one on a second Xbox pad, or two key sets.') +
      ' Over the internet: type the same password on both devices.</p>' +
      '<input id="coop-name" type="text" maxlength="18" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="player 2 knight name" />' +
      '<input id="coop-pass" type="text" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="password (internet play)" />' +
      '<div id="coop-row">' +
      '<button id="coop-local" type="button">PLAY HERE</button>' +
      '<button id="coop-host" type="button">HOST</button>' +
      '<button id="coop-join" type="button">JOIN</button>' +
      '<button id="coop-close" type="button">CLOSE</button>' +
      '</div>' +
      '<div id="coop-pads"><button id="coop-swap" type="button">SWAP PADS</button></div>' +
      '<div id="coop-status"></div>' +
      '</div>';
    frame.appendChild(panel);

    // The panel closes before a room opens, so the room's words also go here.
    toastEl = document.createElement('div');
    toastEl.id = 'coop-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    frame.appendChild(toastEl);

    passEl = document.getElementById('coop-pass');
    statusEl = document.getElementById('coop-status');
    const nameEl = document.getElementById('coop-name');
    if (nameEl) {
      nameEl.value = p2Name() === 'PLAYER 2' ? '' : p2Name();
      nameEl.addEventListener('input', () => setP2Name(nameEl.value));
      nameEl.addEventListener('keydown', e => e.stopPropagation());
    }

    btn.addEventListener('click', () => {
      openPanel();
      const padOn = !!(window.__input && window.__input.pad && window.__input.pad());
      if (!padOn && passEl) passEl.focus();
    });
    document.getElementById('coop-close').addEventListener('click', closePanel);
    document.getElementById('coop-local').addEventListener('click', startLocal);
    document.getElementById('coop-host').addEventListener('click', startHost);
    document.getElementById('coop-join').addEventListener('click', startJoin);
    document.getElementById('coop-swap').addEventListener('click', () => {
      if (window.__pad && window.__pad.swap) padSwap = window.__pad.swap();
      else { padSwap = !padSwap; writePadSwap(); }
      const info = window.__pad ? window.__pad.info() : null;
      setStatus('PADS: ' + (info ? info : 'P1 = pad 1 · P2 = pad 2'));
      say('pickup');
    });
    passEl.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') startJoin();
    });

    // the pad moves over these five buttons, in this order (ids, not nodes:
    // other scripts may clone a button, so look it up when it is used)
    padBtns = ['coop-local', 'coop-host', 'coop-join', 'coop-close', 'coop-swap'];
  }

  // An error must never be written into a box that is already hidden.
  function setStatus(s, bad, sticky) {
    statusTxt = s ? String(s) : '';
    if (statusEl) statusEl.textContent = statusTxt;
    if (statusHide) { clearTimeout(statusHide); statusHide = null; }
    if (!toastEl) return;
    toastEl.textContent = statusTxt;
    const cl = toastEl.classList;
    if (cl) {
      if (typeof cl.toggle === 'function') { cl.toggle('show', !!statusTxt); cl.toggle('bad', !!bad); }
      else { (statusTxt ? cl.add : cl.remove).call(cl, 'show'); (bad ? cl.add : cl.remove).call(cl, 'bad'); }
    }
    if (statusTxt && !sticky) statusHide = setTimeout(() => { toastEl.classList.remove('show'); }, bad ? 9000 : 4500);
  }
  function closePanel() {
    if (panel) panel.classList.remove('show');
    focusIdx = 0;
  }

  // ---------------------------------------------------------------- pad menu
  // The panel is a real page form. A pad moves a focus ring over its buttons,
  // A presses one, B closes it. A password can be typed with the pad keyboard.
  let focusIdx = 0;
  let padBtns = [];
  let openedAt = 0;
  let painted = false;
  let paintCount = 0;
  let lastPaint = '';

  function panelOpen() {
    try { return !!(panel && panel.classList && panel.classList.contains('show')); }
    catch (e) { return false; }
  }

  function openPanel() {
    if (!panel) return false;
    closePanel();
    panel.classList.add('show');
    setStatus('');
    focusIdx = 0;
    // the A that opened the panel must not also press its first button
    openedAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    painted = false;
    paintFocus();
    say('cast');
    return true;
  }

  function paintFocus() {
    if (!padBtns.length) return;
    for (let i = 0; i < padBtns.length; i++) {
      const b = document.getElementById(padBtns[i]);
      if (!b) continue;
      const on = i === focusIdx;
      try { if (b.classList) b.classList.toggle('focus', on); } catch (e) { /* ignore */ }
      try {
        b.style.outline = on ? '2px solid #e8bd63' : 'none';
        b.style.outlineOffset = on ? '1px' : '0px';
      } catch (e) { /* ignore */ }
      if (on) { try { b.focus({ preventScroll: true }); } catch (e) { /* older page */ } }
    }
    paintCount++;
    const lb = document.getElementById(padBtns[focusIdx]);
    lastPaint = padBtns[focusIdx] + '|' + (lb ? lb.className : 'missing');
  }

  function padTypePass(btn) {
    if (!window.__padtype || !passEl) { btn.click(); return false; }
    return window.__padtype.start({
      title: 'CO-OP PASSWORD', value: passEl.value, max: 16, allow: 'text',
      done: (v) => { passEl.value = v; btn.click(); },
      cancel: () => { /* back to the panel */ }
    });
  }

  function padPanel() {
    if (!panelOpen()) return;
    if (!padBtns.length) return;
    if (window.__padtype && window.__padtype.open) return;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (now - openedAt < 220) return;          // ignore the press that opened it
    // the ring must be on screen from the first frame, before any movement
    if (!painted) { paintFocus(); painted = true; }
    const n = padBtns.length;
    const nav = (window.__input && window.__input.nav) ? window.__input.nav()
      : { up: false, down: false, left: false, right: false, a: false, b: false };
    const up = nav.up || just.ArrowUp;
    const down = nav.down || just.ArrowDown;
    const left = nav.left || just.ArrowLeft;
    const right = nav.right || just.ArrowRight;
    const yes = nav.a || nav.start || just.Enter || just.Space;
    const no = nav.b || just.Escape;
    if (up || left) { focusIdx = (focusIdx + n - 1) % n; paintFocus(); say('swing'); }
    else if (down || right) { focusIdx = (focusIdx + 1) % n; paintFocus(); say('swing'); }
    else if (no) { closePanel(); say('miss'); }
    else if (yes) {
      const btn = document.getElementById(padBtns[focusIdx]);
      if (btn) {
        const id = btn.id || '';
        const wantsPass = id === 'coop-host' || id === 'coop-join';
        const padOn = !!(window.__input && window.__input.pad && window.__input.pad());
        if (wantsPass && padOn && passEl && !String(passEl.value || '').trim()) padTypePass(btn);
        else btn.click();
      }
    }
    just.ArrowUp = just.ArrowDown = just.ArrowLeft = just.ArrowRight = false;
    just.Enter = just.Escape = false;
    mouse.justDown = false;
  }

  // Player 2's own knight name. It sits above the second knight in the world
  // and in the co-op health plate.
  function p2Name() {
    try {
      const v = localStorage.getItem(NAME_KEY);
      if (v && String(v).trim()) return String(v).trim().slice(0, 18);
    } catch (e) { /* private mode */ }
    return 'PLAYER 2';
  }

  function setP2Name(v) {
    const name = String(v || '').trim().slice(0, 18) || 'PLAYER 2';
    try { localStorage.setItem(NAME_KEY, name === 'PLAYER 2' ? '' : name); } catch (e) { /* private mode */ }
    if (p2) p2.name = name;
    return name;
  }

  // Player 1's knight name comes from the name screen (js/name.js)
  function p1Name() {
    const n = window.__name;
    const s = n && n.text ? String(n.text) : '';
    return (s || 'KNIGHT').slice(0, 18);
  }

  function readPadSwap() {
    try { return localStorage.getItem('hv-coop-pads') === '1'; } catch (e) { return false; }
  }
  function writePadSwap() {
    try { localStorage.setItem('hv-coop-pads', padSwap ? '1' : '0'); } catch (e) { /* private mode */ }
  }

  // ---------------------------------------------------------------- the knight
  function bestItem(g, kind) {
    let best = null;
    for (const it of g.run.inventory) {
      if (!it || it.kind !== kind) continue;
      if (!best || itemScore(it) > itemScore(best)) best = it;
    }
    return best;
  }

  // Player 2 shares the pack but never takes an item out of it. The best piece
  // for each slot is worn, so a second knight grows with the same loot.
  function p2Gear(g) {
    if (!p2 || !g.run) return false;
    if (p2.guestPack) return false;      // a network guest wears its own gear
    let changed = false;
    for (const kind of ['weapon', 'armor', 'relic']) {
      const best = bestItem(g, kind);
      if (best && (!p2.equipped[kind] || itemScore(best) > itemScore(p2.equipped[kind]))) {
        p2.equipped[kind] = best;
        changed = true;
      }
    }
    return changed;
  }

  function p2Stats(g) {
    if (!p2) return;
    if (p2.guestPack) {
      applyGuestPack(g);
      return;
    }
    p2.stats = computeStats({ equipped: p2.equipped, boons: g.run.boons });
    p2.maxHp = maxHpFor({ boons: g.run.boons, equipped: p2.equipped }, p2.stats);
    p2.maxMp = 70 + g.run.boons.mana + p2.stats.mana;
    p2.hp = Math.min(p2.hp, p2.maxHp);
    p2.mp = Math.min(p2.mp, p2.maxMp);
  }

  function makeP2(g, x, y) {
    const p = createPlayer(g);
    p.equipped = {
      weapon: g.run.equipped.weapon || null,
      armor: g.run.equipped.armor || null,
      relic: g.run.equipped.relic || null,
      relics: (typeof relicList === 'function' ? relicList(g.run) : [])
    };
    p.input = role === 'host' ? guestInput() : p2Input();
    p.name = p2Name();
    p.guestPack = null;
    p.downT = 0;
    g.p2 = p;
    p2 = p;
    p2Gear(g);
    p.stats = computeStats({ equipped: p.equipped, boons: g.run.boons });
    p.maxHp = maxHpFor({ boons: g.run.boons, equipped: p.equipped }, p.stats);
    p.hp = p.maxHp;
    p.maxMp = 70 + g.run.boons.mana + p.stats.mana;
    p.mp = p.maxMp;
    p.maxStam = 100;
    p.stam = 100;
    p.x = clamp(x, 4, Math.max(4, g.level.width - 30));
    p.y = y;
    p.face = 1;
    p.safeX = p.x;
    p.safeY = p.y;
    lastLevel = g.levelIndex;   // the join itself is not a level change
    scaleWorld(g);
    return p;
  }

  // Two players hurt a boss twice as fast: raise the health pools, not the
  // damage, so the fight lasts as long as a solo fight and still threatens both.
  function scaleWorld(g) {
    if (!g) return;
    for (const e of (g.enemies || [])) {
      if (e.coopScaled || e.dead) continue;
      e.hp = Math.round(e.hp * HP_SCALE);
      e.maxHp = Math.round(e.maxHp * HP_SCALE);
      e.coopScaled = true;
    }
  }

  function placeP2(g) {
    if (!p2) return;
    p2.x = clamp(g.player.x + 24, 4, Math.max(4, g.level.width - 30));
    p2.y = g.player.y;
    p2.vx = 0;
    p2.vy = 0;
    p2.state = 'idle';
    p2.t = 0;
    p2.iframes = 0.8;
    p2.safeX = p2.x;
    p2.safeY = p2.y;
  }

  function revive(p) {
    if (!p || !p.dead) return;
    p.dead = false;
    // this knight's defeated summons get another chance; the other knight's
    // summons are untouched
    if (window.__companion && window.__companion.reviveKnight) {
      window.__companion.reviveKnight(GAME, p);
    }
    p.hp = Math.max(1, Math.round(p.maxHp * 0.5));
    p.mp = Math.max(p.mp, Math.round(p.maxMp * 0.5));
    p.stam = p.maxStam;
    p.iframes = 1.6;
    p.flash = 0;
    p.state = 'idle';
    p.t = 0;
    p.ward = 0;
    try {
      floatText(GAME, p.x + p.w / 2, p.y - 10, 'RISE', '#a8ecff', 9);
      spark(GAME, p.x + p.w / 2, p.y + p.h / 2, 16, '#a8ecff', 140, 0.6);
    } catch (e) { /* drawing helpers optional in tests */ }
    banner('A FRIEND RISES', 'FIGHT ON TOGETHER', '#a8ecff');
    say('level');
  }

  function startLocal() {
    closePanel();
    if (!GAME.run || GAME.mode === 'title') startNewGame();
    role = 'local';
    if (!GAME.run || !GAME.player) return;
    setWorld(worldNg());
    if (!p2) makeP2(GAME, GAME.player.x + 24, GAME.player.y);
    GAME.mode = 'play';
    banner('PLAYER 2 JOINS', (typeof TOUCH_UI !== 'undefined' && TOUCH_UI)
      ? 'BLUE P2 BUTTONS: MOVE \u00b7 JUMP \u00b7 ATTACK \u00b7 FRIENDS ARE NEVER HIT'
      : 'PAD 2 OR ARROWS + , . / ; \'  \u00b7  FRIENDS ARE NEVER HIT', '#a8ecff');
    say('level');
  }

  function cleanupNet() {
    if (joinTimer) { clearTimeout(joinTimer); joinTimer = null; }
    if (helloTimer) { clearInterval(helloTimer); helloTimer = null; }
    lastHostMode = 'play';
    if (conn) { try { conn.close(); } catch (e) { /* ignore */ } }
    conn = null;
    if (peer) { try { if (typeof peer.destroy === 'function') peer.destroy(); } catch (e) { /* ignore */ } }
    peer = null;
    guestIn = null;
    guestEdge = {};
    guestPack = null;
    lastInN = -1;
    remote = false;
  }

  function stopCoop() {
    const wasGuest = role === 'guest';
    tok++;                              // every callback of the old room is stale now
    cleanupNet();
    GAME.p2 = null;
    p2 = null;
    other = null;
    role = null;
    reviveT = 0;
    setStatus('');
    if (wasGuest) returnHome();
    else setWorld(GAME.run ? (GAME.run.ng || 0) : null);
  }

  // the world returns to one pair of shoulders when a guest leaves
  function restoreSolo(g) {
    if (!g || g.p3 || g.p4) return;
    for (const e of (g.enemies || [])) {
      if (!e.coopScaled || e.dead) continue;
      e.hp = Math.max(1, Math.round(e.hp / HP_SCALE));
      e.maxHp = Math.max(1, Math.round(e.maxHp / HP_SCALE));
      e.coopScaled = false;
    }
    g.partyPrevN = 1;
  }

  // a join that never reached the host: close everything and let the knight
  // walk their own road again. The home run was never touched.
  function failJoin() {
    tok++;
    cleanupNet();
    if (role === 'guest') role = null;
    guestHome = null;
  }

  function packetHello() {
    return { t: 'hello', lv: GAME.levelIndex, ng: worldNg(), tier: (window.__ng && window.__ng.tier) ? window.__ng.tier() : Math.min(20, worldNg()) };
  }

  function sendHello() {
    if (!conn || !conn.open) return;
    try { conn.send(packetHello()); } catch (e) { /* a closing connection */ }
  }

  // The first hello can leave before the guest's channel is listening. Repeat
  // it until the guest's own sheet arrives, then stop.
  function startHello() {
    stopHello();
    sendHello();
    let n = 0;
    helloTimer = setInterval(() => {
      if (!conn || !conn.open || guestPack || n++ >= 12) { stopHello(); return; }
      sendHello();
    }, 400);
  }

  function stopHello() {
    if (helloTimer) { clearInterval(helloTimer); helloTimer = null; }
  }

  // ---------------------------------------------------------------- input
  function keySet() {
    return (window.__keys && window.__keys.p2) ? window.__keys.p2 : null;
  }

  function padState() {
    return (window.__pad2 && window.__pad2.state) ? window.__pad2.state : null;
  }

  // Player 2's own keys and own pad. Nothing here reads Player 1's maps.
  function p2Input() {
    return {
      left: () => { const k = keySet(); return !!(k && k.left()) || !!(padState() && padState().left); },
      right: () => { const k = keySet(); return !!(k && k.right()) || !!(padState() && padState().right); },
      jumpHeld: () => { const k = keySet(); return !!(k && k.jumpHeld()) || !!(padState() && padState().jumpHeld); },
      jump: () => { const k = keySet(); return !!(k && k.jump()) || !!(padState() && padState().jump); },
      light: () => { const k = keySet(); return !!(k && k.light()) || !!(padState() && padState().light); },
      fireHeld: () => {
        const k = keySet();
        if (k && ((k.lightHeld && k.lightHeld()) || (k.castHeld && k.castHeld()))) return true;
        const st = padState();
        return !!(st && (st.light || st.cast));
      },
      heavy: () => { const k = keySet(); return !!(k && k.heavy()) || !!(padState() && padState().heavy); },
      roll: () => { const k = keySet(); return !!(k && k.roll()) || !!(padState() && padState().roll); },
      cast: () => { const k = keySet(); return !!(k && k.cast()) || !!(padState() && padState().cast); },
      ability: () => { const k = keySet(); return !!(k && k.ability()) || !!(padState() && padState().ability); },
      flask: () => { const k = keySet(); return !!(k && k.flask()) || !!(padState() && padState().flask); },
      interact: () => { const k = keySet(); return !!(k && k.interact()) || !!(padState() && padState().interact); },
      s1: () => false, s2: () => false, s3: () => false
    };
  }

  function guestInput() {
    const tap = n => {
      if (!guestEdge[n]) return false;
      guestEdge[n] = false;
      return true;
    };
    return {
      left: () => !!(guestIn && guestIn.l),
      right: () => !!(guestIn && guestIn.r),
      jumpHeld: () => !!(guestIn && guestIn.jh),
      fireHeld: () => !!(guestIn && guestIn.lh),
      jump: () => tap('jump'),
      light: () => tap('light'),
      heavy: () => tap('heavy'),
      roll: () => tap('roll'),
      cast: () => tap('cast'),
      ability: () => tap('ability'),
      flask: () => tap('flask'),
      interact: () => tap('interact'),
      s1: () => false, s2: () => false, s3: () => false
    };
  }

  // ---------------------------------------------------------------- network host
  function startHost(passArg) {
    const pass = String(passArg || (passEl ? passEl.value : '')).trim();
    if (pass.length < 3) { setStatus('USE AT LEAST 3 LETTERS', true); return; }
    if (!window.Peer) { setStatus('NO NETWORK: CHECK YOUR INTERNET', true); return; }
    if (role === 'host' && conn && conn.open) { setStatus('PLAYER 2 IS ALREADY HERE', true); return; }
    if (role) stopCoop();
    closePanel();
    if (!GAME.run || GAME.mode === 'title') startNewGame();
    role = 'host';
    GAME.p2 = null;
    p2 = null;
    guestPack = null;
    setWorld(worldNg());
    setStatus('OPENING ROOM…', false, true);
    const mine = ++tok;
    peer = new window.Peer(roomId(pass), { debug: 0 });
    peer.on('open', () => { if (mine === tok) setStatus('ROOM OPEN · WAITING FOR PLAYER 2', false, true); });
    peer.on('error', e => {
      if (mine !== tok) return;
      const t = (e && e.type) ? e.type : 'unknown';
      setStatus('ROOM ERROR: ' + (t === 'unavailable-id' ? 'THAT PASSWORD IS IN USE · TRY ANOTHER' : t.toUpperCase()), true);
      if (!conn || !conn.open) { tok++; cleanupNet(); role = null; }
    });
    peer.on('connection', c => {
      if (mine !== tok) { try { c.close(); } catch (e) { /* a stale room */ } return; }
      if (conn) { try { c.close(); } catch (e) { /* one guest only */ } return; }
      conn = c;
      c.on('open', () => {
        if (!p2) makeP2(GAME, GAME.player.x + 26, GAME.player.y);
        startHello();
        banner('PLAYER 2 JOINED', 'FIGHT TOGETHER', '#a8ecff');
        say('level');
      });
      c.on('data', d => {
        if (!d) return;
        if (d.t === 'join' && d.pack) {
          guestPack = d.pack;
          applyGuestPack(GAME);
          stopHello();
          setStatus('PLAYER 2 IS IN THE WORLD', false);
          return;
        }
        if (d.t !== 'in') return;
        guestIn = d;
        if (d.n !== lastInN) {
          lastInN = d.n;
          guestEdge.jump = guestEdge.jump || !!d.j;
          guestEdge.light = guestEdge.light || !!d.li;
          guestEdge.heavy = guestEdge.heavy || !!d.he;
          guestEdge.roll = guestEdge.roll || !!d.ro;
          guestEdge.cast = guestEdge.cast || !!d.ca;
          guestEdge.ability = guestEdge.ability || !!d.ab;
          guestEdge.flask = guestEdge.flask || !!d.fl;
          guestEdge.interact = guestEdge.interact || !!d.in;
        }
      });
      c.on('close', () => {
        if (conn !== c) return;
        conn = null;
        guestPack = null;
        guestIn = null;
        guestEdge = {};
        lastInN = -1;
        stopHello();
        GAME.p2 = null;
        p2 = null;
        restoreSolo(GAME);
        if (role === 'host') setStatus('PLAYER 2 LEFT · THE ROOM IS STILL OPEN', true, true);
        banner('PLAYER 2 LEFT', 'THE ROOM IS STILL OPEN', '#9aa3b2');
      });
    });
  }

  function packPlayer(p) {
    if (!p) return null;
    return {
      x: Math.round(p.x), y: Math.round(p.y), f: p.face, s: p.state,
      a: +(p.anim || 0).toFixed(2), hp: Math.round(p.hp), mh: p.maxHp,
      mp: Math.round(p.mp), mm: p.maxMp, st: Math.round(p.stam), ms: p.maxStam,
      fl: p.flash > 0 ? 1 : 0, d: p.dead ? 1 : 0, sp: p.spell,
      ob: (p.odinBuff || (p.guestPack && p.guestPack.odinBuff)) ? 1 : 0
    };
  }

  // the room the host is in when it is not a campaign level: the guest's
  // screen draws the same room, so an event is never played blind
  let shellRef = null, shellJson = null, shellId = 0, shellHold = 0, stateN = 0;
  function shellOf(level) {
    try {
      const stack = [];
      const s = JSON.stringify(level, function (k, v) {
        if (typeof v === 'function') return undefined;
        if (k && k.charAt(0) === '_') return undefined;
        if (v && typeof v === 'object') {
          while (stack.length && stack[stack.length - 1] !== this) stack.pop();
          if (stack.indexOf(v) >= 0) return undefined;     // a true cycle only
          stack.push(v);
        }
        return v;
      });
      return (s && s.length < 60000) ? s : null;
    } catch (e) { return null; }
  }

  function sendState(g) {
    if (!conn || !conn.open) return;
    stateN++;
    let sh = null, sid = 0;
    if (g.level && g.level.__hvEvent) {
      if (g.level !== shellRef) { shellRef = g.level; shellJson = shellOf(g.level); shellId++; shellHold = 4; }
      sid = shellId;
      if (shellJson && (shellHold > 0 || stateN % 25 === 0)) { sh = shellJson; shellHold--; }
    } else {
      shellRef = null; shellJson = null; shellId = 0;
    }
    const en = [];
    for (const e of g.enemies) {
      if (e.dead) continue;
      en.push({
        t: e.type, x: Math.round(e.x), y: Math.round(e.y), w: e.w, h: e.h,
        f: e.face, s: e.state, hp: Math.round(e.hp), mh: e.maxHp,
        hu: e.hurt > 0 ? 1 : 0, a: +(e.anim || 0).toFixed(2),
        z: e.zombie ? 1 : 0, r: e.raptor ? 1 : 0, x2: e.trex ? 1 : 0, hn: e.hunter ? 1 : 0
      });
    }
    const pr = [];
    for (const p of g.projectiles) {
      if (p.dead) continue;
      pr.push({ x: Math.round(p.x), y: Math.round(p.y), r: p.r, c: p.color, vx: Math.round(p.vx), vy: Math.round(p.vy), k: p.kind });
      if (pr.length >= 40) break;
    }
    const b = g.boss && !g.boss.dead ? {
      x: Math.round(g.boss.x), y: Math.round(g.boss.y), s: g.boss.state,
      hp: Math.round(g.boss.hp), mh: g.boss.maxHp, f: g.boss.face,
      a: +(g.boss.anim || 0).toFixed(2), e: g.boss.enraged ? 1 : 0,
      nt: g.boss.ngTier | 0,
      na: g.boss.ngMove ? g.boss.ngMove.id : '',
      nk: g.boss.ngTell ? g.boss.ngTell.shape : '',
      nx: g.boss.ngTell ? Math.round(g.boss.ngTell.x) : 0,
      ny: g.boss.ngTell ? Math.round(g.boss.ngTell.y) : 0,
      nr: g.boss.ngTell ? Math.round(g.boss.ngTell.r || 0) : 0,
      nang: g.boss.ngTell ? +(g.boss.ngTell.ang || 0).toFixed(2) : 0,
      nlen: g.boss.ngTell ? Math.round(g.boss.ngTell.len || 0) : 0,
      np: g.boss.ngTell && g.boss.ngTell.points ? g.boss.ngTell.points.map(p => ({ x: Math.round(p.x || 0), y: Math.round(p.y || 0), a: +(p.a || 0).toFixed(2) })) : null
    } : null;
    conn.send({
      t: 'state', lv: g.levelIndex, cam: Math.round(g.cam.x), ng: worldNg(),
      p1: packPlayer(g.player), p2: packPlayer(p2), en: en, pr: pr, b: b,
      n1: p1Name(), n2: p2 ? p2.name : '',
      gate: g.level && g.level.gateOpen ? 1 : 0,
      bn: g.banner ? { text: g.banner.text, sub: g.banner.sub, t: +(g.banner.t || 0).toFixed(2), color: g.banner.color } : null,
      ch: (g.level && Array.isArray(g.level.chests)) ? g.level.chests.map(c => (c.opened ? 1 : 0)) : [],
      em: (g.level && g.level.ember && g.level.ember.used) ? 1 : 0,
      mode: g.mode, sid: sid, sh: sh
    });
  }

  // ---------------------------------------------------------------- network guest
  function rememberHome() {
    if (!GAME.run) return false;
    guestHome = {
      run: clone(GAME.run),
      level: GAME.levelIndex,
      hp: GAME.player ? GAME.player.hp : 0,
      mp: GAME.player ? GAME.player.mp : 0,
      corpses: clone(GAME.corpses) || [],
      deaths: GAME.deaths || 0,
      kills: GAME.kills || 0
    };
    return true;
  }

  function sendJoinPack() {
    if (!conn || !conn.open || !GAME.run) return false;
    const pack = packOfRun(GAME.run);
    if (!pack) return false;
    conn.send({ t: 'join', pack: pack });
    return true;
  }

  function startJoin(passArg) {
    const pass = String(passArg || (passEl ? passEl.value : '')).trim();
    if (pass.length < 3) { setStatus('USE AT LEAST 3 LETTERS', true); return; }
    if (!window.Peer) { setStatus('NO NETWORK: CHECK YOUR INTERNET', true); return; }
    if (role === 'guest' && conn && conn.open && remote) { setStatus('YOU ARE ALREADY IN A ROOM', true); return; }
    if (role) stopCoop();
    closePanel();
    role = 'guest';
    guestHome = null;
    hostNg = null;
    remote = false;
    const mine = ++tok;
    setStatus('LOOKING FOR THE ROOM…', false, true);
    peer = new window.Peer({ debug: 0 });
    peer.on('open', () => {
      if (mine !== tok) return;
      conn = peer.connect(roomId(pass), { reliable: true });
      conn.on('open', () => { if (mine === tok) setStatus('CONNECTED · WAITING FOR THE HOST', false, true); });
      conn.on('data', d => { if (mine === tok) onGuestData(d); });
      conn.on('close', () => {
        if (mine !== tok) return;
        if (remote) {
          setStatus('THE HOST LEFT · YOUR OWN RUN IS BACK', true);
          returnHome();
          cleanupNet();
        } else {
          setStatus('THE HOST CLOSED THE ROOM BEFORE THE GAME STARTED', true);
          failJoin();
        }
      });
      joinTimer = setTimeout(() => {
        if (mine !== tok || remote) return;
        setStatus('NO ANSWER FROM THE ROOM · CHECK THE PASSWORD AND THE HOST', true);
        failJoin();
      }, JOIN_TIMEOUT_MS);
    });
    peer.on('error', e => {
      if (mine !== tok || remote) return;
      const t = (e && e.type) ? e.type : 'unknown';
      setStatus(t === 'peer-unavailable' ? 'NO ROOM WITH THAT PASSWORD · CHECK IT AND TRY AGAIN'
        : 'CANNOT JOIN: ' + t.toUpperCase(), true);
      failJoin();
    });
  }

  function onGuestData(d) {
    if (!d) return;
    if (d.t === 'hello') { joinAsGuest(d); return; }
    if (d.t !== 'state') return;
    if (!remote) joinAsGuest(d);        // a lost hello never strands the guest
    if (!remote) return;
    if (d.ng !== undefined && d.ng !== null) {
      hostNg = Math.max(0, parseInt(d.ng, 10) || 0);
      setWorld(hostNg);
    }
    applyState(d);
  }

  // Keep the guest's own character. If there is no live run, wake the saved
  // one; only a completely new profile starts a new run. A level must always
  // exist: a guest who joined from the title screen used to stare at the title.
  function joinAsGuest(d) {
    if (joinTimer) { clearTimeout(joinTimer); joinTimer = null; }
    if (remote) { sendJoinPack(); return; }   // a repeated hello only asks for the pack
    if (!GAME.run) {
      if (window.__save && window.__save.has && window.__save.has()) window.__save.load();
      if (!GAME.run) startNewGame();
    }
    if (GAME.run && GAME.run.ng === undefined) GAME.run.ng = (window.__ng && window.__ng.level) ? window.__ng.level() : 0;
    rememberHome();
    hostNg = Math.max(0, parseInt(d && d.ng, 10) || 0);
    setWorld(hostNg);
    const want = (d && d.lv !== undefined && d.lv !== null) ? (d.lv | 0) : (GAME.levelIndex | 0);
    const lv = (want >= 0 && want < LEVEL_TOTAL) ? want : 0;
    if (!GAME.level || GAME.levelIndex !== lv) loadLevel(lv, false);
    GAME.mode = 'play';
    remote = true;
    sendJoinPack();
    setStatus('YOU JOINED · NG+' + hostNg, false);
    banner('YOU JOINED  ·  NG+' + hostNg, 'YOUR OWN KNIGHT  ·  THE HOST\'S WORLD', '#a8ecff');
    say('level');
  }

  function applyPlayer(p, s) {
    p.x = s.x;
    p.y = s.y;
    p.face = s.f;
    p.state = s.s;
    p.anim = s.a;
    p.hp = s.hp;
    p.maxHp = s.mh;
    p.mp = s.mp;
    p.maxMp = s.mm;
    p.stam = s.st;
    p.maxStam = s.ms;
    p.flash = s.fl ? 0.1 : 0;
    p.dead = !!s.d;
    p.spell = s.sp;
    p.odinBuff = !!s.ob;          // the guest's own screen shows its own +70%
  }

  function buildShell(g, sh, sid) {
    let lv = null;
    try { lv = JSON.parse(sh); } catch (e) { lv = null; }
    if (!lv || !lv.def) return false;
    lv.__remote = true;
    lv.plats = lv.plats || [];
    lv.grounds = lv.grounds || [];
    lv.deco = lv.deco || [];
    lv.chests = lv.chests || [];
    lv.spawn = lv.spawn || { x: 54 };
    lv.ember = lv.ember || { x: -999, y: -999 };
    lv.gate = lv.gate || { x: -999 };
    lv.width = lv.width || 1280;
    lv.groundY = lv.groundY || 300;
    g.level = lv;
    g.__shellId = sid;
    g.corpses = [];
    g.boss = null;
    return true;
  }

  function applyState(s) {
    const g = GAME;
    if (!g.run) return;
    // an event may set levelIndex to -1 or a hall number: only a real campaign
    // level is loaded on this screen
    const lv = (typeof s.lv === 'number' && s.lv >= 0 && s.lv < LEVEL_TOTAL) ? s.lv : null;
    // an event room from the host replaces the guest's own level for the stay
    const sid = s.sid | 0;
    if (sid > 0) {
      if (s.sh && (g.__shellId !== sid || !g.level || !g.level.__remote)) buildShell(g, s.sh, sid);
    } else if (g.level && g.level.__remote) {
      g.__shellId = 0;
      g.level = null;
      const back = lv !== null ? lv : (typeof g.levelIndex === 'number' && g.levelIndex >= 0 ? g.levelIndex : 0);
      loadLevel(back, false);
    }
    if (lv !== null && !(g.level && g.level.__remote) && (!g.level || lv !== g.levelIndex)) loadLevel(lv, false);
    const hostMode = s.mode || 'play';
    g.mode = hostMode === 'dead' ? 'dead' : 'play';
    g.banner = s.bn ? { text: s.bn.text, sub: s.bn.sub, t: s.bn.t, color: s.bn.color } : null;
    // The guest sends input but does not run the world. While the host is
    // paused or inside an event, keep one clear line on the guest's screen so
    // a still picture never looks like a broken game.
    if (hostMode !== 'play' && hostMode !== 'dead') {
      banner(hostMode === 'paused' ? 'PLAYER 1 IS PAUSED' : 'PLAYER 1 IS IN AN EVENT',
        hostMode === 'paused' ? 'THE FIGHT WAITS' : 'WAIT FOR THEM TO RETURN', '#e8bd63');
    }
    lastHostMode = hostMode;
    if (g.level) {
      g.level.gateOpen = !!s.gate;
      if (s.ch && Array.isArray(g.level.chests)) for (let i = 0; i < g.level.chests.length; i++) g.level.chests[i].opened = !!s.ch[i];
      if (g.level.ember) g.level.ember.used = !!s.em;
    }

    g.p2 = null;
    if (!other) other = createPlayer(g);
    other.name = s.n1 || 'PLAYER 1';
    if (s.n2) g.player.name = s.n2;
    if (s.p1) applyPlayer(other, s.p1);
    if (s.p2) applyPlayer(g.player, s.p2);
    // this guest fell in the host's world: the buff ends here and in the
    // character waiting back home. The host's own knight is untouched.
    if (s.p2 && s.p2.d) {
      if (g.run) g.run.odinBuff = false;
      if (GAME.player) GAME.player.odinBuff = false;
      if (guestHome && guestHome.run) guestHome.run.odinBuff = false;
    }

    g.enemies = (s.en || []).map(d => {
      const e = createEnemy(d.t, d.x, d.y, g.levelIndex);
      e.x = d.x;
      e.y = d.y;
      e.w = d.w;
      e.h = d.h;
      e.face = d.f;
      e.state = d.s;
      e.hp = d.hp;
      e.maxHp = d.mh;
      e.hurt = d.hu ? 0.1 : 0;
      e.anim = d.a || 0;
      if (d.z) e.zombie = 1;
      if (d.r) e.raptor = 1;
      if (d.x2) e.trex = 1;
      if (d.hn) e.hunter = 1;
      return e;
    });

    if (s.b && g.level && g.level.boss) {
      // an event boss can be a body built by its own module: the mirrored room
      // carries its data, not its code, so a guest only draws what it can build
      if (!g.boss) { try { g.boss = createBoss(g.level.boss, g.levelIndex); } catch (e) { g.boss = null; } }
      if (!g.boss) return guestFrame(g, s.pr);
      const b = g.boss;
      b.x = s.b.x;
      b.y = s.b.y;
      b.state = s.b.s;
      b.hp = s.b.hp;
      b.maxHp = s.b.mh;
      b.face = s.b.f;
      b.anim = s.b.a;
      b.enraged = !!s.b.e;
      b.ngTier = s.b.nt | 0;
      // The guest does not run the boss AI. It gets enough of the host's new
      // attack state to draw the same readable mark before the hit lands.
      b.ngMove = s.b.na ? { id: s.b.na } : null;
      b.ngTell = s.b.nk ? {
        shape: s.b.nk, x: s.b.nx, y: s.b.ny, r: s.b.nr,
        ang: s.b.nang, len: s.b.nlen, points: s.b.np || []
      } : null;
      b.dead = false;
    } else {
      g.boss = null;
    }

    g.projectiles = (s.pr || []).map(p => ({
      x: p.x, y: p.y, vx: p.vx, vy: p.vy, r: p.r, color: p.c,
      kind: p.k, team: 'enemy', life: 1, dead: false
    }));

    guestFrame(g, s.pr);
  }

  function guestFrame(g, pr) {
    g.projectiles = (pr || []).map(p => ({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, r: p.r, color: p.c, kind: p.k, team: 'enemy', life: 1, dead: false }));
    // the guest's camera follows the guest's own knight
    const target = clamp(g.player.x + g.player.w / 2 - W * 0.45, 0, Math.max(0, g.level.width - W));
    g.cam.x = lerp(g.cam.x, target, 0.25);
  }

  // The guest's own pad. A hosted screen skips the normal update chain, so the
  // pad is read here too, next to the keyboard, and not only by the poll.
  function padNow() {
    return (window.__pad && window.__pad.state) ? window.__pad.state : null;
  }

  function collectPresses() {
    const P = padNow();
    if (K.jump() || (P && P.jump)) guestEdge.jump = true;
    if (K.light() || (P && P.light)) guestEdge.light = true;
    if (K.heavy() || (P && P.heavy)) guestEdge.heavy = true;
    if (K.roll() || (P && P.roll)) guestEdge.roll = true;
    if (K.cast() || (P && P.cast)) guestEdge.cast = true;
    if (K.ability() || (P && P.ability)) guestEdge.ability = true;
    if (K.flask() || (P && P.flask)) guestEdge.flask = true;
    if (K.interact() || (P && P.interact)) guestEdge.interact = true;
  }

  function sendInput() {
    if (!conn || !conn.open) return;
    const P = padNow();
    const held = n => !!(K[n] && K[n]()) || !!(P && P[n]);
    conn.send({
      t: 'in', n: seq++,
      l: held('left') ? 1 : 0, r: held('right') ? 1 : 0, jh: held('jumpHeld') ? 1 : 0,
      lh: ((typeof keys !== 'undefined' && window.__keys && window.__keys.binds &&
        (keys[window.__keys.binds.light] || keys[window.__keys.binds.cast])) ||
        (P && (P.light || P.cast))) ? 1 : 0,
      j: guestEdge.jump ? 1 : 0, li: guestEdge.light ? 1 : 0, he: guestEdge.heavy ? 1 : 0,
      ro: guestEdge.roll ? 1 : 0, ca: guestEdge.cast ? 1 : 0,
      ab: guestEdge.ability ? 1 : 0,
      fl: guestEdge.flask ? 1 : 0, in: guestEdge.interact ? 1 : 0
    });
    guestEdge = {};
  }

  // ---------------------------------------------------------------- frames
  function coopTick(g, dt) {
    if (!p2 || !g.level) return;

    if (g.levelIndex !== lastLevel) {
      lastLevel = g.levelIndex;
      placeP2(g);
      p2.hp = p2.maxHp;
      p2.mp = p2.maxMp;
      p2.stam = p2.maxStam;
      p2.dead = false;
    } else if (p2.y > H + 180 || p2.x < -60 || p2.x > g.level.width + 60) {
      // fell out of the world or the arena moved: come back beside the friend
      placeP2(g);
    } else if (!p2.dead && Math.abs(p2.x - g.player.x) > 1100) {
      // one knight ran far ahead: the other catches up, no progress is lost
      placeP2(g);
    } else if (!p2.dead && g.level.arenaStart && g.player.x > g.level.arenaStart + 20 &&
               p2.x < g.level.arenaStart - 40) {
      // the fog wall closed on Player 1: Player 2 steps in with them
      placeP2(g);
    }

    if (p2Gear(g)) p2Stats(g);

    // death and revival: standing beside a fallen friend brings them back
    const p1 = g.player;
    if (p2.dead && p1 && !p1.dead) {
      const near = Math.abs(p2.x - p1.x) < REVIVE_RANGE && Math.abs(p2.y - p1.y) < 70;
      reviveT = near ? reviveT + dt : 0;
      if (reviveT >= REVIVE_TIME) { reviveT = 0; revive(p2); }
    } else if (p1 && p1.dead && !p2.dead) {
      const near = Math.abs(p1.x - p2.x) < REVIVE_RANGE && Math.abs(p1.y - p2.y) < 70;
      reviveT = near ? reviveT + dt : 0;
      if (reviveT >= REVIVE_TIME) { reviveT = 0; revive(p1); }
    } else {
      reviveT = 0;
    }

    // the second knight's death is not the end of the run
    if (p2.dead && g.mode === 'play' && p2.downT === 0) {
      p2.downT = g.time;
      banner('PLAYER 2 IS DOWN', 'STAND BESIDE THEM TO REVIVE', '#ff9a6a');
      say('die');
    }
    if (p2.dead) {
      p2.odinBuff = false;
      if (p2.guestPack) p2.guestPack.odinBuff = false;
    }
    if (!p2.dead) p2.downT = 0;

    if (role === 'host' && conn && conn.open) {
      sendT += dt;
      if (sendT >= 1 / STATE_HZ) { sendT = 0; sendState(g); }
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (role === 'guest' && remote) {
      // The guest's own pad must still be read: the normal update chain, which
      // polls it, does not run while the host's world plays on this screen.
      if (window.__pad && typeof window.__pad.poll === 'function') { try { window.__pad.poll(); } catch (e) { /* no pad */ } }
      g.time += dt;
      if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }
      collectPresses();
      inputT += dt;
      if (inputT >= 1 / INPUT_HZ) { inputT = 0; sendInput(); }
      endFrameInput();
      const bodyEl = document.body;
      if (bodyEl && bodyEl.dataset && bodyEl.dataset.mode !== g.mode) bodyEl.dataset.mode = g.mode;
      return;
    }
    baseUpdate(dt);
    if ((role === 'local' || role === 'host') && p2 && g.mode === 'play') coopTick(g, dt);
    // The guest must keep receiving the world while the host pauses, opens the
    // armaments or dies. Otherwise the guest's screen freezes with no word.
    if (role === 'host' && p2 && conn && conn.open && g.mode !== 'play') {
      sendT += dt;
      if (sendT >= 1 / STATE_HZ) { sendT = 0; sendState(g); }
    }
    // on the pause screen, 9 hands the two pads over without unplugging them
    if (p2 && g.mode === 'paused' && just.Digit9) {
      const on = window.__coop.swapPads();
      banner('PADS SWAPPED', on ? 'PLAYER 1 HAS PAD 2' : 'PLAYER 1 HAS PAD 1', '#a8ecff');
      say('pickup');
    }
  };

  // bosses pick the nearest living knight for the frame (see nearestPlayer)
  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if ((role !== 'host' && role !== 'local') || !b) { baseUpdateBoss(g, b, dt); return; }
    const pick = nearestPlayer(g, b.x);
    if (!pick || pick === g.player) { baseUpdateBoss(g, b, dt); return; }
    const real = g.player, realSt = g.stats;
    g.player = pick;
    if (pick.stats) g.stats = pick.stats;
    try { baseUpdateBoss(g, b, dt); }
    finally { g.player = real; g.stats = realSt; }
  };

  // every new enemy is sized for two players; bosses are sized by
  // js/bossscale.js, which reads the real party count
  const baseCreateEnemy = createEnemy;
  createEnemy = function (type, x, y, level) {
    const e = baseCreateEnemy(type, x, y, level);
    if (p2) { e.hp = Math.round(e.hp * HP_SCALE); e.maxHp = e.hp; e.coopScaled = true; }
    return e;
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    baseLoadLevel(i, fresh);
    if ((role === 'host' || role === 'local') && GAME.run) setWorld(worldNg());
    if (!p2) return;
    if (fresh && !p2.guestPack) {
      p2.equipped = {
        weapon: GAME.run.equipped.weapon || null,
        armor: GAME.run.equipped.armor || null,
        relic: GAME.run.equipped.relic || null,
        relics: (typeof relicList === 'function' ? relicList(GAME.run) : [])
      };
      if (p2Gear(GAME)) p2Stats(GAME);
      p2.maxHp = maxHpFor({ boons: GAME.run.boons, equipped: p2.equipped }, p2.stats);
    }
    p2.dead = false;
    p2.hp = p2.maxHp;
    p2.mp = p2.maxMp;
    p2.stam = p2.maxStam;
    placeP2(GAME);
    lastLevel = i;
  };

  const baseRefreshStats = refreshStats;
  refreshStats = function () {
    baseRefreshStats();
    if (p2 && GAME.run) p2Stats(GAME);
  };

  // a name over the knight's head, on a dark strip so it stays readable
  // a name plate with a thin health line along its bottom edge
  function knightTag(g, p, label, color, y, frac) {
    const t = String(label || '').toUpperCase().slice(0, 18);
    if (!t) return;
    const cx = p.x + p.w / 2 - g.cam.x;
    const w = textWidth(t, 7) + 8;
    rect(cx - w / 2, y - 2, w, 13, 'rgba(6,8,12,0.78)');
    rect(cx - w / 2, y - 2, w, 1, 'rgba(0,0,0,0.6)');
    text(t, cx, y, 7, color, 'center');
    if (frac != null) {
      rect(cx - w / 2 + 2, y + 9, w - 4, 2, 'rgba(0,0,0,0.7)');
      rect(cx - w / 2 + 2, y + 9, (w - 4) * clamp(frac, 0, 1), 2, '#7fd2a0');
    }
  }

  // draw the other knight's body
  function drawKnight(g, p, color) {
    if (!p || p.dead) return;
    const accent = g.level.def.accent;
    g.level.def.accent = color;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    drawPlayer(g, p);
    ctx.restore();
    g.level.def.accent = accent;
  }

  // the name and the little health bar, drawn in the render pass so a speech
  // box or a banner can never hide them
  function drawKnightUI(g, p, tag, color, lift, low) {
    if (!p) return;
    const sx = p.x + p.w / 2 - g.cam.x;
    if (sx < -40 || sx > W + 40) return;
    const nameY = low ? p.y + p.h + 12 : p.y - 24 - (lift || 0);
    if (p.dead) {
      rect(sx - 12, p.y + p.h - 3, 24, 3, color);
      knightTag(g, p, tag + ' DOWN', color, nameY, 1 - clamp(reviveT / REVIVE_TIME, 0, 1));
      return;
    }
    knightTag(g, p, tag, color, nameY, p.hp / p.maxHp);
  }

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (g.mode !== 'play' && g.mode !== 'paused') return;
    if ((role === 'local' || role === 'host') && p2) drawKnight(g, p2, '#a8ecff');
    if (role === 'guest' && other) drawKnight(g, other, '#e8bd63');
  };

  // the names are drawn in a later pass, so a speech bubble can never hide them
  const baseRenderCoop = render;
  render = function () {
    baseRenderCoop();
    const g = GAME;
    if (!g || !g.level || g.mode !== 'play') return;
    if (role !== 'local' && role !== 'host' && role !== 'guest') return;

    const list = [];
    if (role === 'guest') {
      if (other) list.push({ p: other, tag: other.name || 'PLAYER 1', color: '#e8bd63' });
      if (g.player) list.push({ p: g.player, tag: g.player.name || 'PLAYER 2', color: '#a8ecff' });
    } else if (p2) {
      if (g.player) list.push({ p: g.player, tag: p1Name(), color: '#e8bd63' });
      list.push({ p: p2, tag: p2.name, color: '#a8ecff' });
    }
    if (!list.length) return;

    // when the two knights stand together, the gold name sits one line higher
    const alive = list.filter(e => e.p && !e.p.dead);
    const close = alive.length === 2 && Math.abs(alive[0].p.x - alive[1].p.x) < 90;
    const talking = !!(window.__quips && __quips.active);
    for (const e of list) {
      const lift = close && e.color === '#e8bd63' ? 12 : 0;
      // a speech bubble sits where the name would be: drop that name below the feet
      const low = talking && e.p === g.player;
      drawKnightUI(g, e.p, e.tag, e.color, lift, low);
    }
  };

  // the second health bar and the revive note
  const baseDrawHUD = drawHUD;
  drawHUD = function (g) {
    baseDrawHUD(g);
    if (g.mode !== 'play') return;
    // guest: the vitals above are its own knight; the host's knight gets its
    // own plate, so the guest can see how Player 1 is faring
    if (role === 'guest') {
      if (!other) return;
      const bossOn = !!(g.boss && !g.boss.dead && g.boss.state !== 'intro');
      // on a touch screen the HUD row shifts the vitals down (js/touchhud.js):
      // the second plate starts right under them, never on top of them
      const gy = (TOUCH_UI ? 34 + (window.__hudShift ? window.__hudShift.extra : 0) + 76 : 72) + (bossOn ? 54 : 0);
      rect(8, gy, 240, 34, 'rgba(8,10,14,0.78)');
      rect(8, gy, 240, 1, 'rgba(232,189,99,0.45)');
      text(String(other.name || 'PLAYER 1').toUpperCase(), 16, gy + 5, 6, '#e8bd63');
      if (other.dead) {
        text('DOWN  ·  THEY WILL RISE', 16, gy + 15, 6, '#ff9a6a');
      } else {
        bar(16, gy + 13, 200, 8, other.hp, other.maxHp, '#c9a24a', '#1a140a');
        text(Math.ceil(other.hp) + ' / ' + other.maxHp, 16, gy + 24, 6, '#c3cad8');
      }
      return;
    }
    if (!p2 || (role !== 'local' && role !== 'host')) return;
    // the arcade boss plate owns the band under the vitals: step below it
    const bossOn = !!(g.boss && !g.boss.dead && g.boss.state !== 'intro');
    const y = (TOUCH_UI ? 34 + (window.__hudShift ? window.__hudShift.extra : 0) + 76 : 72) + (bossOn ? 54 : 0);
    rect(8, y, 240, 34, 'rgba(8,10,14,0.78)');
    rect(8, y, 240, 1, 'rgba(168,236,255,0.45)');
    text('PLAYER 2', 16, y + 5, 6, '#a8ecff');
    if (p2.dead) {
      text('DOWN  ·  STAND CLOSE TO REVIVE', 16, y + 15, 6, '#ff9a6a');
      if (reviveT > 0) {
        rect(16, y + 24, 200, 3, 'rgba(0,0,0,0.6)');
        rect(16, y + 24, 200 * clamp(reviveT / REVIVE_TIME, 0, 1), 3, '#7fd2a0');
      }
    } else {
      bar(16, y + 13, 100, 8, p2.hp, p2.maxHp, '#3f7fc2', '#0f1a2a');
      bar(120, y + 13, 56, 5, p2.stam, p2.maxStam, '#5fbf6a', '#12211a');
      bar(180, y + 13, 40, 5, p2.mp, p2.maxMp, '#4f8ce8', '#101a2c');
      rect(16, y + 25, 4, 4, '#a8ecff');
      const gear = p2.equipped && p2.equipped.weapon ? p2.equipped.weapon.name.toUpperCase() : 'UNARMED';
      text(p2.name.toUpperCase() + '  ' + Math.ceil(p2.hp) + ' / ' + p2.maxHp, 24, y + 24, 6, '#c3cad8');
      text(gear, 236, y + 24, 6, '#8b93a6', 'right');
    }
  };

  buildUI();

  const baseUpdatePanel = update;
  update = function (dt) {
    padPanel();
    baseUpdatePanel(dt);
  };

  window.__coop = {
    get panelOpen() { return panelOpen(); },
    get padButtons() { return padBtns.length; },
    get focusIndex() { return focusIdx; },
    get paintCount() { return paintCount; },
    get lastPaint() { return lastPaint; },
    open: openPanel,
    close: closePanel,
    get role() { return role; },
    get connected() { return !!(conn && conn.open); },
    get status() { return statusTxt; },
    get joining() { return !!(role === 'guest' && !remote); },
    get p2() { return p2; },
    get other() { return other; },
    get remote() { return remote; },
    get local() { return role === 'local'; },
    get reviveT() { return reviveT; },
    get reviveTime() { return REVIVE_TIME; },
    get room() { return passEl ? roomId(passEl.value) : null; },
    get padSwap() { return (window.__pad && typeof window.__pad.swapped === 'boolean') ? window.__pad.swapped : padSwap; },
    get p2Name() { return p2 ? p2.name : p2Name(); },
    get worldNg() { return worldNg(); },
    get hostNg() { return hostNg; },
    get guestHome() { return guestHome ? { level: guestHome.level, ng: guestHome.run && guestHome.run.ng } : null; },
    get guestPack() { return guestPack ? clone(guestPack) : null; },
    packOfRun: run => packOfRun(run || GAME.run),
    useGuestPack: pack => { guestPack = pack || null; applyGuestPack(GAME); return !!guestPack; },
    setHostWorld: n => { hostNg = (n === null || n === undefined) ? null : Math.max(0, n | 0); setWorld(hostNg); return hostNg; },
    rememberHome,
    returnHome,
    setP2Name,
    startLocal,
    swapPads: () => {
      // the pad layer owns the swap so both halves agree which pad is Player 1
      if (window.__pad && window.__pad.swap) padSwap = window.__pad.swap();
      else { padSwap = !padSwap; writePadSwap(); }
      return padSwap;
    },
    host: startHost,
    join: startJoin,
    leave: stopCoop,
    revive: revive
  };
})();
