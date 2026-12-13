/* Hollow Vigil: the blacksmith's exclusive weapons.
   These nineteen weapons never enter a random drop pool. The smith keeps a
   rotating selection beside Godsbane, and a bought blade stays with the save
   slot for good. Each blade has a normal attack through the existing combat
   code and one ability on the V key or the left-stick button. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof startAttack !== 'function') return;

  const OWN_KEY = 'hv-smith-owned-v1';
  const STOCK_KEY = 'hv-smith-stock-v1';
  const ABILITY_KEY = 'V';

  const WEAPONS = [
    { base: 'frostmourne', name: 'Frostmourne', tier: 'LEGENDARY', tierColor: '#9fe8ff', rarity: 4,
      dmg: 950, spd: 0.92, reach: 1.22, price: 75000, ability: 'Soul Harvest', cd: 12,
      abilityDesc: 'Deals 450 bonus damage and restores 5% of the damage dealt as health.',
      desc: 'A cursed runeblade that drinks the souls of the fallen.', color: '#8fe8ff' },
    { base: 'yamato', name: 'Yamato', tier: 'LEGENDARY', tierColor: '#b8c8ff', rarity: 4,
      dmg: 850, spd: 1.25, reach: 1.16, price: 55000, ability: 'Dimensional Cut', cd: 9,
      abilityDesc: 'A fast slash that passes through enemies, dealing 700 damage.',
      desc: 'A precise blade that cuts the space between one place and another.', color: '#a8b8ff' },
    { base: 'excalibur', name: 'Excalibur', tier: 'LEGENDARY', tierColor: '#ffe28a', rarity: 4,
      dmg: 1100, spd: 1.00, reach: 1.25, price: 85000, ability: 'Holy Judgment', cd: 16,
      abilityDesc: 'A charged energy wave dealing 1,400 damage.',
      desc: 'The legendary holy sword. It does not suffer the wicked.', color: '#ffe28a' },
    { base: 'dragonslayer', name: 'Dragonslayer', tier: 'LEGENDARY', tierColor: '#ff9a6a', rarity: 4,
      dmg: 1000, spd: 0.55, reach: 1.35, price: 65000, ability: 'Heavy Impact', cd: 12,
      abilityDesc: 'A powerful overhead strike dealing 1,600 damage with increased stagger.',
      desc: 'An enormous slab of iron. It was made to bring down something vast.', color: '#ff9a6a' },
    { base: 'chaoseater', name: 'Chaoseater', tier: 'LEGENDARY', tierColor: '#ff6a6a', rarity: 4,
      dmg: 900, spd: 0.82, reach: 1.15, price: 45000, ability: 'Chaos Burst', cd: 10,
      abilityDesc: 'Releases a nearby burst dealing 850 damage.',
      desc: 'A brutal demonic weapon that enjoys the noise it makes.', color: '#ff6a6a' },
    { base: 'soulcalibur', name: 'Soul Calibur', tier: 'LEGENDARY', tierColor: '#d8f4ff', rarity: 4,
      dmg: 1050, spd: 1.02, reach: 1.20, price: 80000, ability: 'Soul Wave', cd: 11,
      abilityDesc: 'Fires an energy projectile dealing 750 damage.',
      desc: 'A radiant blade that carries a quiet, patient light.', color: '#d8f4ff' },
    { base: 'thunderfury', name: 'Thunderfury', tier: 'LEGENDARY', tierColor: '#9fd8ff', rarity: 4,
      dmg: 980, spd: 0.95, reach: 1.18, price: 70000, ability: 'Chain Lightning', cd: 13,
      abilityDesc: 'Strikes for 600 damage, then chains to up to three more enemies for 350 each.',
      desc: 'A lightning-infused blade with a bad temper and a long memory.', color: '#9fd8ff' },
    { base: 'masamune', name: 'Masamune', tier: 'LEGENDARY', tierColor: '#c8e8d8', rarity: 4,
      dmg: 900, spd: 1.12, reach: 1.45, price: 60000, ability: 'Piercing Moon', cd: 11,
      abilityDesc: 'A long-reaching thrust dealing 1,350 damage.',
      desc: 'An elegant katana with an unreasonable amount of reach.', color: '#c8e8d8' },
    { base: 'soulreaver', name: 'Soul Reaver', tier: 'LEGENDARY', tierColor: '#b8a0ff', rarity: 4,
      dmg: 920, spd: 0.90, reach: 1.25, price: 65000, ability: 'Spectral Drain', cd: 11,
      abilityDesc: 'Deals 800 damage and restores 8% of the damage dealt as health.',
      desc: 'A ghostly weapon that leaves the hand cold and the soul lighter.', color: '#b8a0ff' },

    { base: 'monado', name: 'Monado', tier: 'RARE', tierColor: '#8fd8ff', rarity: 2,
      dmg: 800, spd: 1.00, reach: 1.18, price: 40000, ability: 'Foresight', cd: 20,
      abilityDesc: 'Briefly reveals incoming attacks and grants a 20% damage bonus for 5 seconds.',
      desc: 'A strange blade that shows a little of what comes next.', color: '#8fd8ff' },
    { base: 'alucard', name: 'Alucard Sword', tier: 'RARE', tierColor: '#ff8a9a', rarity: 2,
      dmg: 780, spd: 1.15, reach: 1.08, price: 35000, ability: 'Blood Drain', cd: 10,
      abilityDesc: 'Deals 650 damage and restores 10% of the damage dealt as health.',
      desc: 'A slender sword that prefers a red finish.', color: '#ff8a9a' },
    { base: 'grass', name: 'Grass Sword', tier: 'RARE', tierColor: '#8fe8a0', rarity: 2,
      dmg: 620, spd: 1.20, reach: 1.10, price: 12000, ability: 'Living Bind', cd: 9,
      abilityDesc: 'Deals 450 damage and briefly roots an enemy.',
      desc: 'It is a sword. It is also, a little, still growing.', color: '#8fe8a0' },
    { base: 'sandslicer', name: 'Sandslicer', tier: 'RARE', tierColor: '#e8c890', rarity: 2,
      dmg: 700, spd: 1.05, reach: 1.20, price: 30000, ability: 'Time Fracture', cd: 12,
      abilityDesc: 'Deals 800 damage and briefly slows nearby enemies.',
      desc: 'The edge is old. The sand in the air is older.', color: '#e8c890' },
    { base: 'anduril', name: 'Andúril', tier: 'RARE', tierColor: '#ffb35c', rarity: 2,
      dmg: 820, spd: 1.00, reach: 1.15, price: 45000, ability: 'Flame of the West', cd: 11,
      abilityDesc: 'Releases a fiery arc dealing 950 damage.',
      desc: 'A reforged king\'s blade with a fire that remembers.', color: '#ffb35c' },

    { base: 'prismere', name: 'Prismere Blade', tier: 'UNUSUAL', tierColor: '#d8a0ff', rarity: 3,
      dmg: 550, spd: 0.95, reach: 1.10, price: 8000, ability: 'Crystal Shatter', cd: 8,
      abilityDesc: 'Fires three crystal shards dealing 200 damage each.',
      desc: 'A blade of grown crystal. It hums when it is about to break.', color: '#d8a0ff' },
    { base: 'chronicle', name: 'Chronicle Blade', tier: 'UNUSUAL', tierColor: '#c8b08a', rarity: 3,
      dmg: 580, spd: 0.98, reach: 1.12, price: 10000, ability: 'Echo Strike', cd: 7,
      abilityDesc: 'Repeats the previous attack at 50% damage.',
      desc: 'Every blow leaves a note. The blade reads the last one back.', color: '#c8b08a' },

    { base: 'sting', name: 'Sting', tier: 'UNCOMMON', tierColor: '#8fd8ff', rarity: 1,
      dmg: 420, spd: 1.18, reach: 0.95, price: 3000, ability: 'Goblin Bane', cd: 6,
      abilityDesc: 'Deals 700 damage against goblin-type enemies. It glows near hidden foes.',
      desc: 'A short elven blade. It has strong opinions about goblins.', color: '#8fd8ff' },
    { base: 'fool', name: 'Excalibur the Fool', tier: 'UNCOMMON', tierColor: '#e8c86a', rarity: 1,
      dmg: 350, spd: 1.10, reach: 1.00, price: 5000, ability: 'The Fool\'s Luck', cd: 7,
      abilityDesc: 'Randomly deals 100, 500, or 1,000 bonus damage.',
      desc: 'It is definitely a sword. Probably. The pommel is a bell.', color: '#e8c86a' },

    { base: 'shovel', name: 'The Knight\'s Shovel', tier: 'JOKE', tierColor: '#b08a5a', rarity: 0,
      dmg: 400, spd: 0.70, reach: 1.05, price: 3500, ability: 'Dirt Nap', cd: 8,
      abilityDesc: 'A heavy shovel strike dealing 700 damage with increased stagger.',
      desc: 'Some knights will use anything.', color: '#b07a4a' }
  ];

  const BY = {};
  for (const w of WEAPONS) BY[w.base] = w;

  function slot() {
    try {
      const sv = window.__save;
      return (sv && sv.active) ? (sv.active() | 0) : 0;
    } catch (e) { return 0; }
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      const v = raw ? JSON.parse(raw) : null;
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  function ownedKey() { return OWN_KEY + '-s' + slot(); }
  function stockKey() { return STOCK_KEY + '-s' + slot(); }

  function inventoryBases(run) {
    const out = [];
    for (const it of ((run && run.inventory) || [])) {
      // New Game+ reward copies use the forge's shape and ability but are not
      // forge purchases: counting them as owned would restore a second copy
      // of the same blade on the next cycle.
      if (it && BY[it.base] && !it.ngReward && out.indexOf(it.base) < 0) out.push(it.base);
    }
    return out;
  }

  function ownedBases() {
    const saved = readJson(ownedKey(), []);
    const out = [];
    if (Array.isArray(saved)) for (const b of saved) if (BY[b] && out.indexOf(b) < 0) out.push(b);
    for (const b of inventoryBases(GAME.run)) if (out.indexOf(b) < 0) out.push(b);
    return out;
  }

  function syncOwned() {
    const list = ownedBases();
    writeJson(ownedKey(), list);
    return list;
  }

  function owns(base) { return ownedBases().indexOf(base) >= 0; }

  function inPack(base) {
    const run = GAME.run;
    return !!((run && run.inventory) || []).find(it => it && it.base === base);
  }

  function make(base) {
    const w = BY[base];
    if (!w) return null;
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 8000 + Math.floor(Math.random() * 1000)),
      kind: 'weapon', rarity: w.rarity, base: w.base, name: w.name,
      dmg: w.dmg, spd: w.spd, reach: w.reach,
      special: true, permanent: true,
      ability: w.ability, abilityDesc: w.abilityDesc, tier: w.tier, tierColor: w.tierColor
    };
  }

  // ---------------------------------------------------------------- stock
  function readStock() {
    const s = readJson(stockKey(), null);
    if (s && Array.isArray(s.stock) && Array.isArray(s.last)) {
      const clean = s.stock.filter((b, i, a) => BY[b] && a.indexOf(b) === i);
      return { stock: clean, last: s.last.filter(b => BY[b]) };
    }
    return { stock: [], last: [] };
  }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    const x = a.slice().sort().join('|');
    const y = b.slice().sort().join('|');
    return x === y;
  }

  function rotate() {
    const prev = readStock();
    const count = 4 + Math.floor(Math.random() * 3);
    const all = WEAPONS.map(w => w.base);
    const unowned = all.filter(b => !owns(b));
    const pool = unowned.length >= 4 ? unowned : all;
    let pick = [];
    for (let tries = 0; tries < 40; tries++) {
      const bag = pool.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = bag[i]; bag[i] = bag[j]; bag[j] = t;
      }
      pick = bag.slice(0, Math.min(count, bag.length));
      if (!sameSet(pick, prev.last)) break;
    }
    writeJson(stockKey(), { stock: pick, last: pick });
    return pick.slice();
  }

  function stock() {
    const s = readStock();
    if (!s.stock.length) rotate();
    const now = readStock();
    return now.stock.map(base => {
      const w = BY[base];
      return {
        base: base, name: w.name, tier: w.tier, tierColor: w.tierColor,
        dmg: w.dmg, price: w.price, ability: w.ability, abilityDesc: w.abilityDesc,
        desc: w.desc, spd: w.spd, reach: w.reach, color: w.color,
        owned: owns(base), item: make(base)
      };
    });
  }

  function lastStock() { return readStock().last.slice(); }

  // ---------------------------------------------------------------- buying
  function save() {
    try { if (window.__save && window.__save.saveKeep) window.__save.saveKeep(); } catch (e) { /* no save */ }
  }

  function equip(run, it) {
    if (!run.equipped) run.equipped = { weapon: null, armor: null, relic: null };
    run.equipped.weapon = it;
    try { refreshStats(); } catch (e) { /* no stats yet */ }
  }

  function buy(base) {
    const run = GAME.run;
    const w = BY[base];
    if (!run || !w) return { ok: false, msg: 'NO FORGE HERE' };
    if (inPack(base)) return { ok: false, msg: 'IT IS ALREADY IN YOUR PACK' };
    if (owns(base)) {
      const it = make(base);
      run.inventory.push(it);
      equip(run, it);
      save();
      return { ok: true, free: true, msg: 'TAKE IT. IT WAS ALWAYS YOURS.', item: it };
    }
    if ((run.gold | 0) < w.price) {
      return { ok: false, msg: 'NOT ENOUGH GOLD  \u00b7  ' + fmt(w.price) + ' NEEDED' };
    }
    run.gold -= w.price;
    const it = make(base);
    run.inventory.push(it);
    equip(run, it);
    const list = owns(base) ? ownedBases() : ownedBases().concat([base]);
    writeJson(ownedKey(), list.filter((b, i, a) => BY[b] && a.indexOf(b) === i));
    save();
    return { ok: true, msg: w.name.toUpperCase() + ' IS YOURS FOR GOOD.', item: it };
  }

  function fmt(n) {
    return String(Math.max(0, Math.round(n | 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function restore(run) {
    if (!run || !run.inventory) return 0;
    let added = 0;
    for (const base of ownedBases()) {
      if (!run.inventory.some(it => it && it.base === base)) {
        run.inventory.push(make(base));
        added++;
      }
    }
    if (added) { try { refreshStats(); } catch (e) { /* no stats yet */ } }
    return added;
  }

  // ---------------------------------------------------------------- combat helpers
  function runOf(g, p) {
    try {
      if (window.__party && window.__party.runOf) return window.__party.runOf(g, p);
    } catch (e) { /* older build */ }
    return g.run;
  }

  function weaponOf(g, p) {
    const run = runOf(g, p);
    return run && run.equipped ? run.equipped.weapon : null;
  }

  function specialOf(it) {
    return (it && BY[it.base]) ? BY[it.base] : null;
  }

  function center(o) { return { x: o.x + (o.w || 0) / 2, y: o.y + (o.h || 0) / 2 }; }

  function dist(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function targetAt(g, p, range) {
    const c = center(p);
    let best = null, bd = range;
    for (const e of g.enemies) {
      if (!e || e.dead) continue;
      const d = dist(c, center(e));
      if (d < bd) { bd = d; best = { kind: 'enemy', body: e }; }
    }
    if (g.boss && !g.boss.dead) {
      const d = dist(c, center(g.boss));
      if (d < bd) { bd = d; best = { kind: 'boss', body: g.boss }; }
    }
    return best;
  }

  function hit(g, p, t, amount) {
    if (!t || !t.body || t.body.dead) return 0;
    const before = Math.max(0, t.body.hp);
    if (t.kind === 'boss') damageBoss(g, t.body, amount, p.x + p.w / 2, false, p);
    else damageEnemy(g, t.body, amount, p.x + p.w / 2, false, p);
    return Math.max(0, before - Math.max(0, t.body.hp));
  }

  function heal(g, p, dealt, pct) {
    if (dealt > 0 && pct > 0) healPlayer(g, Math.max(1, Math.round(dealt * pct)), p);
  }

  function frontBox(g, p, w, h) {
    return { x: p.face > 0 ? p.x + p.w - 2 : p.x - w + 2, y: p.y + 2, w: w, h: h || p.h };
  }

  function area(g, p, cx, cy, r, amount, frost) {
    let total = 0;
    for (const e of g.enemies.slice()) {
      if (!e || e.dead) continue;
      if (dist({ x: cx, y: cy }, center(e)) <= r) total += hit(g, p, { kind: 'enemy', body: e }, amount);
    }
    if (g.boss && !g.boss.dead && dist({ x: cx, y: cy }, center(g.boss)) <= r) {
      total += hit(g, p, { kind: 'boss', body: g.boss }, amount);
    }
    return total;
  }

  function boxHit(g, p, box, amount) {
    let total = 0;
    for (const e of g.enemies.slice()) {
      if (!e || e.dead || !overlap(box, e)) continue;
      total += hit(g, p, { kind: 'enemy', body: e }, amount);
    }
    if (g.boss && !g.boss.dead && overlap(box, g.boss)) total += hit(g, p, { kind: 'boss', body: g.boss }, amount);
    return total;
  }

  function slowEnemy(e, seconds, mult) {
    if (!e || e.dead) return;
    if (!e.slowBase) e.slowBase = e.speed;
    if (!e.slowT || seconds > e.slowT) e.slowT = seconds;
    e.slowMul = mult || 0.5;
    e.speed = e.slowBase * e.slowMul;
  }

  function stagger(g, p, t, seconds) {
    if (!t || !t.body) return;
    if (t.kind === 'boss') {
      // a boss can be rocked, never locked: a short action delay only
      t.body.cool = Math.max(t.body.cool || 0, Math.max(0.25, Math.min(0.8, seconds || 0.6)));
      t.body.staggerT = Math.max(t.body.staggerT || 0, 0.35);
    } else {
      t.body.staggerT = Math.max(t.body.staggerT || 0, seconds || 0.8);
      t.body.vx = p.face * 130;
    }
  }

  function fx(g, x, y, n, color, speed) {
    try { spark(g, x, y, n || 14, color || '#ffffff', speed || 130, 0.45); } catch (e) { /* no art */ }
  }

  function label(g, p, text, color) {
    try { floatText(g, p.x + p.w / 2, p.y - 14, text, color || '#ffd76a', 8); } catch (e) { /* no art */ }
  }

  function goblin(e) {
    return !!(e && (e.goblin || /goblin/i.test(String(e.type || ''))));
  }

  // ---------------------------------------------------------------- the abilities
  function useWeaponAbility(g, p) {
    const w = (p.ablyBase && BY[p.ablyBase]) ? BY[p.ablyBase] : specialOf(weaponOf(g, p));
    if (!w || !p || p.dead) return false;
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const face = p.face || 1;
    let total = 0;
    let target = null;

    if (w.base === 'frostmourne') {
      target = targetAt(g, p, 150);
      total = hit(g, p, target, 450);
      heal(g, p, total, 0.05);
      fx(g, cx, cy, 22, w.color, 170);
      label(g, p, 'SOUL HARVEST', w.color);
    } else if (w.base === 'yamato') {
      proj(g, { x: cx + face * 8, y: cy, vx: face * 920, vy: 0, r: 7, dmg: 700, color: w.color, team: 'player', life: 0.5, kind: 'yamato', pierce: true, src: p });
      fx(g, cx, cy, 16, w.color, 180);
      label(g, p, 'DIMENSIONAL CUT', w.color);
    } else if (w.base === 'excalibur') {
      proj(g, { x: cx + face * 8, y: cy, vx: face * 520, vy: 0, r: 12, dmg: 1400, color: w.color, team: 'player', life: 0.8, kind: 'holy', pierce: true, src: p });
      g.shake = Math.max(g.shake, 5);
      fx(g, cx, cy, 24, '#fff4c8', 210);
      label(g, p, 'HOLY JUDGMENT', w.color);
    } else if (w.base === 'dragonslayer') {
      const box = frontBox(g, p, 86, 58);
      total = boxHit(g, p, box, 1600);
      target = targetAt(g, p, 120);
      if (target) stagger(g, p, target, 1.0);
      g.shake = Math.max(g.shake, 9);
      fx(g, box.x + box.w / 2, cy, 26, w.color, 200);
      label(g, p, 'HEAVY IMPACT', w.color);
    } else if (w.base === 'chaoseater') {
      total = area(g, p, cx, cy, 130, 850);
      g.shake = Math.max(g.shake, 7);
      fx(g, cx, cy, 28, w.color, 220);
      label(g, p, 'CHAOS BURST', w.color);
    } else if (w.base === 'soulcalibur') {
      proj(g, { x: cx + face * 8, y: cy, vx: face * 640, vy: 0, r: 8, dmg: 750, color: w.color, team: 'player', life: 1.0, kind: 'soul', src: p });
      fx(g, cx, cy, 18, w.color, 170);
      label(g, p, 'SOUL WAVE', w.color);
    } else if (w.base === 'thunderfury') {
      target = targetAt(g, p, 250);
      if (target) {
        total += hit(g, p, target, 600);
        const seen = [target.body];
        let from = center(target.body);
        for (let i = 0; i < 3; i++) {
          let next = null, nd = 260;
          for (const e of g.enemies) {
            if (!e || e.dead || seen.indexOf(e) >= 0) continue;
            const d = dist(from, center(e));
            if (d < nd) { nd = d; next = e; }
          }
          if (!next) break;
          seen.push(next);
          total += hit(g, p, { kind: 'enemy', body: next }, 350);
          fx(g, center(next).x, center(next).y, 12, w.color, 150);
          from = center(next);
        }
      }
      g.shake = Math.max(g.shake, 5);
      fx(g, cx, cy, 20, w.color, 200);
      label(g, p, 'CHAIN LIGHTNING', w.color);
    } else if (w.base === 'masamune') {
      const box = frontBox(g, p, 200, 44);
      total = boxHit(g, p, box, 1350);
      fx(g, box.x + box.w - 8 * (p.face < 0 ? 1 : 1), cy, 18, w.color, 180);
      label(g, p, 'PIERCING MOON', w.color);
    } else if (w.base === 'soulreaver') {
      target = targetAt(g, p, 165);
      total = hit(g, p, target, 800);
      heal(g, p, total, 0.08);
      fx(g, cx, cy, 22, w.color, 160);
      label(g, p, 'SPECTRAL DRAIN', w.color);
    } else if (w.base === 'monado') {
      p.foresight = 5;
      p.foresightT = 5;
      fx(g, cx, cy, 30, w.color, 220);
      label(g, p, 'FORESIGHT', w.color);
    } else if (w.base === 'alucard') {
      target = targetAt(g, p, 145);
      total = hit(g, p, target, 650);
      heal(g, p, total, 0.10);
      fx(g, cx, cy, 20, w.color, 150);
      label(g, p, 'BLOOD DRAIN', w.color);
    } else if (w.base === 'grass') {
      target = targetAt(g, p, 180);
      total = hit(g, p, target, 450);
      if (target) {
        if (target.kind === 'boss') stagger(g, p, target, 0.4);
        else { target.body.rootT = Math.max(target.body.rootT || 0, 1.4); target.body.staggerT = 1.4; }
      }
      fx(g, cx, cy, 20, w.color, 120);
      label(g, p, 'LIVING BIND', w.color);
    } else if (w.base === 'sandslicer') {
      total = area(g, p, cx, cy, 180, 800);
      for (const e of g.enemies) if (!e.dead && dist({ x: cx, y: cy }, center(e)) <= 180) slowEnemy(e, 2.5, 0.5);
      if (g.boss && !g.boss.dead && dist({ x: cx, y: cy }, center(g.boss)) <= 180) g.boss.cool = Math.max(g.boss.cool || 0, 0.45);
      fx(g, cx, cy, 26, w.color, 200);
      label(g, p, 'TIME FRACTURE', w.color);
    } else if (w.base === 'anduril') {
      proj(g, { x: cx + face * 8, y: cy, vx: face * 560, vy: 0, r: 9, dmg: 950, color: w.color, team: 'player', life: 0.85, kind: 'flame', pierce: true, src: p });
      fx(g, cx, cy, 22, '#ff8a2b', 190);
      label(g, p, 'FLAME OF THE WEST', w.color);
    } else if (w.base === 'prismere') {
      for (let i = -1; i <= 1; i++) {
        proj(g, { x: cx + face * 6, y: cy, vx: face * 430, vy: i * 70, r: 4, dmg: 200, color: w.color, team: 'player', life: 0.9, kind: 'crystal', src: p });
      }
      fx(g, cx, cy, 18, w.color, 160);
      label(g, p, 'CRYSTAL SHATTER', w.color);
    } else if (w.base === 'chronicle') {
      target = targetAt(g, p, 150);
      const prev = p.lastAttack && p.lastAttack.dmg ? p.lastAttack.dmg : Math.round((weaponOf(g, p) || w).dmg * 0.5);
      total = hit(g, p, target, Math.max(1, Math.round(prev * 0.5)));
      fx(g, cx, cy, 16, w.color, 130);
      label(g, p, 'ECHO STRIKE', w.color);
    } else if (w.base === 'sting') {
      target = targetAt(g, p, 140);
      total = hit(g, p, target, target && goblin(target.body) ? 700 : 210);
      if (target && goblin(target.body)) label(g, p, 'GOBLIN BANE', w.color);
      else label(g, p, 'ONLY GOBLINS FEAR IT', '#9aa3b2');
      fx(g, cx, cy, 16, w.color, 160);
    } else if (w.base === 'fool') {
      target = targetAt(g, p, 145);
      const roll = [100, 500, 1000][Math.floor(Math.random() * 3)];
      total = hit(g, p, target, roll);
      const quips = { 100: 'A FLOWER? 100', 500: 'THE FOOL TRIUMPHS: 500', 1000: 'THE UNIVERSE BLINKS: 1000' };
      label(g, p, quips[roll], w.color);
      fx(g, cx, cy, 18, w.color, 170);
    } else if (w.base === 'shovel') {
      const box = frontBox(g, p, 92, 62);
      total = boxHit(g, p, box, 700);
      target = targetAt(g, p, 120);
      if (target) stagger(g, p, target, 1.0);
      for (let i = 0; i < 18; i++) {
        g.particles.push({
          x: box.x + box.w / 2, y: cy + 10, vx: rand(-90, 90), vy: rand(-150, -40),
          life: 0.65, max: 0.65, color: i % 3 ? '#8a6a44' : '#c8a06a', size: 2, grav: 420
        });
      }
      g.shake = Math.max(g.shake, 7);
      label(g, p, 'DIRT NAP', w.color);
    }

    if (total > 0) g.shake = Math.max(g.shake, 3);
    return true;
  }

  // Called from updatePlayer. The cooldown is spent at the start, so a quick
  // double press can never fire two abilities from one key press.
  function startWeaponAbility(g, p) {
    if (!p || p.dead || p.state !== 'idle' && p.state !== 'move') return false;
    const w = specialOf(weaponOf(g, p));
    if (!w) return false;
    if (!p.abilityCd) p.abilityCd = {};
    const left = p.abilityCd[w.base] || 0;
    if (left > 0) {
      label(g, p, 'ABILITY ' + left.toFixed(1) + 's', '#8b93a6');
      try { sfx('miss'); } catch (e) { /* no audio */ }
      return false;
    }
    p.abilityCd[w.base] = w.cd;
    p.state = 'ability';
    p.t = 0;
    p.dur = 0.48;
    p.ablyDone = false;
    p.ablyBase = w.base;
    p.ablyAt = 0.18;
    p.vx = 0;
    p.vy = Math.min(p.vy, 0);
    p.face = p.face || 1;
    try { sfx('cast'); } catch (e) { /* no audio */ }
    return true;
  }

  // ---------------------------------------------------------------- presentation
  const basePlayerDamage = playerDamage;
  playerDamage = function (g, heavy, p) {
    const d = basePlayerDamage(g, heavy, p);
    if (p && p.foresight > 0) d.dmg = Math.max(1, Math.round(d.dmg * 1.2));
    return d;
  };

  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (!p || p.dead) return;
    const w = weaponOf(g, p);
    if (w && w.base === 'sting') {
      let near = false;
      for (const e of g.enemies) if (!e.dead && Math.abs(e.x - p.x) < 280) near = true;
      if (near) {
        try { hvGlow(p.x + p.w / 2, p.y + p.h / 2, 28, '#8fd8ff', 0.28); } catch (e) { /* no art */ }
      }
    }
    if (p.foresight > 0) {
      const a = 0.22 + Math.sin(g.time * 10) * 0.06;
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#8fd8ff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (const pr of g.projectiles) {
        if (pr.team !== 'enemy' || pr.dead) continue;
        if (Math.abs(pr.x - p.x) > 260 || Math.abs(pr.y - p.y) > 180) continue;
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = '#ff8a8a';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  };

  const baseDrawHUD = drawHUD;
  drawHUD = function (g) {
    baseDrawHUD(g);
    const p = g.player;
    const w = p ? specialOf(weaponOf(g, p)) : null;
    if (!p || !w) return;
    const x = 258, y = 40, ww = 124, hh = 18;
    const cd = (p.abilityCd && p.abilityCd[w.base]) || 0;
    rect(x, y, ww, hh, 'rgba(8,10,14,0.75)');
    rect(x, y, ww, 1, w.tierColor);
    text(w.ability.toUpperCase(), x + 6, y + 3, 6, w.tierColor);
    const keyLabel = (window.__keys && window.__keys.binds && window.__keys.name)
      ? window.__keys.name(window.__keys.binds.ability) : 'B';
    text(cd > 0 ? cd.toFixed(1) + 's' : (typeof TOUCH_UI !== 'undefined' && TOUCH_UI ? 'ABILITY' : keyLabel + ' \u00b7 ABILITY'),
      x + ww - 6, y + 4, 6, cd > 0 ? '#8b93a6' : '#e8edf7', 'right');
  };

  // ---------------------------------------------------------------- public API
  window.__smith = {
    list: () => WEAPONS.map(w => w.name),
    bases: () => WEAPONS.map(w => w.base),
    data: base => BY[base] || null,
    make: make,
    stock: stock,
    rotate: rotate,
    last: lastStock,
    owns: owns,
    owned: () => syncOwned(),
    inPack: inPack,
    buy: buy,
    restore: restore,
    price: base => BY[base] ? BY[base].price : 0,
    ability: base => BY[base] ? BY[base].ability : '',
    frontBox: (g, p, w, h) => frontBox(g, p, w, h),
    ready: (p, base) => !(p && p.abilityCd && p.abilityCd[base] > 0),
    cooldown: (p, base) => (p && p.abilityCd && p.abilityCd[base]) || 0
  };

  // World-facing globals referenced from js/entities.js.
  window.startWeaponAbility = startWeaponAbility;
  window.useWeaponAbility = useWeaponAbility;

  // The developer item catalogue gets the same factory the smith uses.
  if (window.__itemDefs && window.__itemDefs.register) {
    for (const w of WEAPONS) {
      window.__itemDefs.register({
        id: w.base, kind: 'weapon', name: w.name, source: 'THE HOLLOW KEEP FORGE',
        desc: w.ability + ': ' + w.abilityDesc,
        make: () => make(w.base)
      });
    }
  }

  // A permanent purchase comes back on a fresh run, just like Godsbane.
  const baseStart = startNewGame;
  startNewGame = function () {
    const out = baseStart.apply(this, arguments);
    try { restore(GAME.run); } catch (e) { /* no run yet */ }
    return out;
  };

  // Keep the completion list in step with old saves that already carry a blade.
  try { syncOwned(); } catch (e) { /* no save system */ }
})();
