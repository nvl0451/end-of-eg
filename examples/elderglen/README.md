# Elderglen · on Ink Studio

A playable port of **Elderglen** (the LLM-run murder-mystery RPG originally built as a React + OpenRouter SPA) onto **Ink Studio**. It keeps the game's soul — a paranoid village, six scheming suspects, a hidden killer, tavern and village power struggles — and replaces its outdated single-prompt agentic loop with a modern **multi-agent cast + Dungeon Master orchestrator + deterministic kernel**, powered by **DeepSeek V4.1 Flash 1214** through your **OpenCode Go** key.

```
./start.sh
# → http://127.0.0.1:8787/examples/elderglen/
```

(Requires Node 18+. No npm install. The key is read from `OPENCODE_API_KEY` or `examples/elderglen/.env.local`; `start.sh` builds the Ink Studio browser bundle if `dist/` is missing.)

---

## How it works

```
          ┌──────────────────────────── your action ────────────────────────────┐
          ▼                                                                      │
  ┌───────────────┐   one small call each      ┌──────────────────────────┐      │
  │ CHARACTER     │   (DeepSeek V4.1 Flash     │ DUNGEON MASTER /         │      │
  │ AGENTS        │──► 1214, reasoning off) ──►│ ORCHESTRATOR             │      │
  │ up to 15      │   propose one action,      │ rules, validates every   │      │
  │ (6 core +     │   dialogue, trust delta,   │ proposal, calls checks   │      │
  │  up to 9       │   a clue share             │ from the dice packet,   │      │
  │ extras)       │                            │ writes narration + JSON  │      │
  └───────────────┘                            └────────────┬─────────────┘      │
                                                            ▼                    │
                                              ┌────────────────────────────┐     │
                                              │ DETERMINISTIC KERNEL       │     │
                                              │ dice, bounds, clue places, │     │
                                              │ progress, saves, injection │─────┘
                                              └────────────────────────────┘
```

1. **Cast of characters** (`lib/cast.js`). Every living character you enabled gets its own call each turn, in parallel. Each is told who they are (public face, true self, secret, agenda, ties, voice), what they know, what they remember, where they are, and the player's action. They answer with a private thought, a concrete action, a location, optional dialogue, bounded `trust`/`wary` changes, and at most one clue they hold.
2. **Dungeon Master / orchestrator** (`lib/dm.js`, `lib/prompts.js`). One separate call receives your action, the full hidden truth, the nine-clue map, the cast table, recent events, the engine's **dice packet** and every character proposal. It accepts, bends or rejects proposals, decides what is visible, awards clue discoveries, and returns structured JSON (narration, NPC replies, journal, deltas, events, suggestions, threads, DM notes). Character proposals are *input, not fact* — the DM is the single ruling authority.
3. **Deterministic kernel** (`lib/kernel.js`). The engine owns all truth and numbers:
   - dice rolls are seeded and computed by the kernel; the DM only picks which skill/difficulty/roll index to use, and the kernel recomputes success from your skill and village suspicion;
   - clue placement is engine-owned: `clueLayout(seed)` fixes which of the six locations holds each of the nine clues (all six locations used, never more than 2 clues in one place); the boot prompt receives that map and the validator rejects any boot that moves a clue or clusters 3+ clues in one location;
   - trust/suspicion/heat/publicity deltas are clamped; progress steps are gated;
   - a clue can only be discovered at its location or from the character who holds it (max 2 per turn);
   - `murder_solved` requires at least 4 clues **and** the true killer punished — arrested, dead, or exiled. Collecting clues or naming a free killer is not enough; once the killer has paid, the engine closes the case deterministically;
   - village progress requires the murder solved **and** the tavern owned;
   - ragebait strikes run to 10: strike 1 provokes, enraged/hunting begins at strike 5, and only strike 10 is lethal retaliation;
   - character memory, journal, private notes, chapters and saves are applied here.
4. **Chapter interludes** every 10 turns and an **epilogue** at turn 50 or on game over (`lib/dm.js`).

### World boot

`POST /api/start` makes one orchestrator call (max 2 attempts) that invents the truth: killer, victim, motive, method, frame, nine clues (c1–c3 true evidence, c4–c6 false leads, c7–c9 side clues), core secrets/agendas, and the extra cast picked from the archetype pool. The kernel validates everything (`validateBoot`) — killer must be a core NPC, victim must not be, all nine clues need fragments/details, extras must come from the pool, skills must total 5 — and rejects invalid boots back to the DM with the exact error list. If both attempts fail, a deterministic fallback world is used so a game can always start.

### Token & cost design

- Character calls run with `reasoning_effort: "none"`: ~1k input tokens, ~110 output tokens, ~4–6 s each, all in parallel. The DM runs without reasoning too by default for latency; if any call is ever truncated with no answer, the client logs it and retries once with reasoning off.
- Prompts are compact structured text (not chat transcripts): per-call cost stays flat across the 50 turns instead of growing quadratically. Stable character prefixes benefit from implicit caching.
- Every call is logged in `sessions/<id>/ledger.jsonl` with prompt/completion/reasoning/cached token counts, latency, `list_cost`, `allowance` and a local estimate. The **Ledger** panel shows totals, per-role and per-character breakdowns, per-turn chart and table, recent calls, a session budget cap, and a **Full cast / Lean** toggle.
- Realistic spend: a 12-character turn costs roughly **$0.004–0.006 of Go allowance** (list ~$0.007–0.01) and takes ~15–25 s. A 50-turn game is typically **under $0.50** against the Go plan's $100 monthly usage. Boot is the most expensive call (~$0.002–0.004, 60–120 s because of its long JSON output).

### Limits and controls

- **Cast size 6–15** (6 core + up to 9 from an 18-character archetype pool). Set at start; the roster panel shows everyone, with location, status and revealed notes.
- **Clue layout**: the nine clues are distributed deterministically from the seed across all six locations, maximum 2 per location; the engine validates the DM's boot against this layout and falls back to its own valid world if the DM breaks it.
- **Session budget cap** (USD of Go allowance) editable at start and live in the Ledger. Budget hit → turns are refused until you raise it.
- **Cast mode**: `full` (every living character acts every turn — intended) or `lean` (characters at your location + the killer + a rotating handful; about two thirds fewer character calls).
- **Tone**: forgiving / standard / hardboiled modifies skill-check odds; **seed** makes the kernel's rolls reproducible.

---

## The game

- **Locations** (six): The Tavern (Gilded Ram), The Stables, Herbalist's Shack, Lord's Castle, Village Square, The Forest. The Tavern (`tavern.js`) and Village Square (`square.js`) are live **Ink Studio** pixel-art dioramas: per-pixel material patterns (`K.pixel` masonry/planks/thatch/tiles), hue-shifted ramps, baked point lights, painted `SpriteSurface` faces (crest, banners, tapestry, moon window, backdrop) and ~550k–800k splats drawn by the WebGL 2 renderer, rendered at a 640×360 art grid and scaled with crisp pixels. Other locations fall back to location art. Drag to orbit, scroll to zoom. Graphics settings offer 480×270 / 640×360 / 960×540 / **1280×720 (720p, native)**.
- **Tavern scene** button on the start screen opens just the Gilded Ram — Mira and Bram going about their routines (Mira waiting tables and warming at the hearth, Bram minding the bar) — with no game UI and no LLM calls; Esc returns to the menu.
- **Click a location tab** to preview its diorama; your input is pre-filled with the move (`Go to the forest and …`). The stage always returns to where you actually are after a turn.
- **Right side**: who is in the room (portraits, mask→slip→cracked→revealed tier, trust and wariness meters, latest memory), the investigation (murder/tavern/village progress pips, nine clue slots, skills 0–5, suspicion/heat/renown), the whole cast, and the chronicle.
- **Win threads**: solve the murder (≥4 clues **and** the killer punished — arrested, dead, or exiled), own the Gilded Ram (two business wins, or Lord Harmon's hard path), then control the village (unlocked by both, political challenge). **Game over** only from genuine ruin or turn 50.
- **Guide** (top bar) holds full rules, tips and a spoiler-gated "DM's private ledger" that reveals the hidden truth, the clue map and each turn's accepted/rejected character proposals.

### Mira & Bram: from the Tripo GLB to native Ink Studio characters

Mira and Bram are imported as **Ink Studio scene meshes**, not sculpted from splats — so they look like the source model at pixel-art resolution:

1. `tools/decode_glb.mjs` decodes the meshopt GLB to raw arrays and the 4096² baseColor atlas (`/tmp/eg/glb`).
2. `tools/prep_cast_mesh.py` splits the two characters (`z>0` Mira, `z<0` Bram), puts each in character space (2.0 tall, feet y=0, facing +Z) and pre-collapses 2.45M triangles onto 9 mm cells **per UV chart** (145k tris / 81k verts, 422 charts).
3. `tools/simplify_cast.mjs` runs Ink Studio's own seam-locking quadric simplifier (`KIT.procedural.geometry.simplifyQEM`) → ~40k triangles / ~29k vertices per character (60× fewer triangles than the GLB).
4. `tools/build_ink_cast.py` packs `assets/ink_cast.js`: quantized positions/UVs/indices plus a shared 512² **indexed pigment atlas** in the 30-colour cast palette (from the GLB texture).
5. `cast.js` creates the meshes with `KIT.sceneMeshes.create({… materials:[{ texture:{width, height, indices, palette}, mipmaps }]})`, which Ink Studio renders depth-tested with the splats through the same palette + dither. `inkWeight`/`inkPose` skin the mesh to the same walk/serve/work/idle/angry pose channels as the splat puppets and call `KIT.sceneMeshes.pose` every frame; `sculptInkMark` keeps the rage "!" as a tiny splat part.
6. `chartest.js` is a dev viewer (`scene:'chartest'`, `opts {char, pose, yaw, cam}`) used with `preview.py` for close-up reviews.

The full craft notes (and the gotchas: culling of bone-splat rows, first-frame bone upload, UV origin, budgets) live in `.claude/skills/ink-studio-pixel-3d/references/imported-characters.md`.

### What was taken from the other editions (and what was left out)

| Source | Kept | Left out |
|---|---|---|
| GitHub `Elderglen` (v10) | Six NPCs, victim/killer/motive/frame, suspect/weapon/location clue triads, skills, suspicion, three progress meters, journal/game-over rules | Single monolithic DM prompt, OpenRouter-only browser calls |
| `elderglen-webapp` v20 "Serpent of Elderglen" | Cast of Shadows (serpent tyrant, silk spy, moon-touched, debt-weaver, hollow man, caged bird), Web of Spite, Cursed Grounds (the castle's stone serpent and the moss-eaten cone shack are in the dioramas!), nine-clue system, 0–5 skill levels, 50-turn / 5-chapter structure, chronicle + ending, archetype extras with levels | "Immediate lethal retaliation", protagonist theft, ragebait NPCs, unfair no-win pressure |
| `eg-chain2` | Three-layer pipeline (characters propose → deterministic validation → narration), heat/publicity dials, memory snippets, cost awareness | LangGraph/FastAPI/Redis stack, dual-vendor split-brain prompts, deathmatch |
| `eg-vectors` | Kernel-is-reality / UI narrates discipline, seeded determinism, no dead turns, explainable deltas, the extra pixel-art portraits | Full embedding-field simulation and graph UI (too abstract for a playable session) |

Assets: location + portrait pixel art from `eg-vectors/img` and the `Elderglen` repo (core six, player, and 18 extras: guards, spies, stablehands, tavern folk, rebels, spirits).

---

## Files

```
examples/elderglen/
  index.html, css/style.css   game UI
  js/app.js                   client: Ink Studio stage + UI + turn flow + ledger/guide modals
  scenes.js                   six Ink Studio dioramas (also runnable through the CLI)
  scene.js                    CLI render wrapper (EG_SCENE=tavern node cli/ink-studio.js render …)
  server.js                   local static + JSON API server (no dependencies)
  lib/data.js                 shared locations, core cast, extra pool, model pricing
  lib/llm.js                  OpenCode Go client, JSON extraction/repair, usage parsing, retries
  lib/prompts.js              boot / character / DM / chronicle / ending prompts
  lib/kernel.js               deterministic state, validation, dice, clue findability, saves
  lib/cast.js                 per-character agents
  lib/dm.js                   boot, turn orchestration, chapters, ending
  lib/ledger.js               token/cost accounting
  start.sh                    launcher
  sessions/<id>/state.json    saved game (git-ignored)
  sessions/<id>/ledger.jsonl  every model call with usage & cost (git-ignored)
```

### API quick reference

`GET /api/health` · `POST /api/start {config}` · `POST /api/turn {sessionId, action}` · `POST /api/resume {sessionId}` · `POST /api/config {sessionId, config:{budgetUSD, castMode}}` · `POST /api/spoilers {sessionId}` · `GET /api/sessions`

### Notes

- The key lives in `examples/elderglen/.env.local` (chmod 600, git-ignored) or `OPENCODE_API_KEY`. The committed `.env` in the original Elderglen repo contained a revoked OpenRouter key — do not reuse it, and avoid committing keys.
- Model: `deepseek-v4.1-flash` ("DeepSeek V4.1 Flash 1214") at `https://opencode.ai/inference/go/v1/chat/completions` with an `x-opencode-session` header (required by OpenCode Go).
- Rendering uses the WebGL 2 browser renderer from `webgl.mjs` + `dist/ink-studio.browser.js`; `index.html` loads `assets/ink_cast.js`, `cast.js`, `tavern.js`, `square.js` and `scenes.js`. If a scene ever fails to build, the stage falls back to the original location art.
- The Tavern scene builds in ~15–20 s the first time (~550k splats at Medium detail) and animates at interactive frame rates; `localStorage` holds the Graphics preset (`elderglen-graphics-v2`).
