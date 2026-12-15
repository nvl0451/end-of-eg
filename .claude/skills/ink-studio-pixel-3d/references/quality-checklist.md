# Quality Checklist — Ink Studio pixel-art 3D scene

Run after every significant edit. Tick each line by looking at the 1280×720 render and its ×2 zoom crops.

## A. Technical gate
- [ ] Render is 1280×720 delivered from a **640×360** art buffer (`art: 2`) — pixel blocks are exactly 2 px.
- [ ] `S.pixel = true`, `S.pixelSize(H)` set before geometry, `look: { pixel: true }` in finish; `H ≈ (artH/2)/(dist*tan(fov/2))`.
- [ ] Palette total ≤ 64 swatches (env 34 + cast 30).
- [ ] `compat.issues` is `[]`; no page errors; no `SpriteSurface` / duplicate-id exceptions.
- [ ] Splat count ≤ ~800k for a room/outdoor vista; build time reasonable (< ~35 s); frame time at art res < 1 s.
- [ ] No `look.tone` duotone; no `colored: true`.

## B. Composition
- [ ] One unmistakable focal point (e.g. hearth + crest). Eye goes there first.
- [ ] Secondary accents (bar shelf, window moon, banners) balance the frame left/right.
- [ ] Foreground corners are darker / closer and frame the scene; mid/background layers read cleanly.
- [ ] No focal element clipped by a frame edge (crest, window arch, chandelier, signs, hero roof). Verified by projecting with camera maths or inspecting the crop.
- [ ] Nothing large & confusing sits on top of a hero element (chandelier over crest, herb rack over tapestry, etc.).
- [ ] Camera shows floor foreground (leading lines) and top structures without dead empty bands.

## C. Palette & light
- [ ] At least 4 hue families clearly present (indigo/blue, amber/gold fire, crimson, green/emerald, bone).
- [ ] Deepest shadows are near-black (indices 0–1), not flat blue.
- [ ] Warm pools around fire/candles and a cool pool/shaft near the window/moon are both visible.
- [ ] Ramps are monotonic in luminance; no blue/white "icy" bricks or blown-out stone next to fire.
- [ ] Cool `rf` zones are tight and do not touch hero fire-lit stone.
- [ ] No muddy speckle band from dithering between blue and brown mid-tones.
- [ ] Dither grain (world.dither ~0.28–0.36) is visible but not noisy.

## D. Craft at ×2 zoom
- [ ] Brick courses / plank seams are 1-px crisp with flat per-block shading and lit top edges.
- [ ] Wood surfaces show plank gaps and subtle grain, not noise.
- [ ] Painted faces (windows, crest, banners, tapestry, signs) read clearly: moon, tracery, ram head, ribbon text, emblem, swallowtails, fringe.
- [ ] Painted faces have no z-fighting / poking-through splats; resolution is world × H (no stretch).
- [ ] Props have clean silhouettes: tankards (straight body + rim + handle), jugs (tapered + handle), bottles (body/neck/cork), candles (dish + candle + 2-tone flame), barrels (staves + hoops + lid), crates (frame + boards). No "bread-blob" pots.
- [ ] Metal ramps read dark metallic, not bright blue or pale croissant.
- [ ] Fire has nested layers (deep ember → orange → amber → gold → pale core) and sits inside a dark firebox with embers above.
- [ ] Chandelier/lanterns read as fixtures: clear wheel/spokes/candles or lantern cage, not dark smudges.
- [ ] Text on ribbons is legible (3×5 font, 1 px gaps) or omitted.
- [ ] No stray "snow" motes that look like artifacts; embers/dust are subtle and purposeful.

## E. Story & detail density
- [ ] Hero wall has layered storytelling: carved mantel still-life, heraldry, banners, crest, fire irons/cauldron, firewood.
- [ ] Bar/back-bar has shelves of varied coloured bottles, pewter, spirit decanters, candles, clutter.
- [ ] Tables have candle dishes, tankards, jug, bottle, plate/bread and cast readable shadows.
- [ ] Quiet surfaces (walls far from fire, ceiling, floor corners) are allowed to be dark and low-detail so the eye rests.
- [ ] Foreground props (barrels/crates/benches) add depth without blocking focal areas.

## F. Environment-only sign-off (pre-cast)
- [ ] Cast excluded (`actors: []`), no character sculpting in the build, `getHotspots` still populated for game layer.
- [ ] Scene module exports both Node (`module.exports`) and browser global (`root.EGMakeX`), and is registered in `scenes.js`.
