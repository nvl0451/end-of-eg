# Browser harnesses (headless Chrome, `--mute-audio`)

All scripts use Chrome DevTools Protocol directly (no Playwright dependency), launch a private Chrome profile and
talk to the local dev server at `http://127.0.0.1:8790` (start it with `node server.js` from `examples/elderglen-v2`).
Set `CHROME_PATH` if Chrome is not at `C:/Program Files/Google/Chrome/Application/chrome.exe`.

| Script | What it proves | Needs LLM key | Approx time |
|---|---|---|---|
| `story_probe.mjs` | Story Mode UI end-to-end (seed 12345): tavern → NPC sheet → Casebook → travel tour (stables, castle_ext, hut_ext, forest locked→wait→forest) → gates hut_in/castle_in → witness → accusation → ending overlay “Justice in Elderglen” → Next case. `MOBILE=1` runs the phone layout check. | no | 60–90 s |
| `story_dialog_probe.mjs` | Visual-novel dialogue card on a breakthrough line (seed 104, Bram breaks on search). | no | ~15 s |
| `story_resume_probe.mjs` | Real start-screen button with difficulty (hardboiled seed 555), autosave after actions, reload, “CONTINUE STORY · #777 · turn 1” resumes the exact case/scene/talks. | no | ~25 s |
| `m1_probe.mjs` | Animation Lab: Mind console — mock mind drives Mira/Bram; LLM mode makes 2 real DeepSeek calls (`POST /api/mind`), applies plans, 0 errors, 60 fps; back to Offline restores routine. | yes | 30–60 s |
| `mind_probe.mjs` | M0 body/directives in Lab: brainMode llm no utility, perform program with tray/serve/say, percept loop, speech queue, offline resumes. | no | ~40 s |
| `living_ui.mjs` | Lab + game flow: fire destruction, barks, speech bubbles, errors none. | no | 60–120 s |
| `mobile_interact.mjs` | Phone 390×844 UI regression: 23 assertions (start screen, game, sheets, bag, ending etc.). | no (uses stubbed/limited?) / server running | ~60 s |
| `probe_deskperf.mjs` | Desktop 1280×800 steady 60 fps frame timing (8 s sample, p95/p99, long frames, errors none). | no | ~30 s |
| `living_mobile.mjs` | Phone 390×844 living scene perf + layout overflow check. | no | ~30 s |
| `llm-ui-playtest.mjs` | Full real-LLM game UI: title screen → real Start Agent → 1 real turn (characters + Director) → speech bubbles/digest/adapter → live LLM mind via `/api/mind/think` in the running game; 60 fps, 0 console errors. | yes | 40–90 s |

Notes:
- Scripts write screenshots to `%TEMP%/opencode/shots` (or `shots/` on unix) and expect the server to be freshly started
  after code changes (module cache). For real-LLM runs start the server with generous timeouts:
  `EG_START_TIMEOUT_MS=18000 EG_CHAR_TIMEOUT_MS=14000 EG_DIRECTOR_TIMEOUT_MS=12000 EG_MIND_TIMEOUT_MS=20000`.
- `mobile_interact.mjs` / `living_ui.mjs` / `mind_probe.mjs` may contain absolute Windows paths from the original
  development machine in screenshot names; they are safe to run from the repo root.
- For CI without an API key: run `story_probe`, `story_resume_probe`, `story_dialog_probe`, `mind_probe`, `living_ui`,
  `probe_deskperf`, `living_mobile`, `mobile_interact`; `m1_probe` and `llm-ui-playtest` need a key (DeepSeek).
