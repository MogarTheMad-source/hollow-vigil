/* Hollow Vigil: companion health, damage and defeat.

   Every companion that fights has its own health, its own bar and its own
   defeat. Enemies, bosses, their bolts and the hazards of a level can hurt
   them; a companion that reaches zero goes down for the rest of that knight's
   life. When the knight dies and rises, that knight's companions come back.

   Nothing about the fight itself changes. Their damage, aim, attack speed,
   abilities and AI stay exactly as they were: the health is wrapped around
   their fight, never inside it. A flask shared with a companion restores some
   of its health, and the next level brings the body back at the health it had.

   The friends stay in their own files and the creatures stay in the handheld;
   this file only keeps the books, reads the blows and draws the bars. */
(function () {
  'use strict';
  if (typeof update !== 'function' || typeof damagePlayer !== 'function') return;

  // A companion is tough: it fights beside a knight, not instead of one.
  const MAX = { dragon: 420, beatrix: 240, doc: 180, chief: 400, finnegan: 120 };
  const LABEL = { dragon: 'THE DRAGON', beatrix: 'BEATRIX', doc: 'DOC HOLLIDAY', chief: 'MASTER CHIEF', finnegan: 'FINNEGAN' };
  const TINT = { dragon: '#ff8a3d', beatrix: '#ffd76a', doc: '#d8b06a', chief: '#8fe8ff', finnegan: '#7fe8ff' };
  const CREATURE_TINT = '#9fe86a';
  const ORDER = ['dragon', 'beatrix', 'doc', 'chief', 'finnegan'];
  const DEATH_T = 1.15;        // the body falls, then leaves
  const MARK_T = 5;            // the mark on the ground after it goes
  const FLASK_HEAL = 0.25;     // a flask also mends the companion at your side

  const falling = [];          // bodies going down, then their marks
  let seenRun = null;

  function clamp2(v, a, b) { return v < a ? a : (v > b ? b : v); }

  // the books live on the run, so a defeat lasts until the knight rises.
  // palWho remembers which knight owns each book, for co-op.
  function runOf(g) {
    if (!g || !g.run) return null;
    const r = g.run;
    if (!r.palHp || typeof r.palHp !== 'object') r.palHp = {};
    if (!r.palDown || typeof r.palDown !== 'object') r.palDown = {};
    if (!r.palWho || typeof r.palWho !== 'object') r.palWho = {};
    return r;
  }

  function downed(id) {
    const r = runOf(GAME);
    return !!(r && r.palDown[id]);
  }

  function record(g, id) {
    const r = runOf(g);
    if (!r) return null;
    return r.palHp[id] || null;
  }

  function gbApi() { return (typeof window !== 'undefined' && window.__gb) || null; }

  // the knight a companion belongs to: the party layer knows all four
  function partyPlayer(g, w) {
    const game = g || GAME;
    if (!game) return null;
    const party = window.__party;
    if (party && party.playerOf) return party.playerOf(game, w);
    if (w === 1) return game.player || null;
    return game['p' + w] || null;
  }
  function whoOfPlayer(g, p) {
    if (g && window.__party && window.__party.whoOf) return window.__party.whoOf(g, p);
    if (g && g.p2 && p === g.p2) return 2;
    return 1;
  }

  function alive(who) {
    const gb = gbApi();
    if (!gb) return null;
    const w = Math.max(1, Math.min(4, who | 0));
    return gb.allyRef ? gb.allyRef(w) : gb.allyOf(w);
  }
  function summonApi() { return (typeof window !== 'undefined' && window.__summon) || null; }
  function inGbWorld() { const gb = gbApi(); return !!(gb && gb.active); }

  // every summon body in the world, for both knights
  function bodies(g) {
    const out = [];
    const s = summonApi();
    if (s && s.body) {
      for (const id of ORDER) {
        const b = s.body(id, 1);
        if (!b) continue;
        const e = { id: id, who: 1, body: b, friend: true, label: LABEL[id], tint: TINT[id] };
        ensureHp(g, e);
        out.push(e);
      }
    }
    const gb = gbApi();
    if (gb && (gb.allyRef || gb.allyOf)) {
      for (const w of [1, 2, 3, 4]) {
        if (!partyPlayer(g, w)) continue;
        const a = gb.allyRef ? gb.allyRef(w) : gb.allyOf(w);
        if (!a) continue;
        const info = gb.monInfo ? gb.monInfo(a.uid) : null;
        const e = {
          id: 'gb:' + a.uid, who: w, body: a, friend: false,
          label: info ? info.name : 'CREATURE', tint: CREATURE_TINT
        };
        ensureHp(g, e);
        out.push(e);
      }
    }
    return out;
  }

  // a body gets its books the first time it is seen; a returning body keeps them
  function ensureHp(g, e) {
    const b = e.body;
    if (!b || b.chp) return b;
    const r = runOf(g);
    if (!r) return b;
    let rec = r.palHp[e.id];
    if (!rec || !rec.max) {
      const have = b.hpMax || b.maxHp || 0;
      rec = { max: Math.max(1, Math.round(have || (e.friend ? MAX[e.id] : 40))), hp: -1 };
      r.palHp[e.id] = rec;
    }
    if (!(rec.hp >= 0)) rec.hp = rec.max;
    if (!r.palWho[e.id]) r.palWho[e.id] = e.who || 1;
    b.chp = true;
    b.hpMax = rec.max;
    if (!b.maxHp) b.maxHp = rec.max;
    b.hp = clamp2(rec.hp, 0, rec.max);
    b.hurtT = 0;
    b.invuln = 0.5;               // it has just arrived
    return b;
  }

  function boxOf(e) {
    const b = e.body;
    if (e.friend) {
      if (e.id === 'dragon') return { x: b.x, y: b.y - 6, w: 34, h: 30 };
      if (e.id === 'chief') return { x: b.x, y: b.y, w: b.w || 14, h: b.h || 24 };
      if (e.id === 'finnegan') return { x: b.x, y: b.y - 2, w: 20, h: 22 };
      return { x: b.x - 6, y: b.y - 4, w: 20, h: 28 };     // Doc and Beatrix
    }
    return { x: b.x - 13, y: b.y - 30, w: 26, h: 26 };
  }

  // ---------------------------------------------------------------- damage
  function hurt(g, e, dmg, srcX) {
    const b = e.body;
    if (!b || b.dead || b.hp <= 0) return false;
    if (b.invuln > 0) return false;
    let n = Math.max(1, Math.round(dmg));
    // A body with its own shield eats the blow first. Only the shield on that
    // body changes, so two shielded fighters can never share one pool.
    if (b.shield > 0 && b.maxShield > 0) {
      const take = Math.min(b.shield, n);
      b.shield = Math.max(0, b.shield - take);
      n -= take;
      b.shieldFlash = 0.2;
      b.shieldT = 3.6;
      b.invuln = 0.18;
      b.hurtT = 0.12;
      try {
        floatText(g, b.x + 8, b.y - 6, '-' + take, '#8fe8ff', 7);
        spark(g, b.x + 8, b.y + 4, 7, '#8fe8ff', 110, 0.25);
      } catch (err) { /* no world */ }
      if (n <= 0) return true;
    }
    b.hp = Math.max(0, b.hp - n);
    b.hurtT = 0.25;
    b.invuln = 0.18;
    const rec = record(g, e.id);
    if (rec) rec.hp = b.hp;
    try { floatText(g, b.x + 8, b.y - 6, '-' + n, '#ff8a7a', 7); } catch (err) { /* no world */ }
    try { spark(g, b.x + 8, b.y + 4, 6, e.tint, 90, 0.25); } catch (err) { /* no particles */ }
    if (b.hp <= 0) fall(g, e);
    return true;
  }

  // the body stops fighting at once and leaves after a short fall
  function fall(g, e) {
    const b = e.body;
    if (!b || b.dead) return;
    b.hp = 0;
    b.dead = true;
    freeze(b);
    const r = runOf(g);
    if (r) {
      r.palDown[e.id] = e.who || 1;
      r.palWho[e.id] = e.who || 1;
      if (r.palHp[e.id]) r.palHp[e.id].hp = 0;
    }
    falling.push({
      id: e.id, who: e.who, kind: e.friend ? e.id : 'creature',
      sp: e.friend ? null : b.sp, tint: e.tint, label: e.label,
      x: b.x + 8, y: b.y + 8, t: DEATH_T, done: false
    });
    try {
      spark(g, b.x + 8, b.y + 2, 18, e.tint, 150, 0.6);
      floatText(g, b.x + 8, b.y - 18, e.label + ' IS DOWN', '#ff8a7a', 7);
      sfx('bossdie');
    } catch (err) { /* no world */ }
  }

  // a fallen body may not attack, aim, shoot or find a target
  function freeze(b) {
    b.cool = 1e9;
    b.cd = 1e9;
    b.wind = 0;
    b.atk = 0;
    b.aim = 0;
    b.shootT = 1e9;
    b.target = null;
    b.tgt = null;
  }

  function removeDown(g, d) {
    if (d.done) return;
    d.done = true;
    if (d.kind === 'creature') {
      const gb = gbApi();
      if (gb && gb.dismiss) gb.dismiss(d.who);
    } else {
      const s = summonApi();
      if (s && s.dismiss) s.dismiss(d.id, 1, true);
    }
    if (g && g.run && g.run.pal === d.id) g.run.pal = '';
    try { spark(g, d.x, d.y, 12, '#6b7280', 80, 0.7); } catch (err) { /* no particles */ }
  }

  // ---------------------------------------------------------------- each frame
  function tick(g, dt) {
    if (!g || !g.run || !g.level || !g.player || g.mode !== 'play') return;
    if (inGbWorld()) return;
    if (seenRun !== g.run) { falling.length = 0; seenRun = g.run; }

    const list = bodies(g);
    for (const e of list) {
      const b = e.body;
      if (!b) continue;
      if (b.hurtT > 0) b.hurtT -= dt;
      if (b.invuln > 0) b.invuln -= dt;
      const rec = record(g, e.id);
      if (rec) rec.hp = clamp2(b.hp, 0, b.hpMax || rec.max);
      if (b.hp <= 0) freeze(b);
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const d = falling[i];
      d.t -= dt;
      if (!d.done && d.t <= 0) { d.t = MARK_T; removeDown(g, d); }
      else if (d.done && d.t <= 0) falling.splice(i, 1);
    }

    boltsPass(g, list);
    meleePass(g, list);
  }

  // enemy bolts and boss rain find a companion in their path
  function boltsPass(g, list) {
    const prs = g.projectiles;
    if (!prs || !list.length) return;
    for (const pr of prs) {
      if (!pr || pr.dead || pr.team !== 'enemy') continue;
      const box = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
      for (const e of list) {
        const b = e.body;
        if (!b || b.dead || b.hp <= 0 || b.invuln > 0) continue;
        if (!overlap(box, boxOf(e))) continue;
        hurt(g, e, pr.dmg, pr.x);
        pr.dead = true;
        try { spark(g, pr.x, pr.y, 5, pr.color, 90, 0.25); } catch (err) { /* no particles */ }
        break;
      }
    }
  }

  // an enemy or a boss in reach swings at the companion, not only the knight
  function meleePass(g, list) {
    if (!list.length) return;
    const now = g.time;
    for (const en of g.enemies || []) {
      if (!en || en.dead) continue;
      for (const e of list) {
        const b = e.body;
        if (!b || b.dead || b.hp <= 0) continue;
        const reach = { x: en.x - 7, y: en.y - 7, w: en.w + 14, h: en.h + 14 };
        if (!overlap(reach, boxOf(e))) continue;
        en.__ch = en.__ch || {};
        if ((en.__ch[e.id] || 0) > now) continue;
        en.__ch[e.id] = now + 0.85;
        hurt(g, e, en.dmg * 0.8, en.x);
      }
    }
    const bs = g.boss;
    if (!bs || bs.dead) return;
    for (const e of list) {
      const b = e.body;
      if (!b || b.dead || b.hp <= 0) continue;
      const reach = { x: bs.x - 8, y: bs.y - 8, w: bs.w + 16, h: bs.h + 16 };
      if (!overlap(reach, boxOf(e))) continue;
      bs.__ch = bs.__ch || {};
      if ((bs.__ch[e.id] || 0) > now) continue;
      bs.__ch[e.id] = now + 1.2;
      hurt(g, e, bs.dmg * 0.6, bs.x);
    }
  }

  // a blow aimed at the knight, close to a companion, catches them both
  const baseDamage = damagePlayer;
  let inside = false;
  damagePlayer = function (g, dmg, srcX, target) {
    if (inside) return baseDamage(g, dmg, srcX, target);
    const p = target || (g && g.player);
    if (!g || !p || !g.run || g.mode !== 'play' || p.dead || p.iframes > 0 ||
      typeof srcX !== 'number' || !g.level || inGbWorld()) {
      return baseDamage(g, dmg, srcX, target);
    }
    const who = whoOfPlayer(g, p);
    let best = null;
    let bd = 76;
    for (const e of bodies(g)) {
      const b = e.body;
      if (e.who !== who || !b || b.dead || b.hp <= 0 || b.invuln > 0) continue;
      const d = Math.abs((b.x + 8) - srcX);
      if (d < bd) { bd = d; best = e; }
    }
    const pd = Math.abs((p.x + p.w / 2) - srcX);
    if (best && bd <= pd) {
      inside = true;
      hurt(g, best, dmg * 0.7, srcX);
      inside = false;
      return baseDamage(g, dmg * 0.35, srcX, target);
    }
    return baseDamage(g, dmg, srcX, target);
  };

  // the flask the knight drinks also mends the companion at their side
  if (typeof drinkFlask === 'function') {
    const baseFlask = drinkFlask;
    drinkFlask = function (g, p) {
      const before = g && g.run ? g.run.flasks : 0;
      const res = baseFlask(g, p);
      if (!g || !g.run || g.run.flasks >= before) return res;
      const who = whoOfPlayer(g, p);
      for (const e of bodies(g)) {
        if (e.who !== who) continue;
        const b = e.body;
        if (!b || b.dead || b.hp <= 0 || b.hp >= b.hpMax) continue;
        const add = Math.max(4, Math.round(b.hpMax * FLASK_HEAL));
        b.hp = Math.min(b.hpMax, b.hp + add);
        const rec = record(g, e.id);
        if (rec) rec.hp = b.hp;
        try {
          floatText(g, b.x + 8, b.y - 12, '+' + add, '#7fd2a0', 7);
          spark(g, b.x + 8, b.y + 2, 8, '#7fd2a0', 70, 0.4);
        } catch (err) { /* no world */ }
      }
      return res;
    };
  }

  // ---------------------------------------------------------------- drawing
  // The small three-pixel bar every companion wears above its body. Bigfoot
  // borrows this same function, so his bar has the same size and look.
  function drawMiniBar(x, y, w, f, tint) {
    const col = f > 0.55 ? '#7fd2a0' : f > 0.28 ? '#e8bd63' : '#e0604a';
    rect(x - 1, y - 1, w + 2, 5, 'rgba(6,9,14,0.78)');
    rect(x - 1, y - 1, w + 2, 1, tint);                 // the knight's own colour
    rect(x, y, w, 3, '#1b2029');
    rect(x, y, Math.max(0, w * f), 3, col);
    if (f > 0)       rect(x, y, Math.max(0, w * f), 1, 'rgba(255,255,255,0.35)');
    for (let i = 1; i < 4; i++) rect(x + Math.round(w * i / 4), y, 1, 3, 'rgba(6,9,14,0.55)');
  }

  function drawBars(g) {
    for (const e of bodies(g)) {
      const b = e.body;
      if (!b || b.dead || b.hp <= 0 || !b.hpMax) continue;
      const w = e.friend ? (e.id === 'dragon' ? 40 : 26) : 22;
      const yOff = e.friend ? (e.id === 'dragon' ? -12 : (e.id === 'chief' ? -32 : -40)) : -42;
      // the world pass has ended, so this is the screen, not the field
      const x = Math.round(b.x - g.cam.x);
      const y = Math.round(b.y + yOff);
      if (x < -60 || x > W + 60) continue;
      const f = clamp2(b.hp / b.hpMax, 0, 1);
      drawMiniBar(x, y, w, f, e.tint);
      // a shielded body shows its shield as a thin bright line above the health
      if (b.shield > 0 && b.maxShield > 0) {
        const sf = clamp2(b.shield / b.maxShield, 0, 1);
        rect(x - 1, y - 4, w + 2, 3, 'rgba(6,9,14,0.78)');
        rect(x, y - 3, Math.max(0, w * sf), 2, '#8fe8ff');
        if (b.shieldFlash > 0) rect(x - 1, y - 4, w + 2, 3, 'rgba(143,232,255,0.35)');
      }
      if (b.hurtT > 0) rect(x - 1, y - 1, w + 2, 5, 'rgba(255,120,90,0.28)');
    }
  }

  function drawDown(g) {
    for (const d of falling) {
      const x = Math.round(d.x - g.cam.x);
      const y = Math.round(d.y);
      if (x < -90 || x > W + 90) continue;
      if (!d.done) {
        // a red frame closes in on the body while it goes down
        const a = 0.5 + 0.35 * Math.abs(Math.sin(g.time * 12));
        ctx.globalAlpha = a;
        rect(x - 15, y - 36, 32, 2, '#ff8a7a');
        rect(x - 15, y - 2, 32, 2, '#ff8a7a');
        rect(x - 15, y - 36, 2, 36, '#ff8a7a');
        rect(x + 17, y - 36, 2, 36, '#ff8a7a');
        ctx.globalAlpha = 1;
        if (d.kind === 'creature' && d.sp && gbApi() && gbApi().icon) {
          ctx.globalAlpha = clamp2(d.t / DEATH_T, 0, 1);
          gbApi().icon(d.sp, x - 13, y - 42, 26);
          ctx.globalAlpha = 1;
        }
        text('DOWN', x + 2, y - 46, 6, '#ff8a7a', 'center');
      } else {
        ctx.globalAlpha = 0.5 * clamp2(d.t / MARK_T, 0, 1);
        rect(x - 12, y - 3, 26, 3, '#2a2f3a');
        rect(x - 4, y - 13, 2, 13, d.tint);
        rect(x - 11, y - 10, 16, 2, d.tint);
        ctx.globalAlpha = 1;
      }
    }
  }

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level || !g.player) return;
    if (g.mode !== 'play') return;
    if (inGbWorld()) return;
    drawBars(g);
    drawDown(g);
  };

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    tick(GAME, dt);
  };

  // ---------------------------------------------------------------- API
  function info(id) {
    const r = runOf(GAME);
    if (!r) return null;
    const rec = r.palHp[id];
    if (!rec) return null;
    return { hp: Math.round(rec.hp), max: rec.max, down: !!r.palDown[id] };
  }

  function ko(id) {
    const g = GAME;
    const r = runOf(g);
    if (!r) return false;
    const rec = r.palHp[id] || (r.palHp[id] = { max: MAX[id] || 40, hp: 0 });
    rec.hp = 0;
    let who = r.palWho[id] || 1;
    for (const e of bodies(g)) if (e.id === id) who = e.who || who;
    r.palWho[id] = who;
    r.palDown[id] = who;
    let hitOne = false;
    for (const e of bodies(g)) {
      if (e.id !== id) continue;
      e.body.invuln = 0;
      fall(g, e);
      hitOne = true;
    }
    return hitOne || true;
  }

  window.__companion = {
    ORDER: ORDER.slice(),
    // the shared companion bar, for an ally outside this list (Bigfoot)
    bar: drawMiniBar,
    MAX: Object.assign({}, MAX),
    label: id => LABEL[id] || id,
    tint: id => TINT[id] || CREATURE_TINT,
    list: () => bodies(GAME).map(e => ({
      id: e.id, who: e.who, label: e.label,
      hp: Math.round(e.body.hp), max: e.body.hpMax,
      down: downed(e.id)
    })),
    info: info,
    hp: id => { const i = info(id); return i ? i.hp : 0; },
    maxHp: id => { const i = info(id); return i ? i.max : 0; },
    down: id => downed(id),
    // developer testing: the arrival shield never blocks a test hit
    hurt: (id, n, who) => {
      for (const e of bodies(GAME)) {
        if (e.id !== id) continue;
        if (who && e.who !== who) continue;
        e.body.invuln = 0;
        return hurt(GAME, e, n === undefined ? 20 : n, e.body.x);
      }
      return false;
    },
    ko: ko,
    koCreature: who => {
      const a = alive(who);
      if (!a) return false;
      return ko('gb:' + a.uid);
    },
    heal: (id, n) => {
      const r = runOf(GAME);
      if (!r || !r.palHp[id]) return false;
      const rec = r.palHp[id];
      rec.hp = Math.min(rec.max, rec.hp + (n || Math.round(rec.max * FLASK_HEAL)));
      for (const e of bodies(GAME)) if (e.id === id && !e.body.dead) e.body.hp = rec.hp;
      return true;
    },
    healAll: () => {
      const r = runOf(GAME);
      if (!r) return false;
      for (const id of Object.keys(r.palHp)) r.palHp[id].hp = r.palHp[id].max;
      for (const e of bodies(GAME)) if (!e.body.dead) e.body.hp = e.body.hpMax;
      return true;
    },
    reset: () => {
      const r = runOf(GAME);
      falling.length = 0;
      if (!r) return false;
      r.palHp = {};
      r.palDown = {};
      r.palWho = {};
      return true;
    },
    // a knight who rises gets every summon of that knight back, at full
    // health, with the permanent unlock untouched
    revive: who => {
      const r = runOf(GAME);
      if (!r) return 0;
      const w = Math.max(1, Math.min(4, who | 0 || 1));
      let n = 0;
      for (const id of Object.keys(r.palDown)) {
        if (!r.palDown[id]) continue;
        if ((r.palWho[id] || 1) !== w) continue;
        delete r.palDown[id];
        delete r.palHp[id];            // a fresh body comes back at full health
        delete r.palWho[id];
        n++;
      }
      return n;
    },
    // the same recovery, asked with a knight body instead of a number
    reviveKnight: (g, p) => {
      if (!p) return 0;
      const who = whoOfPlayer(g || GAME, p);
      return window.__companion.revive(who);
    },
    get falling() { return falling.map(d => ({ id: d.id, t: d.t, done: d.done })); }
  };
})();
