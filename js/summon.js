/* Hollow Vigil: one summon panel for every friend and every caught creature.

   The panel is the only place a summon is chosen, and it is the same panel in
   every level, boss fight, event and world:
     pad   D-pad UP opens it and steps through the list, RB calls the chosen one
     keys  Q opens and steps, E confirms without calling, R calls, F sends home,
           ESC closes and keeps the call you had
   A phone taps the chip to call, or LIST to open the panel.

   Player 1 and Player 2 keep their own choice and their own body, so one knight
   can never call or replace the other's summon.

   The friends themselves stay in their own files (the hoard dragon, Beatrix,
   Doc Holliday, Master Chief), and the Game Boy creatures stay in js/gameboy.js.
   This file only keeps the books, reads the controls and draws the panel. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;

  const ORDER = ['dragon', 'beatrix', 'doc', 'chief', 'finnegan'];
  const LABEL = { dragon: 'THE DRAGON', beatrix: 'BEATRIX', doc: 'DOC HOLLIDAY', chief: 'MASTER CHIEF', finnegan: 'FINNEGAN' };
  const ABILITY = {
    dragon: 'TEETH AND FIRE AT YOUR SIDE',
    beatrix: 'A LONG BLADE AND A STRONG ARM',
    doc: 'SHOOTS FROM A SAFE DISTANCE',
    chief: 'HOLDS THE LINE AND GUARDS YOU',
    finnegan: 'A SMALL BLESSING OF CLEAN WATER'
  };
  const TINT = { dragon: '#ff8a3d', beatrix: '#ffd76a', doc: '#d8b06a', chief: '#8fe8ff', finnegan: '#7fe8ff' };
  const PICK_KEY = 'hv-summon-pick-v1';
  const ROWS = 6;                     // rows one page of the panel shows
  const LINEUP_MAX = 4;               // four friends, never a fifth

  const pick = { 1: '', 2: '', 3: '', 4: '' };      // the confirmed choice, by player
  const cursorAt = { 1: 0, 2: 0, 3: 0, 4: 0 };    // the row the panel points at, by player

  // four knights, one panel: every player number is kept to that player
  function whoN(who) { return clamp(who | 0, 1, 4); }
  let open = false;
  let panelWho = 1;
  let notice = null;
  let openedNow = false;              // the press that opens the panel must not also step it
  let holdT = 0;                      // key repeat for a held Q
  let touchRows = [];                 // hit boxes from the last draw
  let touchClose = null;

  try {
    const raw = localStorage.getItem(PICK_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (d) {
      for (const k of ['1', '2', '3', '4']) if (typeof d[k] === 'string') pick[k] = d[k];
    }
  } catch (e) { /* private mode: the choice lives for this session */ }

  function savePick() {
    try { localStorage.setItem(PICK_KEY, JSON.stringify({ 1: pick[1], 2: pick[2], 3: pick[3], 4: pick[4] })); } catch (e) { /* ignore */ }
  }

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function gb() { return (typeof window !== 'undefined' && window.__gb) || null; }
  function coop() {
    const c = window.__coop;
    return !!(c && (c.local || c.p2));
  }

  // inside the handheld the party walks with you already, so no summon panel
  function inGbWorld() {
    const g = gb();
    return !!(g && g.active);
  }

  function mods() {
    return {
      dragon: window.__dragon,
      beatrix: window.__bride,
      doc: window.__west,
      chief: window.__pelican,
      fin: window.__aquarium
    };
  }

  function owned(id, g) {
    const game = g || GAME;
    const m = mods();
    if (id === 'dragon') return !!(m.dragon && m.dragon.friend);
    if (id === 'beatrix') return !!(m.beatrix && m.beatrix.companion);
    if (id === 'doc') return !!(game && game.run && game.run.doc);
    if (id === 'chief') return !!(game && game.run && game.run.chief);
    if (id === 'finnegan') return !!(m.fin && m.fin.owned);
    return false;
  }

  // a companion that went down stays down until that knight rises
  function downed(id) {
    const c = window.__companion;
    return !!(c && c.down && c.down(id));
  }

  function hpOf(id) {
    const c = window.__companion;
    return (c && c.info) ? c.info(id) : null;
  }

  function body(id, who) {
    const w = whoN(who);
    if (id && id.indexOf('gb:') === 0) {
      const g = gb();
      const a = g && g.allyOf ? g.allyOf(w) : null;
      return a && ('gb:' + a.uid) === id ? a : null;
    }
    if (w !== 1) return null;                       // a friend is one body, and it is Player 1's
    const m = mods();
    if (id === 'dragon') return (m.dragon && m.dragon.ally) || null;
    if (id === 'beatrix') return (m.beatrix && m.beatrix.ally) || null;
    if (id === 'doc') return (m.doc && m.doc.ally) || null;
    if (id === 'chief') return (m.chief && m.chief.chiefAlly && m.chief.chiefAlly()) || null;
    if (id === 'finnegan') return (m.fin && m.fin.ally) || null;
    return null;
  }

  function creatureRows() {
    const g = gb();
    if (!g || !g.mons) return [];
    const list = g.mons;
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const info = g.monInfo ? g.monInfo(m.uid) : null;
      if (!info) continue;
      out.push({
        id: 'gb:' + m.uid, kind: 'creature', uid: m.uid, sp: info.sp, lv: info.lv,
        label: info.name, ability: info.abilityText, type: info.type,
        hp: info.hp, maxHp: info.maxHp, evo: info.evo,
        xp: info.xp || 0, need: info.xpNeed || 0, max: !!info.max, owner: info.owner || 1,
        locked: false, tint: '#9fe86a'
      });
    }
    return out;
  }

  // every row the panel can show, locked ones included, for one player
  function roster(who) {
    const w = whoN(who);
    const out = [];
    if (w === 1) {
      for (const id of ORDER) {
        if (!owned(id)) continue;
        out.push({ id: id, kind: 'friend', label: LABEL[id], ability: ABILITY[id], tint: TINT[id] });
      }
    }
    return out.concat(creatureRows());
  }

  // the rows a player can actually call
  function list(who) {
    return roster(who).filter(r => !r.locked).map(r => r.id);
  }

  function byId(id, who) {
    if (!id) return null;
    const r = roster(who);
    for (const row of r) if (row.id === id) return row;
    return null;
  }

  function activeId(who) {
    const w = whoN(who);
    const g = gb();
    if (g && g.allyOf) {
      const a = g.allyOf(w);
      if (a) return 'gb:' + a.uid;
    }
    if (w !== 1) return '';
    return (GAME && GAME.run && GAME.run.pal) || '';
  }

  // The four-slot lineup. It lives on the run, so each save slot keeps its
  // own selection and a reload restores it. An older save has no array yet:
  // it falls back to the one friend its run.pal already names.
  function lineupFor(who) {
    const w = whoN(who);
    if (w !== 1) {
      const one = activeId(w);
      return one ? [one] : [];
    }
    const run = GAME && GAME.run;
    if (run && Array.isArray(run.hallLineup)) {
      return run.hallLineup.filter(id => typeof id === 'string' && id).slice(0, LINEUP_MAX);
    }
    const one = (run && run.pal) || '';
    return one ? [one] : [];
  }

  function hasLineup(who) {
    const run = whoN(who) === 1 && GAME && GAME.run;
    return !!(run && Array.isArray(run.hallLineup));
  }

  function setLineup(ids, who) {
    if (whoN(who) !== 1) return [];
    const game = GAME;
    if (!game || !game.run) return [];
    const out = [];
    for (const raw of (Array.isArray(ids) ? ids : [])) {
      const id = String(raw || '');
      if (!id || out.indexOf(id) >= 0 || out.length >= LINEUP_MAX) continue;
      const row = byId(id, 1);
      if (!row || row.locked || row.kind !== 'friend') continue;
      if (!owned(id, game)) continue;
      out.push(id);
    }
    game.run.hallLineup = out;
    // the first slot is the friend the field chip and the old panel call.
    game.run.pal = out[0] || '';
    // a friend no longer in the lineup leaves the field at once; its
    // ownership and its place in the hall never change.
    for (const id of ORDER) {
      if (out.indexOf(id) >= 0) continue;
      const m = mods();
      try {
        if (id === 'dragon' && m.dragon && m.dragon.dismiss) m.dragon.dismiss();
        else if (id === 'beatrix' && m.beatrix && m.beatrix.dismiss) m.beatrix.dismiss();
        else if (id === 'doc' && m.doc && m.doc.dismissDoc) m.doc.dismissDoc();
        else if (id === 'chief' && m.chief && m.chief.dismissChief) m.chief.dismissChief();
        else if (id === 'finnegan' && m.fin && m.fin.dismiss) m.fin.dismiss();
      } catch (e) { /* module not loaded */ }
    }
    savePick();
    return out.slice();
  }

  function toggleLineup(id, who) {
    const list = lineupFor(who);
    const i = list.indexOf(id);
    if (i >= 0) { list.splice(i, 1); return { ok: true, on: false, lineup: setLineup(list, who) }; }
    if (list.length >= LINEUP_MAX) return { ok: false, full: true, lineup: list };
    list.push(id);
    return { ok: true, on: true, lineup: setLineup(list, who) };
  }

  // the friends ask this before they walk into the world
  function allows(id) {
    if (hasLineup(1)) return lineupFor(1).indexOf(id) >= 0;
    return activeId(1) === id;
  }

  function selected(who) {
    const w = whoN(who);
    const row = byId(pick[w], w);
    if (row && !row.locked) return row;
    const rows = roster(w).filter(r => !r.locked);
    return rows[0] || null;
  }

  function setSel(who, id) {
    const w = whoN(who);
    pick[w] = id || '';
    const rows = roster(w);
    for (let i = 0; i < rows.length; i++) if (rows[i].id === id) cursorAt[w] = i;
    savePick();
  }

  // the knight a panel belongs to. The party layer knows all four; the plain
  // slots below keep this file working when it is loaded on its own.
  function playerFor(who) {
    const g = GAME;
    if (!g) return null;
    const w = whoN(who);
    const party = window.__party;
    if (party && party.playerOf) return party.playerOf(g, w);
    if (w === 1) return g.player || null;
    return g['p' + w] || null;
  }

  function note(text, color) {
    notice = { text: text, t: 1.8, color: color || '#ff9a5c' };
    const g = GAME;
    const p = playerFor(panelWho);
    if (g && p) {
      try { floatText(g, p.x + p.w / 2, p.y - 16, text, color || '#ff9a5c', 7); } catch (e) { /* no world */ }
    }
  }

  function puff(g, x, y, color) {
    if (!g || typeof spark !== 'function') return;
    try {
      spark(g, x, y, 18, color || '#ffd76a', 120, 0.45);
      spark(g, x, y, 6, '#ffffff', 70, 0.25);
    } catch (e) { /* no particles */ }
  }

  function spawn(id, g) {
    const game = g || GAME;
    if (!game || !game.player) return false;
    const m = mods();
    let ok = false;
    if (id === 'dragon' && m.dragon) ok = !!m.dragon.summon();
    else if (id === 'beatrix' && m.beatrix && m.beatrix.spawn) ok = !!m.beatrix.spawn();
    else if (id === 'doc' && m.doc && m.doc.spawnDoc) ok = !!m.doc.spawnDoc();
    else if (id === 'chief' && m.chief && m.chief.spawnChief) ok = !!m.chief.spawnChief();
    else if (id === 'finnegan' && m.fin && m.fin.summon) ok = !!m.fin.summon();
    const e = body(id, 1);
    if (e) {
      const p = game.player;
      e.x = p.x - (p.face >= 0 ? 26 : -26);
      e.y = p.y;
      puff(game, e.x + 8, e.y + 10, TINT[id] || '#ffd76a');
    }
    return ok || !!e;
  }

  function dismiss(id, who, quiet) {
    const w = whoN(who);
    const game = GAME;
    const row = byId(id, w);
    const e = body(id, w);
    if (e) puff(game, e.x + 8, e.y + 10, '#8b93a6');
    let ok = true;
    if (row && row.kind === 'creature') {
      const g = gb();
      ok = !!(g && g.dismiss && g.dismiss(w));
    } else if (row) {
      const m = mods();
      if (id === 'dragon' && m.dragon && m.dragon.dismiss) m.dragon.dismiss();
      else if (id === 'beatrix' && m.beatrix && m.beatrix.dismiss) m.beatrix.dismiss();
      else if (id === 'doc' && m.doc && m.doc.dismissDoc) m.doc.dismissDoc();
      else if (id === 'chief' && m.chief && m.chief.dismissChief) m.chief.dismissChief();
      else if (id === 'finnegan' && m.fin && m.fin.dismiss) m.fin.dismiss();
    }
    if (w === 1 && game && game.run) {
      const list = lineupFor(1).filter(x => x !== id);
      if (hasLineup(1)) setLineup(list, 1);
      else if (game.run.pal === id) game.run.pal = '';
    }
    if (!quiet) { say('miss'); note((row ? row.label : 'THE SUMMON') + ' SENT HOME', '#9aa3b2'); }
    return ok && !body(id, w);
  }

  function summon(id, who) {
    const w = whoN(who);
    const game = GAME;
    const owner = playerFor(w);
    if (!game || !game.run || !game.player || !owner) return false;
    if ((game.mode !== 'play' && game.mode !== 'summon') || owner.dead) return false;
    const g = gb();
    if (g && g.active) { note('NOT INSIDE THE GAME BOY', '#c8a45a'); return false; }
    const row = byId(id, w);
    if (!row) { note('NO SUMMON READY', '#8c929e'); return false; }
    if (row.locked) { note('LOCKED', '#c8a45a'); return false; }
    if (downed(id)) { note(row.label + ' IS DOWN THIS RUN', '#c86a5a'); return false; }
    setSel(w, id);
    const cur = activeId(w);
    // the slot can name a friend whose body is not out yet: call that body
    // first, and only a body that is really there answers with a send-off
    if (cur === id && body(id, w)) return dismiss(id, w);
    if (cur && cur !== id) dismiss(cur, w, true);
    let ok = false;
    if (row.kind === 'creature') {
      if (g && g.allyOf(w)) g.dismiss(w);
      ok = !!(g && g.summonUid && g.summonUid(row.uid, w));
    } else {
      if (g && g.allyOf(w)) g.dismiss(w);       // one body for each knight
      ok = spawn(id, game);
    }
    if (!ok) { note('NO SUMMON READY', '#8c929e'); return false; }
    if (w === 1 && row.kind === 'friend') {
      // a field call chooses the lead slot, and leaves the other three as they are
      const list = lineupFor(1);
      if (list.indexOf(id) < 0) {
        if (list.length >= LINEUP_MAX) list.pop();
        list.unshift(id);
      }
      setLineup(list, 1);
    } else if (w === 1) game.run.pal = '';
    const e = body(id, w);
    if (e) puff(game, e.x + 8, e.y + 10, row.tint || '#ffd76a');
    note(row.label + ' ANSWERS', '#ffd76a');
    say('boss');
    return true;
  }

  // ---------------------------------------------------------------- the panel
  function noteFor(who) {
    panelWho = whoN(who);
    return panelWho;
  }

  function openPanel(who) {
    const w = noteFor(who);
    const g = GAME;
    const owner = playerFor(w);
    if (!g || g.mode !== 'play' || !g.player || !owner || owner.dead) return false;
    if (inGbWorld()) { note('NOT INSIDE THE GAME BOY', '#c8a45a'); return false; }
    const rows = roster(w);
    if (!rows.filter(r => !r.locked).length) {
      note('NO SUMMON READY  ·  CATCH ONE IN THE GAME BOY', '#8c929e');
      return false;
    }
    const rows2 = rows;
    let i = 0;
    for (let k = 0; k < rows2.length; k++) if (rows2[k].id === pick[w]) i = k;
    if (!pick[w]) i = clamp(cursorAt[w], 0, rows2.length - 1);
    cursorAt[w] = i;
    open = true;
    openedNow = true;
    holdT = 0.4;                       // a Q still held down must not step at once
    // the panel is a paused screen: no blow lands while a summon is chosen
    if (g.mode === 'play') g.mode = 'summon';
    say('cast');
    return true;
  }

  function closePanel(quiet) {
    const g = GAME;
    open = false;
    holdT = 0;
    touchRows = [];
    touchClose = null;
    if (g && g.mode === 'summon') g.mode = 'play';
    if (!quiet) say('miss');
  }

  function step(who, dir) {
    if (openedNow) return false;
    const w = whoN(who);
    const rows = roster(w);
    if (!rows.length) return false;
    const n = rows.length;
    let i = clamp(cursorAt[w], 0, n - 1);
    for (let k = 0; k < n; k++) {
      i = (i + (dir < 0 ? -1 : 1) + n) % n;
      if (!rows[i].locked) break;            // a locked row is shown, never stepped on
    }
    // the highlight is the choice: closing the panel keeps it, and R calls it
    setSel(w, rows[i].id);
    say('swing');
    return true;
  }

  function confirm(who) {
    const w = whoN(who);
    const rows = roster(w);
    const row = rows[clamp(cursorAt[w], 0, Math.max(0, rows.length - 1))];
    if (!row) return false;
    if (row.locked) { note('LOCKED', '#c8a45a'); return false; }
    setSel(w, row.id);
    note(row.label + ' SELECTED', '#9fe0bc');
    say('pickup');
    closePanel(true);
    return true;
  }

  function cursorRow(who) {
    const w = whoN(who);
    const rows = roster(w);
    return rows[clamp(cursorAt[w], 0, Math.max(0, rows.length - 1))] || null;
  }

  // ---------------------------------------------------------------- controls
  function panelKeys(g, dt) {
    const w = panelWho;
    if (just.Escape) { closePanel(); return; }
    if (just.KeyF || (w === 2 && just.Backspace)) {
      const id = activeId(w);
      if (id) dismiss(id, w); else note('NO SUMMON IS OUT', '#8c929e');
      return;
    }
    if (just.KeyR || (w === 2 && just.BracketRight)) {
      const row = cursorRow(w);
      if (row) summon(row.id, w);
      return;
    }
    if (just.KeyE || just.Enter) { confirm(w); return; }
    if (just.KeyQ || just.ArrowUp || (w === 2 && just.BracketLeft)) { step(w, 1); holdT = 0.36; return; }
    if (just.ArrowDown) { step(w, -1); holdT = 0.36; return; }
    // a held Q keeps stepping, slowly enough that no summon is skipped
    if (keys.KeyQ || (w === 2 && keys.BracketLeft)) {
      holdT -= dt;
      if (holdT <= 0) { step(w, 1); holdT = 0.16; }
    }
  }

  function panelTouch(g) {
    if (typeof mouse === 'undefined' || !mouse.justDown) return false;
    const mx = mouse.x, my = mouse.y;
    if (touchClose && mx >= touchClose.x && mx <= touchClose.x + touchClose.w &&
      my >= touchClose.y && my <= touchClose.y + touchClose.h) { closePanel(); return true; }
    for (const r of touchRows) {
      if (mx < r.x || mx > r.x + r.w || my < r.y || my > r.y + r.h) continue;
      const rows = roster(panelWho);
      const row = rows[r.idx];
      if (!row) return true;
      if (cursorAt[panelWho] === r.idx) { summon(row.id, panelWho); }
      else { cursorAt[panelWho] = r.idx; setSel(panelWho, row.id); say('swing'); }
      return true;
    }
    return true;                              // a tap inside the panel never reaches the world
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    openedNow = false;
    if (open) {
      if (!g || g.mode !== 'summon' || !g.player) { open = false; return; }
      if (g.player.dead) { closePanel(true); return; }
      if (notice) { notice.t -= dt; if (notice.t <= 0) notice = null; }
      // the frame clears the key edges inside baseUpdate, so read them first
      panelKeys(g, dt);
      if (!open) { endFrameInput(); return; }
      if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) panelTouch(g);
      // the pad is read inside baseUpdate; its hooks act on the panel directly
      baseUpdate(dt);
      endFrameInput();
      return;
    }

    const can = !!(g && g.run && g.mode === 'play' && g.player && !g.player.dead && !inGbWorld());
    if (can) {
      // open the panel: Q for Player 1, [ for Player 2 in local co-op.
      // The key is taken here, so it can never also drink a flask.
      if (just.KeyQ) { openPanel(1); endFrameInput(); return; }
      if (coop() && just.BracketLeft) { openPanel(2); endFrameInput(); return; }
      // call and send home straight from play
      if (just.KeyR || (coop() && just.BracketRight)) {
        const w = (just.KeyR) ? 1 : 2;
        const row = selected(w) || cursorRow(w);
        if (row) summon(row.id, w);
        else note('NO SUMMON READY', '#8c929e');
      }
      if (just.KeyF || (coop() && just.Backspace)) {
        const w = just.KeyF ? 1 : 2;
        const id = activeId(w);
        if (id) dismiss(id, w); else note('NO SUMMON IS OUT', '#8c929e');
      }
    }

    // the phone: a tap on the chip calls, a tap on LIST opens the panel
    const box = tapRect();
    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    if (can && touch && typeof mouse !== 'undefined' && mouse.justDown) {
      const listBox = listRect();
      if (mouse.x >= listBox.x && mouse.x <= listBox.x + listBox.w &&
        mouse.y >= listBox.y && mouse.y <= listBox.y + listBox.h) {
        if (openPanel(1)) { endFrameInput(); return; }
      } else if (mouse.x >= box.x && mouse.x <= box.x + box.w &&
        mouse.y >= box.y && mouse.y <= box.y + box.h) {
        const row = selected(1) || cursorRow(1);
        if (row) summon(row.id, 1);
        else note('NO SUMMON READY', '#8c929e');
      }
    }

    baseUpdate(dt);
    if (!g || !g.run) return;
    if (notice) { notice.t -= dt; if (notice.t <= 0) notice = null; }
    ensure(g);
  };

  // a summon is one body for each knight: bring back what the run remembers
  function ensure(g) {
    if (!g || !g.run || g.mode !== 'play' || !g.player || g.player.dead) return;
    const g0 = gb();
    if (g0 && g0.active) return;
    const id = g.run.pal;
    if (id) {
      if (!owned(id, g) || downed(id)) g.run.pal = '';
      else if (!body(id, 1)) {
        if (id === 'dragon' && window.__dragon && window.__dragon.used) g.run.pal = '';
        else if (!spawn(id, g)) g.run.pal = '';
      }
    }
    if (!g0 || !g0.unlocked) return;
    for (const w of [1, 2, 3, 4]) {
      if (!playerFor(w)) continue;
      if (g0.allyOf(w)) continue;
      if (w === 1 && g.run.pal) continue;
      const want = w === 1 ? g0.outUid : (w === 2 ? g0.out2 : (w === 3 ? g0.out3 : g0.out4));
      if (!want) continue;
      if (downed('gb:' + want)) continue;
      if (!g0.monInfo || !g0.monInfo(want)) continue;
      g0.summonUid(want, w);
    }
  }

  // ---------------------------------------------------------------- the chip
  // the summon chip sits under the spell chip: 252, 10 + hudY, 212 x 26
  function chipInfo() {
    const rows = roster(1);
    if (!rows.length) return null;
    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    const row = selected(1) || rows[0];
    const on = activeId(1) === row.id;
    const lost = downed(row.id);
    const label = abbrev(row);
    const size = touch ? 6 : 7;
    const text = lost ? (label + ' IS DOWN  ·  NEXT RUN')
      : touch
        ? (on ? 'TAP  ·  SEND ' + label + ' HOME' : 'TAP  ·  CALL ' + label)
        : (on ? 'R  ·  SEND ' + label + ' HOME' : 'R  ·  CALL ' + label);
    return { row, on, lost, touch, size, label, text, w: Math.max(120, textWidth(text, size) + 26) };
  }

  function tapRect() {
    const c = chipInfo();
    return { x: 252, y: (typeof TOUCH_UI !== 'undefined' && TOUCH_UI ? 76 : 42), w: c ? c.w : 120, h: 14 };
  }
  function listRect() {
    const b = tapRect();
    return { x: b.x + b.w + 4, y: b.y, w: 34, h: b.h };
  }

  function padOn() {
    try {
      return !!(document && document.body && document.body.classList &&
        document.body.classList.contains('pad-on'));
    } catch (e) { return false; }
  }

  function abbrev(row) {
    if (!row) return '';
    return row.label;
  }

  function drawIcon(row, x, y, s) {
    if (!row) return;
    if (row.kind === 'creature') {
      const g = gb();
      if (g && g.icon) { g.icon(row.sp, x, y, s); return; }
    }
    const c = row.tint || '#ffd76a';
    const u = s / 10;
    const px = (a, b, w, h, col) => rect(x + a * u, y + b * u, w * u, h * u, col);
    if (row.id === 'dragon') {
      px(2, 1, 6, 5, c); px(3, 0, 1, 2, c); px(6, 0, 1, 2, c);
      px(3, 2, 1, 1, '#10141c'); px(6, 2, 1, 1, '#10141c');
      px(4, 5, 2, 4, c); px(1, 4, 2, 3, c); px(7, 4, 2, 3, c);
    } else if (row.id === 'beatrix') {
      px(3, 0, 4, 5, c); px(2, 5, 6, 3, c); px(0, 1, 2, 8, '#e8edf4'); px(8, 1, 2, 8, '#e8edf4');
      px(4, 2, 2, 1, '#10141c');
    } else if (row.id === 'doc') {
      px(2, 0, 6, 2, c); px(3, 2, 4, 4, c); px(4, 6, 2, 4, c); px(1, 3, 1, 2, '#10141c'); px(8, 4, 2, 2, '#10141c');
    } else if (row.id === 'chief') {
      px(2, 1, 6, 6, c); px(3, 3, 4, 2, '#0c1a22'); px(4, 7, 2, 3, c);
    } else {
      px(2, 1, 6, 6, c); px(3, 7, 4, 3, c);
    }
  }

  function drawChip(g) {
    if (!g || !g.player || g.mode !== 'play' || inGbWorld()) return;
    const c = chipInfo();
    if (!c) return;
    const { row, on, touch, size, text: text1, w } = c;
    const lost = c.lost;
    const box = tapRect();
    rect(box.x + 2, box.y, w, 14, 'rgba(9,11,17,0.66)');
    rect(box.x + 2, box.y, 2, 14, lost ? '#c86a5a' : (on ? '#7fd2a0' : '#ff9a5c'));
    drawIcon(row, box.x + 8, box.y + 2, 10);
    text(text1, box.x + 22, box.y + 3, size, lost ? '#e0604a' : (on ? '#9fe0bc' : '#ff9a5c'));
    if (touch) {
      const lb = listRect();
      rect(lb.x, lb.y, lb.w, lb.h, 'rgba(9,11,17,0.66)');
      text('LIST', lb.x + lb.w / 2, lb.y + 4, 6, '#e8bd63', 'center');
    }
    const hintY = box.y + 17;
    // a called companion shows its health here, beside the call chip
    const hp = on ? hpOf(row.id) : null;
    const line = row.kind === 'creature'
      ? (row.label + '   LV ' + row.lv + '   ' + (row.max ? 'MAX LEVEL' : (row.xp + ' / ' + row.need + ' XP')))
      : (hp ? (row.label + '   HP ' + hp.hp + ' / ' + hp.max) : row.ability);
    if (notice) text(notice.text, box.x + 2, hintY, 6, notice.color);
    else if (padOn()) text('\u2191 SUMMONS   ·   RB CALL   ·   F SEND HOME', box.x + 2, hintY, 6, '#c3cad8');
    else if (!touch) text(line, box.x + 2, hintY, 6, hp ? '#9fe0bc' : '#8f9aae');
    else text(line, box.x + 2, hintY, 6, hp ? '#9fe0bc' : '#8f9aae');
  }

  // ---------------------------------------------------------------- the panel
  function wrapText(s, n) {
    const words = String(s || '').split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      if (!line.length) line = w;
      else if ((line + ' ' + w).length <= n) line += ' ' + w;
      else { out.push(line); line = w; }
    }
    if (line.length) out.push(line);
    return out;
  }

  function drawPanel(g) {
    const w = panelWho;
    const rows = roster(w);
    if (!rows.length) return;
    const bw = Math.min(520, W - 36);
    const bx = Math.round((W - bw) / 2);
    const bh = Math.min(286, H - 40);
    const by = Math.round((H - bh) / 2);
    rect(0, 0, W, H, 'rgba(4,6,10,0.72)');
    rect(bx, by, bw, bh, 'rgba(10,13,20,0.98)');
    rect(bx, by, bw, 1, '#ffd76a');
    rect(bx, by + bh - 1, bw, 1, '#ffd76a');
    rect(bx, by, 1, bh, '#ffd76a');
    rect(bx + bw - 1, by, 1, bh, '#ffd76a');
    text('SUMMONS', bx + 16, by + 12, 11, '#ffd76a');
    text('PLAYER ' + w, bx + bw - 16, by + 13, 7, '#8f9aae', 'right');

    // the list
    const vis = Math.min(ROWS, rows.length);
    const cur = clamp(cursorAt[w], 0, rows.length - 1);
    let start = Math.max(0, cur - Math.floor(vis / 2));
    start = Math.min(start, Math.max(0, rows.length - vis));
    touchRows = [];
    const rx = bx + 14, rw = Math.min(238, bw * 0.48);
    for (let i = 0; i < vis; i++) {
      const idx = start + i;
      const row = rows[idx];
      if (!row) continue;
      const y = by + 40 + i * 24;
      const on = idx === cur;
      if (on) { rect(rx, y - 4, rw, 22, 'rgba(232,189,99,0.14)'); rect(rx, y - 4, 2, 22, '#e8bd63'); }
      drawIcon(row, rx + 6, y - 1, 14);
      text(row.label, rx + 26, y, 7, row.locked ? '#6f7a88' : (on ? '#ffeec0' : '#d8dee9'));
      if (row.locked) text('LOCKED', rx + rw - 8, y, 6, '#c8a45a', 'right');
      else if (downed(row.id)) text('DOWN', rx + rw - 8, y, 6, '#c86a5a', 'right');
      else if (activeId(w) === row.id) text('OUT', rx + rw - 8, y, 6, '#7fd2a0', 'right');
      else if (pick[w] === row.id) text('CHOSEN', rx + rw - 8, y, 6, '#e8bd63', 'right');
      touchRows.push({ idx: idx, x: rx, y: y - 4, w: rw, h: 22 });
    }

    // the chosen row in full
    const row = rows[cur];
    const dx = bx + rw + 28;
    const dw = bw - rw - 48;
    rect(dx, by + 38, dw, bh - 88, 'rgba(255,255,255,0.035)');
    if (row) {
      drawIcon(row, dx + 10, by + 48, 34);
      text(row.label, dx + 52, by + 50, 9, row.locked ? '#8a93a0' : '#eaffd0');
      const hp = hpOf(row.id);
      const sub = row.kind === 'creature'
        ? ('LV ' + row.lv + '  ·  ' + String(row.type || '').toUpperCase() + '  ·  HP ' + row.hp + '/' + row.maxHp)
        : (hp ? ('COMPANION  ·  HP ' + hp.hp + '/' + hp.max) : 'COMPANION');
      text(sub, dx + 52, by + 64, 6, '#8fbf8a');
      if (row.kind === 'creature') {
        const ratio = row.max ? 1 : clamp(row.xp / Math.max(1, row.need), 0, 1);
        const bx = dx + 10, bw = dw - 20;
        text('XP', bx, by + 76, 6, '#8f9aae');
        rect(bx + 16, by + 78, bw - 16, 4, 'rgba(0,0,0,0.5)');
        rect(bx + 16, by + 78, Math.max(2, Math.round((bw - 16) * ratio)), 4, row.max ? '#a8b88a' : '#7fd06a');
        text(row.max ? 'MAX LEVEL' : (row.xp + ' / ' + row.need + ' XP  ·  ' + Math.round(ratio * 100) + '%'),
          bx + bw, by + 86, 6, row.max ? '#c8d8a8' : '#9fc89a', 'right');
      }
      text('ABILITY', dx + 10, by + 102, 6, '#8f9aae');
      const lines = wrapText(row.ability, 30);
      for (let i = 0; i < Math.min(2, lines.length); i++) text(lines[i], dx + 10, by + 114 + i * 11, 7, '#ffd76a');
      const state = row.locked ? 'LOCKED IN THE GAME BOY'
        : (downed(row.id) ? 'DOWN · RETURNS IN THE NEXT RUN'
          : (activeId(w) === row.id ? 'AT YOUR SIDE' : 'READY TO CALL'));
      const stateCol = row.locked ? '#c8a45a' : (downed(row.id) ? '#c86a5a' :
        (activeId(w) === row.id ? '#7fd2a0' : '#9aa3b2'));
      text(state, dx + 10, by + 158, 6, stateCol);
    }

    // footer
    const padFoot = 'D-PAD UP SCROLL  ·  A CONFIRM  ·  RB CALL  ·  F SEND HOME  ·  B CLOSE';
    const foot = w === 1
      ? (padOn() ? padFoot
        : 'Q NEXT  ·  E CHOOSE  ·  R CALL  ·  F SEND HOME  ·  ESC CLOSE')
      : (w === 2
        ? 'PAD  D-PAD UP SCROLL  ·  RB CALL   |   KEYS  [ SCROLL  ·  ] CALL  ·  BKSP SEND HOME'
        : padFoot);
    text(foot, bx + bw / 2, by + bh - 30, 6, '#c3cad8', 'center');
    const count = rows.filter(r => !r.locked).length;
    const locked = rows.filter(r => r.locked).length;
    text(count + ' READY' + (locked ? '  ·  ' + locked + ' LOCKED' : '') + '  ·  ' + ORDER.filter(owned).length + ' COMPANIONS',
      bx + bw / 2, by + bh - 18, 6, '#6f8a72', 'center');
    touchClose = { x: bx + bw - 58, y: by + bh - 44, w: 46, h: 14 };
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) {
      rect(touchClose.x, touchClose.y, touchClose.w, touchClose.h, 'rgba(255,255,255,0.06)');
      text('CLOSE', touchClose.x + touchClose.w / 2, touchClose.y + 4, 6, '#e8bd63', 'center');
    } else touchClose = null;
  }


  const baseRender = render;
  render = function () {
    baseRender();
    drawChip(GAME);
    if (open) drawPanel(GAME);
  };

  // ---------------------------------------------------------------- pad hooks
  // called from js/gamepad.js, where the pad edges are already read
  function padUp(who) {
    const w = whoN(who);
    if (open) {
      if (panelWho === w) step(w, 1);
      return true;
    }
    if (openPanel(w)) return true;
    return false;
  }

  function padDown(who) {
    const w = whoN(who);
    if (open) {
      if (panelWho === w) step(w, -1);
      return true;
    }
    return false;
  }

  function padSummon(who) {
    const w = whoN(who);
    const g = GAME;
    if (!g || (g.mode !== 'play' && g.mode !== 'summon') || !g.player || g.player.dead) return false;
    if (open) {
      if (panelWho !== w) return false;
      const row = cursorRow(w);
      return row ? summon(row.id, w) : false;
    }
    const row = selected(w) || cursorRow(w);
    return row ? summon(row.id, w) : false;
  }

  window.__summon = {
    label: id => LABEL[id] || (byId(id, 1) ? byId(id, 1).label : id),
    ability: id => { const r = byId(id, 1); return r ? r.ability : ''; },
    order: ORDER.slice(),
    get list() { return list(1); },
    listFor: who => list(who),
    rosterFor: who => roster(who).map(r => ({
      id: r.id, kind: r.kind, label: r.label, ability: r.ability,
      locked: !!r.locked, lv: r.lv || 0, hp: r.hp || 0, down: downed(r.id)
    })),
    get pick() {
      const rows = roster(1);
      for (let i = 0; i < rows.length; i++) if (rows[i].id === pick[1]) return i;
      return 0;
    },
    set pick(v) {
      const rows = roster(1);
      const i = clamp(v | 0, 0, Math.max(0, rows.length - 1));
      const row = rows[i];
      if (row) { cursorAt[1] = i; setSel(1, row.id); }
    },
    get name() { const r = selected(1); return r ? r.label : ''; },
    get active() { return activeId(1); },
    get active2() { return activeId(2); },
    activeFor: who => activeId(who),
    pickFor: who => pick[whoN(who)],
    chosenFor: who => { const r = selected(whoN(who)); return r ? r.id : ''; },
    get activeBody() { const id = activeId(1); return id ? body(id, 1) : null; },
    get notice() { return notice ? notice.text : null; },
    get open() { return open; },
    get who() { return panelWho; },
    probe: () => ({
      open: open, mode: GAME ? GAME.mode : null, who: panelWho,
      pick: pick[1], pick2: pick[2], cursor: cursorAt[1],
      rows: roster(panelWho).length, active: activeId(1)
    }),
    get chosen() { return pick[1]; },
    body: (id, who) => body(id, who),
    owned: (id, g) => owned(id, g),
    allows: allows,
    lineupMax: LINEUP_MAX,
    lineupFor: who => lineupFor(who).slice(),
    setLineup: (ids, who) => setLineup(ids, who),
    toggleLineup: (id, who) => toggleLineup(id, who),
    hasLineup: who => hasLineup(who),
    summon: (id, who) => summon(id, who),
    summonCreature: (uid, who) => summon('gb:' + uid, who),
    select: id => setSel(1, id),
    selectCreature: uid => setSel(1, 'gb:' + uid),
    dismiss: (id, who) => dismiss(id || activeId(who), who, false),
    confirm: who => confirm(who),
    openPanel: who => openPanel(who),
    openFor: who => openPanel(who),
    playerFor: who => playerFor(who),
    closePanel: () => closePanel(),
    cycle: dir => {
      const rows = roster(1).filter(r => !r.locked);
      if (!rows.length) return false;
      const id = selected(1);
      let i = 0;
      for (let k = 0; k < rows.length; k++) if (rows[k].id === (id && id.id)) i = k;
      i = (i + (dir < 0 ? -1 : 1) + rows.length) % rows.length;
      setSel(1, rows[i].id);
      if (GAME && GAME.mode === 'play') note(rows[i].label + ' CHOSEN', '#ff9a5c');
      say('swing');
      return true;
    },
    call: () => {
      const row = selected(1) || cursorRow(1);
      return row ? summon(row.id, 1) : false;
    },
    toggle: () => {
      const row = selected(1) || cursorRow(1);
      return row ? summon(row.id, 1) : false;
    },
    downed: downed,
    hp: hpOf,
    padUp: padUp,
    padDown: padDown,
    padSummon: padSummon,
    reset: () => {
      for (const k of [1, 2]) { pick[k] = ''; cursorAt[k] = 0; }
      open = false; notice = null; holdT = 0; touchRows = []; touchClose = null;
      savePick();
    }
  };
})();
