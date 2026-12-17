# Character animation: choreography, actions, crossfades, natural walk

Lessons from rebuilding the Elderglen cast animation (`examples/elderglen/cast.js`). Use this whenever
you add a new NPC action, a patrol, or fix character movement.

## 1. What was wrong before (symptoms → causes)

| Symptom | Cause in the old code | Fix |
|---|---|---|
| Actor jumps back to a previous spot when an action ends | Old `patrol()` walked segment `a→b` first, then "held" at `a`'s coordinates while playing `a`'s hold/mode. Arrival and hold coordinates disagreed. | New schedule: **hold at the waypoint, then walk to the next one**. Arrival == dwell point == start of next walk. |
| Poses snap/pop when switching actions (serve → walk → work) | One giant `if (mode === ...)` chain overwrote channels instantly, no blending, no local action clock. | Action registry + snapshot crossfade mixer: every action starts at local time 0 and the rig blends from the previous visible pose over `blend` seconds. |
| Actor teleports when mood/placement changes | Mood branch overwrote `x,z,yaw` directly. | Position/heading smoothing: normal scripted motion is tracked exactly; genuine relocation glides at ≤ 3.2 units/s and turns at ≤ 360°/s. |
| "Penguin waddle" walk | Walk used ±2° roll at step frequency, a 0.045 world-unit hop, and large symmetric arm/leg swings driven by global time. | Distance-driven walk cycle: legs alternate around the hip, arms counter-swing at smaller amplitude, ~0.25° roll, ~0.016 bounce, slight lean, level head. |
| Idle/animations freeze while dragging camera | Scene time was guarded by `if (!drag)`. | `stage.t` / `tstage.t` always advance; drag only changes camera yaw/pitch. |
| Confusing to add actions | Hardcoded mode names inside `cast.js`. | Scene-local `actions` registry with built-in overrides; plain functions returning partial channels. |

### Deformation / skinning regressions (symptoms → cause → fix)

If any of these pop up again, start here before re-solving poses (poses usually are NOT the cause of
tearing or "broken" arms):

| Symptom | Root cause (verified) | Fix in `cast.js` |
|---|---|---|
| **Textures stretch / torn cloth "sails" on an arm**, worst on the LEFT arm, very visible in `cheer` and `cry`, but also almost any action that lifts/moves the left arm. Right arm looks mostly fine. | Two bugs in `inkWeight`. (1) The elbow (`foreW`) and wrist (`handW`) branches renormalized `wf/sum` / `wh/sum` WITHOUT keeping `armW`, so **any** vertex with `armW > 0.001` whose projection `t` landed in the elbow band `0.43..0.60` or wrist band `0.655..0.745` was snapped to 100% arm-chain weight — whole torso/back cloth slabs were dragged with the arm. (2) The arm capsule was 2D in XY and ignored Z, so back/shoulder-blade cloth (`z ≈ -0.14..-0.20`) was captured at full arm weight. Mira's left-arm sleeve/armpit patches also differ topologically from her right arm (distinct UV/components at `x 0.35..0.55, y 1.14..1.28, z -0.10..0.05`), which is why the left side looked far worse. | Commit `75eee47`: 3D tapered capsule around the rest A-pose axis (`rad = 0.105 + 0.115*smooth(0.07,0.24,t) - 0.085*smooth(0.50,0.66,t) + 0.045*smooth(0.62,0.82,t)`, distance includes Z, `pz = 0.02 + 0.026*tc`). Elbow/wrist blends run **only when `armW >= 0.999`**; partially arm-weighted vertices return `[upper, armW, 1]`. Never normalize `armW` away in a joint blend. Verified with single live-lab views of cheer/cry/clap/plead/toast/point/wave/guard for Mira and cheer/cry/cheer+Q for Bram. |
| `sit`: right arm OK, **left arm twisted/folded** (wrist kink, looks broken) | `N_SIT_L` / `N_SITB_L` were copied from crouch constants with a huge wrist twist (`wristLy: -85`) and mismatched `armLy/elbowLy` axes; pronation must live in the forearm (`elbowLy`, ±65°), wrist twist must stay modest. | Commit `d5c5e83`: left arm pose is the **exact anatomical mirror** of the solved right arm: `armLx=armRx, armLy=-armRy, armLz=-armRz, elbowL=elbowR, elbowLy=-elbowRy, elbowLz=-elbowRz, wristLx=wristRx, wristLy=-wristRy, wristLz=-wristRz`; both hands rest palm-down/in on knees. |
| `arms_crossed`: arms not actually crossed / hands never swap sides, or left arm broken/wrapped wrong | Old `N_XARM_*` only tucked elbows; left arm channels were not mirrored/solved for the folded bar. | Commit `3d4b6be`: `N_XARM_L/R` (Mira) and `N_XARMB_L/R` (Bram) solved as a horizontal folded bar; left hand palm-down on top at upper chest (fingers to −X), right hand palm-to-chest at belly (fingers to +X), ~14 cm vertical + ~5 cm depth separation. Left arm solved from mirrored right-arm channels with moderate twists (|wrist wy| ≤ 30°, `elbowLz ≈ 62-64°`, no 155° elbow inversion). Old `N_CROSS_L/R` stays dedicated to `shiver`. |
| Mesh-clipping detector suddenly flags shoulder/sleeve cloth | Tolerances/skin weights changed; check per-class tolerance and remember rear-armpit upper-arm skin is excluded on purpose (it naturally overlaps the torso when the arm flexes). | `clipdet.mjs` tolerances: hand 1.6 cm, wrist-side forearm 2.0 cm, elbow-side forearm 5.5 cm, upper arm **8.0 cm** (commit `75eee47`). Exact 3-axis ray parity + nearest-triangle depth beyond rest baseline. Run `node clipcheck.mjs all --frames=30 --span=3.0` — expect 0 flags. |
| **Phone only: left arm/sleeves look torn or "melted", wrist/hand gaps, ragged cloth strips in cheer/sit/kneel/crouch (right arm mostly OK); desktop full-mesh looks fine** | The pass-3 phone cast LOD (`ink_cast_lod.js`) was a **global chart-aware grid cluster** (cell 0.032): even though weights sampled from position matched the source on average, the decimated triangles spanned the arm capsule's sharp weight gradient (`rad` band 0.035, `along` 0.07, elbow/wrist bands) and merged cloth layers, so one LOD edge connected very different weights and stretched into ribbons; weights are also re-derived from coarse positions unless stored. Smoothing weights on the source (diffusion 0.045-0.18) did NOT fix it. | `tools/gen-lod.cjs` now builds a **deformation-safe flex-aware LOD** (cell 0.03, 1 ring): every vertex in a two-bone blend zone (0.02 < w < 0.98, welded by position so rings cross UV seams) plus its 1-ring neighbours is kept **exactly** (original position/UV/weights/triangles); only rigid single-bone interiors are clustered per bone + UV chart, and skin weights (`part/part2/skinW`) are stored in the LOD and consumed by `makeInkActor`. Mira 29,071→15,230 verts / 40,909→20,479 tris, Bram 26,543→12,618 / 37,614→17,372 (~2× reduction, gzip 579 KB vs full 1.02 MB). Verified against full cast: live edge-stretch audit (`probe_stretch.mjs`, 24 actions × 6 frames × both actors) matches full (Mira over-3× edges 1451 vs 1501, Bram 1100 vs 1140) and close-ups of idle/cheer/cry/sit/kneel/crouch/arms_crossed/wipe_table/serve/pour/juggle/duel_stance are clean. Never go back to plain global clustering for this cast. |
| **Floating props around the torso in any prop action** (tray, lute, crate, sack, sword, goblets hovering beside a bent/twisted character while a different prop is held) | Prop-layer optimisation only wrote the y=-80 parking coordinates when a prop turned OFF (`m.on`), so props that had never been held stayed at their rest positions in `layer.vertices`; the prop mesh is skipped while idle, then the first prop action draws the whole layer with all never-used props parked at rest on the body. | `makePropSystem` now writes y=-80 into every prop's draw slots in the initial layer buffer and bumps `geometryRevision` at creation; `m.on`/`ps.anyOn` then keep only held props skinned and only show the prop layer while a prop is held. Verified: `wipe_table` shows only `rag/ragL`, `serve` only the tray, `pour` only bottle+mug, `juggle` only the three balls, `duel_stance` only the sword; idle lists just the two actor meshes. |

**How to verify arm deformations (do this, not pose-guessing):**
1. `node clipcheck.mjs all --frames=30 --span=3.0` → 0 flags, then `node --test test/*.test.js` (46 tests) and
   `node v2-cast-audit.cjs` (82 actions, bad: 0).
2. Render **single large views** (front / 3-4 / side, 1-3 per action) from the live lab path
   (`jobs_live*.json` via `v2close-test.mjs`, or `shot_one.mjs` for a quick single action) — never 10-angle
   contact sheets. Check both Mira and Bram.
3. If edges still stretch: `diag_edges.mjs <id> <action> <t>` lists worst rest-coordinate edges with
   `armW`/bone ids; if worst edges sit at `x ≈ ±0.25..0.38, y ≈ 1.25..1.45, z ≈ -0.06..-0.15` with
   intermediate `armW` 0.1-0.9, those are the armpit/sleeve transition patches (tune capsule radius/along
   curves, not action channels).

## 2. Pipeline (all in `attachCast`)

```
choreo(state, id, info, t, idx) → { x, z, y, yaw, mode, walking, speed }
   ↓  (mood overrides: enraged/hunting/fighting/retaliator → angry + playerSpot; provoked → tense)
position/yaw smoothing
   ↓
desired action = walking ? 'walk' : (mode || 'idle')
   ↓  (if changed: snapshot current visible pose into `from`, reset action local time to 0)
action fn(localT, ph, info, ctx) → partial channels, merged over REST_POSE
   ↓
smoothstep blend from `from` → target over action.blend
   ↓
splat rig tags (P[k+'root'/'head'/'armL'/'armR'/'legL'/'legR'/'mark']) or ink mesh `inkPose`
```

### Choreography (`patrol` / `makeSchedule`)
- Waypoint array form: `[x, z, holdSeconds, faceYawDeg, actionName]`; object form:
  `{ x, z, hold, yaw, mode, speed }`. `hold = 0` makes a pure corner (no pause).
- Each cycle: dwell at node `i` (playing `mode_i`, facing `yaw_i`), then walk to node `i+1`;
  wrap from last node back to first is a walk too. Positions are continuous by construction.
- `patrol(path, t, offset, speed)` is cached (`WeakMap` path → speed → schedule) and binary-searches
  segments. Returns `{ x, z, yaw, walking, stop, mode, speed }`.
- Walk phase is **distance driven**: `walkPhase += walkSpeed * WALK_RATE * dt` while the current
  action is `walk` (`WALK_RATE = 11.5` rad per world unit; 2π = one full left/right cycle).
  Forward `ch.speed` from `patrol` so stride matches path speed and feet do not slide.
- `state.pos[id]` for `W.getHotspots()` holds the smoothed actor position.

### Pose channels and `REST_POSE`
Channels are degrees / world units:
`bob, lean, roll, armLx, armLz, armRx, armRz, legL, legR, headX, headY, headZ` (+ `mark: true` to
show the floating red "!"), defaults `REST_POSE` (`bob 0.01`, `armLz -4`, `armRz 4`, rest 0).
Euler order matches the kit: `Rx(lean) · Ry(yaw) · Rz(roll)` for root; child parts rotate about
their pivot. Splat tags and ink mesh actors (`inkPose`) use the same channels.

### Action registry and mixer
- Built-ins: `idle, serve, work, stir, drink, guard, sit, tense, hover, angry, patrol, walk`
  (`G.DEFAULT_ACTIONS`, exported).
- Scene config adds/overrides by name:
  ```js
  G.attachCast(W, K, tags, {
    choreo, objects, rigs: G.INK_RIGS, inkActors,
    actions: {
      // plain function → default blend 0.36 s
      wave(t, ph) { return { armRx: -140 + 18 * Math.sin(t * 5 + ph), headY: 8 }; },
      // object form → custom blend seconds
      toast: { fn(t, ph) { return { armRx: -120, headX: -8 }; }, blend: 0.45 }
    }
  });
  ```
  Then return `mode: 'wave'` / `'toast'` from `choreo`, or put it in a patrol node.
- Action signature `(localT, ph, info, ctx)`:
  - `localT`: seconds since this action instance started (starts at 0; not global scene time).
  - `ph`: stable per-character phase offset for desynchronising loops.
  - `info`: actor entry from `W.direct` (`id`, `mood`, ...).
  - `ctx`: `{ id, look, rig, spirit, walking, speed, walkPhase, now }` (`now` is scene time).
- To add a **one-shot** action, finish its motion in `localT` and return to a looping mode via
  `choreo` (or the next patrol node) — the mixer blends both ways automatically.
- Blends: `walk` enter/leave 0.26 s; `angry` 0.22 s; `tense` 0.26 s; `idle` 0.42 s; most actions
  0.36–0.38 s; `sit`/`hover` 0.45 s. Scene `actions` entries can override `blend`.
- Interrupting a blend snapshots the current blended pose (`st.cur`), so rapid mode changes stay
  continuous. Blending never teleports position or heading.
- Frame-step `dt` is clamped to 0.1 s; `dt = 0` (hit-stop/flinch) freezes animation cleanly.

### Moods & rage mark
- `mood` in `{enraged, hunting, fighting, retaliator}`: action `angry`, walks to `playerSpot`
  with slot spread (`±0.6 * idx` clamped ±1.5, small x wobble) at catch-up speed, `mark` shown.
- `mood === 'provoked'`: action `tense`, stops walking, `mark` shown.
- `mark` part: if attached to root (`tags[id+'.root']` exists) it's a relative pos/rot; for mesh
  actors the free bone-splat mark is positioned at world pos `[x, rootY + bob, z]` and spun with t.

### Natural walk pose (`walkPose`)
- Legs: `legL = +s*23°`, `legR = -s*23°` (spirits: 0, hover). Arms: `armLx = -s*17+2`,
  `armRx = +s*17-2` (opposite each leg; same-side arm swings back as leg swings forward).
- `bob = 0.01 + 0.016*(0.5 - 0.5*cos(2*phase))` (two soft bounces per cycle).
- `roll = 0.25° * sin(phase+1.4)` — tiny; **no step-frequency hip roll** (the waddle).
- `lean = 3.4° + 0.5*sin(2*phase+0.5)`, `headX = -1.2°`, `headY = 2.2*sin(phase)`.
- At 0.6 u/s, `WALK_RATE` gives ~0.55 s per full 2-step cycle; speed changes only change phase rate,
  never phase continuity.

## 3. Adding content — checklist
1. New action: add to the scene's `actions` object (or `DEFAULT_ACTIONS` if universally useful),
   return only the channels it moves; use `ctx.walkPhase` for locomotion-like cycles and `localT`
   for one-shots. Give it a `blend` if it is lively (`0.2–0.3 s`) or heavy (`0.45 s`).
2. New patrol: list `[x, z, hold, yaw, action]` in walking order; a zero-hold node is a corner.
   Keep hold locations where the feet should be (at the table/fire/bar), facing the right way.
3. Verify no teleport/pose pop: `node --test examples/elderglen/test/cast-animation.test.js`
   (continuous patrol steps, per-frame channel deltas, yaw rate ≤ 360°/s, mood glide, walk metrics)
   and `node examples/elderglen/test/offline.test.js`.
4. In browser check the real cast in the scene; look for:
   - clean hand-off of feet at arrival (hold pose at same coords as walk end),
   - arm/leg blending on walk ↔ serve/work,
   - no body swaying like a penguin while moving.
5. Do not block scene time during camera drag; keep `t += dt` unconditional in both game and
   standalone loops.

## 4. v2 Stage integration, 81-action library and Director FX (Elderglen v2)

The live v2 app (`examples/elderglen-v2`) embeds the Gilded Ram as the full-screen game stage and as an
Animation Lab opened from the start screen or with **F2** in game.

Files:
- `public/scene/cast.js`, `public/scene/tavern.js`, `public/scene/graphics.js`, `public/scene/ink_cast.js`,
  `public/scene/tavern-poster.png` - shared scene + cast assets copied from the optimized worktree.
- `public/scene/tavern-stage.js` - the stage bridge / lab / FX runtime.
- Server routes: `/ink/*` serves the repo's renderer ES modules (`webgl.mjs`, `src/`, `dist/`) from the
  checkout root; `/scene/*` is served from `public/scene`.
- `examples/elderglen-v2/public/app.js` calls `EGTavernStage.syncGame(view)` at boot/replay/resume and
  `visualApply` delegates to `EGTavernStage.applyVisual(visual, cues)` while the tavern is active.

### Extended channels and action library (13-bone rig: waist + knees + elbows + wrists + props)
- **Mira/Bram ink meshes use a real 13-bone kinematic chain** (`makeInkActor` / `inkPose` in
  `public/scene/cast.js`): 0 root/pelvis, 1 torso (waist joint at y=1.05), 2 head, 3 armL (upper) -> 4 foreL
  (elbow) -> 5 handL (wrist), 6 armR -> 7 foreR -> 8 handR, 9 legL (thigh) -> 10 shinL (knee), 11 legR ->
  12 shinR. Each bone stores a final 3x3 rotation + translation built recursively from its parent:
  `F_child = F_parent * L_child`, `B_child = B_parent + F_parent * (pivot - L_child*pivot)`. The torso bone
  bends at the waist (`lean`, `twist`, `roll`) so legs stay planted, while `bodyLean` / `bodyRoll` tilt the
  whole body about the feet (falls, dodges).
- **Sides are anatomical:** `armL` / `legL` are at **+X = the character's left (screen right when facing the
  camera)** and `armR` / `legR` are at **-X = the character's right (screen left)**. `handR` (bone 8) and
  `handL` (bone 5) carry the `R` / `L` props respectively, so `hand: 'R'` props such as the sword, mug,
  hammer and mug are genuinely in the character's right hand. The action-library sign
  conventions below are preserved by mirroring the geometric rotation in `inkPose` (`armL =
  euler(x, -y, -z - ad)`, `armR = euler(x, -y, -z + ad)`, elbow Y/Z negated, legs Y/Z negated, wrist
  channels applied as `(wx, -wy, -wz)`).
- **Skin weights + quaternion joint blending:** weights are stored as up to two bones per vertex
  (`part`, `part2`, `w`). Arm membership is a **3D tapered capsule around the rest A-pose arm axis**
  (shoulder `(±0.275,1.50,0.02)` -> hand `(±0.78,0.99,0.046)`): radius `0.105 + 0.115*smooth(0.07,0.24,t)
  - 0.085*smooth(0.50,0.66,t) + 0.045*smooth(0.62,0.82,t)`, radial falloff `clamp01((rad+0.015-d)/0.035)`,
  `along = smooth(0.20,0.27,|x|) * smooth(-0.045,0.085,t)`, `armW = radial * along`. The radius is narrow at
  the shoulder joint (blend zone only near the pivot), wide over the puffed upper-arm sleeves (cloth hangs up
  to ~0.19 m behind/below the bone axis) and narrower on the forearm before opening for the spread hand; Z is
  part of the distance so back/shoulder-blade torso cloth is never captured. Elbow blend upper<->forearm
  `smooth(0.43,0.60,t)` and wrist blend forearm<->hand `smooth(0.655,0.745,t)` are applied **only when
  `armW >= 0.999`**; partially arm-weighted armpit/shoulder vertices stay upper-arm<->torso (`[upper, armW, 1]`).
  Critical bug fixed: the old elbow/wrist branches renormalized `wf/sum` / `wh/sum` even when `armW` was tiny,
  which snapped every vertex whose `t` fell in the elbow/wrist band (whole torso/back cloth slabs) to 100%
  arm weight — those were the torn textured "sails" on cheer/cry, worst on the left arm whose sleeve/armpit
  patches sit farther from the 2D axis and differ topologically from the right arm. Never normalize away
  `armW` in a joint blend. Legs blend root <-> thigh at the hip, thigh <-> shin across the knee
  (`smooth(0.44,0.62,y)`); torso blends root <-> torso at the waist (`smooth(0.90,1.14,y)`); head blends
  torso <-> head across the neck (`smooth(1.555,1.635,y)`). Two-bone vertices do NOT use linear matrix
  blending: each frame the 13 bone rotations are converted to unit quaternions and a blended vertex is rotated
  about its shared joint pivot by the nlerp of the child/parent quaternions (`Q` in `inkPose`). That keeps
  volume during wrist pronation, elbow/knee bends and waist bends where linear blend skinning collapsed the
  cross-section into spikes. Splat-sculpted characters mirror the same bones with tags
  `armL/foreL/handL`, `armR/foreR/handR`, `legL/shinL`, `legR/shinR`; splat characters fold `lean/twist/roll`
  into root rotation.
- **Wrist frames and the palm normal (verified against the mesh):** each hand gets an orthonormal rest frame
  `handFrame(wrist, grip)` with **+Y = wrist -> fingers**, **+Z = across the palm, forward-tilted toward the thumb
  side**, **+X = Y x Z = the palm-plane normal** (the hand mesh is a flat slab whose smallest-variance eigenvector
  is local X). The **anatomical palm outward normal is `+localX` on the LEFT hand (bone 5) and `-localX` on the
  RIGHT hand (bone 8)** — the sides mirror, so the earlier `-localZ` note was a mislabel that produced palm-out
  "jazz hands" and twisted fingers. Wrist channels are conjugated `H * eulerDeg(wx,wy,wz) * H^T` (`handFrame`,
  `wristRot`, `matToEuler`): `wristX` bends the hand sideways in the palm plane, `wristZ` flexes/extends toward
  the palm / back of hand, `wristY` twists around the finger axis (forearm pronation/supination). Solve arm
  poses with FK (`fk2.mjs` + `solve5.mjs`) so grip position, finger direction, palm normal and elbow target are
  already right with modest wrist angles (bounds used: |wx|<=32, |wz|<=48, |wy|<=75..85 only when pronation is
  unavoidable); avoid hand twists >90 or wrist values pinned at bounds for whole actions.
- **Ink pivots** (`G.INK_RIGS`): waist `(0,1.05,0)`, shoulders `(±0.275..0.28, 1.50, 0.02)`, elbows
  `(±0.527..0.545, 1.245, 0)`, wrists at the narrow wrist crease `(±0.630..0.632, 1.146..1.148, 0.012)`
  (positive X = left), grips `(±0.742..0.752, 1.022..1.032, 0.046..0.048)`, hips `(±0.105..0.115, 1.0, 0)`,
  knees `(±0.11..0.12, 0.55, 0)`, neck `(0,1.62,0)`, mark `(0,2.30,0)`. Rest mesh is an A-pose; per-rig
  `armDrop` (34°/32°) lowers the arm inward at the shoulder.
- Channels: `bob, bodyLean, bodyRoll, lean, twist, roll, spin, squash, headX/Y/Z, armLx/Ly/Lz,
  elbowL/Ly/Lz, wristLx/Ly/Lz, armRx/Ry/Rz, elbowR/Ry/Rz, wristRx/Ry/Rz, legL/Ly/Lz, kneeL, legR/Ry/Rz,
  kneeR` (+ `mark`, + non-blended per-action `props`) = **37 pose keys**.
- Sign conventions (character faces +Z): armX negative raises the upper arm forward/up, positive swings it
  back. **armLz positive / armRz negative tuck the arm toward the body; armLz negative / armRz positive abduct
  it sideways.** `armLy/armRy` yaw the arm in the parent frame; **elbow X negative bends the forearm
  forward/up**; **elbowLz positive folds the LEFT forearm inward across the body, elbowRz negative folds the
  RIGHT forearm inward** (elbowLz negative / elbowRz positive swing it outward). Leg X negative raises the
  thigh forward, positive swings back; **kneeL/kneeR positive bends the shin backward**.
- **Pose helpers / presets in `cast.js`:** `POSEMIX(a,b,u)` interpolates full poses over `POSE_KEYS` with
  `REST_POSE` fallback; `SEQ(t, [[time, pose], ...])` is the smooth keyframe sequencer used by one-shot
  actions (keys end at `REST_POSE` so the action returns to rest); `POSEMIX(REST_POSE, pose, e)` is used for
  envelope-driven one-shots. Tuned arm sets are stored as `P_*` constants next to the library. Key values:
  - **Ambient / Social rework (mesh-clipping-checked):** all 40 Ambient + Social actions are tuned with the
    model's real proportions and verified by the mesh-level clipping detector (exact ray-parity solid along
    all THREE principal axes X/Y/Z on the posed body triangles — a point counts as inside only if it is inside
    along X, Y and Z, which rejects open-shell leaks and lap-crease false positives — plus nearest-triangle
    penetration depth, rest-pose baseline subtracted, per-class tolerances: hand 1.6 cm, wrist-side forearm
    2.0 cm, elbow-side forearm 5.5 cm, upper arm 8.0 cm; rear-armpit upper-arm skin excluded because it
    naturally sits inside the torso when the arm flexes; detector + solver live in
    `Temp/opencode/{clipdet,clipcheck,fk2,solve5}.mjs`). Do **not** judge arms from the visual hull alone: the
    hull over-approximates concave areas (lap, chest) and a solver that only checks convex hand support points
    can still leave fingers inside the lap/face. Flow: solve arms with `solve5.mjs` (grip position + finger dir
    + anatomical palm normal + elbow target; objectives: target weights, body visual hull clearance with the
    REAL hand mesh convex-hull support points, joint/twist regularisation), fill torso channels, then run
    `clipcheck.mjs <action> --frames=24 --span=3` for **both** rigs and inspect a few isolated-studio single
    views (front/3-4/side, 1-3 views per action — never 10-angle contact sheets) before accepting. For hand-on-body contact poses (sit lap, belly hand) a solver with `doHull:false`
    followed by detector + close-up render iteration gives a much more natural "resting" contact than forcing
    the convex hull clearance (which lifts the hand into a hover).
  - **Per-rig arm sets (`info.id === 'bram'` selects the `...B...` constants):** Mira's upper arm/forearm
    lengths are 0.359/0.143 and Bram's are 0.368/0.131, so one arm channel set reaches different spots on the
    two bodies. Actions that touch the body use `N_*` for Mira and `N_*B*` for Bram: `N_SIT_L/R` vs
    `N_SITB_L/R`, `N_KNEEL_*` vs `N_KNEELB_*`, `N_CROUCH_*` vs `N_CROUCHB_*`, `N_THINK_*` vs `N_THINKB_*`,
    `N_TALK_*` vs `N_TALKB_*`, `N_HELP_*` vs `N_HELPB_*`, `N_PLEAD_*` vs `N_PLEADB_*`, `N_CLAP_*` vs
    `N_CLAPB_*`, `N_CRY_*` vs `N_CRYB_*`, `N_LAUGH_R` vs `N_LAUGHB_R`, `N_OFFER_R` vs `N_OFFERB_R`,
    `N_FLIRT_K/T` vs `N_FLIRTB_K/T`, `N_CHEST_R` vs `N_CHESTB_R`, `N_BOWARM_R` vs `N_BOWARMB_R`, `N_YAWN_*` vs
    `N_YAWNB_*`. `info` is the actor entry passed to `W.direct` (`info.id` is `mira`/`bram`).
  - **Relaxed standing arms:** `N_STAND_L/R` hang with a small clear gap from the hips (the old tuck pressed the
    right forearm/hand into Mira's hip sash/pouch). Used by `idle`, `idle_look`, `nod`, `shake_head` with small
    arm/elbow breathing offsets.
  - **Hands on hips:** `P_HIP_L`, `N_HIP_L`, `HIP_L` and `N_HIP_R`, `HIP_R` are solved with palms facing the hip
    and fingers forward-down; keep the whole hand outside the hip/sash silhouette (previous inward-rolled
    fingers sank 4-8 cm into the hip). Many Social loops use `P_HIP_L` for the left hand.
  - **Seated / kneeling / crouched / hovering:** `sit` uses a symmetric relaxed hands-on-knees fold (`N_SIT_L/R`
    for Mira, `N_SITB_L/R` for Bram; each rig's left arm is the exact anatomical mirror of its solved right arm
    so both wrists stay smooth): upper arms hang down from the shoulders, elbows near the hips (≈±0.30, 0.73,
    0.11), forearms slope slightly down-forward to wrists ≈(±0.26, 0.74, 0.25), fingers point forward-down
    over the knee fronts (dir ≈ (∓0.15, −0.10, 0.98), palm ≈ (∓0.45, −0.87, −0.17) — down and slightly inward).
    Wrist channels are limited (|wx|≤26, |wy|≤25, |wz|≤42) with the pronation carried by `elbowLy` so the hand
    mesh does not kink at the cuff (the earlier copy of the crouch constants left Mira's left wrist twisted
    −85° and visibly broken). Hand contact penetration is only ~1.0-1.1 cm. Keep body sway amplitudes small
    (twist 0.5, lean 0.3, roll 0.2, arm swing 0.15-0.2°) so the resting hands stay planted during the loop.
    `kneel` = hands on the front of the upper thighs. `crouch` = same arm fold with lean 26 / forward torso.
    `hover` = arms out to the sides, elbows softly bent, palms down for a levitating balance.
  - **Crossed arms / shiver:** `arms_crossed` uses `N_XARM_L/R` (Bram `N_XARMB_L/R`): elbows are pulled in
    front of the chest (≈±0.18..0.19, y≈1.25, z≈0.25-0.27) and both arms fold horizontally across the torso
    with hands swapping sides: left hand lies palm-DOWN on top of the right hand/forearm across the chest
    (elbow ≈(0.19,1.31,0.30), wrist ≈(0.054,1.34,0.32), fingers point −X to x≈−0.17), right hand lies
    palm-to-chest below across the belly (wrist ≈(−0.05,1.19,0.255), fingers point +X to x≈+0.21); left arm
    is solved from its rig's mirrored right-arm channels within moderate twist bounds (wrist |wy|≤30, elbowLz
    ≈62-64, no 155° elbow inversion) so the left wrist/forearm stay smooth like the right one. The two hand
    layers are ~14 cm apart vertically and ~5 cm in depth so the top hand rests on the bottom one without mesh
    pile-up. Reads as a folded-arms bar across the torso from front/3-4/side. Older `N_CROSS_L/R` stays for
    `shiver` (tight self-hug with fast roll/twist tremble + lean 6).
  - **Social gestures:** `think` right hand sits vertically at the right cheek/jaw (palm toward the face) with
    the left hand folded under the right elbow, both elbows forward of the chest; `talk` both hands in front of
    the waist palms up-inward with elbows at the sides (small forearm wag); `listen` right hand cupped beside
    the ear palm inward with `P_HIP_L`; `point` / `offer` / `accuse` / `help` / `threaten` extend the right
    arm (or both) forward with the elbow at the side so the upper arm never crosses the chest; `salute` right
    hand at the brow + `P_HIP_L`; `wave` raised open hand + `P_HIP_L`; `beckon` palm-up hand curling at the
    wrist + `P_HIP_L`.
  - **Bow / curtsey:** `N_BOW_L` (arm swept back) pairs with `N_BOWARM_R` (Mira) / `N_BOWARMB_R` (Bram) for
    the bowed torso (lean 34); `N_CURTSEY_L` (arm extended out) pairs with `N_CHEST_R` / `N_CHESTB_R` (lean 10)
    with the right palm flat on the chest. The old upright chest-hand pose sank into the chest when the torso
    leaned.
  - **Flirt:** right arm blends between `N_FLIRT_K` (fingertips at the lips, elbow raised, palm toward face)
    and `N_FLIRT_T` (arm extended forward, palm up), per-rig; `P_HIP_L` stays on the hip.
  - **Clap:** closed `N_CLAP_CL/CR` palms meet at the chest centre with fingers up-forward, open
    `N_CLAP_OL/OR` hands separate with palms facing each other; only elbow and wrist channels are interpolated
    with `c = 0.5 + 0.5*sin(14t+ph)` (shoulder channels stay fixed, so the hands clap instead of the whole
    arms flapping); per-rig `N_CLAPB_*` for Bram.
  - **Plead / confess / cry:** `plead` and kneeling `confess` share `N_PLEAD_L/R` (per-rig `N_PLEADB_*`):
    palms pressed together in front of the chest, fingers up, elbows down at the sides. `cry` raises both
    hands in front of the face palms toward the face (fingers up, elbows out) `N_CRY_L/R` / `N_CRYB_L/R`; keep
    the hands ~5-8 cm forward of the face so sobbing (head pitch + lean) never pushes the palm mesh into the
    nose/beard.
  - **Cheer / laugh / flex / toast / drink / sneeze / stretch / yawn:** `cheer` both arms up open; `laugh`
    right palm across the belly (holding the stomach) + `P_HIP_L`; `flex` double-biceps with hands vertical;
    `toast` goblet raised in the right hand + `P_HIP_L`; `drink` mug at the mouth (face visible above rim) +
    `P_HIP_L`; `sneeze` right hand brings the rag up to the nose/mouth + `P_HIP_L`; `stretch` both arms
    overhead; `yawn` right hand in front of the open mouth, left arm stretched out palm up
    (`N_YAWN_R/L` / `N_YAWNB_R/L`), head tilted back.
  - **Torso sway amplitudes:** keep body oscillation small (±0.2..0.6° twist/roll) on precision-contact poses
    (sit, crouch, gesture hands at face/belly); larger sway moves the mesh hull across the hand clearance
    margin and produces single-vertex penetration peaks at other loop phases.
  - **Work / combat sets below** (`P_WORK_*`, `P_STIR_R`, `P_POUR_*`, `P_LUTE_*`, `P_SC_*`, `P_SNEAK_*`,
    `P_DUEL_*`, `P_SLASH_*`, `P_STAB_*`, `P_BLOCK`, `P_PARRY_*`, etc.) are unchanged from the previous pass;
    their palm normal semantics should be re-read against the corrected `handFrame` note above if a held item
    looks twisted.
  - **work / wipe tankards**: left hand holds `mugL` upright (handle in fist), right hand wipes its side with
    the rag: `P_WORK_L` `armLx:-30.3, armLy:18.4, armLz:67.3, elbowL:-132.1, elbowLy:15.2, elbowLz:20,
    wristL:-14.8,-3.5,17.6`, `P_WORK_R` `armRx:-26.7, armRy:-5.2, armRz:-35.3, elbowR:-59.2, elbowRy:2,
    elbowRz:-56.7, wristR:13,-10.1,-27`.
  - **stir**: ladle in the right hand angled down-forward into a low cauldron, left hand on hip; body lean 20,
    bob -0.07, `P_STIR_R` `armRx:-48.8, armRy:-6, armRz:13.6, elbowR:-5.2, elbowRy:-6.6, elbowRz:-85.8,
    wristR:-1.4,3,-30.6`; small circular offsets stir.
  - **pour**: right hand tips the bottle (mouth spout ≈ `grip + 0.245 * sideX` above the `mugL` rim), left
    hand holds the mug: `P_POUR_R` `armRx:-18.5, armRy:-10.2, armRz:-51.5, elbowR:-85.8, elbowRy:-3.3,
    elbowRz:-80, wristR:-0.3,1.1,-9.7`, `P_POUR_L` `armLx:-23.3, armLy:20, armLz:35.6, elbowL:-107.8,
    elbowLy:-11.1, elbowLz:20, wristL:-38.4,3,14.1`.
  - **wipe_table**: both rags lie flat on the palms pressing an imaginary table at y≈1.0, torso lean 32,
    bob -0.06; `P_WIPE_L/R` `armLx:-35.9, armLy:11.1, armLz:25.6, elbowL:-72.4, elbowLy:27.1, elbowLz:20,
    wristL:2.9,-19.9,4.7` / `armRx:-33.2, armRy:-6.8, armRz:-19.9, elbowR:-75.2, elbowRy:-23.1,
    elbowRz:-37.3, wristR:-3.2,22,2.8`.
  - **sweep**: broom in front, bristles on the floor (grip ~y 1.10, bottom ≈ y 0.01), right hand high and left
    hand 24 cm up the shaft: `P_SWEEP_R` `armRx:-10.4, armRy:-5.8, armRz:-34.9, elbowR:-70.3, elbowRy:5.8,
    elbowRz:-60.3, wristR:0.1,-8.2,-13.5`; `P_SWEEP_L` `armLx:-117, armLy:-22.2, armLz:29.3, elbowL:-93.2,
    elbowLy:14.4, elbowLz:-170, wristL:2.5,10,-32.4`; torso twist ±13 sweeps the besom.
  - **hammer**: right hand only, left on hip. Up `P_HAM_UP`: `armRx:-145.8, armRy:-15.5, armRz:33.4,
    elbowR:-32.2, elbowRy:-13.4, elbowRz:-75.3, wristR:-1.7,10.3,-33.5` (head above the head, face clear);
    hit `P_HAM_HIT`: lean 16, bob -0.06, `armRx:-70.1, armRy:-4.1, armRz:11.8, elbowR:15, elbowRy:-8.9,
    elbowRz:-81.4, wristR:-1.8,5.3,-27.7`. `hammer` cycles top-hold -> fast strike -> hit-hold -> lift with
    `POSEMIX`, impact shake on the hit hold.
  - **juggle**: balls orbit at torso-local origin `(0,1.22,0.42)`, radii x=0.21 / y=0.155 (local time);
    hands ready under the cascade `P_JUG_L/R` palms up.
  - **play_lute**: torso-held lute with rotation `[12,0,-34]` (neck points to the character's left = screen
    right); left hand frets the neck, right hand strums over the sound hole (`P_LUTE_L/R`).
  - **sneak_carry**: sack hugged against the belly while crouched (origin `[0,1.04,0.36]`), both arms wrap
    around it (`P_SC_L/R` symmetric, elbows bent); legs reuse the crouch gait.
  - **run**: `f = walkPhase * 1.52`, `armLx = -8+38 sin f`, `armRx = -8-38 sin f`, elbows ~-82° ±8°,
    elbows slightly inward, `wristLy:45 / wristRy:-45` turn both palms inward; legs ±36° hip swing with
    18..86° knee lift, forward lean 12°, bob 0.03+0.032 cos 2f.
  - **sneak**: crouched stealth gait, bob -0.19, lean 24, hip swing ±22° around -24°, knees 56..78°, arms
    tucked forward (left low at `armLx:6.2, armLy:18.6, armLz:30.2, elbowL:-120.4, elbowLy:44.1, elbowLz:20`,
    right leading `armRx:-17.8, armRy:3, armRz:-23.8, elbowR:-139.1, elbowRy:-17.9, elbowRz:-83.1`).
  - **flee**: fast panic run (`walkPhase*1.75`), legs ±42° with 22..98° knee lift; arms raised forward/out
    `armLx:-86+28s+6w`, `armRx:-86-28s-6w`, `armLz:-20+5w2`, `armRz:20-5w2`, elbows ~-52° flailing ±10°,
    wrists 32° pronation; head shakes.
  - **guard** (Watchful guard): right hand shading the eyes at the brow `armRx:-169.8, armRy:-5.2, armRz:26.2,
    elbowR:15, elbowRy:7.3, elbowRz:-111.4, wristR:-14.5,-24.3,-1.6` + `P_HIP_L`, head and torso scan ±26°.
- **Combat (sword in the RIGHT hand, off-hand purposeful):** all sword actions declare props `['sword']`
  (duel_stance, slash, stab, block, parry). Right-hand blade direction is `sideX` (hand-local +X).
  - `duel_stance`: left foot forward stance (legL -26/knee 32, legR +16/knee 24, bob -0.08, twist -16);
    right arm `armRx:-100.7, armRy:-13.9, armRz:-12.9, elbowR:15, elbowRy:-21.2, elbowRz:-74.6,
    wristR:-6.6,17.5,-23.2` with blade forward-up (`sideX ≈ (0.12,0.30,0.95)`), left off-hand open guard in
    front `P_DUEL_L`.
  - `punch`: guard -> wind-up -> right straight punch (right hand `P_PUNCH_E` reaches forward, left guard at
    chin), SEQ keys over 0.85 s.
  - `kick`: chamber -> right front kick (`legR:-70, kneeR:5`, support leg slightly bent, lean back -12),
    arms keep a boxing guard.
  - `slash`: wind-up over the right shoulder (blade up/back, twist -26) -> diagonal cut across to the left
    down-front (blade dir ≈ (0.72,-0.35,0.60), twist +20), SEQ over 0.95 s.
  - `stab`: chamber sword at the right hip -> lunge thrust straight forward at chest height (blade dir
    `(0.03,0.12,0.99)`, twist +18, left hand pulled back), SEQ over 0.72 s.
  - `block`: two-handed high guard, sword diagonal up-left across the face `sideX ≈ (0.50,0.82,0.14)`,
    left hand braces the blade, subtle breathing.
  - `parry`: center guard (blade up) -> quick outward deflection to the right `sideX ≈ (-0.62,0.62,0.48)`
    -> guard -> rest, SEQ over 0.72 s.
  - `hit` / `stagger`: recoil poses (bodyLean -8/-10, spin -6/-12, arms flung open for balance; stagger adds
    wobble). `throw`: wind-up raised right hand + left point -> overhand follow-through. `channel`: cupped
    hands around an orb at the chest, trembling. `cast_spell`: right hand raised high, left hand extended
    palm-up, hovering/swaying.
  - Visual checks must use the isolated studio at close zoom (`labCam(..., dist 0.8–2.5)`) from several yaw
    angles for Mira **and** Bram; at full-body distance wrist/cuff/prop errors are easy to miss. Note the lab
    "Isolated black" world shows both actors at x=±0.86 — sample exact action frames through the debug pose
    route or filter via camera target when doing contact sheets.
- **Held props** (`makePropSystem` in `cast.js`): every ink actor owns ONE extra scene-mesh layer
  `actor-props` (listed in `actor.meshes`, and `tavern.js` passes `Object.values(inkActors).flatMap(a => a.meshes || [a.mesh])`).
  It contains all prop models in flat-shaded ink colours (`PROP_COL`): sword, broom (long besom, bristles 0.9 m
  below the grip), hammer, ladle, bottle, mug + mugL, goblet, rag + ragL, tray (with tankard/plate/bread/bottle),
  crate, sack, lute, juggling (3 balls). Actions declare props via the `extra` argument:
  `LOOP(..., { props: ['sword'] })` (non-blended; `res.props` can override for debug).
  - **Hand grip frame:** `handFrame` gives local +Y = wrist->fingers, +Z = across the palm toward the thumb side,
    +X = Y x Z = palm-plane normal (see wrist-frame note above). Prop +Y (shaft/up axis) maps to hand-local **+X**
    (`Q_ROD = eulerDeg(0,0,-90)`) and prop +Z (face) maps to local +Z. For a prop point `(x,y,z)` in canonical
    model space its world position is built with the actor's grip matrix `G = H * Q`: `origin + G * (p - off)`.
    Sword blade = canonical +Y -> hand-local +X; broom bristles = `grip + 1.10*localX`, hammer head =
    `grip + 0.335*localX`, ladle bowl = `grip + 0.485*localX`, bottle mouth = `grip + 0.245*localX` (localX here =
    `sideX` in the prop code). `mug`/`mugL` model offset in canonical space: both use `[0.103,-0.02,0]`, but the
    right-hand drinking `mug` now uses `[0.103,-0.08,0]` (grip lower on the handle so the tankard sits at the mouth
    when tilted; `mugL` is unchanged). Cloth (`rag`/`ragL`) uses `Q_CLOTH = eulerDeg(-90,0,0)`: canonical +Y (normal)
    maps to hand-local -localZ (across the palm toward the pinky side) and canonical +Z maps to +localY (fingers).
  - **Torso props** ride bone 1: tray origin `[0,1.09,0.45]`, crate `[0,1.07,0.43]`, sack `[0,1.04,0.36]`,
    lute origin `[0.02,1.04,0.29]` rot `[12,0,-34]` (neck to character's left), juggling origin
    `[0,1.22,0.42]` (balls orbit with local action time `lt`, radii x 0.21 / y 0.155).
  - Prop vertices are rigidly driven by the hand/torso bone transforms (handR 8, handL 5, torso 1) and squash
    is applied about the root; inactive props are parked at y=-80. Current prop actions: toast(goblet),
    drink(mug), sneeze(rag), serve(tray), work(mugL+rag), stir(ladle), pour(bottle+mugL), wipe_table(rag+ragL),
    sweep(broom), hammer(hammer), juggle(juggling), play_lute(lute), walk_carry(crate), sneak_carry(sack),
    duel_stance/slash/stab/block/parry(sword). **Do not forget `{ props: ['sword'] }` on one-shot sword
    actions** — losing the metadata makes slash/stab/parry empty-handed.
- **Another minor note:** `SEQ` keyframes + `POSEMIX` are preferred for one-shots (punch/kick/slash/stab/
  parry/hit/stagger/throw/yawn/salute/wave) and all end at `REST_POSE`; `pulse()` remains for additive
  delayed envelopes inside loops/tests.

- **Prone / fall geometry**: `bodyLean:86, bob:0.17, headX:-8, headY:55, legL:-14, kneeL:8, legR:-12, kneeR:6,
  legLz:-10, legRz:10, armLx:-6, armLz:-28, elbowL:-10, elbowLz:5, armRx:-4, armRz:28, elbowR:-10, elbowRz:-5`
  rests chest and limbs on the floor (the old bob ~0.03 sank the torso through it). `faint` blends
  stand → prone → crouch push-up (`lean:55, bob:-0.34, knees 105`) → hop (`bob +0.16*hop`) → stand using
  staggered weights (`fall`, `getup`, `stand`); `dead` holds the prone pose. `stretch` is a 3.25 s sequence:
  arms overhead → forward fold with knees bent touching the floor (`lean:76 on top of fold`, legs −52/knees 100,
  bob −0.33) → side bend with one arm overhead left → right → rest.
- **Delayed pulses:** `pulse(t, start, inT, holdT, outT)` wraps `envelope(t-start, ...)`; use it for staged
  one-shots (`slash` wind 0.08–0.44 then cut 0.40–0.92, `stab` chamber then thrust, `kick` chamber then
  extension, `sneeze` inhale 0.24–0.80 then burst forward 0.50–1.30). Plain `envelope(t, ...)` always starts
  ramping at t=0, so it is only for single-pulse actions.
- **Rage mark**: `sculptInkMark` builds a bold Metal-Gear-style `!` above the head (tapered red wedge y 2.42–2.85
  + round dot at y 2.225, dark-crimson outline layer behind bright red front layer using `B.iso` rows). The mark
  part only wobbles (`rot:[tilt, wob, 0]`, no continuous spin) and is hidden with `{show:0}` when the action's
  `mark` flag is false. Splat characters got matching bold wedge+dot boxes/ball. Lab `Rage !` button toggles
  `world.setForceMark(id,on)` for the selected actor(s) and the mark disappears again when switched off.
- **Isolated studio viewer:** `tavern.js` exports `studio` (`scene.studio`) — a second minimal builder scene
  containing only Mira/Bram ink meshes + prop layers + ink marks on a black backdrop (one far ghost splat keeps
  the splat buffer valid, no room splats/atmosphere, opaque render). Lab has a Preview row `Tavern | Isolated
  black` (`S.isolated`, button `#eg-lab-view`). In isolated mode the stage swaps `S.world` for
  `S.studioWorld`, hides the 2D FX overlay, clears canvas filters and renders with `atmosphere:false, opaque:true,
  dither:0`; `labHomeCam()` frames both at `[0,1.05,1.25] dist 5.2`. API hooks: `labIsolated(bool)`,
  `labCam(yaw,pitch,dist,tx,ty,tz)`, `labTarget(id)`, `labRage(id|'both',bool)`.
- **Movement:** `run` and `flee` use smooth sinusoidal phase cycles (thigh ±34/38°, knee flex `12+58*liftL/R`
  with `lift = 0.5 ± 0.5*cos(phase)`, counter-swinging bent arms with elbowLz/Rz ±28; flee lifts both arms
  overhead with smooth sinusoidal flail). `sneak` is a crouched empty-handed stride (`bob:-0.26, legL/R:-45∓22s,
  kneeL/R:88∓18s`, arms low and slightly bent); `sneak_carry` repeats the gait hugging a `sack`; `walk_carry`
  carries a `crate`. `duel_stance` holds a `sword` in a wide lunge; `slash/stab/block/parry` use the sword prop.
- `DEFAULT_ACTIONS` contains **82 actions** grouped `Ambient, Social, Work, Movement, Combat, Fun, States`:
  idle/idle_look/patrol/sit/hover/kneel/crouch/think/arms_crossed/hands_hips; talk/listen/nod/shake_head/
  shrug/wave/beckon/point/salute/bow/curtsey/offer/flirt/help/threaten/accuse/confess/cheer/clap/laugh/cry/
  plead/toast/drink/shiver/taunt/flex/sneeze/stretch/yawn; serve/work/stir/pour/wipe_table/sweep/hammer/
  juggle/play_lute; walk/walk_carry/run/sneak/sneak_carry/flee/swagger/jump/jump_spin/spin/twirl/dodge/trip/
  faint/dead; guard/duel_stance/punch/kick/slash/stab/block/parry/hit/stagger/throw/channel/cast_spell;
  dance/dance_slow; mark/tense/angry.
- Metadata: `ONE(group,label,blend,dur,fn)` one-shots return to REST by `dur` (Lab auto-returns to idle);
  `LOOP(...)` loops until replaced; `gait: true` actions advance `ctx.walkPhase` even outside `walk`.
- Lab (`tavern-stage.js`) overrides `world.actorOverride[id]` = `{x,z,yaw,mode}` so choreo returns that
  position/action; `labMode('ambient')` clears overrides and lets Mira/Bram patrol. `LAB_SPOTS` places
  them center stage in front of the hearth for inspection; `LAB_HOME` frames them left of the 372px panel.

### 82-action arm / hand / item positioning pass (all groups, Mira + Bram)

After the Ambient/Social pass, a full **82-action** audit (not just the 40 Ambient/Social) with the clipping detector
exposed many Work/Movement/Combat/States poses whose hands, forearms or upper-arm sleeves sat 2–20 cm inside the
torso/hips/thighs. Fixes in this pass (keep them when re-tuning):

- **Clipcheck must cover all 82 actions and cycle gait phase.** `clipcheck all` only iterates Ambient+Social; pass
  the comma list of every action key (`Object.keys(DEFAULT_ACTIONS).join(',')`. The CLI now advances
  `ctx.walkPhase = 2π*i/N` for actions with `gait: true`, otherwise gait loops are only checked at phase 0.
  Final result: **all 82 actions, Mira+Bram, 0 flags** (24–30 frames; tolerances hand 1.6 / wrist-side forearm 2.0 /
  elbow-side forearm 5.5 / upper arm 8.0 cm). `clip_phase.mjs <action> <rig>` prints per-time worst ratios.
- **Hip-hand pose (`N_HIP_L/R` Mira, `N_HIPB_L/R` Bram, selected by `hipL(info)`/`hipR(info)`)** — solved resting
  palm on the hip/belt with fingers wrapping forward/down, pushed out until clipcheck passes (Mira previous floats
  were >2 cm inside the hip). Used by `patrol`, `hands_hips`, `swagger` (replaced its inline tucked arms), `guard`
  left hand, `hammer` left hand, and (left hand) `listen/wave/point/salute/offer/flirt/threaten/accuse/laugh/toast/
  drink/sneeze/stir`. `swagger`/`hammer` now `Object.assign`/spread hip pose + small sway instead of old tucked
  channels.
- **`run`:** both arms are a forward/back pump solved as two poses per side/rig (`N_RUN_LF/LB/RF/RB`,
  `N_RUNB_*`): forward hand up in front of chest palm inward/fingers forward-up (armLx ≈ −6..−10, elbow bent
  70–75°, elbowLy/Lz carrying the roll), back hand by the hip palm inward/fingers down; interpolated by
  `uL=(1+s)/2`, `uR=(1-s)/2`. Old channels left both arms out to the sides palm-up ("tightrope"). `armLz/Rz`
  slightly abducted on the back pose so the hand clears the hip throughout the gait cycle.
- **`play_lute`:** lute prop moved to `origin: [-0.09, 1.03, 0.30], rot: [10, 0, -30]` (body centre-right on the
  belly, neck up-left, `z≈0.30` in front of torso); right hand (`P_LUTE_R` Mira, `N_LUTEB_R` Bram) strums over
  the strings just above the sound hole (palm facing the strings, fingers down the strings, elbow out front-right),
  left hand (`P_LUTE_L` / `N_LUTEB_L`) frets the neck (palm/ fingers up the fretboard, elbow kept in front-left so
  it doesn't clip the chest; wrist at limits ~42–54° is intentional).
- **`sweep`:** broom held on the character's right front, bristles on the floor (`grip ≈ (-0.24..0.26, 0.95, 0.42)`,
  vertical shaft): new `P_SWEEP_R` / `N_SWEEPB_R` palm-up grip (broom +Y = −palm normal, axis `≈ (-0.17,-0.99,-0.02)`)
  so bristles touch ground, `P_SWEEP_L` / `N_SWEEPB_L` left hand high on the handle across the chest (dir
  left/down/back), no shaft through the face; small twist/arm sway added in action. Solver scripts `s_sweep*.mjs`.
- **`work` (wipe tankards):** mug upright in left hand in front of chest (`z≈0.55–0.6`), right hand with rag
  pressed on its left side (`N_WORK_L/R` Mira, `N_WORKB_L/R` Bram) — solved with both elbows forward/out to keep
  sleeves out of the chest; oscillation offsets kept small and `armLz/elbowLz` added so rag stays on mug.
- **`pour`:** mug in left hand out front-left (`mugCentre ≈ (0.18,1.19,0.56)`), bottle in right hand tipped from
  the character's right so the mouth lands over the mug rim (`bottleMouth ≈ (0.166,1.323,0.534)`, base at
  `(-0.177,1.50,0.45)` — beside the chin, not covering the face). `P_POUR_L/R` Mira, `N_POURB_L/R` Bram.
- **`wipe_table`:** both hands flat palms-down at table height in front (`grip ≈ (±0.25,0.98,0.55)`,
  `P_WIPE_L/R` Mira, `P_WIPEB_L/R` Bram), deep forward bend `lean 32`; old elbows were tucked into chest.
- **`juggle`:** palms-up hands in front at waist/chest (`grip ≈ (±0.24,1.16,0.43)`), elbows low/out at sides
  (`N_JUGG_L/R` Mira, `N_JUGGB_L/R` Bram); old elbows folded through the chest.
- **`sneak`:** bent elbows low at sides, forearms rising forward, hands held out palms-down at chest height
  (`grip ≈ (±0.31,1.11,0.58)`, fingers forward/up) — solved `N_SNEAK_L/R` + `N_SNEAKB_L/R`; no clipping across
  gait phases.
- **`sneak_carry`:** hands wrap down the front sides of the sack hanging at the belly (`N_SC_L/R` Mira,
  `N_SCB_L/R` Bram, grip `≈ (±0.15,0.79,0.46)`, palms inward/back, fingers down-forward); previously both hands
  hovered at waist above the sack.
- **`clap`:** closed pose `N_CLAP_CL/CR` (same for Bram as `N_CLAPB_*`) re-solved with parallel fingers up and
  palms facing each other (Mirror the left closed solution to the right: `armRx=armLx, armRy=-armLy,
  armRz=-armLz, elbowR=elbowL, elbowRy=-elbowLy, elbowRz=-elbowLz, wristRx=wristLx, wristRy=-wristLy,
  wristRz=-wristLz`); opening pose unchanged. Old closed pose had fingers crossing through each other.
- **`mark` / `tense`:** clenched arms held just outside the hips (`N_CLENCH_L/R` Mira, `N_CLENCHB_L/R` Bram,
  grip `≈ (±0.30,0.98,0.12)`, fingers down, palms inward); old inline channels tucked hands inside hips/thighs.
- **`jump_spin/jump` arms etc.** already clip-free; exact actions above are the only ones changed.
- **`punch`:** `P_PUNCH_G/W/E` (+ `PUNCHB_*` Bram) re-solved: guard hands up in front of chin/cheek palms inward,
  wind-up right hand cocked at right ribs, extension = right arm straight forward, flat hand pointing along the
  punch (`dir ≈ (0.06,0.08,0.995)`, palm inward/down, wristRx 36–43) so it reads as a jab instead of palm-up push;
  left guard stays up near the chin (elbow kept forward/out, no chest clip during G↔W↔E).
- **`kick`:** `P_KICK_G/C/E` (+ `KICKB_*`) re-solved: guard hands up in front of chest/face, palms facing each
  other; at extension the right arm swings down/back to the right hip for balance (`grip ≈ (-0.35,1.08,-0.03)`)
  and left guard stays up; old tucked guard forearms/hand were inside chest.
- **`slash`:** right arm re-solved for W (sword raised up/back-right, grip `≈ (-0.31,1.43,0.20)`), C (follow-through
  low across left, grip `≈ (0.09,1.20,0.45)`, elbow in front of chest) and a new `REC` keyframe (sword lowered to
  right front, `grip ≈ (-0.30,1.15,0.24)`) at t 0.55→0.72 before REST at 0.95; `P_SLASH_REC/P_SLASHB_REC`.
  The old C→REST interpolation dragged the sword arm through the torso (worst around t≈0.75). Left arm keeps its
  old guard/flourish channels.
- **`stab`:** `P_STAB_W` (+ `STABB_W`) right arm now pulls the sword back at the right side pointing forward
  (`grip ≈ (-0.26,1.29,0.20)`); thrust T right arm (`P_STAB_T` / `STABB_T`) extended forward with flat hand
  fingers up, sword forward (`grip ≈ (-0.05,1.38,0.62)`) and left guard hand kept out front-left palm forward
  (`grip ≈ (0.20,1.36,0.40)`).
- **`block` / `parry`:** left guard arm re-solved (`P_BLOCK`/`P_BLOCKB`, `P_PARRY_G/D` + `PARRYB_G/D`) with elbow
  out to the left side/front (`elbow ≈ (0.32,1.22,0.27)`), open palm held on its own side of the blade; right
  sword arm unchanged. Previous left upper arm crossed the chest center and clipped 9–10 cm.
- **`throw`:** left arm re-solved (`P_THROW_W/F` + `THROWB_*`): wind-up left hand out front-left palm down, follow
  through swept out to the left side (`grip ≈ (0.42,1.15,0.22)`, elbow `≈ (0.53,1.21,0.02)`) as a counterbalance;
  right hand underhand toss unchanged.
- **`channel`:** both arms re-solved (`P_CHAN_L/R` + `CHANB_L/R`): hands raised in front of chest palms inward
  around an invisible orb (`grip ≈ (±0.15,1.32,0.43)`, fingers up/forward, elbows low/out at `±0.25,1.13,0.30`);
  old tucked arms/hands were up to 20 cm inside the chest.
- **`cast_spell`:** `P_CAST_L` / `CASTB_L` left hand held out front-left palm up (`grip ≈ (0.42,1.33,0.45)`),
  elbow out (`≈ (0.30,1.27,0.20)`); right hand raised high unchanged; Bram old left upper arm clipped 8.3 cm.
- **`walk` (`walkPose`)**: reduced inward tuck `armLz 9→2 / armRz −9→−2`, elbow inward fold `±6→±4` so the
  swinging hand clears the hip through the gait cycle (`walk`/`walk_carry` 0 flags).
- **`faint`:** crouch/get-up weight (`wc`) now spreads the arms outward (`armLz −6*wc`, `armRz +6*wc`), and the
  standing weight (`ws0`) uses rest-like `armLz −4 / armRz 4`, so hands hang clear of the thighs/skirt while
  collapsed/rising (previous tucked +12/−12 put hands 4 cm inside thighs).
- **`jump`/`jump_spin`/`flee`** arms already clip-free; `hit`/`stagger` recoil with both arms flung forward/up
  (0 flags).

Verification for this pass: all 82 actions × Mira+Bram `clipcheck` 0 flags; 3/4, front and side single renders of
work/pour/wipe/sweep/juggle/play_lute/sneak/sneak_carry/run/kick/punch/slash/stab/block/parry/throw/channel/
cast_spell/faint/mark/tense/wave/salute/stir + exact-time `shot_one` frames; `node --test` 46/46;
`v2-cast-audit` 82 actions bad:0; live server `cast.js` byte length matches disk. Hot prop/arm-helper scripts in
`Temp/opencode/`: `armlib.mjs`, `s_*.mjs`, `patch_consts.mjs`, `clip_phase.mjs`, `v2batch.mjs`, `genjobs.mjs`.

### Mobile / touch UI pass (v2 stage, Animation Lab, overlay UI)

The v2 UI was unusable on phones: the Lab was a fixed 372px-tall side slab that covered the whole portrait
viewport, the WebGL 16:9 buffer was CSS-stretched to the portrait window (tall distorted room), inputs used
12-13px fonts (iOS auto-zoom), buttons were below 36px touch targets, the log drawer was translucent over speech
bubbles, and pinned character cards were fixed 304px desktop popovers clipped off small screens.

**Files:** `public/index.html` (viewport-fit=cover, theme-color, short "Bag" label span),
`public/scene/tavern-stage.css` (Lab layout + canvas `object-fit: cover`),
`public/scene/tavern-stage.js` (responsive lab/game home cameras + pinch zoom),
`public/app.js` (cover-aware hotspot projection, speech solver, log/speech isolation, bag mobile auto-scroll,
compact HUD text, viewport helper), `public/style.css` (mobile/tablet/landscape overlay UI layer).

**WebGL presentation**
- Both `.eg-tav-gl` and `.eg-tav-fx` use `object-fit: cover; object-position: 50% 50%` (keeps the 16:9 buffer
  undistorted in any viewport; FX overlay shares the same crop as the lit scene).
- `app.js sceneViewRect()` maps projection NDC through the *drawn* cover rectangle (uses canvas rect + buffer
  aspect), and `stageHotspots()` uses it so character taps, tooltips, and speech bubbles align with the
  undistorted scene at every aspect. Old projection assumed the canvas was stretched to `innerWidth/innerHeight`.
- Lab portrait camera (`labHomeCam`): `matchMedia('(max-width: 820px) and (orientation: portrait)')` -> Tavern
  `target [0.05, 1.05, 1.35] dist 4.3`, studio `target [0.05, 1.02, 1.05] dist 4.0`; desktop keeps
  `LAB_HOME` (dist 5.9) and studio dist 5.2.
- Game portrait camera (`gameHomeCam`): frames Mira & Bram at the bar (`target [3.55, 1.25, -1.6] dist 6.4`,
  yaw -0.1) so the pair sit above the command deck; landscape phone (`orientation: landscape`, max-height
  560px, max-width 960px) uses `target [3.55, 1.02, -1.6] dist 6.5`; desktop keeps the world camera.
  A `matchMedia` change listener resets the appropriate camera on rotation/layout change.
- `bindPointerEvents()` now tracks a pointer Map: one finger orbits as before, two fingers pinch-zoom through
  `S.cam.dist` (clamped to `homeDist * 0.55..1.65`); wheel zoom uses the same limits. Verified with synthetic
  touch events: one-finger drag changed yaw (`0.030 -> -0.201`), pinch-out changed dist (`4.30 -> 2.37`).

**Animation Lab layout**
- Desktop (>900px) unchanged: fixed 372px right panel, title/status top bar.
- `<=900px` (landscape phones / narrow windows): right panel 320px, top bar right 326px, stage mount
  `right: 320px` so the 3D canvas centers in the visible left stage; kicker/status hidden; touch targets
  (actions/FX/segments/mini buttons) 34-38px; segmented controls wrap-friendly.
- Portrait phones/tablets (`<=820px portrait`): `#tavern-lab` is a flex column: compact 48px top bar
  (`Mira & Bram`, Reset camera, Back), stage mount `order:1` with
  `height: clamp(210px, 39dvh, 380px)` and `position: relative`, then the scrollable panel `order:2`
  (`position: relative; flex:1 1 auto; min-height:0; overscroll-behavior: contain`). The stage stays pinned
  above while controls scroll; panel scrolls independently (460px visible at 390x844, 1903px content).
  Action buttons 38px min-height, 13px; FX/segments/mini 36-38px. Start-screen Lab button hides the
  `· no LLM needed · F2 in game` suffix on <=820px (`eg-lab-f2`).
- Loading poster/caption and `.eg-tav-notice` fit inside the shorter stage band.

**Whole-app mobile layout (`style.css` mobile/tablet/landscape layers)**
- `<=820px` portrait/general phones: start screen compact (title clamp, 44px inputs at 16px font to prevent
  iOS zoom, 22px checkbox, 46-48px buttons, safe-area bottom); `@media (max-width:820px) and
  (max-height:800px) and (orientation:portrait)` hides the second blurb paragraph and shrinks gaps/heights so
  the Lab entry stays above the fold on 360x740 (form scrollHeight = viewport 740).
- Game HUD (`<=820px`): single-row 64px top bar (brand + compact `Turn 1/50 · Ch. 1` line + icon "Bag" label
  via `.lbl-short`), scene label below top bar (`top: calc(68px + safe-area)`), full-width bottom command deck
  with dark gradient, full-width narration card (max 18dvh), horizontally scrollable quick-action chips
  (`overflow-x:auto`, 36px), 44px 16px-font input, 42px Act button; speech bubbles narrower (max 210px).
- Touch targets: `.icon-close` 40px, `.pixel-x` 40px (36px at <=380), `.tip-x` 36px, bag action buttons 44px,
  `touch-action: manipulation` on all buttons/chips.
- Pinned character card on `<=820px`: becomes a bottom sheet (`left/right 10px + safe area`, `bottom:
  safe-area`, `top:auto`, width auto, max-height 68dvh + overflow-y auto, arrow + Esc hint hidden).
  Landscape phones also get bottom sheet (width min(360px, 100vw-20px), max-height 86dvh).
- Notification layer moves below top bar and spans width minus 20px; toasts center above command deck.
- Log drawer: full-width on phones, opaque (0.975) background, 40px close; `setLogOpen()` sets
  `#speech-layer.style.visibility = hidden` while open so speech bubbles cannot show through the drawer
  (fixes ghost bubbles visible over the log screenshot).
- Speech solver (`updateSpeechLayer`): overlap weight increased 5 -> 30, more vertical/horizontal candidate
  slots (±5/±3 rows, above/below anchor); verified no bubble-bubble overlap at 390x844, 360x740, 844x390
  and desktop.
- Journal/Bag overlays: phones use stretched full-height sheets with one-row headers (kicker hidden for bag,
  compact `.tome-sub` = `1/24 · 1 ITEM · 0 EVIDENCE`, wrapped text ellipsized); bag grid 4 cols on phones,
  item click auto-scrolls `.pk-card` detail into view on <=820px; `<=380px` hides bag summary, shrinks title/
  crest/close so header never overlaps. Tablet portrait (640-820px) restores two-page journal and two-column
  bag master-detail (6-col grid, 4-col worn) so cells are not giant. Landscape phone (`orientation:landscape`,
  max-height 560px) uses compact HUD + linear quick actions, two-page journal, two-column bag 6-col grid,
  compact modal/chapter/ending sheets. Dossier modal, chapter sheet, ending screen all fit and scroll
  (ending 390px wide, scrollHeight 1063 over 844 viewport, no horizontal overflow).

**Verification (this pass)**
- `mobile_interact.mjs` (390x844, real touch via CDP): 23/23 passed - start fits, inputs 16px, lab
  stage/panel bounds + scrollable, touch orbit, pinch zoom, actor/action selection (`bram` -> `sneak` UI/scene
  state), isolated black toggle, close lab, game topbar 64px single-row, scene label clears, input 16px,
  character tap pins bottom-sheet card inside viewport, full dossier modal fits, two speech bubbles don't
  overlap/stay on screen, log hides speech layer, closing log restores it, bag item tap reveals detail card
  (scrollTop 245), chapter sheet fits; console errors: none.
- Visual single screenshots checked: 320x568, 360x740, 390x844, 768x1024, 844x390 landscape, 1280x800 desktop
  for start, Lab Tavern/Isolated black/scrolled panel, game scene/speech/log/journal/bag/tip/modal/chapter/
  ending/notification. Screenshot scripts in `Temp/opencode/`: `mobile_shots.mjs`, `mobile_states.mjs`,
  `mobile_interact.mjs`, `mobile_extra.mjs`, `probe_ui.mjs`.

### Mobile performance pass (startup + steady 60 fps)

Phone reports after the mobile layout pass: the Lab took far too long to first frame and the iPhone 14 did not hold 60 fps.
Root causes were all in the stage/UI path (no ink runtime files needed changing):

1. **Forced 720p/full-atmosphere preset on every device.** `tavern-stage.js` called `EGGraphics.applyPreset('quality')` at
   module load for all clients. Fix: `graphics.js` adds `mobile` as a device flag (`EGGraphics.isMobile`: mobile UA or
   coarse pointer + small screen), a `384x216` fallback resolution tier (both the 384 tier and the 480x270 mobile
   default were removed again in pass 3 below), and a `mobile` preset (`480x270`, `low`
   detail, atmosphere `off`); `tavern-stage.js` applies `mobile` +
   `{lightShape:false, minRadius:0.25, minAlpha:1/255, supportRadius:2.5}` on phones and keeps `quality` on desktop.
   480x270 gives the per-pixel pattern resolve 2.25x fewer pixels than 640 and 7x fewer than 1280; `lightShape:false`
   drops the 7x7 resolve smoothing loop to 3x3; `minRadius/minAlpha` cull subpixel/negligible splats;
   `supportRadius:2.5` tightens quads. Desktop stays 1280x720/high look.
2. **Splat count.** `tavern.js` scales env spacing on phones (`TAVERN_SPACING` 4.5 phone / 3.2 tablet; desktop 2.05),
   cast characters keep their authored spacing. Count drops **136,266 -> 31,551 splats (-77%)**; visual at 390x844
   and 480x270 checked against baseline (characters unchanged; bricks/planks still resolve through the pattern pass).
3. **Startup shader compile.** `tavern-stage.js` installs a narrow `WebGL2RenderingContext.prototype.shaderSource`
   trim hook before the renderer creates programs:
   - The cleanup resolve (`CLEAN_FS`, fragment with `u_look, u_dep` / `u_keep, u_lineClean`) is never enabled by the
     tavern/studio looks; compiling a trivial fragment stub avoids its cold ~1.3-1.8 s link.
   - In the patterned resolve POST_FS, the renderer always draws KEY_FS first and sets `u_keyOn = +patterned` when
     `patterned` is true, so the `u_keyOn <= 0.5` `keyCalc()` fallback is dead code. Removing `keyCalc` and making
     `keyAt()` always fetch `u_keyTex` cut that link **~6.4 s -> ~2.2 s** on ANGLE D3D11 (and proportionally elsewhere);
     output verified visually identical. The hook matches exact shader signatures (fragment with `out vec4 o;` +
     `Cell cellAtL(`) so it does not touch KEY_FS/other programs and fails safe if sources change.
   - The eager featureless full splat fragment that `createSplatPipeline` compiles is never selected by the v2 stage
     (both tavern and isolated studio render through the `ownerInAux` variant): its fragment half is stubbed to a tiny
     output shader, cutting that program's link from ~1.25 s to ~0.5 s (its vertex half still compiles, and it is
     the same 25.8k vertex source used by the live variant).
   - On mobile the patterned resolve is also specialized: the per-pixel 3x3/7x7 light-smoothing loop is dropped
     (`float t = A.y`) and patterned pixels (which already return an exact `u_pal[ci]` colour) return early before
     the second dither + 64-entry nearest-palette loop. Bricks/planks/seams/palette bands stay, and the 2D overlay
     carries grade/dim. This cuts POST_FS compile ~2.2 s -> ~1.58 s and removes ~9-25 texel fetches per pixel.
   - Renderer toolkit's `PixelLook` is wrapped (`Object.create(PixelLook)` + `paletteLookup:null`) to skip the optional
     lookup shader path.
   - Mobile-lab startup compile waits total **~3.6 s** (vs ~11 s before trims) on headless ANGLE D3D11; desktop
     quality wait ~7.4 s and first load ~14 s (full atmosphere adds extra programs).
4. **Deferred scripts + preload + HTTP gzip/ETag.** `index.html` no longer has blocking `<script>` tags for
   `ink-studio.browser.js` (15 MB) and `ink_cast.js` (1.7 MB); it `<link rel=preload as=script>`s them, and
   `tavern-stage.js` imports `/ink/webgl.mjs` dynamically too (removing the ~40-module graph from critical path) and
   dynamic-loads the two classic scripts in order when the Lab/tavern needs them, warmed 200 ms after first paint.
   `ensureWorld()` awaits `ensureSceneScripts()` after the loading poster paints with progressive captions
   (`Carving oak and stone…` -> `Lighting the hearth…` -> `Warming the hearth…`). `server.js` now gzips static
   JS/CSS/HTML/JSON/SVG (bundle 15.2 MB -> 4.16 MB, `ink_cast` 1.72 MB -> 1.02 MB), serves `Content-Encoding: gzip`
   (headers warmed on server start), adds `ETag` + `304` and marks `/ink/**`, `ink_cast.js`, the poster and
   `/assets/**` as `public, max-age=604800, immutable`; API JSON >1 KB is gzipped too. Start-screen ready 1.4 s -> ~0.6 s
   in headless, and phone reloads skip the 17 MB re-download entirely.
5. **Per-frame GPU/compositor cuts (`style.css`, `tavern-stage.js`):**
   - `applyCanvasFilter()` skips CSS `filter` on the WebGL canvas on mobile (the 2D overlay already draws dim/grade
     veils); CSS `filter` on a full-screen WebGL canvas is a per-frame compositing pass.
   - All `backdrop-filter`/`-webkit-backdrop-filter` blur on HUD buttons, chips, form, speech bubbles, sheets, tooltip,
     log, panel etc. is removed under `@media (max-width:820px), (pointer:coarse)`, replaced with ~0.86-0.985 opaque
     surfaces (blur over a live WebGL canvas is the main iOS Safari 60fps killer).
   - 2D FX overlay canvas is 480x270 on phones (still drawn in the 1280x720 logical space via ctx transform). Light
     pools, embers/sparks, smoke/fog/dust particles, smoke/fog veils, alert ring and vignette use cached 64/128px radial
     sprites (`glowSprite`, `drawRadial`, `vignetteSprite`) instead of creating radial gradients every frame; weather
     strokes/arcs are scaled for the smaller canvas.
   - `updateHud()` throttled to 400 ms and only touches the DOM when text changes; the 3D `revealCanvas()` unfold
     animation is skipped on phones; loading poster opacity hand-off remains.
6. **Runtime FPS guard.** `tick()` now measures fps from the true rAF delta (previous code accumulated the clamped
   animation `dt`), ignores frames >250 ms (tab hidden/compile), and calls `adaptQuality(fps)`: ignores the first
   1.5 s after `readyAt` (poster hand-off/GC), then after **four consecutive** 0.5 s windows below 55 fps drops
   resolution 480 -> 384 (`384x216` art), and if still slow sets `lightShape:false, edges:false, drift:false,
   supportRadius:2.5`. Desktop is untouched. (`S.adaptStage` prevents repeated GFX writes.) Transient hitches/screenshot
   stalls cannot trigger a drop. **Superseded by pass 3: resolution never changes on phones any more; the guard only
   disables `edges`/`drift` once after a sustained drop.**

**Measured (Windows headless Chrome, ANGLE D3D11 GTX 970, iOS UA + 390x844 DPR3 emulation):**
- Mobile auto: pageReadyMs ~0.57-1.0 s; Lab ready ~6.0-6.5 s even when clicking immediately (scripts not yet warmed);
  before pass baseline was 13.2 s mobile-auto / 17.2 s quality with pageReady 1.4 s.
- Steady state after 1.8 s settle: **240/240 frames over 4 s, avg 16.67 ms, p50 16.7, p95 16.8, max 17.0 ms,
  0 long frames, 60 fps**, resolution stayed 480 (adaptive did not trigger); state `performance`/mobile config,
  **31,551 splats**, 480x270, lightShape false, minRadius 0.25, supportRadius 2.5.
- Real desktop UA: preset `quality`, 136,266 splats, 1280x720; trimmed screen shows patterns intact.
- `mobile_interact.mjs` 23/23; `node --test test/*.test.js` 46/46; console errors none; LAN server files match disk.
- Temp perf tools: `probe_perf.mjs`, `probe_gl.mjs`, `probe_shv.mjs`, `probe_build.mjs`, `cfg_shot.mjs`,
  `probe_camera.mjs` (under `Temp/opencode`).

### Mobile performance pass 3 (640x360 restored; cast + scene + shader-load optimisation)

Phone feedback after pass 2: loading was fast but the iPhone 14 still did not hold 60 fps even at 480x270, and
cutting resolution further was rejected. Diagnosis with in-page tick timers (mobile emulation, headless ANGLE D3D11):
at 480x270 the **characters** were the part that had not been shrunk — full imported meshes are CPU-skinned every
frame (`inkPose` ~4.1 ms/frame desktop) and re-uploaded as non-indexed draw buffers (~5 MB/frame) plus two prop layers
(±347 KB/frame) even with no prop held; the depth **sort** of the splat list (~0.7 ms/frame desktop) and GL submit
were the other per-frame costs. At 6x CPU throttling the tick took 14.9 ms/frame (58 fps); the target is a full
640x360 authored-art frame instead of a 480x270 compromise.

1. **Resolution restored (graphics.js, tavern-stage.js).** `PRESETS.mobile` is now `resolution: 640` (the authored
   640x360 art grid that the 1280 preset also renders; 1280 only upscales it). The `384x216` tier is removed from
   `RESOLUTIONS`, `GFX_FALLBACK` uses 640, and `adaptQuality()` no longer calls `setResolution()` at all — after four
   consecutive sub-55 windows past the 1.5 s settle it only does one `GFX.set({edges:false, drift:false})` (optional
   camera sway / edge sprites). Scene splat spacing stays at the pass-2 phone values (31,551 splats): coarser 5.5/6.5
   trials (`probe_spacing.mjs`) visibly blobbified the hearth fire and embers, so 4.5 x low-detail is the ceiling.
2. **Phone character LOD (`tools/gen-lod.cjs` -> `public/scene/ink_cast_lod.js`, deformation-safe flex-aware).**
   First attempt used a global chart-aware grid cluster (cell 0.032, 6,649/6,226 verts) and shipped in `49cd1d6`; it
   **broke Mira's left arm/sleeves and wrists on phones** (see the regression table above), so the generator was
   replaced the same day. Current LOD: every vertex in a skin-blend zone (two-bone weight 0.02..0.98, welded across UV
   seams) plus its 1-ring neighbours is kept **exactly** from the source mesh (position, UV, weights, triangles); only
   rigid single-bone interiors are clustered on a 3D grid per bone + UV chart (cell 0.03). Skin weights are stored in
   the LOD (`part`, `part2`, `skinW`) and `makeInkActor` uses them verbatim instead of re-deriving weights from the
   coarser positions. Shipped: Mira 29,071 → 15,230 verts / 40,909 → 20,479 tris (10,527 kept blend-zone verts,
   4,703 rigid clusters); Bram 26,543 → 12,618 verts / 37,614 → 17,372 tris (8,001 kept, 4,617 clusters). ~2× fewer
   verts/tris than the full mesh (so ~half the skinning, upload bytes and vertex work); file 1.17 MB raw / 579 KB gzip
   (full `ink_cast.js` is 1.72 MB / 1.02 MB gzip). `ensureSceneScripts()` loads it only when `EGGraphics.isMobile`
   (desktop keeps full `ink_cast.js`); `index.html` no longer preloads the desktop cast; `server.js` warms and marks
   `ink_cast_lod.js` immutable next to `ink_cast.js`. Do not go back to global clustering — even 0.014-cell clustering
   and Laplacian-smoothed weights still produced torn sleeves/hands; the blend zones need their source tessellation.
3. **Skinned cast (`cast.js inkPose`).**
   - `buildSkinPlan()` buckets rigid vertices by their single bone and two-bone vertices by ordered `(p1,p2)` pair;
     `inkPose` hoists the per-bone 3x3 matrix + bias, pivot, joint translation (`jx/jy/jz`) and the two bone
     quaternions (including the shortest-arc sign flip) out of the inner loops. The blend math is unchanged: verified
     against the previous per-vertex algorithm in-page (max vertex delta 1.2e-7, float32 rounding) for idle/walk/
     throw/sweep poses.
   - Held props are stateful: `makePropSystem` parks every prop at y=-80 in the initial layer buffer (and bumps
     geometryRevision), then `m.on` is written/parked only when a prop turns on or off — props that were never held
     stay parked, and while nobody holds anything no prop vertex is touched, `ps.anyOn` stays false and the prop
     layer's geometryRevision is not bumped. (Skipping the initial parking caused never-used props to float around
     the torso in the first prop action — second row of the regression table.)
   - `syncInkMeshes()` in `attachCast` (called from `W.direct()` and after each `puppet.pose`) builds `world.meshes`
     from the cast state: visible actor meshes + prop meshes only while `ps.anyOn`. Parked actors and idle props are
     omitted entirely (no upload, no draw, no GL uniforms). If no actor is visible the parked actor meshes stay listed
     so the renderer keeps its mesh-enabled pipeline variant (an empty mesh list flips it into the opaque splat
     variant and triggers a multi-second shader recompile on first use); hidden actors are already parked at y=-80.
   - Result (with the 0.032 clustering LOD; the shipped flex LOD is ~2x more vertices so roughly +0.2 ms skinning vs
     those numbers): no props held = 3 `bufferSubData`/frame (depth order + 2 actor layers) and 2 mesh draws instead
     of 5 uploads and 4 mesh draws; held props add their layer back only while on. `inkPose` + puppet at 1x:
     1.25 -> 0.75 ms/frame with the 0.025 LOD (0.68 -> ~0.5 ms in `inkPose` itself), render submit 1.54 -> 1.38 ms.
4. **Startup shader links (`tavern-stage.js` shader hook).** `createSplatPipeline` eagerly links a featureless "full"
   splat program the v2 worlds never bind; besides stubbing its fragment half, the hook now also swaps its 25.8 KB
   splat vertex shader for a degenerate stub at `linkProgram` time (tracked via `shaderSource`/`attachShader`), so
   that unused program links in ~4 ms instead of ~490 ms and the live owner/pattern variant still compiles the real VS.
   On mobile the patterned resolve also drops the dead `u_sprOn` (edge sprites) and `u_paintOn` branches (v2 never
   paints patterns): live POST_FS 21,553 -> 20,909 chars. Lab-open shader wait on headless ANGLE D3D11 (probe_shlink):
   3.7 s -> 2.2 s (Lab ready ~6.2-7.4 s -> ~5.2-5.7 s; JS world build ~1.1 s unchanged). HUD DOM text is throttled to
   1000 ms on phones (it is hidden in the portrait lab anyway).
5. **Measured (headless Chrome ANGLE D3D11 GTX 970, iOS UA 390x844 DPR3, unless noted):**
   - Phone mobile preset: `pageReady` ~0.4-1.2 s; Lab ready ~5.2-5.7 s; steady state 240/240 frames over 4 s, avg
     16.67 ms, 60 fps, 0 long frames, **640x360**, 31,551 splats, `preset: mobile`, lightShape false, supportRadius
     2.5; `debug().state.resolution` stays 640 after the adaptive window.
   - Tick breakdown per frame (probe_throttle, desktop headless): 1x anim 1.25->0.75 ms, render 1.54->1.38 ms, overlay
     0.14 ms, total 2.96->2.30 ms; 4x throttle total 10.62->8.0 ms; **6x throttle total 14.94->8.37 ms (58 -> ~60 fps
     proxy)**. Props active (sweep + juggle): 4 mesh layers listed, idle returns to 2; no pipeline stall on toggle.
   - Desktop UA: preset `quality`, 136,266 splats, 1280x720, full cast (29,071/26,543 verts), 240/240 frames 60 fps;
     screenshot identical to pass 2 (patterned resolve hook is mobile-only; the stub program is unused on both).
   - After the LOD/prop fix (flex-aware LOD 15,230/12,618 verts): Lab ready **~5.0 s**; steady state 240/240 frames
     over 4 s, 16.67 ms avg / 60 fps; 31,551 splats at 640x360; no console errors; LOD served gzip 579 KB (ETag/304,
     immutable). Throttle proxy (probe_throttle2, 6x CPU): 53 fps flex LOD vs 51.4 fps full cast; 4x: 60 fps both.
     Live edge-stretch audit (probe_stretch, 24 actions x 6 frames): flex LOD `over3` 1451/1100 vs full 1501/1140
     (Mira/Bram), `over5` 1003/653 vs 1024/654; the only >100x edges are the pre-existing skirt-hem slit in `run`
     (rest 4 mm between legL/legR hem vertices) present identically in the full mesh.
   - Unchanged truths: on sorted (non-opaque) splat rendering `minRadius`/`minAlpha`/`supportRadius` only affect the
     sort-free opaque path, so further splat-fill gains would need opaque mode (blocked by mesh layers in the runtime)
     or fewer/coarser splats (rejected visually). Scene-side work in this pass is therefore shader link/compile time,
     HUD/DOM churn and keeping the resolution policy stable; the per-frame win is on the character pipeline.
   - Verification: `node --test test/*.test.js` 46/46; `mobile_interact.mjs` 23/23 (touch orbit/pinch/actions,
     isolated studio, game hotspot/tooltip/speech/journal/bag, no console errors); `mobile_shots.mjs` (390x844) and
     `mobile_states.mjs` (game turn 1 + overlays) console errors none; `probe_verify.mjs` skinning equivalence.
   - Temp probes added: `probe_time.mjs`, `probe_throttle.mjs`, `probe_props.mjs`, `probe_verify.mjs`, `probe_perf.mjs`,
     `probe_spacing.mjs`, `probe_lod.mjs`, `probe_shlink.mjs`, `probe_loadprof.mjs`, `probe_glcalls.mjs`, `probe_gls.mjs`,
     `probe_fill.mjs`, `probe_deskshot.mjs`, and for the LOD/prop fix: `diag_arm.mjs` (close-up action shots for
     `mobile|full|desktop|file:<lod>`), `probe_stretch.mjs` (live edge-stretch audit vs full mesh), `probe_throttle2.mjs`
     (rAF cadence under CPU throttling), prototypes `gen_lod_ws.cjs` / `gen_lod_flex.cjs` (superseded by
     `tools/gen-lod.cjs`) (under `Temp/opencode`). All temp harness scripts launch Chrome with `--mute-audio` so the
     game's UI sound effects never play on the dev machine during test runs (the in-game SFX themselves stay enabled).

### Desktop render-quality pass (native HD art, cast palette, heraldry + chandelier fixes)

Feedback on the main desktop: 640×360 felt too low, the cast looked "soapy"/strange next to the tavern, and wall
flags glitched. Kept the 80s dark-fantasy pixel aesthetic and 60 fps target; phone 640×360 untouched.

1. **Native desktop art resolutions (`graphics.js`).** `RESOLUTIONS` entries 960 and 1280 previously rendered the
   authored 640×360 (or 480×270) art buffer and nearest-upscaled it in the renderer (UPSCALE_FS) - the desktop
   `quality` preset (1280) was just a 2× blow-up of 640. They now set `artWidth/artHeight` equal to the delivery size
   (`960×540`, `1280×720` native). The renderer's `width/height` = art buffer, `outputWidth/Height` = canvas, so 1280
   renders all splats, patterned resolves and character meshes at 1280×720 with no upscale pass. 480/640 entries are
   unchanged (phone still renders 640×360 natively). Measured steady state 1440×900 desktop UA, headless ANGLE D3D11
   GTX 970, 8 s: **480/480 frames, 60.0 fps, p99 16.8 ms, 0 long frames** at 1280×720 native (142,635 splats, full
   cast). (Do not run another headless GPU browser in parallel while measuring - two ANGLE instances on one GPU
   produce 33-116 ms hitches.)
2. **Characters no longer soapy (`tools/restyle-cast-palette.cjs`, `ink_cast.js`, `ink_cast_lod.js`, `tavern-stage.js`).**
   Two causes: (a) the imported cast atlas kept Tripo's muted 30-swatch palette (dusty pinks/grey-browns) that did not
   belong to the tavern's dark-fantasy palette; (b) the character material's semantic mipmaps (palette-resampled mip
   levels blended by screen-footprint span) smeared the textured faces at native size. Fix: the restyle tool swaps the
   palette array of `public/scene/ink_cast.js` (pure palette swap - texture indices, UVs, geometry and rigging
   untouched) keeping the cast's 5 skin swatches (0-4) and mapping hair/cloth/leather/steel/gold/glow swatches 5-29
   onto matching tavern ENV colours (ember/flame oranges, crimson/wine, deep/bottle greens, navy/slate/moon blues,
   warm oaks/umber, brass/gold, bone, cold white). Every target colour is already in the 64-colour world palette
   (ENV 0..33 + CAST_PAL 34..63), so the stage's final palette-nearest pass keeps cast pixels exact (no approximation
   or dither speckle). `tools/gen-lod.cjs` was re-run so the phone LOD carries the same palette/atlas. Desktop frame
   options now pass `semanticMipmaps:false` (phones keep semantic mip levels to avoid minification shimmer): the mesh surface shader
   samples semantic LOD 0 (texel-exact palette pigment) instead of blended mip pigments. Result: Mira reads as red
   hair / green scarf / olive-brown leather, Bram as cold-white beard / crimson sleeves / dark apron, all in the
   tavern's own swatches and crisp at 1280 native. Order of tools: restyle-cast-palette -> gen-lod.
3. **Wall heraldry / flags glitch fixed (`tavern.js` painted faces).** The crest, flanking banners, tapestry, doors
   and gallery banner are `SpriteSurface` painted faces. They sat only 0.06-0.09 world units in front of the wall,
   while wall splat dabs (coarse environment spacing ~2.56) could be nearer than the sprite plane at some pixels;
   those wall splats passed the depth test, blended over the sprite and wrote the splat owner map, so the patterned
   resolve re-cut brick/plank pattern cells into the flags ("bites" of wall). Proof: `EGGraphics.set({patterns:false})`
   rendered the sprites perfectly even before the fix. Fix: move painted faces ~0.075-0.08 further out along their
   normal: crest `CHZ+0.16`, banners `CHZ+0.155`, tapestry / front door / gallery door `ZB+0.17`, gallery banner
   `GZ+0.13`, and the tapestry rod + brass finials from `ZB+0.12` to `ZB+0.22` so they stay proud of the cloth.
   Verified intact crest, banners, tapestry, window and door frames at 1280 native with patterns on.
4. **Chandelier smear fixed (`tavern.js`).** The chandelier hangs near the camera (depth ~6.4 vs ~11.6 for the back
   wall, so ~1.8× larger in screen) and its coarse dabs rendered as a huge brown/grey blob over the top of the green
   tapestry. Changes: desktop only sculpts it with local spacing `DS*0.72` instead of `DS*2.5625` (phone keeps its
   cheap spacing), darker iron swatches (`ironD [0,1,8,9,2]`, `ironL [1,2,3,9,10,4]`), slightly thinner tubes
   (0.03/0.02), smaller radius `CR 0.44` and hung higher/right (`CX 2.55, CY 4.14, CZ 0.75`) so it frames the top
   corner instead of covering the tapestry; baked chandelier light `L([2.55,4.1,0.75], ...)` and the 2D overlay
   chandelier glow projection (`renderFxOverlay`: `4.14 - 3.02*chandDrop²`, x `2.55 + 0.34*chandDrop`) moved to match.
   Desktop medium splat count 136,266 -> 142,635 (still under the 150k budget); phone count unchanged (31,551).
5. **Verification:** desktop Lab 1440×900 native 1280 screenshot + crops (crest/banners/tapestry/chandelier/cast),
   phone 390×844 pass (`mobile_shots.mjs`, palette + flags intact), `probe_deskperf.mjs` solo 8 s = 60 fps 0 longs,
   `node --test test/*.test.js` 46/46, `mobile_interact.mjs` 23/23 (390×844, no console errors). Tools added:
   `tools/restyle-cast-palette.cjs`, temp `probe_deskperf.mjs`, `probe_glstate.mjs`, `probe_chand.mjs`,
   `cast_restyle.cjs`/`cast_variant.cjs`/`cast_envpal.cjs` (palette prototypes), `diag_arm.mjs` (desktop/mobile shots).

### Director VisualState / cue bridge (no rebake)
`applyVisual(visual, cues)` maps declarative kernel state onto runtime-only effects:
- `visual.lighting.{ambient,sources.{hearth,lamps,moon},flicker}` -> eased FX targets, CSS brightness/sat
  filter on the GL canvas, additive light pools drawn on a 2D overlay canvas (projected through the live
  camera), and `W.stageFx.hearth` scaling the animated `scene.flame` bone.
- `visual.atmosphere.{smoke,fog,dust,vignette}` + `weather.{type,intensity}` + `colorGrade` -> 2D canvas
  particles/veils/vignette/grade; rain/snow is clipped to the projected gothic window (interior!), storms add
  lightning flashes; smoke puffs, dust motes, embers and fog sheets are procedural.
- `visual.camera.{focus,shake}` + cues `FOCUS`, `SHAKE`, `STRIKE` -> camera tween presets (wide, actor
  hotspot, hearth, bar, chandelier, window) and decaying camera shake + flash.
- `visual.props` + `PROP` / `LIGHT` / `FIRE` / `SMOKE` / `WEATHER` / `ATMOSPHERE` / `COLOR` / `SCENE_FRAME`
  / `SECURITY` / `NPC_ARRIVE` / `CROWD` / `RUMOR_RIPPLE` -> prop states, light levels, notifications,
  red alert pulse, scene frame (Trial/Feast/Duel/Interrogation) and notices. `chandelier` drop/break triggers
  `W.dropChandelier()`: the wheel (tag `chand`, pivot at wheel centre) falls with gravity/bounce/tilt, the
  chain stays hanging (tag `chandchain`, pivot at ceiling), on impact (`stageFx.chand.impact`) the stage
  spawns dust/sparks, flashes, shakes and kills the chandelier light. No splats or shaders are rebuilt.
- API contract for the UI: `syncGame(view)`, `applyVisual(v, cues)`, `applyCue(cue)`, `isTavernActive()`,
  `openLab()/closeLab()`, `world()` (for hotspots), `renderCam()` (camera pose for speech/tooltip
  projection), `debug()`, lab helpers (`labAction`, `labBoth`, `labMode`, `labFx`, `labWeather`, `labGrade`,
  `labFocus`, `labResetCamera`, `dropChandelier`, `resetChandelier`).
- Perf: tavern v2 = 135,774 splats (Mira+Bram), 60 FPS / 0 gaps over 180 rAF frames at 1280x720 from
  640x360 art after enabling the optimized `src/webgl` modules (radix sort, MRT owner map, incremental
  uploads, specialised resolve). First Lab open still bakes + compiles shaders (~15-20 s on a fresh profile);
  the unfolding poster overlay stays compositor-only while main thread is blocked, then the live canvas
  reveals. Subsequent opens are instant.

## 5. Handoff (state after `fa36fea`) — next feature: living character simulation (pre-LLM autonomous agents)

**Do not start coding this feature before agreeing the design with the user.** The user explicitly wants a design
conversation first ("надо со мной пообщаться перед тем, как кодить"). Everything below is investigation notes and
options for that discussion.

### Current repo / runtime state
- HEAD: `fa36fea` (desktop render quality) on `main`; working tree clean for our files
  (`public/scene/*`, `public/index.html`, `server.js`, `tools/*`, this skill doc). Other agent's uncommitted work
  (`examples/elderglen/*`, `examples/elderglen-v2/{agents,engine,sessions,test,package.json,README.md}`,
  `docs/AGENT_ARCHITECTURE.md`, `notes/PLAYTEST*.md`) is untracked/foreign — read only, never edit or commit it.
- Server: `node server.js` (PID 14268 at handoff), `0.0.0.0:8790`, LAN `http://192.168.50.185:8790/`. Windows
  Firewall: node.exe inbound Block rules for the Private profile were disabled; "Elderglen v2 dev server (TCP 8790)"
  allow rule is enabled. Restart with `HOST=0.0.0.0` if needed.
- Verification at handoff: `node --test test/*.test.js` 46/46 (run in `examples/elderglen-v2`), `mobile_interact.mjs`
  23/23 (390×844, no console errors). Desktop 1280×720 native art: 480/480 frames 60 fps / 0 long frames in a solo
  8 s `probe_deskperf.mjs` run (never run two headless GPU browsers concurrently when measuring pacing).
- Sound effects: in-game SFX are enabled as designed (`public/sfx.js`, `app.js`). Dev/test browser harnesses in
  `C:\Users\А\AppData\Local\Temp\opencode\*.mjs` all launch Chrome with `--mute-audio` — keep doing that (the user
  does not want test runs playing sounds on the dev machine). Never run `sfx.js`/audio tests unmuted.
- Temp harnesses (in `C:\Users\А\AppData\Local\Temp\opencode\`): `mobile_shots.mjs`, `mobile_states.mjs`,
  `mobile_interact.mjs`, `probe_perf.mjs`, `probe_deskperf.mjs`, `probe_deskshot.mjs`, `diag_arm.mjs`,
  `probe_stretch.mjs`, `probe_verify.mjs`, `probe_props.mjs`, `probe_glstate.mjs`, `probe_shlink.mjs`,
  `probe_chand.mjs`; generator tools in `examples/elderglen-v2/tools/` (`gen-lod.cjs`, `restyle-cast-palette.cjs`).
  Handoff notes are also mirrored in the conversation summary produced by the harness context compaction.

### Current character control (what the living sim will replace/extend)
- **`public/scene/tavern.js` → `choreo(state, id, info, t)`** inside `if (withCast)`:
  - `W.actorOverride[id]` (set by the Animation Lab / Director) wins: returns fixed `{x,z,yaw,mode,walking,speed}`.
  - Mira follows `MIRA_PATH` via `patrol(MIRA_PATH, t, 0.4, 0.6)`; Bram follows `BRAM_PATH` via
    `patrol(BRAM_PATH, t, 1.6, 0.5)`. Path nodes are `[x, z, holdSeconds, faceYawDeg, actionWhileHolding]`.
  - Any other cast id stands at `VISITORS[slot]` with `mode:'idle'`.
  - `W.setActorOverride(id, state)` / `W.clearActorOverrides()` exist. `attachCast` passes
    `{ playerSpot:[0.4,3.0], choreo, objects, rigs, inkActors, extraParts, extraPose, actions? }`.
- **`public/scene/cast.js` → `attachCast` / `puppet.pose`** (lines ~2030-2260):
  - Each frame `W.anim.update(dt, S.t)` → `puppet.pose(t, dt, p)` → `choreo(...)` gives target `{x,z,y,yaw,mode,walking,speed}`;
    position/heading are smoothed (`maxStep = 3.2*step`, snap when within step; yaw turn cap `360*step`, smoothing
    `1-exp(-step*10)`). If the sim returns a continuously stepped position each frame the snap path keeps it exact.
  - `mode` selects an action from `actionDefs` (built-ins `DEFAULT_ACTIONS` + `sceneCfg.actions` overrides);
    `st.action`, `st.lt`, `st.blend` (snapshot crossfade over `def.blend`), `st.props` (action def `props` or per-frame
    return `props`), `st.yaw`, `cur.spin`, `cur.squash` etc. `walking` forces mode `walk`; gait actions add
    `walkPhase`. `info = {id, mood, ...}` comes from `W.direct([{id, mood}])` (and `view.characters[].mode`).
  - **Moods override choreo**: in `pose`, `mood === 'enraged'|'hunting'|'fighting'|'retaliator'` walks the actor to
    `playerSpot` with `mode:'angry'` + mark; `'provoked'` → `'tense'` + mark. `'calm'` uses choreo normally.
  - `finishPose` → `inkPose(ink, {...})` drives 13-bone meshes; splat tags drive splat-sculpted NPCs/extra parts.
  - `W.moving`/free mark splat, `W.getHotspots()` returns `[{id,kind:'char',x,y,z}]` + `objects` hotspots (used by
    speech bubbles/tooltips projection in `app.js` via `EGTavernStage.world()`).
  - 82 actions in `G.DEFAULT_ACTIONS` — names by group:
    - Ambient: `idle, idle_look, patrol, sit, hover, kneel, crouch, arms_crossed, hands_hips` (loops)
    - Social: `think, talk, listen, nod(dur1.3), shake_head(1.35), shrug(1.35), wave(2.7), beckon, point, salute(1.95),
      bow(2.1), curtsey(2.25), offer, flirt, help, threaten, accuse, confess, cheer, clap, laugh, cry, plead,
      toast[goblet], drink[mug], shiver, taunt, flex, sneeze(1.5)[rag], stretch(3.25), yawn(2.4)`
    - Work: `serve[tray], work[mugL,rag], stir[ladle], pour[bottle,mugL], wipe_table[rag,ragL], sweep[broom],
      hammer[hammer], juggle[juggling], play_lute[lute]` (loops)
    - Movement: `walk, walk_carry[crate], run, sneak, sneak_carry[sack], flee, swagger, jump(1.12), jump_spin(1.32),
      spin(1.12), twirl(2.05), dodge(0.85), trip(1.55), faint(2.8), dead`
    - Combat: `guard, duel_stance[sword], punch(0.85), kick(1), slash(0.95)[sword], stab(0.72)[sword], block[sword],
      parry(0.72)[sword], hit(0.76), stagger(1.15), throw(1), channel, cast_spell`
    - Fun: `dance, dance_slow`; States: `mark, tense, angry`
  - `POSE_KEYS`: `bob, bodyLean, bodyRoll, lean, twist, roll, spin, squash, headX/Y/Z, armLx/Ly/Lz, elbowL/Ly/Lz,
    wristLx/Ly/Lz, armRx/Ry/Rz, elbowR/Ry/Rz, wristRx/Ry/Rz, legL/Ly/Lz, kneeL, legR/Ry/Rz, kneeR`.
- **`public/scene/tavern-stage.js`**:
  - `openLab()` / `closeLab()` / `setupLabScene()` / `setLabMode(mode)` (`center` vs `ambient`) /
    `setLabIsolated` (studio world) / `applyLabAction` / `updateLabTimers` / `updateHud`.
  - `syncGame(view)` / `setupGameScene(resetCamera)`: reads `view.characters` for `LAB_IDS=['mira','bram']`
    (alive, `location==='tavern'`, `!hidden`), maps `c.mode` → mood `['enraged','hunting','fighting','retaliator','provoked','calm']`,
    calls `S.world.direct(actors)`, `applyVisualState(view.visual)`, camera home.
  - `applyVisual(v, cues)` (only when `game.active && game.tavern && !lab.active`): `applyVisualState(v)` +
    `for (cue of cues) applyCue(cue)`.
  - `applyCue(c)` handles: `PROP` (chand/hearth/lamps + drop/break), `LIGHT`, `ATMOSPHERE`, `SMOKE`, `WEATHER`,
    `COLOR`, `FIRE`/`FIRE_STARTS`, `SHAKE`, `STRIKE`, `FOCUS`, `SCENE_FRAME`, `SECURITY`, `NPC_ARRIVE`, `CROWD`,
    `RUMOR_RIPPLE`, `ALERT`/`PATROL` (notice only). `CHAPTER_CARD`, `SAY`, `SPEECH`, `MOVE`, `SCENE` are explicitly
    ignored today (stub branch at the end) — natural hooks for the living sim / future LLM steering.
  - Public API `window.EGTavernStage`: `syncGame, applyVisual, openLab, closeLab, isTavernActive, applyCue, debug,
    labAction, labBoth, labMode, labIsolated, labCam, labTarget, labRage, labFx, labWeather, labGrade, labFocus,
    labResetCamera, dropChandelier, resetChandelier, setFx, world, renderCam, getCam, cameraLimits`.
- **`public/app.js`** (game UI): `syncTavernStage(view)` on every view update; `visualApply(v, cues)` after turns;
  `speechShow([{id,name,line}],{duration})` positions speech bubbles using `stageHotspots()` /
  `EGTavernStage.world().getHotspots()` + `renderCam()`; expose `window.__elderglenV2` (includes `S`, `UI`, `api`,
  `speechShow`, `speechClear`, `continueSession`, ...). Sound: `sfx(name)` → `window.EGSfx.play`.
- **Kernel data the visual layer receives (read-only; files owned by other agent):**
  `view.visual` = `{sceneId, timeOfDay('morning'|'noon'|'dusk'|'night'), weather{type,intensity,untilTurn},
  atmosphere{fog,smoke,dust,vignette}, lighting{ambient,sources{hearth,lamps,moon},flicker}, props{}, colorGrade,
  camera{focus,shake}, soundCue}`; `view.player.{location,hotspots...}`; `view.characters[]` =
  `{id,name,role,archetype,location,status,mode,strikes,affect,hidden,orders,currentActivity,routine,personalGoal,
  plan,proud,...}`; `view.turn`, `view.chapter`, `view.atmosphereText`.
  `visualCues` types emitted by kernel: `MOVE`, `NPC_MOVE{actor,from,to}`, `SAY{actor,...}`, `LOOK`, `SEARCH`,
  `PROP`, `LIGHT`, `FIRE`, `SMOKE`, `WEATHER`, `ATMOSPHERE`, `COLOR`, `STRIKE`, `SHAKE`, `FOCUS`, `CAMERA`,
  `SCENE_FRAME`, `SECURITY`, `NPC_ARRIVE{actor,location}`, `CROWD`, `PURSUIT{actor,from,to}`, `RUMOR_RIPPLE`,
  `CHAPTER_CARD`, `SOUND`, `SCENE`.
- **Scene anchors / coordinates (`tavern.js`):** `HX=-0.9, CHZ=-3.84, ZB=-4.5, LX=-5.6, RX=5.6, H=6.75, WZ1=-3.0`;
  hearth/cauldron around `(-0.9, ~1.0, -3.6)`; bar at `BX/BZ` (grep `const BX`, `const BZ` in tavern.js — bar counter
  front ≈ z −1.05, back-bar ≈ x 5.05); table A `(-2.62, 0.55)` hl 1.42 hd 0.48, benches z 1.34 / −0.24; table B
  `(1.55, 1.5)` hl 0.98 hd 0.44, benches z 2.22 / 0.78; front door `(-4.2, ZB+0.3)`; gothic window left wall near
  `WZ1=-3.0`; barrels `(-4.75,2.75)`, crates `(-3.95,3.1)`, `(4.1,2.75)`; runner along `x=-0.1`; known walkable
  waypoints in `MIRA_PATH`, `BRAM_PATH`, `VISITORS`; stage hotspots list in `objects` (go_square, hearth, crest, bar,
  bottles, window, gallery, tapestry). Lab spots: `LAB_SPOTS {mira:(-1.2,2.2,yaw7), bram:(1.2,2.2,yaw-7)}`.
  Studio spots: `SPOTS {mira:(-0.86,1.25,yaw7), bram:(0.86,1.25,yaw-7)}`.
  `playerSpot = [0.4, 3.0]`.
- **Perf constraints for any new sim code:** phone target 60 fps at 640×360 (31,551 splats), desktop 1280×720 native
  (142,635 splats). Sim must stay cheap: step the agent brains at 10–20 Hz (or on events), keep pathfinding cached /
  incremental A* on a small grid, allocate no per-frame garbage in the hot path, reuse typed arrays / pooled objects;
  do not add per-frame DOM writes or new WebGL programs; no new 3D models/props — only existing 82 actions, existing
  prop meshes, existing world/splats. Keep determinism/seedability in mind.

### Proposed scope for the discussion (nothing implemented yet)
Goal (user's words): "продвинутые живые симуляции персонажей ещё до того, как ими будет рулить LLM (ИИ, как агентом)" —
advanced living character simulation running autonomously before/aside from LLM control, with characters acting like
agents; later the LLM ("Элмка") can take the wheel. Points to talk through:
1. **Agent model** per character: perception (nearby actors, occupied anchors, hot hearth, player presence, lighting /
   timeOfDay / weather, recent cues/events) → needs/drives (energy, warmth, thirst/hunger, social, duty, fun, alert) →
   utility/priority selection of an **intent** → plan (navigate → perform actions/props → social/ambient lines) →
   memory/cooldowns → re-evaluate. Possibly layered: long-term routine (by timeOfDay) + mid-term needs/intents +
   short-term reactive behaviors (flinch/turn head at slam, chandelier drop, speech cue, fire).
2. **Intent catalogue** mapped to existing actions/props/anchors, e.g.: warm by hearth (`idle`/`arms_crossed`/`stretch`
   near fire), sit at table/bench (`sit`, then `drink`/`toast`/`talk`/`listen`/`laugh`), bar service loop for Mira
   (collect order at bar with `serve`/`work`, carry tray to table B/A via `serve`/`walk`/`serve_tray`, return), Bram
   tending bar (`work`, `pour`, `stir`, `wipe_tankards` equivalent `work`/`wipe_table`, watching room `idle`), wipe
   table, sweep floor (broom), stoke/stir cauldron (`stir`/`ladle`), play lute / juggle / dance / clap for fun,
   look out window (`look_around`/`think`/`idle_look`), talk with each other (paired social exchange: `talk`+`listen`+
   `nod`/`laugh`/`shake_head`/`shrug`/`toast`/`cheer`), greet player / newcomer (`wave`/`bow`/`curtsey`/`salute`/`point`),
   react to threat/mood (taunt/threaten/tense/angry/guard), rest/sleepy at night (`sit`+`yawn`), cold/storm reaction
   (`shiver`, huddle near hearth), etc. Need a shared anchor list with capacities & facing (seats, hearth spots, bar
   stools, serving aisles, window spot, door spot) and a walkable nav map (rect obstacles for tables/benches/bar/
   hearth/barrels/crates/walls) + A* with smoothing; reservations so two actors don't take the same seat/spot.
3. **Where it runs:** tavern game view (Mira + Bram currently; other NPCs are splat-sculpted only if world built with
   `opts.actors` — currently only Mira/Bram are built into the 3D scene) and Lab modes — "Ambient patrol" should
   probably use the living sim instead of the fixed `patrol()` loops; "Stage center" keeps explicit action/actor
   selection (sim paused / overridden for the selected actor).
4. **Integration with game state (LLM side, read-only):** feed `view.visual` (timeOfDay, lighting, weather, props),
   `view.characters` (mode/mood, status, currentActivity, location), and cues: e.g. `SAY` → nearby agents glance at
   speaker/stop or respond; `NPC_MOVE`/`MOVE` for Mira/Bram (enter/leave tavern via door); `STRIKE`/`SHAKE`/`FIRE`/
   chandelier drop → alert/flinch/panic behaviours; `FOCUS`/`CAMERA` shouldn't break autonomy; moods
   enraged/provoked still override to angry/tense (existing cast.js logic). Also consider optional short speech-barbs
   via `app.js speechShow` (needs `getHotspots()`/`renderCam()`), probably only in game (not Lab) and sparse.
5. **LLM-steering interface (design now, wire later):** clean command/observation contract for "Элмка" / director
   agent: e.g. `sim.steer(id, {activity|intent, target, anchor, duration, priority, face, say})` / queue with
   preemption + resume-autonomy; `sim.clearSteer(id)`; `sim.snapshot()` / `sim.observe(id)` with position, current
   activity, needs, nearby actors, anchors, cooldowns, recent events (JSON-serialisable, deterministic); map existing
   visual cues to `steer`; expose via `window.EGTavernStage` (`agents()`, `steerAgent(id, cmd)`, ...) and document the
   contract here. Future hooks with `agents/character.js` outputs (SAY/MOVE/WORK/etc.) without editing foreign files.
6. **Open questions for the user (ask before coding):**
   - Which characters should be simulated: only Mira + Bram (ink meshes in the built 3D tavern), or also add other
     cast members (requires deciding whether to build more actors as ink/splat characters in the scene)?
   - Preferred behaviour flavour/scope: slice-of-life tavern ambience + duties, or also moods/conflicts/scripted
     arcs (e.g. reacting to chapter/weather/director scenes, crowd/trial/feast frames)?
   - Should the sim produce spoken barks (speech bubbles/short lines from a static local phrase bank) or stay
     non-verbal (gestures/actions only) until the LLM supplies dialogue?
   - How strongly should LLM cues/commands preempt autonomy (hard preemption with resume vs blending), and what
     observation/command API shape does the user want for the later LLM-agent integration?
   - Should Lab "Ambient patrol" switch to the living sim, and should there be a debug/inspector UI (needs/goals/
     path overlay) in the Lab or a dev-only hook?
   - Determinism: seeded simulation per session (reproducible) vs lively randomness with time-of-day schedule?
   - Any acceptance criteria the user has in mind (e.g. specific scenarios: Mira serves Bram's drinks, Bram cleans
     tankards and warms by the fire, both react to chandelier drop/storm/player entering, etc.).

## 6. Living character simulation (pre-LLM autonomous agents) — implemented

Status: vertical slice shipped on top of the handoff above. The Gilded Ram now runs a deterministic world kernel
with autonomous agents, progressive fire/destruction, venue profiles (tavern / fight club) and a steering/observation
API for the future LLM (Elmka); characters keep living when nothing steers them.

### Files
- `public/scene/living.js` (new, UMD classic script + Node `require`): pure world kernel. No DOM/WebGL.
  Exports `EGLiving.createSim({ actions, scene, seed })`, `DEFAULT_SCENE`, `makeActions`. Loaded before
  `tavern.js` in `index.html` (and lazily by `ensureSceneScripts` if missing).
- `public/scene/tavern.js`: tags the burnable/movable scene parts as splat puppet parts, records atlas painted-face
  regions, exposes `W.atlas`, `W.paintedFaces`, `W.livingScene`, `W.stageFx.parts`; `choreo` delegates to
  `W.living.choreo(...)`; `extraPose` applies `stageFx.parts` poses (`pos/rot/scale/show`) for scene objects.
- `public/scene/tavern-stage.js`: owns the sim instance, ticks it, syncs env/cues/events, renders fire/ash/ring in
  the 2D FX overlay, repaints burning painted faces through `SpriteSurface.update`, Lab UI + public API.
- `public/index.html`, `server.js` (warm gzip list): load `/scene/living.js`.
- `tools/test-living.cjs`: 8 pure-Node scenario tests (`node tools/test-living.cjs`).
- `BUILD_ACTORS` in `tavern-stage.js` now builds `mira, bram, igan, elyra` (igan/elyra are splat cast from the
  existing `EGCast.sculptPerson` looks, no new models). Desktop splats 142,635 → 144,989 (+1.6%); phone (640×360
  low) 31,551 → 33,636 (+2,085); phone stays 60 fps across center / routine / fire / club runs.

### World kernel (`living.js`)
- **Scene data (`DEFAULT_SCENE`)**: bounds `x[-5.3,5.3] z[-4.5,5.1]`, nav cell 0.2 + agent radius 0.2; collider
  rects matching tavern.js geometry (hearth, table A/B incl. benches, bar, hutch, barrels, crates); anchors with
  facing yaw (bar serve/back spots, table serve/front/back, hearth 1-3, window, center stage/open, door/window exit,
  fight-club pit/referee/ring spots); actor traits/start spots; 17 burnable objects + fire start schedule; scene
  `extraParts` (tags + rest pivots); venue profiles; bark banks.
- **Navigation**: 53×48 grid, 8-dir A* with binary heap and octile heuristic, obstacle rects inflated by 0.2,
  string-pull smoothing with supercover DDA line-of-sight (corner grazes blocked — prevents paths cutting blocked
  cells). Dynamic blockers: burning objects stamp `fireBlocked` cells (runner segments: circle r=0.78 around
  `[-0.1, zc]`; furniture/barrels/crates: collider rect + 0.12 pad); charred collider objects drop out of the
  static collider set (nav rebuild) and their cells become passable again. `nav.isFree(x,z)` is the validity check
  for anchors/approach points.
- **Agents**: per actor `needs {energy, warmth, thirst, social, fun}` (decay rates /52, /70, /105, /270 s; warmth
  recovers by the hearth, decays faster in rain/storm/snow/night), `workDrive` (staff duty urgency), `fear 0..1`,
  `knownFire`, cooldowns per intent, social/steer locks, plan executor. Brain ticks at fixed 10 Hz; movement/plan
  timers update every frame; `updatePartPoses` every 0.1 s. Deterministic seeded PRNG (mulberry32) for decisions
  and jitter; notice times staggered by per-actor voice offset.
- **Plan executor**: steps `goto` (path + run/walk speed, walk 0.78, run = traits.speed 2.05-2.35), `act`
  (mode + duration; action one-shot durations come from `DEFAULT_ACTIONS`), `wait`, `face` (yaw / point / actor),
  `say` (emits bark), `exit` (door/window). Plans carry reservations (shared anchors 1 actor each), optional social
  lock, `onDone` need effects; `cancelPlan` / `finishPlan` release reservations + partner locks. Failed path
  (blocked) finishes plan with `'failed'` (no onDone).
- **Tavern routine (utility AI)**: candidate intents scored from traits × need urgency × time-of-day modifiers, with
  cooldown + ±0.07 jitter: Mira `serve` (bar front pickup → table B/A serve spot, `serve` prop tray), Bram `barkeep`
  (`bar_back_*`, `work`/`pour`), staff `clean` (`wipe_table`, morning weighted), all: `warm` (hearth 1-3, `idle`/
  `arms_crossed`), `drink` (bar front/tables, `drink` + optional `toast`), `social` (approach point 0.98 m around
  target chosen by `nav.isFree`+path; target accepts a listen/nod|laugh|shrug|shake_head/talk plan; both gain social),
  `fun` (`juggle`/`dance`/`play_lute` at center stage/open), `window` (`idle_look`/`think`), `rest` (`sit` + yawn /
  stretch), `wander` fallback. ~35% of talk/clean/fun plans append a bark line (`barks.talk`).
- **Fire**: `igniteFire()` schedules start nodes `banner-L 0.1s, banner-R 0.45s, runner1 0.9s, tapestry 4.2s`.
  Spread graph (`[target, delay after ignition]`): runner1 → runner2 4.6s, front-door 5.2s, tableA 6.6s;
  runner2 → runner3 2.4s; runner3 → runner4 2.4s, tableB 3.2s; tableA → barrelL 6.5s, crateL 8s; tableB → crateR
  5.5s, barrelR2 5.5s; barrelL → crateL 4.5s; barrelR2 → crateR 4.2s, barrelR1 4.5s; tapestry → gallery-banner 5.2s.
  Fuel: cloth 6.5-9.5s, runner segs 11s, tables 23/21s, barrels 17s, crates 11s, door 13s. Intensity ramps over
  1.4 s, falls in last 2.2 s; total fire ≈ 38-40 s to burnt out. Smoke rises slowly to cap 0.62 (decays 0.12/s).
- **Panic & escape**: each actor notices the fire after 0.25 + voice*0.55 + rng*0.2 s → `startle` plan (turn to
  nearest fire + `idle_look` 0.55-0.9 s), first witness shouts `fireFirst`, others `fireOther`. Fear starts 0.46,
  grows at `(0.03 + 0.12*proximity + 0.1*fireLevel) * (1.15 - brave*0.45)` per second. Above 0.42 → emergency tick:
  choose route: door anchor `(-4.2,-4.0)` if `front-door` still intact and A* path exists, cost = path length;
  window anchor `(-4.8,-3.0)` cost = path length + 2.4 (door preferred unless blocked/much worse). Escape plan:
  `goto(anchor, run, path)` → (window) `act('jump', 0.95, face -90)` → `exit`: actor becomes `outside`, emits
  `actor.escape`, gets hidden by `W.direct` (stage) and barks. Route is re-evaluated every 0.45 s while escaping
  (door burning mid-run diverts to the window from the current position). If neither route exists: `trapped` plan
  (`crouch`/`kneel`, bark `trapped`), retry every 1.3 s. With the default graph + seed 12345: Mira/Elyra/Igan exit
  through the door (~5 s after ignition), Bram (behind the bar) is diverted when the door catches fire and vaults
  the window (~9 s). Fire during routine still evacuates all 4 (verified seeds 12345/777/4242).
- **Reflexes / stimuli**: `sim.stimulus({type})`: `say` → nearby non-busy actors turn & `listen` ~1.4-2.2 s;
  `shake`/`impact` → 0.5-0.75 s `idle_look` startle (not during hard steer/escape); `chandelier_fall` → actors
  within 2.6 of impact `(2.89,0.97)` run ~0.9 m away then `crouch` 1.1 s. Wired from stage: `STRIKE`/`SHAKE`,
  `SAY`/`SPEECH`, chandelier fall & impact, `FIRE`/`FIRE_STARTS`, `PROP ignite` for named burnables.
- **Venue profiles**: `venues.tavern` (roles server/barkeep/guest/guest, routine=true, no layout) and
  `venues.fight_club` (roles mira/bram=fighter, igan=referee, elyra=barker; layout moves `tableA` `dx-1.63 dz-0.25
  rotY 90` to the left wall and `tableB` `dx+2.85 dz+2.75 rotY 90` to the right foreground; colliders overridden to
  the moved footprints; camera `target[-0.25,1.05,0.45] dist 6.5 yaw 0.02 pitch 0.16`). `setVenue(id)` resets the
  scene, re-applies roles, moves furniture through `sim.parts`, rebuilds colliders/nav and repositions actors (pit A/B,
  ref spot `(0.05,-1.3)`, barker ring 5 `(-2.05,0.2)`).
- **Fight club match FSM** (`sim.match`, runs only in fight_club, aborts on fire): `idle` → `call`: fighters walk to
  pit A/B (`(-0.82,0.25)` / `(0.32,0.25)`, 1.14 m apart), `stretch`/`guard`, referee `arms_crossed` at ref spot,
  barker `point`/`talk` at ring 5 → `ready` (1.5 s, both `guard` facing each other, crowd barks) → `round`: each
  fighter when free either defends (if an incoming hit is scheduled within 0.9 s: ~40-50 % chance, `guard` 0.55-1.1 s
  or `dodge` 0.85 s; guard reduces damage to 28 %) or attacks (`punch` 0.85 s / `kick` 1.0 s, hit lands at 42 % of the
  clip, 9-20 + brave*5 dmg, `hit`/`stagger` reaction on the victim unless guarded); hp 100 each; barker/crowd act
  `cheer/clap/taunt/laugh/point/offer/toast` + barks (`fightCall/fightHit/fightDown/fightWin`) → `down` at hp 0:
  winner `cheer`/`flex`, loser `stagger`/`trip`/`kneel`, referee `point`/`help` → `over` (3 s: winner `toast`, loser
  `kneel`, barker `toast`/`drink`) → `idle` (next call in 2.8 s). Verified: bouts cycle ~13 s each, phase sequence
  call→ready→round→down→over→idle repeats; all yaw/positions finite.
- **Steering / observation (LLM/owner contract)**:
  - `sim.steer(id, cmd)` — `cmd = { x,z | anchor | steps[], face, run, mode, dur, say, priority }`; builds goto/say/
    act steps or takes explicit `{type:'goto'|'act'|'wait'|'face'|'say'}` steps (exit filtered). Hard when priority
    omitted or ≥ 8: replaces any plan including escape; soft (< 8) is rejected during panic. `act` dur omitted uses
    the action's own one-shot duration (loop actions default 2.4 s). `sim.release(id)` returns to autonomy.
  - `sim.observe(id)` → `{id,name,active,outside,role,x,z,yaw,mode,walking,intent,lastIntent,fear,knownFire,needs,
    plan{intent,step,type},steering}`; `sim.snapshot()` → `{time,venue,paused,env,actors[],objects{state,k,intensity},
    fire{active,level,smoke,burntOut},match{phase,winner,hp}}` — JSON-safe.
  - `sim.stimulus(ev)`, `sim.igniteFire()`, `sim.igniteObject(idOrAlias)`, `sim.reset()`, `sim.setVenue(id)`,
    `sim.setActorActive(id,on)`, `sim.setTimeOfDay(tod)`, `sim.setWeather(type,intensity)`, `sim.pause()/resume()`,
    `sim.choreo(state,id,info,t)`, `sim.fireVisuals()`, `sim.charredVisuals()`, `sim.fireSmokeLevel()`,
    `sim.drainEvents()`. Events: `say`, `fire.started`, `object.ignite`, `object.charred`, `actor.notice`,
    `actor.escape`, `all.escaped`, `fire.burntout`, `match.phase`, `match.aborted`, `hit`, `venue.changed`, `reset`.
  - Stage API `window.EGTavernStage`: `sim()`, `simSnapshot()`, `simObserve(id)`, `simSteer(id,cmd)`,
    `simRelease(id)`, `simStimulus(ev)`, `setVenue(id)`, `resetScene()`, `startFire()` (+ existing lab helpers);
    `debug()` now includes `sim` snapshot.
- **Visuals for fire / burnables (no new models or props)**:
  - Splat parts: `tavern.js` marks table A/B (+ benches + clutter) via `markRange` around `B.count()` splat ranges,
    splits the runner into 4 tagged segments (`runner1..4`), and tags the 4 barrels + 2 crates the same way.
    `K.deform.tags(S)` entries are merged with those ranges; `extraParts` from `DEFAULT_SCENE.extraParts` (pivot =
    rest center) turn them into puppet splats (`scene.tableA`, …). `extraPose` copies `W.stageFx.parts[name]` to
    `p.pose['scene.'+name]`. Venue layout = `pos [dx,0,dz], rot [0,ry,0]`; burning collapse: from 30 % progress
    furniture sinks `-0.5*c²`, tilts `rx 9°, rz 6°`, squashes y to `1-0.55*c`; barrels/crates sink `-0.4*c²`, tilt
    12°, y `1-0.6*c`; charred → `show:0`.
  - Painted faces (banners L/R, tapestry, gallery-banner, front-door): `tavern.js` stores each `atlas.reserve`
    region in `W.paintedFaces[id] = {region, kind:'cloth'|'door'}`; stage copies original RGBA pixels once
    (`ensurePaintedOrig`) and repaints while burning at ~6 Hz with `SpriteSurface.update(atlas, rect, {w,h,rgba})`
    (renderer consumes `updatesSince`): burn line rises from the bottom with raggedy noise edge, charred mix, hot
    ember edge; cloth opens ragged transparent holes/tatters below, door chars mostly opaque with gaps. Reset
    restores the original pixels.
  - 2D overlay (`drawSimWorldFx` in `renderFxOverlay`): chalk ground ring (two projected circles, r 1.32/1.46) in
    fight club; dark ash/soot quads with a faint ember glow for charred floor objects (footprints from
    `charredVisuals`); fire = soft warm `lightGlow` (screen) + crisp pixel tongues drawn opaque via `pixelFlame`
    (5 stepped tongues, 2-px quantised columns, palette `#7e3710 → #fff0c0`, flicker/sway seeded by object
    position; 1-3 clusters per object: runner 2, furniture 3). Particles: embers (`addEmber`) and smoke puffs
    spawned per burning object; `FX.T.smoke` floor from `sim.fireSmokeLevel` (cap 0.62, eased) restored to 0 after
    burnout/reset without clobbering director smoke targets (tracks `lastFireSmoke`).
- **Stage wiring**:
  - `ensureSim()` creates the sim from `S.world.livingScene` + `EGCast.DEFAULT_ACTIONS` (seed 20261217) and sets
    `world.living = sim`, `world.stageFx.parts = sim.parts`. `simRunning()` = lab ambient on mainWorld, or game
    tavern active; paused otherwise (lab center / studio / other locations).
  - `setupLabScene`: center mode pauses the sim and uses `actorOverride` (Mira/Bram only); ambient mode resumes the
    sim, activates all 4 actors and directs `sim.activeActors()`; camera = venue home (`venueHomeCam`: fight-club
    camera or labHome). `setLabMode('ambient')` leaves isolated studio first, resumes; `setLabMode('center')` pauses.
  - `setupGameScene` / `refreshActors`: game activates `SIM_IDS` present alive & in tavern in `view.characters`
    (mood mapping unchanged), hides outside/escaped actors; env synced from `view.visual.timeOfDay/weather`. New
    session resets the scene; `openLab`/`closeLab` reset the sim + painted faces + chandelier and restore tavern
    venue so sessions/lab never leak fire state.
  - `applyVisual` syncs timeOfDay/weather to sim; `applyCue`: `FIRE`/`FIRE_STARTS` → `startFire()` (real progressive
    fire, switches Lab to living mode, initial flash/shake/bark), `PROP ignite/burn` for named burnables →
    `sim.igniteObject`, `STRIKE`/`SHAKE` → `sim.stimulus('shake')`, `SAY`/`SPEECH` → `sim.stimulus('say')`,
    chandelier drop/impact → `chandelier_fall` / `shake`.
  - Events: `say` → speech bubbles in game via `window.__elderglenV2.speechShow` (queued 1.85 s apart, max 5) or
    lab notice; `actor.escape` → `refreshActors()` + lab notice; `object.ignite` → sparks/dust burst + notice for
    cloth/door; `hit` → small shake; `fire.burntout`/`all.escaped`/`match.phase` → notices.
  - Lab UI: Mode toggle now `Stage center | Living sim`; new `Venue: Tavern | Fight club` segmented row; new
    `Reset scene` FX button (`labFx('resetworld')` → `resetScene()`); `Fire starts` calls `startFire()`; living HUD
    (`#eg-lab-current`, refreshed 4 Hz by `updateSimHud`) shows venue, FIRE count / burnt out, pit phase/winner and
    per-actor intent + fear %; status line shows `Living sim|Fight club · splats · fps`.
- **Tests & verification**:
  - `node tools/test-living.cjs` → 8/8 (routine bounds/free cells; fire spread + 4 notices + door & window escapes
    + burnt-out; fire during routine seeds 12345/777/4242; reset restores objects/fire/actors/routine; fight club
    roles/layout/pit clear/phase cycle/hits/barks/finite state; fight club + fire abort & evacuate + switch back;
    steer/say/observe/release/steps; chandelier dodge + shake startle).
  - `node --test test/*.test.js` in `examples/elderglen-v2` → 46/46 (other agent's kernel suite untouched).
  - `mobile_interact.mjs` (390×844 iPhone DPR3, headless Chrome `--mute-audio`) → 23/23, no console errors.
  - Phone living probe (`living_mobile.mjs`): Lab ready ~5.3-5.7 s, 33,636 splats at 640×360 low, 60 fps (0 long
    frames, p99 16.8 ms) in center, living routine, fire (two windows), club call, club round; no horizontal
    overflow; panel scrollable (scrollH 1956, clientH 460, mount 329 px).
  - Desktop probes (`living_probe.mjs fire|club|burnout|all`, `living_ui.mjs`, `v2game-test.mjs`): no console
    errors; fire screenshots at 17-47 s show banners/tapestry burning to holes, runner/table/barrel collapse,
    ash/soot patches, burnt-out at ~t+44 s; reset restores everything; fight club shows pit ring, moved tables,
    fighters/referee/barker, phase loop; game `applyCue({type:'FIRE'})` evacuates Mira (door) and Bram (window),
    barks appear as speech bubbles, hotspots drop escaped actors.
  - Desktop pacing `probe_deskperf.mjs` 1440×900 (headless ANGLE D3D11): 479/480 frames at 1280×720 native, 59.9 fps,
    1 long frame (32.9 ms) in 8 s in Lab center; note the user's normal Chrome has ~18 background processes running,
    which can add occasional 33 ms frames — re-measure solo before judging regressions.
- **Tuning notes / gotchas**:
  - Don't call `sim.drainEvents()` with `splice` per frame; empty drains return a shared array, visuals reuse
    per-object records, `paintBurnFace` reuses `S.paintBuf` — this removed the single 100 ms hitch seen in an early
    phone fire run.
  - `SpriteSurface.update` works on the finished atlas object (`W.atlas` = result of `atlas.finish()`), not the
    `SSurf.make()` builder; keep `W.paintedFaces[*].region` from `reserve` and throttle repaint (~6 Hz, k step 0.03).
  - Burning floor `runner` segments block A* via circles r=0.78, which closes the gap between table A / fire and
    the hearth corridor; door catching fire flips `doorBlocked()` so agents already running divert to the window.
  - Extra actors `igan`/`elyra` are hidden when not in `W.direct`; `puppet.pose` sets `show:0` (scale 1e-4, z-99).
  - Never create `{face: actorId}` on `act` steps (that channel is numeric yaw); use `faceTo: actorId` for dynamic
    facing — a string yaw poisons `observe()` (`yaw.toFixed` crash).
- **Possible next steps** (same kernel, no rework): more venue profiles (theatre, banquet, gambling den — profiles
  are data), more routine intents (orders/deliveries, player greeting via `view.player`, schedule by timeOfDay in
  game), `NPC_MOVE`/`NPC_ARRIVE` cue bridge to enter/leave actors, path/goal debug overlay in Lab, LLM tool adapter
  mapping character/director outputs to `simSteer`/`simStimulus`, and extra spectators for fight club.

### 6b. Full-destruction pass (bar, bottles, walls/ceiling — the tavern really burns down)

Follow-up after the first pass looked like "a few elements were removed": now the whole room chars and the
furniture/props that were static before burn too.
- **New burnable splat parts** (tagged in `tavern.js` via the `withTag` primitive-tag stack — see 6c; `extraParts` in
  `DEFAULT_SCENE`): `barCounter` = counter front/pilasters/slab/brass rail + 4 stools + all
  bar-top clutter (mugs, pewter jug, dish candle/candlestick, red cloth, ledger, coins, glass plate), pivot
  `[3.62, 0.18, -1.05]`, collider key `bar`; `hutch` = back-bar shelves/frame + every bottle/jug/tankard/decanters/
  shelf candles, pivot `[5.18, 0.2, -1.05]`, collider key `hutch`. Both collapse (kind `furniture`) and hide when
  charred; their ash footprints are `barCounter [0.6, 2.1]`, `hutch [0.42, 1.98]`.
- **New painted burnable**: `crest` (`paintedFaces.crest = {region, kind:'door'}`, opaque char like the door),
  ignited by `banner-L` → `crest` 2.2 s.
- **Structure nodes** (no geometry, kind `structure`): `beams` (fx `[-0.4,5.95,-1.2]`, fuel 30 s; starts 5.4 s
  after ignition; → `wallRight` 3.5 s, `wallLeft` 4.5 s), `wallRight` (fx `[5.25,3,-1.3]`, fuel 26 s),
  `wallLeft` (fx `[-5.2,3,-2.6]`, fuel 26 s). Spread additions: `tapestry → wallRight 4.6 s`,
  `front-door → wallLeft 4.5 s`, `tableA → wallLeft 5.5 s`, `tableB → barCounter 5.0 s`, `barCounter → hutch 4.2 s,
  barrelR1 6.0 s`, `hutch → barrelR1 5.0 s`. Burnout now ≈ 46 s after ignition; all 22 objects end `charred`.
- **Palette char (the big visual change)**: the WebGL resolve maps every pixel through the 64-swatch `world.pal`;
  `living.js` exports `BURNT_PALETTE` (ENV swatches 0..33: stone/cold → soot & ash greys, wood → charred timber,
  bronze/gold tarnished, crimson → dried ember red, greens → scorched olive, bone → sooty ash; fire swatches 22..28
  stay hot so flames/embers keep glowing; cast swatches 34..63 untouched). `tavern.js` stores
  `W.palOriginal = W.pal.slice()`; `tavern-stage.js applyPaletteBurn(mix)` lerps `W.pal[i]` between original and
  burnt in place. Mix is derived from `sim.soot` (`avg*0.6 + max*0.4`, smoothstepped from 0.08..0.92) so the room
  visibly chars over the fire's lifetime and stays charred after burnout; reset restores the original palette. This
  charrs walls, ceiling, floor, beams, hearth stone, gallery, window, wainscot — everything, with the pixel patterns
  intact (unlike a 2D overlay).
- **Soot zones** (`sim.soot {back,left,right,ceil,floor}` in `DEFAULT_SCENE.sootZones`): each object contributes
  `clamp(0.12 + 0.88*t/(fuel*0.62))` (charred = 1) to its zones; smoothed (rise 1.5/s, decay 0.4/s), included in
  `snapshot().soot`. Drives `applyPaletteBurn` and `drawSimSoot` (subtle world-projected dark/ash radial stains
  capped ≤0.46 alpha + 34 lingering ember glints in the char; base plane tints now only 0.10-0.22 alpha). First
  attempt used huge full-alpha radial blobs (radius×1.1 world units) + 0.46-0.58 wall quads: it turned the burnt
  tavern into a brown blurry fog — keep soot patches subtle and let the palette do the char.
- **Clutter bursts**: every burnable carries `bursts: [[x,y,z,kind,atSeconds], ...]` (table A 7, table B 6,
  barCounter 9, hutch 19 bottles/glasses along the shelves, barrels/crates/beams wood splinters; 55 bursts total,
  33 glass). `updateFire` emits `{type:'object.burst', id,x,y,z,kind}` when `t` passes each time; stage
  `spawnShards` spawns 7 rotating shard particles (glass `#d6ecec/#8fbcc8/#fff0c0`, ceramic, wood) with gravity
  (`updateFx` shard branch: vy += 380*dt) + 3 sparks for glass / a small smoke puff for wood. Drawn as rotated
  rects with a white glint in `renderFxOverlay`.
- **Post-burnout atmosphere**: on `fire.burntout` stage sets `S.burntOut`, hearth flame bone `stageFx.hearth=0.18`,
  `FX.T.hearth≤0.26`, `lamps≤0.1`, `chandelier≤0.03`, `ambient≤0.8`. `resetScene()` / `setVenue()` /
  `resetSceneState()` restore `stageFx.hearth=1`, palette mix 0, lamps 0.82, ambient 1, painted faces, parts,
  soot 0.
- **Verification (this pass)**: `node tools/test-living.cjs` 8/8 (fire test now also asserts crest/barCounter/
  hutch/beams/wallRight/wallLeft charred, ≥20 glass bursts + wood bursts, all soot zones > 0.95, charred bar/hutch
  hidden; reset asserts soot zero). Desktop `living_probe.mjs burnout`: all 22 objects charred, burnt out at
  t≈46 s, no console errors; screenshots show charred timber/stone with visible pixel patterns, ash/soot patches,
  glowing embers, burned crest/banners/door, gone bar, hutch, tables, runner, barrels/crates; angled bar view
  confirms the bar/hutch are gone; reset screenshot is the pristine tavern again. Desktop `probe_deskperf.mjs`
  (1440×900, 1280×720 native): 480/480 frames, 60 fps, p99 16.8 ms, 0 long frames. Phone `living_mobile.mjs`:
  33,636 splats, 640×360 low, 60 fps / 0 long frames in center, routine, fire (×2), club call, club round; no
  errors. `living_ui.mjs`: Lab buttons (Living sim / Fire starts / Reset scene / venues), game `applyCue(FIRE)`
  evacuation + speech bubble + hotspot drop all pass, no errors.

### 6c. Fixes after playtest (floating table clutter, bar not burning, ash rectangles)

Playtest found three real bugs; root cause and fixes:
- **`B.count()` splat ranges were bogus.** Sculpt solids are only rasterised to splats during `S.bake()`; during
  geometry construction `B.count()` is not a splat id, so `markRange(tag, fn)` produced empty/wrong id lists. Only
  primitives that explicitly carried `tag:` (table top/base/bench boxes with `tag: 'tableA'/'tableB'`, runner boxes)
  were ever keyed; every helper-built prop (mug, jug, bottle, dishCandle, candlestick, stool, `S.barrel`, `S.crate`,
  the whole bar counter and hutch) stayed untagged → table clutter floated after the tables vanished, bar/hutch never
  became puppet parts and never burned, and `barCounter`/`hutch` only appeared as the old rectangular ash quads.
  **Fix:** a tag stack in `tavern.js`: `withTag(name, fn)` sets `tagStack`; the existing S-method wrappers
  (`box/ball/lathe/tube/torus`, options arg 3/3/4/4/4) inject `o.tag = tagStack` into every primitive options object
  (overriding old tags), so `K.deform.tags(S)` (which wraps `S.emit` before `S.bake()`) collects the real splat ids
  at bake time. `markRange`/`extraTags` range merging was removed. `W.livingParts` (debug) records splat counts per
  part: tableA 4707, tableB 3740, barCounter 9119, hutch 16805, runner1..4 759/800/830/763, barrelL 5220, crateL 2148,
  barrelR1 4752, barrelR2 3526, crateR 1743 (total splat count unchanged at 144,989 desktop / 33,636 phone).
  Verified visually: at ~26 s the bar counter, stools, bar top clutter and every shelf bottle are on fire with flames
  and shape collapse; at burnout all of them (and all table clutter) are gone.
- **Rectangular ash quads.** `charredVisuals` used to draw a 4-corner quad + soot-rim stroke per charred object — under
  the long bar/hutch this read as clean rectangles. Replaced by `drawCharred`-style rendering in `renderFxOverlay`:
  13-point irregular outer soot scar + 9-point darker inner scar + 6-10 scattered rotating debris chunks (soot black
  with a few ash-brown bits) + faint ember glow; runner segments use 6 debris chunks; no strokes, no straight quad
  silhouettes. Shadows/soot stay below the palette char.
- **Still-good invariants after the fix:** desktop 480/480 frames 60 fps (1280×720 native, Lab center); phone
  33,636 splats / 640×360 low: 60 fps & 0 long frames in center, routine, fire ×2, club call, club round;
  `tools/test-living.cjs` 8/8; `node --test test/*.test.js` 46/46; `mobile_interact.mjs` 23/23; `living_ui.mjs`
  (buttons, venue switch with moved tables `parts:["tableA","tableB"]`, reset, game FIRE + speech + hotspots 0)
  no console errors. Debug tip: `EGTavernStage.world().livingParts` lists actual splat counts for each burnable part;
  if a part count is 0 the tag never reached `S.emit`.

### 6d. Living tavern life pass (purposeful routine, guests, service loop, music & bubbles)

Playtest note: "Living sim" felt like characters just wandering back and forth — they weren't doing anything
recognisable. Root causes: generic utility picks mixed with many long empty walks, no customers at the tables being
served, rare/short prop actions, no readable dialogue, and the Lab camera/panel cropped Bram at the bar out of view.
- **Guest seating**: new anchors `seatA (-2.62, 1.34, yaw 180)` / `seatB (1.55, 2.22, yaw 180)` sit on the front
  benches facing the table; `DEFAULT_SCENE.seats` maps `igan → seatA (served from tableA_side (-1.25,1.86,-110))`
  and `elyra → seatB (served from tableB_side (0.55,2.72,112))` — waitress spots are beside the guest so she is never
  hidden behind them from the camera. Nav: `findPath(sx,sz,tx,tz, allowBlockedEnd)` lets a seat path end inside the
  bench collider (A* goes to the nearest free cell, final point = exact seat). Guests are placed at their seats by
  `placeActorsForVenue` on reset (skipping the free-cell snap for seated guests).
- **Seated actions** (cast.js + scene `actions` in tavern.js): composed from built-in actions via
  `sitUpper(up, props)` → `sit_talk`, `sit_listen`, `sit_laugh`, `sit_drink [mug]`, `sit_toast [goblet]`,
  `sit_clap`, `sit_think` (sit root/legs/bob + upper-body/head/arms from talk/listen/laugh/drink/toast/clap/think).
  **Carrying gait**: new `walk_tray` action (walkPose legs + serve tray arms, gait:true, props:['tray']); cast.js
  `pose()` now uses `walking ? (ch.gait || 'walk') : mode` and accepts optional `ch.props` override;
  `sim.choreo` returns `gait` from the current goto step. `CALL` plan steps (`{type:'call', fn}`) run scripted
  callbacks (dialogue scheduling, guest state, event start/end) between steps.
- **Guest state machine** (`guestTick`, called for role `guest` even while a plan exists so served drinks/events can
  interrupt): `order {state:'dry'|'ordering'|'served'|'drinking', drinkAt, coolAt, fed}`; served → `sit_drink`
  5.4-7.6 s (bark line, `fed++`) → dry; otherwise fidget cycle (`waiting for an order` sit, `chatting at the table`
  sit_talk + scheduled guestChat line, sit_laugh, sit_toast + "To the Gilded Ram!", sit_think).
  Special beats (after first drink, when dry & no event): **Elyra plays lute** at `center_stage` (8.8-9.8 s, intro/done
  lines, sets `sim.event {kind:'music', by, until, id}`), **Igan stirs the cauldron** at `hearth_1` (ladle prop,
  "Stew's coming along."), **Bram juggles** at his bar spot (`juggle` 5.4-6.5 s, "Watch this!"/"Thank you...");
  other guests react once per event (`guest:react`: sit_listen/sit_laugh → sit_clap + applause line), staff get
  scheduled applause lines (`endEventApplause`). Timers: `musicAt` +56-70 s, `tendAt` +46-58 s, `juggleAt` +62-82 s.
- **Mira's full service loop** (`serve`, utility 2.4+ dominates while a guest seated & dry): walk to the table side
  → face guest → `talk` 1.7-2.1 s + ask line ("What'll it be, {name}?") → guest replies after 0.8 s ("An ale,
  please.") → walk to bar front → face bar → 1.1 s talk + "Two ales, Bram." / Bram scheduled reply → `serve` pick
  up tray 1.3-1.6 s → **walk_tray** to the table side → serve 2.4-3.0 s + "Here you are, {name}." / guest thanks →
  guest gets `served` with `drinkAt = +1.7 s` → **walk_tray** back to bar → put tray down 0.8 s. Speeds 0.9-0.98.
  With no guest waiting: `serveRound` (tray bar → table side → bar, "serving the tables"), `tidy` wipe at
  tableA/B_side, `sweep` at center_stage/center_open, `tendFire` stir at hearth, `polishBar` work at bar front.
  Bram's `barkeep` loop is now a long bar shift (work 4.6-6.4 s, pour 3.4-4.8 s, work, idle_look/work, bramWork
  barks) and stays at `bar_back_*`.
- **Dialogue pipeline**: `sim.scheduleSay(actorOrId, text, delay)` + `sim.scheduledSays` (processed in `update`,
  emits `say` events at due time if the actor is active & inside); `sim.scheduleSay` exported; `sayText`, `pickLine`,
  `fillName`, `sayBank`; new barks banks (`miraAsk`, `guestOrder`, `miraBar`, `bramReply`, `miraServe`, `guestThanks`,
  `guestDrink`, `guestChatA/B`, `bramWork`, `bramShow`, `bramThanks`, `musicIntro/Done`, `applause`, `igFire`,
  `miraFire`, `miraTidy`, `guestToast`).
- **Readable activity labels**: every plan sets `agent.activity` (`o.label || intent`) — "serving Elyra",
  "wiping the right table", "minding the bar", "having a drink", "playing the lute for the room", "stirring the
  cauldron", "juggling for the room", etc. Exposed in `activeActors()`, `observe()`, `snapshot()`; Lab HUD shows
  sentence-cased labels + fear%.
- **Lab speech bubbles** (overlay): in Lab each `say` event pushes/replaces a bubble for that actor (3.0 s TTL,
  max 4); `drawSimBubbles` projects the actor head (`a.x, 2.02, a.z`) and draws a pixel-cut panel (dark fill, gold
  border, monospace bold 20 px text, 2-3 wrapped lines, tail toward speaker), clamped to the actually visible
  logical rect via `labVisibleLogical()` (cover-mapped `glCanvas` rect minus the Lab panel side/bottom overlay —
  desktop panel covers the right ~370 px; mobile panel sits below), with upward stacking so bubbles don't overlap.
  Game keeps using the DOM `speechShow` bubbles.
- **Lab tavern camera** (`venues.tavern.camera`): `target [1.55, 1.1, 0.55], dist 7.6, yaw 0.03, pitch 0.085` —
  frames hearth, both tables/guests, bar, hutch and Bram in the visible stage area (center mode keeps `LAB_HOME`).
  Elyra sits at the right (foreground, colourful) table, Igan at the left table (also tends the nearby hearth).
- **Behaviour sample (70 s, seed 12345)**: guests chat ("Cold night, isn't it?" / "Don't jinx it."); Mira takes
  Igan's order at the table, takes the tray from the bar, carries it across the room (walk_tray), serves; bar banter
  "Order up, Bram!" / "Here you go, Mira."; Igan drinks (`sit_drink`), toasts; Elyra orders, drinks, plays lute;
  Bram juggles, crowd listens/claps/applauds; Igan stirs the stew and returns; second round starts.
- **Verification**: `node tools/test-living.cjs` 8/8 (routine test now checks activity labels `minding the bar`,
  `serving ...`, guest life labels, allows guests seated/stepping out of bench cells; fire tests accept any
  fireFirst/fireOther bark; fight-club cycle window 27 s) — fire + fight club + steering + reflexes all still pass.
  `node --test test/*.test.js` 46/46; `mobile_interact.mjs` 23/23; `living_ui.mjs` (Lab buttons/venues/reset/game
  FIRE + hotspots) no console errors. Phone 390×844: 33,636 splats / 640×360 low, 60 fps & 0 long frames in center,
  living routine, fire ×2, club call, club round. Desktop `probe_deskperf.mjs`: 480/480 frames 60 fps, 0 long
  frames in Lab center. `living_probe.mjs life|show` screenshots show seated guests, tray-carrying waitress,
  bubbles above speakers (no clipping/overlap), Bram visible behind the bar, music/juggling beats.

## 7. LLM-mind body pass — M0 (directives-only embodiment, percepts, reflexes, idle/gaze, checkpoint)

Implements milestone **M0** of `docs/AGENT_ARCHITECTURE_V2.md`: the living sim is split into an LLM "mind" layer (later)
and a 60 fps "body" layer (this pass). In `brainMode: 'llm' | 'mock'` the utility routine is disabled and the body only
executes directives, runs survival reflexes, produces percepts and plays procedural body-language. `offline` stays the
default and is byte-identical to the previous utility demo (event stream + snapshot with the same seed match HEAD).

### Files
- `public/scene/living.js`
  - `createSim({ brainMode, seed, actions })` — `brainMode` default `'offline'`; `sim.brainMode`, `sim.setBrainMode(mode)`,
    `sim.getBrainMode()`. Switching mode drops all running plans (no utility plan survives into llm/mock and vice versa).
  - **Action catalog / ActionDescriptor** (`EGLiving.describeActions(defs)`): built from the 82 cast actions + composed scene
    actions, **91 descriptors** total (`sit_talk/listen/laugh/drink/toast/clap/think`, `walk_tray`, `judge`). Fields:
    `{ id, label, category, kind: 'loop'|'oneshot'|'pose'|'gait', defaultDur, props[], posture[], moves, upperBodyOnly, synonyms[] }`.
    `sim.catalog = { list, byId }`; `observeForMind(id).availableActions` filters by posture (seated → `sit_*` + sitting-safe
    upper-body actions, standing → 75 ids, gaits excluded from `act`).
  - **Motor Interpreter / Validator** — `sim.perform(actorId, program, opts?)` compiles a semantic `MotorProgram` into internal
    steps and returns `{ ok, planId }` or `{ ok:false, code, step?, op? }`. Ops: `go_to {anchor|zone|actor|point|x,z, speed, run, gait, face, dist}`,
    `face`, `act {action, dur?, hold?, until?, face?}`, `emote {name, target?}`, `set_posture {posture: stand|sit|kneel|crouch|lean, face?, anchor?}`,
    `say {text, target?, volume?: whisper|public|shout}` (≤ 40 words/260 chars, plays `talk`/`sit_talk` for `max(1.2, words/2.6)` s),
    `hold {dur?, until?}`, `wait`, `follow {actor, mode: shadow|escort|hunt, dist?, run?}`, `hide {spot?}`, `leave {exit}`,
    `attack {target, style?, dur?}`, `defend {target?, dur?}`, `flee {to?}`, `use_item / take_item / give_item {itemId|item|prop, use?, target?/to?}`, `stop`.
    Reject codes: `unknown_op, unknown_action, unknown_gait, unknown_anchor, unknown_actor, unknown_target, unknown_posture,
    missing_target, missing_item, empty_say, empty_program, prop_missing, anchor_busy, unreachable, no_path, bad_ttl, lower_priority,
    reflex_active, actor_outside, actor_dead`. Compile errors push a `proprio` refusal percept (`data.refused`, `data.code`) + `motor.rejected` event.
    Program options: `{ intent, label, priority (default 4, 0..12), ttl, interruptible, planId, sourceBeat, reflexHold }`.
  - **Plan lifecycle**: priorities (routine/steer-soft 2–4, directives 4–6, hard steer 8, reflex evac/dodge + P10 override 10); a lower
    priority directive is rejected (`lower_priority`), a higher one preempts (old managed plan gets `motor.result ok:false code:'preempted'`).
    `ttl` fails a plan with `code:'ttl'`; `sim.stop(actorId, planId?)` → `motor.result code:'stopped'`. Managed plans emit
    `{ type:'motor.result', actor, planId, intent, ok, code, label }`, write `agent.lastResult`, and push a `proprio` percept
    ("You finished: …" / "You could not finish: … (code)"). `sim.playOverlay(actorId, action, dur, kind)`.
    Step types added to the executor: `speech`, `hold`, `follow`, `emote/overlay`, `leave` (expands via `routeChoice` → `goto`/`jump`/`exit`), `stop`.
  - **Perception** (all modes, cheap): `pushPercept(actor, p)` ring buffer (40/actor, monotonic `sim.perceptSeq`), `selfPercept`, `perceiveSpeech`
    (whisper: target only; public: ≤ 4.8 m or addressed; shout: ≤ 9.5 m; `salience` 0.6 / 0.85 / 0.95 when addressed; `data { text, volume, target, addressed, action:'say' }`),
    `perceiveToWitnesses` (object ignite sight 0.75, bursts sound, actor.escape sight 0.85). All `say` emitters go through `emitSay`.
    Sight (`inSight`): range 9 m, smoke > 0.14 shrinks to `max(2.5, 9 − smoke·11)`, night ≤ 5.5 m, LOS via `nav.lineFree`, < 2.4 m always visible,
    `hidden`/`dead`/`outside` excluded. `sim.observeForMind(actorId, sinceSeq)` → `{ actor, self{ id,name,role,zone,posture,action,walking,speed,gait,holding,body{energy,breath,pain,intoxication,adrenaline,fear,temperature},activePlan,lastResult,overlay,hidden,down,outside,x,z,yaw }, scene{ venue,timeOfDay,weather,smoke,fire{active,level,smoke,burntOut,burning[],burnt[]},visible[],exits,doorBlocked,anchors[] }, percepts[sinceSeq+], lastSeq, availableVerbs[18], availableActions[] }`.
    `sim.setPlayer({x,z,active,name})` — player proxy for sight/gaze/targets (`actor:'player'`, `go_to actor:'player'`); `sim.setActorFlag(id,'hidden'|'dead'|'on')`, `sim.giveItem(id,item,on)`.
  - **Reflexes (llm/mock)** — `reflexTick` (10 Hz) + `sim.stimulus`:
    fire notice → self `sight` percept with `data.fire` salience 1.0 + `idle_look` startle overlay (`pause:true`, 0.55–0.9 s freezes the current step) + `actor.notice`/`reflex` events, **no template barks**;
    self-preservation evac at `knownFire && fear > 0.42` → priority-10 `reflex:true` plan `'escape'` (existing routeChoice door/window), overridable by a P≥10 directive which opens a 2.5 s `reflexHoldUntil` window (lower priorities get `reflex_active`);
    `stimulus shake|impact` → `tense` overlay `kind:'flinch'` `pause:true` 0.35–0.55 s + percept + `reflex` event (plan resumes after; offline keeps old startle plan);
    `chandelier_fall` → within 2.6 m priority-10 `reflex:dodge` plan (run out + crouch) + percept; others < 9 m get a sound percept;
    `flinch|startle {actor?, by?, dur?}`, `recoil|burn {actor, x?, z?, pain?}` (steps back 0.55 m, `pain`, `stagger` overlay, thermal percept),
    `guard {actor, by?}`, `voice|turn`, `cough`, `say {actor, text, volume?, target?}` (percept-only in llm/mock; offline keeps listen reaction);
    `sensoryTick` (llm/mock): smoke ≥ 0.22 → periodic `cough` overlay (`tense`) + percept (`reflex:'cough'`), skipped while escaping.
  - **Body physics + idle/gaze layer** — `agent.body` (DEFAULT_BODY), `agent.motionStyle` (`gaitSpeed, gestureScale, postureBias, idleSet`),
    `sim.setBodyMood(id, patch[+fear])`, `sim.setMotionStyle(id, style)`. `updateBody` runs every frame: walking drains energy (fast/running more),
    breath/adrenaline/fearBody follow speed/fear/pain, pain/intoxication decay, temperature tends to hearth/weather; in llm/mock also:
    gaze (active face target → recent speaker in sight → player in sight → random visible actor / random ±25° look-off, updated every 0.8–2.2 s),
    idle micro-gestures when truly idle/holding (upper-body actions from `IDLE_SETS[idleSet]`: default/nervous/cheerful/noble/tired/barista; mood overrides fear→shiver/tense, pain→tense, low energy→yawn/stretch) as `kind:'idle'` overlays every 5–14 s.
    `buildSpeed` scales locomotion by `gaitSpeed · (1 − 0.35·pain) · (0.82 + 0.18·energy) · (intox>0.4 ? 0.88 : 1)` (clamped 0.45–1.4) — modulation only, never a goal.
  - **`sim.choreo`** (llm/mock): overlay with `pause` → `mode = overlay.action`, `walking:false`; non-pause overlay & not walking → `mode = overlay.action`;
    idle-like modes not already facing a step target → yaw + clamped gaze offset (`±24° · 0.85`). Offline path unchanged.
  - **Digest & checkpoint**: `sim.digest()` → `{ v:1, time, venue, brainMode, fire{active,level,smoke,burntOut,burning[],burnt[]}, actors[{id,name,present,active,outside,zone,activity,action,posture,intent,state,fear}], activeScene, notable[≤12], liveBeats[] }`
    (`sim.drainNotable()`); `sim.getCheckpoint()` → `{ v:1, venue, time, fire, objects{id:{state,t}}, pending{id,in}, soot{}, actors{ id:{ active,present,outside,x,z,yaw,mode,fear,knownFire,body,hidden,dead,items,plan?{intent,label,priority,ttl,interruptible,stepIndex,elapsed,program} } } }` (≤ ~8 KB);
    `sim.applyCheckpoint(cp)` resets the scene, restores objects (burning/charred + spreads/burstIdx), pending ignitions, soot, fire flags, nav, actors, re-compiles managed plans at `startAt` with remaining `ttl`, gives present actors a fresh `noticeAt` if the room is still burning; rejects non-v1. Invalid checkpoints ignored.
  - `sim.activeActors()`/`observe()`/`snapshot()` extended with `brainMode, action, overlay, body, hidden, dead, plan.priority/planId`; `activityOf` uses the directive label.
- `public/scene/cast.js`
  - `W.model = { play(id, action, {dur, blend}), overlay(id, action, dur), clear(id?), active(id) }` — timed stage-level rig action overlay
    (`state.cfg.modelOverlays`, consumed by the pose loop: `desired = walking ? gait : (modelOverlay || mode || 'idle')`, auto-clears after `dur`, crossfades like any action).
- `public/scene/tavern-stage.js`
  - `ensureSim` unchanged (living builds the catalog from `DEFAULT_ACTIONS`). `syncSimToStage` feeds `sim.setPlayer({ active: game tavern && !lab, x:0.4, z:3.0 })` every frame.
  - **SpeechQueue hook**: `speechEnqueue(ev)` replaces the inline `say` branch / `showBark`: Lab bubbles dedupe identical lines from the same actor within 1.2 s, one bubble per actor, max 4 (Lab) / 5 (game barks); `speechQueueState()`.
  - API additions on `window.EGTavernStage`: `simBrainMode, simSetBrainMode, simPerform, simStop, simObserveMind, simDigest, simCheckpoint, simApplyCheckpoint, simSetBody, simMotionStyle, simPlayOverlay, simSetPlayer, simSetFlag, simGiveItem, modelPlay, modelOverlay, modelClear, describeActions, speechQueue`.
    Lab UI is unchanged in M0; drive the body from the console: `EGTavernStage.simSetBrainMode('llm')`, `EGTavernStage.simPerform('mira', { intent, priority, ttl, steps:[…] })`.

### Tests & verification (M0)
- `tools/test-living.cjs` — **8/8** offline scenarios unchanged (plus event stream + snapshot equality vs HEAD `7b74cb6` checked with the same seeds, both quiet and fire).
- `tools/test-mind.cjs` — **17/17** new body tests: catalog/posture availability, llm/mock no-utility (30 s idle, no plans/moves/say; mode switches),
  full `perform` program (go_to anchor + say + act + go_to zone + hold → `motor.result`), validator reject codes + refusal percepts + `giveItem`,
  priority/preempt/force/stop, ttl, anchor reservations & zone pick, follow (player moves → re-path; `go_to actor`), speech ranges (public/whisper/shout) & incremental percepts,
  fairness (hidden, smoke-shrunk sight, no digest/secret fields), flinch pause+resume, chandelier dodge (P6 rejected `reflex_active`, P10 override window), fire reflex in llm mode
  (notice percept, no template barks, evacuation, all escape), verbs (emote overlay/hide/attack/defend/flee/leave), body speed modulation + energy/adrenaline + idle fidgets + gaze yaw,
  digest + checkpoint/resume (burning scene, pending ignitions, running plan, burn-out parity after resume).
- Browser probe `mind_probe.mjs` (temp harness, Chrome headless `--mute-audio`, Lab ambient): `llm` idle 6 s → only idle fidgets (`listen`, `think`) at start spots, 60 fps;
  `simPerform` Mira (`walk_tray` → greet Igan bubble → serve → `emote:nod` → `go_to zone:bar_front` → `work`) completes with `motor.result ok`, modes `walk:walk_tray, talk, serve, emote:nod, work`;
  in-page percept→`simPerform` loop: Mira shouts "Bram! …" → Bram's percept `sound: Mira shouts…` → replies "Coming right up, Mira." → pours; `modelPlay('elyra','juggle',1.6)` renders and auto-clears, `simPlayOverlay('igan','laugh')`;
  shake → all four `flinch:tense` for a beat; fire in llm mode → no bubbles/barks, all four `escape`, then reset + `offline` resumes routine; **errors none**, fps 60, splats 144,989.
- Existing harnesses re-run after the change: `node --test test/*.test.js` 46/46; `mobile_interact.mjs` 23/23 (no console errors);
  `living_ui.mjs` (Lab buttons/venues/reset, game FIRE + barks) no console errors; desktop `probe_deskperf.mjs` 480/480 frames 60 fps, 0 long frames, 1280×720 native, 144,989 splats;
  phone `living_mobile.mjs` 33,636 splats / 640×360 low / 60 fps / 0 long frames in center, living routine, fire ×2, club call, club round; errors none.

### Behaviour notes / gotchas
- In `llm/mock` nobody starts plans, says lines, or chooses rooms on their own — only `perform` directives, reflexes (`reflex:dodge`, `escape`, `trapped`), and overlays.
  Fire notice sets `fear = 0.46 > 0.42`, so the evacuation reflex triggers on the next 10 Hz tick while the startle overlay still pauses motion for 0.55–0.9 s
  (same visible result as the offline startle beat); a P≥10 directive within `reflexHoldUntil` can override evacuation, after which the reflex may fire again when the hold expires.
- `say` directives are emitted as `{ type:'say', kind:'speech', volume, target, channel:'live' }` and also feed `perceiveSpeech`; `sim.stimulus({type:'say'})` only feeds percepts (the stage/cue owns its own bubble) so turn cues never double-bubble.
- The player proxy is only visible to `observeForMind`/gaze when `setPlayer({active:true})`; the stage activates it during game tavern scenes.
- Checkpoint never stores splat/palette/bone data; the stage restores soot/palette/burn from `state.scene`/`checkpoint` (wiring into `/api/turn` + resume is M3/M4).
- Next (M1): `public/scene/mock-mind.js`, `public/scene/mind.js` scheduler (wakeups P0–P5, deadlines, coalescing, stale drop, budgets), Lab `Mind mode` switch + Mind Inspector.

## 8. Story core prototype S0 + inventory of existing location assets

Feature: **unique detective cases for the LLM-mind simulation** (`docs/STORY_CORE_V2.md`).

### Existing locations found (before prototyping the rest)
- **Tavern interior (ready, v2 diorama + living sim):** `examples/elderglen-v2/public/scene/tavern.js`, `tavern-stage.js`, `living.js`, `cast.js`.
- **Village square (preliminary, legacy Ink Studio scene):** `examples/elderglen/square.js` (`EGMakeSquare`, scene `village_square`, 7 hotspots: `goto_tavern`, `goto_stables`, `goto_herbalist`, `goto_castle`, `goto_forest`, `well`, `stalls`), preview `docs/previews/village-square.png`, reference `.claude/skills/ink-studio-pixel-3d/references/square.reference.js`. Doubles as the exterior hub for the tavern and the stables.
- **Castle exterior (exists in the `castle` worktree, not in `main`):** `D:\eg\end-of-eg-castle\examples\elderglen\castle.js` + `keep-paint.js` (branch `feat/castle-exterior`), previews `castle-720p.png`, `castle-awake-720p.png`.
- **Herbalist hut exterior (exists in the `castle` worktree, not in `main`):** `herbalist.js` + `hut-paint.js` (branches `feat/heartwood-v19`, `feat/herbalist-mere-v7`), previews `herbalist-720p.png`, `herbalist-scene-app.png`.
- **Still to prototype (S1):** `stables_in` (barn/yard), `hut_in` (hearth/shelves), `castle_in` (great hall/solar/stair), `forest` (path/clearing/mere bank). Eight spaces total; see `EGStoryCore.SPACES` and `SPACES_BY_LOCATION`.
- Legacy 256×256 location icons (UI/map): `examples/elderglen/assets/locations/*.png`. Cast looks for all 24 characters already exist in `cast.js` (`LOOKS`, `ALL_IDS`); the live sim currently runs only `mira, bram, igan, elyra` (`SIM_IDS` in `tavern-stage.js`).

### `public/scene/story-core.js` (pure module, browser `EGStoryCore` + Node)
- Kernel-compatible draws: `skeletonDraw(seed)` uses the same `rngFor(seed,'skeleton','world')` order (killer → frame → victim) and `clueLayout(seed)` as `engine/world.js` (seed 12345 → Mira / Bram / Willa Ash with the same 9 clue locations).
- `generateCase(seed)` → case constellation (JSON ≤ ~25 KB): `truth`, `murder` site (place + space), `source` (who held the missing means), `witness` + `witness2` (saw / why silent / breaking point), `frameSetup` (planted lead), 1–2 `layers` of 7 (ledger/writ, Lady's letters, Igan's debt, Mira's road, rebel pledge, old pact, wyrm), `magic` (+ `omenClue o1` only lore-aware actors can read), 9 clue passports (`c1–c3` definitive implicate killer, `c4` implicates the frame, `c5–c6` generic false leads, `c7–c9` layer hooks; physical flags burnable/stealable/plantable), cast sheets (secret/alibi/knows/tells/breakingPoint) for 6 core + 18 extra profiles, and `gates` for the 8 spaces (locked `hut_in` ward, locked `castle_in` guards, night-locked `forest`; per-seed methods: offering/invite/stealth/night/token, report/lady_invite/service/summons-or-disguise, daylight/elyra_token/forest_bond).
- `checkCase(cs)` invariants (tamper-proof), `varietyReport(cases)`, `caseSummary(cs)`.
- Variety measured on 300 seeds (`i*7919+13`): all 5 killers, all 6 frames, 10 sources, 12 sites, 17 witnesses, 21 layer pairs, 16 gate variants, **299 unique combos / 300**, 0 check failures. `tools/test-story.cjs` — **10/10**.
- Docs: `docs/STORY_CORE_V2.md` (thesis, inventory, spaces/gates, constellation schema, clue/character passports, old magic, testimony/pressure, Director v2, endings, playtest protocol, state contracts, S0–S6 milestones, risks).
- Next: S1 location prototypes + `setLocation` stage registry; S2 village cast (Lord, Lady, guards, spies) in the living sim; S3 kernel wiring (`state.case/gates/testimony`, physical clues, burning evidence); S4 magic; S5 Director v2 scenes; S6 playtests.

## 9. S1 — location stage: all six village locations in the v2 diorama (`spaces.js`, `square.js`, `tavern-stage.js`)

Feature: every kernel location now has a v2 space and the stage switches worlds by `view.player.location`.

### Files
- `public/scene/spaces.js` (new, classic script → `window.EGMakeSpace(name, kit, G)` + `EGMakeSpace.META`): minimal splat prototypes for the four spaces that had no art yet, built with the same Ink kit as `tavern.js` (`K.box/ball/tube`, `{r:[…]}` ramps, `S.lights.push`, `B.finish` with pixel look):
  - `stables` → `stables_in` (barn: floor + straw, planked back wall, beams, two stall partitions, horse, hay, trough with water, saddle on the rail, two lanterns + lights, barrels/crates/pitchfork, roof slab);
  - `forest` → `forest` (moonlit path stones, 12 trunk+canopy trees, bushes/grass tufts/reeds, black mere with moon glints, glowing rune stone, fireflies, cool light rig);
  - `hut_in` → `hut_in` (herbalist interior: plank floor + rug, mossy back wall, beams, hearth + chimney + cauldron with green simmer, 3 shelves × 8 jars, hanging herb bundles, work table with mortar/bottles/candles, stool, door slab, broom, 3 warm lights);
  - `castle_in` → `castle_in` (keep hall: stone floor + runner, tall walls, 4 columns, dais + throne with gold finials, crimson banners with emblems, long table + benches + candles, 2 braziers with fire, iron chandelier ring, 3 lights).
  - Authored density `RS = 0.5`; `opts.spacing` multiplies all res (stage passes 1.55 on phones → ~2.4× fewer splats). `S.pixelSize(44)`.
- `public/scene/square.js` (new, port of legacy `examples/elderglen/square.js` → `EGMakeSquare`, scene `village_square`, 7 hotspots). v2 difference: a `SPACING` splat-budget wrapper (default `opts.spacing`, stage passes 4.4 desktop / 6.8 phone) on `box/ball/lathe/tube/torus` **and** on the object-style sculpt builders `pine/canopy/barrel/crate/facet` (they carry their own `res`; without wrapping them the square stayed at ~700k splats and `S.bake()` took ~11 s). At spacing 4.4: **46,477 splats, build ~2.0–2.5 s, 60 fps** (was 699,529 splats / 23.7 s at legacy density).
- `public/scene/tavern-stage.js`:
  - `STAGE_LOCS` registry: `tavern→tavern_in (EGMakeTavern)`, `village_square→square`, `stables→stables_in`, `forest→forest`, `herbalist_shack→hut_in`, `lord_castle→castle_in`; `spacing` for the square; lazy scripts `/scene/square.js` / `/scene/spaces.js`.
  - `ensureLocationWorld(loc)` (shows loading, waits two rAF, loads scene scripts, **ensures the shared renderer exists** via `ensureStageRenderer()` — needed when the first shown location is not the tavern, otherwise the loop runs with `S.renderer === null` and the canvas stays black), `makeSpaceWorld(loc)` (caches `{scene, world}` in `spaceCache`, passes `{actors: [], spacing}`), `applyLocationWorld(loc)` (swaps `S.world`/`spaceScene`/`spaceLoc`/`worldCount`; tavern world stays `S.mainWorld` with `mainWorldCount`), `setupSpaceGameScene` (clears overrides/directs no actors, camera home from `world.cam`), `showLocationDebug(loc)` (reveals rig + `tavern-live` wrap, builds the space, starts the loop; used by probes/tests).
  - `syncGame(view)`: maps `view.player.location` → space; `S.game.{loc, shown}`; tavern keeps `setupGameScene`, spaces call `applyLocationWorld` + `setupSpaceGameScene` + `hideLoading`; `applyVisual` runs for any shown space; `isTavernActive()` now means "any stage location is shown" (app's `stageActive()`), so the diorama replaces the CSS backdrop in every location; speech without char hotspots stacks along the left edge until S2 adds actors. `loopWanted()` includes `previewLoc` and `game.shown`.
  - Tavern-only systems stay pinned to `S.world === S.mainWorld`: `syncSimToStage` in `tick`, `sim.setTimeOfDay/setWeather` in `applyVisual`, `gameHomeCam/clampGameCam` phone overrides, Lab (`openLab` swaps back to `mainWorld`; `closeLab` calls `syncGame(S.game.view)` so it returns to whatever location the game is in). Non-tavern worlds are plain `B.finish` worlds (`stageFx` without `chand`, `getHotspots` from `META`, no atlas/livingScene).
  - New API: `space()`, `locations()`, `showLocation(loc)`; `debug()` adds `loc`, `space`, `preview`, `cachedSpaces`, `game.shown`.

### Verification (desktop 1280×800 headless Chrome `--mute-audio`, phone 390×844 DPR3 emulation)
- `spaces_probe.mjs` (temp harness): `tavern 144,989 splats / 4.7 s (incl. 15 MB ink bundle), 60 fps` · `village_square 46,477 / 2.0–2.5 s, 60 fps` · `stables 68,390 / 1.1 s, 60 fps` · `forest 85,348 / 1.2 s, 60 fps` · `herbalist_shack (hut_in) 47,349 / 0.7 s, 60 fps` · `lord_castle (castle_in) 63,284 / 0.8 s, 60 fps`; **errors none**. Phone: 22,727 / 28,792 / 38,018 / 20,861 / 26,764 splats, 0.35–1.7 s, 60 fps, errors none. Screenshots in `…/Temp/opencode/shots/spaces/space_<loc>.png`.
- Regressions after the change: `living_ui.mjs` (Lab + game FIRE + barks) errors none; `mind_probe.mjs` (M0 body/LLM loop in Lab) errors none, 60 fps; `mobile_interact.mjs` 23/23; `living_mobile.mjs` 33,636 splats / 60 fps / 0 long frames, errors none; `probe_deskperf.mjs` 480/480 frames 60 fps, 0 long frames; kernel 46/46, `test-mind` 17/17, `test-story` 10/10, `test-living` 8/8.
- Not yet: `castle_ext` / `hut_ext` (from the `castle` worktree branches) are not merged into `main`; `herbalist_shack` and `lord_castle` currently open straight into `hut_in` / `castle_in`. No actors inside the non-tavern spaces yet (S2: village cast + per-location `choreo`, hotspots, speech bubbles).

## 10. S2 village cast in the spaces + S3/S4 story runtime reference + S6 headless playtests

### S2 — actors in non-tavern locations (`spaces.js`, `square.js`, `tavern-stage.js`)
- `spaces.js` `buildSpace` now sculpts a cast when `opts.actors` is given: Mira & Bram as imported ink meshes (`G.sculptInkMark` + `G.makeInkActor`), everyone else with `G.sculptPerson` at authored density (`RF` temporarily set to `EGGraphics.detailScale()` so the coarse `spacing` wrapper does not blur people). Tag order mirrors tavern: `KIT.deform.tags(S)` before `S.bake()`. Then `G.attachCast(W, KIT, tags, { playerSpot, choreo, objects: hotspots, rigs: G.INK_RIGS, inkActors }, opts)` with a simple per-space `choreo`: the k-th present actor stands on `META[id].spots[k]` (`def.spots`), idle. `W.getHotspots()` now includes `kind:'char'` entries (speech bubbles anchor to them).
- `square.js` port: `spacingOn` flag disables the splat-spacing wrapper while the cast is sculpted; tag collection moved before `S.bake()` (v2 requirement). Legacy square already had 9 cast spots (`V2`) and objects.
- `tavern-stage.js`: `STAGE_LOCS[loc].cast` lists who can appear in each space — square: mira, bram, igan, elyra, guard_adder, spy_red, lord_harmon, lady_harmon; stables: igan, mira, bram, elyra, hand_haystack, guard_adder; forest: elyra, igan, mira, bram, guard_adder, spy_red; hut: elyra, igan, mira, bram, guard_adder; keep: lord_harmon, lady_harmon, guard_cobra, guard_viper, guard_mamba, spy_red, elyra, mira. `makeSpaceWorld` builds with that cast; `refreshSpaceActors(loc)` directs exactly the characters whose `view.characters` entry is `alive && location === loc && !hidden` (called from `setupSpaceGameScene` on every `syncGame`); `showLocation(loc, castIds?)` can preview chosen actors.
- Measured (desktop): square 57,254 splats / 3.6 s, stables 75,242 / 2.5 s, forest 92,324 / 2.1 s, hut 52,732 / 1.5 s, keep 76,031 / 1.4 s — all 60 fps, errors none. Phone (390×844 DPR3): stables 35,644 / 1.9 s, keep 39,511 / 0.9 s, 60 fps, errors none. Screenshots show Mira (ink mesh), Igan, Haystack in the barn; the Harmons + guard captain + gate guard in the great hall; Mira, Bram, a guard and Lord Harmon on the square in front of the Ram.

### S3/S4 reference semantics — `public/scene/story-runtime.js` (`EGStoryRuntime`)
Pure deterministic referee over `EGStoryCore.generateCase(seed)` (kept in our files because `engine/*` is the kernel author's uncommitted tree). Implements the rules the real kernel should adopt:
- `createRun(seed, opts)` → run state (turn/time/coins/items/trust/favor/paid/threat/presented/broken/cleared/gatesOpen/cluesFound/omenFound/heat/confession/truthTold/verdict/log); `rng(run, …)=rngFor(seed,'run',turn,…)`; every meaningful action costs turns (search/gate/favor/acquire/socialize/threaten/report/omen/accuse = 1; ask/present/pay = 0).
- **Gates**: `isAccessible(run, space, time)` — open ground: tavern_in, square, stables_in, hut_ext, castle_ext; hut_in/castle_in need `gatesOpen`; forest needs day or an opened method. `tryGate(run, space, method)` checks `trust/standing/favor/item/check/layer/timeOfDay`; `check` rolls d100 (`DIFF[standard 0.65, hard 0.45] + skill·0.05`), failure → `heat +1` (`exposed` at heat ≥ 6 → unsolved). `acquire`: forest_herb/rowan_twig (day forest, 1 turn), spy_cloak (pay spy_red 6 coins or 50% steal → heat), coin (2 turns of work); `reportToCaptain` needs ≥1 clue → grants `guard_cobra:report` + standing; `socialize` +0.15 trust/turn; `doFavor(npc, what)`; `pay(npc, coins)`; `threaten` +0.4 threat −0.2 trust +0.5 heat; `setTime(day|night)`.
- **Clues**: `searchLocation(run, loc)` rolls d100 ≤ 65 (standard Observation) once per turn, finds up to two unfound clues in that kernel location whose `space` is accessible (interior clues in hut_in/castle_in stay hidden until the gate is open), retries allowed; `readOmen` requires a magic-active case + access to the omen place + lore (Elyra trust ≥ 0.25 or forest_bond); omen is tracked separately and treated as evidence.
- **Breaking points**: `checkBreaking` — witness breaks by its own `breaksBy` (`trust ≥ v`, `evidence` clue found, `favor` done, `threat ≥ v`, `paid ≥ v`, `lore` = omen read); non-killer source holder breaks with c2 or trust ≥ 0.4; frame is `cleared` when c4 + a real trace are in hand and presented; killer confesses (`truthTold`) only when all three traces c1+c2+c3 are found **and** presented to the killer **and** a witness has spoken. `ask` returns alibi/lie before breaking, truth after (killer names victim + motive + method; witness what they saw; source holder what went missing; frame that they were set up).
- **Accusation**: `accuse(run, target)` needs 4 found base clues — or 2 when `truthTold` (confession shortcut); accusing the killer → `solved` (`evidence` / `confession_and_evidence`); a false accusation → heat +1, trust −0.3, second false accusation → `unsolved:false_accusations`; turn > 50 → `unsolved:time`.
- **Player strategies** for headless playtests: `lawman` (searches, reports, brings a herb, presses by evidence/trust), `whisperer` (befriends Elyra & the Lady, seeks the confession route), `marauder` (cloak/disguise/summons, night/stealth/token, payments/threats).

### S6 headless playtests — `tools/playtest-story.cjs` (8/8)
`playMatrix(seeds × strategies)` + `playtestReport`: 40 seeds × 3 styles = **120 runs: 120 solved** (`evidence` 79, `confession_and_evidence` 41), **50 distinct solution routes**, gate methods used: `castle_in:report 50, lady_invite 40, summons 23, disguise 7; hut_in:offering 46, invite 40, night 24, stealth 8, token 2`; gate routes differ across styles on 40/40 seeds, clue sets differ on 39/40, endings differ on 7/40. Seed 12345: lawman → keep via `report`, hut via `offering`, confession; whisperer → `invite` + `lady_invite`, solved by evidence; marauder → `summons` + `stealth`, confession. Tests also cover determinism, gate enforcement/stealth heat, interior clues behind gates, witness triggers, killer confession prerequisites, accusation thresholds/confession shortcut/false accusations/exposure, omen magic & spirit witness, and the seed 12345 three-route example.
- What is NOT done here: wiring these rules into `engine/*` (`commit.js` MOVE/SEARCH/ACCUSE/CONFESS, `rules.js`, `turn.js`, `/api/*`) — those files are uncommitted work owned by another agent; `story-runtime.js` is the ready reference/adoption spec. `castle_ext`/`hut_ext` still await the branch merge. Live LLM playtests wait for the kernel wiring + mind scheduler (M1+).


## 11. S1 tail — first-person vista exteriors: the Black Keep and Elyra's hut (castle_ext / hut_ext)

The two art-branch exteriors are now in `examples/elderglen-v2/public/scene/`: `castle.js` + `keep-paint.js` (Black Keep, 127,644 splats, build ~10.5–12.5 s) and `herbalist.js` + `hut-paint.js` (Heartwood v20 mossy hut, 102,391 splats, build ~5.2 s). Both are authored on a native 640×360 art grid with a first-person camera (`W.fpCam(yaw, pitch)`, `W.lookLimits`, `W.homePitch`, `W.eye`), no cast, `W.getHotspots = () => []`.

### Integration (`tavern-stage.js`)
- `STAGE_LOCS`: primary space is the exterior — `lord_castle → castle_ext` (`builder:'castle'`), `herbalist_shack → hut_ext` (`builder:'herbalist'`); interiors moved to `subs: { castle_in | hut_in }` (built by `spaces.js` with cast). `spaceCache` is keyed by `spaceId`; `spaceEntry(loc, spaceId)` resolves primary/sub; `spaceScriptReady`/`ensureSpaceScript` load `keep-paint.js` before `castle.js` and `hut-paint.js` before `herbalist.js` (classic scripts, `window.EGMakeCastle`/`EGMakeHerbalist` + `KeepPaint`/`HutPaint`). `makeSpaceWorld` copies `scene.artWidth/artHeight` onto the world.
- `syncGame(view)`: `S.game.space` resets to `null` on a fresh visit/session (→ exterior); `curSpace()` picks the cached world; lazy build via `ensureLocationWorld(loc, space)`.
- `enterSpace(spaceId)` (API + visual cue `{ type:'SPACE', space }`): switches between exterior and interior of the current location only; rejects spaces of other locations; updates `S.world` via `applyLocationWorld(loc, spaceId)`, refreshes cast/camera, reveals canvas.
- `computeRenderCam`: when the current world has `fpCam`, returns `w.fpCam(clamp(yaw, ±lookLimits.yaw), clamp(pitch, lookLimits.minPitch..maxPitch))` (drift/shake offsets included) instead of the orbit camera. `clampGameCam`/`gameHomeCam` already skip non-tavern worlds.
- Render loop: vista worlds render on their authored art grid — `width: world.artWidth, height: world.artHeight` (640×360) with `outputWidth/Height` = `pixelTarget()` (1280×720 desktop, 640×360 phone); the renderer upscales to the canvas.
- Debug API: `showLocation(loc, castIds, spaceId?)`, `locations()` now lists subs too, `enterSpace(spaceId)`.

### Why the castle rendered as just the moon + serpent (root cause, important)
`trimInkStudioShaders()` in `tavern-stage.js` had a "featureless splat fragment" stub: it replaced the shared splat vertex shader with `gl_Position = vec4(2.0)` and the fragment with `vec4(0.0)` for the eager unscoped splat program, on the assumption that v2 worlds always use the owner/pattern variant. The tavern does — the legacy vista scenes do NOT: `castle.js`/`herbalist.js` splats (castle walls, towers, hut arch, owl perch) are drawn through the featureless splat program, so they vanished while the emissive/light-shaped layers (moon, violet aura halo, serpent head) still drew. Fix: removed the featureless-program stub entirely (kept the cleanup-resolve stub and the patterned-resolve keyCalc trim). Cost: the featureless splat program links for real again (~1 s cold start); tavern rendering is unchanged.
- Also beware: after the first fix attempt the camera `fov` was dropped from `ropts.camera` in `debug()`/render options — `view.fov` must be forwarded (`...(view.fov != null ? { fov: view.fov } : {})`), otherwise fp scenes render at the wrong FOV.

### Second root cause: the tavern 2D FX overlay painted a huge orange blotch over the keep
`renderFxOverlay(dt, view)` draws the tavern's additive warm light pools (hearth, chandelier, lamps, moon), particles, weather, grade veil and vignette onto the 2D fx canvas using tavern world-space projection. It ran for every shown location, so on the castle it projected the hearth glow far left as a giant orange haze (and washed the hut's water warm). Fix in `tick`: the overlay and `applyCanvasFilter()` run only when `S.world === S.mainWorld` (tavern / Lab); for all other spaces the fx canvas is cleared once (`S.fxWasDrawn`) and the CSS filter reset — legacy spaces carry their own baked lighting. Tavern visuals are unchanged (`living_ui`, `probe_deskperf` green).

### Verification
- `ext_probe.mjs` (headless Chrome `--mute-audio`, desktop 1280×800): `lord_castle` 127,644 splats / 10.4–12.5 s / 60 fps · `castle_in` 76,031 / 1.5 s · `herbalist_shack` 102,391 / 5.2 s / 60 fps · `hut_in` 52,732 / 1.5 s; `enterSpace('castle_in')` true, cross-location `enterSpace('hut_in')` false, `enterSpace('hut_in')` true; 0 console errors. Phone emulation (390×844 DPR3, `MOBILE=1`): same splat counts for fp vistas, interiors 39,511 / 26,244, 60 fps, 0 errors.
- Visual check against the legacy app on the castle worktree server (:8787): `legacy_probe.mjs` screenshots `legacy_castle.png` / `legacy_hut.png` match v2 `ext_lord_castle.png` / `ext_herbalist_shack.png` (full keep + gate serpent + moon; owl on its arch perch, lantern, skeleton reflection, fireflies).
- Regressions: `living_ui.mjs` (errors none, 60 fps, tavern fire/barks intact), `mind_probe.mjs` (60 fps, 144,989 splats, errors none), `probe_deskperf.mjs` (480 frames, 60 fps, p99 16.8 ms, 0 long), `mobile_interact.mjs` 23/23, `living_mobile.mjs` (60 fps, 0 long, errors none), node: `test-story` 10/10, `test-mind` 17/17, `test-living` 8/8, `playtest-story` 8/8.


## 12. Playable Story Mode in the v2 client (S3/S4 gameplay on the reference referee + S5 groundwork)

While the kernel semantics live in `story-runtime.js` (engine/* belongs to the kernel author), the whole generated-case loop is now playable in the browser over the real Ink stage.

### Files
- `public/scene/story-play.js` (`EGStoryPlay`, browser + Node): pure deterministic session controller. `start(seed, opts)` → bound actions `travel, enterInterior, leaveInterior, tryGate, search, readOmen, talk, present, socialize, doFavor, pay, threaten, accuse, errand` + `snapshot()`. World model: 6 kernel locations → 8 spaces (hut/castle exteriors are primary, interiors gated); villagers stand at their homes (keep: lord/captain/gate guard/spy at `castle_ext`, lady/executioner at `castle_in`; Elyra at `hut_ext`). Search/omen are space-scoped. `aftermath()` diffs state transitions into chronicle entries; `buildEnding()` builds the full reveal (killer, motive, method, victim, planted lead, witnesses, omen, hidden layers, stats). Errands: herbs, rowan twig, spy cloak (6 coins or 50/50 steal), work shift (+4 coins), report to captain (+standing), wait for dawn/dusk. Favours map per NPC: elyra→return_charm, lord_harmon→service, guard_viper→report, rebel_rogue→pledge (fallback 'help').
- `public/scene/story-ui.js` + `story-mode.css` (`EGStoryUI`): top bar (seed/turn/coins/heat/time+loc), chronicle panel, bottom tray (travel, actions, gate panel with method pills + requirement hints, people pills with portraits & flags), NPC sheet (trust/threat/paid badges, statement + conversation, ask/socialize/favour/pay 4-5-8/threaten/accuse, present-evidence list), Casebook (case status, errands, all 9 clue passports with details only once found, testimony & omen hints, places), ending overlay with reveal + Next case/Replay/Title. Stage bridge: `EGTavernStage.showLocation(loc, castIds, space)` with a loading overlay and token to drop stale async builds.
- `public/app.js`: lazy loader (`story-core → story-runtime → story-play → story-ui`), start-screen button `#story-start-btn` inside `#story-entry` after `.start-actions`, auto-start via `/?story=1` or `/?story=<seed>`. Normal kernel/LLM flow untouched.
- `story-runtime.js`: exported `gateMethodAvailable/finish/baseFound/askTopic/ASK_TOPICS`; `searchLocation(run, loc, opts)` (`opts.space`), `readOmen(run, opts)` (`opts.loc/space`); fixed `acquire('forest_herb'|'rowan_twig')` time bug — it checked `isAccessible(run,'forest','day')` (always true) instead of `run.time`, so gathering at night never turned time to day. Interrogation topics: `ask(run, npc, topic)` supports `night` (default, unchanged), `victim`, `village`, `means`, `witness`, `self` (killer implicates the frame, layer owners leak their layer, source holders hint at the means, witnesses deny until broken then quote what they saw). Talk transcripts store the topic.
- VN dialogue card: fresh villager lines from actions outside an open NPC sheet (witness breaking on a search, confession, etc.) pop as `#st-dialog` cards with portrait, name, kicker (topic / “Witness speaks” / “Confession”) and a Continue button (click / Enter / Space / Esc); feed entries carry `seq` so only new `type:'npc'` lines are queued. Lines of the NPC whose sheet is open stay in that sheet.
- Save / continue: every action persists the whole game state (`G`) under `localStorage['eg2_story_save_v1']` via `EGStoryPlay.serialize/restore`; the start screen shows `CONTINUE STORY · #seed · turn N` (`#story-continue-btn`), which resumes the exact case, location, room, feed and conversations.
- Difficulty: the start-screen difficulty select feeds Story Mode (`forgiving`: search 80 / gate ×1.15 / 60 turns / 8 coins · `standard`: 65 / ×1.0 / 50 / 6 · `hardboiled`: 50 / ×0.8 / 40 / 5). Stored on `run.difficulty`, kept by save/restore and replays. Director-lite pressure beats on turns 10/20/30/40 and heat ≥4 are flavour-only lines in the chronicle.
- `tools/test-play.cjs` (13/13): determinism, presence, space-scoped search, gates (report/service/summons/disguise), people actions, all 6 witness breaking kinds reachable via UI-level actions, omen/lore, endings (threshold, 2 false accusations, time, exposed), 20-seed auto-playthrough using only public UI actions (20/20 solved, avg 31.9 turns, max 39/50), snapshot completeness, six interrogation topics, save/restore determinism.

### Verification
- `story_probe.mjs` (headless Chrome `--mute-audio`): desktop 1280×800 — real DOM clicks play seed 12345 end-to-end: tavern search/ask/socialise, NPC sheet, Casebook, travel tour (stables → castle_ext 127,644 splats → hut_ext → forest locked toast → wait dawn → forest), gates hut_in:offering / castle_in:service, witness Elyra broken, accuse → solved:evidence, ending overlay “Justice in Elderglen” (16 turns, 9 clues, 60 fps), `Next case` → seed 12346. Phone 390×844 DPR3 — header 68 px, tray 172 px, feed overlay toggle, no horizontal scroll (`scrollW=390`), 60 fps, 0 console errors.
- `story_resume_probe.mjs`: ?story=777 → stables, search, two topic questions to Igan → reload → “CONTINUE STORY · #777 · turn 1” → restored seed/loc/space/turn/feed/talk topics, stage on `stables_in`, 60 fps, 0 errors. Screenshots in `…\Temp\opencode\shots\story` (tavern, NPC sheet with 6 topic buttons, Casebook, castle gate panel, ending reveal, phone layout, resume).
- Regressions: `test-story` 10/10, `test-play` 12/12, `playtest-story` 8/8, `test-mind` 17/17, `test-living` 8/8, `mobile_interact` 23/23, `living_ui` / `living_mobile` / `probe_deskperf` 60 fps 0 errors.


## 13. Engine S3/S4 integration (story core in the kernel) + M1 minds (mock + real LLM)

### Engine: story core inside `engine/*` (`engine/story.js`, `test/story.test.js`, full suite 59 tests)
- `engine/story.js` (new) requires `public/scene/story-core.js` + `story-runtime.js`. `buildWorldStory(seed, config)` generates the case constellation and maps it onto the kernel skeleton (`truth.killer_id/motive/method/frame/mask`, 9 `clues` with fragment/detail/implicates + passport fields `space/place/placeLabel/physical/state/layerHook/frameLead`); `state.case` = constellation, `state.story` = `RT.createRun(seed, { case, difficulty })`. `world.createSkeleton` uses it (same seed → same killer/frame/victim/layout as before); `migrateState` builds it for legacy saves; `publicView(state).story` exposes public story state (gates + methods + hints, witnesses who spoke, omen hint/lore, coins/heat/standing/items, verdict) and never the killer/frame/hidden victim detail.
- New typed character tools (`engine/registry.js` + `engine/commit.js` + `agents/intent.js`): `GATE` {space?, method?} (auto-tries authored methods in preference order and preps item/favour/report/trust/time via `RT`), `STORY_ERRAND` {kind: forest_herb|rowan_twig|spy_cloak|coin|report|wait}, `STORY_SOCIAL` {target, act: socialize|favor|pay|threaten|present|ask, coins?, what?, clueId?, topic?}, `READ_OMEN`. Intent rules map freeform ("gather night-blooming herbs", "try to get into the hut past the ward", "read the omen", "take a shift for coin", "earn X's trust/do a favour/pay coins to X") and combine errand + gate in one sentence using the MOVE destination.
- Existing tools wired to the story referee: player `SEARCH` filters candidates by space (`hut_in`/`castle_in` hidden until the gate opens; `hut_ext`/`castle_ext` outside) and runs `RT.checkBreaking`; `GIVE_CLUE` to an NPC = `RT.present`; `ACCUSE` = `RT.accuse` (4 clues or 2 after truthTold; wrong target → heat+1, second false → pending ending false_accusations; solved → arrested + `pendingEnding` reason 'solved'); `REPORT` raises standing/captain favour; `OFFER`/`SEDUCE`/successful `HELP` raise story trust (HELP also does the favour); successful `THREATEN` raises threat; killer `CONFESS` sets run confession/truthTold. `ST.diffEvents` turns transitions into kernel events (`GATE_ATTEMPT`, `GATE_OPEN`, `HEAT`, `WITNESS_SPEAKS`, `SOURCE_SPEAKS`, `CLEARED`, `CONFESSION`, `OMEN_READ`, `STORY_VERDICT`) with `eventText` entries and ff. `turn.js` calls `ST.onTurnStart(state, slot)` (story clock day/night; forest closed at night) and `ST.afterTurn(state, pending.turn)` before the Director/ending check (pending ending for solved story cases + run.maxTurns). Character observations include `story: ST.observationForNpc(state, ch)` (case brief, gates, witnesses spoken, trust/favour, what they know/saw/are silent about).
- `test/story.test.js` (8 tests) + all previous tests pass: kernel skeleton from story-core & publicView leaks nothing; space-scoped hut search until gate; GIVE_CLUE to evidence witness → WITNESS_SPEAKS, presenting c1/c2/c3 to killer → CONFESSION + truth flags; omen needs place + gate + Elyra trust ≥0.25; accusation thresholds/false accusations/heat/pending ending/solved; errands + REPORT pass + disguise cloak; intent parser story language; afterTurn pendingEnding 'solved' and day/night forest gate + legacy migration.
- **Windows proxy gotcha (real LLM calls)**: Node's `fetch` ignores the Windows system proxy; the OpenCode gateway timed out with `UND_ERR_CONNECT_TIMEOUT` until the server re-execs itself with `NODE_USE_ENV_PROXY=1` + `HTTPS_PROXY/HTTP_PROXY=http://127.0.0.1:10809` (auto-detected from HKCU Internet Settings ProxyEnable/ProxyServer in `server.js autoProxyBoot`; the supervisor skips `server.listen` via `global.__EG_PROXY_SUPERVISOR`; `EG_NO_PROXY_AUTODETECT=1` disables).

### M1 minds (`public/scene/mind.js`, `mind.css`, `agents/mind.js`, `POST /api/mind`, `test/mind.test.js`)
- `public/scene/mind.js` (UMD: Node exports + browser `EGMind`): pure `mockDecide(obs)` (deterministic planner: fire → priority-12 `flee`; player nearby → face/say/act/wait; else anchor preference → go_to/say/act/wait, lines per villager) and `sanitizeProgram(raw, obs)` (drops unknown ops/anchors/actions/targets, clamps priority 1-8/ttl 2-20/steps ≤6, `say` text ≤220). Browser controller loop (900 ms tick): `simSetBrainMode(mode)` sync, skips actors whose directive plan still has `ttlLeft > 1.5` (plan runs to completion, percepts stay queued), mock mode decides locally + `simPerform`; llm mode `POST /api/mind` (one actor at a time, 4.5 s per-actor pacing, `memory` last thought/speech passed back), applies validated program, records log/last/ms/errors; seed `?mind=llm|mock`, `?actors=mira,bram`, `?mindconsole=1`.
- Mind console DOM: floating pill `#eg-mind-launch` (bottom-left, z-index 201) + `#eg-mind-panel` (left, z-index 200 — above `#tavern-lab` z 80): mode buttons Offline / Mock mind / LLM · DeepSeek, status line (body mode, calls, errors, last ms, fps), actor cards (thought, program steps, plan result, Think now), decision log. `EGMind.setMode/think/state/log/openConsole` API + `window.__egMind.state()`.
- `agents/mind.js`: `SYSTEM_MIND(actorId)` persona prompt (Mira/Bram/Igan/Elyra), strict JSON `{thought, speech, program{intent, priority, ttl, steps}}`; compact observation payload (scene subset, 5 percepts, 18 actions); `client.call({kind:'mind', maxTokens:280, temperature:0.72, timeoutMs: EG_MIND_TIMEOUT_MS || 18000, reasoningEffort:'none'})`; sanitizes program, falls back to say/wait if the model returns unusable steps. `server.js POST /api/mind` {actorId, mode, observation, memory} → 200 {thought, speech, program, model}; 400 without observation; 503 for llm without key (mock still works); health includes `mind.calls/errors/lastMs/lastMode`. `index.html` loads `mind.css` + `mind.js`.
- `test/mind.test.js` (5 tests): mock mind drives 4 actors in mock brainMode (plans accepted, speech via body, managed plans only), fire reaction, sanitizer rules, `runMind` with fake LLM client + prompt checks + garbage fallback + no-client error, HTTP /api/mind mock/llm/validation/503 and health stats. `agents/start.js` timeout raised to `EG_START_TIMEOUT_MS || 15000`.
- **Real LLM evidence** (`tools/llm-smoke.cjs` against the live server + `m1_probe.mjs` in headless Chrome, DeepSeek `deepseek-v4.1-flash`):
  - `POST /api/mind` real call: 200 in ~2.6–3.0 s — thought: "The stranger's been watching too long. Best see what he wants before Bram does.", speech "Evening, stranger…", program go_to actor player → face → say.
  - `/api/start` with real Start Agent: 200 (~9 s, 6-character roster, story case Willa Ash / hut interior, opening generated; Start Agent validated tools).
  - `/api/turn` #1 real LLM characters + Director: 200 in ~5.4–7.9 s, partial false, 6 characters acted (WORK/SAY/plan progress), narration generated, dialogue from Bram/Mira reacting to the stranger's search.
  - `/api/turn` #2 "I walk to the herbalist's shack, gather night-blooming herbs and try to get into the hut past the ward." → intents MOVE + STORY_ERRAND(forest_herb) + GATE(hut_in): events include GATE_ATTEMPT + GATE_OPEN (Elyra's ward, offering) and the LLM Elyra reacts in character to the ward opening; view.story gates.hut_in === true.
  - Browser `m1_probe.mjs` (Animation Lab, 1280×800): mock mode drove Mira & Bram (managed plans); LLM mode: 2 real DeepSeek calls (≈2.7–3.3 s), 0 errors, thoughts/programs applied (Mira "tidy the bar front and keep watch" [go_to>face>act>wait], Bram "Tend the bar and watch the room"), 60 fps, 0 console errors; back to offline restores utility routine. Screenshots `m1_01_mock_console.png`, `m1_02_llm_console.png`, `m1_03_llm_running.png`.
  - `npm test` / `node --test test/*.test.js`: 59/59 pass; `mobile_interact.mjs` 23/23 after the engine swap (kernel UI still green).

## 14. S5 Director V2, M2–M5 bridge, M1 scheduler/mock-mind, playtest infrastructure

### Director V2 (S5 / M5) — kernel
- `engine/registry.js` + `engine/commit.js` (`executeDirectorTool`): `SET_VENUE {venue: 'tavern'|'fight_club', reason?}` (fight_club needs `progress.tavernStep>=2` / `flags.tavernOwned` / `scene.owner==='player'`; sets `state.scene.venue`, VENUE event + cue), `SET_GATE {space: hut_in|castle_in|forest, open?, method?, reason?}` (via `ST.setGate`; GATE_OPEN/GATE_CLOSED events + GATE cue), `OPEN_SCENE` v2 (`sceneId` sanitized slug, `participants`, `params{positions,rules,roleHints,venue,durationTurns}`, roles per participant incl. trial accuser/accused, duelist, guest, witness; `state.scenes` + `state.scene.activeScene {…, beats}`; `SCENE_FRAME` cue with roles/params), `DIRECT_BEAT {sceneId?, beat, participants?, params?}` (accent stored on scene + activeScene, DIRECT_BEAT event/cue; never forces NPC dialogue), `CLOSE_SCENE` (clears activeScene, outcome); `TRIGGER_EVENT` extended templates: `blackout` (lighting 0.12 → BLACKOUT/LIGHT cues), `chandelier_falls` (prop + CHANDELIER_FALL/SHAKE cues), `brawl_starts` (BRAWL/CROWD cues, provokes hot-heads, nobody forced to fight), `music_starts` (MUSIC/SOUND), `roof_collapse` (SHAKE), `messenger_arrives/debt_collector/patrol_arrives` cues; **`fire_starts`**: real consequence — `state.scene.fire = {active, location, turn}`, burnable *unfound* clues at that location get `state='destroyed'` + `physical.state='destroyed'` + `CLUE_DESTROYED` event (`ST.destroyBurnableClues`), FIRE + SMOKE cues.
- `engine/digest.js` `buildSceneDigest(state, {body})`: `{digestVersion:1, turn, t, venue, owner, location, timeOfDay, weather, fire, actors[{id,name,present,location,status,mode,activity,intent,fear,zone,body,state}], activeScene{sceneId,location,phase,participants,roles}, liveBeats, liveEvents(!consumedByTurn), notable, story{verdict,reason,cluesFound,gatesOpen,witnessesBroken,omenFound,heat,coins,magic}}`; merges client body digest (actors zone/body, fire burning/burnt, notable, liveBeats) and stays ~2 KB.
- `agents/director.js`: `buildDirectorContext(state, report, {bodyDigest})` adds `sceneDigest`, `liveEvents`, `availableSceneTools`, `venueOptions`, `canSetFightClub`, `scene{venue,owner,activeScene,fire}`, `story{case,gates,cluesFound,cluesDestroyed,witnessesBroken,witnessSaid,omen,heat,standing,coins,confession,truthTold,verdict,reason,layers}`; `runDirector({state, report, client, bodyDigest})` stores `state.sceneDigest`; `SYSTEM_DIRECTOR` documents the V2 tools and SceneDigest/liveEvents usage. Director still cannot write NPC dialogue (only SAY tool belongs to characters; validated in registry).
- `engine/turn.js`: `playTurn({…, digest})` stores `pending.bodyDigest`, collects unconsumed `state.live.liveLog` as `pending.liveEvents`, passes digest to Director, prepends live events into TurnReport `events`/`liveEvents`/`report.events`, marks them `consumedByTurn`, returns `sceneDigest`; `state.meta.pendingTurn = null` is cleared **before** `publicView(state)` so a finished turn never reports `view.pending` (bug found by LLM playtests). `state.scene`/`state.live` initialized in `world.createSkeleton` + `migrateState`; `publicView` exposes `scene`, `live` summary.
- `agents/ending.js`: `endingFacts` adds `story` (verdict/reason/truthTold/confession/gates/witnesses/heat) and `caseTruth` (layers/witness/omen); `defaultVerdict` returns `solved` for story-solved verdicts; a story `unsolved` verdict can never be upgraded to `solved` (downgrade + rejection note).
- Tests: `test/director.test.js` (9 tests) — SET_GATE open/close + interior unblocking, OPEN_SCENE v2/DIRECT_BEAT/CLOSE_SCENE, SET_VENUE ownership gate, fire→CLUE_DESTROYED + catalysts, digest/context/director apply, live endpoints/turn fold/checkpoint/state, ending verdict, mock-mind fixtures, living adapter; suite 68/68.

### M3/M4 endpoints (`server.js`)
- `POST /api/mind/think` `{sessionId?, actorId, requestSeq?, kind?, deadlineMs?, observation, memory?}` → `{ok, actorId, requestSeq, liveTurn{thought, speech, motorPlan, affect_deltas, commands}, meta{model, latencyMs, usage}, program, thought, speech, mode}`; requestSeq cache (120 s); session transcript in `state.mindState{actors,lastTurns,calls}`; errors `{ok:false, error:{code: timeout|schema|provider|no_llm, message}}` with HTTP 502/503; 400 without observation.
- `POST /api/live/commit` `{sessionId, actorId, beatId, commands, affect_deltas?, body_deltas?}`: 404 unknown session; 409 `live_paused` when busy/pending/over; actor alive check; allowed tools whitelist (`SAY,MOVE,TAKE_ITEM,HIDE,WORK,LOOK,INTERACT,GIVE_CLUE,OFFER,HELP,THREATEN,ATTACK,DEFEND,FLEE,WAIT,SHARE_RUMOR,LIE`); `beatId` idempotency (`state.live.beats`); executes via kernel `executeTool` with pre-rolled dice, tags new events `live:true`, stores `state.live.liveLog` entry (id/seq/beatId/turn/actor/tool/text/targets/location/eventIds/cues); `affect_deltas` via `R.addAffect`; response `{ok, beatId, results, events, cues, rejected, live{commitsThisTurn, entryId}}`; cached replay on same beatId.
- `POST /api/live/checkpoint` `{sessionId, turn, sceneCheckpoint(v1)}` (≤160 KB) → `state.scene.checkpoint`; `POST /api/resume` returns `sceneCheckpoint`, `sceneDigest`, `mind`; `GET /api/mind/state?sessionId=` returns venue/owner/activeScene/mind/live/digest/budgets. `/api/turn` accepts `digest`/`sceneDigest`.
- `server.js autoProxyBoot`: re-execs once with `NODE_USE_ENV_PROXY=1` + Windows registry proxy (`ProxyEnable`/`ProxyServer`) when no proxy env; supervisor skips listen via `global.__EG_PROXY_SUPERVISOR`; `EG_NO_PROXY_AUTODETECT=1` opts out. (Needed for real DeepSeek calls on this machine; Node fetch ignores WinINET proxy.)

### M2 living adapter (`public/scene/living-adapter.js`)
- `syncView(view)` (in tavern: `sim.setActorActive` per alive/present/not hidden + body fear), `applyCue(cue)` (FIRE → `EGTavernStage.startFire()` real body fire; BLACKOUT → FX dim + percept; CHANDELIER_FALL → `dropChandelier` + `sim.stimulus({type:'chandelier_fall'})`; BRAWL/MUSIC/NPC_ARRIVE/PATROL_ARRIVE/GATE/ATTACK/SAY → stimuli/overlays/percepts; `SAY/LIVE_SAY` → `sim.stimulus({type:'say'})` + talk overlay; `SCENE_FRAME` → banner + role percepts + `simPerform` scene script `go_to anchor → act (sit_talk/talk/guard/stand) → wait` for participants (anchor preferences per feast/trial/duel/interrogation; honors `params.positions` if free); `DIRECT_BEAT` → toast/raise_cups→cheer, drink, laugh, clap, bow, nod, guards_enter, blackout → percepts/overlays; `VENUE` → `setVenue(fight_club|tavern)`), `collectDigest()` (body digest for `/api/turn`), `saveCheckpoint(sessionId)` (debounced POST), `restoreCheckpoint(cp)`, `liveCommit(sessionId, actorId, beatId, commands)` (applies returned cues).
- Hooks: `tavern-stage.js` `applyCue` (guarded `applyCue._inAdapter`, runs after stage handling) and `syncGame(view)` → `syncView`; `app.js` submitAction attaches `digest`, saves checkpoint after turn, `renderTurn` shows `LIVE_SAY` as speech bubbles, `continueSession` restores `sceneCheckpoint`; `index.html` loads `living-adapter.js`, `mock-mind.js`, `mind.js`, mind.css.
- `public/scene/living.js`: `sim.stimulus({type:'percept', text, data, salience})` additive generic percept path (offline behavior unchanged).

### M1 scheduler + mock-mind fixtures (`public/scene/mind.js`, `mock-mind.js`, `mind.css`, `tools/fixtures/mind/*.json`)
- Scheduler (`M.sched`): `wake(actor, priority, kind, reason)` with priorities P0 addressed (40 ms debounce), P1 danger/fire (90 ms), P2 plan finished, P3/P4 scene/player approach, P5 periodic think (mock 1800 ms / LLM `thinkMs` 12000); `detectWakeups()` inspects fresh percepts without consuming them (speech addressed → P0, danger/fire/shout → P1, sight arrival/player approach → P4, activePlan ended → P2); one in-flight per actor + `dirty`/coalescing; budgets (`maxConcurrent 2`, `minIntervalMs 2200`, `callsPerMin 20`), stale-guard `requestSeq` (`lastDelivered`), pause/resume; `EGMind.pause/wake/wakeAll/resetMinds`; console buttons Pause minds / Wake all / Reset minds, per-actor state `idle/thinking/queued/paused`, Think now (priority 0), URL `?mind=llm|mock|offline&actors=…&mindconsole=1`.
- LLM think uses `/api/mind/think` when a kernel sessionId is active (`window.__elderglenV2.S.sessionId`), else `/api/mind`; sends kind/requestSeq/turn/deadlineMs; on speech commits a live `SAY` through `EGLivingAdapter.liveCommit` (best-effort). Error objects (`{code,message}`) parsed.
- `public/scene/mock-mind.js` (`EGMockMind.createMockMind({scenario, fixtures})`) scenarios: `greeting_bram`, `order_mira`, `fire_escape` (priority 12 flee), `question_igan`, `default`; deterministic deep-equal outputs; auto-picks fire/actor. Fixtures in `tools/fixtures/mind/*.json` verified by `test/director.test.js`.
- `sanitizeProgram` priority clamp raised to 1..12 (fire evacuation 12 overrides reflex).

### Playtest infrastructure
- `tools/playtest-all.cjs` → runs `node --test test/*.test.js`, `test-story`, `test-play`, `test-mind`, `test-living`, `playtest-story` → `docs/playtest-headless-report.json`.
- `tools/playtest-llm.cjs` → real-LLM HTTP playtests with scripted freeform player (`lawman` = search+gate+accuse on 4 clues; `whisperer` = witness prep→present c1-c3→confession→accuse on 2). Reads `sessions/<id>.json` only to know the hidden culprit (oracle accusation). Metrics: solved, endings, turn latency avg/p50/p95/max, partial/retry/failed, dialogue, liveEvents, Director applied/rejected, gates, witnesses, errors → `docs/playtest-llm-report.json`.
- `tools/playtest-report.cjs` → `docs/PLAYTEST_V2.md` (headless + LLM tables + per-run turn logs).
- Permanent browser harnesses copied into `tools/browser/` (headless Chrome `--mute-audio`, `CHROME_PATH` env override): `story_probe.mjs`, `story_resume_probe.mjs`, `story_dialog_probe.mjs`, `m1_probe.mjs`, `mind_probe.mjs`, `living_ui.mjs`, `mobile_interact.mjs`, `probe_deskperf.mjs`, `living_mobile.mjs`, new `llm-ui-playtest.mjs` (title → real Start Agent → real turn → live LLM mind in game, checks narration/dialogue/speech bubbles/digest/adapter/fps/console errors).
- npm scripts in `package.json` (test, test:story, test:body, playtest:headless, playtest:llm, playtest:report, smoke:llm, probe:*).
- Real-LLM findings fixed during playtests: (1) `ACCUSE` freeform parsed as `ATTACK` because "murder" matched the attack regex — accuse/charge/denounce now excluded from ATTACK; (2) circular JSON (`res.result = duelRound(...)` where duelRound returns `res`) during active duels → fixed in ATTACK/DEFEND; (3) completed turns advertised `view.pending=true` because `publicView` ran before `state.meta.pendingTurn=null` — reordered; (4) whisperer planner stuck on gated clue — gate step added; (5) forest gate intent rule added (`try to take the night road…`).

## 15. M6 post-playtest polish — latency/cost, hints, body reactions, story UI, epics design

Full list: `examples/elderglen-v2/docs/POLISH_M6.md` (30 items, 22 implemented here, 8 designed as next candidates).
Epic arcs design (content still disabled): `examples/elderglen-v2/docs/EPICS_V3_DESIGN.md` — `castle_wyrm` (serpent under the keep), `mere_spirit` (water spirit at Elyra's mere), `drowned_church` (church under the forest lake): triggers, stages, outlets, body/stage cues, proof plan.

### LLM latency/cost without cutting content
- Character prompt history: full history stays in `state.agentSessions[id].history`; `historyTextFor` sends last `RECENT_TURNS` (default 3, `EG_CHAR_RECENT_TURNS`) verbatim and condensed archive entries for older turns (turn, place, deeds, results, present, last events, affect) — prompt growth stays flat; system prompt explains the archive. Tested: `test/polish.test.js`.
- Timeouts: `CHAR_TIMEOUT_MS` default 9000, `DIRECTOR_TIMEOUT_MS` 9000, `Start` 15000, mind 18000 (env-overridable).
- Usage accounting: `entry` from `client.call` (promptTokens/completionTokens/totalTokens/cachedTokens/latencyMs/estimate) aggregated in `engine/turn.js` `addUsage`: `response.usage` + `timing.usage` per turn (with `byKind`), `state.meta.usage` / `usageTotals` per session, `GET /api/mind/state` and new `GET /api/metrics` (per-session or aggregate).
- Live Mind -> Turn Mind: unconsumed `state.live.liveLog` entries are injected into character `scene.newEvents` as `LIVE_*` (only sensible to that character's location) and then consumed.

### Hints & robustness
- Director context adds `validOrders`, `guardsAlive` (living Harmon guards from roster), `rosterAlive`, `recentDirectorRejections`; prompt forbids inventing patrol guards, restricts `SET_ORDER` orders, gates `SET_VENUE fight_club` on `canSetFightClub`, bounds `SET_GATE`/`DIRECT_BEAT`. Rejections stored in `state.meta.directorRejections` for feedback.
- Start Agent: explicit `SELECT_EXTRAS {"extras":[{id,location,disposition,agenda,secret}]}` schema line; `runStartAgent` normalises `picks`/`extraPool`/`list`/bare item into `extras`; returns `entry`.
- Character observations add `scene.venue`, `scene.activeScene {sceneId, phase, role}` and live `LIVE_*` events.

### Body & UI (Sims Plus / Sherlock + GoT polish)
- `living-adapter.js`: `reactTurn(res)` called from `app.renderTurn` (non-replay): dialogue lines at `tavern` -> `sim.stimulus({type:'say', actor, text})` (live minds hear Turn-Mind speech) + speaker `talk` overlay; event reactions (deduped by `seenEvents`): `ACCUSE` (percept + room gestures), `ARREST`, `WITNESS_SPEAKS`/`SOURCE_SPEAKS`, `CONFESSION`/`TRUTH` (listeners nod + percept), `CLEARED`, `OMEN_READ` (cold-spot percept + notice), `CLUE_DESTROYED`, `ATTACK`/`STRIKE`/`DUEL_*` (impact stimulus + startle overlays), `LIVE_SAY` (speech), `TRIGGERED_EVENT` notice; safe overlay filtering via `EGTavernStage.describeActions()`; `syncView` also drives `energy`/`pain` from HP alongside `fear`.
- Kernel journal (`app.js renderJournal`): new "THE INVESTIGATION" block — victim/occupation/site/magic/witness hint, time/coins/standing/heat/clues-in-hand/confession, omen state + lore requirement, every gate (OPEN/SEALED + next method label + requirement hint), witness statements.
- Kernel quick chips (`setQuickActions`): contextual story suggestions when no explicit list is passed (Read the omen, Earn Elyra's trust, gather herbs & try hut ward, try keep hall, night forest road, ask around); capped at 7.
- Mind scheduler: addressed speech uses `percept.data.addressed` / `data.target` for P0 wake.
- Tests: `test/polish.test.js` (6 tests) — memory archive vs full history, live events in observations, usage totals/byKind, Start extras normalisation, Director guard hints, adapter turn reactions/dedupe. `node --test test/*.test.js` 77/77.

### Docs
- `examples/elderglen-v2/docs/PLAYTEST_V2.md` report now includes token/cost metrics; `docs/POLISH_M6.md`; `docs/EPICS_V3_DESIGN.md`.
- Parallel work of another owner (`story-play.js`, `story-runtime.js`, `story-ui.js`, `tavern-stage.js`, `domains.js`) intentionally untouched.
