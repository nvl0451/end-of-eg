# Elderglen v2 — tools

## `cli.cjs` — text command interface (real playtest workbench)

Plays the real game against the running server (`node server.js`, default `http://127.0.0.1:8790`) through the same
`POST /api/turn` endpoint the in-game input field uses, while printing the **whole game state as text** so a player (or an
agent) can read the situation after every turn and answer uniquely instead of scanning pixels or queueing canned messages.

```powershell
node tools/cli.cjs                                  # interactive REPL (/help inside)
node tools/cli.cjs /new 55123 6 standard            # new case: seed, cast size, difficulty ([persona words...])
node tools/cli.cjs "I search the tavern..."         # one action, exactly like typing into the game input
node tools/cli.cjs /state                           # player, investigation, clues, gates, omen, witnesses, people, ending
node tools/cli.cjs /brief | /clues | /gates | /people [present] | /scene | /events [n] | /ending
node tools/cli.cjs /retry                           # finish a pending (partial) turn after an LLM timeout
```

- The case is remembered in `%TEMP%/opencode/eg-cli-state.json` (override with `--state=<path>`); `--base=<url>`, `--seed`, `--chars`, `--diff`, `--persona` are accepted after `/new` too.
- Plain text not starting with `/` is sent verbatim as the action (freeform natural language → rules parser, optional LLM fallback when configured).
- After each turn it prints: parsed player intents/results (rolls, found clues, rejections), narration, all dialogue lines
  at the location, events, Director applied/rejected tools, a **Changes** diff (clues, gates, witnesses, heat, coins,
  standing, time, moves, character location/status, verdict), timing/token usage, partial-turn warnings, and the ending.
- It only reads public `view` data from `/api/resume`; it never reads `sessions/*.json` or the hidden truth. The server
  must be running (with `DEEPSEEK_API_KEY`/env proxy for real LLM play).

### Real CLI playtest (seed 55123, cast 6, standard, 19 turns)

Played turn by turn from the text state only (no UI, no oracle):
- Turn 1: asked Bram and Mira about Maude → Mira: "Last I saw her, she was heading for the herbalist's."
- Turn 2-4: moved to the shack, knocked, Elyra: "She came for a tincture" (one partial turn from a 14 s Elyra timeout → `/retry` finished it, nothing lost).
- Turn 5-6: searched the wet garden → c4 (castle writ, later cleared as the Lord's planted lead).
- Turn 7-8: at night crept to the crooked door → ward opened via offering (hut_in OPEN), day wrapped back.
- Turn 9: searched under the tavern benches → c1 (pressed night-leaf + grey wool, herb-craft) and c7 (Igan's debt).
- Turn 10: Igan: "debt's a knot, not a knife" (motive explained, alibi tone).
- Turn 11: searched the stables → c3 (small elegant prints pacing near the herbalist's hearth) and c9 (broken serpent token).
- Turn 12-16: waited for daylight, tried to catch Elyra (found the endless-night clock bug, fixed below).
- Turn 17-18: after the day-clock fix, Elyra returned to the shack at dawn; showed her c1 → "scraps… where did this nail hang?" (her suspicion hit 1.00).
- Turn 19: accused Elyra with the evidence → **solved**, "The Case Is Closed" (truth: killer Elyra, planted lead lord_harmon; 133 LLM calls, 704k tokens, est. $0.094 for the whole case, 1 retried turn, 0 failed turns).

### Epic playtest log (seed 41002, cast 6, standard, server started with `EG_EPICS=1`) — 24 turns, solved (Igan), 3/3 epics completed

- T1-2: forest road opened; first forest search failed (roll 95).
- T3: favour for Elyra → witness Elyra spoke; **EPIC_TRIGGER `mere_spirit`** (Director `DIRECT_BEAT ripples_stop`).
- T4: socialise with Elyra → stage 2 "The Drowned Hands", clue m1, `DIRECT_BEAT cold_bank`.
- T5-6: stage 3 "The Bargain Under Water"; stage 4 "The Mere Rises", clue m2, boss **The Mere Spirit** 3/3 resolve, `DIRECT_BEAT mere_rises`.
- T7-8: "offer the spirit a memory / name" → natural-language `EPIC_ACT parley`, resolve 3→2→1; Elyra/Narration react.
- T9: "bind the spirit to the mere's depths with the old pact" (bind) → 0/3, **EPIC_COMPLETE `mere_spirit`** (m3), same turn **EPIC_TRIGGER `drowned_church`** with Director bell cue.
- T10: read the omen at the narrow lane off the square (now lore: yes) → stage 2 "Bubbles and Rooftops", f1, Chapter 1 "The Mere Laid to Rest".
- T11-12: stage 3 "The Tide That Climbs" → stage 4 "The Church Rises", f2/f3, boss **The Drowned Bell-Priest** 3/3.
- T13-15: "ring the bell for the dead" ×3 → `EPIC_COMPLETE drowned_church` via ring, narration mirrored the church sinking; Director scheduled an arrival.
- T16-17: stables search (c3, c9); keep gate opened via REPORT → **EPIC_TRIGGER `castle_wyrm`** (e1, `DIRECT_BEAT serpent_eyes`).
- T18-20: great hall search (c1, c2) + stage 2 "The Stair That Should Not Exist" (e2) → asked Lord Harmon about the prayer-chain → stage 3 "Feeding the Wyrm" (`DIRECT_BEAT doors_seal`) → stage 4 "The Serpent Opens One Eye" (e3, boss **The Wyrm Beneath the Keep** 3/3, `DIRECT_BEAT blackout`, Chapter 2 "The Serpent Beneath the Keep").
- T21-23: "bind the wyrm with the old pact" ×3 → `EPIC_COMPLETE castle_wyrm` via bind; Lord/Lady dialogue reacted every step.
- T24: accused Igan with c1/c2/c3/c9 → solved; fallback epilogue included all three epic outcomes.

### Fixes found by real CLI play (agent/intent/start/turn)

- `agents/intent.js`: later destination clause wins ("walk out into the square and make my way to the herbalist's shack" → `herbalist_shack`); wider natural verbs/gerunds (`cross`, `approach`, `stride`, `searching`, `watching`, `asking`, `trying the ward`, …); `wait` errands still work when a name is mentioned; unquoted speech is cleaned into a readable line ("ask Elyra what …" → "What …?"); "step up to the bar" stays OFFER (no false MOVE).
- `engine/turn.js`: `processTurnStart` wraps the `dawn` clock at max (10 → 0) instead of clamping at max — previously after ~10 turns the world stayed in endless night, which sealed the forest daylight route and kept day-routine NPCs (Elyra) unreachable (soft-lock found in the run above). Covered by `test/polish.test.js`.
- `agents/start.js`: `SELECT_EXTRAS` normaliser also accepts a top-level `extras`/`picks`/`extra` array next to `tool`, any array-valued arg key, a single object, string ids, or a `name` field instead of `tool`.
- Tests: `node --test test/*.test.js` → 79/79 (new: intent destination/gerund, day-clock wrap).

## Cat-and-mouse casework (M6.3)

Natural-language commands: `I search …` (focused with a lead, blind otherwise), `I verify the evidence c1 [with Igan]`, `I protect Mira's testimony` / `I take Mira's sworn statement`, `I keep watch here` / `I stake out the Gilded Ram`, `I accuse Bram …`. `view.casework` (printed in `/state` and `/brief`) shows leads, RAW/VERIFIED/LOST/FALSE LEAD tags, witness protection, watch, exposure, village tells and the flight warning.

### Real cat-and-mouse playtest (seed 74431, cast 6, standard, 17 turns, solved)
- T1-6: asked Mira → help + favour + socialise broke her as witness ("someone washed their hands in the rain barrel after leaving the cellar hatch behind the bar"); `SECURE_WITNESS Mira` → SECURED; killer's first anonymous tell: decoy lead planted in the square; denial rumour spun.
- T7-8: focused tavern search found pedlar boot print (raw c6); `VERIFY_CLUE c6` revealed a FALSE LEAD.
- T9-12: stables with lead found c2+c8 (raw); verified both in the stables before the killer knew; verified c3 later at the keep; forest/keep pass opened via REPORT; killer spent leverage once (`The Ram's Hospitality`, anonymous `POWER_TELL`/`POWER_MOVE`).
- T13-16: keep lead → great hall search found c3 + c9 (raw); `VERIFY_CLUE c3`; a mistaken turn triggered `SECURE_WITNESS` instead of `ACCUSE` (parser fixed: roster witness required + accuse verbs excluded), then Bram slipped from forest to tavern.
- T17: `ACCUSE Bram` at the tavern with c2/c3/c8 verified + c6 false lead exposed + Mira secured → `TRIAL_DEFENSE` clash recorded → arrest → solved. 0 clues lost, 0 witnesses silenced, 0 failed accusations.
- Cat-and-mouse rating after the run: **7/10** (full breakdown in `../docs/POLISH_M6.md` M6.3).

## Other tools

- `playtest-all.cjs` — headless deterministic suite (unit tests, story-core, story gameplay, body/mind, living offline, story playtest matrix) → `docs/playtest-headless-report.json`.
- `playtest-story.cjs` — 40 seeds × 3 styles matrix; `test-story.cjs`, `test-play.cjs`, `test-mind.cjs`, `test-living.cjs` — focused suites.
- `playtest-llm.cjs` — scripted LLM benchmark runner (fixed action plans; not a substitute for real play).
- `llm-smoke.cjs` — one-call live LLM smoke test.
- `playtest-report.cjs` — regenerates `docs/PLAYTEST_V2.md` from the JSON reports.
- `browser/` — headless Chrome harnesses (`--mute-audio`); see `browser/README.md`.

## Run logs / exporting a run for dissection
- Every session is persisted after each turn to `sessions/<sessionId>.json` (full engine state: event log, recent narrations, dialogue, deduction notebook/insights, arbitration ledger, chapters, ending, usage; `agentSessions` keeps NPC per-turn observations/commands).
- New turns (after server restart) also append a compact `state.runLog` entry per turn: raw player action, parsed intents, resolved results, narration, location, Director applied/rejected commands, timing and usage.
- Export a readable transcript:
  - `node tools/export-run.cjs` — latest session as Markdown to stdout
  - `node tools/export-run.cjs latest --out=sessions/exports/run.md`
  - `node tools/export-run.cjs <sessionId> --json --out=sessions/exports/run.json`
  - `--all` keeps routine noise events (WORK/ROUTINE/LOOK/WAIT); default hides them. Markdown contains turn-by-turn (action, narration, dialogue, events, internal NPC decisions), spoiler case file (truth, clues, notebook, insights, prelude, arbitration, chapters, ending, usage).
