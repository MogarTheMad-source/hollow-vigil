# Hollow Vigil — Complete Game Audit

**Date:** 11 December 2026  
**Scope:** the whole project as it stands in this workspace: campaign, combat, death, events, hidden rooms, alternate worlds, Game Boy, co-op, summons, Hollow Keep, saves, controls, performance.  
**Mode:** inspection and testing only. No game code, balance, damage, difficulty, event probability, content, or player save was changed during the audit. A temporary audit probe was removed after use.

**Post-audit fix (11 December 2026):** the co-op party-wipe ownership bug in D1 was fixed after this report. Each knight now leaves an owned corpse with that knight's own gear and gold, and only that knight can reclaim it. Single-player death is unchanged. The starter-kit duplication in C2 was also fixed: starter items are marked, kept out of new corpses, and skipped from old corpses on reclaim. The event diagnostic in C3 was completed: the panel now lists the Skeleton Bard and all ten hidden rooms, and `eventaudit` checks real coverage instead of a fixed number. The D1, C2 and C3 text below records the pre-fix behavior. The C5 Valhalla question was settled on 11 December 2026: the 15% boss rate is intended and stays. C5, F, G, H and the final assessment record that decision. No game code changed.

---

## A. Overall Game Condition

Hollow Vigil is in **good functional condition for its size**, but it is **not yet clean enough to support a 500-event expansion without fixing a few ownership and test-integrity problems**.

What is solid:

- All **13 campaign levels and 13 campaign bosses** spawn, fight, take damage, die, open the gate, pay their boon, and advance correctly.
- The campaign completes, New Game+ unlocks, and NG+ cycles continue with 3% boss scaling per cycle and a capped event-chance bonus.
- The **25 top-level random events** in the diagnostic catalog, plus the Skeleton Bard, all have working triggers, worlds, bosses, rewards, and return paths in the test harness.
- **10 hidden-room variants** (concert, poker, dev room, aquarium, disco, fortune, mirror, ghost, FNAF, lunar) load and return correctly in their own suites.
- **Game Boy**: starter choice, capture, collection, XP, evolution, interiors, shops, saving, travel, and main-game summons all pass.
- **Four-player co-op**: independent bodies, packs, health, menus, input, revive, camera, boss targeting, rewards, and boss scaling all pass.
- **Saves**: five slots, migration, overwrite/delete confirmation, backup recovery, inventory, unlocks, creatures, and death-drop persistence all pass.
- **Godsbane** is exactly 1,000,000 gold, 1,500 damage, Mythic, orange, one per profile, and survives reload.
- Browser performance is stable: about **60 FPS** in the menu and in four-player play, with an 8–11 MB JS heap in the cloud browser.

What prevents a clean bill of health:

1. **Co-op party wipe dropped only Player 1's gear.** Players 2–4 kept their packs and gold. This was a real ownership bug, confirmed in the browser and fixed after the audit: each knight now leaves an owned corpse with that knight's own gear and gold.
2. **Starter-kit items duplicate on corpse recovery.** Every death creates a new Chipped Blade and Tattered Rags; reclaiming an older corpse adds the old starter kit on top. Confirmed in a death probe, then fixed after the audit: starter items are marked, kept out of new corpses, and skipped from old corpses on reclaim.
3. **The event diagnostic is not complete.** It lists 25 events but omits the Skeleton Bard and all 10 hidden-room variants. `tools/eventaudit.js` still expects 24 rows, so it fails.
4. **Valhalla is 1% on normal deaths but 15% on boss deaths — settled design.** The nominal normal total is 2.5%; because the rolls are sequential, the actual normal total is about 2.48%. At a boss the nominal total is 16.5%, actual about 16.27%. The project owner confirmed on 11 December 2026 that the 15% boss rate is intended and stays. The brief's flat 1% figure describes normal deaths only. This is no longer an open question.
5. **The test suite has drift and flakiness.** `eventaudit` and `paltest` are stale; `lunartest` and `fnaftest` fail intermittently because of random room/companion behavior.
6. **Normal death returns the player to level 1**, not the level where they fell. The project owner confirmed on 11 December 2026 that this is by design. The run restarts at level 1; the corpse stays where it fell.

No save corruption, hard crash, freeze, or lost-save event was found in testing.

---

## B. Working Systems

| System | Evidence | Result |
|---|---|---|
| 13 campaign levels | `audittest`: 13 unique names, 13 bosses, all spawn/fight/die/gate/boon | Pass |
| Campaign completion | `audittest`: final boss + `nextLevel` sets `mode = 'win'` | Pass |
| Boss progression | Linear gate progression; all 13 gates open on boss death | Pass |
| Boss health/damage | `bossdifficulty`: +10% campaign health, tiered AI; `bossscaletest`: co-op 100/110/120/130 | Pass |
| Boss attack patterns | `audittest`: all 13 show attack states/projectiles/enemies over 600 frames | Pass |
| Optional bosses excluded | `ngtest`: 13 campaign bosses, not 14; event bosses not counted | Pass |
| New Game+ | `ngtest`: cycles 0–8, 3% per cycle, event bonus +0.5 points/cycle capped +3 | Pass |
| NG+ + co-op stacking | `bossscaletest`: co-op base is NG+ base; no double application | Pass |
| Melee weapons | `audittest`: all weapon bases, damage, hit flow | Pass |
| Armor | `audittest`: armor stats and mitigation | Pass |
| Firearms | `audittest`: MA5, shotgun, sawed-off fire and hit | Pass |
| Godsbane | `keeptest`: price, damage, equip, hit, reload, one-per-profile | Pass |
| Projectile collisions | `audittest`, `cooptest`, `pelicantest` | Pass |
| Stamina / roll / flask | Browser probe: light 11, heavy 26, roll 20, i-frames 0.3, flask +48 | Pass |
| Enemy targeting | `cooptest`, `party4test`: nearest knight, boss target switching | Pass |
| Equipment switching | `party4test`, `packs` tests | Pass |
| Inventory | `slotstest`, `party4test`, `keeptest` | Pass |
| Normal death drop | Death probe: gear + gold drop at death point; starter kit restored | Pass |
| Multiple corpses | Death probe: second death keeps first corpse and its gear | Pass |
| Reclaim | Death probe: corpse removed, gear and gold returned | Pass |
| Special death preservation | Hell/Valhalla/Heaven probes: inventory and gold preserved | Pass |
| Special death return | Hell returns to the same level; Valhalla/Heaven suites return correctly | Pass |
| 25 top-level events | `eventaudit`, `events`, individual event suites | Pass |
| Skeleton Bard | `bardtest`: 1% boss guest, no boss changes | Pass |
| Hidden rooms | `secrettest`, `concertest`, `pokertest`, `devroomtest`, `aquariumtest`, `discotest`, `fortunetest`, `ghosttest`, `fnaftest`, `lunartest` | Pass (two flaky) |
| Alternate worlds | Rift, Past, Hunter, Pirates, West, Bride, Godzilla, UFO, Sea, Wasteland, Hell, Valhalla, Heaven, Lunar, Game Boy | Pass |
| Game Boy | `gbtest`, `gbtraveltest`: starter, capture, collection, XP, evolution, interiors, shops, save, travel, summon | Pass |
| Four-player co-op | `party4test`: bodies, packs, health, menus, input, revive, camera, boss target, rewards | Pass |
| Two-player co-op | `cooptest`: independent movement, attacks, damage, revive, camera | Pass |
| Boss scaling | `bossscaletest`: 100/110/120/130 health and damage; no double; NG+ stack | Pass |
| Summons/companions | `summontest`, `companiontest`: selection, health, damage, defeat, resummon, co-op ownership | Pass |
| Hollow Keep | `keeptest`: keep, smith, shops, gold, pack, Godsbane | Pass |
| Rarity | `raritytest`: Mythic orange, never drops, correct tiers | Pass |
| Saves | `slotstest`: five slots, migration, overwrite/delete safeguards, backup recovery | Pass |
| Controls | `padtest`, `keymap`, `party4test`, `gbtest` | Pass |
| Journal | `journaltest`: entries, categories, event records | Pass |
| Install assets | Live `manifest.webmanifest`, `index.html`, `sw.js` all HTTP 200 | Pass |
| Performance | Cloud browser: ~60 FPS menu and 4-player; 8–11 MB heap; 325 ms cached load | Pass |

---

## C. Partially Working Systems

### C1. Co-op death and recovery

Individual downs and revives work. A full party wipe does not distribute the death drop across the party.

- `js/main.js:199` `playerDie()` always uses `g.run` and `g.player`.
- `js/party4.js:672` calls `playerDie(g)` only when nobody is standing.
- Browser probe: host had `HOST GEAR`; P2/P3/P4 each had their own gear. After all four died:
  - corpse contained `Chipped Blade`, `Tattered Rags`, `HOST GEAR`;
  - host inventory reset to starter kit;
  - P2/P3/P4 kept `P2 GEAR`, `P3 GEAR`, `P4 GEAR`.
- Result: host loses progress, guests do not. This is asymmetric and violates independent-inventory expectations.

### C2. Corpse recovery duplication — fixed

**Post-audit fix:** starter items are marked with `starter: true`, excluded from new corpses, and skipped from older corpses when they are reclaimed. Real gear recovery is unchanged. The text below records the pre-fix behavior.

- `js/main.js:206` pushes the whole inventory, including the starter kit.
- `js/main.js:213` gives a fresh starter kit on death.
- `js/main.js:186` `reclaimCorpse()` appends every corpse item without checking for an existing starter copy.
- Death probe: first corpse had `Chipped Blade`, `Tattered Rags`, `AUDIT BLADE`; after reclaim the pack held two Chipped Blades and two Tattered Rags.
- This is a real duplication path. It is limited to starter gear, but those items can be sold, so it is also a small gold exploit.

### C3. Event diagnostic completeness — fixed

**Post-audit fix:** the panel has **35** rows. It now lists the Skeleton Bard and the ten hidden-room variants (concert, poker, dev room, aquarium, disco, fortune, mirror, ghost, FNAF, lunar). `js/secret.js` exposes `__secret.kind`, and the panel counts the room chain the game rolls: every room up to the winner rolled and missed, and the rooms below it never rolled. `tools/eventaudit.js` compares the panel with the dev menu instead of expecting 24, and a new deterministic test proves the chain counting. The text below records the pre-fix behavior.

- `js/eventdiag.js` `CAT` had **25** entries.
- It omits the **Skeleton Bard** (`js/bard.js`, 1% boss guest).
- It omits the hidden-room variants: concert, poker, dev room, aquarium, disco, fortune, mirror, ghost, FNAF, lunar. Only `lunar` appears as a top-level row; the others are not listed.
- `tools/eventaudit.js:259` expects `diag.rows === 24`, so it fails with actual `25`.
- The panel is a developer tool, not gameplay, but it is currently not "every event."

### C4. Normal death return point — confirmed design

- `js/main.js:264` `restartAfterDeath()` always calls `loadLevel(0, true)`.
- A death on level 10 returns the player to level 1. The corpse stays on level 10, so the gear is recoverable only by replaying the campaign.
- The project owner confirmed on 11 December 2026 that this is by design. It is not a defect and needs no repair.

### C5. Valhalla boss probability — settled

- `js/valhalla.js:12` `RATE_DEATH = 0.01`.
- `js/valhalla.js:13` `RATE_BOSS = 0.15`.
- Normal death: Hell 1%, then Valhalla 1% of the remainder, then Heaven 0.5% of the remainder. Nominal sum **2.5%**; actual sequential total **about 2.48%**.
- Boss death: Hell 1%, then Valhalla 15% of the remainder, then Heaven 0.5% of the remainder. Nominal sum **16.5%**; actual sequential total **about 16.27%**.
- `eventaudit` explicitly checks and passes the 15% boss figure with tolerance. The audit brief says Valhalla is 1% and combined is 2.5%; the code has a deliberate boss exception.
- **Decision (11 December 2026): the 15% boss rate stays.** The project owner settled the question. The boss exception is intended design, and the brief's flat 1% figure applies to normal deaths only. Normal deaths stay at 1% Valhalla, about 2.5% for any special death. Boss deaths stay at 15% Valhalla, about 16.27% for any special death. No game code or balance changed. The tests `smoke`, `devmenutest`, `heaventest`, `audittest` and `eventaudit` guard these figures.

### C6. Game Boy ability coverage

- Species data, moves, evolution, capture, XP, shops, interiors, travel, and summons are tested.
- Individual **abilities** (e.g. guard/heal behavior) are present in data and companion code but are not exhaustively tested for every species.
- The 150+ species roster is validated for names, homes, moves, and evolution targets, not for every ability interaction.

### C7. Missing checklist features

These are not broken implementations; they do not exist in the current game:

- **Shields** and **blocking**: no player shield item, block input, or block state. `startBlock` is undefined.
- **General equipment upgrades**: the blacksmith forges Godsbane; there is no general upgrade path for arbitrary weapons/armor.
- **Halo world**: the MA5 assault rifle exists, but there is no Halo world/adventure.
- **Fallout world**: the Wasteland is Fallout-like, but there is no separate Fallout-labeled world.

### C8. Mobile, audio, long sessions

- Mobile controls and landscape layout are present and screenshotted, but not tested on a real phone.
- Audio is synthesized; the browser reports the normal autoplay warning until a user gesture. Audio quality and mix were not measured.
- Long-session memory growth, repeated event transitions over hours, and mobile thermal performance were not measured.

---

## D. Broken Systems

### D1. Co-op party wipe drops only the host's gear — confirmed

**Where:** `js/main.js:199` `playerDie()`, `js/party4.js:672` party-wipe call.  
**How tested:** browser probe with four knights, unique gear in each pack, all four killed in one frame.  
**Expected:** each knight's gear and gold drop at the death point, or a clearly defined shared party drop.  
**Actual:** one corpse with host gear only; host reset to starter kit; P2/P3/P4 kept their gear and gold.  
**Impact:** host loses progress; guests do not. Co-op death is not symmetric and does not honor independent inventories.  
**Severity:** High.

### D2. Starter kit duplicates on corpse recovery — confirmed

**Where:** `js/main.js:206` corpse creation, `js/main.js:213` fresh starter kit, `js/main.js:186` reclaim.  
**How tested:** death probe with a unique weapon, then a second death, then reclaim of the first corpse.  
**Expected:** reclaim returns the exact lost gear once.  
**Actual:** pack contained two Chipped Blades and two Tattered Rags after reclaiming the first corpse.  
**Impact:** duplicate starter equipment; small sell-value exploit; inventory clutter.  
**Severity:** Medium.

### D3. Event diagnostic is incomplete and its audit test is stale — confirmed

**Where:** `js/eventdiag.js` `CAT` (25 rows), `tools/eventaudit.js:259` (expects 24).  
**How tested:** `node tools/eventaudit.js`.  
**Expected:** every event appears on the panel; test count matches the catalog.  
**Actual:** panel has 25 rows; test fails `every event is on the panel :: 25`; Bard and hidden-room variants are absent.  
**Impact:** developer visibility is incomplete; the audit suite cannot pass.  
**Severity:** Medium (tooling), Low (gameplay).  
**Status:** fixed. The panel has 35 rows, and `eventaudit` now passes.

### D4. `paltest` taps the old summon-chip coordinates — confirmed test bug

**Where:** `tools/paltest.js:289` taps `mouse.x = 40; mouse.y = H - 70`.  
**Current UI:** `js/summon.js:524` places the chip at `x = 252`, `y = 76` on touch, `42` on desktop.  
**How tested:** `node tools/paltest.js`.  
**Expected:** tap calls the companion.  
**Actual:** `FAIL a tap on the hint calls it :: ""`.  
**Impact:** test only; the new chip position was verified earlier in the browser.  
**Severity:** Low (test maintenance).

### D5. `lunartest` Bigfoot check is intermittent — confirmed flake

**Where:** `tools/lunartest.js:184`; behavior in `js/lunar.js:649` `updateBigfoot()`.  
**How tested:** five consecutive `node tools/lunartest.js` runs.  
**Expected:** Bigfoot damages a luchador within 240 frames.  
**Actual:** 2 of 5 runs failed with `Bigfoot hit a luchador :: 57` (enemy at full health).  
**Impact:** test instability; possible rare companion pathing/attack delay in play.  
**Severity:** Low–Medium.

### D6. `fnaftest` can open the concert room instead — confirmed flake

**Where:** `js/secret.js` room priority: concert → poker → dev → aquarium → disco → fortune → mirror → ghost → FNAF → lunar.  
**How tested:** three consecutive `node tools/fnaftest.js` runs.  
**Expected:** forced FNAF room.  
**Actual:** 1 of 3 runs opened `The Last Show on Earth` and failed seven FNAF checks.  
**Impact:** test instability; the room priority itself is intentional.  
**Severity:** Low (test maintenance).

---

## E. Untested Systems

These were not verified, or were only partially verified:

- Real phone/tablet touch, safe areas, notches, and rotation behavior.
- Real Xbox controller hardware; tests use fake pads.
- Real remote co-op over PeerJS; tests use local fake pads.
- Audio quality, mix, and long-session audio stability.
- Long play sessions, memory leaks, and repeated event transitions over hours.
- Every Game Boy species ability and every evolution line in live play.
- Every event's full visual presentation; many suites assert state, not pixels.
- Save behavior under browser quota limits, private mode, or storage eviction.
- Install prompt on iOS and Android; only the manifest and live asset responses were checked.
- NG+ beyond cycle 8; tests cover 0–8 and code is unbounded.
- Campaign completion screen and all menus visually, at every viewport.
- Mobile performance and thermal behavior.
- Shield/block and general equipment upgrades: not present, so not testable.

---

## F. Critical Issues

No issue found that corrupts saves, crashes the game, or permanently deletes progression in normal single-player play.

The highest-risk issues are:

1. **Co-op party-wipe ownership** (High): host loses gear, guests do not. Not save corruption, but a major co-op progression inconsistency.
2. **Normal death returns to level 1** (confirmed design): a death late in the campaign restarts the run at level 1. The corpse remains where it fell. This is intended and is not a defect.
3. **Valhalla boss chance — resolved (confirmed design):** boss deaths are about 16.27% special, not 2.5%. The project owner confirmed the 15% boss rate is intended (C5). Not a defect.
4. **Starter-kit duplication** (Medium, fixed): repeatable item duplication and small gold exploit. Starter items are now excluded from corpses.
5. **Event diagnostic/test drift** (Medium, fixed): the panel now lists every event, and the audit tool proves it.

---

## G. Integration Problems

| Integration | Problem | Evidence |
|---|---|---|
| Co-op + death/recovery | Party wipe uses only `g.run`/`g.player`; guests keep gear | Browser four-knight wipe |
| Co-op + corpse reclaim | Any knight can reclaim the host corpse; items go to `g.run`, not an owner | `js/party4.js:634`; `reclaimCorpse` |
| Death + inventory | New starter kit + old corpse starter kit duplicates base gear | Death probe |
| Event diagnostic + event modules | Bard and hidden-room variants are not in `CAT` | `js/eventdiag.js`; `js/bard.js` |
| Audit test + UI | `paltest` uses pre-move summon-chip coordinates | `tools/paltest.js:289`; `js/summon.js:524` |
| Hidden-room priority + tests | Concert can win before FNAF; FNAF test assumes FNAF | `js/secret.js`; `fnaftest` flake |
| Valhalla + audit brief | Resolved: the 15% boss rate is intended design; this report now records it | `js/valhalla.js:13`; `eventaudit`; C5 |
| Preview host + install | Manifest returned 403 on the preview host, 200 on the live host | Browser logs; `curl` live 200 |
| Combat checklist + game | No shield/block or general upgrade system to integrate | Code search; `startBlock` undefined |

---

## H. Recommended Repair Order

### 1. Critical — save corruption, crashes, lost progression

- **No confirmed critical defect.** Do not rewrite save code without evidence.
- **Normal death returning to level 1 is confirmed design.** No change is needed. If desired, explain the run reset in-game so players understand it.

### 2. High — broken campaign, combat, death, or event systems

- **Fix co-op party-wipe ownership.** On a wipe, create a corpse per knight (or one corpse with an owner map), drop each knight's own pack and gold, reset each knight's own run, and reclaim into the owning knight's pack. Keep the existing single-player path unchanged.
- **Valhalla boss exception — settled.** Keep 15% at a boss. The project owner confirmed this on 11 December 2026, and C5 records it as intended design. Do not change it silently.
- **Normal-death return point is confirmed.** Leave `restartAfterDeath()` as it is.

### 3. Medium — co-op, world transitions, summons, equipment

- **Stop starter-kit duplication.** Mark starter items, skip them when creating a corpse, or merge duplicates on reclaim. Do not remove the player's ability to recover real gear.
- **Give corpses an owner.** Reclaim should credit the knight who owns the corpse, not always `g.run`.
- **Complete the event diagnostic — done.** Bard and the ten hidden rooms are on the panel, and `eventaudit` checks coverage against the dev menu.
- **Make flaky tests deterministic.** Force the room type in `fnaftest`; give Bigfoot a deterministic approach/attack window in `lunartest` or assert a longer, bounded window.

### 4. Low — visual, interface, polish

- Update `paltest` to the current summon-chip coordinates.
- Review portrait layout; the game is landscape-first and letterboxes heavily in portrait.
- Add shield/block and general equipment upgrades only if they are intended features, not as part of this audit.
- Measure real-phone performance and long-session memory before the 500-event expansion.

---

## I. Testing Results

### I1. Test suite summary

Command pattern: `cd /workspace/chats/5d523135df68477ea752e251 && node tools/<name>.js`

| Suite | Result | Notes |
|---|---|---|
| `smoke` | Pass | Boot and basic flow |
| `audittest` | Pass | 13 bosses, hazards, weapons, saves, controls, events |
| `events` | Pass | Event probabilities and world returns |
| `ngtest` | Pass | NG+ cycles, scaling, event bonus |
| `bossscaletest` | Pass | 100/110/120/130, no double, NG+ stack |
| `bossdifficulty` | Pass | Campaign +10%, AI |
| `party4test` | Pass | Four-player co-op |
| `cooptest` | Pass | Two-player co-op |
| `slotstest` | Pass | Five slots, migration, safeguards |
| `keeptest` | Pass | Keep, smith, Godsbane |
| `raritytest` | Pass | Rarity tiers, Mythic orange |
| `summontest` | Pass | Summon panel and calls |
| `companiontest` | Pass | Companion health/defeat/resummon |
| `gbtest` | Pass | Game Boy core |
| `gbtraveltest` | Pass | Game Boy travel/save/summon |
| `journaltest` | Pass | Journal entries/categories |
| `nametest` | Pass | Names |
| `padtest` | Pass | Controller |
| `dragontest` | Pass | Dragon hoard |
| `secrettest` | Pass | Hidden room |
| `concertest` | Pass | Concert room |
| `discotest` | Pass | Disco room |
| `heaventest` | Pass | Heaven |
| `pokertest` | Pass | Poker room |
| `aquariumtest` | Pass | Aquarium |
| `wastelandtest` | Pass | Wasteland |
| `bardtest` | Pass | Skeleton Bard |
| `ghosttest` | Pass | Ghost room |
| `fortunetest` | Pass | Fortune room |
| `gianttest` | Pass | Ancient Giant |
| `godzillatest` | Pass | Godzilla |
| `krakentest` | Pass | Kraken |
| `mimictest` | Pass | Mimic |
| `pelicantest` | Pass | Pelican |
| `leprechtest` | Pass | Clover King |
| `pizzatest` | Pass | Pizza delivery |
| `rancortest` | Pass | Rancor |
| `devroomtest` | Pass | Dev room |
| `kidnaptest` | Pass | Kidnapping scheduler |
| `fishtest` | Pass | Diplomatic Fish |
| `devmenutest` | Pass | Dev menu |
| `fnaftest` | Pass on recorded run | 1 of 3 reruns failed on random room selection |
| `lunartest` | **Fail** | Bigfoot check failed 2 of 5 runs |
| `eventaudit` | **Fail** | `every event is on the panel :: 25` (expects 24) |
| `paltest` | **Fail** | Tap uses old summon-chip coordinates |

**Recorded run:** 46 suites, 43 pass, 3 fail. `fnaftest` is additionally flaky. `lunartest` is both a recorded failure and a flake.

### I2. Key detailed checks

| What was tested | How | Expected | Actual | Result |
|---|---|---|---|---|
| 13 campaign bosses | `audittest` spawns each, damages, waits 600 frames, kills | Spawn, intro, fog, attack, death, gate, boon | All 13 passed | Pass |
| Campaign completion | Kill final boss, `nextLevel` | `mode = 'win'` | `win` | Pass |
| Optional bosses excluded | `ngtest` counts campaign bosses | 13, not 14 | 13 | Pass |
| NG+ scaling | `ngtest` cycles 0–8 | 1.03^cycle; event bonus capped +3 | Matches | Pass |
| Co-op scaling | `bossscaletest` 1–4 knights | 100/110/120/130 health and damage | Matches | Pass |
| NG+ + co-op | `bossscaletest` | Multiplicative, no double | Matches | Pass |
| Godsbane price | `keeptest` | 1,000,000 | 1,000,000 | Pass |
| Godsbane damage | `keeptest` | 1,500 | 1,500 | Pass |
| Godsbane rarity/color | `raritytest` | Mythic, orange | Mythic, orange | Pass |
| Normal death drop | Death probe | Gear + gold at death point | 3 items + 321 gold | Pass |
| Second death | Death probe | First corpse preserved | Two corpses, first intact | Pass |
| Reclaim | Death probe | Gear returned once | Returned, but starter kit duplicated | **Fail** |
| Save/load corpse | Death probe | Corpse and gear persist | Persist | Pass |
| Hell preservation | `__hell.enter()` probe | Inventory/gold preserved | Preserved | Pass |
| Valhalla preservation | `__valhalla.enter()` probe | Inventory/gold preserved | Preserved | Pass |
| Heaven preservation | `__heaven.enter()` probe | Inventory/gold preserved | Preserved | Pass |
| Special death total | `eventaudit` 6000 deaths | 2.5% nominal | ~2.48% actual, within tolerance | Pass |
| Valhalla boss death | `eventaudit` 1500 boss deaths | 15% | ~14.85% unconditional, within tolerance | Pass (intended design, C5) |
| Event probabilities | `events` statistical runs | Rift 15%, Past 10%, etc. | Within tolerance | Pass |
| Hidden room return | `secrettest` etc. | Same level/position/camera | Restored | Pass |
| Game Boy save | `gbtest` reload | Collection, level, HP, unlock persist | Persist | Pass |
| Game Boy travel | `gbtraveltest` | Return to saved spot; no boss repeat | Pass | Pass |
| Four-player independent packs | `party4test` | Each keeps own weapon/armor | Pass | Pass |
| Four-player party wipe | Browser probe | Each knight's gear drops | Only host gear drops | **Fail** |
| Four-player boss scaling | `party4test`/`bossscaletest` | 130% at four | 130% | Pass |
| Summon chip tap | `paltest` | Tap at current chip calls | Old coordinates miss | **Fail (test)** |
| Bigfoot attack | `lunartest` 5 runs | Hits within 240 frames | 2/5 missed | **Flake** |
| FNAF room | `fnaftest` 3 runs | FNAF room | 1/3 opened concert | **Flake** |
| Event panel count | `eventaudit` | 24 | 25 | **Fail (stale)** |
| Live install assets | `curl` | 200 | 200 | Pass |
| Preview manifest | Browser logs | 200 | 403 on preview host | Environment issue |
| Menu FPS | Browser 2 s RAF count | ~60 | 121 frames / 2.012 s | Pass |
| 4-player FPS | Browser 3 s RAF count | ~60 | 181 frames / 3.010 s | Pass |
| JS heap | Browser `performance.memory` | Stable small heap | 8 MB menu, 11 MB play | Pass |
| Load time | Navigation timing | Fast | 325 ms cached | Pass |
| JS syntax | `node --check` all `js/*.js` | No syntax errors | 0 errors | Pass |
| Script tags | `index.html` scan | No duplicates | None | Pass |
| Service worker coverage | `sw.js` scan | All JS cached | All present | Pass |

### I3. Event catalog and probabilities

Top-level events from `js/eventdiag.js` plus Bard:

| Event | Trigger | Chance | Tested |
|---|---|---:|---|
| The Rift | Run start | 15% | Pass |
| The Past | Run start | 10% | Pass |
| The Hunter | Run start | 1% | Pass |
| Pirate Raid | Run start | 10% | Pass |
| The Old West | Run start | 3% | Pass |
| The Bride | Run start | 1% | Pass |
| Godzilla | In play, once | 1% | Pass |
| UFO Crash | Level load | 1% | Pass |
| The Mimic Chest | Level load | 1% | Pass |
| The Ancient Giant | Level load | 1% | Pass |
| The Kraken | Level load | 1% | Pass |
| Pizza Delivery | Level load | 1% | Pass |
| The Clover King | Level load | 1% | Pass |
| The Pelican | Level load | 1% | Pass |
| The Wasteland | Level load | 1% | Pass |
| The Diplomatic Fish | Level load | 0.1% | Pass |
| The Lunar Cheese Crisis | Hidden room | 0.001% | Pass (flaky) |
| The Hidden Room | Level load | 45% | Pass |
| Dragon's Hoard | Chest open | 5% | Pass |
| The Game Boy | Chest open | 1% | Pass |
| Hell Gate | Death | 1% | Pass |
| Valhalla | Death | 1% normal / 15% boss | Pass |
| Heaven | Death | 0.5% | Pass |
| The Sunken Sea | Pit fall | 1% | Pass |
| The Rancor | Pit fall | 1% | Pass |
| The Skeleton Bard | Boss encounter | 1% | Pass |

Hidden-room variants (conditional on the 45% secret room):

| Room | Chance of a secret room | Tested |
|---|---:|---|
| Concert | 1% | Pass |
| Poker | 1% | Pass |
| Dev room | 0.1% | Pass |
| Aquarium | 1% | Pass |
| Disco | 0.5% | Pass |
| Fortune | 1% | Pass |
| Mirror | 0.5% | Pass |
| Ghost | 1% | Pass |
| FNAF | 1% | Pass (flaky) |
| Lunar | 0.001% | Pass (flaky) |

### I4. Campaign boss list

| # | Boss | AI |
|---:|---|---|
| 1 | Gate Warden Morvath | brute |
| 2 | Ossuary Sentinel | brute |
| 3 | Foundry Colossus | caster |
| 4 | The Frost Revenant | brute |
| 5 | Thorn-Beast of the Grove | flyer |
| 6 | The Drowned Bishop | caster |
| 7 | Iron Marshal Vane | duelist |
| 8 | The Bone Merchant | summoner |
| 9 | The Storm Herald | caster |
| 10 | Magma Tyrant | brute |
| 11 | The Obsidian Knight | duelist |
| 12 | Glass Seraph | flyer |
| 13 | The Hollow King | lord |

### I5. Browser and static checks

- `node --check` on all 83 `js/*.js`: **0 syntax errors**.
- `index.html`: **no duplicate script tags**; all JS files are referenced by the service worker.
- Service worker: `hv-v129`.
- Live site: `index.html`, `manifest.webmanifest`, `sw.js` all **HTTP 200**.
- Preview host: manifest **403** (preview auth), then 200 on retry; not a live-site defect.
- Browser console: no game JavaScript errors; only the expected audio autoplay warning and the preview manifest 403.
- Menu: **121 frames / 2.012 s** (~60 FPS).
- Four-player play: **181 frames / 3.010 s** (~60 FPS), 3 enemies, 4 knights.
- JS heap: **8 MB** menu, **11 MB** four-player play.
- Cached load: **325 ms**, 89 resources.

---

## Final Assessment

Hollow Vigil's core is real and broadly working. The campaign, events, hidden rooms, Game Boy, co-op, saves, and economy are not placeholder systems; they have working code and meaningful test coverage.

Before adding hundreds of new events, make the **test suite deterministic**. The co-op death ownership bug, the starter-kit duplication and the **event diagnostic** are fixed. Normal death returning to level 1 is confirmed design. Valhalla's 15% boss rate is settled as intended design (C5); do not treat it as a defect.

No game code, balance, probability, content, or player save was changed during this audit.
