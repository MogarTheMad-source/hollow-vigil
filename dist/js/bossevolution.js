/* Hollow Vigil: NG+ boss evolution.
   The thirteen campaign bosses are the only bosses built with
   `campaign: true` by js/world.js. This file adds one new attack per cycle
   to each of those bosses, up to NG+20. The original AI stays in charge of
   every original state. New attacks run in their own `ng:` states, so they
   cannot corrupt or replace a boss's original attack state.

   The table is indexed by the campaign level. An optional or event boss does
   not have that mark and never receives an `evo` record. */
(function () {
  'use strict';
  if (typeof createBoss !== 'function' || typeof updateBoss !== 'function') return;
  if (typeof LEVELS === 'undefined' || !Array.isArray(LEVELS)) return;

  const MAX_TIER = 20;
  const FOLLOW = {
    brute: 'slam', caster: 'fan', flyer: 'dive',
    duelist: 'slash', summoner: 'fan', lord: 'slam'
  };
  const VALID_FOLLOW = {
    brute: ['slam', 'charge'],
    caster: ['fan', 'orb', 'rain'],
    flyer: ['dive', 'burst'],
    duelist: ['slash', 'dash'],
    summoner: ['summon', 'fan', 'orb'],
    lord: ['slam', 'charge']
  };

  // Shared attack shapes. A boss table changes the shape, timing, colour and
  // numbers; the name and the actual danger pattern stay boss-specific.
  const KIND = {
    fan:     { tell: 'fan',   tellT: 0.58, act: 0.36, rec: 0.55, cd: 5.2, count: 4, spread: 0.18, speed: 190, dmg: 0.65, r: 5, range: 'far' },
    rain:    { tell: 'rain',  tellT: 0.66, act: 0.36, rec: 0.55, cd: 6.0, count: 5, radius: 24, speed: 245, dmg: 0.55, range: 'any' },
    field:   { tell: 'circle',tellT: 0.62, act: 0.25, rec: 0.52, cd: 6.0, radius: 34, life: 1.8, dmg: 0.75, range: 'near' },
    dash:    { tell: 'dash',  tellT: 0.52, act: 0.38, rec: 0.55, cd: 4.8, speed: 430, dmg: 0.80, range: 'any' },
    beam:    { tell: 'line',  tellT: 0.68, act: 0.32, rec: 0.55, cd: 6.8, len: 420, w: 26, dmg: 0.80, range: 'far' },
    ring:    { tell: 'ring',  tellT: 0.62, act: 0.34, rec: 0.55, cd: 5.8, count: 10, speed: 165, dmg: 0.60, r: 4, range: 'any' },
    summon:  { tell: 'circle',tellT: 0.72, act: 0.34, rec: 0.60, cd: 8.0, count: 2, range: 'far' },
    hook:    { tell: 'line',  tellT: 0.52, act: 0.30, rec: 0.50, cd: 5.8, range: 300, dmg: 0.65, pull: 1 },
    pillars: { tell: 'zone',  tellT: 0.66, act: 0.50, rec: 0.55, cd: 6.0, count: 3, radius: 28, dmg: 0.70, range: 'near' },
    meteor:  { tell: 'rain',  tellT: 0.72, act: 0.40, rec: 0.55, cd: 6.2, count: 3, radius: 30, dmg: 0.80, range: 'any' },
    teleport:{ tell: 'circle',tellT: 0.54, act: 0.30, rec: 0.50, cd: 6.0, dmg: 0.80, range: 'any' },
    sweep:   { tell: 'dash',  tellT: 0.54, act: 0.35, rec: 0.50, cd: 5.0, count: 2, speed: 240, dmg: 0.65, range: 'any' },
    trap:    { tell: 'zone',  tellT: 0.58, act: 0.35, rec: 0.50, cd: 5.2, count: 3, radius: 18, life: 2.2, dmg: 0.60, range: 'near' },
    quake:   { tell: 'dash',  tellT: 0.56, act: 0.35, rec: 0.55, cd: 5.8, speed: 210, dmg: 0.65, range: 'any' },
    chain:   { tell: 'zone',  tellT: 0.68, act: 0.55, rec: 0.55, cd: 6.8, count: 3, radius: 26, dmg: 0.70, range: 'any' },
    vortex:  { tell: 'ring',  tellT: 0.62, act: 0.45, rec: 0.55, cd: 7.0, radius: 90, dmg: 0.50, range: 'near' }
  };

  function mk(name, kind, o) {
    return Object.assign({}, KIND[kind] || KIND.fan, o || {}, { name: name, kind: kind });
  }

  // One row for every campaign boss, in LEVELS order. Each row has exactly
  // twenty attacks: cycle 1 unlocks the first, cycle 20 unlocks the last.
  const ROWS = [
    { // 0 Gate Warden Morvath: armour, gates, holding ground
      theme: { tell: 1.12, speed: 0.92, size: 1.05 },
      moves: [
        mk('Shield Bash', 'dash', { dmg: 0.82, speed: 400, follow: 'slam' }),
        mk('Iron Sweep', 'sweep', { dmg: 0.70, follow: 'charge' }),
        mk('Gate Bolt', 'fan', { count: 3, spread: 0.20, speed: 180 }),
        mk('Chain Hook', 'hook', { range: 290, dmg: 0.62, pull: 1 }),
        mk('Rampart Drop', 'pillars', { count: 3, radius: 31 }),
        mk('Iron Ring', 'ring', { count: 10, speed: 150 }),
        mk('Brace Counter', 'vortex', { radius: 78, dmg: 0.45, follow: 'slam' }),
        mk('Portcullis', 'rain', { count: 5, dmg: 0.55 }),
        mk('Warden\'s Mark', 'beam', { w: 22, dmg: 0.76 }),
        mk('Shield Wall', 'field', { radius: 40, life: 2.0, dmg: 0.70 }),
        mk('Grinding Charge', 'dash', { dmg: 0.90, speed: 500, tellT: 0.58, follow: 'slam' }),
        mk('Spike Field', 'trap', { count: 5, radius: 16, dmg: 0.58 }),
        mk('Gate Slam', 'quake', { dmg: 0.72, speed: 235 }),
        mk('Lockdown', 'field', { radius: 55, life: 2.4, dmg: 0.62, follow: 'slam' }),
        mk('Iron Verdict', 'beam', { w: 34, dmg: 0.88, tellT: 0.78, hp: 0.75 }),
        mk('Chain Drag', 'hook', { range: 360, dmg: 0.70, pull: 1, hp: 0.75, follow: 'slam' }),
        mk('Warden\'s Circle', 'ring', { count: 14, speed: 175, dmg: 0.68, hp: 0.5 }),
        mk('Gatefall', 'meteor', { count: 4, radius: 34, dmg: 0.82, hp: 0.5 }),
        mk('Final Bastion', 'pillars', { count: 5, radius: 30, dmg: 0.78, hp: 0.25 }),
        mk('Unbroken Gate', 'beam', { w: 46, dmg: 0.95, tellT: 0.84, hp: 0.25, follow: 'slam' })
      ]
    },
    { // 1 Ossuary Sentinel: bone, graves, marrow
      theme: { tell: 1.04, speed: 1.0, size: 1.0 },
      moves: [
        mk('Bone Shard', 'fan', { count: 3, spread: 0.16, speed: 205 }),
        mk('Grave Line', 'sweep', { dmg: 0.66, follow: 'charge' }),
        mk('Rib Cage', 'field', { radius: 30, dmg: 0.66 }),
        mk('Marrow Burst', 'ring', { count: 9, speed: 170 }),
        mk('Ossuary Rain', 'rain', { count: 4, dmg: 0.52 }),
        mk('Bone Hook', 'hook', { range: 250, dmg: 0.60, pull: 1 }),
        mk('Crypt Spikes', 'pillars', { count: 3, radius: 24 }),
        mk('Sentinel Ring', 'ring', { count: 12, speed: 155, dmg: 0.62 }),
        mk('Grave Pull', 'vortex', { radius: 82, dmg: 0.42, follow: 'slam' }),
        mk('Bone Wall', 'field', { radius: 44, life: 2.2, dmg: 0.68 }),
        mk('Skull Volley', 'fan', { count: 5, spread: 0.22, speed: 175 }),
        mk('Tombstone', 'meteor', { count: 2, radius: 32, dmg: 0.78 }),
        mk('Bone Storm', 'rain', { count: 7, dmg: 0.58, tellT: 0.76 }),
        mk('Marrow Drain', 'beam', { w: 24, dmg: 0.74, follow: 'orb' }),
        mk('Skeleton Crew', 'summon', { count: 3, hp: 0.75 }),
        mk('Bone Beam', 'beam', { w: 30, dmg: 0.82, tellT: 0.74, hp: 0.75 }),
        mk('Ossuary Quake', 'quake', { dmg: 0.70, speed: 215, hp: 0.5 }),
        mk('Shard Hail', 'meteor', { count: 5, radius: 28, dmg: 0.76, hp: 0.5 }),
        mk('Final Ossuary', 'ring', { count: 18, speed: 185, dmg: 0.72, hp: 0.25 }),
        mk('Death\'s Ledger', 'chain', { count: 4, radius: 30, dmg: 0.82, hp: 0.25 })
      ]
    },
    { // 2 Foundry Colossus: heat, anvils, pistons
      theme: { tell: 1.08, speed: 0.96, size: 1.08 },
      moves: [
        mk('Slag Toss', 'fan', { count: 4, spread: 0.20, speed: 185, dmg: 0.68 }),
        mk('Anvil Drop', 'meteor', { count: 2, radius: 34, dmg: 0.84 }),
        mk('Furnace Fan', 'ring', { count: 10, speed: 160, dmg: 0.62 }),
        mk('Piston Rush', 'dash', { dmg: 0.86, speed: 455, follow: 'slam' }),
        mk('Molten Field', 'field', { radius: 38, life: 2.1, dmg: 0.72 }),
        mk('Gear Ring', 'ring', { count: 14, speed: 145, dmg: 0.58 }),
        mk('Forge Hook', 'hook', { range: 300, dmg: 0.66, pull: 1 }),
        mk('Cinder Rain', 'rain', { count: 6, dmg: 0.56 }),
        mk('Slag Beam', 'beam', { w: 28, dmg: 0.80 }),
        mk('Iron Wall', 'field', { radius: 48, life: 2.3, dmg: 0.70 }),
        mk('Crucible Slam', 'quake', { dmg: 0.74, speed: 225, follow: 'slam' }),
        mk('Ember Mines', 'trap', { count: 4, radius: 17, dmg: 0.62 }),
        mk('Bellows Blast', 'fan', { count: 6, spread: 0.26, speed: 170, dmg: 0.64 }),
        mk('Molten Fissure', 'pillars', { count: 4, radius: 27, dmg: 0.72 }),
        mk('Ingot Volley', 'fan', { count: 7, spread: 0.18, speed: 205, dmg: 0.68, hp: 0.75 }),
        mk('Piston Pillars', 'pillars', { count: 5, radius: 24, dmg: 0.76, hp: 0.75 }),
        mk('Foundry Meteor', 'meteor', { count: 4, radius: 38, dmg: 0.90, hp: 0.5 }),
        mk('White Heat', 'beam', { w: 42, dmg: 0.92, tellT: 0.82, hp: 0.5 }),
        mk('Anvil Chorus', 'chain', { count: 4, radius: 32, dmg: 0.84, hp: 0.25 }),
        mk('Final Cast', 'vortex', { radius: 110, dmg: 0.60, hp: 0.25, follow: 'slam' })
      ]
    },
    { // 3 The Frost Revenant: ice, slowing ground, shatter
      theme: { tell: 1.02, speed: 1.04, size: 1.0 },
      moves: [
        mk('Frost Lash', 'sweep', { count: 2, speed: 220, dmg: 0.64 }),
        mk('Icicle Fan', 'fan', { count: 4, spread: 0.22, speed: 195, dmg: 0.62 }),
        mk('Glacial Field', 'field', { radius: 36, life: 1.9, dmg: 0.64 }),
        mk('Cold Rush', 'dash', { dmg: 0.78, speed: 445 }),
        mk('Hail Ring', 'ring', { count: 11, speed: 160, dmg: 0.58 }),
        mk('Ice Hook', 'hook', { range: 280, dmg: 0.60, pull: 1 }),
        mk('Frozen Pillars', 'pillars', { count: 3, radius: 26, dmg: 0.66 }),
        mk('Blizzard', 'rain', { count: 6, dmg: 0.54 }),
        mk('Frost Beam', 'beam', { w: 24, dmg: 0.76 }),
        mk('Ice Wall', 'field', { radius: 46, life: 2.2, dmg: 0.62 }),
        mk('Rime Sweep', 'quake', { dmg: 0.66, speed: 205 }),
        mk('Snow Mines', 'trap', { count: 4, radius: 16, dmg: 0.56 }),
        mk('Shatter Step', 'teleport', { dmg: 0.84, follow: 'slash' }),
        mk('Permafrost', 'field', { radius: 58, life: 2.5, dmg: 0.70 }),
        mk('Icicle Rain', 'rain', { count: 8, dmg: 0.60, hp: 0.75 }),
        mk('Glacier Quake', 'quake', { dmg: 0.74, speed: 225, hp: 0.75 }),
        mk('Frost Orbit', 'ring', { count: 14, speed: 185, dmg: 0.64, hp: 0.5 }),
        mk('Deep Freeze', 'vortex', { radius: 95, dmg: 0.48, hp: 0.5 }),
        mk('Whiteout', 'beam', { w: 44, dmg: 0.86, tellT: 0.82, hp: 0.25 }),
        mk('Last Winter', 'meteor', { count: 5, radius: 32, dmg: 0.84, hp: 0.25 })
      ]
    },
    { // 4 Thorn-Beast of the Grove: roots, thorns, seeds
      theme: { tell: 1.06, speed: 1.0, size: 1.04 },
      moves: [
        mk('Thorn Volley', 'fan', { count: 4, spread: 0.24, speed: 200, dmg: 0.62 }),
        mk('Root Rush', 'sweep', { dmg: 0.62, speed: 230 }),
        mk('Bramble Field', 'field', { radius: 35, life: 2.0, dmg: 0.64 }),
        mk('Seed Rain', 'rain', { count: 5, dmg: 0.52 }),
        mk('Vine Hook', 'hook', { range: 310, dmg: 0.60, pull: 1 }),
        mk('Thorn Ring', 'ring', { count: 12, speed: 155, dmg: 0.58 }),
        mk('Grove Pillars', 'pillars', { count: 3, radius: 28, dmg: 0.65 }),
        mk('Spore Cloud', 'field', { radius: 48, life: 2.2, dmg: 0.55 }),
        mk('Bark Beam', 'beam', { w: 25, dmg: 0.72 }),
        mk('Root Wall', 'field', { radius: 42, life: 2.3, dmg: 0.62 }),
        mk('Petal Sweep', 'quake', { dmg: 0.64, speed: 215 }),
        mk('Briar Mines', 'trap', { count: 4, radius: 18, dmg: 0.56 }),
        mk('Canopy Drop', 'meteor', { count: 3, radius: 30, dmg: 0.76 }),
        mk('Verdant Quake', 'quake', { dmg: 0.70, speed: 230 }),
        mk('Pollen Fan', 'fan', { count: 6, spread: 0.30, speed: 175, dmg: 0.58, hp: 0.75 }),
        mk('Stranglehold', 'vortex', { radius: 88, dmg: 0.44, hp: 0.75 }),
        mk('Thorn Meteor', 'meteor', { count: 4, radius: 34, dmg: 0.82, hp: 0.5 }),
        mk('Blossom Burst', 'ring', { count: 16, speed: 180, dmg: 0.62, hp: 0.5 }),
        mk('Old Growth', 'pillars', { count: 6, radius: 24, dmg: 0.76, hp: 0.25 }),
        mk('Final Bloom', 'chain', { count: 4, radius: 34, dmg: 0.82, hp: 0.25 })
      ]
    },
    { // 5 The Drowned Bishop: tides, hymns, drowning
      theme: { tell: 1.08, speed: 0.98, size: 1.02 },
      moves: [
        mk('Tide Fan', 'fan', { count: 4, spread: 0.20, speed: 180, dmg: 0.60 }),
        mk('Geyser', 'pillars', { count: 2, radius: 25, dmg: 0.68 }),
        mk('Flood Field', 'field', { radius: 42, life: 2.2, dmg: 0.58 }),
        mk('Undertow', 'vortex', { radius: 92, dmg: 0.44 }),
        mk('Bell Ring', 'ring', { count: 12, speed: 150, dmg: 0.56 }),
        mk('Kelp Hook', 'hook', { range: 300, dmg: 0.58, pull: 1 }),
        mk('Drowned Pillars', 'pillars', { count: 4, radius: 26, dmg: 0.62 }),
        mk('Holy Rain', 'rain', { count: 6, dmg: 0.52 }),
        mk('Tidal Beam', 'beam', { w: 26, dmg: 0.70 }),
        mk('Water Wall', 'field', { radius: 50, life: 2.3, dmg: 0.58 }),
        mk('Washing Sweep', 'sweep', { dmg: 0.60, speed: 225 }),
        mk('Brine Mines', 'trap', { count: 4, radius: 17, dmg: 0.54 }),
        mk('Abyss Step', 'teleport', { dmg: 0.76 }),
        mk('Deluge', 'rain', { count: 9, dmg: 0.56 }),
        mk('Choir Volley', 'fan', { count: 7, spread: 0.28, speed: 170, dmg: 0.58, hp: 0.75 }),
        mk('Sunken Spikes', 'pillars', { count: 5, radius: 24, dmg: 0.68, hp: 0.75 }),
        mk('Maelstrom', 'vortex', { radius: 115, dmg: 0.50, hp: 0.5 }),
        mk('Font Quake', 'quake', { dmg: 0.66, speed: 220, hp: 0.5 }),
        mk('Deep Hymn', 'beam', { w: 40, dmg: 0.80, tellT: 0.82, hp: 0.25 }),
        mk('Last Rite', 'chain', { count: 4, radius: 32, dmg: 0.78, hp: 0.25 })
      ]
    },
    { // 6 Iron Marshal Vane: blades, formations, command
      theme: { tell: 0.98, speed: 1.08, size: 0.98 },
      moves: [
        mk('Blade Fan', 'fan', { count: 4, spread: 0.16, speed: 210, dmg: 0.62 }),
        mk('Lunge', 'dash', { dmg: 0.80, speed: 465, follow: 'slash' }),
        mk('Command Field', 'field', { radius: 36, life: 2.0, dmg: 0.60 }),
        mk('Formation Ring', 'ring', { count: 10, speed: 165, dmg: 0.56 }),
        mk('Grapple Hook', 'hook', { range: 300, dmg: 0.60, pull: 1 }),
        mk('Banner Drop', 'pillars', { count: 3, radius: 25, dmg: 0.62 }),
        mk('Volley', 'fan', { count: 5, spread: 0.24, speed: 195, dmg: 0.58 }),
        mk('Iron Rain', 'rain', { count: 6, dmg: 0.52 }),
        mk('Marshal\'s Beam', 'beam', { w: 24, dmg: 0.72 }),
        mk('Shield Wall', 'field', { radius: 44, life: 2.2, dmg: 0.58 }),
        mk('Sabre Sweep', 'quake', { dmg: 0.62, speed: 220 }),
        mk('Caltrops', 'trap', { count: 4, radius: 16, dmg: 0.54 }),
        mk('Displace', 'teleport', { dmg: 0.78, follow: 'slash' }),
        mk('War Stomp', 'quake', { dmg: 0.68, speed: 235 }),
        mk('Pistol Fan', 'fan', { count: 6, spread: 0.20, speed: 220, dmg: 0.62, hp: 0.75 }),
        mk('Spear Pillars', 'pillars', { count: 4, radius: 24, dmg: 0.66, hp: 0.75 }),
        mk('Cavalry Charge', 'dash', { dmg: 0.86, speed: 520, hp: 0.5 }),
        mk('Executioner', 'beam', { w: 34, dmg: 0.84, tellT: 0.76, hp: 0.5 }),
        mk('Final Order', 'chain', { count: 4, radius: 30, dmg: 0.78, hp: 0.25 }),
        mk('Iron Edict', 'ring', { count: 18, speed: 190, dmg: 0.66, hp: 0.25 })
      ]
    },
    { // 7 The Bone Merchant: deals, debts, skeletons
      theme: { tell: 1.04, speed: 1.0, size: 1.02 },
      moves: [
        mk('Coin Fan', 'fan', { count: 4, spread: 0.22, speed: 195, dmg: 0.58 }),
        mk('Debt Collector', 'hook', { range: 300, dmg: 0.60, pull: 1 }),
        mk('Ledger Field', 'field', { radius: 40, life: 2.2, dmg: 0.58 }),
        mk('Bone Rain', 'rain', { count: 5, dmg: 0.52 }),
        mk('Marrow Ring', 'ring', { count: 11, speed: 160, dmg: 0.56 }),
        mk('Contract Pillars', 'pillars', { count: 3, radius: 27, dmg: 0.62 }),
        mk('Skeleton Crew', 'summon', { count: 2 }),
        mk('Bone Beam', 'beam', { w: 24, dmg: 0.70 }),
        mk('Vault Wall', 'field', { radius: 46, life: 2.3, dmg: 0.58 }),
        mk('Price Sweep', 'sweep', { dmg: 0.60, speed: 220 }),
        mk('Coin Mines', 'trap', { count: 4, radius: 17, dmg: 0.54 }),
        mk('Boneyard', 'meteor', { count: 3, radius: 32, dmg: 0.72 }),
        mk('Caravan Drop', 'pillars', { count: 4, radius: 26, dmg: 0.66 }),
        mk('Bone Quake', 'quake', { dmg: 0.64, speed: 225 }),
        mk('Tally Volley', 'fan', { count: 7, spread: 0.26, speed: 180, dmg: 0.60, hp: 0.75 }),
        mk('Grave Market', 'summon', { count: 3, hp: 0.75 }),
        mk('Collector\'s Due', 'chain', { count: 3, radius: 30, dmg: 0.72 }),
        mk('Skull Meteor', 'meteor', { count: 4, radius: 34, dmg: 0.78, hp: 0.5 }),
        mk('Final Invoice', 'beam', { w: 38, dmg: 0.82, tellT: 0.82, hp: 0.25 }),
        mk('Merchant\'s Cut', 'vortex', { radius: 100, dmg: 0.52, hp: 0.25 })
      ]
    },
    { // 8 The Storm Herald: lightning, wind, thunder
      theme: { tell: 0.98, speed: 1.1, size: 1.0 },
      moves: [
        mk('Lightning Fan', 'fan', { count: 4, spread: 0.18, speed: 220, dmg: 0.62 }),
        mk('Bolt Rush', 'dash', { dmg: 0.78, speed: 470 }),
        mk('Storm Field', 'field', { radius: 40, life: 2.0, dmg: 0.62 }),
        mk('Thunder Ring', 'ring', { count: 12, speed: 170, dmg: 0.58 }),
        mk('Chain Lightning', 'chain', { count: 3, radius: 28, dmg: 0.66 }),
        mk('Wind Hook', 'hook', { range: 320, dmg: 0.58, pull: 1 }),
        mk('Rain Call', 'rain', { count: 6, dmg: 0.54 }),
        mk('Static Pillars', 'pillars', { count: 3, radius: 25, dmg: 0.64 }),
        mk('Herald\'s Beam', 'beam', { w: 26, dmg: 0.76 }),
        mk('Gale Wall', 'field', { radius: 52, life: 2.2, dmg: 0.56 }),
        mk('Thunder Sweep', 'quake', { dmg: 0.64, speed: 230 }),
        mk('Storm Mines', 'trap', { count: 4, radius: 16, dmg: 0.56 }),
        mk('Lightning Step', 'teleport', { dmg: 0.80 }),
        mk('Tempest', 'vortex', { radius: 95, dmg: 0.46 }),
        mk('Hail Volley', 'fan', { count: 7, spread: 0.28, speed: 200, dmg: 0.60, hp: 0.75 }),
        mk('Skyfall', 'meteor', { count: 4, radius: 30, dmg: 0.78, hp: 0.75 }),
        mk('Thunderquake', 'quake', { dmg: 0.74, speed: 245, hp: 0.5 }),
        mk('Orbital Storm', 'ring', { count: 18, speed: 190, dmg: 0.64, hp: 0.5 }),
        mk('Eye of the Storm', 'chain', { count: 5, radius: 30, dmg: 0.80, hp: 0.25 }),
        mk('Final Thunder', 'beam', { w: 44, dmg: 0.92, tellT: 0.84, hp: 0.25 })
      ]
    },
    { // 9 Magma Tyrant: eruptions, fissures, weight
      theme: { tell: 1.14, speed: 0.92, size: 1.1 },
      moves: [
        mk('Lava Fan', 'fan', { count: 4, spread: 0.24, speed: 185, dmg: 0.66 }),
        mk('Magma Rush', 'dash', { dmg: 0.86, speed: 450, follow: 'slam' }),
        mk('Fissure Field', 'field', { radius: 38, life: 2.2, dmg: 0.70 }),
        mk('Eruption Ring', 'ring', { count: 12, speed: 155, dmg: 0.60 }),
        mk('Molten Hook', 'hook', { range: 290, dmg: 0.64, pull: 1 }),
        mk('Meteor', 'meteor', { count: 3, radius: 34, dmg: 0.82 }),
        mk('Fire Pillars', 'pillars', { count: 4, radius: 26, dmg: 0.68 }),
        mk('Ash Rain', 'rain', { count: 6, dmg: 0.54 }),
        mk('Magma Beam', 'beam', { w: 30, dmg: 0.78 }),
        mk('Lava Wall', 'field', { radius: 48, life: 2.4, dmg: 0.66 }),
        mk('Tyrant Sweep', 'quake', { dmg: 0.72, speed: 220, follow: 'slam' }),
        mk('Ember Mines', 'trap', { count: 4, radius: 18, dmg: 0.58 }),
        mk('Magma Step', 'teleport', { dmg: 0.82, follow: 'slam' }),
        mk('Caldera', 'vortex', { radius: 108, dmg: 0.52 }),
        mk('Cinder Volley', 'fan', { count: 7, spread: 0.28, speed: 180, dmg: 0.64, hp: 0.75 }),
        mk('Volcano', 'pillars', { count: 6, radius: 28, dmg: 0.74, hp: 0.75 }),
        mk('Magma Quake', 'quake', { dmg: 0.82, speed: 240, hp: 0.5 }),
        mk('Molten Orbit', 'ring', { count: 18, speed: 180, dmg: 0.66, hp: 0.5 }),
        mk('Final Eruption', 'meteor', { count: 6, radius: 36, dmg: 0.90, hp: 0.25 }),
        mk('Tyrant\'s Wrath', 'beam', { w: 48, dmg: 0.98, tellT: 0.86, hp: 0.25 })
      ]
    },
    { // 10 The Obsidian Knight: mirrors, black glass, duelling
      theme: { tell: 0.96, speed: 1.12, size: 0.98 },
      moves: [
        mk('Obsidian Fan', 'fan', { count: 4, spread: 0.16, speed: 220, dmg: 0.62 }),
        mk('Shadow Lunge', 'dash', { dmg: 0.80, speed: 475, follow: 'slash' }),
        mk('Mirror Field', 'field', { radius: 36, life: 2.0, dmg: 0.60 }),
        mk('Shard Ring', 'ring', { count: 12, speed: 170, dmg: 0.58 }),
        mk('Glass Hook', 'hook', { range: 300, dmg: 0.60, pull: 1 }),
        mk('Clone Step', 'teleport', { dmg: 0.82, follow: 'slash' }),
        mk('Blade Rain', 'rain', { count: 6, dmg: 0.54 }),
        mk('Obsidian Beam', 'beam', { w: 24, dmg: 0.74 }),
        mk('Reflection Wall', 'field', { radius: 46, life: 2.2, dmg: 0.58 }),
        mk('Night Sweep', 'quake', { dmg: 0.64, speed: 230 }),
        mk('Shard Mines', 'trap', { count: 4, radius: 16, dmg: 0.56 }),
        mk('Mirror Pillars', 'pillars', { count: 4, radius: 25, dmg: 0.64 }),
        mk('Black Glass', 'vortex', { radius: 94, dmg: 0.46 }),
        mk('Obsidian Quake', 'quake', { dmg: 0.70, speed: 240 }),
        mk('Duplicate Volley', 'fan', { count: 7, spread: 0.26, speed: 205, dmg: 0.62, hp: 0.75 }),
        mk('Throne of Shards', 'pillars', { count: 5, radius: 24, dmg: 0.68, hp: 0.75 }),
        mk('Mirror Match', 'teleport', { dmg: 0.86, hp: 0.5 }),
        mk('Shard Meteor', 'meteor', { count: 4, radius: 32, dmg: 0.78, hp: 0.5 }),
        mk('Final Reflection', 'beam', { w: 40, dmg: 0.86, tellT: 0.82, hp: 0.25 }),
        mk('Obsidian Edge', 'chain', { count: 5, radius: 28, dmg: 0.82, hp: 0.25 })
      ]
    },
    { // 11 Glass Seraph: light, wings, cathedral glass
      theme: { tell: 1.0, speed: 1.05, size: 1.02 },
      moves: [
        mk('Prism Fan', 'fan', { count: 4, spread: 0.20, speed: 205, dmg: 0.60 }),
        mk('Shard Dive', 'dash', { dmg: 0.78, speed: 455 }),
        mk('Prism Field', 'field', { radius: 38, life: 2.0, dmg: 0.60 }),
        mk('Halo Ring', 'ring', { count: 12, speed: 165, dmg: 0.56 }),
        mk('Glass Hook', 'hook', { range: 300, dmg: 0.58, pull: 1 }),
        mk('Wing Step', 'teleport', { dmg: 0.78 }),
        mk('Shard Rain', 'rain', { count: 6, dmg: 0.52 }),
        mk('Prism Beam', 'beam', { w: 24, dmg: 0.72 }),
        mk('Mirror Wall', 'field', { radius: 48, life: 2.2, dmg: 0.56 }),
        mk('Wing Sweep', 'quake', { dmg: 0.62, speed: 225 }),
        mk('Glass Mines', 'trap', { count: 4, radius: 16, dmg: 0.54 }),
        mk('Chandelier', 'pillars', { count: 4, radius: 25, dmg: 0.64 }),
        mk('Sky Shards', 'meteor', { count: 3, radius: 30, dmg: 0.74 }),
        mk('Prism Quake', 'quake', { dmg: 0.68, speed: 235 }),
        mk('Halo Volley', 'fan', { count: 7, spread: 0.26, speed: 190, dmg: 0.60, hp: 0.75 }),
        mk('Cathedral', 'pillars', { count: 6, radius: 26, dmg: 0.68, hp: 0.75 }),
        mk('Refraction', 'chain', { count: 3, radius: 28, dmg: 0.72, hp: 0.5 }),
        mk('Shard Storm', 'ring', { count: 18, speed: 185, dmg: 0.62, hp: 0.5 }),
        mk('Final Light', 'beam', { w: 42, dmg: 0.84, tellT: 0.82, hp: 0.25 }),
        mk('Glass Halo', 'vortex', { radius: 100, dmg: 0.50, hp: 0.25 })
      ]
    },
    { // 12 The Hollow King: crown, edicts, the hollow court
      theme: { tell: 1.08, speed: 1.0, size: 1.08 },
      moves: [
        mk('Crown Fan', 'fan', { count: 5, spread: 0.20, speed: 195, dmg: 0.62 }),
        mk('Royal Rush', 'dash', { dmg: 0.82, speed: 455, follow: 'slam' }),
        mk('Decay Field', 'field', { radius: 40, life: 2.2, dmg: 0.62 }),
        mk('Crown Ring', 'ring', { count: 12, speed: 165, dmg: 0.58 }),
        mk('Scepter Hook', 'hook', { range: 300, dmg: 0.60, pull: 1 }),
        mk('Throne Step', 'teleport', { dmg: 0.80, follow: 'slam' }),
        mk('Knight Summon', 'summon', { count: 2 }),
        mk('Hollow Beam', 'beam', { w: 26, dmg: 0.74 }),
        mk('Edict Wall', 'field', { radius: 48, life: 2.3, dmg: 0.60 }),
        mk('King\'s Sweep', 'quake', { dmg: 0.66, speed: 230 }),
        mk('Void Mines', 'trap', { count: 4, radius: 18, dmg: 0.56 }),
        mk('Crown Pillars', 'pillars', { count: 4, radius: 25, dmg: 0.66 }),
        mk('Hollow Rain', 'rain', { count: 7, dmg: 0.54 }),
        mk('Royal Quake', 'quake', { dmg: 0.70, speed: 240 }),
        mk('Scepter Volley', 'fan', { count: 7, spread: 0.26, speed: 190, dmg: 0.62, hp: 0.75 }),
        mk('Court of Ash', 'summon', { count: 3, hp: 0.75 }),
        mk('Decree', 'chain', { count: 4, radius: 30, dmg: 0.76, hp: 0.5 }),
        mk('Fallen Star', 'meteor', { count: 4, radius: 34, dmg: 0.80, hp: 0.5 }),
        mk('Final Edict', 'beam', { w: 44, dmg: 0.90, tellT: 0.84, hp: 0.25 }),
        mk('Hollow Crown', 'vortex', { radius: 112, dmg: 0.54, hp: 0.25 })
      ]
    }
  ];

  const BOSSES = ROWS.map((row, i) => {
    const def = LEVELS[i] || {};
    const moves = row.moves.map((spec, k) => Object.assign({}, spec, {
      id: i + ':' + (k + 1),
      cycle: k + 1,
      boss: i
    }));
    return { index: i, name: def.boss ? def.boss.name : '', theme: row.theme || {}, moves: moves };
  });

  function isCampaign(b) {
    return !!(b && b.campaign === true && b.level >= 0 && b.level < BOSSES.length);
  }

  function tierOf(b) {
    return Math.max(0, Math.min(MAX_TIER, parseInt(b && b.ngTier, 10) || 0));
  }

  // A paused or older save can contain a campaign boss built before this file
  // loaded. Attach the missing record once, without resetting an active fight.
  function attach(b) {
    if (!isCampaign(b)) return false;
    const row = BOSSES[b.level];
    if (!row) return false;
    b.evo = row;
    b.evoTier = tierOf(b);
    b.evoMoves = row.moves.filter(m => m.cycle <= b.evoTier);
    b.ngMoves = b.evoMoves.map(m => m.id);
    b.evoTheme = row.theme;
    if (!b.evoUsed) b.evoUsed = {};
    if (!b.evoLast) b.evoLast = [];
    if (!b.evoPhaseMask) b.evoPhaseMask = phaseMask(b);
    if (!b.evoCool) b.evoCool = 0.8;
    if (!b.ngFx) b.ngFx = [];
    return true;
  }

  function target(g, b) {
    if (typeof nearestPlayer === 'function') {
      const p = nearestPlayer(g, b.x + b.w / 2);
      if (p) return p;
    }
    return g.player;
  }

  function arena(g, b) {
    return {
      x: g.level.arenaStart + 16,
      y: g.level.groundY,
      right: g.level.width - 24
    };
  }

  function body(g, b, p) {
    return p || target(g, b) || g.player;
  }

  function centre(p) {
    return { x: p.x + p.w / 2, y: p.y + p.h / 2 };
  }

  function aim(b, p) {
    const c = centre(p);
    return Math.atan2(c.y - (b.y + b.h / 2), c.x - (b.x + b.w / 2));
  }

  function isNear(g, b, p) {
    return Math.abs((p.x + p.w / 2) - (b.x + b.w / 2)) < 180;
  }

  function speedOf(b, spec, fallback) {
    const theme = (b.evoTheme && b.evoTheme.speed) || 1;
    return (spec.speed || fallback || 190) * theme;
  }

  function phaseMask(b) {
    const hp = b.maxHp > 0 ? b.hp / b.maxHp : 0;
    let m = b.evoPhaseMask || 0;
    if (hp <= 0.75) m |= 1;
    if (hp <= 0.5) m |= 2;
    if (hp <= 0.25) m |= 4;
    return m;
  }

  function healthThreshold(spec) {
    if (!spec.hp) return 0;
    return spec.hp;
  }

  function now(g) {
    return (g && isFinite(g.time)) ? g.time : 0;
  }

  function ready(g, b, spec) {
    if (spec.cycle > tierOf(b)) return false;
    const frac = b.maxHp > 0 ? b.hp / b.maxHp : 0;
    if (spec.hp && frac > spec.hp) return false;
    const used = b.evoUsed && b.evoUsed[spec.id];
    if (used !== undefined && now(g) - used < spec.cd) return false;
    return true;
  }

  function choose(g, b) {
    const p = target(g, b);
    if (!p) return null;
    const frac = b.maxHp > 0 ? b.hp / b.maxHp : 0;
    let list = [];
    for (const spec of b.evoMoves) {
      if (!ready(g, b, spec)) continue;
      let w = 1;
      if (spec.range === 'near') w = isNear(g, b, p) ? 2.2 : 0.35;
      else if (spec.range === 'far') w = isNear(g, b, p) ? 0.45 : 1.8;
      if (spec.hp) w *= 1.25;
      const recent = b.evoLast || [];
      if (recent.indexOf(spec.id) >= 0) w *= 0.18;
      if (b.evoComboLast && b.evoComboLast.indexOf(spec.id) === 0) w *= 0.15;
      if (w > 0) list.push({ spec: spec, w: w });
    }
    if (!list.length) return null;
    // Drop the last four attacks when there is anything else to use. At NG+1
    // there may be only one move, so the same move must remain available.
    const recentNow = b.evoLast || [];
    const fresh = list.filter(x => recentNow.indexOf(x.spec.id) < 0);
    if (fresh.length) list = fresh;
    let total = 0;
    for (const x of list) total += x.w;
    let r = Math.random() * total;
    for (const x of list) {
      if (r < x.w) return x.spec;
      r -= x.w;
    }
    return list[list.length - 1].spec;
  }

  function tellShape(g, b, spec, p) {
    const c = centre(p || { x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0 });
    const a = aim(b, p || b);
    const dist = Math.min(460, Math.max(30, Math.abs(c.x - (b.x + b.w / 2))));
    const shape = spec.tell || 'circle';
    const out = { shape: shape, x: c.x, y: c.y, ang: a, dist: dist, r: spec.radius || 28, points: [] };
    if (shape === 'rain' || shape === 'zone') {
      const n = Math.max(1, spec.count || 3);
      const lv = g.level;
      for (let k = 0; k < n; k++) {
        const spread = shape === 'rain' ? (lv.arenaW * 0.70) : 110;
        out.points.push({
          x: Math.max(lv.arenaStart + 24, Math.min(lv.width - 30, c.x + (k - (n - 1) / 2) * (spread / n))),
          y: g.level.groundY
        });
      }
    }
    if (shape === 'fan') {
      for (let k = 0; k < 3; k++) out.points.push({ a: a + (k - 1) * 0.20 });
    }
    if (shape === 'dash' || shape === 'line') out.len = spec.len || Math.min(420, dist + 90);
    return out;
  }

  function fx(g, b, o) {
    if (!b.ngFx) b.ngFx = [];
    b.ngFx.push(Object.assign({ life: 0.35, max: 0.35 }, o));
    if (b.ngFx.length > 18) b.ngFx.shift();
  }

  function hitBox(g, b, box, mult) {
    let hit = 0;
    if (typeof playersInHit !== 'function') return hit;
    for (const p of playersInHit(g, box)) {
      damagePlayer(g, b.dmg * (mult == null ? 1 : mult), b.x + b.w / 2, p);
      hit++;
    }
    return hit;
  }

  // A beam is a line, not its bounding box. Check the real line so the danger
  // mark and the damage area agree.
  function hitLine(g, b, x, y, ang, len, half, mult) {
    let hit = 0;
    const list = (typeof alivePlayers === 'function') ? alivePlayers(g) : [g.player];
    const ux = Math.cos(ang), uy = Math.sin(ang);
    for (const p of list) {
      if (!p || p.dead) continue;
      const c = centre(p);
      const along = Math.max(0, Math.min(len, (c.x - x) * ux + (c.y - y) * uy));
      const px = x + ux * along, py = y + uy * along;
      if (Math.hypot(c.x - px, c.y - py) > half + Math.max(p.w, p.h) * 0.42) continue;
      damagePlayer(g, b.dmg * (mult == null ? 1 : mult), x, p);
      hit++;
    }
    return hit;
  }

  function spawnFan(g, b, spec, p) {
    const n = Math.max(1, spec.count || 3);
    const base = aim(b, p);
    const speed = speedOf(b, spec);
    for (let k = 0; k < n; k++) {
      const a = base + (k - (n - 1) / 2) * (spec.spread || 0.18);
      if (typeof bossProj === 'function') bossProj(g, b, Math.cos(a) * speed, Math.sin(a) * speed, spec.r || 5, spec.dmg || 0.65, b.color, { solid: true, life: 4 });
      else if (typeof proj === 'function') proj(g, { x: b.x + b.w / 2, y: b.y + b.h / 2, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: spec.r || 5, dmg: b.dmg * (spec.dmg || 0.65), color: b.color, solid: true, life: 4 });
    }
  }

  function spawnRing(g, b, spec) {
    const n = Math.max(4, spec.count || 10);
    const speed = speedOf(b, spec, 165);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + b.anim;
      if (typeof bossProj === 'function') bossProj(g, b, Math.cos(a) * speed, Math.sin(a) * speed, spec.r || 4, spec.dmg || 0.60, b.color, { solid: true, life: 4 });
    }
  }

  function spawnField(g, b, spec, p) {
    const c = centre(p);
    const lv = g.level;
    const x = Math.max(lv.arenaStart + 20, Math.min(lv.width - 30, c.x));
    const y = lv.groundY - 8;
    if (typeof proj === 'function') {
      proj(g, {
        x: x, y: y, vx: 0, vy: 0, r: spec.radius || 34,
        dmg: b.dmg * (spec.dmg || 0.75), color: b.color, life: spec.life || 1.8,
        kind: 'field', solid: false, team: 'enemy'
      });
    }
    fx(g, b, { kind: 'zone', x: x, y: y, r: spec.radius || 34, color: b.color, life: 0.45, max: 0.45 });
  }

  function launch(g, b, spec, p) {
    const c = centre(p);
    const lv = g.level;
    b.ngHit = false;
    switch (spec.kind) {
      case 'fan':
        spawnFan(g, b, spec, p);
        break;
      case 'ring':
        spawnRing(g, b, spec);
        break;
      case 'field':
        spawnField(g, b, spec, p);
        break;
      case 'rain':
      case 'meteor': {
        const n = Math.max(1, spec.count || 3);
        for (let k = 0; k < n; k++) {
          const spread = spec.kind === 'rain' ? (lv.arenaW * 0.72) : 130;
          const x = Math.max(lv.arenaStart + 26, Math.min(lv.width - 30, c.x + (k - (n - 1) / 2) * (spread / Math.max(1, n))));
          if (typeof proj === 'function') {
            proj(g, {
              x: x, y: -12 - k * 20, vx: 0, vy: spec.speed || 245,
              r: spec.radius ? Math.min(10, spec.radius / 3) : 5,
              dmg: b.dmg * (spec.dmg || 0.55), color: b.color, life: 4.5,
              kind: spec.kind === 'meteor' ? 'meteor' : 'fall', solid: false, team: 'enemy'
            });
          }
          fx(g, b, { kind: 'fallmark', x: x, y: lv.groundY, r: spec.radius || 26, color: b.color, life: 0.55, max: 0.55 });
        }
        sfx('boss');
        break;
      }
      case 'dash': {
        b.vx = b.face * speedOf(b, spec, 430);
        if (b.flying) b.vy = Math.sin(aim(b, p)) * speedOf(b, spec, 430) * 0.35;
        sfx('swing');
        break;
      }
      case 'sweep': {
        const dirs = spec.count === 2 ? [-1, 1] : [b.face];
        for (const d of dirs) {
          if (typeof proj === 'function') proj(g, {
            x: b.x + b.w / 2, y: b.y + b.h - 10,
            vx: d * speedOf(b, spec, 240), vy: 0, r: 7,
            dmg: b.dmg * (spec.dmg || 0.65), color: b.color,
            life: 1.7, kind: 'wave', solid: true, team: 'enemy'
          });
        }
        fx(g, b, { kind: 'ground', x: b.x + b.w / 2, y: b.y + b.h, w: 110, color: b.color, life: 0.35, max: 0.35 });
        sfx('boss');
        break;
      }
      case 'quake': {
        for (const d of [-1, 1]) {
          if (typeof proj === 'function') proj(g, {
            x: b.x + b.w / 2, y: b.y + b.h - 10,
            vx: d * speedOf(b, spec, 210), vy: 0, r: 7,
            dmg: b.dmg * (spec.dmg || 0.65), color: b.color,
            life: 2, kind: 'wave', solid: true, team: 'enemy'
          });
        }
        g.shake = Math.max(g.shake || 0, 8);
        fx(g, b, { kind: 'quake', x: b.x + b.w / 2, y: b.y + b.h, r: 120, color: b.color, life: 0.45, max: 0.45 });
        sfx('boss');
        break;
      }
      case 'beam': {
        const a = b.ngTell && b.ngTell.ang != null ? b.ngTell.ang : aim(b, p);
        b.ngBeam = a;
        const len = (b.ngTell && b.ngTell.len) || spec.len || 460;
        hitLine(g, b, b.x + b.w / 2, b.y + b.h / 2, a, len, (spec.w || 24) / 2, spec.dmg || 0.8);
        fx(g, b, { kind: 'beam', x: b.x + b.w / 2, y: b.y + b.h / 2, ang: a, len: len, w: spec.w || 24, color: b.color, life: 0.34, max: 0.34 });
        sfx('cast');
        break;
      }
      case 'hook': {
        const c2 = centre(p);
        const a = aim(b, p);
        const dist = Math.abs(c2.x - (b.x + b.w / 2));
        fx(g, b, { kind: 'beam', x: b.x + b.w / 2, y: b.y + b.h / 2, ang: a, len: dist + 24, w: 9, color: b.color, life: 0.28, max: 0.28 });
        if (dist <= (spec.range || 300)) {
          const list = (typeof alivePlayers === 'function') ? alivePlayers(g) : [g.player];
          const ux = Math.cos(a), uy = Math.sin(a);
          for (const q of list) {
            if (!q || q.dead) continue;
            const qc = centre(q);
            const along = Math.max(0, Math.min(dist + 20, (qc.x - (b.x + b.w / 2)) * ux + (qc.y - (b.y + b.h / 2)) * uy));
            const px = (b.x + b.w / 2) + ux * along;
            const py = (b.y + b.h / 2) + uy * along;
            if (Math.hypot(qc.x - px, qc.y - py) > 24 + Math.max(q.w, q.h) * 0.42) continue;
            damagePlayer(g, b.dmg * (spec.dmg || 0.65), b.x + b.w / 2, q);
            if (spec.pull) {
              const nx = b.face > 0 ? b.x + b.w + 16 : b.x - 16 - q.w;
              q.x = Math.max(lv.arenaStart + 8, Math.min(lv.width - q.w - 12, nx));
              q.vx = 0;
            }
          }
        }
        sfx('swing');
        break;
      }
      case 'pillars': {
        const n = Math.max(1, spec.count || 3);
        for (let k = 0; k < n; k++) {
          const x = Math.max(lv.arenaStart + 24, Math.min(lv.width - 30, c.x + (k - (n - 1) / 2) * 54));
          if (typeof proj === 'function') proj(g, {
            x: x, y: lv.groundY - 6, vx: 0, vy: 0, r: Math.min(10, (spec.radius || 26) / 2),
            dmg: b.dmg * (spec.dmg || 0.70), color: b.color, life: 0.34,
            kind: 'pillar', solid: false, team: 'enemy'
          });
          fx(g, b, { kind: 'pillar', x: x, y: lv.groundY, r: spec.radius || 26, color: b.color, life: 0.4, max: 0.4 });
        }
        g.shake = Math.max(g.shake || 0, 6);
        sfx('boss');
        break;
      }
      case 'trap': {
        const n = Math.max(1, spec.count || 3);
        for (let k = 0; k < n; k++) {
          const x = Math.max(lv.arenaStart + 24, Math.min(lv.width - 30, c.x + (k - (n - 1) / 2) * 58));
          if (typeof proj === 'function') proj(g, {
            x: x, y: lv.groundY - 5, vx: 0, vy: 0, r: Math.min(9, (spec.radius || 18) / 2),
            dmg: b.dmg * (spec.dmg || 0.60), color: b.color, life: spec.life || 2.2,
            kind: 'mine', solid: false, team: 'enemy'
          });
          fx(g, b, { kind: 'mine', x: x, y: lv.groundY, r: spec.radius || 18, color: b.color, life: 0.5, max: 0.5 });
        }
        break;
      }
      case 'teleport': {
        const side = p.x + p.w / 2 < b.x + b.w / 2 ? 1 : -1;
        const nx = p.x + p.w / 2 + side * 42;
        b.x = Math.max(lv.arenaStart + 12, Math.min(lv.width - b.w - 12, nx - b.w / 2));
        b.y = Math.max(50, p.y + p.h - b.h);
        b.vx = 0;
        b.vy = 0;
        b.face = -side;
        spark(g, b.x + b.w / 2, b.y + b.h / 2, 18, b.color, 180, 0.5);
        fx(g, b, { kind: 'teleport', x: b.x + b.w / 2, y: b.y + b.h / 2, r: 38, color: b.color, life: 0.32, max: 0.32 });
        const hb = { x: b.face > 0 ? b.x + b.w - 4 : b.x - 42, y: b.y + 6, w: 46, h: b.h - 10 };
        hitBox(g, b, hb, spec.dmg || 0.8);
        sfx('swing');
        break;
      }
      case 'chain': {
        b.ngChain = [];
        const n = Math.max(1, spec.count || 3);
        for (let k = 0; k < n; k++) {
          const x = Math.max(lv.arenaStart + 24, Math.min(lv.width - 30, c.x + (k - (n - 1) / 2) * 62));
          b.ngChain.push({ x: x, y: lv.groundY, t: k * 0.12, done: false });
          fx(g, b, { kind: 'chainmark', x: x, y: lv.groundY, r: spec.radius || 26, color: b.color, life: 0.58, max: 0.58 });
        }
        sfx('cast');
        break;
      }
      case 'vortex': {
        for (const q of (typeof alivePlayers === 'function' ? alivePlayers(g) : [g.player])) {
          if (!q || q.dead) continue;
          const dx = (b.x + b.w / 2) - (q.x + q.w / 2);
          q.x += Math.sign(dx) * Math.min(52, Math.abs(dx) * 0.35);
          q.x = Math.max(lv.arenaStart + 8, Math.min(lv.width - q.w - 12, q.x));
        }
        hitBox(g, b, { x: b.x - (spec.radius || 90), y: b.y - 20, w: b.w + (spec.radius || 90) * 2, h: b.h + 40 }, spec.dmg || 0.5);
        g.shake = Math.max(g.shake || 0, 7);
        fx(g, b, { kind: 'vortex', x: b.x + b.w / 2, y: b.y + b.h / 2, r: spec.radius || 90, color: b.color, life: 0.5, max: 0.5 });
        sfx('boss');
        break;
      }
      case 'summon': {
        const n = Math.max(1, spec.count || 2);
        for (let k = 0; k < n; k++) {
          if (typeof createEnemy !== 'function') break;
          const e = createEnemy(k % 2 ? 'bat' : 'husk', b.x + (k - (n - 1) / 2) * 44, lv.groundY, b.level);
          e.state = 'idle';
          e.t = 0;
          g.enemies.push(e);
          spark(g, e.x + e.w / 2, e.y + e.h / 2, 12, b.color, 120, 0.5);
        }
        sfx('boss');
        break;
      }
      default:
        spawnFan(g, b, spec, p);
        break;
    }
  }

  function start(g, b, spec, p) {
    if (!spec) return false;
    b.ngMove = spec;
    b.ngTell = tellShape(g, b, spec, p || target(g, b));
    b.ngFx = [];
    b.ngStateTime = 0;
    b.ngHit = false;
    b.ngChain = null;
    b.evoChain = (b.evoChain || 0) + 1;
    b.evoLast = (b.evoLast || []).concat(spec.id).slice(-4);
    b.evoUsed = b.evoUsed || {};
    b.evoUsed[spec.id] = now(g);
    b.evoLastName = spec.id;
    b.face = sign((p ? p.x + p.w / 2 : b.x) - (b.x + b.w / 2));
    b.state = 'ng:tell';
    b.t = 0;
    b.dur = Math.max(0.5, (spec.tellT || 0.6) * (b.evoTheme ? b.evoTheme.tell : 1));
    b.cool = 0;
    b.vx = 0;
    b.vy = 0;
    b.did = false;
    b.fired = 0;
    return true;
  }

  function follow(g, b, spec) {
    const p = target(g, b);
    if (!p) return false;
    let name = spec.follow || FOLLOW[b.ai];
    const valid = VALID_FOLLOW[b.ai] || [];
    if (name && valid.indexOf(name) < 0) name = FOLLOW[b.ai];
    if (!name || valid.indexOf(name) < 0) return false;
    // A new attack can hand its opening to one original attack. The original
    // state machine then runs unchanged, including its own hitbox and recovery.
    b.next = name;
    b.state = 'tell';
    b.t = 0;
    b.dur = 0.34;
    b.did = false;
    b.fired = 0;
    b.cool = 0;
    b.ngTell = null;
    b.face = sign((p.x + p.w / 2) - (b.x + b.w / 2));
    b.evoChain = (b.evoChain || 0) + 1;
    return true;
  }

  function finish(g, b) {
    const spec = b.ngMove;
    b.vx = 0;
    b.vy = 0;
    const next = spec ? (spec.follow || FOLLOW[b.ai] || '') : '';
    const key = spec ? spec.id + '>' + next : '';
    if (spec && next && b.evoChain < 2 && b.evoComboLast !== key && Math.random() < 0.42) {
      b.evoComboLast = key;
      if (follow(g, b, spec)) return;
    }
    b.state = 'idle';
    b.t = 0;
    b.cool = 0.75 + Math.random() * 0.55;
    b.evoChain = 0;
    b.evoCool = Math.max(1.0, 2.6 - tierOf(b) * 0.06);
    b.ngMove = null;
    b.ngTell = null;
  }

  function step(g, b, dt) {
    b.ngStateTime = (b.ngStateTime || 0) + dt;
    if (b.state === 'ng:tell') {
      b.vx = 0;
      if (!b.flying) b.vy = Math.min(b.vy, 0);
      if (b.t >= b.dur) {
        b.state = 'ng:act';
        b.t = 0;
        b.ngStateTime = 0;
        b.did = false;
        b.fired = 0;
        const p = target(g, b);
        if (p) launch(g, b, b.ngMove, p);
      }
      return;
    }
    if (b.state === 'ng:act') {
      const spec = b.ngMove;
      if (!spec) { finish(g, b); return; }
      if (spec.kind === 'chain' && b.ngChain) {
        for (const c of b.ngChain) {
          if (c.done || b.t < c.t) continue;
          c.done = true;
          if (typeof playersInHit === 'function') {
            const box = { x: c.x - (spec.radius || 26), y: c.y - 90, w: (spec.radius || 26) * 2, h: 100 };
            hitBox(g, b, box, spec.dmg || 0.70);
          }
          fx(g, b, { kind: 'bolt', x: c.x, y: c.y, r: spec.radius || 26, color: b.color, life: 0.3, max: 0.3 });
          sfx('cast');
        }
      }
      if (spec.kind === 'dash') {
        const box = { x: b.x - 6, y: b.y + 4, w: b.w + 12, h: b.h - 6 };
        hitBox(g, b, box, spec.dmg || 0.8);
      }
      if (b.t >= (spec.act || 0.35)) {
        b.state = 'ng:rec';
        b.t = 0;
        b.dur = spec.rec || 0.55;
        b.vx *= 0.25;
        b.vy *= 0.25;
      }
      return;
    }
    if (b.state === 'ng:rec') {
      b.vx = approach(b.vx, 0, 700 * dt);
      if (b.t >= (b.dur || 0.55)) finish(g, b);
    }
  }

  function updatePhase(g, b) {
    const before = b.evoPhaseMask || 0;
    const after = phaseMask(b);
    b.evoPhaseMask = after;
    if (after === before) return;
    let shown = false;
    for (const m of (b.evoMoves || [])) {
      if (!m.hp) continue;
      const bit = m.hp === 0.75 ? 1 : m.hp === 0.5 ? 2 : 4;
      if ((after & bit) && !(before & bit) && m.cycle <= tierOf(b)) shown = true;
    }
    if (shown && typeof floatText === 'function') {
      floatText(g, b.x + b.w / 2, b.y - 16, 'PHASE', '#ffd76a', 9);
      if (typeof spark === 'function') spark(g, b.x + b.w / 2, b.y + b.h / 2, 18, b.color, 170, 0.55);
      if (typeof sfx === 'function') sfx('boss');
    }
  }

  function maybeStart(g, b) {
    if (!b.evoMoves || !b.evoMoves.length) return false;
    if (b.evoChain >= 2) {
      b.evoQueued = false;
      b.evoChain = 0;
      b.evoCool = Math.max(0.8, 2.0 - tierOf(b) * 0.04);
      return false;
    }
    const queued = !!b.evoQueued;
    if (!queued && b.evoCool > 0) return false;
    if (!queued && b.state !== 'idle') return false;
    const spec = choose(g, b);
    if (!spec) return false;
    const chance = queued ? 1 : Math.min(0.72, 0.38 + tierOf(b) * 0.018);
    if (!queued && Math.random() > chance) {
      b.evoCool = 0.6;
      return false;
    }
    b.evoQueued = false;
    b.ngMove = spec;
    start(g, b, spec, target(g, b));
    return true;
  }

  // ---------------------------------------------------------------- hooks
  const baseCreateBoss = createBoss;
  createBoss = function (def, level) {
    const b = baseCreateBoss.apply(this, arguments);
    if (!b) return b;
    // `campaign` is set by js/world.js on the thirteen main level bosses only.
    if (!b.campaign || !isCampaign(b)) return b;
    const row = BOSSES[b.level];
    if (!row) return b;
    b.evo = row;
    b.evoTier = tierOf(b);
    b.evoMoves = row.moves.filter(m => m.cycle <= b.evoTier);
    b.ngMoves = b.evoMoves.map(m => m.id);
    b.evoTheme = row.theme;
    b.evoCool = 1.2;
    b.evoUsed = {};
    b.evoLast = [];
    b.evoPhaseMask = phaseMask(b);
    b.evoChain = 0;
    b.evoQueued = false;
    b.evoComboLast = '';
    b.ngMove = null;
    b.ngTell = null;
    b.ngFx = [];
    return b;
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (!isCampaign(b) || b.state === 'intro') return baseUpdateBoss.apply(this, arguments);
    if (b.dead) return baseUpdateBoss.apply(this, arguments);
    if (!b.evo && !attach(b)) return baseUpdateBoss.apply(this, arguments);
    updatePhase(g, b);
    b.evoCool = Math.max(0, (b.evoCool || 0) - dt);
    const before = b.state;
    if (before === 'idle' || b.evoQueued) maybeStart(g, b);
    if (b.state && b.state.indexOf('ng:') === 0) step(g, b, dt);
    const out = baseUpdateBoss.apply(this, arguments);
    // An original recovery can hand straight into a new evolved attack. This
    // is the original -> new half of the combination system. Reset the short
    // chain at the same point, so a new -> original -> new sequence can end.
    if (before === 'rec' && b.state === 'idle') {
      if (b.evoChain >= 2) {
        // A new -> original combination has had its one follow-up. Stop here
        // and let the boss reset; never chain a third link.
        b.evoChain = 0;
        b.evoQueued = false;
        b.evoCool = Math.max(0.9, 2.2 - b.evoTier * 0.04);
      } else if (b.evoTier > 0 && !b.evoQueued && Math.random() < (0.09 + b.evoTier * 0.005)) {
        b.evoQueued = true;
        b.evoCool = 0;
      } else if (!b.evoQueued) {
        b.evoChain = 0;
      }
    }
    return out;
  };

  // ---------------------------------------------------------------- drawing
  function drawTell(g, b) {
    if (b.state !== 'ng:tell' || !b.ngTell || typeof ctx === 'undefined') return;
    const t = b.ngTell;
    const pulse = 0.45 + Math.sin((g.time || 0) * 12) * 0.18;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = b.color;
    ctx.fillStyle = b.color;
    ctx.lineWidth = 2;
    if (t.shape === 'line' || t.shape === 'dash') {
      const len = t.len || 300;
      const x2 = (b.x + b.w / 2) + Math.cos(t.ang) * len;
      const y2 = (b.y + b.h / 2) + Math.sin(t.ang) * len;
      ctx.globalAlpha = pulse * 0.25;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y + b.h / 2);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y + b.h / 2);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (t.shape === 'rain' || t.shape === 'zone') {
      for (const p of t.points) {
        ctx.globalAlpha = pulse * 0.18;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, t.r || 26, (t.r || 26) * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, t.r || 26, (t.r || 26) * 0.32, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (t.shape === 'fan') {
      for (const p of t.points) {
        ctx.globalAlpha = pulse * 0.8;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w / 2, b.y + b.h / 2);
        ctx.lineTo(b.x + b.w / 2 + Math.cos(p.a) * 260, b.y + b.h / 2 + Math.sin(p.a) * 260);
        ctx.stroke();
      }
    } else if (t.shape === 'ring') {
      ctx.globalAlpha = pulse * 0.7;
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, b.y + b.h / 2, Math.max(28, t.r || 80), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.globalAlpha = pulse * 0.16;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r || 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r || 30, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFx(g, b) {
    if (!b.ngFx || !b.ngFx.length || typeof ctx === 'undefined') return;
    for (const f of b.ngFx) {
      const k = Math.max(0, f.life / (f.max || 0.35));
      ctx.save();
      ctx.globalAlpha = k * 0.75;
      ctx.strokeStyle = f.color || b.color;
      ctx.fillStyle = f.color || b.color;
      ctx.lineWidth = 2;
      if (f.kind === 'beam') {
        ctx.globalAlpha = k * 0.28;
        ctx.lineWidth = (f.w || 24) * 0.8;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x + Math.cos(f.ang) * f.len, f.y + Math.sin(f.ang) * f.len);
        ctx.stroke();
      } else if (f.kind === 'zone' || f.kind === 'fallmark' || f.kind === 'mine' || f.kind === 'chainmark') {
        ctx.beginPath();
        ctx.ellipse(f.x, f.y, f.r || 26, (f.r || 26) * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'pillar' || f.kind === 'bolt') {
        ctx.globalAlpha = k * 0.5;
        ctx.fillRect(f.x - 3, f.y - 110, 6, 110);
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r || 26, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'vortex') {
        ctx.globalAlpha = k * 0.35;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r || 90, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r || 30, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  const baseDrawBoss = (typeof drawBoss === 'function') ? drawBoss : null;
  if (baseDrawBoss) {
    drawBoss = function (g, b) {
      const out = baseDrawBoss.apply(this, arguments);
      if (!isCampaign(b) || (!b.evo && !attach(b))) return out;
      drawTell(g, b);
      drawFx(g, b);
      return out;
    };
  }

  function tickFx(g, b, dt) {
    if (!b.ngFx || !b.ngFx.length) return;
    for (const f of b.ngFx) f.life -= dt;
    b.ngFx = b.ngFx.filter(f => f.life > 0);
  }

  // The outer update has to age the visual marks too; the drawing layer must
  // never own game time.
  const baseUpdateForFx = updateBoss;
  updateBoss = function (g, b, dt) {
    if (isCampaign(b) && b.evo) tickFx(g, b, dt);
    return baseUpdateForFx.apply(this, arguments);
  };

  window.__bossEvo = {
    maxTier: MAX_TIER,
    bosses: BOSSES,
    rows: BOSSES,
    isCampaign: isCampaign,
    tierOf: tierOf,
    movesFor: (level, tier) => {
      const row = BOSSES[level];
      if (!row) return [];
      return row.moves.filter(m => m.cycle <= Math.max(0, Math.min(MAX_TIER, tier | 0))).map(m => m.name);
    },
    spec: (level, id) => {
      const row = BOSSES[level];
      return row ? row.moves.find(m => m.id === id) || null : null;
    },
    ready: (g, b, id) => {
      if (!isCampaign(b)) return false;
      const spec = (b.evoMoves || []).find(m => m.id === id);
      return !!(spec && ready(g, b, spec));
    },
    available: (g, b) => {
      if (!isCampaign(b)) return [];
      return (b.evoMoves || []).filter(m => ready(g, b, m)).map(m => m.id);
    },
    choose: (g, b) => {
      const spec = choose(g, b);
      return spec ? spec.id : null;
    },
    force: (g, b, id) => {
      if (!isCampaign(b)) return false;
      const spec = (b.evoMoves || []).find(m => m.id === id) || (b.evo && b.evo.moves.find(m => m.id === id));
      if (!spec) return false;
      start(g, b, spec, target(g, b));
      return true;
    },
    finish: (g, b) => finish(g, b),
    active: () => !!(GAME && GAME.boss && isCampaign(GAME.boss)),
    get phase() { return GAME && GAME.boss ? (GAME.boss.evoPhaseMask || 0) : 0; }
  };
})();
