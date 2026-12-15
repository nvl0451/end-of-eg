# Rendering, Art Grid, WebGL Preview & Debug Loop

## 1. Art grid vs. canvas buffer (the single most important rendering fact)

- In **WebGL**, the drawing buffer is the art resolution. `renderer.render(world, { width, height })` draws at `width × height`; `world.look.pixelSize` is NOT used to downscale the main view.
- To get crisp pixel art you either:
  1. set the `<canvas>` buffer to the art resolution (e.g. 640×360) and let CSS enlarge it (`image-rendering: pixelated`), or
  2. render offscreen at 640×360 and upscale nearest.
- The preview harness does (2): `runPreview({ w:1280, h:720, art:2 })` sets canvas buffer to 640×360, renders, returns the PNG; Python nearest-resizes to 1280×720. **Deliver previews at 1280×720 (`--w 1280 --h 720`, shot `art: 2`)**.
- The CPU CLI renderer (`node cli/ink-studio.js render`) derives its art grid from `world.detail` and camera distance, producing a different pixel size than WebGL; use WebGL previews for art direction.
- 2× (640×360) keeps small props crisp (bar bottles, text, crest). 3× (427×240) is chunkier/retro but loses small detail; compare both if in doubt.

## 2. WebGL renderer options used in preview
```js
renderer.render(world, {
  width: AW, height: AH, time: t,
  colored: false,                       // never smooth contours for pixel look
  dither: world.dither ?? 0,            // palette-resolve dither amount (needed every frame)
  damp: false, stepAnimation: false,
  camera: { target, dist, yaw, pitch, fov },
  fov,                                  // pass both places (preview does)
  onCompatibility: report => ...
});
```
- `world.look = { pixel: true, ... }` is required for per-pixel materials / patterns.
- `world.dither` is also stored on the world from `B.finish({ dither })`; pass it to the renderer explicitly.
- `world.cam = { target, dist, yaw, pitch, fov, sway }`; fov is radians.
- `world.anim.update(dt, t)` must be called before render when the world has a puppet/anim rig.

## 3. Preview harness setup (Elderglen / any project)

Files: `examples/<project>/preview.html`, `preview.py` (copies in `scripts/`).
- `preview.html` loads `dist/ink-studio.browser.js` (classic script) then project scene scripts, then a `<script type="module">` importing `{ createRenderer } from '../../../webgl.mjs'`.
- Pass the bundle's lexical globals explicitly into the scene factory:
  `window.elderglenScenes({ KIT, makeBuilder, makeSculpt, PixelLook, SpriteSurface: typeof SpriteSurface !== 'undefined' ? SpriteSurface : undefined, TexturedSurface: typeof TexturedSurface !== 'undefined' ? TexturedSurface : undefined })`.
- `runPreview(o)` accepts `{ w, h, art, scene, t, actors, detail, dither, cam, look }`; returns `{ ok, count, buildMs, renderMs, png, aw, ah, compat }` or `{ ok:false, error }` with stack.
- `preview.py`:
  - Playwright from `/Library/Frameworks/Python.framework/Versions/3.12/bin/python3`
  - `channel='chrome'`, `headless=True`, args `['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-webgl']` (Metal GPU on macOS); `--sw` uses SwiftShader (slow fallback).
  - shot list: `--shots-file /tmp/eg/shots.json` or `--shots '[{...}]'`; `--outdir`; `--w/--h` default 1280×720; `--art` default 2; `--detail`; `--actors core|tavern|[ids]`.
  - page.goto base + `/examples/<project>/preview.html`; waits for `window.__pageReady`; evaluates each shot; decodes base64 PNG; nearest-upscales if `art>1` via PIL; prints `name: path WxH (art AWxAH) | splats N | build Xms | frame Yms | total Ts | compat {...}`.
- Static server: `cd <ink-studio repo>; /usr/local/bin/python3 -m http.server 8799 --bind 127.0.0.1 &` (background). If preview returns 404/connection refused, restart the server.
- Transient error `Ink Studio WebGL context is lost`: rerun; if persistent try `--sw` or reduce scene complexity.

## 4. Build-cost & runtime notes
- Build time is dominated by splat count: ~800k splats took 20–35 s in headless Chrome on this machine (occasionally up to 55 s under load); the GPU frame at 640×360 is 0.2–0.6 s first frame, then ~0.1 s.
- Big flat boxes with `res` ~0.016 explode into millions of splats. Spend splat budget on silhouette-critical small props (r 0.012–0.025), keep big surfaces coarse (0.045–0.07 at H≈47).
- `S.lights` with `sh:true` adds SDF shadow marching cost at bake.
- `Atlas.reserve` shelf-packs regions; 512–1024 sheet is plenty.
- If a build crashes, check the stack in the FAILED JSON (the harness returns message + stack).

## 5. Inspection workflow
1. Render full 1280×720.
2. Crop + ×2 nearest zoom into: hero centre, top banner/crest area, each side third, bottom foreground. Save to `/tmp/eg/crop_*.png` and actually look at them.
3. Check: pixel-level crispness of bricks/planks; dither grain; blob props; clipped focal elements; blue/white blowouts; z-fight seams.
4. Change one or two things per iteration, rerender, compare with the previous file kept aside.
5. Confirm `compat {"issues": []}` and `splats` budget in the log line.

## 6. Node / CLI
`node cli/ink-studio.js render examples/<scene>.js --w 1280 --h 720 --out out.png` (CPU; minutes for big scenes). Useful for `validate`, `stats`, `ramps`, and as a second opinion; not the iteration loop.
