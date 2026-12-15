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

### Extended channels and action library (11-bone rig: waist + knees + elbows)
- **Mira/Bram ink meshes use a real 11-bone kinematic chain** (`makeInkActor` / `inkPose` in
  `public/scene/cast.js`): 0 root/pelvis, 1 torso (waist joint at y=1.05), 2 head, 3 armL (upper) -> 4 foreL
  (elbow), 5 armR -> 6 foreR, 7 legL (thigh) -> 8 shinL (knee), 9 legR -> 10 shinR. Each bone stores a final
  3x3+translation built recursively from its parent: `F_child = F_parent * L_child`,
  `B_child = B_parent + F_parent * (pivot - L_child*pivot)`. The torso bone bends at the waist (`lean`,
  `twist`, `roll`) so legs stay planted, while `bodyLean` / `bodyRoll` tilt the whole body about the feet
  (falls, dodges). Skinning is linear blend across up to two bones (`part`, `part2`, `w` arrays per vertex):
  arm capsule blends torso/upper arm at shoulder and upper arm <-> forearm across the elbow
  (`smooth(0.43,0.60,t)` along shoulder->hand); leg chain blends root <-> thigh at the hip, thigh <-> shin
  across the knee (`smooth(0.44,0.62,y)`); torso blends root <-> torso across the waist (`smooth(0.90,1.14,y)`).
  Splat-sculpted characters mirror this with tags `armL/foreL`, `armR/foreR`, `legL/shinL`, `legR/shinR`
  (parts `foreL` parent `armL` pivot shoulder-elbow, `shinL` parent `legL` pivot knee; `sculptPerson` sculpts
  two tubes per arm and separate thigh/shin/foot boxes; splat characters fold `lean/twist/roll` into root rot).
- Ink pivots (`G.INK_RIGS`): waist `(0,1.05,0)`, shoulders `(±0.275..0.28, 1.50, 0.02)`, elbows approx
  `(±0.527..0.545, 1.245, 0)`, hips `(±0.105..0.115, 1.0, 0)`, knees approx `(±0.11..0.12, 0.55, 0)`,
  neck `(0,1.62,0)`, mark `(0,2.30,0)`. Rest mesh is an A-pose; per-rig `armDrop` (34°/32°) lowers the arm
  inward at the shoulder; forearm follows parent.
- Channels: `bob, bodyLean, bodyRoll, lean, twist, roll, spin, squash, headX/Y/Z, armLx/Ly/Lz, elbowL/Ly/Lz,
  armRx/Ry/Rz, elbowR/Ry/Rz, legL/Ly/Lz, kneeL, legR/Ry/Rz, kneeR` (+ `mark`) = 31 pose keys.
- Sign conventions (character faces +Z; verified by FK and screenshots): armX negative raises upper arm
  forward/up, positive swings it back. **armLz positive / armRz negative tuck the arm toward the body;
  armLz negative / armRz positive abduct it sideways** (right arm rest is ~45° out, after armDrop ~13° out,
  so raising above horizontal needs armRz ≈ 125–150). armLy/armRy twist. **Elbow X negative bends the forearm
  forward/up**; **elbowLz positive folds the LEFT forearm inward across the body, elbowRz negative folds the
  RIGHT forearm inward** (elbowLz negative / elbowRz positive swing the forearm outward). Leg X negative
  raises thigh forward, positive swings back; **kneeL/kneeR positive bends shin backward**.
- Tuned pose presets (used throughout `DEFAULT_ACTIONS`; helper `AB(x,z,ex,ez)` mirrors L/R):
  relaxed arms `(-4, 9, -8, 2)`; hands on hips `armLx:8, armLz:-4, elbowL:-12, elbowLz:64`; sitting
  `armLx:-6, armLz:18, elbowL:-70, elbowLz:42` puts palms on mid-thighs; kneeling
  `armLx:-4, armLz:16, elbowL:-26, elbowLz:14`; crouch hands on knees `(-30, 18, -18, 8)`; hands clasped at
  chest `(-30, 20, -50, 100)` (clap/plead/confess); arms crossed `armL:-6, z:26, elbowL:-74, z:106` +
  `armR:-20, z:-24, elbowR:-88, z:-110`; think chin hand `(-105, -20, -78, -92)`; cry face-cover
  `(-128, 18, -70, 85)`; hair touch `(-135, 10, -100, 85)`; wave/salute `armRx:-8/-100, armRz:+130/-30,
  elbowR:-22/-80, elbowRz:-15/-70`; arms behind back `(30, 20, -45, 20)`; overhead reach `(-155, 0, -58, 38)`;
  double-biceps flex `(-40, -95, -110, 40)`; front work cradle `(-30, 8, -55, 55)` gives hands 40–50 cm
  forward at chest height; point `armRx:-95, armRz:-20, elbowR:8, elbowRz:-20`.
- Legs: seated `bob:-0.42, legL/R:-86, kneeL/R:84, legLz:-8, legRz:8` puts feet flat on the floor;
  kneeling `bob:-0.48, legL/R:-6, kneeL/R:96, legLz:-9, legRz:9`; crouch `bob:-0.34, legL/R:-55,
  kneeL/R:100`; curtsey `bob:-0.055, legL:-14, kneeL:28, legR:14, kneeR:24`; duelling lunge
  `bob:-0.12, legL:-34, kneeL:50, legLz:-16, legR:20, kneeR:30, legRz:16`. Prone collapse uses
  `bodyLean:84, bob:0.03, headY:34` with arms near the body (armX positive slightly back, armLz -22 mirror)
  so hands/knees rest on the floor instead of going through it. spin is yaw degrees (shortest-arc blend);
  squash 0.1 = +10% tall / -5% wide.
- Walk cycle uses knees + elbows + tucked arms (`armLz:9, armRz:-9, elbowLz:6, elbowRz:-6`): thigh swing
  ±24°, knee flexes 24° extra during forward swing plus 9° push-off, elbows bent -14° with counter-swing
  extra. Run/sneak/flee/swagger and jump/land tuck all use thigh+knee channels; jump crouch/landing lowers
  `bob` to match knee bend.
- `DEFAULT_ACTIONS` contains 81 actions grouped `Ambient, Social, Work, Movement, Combat, Fun, States`:
  idle/idle_look/patrol/sit/hover/kneel/crouch/think/arms_crossed/hands_hips; talk/listen/nod/shake_head/
  shrug/wave/beckon/point/salute/bow/curtsey/offer/flirt/help/threaten/accuse/confess/cheer/clap/laugh/cry/
  plead/toast/drink/shiver/taunt/flex/sneeze/stretch/yawn; serve/work/stir/pour/wipe_table/sweep/hammer/
  juggle/play_lute; walk/walk_carry/run/sneak/flee/swagger/jump/jump_spin/spin/twirl/dodge/trip/faint/dead;
  guard/duel_stance/punch/kick/slash/stab/block/parry/hit/stagger/throw/channel/cast_spell; dance/dance_slow;
  mark/tense/angry.
- Metadata: `ONE(group,label,blend,dur,fn)` one-shots return to REST by `dur` (Lab auto-returns to idle);
  `LOOP(...)` loops until replaced; `gait: true` actions advance `ctx.walkPhase` even outside `walk`.
- Lab (`tavern-stage.js`) overrides `world.actorOverride[id]` = `{x,z,yaw,mode}` so choreo returns that
  position/action; `labMode('ambient')` clears overrides and lets Mira/Bram patrol. `LAB_SPOTS` places
  them center stage in front of the hearth for inspection; `LAB_HOME` frames them left of the 372px panel.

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
