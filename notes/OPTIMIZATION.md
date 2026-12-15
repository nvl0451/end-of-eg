# Optimization work (Ink Studio WebGL performance)

The three performance commits from the Ink Studio fork were ahead of `origin/main` and could not be pushed to
`siliconjungle/shapeshift-labs-ink-studio` (no write access). They are **included in the vendored engine here**
(`src/`, and the prebuilt `dist/ink-studio.browser.js`), and the original commits are also saved as patch files in
`notes/ink-studio-perf/` so they can be replayed onto a clean checkout.

```sh
# in a shapeshift-labs-ink-studio checkout at origin/main (508850a):
git am /path/to/end-of-eg/notes/ink-studio-perf/*.patch
node scripts/build.js development      # rebuild dist/ink-studio.browser.js
```

## Commits

| Commit | Title | Areas |
|---|---|---|
| `cb23c62d` | Perf: sort-free opaque WebGL raster, bounded splat quads, typed splat LOD merge | `src/webgl/renderer.mjs`, `src/webgl/shaders.mjs`, `src/kit/p79-splat-lod.js`, `tests/procedural-preview-lod.test.js` |
| `9e70671f` | Perf: GPU profiling, opaque culling, MRT owner pass and shader thresholds | `src/webgl/renderer.mjs`, `src/webgl/pipeline.mjs`, `src/webgl/shaders.mjs` |
| `83e034fb` | Perf: specialized patterned resolve, depth-packed owner map, point sprites and upscale | `src/webgl/renderer.mjs`, `src/webgl/shaders.mjs`, `src/webgl/pipeline.mjs` |

What they do, in order:

1. **Sort-free opaque raster.** Splats whose coverage is effectively solid are rasterized without sorting, with
   bounded quad footprints and CPU view-frustum / subpixel / opacity culling (`cullOpaque`). A typed splat-LOD merge
   keeps the per-frame merge cheap. This is what makes ~800k-splat dioramas interactive on integrated GPUs.
2. **Profiling + owner pass.** GPU/CPU frame profiling, an MRT owner pass so per-pixel policy/masking stays cheap,
   tighter shader thresholds and per-frame budget decisions.
3. **Patterned resolve specialization + point sprites + upscale.** A specialized shader for the pixel-art patterned
   resolve, a depth-packed owner map, point-sprite drawing for small splats, and the art-buffer upscale path. This is
   the "crisp 640×360 art grid enlarged to 1280×720" pipeline the Elderglen scenes depend on.

## Elderglen performance notes

- Scenes are authored for a **640×360 art grid** and upscaled (2×) to 1280×720; the pixel materials (`K.pixel`) are
  evaluated per art pixel, so detail survives the low buffer.
- Splat budgets: Tavern ~605–800k (Medium detail in-app ~525–550k with only requested actors), Village Square
  ~700k. First build 15–25 s (headless Chrome/Metal measurements); later frames 70–150 ms in headless, much faster in
  the real browser GPU; 720p roughly 2–4× the frame cost (that is why 640×360 is the balanced default and 720p is the
  max option).
- The imported characters are GPU-indexed scene meshes (~40k tris each), not splats, so their per-frame cost is
  negligible; their palette texture uses semantic mipmaps so minification stays clean.
- Graphics presets: Performance 480×270 / no atmosphere; Balanced 640×360 / fog (default); Quality 1280×720 / full
  atmosphere, with adaptive resolution fallbacks.
- `castDriven` is true whenever ink mesh actors exist, so the stage keeps advancing their puppet anim (and parking
  hidden actors) even when nobody is present; posed meshes force a full redraw (the splat-row `changedRows`
  optimisation does not apply to meshes).
