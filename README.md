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
