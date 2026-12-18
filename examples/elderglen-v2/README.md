# Elderglen v2 — deterministic referee · autonomous characters · bounded Director

New agent architecture built from `docs/AGENT_ARCHITECTURE.md`. The legacy `examples/elderglen/` app
remains untouched as a reference; v2 is a clean rebuild.

## Run

```sh
cd examples/elderglen-v2
node server.js                # http://127.0.0.1:8790/
# or: PORT=8790 node server.js
```

The OpenCode API key is read from `OPENCODE_API_KEY`, `examples/elderglen-v2/.env.local`, or
`examples/elderglen/.env.local` (as `OPENCODE_API_KEY=...`).

Character agents and the Director have **no deterministic fallback** (no template narration, no
`WAIT` substitution). Their failures are conservative but not destructive:

- Successful character answers, their events and personal history are committed immediately.
- If some character agents time out / error / return no valid typed command, the turn is saved as
  `pending` (`partial: true`, `stage: "characters"`, `failedCharacters: [...]`). The UI keeps all
  received replies/events and shows **Try again**. `POST /api/turn/retry` calls **only** the missing
  agents with their saved observation packets, then continues the turn.
- If the Director times out / errors / returns an empty `narration`, the turn is saved as `pending`
  on stage `"director"`; all character results remain, and **Try again** calls only the Director.
- While a turn is pending, a new `/api/turn` returns HTTP 409 (press Try again first). Replaying the
  same `turnId` after completion returns the cached result.

## Tests

```sh
cd examples/elderglen-v2
node --test test/*.test.js       # 46 tests: engine, contracts, flow, parser, plans, features, items, HTTP API
```

## What is implemented

| Layer | Files | Responsibility |
|---|---|---|
| Deterministic RNG / pre-rolls | `engine/rng.js` | Seed streams, `RollPacket` for all actors × skills generated before any LLM call, deterministic skill checks, visual modifiers |
| World skeleton + creation tools | `engine/world.js` | Seed-fixed killer, victim, clue layout (`clueLayout`, max 2/location, all 6 locations), cap of **8 characters** (6 core + 2 extras), deterministic daily routines, personal goals, base relations, `applyStartCommands` (incl. `SET_ROUTINE`), `migrateState` for legacy saves, `publicView` |
| Tool contract | `engine/registry.js` | 63 typed tools with required args, agent permissions, logical + visual effect descriptions (`WORK`, `ADAPT_PLAN`, `SET_ROUTINE`, `SET_NPC_PLAN` included) |
| Rules | `engine/rules.js` | Affect deltas, strikes (10 max; enraged at 5), crimes/guard orders, clues, progress (murder solved only with killer punished), player's three goals, personal-goal progress & pride (`GOAL_ACHIEVED`), beliefs + deterministic search/pursuit, rare NPC clue finds |
| NPC storylines / plans | `engine/plans.js` | 10×10×10 deterministic story pools per character/archetype (1000 combinations each, seeded pick); `SET_NPC_PLAN` lets Start Agent author custom plans; `ADAPT_PLAN` lets a Character Agent rewrite its active beat to fit the world/player; deterministic action matching, beat rewards, one full turn of rest between beats, `PLAN_BEAT` / `PLAN_COMPLETE` / `PLAN_ADAPTED` private events, blocked-target detection, spouse taboo |
| Off-stage cast | `engine/world.js` | Every extra not on the 8-person screen roster still exists in `state.offscreen` (rebel bosses, guard captains, spies, hands...) — valid report recipients and plan targets, receive reports in their inbox; promoted/demoted on `SELECT_EXTRAS` |
| Epic-event procedure | `engine/epics.js` | Prepared kernel procedure for future large arcs (draft ideas: castle serpent, forest spirits, drowned church under the lake — disabled): registry of definitions, deterministic trigger evaluation (`flagsAll/Any`, `plansCompleted`, `beatsDone`, `fromTurn`), staged progression (`EPIC_TRIGGER` / `EPIC_STAGE` / `EPIC_COMPLETE`), Director context and `view.epics`; content intentionally not implemented yet |
| VisualState | `engine/visual.js` | Weather, fog/smoke/dust, lighting, props, camera, color grade; logical modifiers for stealth/observation |
| Tool executor | `engine/commit.js` | Character & Director tools with deterministic conflict priority; duels; weather/atmosphere tools; `WORK` applies routine activity and profile-weighted goal progress |
| Turn loop | `engine/turn.js` | Pre-roll → intent → player tools → beliefs/pursuit → day clock & routines → parallel character agents → commit successful → TurnReport → Director → chapter/ending; partial failures become `pendingTurn`; `retryTurn` finishes only missing agents/Director |
| Intent parser | `agents/intent.js` | **LLM-only** freeform intent hints (no keyword/regex action parser): one quick classifier call returns <=4 typed tool hints; the raw player action is passed verbatim to Character and Director agents (`scene.playerAction` / `context.playerAction`); `SAY.text` must come from the player's own words; if the classifier fails the raw words become a public `SAY` fallback |
| Act I consequences | `engine/consequences.js` | Deterministic consequences after commits: unaddressed hostile speech -> `ROOM_REACTS` + heat; Bram warning -> ejection to the square + tavern bar ban (`MOVE` to tavern rejected while banned); witnessed player crimes open a `WARRANT`; Lord patience >= 6 + defiance -> arrest order; the watch enforces open warrants with `DETAIN{target:'player'}` -> arrest ending; plain `SAY`/`THREATEN`/`ATTACK`/`DETAIN` targeting of `player` works for NPCs |
| Character agents | `agents/character.js` | Persistent full personal history (no `memory_write`), observation packet with beliefs/search state/goal/routine/time, typed commands + affect deltas, parallel calls; no template fallback |
| Start agent | `agents/start.js` | Creation tools only: skills (sum 5), mystery flavour, clue text, cast masks (incl. personal goal), extras, simple relation modifiers, optional LLM-authored routines (`SET_ROUTINE`, max 2 NPCs) and storylines (`SET_NPC_PLAN`, max 3 overrides), opening, atmosphere; ≤10 s hard budget, deterministic skeleton defaults still apply on timeout |
| Director | `agents/director.js` | Global context, short `narration` + 0–2 typed Director tool calls; never writes NPC dialogue; no template narration — failure leaves the turn pending for a Director-only retry |
| Chapter agent | `agents/chapter.js` | Chapter card + optional queued Director beat + atmosphere at boundaries |
| Ending agent | `agents/ending.js` | Verdict/fates/epilogue/ending scene validated against kernel facts |
| HTTP API + UI | `server.js`, `public/` | JSON API, idempotent `turnId`, `/api/turn/retry`, session persistence in `sessions/` (legacy sessions migrated on load), playable UI with CSS VisualState rendering, personal-goal/routine/proud display and a «Try again» button |
| Partial-failure preservation | `engine/turn.js` | `pendingTurn` saves failed observations + stage; successful answers are never deleted |

### Characters: goals, routines, pride

- Every NPC starts with a **personal goal** (deterministic default per character, optionally refined
  by the Start Agent via `SET_CAST_MASK.goal`). Core examples: Lord Harmon — power/standing;
  Lady Harmon — power of her own; Elyra — vengeance/peace; Igan — win Mira's hand (`woo`); Bram —
  protect the Ram and Mira (`protect_tavern`); Mira — buy her freedom (`wealth`). Extras get goals
  from their agenda/archetype.
- Goal progress is deterministic and profile-weighted: clue finds in a fitting search advance `investigate`;
  `SEDUCE` Mira strongly advances Igan's `woo`; `HELP` advances `protect_tavern`; `REPORT`/`DETAIN`
  and orders advance `favor`; `STEAL` advances `wealth`; `ATTACK`/`THREATEN` advance
  `vengeance`/`standing`; `WORK` advances according to routine. Off-target deeds are heavily
  discounted, and routine `WORK` alone can only reach 50/100 — finishing a goal requires deeds that
  fit it. At 100 the character becomes `proud`, emits `GOAL_ACHIEVED`, and the next observation
  tells them so.
- **Daily routines** are deterministic (`morning/noon/dusk/night` → location + activity) and move
  characters at each phase change unless they have a busy order (`search/arrest/follow/hunt/duel`),
  are fighting, or are hidden. The Start Agent can override up to 2 NPC routines with `SET_ROUTINE`
  or per-NPC `SET_CAST_MASK.routine`; unspecified phases keep defaults. Characters use `WORK` for
  their trade/routine and `MOVE` to follow their goals.
- The player has three fixed goals: **Solve the murder**, **Take the Gilded Ram**, **Take control of
  the village**, driven only by deterministic progress flags.
- **NPC clue rarity:** NPCs search for clues only if it fits their role/orders/goal (`investigate`,
  guard, search/arrest duty), roll a `hard` observation check, find at most 1 clue per search, and
  are limited by a personal 5-turn cooldown plus a global limit of one NPC clue find per 4 turns.

### NPC personal storylines — 1000 seeded variations per character, adapted by the LLM in play

Every core character and every extra archetype has a dedicated pool of **10 first-stage × 10
second-stage × 10 third-stage** intentions → **1000 combinations** before any LLM touches them
(`engine/plans.js`: 6 core pools + guards/spies/rebels/rebel_boss/hands/locals/spirits/seeker = 14
pools, each exactly 10/10/10). A deterministic seed + character id picks one index per stage, so the
same seed always yields the same storyline. The stages are ordered early (feel out / prepare) →
middle (act / pressure) → late (resolve / claim). Start Agent may still replace up to 3 with custom
LLM-authored plans via `SET_NPC_PLAN {npc, title, beats:[...]}` (2–4 beats, validated).

- **A background intention, not an obsession.** The Character Agent sees title, active beat
  (`intent`, `advanceOn`, `target`, `location`, `count/need`, `blocked`, `ready`), upcoming beats.
  The prompt tells it to mostly live its life — work, routine, talk, react to the player — and to
  act on the beat only when it naturally fits the scene; it must not rush across the village every
  turn or steer every conversation to the plan. Beats also **rest**: after a beat completes, the
  next one is `ready` only two turns later, and talk-to-the-player beats (`say` + target `player`)
  need two moments by default. So plans progress at a natural pace through ordinary life.
- **Adaptation is a typed tool.** When the world truly changes (target dead/arrested/gone, lost
  opportunity, player interference, a real new opening), the agent calls `ADAPT_PLAN {intent,
  advanceOn?, target?, location?, reason?}`. The kernel validates/sanitizes it, replaces the active
  beat (count restarts, may be acted on the same turn), marks the plan `adapted`, emits a private
  `PLAN_ADAPTED` event; remaining beats stay. Invalid parts are ignored; a completed plan cannot be
  adapted.
- **Only the kernel scores.** Matching executed deeds (`seduce`, `offer`, `help`, `threaten`,
  `search`, `found_clue`, `work`, `move`, `report`, `detain`, `steal`, `attack`, `rumor`, `lie`, …)
  advance the active beat; `SAY` counts toward a targeted beat only when that target shares the
  scene. Director orders and player actions never advance an NPC's plan. Beat completion grants goal
  progress (`PLAN_BEAT`), finishing adds a bonus and emits `PLAN_COMPLETE`; the character becomes
  proud when the goal hits 100.
- **Lord and Lady Harmon may interrogate each other — one direction per turn.** Both pools include
  spouse-interrogation beats and `SET_NPC_PLAN`/`ADAPT_PLAN` may target the spouse. The kernel
  enforces that only one of them can interrogate the other per turn (the second spouse-directed
  SAY/INTERACT/THREATEN/OFFER/DETAIN/ACCUSE/ATTACK that turn is rejected with «the Harmon couple
  already had their quarrel this turn»); non-interrogation actions and next-turn retaliation work
  normally.
- **Off-stage cast.** Characters not on the 8-person screen roster are still real (`state.offscreen`)
  — e.g. the rebel Boss is normally off-stage, so «report to the Boss» works and the report lands in
  his inbox. Only if the Boss is truly gone does the beat turn `blocked` and invite `ADAPT_PLAN`.
  `ADAPT_PLAN` can also target off-stage contacts for `report`.
- **Routine vs ambition:** the daily routine does not drag a character away from a place where the
  ready active beat can be pursued (target co-located / beat location), so an LLM-chosen position
  sticks; a resting beat does not pin.
- Plan progress, `adapted`, `blocked` are visible in the debug UI / `publicView.characters[].plan`.

### Inventory — 100 icon-sheet items + bonus fishing rod, 10 typed uses each (1010 uses)

`public/item-icons.js` (and `item-catalog.png`) defines **100** items across weapon 18, armor 12,
potion 14, scroll 12, tool 12, treasure 14, food 8, gear 8, quest 2. **There is no fishing rod in
the icon catalogue**, so `engine/item-catalog.js` adds `it_fishing_rod` as a bonus (`extra: true`,
category tool, 10 uses, keywords include `fishing rod` / `удочка`) — 101 items / 1010 uses total.
Every item has exactly 10 bespoke uses in `engine/items-data/*.js` built with `U(use)` entries:
name, description, optional `target: 'other'`, optional skill `check` with `fail` effect, optional
`consume` override, and a declarative `effect` (hp, conditions, affect, strikes, player suspicion/
heat/publicity/wanted, light/smoke/fog/dust/weather/prop/sound/focus/shake/colorGrade, hide/escape/
moveActor, flags, journal, `hintClue`, tavern/village step, goal progress).

- **Data vs runtime:** `engine/item-catalog.js` is pure data + name/use matching; `engine/items.js`
  executes uses deterministically: target validation (must be present/alive for `other` uses),
  pre-rolled skill check via the turn's `RollPacket`, effect application, consumption, `ITEM_USED`
  event + visual cue, typed result. No LLM picks numbers or outcomes.
- **Tools:** `USE_ITEM {itemId, use?: 'u1'..'u10', target?}` (unknown use/item rejected cleanly),
  `TAKE_ITEM {itemId}` only for ground items in the actor's location (other locations and other
  people's items are rejected; stealing from inventories goes through `STEAL`). The free-form
  LLM intent hints map carried-item uses (`I drink the healing potion`, `I offer the potion to
  Mira`) to `USE_ITEM` and ground pickups (`I take the loaf of bread`) to `TAKE_ITEM`; without a
  working classifier the raw words still remain the action.
- **World placement:** deterministic `seedItems` gives the player `it_weathered_notebook`, thematic
  inventories to core characters and on-screen extras (Bram: tankard/iron key/debt contract; Lord:
  signet ring/deed/sealed letter/chalice; Lady: pearls/sleeping draught/silver ring; Elyra:
  antidote/poison/grimoire/herbs; Igan: hand axe/rope/gold coin; guards/spies/rebel/hands/locals/
  spirits get archetype kits), and spreads every remaining item on the ground across the six
  locations (≥5 per location). Old saves are migrated (legacy `it0` replaced by the notebook).
- **Exposure:** `view.items` lists carried items with their 10 uses; `view.hereItems` lists ground
  items in the player's location; `GET /api/items` returns the catalogue summary (`?id=it_...` for
  one item with all uses). Character observations include `itemsCarried` with the use list so NPCs
  can use their inventory via the same `USE_ITEM` tool.

### Rumours are backstage

Rumours exist in `state.rumors` and the Director's context (plus NPC private beliefs), but the
player never sees the rumour machinery: `RUMOR` events and their visual cues are filtered out of
turn events, public report, `visualCues` and `publicView` (no raw rumours or NPC `rumorsHeard`
texts; only an anonymous `rumorsHeardCount`). Narration is instructed to convey tension, averted
eyes, lowered voices and wariness instead of «a rumour spreads». Limits: one character-started
rumour per turn; the Director may seed at most one rumour every 3 turns (`SPREAD_RUMOR` rejected
with «rumours need time to simmer»).

### Prepared for big epic events (content intentionally not implemented)

`engine/epics.js` is the kernel procedure for future arcs such as the serpent under the castle, the
spirits of the forest, or the drowned church rising from the lake. Three draft definitions exist
with `enabled: false` / `status: 'draft'` and never trigger. Enabled definitions are evaluated by
the kernel after the turn's consequences against declarative triggers (`fromTurn`, `flagsAll/Any`,
`plansCompleted`, `beatsDone`), fire once, push `EPIC_TRIGGER` events and optional `visualCue`
payloads for the animation layer, carry staged progression (`stageId/stageTitle/stageText/visualCue`,
`advanceEpicStage` → `EPIC_STAGE` / `EPIC_COMPLETE`), and are exposed to the Director context and
`view.epics`. `state.epics` is migrated for old saves. Story/visual content and stage effects are
left for the epic pass.

The public UI is intentionally a lightweight renderer of `VisualState` + dialogue + narration; the
Ink Studio diorama renderer is meant to be connected in the graphics pass.

## API

- `POST /api/start {config}` → `{sessionId, view, start, bootMs}`
- `POST /api/turn {sessionId, action, intents?, turnId?}` → complete turn response, or a partial
  pending response `{partial: true, pending: true, retryable: true, stage, failedCharacters, error, dialogue, events, view, ...}`.
  Same `turnId` replays the cached result without another LLM call.
- `POST /api/turn/retry {sessionId}` → retries only failed characters and/or the Director; returns a
  complete or still-partial response.
- `POST /api/resume {sessionId}` → `{view, lastResponse}` (`view.pending` describes an unfinished turn)
- `GET /api/items` → `{catalogCount: 100, extraCount: 1, totalItems: 101, totalUses: 1010, items: [...]}`; `GET /api/items?id=it_...` → one item with all 10 uses
- `GET /api/sessions` · `GET /api/health`

Config: `{ godEntity, persona, difficulty, maxChars (6..8), seed, language, bloodsport, castMode, budgetUSD }`.

## Bounded latency

- Pre-rolls <1 ms.
- Intent parser: **LLM only** — one quick classification call (same working model as the rest of
  the game by default; `EG_INTENT_MODEL` overrides it, `off` skips the call; <=4 hints). The hints are
  advisory: the player's raw action is passed verbatim to the Character and Director agents and is
  always the action that happens. Automatic retry on timeout (4 s per attempt, 3 attempts, 12 s total);
  if all attempts fail, the raw words become a public `SAY` fallback. There is no keyword parser.
- **Direct gateway connection by default:** the server does not force LLM traffic through the Windows
  system proxy. A local VPN/proxy client (e.g. 127.0.0.1:10809) stalled whole bursts of character calls
  for 20–30 s while direct connections answered in 2–4 s. Set `EG_USE_SYSTEM_PROXY=1` only if direct
  access is impossible.
- Slow/flaky gateway resilience (`agents/call.js` `callWithRetry`): a stalled attempt is retried with a
  fresh per-attempt timeout before it can fail the turn.
- Characters run fully in parallel; per-character total budget 30 s = up to three attempts of 9 s
  (`EG_CHAR_TIMEOUT_MS`, `EG_CHAR_ATTEMPT_MS`, `EG_CHAR_ATTEMPTS`). Transient stalls no longer fail the
  whole turn for all NPCs.
- Dialogue re-voicing (up to 3 sequential speakers): 10 s per speaker / 6 s per attempt, whole pass
  capped at 20 s (`EG_DIALOGUE_TIMEOUT_MS`, `EG_DIALOGUE_TOTAL_MS`); a slow pass keeps remaining drafts.
- Director total budget 30 s = three attempts of 9 s (`EG_DIRECTOR_TIMEOUT_MS`, `EG_DIRECTOR_ATTEMPT_MS`).
- Start call budget 18 s; Chapter 15 s x2; Ending 30 s x2.
- `lib/llm.js` timeout is a total call budget (including body read and retries) — a stalled gateway
  can no longer multiply latency by retry count.
- The env overrides below do not add fallbacks; they only change how long a call waits before it is
  recorded as a retryable failure.

## Known limits / next steps

- Real provider latency observed on the current VPN was 5–20+ s per turn at times; with default tight
  budgets a turn may end `pending` and need «Try again». For live playtests we used
  `EG_CHAR_TIMEOUT_MS=25000`, `EG_DIRECTOR_TIMEOUT_MS=15000`.
- Public UI uses a CSS representation of scenes/atmosphere; the pixel-art diorama renderer (Ink Studio
  assets) is not wired into v2 yet.
- Tool handlers cover the full catalog but some narrative tools (e.g. `OPEN_SCENE` /
  `SCHEDULE_ARRIVAL`) are intentionally simple state machines and need gameplay depth in later passes.
- Start/Chapter/Ending agents still have deterministic skeleton/finalization fallbacks (Character
  Agents and Director do not). Start Agent can still time out or return cut-off JSON on slow routes
  and then uses the deterministic skeleton defaults (characters, goals, routines and 10×10×10 pool
  plans are still fully present).
- Epic events are scaffolding only (draft definitions disabled, no story stages/effects or
  animation content yet).
- Old sessions saved before cast cap 8 keep their original roster for compatibility; new sessions
  are capped at 8.

### V4 «Шоураннер» — живой сюжет, Лорд-убийца, Взрыв и арбитраж (см. `docs/V4_SHOWRUNNER.md`)
- Дело генерируется: жертвы, убийца — любой из 6 core включая Лорда (равный шанс), мотивы/способы из пулов, политическая казнь Лорда; coherent-валидатор.
- Лорд-режим: обвинение без теории и опоры уничтожает игрока (`crushed_by_lord`); с полной теорией — `LORD_FALLS` и Взрыв.
- `engine/showrunner.js`: предыстория 10 дней, карточки с противоречиями/голосами, режиссёрская библия (бог/Кадзима → стиль + механическая наклонность), beat-plan и арбитраж `STORY_OVER_MECHANICS`/`MECHANICS_OVER_STORY`.
- `agents/dialogue.js`: последовательная речь в сцене; главы планируют (`SET_CHAPTER_PLAN`, 15с×2, явный fallback), финал 30с×2 с фактами предыстории/Взрыва/хроники и канон-вердиктом.
- `engine/blast.js`: Акт II — Взрыв после вердикта (3 шага, босс, `BLAST_ACT` fight/rally/bargain/ride/hide/help, исходы died/exiled/rode_out/ruled/pact/survived).
- Реальный CLI-плейтест seed 21 (21 ход): Лорд-убийца и политказнь → три инсайта → `ACCUSE Lord Harmon` → `LORD_FALLS` → Взрыв → `blast_ruled` → LLM-эпилог; баги починены. 117/117 тестов, headless ok.

## Full transcript on resume
- `POST /api/turn` responses include the raw player `action` and the log shows it verbatim as "You: ...".
- `POST /api/resume` returns `history` (built by `buildHistory` in `engine/turn.js`): every saved turn with raw action/intents, narration, dialogue and key events, reconstructed from `runLog`, `recent` and `eventLog`.
- `public/app.js` rebuilds the whole log feed from `history` on continue/reload instead of replaying only the last response.

## Keep gate & word of the tavern (Act I)
- `engine/gates.js`: while `story.gatesOpen.castle_in` is closed, a player at `lord_castle` is on the gate step, not in the great hall. Lord and Lady Harmon count as inside (`inside: true` in Director context and observations): they do not see or hear the player, are excluded from `presentVisible`/`newEvents`/`playerAction`, and cannot be targeted by player tools (SAY at the gate drops the target and goes to the gate guard; OFFER/ACCUSE/ATTACK/THREATEN etc. are rejected with "the keep gate is shut").
- `engine/consequences.js`: arriving at the shut gate stations a roster guard there (if the cast has one) and logs `GATE_BLOCKED`; lingering a full turn on the shut step without opening the gate -> `GATE_TURNED_AWAY` and the player is walked back to `village_square`. An open warrant at the gate lets the guard arrest the player (arrest ending); with no roster guard the gate watch itself seizes a wanted player.
- The gate opens only through the story gate methods (report / service / summons / lady_invite / disguise) via `GATE{space:'castle_in'}`; the LLM intent classifier now knows GATE, STORY_ERRAND, STORY_SOCIAL and READ_OMEN and sees "Keep gate: SHUT/OPEN" in its context.
- Player-facing payloads hide the hall: `presentTurn`/`buildHistory`/`playerVisibleEvent` drop SAY/events whose actor is inside a shut keep, so Lord/Lady talking to each other (or to a guard) never appears as dialogue "to the player" on the step. The Director prompt forbids narrating any reply or reaction from inside the keep while the gate is shut.
- An NPC can `DETAIN` the player only with an open warrant or a witnessed crime from the same turn; guards cannot jail the stranger for mere words.
- Word reaches the keep: hostile public speech (room outbursts, `SOCIAL_BACKFIRE`) and witnessed player crimes send watch notes to Lord Harmon and his guards (`R.tellTheWatch`), open warrants appear in `observation.cityWatch` for the Lord and guards, and `addRumor` routes gossip about the stranger / the Harmons / crimes to the Lord and the watch even when they were not in the room.

## LLM referee, improvised primitives, jail (no keyword lists)
- **Social referee** (`agents/read.js`, one quick LLM call per turn in parallel with intent parsing): reads the player's raw action the way a GM would and returns `hostile`, `approach` (ask/help/deal/threat/insult/flirt/other), `defamesLord`, per-present-character `{tailored, reason}`, and (`when jailed`) `jail: {action: escape|wait|talk|bribe|other, approach: stealth|combat|charm}`. `Social.resolve`/`resolveRoom` use these hints for fit/insult/hostility — the hardcoded want-regexes and insult word lists are gone; the kernel still rolls the dice. The hints ride on `ctx.read` in `commit.js`.
- **Slander is a crime**: if the referee says the words/rumour defame Lord Harmon or his house, `SAY` (public) and `SHARE_RUMOR`/`LIE` record a `slander` crime and open a warrant with `againstLord: true` (no local witness needed). `consequences.tick` then has the Lord sign a decree from his keep (`LORD_DECREES`: writ, bounty, sealed gates, watch sent out) and the watch enforces the warrant next turn.
- **Intent repair**: the LLM classifier's tool calls are validated (registry required args + targets must be roster ids). Invalid calls (e.g. `SEARCH` without `target`, unknown target) are sent back to the LLM with the concrete validation errors (up to 2 repair rounds); nothing is silently dropped. `EPIC_ACT` without an active epic becomes `IMPROVISE`. Role aliases/typo regexes are gone: the LLM resolves ids from the roster in its context.
- **IMPROVISE** (`agents/improvise.js` + `engine/improvised.js`): any creation/performance not covered by other tools (trap, snare, ward, charm, ritual, barricade, distraction, spectacle, acrobatic stunt) is composed on the spot by an LLM improviser from generic primitives: an object has `kind`, `location`, `hidden`, `trigger: enter|now`, and <=3 effects from a closed set — `damage` (1..25, lethal false/true), `incapacitate` (1..5 turns), `move` (location), `affect` (fear/anger/trust/suspicion ±0.25), `heat` (-2..+2). The kernel validates/clamps them, rolls the skill (stealth for traps, observation for devices, charm for charms/rituals; stunts always happen), stores waiting objects in `state.improvised` and fires them on the first entrant who was not present at setup (same turn or later). Hidden traps are invisible to NPCs until they trigger; characters see visible improvised things in `observation.scene.improvised`, the Director sees all in `context.improvised` and narrates events literally. No hardcoded trap names.
- **Cells under the keep** (`engine/jail.js`): a successful `DETAIN(player)` (guard, Lord, gate guard) no longer ends the story — it jails the player for 3 nights/turns (`player.jailed {sinceTurn, untilTurn, by, reason, sentence}`), moves them to `lord_castle` (the cells) and marks the open warrants served. Crimes carry a `severity`: `capital` for assault, slander against the Lord, jail-break, murder/sedition/arson; `minor` for theft. A capital sentence (`sentence: 'death'`) means execution on `untilTurn`: when the deadline arrives with the player still in the cell, `tickJail` emits `EXECUTED` and sets pendingEnding `{reason:'executed'}` (ending verdict `slain`, fallback title "Hanged in the Square", the LLM epilogue writes the execution). A minor sentence is simply served: `RELEASED` on `untilTurn`, back to `village_square`, heat -1. While jailed only the release/execution clock runs and the referee reads the player's action: `escape` rolls stealth/combat/charm (success `JAIL_ESCAPE` frees them in the square before the deadline and adds a capital `jail_escape` crime/warrant; failure `JAIL_ESCAPE_FAILED` only costs the turn (the deadline does not move)); anything else is `JAIL_WAIT`. An NPC can only `DETAIN(player)` with an open warrant or a crime they witnessed this turn.

## The watch, the Lord in his keep, working magic, relaxed checks
- **The Lord stays in the keep** (`engine/watch.js`, `engine/consequences.js`): `LORD_COMES` is gone. A fresh `againstLord` warrant makes the Lord sign a decree (`LORD_DECREES`): writ of outlawry, bounty (+100), sealed gates, and **two virtual watchmen** spawned at `village_square`. `Watch.reportCrime` is called for every player crime (capital/againstLord) and sustained public disorder (`heat >= 3`). Watchmen move to the reported scene (`WATCH_MOVES`), reveal a hidden player who hid *at the reported scene* (`WATCH_FINDS_YOU`), give one warning on first sight (`WATCH_CHALLENGE`), and on the following turn **deterministically** seize a still-visible culprit (`ARREST` -> jail for 3 nights, death sentence for capital warrants). A visible culprit who bolts from a scene where the watch stands is chased to where they went (`WATCH_MOVES` with `pursuing:true`) and found if they hide there (`WATCH_FINDS_YOU`); walking onto waiting watchmen while wanted seizes the player on entry (`Watch.intercept`, no free blow). When the whole watch is dead the keep musters two fresh men after a full turn (`WATCH_MUSTER`). On any capital warrant / outlawry the village is on alert (`Watch.shelter`): ordinary villagers and the downed are hurried inside the keep behind the shut gate (`VILLAGERS_TAKE_COVER`; `ch.inKeep` makes `Gates.insideKeep` true, routine/scheduled moves skip them and a gate that was open is slammed shut), and they come back out when the watch stands down (`VILLAGERS_EMERGE`). Traps catch watchmen as entrants; watchmen are valid `ATTACK` targets. `MOVE` for `lord_harmon` is rejected while a hunt/againstLord warrant is active.
- **Elyra's magic works now** (`engine/magic.js`, hooks in `engine/items.js`, `engine/commit.js`): `conditionAdd: 'warded'` (Grimoire u6, Scroll of Warding u1/u3/u10, Spell Tome u3) raises a real ward over the caster's location for 4 turns (`WARD_RAISED`): hidden non-owners are revealed, non-owners cannot `HIDE` and cannot `MOVE` out (`the ward holds your feet`); the caster is unaffected. The ward breaks by an improvised `dispel` (`IMPROVISE`, new primitive `{type:'dispel', target:'ward'}`), when the caster is incapacitated/dead, or on expiry (`WARD_BROKEN`). `well_tainted` (Poison Vial u5) creates a tainted well (`WELL_TAINTED`); each following turn everyone at that location except the poisoner gets `poisoned` and loses 4 hp once per victim (`WELL_POISONED`).
- **Relaxed checks (strategy beats dice)**: `chanceFor` no longer subtracts the player's suspicion, and the player's chance floor is 0.35 (NPCs keep 0.05); player `ATTACK` always lands (combat skill scales damage, not hit/miss); player `IMPROVISE` always builds/performs as authored (no skill roll; stunts, traps, devices, charms, rituals, dispels); `DETAIN(player)` by an NPC/watch is deterministic when there is a warrant or fresh witnessed crime; jail escape uses the easy table and a failed attempt only costs the turn (no extra night); `ATTACK` reveals a hidden attacker.
- **Competent village**: watch moves on every reported crime, hidden-at-the-scene is found, Lord never exposes himself, Elyra's wards and poisons act mechanically, and victims' agents flee/call the watch via their own observations.

## Violence is decisive, not an HP grind (no hit-and-run)
- **One landed blow drops an ordinary villager** (`engine/commit.js` ATTACK, `R.isFighterChar`): a civilian (Bram, Mira, Elyra, Igan, Lord/Lady Harmon, stablehands, locals) hit by the player's ATTACK goes down at once вЂ” hp 12, `incapacitatedUntil = turn + 3`, mode `downed` вЂ” instead of standing there for five more stabs. Trained fighters (guards, watchmen, spies, etc.) take ordinary damage and go down only at <=25% max hp. A landed blow on a downed / helpless target (incap active) kills outright. At most **2 ATTACK calls per turn** (`registry.js`), so the only way to kill on the spot is to finish a downed victim in the same turn; the downed are skipped by the agent batch (`actorsAlive`) but remain visible in the room (`presentAt` includes living downed people). Witnesses for the crime are captured before the strike, so a downed victim still swore to what they saw.
- **A blow commits the turn**: after a player ATTACK (or an immediate damaging `IMPROVISE`), `MOVE`, `FLEE` and `HIDE` are rejected for the rest of that turn (`you struck a blow this turn вЂ” you are still standing over them and cannot slip away`). Strike, run and hide in the same turn is impossible; the watch arrives while the attacker is still at the scene.
- **Flight is chased, hiding is searched, the village takes cover**: see the watch bullet above. The result against a would-be genocide: the first knife drops one villager, the watch arrives and challenges before anyone can vanish, the victim is carried behind the keep gate with every other non-combatant, and the watch chases a runner and finds them in the forest. Resisting the watch needs a real plan (a trap or device that drops both watchmen, then a way through the shut keep gate); stabbing the watchmen one by one gets the player seized at the tick.
- **Prompts**: intent classifier (ATTACK = one blow, at most two; a described bolt/hide after a blow is still emitted so the kernel's refusal shows in the report), character (violence drops ordinary villagers; stay inside a shut keep on a manhunt), Director (decisive violence, the alert, the chase, the shut gate; a refused MOVE/FLEE/HIDE after a blow means the player never left — never narrate the escape as successful).
- **Tests**: `test/watch_magic.test.js` covers the decisive blow / committed turn / finisher / third-attack refusal, fighter damage, village cover + gate block + emerge, watch pursuit into the forest, hidden-attacker reveal, seize-on-entry intercept, watch muster, and a full `playTurn` integration (strike + attempted bolt, watch challenge, cover; next turn chase + find).


## Manhunt lockdown holds (fixes from the manual genocide run, session eg2-fde310d7b9)
- **Only real guards get search orders** (`R.isPatrolGuard`): witnessing a crime gives `search` orders to guard/watch/captain/sergeant/soldier witnesses вЂ” never to Lord/Lady Harmon (faction `harmon` alone is not enough) and never to spies. The Lord rules from the keep; he is never assigned a chase.
- **Nobody inside the shut keep marches out** (`R.updateBeliefsForTurn`, `processTurnStart`): deterministic pursuit skips `inKeep` villagers, anyone `Gates.insideKeep` (Lord, Lady, sheltered), and Lord Harmon always; routine and scheduled arrivals also skip them. Characters inside the keep cannot "see" the player standing on the gate step. `Watch.shelter` pulls any `inKeep` villager who leaked outside back behind the gate on the next alert tick (`VILLAGERS_TAKE_COVER`).
- **The gate stays barred to a wanted stranger** (`ST.attemptGate`): while a warrant is open and the manhunt alert is on, `GATE castle_in` fails with `why:'barred'` вЂ” no auto-favour, no service pass-in, no killing inside the keep in the same turn.
- **Jail escape is a real escape** (`Jail.attemptEscape`, `Jail.jailPlayer`, `Watch.tick`, `commit.js`): a successful escape comes up **hidden** in the square (`player.hidden = true`), so a villager camping the square cannot `DETAIN` the escapee the same instant; the watch no longer false-triggers `pursuing` from the cells (`meta.playerStart.jailed`); `jailPlayer` cancels an active deathmatch; NPCs cannot `ATTACK`/`DETAIN` a jailed or hidden player; walking visibly onto waiting watchmen while wanted is still seized on entry (`Watch.intercept`).
- **A dead tavern-keeper cannot eject anyone** (`consequences.js`): no WARNING/EJECTED teleport once Bram is dead.
- **Intent prompt**: never copy an action description into `SAY.text`; indirect speech ("remind the guard that X") is not SAY unless actual words are given.
- Tests: `test/watch_magic.test.js` adds the lockdown-holds test, the gate-barred/jail-escape-hidden/no-false-chase/jail-cancels-duel test, and the dead-innkeeper test (157 tests total).


## Spies, hiding, and breaking into the Black Keep
- **Hiding is a contest, not a switch** (`engine/hide.js`, `engine/watch.js`, `engine/consequences.js`): a hidden player at the same location as searchers is tested each alert tick with a deterministic seeded roll (`rngFor(seed,'search-hidden',turn,searcherId)`). Searchers are guards/watchmen/spies (`R.isPatrolGuard`, which now includes spies) and any character with `search|arrest|patrol|hunt` orders. Guards/watchmen start at 20% (+15% when actively searching, +12% per point of observation minus the player's stealth); spies start at 55% with +2 effective observation and +15% when searching в†’ 95% cap. Hiding from ordinary watchmen works roughly a third of the time per tick; a spy reads the room and pulls you out almost always. A find emits `HIDDEN_FOUND` (spy vs guard text) and leaves the player standing in the open for the next agent batch; watchmen finding a hider still emit `WATCH_FINDS_YOU`. Spies are also `isWatchAuthority`: the watch's word (warrants, last known location) reaches them like guards.
- **The keep gate can be forced** (`engine/siege.js`, `engine/improvised.js`, `engine/items.js`): the shut `castle_in` gate has 3 breach points (`state.siege.gate {hp:3,max:3,broken}`). Destroying it with fire, acid, explosives, a ram, a hammer or a ritual sets `broken` and opens the gate for good (`GATE_BREACHED`; `Gates.castleGateOpen` stays true, `Watch.shelter` cannot re-bar it, the villagers at `lord_castle` become reachable). Partial hits emit `GATE_HIT` with the remaining hp. Climbing over the wall (`KEEP_CLIMBED`) sets `player.insideKeep`: the player is in the hall while the gate stays shut, can target/attack/speak with the inside villagers, inside agents see the player (character observations/dialogue/social/read/intent contexts use `Gates.hiddenInKeep` = inside && player not inside), the gate guard no longer turns them away/sits on the step, and the watch on the step does not see them; leaving the keep (MOVE/FLEE) or being jailed clears the flag. Both breaking and climbing are loud capital crimes (`sedition`/`trespass` warrants, witness list, `reportCrime`) and bring the watch.
  - `IMPROVISE` has a new closed primitive `{"type":"breach","target":"gate"|"castle","power":1..3,"mode":"destroy"|"climb"}` вЂ” the LLM improviser composes it at `lord_castle` against a shut gate (explosives/fire/acid/ram/magic for `destroy`, rope/grappling hook/ladder/ritual for `climb`); the kernel validates and applies it immediately for `now` objects. Watchmen standing at the location are now valid targets of improvised `now` effects (damage/incapacitate/move), and watchmen go down (incap 3) at в‰¤25% hp like fighters.
  - Carried item uses hit the gate too (`Siege.GATE_USE`): alchemist's acid u6 (2), scroll of fireball u2 (3) / u8 (2), fire bomb u2 (2) / u8 (1), warhammer u6 (2), elixir of strength u4 (2) / u2 (1), crossbow u3 (1) в†’ gate damage; grappling hook u1/u2/u5 and rope coil u1/u4 в†’ climb over the wall instead of their generic escape move. Items only act on the keep gate when used by the player at `lord_castle` against a shut gate.
- **Prompts**: intent (FORCING THE BLACK KEEP: break or climb = IMPROVISE/USE_ITEM, not GATE; gate state note for inside), Director (broken gate/climbed hall ends the closed-gate shield; spies find hiders better than guards), improvisor (breach primitive semantics + `keepGate` in sketch).
- **Tests**: `test/watch_magic.test.js` adds the spies-vs-guards hiding test (including a 100-turn deterministic comparison), siege breach/climb via IMPROVISE, item-hook test, improvised-now-catches-watchmen test (161 tests total).

