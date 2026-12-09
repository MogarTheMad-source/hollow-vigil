'use strict';

const RARITY = [
  { name: 'Worn', color: '#9aa3b2', mult: 1.00, weight: 46 },
  { name: 'Fine', color: '#7fd2a0', mult: 1.22, weight: 27 },
  { name: 'Rare', color: '#6fa8ff', mult: 1.50, weight: 16 },
  { name: 'Cursed', color: '#c07cff', mult: 1.86, weight: 8 },
  { name: 'Relic', color: '#ffc94d', mult: 2.25, weight: 3 }
];

// melee only: a gun is never a random drop (the rift and the hunter bring those)
const WEAPON_BASE = [
  { id: 'longsword', name: 'Longsword', dmg: 9, spd: 1.00, reach: 1.00 },
  { id: 'cleaver', name: 'Cleaver', dmg: 14, spd: 0.78, reach: 0.94 },
  { id: 'rapier', name: 'Rapier', dmg: 7, spd: 1.38, reach: 1.12 },
  { id: 'hammer', name: 'Warhammer', dmg: 19, spd: 0.62, reach: 1.06 },
  { id: 'scythe', name: 'Scythe', dmg: 12, spd: 0.92, reach: 1.30 },
  { id: 'spear', name: 'Spear', dmg: 10, spd: 1.08, reach: 1.42 },
  { id: 'axe', name: 'Axe', dmg: 12, spd: 0.86, reach: 1.02 },
  { id: 'greataxe', name: 'Greataxe', dmg: 21, spd: 0.58, reach: 1.12 },
  { id: 'mace', name: 'Mace', dmg: 15, spd: 0.72, reach: 0.98 },
  { id: 'flail', name: 'Flail', dmg: 16, spd: 0.66, reach: 1.18 },
  { id: 'katana', name: 'Katana', dmg: 11, spd: 1.20, reach: 1.08 },
  { id: 'daggers', name: 'Twin Daggers', dmg: 6, spd: 1.55, reach: 0.88 },
  { id: 'halberd', name: 'Halberd', dmg: 17, spd: 0.74, reach: 1.36 },
  { id: 'greatsword', name: 'Greatsword', dmg: 20, spd: 0.68, reach: 1.18 }
];

const ARMOR_BASE = [
  { id: 'cloak', name: 'Cloak', armor: 3, mana: 0, spd: 1.00 },
  { id: 'mail', name: 'Mail', armor: 6, mana: 0, spd: 1.00 },
  { id: 'plate', name: 'Plate', armor: 10, mana: 0, spd: 0.93 },
  { id: 'robes', name: 'Robes', armor: 4, mana: 14, spd: 1.00 }
];

const RELIC_BASE = [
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
  const t = 1 + tier * 0.19;
  const rm = RARITY[r].mult;
  if (kind === 'armor') {
    const b = pick(ARMOR_BASE);
    return {
      uid: ITEM_UID++, kind: 'armor', rarity: r, base: b.id,
      name: RARITY[r].name + ' ' + b.name,
      armor: Math.max(1, Math.round(b.armor * t * rm)),
      mana: Math.round((b.mana || 0) * (1 + tier * 0.12)),
      spd: b.spd
    };
  }
  if (kind === 'relic') {
    const b = pick(RELIC_BASE);
    return {
      uid: ITEM_UID++, kind: 'relic', rarity: r, base: b.id,
      name: RARITY[r].name + ' ' + b.name,
      effect: b.effect, v: b.v * (1 + r * 0.14), desc: b.desc
    };
  }
  const b = pick(WEAPON_BASE);
  return {
    uid: ITEM_UID++, kind: 'weapon', rarity: r, base: b.id,
    name: RARITY[r].name + ' ' + b.name,
    dmg: Math.max(2, Math.round(b.dmg * t * rm)),
    spd: b.spd, reach: b.reach
  };
}

function makeStarterWeapon() {
  return { uid: ITEM_UID++, kind: 'weapon', rarity: 0, base: 'chipped', name: 'Chipped Blade', dmg: 6, spd: 1, reach: 1 };
}
function makeStarterArmor() {
  return { uid: ITEM_UID++, kind: 'armor', rarity: 0, base: 'rags', name: 'Tattered Rags', armor: 1, mana: 0, spd: 1 };
}

function starterKit() {
  const w = makeStarterWeapon();
  const a = makeStarterArmor();
  return { inventory: [w, a], equipped: { weapon: w, armor: a, relic: null } };
}

function computeStats(run) {
  const s = {
    dmg: 3, armor: 0, mana: 0, maxHp: 0, moveSpd: 1, atkSpd: 1, reach: 1,
    lifesteal: 0, manaRegen: 0, stamRegen: 0, thorns: 0, crit: 0, healOnKill: 0
  };
  const w = run.equipped.weapon, a = run.equipped.armor, r = run.equipped.relic;
  if (w) {
    s.dmg += w.dmg;
    s.atkSpd *= w.spd || 1;
    s.reach *= w.reach || 1;
    if (w.rarity === 3) s.maxHp -= 12;
  }
  if (a) {
    s.armor += a.armor;
    s.mana += a.mana || 0;
    s.moveSpd *= a.spd || 1;
    if (a.rarity === 3) s.maxHp -= 12;
  }
  if (r) {
    const map = { lifesteal: 'lifesteal', mana: 'manaRegen', armor: 'armor', stamina: 'stamRegen', thorns: 'thorns', crit: 'crit', heal: 'healOnKill' };
    const k = map[r.effect];
    if (k) s[k] += r.v;
  }
  return s;
}

function itemColor(it) {
  return it ? RARITY[it.rarity].color : '#6b7280';
}

function itemSlotName(kind) {
  return kind === 'weapon' ? 'WEAPON' : kind === 'armor' ? 'ARMOR' : 'RELIC';
}

function itemDesc(it) {
  if (!it) return 'empty';
  if (it.kind === 'weapon') {
    return 'DMG ' + it.dmg + '   SPD ' + it.spd.toFixed(2) + '   RCH ' + it.reach.toFixed(2);
  }
  if (it.kind === 'armor') {
    return 'ARM ' + it.armor + '   MANA +' + it.mana + (it.spd < 0.99 ? '   HEAVY' : '');
  }
  return it.desc;
}

// value used to auto-highlight upgrades in the build menu
function itemScore(it) {
  if (!it) return -1;
  if (it.kind === 'weapon') return it.dmg * it.spd;
  if (it.kind === 'armor') return it.armor + it.mana * 0.3;
  return 6 + it.rarity * 2;
}
