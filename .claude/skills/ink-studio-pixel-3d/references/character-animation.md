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
  (`part`, `part2`, `w`). Arm capsule blends torso <-> upper arm at the shoulder (`smooth(0.205,0.30,s*x)`
  and `smooth(-0.10,0.02,t)`), upper arm <-> forearm across the elbow (`smooth(0.43,0.60,t)`) and forearm <->
  hand across the wrist (`smooth(0.655,0.745,t)`); legs blend root <-> thigh at the hip, thigh <-> shin across
  the knee (`smooth(0.44,0.62,y)`); torso blends root <-> torso at the waist (`smooth(0.90,1.14,y)`); head
  blends torso <-> head across the neck (`smooth(1.555,1.635,y)`). Two-bone vertices do NOT use linear matrix
  blending: each frame the 13 bone rotations are converted to unit quaternions and a blended vertex is rotated
  about its shared joint pivot by the nlerp of the child/parent quaternions (`Q` in `inkPose`). That keeps
  volume during wrist pronation, elbow/knee bends and waist bends where linear blend skinning collapsed the
  cross-section into spikes. Splat-sculpted characters mirror the same bones with tags
  `armL/foreL/handL`, `armR/foreR/handR`, `legL/shinL`, `legR/shinR`; splat characters fold `lean/twist/roll`
  into root rotation.
- **Wrist frames and the palm normal:** each hand gets an orthonormal rest frame `handFrame(wrist, grip)`
  with canonical **+Y = wrist -> fingers**, **+Z = projected world forward = BACK of the hand in the A-pose**,
  **+X = Y x Z**. The mesh's **actual palm faces -localZ** (in the rest A-pose the palms face medially toward
  the thighs, not forward). Wrist channels are conjugated `H * eulerDeg(wx,wy,wz) * H^T` (`handFrame`,
  `wristRot`, `matToEuler`): `wristRx` flexes/extends in the sagittal palm plane, `wristRz` side-bends, and
  `wristRy` is forearm pronation/supination. **Keep wrist angles small** (roughly |x| ≤ 45°, |y| ≤ 45°,
  |z| ≤ 45°); solve arm poses with FK so the fist reaches the target and the hand axes already point the right
  way, then use one small wrist axis for polish. The clap/plead poses below need only up to ~21° on the wrist
  (the earlier versions wrongly used ~168° wrist twist, which was the source of the mangled hands).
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
  - **sit**: thighs forward -86 / knees 84, bob -0.42, hands flat on thighs `armLx:-8, armLz:20, elbowL:-72,
    elbowLz:40, wristL:0,116,-12` (+ mirrored right) — palms down on the lap.
  - **think** / **talk** / **cry** / **taunt** keep the earlier clean values (think: right chin hand
    `armRx:-71.3, armRz:-49.8, elbowR:-79.8, elbowRz:-84.3`, left supports the right elbow
    `armLx:-20.7, armLz:20.5, elbowL:-42.3, elbowLz:91.3`; talk: right explaining gesture
    `armRx:-30.2, armRz:-15.3, elbowR:-69.9, elbowRz:-60.9` + left lower; cry: hands in front of eyes
    `armLx:-134.5, armLz:0.7, elbowL:-44.7, elbowLz:94.3`, `armRx:-120.8, armRz:-12.6, elbowR:-62.1,
    elbowRz:-83.7`; taunt double clean beckon).
  - **listen**: right hand cupped up beside/behind the ear, open palm forward: `armRx:-6.2, armRy:16.5,
    armRz:108.1, elbowR:-175, elbowRy:13, elbowRz:-44.7, wristR:12.5,-1.5,45` + `P_HIP_L`, lean 5,
    headY -14, headZ 8 (slight sway).
  - **wave**: `armRx:-52, armRy:-2, armRz:23.6, elbowR:-125.9, elbowRy:-1, elbowRz:-40.1,
    wristR:-2.8,0.5,-7.1`; envelope holds it up and adds small arm/elbow bounce and ±9° wristRz wave.
  - **salute**: flat hand at the brow `armRx:-156.3, armRy:-1.9, armRz:23.4, elbowR:15, elbowRy:4.3,
    elbowRz:-109.8, wristR:-7.9,-10.8,-4.6` + `P_HIP_L`.
  - **flex**: double biceps `armLx:-37.4, armLy:11.9, armLz:-56.9, elbowL:-165, elbowLy:-35.9, elbowLz:18.2,
    wristL:-10.4,44,-13.1` + mirrored right, with a small bounce.
  - **clap** / **plead**: palms facing each other with small wrist angles. Closed `P_CLAP_C`: `armLx:-19.8,
    armLy:3.3, armLz:33.1, elbowL:-71.9, elbowLy:-0.9, elbowLz:64.9, wristL:13.4,5,20.7` + mirror
    (`armRx:-19.8, armRy:-3.3, armRz:-33.1, elbowR:-71.9, ...`); open `P_CLAP_O`: `armLx:-19.6, armLy:3.4,
    armLz:24.3, elbowL:-84.2, elbowLy:-5.8, elbowLz:64.8, wristL:8.9,8.7,18.2`; clap blends the two with
    `c = 0.5+0.5*sin(14t+ph)` (hand centres ≈ ±0.07 closed / ±0.16 open). Plead `P_PLEAD`: `armLx:-24.7,
    armLy:4, armLz:38.8, elbowL:-80.3, elbowLy:-0.2, elbowLz:70.3, wristL:7.6,2.4,13.6` + mirror, lean 8.
  - **yawn**: right hand covering the mouth palm inward `armRx:-98.3, armRy:-15.8, armRz:-85, elbowR:-150,
    elbowRy:14.8, elbowRz:-24.1, wristR:-25.7,-14.5,0.7` + left arm stretched out to the side
    `armLx:-15.9, armLy:2.5, armLz:-53.1, elbowL:-100.5, elbowLz:13.8, wristL:-19,1.7,-11`, head back.
  - **toast**: goblet held upright in the right hand at shoulder height `armRx:-76.8, armRy:-9.7, armRz:45.1,
    elbowR:-84.5, elbowRy:-8.7, elbowRz:-103.4, wristR:-6.6,5.1,-19.7` + `P_HIP_L`.
  - **drink**: mug tilted at the mouth, face still visible above the rim: `armRx:-106.8, armRy:-9.2,
    armRz:14.9, elbowR:-73.9, elbowRy:-10.9, elbowRz:-107, wristR:-4.6,5.8,-22.8` + `P_HIP_L`.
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
  - **Hand grip frame:** prop +Y (shaft/up axis) maps to hand-local **+X** (across the closed fist, i.e.
    `Q_ROD = eulerDeg(0,0,-90)`), prop +Z maps to hand-local +Z. For a prop point `(x,y,z)` in canonical
    model space its world position is `grip - x*dir + y*sideX + z*localZ` (with `dir` = hand local +Y,
    `sideX` = hand local +X, `localZ` = hand local +Z; note palm normal is `-localZ`). Thus sword blade
    direction = `sideX`, broom bristles = `grip + 1.10*sideX`, hammer head = `grip + 0.335*sideX`, ladle
    bowl = `grip + 0.485*sideX`, bottle mouth = `grip + 0.245*sideX`. `mug`/`mugL` use `off =
    [0.103,-0.02,0]` so the fist wraps the handle and the tankard body sits 0.103 ahead along finger direction
    (+ 0.088 along up for the rim). Cloth (`rag`/`ragL`) uses `Q_CLOTH = eulerDeg(-90,0,0)`: the rag normal
    (+Y) maps to the palm side (-localZ), so the cloth lies flat on the palm (0.045 in front of it).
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
