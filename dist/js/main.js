'use strict';

const GAME = {
  mode: 'title',
  time: 0,
  run: null,
  stats: null,
  level: null,
  levelIndex: 0,
  player: null,
  enemies: [],
  projectiles: [],
  particles: [],
  corpses: [],
  boss: null,
  bossDefeated: false,
  fogActive: false,
  cam: { x: 0 },
  shake: 0,
  banner: null,
  bossIntro: 0,
  deadT: 0,
  buildPage: 0,
  deaths: 0,
  kills: 0
};

// ---------------------------------------------------------------- run setup
function refreshStats() {
  const g = GAME;
  if (!g.run) return;
  const s = computeStats(g.run);
  s.dmg += g.run.boons.dmg;
  g.stats = s;
  const p = g.player;
  if (p) {
    p.maxHp = maxHpFor(g.run, s);
    p.maxMp = 70 + g.run.boons.mana + s.mana;
    p.hp = Math.min(p.hp, p.maxHp);
    p.mp = Math.min(p.mp, p.maxMp);
  }
}

function startNewGame() {
  // New Game+ hands the same character to the new adventure through this one
  // temporary carry. A normal new game has no carry and starts with the kit.
  const carry = (typeof window !== 'undefined' && window.__ngCarry && window.__ngCarry.run)
    ? window.__ngCarry : null;
  if (typeof window !== 'undefined') window.__ngCarry = null;
  const kit = starterKit();
  GAME.run = carry ? carry.run : {
    ng: (window.__ng && window.__ng.level) ? Math.max(0, window.__ng.level() | 0) : 0,
    boons: { hp: 0, mana: 0, dmg: 0 },
    inventory: kit.inventory,
    equipped: kit.equipped,
    gold: 0,
    vaultGold: 0,
    flasks: 3,
    maxFlasks: 3,
    spells: 1
  };
  GAME.corpses = [];
  GAME.player = null;
  GAME.deaths = 0;
  GAME.kills = 0;
  GAME.levelIndex = 0;
  GAME.buildPage = 0;
  GAME.boss = null;
  GAME.bossDefeated = false;
  GAME.fogActive = false;
  loadLevel(0, true);
  if (carry && GAME.player) {
    const hp = Number(carry.hp);
    const mp = Number(carry.mp);
    // Keep the health the character had when the last cycle ended. The new
    // maximum comes from the same equipment, boons and equipped relics.
    if (Number.isFinite(hp) && hp > 0) GAME.player.hp = clamp(hp, 1, GAME.player.maxHp);
    if (Number.isFinite(mp) && mp >= 0) GAME.player.mp = clamp(mp, 0, GAME.player.maxMp);
    // loading a fresh level fills the flasks; the character's current count
    // is part of the carry, so put it back after the level is built.
    const flasks = Number(carry.flasks);
    if (Number.isFinite(flasks)) GAME.run.flasks = clamp(flasks, 0, GAME.run.maxFlasks);
  }
  GAME.mode = 'play';
  // New drops must not reuse an id from the carried pack.
  if (GAME.run && Array.isArray(GAME.run.inventory) && typeof ITEM_UID === 'number') {
    let top = 0;
    for (const it of GAME.run.inventory) if (it && typeof it.uid === 'number' && it.uid > top) top = it.uid;
    if (ITEM_UID <= top) ITEM_UID = top + 1;
  }
}

function loadLevel(i, fresh) {
  const base = getLevel(i);
  const lv = {
    def: base.def,
    index: base.index,
    width: base.width,
    arenaStart: base.arenaStart,
    arenaW: base.arenaW,
    groundY: base.groundY,
    plats: base.plats,
    grounds: base.grounds,
    deco: base.deco,
    spawn: base.spawn,
    gate: base.gate,
    boss: base.boss,
    ember: { x: base.ember.x, y: base.ember.y, used: false },
    gateOpen: false,
    chests: base.chestSpots.map(s => ({
      x: s.x,
      y: s.y,
      opened: false,
      item: makeItem(pick(['weapon', 'weapon', 'armor', 'relic']), i, i * 0.06)
    }))
  };
  GAME.level = lv;
  GAME.levelIndex = i;
  GAME.enemies = base.enemySpawns.map(s => createEnemy(s.type, s.x, s.y, i));
  GAME.projectiles = [];
  GAME.particles = [];
  GAME.boss = null;
  GAME.bossDefeated = false;
  GAME.fogActive = false;
  GAME.bossIntro = 0;
  GAME.buildPage = 0;

  refreshStats();
  if (!GAME.player) GAME.player = createPlayer(GAME);
  const p = GAME.player;
  p.dead = false;
  p.x = base.spawn.x;
  p.y = base.spawn.y;
  p.vx = 0;
  p.vy = 0;
  p.state = 'idle';
  p.t = 0;
  p.iframes = 0;
  p.ward = 0;
  p.safeX = p.x;
  p.safeY = p.y;

  GAME.run.flasks = GAME.run.maxFlasks;
  refreshStats();
  p.hp = p.maxHp;
  p.mp = p.maxMp;
  p.stam = p.maxStam;

  GAME.cam.x = 0;
  GAME.shake = 0;
  GAME.banner = {
    text: lv.def.name.toUpperCase(),
    sub: 'LEVEL ' + (i + 1) + ' / ' + LEVEL_TOTAL + '   ·   ' + lv.boss.name,
    t: 3,
    color: lv.def.accent
  };
}

// ---------------------------------------------------------------- actions
// who: the knight whose menu is open. Player 1's run is GAME.run; every other
// knight carries its own run, so this can never touch another pack.
function equipItem(g, it, who) {
  if (!it) return false;
  if (it.kind === 'key') return false;          // key items are used, never worn
  const p = who || (window.__party && window.__party.menuPlayer ? window.__party.menuPlayer() : g.player);
  const run = (p && window.__party && window.__party.runOf) ? window.__party.runOf(g, p) : g.run;
  if (it.kind === 'relic') {
    const list = relicList(run);
    const at = list.indexOf(it);
    if (at >= 0) list.splice(at, 1);                 // click a worn relic to take it off
    else if (list.length < relicSlotsFor(run)) list.push(it);
    else list[Math.max(0, relicSlotsFor(run) - 1)] = it;
    setEquippedRelics(run, list);
  } else {
    run.equipped[it.kind] = it;
  }
  refreshStats();
  sfx('pickup');
  msg(g, 'EQUIPPED ' + it.name.toUpperCase(), itemColor(it));
  return true;
}

function openChest(g, c, who) {
  if (c.opened) return;
  c.opened = true;
  const p = who || g.player;
  const run = (p && window.__party && window.__party.runOf) ? window.__party.runOf(g, p) : g.run;
  run.inventory.push(c.item);
  const gold = randInt(6, 16) + g.levelIndex * 2;
  g.run.gold += gold;
  g.banner = { text: c.item.name.toUpperCase(), sub: itemDesc(c.item) + '   ·   +' + gold + ' gold', t: 2.8, color: itemColor(c.item) };
  spark(g, c.x, c.y, 18, itemColor(c.item), 120, 0.65);
  sfx('chest');
}

function restAtEmber(g) {
  const em = g.level.ember;
  if (em.used) { msg(g, 'THE EMBER IS COLD', '#8a7a5a'); return; }
  em.used = true;
  for (const p of [g.player, g.p2, g.p3, g.p4]) {
    if (!p || p.dead) continue;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    const run = (window.__party && window.__party.runOf) ? window.__party.runOf(g, p) : g.run;
    if (run) run.flasks = run.maxFlasks;
  }
  sfx('ember');
  spark(g, em.x, em.y, 26, '#ffb35c', 150, 0.8);
  g.banner = { text: 'EMBER RESTED', sub: 'Health and mana restored · flasks refilled', t: 2.2, color: '#ffb35c' };
}

function buyFlask(g) {
  const em = g.level.ember;
  if (Math.abs(em.x - (g.player.x + 6)) > 44) return;
  if (g.run.maxFlasks >= 8) { msg(g, 'FLASKS MAXED', '#8a7a5a'); return; }
  if (g.run.gold < 25) { msg(g, 'NEED 25 GOLD', '#8a7a5a'); return; }
  g.run.gold -= 25;
  g.run.maxFlasks++;
  g.run.flasks = Math.min(g.run.maxFlasks, g.run.flasks + 1);
  sfx('pickup');
  msg(g, '+1 FLASK', '#e8bd63');
}

// Permanent items never enter a corpse. The knight keeps them, so the profile
// restore on respawn cannot make a second copy.
function permanentGear(run) {
  const items = (run && Array.isArray(run.inventory)) ? run.inventory : [];
  return items.filter(it => it && itemPermanent(it));
}

function lostGear(run) {
  const items = (run && Array.isArray(run.inventory)) ? run.inventory : [];
  return items.filter(it => !isStarterItem(it) && !itemPermanent(it));
}

// Put the starter kit back, then put the permanent items back in the same pack.
// Anything that was in hand stays in hand.
function rebuildAfterDeath(run, kept, oldEq) {
  const kit = starterKit();
  run.inventory = kit.inventory.concat(kept || []);
  run.equipped = kit.equipped;
  if (oldEq) {
    for (const slot of ['weapon', 'armor']) {
      const it = oldEq[slot];
      if (it && kept && kept.indexOf(it) >= 0) run.equipped[slot] = it;
    }
    const relics = (typeof relicList === 'function' ? relicList({ equipped: oldEq }) : [])
      .filter(it => it && kept && kept.indexOf(it) >= 0);
    if (typeof setEquippedRelics === 'function') setEquippedRelics(run, relics);
    else run.equipped.relic = relics[0] || null;
  }
}

// A recovered item must not exist twice: permanent items stay with the knight,
// and a unique id that is already carried is not added again.
function ownsRecovered(run, it) {
  if (!it) return true;
  if (itemPermanent(it)) return true;
  const list = (run && Array.isArray(run.inventory)) ? run.inventory : [];
  if (typeof it.uid !== 'number') return false;
  return list.some(x => x && x.uid === it.uid);
}

function reclaimCorpse(g, idx, who) {
  const c = g.corpses[idx];
  if (!c) return false;
  // A co-op corpse belongs to the knight who fell there. A single-player
  // corpse has no owner and still goes to the run, exactly as before.
  const owner = c.owner || who;
  let run = g.run;
  if (owner && window.__party && window.__party.playerOf) {
    const p = window.__party.playerOf(g, owner);
    if (!p) return false;                 // that knight has left; the gear waits
    run = window.__party.runOf(g, p);
  }
  if (!run || !Array.isArray(run.inventory)) return false;
  // Old corpses can still hold starter items or permanent gear from a save
  // made before this fix. Skip both, and skip an id the knight already carries.
  const seen = {};
  const items = (Array.isArray(c.items) ? c.items : []).filter(it => {
    if (!it || isStarterItem(it) || ownsRecovered(run, it)) return false;
    if (typeof it.uid === 'number') {
      if (seen[it.uid]) return false;
      seen[it.uid] = true;
    }
    return true;
  });
  for (const it of items) run.inventory.push(it);
  run.gold = (run.gold || 0) + (c.gold || 0);
  g.corpses.splice(idx, 1);
  spark(g, c.x + 6, c.y + 6, 22, '#a8ecff', 150, 0.7);
  sfx('pickup');
  g.banner = {
    text: 'GEAR RECLAIMED',
    sub: items.length + ' items returned' + (c.gold ? '  ·  +' + c.gold + ' gold' : ''),
    t: 2.6,
    color: '#a8ecff'
  };
  return true;
}

function playerDie(g) {
  if (g.mode !== 'play') return;
  const p = g.player, run = g.run;
  // A co-op party wipe leaves one corpse for each knight, at that knight's
  // own feet, holding that knight's own pack and gold. A lone knight keeps
  // the original single-player path below.
  const party = (window.__party && window.__party.all) ? window.__party.all(g) : null;
  if (party && party.length > 1 && party.every(q => q && q.dead)) {
    g.deaths = (g.deaths || 0) + 1;
    for (const q of party) {
      const qRun = window.__party.runOf(g, q);
      g.corpses.push({
        level: g.levelIndex,
        x: Math.round(q.x),
        y: Math.round(q.y),
        items: lostGear(qRun),
        gold: qRun.gold || 0,
        owner: window.__party.whoOf(g, q)
      });
      rebuildAfterDeath(qRun, permanentGear(qRun), qRun.equipped);
      qRun.gold = 0;
    }
    refreshStats();
    g.mode = 'dead';
    g.deadT = 0;
    g.shake = 12;
    for (const q of party) spark(g, q.x + q.w / 2, q.y + q.h / 2, 44, '#ff5c4d', 230, 1.3);
    sfx('die');
    return;
  }
  g.deaths++;
  g.corpses.push({
    level: g.levelIndex,
    x: Math.round(p.x),
    y: Math.round(p.y),
    items: lostGear(run),
    gold: run.gold
  });
  rebuildAfterDeath(run, permanentGear(run), run.equipped);
  run.gold = 0;
  refreshStats();
  g.mode = 'dead';
  g.deadT = 0;
  g.shake = 12;
  spark(g, p.x + p.w / 2, p.y + p.h / 2, 44, '#ff5c4d', 230, 1.3);
  sfx('die');
}

function bossDie(g, b) {
  if (!b || b.dead) return;
  b.dead = true;
  g.bossDefeated = true;
  g.fogActive = false;
  g.shake = 14;
  sfx('bossdie');
  spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, b.color, 260, 1.5);
  spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#ffffff', 190, 1.1);

  const run = g.run;
  run.boons.hp += 12;
  run.boons.dmg += 1;
  if (g.levelIndex % 2 === 0) run.boons.mana += 6;
  if ((g.levelIndex + 1) % 3 === 0) run.maxFlasks = Math.min(8, run.maxFlasks + 1);
  if (g.levelIndex === 3 || g.levelIndex === 7) run.spells = Math.min(3, run.spells + 1);
  refreshStats();
  for (const p of [g.player, g.p2, g.p3, g.p4]) {
    if (!p || p.dead) continue;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
  }
  g.level.gateOpen = true;
  g.banner = {
    text: 'BOSS SLAIN',
    sub: '+12 MAX HP   +1 DAMAGE' + (g.levelIndex === 3 || g.levelIndex === 7 ? '   NEW SPELL' : ''),
    t: 3.4,
    color: '#ffd76a'
  };
}

function nextLevel(g) {
  if (g.levelIndex + 1 >= LEVEL_TOTAL) { g.mode = 'win'; sfx('level'); return; }
  loadLevel(g.levelIndex + 1, false);
  g.mode = 'play';
  sfx('level');
}

function restartAfterDeath(g) {
  const p = g.player;
  p.dead = false;
  loadLevel(0, true);
  g.mode = 'play';
  // a knight who rises gives every defeated summon another chance
  if (window.__companion && window.__companion.revive) {
    for (const w of [1, 2, 3, 4]) window.__companion.revive(w);
  }
  g.banner = {
    text: 'RISE AGAIN',
    sub: 'Your gear waits where you fell — level ' + (g.corpses.length ? g.corpses[g.corpses.length - 1].level + 1 : 1),
    t: 3,
    color: '#e8bd63'
  };
}

function msg(g, s, color) {
  g.banner = { text: s, sub: '', t: 2.2, color: color || '#e8bd63' };
}

// ---------------------------------------------------------------- update
function tryInteract(g, p) {
  if (!p || p.dead) return false;
  const IN = inputOf(p);
  if (!(IN.interact && IN.interact())) return false;
  let used = false;
  for (const c of g.level.chests) {
    if (!c.opened && Math.abs(c.x - (p.x + p.w / 2)) < 32 && Math.abs(c.y - (p.y + p.h / 2)) < 46) {
      openChest(g, c, p);
      used = true;
      break;
    }
  }
  const em = g.level.ember;
  if (!used && Math.abs(em.x - (p.x + p.w / 2)) < 38 && Math.abs(em.y - (p.y + p.h / 2)) < 48) {
    restAtEmber(g);
    used = true;
  }
  // the gate is used on the press, never held: an event that owns the gate
  // (the sea lift, the Valhalla door) gets the press first
  if (!used && partyAtGate(g, p)) {
    nextLevel(g);
    return true;
  }
  return used;
}

// the gate opens for the whole party: every living knight must stand on it
function partyAtGate(g, p) {
  if (!g.level.gateOpen || !p || p.dead) return false;
  if (Math.abs(g.level.gate.x - (p.x + p.w / 2)) > 50) return false;
  for (const q of [g.player, g.p2, g.p3, g.p4]) {
    if (!q || q === p || q.dead) continue;
    if (Math.abs(g.level.gate.x - (q.x + q.w / 2)) > 90) return false;
  }
  return true;
}

function updatePlay(g, dt) {
  const p = g.player;
  const lvIndex = g.levelIndex;
  updatePlayer(g, dt);
  if (g.p2) updatePlayer(g, dt, g.p2);
  for (const e of g.enemies) updateEnemy(g, e, dt);
  if (g.enemies.some(e => e.dead)) {
    g.enemies = g.enemies.filter(e => !e.dead);
  }
  if (g.boss) updateBoss(g, g.boss, dt);
  for (const pr of g.projectiles) updateProjectile(g, pr, dt);
  if (g.projectiles.some(pr => pr.dead)) {
    g.projectiles = g.projectiles.filter(pr => !pr.dead);
  }
  updateParticles(g, dt);

  // corpse reclaim
  for (let i = g.corpses.length - 1; i >= 0; i--) {
    const c = g.corpses[i];
    if (c.level !== g.levelIndex) continue;
    if (Math.abs(c.x - p.x) < 26 && Math.abs(c.y - p.y) < 42) reclaimCorpse(g, i);
  }

  // interactions: each knight opens its own chest, rests at the ember and
  // takes the gate. The party leaves together.
  tryInteract(g, p);
  if (g.levelIndex !== lvIndex) return;
  if (g.p2) tryInteract(g, g.p2);
  if (g.levelIndex !== lvIndex) return;
  if (just.KeyG || (g.level.ember.used && K.padBuy && K.padBuy())) buyFlask(g);

  checkBossTrigger(g);

  // one death is not the end of the run when a friend still stands
  if (p.dead && (!g.p2 || g.p2.dead)) { playerDie(g); return; }

  // the camera sits between the two knights, so both stay in view. A fallen
  // Player 1 hands the camera to Player 2 instead of freezing it.
  let mid = p.x + p.w / 2;
  if (p.dead && g.p2 && !g.p2.dead) mid = g.p2.x + g.p2.w / 2;
  else if (g.p2 && !g.p2.dead) mid = (mid + g.p2.x + g.p2.w / 2) / 2;
  const target = clamp(mid - W * 0.45, 0, Math.max(0, g.level.width - W));
  g.cam.x = lerp(g.cam.x, target, 1 - Math.pow(0.0016, dt));
}

function checkBossTrigger(g) {
  if (g.boss || g.bossDefeated) return;
  const lead = g.p2 && !g.p2.dead ? Math.max(g.player.x, g.p2.x) : g.player.x;
  if (lead > g.level.arenaStart + 70) {
    g.boss = createBoss(g.level.boss, g.levelIndex);
    g.bossIntro = 1.8;
    g.fogActive = true;
    g.shake = 8;
    sfx('boss');
  }
}

function updateBuild(g) {
  const list = g.run.inventory;
  const perPage = 10;
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  if (K.scrollUp()) g.buildPage = Math.max(0, g.buildPage - 1);
  if (K.scrollDown()) g.buildPage = Math.min(pages - 1, g.buildPage + 1);
  if (g.buildPage >= pages) g.buildPage = pages - 1;
  if (mouse.justDown) {
    if (mouse.y > 50 && mouse.y < 76) {
      if (mouse.x > 548 && mouse.x < 576) { g.buildPage = Math.max(0, g.buildPage - 1); return; }
      if (mouse.x > 578 && mouse.x < 606) { g.buildPage = Math.min(pages - 1, g.buildPage + 1); return; }
    }
    const row = Math.floor((mouse.y - 74) / 20);
    if (mouse.x > 316 && mouse.x < 596 && row >= 0 && row < perPage) {
      const it = list[g.buildPage * perPage + row];
      if (it) equipItem(g, it);
    }
  }
  for (let i = 1; i <= 9; i++) {
    if (just['Digit' + i]) {
      const it = list[g.buildPage * perPage + i - 1];
      if (it) equipItem(g, it);
    }
  }
}

function update(dt) {
  const g = GAME;
  g.time += dt;
  if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }
  if (g.bossIntro > 0) g.bossIntro = Math.max(0, g.bossIntro - dt);
  if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 26);

  switch (g.mode) {
    case 'title':
      if (K.confirm()) { startNewGame(); sfx('level'); }
      break;
    case 'play':
      if (K.pause()) { g.mode = 'paused'; break; }
      if (K.build()) { g.mode = 'build'; break; }
      updatePlay(g, dt);
      break;
    case 'paused':
      if (K.pause() || K.confirm()) g.mode = 'play';
      break;
    case 'build':
      updateBuild(g);
      if (K.build() || K.pause()) g.mode = 'play';
      break;
    case 'dead':
      g.deadT += dt;
      updateParticles(g, dt);
      if (g.deadT > 0.9 && K.confirm()) restartAfterDeath(g);
      break;
    case 'win': {
      updateParticles(g, dt);
      const canPlus = !!(window.__ng && window.__ng.canStart && window.__ng.canStart());
      const startPlus = () => { if (canPlus) window.__ng.start(); };
      if (K.confirm()) { startPlus(); break; }
      if (K.pause()) { g.mode = 'title'; g.level = null; break; }
      if (mouse.justDown) {
        if (canPlus && mouse.x >= 170 && mouse.x <= 470 && mouse.y >= 232 && mouse.y <= 252) { startPlus(); break; }
        if (mouse.x >= 230 && mouse.x <= 410 && mouse.y >= 258 && mouse.y <= 276) { g.mode = 'title'; g.level = null; }
      }
      break;
    }
  }
  const bodyEl = (typeof document !== 'undefined') ? document.body : null;
  if (bodyEl && bodyEl.dataset && bodyEl.dataset.mode !== g.mode) bodyEl.dataset.mode = g.mode;
  endFrameInput();
}

// ---------------------------------------------------------------- render
function drawBackground(g) {
  const def = g.level.def;
  const grd = ctx.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, def.sky[0]);
  grd.addColorStop(1, def.sky[1]);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.72, 90, 6, W * 0.72, 90, 300);
  glow.addColorStop(0, def.accent + '26');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const lv = g.level;
  for (const d of lv.deco) {
    const x = d.x - g.cam.x * 0.32;
    if (x < -160 || x > W + 160) continue;
    if (d.type === 'pillar') {
      rect(x, lv.groundY - d.h, d.w, d.h, def.far);
      rect(x, lv.groundY - d.h, d.w, 5, def.mid);
      rect(x + 4, lv.groundY - d.h + 8, d.w - 8, d.h - 12, def.sky[0]);
    } else {
      rect(x, lv.groundY - d.h, d.w, d.h, def.far);
      rect(x + 7, lv.groundY - d.h + 10, Math.max(4, d.w - 14), d.h - 14, def.sky[0]);
      rect(x - 4, lv.groundY - d.h, d.w + 8, 4, def.mid);
    }
  }
}

function drawPlats(g) {
  const def = g.level.def;
  for (const p of g.level.plats) {
    if (p.wall) continue;
    if (p.x + p.w < g.cam.x - 40 || p.x > g.cam.x + W + 40) continue;
    if (p.oneway) {
      rect(p.x, p.y, p.w, p.h, def.stoneDark);
      rect(p.x, p.y, p.w, 3, def.top);
      rect(p.x, p.y + p.h - 2, p.w, 2, '#0b0d12');
      rect(p.x + 6, p.y - 10, 2, 10, def.stoneDark);
      rect(p.x + p.w - 8, p.y - 10, 2, 10, def.stoneDark);
    } else {
      rect(p.x, p.y, p.w, p.h, def.stoneDark);
      rect(p.x, p.y, p.w, 7, def.stone);
      rect(p.x, p.y, p.w, 2, def.top);
      for (let bx = p.x + 16; bx < p.x + p.w - 4; bx += 30) {
        rect(bx, p.y + 9, 2, p.h - 12, 'rgba(0,0,0,0.18)');
      }
      rect(p.x, p.y + 7, p.w, 2, 'rgba(0,0,0,0.22)');
    }
  }
}

function drawFogWall(g) {
  const x = g.level.arenaStart - 12;
  for (let y = g.level.groundY - 100; y < g.level.groundY; y += 3) {
    ctx.globalAlpha = 0.22 + Math.sin(g.time * 6 + y * 0.18) * 0.12;
    rect(x - 3, y, 6, 3, '#cfe2ff');
  }
  ctx.globalAlpha = 1;
}

function drawPrompts(g) {
  const p = g.player;
  if (!p || p.dead) return;
  const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
  for (const c of g.level.chests) {
    if (!c.opened && Math.abs(c.x - pcx) < 32 && Math.abs(c.y - pcy) < 46) {
      text('[' + hvKey('interact') + '] OPEN CHEST', c.x, c.y - 20, 7, '#ffd76a', 'center');
    }
  }
  const em = g.level.ember;
  if (Math.abs(em.x - pcx) < 38 && Math.abs(em.y + 8 - pcy) < 50) {
    text(em.used ? '[' + (window.__input && __input.pad() ? 'LB' : 'G') + '] BUY FLASK · 25g'
      : '[' + hvKey('interact') + '] REST AT EMBER', em.x, em.y - 30, 7, '#ffb35c', 'center');
  }
  if (g.level.gateOpen && Math.abs(g.level.gate.x - pcx) < 50) {
    text('[' + hvKey('interact') + '] ASCEND', g.level.gate.x, g.level.gate.y - 16, 8, '#ffd76a', 'center');
  }
}

function drawWorld(g) {
  drawBackground(g);
  const sx = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
  const sy = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
  ctx.save();
  ctx.translate(Math.round(-g.cam.x + sx), Math.round(sy));

  drawPlats(g);
  if (g.fogActive && g.boss) drawFogWall(g);
  drawGate(g, g.level.gateOpen);
  for (const c of g.level.chests) drawChest(g, c);
  drawEmber(g, g.level.ember);
  for (const c of g.corpses) if (c.level === g.levelIndex) drawCorpse(g, c);
  for (const e of g.enemies) drawEnemy(g, e);
  if (g.boss) drawBoss(g, g.boss);
  drawProjectiles(g);
  drawPlayer(g, g.player);
  drawParticles(g);
  drawPrompts(g);

  ctx.restore();

  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
}

function drawHUD(g) {
  const p = g.player, run = g.run;
  if (!p || !run) return;
  const hudY = TOUCH_UI ? 34 : 0;
  panel(8, 8, 240, 60);

  bar(16, 15, 192, 12, p.hp, p.maxHp, '#c23a3a', '#2a1116');
  text(Math.ceil(p.hp) + ' / ' + p.maxHp, 112, 17, 8, '#ffe3e3', 'center');
  bar(16, 31, 156, 6, p.stam, p.maxStam, '#5fbf6a', '#12211a');
  bar(16, 41, 136, 6, p.mp, p.maxMp, '#4f8ce8', '#101a2c');

  for (let i = 0; i < run.maxFlasks; i++) {
    const fx = 16 + i * 8, fy = 52;
    rect(fx, fy, 5, 7, i < run.flasks ? '#ffb35c' : '#3a3226');
    rect(fx + 1, fy - 1, 3, 2, i < run.flasks ? '#8a6136' : '#2a241c');
  }
  text('Q', 16 + run.maxFlasks * 8 + 4, 53, 7, '#8b93a6');

  // spell
  const sp = SPELLS[p.spell];
  if (sp) {
    rect(258, 12, 124, 24, 'rgba(8,10,14,0.75)');
    rect(258, 12, 124, 1, sp.color);
    text(sp.name.toUpperCase(), 264, 17, 7, sp.color);
    text(sp.cost + ' MP  ·  ' + (TOUCH_UI ? 'SPELL SWAP' : 'F TO CAST'), 264, 27, 6, '#8b93a6');
  }

  text('LV ' + (g.levelIndex + 1) + ' / ' + LEVEL_TOTAL, W - 14, 12 + hudY, 9, '#c3cad8', 'right');
  text(run.gold + ' GOLD', W - 14, 26 + hudY, 8, '#e8bd63', 'right');

  if (g.corpses.length) {
    const tags = g.corpses.map(c => 'L' + (c.level + 1)).join(' ');
    text('GEAR LEFT AT: ' + tags, W - 14, 40 + hudY, 6, '#ff9a6a', 'right');
  }

  if (g.boss && !g.boss.dead && g.boss.state !== 'intro') {
    const b = g.boss;
    const bx = W / 2 - 150, by = H - 28 - (TOUCH_UI ? 58 : 0);
    bar(bx, by, 300, 8, b.hp, b.maxHp, b.enraged ? '#ff4d3d' : '#b83333', '#1a0e12');
    text(b.name.toUpperCase(), W / 2, by - 13, 8, '#e8c9c9', 'center');
    if (b.enraged) text('ENRAGED', W / 2, by - 22, 7, '#ff6b6b', 'center');
  }
}

function drawBanner(g) {
  if (!g.banner) return;
  const b = g.banner;
  ctx.globalAlpha = clamp(b.t, 0, 1);
  const y = 74;
  const w = Math.max(textWidth(b.text, 11), b.sub ? textWidth(b.sub, 7) : 0) + 40;
  rect(W / 2 - w / 2, y - 6, w, b.sub ? 34 : 22, 'rgba(6,8,12,0.78)');
  rect(W / 2 - w / 2, y - 6, w, 1, b.color || '#e8bd63');
  text(b.text, W / 2, y, 11, b.color || '#e8bd63', 'center');
  if (b.sub) text(b.sub, W / 2, y + 16, 7, '#9aa3b2', 'center');
  ctx.globalAlpha = 1;
}

function drawBossIntro(g) {
  if (g.bossIntro <= 0 || !g.boss) return;
  const a = clamp(g.bossIntro / 1.8, 0, 1);
  ctx.globalAlpha = a;
  rect(0, H / 2 - 26, W, 1, 'rgba(200,80,60,0.8)');
  rect(0, H / 2 + 30, W, 1, 'rgba(200,80,60,0.8)');
  text(g.boss.name.toUpperCase(), W / 2, H / 2 - 14, 16, '#ffb4a0', 'center');
  text('BOSS  ·  LEVEL ' + (g.levelIndex + 1), W / 2, H / 2 + 12, 8, '#d8a0a0', 'center');
  ctx.globalAlpha = 1;
}

function drawTitle(g) {
  const grd = ctx.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#0b0c12');
  grd.addColorStop(0.65, '#171320');
  grd.addColorStop(1, '#0a0a10');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#e8bd63';
  ctx.beginPath();
  ctx.arc(W / 2, 84, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  for (let i = 0; i < 7; i++) {
    const x = i * 104 - 30;
    rect(x, 118, 26, H - 118, '#101119');
    rect(x + 20, 118, 6, H - 118, '#171926');
    rect(x, 118, 26, 4, '#1d2030');
  }

  rect(0, H - 54, W, 54, '#0d0e14');
  rect(0, H - 54, W, 2, '#1c1e2a');

  // knight silhouette
  const kx = W / 2 - 7, ky = H - 92;
  rect(kx - 6, ky + 12, 4, 20, '#242838');
  rect(kx, ky + 4, 14, 22, '#2b3042');
  rect(kx + 2, ky - 3, 10, 9, '#333a4e');
  rect(kx + 5, ky, 4, 2, '#e8bd63');
  rect(kx + 15, ky + 6, 2, 26, '#3c4256');

  text('HOLLOW VIGIL', W / 2, 112, 34, '#e8bd63', 'center');
  text('a 64-bit souls-like side-scroller', W / 2, 152, 9, '#9aa3b2', 'center');
  text('13 levels  ·  13 bosses  ·  every death leaves your gear behind', W / 2, 168, 7, '#6f7a90', 'center');

  const padOn = !!(window.__input && window.__input.pad && window.__input.pad());
  const kb = (window.__keys && window.__keys.binds) ? window.__keys.binds : null;
  const kn = (window.__keys && window.__keys.name) ? window.__keys.name : (c => String(c || '').toUpperCase());
  const rows = TOUCH_UI ? [
    ['MOVE', 'arrows', 'JUMP', 'leap'],
    ['ATTACK', 'strike', 'ROLL', 'dodge'],
    ['CAST', 'spell', 'FLASK', 'heal'],
    ['USE', 'chest / ember', 'MENU', 'armaments']
  ] : padOn ? [
    ['A', 'jump', 'X', 'light attack'],
    ['B', 'dodge roll', 'Y', 'cast spell'],
    ['LB', 'interact', 'RT', 'heavy attack'],
    ['LT', 'drink flask', 'VIEW', 'armaments'],
    ['MENU', 'pause', '', '']
  ] : [
    [kb ? kn(kb.left) + ' / ' + kn(kb.right) : 'A / D', 'move', kb ? kn(kb.jump) : 'SPACE', 'jump'],
    [kb ? kn(kb.light) : 'J', 'light attack', kb ? kn(kb.heavy) : 'K', 'heavy attack'],
    [kb ? kn(kb.roll) : 'SHIFT', 'dodge roll', kb ? kn(kb.cast) : 'F', 'cast spell'],
    [kb ? kn(kb.flask) : 'Q', 'drink flask', kb ? kn(kb.interact) : 'E', 'interact'],
    [kb ? kn(kb.build) : 'TAB', 'armaments', kb ? kn(kb.pause) : 'ESC', 'pause']
  ];
  const px = W / 2 - 150, py = 202;
  panel(px - 16, py - 12, 332, 92);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    text(r[0], px, py + i * 15, 7, '#e8bd63');
    text(r[1], px + 46, py + i * 15, 7, '#9aa3b2');
    text(r[2], px + 150, py + i * 15, 7, '#e8bd63');
    text(r[3], px + 196, py + i * 15, 7, '#9aa3b2');
  }

  if (Math.floor(g.time * 2) % 2 === 0) {
    text(TOUCH_UI ? 'TAP TO BEGIN' : 'PRESS ' + hvKey('enter'), W / 2, 316, 11, '#e8bd63', 'center');
  }
}

function drawPause(g) {
  rect(0, 0, W, H, 'rgba(4,6,10,0.82)');
  panel(60, 46, W - 120, H - 92);
  text('PAUSED', W / 2, 62, 18, '#e8bd63', 'center');
  const padOn = !!(window.__input && window.__input.pad && window.__input.pad());
  const kb = (window.__keys && window.__keys.binds) ? window.__keys.binds : null;
  const kn = (window.__keys && window.__keys.name) ? window.__keys.name : (c => String(c || '').toUpperCase());
  const lines = TOUCH_UI ? [
    'left pad  move     JUMP  jump      ATTACK  strike',
    'ROLL  dodge        CAST  spell     FLASK  heal',
    'USE  interact      MENU  armaments   II  resume',
    '',
    'Die and your gear drops where you fall.',
    'Fight back to that spot to reclaim every item.'
  ] : padOn ? [
    'D-PAD / STICK  move    A  jump       X  light      RT  heavy',
    'B  roll         Y  cast         LT  flask      LB  interact',
    'VIEW  armaments   MENU  resume',
    '',
    'Die and your gear drops where you fall.',
    'Walk back to that spot to reclaim every item — nothing is lost.'
  ] : [
    (kb ? kn(kb.left) + ' / ' + kn(kb.right) : 'A / D') + '  move      ' + (kb ? kn(kb.jump) : 'SPACE') + '  jump        ' + (kb ? kn(kb.light) : 'J') + '  light      ' + (kb ? kn(kb.heavy) : 'K') + '  heavy',
    (kb ? kn(kb.roll) : 'SHIFT') + '  roll      ' + (kb ? kn(kb.cast) : 'F') + '  spell         ' + (kb ? kn(kb.flask) : 'Q') + '  flask      ' + (kb ? kn(kb.interact) : 'E') + '  interact',
    (kb ? kn(kb.build) : 'TAB') + '  armaments   ' + (kb ? kn(kb.pause) : 'ESC') + '  resume',
    '',
    'Die and your gear drops where you fall.',
    'Walk back to that spot to reclaim every item — nothing is lost.'
  ];
  for (let i = 0; i < lines.length; i++) {
    text(lines[i], W / 2, 106 + i * 16, 8, i < 3 ? '#c3cad8' : '#8b93a6', 'center');
  }

  if (g.corpses.length) {
    text('LOST GEAR', W / 2, 214, 8, '#ff9a6a', 'center');
    for (let i = 0; i < Math.min(6, g.corpses.length); i++) {
      const c = g.corpses[g.corpses.length - 1 - i];
      text('LEVEL ' + (c.level + 1) + '   ' + c.items.length + ' items   ' + c.gold + ' gold', W / 2, 230 + i * 13, 7, '#9aa3b2', 'center');
    }
  }

  text(TOUCH_UI ? 'TAP II TO RESUME' : 'PRESS ' + hvKey('back') + ' TO RESUME', W / 2, H - 74, 9, '#e8bd63', 'center');
}

function drawBuild(g) {
  const run = g.run;
  rect(0, 0, W, H, 'rgba(4,6,10,0.86)');
  panel(30, 20, W - 60, H - 40);
  text('ARMAMENTS', 46, 32, 14, '#e8bd63');
  text(hvKey('build') + ' / ' + hvKey('back') + ' close  ·  ' + hvKey('updown') + ' pick', W - 46, 36, 7, '#8b93a6', 'right');

  // equipped
  const slots = [
    ['weapon', 'WEAPON'],
    ['armor', 'ARMOR'],
    ['relic', 'RELIC']
  ];
  for (let i = 0; i < slots.length; i++) {
    const key = slots[i][0];
    const it = run.equipped[key];
    const y = 60 + i * 40;
    text(slots[i][1], 46, y, 7, '#6f7a90');
    if (it) {
      text(it.name, 46, y + 10, 9, itemColor(it));
      text(itemDesc(it), 46, y + 22, 7, '#9aa3b2');
    } else {
      text('— empty —', 46, y + 10, 8, '#4a5266');
    }
  }

  // stats
  const st = g.stats;
  const sy = 190;
  rect(46, sy, 246, 1, '#2a2f3c');
  text('STATS', 46, sy + 8, 7, '#6f7a90');
  const stats = [
    ['DAMAGE', String(Math.round(st.dmg))],
    ['ARMOR', String(Math.round(st.armor))],
    ['MAX HP', String(g.player.maxHp)],
    ['CRIT', Math.round(st.crit * 100) + '%'],
    ['MANA REGEN', (2.4 + st.manaRegen).toFixed(1) + '/s'],
    ['STAM REGEN', Math.round(34 + st.stamRegen) + '/s']
  ];
  for (let i = 0; i < stats.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    text(stats[i][0], 46 + col * 124, sy + 22 + row * 15, 7, '#8b93a6');
    text(stats[i][1], 46 + col * 124 + 96, sy + 22 + row * 15, 7, '#e8edf7', 'right');
  }
  text('BOONS  +' + run.boons.dmg + ' DMG  +' + run.boons.hp + ' HP  +' + run.boons.mana + ' MANA', 46, 286, 7, '#ffd76a');

  // inventory
  const perPage = 10;
  const list = run.inventory;
  text('INVENTORY  (' + list.length + ')', 316, 60, 8, '#c3cad8');
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  text('PAGE ' + (g.buildPage + 1) + '/' + pages, 544, 62, 7, '#8b93a6', 'right');
  rect(548, 52, 26, 22, g.buildPage > 0 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.03)');
  text('<', 561, 55, 10, g.buildPage > 0 ? '#e8edf7' : '#4a5266', 'center');
  rect(578, 52, 26, 22, g.buildPage < pages - 1 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.03)');
  text('>', 591, 55, 10, g.buildPage < pages - 1 ? '#e8edf7' : '#4a5266', 'center');

  for (let i = 0; i < perPage; i++) {
    const idx = g.buildPage * perPage + i;
    const it = list[idx];
    const y = 78 + i * 20;
    const hover = mouse.x > 316 && mouse.x < 596 && mouse.y > y - 3 && mouse.y < y + 16;
    if (hover) rect(312, y - 4, 288, 19, 'rgba(255,255,255,0.06)');
    if (!it) continue;
    const equipped = run.equipped[it.kind] === it;
    rect(316, y - 2, 3, 14, itemColor(it));
    text(String(i + 1), 324, y + 2, 7, '#6f7a90');
    text(it.name, 336, y, 8, itemColor(it));
    text(it.special ? 'SPECIAL' : itemSlotName(it.kind), 542, y + 1, 6, '#6f7a90');
    if (equipped) text('EQUIPPED', 596, y + 1, 6, '#7fd2a0', 'right');
    else text(itemDesc(it), 596, y + 1, 6, '#8b93a6', 'right');
  }

  text('RARITY', 316, 288, 6, '#6f7a90');
  for (let i = 0; i < RARITY.length; i++) {
    text(RARITY[i].name, 358 + i * 46, 288, 6, RARITY[i].color);
  }

  text('LOST GEAR: ' + (g.corpses.length ? g.corpses.map(c => 'L' + (c.level + 1)).join(', ') : 'none'), 46, 306, 7, '#ff9a6a');
}

function drawDeath(g) {
  rect(0, 0, W, H, 'rgba(14,2,2,0.8)');
  text('YOU DIED', W / 2, 104, 36, '#b32d2d', 'center');
  const last = g.corpses[g.corpses.length - 1];
  if (last) {
    text('YOUR GEAR LIES IN ' + LEVELS[last.level].name.toUpperCase(), W / 2, 156, 8, '#d8a0a0', 'center');
    text('LEVEL ' + (last.level + 1) + '  ·  ' + last.items.length + ' ITEMS  ·  reach it to reclaim everything', W / 2, 172, 7, '#9aa3b2', 'center');
  }
  text('BOONS KEPT  +' + g.run.boons.dmg + ' DMG  ·  +' + g.run.boons.hp + ' HP', W / 2, 196, 7, '#ffd76a', 'center');
  if (g.deadT > 0.9 && Math.floor(g.time * 2) % 2 === 0) {
    text(TOUCH_UI ? 'TAP TO RISE AGAIN' : 'PRESS ' + hvKey('enter') + ' TO RISE AGAIN', W / 2, 250, 11, '#e8bd63', 'center');
  }
}

function drawWin(g) {
  rect(0, 0, W, H, 'rgba(10,8,2,0.86)');
  try {
    const nm = (typeof window !== 'undefined') ? window.__name : null;
    const who = (nm && nm.text) ? String(nm.text).toUpperCase() : 'THE KNIGHT';
    text(who + ' KEEPS THE VIGIL', W / 2, 78, 10, '#8b93a6', 'center');
  } catch (e) { /* the name is optional here */ }
  text('THE VIGIL ENDS', W / 2, 96, 26, '#ffd76a', 'center');
  text((g.run && g.run.peace && g.run.peace.indexOf(12) >= 0)
    ? 'THE HOLLOW KING STEPS ASIDE. THE THRONE IS COLD.'
    : 'THE HOLLOW KING FALLS. THE THRONE IS COLD.', W / 2, 136, 8, '#d8c39a', 'center');
  text('Deaths: ' + g.deaths, W / 2, 176, 9, '#c3cad8', 'center');
  text('Levels cleared: ' + LEVEL_TOTAL, W / 2, 194, 9, '#c3cad8', 'center');
  text('Gold: ' + g.run.gold, W / 2, 212, 9, '#e8bd63', 'center');
  text('Gear still lost: ' + g.corpses.length, W / 2, 230, 9, '#ff9a6a', 'center');
  const ng = (window.__ng && window.__ng.state) ? window.__ng.state() : { level: 0, clears: 0, unlocked: 0 };
  text('Campaigns cleared: ' + ng.clears + '   ·   New Game+ ' + ng.level, W / 2, 248, 8, '#c3cad8', 'center');
  if (window.__ng && window.__ng.canStart()) {
    text(TOUCH_UI ? 'TAP TO BEGIN NEW GAME+ ' + (ng.level + 1) : hvKey('enter') + '  ·  BEGIN NEW GAME+ ' + (ng.level + 1), W / 2, 276, 10, '#ffd76a', 'center');
  } else {
    text(TOUCH_UI ? 'TAP TO RETURN TO THE MENU' : 'PRESS ' + hvKey('enter') + ' FOR THE MENU', W / 2, 276, 10, '#e8bd63', 'center');
  }
}

function render() {
  const g = GAME;
  if (g.mode === 'title' || !g.level) { drawTitle(g); return; }
  drawWorld(g);
  if (g.mode === 'play') drawHUD(g);
  if (g.mode === 'build') drawBuild(g);
  if (g.mode === 'paused') drawPause(g);
  if (g.mode === 'dead') drawDeath(g);
  if (g.mode === 'win') drawWin(g);
  drawBanner(g);
  drawBossIntro(g);
}

// ---------------------------------------------------------------- loop
let lastTs = 0;
function frame(ts) {
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (!isFinite(dt) || dt <= 0) dt = 0.016;
  dt = Math.min(dt, 0.033);
  update(dt);
  render();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// test hooks
window.__game = GAME;
window.__tick = function (dt) { update(dt); render(); };
