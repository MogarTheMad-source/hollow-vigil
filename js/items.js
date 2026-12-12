'use strict';

// The five tiers keep their names, colours and drop weights. The multiplier is
// the one balancing rule for every weapon and every armour piece: it lifts the
// whole budget of an item, so a higher tier is stronger inside every weapon and
// armour type, and the average of a tier is always above the tier below it.
const RARITY = [
  { name: 'Worn', color: '#9aa3b2', mult: 1.00, weight: 46, hp: 0 },
  { name: 'Fine', color: '#7fd2a0', mult: 1.20, weight: 27, hp: 4 },
  { name: 'Rare', color: '#6fa8ff', mult: 1.44, weight: 16, hp: 8 },
  { name: 'Cursed', color: '#c07cff', mult: 1.70, weight: 8, hp: 12 },
  { name: 'Relic', color: '#ffc94d', mult: 2.00, weight: 3, hp: 18 },
  // Mythic sits above Relic and is never rolled: a named weapon carries it.
  // The weight of zero keeps every drop pool exactly as it was.
  { name: 'Mythic', color: '#ff8a2b', mult: 3.20, weight: 0, hp: 24 }
];

const MYTHIC_TIER = RARITY.length - 1;

// Every weapon type carries the same damage budget: about ten damage a second
// before the rarity multiplier, and about one point of reach costs a little
// damage. Identity lives in speed and reach, never in a hidden damage bonus.
// melee only: a gun is never a random drop (the rift and the hunter bring those)
const WEAPON_BASE = [
  { id: 'longsword', name: 'Longsword', dmg: 10, spd: 1.00, reach: 1.00 },   // 10.0
  { id: 'cleaver', name: 'Cleaver', dmg: 12, spd: 0.85, reach: 0.94 },       // 10.0
  { id: 'rapier', name: 'Rapier', dmg: 8, spd: 1.20, reach: 1.12 },          // 10.0, the quick point
  { id: 'hammer', name: 'Warhammer', dmg: 18, spd: 0.55, reach: 1.06 },      // 10.1, slow and heavy
  { id: 'scythe', name: 'Scythe', dmg: 10, spd: 0.90, reach: 1.30 },         // 10.0, the long sweep
  { id: 'spear', name: 'Spear', dmg: 8, spd: 1.08, reach: 1.42 },            // 9.9, the reach is the reward
  { id: 'axe', name: 'Axe', dmg: 11, spd: 0.90, reach: 1.02 },               // 10.0
  { id: 'greataxe', name: 'Greataxe', dmg: 18, spd: 0.53, reach: 1.12 },     // 9.9, the hardest single blow
  { id: 'mace', name: 'Mace', dmg: 14, spd: 0.72, reach: 0.98 },             // 10.0
  { id: 'flail', name: 'Flail', dmg: 14, spd: 0.67, reach: 1.18 },           // 10.0
  { id: 'katana', name: 'Katana', dmg: 10, spd: 0.98, reach: 1.08 },         // 10.1, the duelist's edge
  { id: 'daggers', name: 'Twin Daggers', dmg: 6, spd: 1.70, reach: 0.88 },   // 9.8, the fastest hands
  { id: 'halberd', name: 'Halberd', dmg: 14, spd: 0.63, reach: 1.36 },       // 9.9, reach over force
  { id: 'greatsword', name: 'Greatsword', dmg: 16, spd: 0.59, reach: 1.18 }  // 10.0
];

// Armour keeps its types: light cloth, mail, heavy plate and scholar robes.
// A heavy piece stays the most protective; a light piece trades armour for
// speed, and every tier adds armour and a little health on top.
const ARMOR_BASE = [
  { id: 'cloak', name: 'Cloak', armor: 3, mana: 0, spd: 1.00, type: 'LIGHT' },
  { id: 'mail', name: 'Mail', armor: 6, mana: 0, spd: 1.00, type: 'MEDIUM' },
  { id: 'plate', name: 'Plate', armor: 10, mana: 0, spd: 0.93, type: 'HEAVY' },
  { id: 'robes', name: 'Robes', armor: 4, mana: 14, spd: 1.00, type: 'ROBES' }
];

const RELIC_BASE = [
  { id: 'heartstone', name: 'Heartstone', desc: '+100 maximum HP', effect: 'maxHp', v: 100 },
  { id: 'bloodstone', name: 'Bloodstone', desc: '+15% lifesteal', effect: 'lifesteal', v: 0.15 },
  { id: 'emberheart', name: 'Emberheart', desc: '+4 mana/s', effect: 'mana', v: 4 },
  { id: 'ironskin', name: 'Ironskin Sigil', desc: '+6 armor', effect: 'armor', v: 6 },
  { id: 'swiftband', name: 'Swiftband', desc: '+14 stamina/s', effect: 'stamina', v: 14 },
  { id: 'thornlet', name: 'Thornlet', desc: 'reflect 8 damage', effect: 'thorns', v: 8 },
  { id: 'holloweye', name: 'Hollow Eye', desc: '20% critical hits', effect: 'crit', v: 0.2 },
  { id: 'seed', name: 'Verdant Seed', desc: '+6 hp per kill', effect: 'heal', v: 6 }
];

let ITEM_UID = 1;

function rollRarity(luck) {
  luck = luck || 0;
  const weights = RARITY.map((r, i) => r.weight * (i >= 2 ? 1 + luck * 1.8 : 1));
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  let roll = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return 0;
}

function makeItem(kind, tier, luck) {
  const r = rollRarity(luck);
  if (kind === 'armor') {
    const b = pick(ARMOR_BASE);
    return makeArmorOf(b.id, r, tier);
  }
  if (kind === 'relic') {
    const b = pick(RELIC_BASE);
    return makeRelicOf(b.id, r);
  }
  const b = pick(WEAPON_BASE);
  return makeWeaponOf(b.id, r, tier);
}

// ---------------------------------------------------------------- the framework
// One place to read the power of an item and one place to build a new one. Any
// future weapon or armour piece that goes through these calls lands on the same
// curve as the rest.
const WEAPON_BY_ID = {};
for (const b of WEAPON_BASE) WEAPON_BY_ID[b.id] = b;
const ARMOR_BY_ID = {};
for (const b of ARMOR_BASE) ARMOR_BY_ID[b.id] = b;

function rarityInfo(r) {
  return RARITY[clamp(r | 0, 0, RARITY.length - 1)] || RARITY[0];
}

function weaponDps(it) {
  if (!it) return 0;
  const reach = it.reach || 1;
  return (it.dmg || 0) * (it.spd || 1) * (1 + (reach - 1) * 0.35);
}

function armorScore(it) {
  if (!it) return 0;
  return ((it.armor || 0) + (it.hp || 0) * 0.4 + (it.mana || 0) * 0.3) *
    (it.dmgMul || 1) * (it.armorMul || 1);
}

function makeWeaponOf(baseId, rarity, tier) {
  const b = WEAPON_BY_ID[baseId];
  if (!b) return null;
  const r = clamp(rarity | 0, 0, RARITY.length - 1);
  const t = 1 + (tier || 0) * 0.19;
  return {
    uid: ITEM_UID++, kind: 'weapon', rarity: r, base: b.id,
    name: RARITY[r].name + ' ' + b.name,
    dmg: Math.max(2, Math.round(b.dmg * t * RARITY[r].mult)),
    spd: b.spd, reach: b.reach
  };
}

function makeArmorOf(baseId, rarity, tier) {
  const b = ARMOR_BY_ID[baseId];
  if (!b) return null;
  const r = clamp(rarity | 0, 0, RARITY.length - 1);
  const t = 1 + (tier || 0) * 0.19;
  return {
    uid: ITEM_UID++, kind: 'armor', rarity: r, base: b.id,
    name: RARITY[r].name + ' ' + b.name,
    armor: Math.max(1, Math.round(b.armor * t * RARITY[r].mult)),
    mana: Math.round((b.mana || 0) * (1 + (tier || 0) * 0.12)),
    hp: RARITY[r].hp,
    spd: b.spd, type: b.type
  };
}

function makeRelicOf(baseId, rarity) {
  let b = null;
  for (const r of RELIC_BASE) if (r.id === baseId) b = r;
  if (!b) return null;
  const r = clamp(rarity | 0, 0, RARITY.length - 1);
  return {
    uid: ITEM_UID++, kind: 'relic', rarity: r, base: b.id,
    name: RARITY[r].name + ' ' + b.name,
    effect: b.effect, v: b.v * (1 + r * 0.14), desc: b.desc
  };
}

function makeStarterWeapon() {
  return { uid: ITEM_UID++, kind: 'weapon', rarity: 0, base: 'chipped', name: 'Chipped Blade', dmg: 6, spd: 1, reach: 1, starter: true };
}
function makeStarterArmor() {
  return { uid: ITEM_UID++, kind: 'armor', rarity: 0, base: 'rags', name: 'Tattered Rags', armor: 1, mana: 0, hp: 0, spd: 1, type: 'LIGHT', starter: true };
}

// Items that belong to the knight for good. The profile puts these back on a
// new run, so they must never go into a death drop: the corpse copy and the
// restored copy would become two items. A plain event reward is NOT permanent
// (the MA5, the shotgun, the laser blade and the rest still drop normally).
const PERMANENT_ITEM_BASES = ['t45', 'keepsake', 'diplomaticfish', 'dragonball', 'godsbane', 'divinefavor', 'uzi', 'whitepowder'];
function itemPermanent(it) {
  if (!it) return false;
  if (it.kind === 'key') return true;             // key items belong to the knight
  if (it.permanent === true || it.bound === true) return true;
  if (it.giant) return true;                     // the Ancient Stone set
  return PERMANENT_ITEM_BASES.indexOf(it.base) >= 0;
}
window.itemPermanent = itemPermanent;

// ---------------------------------------------------------------- key items
// A key item is a story find, not gear. Its rules live with its registration:
// stack size, whether it can be used, what it does, and whether it is spent.
// A new event only registers a definition; the pack and the save read it.
const KEY_ITEM_USES = {};

function keyItemDef(id) {
  const def = (typeof namedItemDef === 'function') ? namedItemDef(id) : null;
  return (def && def.kind === 'key') ? def : null;
}

function keyItemRule(it) {
  if (!it) return null;
  const def = keyItemDef(it.base);
  if (it.kind !== 'key' && !def) return null;
  const max = Math.max(1, parseInt((def && def.maxStack) || it.maxStack, 10) || 1);
  const use = (def && def.use) || it.use || '';
  return {
    maxStack: max,
    usable: !!((def && def.usable) || it.usable),
    consumed: !!((def && def.consumed) || it.consumed),
    use: use,
    useWhere: (def && def.useWhere) || it.useWhere || 'none',
    shortName: (def && def.shortName) || it.shortName || '',
    desc: (def && def.desc) || it.desc || ''
  };
}

function normalizeKeyItem(it) {
  const rule = keyItemRule(it);
  if (!rule) return false;
  const changed = it.kind !== 'key';
  it.kind = 'key';
  it.maxStack = rule.maxStack;
  it.usable = rule.usable;
  it.consumed = rule.consumed;
  if (rule.use) it.use = rule.use; else delete it.use;
  if (rule.useWhere && rule.useWhere !== 'none') it.useWhere = rule.useWhere; else delete it.useWhere;
  if (rule.shortName) it.shortName = rule.shortName; else delete it.shortName;
  if (!(it.n >= 1)) it.n = 1;
  return changed;
}

// Safe to run on every load and every pack change: it never deletes an item.
function normalizeKeyItems(run) {
  if (!run) return 0;
  if (!Array.isArray(run.inventory)) run.inventory = [];
  let changed = 0;
  for (const it of run.inventory) if (normalizeKeyItem(it)) changed++;
  const eq = run.equipped;
  if (eq) {
    for (const slot of ['weapon', 'armor', 'relic']) {
      if (eq[slot] && eq[slot].kind === 'key') eq[slot] = null;
    }
    if (Array.isArray(eq.relics)) {
      eq.relics = eq.relics.filter(it => !it || it.kind !== 'key');
      if (!eq.relic || eq.relic.kind === 'key') eq.relic = eq.relics[0] || null;
    }
  }
  return changed;
}

function registerKeyItemUse(id, handler) {
  if (!id || !handler) return false;
  if (typeof handler === 'function') KEY_ITEM_USES[id] = { use: handler, can: null };
  else if (typeof handler.use === 'function') KEY_ITEM_USES[id] = { use: handler.use, can: handler.can || null };
  else return false;
  return true;
}

function keyItemCanUse(g, it, run) {
  const rule = keyItemRule(it);
  if (!rule || !rule.usable) return false;
  const h = KEY_ITEM_USES[it.base] || KEY_ITEM_USES[rule.use];
  if (!h) return false;
  try { return h.can ? !!h.can(g, it, run) : true; } catch (e) { return false; }
}

function consumeKeyItem(run, it, n) {
  if (!run || !it || !Array.isArray(run.inventory)) return false;
  const take = Math.max(1, parseInt(n, 10) || 1);
  const have = (typeof itemCount === 'function') ? itemCount(it) : (it.n || 1);
  if (have < take) return false;
  if (have === take) {
    const at = run.inventory.indexOf(it);
    if (at >= 0) run.inventory.splice(at, 1);
    if (run.equipped) {
      for (const slot of ['weapon', 'armor', 'relic']) if (run.equipped[slot] === it) run.equipped[slot] = null;
      if (Array.isArray(run.equipped.relics)) run.equipped.relics = run.equipped.relics.filter(x => x !== it);
    }
  } else {
    it.n = have - take;
  }
  return true;
}

// The handler decides whether the item is spent. Selection alone never spends it.
function useKeyItem(g, it, run, who) {
  const rule = keyItemRule(it);
  if (!rule || !rule.usable) return { ok: false, reason: 'NO USE FOR THIS ITEM' };
  const h = KEY_ITEM_USES[it.base] || KEY_ITEM_USES[rule.use];
  if (!h) return { ok: false, reason: 'NO USE FOR THIS ITEM' };
  if (h.can) {
    let can = false;
    try { can = !!h.can(g, it, run); } catch (e) { can = false; }
    if (!can) return { ok: false, reason: rule.useWhere === 'boss' ? 'NO BOSS TO PARLEY' : 'NOT USABLE HERE' };
  }
  let out = false;
  try { out = h.use(g, it, run, who); } catch (e) { out = false; }
  if (out === false) return { ok: false, reason: 'THE ITEM DID NOT WORK' };
  return { ok: true, result: out };
}

function keyItemStatus(g, it, run) {
  const rule = keyItemRule(it);
  if (!rule) return 'NOT A KEY ITEM';
  if (!rule.usable) return 'NO CURRENT USE';
  if (keyItemCanUse(g, it, run)) return rule.useWhere === 'boss' ? 'USABLE IN THIS BOSS FIGHT' : 'USABLE NOW';
  return rule.useWhere === 'boss' ? 'USABLE IN A BOSS FIGHT' : 'NOT USABLE HERE';
}

window.keyItemDef = keyItemDef;
window.keyItemRule = keyItemRule;
window.normalizeKeyItems = normalizeKeyItems;
window.registerKeyItemUse = registerKeyItemUse;
window.keyItemCanUse = keyItemCanUse;
window.consumeKeyItem = consumeKeyItem;
window.useKeyItem = useKeyItem;
window.keyItemStatus = keyItemStatus;
window.__keyItems = {
  rule: keyItemRule,
  normalize: normalizeKeyItems,
  canUse: keyItemCanUse,
  use: useKeyItem,
  status: keyItemStatus,
  consume: consumeKeyItem
};

// The starter kit is free and comes back on every death, so it must never sit
// in a corpse. The base check also covers starter items from older saves,
// which were saved before the marker existed.
function isStarterItem(it) {
  if (!it) return false;
  if (it.starter === true) return true;
  return it.rarity === 0 &&
    ((it.kind === 'weapon' && it.base === 'chipped') ||
     (it.kind === 'armor' && it.base === 'rags'));
}

function starterKit() {
  const w = makeStarterWeapon();
  const a = makeStarterArmor();
  return { inventory: [w, a], equipped: { weapon: w, armor: a, relic: null, relics: [] } };
}

// ---------------------------------------------------------------- relic slots
// A character unlocks one more relic slot per New Game+ cycle: 1 at NG+0,
// 2 at NG+1, 3 at NG+2 and 4 from NG+3 onward. The count follows the run, not
// the world, so a guest never gains or loses slots by joining a room.
const MAX_RELIC_SLOTS = 4;

function relicSlotCount(level) {
  return clamp(1 + (Math.max(0, parseInt(level, 10) || 0)), 1, MAX_RELIC_SLOTS);
}

function runCycle(run) {
  if (run && Number.isFinite(Number(run.ng))) return Math.max(0, parseInt(run.ng, 10) || 0);
  return (typeof ngLevelNow === 'function') ? ngLevelNow() : 0;
}

function relicSlotsFor(run) {
  return relicSlotCount(runCycle(run));
}

function relicList(run) {
  const eq = run && run.equipped;
  const out = [];
  if (!eq) return out;
  const add = it => {
    if (!it || out.indexOf(it) >= 0) return;
    if (typeof it.uid === 'number' && out.some(x => x && x.uid === it.uid)) return;
    out.push(it);
  };
  // A one-item array with no primary is an item that was just taken off by
  // older code. Keep the array form for true multi-slot packs.
  if (Array.isArray(eq.relics) && (eq.relics.length > 1 || eq.relic)) {
    for (const it of eq.relics) add(it);
  }
  add(eq.relic);
  return out;
}

function normalizeRelics(run) {
  if (!run) return [];
  if (!run.equipped) run.equipped = { weapon: null, armor: null, relic: null, relics: [] };
  const list = relicList(run);
  run.equipped.relics = list;
  run.equipped.relic = list[0] || null;
  return list;
}

function setEquippedRelics(run, list) {
  if (!run) return [];
  const clean = [];
  for (const it of (list || [])) {
    if (!it || clean.indexOf(it) >= 0) continue;
    if (typeof it.uid === 'number' && clean.some(x => x && x.uid === it.uid)) continue;
    clean.push(it);
  }
  run.equipped.relics = clean;
  run.equipped.relic = clean[0] || null;
  return clean;
}

function wearingRelic(run, base) {
  return relicList(run).some(it => it && it.base === base);
}

const MAX_HP_CAP = 300;

// Only a relic that says it raises maximum HP may do so. The bonus is read
// from the equipped relic every time the stats are built, so it is never
// written into the permanent character stats.
function relicHpBonus(run) {
  let bonus = 0;
  for (const r of relicList(run)) {
    if (!r) continue;
    let add = 0;
    if (typeof r.maxHp === 'number') add = r.maxHp;
    else if (r.effect === 'maxHp' || r.effect === 'hp') add = r.v;
    if (isFinite(add) && add > 0) bonus += add;
  }
  return Math.round(bonus);
}

// Ordinary health stops at the cap. Relic health sits above it.
function maxHpFor(run, stats) {
  const st = stats || computeStats(run);
  const boon = (run && run.boons && run.boons.hp) || 0;
  const normal = Math.max(30, 100 + boon + (st.maxHp || 0));
  const relic = (st.relicHp === undefined) ? relicHpBonus(run) : st.relicHp;
  return Math.min(MAX_HP_CAP, normal) + Math.max(0, relic || 0);
}

function computeStats(run) {
  const s = {
    dmg: 3, armor: 0, mana: 0, maxHp: 0, moveSpd: 1, atkSpd: 1, reach: 1,
    lifesteal: 0, manaRegen: 0, stamRegen: 0, thorns: 0, crit: 0, healOnKill: 0,
    airJumps: 0, relicHp: relicHpBonus(run)
  };
  const w = run.equipped.weapon, a = run.equipped.armor;
  if (w) {
    s.dmg += w.dmg;
    s.atkSpd *= w.spd || 1;
    s.reach *= w.reach || 1;
    if (w.rarity === 3) s.maxHp -= 8;   // a cursed blade costs a little blood
  }
  if (a) {
    s.armor += a.armor;
    s.mana += a.mana || 0;
    s.moveSpd *= a.spd || 1;
    s.maxHp += a.hp || 0;               // every tier of armour adds a little health
    // a set can lift the whole knight, not just its own plate
    if (a.dmgMul) s.dmg = Math.round(s.dmg * a.dmgMul);
    if (a.armorMul) s.armor = Math.round(s.armor * a.armorMul);
  }
  for (const r of relicList(run)) {
    if (!r) continue;
    const map = { lifesteal: 'lifesteal', mana: 'manaRegen', armor: 'armor', stamina: 'stamRegen', thorns: 'thorns', crit: 'crit', heal: 'healOnKill' };
    const k = map[r.effect];
    if (k) s[k] += r.v;
    // the Lunar Cheese Wheel is the only thing in the game that adds jumps.
    // It is read from the equipped relic every time the stats are rebuilt, so
    // taking it off removes the jumps on the next frame.
    if (r.effect === 'jump3') s.airJumps = Math.max(s.airJumps, r.v || 2);
  }
  return s;
}

function itemColor(it) {
  return it ? (RARITY[it.rarity] || RARITY[0]).color : '#6b7280';
}

function itemSlotName(kind) {
  return kind === 'weapon' ? 'WEAPON' : kind === 'armor' ? 'ARMOR' : kind === 'key' ? 'KEY ITEM' : 'RELIC';
}

function itemDesc(it) {
  if (!it) return 'empty';
  if (it.kind === 'weapon') {
    return 'DMG ' + it.dmg + '   SPD ' + it.spd.toFixed(2) + '   RCH ' + it.reach.toFixed(2);
  }
  if (it.kind === 'armor') {
    return 'ARM ' + it.armor + (it.hp ? '   HP +' + it.hp : '') + '   MANA +' + it.mana +
      (it.spd < 0.99 ? '   HEAVY' : '') + (it.type ? '   ' + it.type : '') +
      (it.dmgMul ? '   DMG +' + Math.round((it.dmgMul - 1) * 100) + '%' : '') +
      (it.armorMul ? '   ARM +' + Math.round((it.armorMul - 1) * 100) + '%' : '');
  }
  if (it.kind === 'key') return it.desc || 'A key item.';
  return it.special ? 'SPECIAL  ·  ' + it.desc : it.desc;
}

// ---------------------------------------------------------------- item registry
// One registry for the named finds. Each event module registers the factory it
// already uses to hand its prize out, so the developer item menu reads the same
// definition the game reads. The plain types are generated from the tables at
// the top of this file, so a new weapon, armour piece or relic type appears in
// the registry with no second list to keep in step.
const NAMED_ITEMS = [];
let ITEM_REG_VERSION = 0;   // grows whenever a named item joins the registry

function registerItem(def) {
  if (!def || !def.id || typeof def.make !== 'function') return null;
  const cat = def.cat || (def.kind === 'key' ? 'key' : def.kind === 'armor' ? 'armor' : (def.kind === 'relic' || def.kind === 'special') ? 'relic' : 'weapon');
  const entry = {
    id: String(def.id), cat, kind: def.kind || 'weapon',
    name: String(def.name || def.id), desc: String(def.desc || ''),
    source: String(def.source || ''),
    maxStack: Math.max(1, parseInt(def.maxStack, 10) || 1),
    usable: !!def.usable, consumed: !!def.consumed,
    use: String(def.use || ''), useWhere: String(def.useWhere || 'none'),
    shortName: String(def.shortName || ''),
    make: def.make
  };
  for (let i = 0; i < NAMED_ITEMS.length; i++) {
    if (NAMED_ITEMS[i].id === entry.id) { NAMED_ITEMS[i] = entry; ITEM_REG_VERSION++; return entry; }
  }
  NAMED_ITEMS.push(entry);
  ITEM_REG_VERSION++;
  return entry;
}

function namedItemDef(id) {
  for (const n of NAMED_ITEMS) if (n.id === id) return n;
  return null;
}

function baseItemDef(id) {
  if (typeof id !== 'string' || id.length < 3 || id.charAt(1) !== ':') return null;
  const tag = id.charAt(0);
  const key = id.slice(2);
  const tables = tag === 'w' ? WEAPON_BASE : tag === 'a' ? ARMOR_BASE : tag === 'r' ? RELIC_BASE : null;
  if (!tables) return null;
  for (const b of tables) if (b.id === key) return b;
  return null;
}

// A fresh copy of a registered item. The uid is always new, so a test copy can
// never collide with the copy that normal play already handed out.
function makeRegisteredItem(id, opts) {
  const o = opts || {};
  const named = namedItemDef(id);
  let it = null;
  if (named) {
    try { it = named.make(); } catch (e) { it = null; }
  } else {
    const b = baseItemDef(id);
    if (b) {
      const r = clamp((typeof o.rarity === 'number' ? o.rarity : 2) | 0, 0, RARITY.length - 1);
      const tier = typeof o.tier === 'number' ? o.tier : 0;
      if (id.charAt(0) === 'w') it = makeWeaponOf(b.id, r, tier);
      else if (id.charAt(0) === 'a') it = makeArmorOf(b.id, r, tier);
      else it = makeRelicOf(b.id, r);
    }
  }
  if (!it) return null;
  it.uid = ITEM_UID++;
  if (named && named.kind === 'key') {
    it.kind = 'key';
    it.maxStack = named.maxStack;
    it.usable = named.usable;
    it.consumed = named.consumed;
    if (named.use) it.use = named.use; else delete it.use;
    if (named.useWhere && named.useWhere !== 'none') it.useWhere = named.useWhere; else delete it.useWhere;
    if (named.shortName) it.shortName = named.shortName; else delete it.shortName;
    if (!it.desc && named.desc) it.desc = named.desc;
  }
  if (!(it.n >= 1)) it.n = 1;
  return it;
}

// every registered item of one category, with a real instance of each
function catalogItems(cat, opts) {
  const o = opts || {};
  const out = [];
  if (cat === 'key') {
    for (const n of NAMED_ITEMS) {
      if (n.cat !== 'key') continue;
      const it = makeRegisteredItem(n.id, o);
      if (it) out.push({ id: n.id, cat, kind: n.kind, name: n.name, source: n.source || 'KEY ITEM', item: it });
    }
    return out;
  }
  const tables = cat === 'armor' ? ARMOR_BASE : cat === 'relic' ? RELIC_BASE : WEAPON_BASE;
  const tag = cat === 'armor' ? 'a' : cat === 'relic' ? 'r' : 'w';
  for (const b of tables) {
    const id = tag + ':' + b.id;
    const it = makeRegisteredItem(id, o);
    if (!it) continue;
    out.push({ id, cat, kind: it.kind, name: it.name, source: 'DROP · ' + RARITY[clamp((o.rarity | 0) || 0, 0, RARITY.length - 1)].name.toUpperCase(), item: it });
  }
  for (const n of NAMED_ITEMS) {
    if (n.cat !== cat) continue;
    const it = makeRegisteredItem(n.id, o);
    if (!it) continue;
    out.push({ id: n.id, cat, kind: n.kind, name: n.name, source: n.source || 'NAMED FIND', item: it });
  }
  return out;
}

window.itemRegistry = {
  register: registerItem,
  get version() { return ITEM_REG_VERSION; },
  named: () => NAMED_ITEMS.map(n => ({ id: n.id, cat: n.cat, kind: n.kind, name: n.name, desc: n.desc, source: n.source, maxStack: n.maxStack, usable: n.usable, consumed: n.consumed, use: n.use, useWhere: n.useWhere })),
  has: id => !!(namedItemDef(id) || baseItemDef(id)),
  def: id => namedItemDef(id),
  make: makeRegisteredItem,
  catalog: catalogItems
};
// the developer menu reads this name
window.__itemDefs = window.itemRegistry;

// value used to auto-highlight upgrades in the build menu
function itemScore(it) {
  if (!it) return -1;
  if (it.kind === 'weapon') return weaponDps(it);
  if (it.kind === 'armor') return armorScore(it);
  return 6 + it.rarity * 2;
}
