# Elderglen — End of Eg

A dark-fantasy detective RPG rendered in **Ink Studio** pixel-art 3D: a multi-agent LLM cast with a separate DM
orchestrator, a deterministic mechanics kernel, a live cost ledger, and walkable Tavern & Village Square dioramas.
Mira and Bram are imported from a Tripo GLB as **native Ink Studio scene meshes**, so they look like the model at
pixel-art resolution.

![The Gilded Ram, 720p](docs/previews/tavern-720p.png)

## Run it

```sh
./start.sh                 # or: node server.js
# → http://127.0.0.1:8787/ (redirects to /examples/elderglen/)
```

- No npm dependencies. Node 20+.
- Put the OpenCode Go key in `examples/elderglen/.env.local` as `OPENCODE_API_KEY=…` (git-ignored) or export
  `OPENCODE_API_KEY`. Model: `deepseek-v4.1-flash` via `https://opencode.ai/inference/go/v1/chat/completions`.
- The WebGL bundle is prebuilt at `dist/ink-studio.browser.js`; the ES-module renderer loads from `src/` and
  `webgl.mjs` (both vendored here). `start.sh` only rebuilds the bundle if it is missing.
- Port: `PORT=9000 ./start.sh`.

The start screen has **Resume** entries for the bundled playtest sessions, a normal **New game** flow, and a
**Tavern scene** button that opens just the Gilded Ram — Mira and Bram going about their routines, no game UI and no
LLM calls (Esc returns).

## What is here

| Path | What it is |
|---|---|
| `examples/elderglen/` | The game: UI (`index.html`, `css/`, `js/`), server (`server.js`, `lib/`), scenes (`tavern.js`, `square.js`, `cast.js`, `scenes.js`, `assets/`), tests (`test/offline.test.js`), GLB→character tools (`tools/`), preview harness (`preview.html`, `preview.py`, `chartest.js`). |
| `src/`, `webgl.mjs`, `webgpu.mjs`, `index.js`, `package.json` | Vendored **Ink Studio** engine (builds the pixel-art splat scenes, `sceneMeshes`, pixel materials, `SpriteSurface`, `QEM` mesh simplifier). |
| `dist/ink-studio.browser.js` | Prebuilt browser bundle (classic script: `KIT`, `makeBuilder`, `makeSculpt`, `PixelLook`, `SpriteSurface` …). |
| `models/tripo_pbr_model_…_meshopt.glb` | Source model: Mira & Bram, 4.99M triangles, meshopt-compressed, PBR baseColor/ORM/normal. |
| `.claude/skills/ink-studio-pixel-3d/` | The crafted skill for Ink Studio pixel-art scenes & imported characters (`SKILL.md`, case studies, `imported-characters.md`, the pixel-kit source, preview harness scripts, tavern/square reference scenes). |
| `notes/` | `OPTIMIZATION.md` (the three WebGL performance commits, with patch files), `PLAYTEST.md`, sessions data in `examples/elderglen/sessions/`. |
| `docs/previews/` | Renders: tavern at 640×360 and 720p, village square, Mira & Bram close-ups, the standalone Tavern scene in the app. |
| `docs/concept-art/` | The 8 etched dark-fantasy concept pieces for *The End of Elderglen* (title, drowned bell, Elyra's mossy house, the burnt letter, the black horse, Silk at the keyhole, the last guest, the sleeping serpent) — art-direction reference for palette, lighting and story beats; index in `docs/concept-art/README.md`. |

## Concept art

`docs/concept-art/` holds the eight 1254×1254 concept pieces that set the look of the game — dark etched grain, ink
shadows and one strong coloured light per image (ochre moon, emerald sorcery, amber hearth, green keyhole eye):

![The End of Elderglen](docs/concept-art/01-the-end-of-elderglen.png)

See `docs/concept-art/README.md` for all eight with subjects and original titles.

## The characters (GLB → Ink Studio scene meshes)

Mira and Bram are not splat clouds and not hand-painted sprites — they are real meshes with the GLB's own paint,
resolved through the scene's 64-colour palette:

1. `tools/decode_glb.mjs` — decode the meshopt GLB to raw arrays + the 4096² baseColor atlas.
2. `tools/prep_cast_mesh.py` — split Mira (`z>0`) / Bram (`z<0`), character space (2.0 tall, feet y=0, facing +Z),
   pre-collapse 2.45M triangles per character onto 9 mm cells **per UV chart** (145k tris / 81k verts).
3. `tools/simplify_cast.mjs` — Ink Studio's own seam-locking quadric simplifier
   (`KIT.procedural.geometry.simplifyQEM`) → ~40k tris / ~29k verts each.
4. `tools/build_ink_cast.py` — packs `examples/elderglen/assets/ink_cast.js`: uint16 positions/UVs/indices + a shared
   512² **indexed pigment atlas** in the 30-colour cast palette.
5. `cast.js` — `KIT.sceneMeshes.create(...)` with indexed pigment + semantic mipmaps; rigid-part skinning
   (`inkWeight`/`inkPose`) drives `KIT.sceneMeshes.pose` from the same idle/walk/serve/work/angry channels as the
   splat puppets; the rage “!” stays a tiny splat part.

Totals: **4.99M → ~78.5k triangles**, one 512² shared palette texture, ~1.7 MB asset. Rebuild with:

```sh
node examples/elderglen/tools/decode_glb.mjs models/tripo_pbr_model_8a650c7b-73ab-4d84-aa04-d305be6c2372_meshopt.glb /tmp/eg/glb
python3 examples/elderglen/tools/prep_cast_mesh.py /tmp/eg/glb /tmp/eg/meshwork
node examples/elderglen/tools/simplify_cast.mjs /tmp/eg/meshwork 20000
python3 examples/elderglen/tools/build_ink_cast.py /tmp/eg/meshwork /tmp/eg/glb examples/elderglen/assets/ink_cast.js
```

The full pipeline notes and gotchas (UV origin, culling of bone-splat rows, first-frame bone upload, budgets) are in
`.claude/skills/ink-studio-pixel-3d/references/imported-characters.md`.

## The game

- **Multi-agent cast + DM**: every enabled character is its own LLM call (public face, secret, agenda, ties, memory,
  location, the player's action); a separate DM/orchestrator call receives the character proposals, the hidden truth,
  the clue map, and the deterministic kernel's dice packet, then accepts/bends/rejects proposals and narrates.
- **Deterministic kernel** owns numbers, dice, clue rules, deathmatch/lethal-retaliation, items and locations.
- **Ledger** shows per-call cost (list + OpenCode Go allowance), tokens, per-role/per-character breakdown and budget
  cap; ~$0.004–0.006 of Go allowance per 12-character turn.
- **Scenes**: the Tavern (Gilded Ram) and Village Square are live Ink Studio pixel-art dioramas (per-pixel
  `K.pixel` materials, baked lights, painted `SpriteSurface` crest/banners/moon window/backdrop) rendered at a
  640×360 art grid and scaled with crisp pixels. Graphics settings: 480×270 / 640×360 / 960×540 / **1280×720**.
- **Playtest sessions** used to tune pacing, scene framing and the cast routines are included under
  `examples/elderglen/sessions/`.

## Tests

```sh
cd examples/elderglen && node test/offline.test.js    # 22/22 pass
```

## Development previews

A headless WebGL harness for scene/character review lives in `examples/elderglen/preview.py` (Playwright + Chrome).
Serve this repo at `http://127.0.0.1:8799` (e.g. `python3 -m http.server 8799`), write a shot list and run:

```sh
python3 examples/elderglen/preview.py --w 1280 --h 720 --outdir /tmp/eg --shots-file shots.json
```

`scene:'chartest'` isolates one imported character with `opts {char, pose, yaw, cam}`. Scenes deliver 1280×720
previews from a 640×360 art buffer (`art: 2`).

## Performance & optimization

The vendored engine includes the three WebGL performance commits from the Ink Studio perf branch (sort-free opaque
raster with bounded splat quads, GPU profiling + opaque culling + MRT owner pass, specialized patterned resolve +
depth-packed owner map + point sprites). See `notes/OPTIMIZATION.md`; the patch files are included so they can be
`git am`'d onto a clean `shapeshift-labs-ink-studio` checkout at `origin/main`.

## Credits

- **Ink Studio** engine by siliconjungle — vendored under its license (`LICENSE`).
- Character model generated with Tripo (source GLB included).
- Game, scenes, cast, pixel-art skill and GLB→character pipeline: this project.

## V2.1 — Story core (S3/S4/S5), Director V2, M1–M5 minds, playtests

The kernel now runs the generated case constellation from `public/scene/story-core.js` and the `story-runtime.js` referee through `engine/story.js`:

- **Case in the kernel**: `state.case` (constellation: truth/frame/witness/layers/gates/omen + 9 clue passports) and `state.story` (run: gates, trust/favour/pay/threat, clues/omen, witnesses, heat, confession, verdict). `SEARCH` is space-scoped (hut/keep interiors behind gates), `GATE` opens wards/keep/forest (with prep), `STORY_ERRAND` (herbs, rowan twig, spy cloak, coin shift, report, wait), `STORY_SOCIAL` (socialize/favor/pay/threaten/present/ask), `READ_OMEN`; `GIVE_CLUE` presents evidence; `ACCUSE` uses thresholds/false accusations/heat; witnesses break, the killer confesses with three traces + a witness. `publicView.story` exposes the public investigation state (never the killer/frame/hidden details).
- **Director V2**: `SET_VENUE` (tavern | fight_club, ownership-gated), `SET_GATE`, `OPEN_SCENE` v2 (roles/positions/rules/roleHints/durationTurns), `DIRECT_BEAT`, `CLOSE_SCENE`, catalysts (`fire_starts` destroys burnable clues, `blackout`, `chandelier_falls`, `brawl_starts`, `music_starts`, `roof_collapse`, `bell_tolls`, …). `engine/digest.js` builds the `SceneDigest` (kernel + body) that goes into the Director context and TurnReport.
- **M1 minds + console**: `public/scene/mind.js` (scheduler P0–P5, debounce/coalescing, budgets, stale guard, pause/wake/reset), `mock-mind.js` + `tools/fixtures/mind/*.json`; Mind console in the Lab (Offline / Mock mind / LLM · DeepSeek, indicators, inspector, Think now).
- **M2 adapter**: `public/scene/living-adapter.js` translates kernel cues/scenes into body stimuli, overlays and scene scripts; collects digest; saves/restores `sceneCheckpoint`; can live-commit speech.
- **M3/M4 live endpoints**: `POST /api/mind/think` (idempotent `requestSeq`, session transcript), `POST /api/live/commit` (whitelist, turn mutex `409 live_paused`, `beatId` idempotency, live EventLog), `POST /api/live/checkpoint` (+ `/api/resume`), `GET /api/mind/state`; live events are folded into the next `TurnReport`/Director context. `/api/turn` accepts client `digest`.
- **Real LLM notes**: Node fetch ignores the Windows system proxy; `server.js autoProxyBoot` re-execs with `NODE_USE_ENV_PROXY` + the registry proxy so real DeepSeek calls work out of the box (disable with `EG_NO_PROXY_AUTODETECT=1`). Timeouts: `EG_START_TIMEOUT_MS` (15 s), `EG_CHAR_TIMEOUT_MS` (14 s recommended), `EG_DIRECTOR_TIMEOUT_MS` (12 s), `EG_MIND_TIMEOUT_MS` (18 s).

### Scripts

```sh
npm test                      # 68 node tests (engine, story, director, mind, flow, items, HTTP API)
npm run test:story            # story-core 10 + story gameplay controller 13
npm run test:body             # M0 body/mind 17 + living offline 8
npm run playtest:headless     # all deterministic suites -> docs/playtest-headless-report.json
npm run playtest:llm          # real-LLM playtests via HTTP API -> docs/playtest-llm-report.json
npm run playtest:report       # docs/PLAYTEST_V2.md
npm run smoke:llm             # quick real-LLM smoke (start + 2 turns + /api/mind)
npm run probe:story           # Story Mode UI end-to-end in headless Chrome
npm run probe:mind            # M1 mock/LLM minds in the Lab
npm run probe:ui-llm          # title -> real Start Agent -> turn -> live LLM mind in browser
npm run probe:mobile          # phone UI regression (23 assertions)
npm run probe:deskperf        # desktop 60 fps frame timing
```

Browser harnesses live in `tools/browser/` (headless Chrome with `--mute-audio`; set `CHROME_PATH` if Chrome is not in the default location, `MOBILE=1` for the phone Story Mode probe). Reports: `docs/PLAYTEST_V2.md`, `docs/playtest-headless-report.json`, `docs/playtest-llm-report.json`.

### M6 polish pass (see `examples/elderglen-v2/docs/POLISH_M6.md`)
- Character prompt history is compacted into archived summaries for older turns (full history retained in state); per-turn/session LLM token & cost usage is tracked (`usage`/`usageTotals`, `GET /api/mind/state`, `GET /api/metrics`).
- Director context includes `guardsAlive`, `validOrders`, `rosterAlive`, `recentDirectorRejections`; Start Agent prompt requires `SELECT_EXTRAS {"extras":[...]}` and normalises near-miss keys.
- Live-mind events appear in Turn-Mind observations; kernel dialogue/deeds reach the living body via `EGLivingAdapter.reactTurn`; the kernel Journal now shows THE INVESTIGATION (gates+hints, omen, witnesses, coins/standing/heat) and contextual story quick chips.
- Epic arc designs (content still disabled): `examples/elderglen-v2/docs/EPICS_V3_DESIGN.md` (serpent under the keep, mere spirit at the herbalist, drowned church under the forest lake).

### Text command interface — real playtest workbench
- `node examples/elderglen-v2/tools/cli.cjs` (or `npm run cli --prefix examples/elderglen-v2`) drives the real game through the same input endpoint as the UI (`/api/turn`) and prints the whole state as text after every turn: intents/results, narration, dialogue, events, Director applied/rejected, a Changes diff, timing/tokens and ending. `--help`/`/help` lists `/new`, `/state`, `/brief`, `/clues`, `/gates`, `/people`, `/scene`, `/events`, `/ending`, `/retry`; plain text is sent verbatim as your action, so you read the situation and answer uniquely each turn. See `examples/elderglen-v2/tools/README.md` for a 19-turn real playtest log.
- Fixes uncovered by that playtest: natural-language intent parsing (later destination wins, gerunds, `wait` with a named NPC, cleaner unquoted speech, verb-adjacent targets and word-number coins), day clock wrapping at dawn max (endless-night soft-lock), tolerant Start Agent extras normalisation, silent drop of empty `SELECT_EXTRAS` when the cast needs no extras. Tests 93/93.
- M6 backlog 23–28 + 30 are implemented (`engine/gossip.js`, `engine/trial.js`, omen FX + journal card, live verbs + public knowledge in the Mind agent, `EG_BUDGET_USD`/`EG_BUDGET_TOKENS` budget guard, recorded-LLM fixtures in `tools/fixtures/llm/`); `test/coherence.test.js` covers live-mind ↔ Turn-Mind coherence without a browser. Real CLI playtests: seed 41006 (10 turns, trial scene on accusation, solved) and seed 41002 with `EG_EPICS=1` (24 turns, all three epics + boss fights completed, solved). Details: `docs/POLISH_M6.md`.
- Three epic arcs behind `EG_EPICS=1` (`engine/epics.js`): `castle_wyrm`, `mere_spirit`, `drowned_church` — staged triggers, epic clues, boss confrontations via `EPIC_ACT` (fight/bind/parley/ring/plunder/flee) and outcomes in the epilogue; inert by default (`docs/EPICS_V3_DESIGN.md`).
- Cat-and-mouse difficulty pass (`engine/counterplay.js`, docs `POLISH_M6.md` M6.3): leaders/leads + focused vs blind search + exposure; raw clues vs verified evidence (`VERIFY_CLUE`); fragile witnesses (`SECURE_WITNESS`, killer can silence unsecured ones); `WATCH_SCENE` anti-tamper; killer cover-up agenda (destroy raw clues, plant false leads, spin rumours, flee) driven by hidden case pressure and honest awareness channels; unique leverage power for each core NPC (Lord/Lady, Elyra, Igan, Bram, Mira); trial-as-clash accusation chain (`ACCUSE` needs verified evidence + standing witness, weak cases collapse with defense arguments). 102/102 tests; real CLI playtest seed 74431 solved in 17 turns with anonymous tells, a planted trap, a power move and a trial defense — cat-and-mouse rating 7/10.

### V3 overhaul — no checklist, deduction, social casino, living village (see `examples/elderglen-v2/docs/V3_OVERHAUL.md`)
- Shopping list destroyed: only found clues are public; no unfound locations/categories/witness name/thresholds/leads; organic Notebook filled by talk, action, verification, world events and tells.
- Social casino (`engine/social.js`): every talk/help/deal is a seeded gamble with tailored wants, leverage, patience; great/ok/snag/backfire produce clues, testimony, hints, or suspicion/heat/rumours/bans. Witnesses must be earned and secured.
- Deduction (`engine/deduction.js`): `DEDUCE` builds presence/method/motive insights from verified evidence and testimony (with detective realisation text); wrong leaps cost credibility/heat; accusation needs the complete theory and is tried as a court clash.
- Living world (`engine/lifeworld.js`): NPC agendas and town events fire every turn without the player (errands, writs, intrigue, brawl diversions, forest call, lockups, culprit proactive moves, flight warning with a grace turn).
- Real CLI playtest seed 88123: 29 turns, solved after tailored social play, two backfires, a exposed false lead, secured witness, Barmaid's Touch tell, three insights and a flight warning — rating 10/10; 109 tests.
