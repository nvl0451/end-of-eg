# M6 polish pass — "Sims Plus × Sherlock Holmes × Game of Thrones"

This pass makes the finished system *work as a game* after the broad LLM/headless playtests. Parallel work on
`story-play.js`, `story-runtime.js`, `story-ui.js`, `tavern-stage.js` and `domains.js` (another owner) was deliberately
not touched.

## Implemented in this pass

1. **Episodic memory compaction for every character mind** — full history stays in `state.agentSessions[id].history`, but the prompt carries the last 3 turns verbatim plus condensed archive entries (turn, place, deeds, results, who was present, key events, affect) for older turns. Prompt growth (and cost/latency) stays flat over long cases without cutting memory; the system prompt explicitly explains the archive.
2. **One mind in two modes** — live-mind actions committed between turns (`state.live.liveLog`) now appear in the next Turn-Mind observation as `LIVE_*` entries in `scene.newEvents` (only for characters who could perceive them), then are marked consumed.
3. **Scene & venue awareness for NPCs** — observations carry `scene.venue` and `scene.activeScene {sceneId, phase, role}` so an NPC knows when a trial/feast/duel/interrogation gives them a part.
4. **LLM usage & cost accounting** — every call's `entry` (prompt/completion/cached tokens, latency, estimate) is aggregated per turn (`response.usage`, `timing.usage`), per session (`state.meta.usage`, `usageTotals`) and by kind (start/character/director) with cached-token tracking; also exposed via `GET /api/mind/state` and new `GET /api/metrics` (per-session and aggregated).
5. **Director kernel-constraint hints** — context now includes `validOrders`, `guardsAlive` (living Harmon guards from the roster), `rosterAlive`, and `recentDirectorRejections`; the system prompt explicitly forbids inventing guards for `DISPATCH_PATROL`, requires `validOrders` for `SET_ORDER`, gates `fight_club` on `canSetFightClub`, and explains `SET_GATE`/`DIRECT_BEAT` bounds.
6. **Start Agent extras contract** — prompt now gives the exact `SELECT_EXTRAS {"extras":[...]}` schema, count and fields; the runner tolerantly normalises alternative keys (`picks` / `extraPool` / `list` / bare `id`) so a near-miss does not silently lose the chosen extras.
7. **Timeout defaults tuned to the real gateway** — characters 9 s, Director 9 s, Start 15 s, live mind 18 s (all env-overridable) — fewer pending turns on slow calls while `pending/retry` stays intact.
8. **Turn → body dialogue bridge** — `EGLivingAdapter.reactTurn(res)` turns each kernel dialogue line at the player's location into a body speech stimulus (`sim.stimulus({type:'say'})`, so live minds *hear* the Turn-Mind's words) plus a `talk` gesture overlay.
9. **Physical reactions to deeds** — adapter percepts/overlays for `ACCUSE` (room turns), `ARREST`, `WITNESS_SPEAKS` / `SOURCE_SPEAKS` / `CONFESSION`/`TRUTH` (listeners nod, confession hangs in the air), `CLEARED`, `OMEN_READ` (cold-spot percept + notice), `CLUE_DESTROYED`, `ATTACK`/`STRIKE`/`DUEL_*` (impact stimulus + startle), `TRIGGERED_EVENT` notices; deduped by event id so replays never re-fire.
10. **Body mood from kernel state** — `syncView` drives fear from affect and energy/pain from HP, so wounded or terrified characters move like it.
11. **Kernel journal "The Investigation"** — the in-game Journal now shows story-core case data: victim/site/magic, time/coins/standing/heat/clues-in-hand/confession, omen state with lore hint, every gate with open/sealed state + its next method label & requirement hint, and witness statements.
12. **Story-aware quick chips** — the kernel UI suggests contextual actions from the public story state (Read the omen / Earn Elyra's trust / gather herbs & try the hut ward / try the keep hall / night forest road / ask around), no spoilers.
13. **Addressed-speech wakeups** — the M1 scheduler now recognises `percept.data.addressed` and `data.target` when a speech percept names the actor, waking P0 within the 40 ms debounce window.
14. **Live-mind commits & speech memory** — `/api/mind/think` stores per-actor thought/speech/latency in `state.mindState`; the browser uses `/api/mind/think` whenever a kernel session is active and commits spoken lines through `/api/live/commit`; `LIVE_SAY` events show as DOM speech bubbles.
15. **Reliability fixes uncovered by LLM playtests** — completed turns no longer advertise `view.pending`; duel results no longer create a circular response (`res.result = res`); "accuse X of the murder" no longer parses as `ATTACK`; forest gate intent rule.
16. **Mock Mind fixtures + deterministic tests** — `greeting_bram`, `order_mira`, `fire_escape`, `question_igan` fixtures verified byte-deterministic and sanitizer-safe.
17. **Permanent browser harness suite** (`tools/browser/`, `CHROME_PATH` override, all `--mute-audio`), incl. `llm-ui-playtest.mjs` (real Start Agent → turn → live mind in the browser) and phone Story Mode probe.
18. **Playtest instrumentation** — `npm run playtest:*` scripts, consolidated `docs/playtest-headless-report.json`, real-LLM `docs/playtest-llm-report.json` with per-turn plan/latency tables and `docs/PLAYTEST_V2.md` report generator (ASCII-safe).
19. **Director drift guard** — rejected Director commands are remembered (`meta.directorRejections`) and fed back in the next context so the model does not repeat invalid patrols/orders.
20. **Epilogues honor the story referee** — unsolved story verdicts cannot be upgraded to solved; solved story cases force `solved`; ending facts include case layers/witness/omen.
21. **Scene scripts in the body** — `SCENE_FRAME` participants receive a role percept and a staged `go_to anchor → act → wait` program (feast/trial/duel/interrogation anchor tables; honours free anchors).
22. **Live commit whitelist, mutex and idempotency** — live tools capped, `409 live_paused` during turns/pending, `beatId` replay cache, live events tagged `live:true` and folded into the next TurnReport/Director context.

## Designed / next candidates (from the same playtest notes)

23. **Cross-turn gossip propagation** — when live-mind speech contradicts a clue (a lie committed live), automatically seed a shadow rumor weighted by witness trust; NPCs who heard it get a suspicion shift next turn.
24. **Trial mini-scene in the tavern** — when an accusation succeeds in a tavern with 4+ participants, open a `trial` scene via `OPEN_SCENE` automatically and let characters give one-line reactions (kernel SAY, not Director).
25. **Time-of-day mood curve in the body** — lower energy/adrenaline baselines at night, higher startle salience in dark/bad lighting.
26. **Omen visual channel** — map `OMEN_READ` to a brief stage FX pulse (moon/lamps flicker) plus a journal omen card illustration.
27. **Live commit for more verbs** — let live minds `TAKE_ITEM`/`HIDE`/`OFFER` directly from the Mind console with the same mutex (the endpoint already accepts them; the browser only emits SAY today).
28. **Per-session budget guard** — soft cap in `/api/mind/think` and `/api/turn` using `state.meta.usage.estimateUSD`/token totals with a graceful "budget exhausted" message (opt-in env).
29. **Epic content pass** — implement `castle_wyrm`, `mere_spirit`, `drowned_church` from `docs/EPICS_V3_DESIGN.md` behind `EG_EPICS=1`.
30. **Recorded-LLM fixtures in CI** — capture a normalised set of real DeepSeek responses as fixtures so browser/flow tests can exercise realistic model text without a key (kept separate from live smoke).

## M6.1 — text CLI and fixes found by a real CLI playtest

- `tools/cli.cjs`: text command interface over the live server (`POST /api/turn` / `/api/turn/retry` / `/api/resume`). Prints the whole state as text after each turn (player, investigation, clues, gates+hints, omen, witnesses, people, intents/results, narration, dialogue, events, Director tools, Changes diff, timing/tokens, ending) and accepts freeform actions verbatim like the input field. Commands: `/new`, `/state`, `/brief`, `/clues`, `/gates`, `/people [present]`, `/scene`, `/events`, `/ending`, `/retry`. `npm run cli`.
- Real CLI playthrough (seed 55123, cast 6, standard): 19 turns, solved by accusing Elyra with 5 clues (c1/c3/c4/c7/c9); 1 partial turn retried after a 14 s Elyra timeout, 0 failed turns; 133 LLM calls, 704k tokens, 116k cached, est. $0.094 for the whole case. Full log in `tools/README.md`.
- `agents/intent.js`: multi-destination MOVE picks the last destination clause; natural verbs/gerunds (`cross`, `approach`, `stride`, `searching`, `watching`, `asking`, `trying the ward`); `wait` works when a name is mentioned; cleaner unquoted SAY text; no false MOVE from "step up to the bar".
- `engine/turn.js`: `dawn` clock wraps at max instead of clamping — fixes an endless-night soft-lock found in play (forest daylight route locked, day-routine NPCs unreachable). Test in `test/polish.test.js`.
- `agents/start.js`: broader `SELECT_EXTRAS` normalisation (top-level arrays, any array-valued arg key, single object, string ids, `name` instead of `tool`).
- Tests: 79/79 (`node --test test/*.test.js`), headless suite green.

## Verification after polish

- `node --test test/*.test.js`: 77/77 (includes new `test/polish.test.js`: memory compaction, live observation, usage, Start extras, Director hints, adapter reactions).
- Headless suite: `node tools/playtest-all.cjs` green.
- Real LLM re-check after the latency/cost changes: `tools/playtest-llm.cjs` / `tools/llm-smoke.cjs` (latency, usage/cost totals, memory archive growth) and browser `tools/browser/llm-ui-playtest.mjs` + `m1_probe.mjs`.
