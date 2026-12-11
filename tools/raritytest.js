// Weapon and armour rarity ladder for Hollow Vigil.
// Proves that every tier is stronger than the one below it, inside every weapon
// and armour type, that each type keeps its identity, and that the names,
// colours and power values the game shows are the ones the balance uses.
// Run: node tools/raritytest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return () => ({ width: 24 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') {
      return () => ({ addColorStop: noop });
    }
    return noop;
  },
  set(t, k, v) { t[k] = v; return true; }
});
const canvasStub = {
  width: 640, height: 360, getContext: () => ctxStub,
  addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
};
const sandbox = {};
sandbox.window = sandbox;
sandbox.addEventListener = noop;
sandbox.removeEventListener = noop;
sandbox.document = {
  getElementById: id => (id === 'game' ? canvasStub : null), addEventListener: noop,
  body: { dataset: {}, classList: { add: noop, remove: noop, contains: () => false } }
};
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
const store = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
vm.createContext(sandbox);
for (const f of ['core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
}
const run = code => vm.runInContext(code, sandbox);

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
const d2 = n => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- the tiers
console.log('\nTHE FIVE DROP TIERS KEEP THEIR NAMES AND COLOURS');
const rar = run('RARITY.map(r => ({ name: r.name, color: r.color, mult: r.mult, weight: r.weight, hp: r.hp }))');
const dropTiers = rar.slice(0, 5);
check('the five drop tiers are still five', dropTiers.length === 5, dropTiers.length);
check('names are Worn, Fine, Rare, Cursed, Relic', dropTiers.map(r => r.name).join(',') === 'Worn,Fine,Rare,Cursed,Relic', dropTiers.map(r => r.name));
check('colours are unchanged', dropTiers.map(r => r.color).join(',') === '#9aa3b2,#7fd2a0,#6fa8ff,#c07cff,#ffc94d', dropTiers.map(r => r.color));
check('drop weights are unchanged', dropTiers.map(r => r.weight).join(',') === '46,27,16,8,3', dropTiers.map(r => r.weight));
check('armour health is unchanged', dropTiers.map(r => r.hp).join(',') === '0,4,8,12,18', dropTiers.map(r => r.hp));
check('Mythic is added on top', rar.length === 6 && rar[5].name === 'Mythic', rar.map(r => r.name));
check('Mythic is orange', rar[5].color === '#ff8a2b', rar[5].color);
check('Mythic never drops', rar[5].weight === 0, rar[5].weight);
let rising = true;
for (let i = 1; i < rar.length; i++) if (!(rar[i].mult > rar[i - 1].mult)) rising = false;
check('every tier is stronger than the one below', rising, rar.map(r => r.mult));
check('armour health rises with the tier', rar.slice(0, 5).every((r, i, a) => i === 0 || r.hp > a[i - 1].hp), rar.map(r => r.hp));

// ---------------------------------------------------------------- weapons
console.log('\nA WEAPON OF A HIGHER TIER BEATS A LOWER ONE (same level)');
const bases = run('WEAPON_BASE.map(b => b.id)');
const tiers = [0, 4, 8, 12];
let ladderOk = true;
const ladderTable = [];
for (const tier of tiers) {
  const byTier = rar.map((_, r) => bases.map(b => {
    const it = run(`makeWeaponOf(${JSON.stringify(b)}, ${r}, ${tier})`);
    return run(`weaponDps(${JSON.stringify(it)})`);
  }));
  const line = byTier.map(list => [Math.min.apply(null, list), Math.max.apply(null, list)]);
  ladderTable.push({ tier, line });
  for (let r = 1; r < rar.length; r++) {
    if (!(line[r][0] > line[r - 1][1])) ladderOk = false;
  }
}
for (const row of ladderTable) {
  console.log('  level tier ' + row.tier + ': ' + row.line.map((p, i) => rar[i].name + ' ' + d2(p[0]) + '-' + d2(p[1])).join('  '));
}
check('the weakest item of a tier beats the strongest of the tier below, at every level', ladderOk);

console.log('\nSAME TYPE, FIVE TIERS: DAMAGE ALWAYS RISES');
let sameBase = true;
const sampleRows = [];
for (const b of bases) {
  const list = rar.map((_, r) => run(`makeWeaponOf(${JSON.stringify(b)}, ${r}, 4).dmg`));
  for (let r = 1; r < list.length; r++) if (!(list[r] > list[r - 1])) sameBase = false;
  sampleRows.push({ base: b, dmg: list });
}
check('every weapon type gains damage with every tier', sameBase);
for (const row of sampleRows.slice(0, 6)) console.log('  ' + row.base.padEnd(10) + row.dmg.join('  '));

console.log('\nEVERY WEAPON KEEPS ITS OWN IDENTITY');
const all = run('WEAPON_BASE.map(b => ({ id: b.id, name: b.name, dmg: b.dmg, spd: b.spd, reach: b.reach }))');
check('fourteen weapon types are still here', all.length === 14, all.length);
const fastest = all.slice().sort((a, b) => b.spd - a.spd)[0];
check('the twin daggers are still the fastest', fastest.id === 'daggers', fastest.id);
const longest = all.slice().sort((a, b) => b.reach - a.reach)[0];
check('the spear still reaches furthest', longest.id === 'spear', longest.id);
const hardest = all.slice().sort((a, b) => b.dmg - a.dmg)[0];
check('the warhammer or greataxe still hits hardest in one blow', hardest.id === 'hammer' || hardest.id === 'greataxe', hardest.id);
const slowest = all.slice().sort((a, b) => a.spd - b.spd)[0];
check('a heavy weapon is still the slowest', slowest.spd <= 0.55, slowest.spd);
const names = all.map(a => a.name).join(',');
check('no weapon was renamed', names === 'Longsword,Cleaver,Rapier,Warhammer,Scythe,Spear,Axe,Greataxe,Mace,Flail,Katana,Twin Daggers,Halberd,Greatsword', names);

// ---------------------------------------------------------------- armour
console.log('\nARMOUR: HEAVIER STAYS STRONGER, EVERY TIER STAYS BETTER');
const abases = run('ARMOR_BASE.map(b => b.id)');
let armorOk = true;
const armorRows = [];
for (const b of abases) {
  const list = rar.map((_, r) => {
    const it = run(`makeArmorOf(${JSON.stringify(b)}, ${r}, 4)`);
    return it.armor + it.hp;
  });
  for (let r = 1; r < list.length; r++) if (!(list[r] > list[r - 1])) armorOk = false;
  armorRows.push({ base: b, total: list });
}
check('every armour type gains protection with every tier', armorOk);
for (const row of armorRows) console.log('  ' + row.base.padEnd(7) + row.total.join('  '));
const atGold = run('ARMOR_BASE.map(b => { const it = makeArmorOf(b.id, 4, 4); return { id: b.id, armor: it.armor, hp: it.hp, spd: it.spd, mana: it.mana }; })');
const plate = atGold.filter(a => a.id === 'plate')[0];
const mail = atGold.filter(a => a.id === 'mail')[0];
const cloak = atGold.filter(a => a.id === 'cloak')[0];
check('a gold plate is still the best protection', plate.armor > mail.armor && mail.armor > cloak.armor, atGold);
check('light armour keeps its speed', cloak.spd > plate.spd, cloak.spd + ' vs ' + plate.spd);
check('heavy armour keeps its weight penalty', plate.spd < 1, plate.spd);
const robes = atGold.filter(a => a.id === 'robes')[0];
check('robes keep their mana', robes.mana > 0, robes.mana);
check('four armour types are still here', atGold.length === 4, atGold.length);

// ---------------------------------------------------------------- real drops
console.log('\nREAL DROPS FOLLOW THE LADDER');
const drops = run(`(() => {
  const seen = [0,0,0,0,0];
  const bad = [];
  let weapons = 0, armors = 0;
  for (let i = 0; i < 6000; i++) {
    const kind = i % 2 ? 'weapon' : 'armor';
    const it = makeItem(kind, 3, 0);
    seen[it.rarity]++;
    if (kind === 'weapon') {
      weapons++;
      if (!/^(Worn|Fine|Rare|Cursed|Relic) /.test(it.name)) bad.push(it.name);
      if (!(it.dmg >= 2) || !(it.spd > 0) || !(it.reach > 0)) bad.push('stats ' + it.name);
      if (it.name.indexOf(RARITY[it.rarity].name) !== 0) bad.push('name ' + it.name);
    } else {
      armors++;
      if (!(it.armor >= 1) || !(it.hp >= 0)) bad.push('armor ' + it.name);
    }
  }
  return { seen, bad: bad.slice(0, 5), weapons, armors };
})()`);
check('all five tiers drop', drops.seen.every(n => n > 0), drops.seen);
check('every drop is valid', drops.bad.length === 0, drops.bad);

// ---------------------------------------------------------------- the stats
console.log('\nTHE STATS THE KNIGHT GETS MATCH THE ITEM');
const stats = run(`(() => {
  const worn = makeArmorOf('plate', 0, 2);
  const gold = makeArmorOf('plate', 4, 2);
  const a = { dmg: 6, armor: 1, mana: 0, hp: 0, spd: 1, rarity: 0, kind: 'armor', base: 'rags', name: 'rags' };
  const wornRun = { equipped: { weapon: null, armor: { ...worn, hp: worn.hp }, relic: null }, boons: { hp: 0, mana: 0, dmg: 0 } };
  const goldRun = { equipped: { weapon: null, armor: { ...gold, hp: gold.hp }, relic: null }, boons: { hp: 0, mana: 0, dmg: 0 } };
  const sw = computeStats(wornRun);
  const sg = computeStats(goldRun);
  const w = { uid: 1, kind: 'weapon', rarity: 0, base: 'longsword', name: 'Worn Longsword', dmg: 10, spd: 1, reach: 1 };
  const wr = { equipped: { weapon: w, armor: a, relic: null }, boons: { hp: 0, mana: 0, dmg: 0 } };
  const s = computeStats(wr);
  return { worn: { armor: sw.armor, hp: sw.maxHp }, gold: { armor: sg.armor, hp: sg.maxHp }, dmg: s.dmg };
})()`);
check('gold plate gives more armour than worn plate', stats.gold.armor > stats.worn.armor, stats);
check('gold plate gives more health than worn plate', stats.gold.hp > stats.worn.hp, stats);
check('the weapon damage lands in the stat line', stats.dmg === 13, stats.dmg);

console.log('\nAN OLD SAVE STILL LOADS ITS GEAR');
const legacy = run(`(() => {
  const old = { uid: 7, kind: 'armor', rarity: 2, base: 'mail', name: 'Rare Mail', armor: 9, mana: 0, spd: 1 };
  const s = computeStats({ equipped: { weapon: null, armor: old, relic: null }, boons: { hp: 0, mana: 0, dmg: 0 } });
  const oldW = { uid: 8, kind: 'weapon', rarity: 1, base: 'axe', name: 'Fine Axe', dmg: 13, spd: 0.86, reach: 1.02 };
  const s2 = computeStats({ equipped: { weapon: oldW, armor: null, relic: null }, boons: { hp: 0, mana: 0, dmg: 0 } });
  return { armor: s.armor, hp: s.maxHp, dmg: s2.dmg, nan: Number.isNaN(s.armor) || Number.isNaN(s.maxHp) || Number.isNaN(s2.dmg) };
})()`);
check('an item without the new health field still works', legacy.nan === false && legacy.armor === 9, legacy);

console.log('\nTHE MENU SHOWS THE SAME NAMES AND COLOURS');
const menu = run(`(() => {
  const out = [];
  for (let r = 0; r < RARITY.length; r++) {
    const w = makeWeaponOf('longsword', r, 0);
    const a = makeArmorOf('cloak', r, 0);
    out.push({ w: w.name, wc: itemColor(w), a: a.name, ac: itemColor(a), rar: RARITY[r].name, rarc: RARITY[r].color });
  }
  return out;
})()`);
let menuOk = true;
for (const m of menu) {
  if (!m.w.startsWith(m.rar + ' ') || !m.a.startsWith(m.rar + ' ')) menuOk = false;
  if (m.wc !== m.rarc || m.ac !== m.rarc) menuOk = false;
}
check('every item carries its tier name and colour', menuOk, menu);

// ---------------------------------------------------------------- the report
console.log('\nA SHORT TABLE FOR THE REPORT');
for (const tier of [0, 4, 8]) {
  const line = [];
  for (let r = 0; r < rar.length; r++) {
    const sword = run(`makeWeaponOf('longsword', ${r}, ${tier})`);
    const plate = run(`makeArmorOf('plate', ${r}, ${tier})`);
    line.push(rar[r].name + ' sword ' + sword.dmg + '/' + d2(sword.dmg * sword.spd) + ' dps, plate ' + plate.armor + '+' + plate.hp + 'hp');
  }
  console.log('  level ' + (tier + 1) + ': ' + line.join(' | '));
}

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all rarity checks passed');
