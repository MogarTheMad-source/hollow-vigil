/* Hollow Vigil: the deep.
   One fall in a hundred does not end the run: the knight drops through the
   dark and lands under the sea. Mermaids guard the drowned steps, and
   Aquaman holds the lift. Beat him, take his trident, and ride the lift back
   up to the level where you fell. */

(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof updatePlayer !== 'function') return;
  if (typeof createBoss !== 'function' || typeof proj !== 'function') return;

  const CHANCE = 0.01;         // one fall in a hundred
  const SEA_NAME = 'Under the Sea';

  let inSea = false;
  let back = null;             // the level and spot the knight fell from
  let aqua = null;             // Aquaman while he fights

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#7de0ff' };
  }

  // ---------------------------------------------------------------- the sea
  function seaLevel(g) {
    const groundY = 300;
    const width = 2100;
    const arenaW = 520;
    const arenaStart = width - arenaW;
    const plats = [{ x: -80, y: -400, w: 80, h: H + 800, wall: true }];
    const floor = { x: 0, y: groundY, w: arenaStart - 40, h: 74, g: true };
    plats.push(floor);
    const arenaFloor = { x: arenaStart - 40, y: groundY, w: arenaW + 180, h: 74, g: true };
    plats.push(arenaFloor);
    for (const px of [260, 700, 1050, 1320]) {
      plats.push({ x: px, y: 258, w: 100, h: 14, oneway: true });
    }
    plats.push({ x: arenaStart + 50, y: 250, w: 100, h: 14, oneway: true });
    plats.push({ x: arenaStart + 350, y: 250, w: 100, h: 14, oneway: true });
    plats.push({ x: width + 40, y: -400, w: 80, h: H + 800, wall: true });

    return {
      index: g.levelIndex,
      def: {
        name: SEA_NAME,
        sky: ['#062a3e', '#0a4a63'],
        far: '#083649', mid: '#0c4a5f',
        stone: '#3a6a74', stoneDark: '#1e414c', top: '#7fc8cf',
        accent: '#7de0ff'
      },
      width, arenaStart, arenaW, groundY,
      plats, grounds: [floor, arenaFloor], deco: [],
      spawn: { x: 44, y: groundY - 40 },
      ember: { x: 900, y: groundY - 24, used: false },
      chests: [],
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss: {
        name: 'Aquaman', ai: 'duelist', color: '#ffcf6a',
        hp: 600 + g.levelIndex * 40, dmg: 19 + g.levelIndex,
        w: 36, h: 58, x: arenaStart + 300, y: groundY - 58, aqua: true
      }
    };
  }

  function mermaids(lv, g) {
    const spots = [320, 560, 800, 1080, 1330];
    const list = [];
    for (let i = 0; i < spots.length; i++) {
      const e = createEnemy('husk', spots[i], lv.groundY, g.levelIndex);
      e.mermaid = true;
      e.hp = Math.round(e.hp * 1.2);
      e.maxHp = e.hp;
      e.gold = 8 + i;
      list.push(e);
    }
    return list;
  }

  // ---------------------------------------------------------------- the fall
  function enterSea(g) {
    if (inSea || !g || !g.run || !g.player || !g.level) return false;
    if (window.__sea && window.__sea.disabled) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = seaLevel(g);
    g.level = lv;
    g.enemies = mermaids(lv, g);
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    aqua = null;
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
    p.iframes = 2;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 8;
    inSea = true;
    banner('YOU FALL THROUGH THE DARK', 'UNDER THE SEA  ·  THE LIFT IS BEHIND AQUAMAN', '#7de0ff');
    say('boss');
    return true;
  }

  function leaveSea(g) {
    if (!inSea) return false;
    const s = back;
    inSea = false;
    back = null;
    aqua = null;
    const p = g.player;
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = s.enemies.filter(e => !e.dead);
      g.corpses = s.corpses;
      g.projectiles = [];
      g.particles = [];
      p.dead = false;
      p.x = s.x;
      p.y = s.y;
      p.vx = 0;
      p.vy = 0;
      p.state = 'idle';
      p.t = 0;
      p.safeX = p.x;
      p.safeY = p.y;
      g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
    }
    p.iframes = 1.6;
    g.shake = 0;
    g.mode = 'play';
    banner('THE LIFT RISES', 'BACK ON THE ROAD ABOVE', '#7de0ff');
    say('level');
    return true;
  }

  // ---------------------------------------------------------------- the trident
  function tridentItem() {
    return {
      uid: ITEM_UID++, kind: 'weapon', rarity: 4, base: 'trident',
      name: "Aquaman's Trident", dmg: 25, spd: 1.0, reach: 1.6
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'trident', kind: 'weapon', name: "Aquaman's Trident", source: 'THE SUNKEN SEA',
    desc: 'Three points, no mercy. The king under the sea gave it up.', make: tridentItem
  });

  function giveTrident(g) {
    if (!g || !g.run) return;
    if (g.run.inventory.some(it => it && it.base === 'trident')) return;
    const tri = tridentItem();
    g.run.inventory.push(tri);
    g.run.equipped.weapon = tri;
    refreshStats();
  }

  // Aquaman never reaches the normal boss path: no crown, no keeper
  function finishAqua(g, b) {
    b.hp = 0;
    b.dead = true;
    aqua = null;
    g.bossDefeated = true;
    g.fogActive = false;
    g.shake = 14;
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, '#7de0ff', 260, 1.5);
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#ffffff', 190, 1.1);
    say('bossdie');
    const run = g.run;
    run.boons.hp += 12;
    run.boons.dmg += 1;
    refreshStats();
    if (g.player) {
      g.player.hp = g.player.maxHp;
      g.player.mp = g.player.maxMp;
    }
    g.level.gateOpen = true;
    giveTrident(g);
    banner('AQUAMAN FALLS', 'THE TRIDENT IS YOURS  ·  THE LIFT IS OPEN', '#7de0ff');
  }

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit) {
    if (b && b.aqua && !b.dead && b.hp - dmg <= 0) {
      finishAqua(g, b);
      return;
    }
    baseDamageBoss(g, b, dmg, srcX, crit);
  };

  // ---------------------------------------------------------------- art
  function drawMermaid(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const skin = hurt ? '#ffffff' : '#e8c8b0';
    const hair = hurt ? '#ffffff' : '#2f8f7a';
    const tail = hurt ? '#ffffff' : '#3fbfa0';
    const tailD = hurt ? '#ffffff' : '#2a8f78';
    const step = e.state === 'idle' ? Math.sin(e.anim * 6) * 1.6 : 0;
    // tail
    for (let i = 0; i < 7; i++) {
      const w = 8 - Math.floor(i / 3);
      rect(x + 4 + Math.round(step * (i / 7)), y + 18 + i, w, 1, i % 2 ? tail : tailD);
    }
    rect(x + 2, y + 25, 6, 2, tail);
    // body
    rect(x + 4, y + 10, 8, 8, skin);
    rect(x + 4, y + 10, 8, 2, '#3fbfa0');
    rect(x + 6, y + 12, 4, 2, '#7de0ff');
    // arms
    rect(x + 1, y + 11, 3, 7, skin);
    rect(x + 12, y + 11, 3, 7, skin);
    // head
    rect(x + 4, y + 3, 8, 7, skin);
    // hair
    rect(x + 3, y + 1, 10, 3, hair);
    rect(x + 2, y + 3, 2, 12, hair);
    rect(x + 12, y + 3, 2, 12, hair);
    // eyes
    const f = e.face > 0 ? 1 : -1;
    rect(f > 0 ? x + 9 : x + 5, y + 5, 2, 2, '#0a1a1e');
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.18;
      rect(x - 4, y - 4, e.w + 8, e.h + 8, '#7de0ff');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  function drawTridentShape(x, y, f) {
    // shaft and three prongs, drawn from the hand
    rect(x, y, 3, 16, '#c8d2e2');
    rect(x, y, 3, 2, '#e8eefc');
    rect(f > 0 ? x - 3 : x + 4, y - 4, 9, 2, '#9fe8ff');
    rect(f > 0 ? x - 3 : x + 4, y - 4, 2, 7, '#d8f4ff');
    rect(f > 0 ? x + 4 : x - 4, y - 4, 2, 7, '#d8f4ff');
    rect(x, y - 6, 3, 3, '#d8f4ff');
  }

  function drawAquaman(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const f = b.face || 1;
    const skin = hurt ? '#ffffff' : '#e0b088';
    const hair = hurt ? '#ffffff' : '#f0c860';
    const scale = hurt ? '#ffffff' : '#d8842a';
    const scaleD = hurt ? '#ffffff' : '#a86018';
    const trouser = hurt ? '#ffffff' : '#2f6a3a';
    // legs
    rect(x + 10, y + 38, 7, 18, trouser);
    rect(x + 21, y + 38, 7, 18, trouser);
    rect(x + 8, y + 54, 10, 4, hurt ? '#ffffff' : '#1e4a28');
    rect(x + 20, y + 54, 10, 4, hurt ? '#ffffff' : '#1e4a28');
    // torso with scales
    rect(x + 8, y + 16, 22, 24, scale);
    rect(x + 8, y + 16, 22, 3, scaleD);
    for (let i = 0; i < 4; i++) rect(x + 10 + (i % 2) * 8, y + 22 + i * 4, 5, 1, scaleD);
    // belt
    rect(x + 9, y + 38, 20, 3, hurt ? '#ffffff' : '#1e4a28');
    // arms
    rect(x + 2, y + 19, 7, 16, scale);
    rect(x + 29, y + 19, 7, 16, scale);
    // hook hand on the back arm
    rect(x + 3, y + 33, 5, 4, skin);
    ctx.strokeStyle = hurt ? '#ffffff' : '#b8c2d4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + 2, y + 39, 4, -0.4, Math.PI * 1.1);
    ctx.stroke();
    // trident in the front hand
    rect(x + 30, y + 31, 4, 4, skin);
    drawTridentShape(f > 0 ? x + 33 : x - 2, y + 18, f);
    // head
    rect(x + 13, y + 5, 12, 11, skin);
    // blond hair
    rect(x + 12, y + 2, 14, 6, hair);
    rect(x + 11, y + 5, 3, 8, hair);
    rect(x + 25, y + 3, 3, 8, hair);
    // beard and eyes
    rect(x + 14, y + 13, 10, 2, hair);
    rect(f > 0 ? x + 21 : x + 15, y + 9, 3, 2, hurt ? '#ffffff' : '#1a2a22');
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, b.w, b.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  function drawSeaBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#0a4a63');
    grd.addColorStop(0.55, '#06344a');
    grd.addColorStop(1, '#031c28');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // light shafts from the top
    ctx.globalAlpha = 0.10;
    for (let i = 0; i < 5; i++) {
      const x = i * 130 - (g.cam.x * 0.25) % 130;
      ctx.fillStyle = '#9fe8ff';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 40, 0);
      ctx.lineTo(x + 90, H);
      ctx.lineTo(x + 20, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // far ruins
    for (let i = 0; i < 7; i++) {
      const x = i * 180 - (g.cam.x * 0.4) % 180;
      if (x < -160 || x > W + 160) continue;
      const h = 60 + (i % 3) * 26;
      rect(x, g.level.groundY - h - 18, 64, h, '#083648');
      rect(x + 8, g.level.groundY - h - 12, 48, h - 6, '#0a4054');
    }

    // seaweed
    for (let i = 0; i < 9; i++) {
      const x = i * 210 - (g.cam.x * 0.8) % 210;
      if (x < -30 || x > W + 30) continue;
      for (let k = 0; k < 5; k++) {
        const sway = Math.sin(g.time * 1.2 + i + k * 0.6) * 3;
        rect(x + k * 3 + sway, g.level.groundY - 26 - k * 6, 3, 26 + k * 6, '#1e6a4a');
      }
    }

    // bubbles
    for (let i = 0; i < 26; i++) {
      const x = ((i * 173) % (W + 40)) - 20;
      const y = H - ((i * 53 + g.time * (14 + (i % 5) * 5)) % (H + 40));
      ctx.globalAlpha = 0.25 + (i % 3) * 0.12;
      rect(x, y, 2, 2, '#bff4ff');
    }
    ctx.globalAlpha = 1;

    // sand glow at the bottom
    const sand = ctx.createLinearGradient(0, g.level.groundY - 40, 0, g.level.groundY);
    sand.addColorStop(0, 'rgba(125,224,255,0)');
    sand.addColorStop(1, 'rgba(125,224,255,0.10)');
    ctx.fillStyle = sand;
    ctx.fillRect(0, g.level.groundY - 40, W, 40);
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!inSea) { baseDrawBackground(g); return; }
    drawSeaBg(g);
  };

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.mermaid) { drawMermaid(g, e); return; }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.aqua) { if (!b.dead) drawAquaman(g, b); return; }
    baseDrawBoss(g, b);
  };

  // the trident glows in the hand, over the thin blade the game draws
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (!p || p.dead) return;
    const w = g.run && g.run.equipped ? g.run.equipped.weapon : null;
    if (!w || w.base !== 'trident') return;
    const L = Math.max(16, 20 * g.stats.reach);
    let rot = -1.35;
    let hx = 11, hy = 12;
    if (p.state === 'attack') {
      const prog = clamp(p.t / p.dur, 0, 1);
      hx = 10;
      rot = lerp(-1.5, 1.35, prog);
    }
    ctx.save();
    ctx.translate(Math.round(p.x) + (p.face > 0 ? 0 : p.w), Math.round(p.y));
    ctx.scale(p.face, 1);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(rot);
    ctx.globalAlpha = 0.26;
    rect(-2, -5, L + 2, 10, '#7de0ff');
    ctx.globalAlpha = 1;
    rect(2, -2, 3, 4, '#2c4a54');
    rect(4, -1, L, 2, '#c8d2e2');
    rect(4, -1, L, 1, '#f2f6ff');
    rect(L + 1, -5, 7, 1, '#9fe8ff');
    rect(L + 1, 3, 7, 1, '#9fe8ff');
    rect(L + 1, -5, 2, 9, '#d8f4ff');
    rect(L + 6, -5, 2, 9, '#d8f4ff');
    rect(L + 3, -7, 3, 3, '#d8f4ff');
    ctx.restore();
    ctx.restore();
  };

  // the lift out of the water
  const baseDrawGate = drawGate;
  drawGate = function (g, open) {
    if (!inSea) { baseDrawGate(g, open); return; }
    const x = Math.round(g.level.gate.x), y = Math.round(g.level.gate.y);
    rect(x - 6, y - 46, 60, 124, '#1e3440');
    rect(x - 2, y - 42, 52, 116, open ? '#2f5a68' : '#243f4a');
    rect(x - 2, y - 42, 52, 2, open ? '#9fe8ff' : '#3a5f6a');
    for (let i = 0; i < 5; i++) rect(x + 6, y - 34 + i * 20, 36, 1, '#3f6a74');
    if (open) {
      ctx.globalAlpha = 0.5 + Math.sin(g.time * 4) * 0.2;
      rect(x + 8, y - 30, 32, 60, 'rgba(125,224,255,0.25)');
      ctx.globalAlpha = 1;
      rect(x + 18, y - 48, 12, 4, '#9fe8ff');
      rect(x + 20, y - 44, 8, 6, '#d8f4ff');
    } else {
      rect(x + 16, y + 10, 16, 4, '#3a5f6a');
    }
    text(open ? 'LIFT UP' : 'LIFT DOWN', x + 24, y + 82, 7, open ? '#9fe8ff' : '#4a7a84', 'center');
  };

  // ---------------------------------------------------------------- hooks
  const baseCreateBoss = createBoss;
  createBoss = function (def, level) {
    const b = baseCreateBoss(def, level);
    if (def && def.name === 'Aquaman') {
      b.aqua = true;
      aqua = b;
    }
    return b;
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.aqua && !b.dead) {
      b.spearT = (b.spearT === undefined ? 1.8 : b.spearT) - dt;
      if (b.spearT <= 0 && b.state !== 'intro') {
        b.spearT = b.enraged ? 1.1 : 1.9;
        const p = g.player;
        if (p && !p.dead && g.mode === 'play') {
          const n = b.enraged ? 3 : 1;
          const ang = Math.atan2((p.y + p.h / 2) - (b.y + b.h * 0.45), (p.x + p.w / 2) - (b.x + b.w / 2));
          for (let k = 0; k < n; k++) {
            const a = ang + (k - (n - 1) / 2) * 0.16;
            proj(g, {
              x: b.x + b.w / 2, y: b.y + b.h * 0.45,
              vx: Math.cos(a) * 400, vy: Math.sin(a) * 400,
              r: 4, dmg: b.dmg * 0.8, color: '#7de0ff', team: 'enemy',
              life: 2.8, solid: true, kind: 'spear'
            });
          }
          spark(g, b.x + b.w / 2, b.y + b.h * 0.45, 8, '#7de0ff', 120, 0.2);
          say('cast');
        }
      }
    }
    baseUpdateBoss(g, b, dt);
  };

  // a fall that ends below the screen can open the sea instead of the death screen
  const baseUpdatePlayer = updatePlayer;
  updatePlayer = function (g, dt, who) {
    const p = who || g.player;
    const falling = !!(p && !p.dead && p.y > H + 90);
    baseUpdatePlayer(g, dt, who);
    if (who && who !== g.player) return;
    if (!falling || !g || !g.run || g.mode !== 'play') return;
    if (inSea) return;
    if (window.__sea && window.__sea.disabled) return;
    if (window.__temple && window.__temple.active) return;
    if (window.__rift && window.__rift.active) return;
    if (window.__past && window.__past.active) return;
    if (window.__hunter && window.__hunter.active) return;
    if (window.__pirates && window.__pirates.active) return;
    if (window.__hell && window.__hell.active) return;
    if (window.__dragon && window.__dragon.active) return;
    if (window.__ufo && window.__ufo.active) return;
    if (window.__valhalla && window.__valhalla.stage) return;
    if (Math.random() >= ngChance(CHANCE)) return;
    enterSea(g);
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (inSea && g.mode === 'play' && g.level && g.level.gateOpen && g.player && typeof K !== 'undefined' && K.interact()) {
      const gate = g.level.gate;
      if (Math.abs(gate.x - (g.player.x + g.player.w / 2)) < 48) {
        leaveSea(g);
        endFrameInput();
        baseUpdate(dt);
        return;
      }
    }
    baseUpdate(dt);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inSea = false;
    back = null;
    aqua = null;
    baseLoadLevel(i, fresh);
  };

  window.__sea = {
    get chance() { return CHANCE; },
    get active() { return inSea; },
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    get level() { return GAME.level && GAME.level.def && GAME.level.def.name; },
    get aqua() { return !!(GAME.boss && GAME.boss.aqua && !GAME.boss.dead); },
    get trident() { return !!(GAME.run && GAME.run.inventory.some(it => it && it.base === 'trident')); },
    enter: () => enterSea(GAME),
    leave: () => leaveSea(GAME)
  };
})();
