# Elderglen v3 — Epic arcs design (pre-content)

Status: **implemented behind the `EG_EPICS=1` flag** (`engine/epics.js`, `test/epics.test.js`); with the flag unset the registry is inert exactly
as before. The arcs below were built as three staged epics — `castle_wyrm`, `mere_spirit`, `drowned_church` — with deterministic kernel
triggers (predicates over layers, gates, omen, witnesses, clocks, events), turn-paced stage progression, stage-granted epic clues
(`e1`–`e3`, `m1`–`m3`, `f1`–`f3`, shown in the journal and presentable as evidence), a staged **boss confrontation** in the final stage
and multiple outcomes that colour the epilogue. They grow out of the **story-core case** (layers, magic, gates, omen) and the **living body**
(venue cues, stimuli, percepts), never replacing the murder case — they are pressure that runs beside it.

Boss confrontation (new player tool `EPIC_ACT { approach, epicId? }`, handled deterministically by `engine/epics.js` and the rules parser):
- Every stage that carries a boss creates `entry.boss` (`name`, `resolve`/`maxResolve` = 3, `round`); exposed in `view.epics.active[].boss`
  and in the Director context. Each turn the boss pulses (`EPIC_BOSS` event, hurts a player in its lair, pushes a clock).
- The player answers with an approach from the epic definition: `fight` (combat), `bind` (observation), `parley` (charm),
  `ring` (observation, drowned church), `plunder` (stealth, drowned church), `flee` (always available; costs HP, no progress).
  Natural language is mapped by the rules parser: "I bind the wyrm with the old pact", "I ring the bell for the dead",
  "I offer the spirit a name", "I steal the ledger from the drowned church", "I flee from the spirit".
- A successful check removes 1 resolve (bonus when the right clue/layer/truth is in hand), a failure costs HP (`EPIC_BOSS_HIT`).
  At 0 resolve the epic completes with the chosen `outcome` (`EPIC_COMPLETE`, flags `epic_<id>`, `epic_<id>_outcome`, epilogue stanza),
  `endingFacts.epics` carries active/completed arcs to the Ending Agent and the deterministic fallback epilogue.

Design principles
- An epic never decides the murder verdict; it can add evidence, threats, witnesses, or change *how* the case ends.
- Every stage is observable: a Director cue, a body stimulus, a new clue or testimony, and a line in the journal/chronicle; players must be able to infer the rules by play (no invisible clocks).
- Each epic has at least two exits: **contain/bind** (costs resources, trust or a gate) and **let it wake / unleash** (short-term gain, larger final price). No pure "game over" branches before the final act; failures raise heat, destroy clues, hurt relationships or change the epilogue.
- Triggers are deterministic from existing state: case layers (`old_pact`, `serpents_wake`, `rebel_pledge`, …), gates opened, clues found/destroyed, omens read, venue changes (`fight_club`), clocks (`rumor_fire`, `lord_patience`, `dawn`), and world flags (`truthTold`, `tavernOwned`, `villageUnlocked`).

---

## Epic 1 — The serpent under the keep (`castle_wyrm`, whims: the old power of the forest)

**Myth:** The Harmon line did not build the Black Keep on the hill; they built it over something older that was already sleeping there. The serpent carved over the gate is not heraldry — it is a warning, and the wyrm beneath the floor is real. The old pact of the forest (`old_pact` layer) was the village's side of a bargain: blood given freely keeps the wyrm asleep.

**Awakening (deterministic triggers, any two of):**
- the case carries the `serpents_wake` or `old_pact` layer **and** the omen was read (`story.omenFound`);
- `castle_in` was opened with a `SET_GATE` by the Director, a forced `disguise` entry, or the player carries `c2` (the keep-issue dagger/weapon trace) into the great hall;
- `lord_patience` reaches 6 **and** `truthTold` is true (the Lord is cornered and reaches for the old power);
- a fire/brawl/crowd event happened in `lord_castle` (violence wakes what sleeps under stone).

**Stages:**
1. **Whispers in the stonework** — the keep's braziers gutter, the serpent relief's eyes catch a little light, guards hear scratching below the cellar. Director context gets `epic: castle_wyrm stage 1`; cue `DIRECT_BEAT keep: serpent_eyes` → body percept "Something shifts beneath the keep. The torch flames lean toward the gate."; one witness among the keep staff gains `knows: ['serpent:stirring']`. Omen hint appears in the journal.
2. **The stair that should not exist** — a new place `castle_stair_under` opens (narratively via `SET_GATE` + `OPEN_SCENE('serpent_stair', lord_castle)`); a new clue passport `e1` "A black scale, wet, shed on the keep stair" and `e2` "A prayer-chain of iron, recently broken" appear. The Lord offers a deal: silence for a pass/coin/favour. Refusal raises `lord_patience`.
3. **Feeding the wyrm** — the epic offers two levers: give it a culprit (accelerate a false accusation: `heat +1`, `lord_patience` drops, the wyrm settles) or keep the truth (the stair floods with cold, a witness breaks by `favor`/`trust`, and the wyrm's awakening clock advances). The Director may `SET_ORDER`/`DISPATCH_PATROL` to seal the hall; if the player is inside when it closes, an escape scene opens (`DIRECT_BEAT castle: doors_seal`).
4. **The serpent opens one eye** — if the clock hits its end during the final act: the great hall catches fire as the wyrm turns under the flagstones, `chandelier_falls`, `blackout`, guards scatter; characters with `favor` toward the Lord get a chance to switch sides; the irrefutable evidence `e3` ("Serpent-scale dust on the Lord's sleeve") can be presented to break the Lord as an accomplice even if he is not the killer.
5. **Resolution:**
   - *Bind it again* (restore the pact): carry the old pact's token (rowan/charm) to the omen place, cost 2 turns + a gate method `old_pact` / Elyra trust ≥ .5 — the wyrm sleeps; the Lord's fate softens (epilogue: keep stands, debt forgiven).
   - *Let it wake*: the keep is cracked open; the Lord's fate is sealed by the creature; the final epilogue adds the drowned bells of the keep; unsolved cases turn into `fallen`/`other` epilogues.
   - *Trade it*: confess on the stair (killer + player alone) — the wyrm takes the murderer; verdict can become `retained` variant of `solved`/`unsolved` (kernel chooses the canonical verdict; epic adds an epilogue stanza).

**Body/stage:** `castle_in`/`castle_ext` stages get `DIRECT_BEAT` accents (`keep_rumble` → SHAKE, `torch_flare` → LIGHT, `wyrm_eye` → COLOR cold + SOUND low); in the living body (when the keep interior is live later) `stimulus({type:'percept', text:'The floor shudders...', salience: 0.9})`.

**Proof plan:** unit tests in `test/epics.test.js` style: trigger only when ≥2 conditions, stage advances once, Director sees `epicContext`, cues mapped, Bind outlet consumes the token and closes the epic, Wake outlet changes fates without overriding the verdict; headless scenario playtest seeds with `serpents_wake`.

---

## Epic 2 — The spirit beneath the mere (`mere_spirit`, water spirit at the herbalist's hut)

**Myth:** The black mere beside Elyra's shack is not water — it is a held breath. Something old drowned there when the village was young, and it has been dreaming under the surface ever since; the lily pads and the "skeleton reflection" are its dreams showing through. Elyra's line has kept it quiet with charms, herbs and small blood-tithes. When the murder's old magic (`old_pact` or a magic-active case) touches the lake, the spirit starts to rise.

**Awakening (any two):**
- `herbalist_shack` is entered while the case is magic-active (`case.magic.active`) or the omen there was read;
- the player gives the lake something (drops an item in the water, performs `STORY_SOCIAL`/favour for Elyra with `old_pact` layer active, or takes the `token`/`offering` gate route);
- a `CONFESSION` or a death occurs in `herbalist_shack` (blood in the mere);
- `rumor_fire` reaches 4+ while the herbalist is trusted (the village starts whispering that Elyra feeds the lake).

**Stages:**
1. **The breathing mirror** — the mere's reflection stops mirroring the trees (stage cue `DIRECT_BEAT mere: wrong_reflection`, `MOON` light flicker, whisper percept to Elyra and anyone at the lake). Elyra's secret gains a new facet `knows: ['lake:awake']`; she may lie about it.
2. **The drowned hands** — at night the lake edge grows cold; a witness (Elyra, a stablehand or a spirit) gains testimony about a warm shape entering the water; new clue `m1` "Silt-stained ribbon knotted around a reed" (burnable: false, stealable: false) appears at `hut_garden`/`forest_bank`. Director can `OPEN_SCENE('mere_vigil', herbalist_shack)` — a night watch scene with roles `keeper`/`witness`/`offered`.
3. **The bargain under water** — the spirit speaks through reflections and cold breezes (only to those with `lore`): it offers to trade a truth for a memory or a name. Mechanically: a dialogue-like choice resolved via `STORY_SOCIAL`/`present` or a new story action `treat` with the spirit; the player can offer (a) the killer's name (truth: gains a witness statement, heat +1, `truthTold` can be triggered if traces exist), (b) a lie (a false witness, later contested by c2/c4), (c) an item (keeps it quiet for 3 turns), (d) refuse (spirit rises one stage; Elyra's trust drops).
4. **The mere rises** — water floods the causeway (hut_ext), the stage gets fog/rain cues (`SET_WEATHER storm`, `SPAWN_SMOKE`), `GATE` to `hut_in` can close unless Elyra's pact holds; the spirit manifests through omen signs — an omen read during this stage reveals the killer's *method* and *source* in its text (a magic-assisted evidence clue `m2`). Bodies at the lake get evacuation/startle percepts.
5. **Resolution:**
   - *Lay it to rest*: find the drowned spirit's token (new clue `m3`), present it while Elyra is trusted and the truth is told — spirit gives a full testimony (breaks all witnesses by `lore` once), lake calms; epilogue remembers its name.
   - *Bind it*: an old pact `forest_bond` + offering at the lakeside — the spirit sleeps for another generation; Elyra's fate is tied to the player's.
   - *Feed it*: let it take the murderer/killer — if truth is already told and the killer is on the causeway, the spirit drags them under; verdict stays `solved` but the epilogue turns dark; if the wrong person is offered, `heat` surges and Elyra becomes a witness against the player.

**Body/stage:** `hut_ext`/`forest` cues: `DIRECT_BEAT mere: ripples_stop`, `MOON/WEATHER` changes; audio cue `whisper_lake`; living body (if `hut_ext` gets live minds later): `stimulus({type:'percept', text:'The water breathes in and out.', data:{epic:'mere_spirit'}, salience: 0.8})`, actors near the mere get a `fear +0.15` body mood pulse.

**Proof plan:** magic-only trigger tests (no trigger on mundane cases), stage-specific cue mapping, Bargain outcomes are deterministic (truth/lying/item/refuse), epilogue stanzas; headless playtest on seeds with magic active + omen in `hut_ext`.

---

## Epic 3 — The drowned church under the black lake (`drowned_church`, forest)

**Myth:** Before the Gilded Ram or the Harmon keep, the forest's black lake had a church on its shore and a bell in its tower. When the first lord came, the village chose the Lord over the old church; the lake took the church, the bell and the priest, and has held them under the water ever since. The fishermen still say the bell tolls once every generation on the night someone of the old blood is murdered.

**Awakening (any two):**
- the `forest` gate is opened at night (`forest_bond`, `elyra_token`, or force) **and** a `TRIGGERED_EVENT bell_tolls` happened in the forest;
- a case carries the `old_pact` or `rebel_pledge` layer and the forest witness speaks (`witnessBroken` on a forest witness);
- the player searches the `forest_bank` after reading the forest omen; or a fire/crime happened at `forest` (blood in the lake);
- the `dawn` clock reaches 7+ while the case is unsolved and the forest gate is open (the lake rises with the morning fog).

**Stages:**
1. **The far bell** — a single bell tolls from the forest at dusk (cue `SOUND bell`, `DIRECT_BEAT forest: bell_underwater`, percept to everyone in `forest`). A new rumor spreads: "the lake is remembering".
2. **Bubbles and rooftops** — the church's weathercock breaks the surface at `forest_bank`; a new clue `f1` "A barnacled weathercock, still warm" appears; the forest witness gains a second sentence about a light under the water. Director can `OPEN_SCENE('drowned_vigil', forest)` (participants: forest rebels/spirits/player; roles: `diver`/`watcher`/`skeptic`).
3. **The tide that climbs** — the lake rises: `forest_bank` becomes flooded; searching there costs an extra turn unless the player has a rowan charm or a favour from the forest; a drowned spirit (new witness proxy) can be questioned only by `lore`/`omen`. The Director uses `SET_GATE forest` to close the road or `TRIGGER_EVENT storm`/`fog`.
4. **The church rises** — when the epic clock peaks (or the player forces it by diving/presenting the weathercock to the rebels), the church surfaces half-drowned: stage cues `DIRECT_BEAT church: spire_rises` (SHAKE, fog, bell tolls), `OPEN_SCENE('drowned_mass', forest)`; new evidence `f2` ("The priest's ledger, ink still wet") and `f3` ("A bell-clapper wrapped in the old lord's writ"). The old church's ledger names the Lord's line's original crime — usable to pressure Lord Harmon or clear the killer's family name (optional truth layer).
5. **Resolution:**
   - *Ring the bell for the dead*: ring the recovered bell-clapper at the omen place (1 turn, present `f3`) — the church sinks peacefully, forest witnesses all break once (their long silence ends), `forest_bond` is granted; epilogue adds the bell's last toll.
   - *Let the church stand*: leave it risen — the rebels gain a symbol (their plan progress jumps, `rumor_fire +2`), the Lord sends guards to close the forest (`DISCLOSE`/`DISPATCH_PATROL`), and the final verdict epilogue records whether Elderglen chose the old faith or the keep.
   - *Plunder it*: take the ledger for the player's own leverage (adds a `truth` token usable in a false accusation or in a trial scene; `heat +1`), the lake turns hostile for the rest of the case (forest searches cost extra, forest witnesses refuse unless threatened).

**Body/stage:** cues `SOUND bell`, `WEATHER fog/storm`, `DIRECT_BEAT` accents; if `forest` gets a living scene later: `stimulus({type:'percept', text:'The bell tolls under the water.'})`, ambient water sound; stage `forest` could add a temporary emergent geometry (spire splats) on a later art pass.

**Proof plan:** trigger tests on forest gate + bell event / forest witness; search-cost modifier; witness break-by-bell path; ledger as optional truth layer does not leak into `publicView`; epilogue variants; headless playtest watching `forest` scenes and forest witness breaks.

---

## Cross-epic integration
- `engine/epics.js` already exposes `evaluateEpics(state, {turn})`, `epicContext(state)`, staged events and `view.epics`. Each arc registers as one epic definition with 3–5 stages and a small state machine (`stage`, `startedTurn`, `outletsUsed`).
- New story actions for content pass: `TREAT` (lake bargaining), `RING_BELL`, `OFFER_TO_WYRM`, `DIVE` — thin wrappers over `STORY_SOCIAL`-style validations; all deterministic, all logged.
- `SceneDigest` gets `epics: { id, stage }` in `story` or a top-level `epics` field for the Director.
- Epilogues: `agents/ending.js` already receives `epics.active/completed` via `state.epics` and `view.epics`; extend `endingFacts` with `epics` stanzas and let the Ending Agent weave them into paragraphs/fates (still validated against kernel facts).
Content gate: `EG_EPICS=1` enables the three registry entries in `engine/epics.js`; without it they stay inert (and the existing draft-epic test remains green). A live CLI playtest (seed 41002, 24 turns) triggered and completed all three arcs in one case — see `docs/POLISH_M6.md` and `tools/README.md` for the turn-by-turn log.
