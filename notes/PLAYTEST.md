# Playtest & verification notes

## Automated

- `cd examples/elderglen && node test/offline.test.js` → **22/22 pass** (kernel mechanics, clue rules, cast
  selection, prompts, JSON repair/cost estimation, ledger summary).
- Scene/character review harness: `examples/elderglen/preview.py` (headless Chrome + Metal) renders any scene or the
  isolated character viewer (`scene: 'chartest'`, `opts {char, pose, yaw, cam}`) at 1280×720 from a 640×360 art
  buffer. Used for tavern framing, cast routine placement, Mira/Bram close-ups and the 720p pass.

## Browser flows exercised

- Start screen → **Tavern scene** button → bare Gilded Ram with Mira waiting tables (bar → table B → hearth →
  table A) and Bram behind the bar; Esc returns to the start screen; no API calls.
- Resume a saved session → in-game stage builds the Village Square (splat cast), location tabs work, the Tavern tab
  builds the Gilded Ram with the present cast as mesh actors and animates them.
- Graphics modal: Balanced 640×360 default upscales crisply to the page; switching to Quality renders natively at
  1280×720 (canvas buffer 1280×720), Performance at 480×270; adaptive resolution steps down under load.
- Imported characters render in-scene with the room's palette + dither, depth-test with splats and props, walk/serve
  poses, and the provoked "!" mark.

## Playtest sessions included

`examples/elderglen/sessions/` holds 8 playtest sessions (`state.json` + `ledger.jsonl` per session: turns, cost,
prompt/completion tokens, cast moods/trust, timeline). They are the data behind the pacing/cost notes in the main
README and are usable from the start screen's Resume list.

## Known environment notes

- Headless Chrome on Metal occasionally reports `Ink Studio WebGL context is lost` (transient; rerun) or on the
  first frame can upload a stale bone buffer for bone-driven splat rows (the "!" mark) — continuous rendering
  self-corrects on frame 2; single-shot previews render twice.
- Headless frame times are not representative of the interactive browser GPU (software-ish readback and no
  compositor); relative costs and budgets still guide the presets.
- 720p is intentionally opt-in: it renders 2× the art pixels of the authored 640×360 grid and is the heaviest preset.
