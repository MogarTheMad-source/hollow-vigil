/* Hollow Vigil: The Rancor Pit.
   One fall in a hundred does not end the run and does not open the sea: the
   knight drops into an old creature pit under the city. Bones on the floor,
   torches on the walls, a locked gate at the far end, and something very large
   in the dark.

   The fight is its own boss with its own brain: slam, charge, swipe, devour and
   ground pound, all with a readable wind up, and a second, angrier phase at
   half health. Win and the gate opens and the knight takes a claw. Lose and the
   pit keeps him. Either way the road above is put back exactly as it was. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof updatePlayer !== 'function') return;
  if (typeof createBoss !== 'function' || typeof proj !== 'function') return;

  const CHANCE = 0.01;              // one fall in a hundred
  const PIT_NAME = 'The Rancor Pit';
  const ARENA_W = 1180;
  const WIDTH = ARENA_W + 220;
  const GROUND = 300;
  const GATE_X = WIDTH - 96;

  let inPit = false;
  let back = null;                  // the level and spot the knight fell from
  let boss = null;                  // the Rancor while he lives
  let cine = null;                  // the opening scene
  let props = null;                 // bones, torches, pillars, rubble
  let notice = null;
  let t = 0;
  let won = false;

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(text, sub, color) {
    GAME.banner = { text: text, sub: sub || '', t: 3.6, color: color || '#ff9a5c' };
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the journal is optional */ }
  }

  function run() { return GAME && GAME.run; }

  // ---------------------------------------------------------------- the pit
  function pitLevel(g) {
    const plats = [{ x: -80, y: -400, w: 80, h: 900, wall: true }];
    const floor = { x: 0, y: GROUND, w: WIDTH, h: 74, g: true };
    plats.push(floor);
    // broken pillars: cover to move around, never a wall across the arena
    const pillars = [
      { x: 300, y: GROUND - 52, w: 34, h: 52 },
      { x: 690, y: GROUND - 44, w: 30, h: 44 },
      { x: 1010, y: GROUND - 58, w: 36, h: 58 }
    ];
    for (const p of pillars) plats.push(p);
    // a ledge on each side, for a breather and a way over the charge
    plats.push({ x: 150, y: 236, w: 96, h: 14, oneway: true });
    plats.push({ x: 470, y: 214, w: 90, h: 14, oneway: true });
    plats.push({ x: 820, y: 232, w: 96, h: 14, oneway: true });
    plats.push({ x: WIDTH + 40, y: -400, w: 80, h: 900, wall: true });

    const deco = [];

    return {
      index: g.levelIndex,
      def: {
        name: PIT_NAME,
        sky: ['#120c0a', '#2a1a12'],
        far: '#1a100c', mid: '#241610',
        stone: '#4a3a30', stoneDark: '#241a14', top: '#8a6a4a',
        accent: '#ff9a5c'
      },
      width: WIDTH,
      arenaStart: 120,
      arenaW: ARENA_W,
      groundY: GROUND,
      plats: plats,
      grounds: [floor],
      deco: deco,
      spawn: { x: 70, y: GROUND - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      chestSpots: [],
      enemySpawns: [],
      gate: { x: GATE_X, y: GROUND - 78 },
      gateOpen: false,
      boss: null,
      pit: true
    };
  }

  function makeProps() {
    const bones = [];
    for (let i = 0; i < 26; i++) {
      bones.push({ x: 40 + Math.random() * (WIDTH - 120), y: GROUND - 2 - Math.random() * 4, r: Math.random() < 0.5 });
    }
    const torches = [90, 260, 430, 600, 770, 940, 1110].map(x => ({ x: x, y: 150 + (x % 40) }));
    return { bones: bones, torches: torches, rubble: [] };
  }

  // ---------------------------------------------------------------- in and out
  function enterPit(g) {
    if (inPit || !g || !g.run || !g.player || !g.level) return false;
    if (window.__rancor && window.__rancor.disabled) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = pitLevel(g);
    g.level = lv;
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.hp = Math.max(1, p.maxHp);
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 2.4;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 10;
    inPit = true;
    won = false;
    props = makeProps();
    cine = { t: 0, stage: 0, said: false };
    notice = null;
    if (g.run) g.run.rancorSeen = true;
    banner('YOU FALL INTO THE DARK', 'THE GATE CLOSES BEHIND YOU', '#ff9a5c');
    say('boss');
    note('rancor-pit');
    return true;
  }

  function leavePit(g) {
    if (!inPit) return false;
    const s = back;
    inPit = false;
    back = null;
    boss = null;
    cine = null;
    props = null;
    const p = g.player;
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = (s.enemies || []).filter(e => e && !e.dead);
      g.corpses = s.corpses;
      g.projectiles = [];
      g.particles = [];
      if (p) {
        p.dead = false;
        p.x = s.x;
        p.y = s.y;
        p.vx = 0;
        p.vy = 0;
        p.state = 'idle';
        p.t = 0;
        p.iframes = 1.6;
        p.safeX = p.x;
        p.safeY = p.y;
      }
      g.cam.x = clamp(s.cam, 0, Math.max(0, s.level.width - W));
      g.mode = 'play';
    }
    g.shake = 0;
    banner(won ? 'THE PIT LETS YOU GO' : 'THE PIT IS QUIET', won ? 'THE CLAW IS YOURS' : 'BACK ON THE ROAD ABOVE', won ? '#ffd76a' : '#8b93a6');
    say(won ? 'level' : 'die');
    return true;
  }

  // ---------------------------------------------------------------- the boss
  function rancorDef(g) {
    return {
      name: 'The Rancor',
      ai: 'rancor',
      color: '#8a5a3a',
      hp: Math.round(700 + g.levelIndex * 45),
      dmg: 20 + g.levelIndex,
      w: 92, h: 92,
      x: 560, y: GROUND - 92
    };
  }

  function spawnRancor(g) {
    const b = createBoss(rancorDef(g), g.levelIndex);
    b.rancor = true;
    b.state = 'intro';
    b.t = 0;
    b.cool = 1.4;
    b.attack = null;
    b.fired = 0;
    b.grab = 0;
    b.stun = 0;
    b.enraged = false;
    b.hidden = true;
    b.face = -1;
    g.boss = b;
    boss = b;
    g.bossIntro = 1.8;
    g.fogActive = false;
    return b;
  }

  function setB(b, s) { b.state = s; b.t = 0; b.fired = 0; b.did = false; }

  function pickAttack(g, b) {
    const p = g.player;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const dist = Math.abs(dx);
    const deck = [];
    if (dist < 130) deck.push('swipe', 'swipe', 'devour', 'slam');
    else if (dist < 320) deck.push('charge', 'slam', 'swipe', 'pound');
    else deck.push('charge', 'pound', 'slam');
    if (b.enraged) deck.push('slam', 'charge');
    const pick = deck[Math.floor(Math.random() * deck.length)];
    b.attack = pick;
    b.face = dx > 0 ? 1 : -1;
    setB(b, 'tell');
    b.dur = pick === 'devour' ? 0.72 : pick === 'charge' ? 0.46 : pick === 'pound' ? 0.5 : 0.58;
    say('swing');
  }

  function shockwave(g, b) {
    for (const dir of [-1, 1]) {
      proj(g, {
        x: b.x + b.w / 2 + dir * 30, y: GROUND - 12,
        vx: dir * 330, vy: 0, r: 7, dmg: b.dmg * 0.75, color: '#ffb03d',
        team: 'enemy', life: 2.2, solid: false, kind: 'shock'
      });
    }
    g.shake = Math.max(g.shake, 12);
    spark(g, b.x + b.w / 2, GROUND - 6, 26, '#c8a070', 200, 0.7);
    for (let i = 0; i < 6; i++) {
      props.rubble.push({ x: b.x + b.w / 2 + (Math.random() - 0.5) * 120, y: GROUND - 10, vy: -120 - Math.random() * 90, vx: (Math.random() - 0.5) * 120, t: 0 });
    }
    say('boss');
  }

  function debrisRain(g, b) {
    const p = g.player;
    for (let i = 0; i < 5; i++) {
      const x = clamp(p.x + (i - 2) * 46 + (Math.random() - 0.5) * 30, 60, WIDTH - 80);
      proj(g, {
        x: x, y: 40 + i * 12, vx: 0, vy: 150, r: 6, dmg: b.dmg * 0.6, color: '#9a8a78',
        team: 'enemy', life: 3, solid: false, kind: 'debris', grav: 260
      });
    }
    g.shake = Math.max(g.shake, 9);
    say('hit');
  }

  function rancorParty(g) {
    return (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
  }

  function swipeHit(g, b) {
    const reach = 78;
    const x0 = b.face > 0 ? b.x + b.w - 10 : b.x - reach + 10;
    const box = { x: x0, y: b.y + 10, w: reach, h: b.h - 10 };
    for (const p of rancorParty(g)) {
      if (!p || p.dead) continue;
      const pb = { x: p.x, y: p.y, w: p.w, h: p.h };
      if (pb.x < box.x + box.w && pb.x + pb.w > box.x && pb.y < box.y + box.h && pb.y + pb.h > box.y) {
        damagePlayer(g, b.dmg, b.x + b.w / 2, p);
        g.shake = Math.max(g.shake, 8);
      }
    }
    spark(g, b.face > 0 ? b.x + b.w + 20 : b.x - 20, b.y + b.h * 0.5, 14, '#ffd76a', 180, 0.4);
  }

  function grabCheck(g, b) {
    const cx = b.x + b.w / 2 + b.face * 46;
    for (const p of rancorParty(g)) {
      if (!p || p.dead) continue;
      if (Math.abs((p.x + p.w / 2) - cx) < 52 && Math.abs((p.y + p.h) - (b.y + b.h)) < 70) {
        b.grab = 0.95;
        b.held = true;
        b.grabbed = p;
        p.vx = 0;
        p.vy = 0;
        p.iframes = 0;
        say('hit');
        g.shake = Math.max(g.shake, 10);
        return true;
      }
    }
    return false;
  }

  function rancorAI(g, b, dt) {
    const p = g.player;
    b.t += dt;
    if (!p) return;
    if (b.hidden) return;
    if (b.stun > 0) {
      b.stun -= dt;
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.stun <= 0) { setB(b, 'idle'); b.cool = 0.5; }
      return;
    }
    if (b.held) {
      // the knight in the fist is the one that was grabbed, not the nearest now
      const held = (b.grabbed && !b.grabbed.dead) ? b.grabbed : p;
      b.grab -= dt;
      // the pad breaks a grab with its own buttons, not only the keys
      const escape = (typeof just !== 'undefined') && (just.KeyA || just.KeyD || just.Space || just.KeyJ || just.KeyW ||
        (typeof K !== 'undefined' && K.jump && (K.jump() || K.light())));
      if (escape || b.grab <= 0) {
        b.held = false;
        if (!escape) {
          damagePlayer(g, b.dmg * 1.2, b.x + b.w / 2, held);
          if (held) floatText(g, held.x + held.w / 2, held.y - 10, 'SWALLOWED', '#ff5c5c', 8);
        } else if (held) {
          floatText(g, held.x + held.w / 2, held.y - 10, 'BREAK FREE', '#9fe0bc', 8);
        }
        if (held) {
          held.iframes = 1.1;
          held.vx = b.face * 150;
          held.vy = -170;
        }
        b.grabbed = null;
        setB(b, 'rec');
        b.dur = 0.5;
      }
      return;
    }
    switch (b.state) {
      case 'intro': {
        if (b.t > 1.4) { setB(b, 'idle'); b.cool = 1.2; }
        break;
      }
      case 'idle': {
        const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
        b.face = dx > 0 ? 1 : -1;
        b.vx = approach(b.vx, clamp(dx * 0.6, -70, 70), 220 * dt);
        b.cool -= dt;
        if (b.cool <= 0) pickAttack(g, b);
        break;
      }
      case 'tell': {
        b.vx = approach(b.vx, 0, 800 * dt);
        if (b.t > (b.dur || 0.5)) {
          if (b.attack === 'charge') { setB(b, 'charge'); b.dur = 1.3; say('swing'); }
          else if (b.attack === 'slam') { setB(b, 'slam'); b.dur = 0.5; shockwave(g, b); }
          else if (b.attack === 'swipe') { setB(b, 'swipe'); b.dur = 0.34; swipeHit(g, b); }
          else if (b.attack === 'devour') { setB(b, 'devour'); b.dur = 0.5; if (!grabCheck(g, b)) say('miss'); }
          else if (b.attack === 'pound') { setB(b, 'pound'); b.dur = 0.45; debrisRain(g, b); }
          else setB(b, 'rec');
        }
        break;
      }
      case 'charge': {
        b.vx = b.face * (b.enraged ? 620 : 520);
        const wall = b.x < 60 || b.x + b.w > WIDTH - 60;
        if (wall) {
          b.stun = 1.15;
          g.shake = 16;
          spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#c8a070', 220, 0.8);
          say('bossdie');
          b.vx = 0;
        } else if (b.t > (b.dur || 1.3)) {
          setB(b, 'rec');
          b.dur = 0.45;
        }
        break;
      }
      case 'rec': {
        b.vx = approach(b.vx, 0, 700 * dt);
        if (b.t > (b.dur || 0.45)) {
          setB(b, 'idle');
          b.cool = b.enraged ? 0.55 + Math.random() * 0.4 : 0.95 + Math.random() * 0.6;
        }
        break;
      }
      default: setB(b, 'idle'); break;
    }
    // he carries his own weight: the base boss step is skipped for the Rancor
    b.x += b.vx * dt;
    b.y = GROUND - b.h;
    b.x = clamp(b.x, 40, WIDTH - b.w - 40);
  }

  // ---------------------------------------------------------------- the claw
  function clawItem() {
    return {
      uid: 900201, kind: 'weapon', rarity: 4, base: 'claw',
      name: "Rancor's Claw", dmg: 34, spd: 0.85, reach: 1.15, rancor: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'claw', kind: 'weapon', name: "Rancor's Claw", source: 'THE RANCOR',
    desc: 'A claw the length of an arm. Slow to lift, quick to end a fight.', make: clawItem
  });

  function giveClaw(g) {
    if (!g || !g.run) return false;
    if (g.run.inventory.some(it => it && it.rancor)) return false;
    const it = clawItem();
    g.run.inventory.push(it);
    const cur = g.run.equipped && g.run.equipped.weapon;
    if (!cur || (cur.dmg || 0) <= it.dmg) g.run.equipped.weapon = it;
    try { refreshStats(); } catch (e) { /* older builds */ }
    return true;
  }

  function finishRancor(g, b) {
    b.hp = 0;
    b.dead = true;
    boss = null;
    g.bossDefeated = true;
    g.fogActive = false;
    g.shake = 18;
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 70, '#ff9a5c', 280, 1.6);
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 34, '#ffffff', 200, 1.2);
    say('bossdie');
    won = true;
    if (g.run) {
      g.run.rancorDone = true;
      g.run.boons.hp += 14;
      g.run.boons.dmg += 2;
    }
    try { refreshStats(); } catch (e) { /* older builds */ }
    if (g.player) { g.player.hp = g.player.maxHp; g.player.mp = g.player.maxMp; }
    g.level.gateOpen = true;
    giveClaw(g);
    note('rancor-claw');
    banner('THE RANCOR FALLS', 'THE GATE IS OPEN  ·  TAKE A CLAW', '#ffd76a');
    notice = { text: 'THE GATE GRINDS OPEN', t: 3, color: '#ffd76a' };
  }

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit) {
    if (b && b.rancor && !b.dead && b.hp - dmg <= 0) { finishRancor(g, b); return; }
    baseDamageBoss(g, b, dmg, srcX, crit);
    if (b && b.rancor && !b.dead && !b.enraged && b.hp <= b.maxHp * 0.5) {
      b.enraged = true;
      b.cool = 0.3;
      g.shake = 14;
      banner('THE RANCOR IS ENRAGED', 'IT HAS STOPPED PLAYING', '#ff5c5c');
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 40, '#ff5c5c', 220, 1);
      say('boss');
    }
  };

  // ---------------------------------------------------------------- art
  function drawRancor(g, b) {
    if (b.hidden) return;
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const hide = hurt ? '#ffffff' : (b.enraged ? '#8a3a2a' : '#6a4a34');
    const hideD = hurt ? '#ffffff' : (b.enraged ? '#5a2418' : '#4a3222');
    const hideL = hurt ? '#ffffff' : (b.enraged ? '#b05a3a' : '#8a6a4a');
    const claw = hurt ? '#ffffff' : '#e8dcc0';
    const eye = b.enraged ? '#ff3a2a' : '#ffb03d';
    const walk = Math.abs(b.vx) > 20 ? Math.sin(g.time * 9) * 2 : 0;
    const tell = b.state === 'tell';
    const armUp = tell && (b.attack === 'slam' || b.attack === 'pound') ? -18 : 0;
    const lean = b.state === 'charge' ? 8 : b.state === 'devour' ? 6 : 0;

    // he is drawn a little larger than his box, so he reads as a monster
    ctx.save();
    ctx.translate(x + b.w / 2, y + b.h);
    ctx.scale(1.18, 1.18);
    ctx.translate(-(x + b.w / 2), -(y + b.h));

    // legs
    rect(x + 16, y + 62 + Math.round(walk), 20, 30, hideD);
    rect(x + 56, y + 62 - Math.round(walk), 20, 30, hideD);
    rect(x + 12, y + 88 + Math.round(walk), 26, 6, hide);
    rect(x + 54, y + 88 - Math.round(walk), 26, 6, hide);
    // tail
    for (let i = 0; i < 6; i++) rect(x - 6 - i * 4, y + 66 + i * 3, 8, 5, i % 2 ? hide : hideD);
    // body
    rect(x + 10, y + 26 + lean, 72, 42, hide);
    rect(x + 10, y + 26 + lean, 72, 6, hideL);
    rect(x + 22, y + 40 + lean, 48, 22, hideD);
    // chest plates
    for (let i = 0; i < 3; i++) rect(x + 26, y + 44 + i * 7 + lean, 40, 3, hideL);
    // arms
    rect(x - 4, y + 30 + armUp + lean, 18, 34, hide);
    rect(x + 78, y + 30 + armUp + lean, 18, 34, hide);
    rect(x - 8, y + 58 + armUp + lean, 22, 12, hideD);
    rect(x + 78, y + 58 + armUp + lean, 22, 12, hideD);
    // claws
    for (let i = 0; i < 3; i++) {
      rect(x - 10 + i * 7, y + 68 + armUp + lean, 3, 8, claw);
      rect(x + 88 + i * 7, y + 68 + armUp + lean, 3, 8, claw);
    }
    // head
    rect(x + 26, y + 4 + lean, 40, 26, hide);
    rect(x + 26, y + 4 + lean, 40, 4, hideL);
    // jaws
    const jaw = b.state === 'devour' ? 8 : (tell && b.attack === 'devour' ? 5 : 2);
    rect(x + 30, y + 20 + lean, 32, jaw, hideD);
    for (let i = 0; i < 5; i++) {
      rect(x + 32 + i * 6, y + 20 + lean, 2, 3, '#e8e0d0');
      rect(x + 33 + i * 6, y + 20 + jaw + lean, 2, 2, '#e8e0d0');
    }
    // eyes
    rect(x + 34, y + 10 + lean, 6, 4, eye);
    rect(x + 52, y + 10 + lean, 6, 4, eye);
    if (b.enraged) {
      ctx.globalAlpha = 0.35;
      rect(x + 30, y + 6 + lean, 34, 12, '#ff3a2a');
      ctx.globalAlpha = 1;
    }
    // the tell: a red ring on the floor where the blow will land
    if (tell) {
      ctx.globalAlpha = 0.25 + Math.sin(g.time * 18) * 0.1;
      const wide = b.attack === 'charge' ? 260 : 110;
      rect(b.face > 0 ? x + b.w : x - wide, GROUND - 4, wide, 4, '#ff5c5c');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (b.stun > 0) {
      text('STUNNED', x + b.w / 2, y - 12, 7, '#9fe0bc', 'center');
    }
  }

  function drawPit(g) {
    if (!inPit || !props) return;
    // torches
    for (const tr of props.torches) {
      rect(tr.x, tr.y, 3, 14, '#3a2a1e');
      const f = 3 + Math.sin(t * 9 + tr.x) * 1.4;
      rect(tr.x - 1, tr.y - f, 5, f + 2, '#ff9a5c');
      rect(tr.x, tr.y - f + 1, 3, f, '#ffd76a');
      ctx.globalAlpha = 0.12;
      rect(tr.x - 26, tr.y - 34, 56, 52, '#ffb03d');
      ctx.globalAlpha = 1;
    }
    // bones
    for (const b of props.bones) {
      if (b.r) { rect(b.x, b.y, 7, 2, '#c8bda8'); rect(b.x + 6, b.y - 1, 2, 4, '#c8bda8'); }
      else { rect(b.x, b.y, 2, 7, '#b8ad98'); rect(b.x - 1, b.y, 4, 2, '#b8ad98'); }
    }
    // rubble from the slam
    for (const r of props.rubble) {
      rect(r.x, r.y, 4, 4, '#8a7a68');
    }
    // chains on the wall
    for (let i = 0; i < 4; i++) {
      const cx = 200 + i * 260;
      for (let k = 0; k < 8; k++) rect(cx, 60 + k * 7, 2, 4, '#5a4a3a');
    }
    // the great gate
    const gx = g.level.gate.x;
    rect(gx - 10, GROUND - 150, 74, 150, '#2a2018');
    rect(gx - 4, GROUND - 144, 62, 144, g.level.gateOpen ? '#3a2a1e' : '#241a14');
    for (let i = 0; i < 6; i++) rect(gx, GROUND - 140 + i * 24, 54, 3, '#4a3a2a');
    for (let i = 0; i < 3; i++) rect(gx + 8 + i * 18, GROUND - 144, 4, 144, '#3a2a1e');
    if (!g.level.gateOpen) {
      rect(gx + 16, GROUND - 80, 22, 16, '#6a5a4a');
      rect(gx + 22, GROUND - 76, 10, 8, '#241a14');
    } else {
      ctx.globalAlpha = 0.25;
      rect(gx + 2, GROUND - 140, 54, 140, '#ffd76a');
      ctx.globalAlpha = 1;
    }
    text(g.level.gateOpen ? 'THE GATE IS OPEN' : 'THE GATE IS LOCKED', gx + 27, GROUND - 162, 7, g.level.gateOpen ? '#ffd76a' : '#8b93a6', 'center');
  }

  function drawCine(g) {
    if (!cine) return;
    const k = cine.t;
    // the dark, the eyes, then the shape
    if (k < 1.1) {
      ctx.globalAlpha = 0.85;
      rect(0, 0, W, H, '#05060a');
      ctx.globalAlpha = 1;
      text('YOU FALL', W / 2, H / 2 - 10, 12, '#8b93a6', 'center');
    } else if (k < 2.1) {
      ctx.globalAlpha = 0.9;
      rect(0, 0, W, H, '#05060a');
      ctx.globalAlpha = 1;
      const glow = 0.5 + Math.sin(k * 10) * 0.3;
      ctx.globalAlpha = glow;
      rect(W / 2 - 26, H / 2 - 6, 12, 8, '#ffb03d');
      rect(W / 2 + 14, H / 2 - 6, 12, 8, '#ffb03d');
      ctx.globalAlpha = 1;
      text('SOMETHING MOVES', W / 2, H / 2 + 24, 8, '#8b93a6', 'center');
    } else if (k < 3.2) {
      ctx.globalAlpha = 0.55;
      rect(0, 0, W, H, '#05060a');
      ctx.globalAlpha = 1;
      text('THE RANCOR', W / 2, H / 2 - 30, 16, '#ff9a5c', 'center');
      text('DEVOURER OF THE PIT', W / 2, H / 2 - 8, 8, '#c3cad8', 'center');
    }
    if (k > 2.6 && !cine.said) {
      cine.said = true;
      try { floatText(g, g.player.x + g.player.w / 2, g.player.y - 20, "Well. That's not ideal.", '#e8bd63', 7); } catch (e) { /* no text */ }
    }
  }

  // the pit is under the world: stone walls and a low ceiling, not a skyline
  function pitWall(g, par, color) {
    const cam = g.cam.x * par;
    const wall = hvMix ? hvMix(color, '#0a0705', 0.35) : color;
    const seam = hvShade ? hvShade(wall, -0.35) : '#1a120c';
    const lit = hvShade ? hvShade(wall, 0.22) : '#6a5440';
    ctx.globalAlpha = 0.9;
    rect(0, 0, W, H, wall);
    ctx.globalAlpha = 1;
    // great stone courses
    const bw = 96, bh = 46;
    const off = -((cam % (bw * 2)) + bw * 2) % (bw * 2);
    for (let row = 0; row < 8; row++) {
      const y = 40 + row * bh;
      const shift = (row % 2) * (bw / 2);
      for (let x = off + shift - bw; x < W + bw; x += bw) {
        rect(x, y, bw - 3, bh - 3, row % 2 ? wall : hvShade ? hvShade(wall, -0.12) : wall);
        rect(x, y, bw - 3, 2, lit);
        rect(x, y + bh - 5, bw - 3, 2, seam);
      }
    }
    // arches in the wall
    for (let i = 0; i < 4; i++) {
      const ax = ((i * 260 - cam * 1.2) % (W + 320) + W + 320) % (W + 320) - 160;
      rect(ax, 120, 74, 150, seam);
      rect(ax + 6, 126, 62, 144, '#070504');
      rect(ax + 6, 126, 62, 4, lit);
    }
    // ceiling and stalactites
    rect(0, 0, W, 44, '#070504');
    for (let i = 0; i < 26; i++) {
      const sx = ((i * 71 - cam * 0.6) % (W + 80) + W + 80) % (W + 80) - 40;
      const sh = 10 + (i % 5) * 7;
      rect(sx, 44, 7, sh, '#070504');
      rect(sx + 2, 44 + sh, 3, 4, '#070504');
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseBgLayer = hvBgLayer;
  hvBgLayer = function (g, par, color) {
    if (inPit) { pitWall(g, par, color); return; }
    return baseBgLayer.apply(null, arguments);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.rancor) { if (!b.dead) drawRancor(g, b); return; }
    baseDrawBoss(g, b);
  };

  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (inPit) drawPit(g);
    baseDrawPlayer(g, p);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!inPit || !g || !g.player) return;
    drawCine(g);
    if (notice) {
      notice.t -= 1 / 60;
      text(notice.text, W / 2, 62, 8, notice.color, 'center');
      if (notice.t <= 0) notice = null;
    }
    if (g.boss && g.boss.rancor && !g.boss.dead && g.boss.enraged) {
      text('ENRAGED', W / 2, 78, 7, '#ff5c5c', 'center');
    }
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.rancor) { if (!b.dead) rancorAI(g, b, dt); return; }
    baseUpdateBoss(g, b, dt);
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (inPit && g && g.player) {
      t += dt;
      if (cine) {
        cine.t += dt;
        if (cine.t > 1.4 && !boss) spawnRancor(g);
        if (boss && cine.t > 2.1) boss.hidden = false;
        if (cine.t > 3.4) cine = null;
        // the knight cannot walk out of the scene
        if (cine && g.player) { g.player.vx = 0; }
      }
      if (props) {
        for (const r of props.rubble) {
          r.t += dt;
          r.vy += 900 * dt;
          r.x += r.vx * dt;
          r.y += r.vy * dt;
          if (r.y > GROUND - 4) { r.y = GROUND - 4; r.vy = 0; r.vx = 0; }
        }
        props.rubble = props.rubble.filter(r => r.t < 3);
      }
      if (g.level && g.level.gateOpen && typeof K !== 'undefined' && K.interact()) {
        const gate = g.level.gate;
        if (Math.abs(gate.x - (g.player.x + g.player.w / 2)) < 54) {
          leavePit(g);
          if (typeof endFrameInput === 'function') endFrameInput();
          baseUpdate(dt);
          return;
        }
      }
    }
    baseUpdate(dt);
  };

  // a fall that ends below the screen can open the pit instead of the death screen
  const baseUpdatePlayer = updatePlayer;
  updatePlayer = function (g, dt, who) {
    const p = who || g.player;
    const falling = !!(p && !p.dead && p.y > H + 90);
    baseUpdatePlayer(g, dt, who);
    if (who && who !== g.player) return;
    if (!falling || !g || !g.run || g.mode !== 'play') return;
    if (inPit) return;
    if (window.__rancor && window.__rancor.disabled) return;
    if (window.__temple && window.__temple.active) return;
    if (window.__sea && window.__sea.active) return;
    if (window.__rift && window.__rift.active) return;
    if (window.__past && window.__past.active) return;
    if (window.__hunter && window.__hunter.active) return;
    if (window.__pirates && window.__pirates.active) return;
    if (window.__hell && window.__hell.active) return;
    if (window.__dragon && window.__dragon.active) return;
    if (window.__ufo && window.__ufo.active) return;
    if (window.__valhalla && window.__valhalla.stage) return;
    if (window.__pizza && window.__pizza.active) return;
    if (Math.random() >= ngChance(CHANCE)) return;
    enterPit(g);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inPit = false;
    back = null;
    boss = null;
    cine = null;
    props = null;
    baseLoadLevel(i, fresh);
  };

  window.__rancor = {
    chance: CHANCE,
    force: false,
    disabled: false,
    get active() { return inPit; },
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    get level() { return GAME.level && GAME.level.def && GAME.level.def.name; },
    get boss() { return boss ? { hp: boss.hp, maxHp: boss.maxHp, state: boss.state, attack: boss.attack, enraged: !!boss.enraged, hidden: !!boss.hidden, x: Math.round(boss.x) } : null; },
    get alive() { return !!(boss && !boss.dead); },
    get cine() { return cine ? cine.t : null; },
    get won() { return won; },
    get gate() { return !!(GAME.level && GAME.level.gateOpen); },
    get claw() { return !!(GAME.run && GAME.run.inventory.some(it => it && it.rancor)); },
    get done() { return !!(GAME.run && GAME.run.rancorDone); },
    get props() { return props; },
    start() { return enterPit(GAME); },
    leave() { return leavePit(GAME); },
    spawn() { return spawnRancor(GAME); },
    hurt(n) { if (boss && !boss.dead) damageBoss(GAME, boss, n === undefined ? 50 : n, boss.x, false); },
    forceAttack(name) {
      if (!boss || boss.dead) return false;
      boss.attack = name;
      boss.face = (GAME.player.x > boss.x) ? 1 : -1;
      setB(boss, 'tell');
      boss.dur = name === 'devour' ? 0.72 : name === 'charge' ? 0.46 : name === 'pound' ? 0.5 : 0.58;
      return true;
    },
    get grab() { return !!(boss && boss.held); },
    get stun() { return boss ? boss.stun : 0; },
    skipCine() { if (cine) { cine.t = 3.5; } if (!boss) spawnRancor(GAME); if (boss) boss.hidden = false; },
    reset() { inPit = false; back = null; boss = null; cine = null; props = null; won = false; }
  };
})();
