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

### Extended channels and action library (13-bone rig: waist + knees + elbows + wrists + props)
- **Mira/Bram ink meshes use a real 13-bone kinematic chain** (`makeInkActor` / `inkPose` in
  `public/scene/cast.js`): 0 root/pelvis, 1 torso (waist joint at y=1.05), 2 head, 3 armL (upper) -> 4 foreL
  (elbow) -> 5 handL (wrist), 6 armR -> 7 foreR -> 8 handR, 9 legL (thigh) -> 10 shinL (knee), 11 legR ->
  12 shinR. Each bone stores a final 3x3+translation built recursively from its parent: `F_child = F_parent * L_child`,
  `B_child = B_parent + F_parent * (pivot - L_child*pivot)`. The torso bone bends at the waist (`lean`,
  `twist`, `roll`) so legs stay planted, while `bodyLean` / `bodyRoll` tilt the whole body about the feet
  (falls, dodges). Skinning is linear blend across up to two bones (`part`, `part2`, `w` arrays per vertex):
  arm capsule blends torso/upper arm at shoulder, upper arm <-> forearm across the elbow (`smooth(0.43,0.60,t)`)
  and forearm <-> hand across the wrist (`smooth(0.682,0.718,t)`); leg chain blends root <-> thigh at the hip,
  thigh <-> shin across the knee (`smooth(0.44,0.62,y)`); torso blends root <-> torso across the waist
  (`smooth(0.90,1.14,y)`). Splat-sculpted characters mirror this with tags `armL/foreL/handL`, `armR/foreR/handR`,
  `legL/shinL`, `legR/shinR` (parts `foreL` parent `armL`, `handL` parent `foreL` pivot wrist, `shinL` parent
  `legL`; `sculptPerson` sculpts two arm tubes + separate hand ball/tube and thigh/shin/foot boxes; splat
  characters fold `lean/twist/roll` into root rotation).
- **Wrist rotations are hand-local:** each hand gets an orthonormal rest frame `handFrame(wrist, grip)`:
  canonical +Y = wrist -> fingers, +Z = forward palm normal, +X = Y x Z. Wrist channels are conjugated:
  `L_wrist = H * eulerDeg(wx, wy, wz) * H^T` (helpers `handFrame`, `wristRot`, `matToEuler`). What each channel
  does visually depends on the arm pose (e.g. in the palm-up beckon base `wristRx` flicks the fingers; in an
  abducted arm `wristRz` waves the hand side-to-side). **Keep hand gestures clean:** do NOT combine `armLy` /
  `elbowLy` rolls with multi-axis wrist angles — that produces gimbal-like twists and crumpled cuffs even with
  correct skinning. Solve gestures with pure arm X/Z rotations and at most one small wrist axis (≤~40°); the
  clean sit/think/talk/listen/cry/salute/beckon/taunt poses below use zero or single-axis wrist channels.
  Palm-to-palm poses (clap/plead) use a pronation twist `wristLy ≈ +168.5` (left) / `wristRy ≈ -168.5` (right)
  plus `wristLx/Rx ≈ 36` at the wrist crease, with hand centres ~±0.042 in x so the palms meet without overlap.
- Ink pivots (`G.INK_RIGS`): waist `(0,1.05,0)`, shoulders `(±0.275..0.28, 1.50, 0.02)`, elbows
  `(±0.527..0.545, 1.245, 0)`, **wrists at the measured narrow wrist cross-section `(±0.630..0.632, 1.146..1.148,
  0.012)`** (≈0.13 m from the elbow along the forearm; the earlier `±0.675..0.686, 1.09` pivot sat inside the
  palm and cut the hand mesh in half when rotating), grips `(±0.742..0.752, 1.022..1.032, 0.046..0.048)`, hips
  `(±0.105..0.115, 1.0, 0)`, knees `(±0.11..0.12, 0.55, 0)`, neck `(0,1.62,0)`, mark `(0,2.30,0)`.
  Rest mesh is an A-pose; per-rig `armDrop` (34°/32°) lowers the arm inward at the shoulder.
- Channels: `bob, bodyLean, bodyRoll, lean, twist, roll, spin, squash, headX/Y/Z, armLx/Ly/Lz,
  elbowL/Ly/Lz, wristLx/Ly/Lz, armRx/Ry/Rz, elbowR/Ry/Rz, wristRx/Ry/Rz, legL/Ly/Lz, kneeL, legR/Ry/Rz,
  kneeR` (+ `mark`, + non-blended per-action `props`) = **37 pose keys**.
- Sign conventions (character faces +Z; FK/screenshot verified): armX negative raises upper arm forward/up,
  positive swings it back. **armLz positive / armRz negative tuck the arm toward the body; armLz negative /
  armRz positive abduct it sideways** (right arm rest is ~45° out, after armDrop ~13° out, so raising above
  horizontal needs armRz ≈ 125–150). armLy/armRy twist. **Elbow X negative bends the forearm forward/up**;
  **elbowLz positive folds the LEFT forearm inward across the body, elbowRz negative folds the RIGHT forearm
  inward** (elbowLz negative / elbowRz positive swing it outward). For an arm abducted sideways, flex the
  forearm straight up in the frontal plane with elbowLz ≈ -100 (left) / elbowRz ≈ +100 (right) — used for the
  real double-biceps `flex` and `wave`. Leg X negative raises thigh forward, positive swings back;
  **kneeL/kneeR positive bends shin backward**.
- Tuned pose presets in the current library (all verified in close-ups in the isolated studio player):
  relaxed arms `(-4, 9, -10, 3)`; hands on hips `armLx:8, armLz:-4, elbowL:-12, elbowLz:64`; **sitting with
  hands resting flat on the thighs** `armLx:-8, armLz:20, elbowL:-72, elbowLz:40, wristLy:116, wristLz:-12` +
  mirror (`armRx:-8, armRz:-20, elbowR:-72, elbowRz:-40, wristRy:-116, wristRz:12`) — palms face down at
  y≈0.69, grip ±0.175 / z≈0.36, fingertips near the knees; kneeling `armLx:-4, armLz:16, elbowL:-26, elbowLz:14`;
  crouch hands on knees `(-30, 18, -18, 8)`; **arms crossed** `armL:(-63.8, ly 29.2, z 43.1, elbow -44.5,
  ly 24.6, z 46.3, wrist -28.5,-40.5,37.5)` + `armR:(-37.9, ly -7.9, z -32.5, elbow -13.9, ly -9.4, z -68.8,
  wrist -18.6,-25.5,16.3)` — hands near opposite elbows, forearms cross ~8–10 cm in front of the chest
  (no body clipping on Mira or Bram); **think** (clean, zero wrist, zero Y rolls): right hand at chin
  `armRx:-71.3, armRz:-49.8, elbowR:-79.8, elbowRz:-84.3` + left arm supporting under the right elbow
  `armLx:-20.7, armLz:20.5, elbowL:-42.3, elbowLz:91.3` (left grip meets right elbow at x≈0,y≈1.3,z≈0.3);
  **talk** (clean, zero Y rolls, single-axis wrist ≤6°): right hand explaining `armRx:-30.2, armRz:-15.3,
  elbowR:-69.9, elbowRz:-60.9, wristRx:-6*a`, left lower `armLx:-15.3, armLz:12.9, elbowL:-64.1, elbowLz:62.1,
  wristLx:4*a` with small oscillating arm/elbow motion; **listen** hand cupped behind the ear with zero wrist
  twist: `armRx:-145.2, armRz:5.2, elbowR:-105.7, elbowRz:-89.2, wristRz:4*s` + left hand on hip, lean 4,
  headZ 9, headY -10; **wave** right arm `armRz:4+74e, elbowRz:93e, wristRz:22e*sin(8.5t)` (upper arm out,
  forearm up, hand waves side-to-side); **salute** clean flat hand at the brow with zero wrist: `armRx:-150,
  armRz:4-19.5e, elbowR:3.8e, elbowRz:-105.1e`; **beckon** clean palm-up hand: `armRx:-34.5,
  armRz:-14.6, elbowR:-67.9+14*curl, elbowRz:-62.4+6*curl, wristRx:-5+38*curl` (single-axis wrist curl pulls
  the hand/fingers up toward the face) + left hand on hip; **clap/plead/prayer** base `armLx:-30.8, armLz:24.2,
  elbowL:-47, elbowLz:99.7, wristLx:36, wristLy:168.5` + right mirror (`armRz:-24.2, elbowRz:-99.7, wristRx:36,
  wristRy:-168.5`) — grips ±0.042, palms facing each other; clap interpolates to open pose `armLx:-43, armLz:6.1,
  elbowL:-34.7, elbowLz:108.4, wristLx:52.2, wristLy:177.8` with `c=0.5+0.5*sin(14t)`; **cry** (clean, zero Y
  rolls, wrists ≤4°): `armLx:-134.5, armLz:0.7, elbowL:-44.7, elbowLz:94.3` + `armRx:-120.8, armRz:-12.6,
  elbowR:-62.1, elbowRz:-83.7` (palms ~5 cm in front of the eyes, never inside the head); **flex** double
  biceps `armLx:-8, armLz:-76..-79, elbowL:-10, elbowLz:-100..-105` + `armRx:-8, armRz:76..79, elbowR:-10,
  elbowRz:100..105`; **toast** goblet `armRx:-12, armRz:78, elbowRz:96`; **drink** mug at mouth `armRx:-69.6,
  armRy:22.4, armRz:-28.4, elbowR:-3.8, elbowRy:20.4, elbowRz:-122.4, wristR:33.6,-84.9,7.4`; **taunt** double
  clean beckon mirrored (`armLx/Rx:-34.5, armLz:14.6, armRz:-14.6, elbowL/R:-67.9+14*curl, elbowLz:62.4,
  elbowRz:-62.4, wristLx/Rx:-5+38*curl`, alternating curl phases with a bounce); **yawn** right hand covering
  mouth `armRx:-104.3, armRy:-38.7, armRz:-29.7, elbowR:-107.1, elbowRy:-19.3, elbowRz:-38.7,
  wristR:-31.1,49.7,-55.1` + left arm stretched out `armLz:-95, elbowLz:-25`; **stir** ladle held
  low in front (right palm from t2_stir, left hand on hip, circular arm/elbow/twist motion); **pour** tilted
  bottle over mug (right arm from t2_pour + `wristRx:-72, wristRy:156, wristRz:84`, left hand holds mug upright);
  **wipe_table** both rags flat on table height, torso lean 28, circular arms/wrists; **sweep** right hand high
  on besom shaft + left hand 15 cm lower, vertical broom in front, torso twist ±24° sweeps bristles across floor;
  **hammer** overhead → strike; **juggle** three orbiting balls; **lute** across body with left hand on neck and
  right strumming. Other gesture bases: hair touch `(-135, 10, -100, 85)`, arms behind back `(30, 20, -45, 20)`,
  overhead reach `(-155, 0, -58, 38)`, point `armRx:-95, armRz:-20, elbowR:8, elbowRz:-20`, sword duelling guard
  `armRx:-62, armRz:-14, elbowR:-62, elbowRz:-30, wristRx:25` (+ left guard `(-48, 18, -55, 45)`).
  Visual checks must use the isolated studio at close zoom (`labCam(..., dist 0.8–2.0)`): at full-body distance
  wrist/cuff artefacts are easy to miss.
- **Held props** (`makePropSystem` in `cast.js`): every ink actor owns ONE extra scene-mesh layer
  `actor-props` (listed in `actor.meshes`, and `tavern.js` passes `Object.values(inkActors).flatMap(a => a.meshes || [a.mesh])`).
  It contains all prop models in flat-shaded ink colours (`PROP_COL`): sword, broom (long besom, bristles 0.9 m
  below the grip), hammer, ladle, bottle, mug + mugL, goblet, rag + ragL, tray (with tankard/plate/bread/bottle),
  crate, sack, lute, juggling (3 balls). Actions declare props via the `extra` argument:
  `LOOP(..., { props: ['sword'] })` (non-blended; `res.props` can override for debug). Prop vertices are rigidly
  driven by the hand/torso bone transforms (`handR` 8, `handL` 5, `torso` 1) and squash is applied about the
  root; inactive props are parked at y=-80. The `juggling` prop animates three balls in a vertical ring in front
  of the torso with action-local time. Current prop actions: toast(goblet), drink(mug), sneeze(rag),
  serve(tray), work(mugL+rag), stir(ladle), pour(bottle+mugL), wipe_table(rag+ragL), sweep(broom), hammer(hammer),
  juggle(juggling), play_lute(lute), walk_carry(crate), sneak_carry(sack), duel_stance/slash/stab/block/parry(sword).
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
