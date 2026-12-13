/* Hollow Vigil: the Old West.
   Three runs in a hundred begin in a dusty street, not in the castle.
   The knight rides in on a horse with a revolver. Billy the Kid holds the far
   end of the street. Talk to Doc Holliday and win, and Doc rides with you for
   the rest of the run. */

(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof loadLevel !== 'function') return;
  if (typeof createBoss !== 'function' || typeof proj !== 'function') return;

  const CHANCE = 0.03;        // three runs in a hundred
  const DOC_X = 1720;         // where Doc waits, before the boss arena
  const REVOLVER_COST = 14;   // stamina for one shot
  const WEST_NAME = 'The Old West';

  let inWest = false;
  let asked = false;          // the knight talked to Doc
  let docAlly = null;         // Doc, following after the west

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.4, color: c || '#ffd76a' };
  }

  // ---------------------------------------------------------------- the level
  function westLevel() {
    const groundY = 300;
    const width = 2400;
    const arenaW = 520;
    const arenaStart = width - arenaW;
    const plats = [{ x: -80, y: -400, w: 80, h: H + 800, wall: true }];
    const grounds = [];

    // flat street in four boards, with two narrow cracks in it
    const boards = [[0, 560], [588, 980], [1008, 1500], [1528, arenaStart - 40]];
    for (const b of boards) {
      const p = { x: b[0], y: groundY, w: b[1] - b[0], h: 74, g: true };
      plats.push(p);
      grounds.push(p);
    }
    const arenaFloor = { x: arenaStart - 40, y: groundY, w: arenaW + 180, h: 74, g: true };
    plats.push(arenaFloor);
    grounds.push(arenaFloor);

    // porch roofs to fight on
    for (const px of [300, 760, 1240, 1560]) {
      plats.push({ x: px, y: 262, w: 104, h: 14, oneway: true });
    }
    plats.push({ x: arenaStart + 40, y: 262, w: 96, h: 14, oneway: true });
    plats.push({ x: arenaStart + 380, y: 262, w: 96, h: 14, oneway: true });
    plats.push({ x: width + 40, y: -400, w: 80, h: H + 800, wall: true });

    const chests = [420, 880, 1240].map(x => ({
      x, y: groundY - 18, opened: false,
      item: makeItem(pick(['weapon', 'weapon', 'armor', 'relic']), 0, 0.2)
    }));

    const cacti = [180, 560, 690, 1020, 1360, 1640].map((x, i) => ({
      x, h: 26 + (i % 3) * 8, w: 8
    }));

    return {
      index: 0,
      def: {
        name: WEST_NAME,
        sky: ['#f0c070', '#b9753f'],
        far: '#8a5a34', mid: '#a9713f',
        stone: '#9a6b40', stoneDark: '#5a3a22', top: '#e0b070',
        accent: '#ffd76a'
      },
      width, arenaStart, arenaW, groundY,
      plats, grounds, deco: [],
      cacti,
      spawn: { x: 44, y: groundY - 40 },
      ember: { x: 1000, y: groundY - 24, used: false },
      chests,
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss: {
        name: 'Billy the Kid', ai: 'duelist', color: '#d9a35b',
        hp: 300, dmg: 14, w: 36, h: 58,
        x: arenaStart + 300, y: groundY - 58, billy: true
      }
    };
  }

  function bandits(lv, g) {
    const spots = [430, 700, 940, 1180, 1430];
    const list = [];
    for (let i = 0; i < spots.length; i++) {
      const e = createEnemy(i % 4 === 3 ? 'brute' : 'husk', spots[i], lv.groundY, 0);
      e.bandit = true;
      e.hp = Math.round(e.hp * 1.25);
      e.maxHp = e.hp;
      e.gold = 6 + i;
      e.color = i % 2 ? '#8a6a4a' : '#7a5a3c';
      e.accent = '#3a2a1c';
      list.push(e);
    }
    return list;
  }

  // ---------------------------------------------------------------- the gear
  function revolverItem() {
    return {
      uid: ITEM_UID++, kind: 'weapon', rarity: 3, base: 'revolver',
      firearm: true, name: 'Revolver', dmg: 16, spd: 0.9, reach: 1.0
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'revolver', kind: 'weapon', name: 'Revolver', source: 'THE OLD WEST',
    desc: 'Six shots, one hand, no manners.', make: revolverItem
  });

  function giveRevolver(g) {
    const run = g.run;
    if (!run) return;
    let gun = run.inventory.find(it => it && it.base === 'revolver');
    if (!gun) {
      gun = revolverItem();
      run.inventory.push(gun);
    }
    run.equipped.weapon = gun;
    // a horse lost to death stays lost for the rest of this run
    if (!run.horseLost) run.horse = true;
    refreshStats();
  }

  function enterWest(g) {
    const lv = westLevel();
    const p = g.player;
    g.level = lv;
    g.levelIndex = 0;
    g.enemies = bandits(lv, g);
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.2;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    inWest = true;
    asked = false;
    docAlly = null;
    giveRevolver(g);
    banner('THE OLD WEST', 'LEVEL 1 / ' + LEVEL_TOTAL + '   ·   BILLY THE KID', '#ffd76a');
    say('level');
  }

  function talkDoc(g) {
    if (!inWest || asked) return false;
    asked = true;
    banner('DOC HOLLIDAY', '"KILL BILLY AND I RIDE WITH YOU."', '#ffd76a');
    say('pickup');
    return true;
  }

  // ---------------------------------------------------------------- the revolver
  function revolverEquipped(g, p) {
    const run = (p && p.run) || (g && g.run);
    const w = run && run.equipped ? run.equipped.weapon : null;
    return !!(w && w.base === 'revolver');
  }

  function fire(g, p) {
    if (!p || p.dead) return;
    if (p.stam < REVOLVER_COST) {
      floatText(g, p.x + p.w / 2, p.y - 10, 'NO STAMINA', '#c9a227', 7);
      say('miss');
      return;
    }
    p.stam -= REVOLVER_COST;
    p.state = 'attack';
    p.t = 0;
    p.dur = 0.3;
    p.attackType = 'shot';
    p.hitSet = new Set(g.enemies.concat(g.boss ? [g.boss] : []));
    const cx = p.x + p.w / 2 + p.face * 12;
    const cy = p.y + p.h * 0.45;
    const dmg = (window.__firearmDamage && window.__firearmDamage.shot)
      ? window.__firearmDamage.shot(p, 1.55)
      : Math.max(1, Math.round(g.stats.dmg * 1.55));
    proj(g, {
      x: cx, y: cy, vx: p.face * 760, vy: rand(-14, 14),
      r: 2, dmg, color: '#ffe6a8', team: 'player', src: p,
      life: 0.9, solid: true, kind: 'bullet'
    });
    spark(g, cx, cy, 9, '#ffe6a8', 150, 0.18);
    floatText(g, cx, cy - 10, 'BANG', '#ffe6a8', 8);
    g.shake = Math.max(g.shake, 5);
    say('boss');
  }

  // ---------------------------------------------------------------- Doc, the friend
  function spawnDoc(g, quiet) {
    const p = g.player;
    docAlly = { x: p.x - 22, y: p.y, cool: 0.8, atk: 0, face: 1, wind: 0, hitDone: true, target: null };
    if (!quiet) banner('DOC HOLLIDAY RIDES WITH YOU', 'HE FOLLOWS FOR THE REST OF THE RUN', '#ffd76a');
    return docAlly;
  }

  function updateDoc(g, dt) {
    if (!(window.__summon ? window.__summon.allows('doc') : true)) { docAlly = null; return; }
    if (!docAlly) spawnDoc(g, true);
    const p = g.player;
    if (!p) { docAlly = null; return; }
    const d = docAlly;
    d.atk = Math.max(0, d.atk - dt);
    d.cool -= dt;
    const side = p.face >= 0 ? -1 : 1;
    const tx = p.x + side * 26;
    d.x += (tx - d.x) * Math.min(1, dt * 4);
    d.y += ((p.y + 2) - d.y) * Math.min(1, dt * 6);
    d.face = p.face;

    // the rifle fires on its frame: aim, then the shot
    if (d.wind > 0) {
      d.wind -= dt;
      if (d.wind <= 0 && d.target && !d.hitDone) {
        d.hitDone = true;
        const t = d.target;
        if (t.dead) { d.target = null; }
        else {
          const dmg = 16 + g.levelIndex * 3;
          const fromX = d.x + 10, fromY = d.y + 6;
          if (t === g.boss) damageBoss(g, t, dmg, fromX, false);
          else damageEnemy(g, t, dmg, fromX, false);
          proj(g, {
            x: fromX, y: fromY, vx: d.face * 620, vy: 0, r: 2,
            dmg: 0, color: '#ffd76a', team: 'player', life: 0.2, solid: false, kind: 'spark'
          });
          spark(g, t.x + t.w / 2, t.y + t.h / 2, 8, '#ffd76a', 100, 0.3);
          g.shake = Math.max(g.shake, 2);
          say('boss');
        }
      }
      if (d.wind > 0) return;
    }
    if (d.cool > 0) return;
    let best = null, bd = 1e9;
    for (const e of g.enemies) {
      if (e.dead) continue;
      const dist = Math.abs(e.x - p.x);
      if (dist < 380 && dist < bd) { bd = dist; best = e; }
    }
    if (!best && g.boss && !g.boss.dead) {
      const dist = Math.abs(g.boss.x - p.x);
      if (dist < 420) best = g.boss;
    }
    if (!best) { d.cool = 0.3; return; }
    d.cool = 1.1;
    d.atk = 0.34;                // raise, fire, lower
    d.wind = 0.16;
    d.hitDone = false;
    d.target = best;
    d.face = best.x > d.x ? 1 : -1;
    say('swing');
  }

  // ---------------------------------------------------------------- art
  function drawHorse(g, p) {
    const x = Math.round(p.x), y = Math.round(p.y);
    // the art is drawn with its head on the left. A rider who faces right gets
    // the whole horse mirrored; a rider who faces left keeps it as drawn.
    // p.face keeps its last value, so a still horse keeps its last direction.
    const flip = p.face > 0;
    const trot = Math.abs(p.vx) > 20 && p.onGround;
    const s = trot ? Math.sin(g.time * 14) * 2 : 0;
    if (flip) {
      const cx = x + 3;                   // mirror around the horse's middle
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(-1, 1);
      ctx.translate(-cx, 0);
    }
    rect(x - 8, y + 12, 26, 9, '#6a4426');
    rect(x - 8, y + 12, 26, 2, '#8a5c34');
    rect(x + 4, y + 14, 14, 5, '#5a3620');
    // neck, head, ears
    rect(x - 11, y + 5, 7, 11, '#6a4426');
    rect(x - 15, y + 3, 9, 5, '#7a4e2c');
    rect(x - 16, y + 4, 2, 2, '#1a120c');
    rect(x - 13, y + 0, 2, 4, '#6a4426');
    rect(x - 9, y + 0, 2, 4, '#6a4426');
    // mane and tail
    rect(x - 11, y + 6, 2, 8, '#2a1a0e');
    rect(x + 18, y + 11, 4, 9, '#2a1a0e');
    // legs
    rect(x - 5, y + 20, 3, 4 + s, '#54341e');
    rect(x + 2, y + 20, 3, 4 - s, '#54341e');
    rect(x + 11, y + 20, 3, 4 - s, '#54341e');
    rect(x + 15, y + 20, 3, 4 + s, '#54341e');
    // saddle
    rect(x - 1, y + 10, 12, 3, '#8a2f24');
    rect(x + 1, y + 9, 8, 1, '#b8481e');
    if (flip) ctx.restore();
  }

  function drawBanditHat(e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    rect(x + 1, y - 3, e.w - 2, 2, '#241a12');
    rect(x + Math.round(e.w * 0.22), y - 6, Math.max(4, Math.round(e.w * 0.56)), 3, '#241a12');
  }

  function drawDocArt(x, y, face, rifle, atk, mx, my) {
    const f = face >= 0 ? 1 : -1;
    const coat = '#2c3340';
    const trim = '#4a5266';
    const skin = '#d8b088';
    const hat = '#1a1d24';
    // legs
    rect(x + 2, y + 16, 4, 8, '#23252c');
    rect(x + 8, y + 16, 4, 8, '#1c1e24');
    // coat
    rect(x + 1, y + 6, 12, 12, coat);
    rect(x + 1, y + 6, 12, 2, trim);
    rect(x + 5, y + 8, 2, 10, '#1a1d24');
    // arms
    rect(x - 2, y + 8, 3, 8, coat);
    rect(x + 13, y + 8, 3, 8, coat);
    // head
    rect(x + 3, y + 1, 8, 7, skin);
    // moustache and eye
    rect(x + 4, y + 6, 6, 1, '#5a4030');
    rect(f > 0 ? x + 8 : x + 4, y + 4, 2, 1, '#1a120c');
    // bowler hat
    rect(x + 1, y - 2, 12, 2, hat);
    rect(x + 3, y - 5, 8, 4, hat);
    rect(x + 2, y - 1, 10, 1, '#3a3f4a');
    // rifle
    if (rifle) {
      const up = atk > 0;                       // the rifle comes up to the shoulder
      const rx = f > 0 ? x + 13 : x - 10;
      const ry = y + (up ? 7 : 9);
      rect(rx, ry, 3, 2, '#5a3a20');
      rect(rx + (f > 0 ? 3 : -14), ry, 14, 1, '#b8c2d4');
      if (up) {
        const fx = mx !== undefined ? mx : (f > 0 ? rx + 18 : rx - 21);
        const fy = my !== undefined ? my : ry - 1;
        ctx.globalAlpha = 0.9;
        rect(fx, fy, 6, 3, '#ffe6a8');
        rect(f > 0 ? fx + 5 : fx - 3, fy + 1, 4, 1, '#ffffff');
        ctx.globalAlpha = 0.22;
        rect(fx - f * 3, fy - 3, 14, 8, '#ffd76a');
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawDocNpc(g) {
    const y = g.level.groundY - 24;
    drawDocArt(DOC_X, y, 1, true, 0);
    if (asked) return;
    const p = g.player;
    if (!p) return;
    const near = Math.abs(p.x + p.w / 2 - DOC_X) < 46;
    text('DOC HOLLIDAY', DOC_X + 6, y - 22, 7, '#ffe6b0', 'center');
    const use = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 'USE · TALK' : '[E] TALK';
    if (near) text(use, DOC_X + 6, y - 12, 7, '#ffd76a', 'center');
  }

  function drawBilly(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const f = b.face || 1;
    const coat = hurt ? '#ffffff' : '#3a2a1c';
    const skin = hurt ? '#ffffff' : '#d8a878';
    const hat = hurt ? '#ffffff' : '#241a12';
    rect(x + 12, y + 38, 6, 18, hurt ? '#ffffff' : '#2a2018');
    rect(x + 22, y + 38, 6, 18, hurt ? '#ffffff' : '#241a12');
    rect(x + 10, y + 54, 9, 4, hurt ? '#ffffff' : '#1a120c');
    rect(x + 21, y + 54, 9, 4, hurt ? '#ffffff' : '#1a120c');
    rect(x + 8, y + 16, 22, 26, coat);
    rect(x + 8, y + 16, 22, 3, hurt ? '#ffffff' : '#54402a');
    rect(x + 14, y + 16, 10, 26, hurt ? '#ffffff' : '#4a3524');
    rect(x + 10, y + 38, 18, 3, hurt ? '#ffffff' : '#1a120c');
    rect(x + 4, y + 20, 6, 14, coat);
    rect(x + 28, y + 20, 6, 14, coat);
    rect(x + 2, y + 32, 5, 4, skin);
    rect(x + 31, y + 32, 5, 4, skin);
    if (b.state !== 'intro' && !b.dead) {
      rect(f > 0 ? x + 34 : x - 8, y + 30, 10, 3, hurt ? '#ffffff' : '#b8c2d4');
      rect(f > 0 ? x + 36 : x - 8, y + 33, 4, 3, hurt ? '#ffffff' : '#5a3a20');
    }
    rect(x + 13, y + 6, 12, 11, skin);
    rect(x + 8, y + 2, 22, 4, hat);
    rect(x + 12, y - 4, 14, 7, hat);
    rect(x + 9, y + 1, 20, 1, hurt ? '#ffffff' : '#4a3420');
    rect(f > 0 ? x + 20 : x + 15, y + 10, 3, 2, hurt ? '#ffffff' : '#1a120c');
    rect(x + 13, y + 17, 12, 4, hurt ? '#ffffff' : '#a83228');
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, b.w, b.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!inWest) { baseDrawBackground(g); return; }
    const def = g.level.def;
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, def.sky[0]);
    grd.addColorStop(0.7, def.sky[1]);
    grd.addColorStop(1, '#7a4a26');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    // sun
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.arc(W * 0.72, 66, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(W * 0.72, 66, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // far mesas
    for (let i = 0; i < 6; i++) {
      const x = i * 140 - g.cam.x * 0.2;
      if (x < -180 || x > W + 180) continue;
      const h = 44 + (i % 3) * 16;
      rect(x, g.level.groundY - h - 24, 120, h, '#8a5a34');
      rect(x + 10, g.level.groundY - h - 18, 100, h - 6, '#9a6a3e');
    }
    // near mesas
    for (let i = 0; i < 5; i++) {
      const x = i * 200 - g.cam.x * 0.45;
      if (x < -220 || x > W + 220) continue;
      rect(x, g.level.groundY - 70, 170, 70, '#7a4e2c');
      rect(x, g.level.groundY - 70, 170, 4, '#a9713f');
    }
    // cacti
    for (const c of g.level.cacti || []) {
      const x = c.x - g.cam.x * 0.75;
      if (x < -40 || x > W + 40) continue;
      const y = g.level.groundY;
      rect(x, y - c.h, c.w, c.h, '#4a6a34');
      rect(x - 5, y - c.h + 8, 5, 3, '#4a6a34');
      rect(x - 5, y - c.h + 4, 3, 7, '#4a6a34');
      rect(x + c.w, y - c.h + 12, 5, 3, '#4a6a34');
      rect(x + c.w + 2, y - c.h + 6, 3, 9, '#4a6a34');
    }
    // dust in the air
    for (let i = 0; i < 12; i++) {
      const x = ((i * 137 + g.time * (6 + i % 3) * 4) % (W + 60)) - 30;
      const y = 90 + ((i * 61) % 160);
      ctx.globalAlpha = 0.18;
      rect(x, y, 2, 2, '#ffe9b0');
    }
    ctx.globalAlpha = 1;
  };

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.bandit) {
      baseDrawEnemy(g, e);
      drawBanditHat(e);
      return;
    }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.billy) { drawBilly(g, b); return; }
    baseDrawBoss(g, b);
  };

  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    const mounted = !!(g.run && g.run.horse && p && !p.dead);
    if (mounted) {
      drawHorse(g, p);
      p.y -= 8;
    }
    if (inWest && p && !p.dead) drawDocNpc(g);
    if (!inWest && docAlly && g.mode === 'play') {
      drawDocArt(Math.round(docAlly.x), Math.round(docAlly.y), docAlly.face, true, docAlly.atk, docAlly.face > 0 ? docAlly.x + 18 : docAlly.x - 18, docAlly.y + 8);
    }
    baseDrawPlayer(g, p);
    if (mounted) p.y += 8;
  };

  // ---------------------------------------------------------------- hooks
  const baseCreateBoss = createBoss;
  createBoss = function (def, level) {
    const b = baseCreateBoss(def, level);
    if (def && def.name === 'Billy the Kid') b.billy = true;
    return b;
  };

  const baseStartAttack = startAttack;
  startAttack = function (g, p, type) {
    if (revolverEquipped(g, p)) { fire(g, p); return; }
    baseStartAttack(g, p, type);
  };

  const baseStartCast = startCast;
  startCast = function (g, p) {
    if (revolverEquipped(g, p)) { fire(g, p); return; }
    baseStartCast(g, p);
  };

  const baseUpdatePlayer = updatePlayer;
  updatePlayer = function (g, dt, who) {
    const rider = who || g.player;
    const mounted = !!(g.run && g.run.horse && rider && !rider.dead);
    const st = who ? playerStats(g, who) : (g.stats || null);
    const spd = st ? st.moveSpd : 1;
    if (mounted && st) st.moveSpd = spd * 1.35;
    baseUpdatePlayer(g, dt, who);
    if (mounted && st) st.moveSpd = spd;
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.billy && !b.dead) {
      b.gunT = (b.gunT === undefined ? 1.6 : b.gunT) - dt;
      if (b.gunT <= 0 && b.state !== 'intro') {
        b.gunT = b.enraged ? 1.0 : 1.7;
        const p = g.player;
        if (p && !p.dead && g.mode === 'play') {
          const a = Math.atan2((p.y + p.h / 2) - (b.y + b.h * 0.45), (p.x + p.w / 2) - (b.x + b.w / 2));
          proj(g, {
            x: b.x + b.w / 2, y: b.y + b.h * 0.45,
            vx: Math.cos(a) * 430, vy: Math.sin(a) * 430,
            r: 3, dmg: b.dmg * 0.8, color: '#ffd76a', team: 'enemy',
            life: 2.6, solid: true, kind: 'bullet'
          });
          spark(g, b.x + b.w / 2, b.y + b.h * 0.45, 8, '#ffd76a', 120, 0.2);
          say('boss');
        }
      }
    }
    baseUpdateBoss(g, b, dt);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    baseBossDie(g, b);
    if (!b || !b.dead || !b.billy) return;
    if (asked && g.run) {
      g.run.doc = true;
      banner('DOC HOLLIDAY RIDES WITH YOU', 'HE FOLLOWS FOR THE REST OF THE RUN', '#ffd76a');
      say('pickup');
    } else {
      banner('BILLY THE KID FALLS', 'TALK TO DOC NEXT TIME  ·  THE ROAD GOES ON', '#d9a35b');
    }
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (inWest && g.mode === 'play' && !asked && g.player && typeof K !== 'undefined' && K.interact()) {
      if (Math.abs(g.player.x + g.player.w / 2 - DOC_X) < 46) {
        talkDoc(g);
        endFrameInput();
        baseUpdate(dt);
        return;
      }
    }
    baseUpdate(dt);
    const g2 = GAME;
    if (!g2.run || !g2.player || g2.mode !== 'play' || g2.player.dead) return;
    if (g2.run.doc && !inWest) updateDoc(g2, dt);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inWest = false;
    asked = false;
    docAlly = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g.run || !g.player || i !== 0) return;
    if (!g.run.westPlan) g.run.westPlan = { hit: Math.random() < ngChance(CHANCE) };
    if (!g.run.westPlan.hit) return;
    if (window.__west && window.__west.disabled) return;
    enterWest(g);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    const wasPlay = !!(game && game.mode === 'play');
    if (inWest) {
      inWest = false;
      asked = false;
    }
    basePlayerDie(game);
    // only a real death takes the horse. An event that wakes the knight up or
    // sends him back leaves the mode in play and is left alone. The lost flag
    // rides in the run, so respawning cannot hand the horse back
    if (wasPlay && game && game.mode === 'dead' && game.run) {
      game.run.horse = false;
      game.run.horseLost = true;
    }
  };

  window.__west = {
    get chance() { return CHANCE; },
    get active() { return inWest; },
    get asked() { return asked; },
    get doc() { return !!(GAME.run && GAME.run.doc); },
    get ally() { return docAlly; },
    spawnDoc: () => {
      const a = (GAME.player && GAME.level) ? (docAlly || spawnDoc(GAME, true)) : null;
      if (a && GAME.run) GAME.run.pal = 'doc';
      return a;
    },
    dismissDoc: () => { docAlly = null; return true; },
    get plan() { return GAME.run && GAME.run.westPlan; },
    get level() { return GAME.level && GAME.level.def && GAME.level.def.name; },
    start: () => enterWest(GAME),
    leave: () => { inWest = false; docAlly = null; asked = false; },
    talk: () => talkDoc(GAME),
    fire: () => fire(GAME, GAME.player)
  };
})();
