// Elderglen v2 — living character simulation (pre-LLM autonomous agents).
// A small deterministic world kernel for the Gilded Ram: entities with state (characters, furniture, cloth,
// fire), perception + emotions (fear/panic), needs + utility-driven routine plans, A* navigation over a small
// grid with dynamic hazards, burnable scene objects with a spread graph, and venue profiles (tavern / fight club).
// Pure logic: no DOM, no renderer, no WebGL. Runs in the browser (window.EGLiving) and in Node (require).
// The stage feeds actions/durations and renders what the sim produces (choreo poses, fire visuals, painted face burns).
(function (root) {
  'use strict';
  const DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const yawTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az) / DEG;
  const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

  function rng32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------- scene layout (must match tavern.js geometry)
  // Anchors are walkable standing spots with a facing (yaw degrees: 0 = +z toward camera, 90 = +x).
  const PIT = { x: -0.25, z: 0.25 };
  const DEFAULT_SCENE = {
    bounds: { x0: -5.3, x1: 5.3, z0: -4.5, z1: 5.1, cell: 0.2, radius: 0.2 },
    // resting tavern colliders (rects in world XZ). Keys match burnable object ids where furniture can burn away.
    colliders: {
      hearth: { x0: -2.95, x1: 1.15, z0: -4.6, z1: -2.55 },
      tableA: { x0: -4.12, x1: -1.12, z0: -0.41, z1: 1.51 },
      tableB: { x0: 0.5, x1: 2.6, z0: 0.61, z1: 2.39 },
      bar: { x0: 3.03, x1: 4.16, z0: -3.33, z1: 1.24 },
      hutch: { x0: 4.92, x1: 5.6, z0: -3.32, z1: 1.24 },
      barrelR1: { x0: 4.35, x1: 5.35, z0: 1.3, z1: 2.3 },
      barrelR2: { x0: 3.99, x1: 4.91, z0: 2.09, z1: 3.01 },
      crateR: { x0: 3.75, x1: 4.45, z0: 2.4, z1: 3.1 },
      barrelL: { x0: -5.27, x1: -4.23, z0: 2.23, z1: 3.27 },
      crateL: { x0: -4.29, x1: -3.61, z0: 2.76, z1: 3.44 }
    },
    actors: {
      mira: { name: 'Mira', traits: { duty: 1.25, social: 0.95, fun: 0.75, warmth: 0.9, thirst: 0.85, brave: 0.35, speed: 2.35 }, start: [2.65, -1.25, 90] },
      bram: { name: 'Bram', traits: { duty: 1.15, social: 0.6, fun: 0.55, warmth: 1.0, thirst: 0.95, brave: 0.5, speed: 2.15 }, start: [4.45, -1.3, -90] },
      igan: { name: 'Igan', traits: { duty: 0.6, social: 0.8, fun: 0.85, warmth: 0.9, thirst: 0.9, brave: 0.7, speed: 2.05 }, start: [0.85, 2.85, -20] },
      elyra: { name: 'Elyra', traits: { duty: 0.5, social: 0.9, fun: 0.95, warmth: 0.85, thirst: 0.8, brave: 0.4, speed: 2.1 }, start: [-1.45, 2.35, 15] }
    },
    anchors: {
      bar_front_1: { x: 2.72, z: -1.25, yaw: 90 },
      bar_front_2: { x: 2.72, z: -2.15, yaw: 90 },
      bar_front_3: { x: 2.72, z: -0.38, yaw: 90 },
      bar_back_1: { x: 4.45, z: -1.95, yaw: -90 },
      bar_back_2: { x: 4.45, z: -1.3, yaw: -90 },
      bar_back_3: { x: 4.45, z: -0.65, yaw: -90 },
      bar_back_4: { x: 4.45, z: -2.6, yaw: -90 },
      tableA_serve: { x: -0.82, z: -0.35, yaw: -95 },
      tableA_front: { x: -2.62, z: 1.86, yaw: 180 },
      tableA_back: { x: -2.62, z: -0.78, yaw: 0 },
      tableB_serve: { x: 1.45, z: 0.35, yaw: 8 },
      tableB_front: { x: 1.55, z: 2.78, yaw: 180 },
      // guest seats (on the front benches, facing the table across it)
      seatA: { x: -2.62, z: 1.34, yaw: 180 },
      seatB: { x: 1.55, z: 2.22, yaw: 180 },
      // waitress spots beside each table (visible beside the seated guest, never hidden behind them)
      tableA_side: { x: -1.25, z: 1.86, yaw: -110 },
      tableB_side: { x: 0.55, z: 2.72, yaw: 112 },
      hearth_1: { x: -0.75, z: -2.22, yaw: 180 },
      hearth_2: { x: -0.2, z: -2.24, yaw: 180 },
      hearth_3: { x: -1.35, z: -2.24, yaw: 172 },
      window_look: { x: -4.7, z: -2.35, yaw: -130 },
      center_stage: { x: -0.2, z: 1.95, yaw: 5 },
      center_open: { x: 0.9, z: -1.4, yaw: -15 },
      door_inside: { x: -4.2, z: -4.0, yaw: 180, exit: 'door' },
      window_inside: { x: -4.8, z: -3.0, yaw: -90, exit: 'window' },
      // fight club ring
      pitA: { x: -0.82, z: 0.25, yaw: 90 },
      pitB: { x: 0.32, z: 0.25, yaw: -90 },
      ref_spot: { x: 0.05, z: -1.3, yaw: 180 },
      ring_1: { x: -2.3, z: 0.25, yaw: 90 },
      ring_2: { x: 1.8, z: 0.25, yaw: -90 },
      ring_3: { x: 1.6, z: 1.95, yaw: -138 },
      ring_4: { x: -0.25, z: -1.55, yaw: 0 },
      ring_5: { x: -2.05, z: 0.2, yaw: 90 },
      ring_6: { x: 1.35, z: 1.8, yaw: -132 }
    },
    // burnable scene objects. Splat objects carry a puppet `part` (see extraParts) and are driven by extraPose;
    // painted objects carry `face` and are repainted in the sprite-surface atlas by the stage.
    objects: {
      'banner-L': { label: 'left banner', kind: 'cloth', face: 'banner-L', fuel: 7.5, fx: [-2.53, 4.65, -3.6], radius: 0.62, next: [['crest', 2.2]] },
      'banner-R': { label: 'right banner', kind: 'cloth', face: 'banner-R', fuel: 7.5, fx: [0.73, 4.65, -3.6], radius: 0.62, next: [] },
      tapestry: { label: 'tapestry', kind: 'cloth', face: 'tapestry', fuel: 9.5, fx: [3.25, 4.6, -4.05], radius: 0.85, next: [['gallery-banner', 5.2], ['wallRight', 4.6]] },
      'gallery-banner': { label: 'gallery banner', kind: 'cloth', face: 'gallery-banner', fuel: 6.5, fx: [-4.05, 4.2, -3.45], radius: 0.55, next: [] },
      crest: { label: 'the Gilded Ram crest', kind: 'door', face: 'crest', fuel: 10, fx: [-0.9, 4.75, -3.45], radius: 0.78, next: [] },
      'front-door': { label: 'front door', kind: 'door', face: 'front-door', fuel: 13, fx: [-4.2, 1.0, -4.0], radius: 0.7, next: [['wallLeft', 4.5]] },
      runner1: { label: 'runner (back)', kind: 'runner', part: 'runner1', fuel: 11, fx: [-0.1, 0.25, -1.895], radius: 0.55, next: [['runner2', 4.6], ['front-door', 5.2], ['tableA', 6.6]] },
      runner2: { label: 'runner (middle-back)', kind: 'runner', part: 'runner2', fuel: 11, fx: [-0.1, 0.25, -0.635], radius: 0.55, next: [['runner3', 2.4]] },
      runner3: { label: 'runner (middle-front)', kind: 'runner', part: 'runner3', fuel: 11, fx: [-0.1, 0.25, 0.625], radius: 0.55, next: [['runner4', 2.4], ['tableB', 3.2]] },
      runner4: { label: 'runner (front)', kind: 'runner', part: 'runner4', fuel: 11, fx: [-0.1, 0.25, 1.885], radius: 0.55, next: [] },
      tableA: {
        label: 'left table', kind: 'furniture', part: 'tableA', collider: 'tableA', fuel: 23, fx: [-2.62, 0.95, 0.55], radius: 1.4, ash: [1.15, 0.88], next: [['barrelL', 6.5], ['crateL', 8], ['wallLeft', 5.5]],
        bursts: [[-2.36, 0.95, 0.74, 'glass', 0.7], [-1.62, 0.95, 0.36, 'ceramic', 1.2], [-1.86, 0.98, 0.76, 'ceramic', 1.8], [-3.42, 1.0, 0.74, 'glass', 2.5], [-3.24, 1.03, 0.36, 'ceramic', 3.2], [-3.05, 1.1, 0.42, 'glass', 4.0], [-2.2, 1.1, 0.72, 'glass', 4.8]]
      },
      tableB: {
        label: 'right table', kind: 'furniture', part: 'tableB', collider: 'tableB', fuel: 21, fx: [1.55, 0.95, 1.5], radius: 1.05, ash: [0.85, 0.8], next: [['crateR', 5.5], ['barrelR2', 5.5], ['barCounter', 5.0]],
        bursts: [[1.9, 0.95, 1.66, 'glass', 0.7], [2.2, 0.95, 1.34, 'glass', 1.3], [1.7, 0.98, 1.28, 'ceramic', 2.0], [2.34, 1.0, 1.62, 'glass', 2.8], [1.28, 1.1, 1.42, 'glass', 3.6], [1.02, 1.03, 1.72, 'ceramic', 4.4]]
      },
      barCounter: {
        label: 'bar counter', kind: 'furniture', part: 'barCounter', collider: 'bar', fuel: 24, fx: [3.62, 1.15, -1.05], radius: 1.18, ash: [0.6, 2.1], next: [['hutch', 4.2], ['barrelR1', 6.0]],
        bursts: [[3.54, 1.36, -2.55, 'glass', 0.6], [3.67, 1.36, -2.32, 'glass', 1.1], [3.64, 1.42, -1.95, 'ceramic', 1.7], [3.6, 1.36, -0.25, 'glass', 2.4], [3.72, 1.36, 0.0, 'glass', 3.0], [3.5, 1.52, -1.25, 'glass', 3.7], [3.66, 1.4, -2.8, 'glass', 4.3], [3.72, 1.38, 0.52, 'glass', 5.0], [3.62, 0.9, -1.05, 'wood', 5.8]]
      },
      hutch: {
        label: 'back-bar shelves', kind: 'furniture', part: 'hutch', collider: 'hutch', fuel: 26, fx: [5.08, 2.3, -1.05], radius: 1.05, ash: [0.42, 1.98], next: [['barrelR1', 5.0]],
        bursts: [[5.06, 1.9, -2.7, 'glass', 0.6], [5.06, 1.9, -2.2, 'glass', 1.1], [5.06, 1.9, -1.5, 'glass', 1.7], [5.06, 1.9, -0.7, 'glass', 2.2], [5.06, 1.9, 0.0, 'glass', 2.8], [5.06, 1.9, 0.7, 'glass', 3.4],
          [5.06, 2.35, -2.6, 'glass', 4.0], [5.06, 2.35, -1.9, 'glass', 4.5], [5.06, 2.35, -1.1, 'glass', 5.1], [5.06, 2.35, -0.3, 'glass', 5.7], [5.06, 2.35, 0.6, 'glass', 6.2],
          [5.06, 2.8, -2.4, 'glass', 6.8], [5.06, 2.8, -1.6, 'glass', 7.4], [5.06, 2.8, -0.8, 'glass', 8.0], [5.06, 2.8, 0.2, 'glass', 8.6], [5.06, 3.25, -2.2, 'glass', 9.2], [5.06, 3.25, -1.0, 'glass', 9.8], [5.06, 3.25, 0.3, 'glass', 10.4], [5.1, 1.2, -1.05, 'wood', 11.2]]
      },
      barrelL: { label: 'barrel', kind: 'barrel', part: 'barrelL', collider: 'barrelL', fuel: 17, fx: [-4.75, 0.7, 2.75], radius: 0.5, ash: [0.4, 0.4], next: [['crateL', 4.5]], bursts: [[-4.75, 0.9, 2.75, 'wood', 1.0], [-4.7, 0.6, 2.6, 'wood', 2.4], [-4.8, 0.8, 2.9, 'wood', 3.6]] },
      crateL: { label: 'crate', kind: 'crate', part: 'crateL', collider: 'crateL', fuel: 11, fx: [-3.95, 0.4, 3.1], radius: 0.4, ash: [0.34, 0.34], next: [], bursts: [[-3.95, 0.5, 3.1, 'wood', 0.8], [-4.0, 0.35, 3.0, 'wood', 2.0]] },
      barrelR1: { label: 'barrel', kind: 'barrel', part: 'barrelR1', collider: 'barrelR1', fuel: 17, fx: [4.85, 0.65, 1.8], radius: 0.5, ash: [0.4, 0.4], next: [], bursts: [[4.85, 0.9, 1.8, 'wood', 1.0], [4.8, 0.6, 1.7, 'wood', 2.3]] },
      barrelR2: { label: 'barrel', kind: 'barrel', part: 'barrelR2', collider: 'barrelR2', fuel: 17, fx: [4.45, 0.6, 2.55], radius: 0.48, ash: [0.38, 0.38], next: [['crateR', 4.2], ['barrelR1', 4.5]], bursts: [[4.45, 0.8, 2.55, 'wood', 1.0], [4.5, 0.5, 2.45, 'wood', 2.2]] },
      crateR: { label: 'crate', kind: 'crate', part: 'crateR', collider: 'crateR', fuel: 11, fx: [4.1, 0.42, 2.75], radius: 0.42, ash: [0.36, 0.36], next: [], bursts: [[4.1, 0.5, 2.75, 'wood', 0.8], [4.05, 0.35, 2.65, 'wood', 2.1]] },
      // structural nodes: no geometry of their own — they drive spreading fire + the soot/char overlay on walls & ceiling
      beams: { label: 'roof beams', kind: 'structure', fuel: 30, fx: [-0.4, 5.95, -1.2], radius: 1.8, next: [['wallRight', 3.5], ['wallLeft', 4.5]], bursts: [[-1.2, 5.9, -1.9, 'wood', 2.0], [0.4, 5.9, -0.9, 'wood', 4.0], [-0.3, 5.9, -0.1, 'wood', 6.0]] },
      wallRight: { label: 'right wall', kind: 'structure', fuel: 26, fx: [5.25, 3.0, -1.3], radius: 1.3, next: [] },
      wallLeft: { label: 'left wall', kind: 'structure', fuel: 26, fx: [-5.2, 3.0, -2.6], radius: 1.3, next: [] }
    },
    // scene-owned puppet parts (tags in tavern.js, pivots in world space)
    extraParts: {
      tableA: { tag: 'tableA', pivot: [-2.62, 0.35, 0.55] },
      tableB: { tag: 'tableB', pivot: [1.55, 0.35, 1.5] },
      barCounter: { tag: 'barCounter', pivot: [3.62, 0.18, -1.05] },
      hutch: { tag: 'hutch', pivot: [5.18, 0.2, -1.05] },
      runner1: { tag: 'runner1', pivot: [-0.1, 0.05, -1.895] },
      runner2: { tag: 'runner2', pivot: [-0.1, 0.05, -0.635] },
      runner3: { tag: 'runner3', pivot: [-0.1, 0.05, 0.625] },
      runner4: { tag: 'runner4', pivot: [-0.1, 0.05, 1.885] },
      barrelL: { tag: 'barrelL', pivot: [-4.75, 0.05, 2.75] },
      crateL: { tag: 'crateL', pivot: [-3.95, 0.05, 3.1] },
      barrelR1: { tag: 'barrelR1', pivot: [4.85, 0.05, 1.8] },
      barrelR2: { tag: 'barrelR2', pivot: [4.45, 0.05, 2.55] },
      crateR: { tag: 'crateR', pivot: [4.1, 0.05, 2.75] }
    },
    // soot/char zones on the architecture, driven by which burnables have caught
    sootZones: {
      back: ['banner-L', 'banner-R', 'tapestry', 'gallery-banner', 'crest', 'beams'],
      left: ['tableA', 'barrelL', 'crateL', 'front-door', 'wallLeft', 'gallery-banner'],
      right: ['tableB', 'barCounter', 'hutch', 'barrelR1', 'barrelR2', 'crateR', 'wallRight', 'tapestry'],
      ceil: ['beams', 'banner-L', 'banner-R', 'tapestry', 'gallery-banner', 'wallRight', 'wallLeft'],
      floor: ['runner1', 'runner2', 'runner3', 'runner4', 'tableA', 'tableB', 'barrelL', 'crateL', 'barrelR1', 'barrelR2', 'crateR', 'barCounter', 'hutch']
    },
    fire: {
      // ordered ignition schedule when the fire starts (object id, delay seconds)
      start: [['banner-L', 0.1], ['banner-R', 0.45], ['runner1', 0.9], ['tapestry', 4.2], ['beams', 5.4]]
    },
    venues: {
      tavern: {
        id: 'tavern', label: 'The Gilded Ram (tavern)',
        roles: { mira: 'server', bram: 'barkeep', igan: 'guest', elyra: 'guest' },
        layout: {}, colliders: null, routine: true,
        camera: { target: [1.55, 1.1, 0.55], dist: 7.6, yaw: 0.03, pitch: 0.085 }
      },
      fight_club: {
        id: 'fight_club', label: 'Fight club',
        roles: { mira: 'fighter', bram: 'fighter', igan: 'referee', elyra: 'barker' },
        layout: {
          tableA: { dx: -1.63, dz: -0.25, ry: 90 },
          tableB: { dx: 2.85, dz: 2.75, ry: 90 }
        },
        colliders: {
          tableA: { x0: -5.21, x1: -3.29, z0: -1.2, z1: 1.8 },
          tableB: { x0: 3.51, x1: 5.29, z0: 3.2, z1: 5.3 }
        },
        routine: false,
        camera: { target: [-0.25, 1.05, 0.45], dist: 6.5, yaw: 0.02, pitch: 0.16 }
      }
    },
    barks: {
      fireFirst: ['Fire! Fire!', 'The Gilded Ram is burning!', 'Fire! Sound the alarm!'],
      fireOther: ['Get out! This way!', 'The hearth! It\'s spreading!', 'Run! The door!', 'Move! Move!'],
      escapeDoor: ['Out! I\'m out!', 'The door — I made it!'],
      escapeWindow: ['Out the window!', 'No way through the door — the window!', 'Ugh — the sill!'],
      trapped: ['We\'re cut off!', 'No way out!', 'The fire — it\'s everywhere!'],
      fightCall: ['Place your bets!', 'Two silver on the big one!', 'Fight! Fight!', 'Make way for the pit!'],
      fightHit: ['Ooh!', 'Good blow!', 'Get him!', 'That\'ll leave a mark!'],
      fightDown: ['Down! He\'s down!', 'It\'s over!', 'Pay up!'],
      fightWin: ['A fine bout!', 'Next pair up!', 'Drinks on the winner!'],
      talk: ['Quiet night, is it?', 'Another round, please.', 'The stew\'s better than last week.', 'Mind the fire, it spits.', 'Have you heard the news?', 'Cold out there tonight.', 'The Rams won\'t forget that match.'],
      greet: ['Evenin\'.', 'Mind your step.', 'Welcome to the Gilded Ram.'],
      // tavern service dialogue (speech bubbles)
      miraAsk: ['What\'ll it be, {name}?', 'Another ale, {name}?', 'What can I get you, {name}?'],
      guestOrder: ['An ale, please.', 'Hot stew and an ale, Mira.', 'Something cold, if you please.', 'The usual, Mira.'],
      miraBar: ['Two ales, Bram.', 'Order up, Bram!', 'Two more for the room.'],
      bramReply: ['Coming right up.', 'On its way.', 'Here you go, Mira.'],
      miraServe: ['Here you are, {name}.', 'Mind, it\'s fresh.', 'There we go.'],
      guestThanks: ['Ah, grand.', 'Thank you, Mira.', 'That\'s the stuff.'],
      guestDrink: ['Ahh, that\'s better.', 'Good ale.', 'Warms the bones.'],
      guestChatA: ['Cold night, isn\'t it?', 'The stew smells fine tonight.', 'Bram\'s ale gets better every year.', 'Quiet evening, for once.'],
      guestChatB: ['Aye, colder than last winter.', 'Another round would settle it.', 'Don\'t jinx it.'],
      bramWork: ['Tankards never end...', 'Ale\'s flowing tonight.', 'Mind the wet ones.'],
      bramShow: ['Watch this!', 'Steady hands, now...', 'For my next trick!'],
      bramThanks: ['Thank you, thank you.', 'No applause, just drink.'],
      musicIntro: ['A tune for the Gilded Ram!', 'Something for the firelight.'],
      musicDone: ['That\'s your lot!', 'My fingers need a rest.'],
      applause: ['Grand playing!', 'Another tune!', 'Bravo!', 'Lovely stuff.'],
      igFire: ['Stew\'s coming along.', 'Keep the fire fed.', 'Nearly ready, that stew.'],
      miraFire: ['Smells ready.', 'A stir and it\'s done.'],
      miraTidy: ['Who left this mess?', 'Sticky table...', 'There. Clean.'],
      guestToast: ['To the Gilded Ram!', 'Good health!', 'To old friends!']
    },
    // guest seating: seat anchor + where the server stands across the table
    seats: {
      igan: { seat: 'seatA', serve: 'tableA_side', table: 'A' },
      elyra: { seat: 'seatB', serve: 'tableB_side', table: 'B' }
    }
  };

  // ---------------------------------------------------------------- navigation grid + A*
  function makeNav(bounds, cell, radius) {
    const cols = Math.round((bounds.x1 - bounds.x0) / cell);
    const rows = Math.round((bounds.z1 - bounds.z0) / cell);
    const base = new Uint8Array(cols * rows);
    const fire = new Uint8Array(cols * rows);
    const gScore = new Float32Array(cols * rows);
    const came = new Int32Array(cols * rows);
    const state = new Uint8Array(cols * rows); // 0 new, 1 open, 2 closed
    const heap = new Int32Array(cols * rows * 4);
    const heapF = new Float32Array(cols * rows * 4);
    let heapN = 0;
    const x0 = bounds.x0, z0 = bounds.z0;
    const cx = ix => x0 + (ix + 0.5) * cell;
    const cz = iz => z0 + (iz + 0.5) * cell;
    function setColliders(list) {
      base.fill(0);
      for (const r of list) {
        if (!r) continue;
        const ax = r.x0 - radius, bx = r.x1 + radius, az = r.z0 - radius, bz = r.z1 + radius;
        const i0 = Math.max(0, Math.floor((ax - x0) / cell)), i1 = Math.min(cols - 1, Math.floor((bx - x0) / cell));
        const j0 = Math.max(0, Math.floor((az - z0) / cell)), j1 = Math.min(rows - 1, Math.floor((bz - z0) / cell));
        for (let j = j0; j <= j1; j++) {
          const z = cz(j);
          if (z < az || z > bz) continue;
          for (let i = i0; i <= i1; i++) {
            const x = cx(i);
            if (x < ax || x > bx) continue;
            base[j * cols + i] = 1;
          }
        }
      }
    }
    const blockedAt = idx => base[idx] !== 0 || fire[idx] !== 0;
    function cellOf(x, z) {
      const i = clamp(Math.floor((x - x0) / cell), 0, cols - 1);
      const j = clamp(Math.floor((z - z0) / cell), 0, rows - 1);
      return j * cols + i;
    }
    function isFree(x, z) { return !blockedAt(cellOf(x, z)); }
    function nearestFree(idx) {
      if (!blockedAt(idx)) return idx;
      const si = idx % cols, sj = (idx - si) / cols;
      for (let r = 1; r <= 5; r++) {
        let best = -1, bd = 1e9;
        for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = si + di, j = sj + dj;
          if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
          const k = j * cols + i;
          if (blockedAt(k)) continue;
          const d = di * di + dj * dj;
          if (d < bd) { bd = d; best = k; }
        }
        if (best >= 0) return best;
      }
      return -1;
    }
    function push(idx, f) {
      let n = heapN++;
      while (n > 0) {
        const p = (n - 1) >> 1;
        if (heapF[p] <= f) break;
        heap[n] = heap[p]; heapF[n] = heapF[p]; n = p;
      }
      heap[n] = idx; heapF[n] = f;
    }
    function pop() {
      const top = heap[0];
      heapN--;
      if (heapN > 0) {
        const last = heap[heapN], lf = heapF[heapN];
        let n = 0;
        for (;;) {
          let c = n * 2 + 1;
          if (c >= heapN) break;
          if (c + 1 < heapN && heapF[c + 1] < heapF[c]) c++;
          if (heapF[c] >= lf) break;
          heap[n] = heap[c]; heapF[n] = heapF[c]; n = c;
        }
        heap[n] = last; heapF[n] = lf;
      }
      return top;
    }
    const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
    function lineFree(ax, az, bx, bz) {
      // supercover DDA: every grid cell the segment touches must be free (corner grazes count as blocked)
      let i = clamp(Math.floor((ax - x0) / cell), 0, cols - 1), j = clamp(Math.floor((az - z0) / cell), 0, rows - 1);
      const ei = clamp(Math.floor((bx - x0) / cell), 0, cols - 1), ej = clamp(Math.floor((bz - z0) / cell), 0, rows - 1);
      if (blockedAt(j * cols + i)) return false;
      const dx = bx - ax, dz = bz - az;
      const si = dx > 0 ? 1 : dx < 0 ? -1 : 0, sj = dz > 0 ? 1 : dz < 0 ? -1 : 0;
      const tdx = si ? Math.abs(cell / dx) : Infinity, tdz = sj ? Math.abs(cell / dz) : Infinity;
      let tmx = si ? (x0 + (i + (si > 0 ? 1 : 0)) * cell - ax) / dx : Infinity;
      let tmz = sj ? (z0 + (j + (sj > 0 ? 1 : 0)) * cell - az) / dz : Infinity;
      let guard = 0;
      while ((i !== ei || j !== ej) && guard++ < cols + rows + 8) {
        if (tmx < tmz - 1e-9) {
          i += si; tmx += tdx;
          if (i < 0 || i >= cols || blockedAt(j * cols + i)) return false;
        } else if (tmz < tmx - 1e-9) {
          j += sj; tmz += tdz;
          if (j < 0 || j >= rows || blockedAt(j * cols + i)) return false;
        } else {
          const ni = i + si, nj = j + sj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) return false;
          if (blockedAt(j * cols + ni) || blockedAt(nj * cols + i) || blockedAt(nj * cols + ni)) return false;
          i = ni; j = nj; tmx += tdx; tmz += tdz;
        }
      }
      return true;
    }
    function findPath(sx, sz, tx, tz, allowBlockedEnd) {
      const sIdx = nearestFree(cellOf(sx, sz));
      const gCell = cellOf(tx, tz);
      let gIdx;
      if (blockedAt(gCell)) { if (!allowBlockedEnd) return null; gIdx = nearestFree(gCell); if (gIdx < 0) return null; }
      else gIdx = gCell;
      if (sIdx < 0 || gIdx < 0) return null;
      if (sIdx === gIdx) return [{ x: sx, z: sz }, { x: tx, z: tz }];
      gScore.fill(Infinity); came.fill(-1); state.fill(0); heapN = 0;
      const gi = gIdx % cols, gj = (gIdx - gi) / cols;
      gScore[sIdx] = 0; state[sIdx] = 1;
      push(sIdx, 0);
      let found = false;
      while (heapN > 0) {
        const cur = pop();
        if (state[cur] === 2) continue;
        state[cur] = 2;
        if (cur === gIdx) { found = true; break; }
        const ci = cur % cols, cj = (cur - ci) / cols;
        for (const [di, dj, cost] of DIRS) {
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const nk = nj * cols + ni;
          if (blockedAt(nk)) continue;
          if (di && dj && (blockedAt(cj * cols + ni) || blockedAt(nj * cols + ci))) continue;
          const ng = gScore[cur] + cost;
          if (ng < gScore[nk]) {
            gScore[nk] = ng; came[nk] = cur;
            const dx = Math.abs(gi - ni), dz = Math.abs(gj - nj);
            const h = Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
            state[nk] = 1; push(nk, ng + h);
          }
        }
      }
      if (!found) return null;
      const cells = [];
      for (let k = gIdx; k >= 0; k = came[k]) { cells.push(k); if (k === sIdx) break; }
      cells.reverse();
      // string-pull smoothing on the grid, keeping the exact start/target points
      const out = [{ x: sx, z: sz }];
      let i = 0;
      while (i < cells.length - 1) {
        const a = cells[i], ai = a % cols, aj = (a - ai) / cols;
        let j = cells.length - 1;
        for (; j > i + 1; j--) {
          const b = cells[j], bi = b % cols, bj = (b - bi) / cols;
          if (lineFree(cx(ai), cz(aj), cx(bi), cz(bj))) break;
        }
        const b = cells[j], bi = b % cols, bj = (b - bi) / cols;
        out.push({ x: cx(bi), z: cz(bj) });
        i = j;
      }
      out.push({ x: tx, z: tz });
      return out;
    }
    function blockCircle(x, z, r) {
      const i0 = Math.max(0, Math.floor((x - r - x0) / cell)), i1 = Math.min(cols - 1, Math.floor((x + r - x0) / cell));
      const j0 = Math.max(0, Math.floor((z - r - z0) / cell)), j1 = Math.min(rows - 1, Math.floor((z + r - z0) / cell));
      const r2 = r * r;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = cx(i) - x, dz = cz(j) - z;
        if (dx * dx + dz * dz <= r2) fire[j * cols + i] = 1;
      }
    }
    function blockRect(r, pad) {
      const ax = r.x0 - pad, bx = r.x1 + pad, az = r.z0 - pad, bz = r.z1 + pad;
      const i0 = Math.max(0, Math.floor((ax - x0) / cell)), i1 = Math.min(cols - 1, Math.floor((bx - x0) / cell));
      const j0 = Math.max(0, Math.floor((az - z0) / cell)), j1 = Math.min(rows - 1, Math.floor((bz - z0) / cell));
      for (let j = j0; j <= j1; j++) {
        const z = cz(j);
        if (z < az || z > bz) continue;
        for (let i = i0; i <= i1; i++) {
          const x = cx(i);
          if (x >= ax && x <= bx) fire[j * cols + i] = 1;
        }
      }
    }
    return { cols, rows, cell, x0, z0, cx, cz, cellOf, isFree, findPath, setColliders, blockedAt,
      clearFire: () => fire.fill(0), blockCircle, blockRect,
      nearestFreeXZ(x, z) { const k = nearestFree(cellOf(x, z)); return k < 0 ? null : { x: cx(k % cols), z: cz((k - (k % cols)) / cols) }; } };
  }

  // ---------------------------------------------------------------- helpers: action durations / plan steps
  const FALLBACK_ACT = { idle: { loop: true }, walk: { loop: true }, sit: { loop: true }, kneel: { loop: true }, crouch: { loop: true },
    guard: { loop: true }, arms_crossed: { loop: true }, idle_look: { loop: true }, judge: { loop: true } };
  function makeActions(defs) {
    const out = Object.assign({}, FALLBACK_ACT);
    if (defs) for (const k of Object.keys(defs)) {
      const d = defs[k];
      if (d && typeof d === 'object') out[k] = { loop: d.loop !== false, dur: +d.dur > 0 ? +d.dur : 0 };
    }
    return out;
  }
  const go = (x, z, o) => Object.assign({ type: 'goto', x, z }, o || {});
  const act = (mode, dur, o) => Object.assign({ type: 'act', mode, dur }, o || {});
  const face = (o) => Object.assign({ type: 'face', dur: 0.1 }, o || {});
  const waitS = (dur, mode) => ({ type: 'wait', dur, mode: mode || 'idle' });
  const exitS = via => ({ type: 'exit', via });

  // ---------------------------------------------------------------- createSim
  function createSim(options) {
    const opts = options || {};
    const scene = opts.scene || DEFAULT_SCENE;
    const actions = makeActions(opts.actions);
    const rng = rng32(opts.seed == null ? 0x51f15e : opts.seed);
    const b = scene.bounds;
    const nav = makeNav(b, b.cell || 0.2, b.radius == null ? 0.2 : b.radius);
    const anchors = scene.anchors;
    const actorDefs = scene.actors;
    const venues = scene.venues;
    const barks = scene.barks || {};
    const BRAIN_DT = 0.1;

    const sim = {
      time: 0, scene, nav, rng, paused: false, env: { timeOfDay: 'dusk', weather: 'clear', weatherInt: 0 },
      actors: new Map(), objects: {}, objectList: [], fire: { active: false, startT: 0, level: 0, smoke: 0, burntOut: false },
      soot: { back: 0, left: 0, right: 0, ceil: 0, floor: 0 },
      venueId: 'tavern', events: [], reserved: new Map(), parts: {}, pending: [],
      scheduledSays: [], event: { kind: null, by: null, until: 0, id: 0 }, musicAt: 0, tendAt: 0, juggleAt: 0,
      match: { phase: 'idle', t: 0, nextAt: 1e9, hp: {}, winner: null, hits: [], round: 1, cheerAt: 0, barkAt: 0 }
    };

    // --- objects
    function resetObjects() {
      sim.objectList.length = 0; sim.pending.length = 0;
      sim.objects = {};
      for (const id of Object.keys(scene.objects)) {
        const src = scene.objects[id];
        const o = Object.assign({ id, state: 'intact', t: 0, intensity: 0, spreads: [], paintedK: -1, paintedState: '', burstIdx: 0, _prog: 0 }, src, { fx: src.fx.slice(), next: (src.next || []).map(n => n.slice()) });
        sim.objects[id] = o; sim.objectList.push(o);
      }
      sim.fire.active = false; sim.fire.level = 0; sim.fire.smoke = 0; sim.fire.burntOut = false; sim.fire.startT = 0;
      for (const k of Object.keys(sim.soot)) sim.soot[k] = 0;
    }
    const venue = () => venues[sim.venueId] || venues.tavern;

    // --- colliders / nav
    function currentColliders() {
      const out = {};
      for (const k of Object.keys(scene.colliders)) out[k] = scene.colliders[k];
      const v = venue();
      if (v.colliders) for (const k of Object.keys(v.colliders)) out[k] = v.colliders[k];
      for (const k of Object.keys(out)) { const o = sim.objects[k]; if (o && o.state === 'charred' && o.collider) delete out[k]; }
      return out;
    }
    function rebuildNav() {
      nav.setColliders(Object.values(currentColliders()));
      updateFireBlock();
    }
    function updateFireBlock() {
      nav.clearFire();
      const cols = currentColliders();
      for (const o of sim.objectList) {
        if (o.state !== 'burning' || o.t < 0.45) continue;
        if (o.kind === 'runner') nav.blockCircle(o.fx[0], o.fx[2], 0.78);
        else if (o.kind === 'furniture' || o.kind === 'barrel' || o.kind === 'crate') {
          const r = cols[o.collider] || scene.colliders[o.collider];
          if (r) nav.blockRect(r, 0.12);
        }
      }
    }

    // --- actors
    function makeActor(id) {
      const def = actorDefs[id];
      const traits = def.traits || {};
      return {
        id, name: def.name || id, traits, role: 'guest', active: false, outside: false,
        x: 0, z: 0, yaw: 0, mode: 'idle', walking: false, speed: 0,
        needs: { energy: 0.86, warmth: 0.82, thirst: 0.8, social: 0.72, fun: 0.68 },
        workDrive: 0.3, fear: 0, knownFire: false, noticeAt: 0, startle: 0,
        plan: null, intent: null, activity: '', gait: null, lastIntent: '', nextDecision: 0, cd: {}, lockWith: null,
        order: { state: 'dry', drinkAt: 0, coolAt: 0, fed: 0 },
        seatKey: null, reactedEvent: 0, fidgetAt: 0,
        stepT: 0, lunge: null,
        hp: 100, guardUntil: 0, lastSay: -99, voice: 0
      };
    }
    for (const id of Object.keys(actorDefs)) sim.actors.set(id, makeActor(id));
    const actorArr = Array.from(sim.actors.values());
    let voiceSeq = 0;
    for (const a of actorArr) a.voice = (voiceSeq++ * 0.37) % 1;

    sim.venueId = venues[sim.venueId] ? sim.venueId : Object.keys(venues)[0] || 'tavern';
    if (!venues.tavern) venues.tavern = { id: 'tavern', label: 'Tavern', roles: {}, layout: {}, colliders: null, routine: true };

    function applyRoles() {
      const roles = venue().roles || {};
      for (const a of sim.actors.values()) a.role = roles[a.id] || 'guest';
    }
    function startSpot(a) {
      const v = venue();
      if (a.role === 'fighter') {
        const fighters = roleList('fighter');
        const idx = Math.max(0, fighters.indexOf(a.id));
        const an = anchors[idx % 2 ? 'pitB' : 'pitA'];
        return an ? [an.x, an.z, an.yaw] : [a.x, a.z, 0];
      }
      if (a.role === 'referee') { const an = anchors.ref_spot; return [an.x, an.z, an.yaw]; }
      if (a.role === 'barker') { const an = anchors.ring_5; return [an.x, an.z, an.yaw]; }
      if (a.role === 'spectator') { const an = anchors.ring_3; return [an.x, an.z, an.yaw]; }
      if (v.routine && actorDefs[a.id] && actorDefs[a.id].start) return actorDefs[a.id].start.slice();
      return [a.x || 0, a.z || 0, a.yaw || 0];
    }
    function roleList(role) {
      const out = [];
      for (const a of sim.actors.values()) if (a.role === role && a.active) out.push(a.id);
      return out;
    }
    function placeActor(a, spot) {
      a.x = spot[0]; a.z = spot[1]; a.yaw = spot[2] || 0; a.mode = 'idle'; a.walking = false; a.speed = 0;
      if (!nav.isFree(a.x, a.z)) { const p = nav.nearestFreeXZ(a.x, a.z); if (p) { a.x = p.x; a.z = p.z; } }
    }
    function resetActorState(a, keepActive) {
      cancelPlan(a);
      a.lockWith = null; a.outside = false; a.fear = 0; a.knownFire = false; a.noticeAt = 0; a.startle = 0;
      a.plan = null; a.intent = null; a.activity = ''; a.gait = null; a.lastIntent = ''; a.nextDecision = 0; a.cd = {}; a.lastSay = -99;
      a.order = { state: 'dry', drinkAt: 0, coolAt: 0, fed: 0 }; a.reactedEvent = 0; a.fidgetAt = 0;
      a.needs = { energy: 0.86, warmth: 0.82, thirst: 0.8, social: 0.72, fun: 0.68 };
      a.workDrive = 0.25 + a.voice * 0.35; a.hp = 100; a.guardUntil = 0;
      a.mode = 'idle'; a.walking = false; a.speed = 0;
      if (!keepActive) a.active = !!a.active;
      placeActor(a, startSpot(a));
    }

    // --- events / barks
    function emit(ev) { ev.t = Math.round(sim.time * 100) / 100; sim.events.push(ev); }
    function say(a, key, force) {
      if (!a || a.outside) return;
      const bank = barks[key] || (typeof key === 'string' && !barks[key] ? null : null);
      if (force && typeof key === 'string' && !bank) { emit({ type: 'say', actor: a.id, name: a.name, text: key, kind: 'bark' }); a.lastSay = sim.time; return; }
      if (!bank || !bank.length) return;
      if (!force && sim.time - a.lastSay < 5) return;
      const text = bank[Math.floor(rng() * bank.length) % bank.length];
      emit({ type: 'say', actor: a.id, name: a.name, text, kind: key });
      a.lastSay = sim.time;
    }
    function sayText(a, text) {
      if (!a || a.outside || !text) return;
      emit({ type: 'say', actor: a.id, name: a.name, text: String(text), kind: 'bark' });
      a.lastSay = sim.time;
    }
    function fillName(text, name) { return String(text).replace(/\{name\}/g, name || ''); }
    function pickLine(key, name, rngFn) {
      const bank = barks[key]; if (!bank || !bank.length) return '';
      return fillName(bank[Math.floor((rngFn || rng)() * bank.length) % bank.length], name);
    }
    function sayBank(a, key, force) {
      if (!a || a.outside) return;
      const bank = barks[key]; if (!bank || !bank.length) return;
      if (!force && sim.time - a.lastSay < 3.5) return;
      const text = fillName(bank[Math.floor(rng() * bank.length) % bank.length], a.name);
      emit({ type: 'say', actor: a.id, name: a.name, text, kind: key });
      a.lastSay = sim.time;
    }
    function scheduleSay(actorOrId, text, delay) {
      if (!text) return;
      const id = typeof actorOrId === 'string' ? actorOrId : actorOrId && actorOrId.id;
      if (!id) return;
      sim.scheduledSays.push({ id, text: String(text), at: sim.time + (delay || 0) });
    }
    sim.scheduleSay = scheduleSay;

    // --- reservations of shared anchors
    function anchorFree(key, who) {
      const r = sim.reserved.get(key);
      return !r || r === who;
    }
    function reserve(agent, keys) {
      if (!keys) return;
      for (const k of keys) if (k) sim.reserved.set(k, agent.id);
    }
    function releaseReserves(agent) {
      for (const [k, who] of sim.reserved) if (who === agent.id) sim.reserved.delete(k);
    }

    // --- plan executor
    function actionDur(mode) {
      const d = actions[mode];
      return d && !d.loop && d.dur > 0 ? d.dur : 2.4;
    }
    function walkSpeedOf(a) { return 0.78; }
    function runSpeedOf(a) { return Math.max(1.8, +a.traits.speed || 2.1); }

    function beginStep(agent) {
      const plan = agent.plan; if (!plan) return;
      const step = plan.steps[plan.i];
      plan.step = step || null; plan.t = 0; plan.path = null; plan.pathI = 0;
      if (!step) { finishPlan(agent); return; }
      if (step.type === 'goto') {
        let path = step.path || null;
        if (!step.path) path = nav.findPath(agent.x, agent.z, step.x, step.z, !!step.allowBlocked);
        if (!path || !path.length) { finishPlan(agent, 'failed'); return; }
        plan.path = path; plan.pathI = 0; agent.gait = step.gait || null;
        agent.mode = 'walk'; agent.walking = true; agent.speed = step.run ? runSpeedOf(agent) : (step.speed || walkSpeedOf(agent));
        if (path.length <= 2 && Math.hypot(agent.x - step.x, agent.z - step.z) < 0.06) { arriveStep(agent); }
      } else if (step.type === 'act' || step.type === 'wait') {
        agent.mode = step.mode || 'idle'; agent.walking = false; agent.speed = 0; agent.gait = null;
        if (step.face != null) agent.yaw = step.face;
        else if (step.faceTo) { const t = sim.actors.get(step.faceTo); if (t) agent.yaw = yawTo(agent.x, agent.z, t.x, t.z); }
        plan.dur = step.dur != null ? step.dur : actionDur(step.mode || 'idle');
        if (!(plan.dur > 0)) plan.dur = 1.6;
      } else if (step.type === 'face') {
        agent.walking = false; agent.speed = 0; agent.gait = null;
        if (step.yaw != null) agent.yaw = step.yaw;
        else if (step.actor) { const t = sim.actors.get(step.actor); if (t) agent.yaw = yawTo(agent.x, agent.z, t.x, t.z); }
        else if (step.x != null) agent.yaw = yawTo(agent.x, agent.z, step.x, step.z);
        plan.dur = step.dur || 0.1;
        if (agent.mode === 'walk') agent.mode = 'idle';
      } else if (step.type === 'say') {
        sayText(agent, step.text);
        nextStep(agent);
      } else if (step.type === 'call') {
        try { if (typeof step.fn === 'function') step.fn(agent, sim, step); } catch (e) { /* keep sim alive */ }
        if (agent.plan === plan) nextStep(agent);
      } else if (step.type === 'exit') {
        escapeActor(agent, step.via);
      } else {
        nextStep(agent);
      }
    }
    function arriveStep(agent) {
      const plan = agent.plan; if (!plan) return;
      const step = plan.step;
      if (step && step.x != null) { agent.x = step.x; agent.z = step.z; }
      if (step && step.face != null) agent.yaw = step.face;
      nextStep(agent);
    }
    function nextStep(agent) {
      const plan = agent.plan; if (!plan) return;
      plan.i++;
      if (plan.i >= plan.steps.length) { finishPlan(agent); return; }
      beginStep(agent);
    }
    function finishPlan(agent, reason) {
      const plan = agent.plan; if (!plan) return;
      const completed = reason !== 'failed';
      agent.plan = null; agent.intent = null;
      agent.walking = false; agent.speed = 0; agent.gait = null;
      if (agent.mode === 'walk') agent.mode = 'idle';
      releaseReserves(agent);
      if (agent.lockWith) {
        const other = sim.actors.get(agent.lockWith);
        agent.lockWith = null;
        if (other && other.lockWith === agent.id) {
          other.lockWith = null;
          if (other.plan && other.plan.intent && other.plan.intent.indexOf('social') === 0 && !completed) { other.plan = null; other.intent = null; other.walking = false; if (other.mode === 'walk') other.mode = 'idle'; releaseReserves(other); other.nextDecision = sim.time + 0.1; }
        }
      }
      if (plan.steer) agent.nextDecision = sim.time + 0.1;
      else agent.nextDecision = sim.time + 0.06 + rng() * 0.1;
      if (completed && plan.onDone) { try { plan.onDone(agent, sim); } catch (e) { /* keep sim alive */ } }
    }
    function cancelPlan(agent) {
      const plan = agent.plan; if (!plan) return;
      if (agent.lockWith) {
        const other = sim.actors.get(agent.lockWith);
        agent.lockWith = null;
        if (other && other.lockWith === agent.id) {
          other.lockWith = null;
          if (other.plan && other.plan.intent && other.plan.intent.indexOf('social') === 0) { other.plan = null; other.intent = null; other.walking = false; if (other.mode === 'walk') other.mode = 'idle'; releaseReserves(other); other.nextDecision = sim.time + 0.15; }
        }
      }
      agent.plan = null; agent.intent = null; releaseReserves(agent);
      agent.walking = false; agent.speed = 0; agent.gait = null;
      if (agent.mode === 'walk') agent.mode = 'idle';
    }
    function setPlan(agent, steps, intent, o) {
      if (!steps || !steps.length) return false;
      if (agent.plan) {
        // drop the old plan without running its completion effect, but keep reservations it may share unless replaced
        const old = agent.plan;
        if (old.reserves) for (const k of old.reserves) if (sim.reserved.get(k) === agent.id) sim.reserved.delete(k);
        if (agent.lockWith) {
          const other = sim.actors.get(agent.lockWith); agent.lockWith = null;
          if (other && other.lockWith === agent.id) { other.lockWith = null; if (other.plan && other.plan.intent && other.plan.intent.indexOf('social') === 0) { other.plan = null; other.intent = null; other.mode = 'idle'; other.walking = false; other.nextDecision = sim.time + 0.2; releaseReserves(other); } }
        }
        agent.plan = null;
      }
      o = o || {};
      agent.plan = { steps, i: 0, step: null, t: 0, dur: 0, path: null, pathI: 0, intent, reserves: o.reserves || null, onDone: o.onDone || null, steer: !!o.steer, hard: !!o.hard };
      agent.intent = intent;
      agent.activity = o.label || o.activity || intent;
      reserve(agent, o.reserves);
      beginStep(agent);
      return !!agent.plan || agent.outside;
    }

    function updatePlan(agent, dt) {
      const plan = agent.plan; if (!plan) return;
      const step = plan.step; if (!step) return;
      if (step.type === 'goto') {
        const path = plan.path; if (!path) return;
        let remaining = agent.speed * dt;
        while (remaining > 0 && plan.pathI < path.length) {
          const wp = path[plan.pathI];
          const dx = wp.x - agent.x, dz = wp.z - agent.z, d = Math.hypot(dx, dz);
          if (d <= remaining + 1e-6) { agent.x = wp.x; agent.z = wp.z; remaining -= d; plan.pathI++; }
          else { const k = remaining / d; agent.x += dx * k; agent.z += dz * k; remaining = 0; }
        }
        if (plan.pathI >= path.length) {
          agent.x = step.x; agent.z = step.z;
          if (step.face != null) agent.yaw = step.face;
          nextStep(agent);
        } else {
          const wp = path[plan.pathI];
          if (Math.hypot(wp.x - agent.x, wp.z - agent.z) > 1e-4) agent.yaw = yawTo(agent.x, agent.z, wp.x, wp.z);
        }
        return;
      }
      plan.t += dt;
      if (step.faceTo) { const t = sim.actors.get(step.faceTo); if (t) agent.yaw = yawTo(agent.x, agent.z, t.x, t.z); }
      if ((step.type === 'act' || step.type === 'wait' || step.type === 'face') && plan.t >= plan.dur) nextStep(agent);
    }

    // --- perception / fire
    function anyBurning() { for (const o of sim.objectList) if (o.state === 'burning') return true; return false; }
    function burningList() { const out = []; for (const o of sim.objectList) if (o.state === 'burning') out.push(o); return out; }
    function doorBlocked() { const o = sim.objects['front-door']; return !!o && o.state !== 'intact'; }
    function nearestFire(agent) {
      let best = null, bd = 1e9;
      for (const o of sim.objectList) {
        if (o.state !== 'burning') continue;
        const d = dist(agent.x, agent.z, o.fx[0], o.fx[2]);
        if (d < bd) { bd = d; best = o; }
      }
      return best ? { o: best, d: bd } : null;
    }
    function fireActiveNow() { return sim.fire.active || anyBurning() || sim.pending.length > 0; }

    // --- steering / emergency / intents
    function emergencyNow(agent) { return fireActiveNow() && agent.knownFire && (agent.fear > 0.42 || (agent.plan && agent.plan.intent === 'escape')); }

    function socialRequest(init, target) {
      if (!target || target === init || !target.active || target.outside) return false;
      if (target.lockWith || (target.plan && target.plan.intent && target.plan.intent.indexOf('social') === 0)) return false;
      if (target.plan && (target.plan.intent === 'escape' || target.plan.steer)) return false;
      if (fireActiveNow() && target.knownFire && target.fear > 0.42) return false;
      if (target.plan) { const old = target.plan; if (old.reserves) for (const k of old.reserves) if (sim.reserved.get(k) === target.id) sim.reserved.delete(k); target.plan = null; target.lockWith = null; }
      const reactions = ['nod', 'laugh', 'nod', 'shrug', 'shake_head', 'nod'];
      const react = reactions[Math.floor(rng() * reactions.length) % reactions.length];
      setPlan(target, [
        face({ actor: init.id, dur: 0.1 }),
        act('listen', 1.6 + rng() * 0.5, { faceTo: init.id }),
        act(react, 0.1, { faceTo: init.id }),
        act('talk', 1.3 + rng() * 0.5, { faceTo: init.id })
      ], 'social:listen', { cooldown: 'social', cooldownT: 0 });
      target.lockWith = init.id; init.lockWith = target.id;
      init.needs.social = Math.min(1, init.needs.social + 0.45);
      target.needs.social = Math.min(1, target.needs.social + 0.45);
      target.lastIntent = 'social';
      return true;
    }

    function approachPoint(init, target) {
      const dx = init.x - target.x, dz = init.z - target.z, d = Math.hypot(dx, dz);
      const base = d > 1e-3 ? Math.atan2(dx, dz) : 0;
      for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const a = base + off, x = target.x + Math.sin(a) * 0.98, z = target.z + Math.cos(a) * 0.98;
        if (nav.isFree(x, z)) {
          const p = nav.findPath(init.x, init.z, x, z);
          if (p) return { x, z };
        }
      }
      return null;
    }

    function reactDur(name) { return name === 'nod' ? 1.3 : name === 'shake_head' ? 1.35 : name === 'shrug' ? 1.35 : 1.5; }

    // ------------------------------------------------ tavern life: service loop, seated guests, music & juggling
    function planCall(fn) { return { type: 'call', fn }; }
    function endEventApplause() {
      for (const id of ['mira', 'bram']) {
        const a = sim.actors.get(id);
        if (a && a.active && !a.outside && !emergencyNow(a) && rng() < 0.9) scheduleSay(a.id, pickLine('applause', a.name), 0.35 + rng() * 0.9);
      }
    }
    function staffIntents(agent, s) {
      const tr = agent.traits, role = agent.role, out = [];
      const free = keys => keys.find(k => anchorFree(k, agent.id));
      const add = (id, util, cooldown, build) => { if (util > 0.02) out.push({ id, util: util + (rng() - 0.5) * 0.07, cooldown, build }); };
      if (role === 'server') {
        const waiting = [];
        for (const a of actorArr) {
          if (!a.active || a.outside || a.role !== 'guest') continue;
          const info = scene.seats && scene.seats[a.id]; if (!info) continue;
          const seat = anchors[info.seat]; if (!seat) continue;
          if (dist(a.x, a.z, seat.x, seat.z) > 0.42) continue;
          if (a.order.state !== 'dry' || s.time < a.order.coolAt) continue;
          if (a.plan && a.plan.intent && (a.plan.intent === 'guest:music' || a.plan.intent === 'guest:tend' || a.plan.intent === 'escape')) continue;
          waiting.push({ a, info });
        }
        if (waiting.length) add('serve', 2.4 + agent.workDrive * 0.6, 0.5, () => {
          const g = waiting[Math.floor(rng() * waiting.length) % waiting.length];
          const guest = g.a, info = g.info, seat = anchors[info.seat], spot = anchors[info.serve];
          if (!seat || !spot || !anchorFree(info.serve, agent.id)) return null;
          const pickup = free(['bar_front_1', 'bar_front_2', 'bar_front_3']); if (!pickup) return null;
          const p = anchors[pickup], bram = sim.actors.get('bram');
          const askLine = pickLine('miraAsk', guest.name), orderLine = pickLine('guestOrder', guest.name);
          const barLine = pickLine('miraBar', 'Bram'), replyLine = pickLine('bramReply', 'Mira');
          const serveLine = pickLine('miraServe', guest.name), thanks = pickLine('guestThanks', guest.name);
          const steps = [
            go(spot.x, spot.z, { face: spot.yaw, speed: 0.94 }),
            face({ actor: guest.id, dur: 0.12 }),
            planCall(() => { sayText(agent, askLine); scheduleSay(guest.id, orderLine, 0.8); guest.order.state = 'ordering'; }),
            act('talk', 1.7 + rng() * 0.4, { faceTo: guest.id }),
            go(p.x, p.z, { face: p.yaw, speed: 0.98 }),
            act('talk', 0.2, { face: 90 }),
            planCall(() => { sayText(agent, barLine); if (bram && bram.active && !bram.outside) scheduleSay(bram.id, replyLine, 0.7); }),
            act('talk', 1.1, { face: 90 }),
            act('serve', 1.3 + rng() * 0.3, { face: 90 }),
            go(spot.x, spot.z, { gait: 'walk_tray', face: spot.yaw, speed: 0.9 }),
            face({ actor: guest.id, dur: 0.1 }),
            planCall(() => { sayText(agent, serveLine); scheduleSay(guest.id, thanks, 0.45); guest.order.state = 'served'; guest.order.drinkAt = sim.time + 1.7; guest.order.coolAt = 0; }),
            act('serve', 2.4 + rng() * 0.6, { faceTo: guest.id }),
            go(p.x, p.z, { gait: 'walk_tray', face: p.yaw, speed: 0.92 }),
            act('serve', 0.8, { face: 90 })
          ];
          return { reserves: [pickup, info.serve], steps, label: 'serving ' + guest.name, onDone: a => { a.workDrive = 0.05; a.needs.social = Math.min(1, a.needs.social + 0.15); } };
        });
        if (!waiting.length) {
          add('serveRound', 0.95, 3.2, () => {
            const spot = free(['tableB_side', 'tableA_side']);
            const pickup = free(['bar_front_1', 'bar_front_2', 'bar_front_3']);
            if (!spot || !pickup) return null;
            const d = anchors[spot], p = anchors[pickup];
            return {
              reserves: [pickup, spot], label: 'serving the tables',
              steps: [
                go(p.x, p.z, { face: p.yaw, speed: 0.95 }), act('serve', 1.4 + rng() * 0.4, { face: 90 }),
                go(d.x, d.z, { gait: 'walk_tray', face: d.yaw, speed: 0.9 }), act('serve', 2.4 + rng() * 0.6, { face: d.yaw }),
                go(p.x, p.z, { gait: 'walk_tray', face: p.yaw, speed: 0.92 }), act('serve', 0.8, { face: 90 })
              ],
              onDone: a => { a.workDrive = 0.08; }
            };
          });
          add('tidy', 0.8, 4.5, () => {
            const spot = free(['tableB_side', 'tableA_side']); if (!spot) return null;
            const a = anchors[spot];
            return { reserves: [spot], label: spot === 'tableA_side' ? 'wiping the left table' : 'wiping the right table',
              steps: [go(a.x, a.z, { face: a.yaw, speed: 0.86 }), planCall(() => { if (rng() < 0.55) sayBank(agent, 'miraTidy', true); }), act('wipe_table', 4.2 + rng() * 1.5)],
              onDone: a2 => { a2.workDrive = Math.max(0.1, a2.workDrive - 0.15); a2.needs.fun = Math.min(1, a2.needs.fun + 0.1); } };
          });
          add('sweep', 0.64, 5, () => {
            const spot = free(['center_stage', 'center_open']); if (!spot) return null;
            const a = anchors[spot];
            return { reserves: [spot], label: 'sweeping the floor', steps: [go(a.x, a.z, { face: a.yaw, speed: 0.82 }), act('sweep', 4.6 + rng() * 1.6)] };
          });
          add('tendFire', 0.58, 6, () => {
            const spot = free(['hearth_2', 'hearth_1', 'hearth_3']); if (!spot) return null;
            const a = anchors[spot];
            return { reserves: [spot], label: 'stirring the cauldron', steps: [go(a.x, a.z, { face: a.yaw, speed: 0.84 }), planCall(() => { if (rng() < 0.55) sayBank(agent, 'miraFire', true); }), act('stir', 4.4 + rng() * 1.2)] };
          });
          add('polishBar', 0.52, 5.5, () => {
            const spot = free(['bar_front_1', 'bar_front_3', 'bar_front_2']); if (!spot) return null;
            const a = anchors[spot];
            return { reserves: [spot], label: 'polishing tankards at the bar', steps: [go(a.x, a.z, { face: a.yaw, speed: 0.84 }), act('work', 3.8 + rng() * 1.2, { face: 90 })] };
          });
        }
      }
      if (role === 'barkeep') {
        add('barkeep', 1.35 + agent.workDrive * 0.4, 0.35, () => {
          const spot = free(['bar_back_2', 'bar_back_1', 'bar_back_3', 'bar_back_4']); if (!spot) return null;
          const a = anchors[spot];
          const steps = [go(a.x, a.z, { face: a.yaw, speed: 0.85 })];
          const seq = [['work', 4.6 + rng() * 1.8], ['pour', 3.4 + rng() * 1.4], ['work', 3.2 + rng() * 1.4], [rng() < 0.5 ? 'idle_look' : 'work', 2.4 + rng() * 1.2]];
          steps.push(planCall(() => { if (rng() < 0.7) sayBank(agent, 'bramWork', true); }));
          for (const md of seq) steps.push(act(md[0], md[1], { face: a.yaw }));
          return { reserves: [spot], label: 'minding the bar', steps, onDone: a2 => { a2.workDrive = 0.06; } };
        });
      }
      return out;
    }
    function startBramShow(agent) {
      const spot = anchorFree('bar_back_2', agent.id) ? 'bar_back_2' : (anchorFree('bar_back_1', agent.id) ? 'bar_back_1' : 'bar_back_2');
      const a = anchors[spot]; const evId = (sim.event.id || 0) + 1;
      sim.juggleAt = sim.time + 62 + rng() * 20;
      const steps = [
        go(a.x, a.z, { face: -90, speed: 0.86 }),
        act('shrug', 0.1, { face: -90 }),
        planCall(() => { sim.event = { kind: 'juggle', by: agent.id, until: sim.time + 6.4, id: evId }; sayText(agent, pickLine('bramShow', agent.name)); }),
        act('juggle', 5.4 + rng() * 1.1, { face: -90 }),
        planCall(() => { if (sim.event.id === evId) sim.event.kind = null; sayText(agent, pickLine('bramThanks', agent.name)); endEventApplause(); })
      ];
      return setPlan(agent, steps, 'juggle', { reserves: [spot], label: 'juggling for the room' });
    }
    function guestTick(agent) {
      const info = scene.seats && scene.seats[agent.id]; if (!info) return;
      const seat = anchors[info.seat]; if (!seat) return;
      const t = sim.time;
      // a served drink (or an event reaction) interrupts whatever the guest was fidgeting with
      if (agent.order.state === 'served' && t >= agent.order.drinkAt && agent.plan && agent.plan.intent && agent.plan.intent.indexOf('guest:') === 0 && agent.plan.intent !== 'guest:drink' && agent.plan.intent !== 'guest:react') cancelPlan(agent);
      if (agent.plan) return;
      const atSeat = dist(agent.x, agent.z, seat.x, seat.z) < 0.3;
      if (!atSeat) { setPlan(agent, [go(seat.x, seat.z, { face: seat.yaw, speed: 0.86, allowBlocked: true })], 'guest:seat', { reserves: [info.seat], label: 'returning to the table' }); return; }
      if (agent.order.state === 'served' && t >= agent.order.drinkAt) {
        agent.order.state = 'drinking';
        const dur = 5.4 + rng() * 2.2;
        setPlan(agent, [act('sit_drink', dur, { face: seat.yaw })], 'guest:drink', {
          reserves: [info.seat], label: 'having a drink',
          onDone: a => { a.order.state = 'dry'; a.order.coolAt = sim.time + 1.5 + rng() * 2.0; a.order.fed = (a.order.fed || 0) + 1; a.fidgetAt = sim.time + 1.0; if (rng() < 0.72) scheduleSay(a.id, pickLine('guestDrink', a.name), 0.15); }
        });
        return;
      }
      if (sim.event.kind && sim.event.by !== agent.id && agent.reactedEvent !== sim.event.id) {
        agent.reactedEvent = sim.event.id;
        const music = sim.event.kind === 'music';
        const tx = music ? anchors.center_stage.x : anchors[anchors.bar_back_2 ? 'bar_back_2' : 'center_open'].x;
        const tz = music ? anchors.center_stage.z : anchors[anchors.bar_back_2 ? 'bar_back_2' : 'center_open'].z;
        const lookYaw = yawTo(seat.x, seat.z, tx, tz);
        setPlan(agent, [
          act(music ? 'sit_listen' : 'sit_laugh', 2.3 + rng() * 0.7, { face: lookYaw }),
          act('sit_clap', 2.3 + rng() * 0.5, { face: lookYaw })
        ], 'guest:react', { reserves: [info.seat], label: music ? 'listening to the lute' : 'watching the juggling', onDone: a => { if (rng() < 0.8) scheduleSay(a.id, pickLine('applause', a.name), 0.2 + rng() * 0.5); } });
        return;
      }
      if (agent.id === 'elyra' && !sim.event.kind && t >= sim.musicAt && agent.order.state === 'dry' && agent.order.fed > 0) {
        const stage = anchors.center_stage, evId = (sim.event.id || 0) + 1;
        sim.musicAt = t + 56 + rng() * 14;
        setPlan(agent, [
          go(stage.x, stage.z, { face: stage.yaw, speed: 0.86 }),
          face({ yaw: stage.yaw, dur: 0.1 }),
          planCall(() => { sim.event = { kind: 'music', by: agent.id, until: sim.time + 9.8, id: evId }; sayText(agent, pickLine('musicIntro', agent.name)); }),
          act('play_lute', 8.8 + rng() * 1.0, { face: stage.yaw }),
          planCall(() => { if (sim.event.id === evId) sim.event.kind = null; sayText(agent, pickLine('musicDone', agent.name)); endEventApplause(); }),
          go(seat.x, seat.z, { face: seat.yaw, speed: 0.86, allowBlocked: true })
        ], 'guest:music', { label: 'playing the lute for the room', onDone: a => { a.fidgetAt = sim.time + 1.4; a.order.coolAt = sim.time + 2; } });
        return;
      }
      if (agent.id === 'igan' && !sim.event.kind && t >= sim.tendAt && agent.order.state === 'dry' && agent.order.fed > 0) {
        const spot = anchors.hearth_1;
        sim.tendAt = t + 46 + rng() * 12;
        setPlan(agent, [
          go(spot.x, spot.z, { face: spot.yaw, speed: 0.94 }),
          face({ yaw: spot.yaw, dur: 0.1 }),
          planCall(() => { sayText(agent, pickLine('igFire', agent.name)); }),
          act('stir', 4.2 + rng() * 1.2, { face: spot.yaw }),
          go(seat.x, seat.z, { face: seat.yaw, speed: 0.94, allowBlocked: true })
        ], 'guest:tend', { label: 'stirring the cauldron', onDone: a => { a.fidgetAt = sim.time + 1.1; a.order.coolAt = sim.time + 1.5; } });
        return;
      }
      if (agent.fidgetAt && t < agent.fidgetAt) {
        setPlan(agent, [act('sit', Math.min(8, Math.max(0.8, agent.fidgetAt - t + 0.2)), { face: seat.yaw })], 'guest:sit', { reserves: [info.seat], label: 'sitting at the table' });
        return;
      }
      const roll = rng();
      if (agent.order.state === 'dry' && roll < 0.38) {
        setPlan(agent, [act('sit', 3.6 + rng() * 2.0, { face: seat.yaw })], 'guest:sit', { reserves: [info.seat], label: 'waiting for an order', onDone: a => { a.fidgetAt = sim.time + 0.3; } });
      } else if (roll < 0.66) {
        const line = pickLine(roll < 0.53 ? 'guestChatA' : 'guestChatB', agent.name);
        setPlan(agent, [act('sit_talk', 3.2 + rng() * 1.8, { face: seat.yaw })], 'guest:chat', { reserves: [info.seat], label: 'chatting at the table', onDone: a => { if (rng() < 0.85) scheduleSay(a.id, line, 0.2); a.fidgetAt = sim.time + 0.6 + rng() * 0.8; } });
      } else if (roll < 0.8) {
        setPlan(agent, [act('sit_laugh', 2.6 + rng() * 1.2, { face: seat.yaw })], 'guest:laugh', { reserves: [info.seat], label: 'laughing at the table', onDone: a => { a.fidgetAt = sim.time + 0.5; } });
      } else if (roll < 0.91) {
        setPlan(agent, [act('sit_toast', 3.0 + rng() * 1.2, { face: seat.yaw })], 'guest:toast', { reserves: [info.seat], label: 'raising a toast', onDone: a => { sayText(a, pickLine('guestToast', a.name)); a.fidgetAt = sim.time + 0.6; } });
      } else {
        setPlan(agent, [act('sit_think', 2.8 + rng() * 1.4, { face: seat.yaw })], 'guest:think', { reserves: [info.seat], label: 'lost in thought', onDone: a => { a.fidgetAt = sim.time + 0.5; } });
      }
    }
    function chooseIntent(agent) {
      if (sim.time < agent.nextDecision) return;
      if (agent.lockWith) return;
      const v = venue();
      if (!v.routine) { fightClubIdle(agent); return; }
      if (agent.role === 'guest') { guestTick(agent); return; }
      if (agent.id === 'bram' && !sim.event.kind && sim.time >= sim.juggleAt && rng() < 0.85) { if (startBramShow(agent)) return; }
      let cands = staffIntents(agent, sim);
      cands = cands.filter(c => (agent.cd[c.id] || 0) <= sim.time);
      if (!cands.length) { agent.nextDecision = sim.time + 0.4; return; }
      cands.sort((a, b) => b.util - a.util);
      for (const cand of cands) {
        const built = cand.build();
        if (!built) continue;
        agent.cd[cand.id] = sim.time + (cand.cooldown || 5) + rng() * 1.2;
        agent.lastIntent = cand.id;
        const ok = setPlan(agent, built.steps, cand.id, { reserves: built.reserves, onDone: built.onDone, label: built.label });
        if (ok && agent.plan) return;
        if (agent.outside) return;
      }
      agent.nextDecision = sim.time + 0.35;
    }

    // ------------------------------------------------ escape (emergency)
    function routeChoice(agent) {
      const routes = [];
      const door = anchors.door_inside, win = anchors.window_inside;
      if (!doorBlocked()) {
        const p = nav.findPath(agent.x, agent.z, door.x, door.z);
        if (p) routes.push({ via: 'door', anchor: 'door_inside', path: p, cost: pathLen(p) });
      }
      if (win) {
        const p = nav.findPath(agent.x, agent.z, win.x, win.z);
        if (p) routes.push({ via: 'window', anchor: 'window_inside', path: p, cost: pathLen(p) + 2.4 });
      }
      if (!routes.length) return null;
      routes.sort((a, b) => a.cost - b.cost);
      return routes[0];
    }
    function pathLen(p) { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return L; }
    function startEscape(agent) {
      const r = routeChoice(agent);
      if (!r) { startTrapped(agent); return; }
      buildEscapePlan(agent, r);
    }
    function buildEscapePlan(agent, r) {
      const a = anchors[r.anchor];
      const steps = [];
      // remaining path from the current position (the route was computed from the agent's position)
      steps.push(go(a.x, a.z, { face: a.yaw, run: true, path: r.path }));
      if (r.via === 'window') steps.push(act('jump', 0.95, { face: -90 }));
      steps.push(exitS(r.via));
      setPlan(agent, steps, 'escape', {});
      agent.escapeVia = r.via;
      agent.nextRouteCheck = sim.time + 0.45;
    }
    function startTrapped(agent) {
      if (!agent.plan || agent.plan.intent !== 'trapped') {
        say(agent, 'trapped');
        setPlan(agent, [act('crouch', 1.5, { face: 180 }), act('kneel', 1.4, { face: 180 })], 'trapped', {});
      }
      agent.nextRouteCheck = sim.time + 1.3;
    }
    function emergencyTick(agent) {
      const plan = agent.plan;
      if (!plan) { startEscape(agent); return; }
      if (plan.steer && plan.hard && plan.intent !== 'escape') return;
      if (plan.intent === 'escape') {
        if (sim.time < (agent.nextRouteCheck || 0)) return;
        agent.nextRouteCheck = sim.time + 0.45;
        const r = routeChoice(agent);
        if (!r) { startTrapped(agent); return; }
        if (r.via !== agent.escapeVia) { buildEscapePlan(agent, r); return; }
        // still same route: make sure the next waypoints are not burning under our feet
        if (!nav.isFree(agent.x, agent.z)) { buildEscapePlan(agent, r); }
        return;
      }
      if (plan.intent === 'trapped') {
        if (sim.time < (agent.nextRouteCheck || 0)) return;
        const r = routeChoice(agent);
        if (r) buildEscapePlan(agent, r); else agent.nextRouteCheck = sim.time + 1.3;
        return;
      }
      // routine / startle / social / match plans are dropped in favour of escaping
      if (plan.intent === 'startle' && plan.i < plan.steps.length && sim.time < (agent.startleUntil || 0)) return;
      startEscape(agent);
    }
    function escapeActor(agent, via) {
      if (agent.outside) return;
      if (agent.plan) { const p = agent.plan; if (p.reserves) for (const k of p.reserves) if (sim.reserved.get(k) === agent.id) sim.reserved.delete(k); }
      if (agent.lockWith) { const o = sim.actors.get(agent.lockWith); agent.lockWith = null; if (o && o.lockWith === agent.id) { o.lockWith = null; if (o.plan && o.plan.intent && o.plan.intent.indexOf('social') === 0) { o.plan = null; o.intent = null; o.walking = false; if (o.mode === 'walk') o.mode = 'idle'; o.nextDecision = sim.time + 0.15; releaseReserves(o); } } }
      agent.plan = null; agent.intent = null; agent.walking = false; agent.speed = 0; agent.mode = 'idle';
      agent.outside = true;
      const vx = via === 'window' ? -5.9 : -4.2, vz = via === 'window' ? -3.0 : -4.9;
      emit({ type: 'actor.escape', actor: agent.id, name: agent.name, via, x: vx, z: vz });
      say(agent, via === 'window' ? 'escapeWindow' : 'escapeDoor', true);
      let left = 0;
      for (const a of sim.actors.values()) if (a.active && !a.outside) left++;
      if (left === 0) emit({ type: 'all.escaped' });
    }

    // ------------------------------------------------ fire
    function startBurn(o) {
      if (o.state !== 'intact') return;
      o.state = 'burning'; o.t = 0; o.intensity = 0.12;
      o.spreads = (o.next || []).map(n => ({ id: n[0], at: n[1], done: false }));
      sim.fire.active = true;
      emit({ type: 'object.ignite', id: o.id, label: o.label, x: o.fx[0], y: o.fx[1], z: o.fx[2], kind: o.kind });
    }
    function ignite(id, delay) {
      const o = sim.objects[id]; if (!o || o.state !== 'intact') return false;
      let already = false;
      for (const p of sim.pending) if (p.id === id) { already = true; break; }
      if (already) return false;
      if (delay > 0) { sim.pending.push({ id, at: sim.time + delay }); sim.fire.active = true; return true; }
      startBurn(o);
      return true;
    }
    function charObject(o) {
      o.state = 'charred'; o.intensity = 0;
      emit({ type: 'object.charred', id: o.id });
      if (o.collider) rebuildNav();
      if (o.kind === 'runner') updateFireBlock();
    }
    function updateFire(dt) {
      if (sim.pending.length) {
        for (let i = sim.pending.length - 1; i >= 0; i--) {
          const p = sim.pending[i];
          if (sim.time >= p.at) { sim.pending.splice(i, 1); const o = sim.objects[p.id]; if (o && o.state === 'intact') startBurn(o); }
        }
      }
      let burning = 0, level = 0, any = false;
      for (const o of sim.objectList) {
        if (o.state === 'burning') {
          any = true; burning++;
          o.t += dt;
          o.intensity = clamp(o.t / 1.4, 0, 1) * (0.35 + 0.65 * clamp((o.fuel - o.t) / 2.2, 0, 1));
          for (const sp of o.spreads) {
            if (!sp.done && o.t >= sp.at) {
              sp.done = true;
              const tgt = sim.objects[sp.id];
              if (tgt && tgt.state === 'intact') startBurn(tgt);
            }
          }
          const bs = o.bursts;
          if (bs) while (o.burstIdx < bs.length && o.t >= bs[o.burstIdx][4]) {
            const b = bs[o.burstIdx++];
            emit({ type: 'object.burst', id: o.id, x: b[0], y: b[1], z: b[2], kind: b[3] });
          }
          level += o.intensity * (o.kind === 'runner' ? 0.45 : o.kind === 'structure' ? 0.8 : 1);
          o._prog = clamp(0.12 + 0.88 * o.t / (o.fuel * 0.62), 0, 1);
          if (o.t >= o.fuel) { charObject(o); o._prog = 1; }
        } else if (o.state === 'charred') o._prog = 1;
        else o._prog = 0;
      }
      // soot/char spread per architecture zone (walls, ceiling, floor): rises while things burn, stays after
      const zones = scene.sootZones;
      if (zones) for (const z of Object.keys(sim.soot)) {
        const ids = zones[z] || []; let mx = 0;
        for (const id of ids) { const o = sim.objects[id]; if (o && o._prog > mx) mx = o._prog; }
        const cur = sim.soot[z];
        sim.soot[z] = cur + (mx - cur) * (1 - Math.exp(-dt * (mx > cur ? 1.5 : 0.4)));
      }
      if (any || sim.pending.length) {
        sim.fire.level = clamp(level / 4.2, 0, 1);
        sim.fire.smoke = Math.min(0.62, sim.fire.smoke + dt * (0.025 + 0.14 * sim.fire.level));
      } else if (sim.fire.active) {
        sim.fire.active = false; sim.fire.level = 0; sim.fire.burntOut = true;
        emit({ type: 'fire.burntout' });
      } else {
        sim.fire.smoke = Math.max(0, sim.fire.smoke - dt * 0.12);
      }
      sim.fireBlockTimer = (sim.fireBlockTimer || 0) + dt;
      if (sim.fireBlockTimer > 0.2) { sim.fireBlockTimer = 0; updateFireBlock(); }
    }
    sim.igniteFire = function () {
      if (fireActiveNow()) return false;
      sim.fire.active = true; sim.fire.startT = sim.time; sim.fire.burntOut = false;
      emit({ type: 'fire.started' });
      let fireStart = sim.time;
      for (const a of sim.actors.values()) {
        if (!a.active || a.outside) continue;
        a.noticeAt = fireStart + 0.25 + a.voice * 0.55 + rng() * 0.2;
      }
      for (const [id, delay] of (scene.fire && scene.fire.start) || []) ignite(id, delay || 0);
      return true;
    };
    sim.igniteObject = function (id) {
      if (!id) return false;
      const key = String(id);
      if (/hearth|fire|rafters/i.test(key)) return sim.igniteFire();
      if (sim.objects[key]) return ignite(key, 0);
      const low = key.toLowerCase();
      for (const o of sim.objectList) {
        if (low.indexOf(o.id.toLowerCase()) >= 0 || (o.face && low.indexOf(o.face.toLowerCase()) >= 0) || (o.label && low.indexOf(o.label.toLowerCase()) >= 0)) {
          if (o.id === 'front-door' || o.kind === 'cloth' || o.kind === 'furniture' || o.kind === 'runner' || o.kind === 'barrel' || o.kind === 'crate') return ignite(o.id, 0);
        }
      }
      return false;
    };

    // ------------------------------------------------ fight club match
    function matchSet(agent, steps, tag) {
      if (agent.outside || !agent.active) return;
      if (agent.plan) {
        const it = agent.plan.intent || '';
        if (it === 'escape' || it === 'trapped' || it === 'startle' || agent.plan.steer) return;
        if (it.indexOf('fight') !== 0) return;
      }
      setPlan(agent, steps, 'fight' + (tag ? ':' + tag : ''), {});
      agent.lastIntent = 'fight';
    }
    function matchSay(agent, key, force) { say(agent, key, force); }
    function resetMatch(inFuture) {
      const m = sim.match;
      m.phase = 'idle'; m.t = 0; m.hp = {}; m.winner = null; m.hits.length = 0; m.round = 1;
      m.nextAt = sim.time + (inFuture == null ? 2.6 : inFuture);
    }
    function startCall(m) {
      const fighters = roleList('fighter');
      if (fighters.length < 2) { m.nextAt = sim.time + 6; return; }
      m.phase = 'call'; m.t = 0; m.winner = null; m.hits.length = 0;
      m.fighters = [fighters[0], fighters[1]];
      m.hp = {}; m.hp[m.fighters[0]] = 100; m.hp[m.fighters[1]] = 100;
      const A = sim.actors.get(m.fighters[0]), B = sim.actors.get(m.fighters[1]);
      matchSet(A, [go(anchors.pitA.x, anchors.pitA.z, { face: anchors.pitA.yaw, speed: 0.9 }), face({ actor: B.id, dur: 0.1 }), act('stretch', 0.1)], 'call');
      matchSet(B, [go(anchors.pitB.x, anchors.pitB.z, { face: anchors.pitB.yaw, speed: 0.9 }), face({ actor: A.id, dur: 0.1 }), act('stretch', 0.1)], 'call');
      const ref = sim.actors.get(roleList('referee')[0] || '');
      if (ref) matchSet(ref, [go(anchors.ref_spot.x, anchors.ref_spot.z, { face: anchors.ref_spot.yaw, speed: 0.85 }), act('arms_crossed', 2.2)], 'call');
      const barker = sim.actors.get(roleList('barker')[0] || '');
      if (barker) matchSet(barker, [go(anchors.ring_5.x, anchors.ring_5.z, { face: anchors.ring_5.yaw, speed: 0.85 }), act('point', 1.5, { face: 90 }), act('talk', 2.0, { face: 90 })], 'call');
      for (const id of roleList('spectator')) { const sp = sim.actors.get(id); if (sp) matchSet(sp, [go(anchors.ring_3.x, anchors.ring_3.z, { face: anchors.ring_3.yaw, speed: 0.85 }), act('idle', 2.0)], 'call'); }
      emit({ type: 'match.phase', phase: 'call', fighters: m.fighters.slice() });
      if (barker) matchSay(barker, 'fightCall');
    }
    function setFightGuard(agent, oppId) {
      matchSet(agent, [act('guard', 0.5, { faceTo: oppId })], 'ready');
    }
    function fighterAttack(m, A, B) {
      const kicks = rng() < 0.34;
      const mode = kicks ? 'kick' : 'punch';
      const dur = kicks ? 1.0 : 0.85;
      matchSet(A, [act(mode, dur, { faceTo: B.id })], 'atk');
      const hitAt = sim.time + dur * 0.42;
      m.hits.push({ from: A.id, to: B.id, at: hitAt, dmg: Math.round((kicks ? 12 : 9) + rng() * (kicks ? 10 : 8) + (A.traits.brave || 0) * 5), done: false });
    }
    function fighterAct(m, id) {
      const A = sim.actors.get(id); if (!A || A.outside || A.plan) return;
      const oppId = m.fighters[0] === id ? m.fighters[1] : m.fighters[0];
      const B = sim.actors.get(oppId); if (!B) return;
      if (A.plan && A.plan.intent && A.plan.intent.indexOf('fight') === 0 && A.plan.intent !== 'fight:call') return;
      const inc = m.hits.find(h => h.to === id && !h.done && h.at > sim.time - 0.1 && h.at < sim.time + 0.9);
      if (inc && rng() < 0.38 + (A.traits.brave || 0) * 0.2) {
        if (rng() < 0.42) {
          A.guardUntil = inc.at + 0.22;
          matchSet(A, [act('guard', Math.max(0.55, inc.at - sim.time + 0.26), { faceTo: oppId })], 'def');
        } else {
          A.guardUntil = inc.at + 0.12;
          matchSet(A, [act('dodge', 0.85, { faceTo: oppId })], 'def');
        }
        return;
      }
      fighterAttack(m, A, B);
    }
    function crowdAct(m) {
      const phase = m.phase;
      const barker = sim.actors.get(roleList('barker')[0] || '');
      if (barker && !barker.outside && !barker.plan) {
        if (sim.time > m.barkAt) {
          m.barkAt = sim.time + 2.8 + rng() * 2.5;
          const key = phase === 'round' ? 'fightHit' : phase === 'down' || phase === 'over' ? 'fightWin' : 'fightCall';
          matchSay(barker, key, true);
        }
        if (phase === 'round' || phase === 'ready') {
          const a = anchors.ring_5;
          if (dist(barker.x, barker.z, a.x, a.z) > 0.45) matchSet(barker, [go(a.x, a.z, { face: a.yaw, speed: 0.85 }), act('point', 1.8, { face: 40 })], 'crowd');
          else matchSet(barker, [act(['point', 'cheer', 'clap', 'talk', 'offer', 'taunt'][Math.floor(rng() * 6) % 6], 1.4 + rng() * 0.9, { face: 40 })], 'crowd');
        }
      }
      const ref = sim.actors.get(roleList('referee')[0] || '');
      if (ref && !ref.outside && !ref.plan && (phase === 'round' || phase === 'ready' || phase === 'call')) {
        const a = anchors.ref_spot;
        if (dist(ref.x, ref.z, a.x, a.z) > 0.45) matchSet(ref, [go(a.x, a.z, { face: a.yaw, speed: 0.85 }), act('arms_crossed', 1.8, { face: 180 })], 'crowd');
        else matchSet(ref, [act(['arms_crossed', 'guard', 'idle_look', 'point', 'nod', 'shake_head'][Math.floor(rng() * 6) % 6], 1.4 + rng() * 1.0, { face: 180 })], 'crowd');
      }
      for (const sid of roleList('spectator')) {
        const sp = sim.actors.get(sid); if (!sp || sp.outside || sp.plan) continue;
        const a = anchors.ring_3;
        if (dist(sp.x, sp.z, a.x, a.z) > 0.45) matchSet(sp, [go(a.x, a.z, { face: a.yaw, speed: 0.85 }), act('cheer', 1.8, { face: 180 })], 'crowd');
        else matchSet(sp, [act(['cheer', 'clap', 'taunt', 'laugh', 'drink', 'toast', 'point'][Math.floor(rng() * 7) % 7], 1.5 + rng() * 0.9, { face: 180 })], 'crowd');
      }
    }
    function fightClubIdle(agent) {
      if (agent.plan) return;
      const m = sim.match;
      if (m.phase !== 'idle') return;
      const role = agent.role;
      if (role === 'fighter') {
        const fighters = roleList('fighter');
        const idx = Math.max(0, fighters.indexOf(agent.id));
        const an = anchors[idx % 2 ? 'pitB' : 'pitA'];
        if (dist(agent.x, agent.z, an.x, an.z) > 0.4) matchSet(agent, [go(an.x, an.z, { face: an.yaw, speed: 0.8 }), act('idle', 1.6, { face: an.yaw })], 'idle'); else matchSet(agent, [act(['idle', 'arms_crossed', 'stretch', 'flex'][Math.floor(rng() * 4) % 4], 1.3 + rng() * 0.8, { face: an.yaw })], 'idle');
      } else if (role === 'referee') {
        const an = anchors.ref_spot;
        if (dist(agent.x, agent.z, an.x, an.z) > 0.4) matchSet(agent, [go(an.x, an.z, { face: an.yaw, speed: 0.8 }), act('arms_crossed', 1.8)], 'idle'); else matchSet(agent, [act(['arms_crossed', 'idle', 'idle_look'][Math.floor(rng() * 3) % 3], 1.5 + rng() * 0.8, { face: an.yaw })], 'idle');
      } else if (role === 'barker') {
        const an = anchors.ring_5;
        if (dist(agent.x, agent.z, an.x, an.z) > 0.4) matchSet(agent, [go(an.x, an.z, { face: an.yaw, speed: 0.8 }), act('talk', 1.8, { face: 40 })], 'idle'); else matchSet(agent, [act(['talk', 'point', 'offer', 'wave', 'idle_look'][Math.floor(rng() * 5) % 5], 1.4 + rng() * 0.9, { face: 40 })], 'idle');
      } else {
        matchSet(agent, [act('idle', 1.5 + rng() * 0.8)], 'idle');
      }
    }
    function updateMatch(dt) {
      if (sim.venueId !== 'fight_club') return;
      const m = sim.match;
      if (fireActiveNow()) {
        if (m.phase !== 'idle') { m.phase = 'idle'; m.t = 0; m.hits.length = 0; m.nextAt = sim.time + 14; emit({ type: 'match.aborted' }); }
        return;
      }
      if (sim.paused) return;
      m.t += dt;
      const fighters = roleList('fighter');
      if (m.phase === 'idle') {
        if (sim.time >= m.nextAt) startCall(m);
        return;
      }
      if (m.phase === 'call') {
        const A = sim.actors.get(m.fighters && m.fighters[0]), B = sim.actors.get(m.fighters && m.fighters[1]);
        if (!A || !B || A.outside || B.outside) { resetMatch(4); return; }
        const aa = anchors.pitA, ab = anchors.pitB;
        if (!A.plan) matchSet(A, [act('stretch', 2.4)], 'call');
        if (!B.plan) matchSet(B, [act('shrug', 0.1), act('guard', 1.5, { faceTo: A.id })], 'call');
        const nearA = dist(A.x, A.z, aa.x, aa.z) < 0.28 && !A.plan || (A.plan && A.plan.intent === 'fight:call' && A.plan.i >= A.plan.steps.length - 1);
        const nearB = dist(B.x, B.z, ab.x, ab.z) < 0.28;
        if (dist(A.x, A.z, aa.x, aa.z) < 0.3 && dist(B.x, B.z, ab.x, ab.z) < 0.3 && m.t > 2.2) {
          m.phase = 'ready'; m.t = 0;
          A.hp = 100; B.hp = 100; m.hp[A.id] = 100; m.hp[B.id] = 100; m.hits.length = 0;
          setPlan(A, [act('guard', 0.8, { faceTo: B.id })], 'fight:ready', {});
          setPlan(B, [act('guard', 0.8, { faceTo: A.id })], 'fight:ready', {});
          emit({ type: 'match.phase', phase: 'ready', fighters: m.fighters.slice() });
        } else if (m.t > 6) { resetMatch(4); }
        return;
      }
      if (m.phase === 'ready') {
        const A = sim.actors.get(m.fighters[0]), B = sim.actors.get(m.fighters[1]);
        if (!A || !B || A.outside || B.outside) { resetMatch(4); return; }
        if (!A.plan) setFightGuard(A, B.id);
        if (!B.plan) setFightGuard(B, A.id);
        crowdAct(m);
        if (m.t > 1.5) { m.phase = 'round'; m.t = 0; emit({ type: 'match.phase', phase: 'round', fighters: m.fighters.slice() }); const bkr = sim.actors.get(roleList('barker')[0] || ''); if (bkr) matchSay(bkr, 'fightCall', true); }
        return;
      }
      if (m.phase === 'round') {
        const A = sim.actors.get(m.fighters[0]), B = sim.actors.get(m.fighters[1]);
        if (!A || !B || A.outside || B.outside) { resetMatch(4); return; }
        // resolve scheduled hits
        for (const h of m.hits) {
          if (h.done || sim.time < h.at) continue;
          h.done = true;
          const from = sim.actors.get(h.from), v = sim.actors.get(h.to);
          if (!from || !v || v.outside || m.phase !== 'round') continue;
          const guarded = v.guardUntil > sim.time;
          const dmg = Math.max(1, Math.round(h.dmg * (guarded ? 0.28 : 1)));
          m.hp[v.id] = Math.max(0, (m.hp[v.id] == null ? 100 : m.hp[v.id]) - dmg);
          emit({ type: 'hit', from: from.id, to: v.id, dmg, guarded, x: v.x, z: v.z });
          if (m.hp[v.id] <= 0) {
            m.phase = 'down'; m.t = 0; m.winner = from.id; m.hits.length = 0;
            const loser = v, winner = from;
            setPlan(loser, [act('stagger', 0.1), act('trip', 0.1)], 'fight:down', {});
            setPlan(winner, [act('cheer', 1.5, { faceTo: loser.id }), act('flex', 1.8, { faceTo: loser.id })], 'fight:down', {});
            const ref = sim.actors.get(roleList('referee')[0] || '');
            if (ref) setPlan(ref, [act('point', 1.5, { faceTo: loser.id }), act('help', 1.5, { faceTo: loser.id })], 'fight:down', {});
            const bkr = sim.actors.get(roleList('barker')[0] || '');
            if (bkr) { setPlan(bkr, [act('cheer', 2.0, { face: 40 }), act('clap', 1.8, { face: 40 })], 'fight:down', {}); matchSay(bkr, 'fightDown', true); }
            emit({ type: 'match.phase', phase: 'down', winner: winner.id, loser: loser.id });
            return;
          }
          if (!guarded && dmg >= 8) {
            setPlan(v, [act(dmg > 15 ? 'stagger' : 'hit', 0.1, { faceTo: from.id })], 'fight:hit', {});
          }
        }
        fighterAct(m, m.fighters[0]);
        fighterAct(m, m.fighters[1]);
        crowdAct(m);
        if (m.t > 45) resetMatch(4);
        return;
      }
      if (m.phase === 'down') {
        const winner = sim.actors.get(m.winner || '');
        const loserId = m.fighters.find(id => id !== m.winner), loser = sim.actors.get(loserId || '');
        if (winner && !winner.plan) matchSet(winner, [act('cheer', 1.4, { faceTo: loserId }), act('flex', 1.6, { faceTo: loserId })], 'down');
        if (loser && !loser.plan) matchSet(loser, [act('kneel', 1.8)], 'down');
        if (m.t > 3.0) {
          m.phase = 'over'; m.t = 0;
          const bkr = sim.actors.get(roleList('barker')[0] || '');
          if (bkr) { setPlan(bkr, [act('toast', 2.0, { face: 40 }), act('drink', 1.8, { face: 40 })], 'fight:over', {}); matchSay(bkr, 'fightWin', true); }
          if (winner) setPlan(winner, [act('cheer', 1.5, { faceTo: loserId }), act('toast', 2.0, { faceTo: loserId })], 'fight:over', {});
          if (loser) setPlan(loser, [act('kneel', 2.2, winner ? { faceTo: winner.id } : { face: 0 })], 'fight:over', {});
          emit({ type: 'match.phase', phase: 'over', winner: m.winner });
        }
        return;
      }
      if (m.phase === 'over') {
        if (m.t > 3.2) {
          const winner = m.winner;
          resetMatch(2.8);
          emit({ type: 'match.phase', phase: 'idle', winner });
        }
      }
    }

    // ------------------------------------------------ brain tick / needs / fear
    function brainTick(agent, dt) {
      if (!agent.active) return;
      if (agent.outside) { return; }
      const plan = agent.plan;
      if (fireActiveNow()) {
        // notice the fire
        if (!agent.knownFire && sim.time >= agent.noticeAt && agent.noticeAt > 0) {
          agent.knownFire = true;
          agent.fear = Math.max(agent.fear, 0.3);
          const nf = nearestFire(agent);
          const fy = nf ? nf.o : null;
          const yaw = fy ? yawTo(agent.x, agent.z, fy.fx[0], fy.fx[2]) : 180;
          const st = 0.55 + rng() * 0.35;
          agent.startleUntil = sim.time + st;
          // interrupt any social partner cleanly
          cancelPlan(agent);
          // startle: turn to fire and freeze for a beat
          setPlan(agent, [face({ yaw, dur: 0.1 }), act('idle_look', st, { face: yaw })], 'startle', {});
          agent.fear = Math.max(agent.fear, 0.46);
          const firstWitness = (sim.fire.witnesses || 0) === 0;
          sim.fire.witnesses = (sim.fire.witnesses || 0) + 1;
          say(agent, firstWitness ? 'fireFirst' : 'fireOther', true);
          emit({ type: 'actor.notice', actor: agent.id, name: agent.name });
          return;
        }
        // fear dynamics
        const nf = nearestFire(agent);
        const prox = nf ? clamp(1 - nf.d / 6.5, 0, 1) : 0;
        const rate = (0.03 + 0.12 * prox + 0.1 * sim.fire.level) * (1.15 - (agent.traits.brave || 0.5) * 0.45);
        if (agent.knownFire) agent.fear = clamp(agent.fear + dt * rate, 0, 1);
        else agent.fear = Math.min(0.35, agent.fear + dt * 0.05);
        if (agent.knownFire && agent.fear > 0.42) {
          // never interrupt the initial startle beat before its time
          if (plan && plan.intent === 'startle' && sim.time < (agent.startleUntil || 0)) return;
          emergencyTick(agent);
          return;
        }
      } else {
        if (agent.knownFire && !fireActiveNow()) {
          // fire is out; if we already escaped, stay out; otherwise calm down and resume
          agent.fear = Math.max(0, agent.fear - dt * 0.12);
          if (agent.fear < 0.2) { agent.knownFire = false; agent.startle = 0; }
        } else agent.fear = Math.max(0, agent.fear - dt * 0.05);
        if (plan && (plan.intent === 'escape' || plan.intent === 'trapped')) {
          // fire gone mid-escape? finish escaping anyway if the room still smoulders; otherwise clear the plan
          if (!anyBurning() && !sim.pending.length) { cancelPlan(agent); agent.nextDecision = sim.time + 0.2; }
        }
      }
      if (agent.plan && agent.plan.steer) return;
      const v = venue();
      if (v.routine && agent.role === 'guest') { guestTick(agent); return; }
      if (!agent.plan) chooseIntent(agent);
    }

    function updateNeeds(agent, dt) {
      if (!agent.active || agent.outside) return;
      const n = agent.needs, tr = agent.traits, env = sim.env;
      const cold = env.weather === 'storm' || env.weather === 'rain' || env.weather === 'snow' || env.timeOfDay === 'night';
      const nearHearth = dist(agent.x, agent.z, -0.9, -2.6) < 2.1;
      n.social = clamp(n.social - dt / 52, 0, 1);
      n.fun = clamp(n.fun - dt / 70, 0, 1);
      n.thirst = clamp(n.thirst - dt / 105, 0, 1);
      n.energy = clamp(n.energy - dt / 270, 0, 1);
      if (nearHearth) n.warmth = clamp(n.warmth + dt / 11, 0, 1);
      else n.warmth = clamp(n.warmth - dt / (cold ? 75 : 185), 0, 1);
      agent.workDrive = clamp(agent.workDrive + dt / 26, 0, 1);
    }

    // ------------------------------------------------ steering / observation API
    sim.steer = function (id, cmd) {
      const a = sim.actors.get(id); if (!a || typeof cmd !== 'object' || !cmd) return false;
      if (!a.active) sim.setActorActive(id, true);
      if (a.outside) return false;
      let steps = null;
      if (Array.isArray(cmd.steps)) steps = cmd.steps.map(s => Object.assign({}, s));
      else {
        steps = [];
        if (cmd.say) steps.push({ type: 'say', text: String(cmd.say) });
        if (cmd.x != null && cmd.z != null) steps.push(go(+cmd.x, +cmd.z, { face: cmd.face != null ? +cmd.face : undefined, run: !!cmd.run, anchor: cmd.anchor }));
        else if (cmd.anchor && anchors[cmd.anchor]) { const an = anchors[cmd.anchor]; steps.push(go(an.x, an.z, { face: an.yaw })); }
        if (cmd.face != null && steps.length && steps[0].type === 'act') steps[0].face = +cmd.face;
        if (cmd.mode) steps.push(act(String(cmd.mode), +cmd.dur > 0 ? +cmd.dur : (cmd.dur === 0 ? 0 : undefined), { face: cmd.face != null ? +cmd.face : undefined }));
        else if (cmd.dur > 0) steps.push(waitS(+cmd.dur, cmd.idle || 'idle'));
      }
      if (!steps.length) return false;
      if (cmd.say && steps[0].type !== 'say' && !steps.some(s => s.type === 'say')) steps.push({ type: 'say', text: String(cmd.say) });
      if (cmd.face != null && steps[0].type === 'goto') steps[0].face = +cmd.face;
      if (cmd.face != null && steps[0].type === 'say' && steps[1] && steps[1].type === 'goto') steps[1].face = +cmd.face;
      const hard = cmd.priority == null || +cmd.priority >= 8;
      if (!hard && emergencyNow(a)) return false;
      // a steer plan replaces anything, including an escape, when hard
      cancelPlan(a);
      const ok = setPlan(a, steps, 'steer', { steer: true, hard });
      return ok;
    };
    sim.release = function (id) {
      const a = sim.actors.get(id); if (!a) return false;
      if (a.plan && a.plan.steer) cancelPlan(a);
      a.nextDecision = sim.time + 0.05;
      return true;
    };
    sim.stimulus = function (ev) {
      if (!ev || !ev.type) return;
      const type = String(ev.type).toLowerCase();
      if (type === 'say') {
        const who = ev.actor && sim.actors.get(ev.actor);
        for (const a of sim.actors.values()) {
          if (!a.active || a.outside || a === who || emergencyNow(a)) continue;
          if (a.lockWith || (a.plan && (a.plan.steer || (a.plan.intent || '').indexOf('fight') === 0))) continue;
          if (a.plan && (a.plan.intent === 'startle')) continue;
          if (who && dist(a.x, a.z, who.x, who.z) < 6.5 && rng() < 0.65) {
            if (a.plan) cancelPlan(a);
            setPlan(a, [face({ actor: who.id, dur: 0.1 }), act('listen', 1.4 + rng() * 0.8, { faceTo: who.id })], 'listen', {});
          }
        }
      } else if (type === 'shake' || type === 'impact') {
        for (const a of sim.actors.values()) {
          if (!a.active || a.outside || (a.plan && (a.plan.intent || '').indexOf('fight') === 0 && sim.venueId === 'fight_club')) continue;
          if (a.plan && (a.plan.intent === 'escape' || a.plan.intent === 'trapped' || a.plan.steer)) continue;
          if (a.knownFire && emergencyNow(a)) continue;
          if (a.plan) cancelPlan(a);
          const st = 0.5 + rng() * 0.25;
          setPlan(a, [act('crouch', 0.01, { face: a.yaw }), act('idle_look', st, { face: a.yaw })], 'startle', {});
          a.fear = Math.min(1, a.fear + 0.08);
        }
      } else if (type === 'chandelier_fall') {
        const cx = 2.55 + 0.34, cz = 0.75 + 0.22;
        for (const a of sim.actors.values()) {
          if (!a.active || a.outside) continue;
          if (dist(a.x, a.z, cx, cz) < 2.6) {
            const dx = a.x - cx, dz = a.z - cz, d = Math.hypot(dx, dz) || 1;
            let ex = clamp(a.x + dx / d * 0.9, b.x0 + 0.2, b.x1 - 0.2), ez = clamp(a.z + dz / d * 0.9, b.z0 + 0.2, b.z1 - 0.2);
            if (!nav.isFree(ex, ez)) { const p = nav.nearestFreeXZ(ex, ez); if (p) { ex = p.x; ez = p.z; } else { ex = a.x; ez = a.z; } }
            const p = nav.findPath(a.x, a.z, ex, ez);
            if (p) setPlan(a, [go(ex, ez, { run: true, path: p }), act('crouch', 1.1, { face: yawTo(ex, ez, cx, cz) })], 'startle', {});
          }
        }
      }
    };
    sim.setActorActive = function (id, on) {
      const a = sim.actors.get(id); if (!a) return false;
      on = !!on;
      if (a.active === on) return true;
      a.active = on;
      if (on) {
        // (re)introduce the actor at the venue's start spot with a fresh routine state
        resetActorState(a, true);
        a.active = true;
      } else {
        cancelPlan(a); a.outside = false; a.walking = false; a.mode = 'idle';
      }
      return true;
    };
    sim.activeActors = function () {
      const out = [];
      for (const a of sim.actors.values()) if (a.active && !a.outside) out.push({ id: a.id, name: a.name, role: a.role, x: a.x, z: a.z, yaw: a.yaw, mode: a.mode, intent: a.intent || a.lastIntent || 'idle', activity: a.activity || a.intent || a.mode || 'idle', gait: a.gait || null, fear: a.fear, order: a.order ? a.order.state : null });
      return out;
    };
    sim.observe = function (id) {
      const a = sim.actors.get(id); if (!a) return null;
      return {
        id: a.id, name: a.name, active: a.active, outside: a.outside, role: a.role, x: +a.x.toFixed(3), z: +a.z.toFixed(3), yaw: +a.yaw.toFixed(1),
        mode: a.mode, walking: a.walking, intent: a.intent, activity: a.activity || a.intent || a.mode || 'idle', lastIntent: a.lastIntent, fear: +a.fear.toFixed(3), knownFire: a.knownFire,
        order: a.order ? a.order.state : null,
        needs: { energy: +a.needs.energy.toFixed(2), warmth: +a.needs.warmth.toFixed(2), thirst: +a.needs.thirst.toFixed(2), social: +a.needs.social.toFixed(2), fun: +a.needs.fun.toFixed(2) },
        plan: a.plan ? { intent: a.plan.intent, step: a.plan.i + '/' + a.plan.steps.length, type: a.plan.step && a.plan.step.type } : null,
        steering: !!(a.plan && a.plan.steer)
      };
    };
    sim.snapshot = function () {
      const actors = []; for (const a of sim.actors.values()) actors.push(sim.observe(a.id));
      const objects = {};
      for (const o of sim.objectList) if (o.state !== 'intact') objects[o.id] = { state: o.state, k: +(clamp(o.t / o.fuel, 0, 1)).toFixed(2), intensity: +o.intensity.toFixed(2) };
      return { time: +sim.time.toFixed(2), venue: sim.venueId, paused: sim.paused, env: Object.assign({}, sim.env), actors, objects, fire: { active: fireActiveNow(), level: +sim.fire.level.toFixed(2), smoke: +sim.fire.smoke.toFixed(2), burntOut: sim.fire.burntOut }, soot: { back: +sim.soot.back.toFixed(2), left: +sim.soot.left.toFixed(2), right: +sim.soot.right.toFixed(2), ceil: +sim.soot.ceil.toFixed(2), floor: +sim.soot.floor.toFixed(2) }, match: { phase: sim.match.phase, winner: sim.match.winner, hp: Object.assign({}, sim.match.hp) } };
    };
    const validSteps = new Set(['goto', 'act', 'wait', 'face', 'say', 'exit']);
    sim.steer = (function (orig) {
      return function (id, cmd) {
        if (cmd && Array.isArray(cmd.steps)) cmd = Object.assign({}, cmd, { steps: cmd.steps.filter(s => s && validSteps.has(s.type) && s.type !== 'exit') });
        return orig(id, cmd);
      };
    })(sim.steer);

    // ------------------------------------------------ env / venue / reset
    sim.setTimeOfDay = function (tod) { if (['morning', 'noon', 'dusk', 'night'].includes(tod)) sim.env.timeOfDay = tod; };
    sim.setWeather = function (type, intensity) {
      if (['clear', 'rain', 'storm', 'fog', 'snow'].includes(type)) sim.env.weather = type;
      if (intensity != null) sim.env.weatherInt = clamp(+intensity || 0, 0, 1);
    };
    sim.setPaused = function (p) { sim.paused = !!p; };
    sim.pause = () => { sim.paused = true; };
    sim.resume = () => { sim.paused = false; };

    function resetAll() {
      // reset actors, objects, fire, match, nav
      for (const a of sim.actors.values()) {
        cancelPlan(a);
        a.lockWith = null; a.outside = false; a.fear = 0; a.knownFire = false; a.noticeAt = 0; a.startle = 0;
        a.plan = null; a.intent = null; a.activity = ''; a.gait = null; a.lastIntent = ''; a.nextDecision = 0; a.cd = {}; a.lastSay = -99;
        a.order = { state: 'dry', drinkAt: 0, coolAt: 0, fed: 0 }; a.reactedEvent = 0; a.fidgetAt = 0;
        a.seatKey = scene.seats && scene.seats[a.id] ? scene.seats[a.id].seat : null;
        a.needs = { energy: 0.86, warmth: 0.82, thirst: 0.8, social: 0.72, fun: 0.68 };
        a.workDrive = 0.25 + a.voice * 0.35; a.hp = 100; a.guardUntil = 0;
        a.mode = 'idle'; a.walking = false; a.speed = 0;
      }
      sim.reserved.clear();
      sim.scheduledSays.length = 0;
      sim.event = { kind: null, by: null, until: 0, id: (sim.event && sim.event.id) || 0 };
      sim.musicAt = sim.time + 24 + rng() * 8;
      sim.tendAt = sim.time + 9 + rng() * 5;
      sim.juggleAt = sim.time + 34 + rng() * 10;
      resetObjects();
      rebuildNav();
      sim.fire.witnesses = 0;
      placeActorsForVenue();
      resetMatch(undefined);
      updatePartPoses();
      emit({ type: 'reset' });
    }
    function placeActorsForVenue() {
      const v = venue();
      for (const a of sim.actors.values()) {
        let seated = false;
        if (v.routine) {
          const seatInfo = scene.seats && scene.seats[a.id];
          const seat = seatInfo && anchors[seatInfo.seat];
          if (seat) { a.x = seat.x; a.z = seat.z; a.yaw = seat.yaw || 0; seated = true; }
          else { const st = (actorDefs[a.id] && actorDefs[a.id].start) || [0, 0, 0]; a.x = st[0]; a.z = st[1]; a.yaw = st[2] || 0; }
        } else {
          const st = startSpot(a);
          a.x = st[0]; a.z = st[1]; a.yaw = st[2] || 0;
        }
        if (!seated && !nav.isFree(a.x, a.z)) { const p = nav.nearestFreeXZ(a.x, a.z); if (p) { a.x = p.x; a.z = p.z; } }
        a.mode = 'idle'; a.walking = false; a.speed = 0;
      }
    }
    sim.setVenue = function (id) {
      if (!venues[id]) return sim.venueId;
      sim.venueId = id;
      applyRoles();
      resetAll();
      emit({ type: 'venue.changed', venue: id });
      return id;
    };
    sim.reset = function () { resetAll(); };

    // ------------------------------------------------ parts / visuals data
    function updatePartPoses() {
      const parts = sim.parts;
      for (const k of Object.keys(parts)) delete parts[k];
      const v = venue();
      for (const o of sim.objectList) {
        if (!o.part) continue;
        const lay = (v.layout && v.layout[o.part]) || null;
        let dx = lay ? lay.dx || 0 : 0, dz = lay ? lay.dz || 0 : 0, ry = lay ? lay.ry || 0 : 0;
        let dy = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1, show = 1;
        if (o.state === 'burning') {
          const k = clamp(o.t / o.fuel, 0, 1);
          if (o.kind === 'furniture') {
            const c = clamp((k - 0.3) / 0.7, 0, 1);
            dy = -0.5 * c * c; rx = 9 * c; rz = 6 * c; sy = 1 - 0.55 * c; sx = 1 - 0.05 * c; sz = 1 - 0.05 * c;
          } else if (o.kind === 'barrel' || o.kind === 'crate') {
            const c = clamp((k - 0.3) / 0.7, 0, 1);
            dy = -0.4 * c * c; rx = 12 * c; sy = 1 - 0.6 * c;
          } else {
            // runner: flat mat, shrinks slightly as it burns
            sy = 1; sx = 1 - 0.02 * k; sz = 1 - 0.015 * k;
          }
        } else if (o.state === 'charred') {
          show = 0;
        }
        const entry = {};
        if (show === 0) entry.show = 0;
        else {
          if (dx || dy || dz) entry.pos = [dx, dy, dz];
          if (rx || ry || rz) entry.rot = [rx, ry, rz];
          if (sx !== 1 || sy !== 1 || sz !== 1) entry.scale = [sx, sy, sz];
        }
        if (Object.keys(entry).length) parts[o.part] = entry;
      }
    }
    const fireOut = [], charOut = [], noEvents = [];
    sim.fireVisuals = function () {
      fireOut.length = 0;
      for (const o of sim.objectList) {
        if (o.state !== 'burning') continue;
        const k = clamp(o.t / o.fuel, 0, 1);
        const top = o.kind === 'cloth' || o.kind === 'door' ? 0.45 : 0.1;
        const v = o._fv || (o._fv = { id: o.id, kind: o.kind, x: o.fx[0], y: 0, z: o.fx[2], radius: o.radius, intensity: 0, k: 0 });
        v.y = o.fx[1] + top;
        v.intensity = o.intensity; v.k = k;
        fireOut.push(v);
      }
      return fireOut;
    };
    sim.charredVisuals = function () {
      charOut.length = 0;
      for (const o of sim.objectList) {
        if (o.state !== 'charred' || o.kind === 'cloth' || o.kind === 'door' || o.kind === 'structure') continue;
        const v = o._cv || (o._cv = { id: o.id, kind: o.kind, x: o.fx[0], y: 0.045, z: o.fx[2], hx: 0, hz: 0, radius: o.radius });
        const ash = o.ash;
        v.hx = ash ? ash[0] : o.kind === 'runner' ? 0.5 : o.kind === 'furniture' ? o.radius * 0.72 : o.radius * 0.78;
        v.hz = ash ? ash[1] : o.kind === 'runner' ? 0.63 : o.kind === 'furniture' ? o.radius * 0.55 : o.radius * 0.78;
        charOut.push(v);
      }
      return charOut;
    };
    sim.choreo = function (state, id, info, t, idx) {
      const a = sim.actors.get(id); if (!a) return null;
      return { x: a.x, z: a.z, yaw: a.yaw, mode: a.mode || 'idle', walking: !!a.walking, speed: a.speed || 0.78, gait: a.walking && a.gait ? a.gait : undefined };
    };
    sim.drainEvents = function () { if (!sim.events.length) return noEvents; const out = sim.events; sim.events = []; return out; };
    sim.fireSmokeLevel = () => clamp(sim.fire.smoke, 0, 0.92);

    // ------------------------------------------------ main update
    sim.update = function (dt) {
      if (sim.paused) return;
      dt = clamp(+dt || 0, 0, 0.05);
      sim.time += dt;
      if (sim.scheduledSays.length) {
        for (let i = sim.scheduledSays.length - 1; i >= 0; i--) {
          const q = sim.scheduledSays[i];
          if (sim.time < q.at) continue;
          sim.scheduledSays.splice(i, 1);
          const a = sim.actors.get(q.id);
          if (a && a.active && !a.outside) emit({ type: 'say', actor: a.id, name: a.name, text: q.text, kind: 'bark' });
        }
      }
      if (sim.event.kind && sim.time >= sim.event.until) sim.event.kind = null;
      updateFire(dt);
      updateMatch(dt);
      for (const a of actorArr) if (a.active && !a.outside) { updateNeeds(a, dt); updatePlan(a, dt); }
      sim.brainAcc = (sim.brainAcc || 0) + dt;
      if (sim.brainAcc >= BRAIN_DT) {
        const step = sim.brainAcc; sim.brainAcc = 0;
        for (const a of actorArr) if (a.active) brainTick(a, step);
      }
      sim.partAcc = (sim.partAcc || 0) + dt;
      if (sim.partAcc >= 0.1) { sim.partAcc = 0; updatePartPoses(); }
    };

    // initial state
    applyRoles();
    resetAll();
    // keep one committed active set: the stage calls setActorActive explicitly
    for (const a of sim.actors.values()) a.active = false;
    resetMatch(1.8);
    sim.match.nextAt = sim.time + 2.2;
    sim.time = 0;

    return sim;
  }

  // Palette the world swaps to as the room burns: ENV swatches 0..33 turn to soot, charred timber and ash
  // (fire swatches 22..28 stay hot so flames/embers keep glowing through the palette resolve).
  const BURNT_PALETTE = [
    0x030405, 0x07070a, 0x0c0c10, 0x141316, 0x1d1a1c, 0x2d2828, 0x554b45, 0x8c8176,
    0x070605, 0x0d0a08, 0x15110d, 0x211912, 0x33271d, 0x554538, 0x7c6a57,
    0x382c1e, 0x55432a, 0x7c6640,
    0x1d0a08, 0x2e100d, 0x451812, 0x5e241a,
    0x3c1507, 0x742a0b, 0xbc4e13, 0xf07c1e, 0xffa63a, 0xffd06e, 0xfff0c0,
    0x0a0b08, 0x13120e, 0x1f1b15, 0x352e24,
    0x9a8d7c
  ];

  const api = { createSim, DEFAULT_SCENE, BURNT_PALETTE, makeActions };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGLiving = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
