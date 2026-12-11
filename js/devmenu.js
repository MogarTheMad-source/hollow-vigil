/* Hollow Vigil: developer event testing menu.
   Hidden from players. It lists every event, optional boss, alternate world
   and side quest. It triggers them directly, without touching the normal
   random rolls. Test actions use a separate save and a snapshot of the
   permanent stores, so a normal run is never overwritten.

   Open it with Ctrl+Shift+D, LB+RB+Start on a pad, or five quick taps in the
   top-left corner of the screen. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;

  const DEV_SAVE = 'hv-dev-save-v1';
  const BACKUP = 'hv-dev-backup-v1';
  const ACTIONS = ['RUN', 'AGAIN', 'EXIT', 'REWARD', 'JOURNAL', 'ALLY', 'SAVE', 'LOAD', 'RESET'];
  const SKIP = {
    __dev: 1, __devEvents: 1, __save: 1, __journal: 1, __helmets: 1, __runs: 1,
    __pad: 1, __padmap: 1, __packs: 1, __shop: 1, __tuning: 1, __backdrop: 1,
    __theme: 1, __quips: 1, __spells: 1, __summon: 1, __hz: 1, __coop: 1,
    __items: 1, __boss: 1, __level: 1
  };
  // Modules that are systems, not events: the Keep is the campaign hub and
  // NG+ is a run modifier. scan() must never list either as an event.
  const NOT_EVENTS = { __keep: 1, __ng: 1 };

  const REG = [];
  let open = false;
  let returnMode = 'title';
  let sel = 0;
  let act = 0;
  let scroll = 0;
  let saved = null;
  let backup = null;
  let padHeld = false;
  let skip = 0;
  let taps = [];
  let lastTap = 0;
  let kidnapTurn = 0;

  function ls() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function register(def) {
    if (!def || !def.id) return false;
    if (REG.some(e => e.id === def.id)) return false;
    REG.push(def);
    return true;
  }

  function api(name) {
    return (typeof window !== 'undefined' && window[name]) || null;
  }

  function chanceText(e) {
    let c = e.chance;
    if (typeof c === 'function') { try { c = c(); } catch (err) { c = null; } }
    if (typeof c === 'number') {
      const pct = c * 100;
      return (pct < 1 ? Math.round(pct * 10) / 10 : Math.round(pct)) + '%';
    }
    if (typeof c === 'string') return c;
    return '—';
  }

  function statusOf(e) {
    try { return e.status ? e.status() : '—'; } catch (err) { return '—'; }
  }

  function journalIds(e) {
    const out = [];
    const j = api('__journal');
    if (!j || !j.entries) return out;
    for (const en of j.entries) {
      if (String(en.check).indexOf(e.api) >= 0) out.push(en.id);
    }
    return out;
  }

  function toArena() {
    const g = GAME;
    if (!g || !g.level || !g.player) return;
    const a = typeof g.level.arenaStart === 'number' ? g.level.arenaStart : Math.max(0, g.level.width - 520);
    g.player.x = a + 90;
    g.player.y = g.level.groundY - 30;
    g.player.vx = 0;
    g.player.vy = 0;
  }

  // ---------------------------------------------------------------- the list
  // Every current event is registered here. A future event can call
  // window.__devEvents.register({...}) or simply expose window.__name with an
  // enter/start function; scan() adds it automatically.
  const EVENTS = [
    {
      id: 'concert', name: 'The Last Show on Earth', kind: 'EVENT', api: '__secret',
      desc: 'The stair down to a punk show. The crowd, the stage and the sound are the real room.',
      enter: () => api('__secret').enterKind('concert'), exit: () => api('__secret').leave(),
      status: () => (api('__concert') && api('__concert').active) ? 'AT THE SHOW' : 'idle',
      chance: '1% ROOM'
    },
    {
      id: 'fnaf', name: 'The Old Pizzeria', kind: 'EVENT', api: '__secret',
      desc: 'The hidden room behind the door. The animatronics and the office are the real room.',
      enter: () => api('__secret').enterKind('fnaf'), exit: () => api('__secret').leave(),
      status: () => (api('__fnaf') && api('__fnaf').active) ? 'IN THE OFFICE' : 'idle',
      chance: '1% ROOM'
    },
    {
      id: 'lunar', name: 'Lunar Cheese Crisis', kind: 'EVENT', api: '__lunar', enable: '__secret',
      desc: 'A lunar lander parks on one campaign level in a hundred thousand. The Moon, the cheese, the luchadores and Rey Mysterio are real.',
      enter: () => api('__lunar').enter(), exit: () => api('__secret').leave(),
      status: () => (api('__lunar') && api('__lunar').active) ? 'ON THE MOON' : 'idle',
      chance: '0.001% LEVEL'
    },
    {
      id: 'mirror', name: 'The Other Knight', kind: 'EVENT', api: '__mirror', enable: '__secret',
      desc: 'The standing mirror room, opened by its own door. The reflection moves on its own.',
      enter: () => api('__secret').enterKind('mirror'), exit: () => api('__secret').leave(),
      status: () => (api('__mirror') && api('__mirror').active) ? 'AT THE MIRROR' : 'idle',
      chance: '0.5% ROOM',
      reward: () => api('__mirror').give()
    },
    {
      id: 'ghost', name: 'The Lonely Ghost', kind: 'EVENT', api: '__ghost', enable: '__secret',
      desc: 'The forgotten room with the dying fire, opened by its own door.',
      enter: () => api('__secret').enterKind('ghost'), exit: () => api('__secret').leave(),
      status: () => (api('__ghost') && api('__ghost').active) ? 'WITH THE GHOST' : 'idle',
      chance: '1% ROOM',
      reward: () => api('__ghost').give()
    },
    {
      id: 'rift', name: 'The Rift', kind: 'WORLD', api: '__rift',
      desc: 'Zombies tear through the level. Kill them all for the Hollow Shotgun.',
      enter: () => api('__rift').start(), exit: () => api('__rift').leave(),
      status: () => api('__rift').active ? 'ACTIVE' : 'idle', chance: 0.15
    },
    {
      id: 'past', name: 'The Past', kind: 'WORLD', api: '__past',
      desc: 'A car, then dinosaurs. Survive the T-Rex for the Tyrant Helm.',
      enter: () => api('__past').start(), exit: () => api('__past').leave(),
      status: () => api('__past').active ? 'ACTIVE' : 'idle', chance: 0.10
    },
    {
      id: 'hunter', name: 'The Hunter', kind: 'WORLD', api: '__hunter',
      desc: 'A silver machine walks through bullets. Kill it for the Sawed-Off.',
      enter: () => api('__hunter').start(), exit: () => api('__hunter').leave(),
      status: () => api('__hunter').active ? 'ACTIVE' : 'idle', chance: 0.01
    },
    {
      id: 'pirates', name: 'Pirate Raid', kind: 'WORLD', api: '__pirates',
      desc: 'Blackbeard takes the deck. Beat him for gold and the pirate helm.',
      enter: () => api('__pirates').start(), exit: () => api('__pirates').leave(),
      status: () => api('__pirates').active ? 'ACTIVE' : 'idle', chance: 0.10
    },
    {
      id: 'hell', name: 'Hell Gate', kind: 'WORLD', api: '__hell',
      desc: 'A red portal. The Hell Warden guards the way back.',
      enter: () => api('__hell').enter(), exit: () => api('__hell').leave(),
      status: () => api('__hell').active ? 'ACTIVE' : 'idle', chance: 0.01
    },
    {
      id: 'dragon', name: "Dragon's Hoard", kind: 'WORLD', api: '__dragon',
      desc: 'A world of gold inside a chest. The dragon can become a friend.',
      enter: () => api('__dragon').enter(), exit: () => api('__dragon').leave(),
      status: () => api('__dragon').active ? 'ACTIVE' : 'idle', chance: 0.05,
      companion: () => api('__dragon').summon()
    },
    {
      id: 'west', name: 'The Old West', kind: 'WORLD', api: '__west',
      desc: 'Billy the Kid and Doc Holliday. Talk to the Doc, then win.',
      enter: () => api('__west').start(), exit: () => api('__west').leave(),
      status: () => api('__west').active ? 'ACTIVE' : 'idle', chance: 0.03,
      companion: () => api('__west').talk()
    },
    {
      id: 'ufo', name: 'UFO Crash', kind: 'WORLD', api: '__ufo',
      desc: 'A crashed ship and an alien queen. The laser blade is the prize.',
      enter: () => api('__ufo').enter(), exit: () => api('__ufo').leave(),
      status: () => api('__ufo').active ? 'ACTIVE' : 'idle', chance: 0.01
    },
    {
      id: 'sea', name: 'The Sunken Sea', kind: 'WORLD', api: '__sea',
      desc: 'A drowned kingdom. Aquaman holds the trident.',
      enter: () => api('__sea').enter(), exit: () => api('__sea').leave(),
      status: () => api('__sea').active ? 'ACTIVE' : 'idle', chance: 0.01
    },
    {
      id: 'gb', name: 'The Game Boy', kind: 'WORLD', api: '__gb',
      desc: 'A small machine with a green world. Catch creatures and beat the gym.',
      enter: () => api('__gb').enter(), exit: () => api('__gb').leave(),
      status: () => api('__gb').active ? 'ACTIVE' : 'idle', chance: 0.01,
      reward: () => api('__gb').starter(),
      companion: () => api('__gb').summon()
    },
    {
      id: 'secret', name: 'Secret Room', kind: 'WORLD', api: '__secret',
      desc: 'A hidden door and a merchant. Buy the chest, take the advice.',
      enter: () => api('__secret').enterKind('ordinary'), exit: () => api('__secret').leave(),
      status: () => api('__secret').active ? 'ACTIVE' : 'idle', chance: 0.45,
      reward: () => api('__secret').open()
    },
    {
      id: 'temple', name: 'The Temple Trap', kind: 'EVENT', api: '__temple',
      desc: 'An old stone door and a corridor with a boulder in it. Run, and the card of the dead is yours.',
      enter: () => api('__temple').start(), exit: () => api('__temple').leave(),
      status: () => {
        const s = api('__temple');
        if (!s) return '—';
        if (!s.active) return s.done ? 'DONE' : 'idle';
        return s.phase === 'chase' ? 'THE BOULDER IS COMING' : s.phase === 'cine' ? 'ESCAPED' : 'INSIDE';
      },
      chance: 0.01,
      reward: () => api('__temple').giveCard()
    },
    {
      id: 'kidnap', name: 'The Kidnapping', kind: 'EVENT', api: '__kidnap',
      desc: 'The scheduler that takes the knight to the UFO, the pirates or the past. It arms a real kidnap and skips the walk-up wait.',
      enter: () => {
        const k = api('__kidnap');
        if (!k) return false;
        const ids = ['ufo', 'pirates', 'past'];
        const next = ids[kidnapTurn++ % ids.length];
        if (k.arm(next) !== true) return false;
        if (!k.pending) return false;      // deferred: the moment is not safe
        return k.hurry() !== false;
      },
      exit: () => { const k = api('__kidnap'); if (k) k.cancel(); },
      status: () => {
        const k = api('__kidnap');
        if (!k) return '—';
        if (k.active) return 'IN ' + String(k.active).toUpperCase();
        return k.pending ? 'QUEUED ' + String(k.pending.id).toUpperCase() : 'idle';
      },
      chance: '1% / 10% / 10%'
    },
    {
      id: 'poker', name: 'The Skeleton Poker Game', kind: 'EVENT', api: '__poker', enable: '__secret',
      desc: 'A hidden room with four dead gamblers. One free hand of five-card draw.',
      enter: () => api('__poker').start(), exit: () => api('__poker').stop(),
      status: () => (api('__poker') && api('__poker').active) ? 'AT THE TABLE' : 'idle',
      chance: '1% ROOM'
    },
    {
      id: 'devroom', name: "The Developer's Room", kind: 'EVENT', api: '__devroom', enable: '__secret',
      desc: 'The back stage of the world. Floating objects, unfinished creatures and a fish.',
      enter: () => api('__devroom').start(), exit: () => api('__devroom').stop(),
      status: () => (api('__devroom') && api('__devroom').active) ? 'IN THE BACK STAGE' : 'idle',
      chance: '0.1% ROOM'
    },
    {
      id: 'fortune', name: 'The Fortune Teller', kind: 'EVENT', api: '__fortune', enable: '__secret',
      desc: 'A round chamber, a crystal ball and a hooded figure. Past, present, future.',
      enter: () => api('__fortune').start(), exit: () => api('__fortune').stop(),
      status: () => (api('__fortune') && api('__fortune').active) ? 'AT THE TABLE' : 'idle',
      chance: '1% ROOM'
    },
    {
      id: 'disco', name: 'The Undead Disco', kind: 'EVENT', api: '__disco', enable: '__secret',
      desc: 'A cellar nightclub full of dancing skeletons. Dance, talk, take the crown.',
      enter: () => api('__disco').start(), exit: () => api('__disco').stop(),
      status: () => (api('__disco') && api('__disco').active) ? 'IN THE DISCO' : 'idle',
      chance: '0.5% ROOM'
    },
    {
      id: 'aquarium', name: 'The Underground Aquarium', kind: 'EVENT', api: '__aquarium', enable: '__secret',
      desc: 'A hidden hall of tanks and strange fish. One of them can come along.',
      enter: () => api('__aquarium').start(), exit: () => api('__aquarium').stop(),
      status: () => (api('__aquarium') && api('__aquarium').active) ? 'IN THE TANKS' : 'idle',
      chance: '1% ROOM',
      reward: () => api('__aquarium').unlock()
    },
    {
      id: 'bride', name: 'The Bride Quest', kind: 'QUEST', api: '__bride',
      desc: 'Meet the Bride, then fight her five vipers. The katana is the prize.',
      enter: () => api('__bride').meet(), exit: () => api('__bride').leave(),
      status: () => api('__bride').active ? 'ACTIVE' : (api('__bride').done ? 'DONE' : 'idle'),
      chance: 0.01,
      reward: () => api('__bride').giveKatana(),
      companion: () => api('__bride').setCompanion(true)
    },
    {
      id: 'mimic', name: 'The Mimic Chest', kind: 'EVENT', api: '__mimic',
      desc: 'A chest with no owner follows the knight in the real level. The king it becomes is the boss entry.',
      enter: () => api('__mimic').place(), exit: () => api('__mimic').clear(),
      status: () => {
        const m = api('__mimic');
        if (!m) return '—';
        if (m.active) return 'ACTIVE';
        return m.stage && m.stage !== 'none' ? m.stage.toUpperCase() : 'idle';
      }, chance: 0.01,
      reward: () => api('__mimic').open(),
      companion: () => api('__mimic').unlockPal()
    },
    {
      id: 'giant', name: 'The Ancient Giant', kind: 'EVENT', api: '__giant',
      desc: 'A dormant mound in the real level. Walk up and disturb it to start the fight. The boss entry starts the fight at once.',
      enter: () => api('__giant').place(),
      exit: () => api('__giant').clear(),
      status: () => api('__giant').stage !== 'none' ? api('__giant').stage.toUpperCase() : 'idle',
      chance: 0.01,
      reward: () => api('__giant').collect()
    },
    {
      id: 'kraken', name: 'The Kraken Storm', kind: 'EVENT', api: '__kraken',
      desc: 'The sea stands up. Survive the storm, then cut the Kraken.',
      enter: () => api('__kraken').enter(), exit: () => api('__kraken').leave(),
      status: () => api('__kraken').active ? 'ACTIVE' : 'idle', chance: 0.01,
      reward: () => api('__kraken').take()
    },
    {
      id: 'pelican', name: 'The Pelican', kind: 'EVENT', api: '__pelican',
      desc: 'A flying metal carriage. Defend the ship with Master Chief.',
      enter: () => { api('__pelican').start(); api('__pelican').enter(); },
      exit: () => api('__pelican').leave(),
      status: () => api('__pelican').active ? 'ACTIVE' : 'idle', chance: 0.01,
      companion: () => api('__pelican').toggleChief()
    },
    {
      id: 'clover', name: 'The Clover King', kind: 'EVENT', api: '__clover',
      desc: 'A rainbow, a pot of gold, and a king with a crown.',
      enter: () => api('__clover').start(), exit: () => api('__clover').leave(),
      status: () => api('__clover').active ? 'ACTIVE' : 'idle', chance: 0.01,
      reward: () => api('__clover').reward(),
      companion: () => api('__clover').givePal(true)
    },
    {
      id: 'fish', name: 'The Diplomatic Fish', kind: 'EVENT', api: '__fish',
      desc: 'A calm stranger on the road and a fish that opens a talk with a campaign boss.',
      enter: () => api('__fish').start(), exit: () => api('__fish').leave(),
      status: () => {
        const f = api('__fish');
        if (!f) return '—';
        if (f.talking) return 'TALKING';
        return f.stranger ? 'ON THE ROAD' : 'idle';
      },
      chance: 0.001,
      reward: () => api('__fish').give()
    },
    {
      id: 'pizza', name: 'Pizza Delivery', kind: 'EVENT', api: '__pizza',
      desc: 'A delivery that turns into a weapon pick. The pie is the prize.',
      enter: () => api('__pizza').start(), exit: () => api('__pizza').leave(),
      status: () => (api('__pizza') && api('__pizza').active) ? 'ON THE RUN' : 'idle',
      chance: 0.01
    },
    {
      id: 'wasteland', name: 'The Wasteland', kind: 'WORLD', api: '__wasteland',
      desc: 'A dead world of raiders and their king. The armor is the prize.',
      enter: () => api('__wasteland').enter(), exit: () => api('__wasteland').leave(),
      status: () => (api('__wasteland') && api('__wasteland').active) ? 'ACTIVE' : 'idle',
      chance: 0.01
    },
    {
      id: 'bard', name: 'The Skeleton Bard', kind: 'EVENT', api: '__bard',
      desc: 'A skeleton with a lute joins a boss fight. He plays for the fight, and for the death.',
      enter: () => api('__bard').start(), exit: () => api('__bard').stop(),
      status: () => {
        const b = api('__bard');
        if (!b) return '—';
        if (b.active) return 'PLAYING';
        return b.seen ? 'SEEN' : 'idle';
      },
      chance: 0.01
    },
    {
      id: 'dragonball', name: 'The Saiyan Crater', kind: 'WORLD', api: '__dragonball',
      desc: 'A tear in the air, a crater, and a man with a tail. Goku and Piccolo are here. So is Raditz.',
      enter: () => api('__dragonball').start(), exit: () => api('__dragonball').leave(),
      status: () => (api('__dragonball') && api('__dragonball').active) ? 'IN THE CRATER' : 'idle',
      chance: 0.01,
      reward: () => api('__dragonball').give()
    },
    {
      id: 'frieza', name: 'The Tyrant Arrives', kind: 'WORLD', api: '__dragonball',
      desc: 'The orb calls something down. Frieza comes for the Dragon Ball, and Goku comes for the fight.',
      enter: () => api('__dragonball').startFrieza(), exit: () => api('__dragonball').leave(),
      status: () => (api('__dragonball') && api('__dragonball').active) ? 'THE TYRANT IS HERE' : 'idle',
      chance: 1,
      reward: () => api('__dragonball').learn()
    },
    {
      id: 'frieza3', name: 'The Last Chase', kind: 'WORLD', api: '__dragonball',
      desc: 'Frieza keeps the ball and the cold. Goku returns for one last fight, and the saga ends here.',
      enter: () => api('__dragonball').startFrieza3(), exit: () => api('__dragonball').leave(),
      status: () => (api('__dragonball') && api('__dragonball').active) ? 'THE LAST CHASE' : 'idle',
      chance: 1,
      reward: () => api('__dragonball').learnGalick()
    },
    {
      id: 'heaven', name: 'Heaven', kind: 'WORLD', api: '__heaven',
      desc: 'A quiet sanctuary above the clouds. Three trials, then a blessing.',
      enter: () => api('__heaven').enter(), exit: () => api('__heaven').leave(),
      status: () => {
        const h = api('__heaven');
        if (!h) return '—';
        if (!h.active) return 'idle';
        if (h.completed) return 'COMPLETE';
        return 'TRIALS ' + h.solved.filter(Boolean).length + '/3';
      },
      chance: '0.5% DEATH',
      reward: () => api('__heaven').giveRelic()
    },
    {
      id: 'valhalla', name: 'Valhalla', kind: 'WORLD', api: '__valhalla',
      desc: 'The hall of the slain. Thor and Odin wait. The Winged Helm is here.',
      enter: () => api('__valhalla').enter(), exit: () => api('__valhalla').leave(),
      status: () => api('__valhalla').stage || 'idle',
      chance: '1% DEATH · 15% BOSS'
    },
    {
      id: 'hazards', name: 'Hazards', kind: 'SYSTEM', api: '__hz',
      desc: 'Spikes, pools, vents, rocks and blades on every level.',
      enter: () => { if (api('__hz')) api('__hz').disabled = false; if (GAME.level) loadLevel(GAME.levelIndex, true); },
      exit: () => { if (api('__hz')) api('__hz').disabled = false; },
      status: () => {
        const h = GAME.level && GAME.level.hz;
        if (!h) return 'NONE HERE';
        return (h.spikes.length + h.pools.length + h.jets.length + h.rocks.length + h.blades.length) + ' HAZARDS';
      },
      chance: 'ALWAYS ON'
    },
    {
      id: 'coop', name: 'Co-op', kind: 'SYSTEM', api: '__coop',
      desc: 'Two-player network mode. Needs two browsers and a room code.',
      enter: () => { if (api('__coop') && api('__coop').open) api('__coop').open(); },
      exit: () => { if (api('__coop') && api('__coop').close) api('__coop').close(); },
      status: () => (api('__coop') && api('__coop').role) || 'OFFLINE',
      chance: 'MANUAL'
    }
  ];

  // optional bosses: each one starts its event and puts the knight at the gate
  const BOSSES = [
    { id: 'blackbeard', name: 'Blackbeard', api: '__pirates', desc: 'Pirate captain. The Black Tide.', enter: () => { api('__pirates').start(); toArena(); } },
    { id: 'hellwarden', name: 'The Hell Warden', api: '__hell', desc: 'The chainsaw at the end of the corridor.', enter: () => { api('__hell').enter(); toArena(); } },
    { id: 'hoarddragon', name: 'The Hoard Dragon', api: '__dragon', desc: 'The dragon in the gold. It can be a friend.', enter: () => { api('__dragon').enter(); toArena(); } },
    { id: 'billy', name: 'Billy the Kid', api: '__west', desc: 'The fastest gun in the old world.', enter: () => { api('__west').start(); toArena(); } },
    { id: 'alienqueen', name: 'The Alien Queen', api: '__ufo', desc: 'The queen in the crashed ship.', enter: () => { api('__ufo').enter(); toArena(); } },
    { id: 'aquaman', name: 'Aquaman', api: '__sea', desc: 'The king under the sea.', enter: () => { api('__sea').enter(); toArena(); } },
    { id: 'rancor', name: 'The Rancor', api: '__rancor', desc: 'Devourer of the pit.', enter: () => { api('__rancor').start(); toArena(); } },
    { id: 'godzilla', name: 'The King of Monsters', api: '__godzilla', desc: 'Run. Do not fight it.', enter: () => { api('__godzilla').start(); toArena(); } },
    { id: 'mimicking', name: 'The Mimic King', api: '__mimic', desc: 'The chest that bites back.', enter: () => api('__mimic').fight() },
    { id: 'ancientgiant', name: 'The Ancient Giant (Fight)', api: '__giant', desc: 'The mountain that stands up.', enter: () => { api('__giant').place(); api('__giant').disturb(); } },
    { id: 'krakenboss', name: 'The Kraken', api: '__kraken', desc: 'The sea itself, with a beak.', enter: () => { api('__kraken').enter(); toArena(); } },
    { id: 'elitezealot', name: 'The Elite Zealot', api: '__pelican', desc: 'The shielded zealot on the ship.', enter: () => { api('__pelican').start(); api('__pelican').enter(); api('__pelican').zealot(); } },
    { id: 'kingclover', name: 'The Clover King (Fight)', api: '__clover', desc: 'The king at the end of the rainbow.', enter: () => { api('__clover').start(); api('__clover').clear(); } },
    { id: 'thor', name: 'Thor', api: '__valhalla', desc: 'The thunder god in the hall.', enter: () => { api('__valhalla').enter(); api('__valhalla').stay(); } },
    { id: 'odin', name: 'Odin', api: '__valhalla', desc: 'The all-father. Choose him, then stay.', enter: () => { api('__valhalla').enter(); api('__valhalla').choice = 'odin'; api('__valhalla').stay(); } },
    { id: 'gymleader', name: 'The Gym Leader', api: '__gb', desc: 'The trainer in the green world.', enter: () => { api('__gb').enter(); api('__gb').fight('leader'); } },
    { id: 'champion', name: 'The Champion', api: '__gb', desc: 'The last trainer in the green world.', enter: () => { api('__gb').enter(); api('__gb').fight('champion'); } }
  ];

  for (const e of EVENTS) register(e);
  for (const b of BOSSES) {
    register({
      id: b.id, name: b.name, kind: 'BOSS', api: b.api, desc: b.desc,
      enter: b.enter,
      exit: () => {
        const a = api(b.api);
        if (!a) return;
        if (a.leave) a.leave();
        else if (a.clear) a.clear();
      },
      status: () => {
        const a = api(b.api);
        if (!a) return '—';
        if (a.boss) return a.boss ? 'BOSS UP' : 'idle';
        if (a.active) return a.active ? 'ACTIVE' : 'idle';
        return 'idle';
      },
      chance: 'OPTIONAL'
    });
  }
  // the five Bride stages are separate bosses
  for (let i = 0; i < 5; i++) {
    register({
      id: 'bride' + (i + 1), name: 'Bride Viper ' + (i + 1), kind: 'BOSS', api: '__bride',
      desc: 'Bride quest stage ' + (i + 1) + ' of 5.',
      enter: () => {
        GAME.run.bride = { met: true, stage: i, done: false };
        api('__bride').enter();
      },
      exit: () => api('__bride').leave(),
      status: () => api('__bride').active ? 'ACTIVE' : 'idle',
      chance: 'OPTIONAL'
    });
  }

  function scan() {
    for (const k of Object.keys(window)) {
      if (k.indexOf('__') !== 0 || SKIP[k] || NOT_EVENTS[k]) continue;
      const id = k.slice(2);
      if (REG.some(e => e.id === id)) continue;
      const a = window[k];
      if (!a || typeof a !== 'object') continue;
      const enter = a.enter || a.start;
      if (typeof enter !== 'function') continue;
      register({
        id, name: id.toUpperCase(), kind: 'EVENT', api: k,
        desc: 'Auto-registered event module.',
        enter: () => enter.call(a),
        exit: () => {
          const f = a.leave || a.exit || a.clear;
          if (typeof f === 'function') f.call(a);
        },
        status: () => (a.active ? 'ACTIVE' : 'idle'),
        chance: a.chance
      });
    }
  }

  // ---------------------------------------------------------------- test save
  function snapStores() {
    const out = {};
    const s = ls();
    if (!s) return out;
    try {
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (!k || k.indexOf('hv-') !== 0) continue;
        if (k === DEV_SAVE || k === BACKUP) continue;
        out[k] = s.getItem(k);
      }
    } catch (e) { /* private mode */ }
    return out;
  }

  function restoreStores(snap) {
    const s = ls();
    if (!s) return;
    try {
      const keys = [];
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k && k.indexOf('hv-') === 0 && k !== DEV_SAVE && k !== BACKUP) keys.push(k);
      }
      for (const k of keys) s.removeItem(k);
      for (const k in snap) s.setItem(k, snap[k]);
    } catch (e) { /* private mode */ }
  }

  function ensureBackup() {
    if (backup) return;
    const s = ls();
    if (s) {
      try {
        const raw = s.getItem(BACKUP);
        if (raw) { backup = JSON.parse(raw); return; }
      } catch (e) { /* bad backup */ }
    }
    backup = snapStores();
    if (s) {
      try { s.setItem(BACKUP, JSON.stringify(backup)); } catch (e) { /* private mode */ }
    }
  }

  // ---------------------------------------------------------------- actions
  function current() { return REG[sel] || null; }

  // A test must be able to wake a module that normal play has switched off.
  // Some entries run through a second handle (the mirror and ghost rooms are
  // entered through __secret), so both handles are cleared.
  function enable(e) {
    for (const name of [e.api, e.enable]) {
      if (!name) continue;
      const a = api(name);
      if (a && 'disabled' in a) { try { a.disabled = false; } catch (err) { /* read only */ } }
    }
  }

  function trigger(id) {
    const e = id ? REG.find(x => x.id === id) : current();
    if (!e) return false;
    ensureBackup();
    if (!GAME.level) startNewGame();
    if (!GAME.level || !GAME.player) return false;
    saved = { level: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y };
    sel = REG.indexOf(e);
    GAME.devTest = true;
    GAME.mode = 'play';
    enable(e);
    let started = true;
    try { started = e.enter() !== false; } catch (err) { if (typeof console !== 'undefined') console.error(err); started = false; }
    if (!started) { GAME.mode = 'play'; return false; }
    open = false;
    return true;
  }

  function exitEvent() {
    const e = current();
    if (e && e.exit) { try { e.exit(); } catch (err) { /* event already gone */ } }
    if (saved) {
      GAME.devTest = true;
      loadLevel(saved.level, true);
      const p = GAME.player;
      if (p) { p.x = saved.x; p.y = saved.y; p.vx = 0; p.vy = 0; }
      GAME.mode = 'play';
    }
    open = false;
    return true;
  }

  function restart(id) {
    const e = id ? REG.find(x => x.id === id) : current();
    if (!e) return false;
    exitEvent();
    return trigger(e.id);
  }

  function reward(e) {
    if (!e || !e.reward) return false;
    ensureBackup();
    GAME.devTest = true;
    try { return e.reward(); } catch (err) { return false; }
  }

  function journal(e) {
    if (!e) return [];
    ensureBackup();
    GAME.devTest = true;
    const ids = journalIds(e);
    const j = api('__journal');
    if (!j) return [];
    for (const id of ids) { try { j.record(id); } catch (err) { /* unknown entry */ } }
    return ids;
  }

  function companion(e) {
    if (!e || !e.companion) return false;
    ensureBackup();
    GAME.devTest = true;
    try { return e.companion(); } catch (err) { return false; }
  }

  function saveTest() {
    ensureBackup();
    GAME.devTest = true;
    const s = api('__save');
    return !!(s && s.save());
  }

  function loadTest() {
    ensureBackup();
    GAME.devTest = true;
    const s = api('__save');
    if (!s || !s.load()) return false;
    open = false;
    return true;
  }

  function resetTest() {
    ensureBackup();
    restoreStores(backup || {});
    const s = ls();
    if (s) {
      try { s.removeItem(DEV_SAVE); s.removeItem(BACKUP); } catch (e) { /* private mode */ }
    }
    backup = null;
    saved = null;
    GAME.devTest = false;
    open = false;
    GAME.mode = 'title';
    GAME.level = null;
    GAME.boss = null;
    if (typeof location !== 'undefined' && typeof location.reload === 'function') {
      try { location.reload(); } catch (e) { /* test harness */ }
    }
    return true;
  }

  // ---------------------------------------------------------------- menu
  function openMenu() {
    if (open) return;
    ensureBackup();
    scan();
    returnMode = GAME.mode;
    open = true;
    GAME.mode = 'dev';
    sel = Math.max(0, Math.min(sel, REG.length - 1));
    act = 0;
    scroll = 0;
    skip = 1;
  }

  function closeMenu() {
    if (!open) return;
    open = false;
    GAME.mode = (returnMode && returnMode !== 'dev') ? returnMode : (GAME.level ? 'play' : 'title');
  }

  function toggle() {
    if (open) closeMenu(); else openMenu();
  }

  function doAction() {
    const e = current();
    if (!e) return;
    if (act === 0) trigger(e.id);
    else if (act === 1) restart(e.id);
    else if (act === 2) exitEvent();
    else if (act === 3) reward(e);
    else if (act === 4) journal(e);
    else if (act === 5) companion(e);
    else if (act === 6) saveTest();
    else if (act === 7) loadTest();
    else if (act === 8) resetTest();
  }

  function handleInput() {
    if (skip > 0) { skip--; return; }
    if (typeof just === 'undefined') return;
    const up = just.ArrowUp || just.KeyW;
    const down = just.ArrowDown || just.KeyS;
    const left = just.ArrowLeft || just.KeyA;
    const right = just.ArrowRight || just.KeyD;
    const run = just.Enter || just.KeyJ;
    const back = just.Escape || just.KeyK;

    if (up) sel = (sel - 1 + REG.length) % REG.length;
    if (down) sel = (sel + 1) % REG.length;
    if (left) act = (act - 1 + ACTIONS.length) % ACTIONS.length;
    if (right) act = (act + 1) % ACTIONS.length;
    if (run) doAction();
    if (back) closeMenu();

    if (typeof mouse !== 'undefined' && mouse.justDown) {
      if (mouse.x >= 10 && mouse.x <= 268 && mouse.y >= 40 && mouse.y <= 278) {
        const row = Math.floor((mouse.y - 40) / 15) + scroll;
        if (row >= 0 && row < REG.length) {
          if (row === sel) doAction(); else sel = row;
        }
      } else if (mouse.y >= 286 && mouse.y <= 306) {
        const i = Math.floor((mouse.x - 7) / 70);
        if (i >= 0 && i < ACTIONS.length) { act = i; doAction(); }
      }
    }
  }

  function wrap(s, n) {
    const out = [];
    let line = '';
    for (const w of String(s || '').split(' ')) {
      if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; }
      else line += ' ' + w;
    }
    if (line.trim()) out.push(line.trim());
    return out;
  }

  function drawMenu() {
    rect(0, 0, W, H, 'rgba(4,6,10,0.94)');
    text('DEV MENU — EVENT TESTING', 14, 8, 11, '#e8bd63');
    text('TEST MODE', W - 14, 8, 9, '#ff6a6a', 'right');
    text('NOT FOR PLAYERS · NORMAL ODDS UNCHANGED', 14, 24, 6, '#8b93a6');

    // list
    rect(10, 38, 258, 242, 'rgba(255,255,255,0.03)');
    const rows = 16;
    if (sel < scroll) scroll = sel;
    if (sel >= scroll + rows) scroll = sel - rows + 1;
    for (let i = 0; i < rows; i++) {
      const idx = scroll + i;
      if (idx >= REG.length) break;
      const e = REG[idx];
      const y = 40 + i * 15;
      if (idx === sel) rect(10, y - 1, 258, 15, 'rgba(232,189,99,0.18)');
      const col = e.kind === 'BOSS' ? '#ff8a7a' : e.kind === 'WORLD' ? '#7fd2ff' : e.kind === 'QUEST' ? '#7fd2a0' : e.kind === 'SYSTEM' ? '#8b93a6' : '#e8bd63';
      text(e.name, 16, y, 7, idx === sel ? '#fff2c8' : '#c3cad8');
      text(e.kind, 262, y, 5, col, 'right');
    }
    text((sel + 1) + ' / ' + REG.length, 16, 282, 5, '#5f6879');

    // detail
    const e = current();
    rect(276, 38, 354, 242, 'rgba(255,255,255,0.03)');
    if (e) {
      text(e.name, 284, 44, 10, '#fff2c8');
      text(e.kind + '  ·  ' + e.id, 284, 60, 6, '#8b93a6');
      text('CHANCE IN NORMAL PLAY  ' + chanceText(e), 284, 74, 6, '#7fd2a0');
      text('STATUS  ' + statusOf(e), 284, 86, 6, '#c3cad8');
      text('REWARD  ' + (e.reward ? 'DIRECT TEST ACTION' : 'BOSS DROP — FIGHT IT'), 284, 98, 6, '#c3cad8');
      text('COMPANION  ' + (e.companion ? 'DIRECT TEST ACTION' : 'NONE'), 284, 110, 6, '#c3cad8');
      text('JOURNAL  ' + journalIds(e).length + ' ENTRY(S)', 284, 122, 6, '#c3cad8');
      const lines = wrap(e.desc, 52);
      for (let i = 0; i < lines.length && i < 2; i++) text(lines[i], 284, 142 + i * 10, 6, '#8b93a6');
      text('TEST ACTIONS USE A SEPARATE SAVE.', 284, 168, 6, '#ff9a6a');
      text('RESET RESTORES THE NORMAL SAVE AND UNLOCKS.', 284, 180, 6, '#ff9a6a');
      if (saved) text('RETURN POINT  LEVEL ' + (saved.level + 1), 284, 198, 6, '#7fd2a0');
    }

    // actions
    for (let i = 0; i < ACTIONS.length; i++) {
      const x = 7 + i * 70;
      const on = i === act;
      rect(x, 286, 66, 20, on ? 'rgba(232,189,99,0.28)' : 'rgba(255,255,255,0.05)');
      if (on) rect(x, 286, 66, 1, '#e8bd63');
      text(ACTIONS[i], x + 33, 292, 6, on ? '#fff2c8' : '#8b93a6', 'center');
    }
    text('UP/DOWN PICK · LEFT/RIGHT ACTION · ENTER RUN · ESC CLOSE · CTRL+SHIFT+D  ·  EVENT LOG CTRL+SHIFT+E', W / 2, 344, 5, '#5f6879', 'center');
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    if (open) {
      handleInput();
      // the base update clears the key edges; the menu replaces it, so clear them here
      if (typeof just !== 'undefined') for (const k of Object.keys(just)) just[k] = false;
      if (typeof mouse !== 'undefined') mouse.justDown = false;
      return;
    }
    // LB + RB + Start opens the menu on a pad
    try {
      const pads = (typeof navigator !== 'undefined' && navigator.getGamepads) ? navigator.getGamepads() : [];
      const p = pads && pads[0];
      if (p && p.buttons) {
        const combo = !!(p.buttons[4] && p.buttons[4].pressed) &&
          !!(p.buttons[5] && p.buttons[5].pressed) &&
          !!(p.buttons[9] && p.buttons[9].pressed);
        if (combo && !padHeld) { padHeld = true; openMenu(); return; }
        if (!combo) padHeld = false;
      }
    } catch (e) { /* no pad */ }
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    if (open) drawMenu();
    else if (GAME.devTest && GAME.level) text('TEST MODE', W / 2, H - 12, 7, '#ff6a6a', 'center');
  };

  // ---------------------------------------------------------------- access
  try {
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', function (e) {
        if (!e) return;
        if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd' || e.code === 'KeyD')) {
          e.preventDefault();
          toggle();
        }
      });
    }
  } catch (e) { /* no window */ }

  try {
    const canvas = typeof document !== 'undefined' && document.getElementById ? document.getElementById('game') : null;
    if (canvas && canvas.addEventListener) {
      canvas.addEventListener('pointerdown', function (e) {
        const r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: W, height: H };
        const x = (e.clientX - r.left) / (r.width || W) * W;
        const y = (e.clientY - r.top) / (r.height || H) * H;
        if (x > 48 || y > 48) return;
        const now = Date.now();
        if (now - lastTap > 3000) taps = [];
        lastTap = now;
        taps.push(now);
        if (taps.length >= 5) { taps = []; toggle(); }
      });
    }
  } catch (e) { /* no canvas */ }

  // ---------------------------------------------------------------- export
  window.__devEvents = {
    register,
    list: () => REG.map(e => e.id)
  };

  window.__dev = {
    get isOpen() { return open; },
    get test() { return !!(GAME && GAME.devTest); },
    get events() { scan(); return REG.map(e => ({ id: e.id, name: e.name, kind: e.kind, chance: chanceText(e) })); },
    get catalog() {
      scan();
      return REG.map(e => ({
        id: e.id, name: e.name, kind: e.kind, api: e.api || '',
        desc: e.desc || '', chance: chanceText(e), status: statusOf(e),
        can: typeof e.enter === 'function'
      }));
    },
    get busy() {
      scan();
      return REG.filter(e => {
        if (e.kind === 'SYSTEM') return false;   // hazards and co-op are not events
        const s = statusOf(e);
        return !!s && s !== 'idle' && s !== '—' && s !== 'DONE';
      }).map(e => e.id);
    },
    get actions() { return ACTIONS.slice(); },
    get sel() { return sel; },
    get act() { return act; },
    get saved() { return saved ? { level: saved.level, x: saved.x, y: saved.y } : null; },
    get backup() { return !!backup; },
    get current() { const e = current(); return e ? e.id : null; },
    register, open: openMenu, close: closeMenu, toggle,
    trigger, restart, exit: exitEvent,
    reward: (id) => reward(typeof id === 'string' ? REG.find(x => x.id === id) : id),
    journal: (id) => journal(typeof id === 'string' ? REG.find(x => x.id === id) : id),
    companion: (id) => companion(typeof id === 'string' ? REG.find(x => x.id === id) : id),
    save: saveTest, load: loadTest, reset: resetTest,
    journalIds: (id) => { const e = REG.find(x => x.id === id); return e ? journalIds(e) : []; }
  };
})();
