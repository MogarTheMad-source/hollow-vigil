/* Hollow Vigil: the insides of the Game Boy world.
   Every building the small machine shows can be walked into. Each one is a
   small room with its own shape, its own people and its own job: a place to
   heal, a place to spend, a place to learn, a home, and a mat to train on.

   The lead file (js/gameboy.js) owns the tile helpers and the scripts. This
   file returns plain map data, so it can be built and checked on its own.

     window.__GBMAPS = { center, shop, lab, house, house2, dojo }
     builder(h) -> { w, h, t, name, id, purpose, spawn, exit, npcs, items }

   h = { grid(w, h, ch), put(m, x, y, ch), fill(m, x, y, w, h, ch), border(m, ch) }

   Tiles used here:
     'B'  a cut stone wall (solid)
     '='  a worn stone floor
     '.'  a grass floor with tufts
     'c'  a dark stone / mat (walkable)
     '~'  water (solid)
     'R'  a rock or crystal (solid)
     'D'  the door back outside (solid, used from the tile above it) */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  // a room of floor, walled in cut stone, with one door in the bottom wall
  function room(h, w, hh, name, id, purpose, floor) {
    const m = h.grid(w, hh, floor || '=');
    h.border(m, 'B');
    m.id = id;
    m.name = name;
    m.purpose = purpose;
    const dx = Math.floor(w / 2);
    h.put(m, dx, hh - 1, 'D');
    m.exit = { tx: dx, ty: hh - 1 };
    m.spawn = { tx: dx, ty: hh - 2 };
    m.npcs = [];
    m.items = [];
    return m;
  }

  function person(m, role, name, tx, ty, dir) {
    m.npcs.push({ role: role, name: name, tx: tx, ty: ty, dir: dir || 'down' });
    return m;
  }

  function sign(m, tx, ty, msg) {
    m.items.push({ role: 'sign', kind: 'sign', tx: tx, ty: ty, msg: msg });
    return m;
  }

  // ------------------------------------------------------------ creature center
  // The first stop for every new keeper: a clean room, a long counter, a nurse
  // who mends the whole team for nothing, and benches to wait on.
  function center(h) {
    const m = room(h, 14, 9, 'MOSSBELL CREATURE CENTER', 'center', 'HEALS THE WHOLE TEAM', '=');
    h.fill(m, 5, 4, 2, 1, 'B');
    h.fill(m, 8, 4, 2, 1, 'B');
    h.put(m, 2, 2, '~');
    h.put(m, 3, 2, '~');
    h.fill(m, 3, 6, 2, 1, 'c');
    h.fill(m, 9, 6, 2, 1, 'c');
    h.put(m, 11, 2, '.');
    h.put(m, 11, 3, '.');
    person(m, 'nurse', 'NURSE MALLOW', 7, 3, 'down');
    sign(m, 2, 5, 'THE NURSE MENDS EVERY CREATURE YOU CARRY. IT COSTS NOTHING.');
    sign(m, 11, 5, 'A CREATURE WITH NO HEALTH CANNOT FIGHT. COME BACK OFTEN.');
    return m;
  }

  // ------------------------------------------------------------ shop
  // A long counter, shelves of stock, and a clerk with no interest in haggling.
  function shop(h) {
    const m = room(h, 15, 9, 'THE TIN LANTERN', 'shop', 'SELLS ORBS AND POTIONS', '=');
    h.fill(m, 5, 4, 2, 1, 'B');
    h.fill(m, 8, 4, 2, 1, 'B');
    h.fill(m, 2, 2, 2, 1, 'B');
    h.fill(m, 11, 2, 2, 1, 'B');
    h.put(m, 2, 6, 'B');
    h.put(m, 12, 6, 'B');
    h.put(m, 4, 2, '.');
    h.put(m, 10, 2, '.');
    person(m, 'clerk', 'CLERK FENN', 7, 3, 'down');
    sign(m, 3, 6, 'ORBS AND POTIONS SOLD HERE. GOLD ONLY. NO BROWSING FOREVER.');
    sign(m, 11, 7, 'NO REFUNDS. THE CLERK IS WATCHING YOU ANYWAY.');
    return m;
  }

  // ------------------------------------------------------------ research lab
  // Machines on the back wall, crystals in the corners, and a professor who
  // talks about evolution before he talks about anything else.
  function lab(h) {
    const m = room(h, 16, 9, 'ALDER RESEARCH LAB', 'lab', 'TEACHES EVOLUTION AND HABITATS', '=');
    h.fill(m, 2, 2, 3, 1, 'B');
    h.fill(m, 11, 2, 3, 1, 'B');
    h.put(m, 2, 5, 'R');
    h.put(m, 3, 5, 'R');
    h.put(m, 12, 5, 'R');
    h.put(m, 13, 5, 'R');
    h.put(m, 1, 6, '.');
    h.put(m, 14, 6, '.');
    person(m, 'prof', 'PROFESSOR ALDER', 8, 3, 'down');
    sign(m, 6, 5, 'EVOLUTION: MOST CREATURES CHANGE FORM AS THEY GROW. SOME NEED A STONE.');
    sign(m, 12, 7, 'HABITATS: FOREST, CAVE, MOUNTAIN, WATER, RUINS. EACH HOLDS ITS OWN.');
    return m;
  }

  // ------------------------------------------------------------ a home
  function house(h) {
    const m = room(h, 13, 9, 'A WARM HOUSE', 'house', 'TALK, A CLUE, A SMALL GIFT', '.');
    h.fill(m, 4, 4, 5, 2, '=');
    h.fill(m, 6, 1, 1, 2, 'B');
    h.fill(m, 10, 2, 2, 1, 'B');
    h.put(m, 2, 2, '.');
    h.put(m, 11, 5, '.');
    person(m, 'keeper', 'WREN THE KEEPER', 3, 3, 'right');
    person(m, 'kid', 'TAMSIN', 8, 6, 'up');
    sign(m, 10, 6, 'A NOTE: THE GRUNT FEARS ANYTHING THAT SPARKS. CARRY ONE.');
    return m;
  }

  // ------------------------------------------------------------ a second home
  function house2(h) {
    const m = room(h, 13, 8, 'THE ELDER COTTAGE', 'house2', 'AN OLD STORY ABOUT THE MOUNTAIN', '.');
    h.fill(m, 4, 3, 4, 2, '=');
    h.put(m, 2, 4, 'B');
    h.put(m, 10, 4, 'B');
    h.put(m, 2, 2, '.');
    h.put(m, 9, 2, '.');
    person(m, 'npc', 'OLD MERROW', 7, 3, 'down');
    sign(m, 9, 6, 'CHALK ON THE WALL: THE MOUNTAIN KEEPS THE RARE ONES. GO UP, NOT DOWN.');
    return m;
  }

  // ------------------------------------------------------------ training dojo
  // A mat, two dummies, and a trainer who will fight all day for free.
  function dojo(h) {
    const m = room(h, 15, 10, 'THE MAT DOJO', 'dojo', 'FREE CREATURE TRAINING', '=');
    h.fill(m, 2, 3, 11, 5, 'c');
    h.put(m, 3, 2, 'B');
    h.put(m, 11, 2, 'B');
    h.put(m, 1, 1, 'R');
    h.put(m, 13, 1, 'R');
    h.put(m, 1, 8, 'R');
    h.put(m, 13, 8, 'R');
    person(m, 'trainer', 'DOJO MASTER IRI', 7, 2, 'down');
    sign(m, 2, 8, 'TRAINING IS FREE. NO GOLD. NO RECORDS. ONLY SWEAT.');
    sign(m, 12, 8, 'THE DUMMIES DO NOT HIT BACK. YOU WILL.');
    return m;
  }

  // ------------------------------------------------------------ link station
  // The little room that explains the door between the two worlds. The keeper
  // mends a team and points a keeper back to the pause screen.
  function link(h) {
    const m = room(h, 15, 9, 'THE LINK STATION', 'link', 'TRAVEL BETWEEN THE WORLDS', '=');
    h.fill(m, 2, 2, 3, 1, 'B');
    h.fill(m, 10, 2, 3, 1, 'B');
    h.put(m, 2, 2, 'R');
    h.put(m, 12, 2, 'R');
    h.put(m, 4, 5, '.');
    h.put(m, 10, 5, '.');
    h.fill(m, 6, 5, 3, 1, 'c');
    person(m, 'nurse', 'KEEPER VALE', 7, 3, 'down');
    sign(m, 3, 6, 'THE LINK STATION. THE GAME BOY ANSWERS TO THE PAUSE SCREEN ONCE THE CINDER GRUNT FALLS.');
    sign(m, 11, 6, 'EVERY CREATURE IS KEPT HERE. ITS LEVEL AND ITS EXPERIENCE STAY WITH IT.');
    return m;
  }

  window.__GBMAPS = {
    center: center,
    shop: shop,
    lab: lab,
    house: house,
    house2: house2,
    dojo: dojo,
    link: link,
    ids: ['center', 'shop', 'lab', 'house', 'house2', 'dojo', 'link']
  };
})();
