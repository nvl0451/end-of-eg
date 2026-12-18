// Elderglen v2 — story core prototype (S0): deterministic "case constellation" generator.
// Pure data + seeded draws. No DOM, no LLM. Runs in the browser (window.EGStoryCore) and in Node (require).
//
// Compatibility with the kernel skeleton (engine/world.js): for a given seed the killer, the frame, the victim and the
// nine clue locations are drawn from the SAME rng streams (rngFor(seed,'skeleton','world') + clueLayout(seed)), so a case
// generated here describes the same deed the kernel already committed to.
//
// What the constellation adds on top of the kernel skeleton:
//  - means & source (who supplied the poison / blade / weight / trap, and what went missing),
//  - murder site (a concrete place in one of the eight spaces, used by clue c3 and the body/scene markers),
//  - a partial witness (what they saw, why they stay silent, what breaks them),
//  - 1-2 hidden layers (debt/writ, the Lady's letters, Igan's ledger, Mira's road, the rebels' pledge, the old pact, the wyrm),
//  - a frame setup (which lead points at the frame and what clears it),
//  - nine clue passports + an optional omen clue (physical carrier, discovery, burnable/stealable/plantable, what they contradict),
//  - per-character secret / alibi / knows / tells / breaking point,
//  - access gates for the six locations (herbalist ward, castle guard, night forest) with per-seed opening methods,
//  - the eight spaces (tavern interior, square, stables, hut ext+int, castle ext+int, forest) and where the existing art lives.
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- rng (identical to engine/rng.js)
  function hash32() {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < arguments.length; i++) {
      const s = String(arguments[i]);
      for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); }
    }
    h ^= 0xff; h = Math.imul(h, 16777619);
    return h >>> 0;
  }
  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rngFor = function () { return mulberry(hash32.apply(null, arguments)); };
  const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
  const clone = o => JSON.parse(JSON.stringify(o));

  // ---------------------------------------------------------------- kernel-compatible skeleton draws
  const CORE_IDS = ['lord_harmon', 'lady_harmon', 'elyra', 'igan', 'bram', 'mira'];
  const LOCATION_IDS = ['tavern', 'stables', 'herbalist_shack', 'lord_castle', 'village_square', 'forest'];
  const CORE_NAMES = { lord_harmon: 'Lord Harmon', lady_harmon: 'Lady Harmon', elyra: 'Elyra', igan: 'Igan', bram: 'Bram', mira: 'Mira' };
  const EXTRA_IDS = ['guard_adder', 'guard_viper', 'guard_cobra', 'guard_mamba', 'spy_red', 'spy_black', 'spy_ghost', 'hand_haystack', 'hand_stablehand', 'hand_foreman', 'local_heckler', 'local_comedian', 'rebel_rogue', 'rebel_guerilla', 'rebel_boss', 'spirit_influence', 'spirit_madness', 'spirit_serpent'];
  const VICTIMS = [
    { alias: 'Corvin Ash', occupation: 'tax collector', age: 44, race: 'Human', visible_cause: 'A thin cut beneath the ribs', hidden_detail: 'A waxy trace on his lips — he was drugged before the blow.' },
    { alias: 'Tobias Vane', occupation: 'tax assessor', age: 52, race: 'Human', visible_cause: 'A crushed temple and a broken cart wheel', hidden_detail: 'His ledger is missing and his hands smell of lamp oil.' },
    { alias: 'Sister Maude', occupation: 'wandering midwife', age: 39, race: 'Human', visible_cause: 'Lips stained blue and eyes wide open', hidden_detail: 'A needle puncture behind one ear.' },
    { alias: 'Willa Ash', occupation: 'village scribe', age: 27, race: 'Human', visible_cause: 'A swallowed tongue and a spilled ink pot', hidden_detail: 'A torn page hidden in her boot cuff.' }
  ];
  const METHODS = {
    lord_harmon: 'A quiet blade in the dark, done with a soldier\'s economy.',
    lady_harmon: 'A sweet cordial laced with tincture of foxglove.',
    elyra: 'A tincture that stops the heart and leaves no trace.',
    igan: 'A ledger-weight blow to the temple by the stable wall.',
    bram: 'A cellar fall made to look like an accident.',
    mira: 'A bottle of the Gilded Ram\'s best, spiked with nightshade.'
  };
  const MOTIVES = {
    lord_harmon: 'The dead knew what he did to the old village charter.',
    lady_harmon: 'The dead was carrying her letters to the Lord.',
    elyra: 'The dead was buying her remedies to poison someone she loved.',
    igan: 'The dead held his debt ledger and laughed.',
    bram: 'The dead was going to take the tavern for the Lord.',
    mira: 'The dead was going to take her out of Elderglen.'
  };
  const METHOD_KIND = { lord_harmon: 'blade', lady_harmon: 'poison', elyra: 'poison', igan: 'blunt', bram: 'fall', mira: 'poison' };
  // What the killer's own world leaves on a suspect-clue: c1 (definitive) points at the killer's trade, cloth and habits.
  const KILLER_TRACE = {
    mira: ['A serving rag stiff with wine and a thread of the Ram\'s crimson border.', 'The Gilded Ram\'s own cloth — worn by whoever carries the trays in that taproom.'],
    bram: ['A splinter of dark cellar oak and a keg-tap seal, still smelling of ale.', 'Only the taverner of the Gilded Ram keeps the cellar keys — and the tap seal is his.'],
    igan: ['A wisp of stable straw and a farrier\'s nail, bent like a hook.', 'Stable work and the smell of horse: someone from the stables stood here, and lingered.'],
    elyra: ['A pressed night-leaf and a thread of grey wool caught on a nail.', 'Herb-craft — gathered by someone who knows the forest\'s green and the herb-witch\'s door.'],
    lady_harmon: ['A silk thread snagged on a splinter, too fine for a commoner.', 'Expensive silk from a castle wardrobe — someone who wears noble cloth was there.'],
    lord_harmon: ['A chip of black keep-stone, sharp as a tooth, with mortar dust on it.', 'Stone from the keep itself: whoever left it came down from the castle walls.']
  };

  // ---------------------------------------------------------------- v4 showrunner pools: generated victims, varied motives & methods
  const VICTIM_FIRST = ['Willa','Corvin','Tobias','Maude','Ansel','Bettina','Cedric','Dahlia','Edric','Fenna','Garrick','Hesper','Isolde','Jorun','Kestrel','Linnea','Merek','Nessa','Orvin','Perrin','Quilla','Rowan','Sabine','Tamsin','Ulric','Vesper','Wren','Ysolde'];
  const VICTIM_LAST = ['Ash','Vane','Marrow','Thorne','Quill','Fenwick','Blackwater','Holloway','Crane','Dunmore','Grey','Larkspur','Moss','Nettles','Pike','Rook','Sallow','Tanner','Wick','Yarrow'];
  const VICTIM_ROLES = [
    { occupation: 'village scribe', tie: 'kept the parish ledger and every family\'s debts in a neat, unforgiving hand', secret: 'knew which of the village\'s great houses had been quietly selling its own.' },
    { occupation: 'tax assessor', tie: 'counted every roof and every hidden field in Elderglen', secret: 'carried a second, private tally of who had bribed whom.' },
    { occupation: 'wandering midwife', tie: 'had delivered half the village and been paid in secrets by the other half', secret: 'knew which noble child was not born where the cradle said.' },
    { occupation: 'chapel priest', tie: 'heard every confession in Elderglen and forgave none of the interesting ones', secret: 'kept a book of sins meant to be opened after a death.' },
    { occupation: 'horse-trader', tie: 'bought and sold half the stables\' stock on credit and gossip', secret: 'could prove the keep\'s horses had been sold twice to pay one debt.' },
    { occupation: 'cloth merchant', tie: 'dressed the keep and knew what every fine thread cost', secret: 'had a warehouse of smuggled silk that half the court owed for.' },
    { occupation: 'master stonemason', tie: 'built the keep\'s new wall and knew what the old one was hiding', secret: 'had been paid in gold to keep one cellar sealed forever.' },
    { occupation: 'night watchman', tie: 'walked the lanes at night and looked the other way for a price', secret: 'saw more of the village\'s night business than any lord\'s ledger.' },
    { occupation: 'goldsmith', tie: 'melted down the village\'s silver and remembered every coin that crossed the bench', secret: 'recognised a noble seal on a batch of forged coin.' },
    { occupation: 'apothecary\'s apprentice', tie: 'ground herbs for every cough and kept the poisonous stock counted', secret: 'knew which good family had bought enough nightshade to bury someone.' },
    { occupation: 'cartographer', tie: 'mapped the keep\'s lands and the forest paths that avoided the ward stones', secret: 'had drawn a second map of tunnels under the keep.' },
    { occupation: 'wandering notary', tie: 'drafted wills for half the village and knew who had changed their mind', secret: 'carried an unsigned will that would have beggared a great house.' },
    { occupation: 'bounty broker', tie: 'matched the Lord\'s warrants to the right desperate men', secret: 'had a list of who the Lord wanted dead before any judge heard a case.' },
    { occupation: 'singing master', tie: 'taught the Lady\'s household to sing and listened at every door on the way out', secret: 'had been paid to forget a song overheard through the solar door.' },
    { occupation: 'ferryman of the black mere', tie: 'ferried travellers across the black mere and knew who paid in coin and who in blood', secret: 'had rowed a nobleman across at midnight with a bundle that moved.' },
    { occupation: 'village schoolmaster', tie: 'taught the children their letters and remembered the lies their parents sent for', secret: 'kept letters proving a great man\'s son was born somewhere else.' }
  ];
  const VICTIM_FATES = [
    { visible_cause: 'A thin cut beneath the ribs', hidden_detail: 'A waxy trace on the lips — drugged before the blow.' },
    { visible_cause: 'A crushed temple and a broken cart wheel', hidden_detail: 'The ledger is missing and the hands smell of lamp oil.' },
    { visible_cause: 'Lips stained blue and eyes wide open', hidden_detail: 'A needle puncture behind one ear.' },
    { visible_cause: 'A swallowed tongue and a spilled ink pot', hidden_detail: 'A torn page hidden in the boot cuff.' },
    { visible_cause: 'A dark bruise at the throat and wet sleeves', hidden_detail: 'A fine grey powder under the fingernails.' },
    { visible_cause: 'A broken neck at the foot of the keep stair', hidden_detail: 'A wax seal pressed into the palm.' },
    { visible_cause: 'A small wound under the arm and no blood on the floor', hidden_detail: 'A thread of silk wound round the signet ring.' },
    { visible_cause: 'A cracked skull beside an overturned ale cup', hidden_detail: 'A bitter smell of almonds in the dregs.' }
  ];
  function generateVictim(seed) {
    const rv = rngFor(seed, 'victim', 'v4');
    const first = VICTIM_FIRST[Math.floor(rv() * VICTIM_FIRST.length)];
    const last = VICTIM_LAST[Math.floor(rv() * VICTIM_LAST.length)];
    const role = VICTIM_ROLES[Math.floor(rv() * VICTIM_ROLES.length)];
    const fate = VICTIM_FATES[Math.floor(rv() * VICTIM_FATES.length)];
    const age = 23 + Math.floor(rv() * 36);
    return { alias: first + ' ' + last, occupation: role.occupation, age, race: 'Human', visible_cause: fate.visible_cause, hidden_detail: fate.hidden_detail, found_at: 'village_square', tie: role.tie, secret: role.secret };
  }
  const CASE_MOTIVES = {
    lord_harmon: [
      '{alias} held the old charter that could have broken the Lord\'s claim to the village.',
      '{alias} was carrying the Lady\'s letters to the Lord\'s enemies — and the Lord knew it.',
      '{alias} had learned what was buried under the keep and meant to sell the secret.',
      '{alias} was about to publish a tally of the Lord\'s taxes that would have set the village alight.'
    ],
    lady_harmon: [
      '{alias} was carrying the Lady\'s letters to the Lord — one word of them would have ruined her.',
      '{alias} knew which cordial had left the stillroom and who had been meant to drink it.',
      '{alias} had begun to talk about a child born on the wrong side of the keep wall.',
      '{alias} threatened to tell the Lord where the Lady\'s true power came from.'
    ],
    elyra: [
      '{alias} was buying her remedies to poison someone she loved — and would have named her.',
      '{alias} had begun burning her herbs at the village edge and calling it witchery.',
      '{alias} knew who held the old pact and meant to sell the knowledge to the keep.',
      '{alias} was driving the village to a witch-hunt that would have ended at her door.'
    ],
    igan: [
      '{alias} held the debt ledger and laughed about it in the Ram.',
      '{alias} had promised to tell Mira what Igan had done to keep the stables afloat.',
      '{alias} was selling the stables\' debt to the Lord behind Igan\'s back.',
      '{alias} made certain Mira would never look at the stablemaster twice.'
    ],
    bram: [
      '{alias} was going to take the Ram for the Lord by forfeit and turn Mira out with the barrels.',
      '{alias} had found what Bram kept under the cellar hatch and meant to sell it.',
      '{alias} was teaching Mira to read the ledger and count her own way out.',
      '{alias} wanted the Ram\'s debts called in so the tavern would fall to him instead.'
    ],
    mira: [
      '{alias} was going to take her out of Elderglen and back to the father she was fleeing.',
      '{alias} had found the passage south she had paid for and meant to tell Bram.',
      '{alias} knew what Mira had put in the cellar and was going to tell the Lord.',
      '{alias} was about to name her in a scheme that would have hung her at the keep gate.'
    ]
  };
  const METHOD_STYLES = {
    poison: ['It was done quietly, over days, with no mark.', 'One cup was enough; the poison was meant to look like a fever.', 'The bitter dregs were hidden under spice.'],
    blade: ['A single stroke, neat and quick.', 'The blade was wiped by someone who knew where to stand.', 'The blow came from behind and was not repeated.'],
    blunt: ['One blow from the side, heavy enough to end a frail life.', 'The weight was swung by a hand used to heavy work.', 'The blow was struck in a narrow place where no one could swing freely.'],
    fall: ['The fall was prepared beforehand, not done in a temper.', 'Someone who knew the place set the trap and waited.', 'The fall was meant to look like an accident.'],
    decree: ['The scaffold did the killing, and the court was made to sign it.', 'A forged confession and a sealed writ put an innocent head on the block.']
  };
  const POLITICAL_SCAPEGOATS = ['a wandering tinker named Hollis', 'a stablehand called Tobin', 'a fishwife\'s son named Merric', 'an itinerant peddler called Sabin', 'a shepherd named Corwin', 'a dockside porter called Ferris'];
  const CASE_METHOD_KINDS = {
    lord_harmon: ['decree', 'decree', 'blade', 'poison', 'blunt'],
    lady_harmon: ['poison', 'poison', 'fall'],
    elyra: ['poison', 'poison', 'fall'],
    igan: ['blunt', 'blunt', 'blade'],
    bram: ['fall', 'poison', 'blunt'],
    mira: ['poison', 'poison', 'blade']
  };

  // Deterministic clue placement — exact copy of examples/elderglen/lib/data.js clueLayout(seed).
  function clueLayout(seed) {
    const order = LOCATION_IDS.slice();
    let a = ((Number(seed) || 0) >>> 0) ^ 0x9e3779b9;
    const next = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    const slots = [...order.slice(0, 3), ...order.slice(3, 6), ...order.slice(0, 3)];
    const out = {};
    slots.forEach((loc, i) => { out['c' + (i + 1)] = loc; });
    return out;
  }
  // Same draw order as createSkeleton(): killer (never Lord Harmon), frame, victim.
  function skeletonDraw(seed) {
    const r = rngFor(seed, 'skeleton', 'world');
    // v4: no one is above suspicion — the Lord has exactly the same chance as any other core character
    const killerId = CORE_IDS[Math.floor(r() * CORE_IDS.length)];
    const frameChoices = CORE_IDS.filter(id => id !== killerId);
    const frame = frameChoices[Math.floor(r() * frameChoices.length)] || null;
    const victim = generateVictim(seed);
    return { killerId, frame, victim, layout: clueLayout(seed) };
  }

  // ---------------------------------------------------------------- eight spaces (the village stage)
  const SPACES = {
    tavern_in: { id: 'tavern_in', location: 'tavern', label: 'The Gilded Ram — taproom', kind: 'interior', status: 'ready', asset: 'examples/elderglen-v2/public/scene/tavern.js + tavern-stage.js', cast: ['mira', 'bram', 'igan', 'elyra'] },
    square: { id: 'square', location: 'village_square', label: 'Village square', kind: 'exterior', status: 'preliminary', asset: 'examples/elderglen/square.js (EGMakeSquare, 699 lines) · preview docs/previews/village-square.png · skill ref square.reference.js', doublesAs: 'exterior hub for the tavern and the stables; roads to the forest, the hut and the keep', cast: [] },
    stables_in: { id: 'stables_in', location: 'stables', label: 'The stables — barn & yard', kind: 'interior', status: 'prototype', asset: null, cast: [] },
    hut_ext: { id: 'hut_ext', location: 'herbalist_shack', label: 'Herbalist\'s hut — garden, mere & crooked door', kind: 'exterior', status: 'exists-branch', asset: 'worktree end-of-eg-castle: examples/elderglen/herbalist.js + hut-paint.js (branches feat/heartwood-v19, feat/herbalist-mere-v7) · preview docs/previews/herbalist-720p.png', cast: [] },
    hut_in: { id: 'hut_in', location: 'herbalist_shack', label: 'Herbalist\'s hut — inside', kind: 'interior', status: 'prototype', asset: null, cast: [] },
    castle_ext: { id: 'castle_ext', location: 'lord_castle', label: 'The keep — gate, wyrm wall & stair', kind: 'exterior', status: 'exists-branch', asset: 'worktree end-of-eg-castle: examples/elderglen/castle.js + keep-paint.js (branch feat/castle-exterior) · preview docs/previews/castle-720p.png', cast: [] },
    castle_in: { id: 'castle_in', location: 'lord_castle', label: 'The keep — great hall & solar', kind: 'interior', status: 'prototype', asset: null, cast: [] },
    forest: { id: 'forest', location: 'forest', label: 'The forest — path, clearing & black mere', kind: 'exterior', status: 'prototype', asset: null, cast: [] }
  };
  const SPACES_BY_LOCATION = { tavern: ['tavern_in'], village_square: ['square'], stables: ['stables_in'], herbalist_shack: ['hut_ext', 'hut_in'], lord_castle: ['castle_ext', 'castle_in'], forest: ['forest'] };

  // Place labels are noun phrases (used as "near {label}", "leave {label}" …).
  const PLACES = {
    tavern_cellar: { id: 'tavern_cellar', location: 'tavern', space: 'tavern_in', zone: 'bar', anchor: 'bar_back_3', label: 'the cellar hatch behind the bar' },
    tavern_hearth: { id: 'tavern_hearth', location: 'tavern', space: 'tavern_in', zone: 'hearth', anchor: 'hearth_1', label: 'the taproom hearth' },
    tavern_backroom: { id: 'tavern_backroom', location: 'tavern', space: 'tavern_in', zone: 'bar', anchor: 'bar_back_4', label: 'the store-room off the taproom' },
    tavern_tables: { id: 'tavern_tables', location: 'tavern', space: 'tavern_in', zone: 'center', anchor: 'tableA_side', label: 'the taproom tables' },
    square_well: { id: 'square_well', location: 'village_square', space: 'square', zone: 'center', label: 'the village well' },
    square_market: { id: 'square_market', location: 'village_square', space: 'square', zone: 'market', label: 'the market stalls' },
    square_alley: { id: 'square_alley', location: 'village_square', space: 'square', zone: 'alley', label: 'the narrow lane off the square' },
    stable_stall: { id: 'stable_stall', location: 'stables', space: 'stables_in', zone: 'stall', label: 'the stalls' },
    stable_loft: { id: 'stable_loft', location: 'stables', space: 'stables_in', zone: 'loft', label: 'the hayloft' },
    stable_yard: { id: 'stable_yard', location: 'stables', space: 'stables_in', zone: 'yard', label: 'the stable yard' },
    hut_garden: { id: 'hut_garden', location: 'herbalist_shack', space: 'hut_ext', zone: 'garden', label: 'the herb garden' },
    hut_door: { id: 'hut_door', location: 'herbalist_shack', space: 'hut_ext', zone: 'door', label: 'the crooked door' },
    hut_kitchen: { id: 'hut_kitchen', location: 'herbalist_shack', space: 'hut_in', zone: 'hearth', label: 'the herbalist\'s hearth' },
    hut_shelf: { id: 'hut_shelf', location: 'herbalist_shack', space: 'hut_in', zone: 'shelf', label: 'the drying shelves' },
    castle_gate: { id: 'castle_gate', location: 'lord_castle', space: 'castle_ext', zone: 'gate', label: 'the keep gate' },
    castle_yard: { id: 'castle_yard', location: 'lord_castle', space: 'castle_ext', zone: 'yard', label: 'the keep yard' },
    castle_hall: { id: 'castle_hall', location: 'lord_castle', space: 'castle_in', zone: 'hall', label: 'the great hall' },
    castle_solar: { id: 'castle_solar', location: 'lord_castle', space: 'castle_in', zone: 'solar', label: 'the Lady\'s solar' },
    castle_stairs: { id: 'castle_stairs', location: 'lord_castle', space: 'castle_in', zone: 'stairs', label: 'the keep stair' },
    forest_path: { id: 'forest_path', location: 'forest', space: 'forest', zone: 'path', label: 'the forest path' },
    forest_clearing: { id: 'forest_clearing', location: 'forest', space: 'forest', zone: 'clearing', label: 'the moonlit clearing' },
    forest_bank: { id: 'forest_bank', location: 'forest', space: 'forest', zone: 'bank', label: 'the black mere bank' }
  };
  const PLACES_BY_LOCATION = {};
  for (const id of Object.keys(PLACES)) { const p = PLACES[id]; (PLACES_BY_LOCATION[p.location] = PLACES_BY_LOCATION[p.location] || []).push(p); }

  // ---------------------------------------------------------------- means / sources / sites
  // Each source: who can tell you something went missing, where traces of it live, and the weapon-clue wording.
  const SOURCES = {
    poison: [
      { id: 'ram_cellar', label: 'a bottle of the Ram\'s best from the cellar', holder: 'bram', place: 'tavern_cellar', item: 'it_wine', what: 'a bottle of the best vintage went missing from the cellar', fragment: 'A wine bottle wiped but not clean; the dregs smell bitter as almonds and nightshade.', detail: 'A bottle from the Gilded Ram\'s cellar behind the bar. The taverner counts every bottle — and one is missing.' },
      { id: 'castle_stillroom', label: 'a cordial bottle from the Lady\'s stillroom', holder: 'lady_harmon', place: 'castle_solar', item: 'it_draught', what: 'one of her cordial bottles is gone from the stillroom', fragment: 'A cut-glass drops-bottle, wiped, its rim still sticky and smelling of foxglove.', detail: 'A cordial bottle from the Lady\'s stillroom. She keeps the key, and she counts them.' },
      { id: 'elyra_garden', label: 'a phial of the herbalist\'s tincture', holder: 'elyra', place: 'hut_garden', item: 'it_herbs', what: 'some of her deadliest stock was taken from the garden', fragment: 'A small apothecary phial wiped clean, a thread of red cord still around its neck.', detail: 'Herb-craft from the herbalist\'s garden — she ties her phials with red cord, and she knows which herbs stop a heart.' },
      { id: 'forest_patch', label: 'a night-brew ground at the forest\'s edge', holder: 'elyra', place: 'forest_bank', item: 'it_herbs', what: 'someone has been cutting nightshade by the mere', fragment: 'A stained mortar and pestle buried under leaves at the forest\'s edge.', detail: 'Someone ground a night-brew in the forest. The nightshade beside it has been cut back by a careful hand.' }
    ],
    blade: [
      { id: 'ram_kitchen', label: 'a kitchen knife from the Ram', holder: 'bram', place: 'tavern_backroom', item: 'it_knife', what: 'a kitchen knife is gone from the Ram\'s block', fragment: 'A kitchen knife wiped but not clean; the blade smells of elderflower and lamp oil.', detail: 'A blade from the Gilded Ram\'s kitchen, stamped with the Ram\'s mark — the taverner\'s own.' },
      { id: 'castle_armory', label: 'a keep-issue dagger from the armoury', holder: 'lord_harmon', place: 'castle_yard', item: 'it_dagger', what: 'one dagger is missing from the armoury rack', fragment: 'A keep-issue dagger, wiped but spotted dark, its pommel stamped with the serpent.', detail: 'A blade from the Lord\'s armoury. Every one is logged by the gate watch — one is not in the rack.' },
      { id: 'stables_tool', label: 'a farrier\'s knife from the stables', holder: 'igan', place: 'stable_stall', item: 'it_knife', what: 'a farrier\'s knife is off its hook', fragment: 'A farrier\'s knife, wiped and re-oiled, still dark along the fuller.', detail: 'A stable tool from Igan\'s rack; the stablehands would notice it missing.' },
      { id: 'forest_hunter', label: 'a hunter\'s skinning knife', holder: 'elyra', place: 'forest_path', item: 'it_knife', what: 'a hunter stopped at her door to have a wound dressed — and his knife was gone after', fragment: 'A hunter\'s skinning knife, wrapped in waxed cloth, wiped but not clean.', detail: 'A forest knife, ground thin for skinning — someone who walks the trees at night carries it.' }
    ],
    blunt: [
      { id: 'stables_weight', label: 'a flat iron weight from the tack room', holder: 'igan', place: 'stable_stall', item: 'it_weight', what: 'a ledger weight is gone from his tack room', fragment: 'A flat iron weight crusted at the corner, a fleck of ink ground into the iron.', detail: 'A stable weight from Igan\'s tack room — the kind the stablemaster uses to hold down ledgers.' },
      { id: 'ram_hearth', label: 'the Ram\'s hearth poker', holder: 'bram', place: 'tavern_hearth', item: 'it_poker', what: 'the hearth poker has vanished from beside the fire', fragment: 'A cold iron poker, wiped but bent at the tip, ash ground into the grip.', detail: 'The Ram\'s own hearth poker, taken from beside the fire in the taproom.' },
      { id: 'ledger_weight', label: 'a brass-edged ledger weight from the dead\'s satchel', holder: 'lady_harmon', place: 'castle_solar', item: 'it_weight', what: 'the dead came to the castle to tally debts and left one of his weights behind', fragment: 'A brass-edged ledger weight, blood dried in the seam, ink on the corner.', detail: 'A clerk\'s ledger weight — the kind that holds down a tally of debts.' },
      { id: 'square_well', label: 'a loose stone from the village well', holder: 'local_heckler', place: 'square_well', item: 'it_stone', what: 'a stone is missing from the low rim of the well', fragment: 'A loose well-stone, wiped, dark in one crack the rain has not reached.', detail: 'A stone from the village well — lifted from the low rim where anyone could take it.' }
    ],
    fall: [
      { id: 'ram_cellar', label: 'the Ram\'s cellar hatch', holder: 'bram', place: 'tavern_cellar', item: 'it_pin', what: 'the cellar hatch pin was pulled and jammed back in', fragment: 'A split pin from a trap-door hinge, fresh-bent, the wood around it splintered.', detail: 'The cellar hatch behind the Ram\'s bar: the pin was knocked out before the floor gave way.' },
      { id: 'stables_loft', label: 'the stable loft ladder', holder: 'igan', place: 'stable_loft', item: 'it_rung', what: 'a rung of the loft ladder has been sawed almost through', fragment: 'A cut rung from the loft ladder, sawed almost through, the sawdust still fresh.', detail: 'The stable loft\'s ladder — someone prepared the fall and waited.' },
      { id: 'castle_stairs', label: 'the keep\'s old stair', holder: 'lord_harmon', place: 'castle_stairs', item: 'it_step', what: 'a step on the old stair has been pried loose', fragment: 'A stone step chipped fresh at the edge, with a dark thread snagged on the mortar.', detail: 'The keep\'s old stair — the step was pried loose before anyone climbed it.' },
      { id: 'square_scaffold', label: 'the market scaffold in the square', holder: 'local_comedian', place: 'square_market', item: 'it_rope', what: 'the scaffold rope was cut and knotted back', fragment: 'A creaking plank from the square\'s market scaffold, its rope cut and re-tied.', detail: 'The market scaffold in the square: the rope was cut and knotted back so it would give under a heavy step.' }
    ]
  };
  SOURCES.decree = [
    { id: 'seal_writ', label: 'a sealed writ of execution from the keep', holder: 'lord_harmon', place: 'castle_hall', item: 'it_writ', what: 'a writ of execution bears the Lord\'s own seal and a clerk\'s traced-over signature', fragment: 'A crumpled execution writ, the wax seal still sharp — the clerk\'s signature is traced over an erasure.', detail: 'A writ from the keep\'s own table: the order that put an innocent on the scaffold for this murder.' },
    { id: 'turnkey_purse', label: 'the head turnkey\'s purse', holder: 'lord_harmon', place: 'castle_yard', item: 'it_purse', what: 'the head turnkey has been paid in keep silver to swear he saw the condemned at the scene', fragment: 'A purse of keep-stamped silver, heavy as guilt, hidden behind a loose stone in the gatehouse.', detail: 'Coin from the Lord\'s own chest, paid to the turnkey whose testimony hanged an innocent.' }
  ];
  const SITE_POOL = {
    poison: ['tavern_cellar', 'castle_solar', 'hut_kitchen', 'forest_bank', 'square_alley'],
    blade: ['square_alley', 'tavern_backroom', 'forest_path', 'castle_hall', 'stable_stall'],
    blunt: ['stable_stall', 'square_well', 'tavern_backroom', 'stable_yard', 'square_alley'],
    fall: ['stable_loft', 'castle_stairs', 'tavern_cellar', 'square_market'],
    decree: ['castle_hall', 'castle_stairs', 'square_market', 'square_alley']
  };

  // ---------------------------------------------------------------- witnesses (partial, with a reason to stay silent)
  const WITNESS_ROLES = {
    igan: { saw: 'a figure with a lantern leave {site} near the dead hour', silent: 'shame', why: 'he was drunk where he had no business being', breaks: { kind: 'trust', npc: 'igan', value: 0.45 } },
    bram: { saw: 'a shadow slip out of {site} with a cloth-wrapped bundle', silent: 'protection', why: 'he would rather doubt his own eyes than believe it', breaks: { kind: 'evidence', clue: 'c1' } },
    mira: { saw: 'someone wash their hands in the rain barrel after leaving {site}', silent: 'fear', why: 'she has seen what happens to people who talk in this village', breaks: { kind: 'trust', npc: 'mira', value: 0.4 } },
    elyra: { saw: 'a figure hurry from {site} towards the square, and the night-birds went silent', silent: 'distrust', why: 'she will not help a stranger hunt her neighbours for free', breaks: { kind: 'favor', npc: 'elyra', value: 'return_charm' } },
    guard_adder: { saw: 'a cloaked shape leave {site} just before the watch changed — and he was looking the other way', silent: 'shame', why: 'he was asleep at his post', breaks: { kind: 'threat', npc: 'guard_adder', value: 0.35 } },
    spy_red: { saw: 'the way into {site} open and close without a sound, and a lantern go dark at once', silent: 'profit', why: 'a spy sells what he sees to the highest bidder', breaks: { kind: 'payment', item: 'coin', value: 5 } },
    local_heckler: { saw: 'the lamp go out at {site} and quick steps hurry off', silent: 'fear', why: 'he talks loud but fears being next', breaks: { kind: 'threat', npc: 'local_heckler', value: 0.3 } },
    local_comedian: { saw: 'a regular of the Ram slip away from {site} with muddy boots and no joke on his lips', silent: 'loyalty', why: 'he tells stories for the Ram\'s ale and does not bite the hand that pours', breaks: { kind: 'evidence', clue: 'c7' } },
    hand_haystack: { saw: 'the stable lantern lit at {site} long after midnight', silent: 'fear', why: 'Igan\'s hands do not testify against Igan\'s business', breaks: { kind: 'trust', npc: 'hand_haystack', value: 0.4 } },
    hand_stablehand: { saw: 'a horse saddled in the dark and someone hurry off toward {site}', silent: 'fear', why: 'he wants to keep his place in the stables', breaks: { kind: 'payment', item: 'coin', value: 4 } },
    guard_viper: { saw: 'a light descend the path from {site} and vanish among the stalls', silent: 'loyalty', why: 'the Serpent\'s Eye answers to the Lord before it answers to justice', breaks: { kind: 'favor', npc: 'guard_viper', value: 'report' } },
    guard_mamba: { saw: 'someone pass {site} carrying a bundle and walking too fast for an honest errand', silent: 'fear', why: 'the executioner does not testify — he is paid to keep quiet and sharpen', breaks: { kind: 'payment', item: 'coin', value: 8 } },
    spy_ghost: { saw: 'a door at {site} open for someone who knew the house well', silent: 'profit', why: 'an agent\'s memory is for sale, not for free', breaks: { kind: 'payment', item: 'coin', value: 7 } },
    lady_harmon: { saw: 'from the solar window a light move at {site} and stop as if listening', silent: 'pride', why: 'a lady does not testify before commoners', breaks: { kind: 'evidence', clue: 'c1' } },
    lord_harmon: { saw: 'from the wall walk a figure linger at {site} and then hurry away', silent: 'power', why: 'the Lord will trade what he saw for something he wants more', breaks: { kind: 'favor', npc: 'lord_harmon', value: 'service' } },
    hand_foreman: { saw: 'a lantern cross the yard from {site} and the dogs stay quiet, as if they knew the step', silent: 'loyalty', why: 'the foreman keeps Igan\'s yard, and Igan keeps the foreman', breaks: { kind: 'trust', npc: 'hand_foreman', value: 0.45 } },
    rebel_rogue: { saw: 'a townsman slip through the treeline from {site} and pay the forest no mind', silent: 'distrust', why: 'rebels do not talk to strangers who might be the Lord\'s ears', breaks: { kind: 'favor', npc: 'rebel_rogue', value: 'pledge' } },
    rebel_guerilla: { saw: 'a figure with a bundle hurry past {site} towards the square road', silent: 'distrust', why: 'the cause comes before a stranger\'s questions', breaks: { kind: 'trust', npc: 'rebel_guerilla', value: 0.5 } },
    spirit_influence: { saw: 'the forest remembers a warm shape passing {site} and the cold drawing after it', silent: 'other', why: 'the old power speaks in signs, not in testimony', breaks: { kind: 'lore', npc: 'spirit_influence', value: 'omen' } }
  };
  const LOCATION_WITNESSES = {
    tavern: ['igan', 'bram', 'mira', 'spy_red', 'local_heckler', 'local_comedian'],
    village_square: ['guard_adder', 'local_heckler', 'local_comedian', 'spy_red', 'elyra', 'mira'],
    stables: ['hand_haystack', 'igan', 'hand_stablehand', 'hand_foreman', 'guard_adder'],
    herbalist_shack: ['igan', 'hand_haystack', 'spy_red', 'elyra', 'spirit_influence'],
    lord_castle: ['guard_viper', 'guard_mamba', 'spy_ghost', 'lady_harmon', 'lord_harmon'],
    forest: ['rebel_rogue', 'rebel_guerilla', 'spirit_influence', 'elyra', 'hand_haystack']
  };
  const ROSTER_EXTRAS = ['guard_adder', 'spy_red'];

  // ---------------------------------------------------------------- hidden layers (village pressures beyond the murder)
  const LAYERS = {
    ledger_debt: { title: 'The Ram\'s debt and the Lord\'s writ', owners: ['bram', 'lord_harmon'], pressure: 'lord_patience', gateUnlock: ['castle_report'],
      summary: 'Bram owes the Lord a sum he cannot pay; the dead carried the writ that would forfeit the Gilded Ram.',
      hooks: [
        { fragment: 'A page torn from the Ram\'s account book, right where the debt is largest.', detail: 'Bram owes someone a sum he cannot pay — and the creditor has been asking.', burnable: true },
        { fragment: 'A writ from the castle naming the tavern as forfeit on default.', detail: 'The Lord means to take the Gilded Ram if the debt goes unpaid.', burnable: false }
      ] },
    ladys_letters: { title: 'The Lady\'s letters', owners: ['lady_harmon'], pressure: 'lord_patience', gateUnlock: ['castle_lady'],
      summary: 'The dead was carrying Lady Harmon\'s letters to the Lord. She needed them back before her husband read them.',
      hooks: [
        { fragment: 'A letter in a fine lady\'s hand, sealed with foxglove-purple wax.', detail: 'The dead was carrying a lady\'s secrets to the Lord. Whoever stopped that delivery had the most to lose.', burnable: true }
      ] },
    igan_debt: { title: 'Igan\'s ledger and the stable debt', owners: ['igan'], pressure: 'rumor_fire', gateUnlock: [],
      summary: 'The dead held Igan\'s debt ledger and laughed about it where half the taproom could hear.',
      hooks: [
        { fragment: 'A page torn from the stable\'s debt ledger, the sum beside Igan\'s name circled in red.', detail: 'The dead held Igan\'s debt and laughed about it. Half the village heard.', burnable: true }
      ] },
    miras_road: { title: 'Mira\'s road out of Elderglen', owners: ['mira', 'bram'], pressure: 'rumor_fire', gateUnlock: [],
      summary: 'Mira has been saving coin to buy her freedom; the dead was her way out — or her last obstacle.',
      hooks: [
        { fragment: 'A bundle of saved coins wrapped in a barmaid\'s ribbon, with a south-road map.', detail: 'Mira has been buying her freedom coin by coin. Bram does not know the half of it.', burnable: false }
      ] },
    rebel_pledge: { title: 'The rebels\' pledge to the village', owners: ['rebel_boss', 'bram', 'local_heckler'], pressure: 'rumor_fire', gateUnlock: [],
      summary: 'If the Ram falls, the rebels have promised the village a new deal — and the dead was their go-between.',
      hooks: [
        { fragment: 'A signed pledge from the rebel Boss to the village\'s poor.', detail: 'If the tavern falls, the rebels have promised the village a new deal.', burnable: true }
      ] },
    old_pact: { title: 'The old pact of the forest', owners: ['elyra', 'spirit_influence'], pressure: 'rumor_fire', magic: true, gateUnlock: ['forest_bond'],
      summary: 'The dead was buying a charm — or digging where the old village swore never to dig. The forest took notice.',
      hooks: [
        { fragment: 'A rowan charm bound with red thread, warm to the touch.', detail: 'Old craft: a ward, or a binding. The forest\'s power still answers those who know how to ask.', burnable: true }
      ] },
    serpents_wake: { title: 'The wyrm under the keep', owners: ['lord_harmon', 'elyra', 'guard_mamba'], pressure: 'lord_patience', magic: true, rare: true, gateUnlock: ['forest_bond'],
      summary: 'Something old is stirring under the castle. The Lord\'s guard have orders to say nothing, and the herbalist reads the signs.',
      hooks: [
        { fragment: 'A black scale, wet, shed on the keep stair where no beast should climb.', detail: 'Something old is stirring under the castle. The Lord\'s guard have orders to say nothing.', burnable: false }
      ] }
  };
  const TOWN_HOOKS = [
    { fragment: 'A broken shrine-token to the old serpent god, tucked behind a loose cobble.', detail: 'The old faith is not as dead as the Lord pretends.', burnable: false },
    { fragment: 'A pedlar\'s tally with two names scratched out.', detail: 'Someone was paid to forget what they carried.', burnable: false },
    { fragment: 'A gambler\'s IOU wedged into the well-stone crack.', detail: 'Someone in the village owes money to someone dangerous.', burnable: true }
  ];

  // ---------------------------------------------------------------- frame leads (false clues that "prove" the frame's guilt)
  const FRAME_LEAD = {
    bram: { fragment: 'A tavern chit for three ales, unpaid, in a hand that owes everybody.', detail: 'Someone was drinking at the Ram the night of the murder. Half the village was — and the taverner\'s own slate is never empty.' },
    igan: { fragment: 'A crumpled love poem signed with an I.', detail: 'Igan\'s clumsy verse for Mira — embarrassing, but it proves nothing about the night.' },
    elyra: { fragment: 'A dried bundle of herbs tied with red thread.', detail: 'A common remedy for coughs, sold openly by Elyra — half the village buys them.' },
    lady_harmon: { fragment: 'A scented letter in a fine lady\'s hand.', detail: 'A lady does not walk to the square at night — but someone wants you to think she did.' },
    lord_harmon: { fragment: 'A copy of a castle writ, folded small and worn, dropped where it would be found.', detail: 'The Lord wants the Ram; it is no secret. It is also not a confession.' },
    mira: { fragment: 'A barmaid\'s ribbon, stained with wine and knotted in a hurry.', detail: 'Mira ties her apron with that ribbon every night. It proves she was near the cellar — not what she carried.' }
  };
  const GENERIC_FALSE = [
    { fragment: 'A pedlar\'s boot print, too big for anyone in the village.', detail: 'A stranger passed through — or someone wants you to think so.' },
    { fragment: 'A spilled cup of cheap wine, dried to a red-black ring.', detail: 'Someone drank here and left in a hurry. Half the village drinks cheap wine.' },
    { fragment: 'A torn page of a ballad about the serpent and the lake.', detail: 'Superstition, copied by half the children in the village. It proves nothing.' },
    { fragment: 'A dropped copper coin, green with age.', detail: 'Somebody lost a coin here. It happens every market day.' }
  ];

  // ---------------------------------------------------------------- character sheets (public face / secret / alibi / tells)
  const CAST_BASE = {
    lord_harmon: { name: 'Lord Harmon', station: 'Lord of Elderglen', home: 'lord_castle', homePlace: 'castle_hall', faction: 'harmon',
      publicFace: 'A cold, pragmatic ruler who will do anything to protect the realm — even cruelty.',
      baseSecret: 'I mean to take the Gilded Ram by forfeit; the dead carried the deed notes.',
      alibiClaim: 'At the keep, reviewing writs with the door barred.', alibiHole: 'The keep stair was unguarded for an hour; anyone could have come and gone.',
      goal: 'Keep the village under my thumb and crush any challenge to my rule.', tells: ['too calm when accused', 'answers questions with questions'] },
    lady_harmon: { name: 'Lady Harmon', station: 'Lady of Elderglen', home: 'lord_castle', homePlace: 'castle_solar', faction: 'harmon',
      publicFace: 'A gracious lady who listens more than she speaks.',
      baseSecret: 'My letters to the dead would ruin me if the Lord read them.',
      alibiClaim: 'In the solar with a book and a cordial.', alibiHole: 'The cordial decanter was full at dusk and half empty by midnight.',
      goal: 'Win power of my own and eclipse my cold husband.', tells: ['a hand that drifts to her sleeve', 'a soft laugh in the wrong place'] },
    elyra: { name: 'Elyra', station: 'Herbalist, the village\'s only elf', home: 'herbalist_shack', homePlace: 'hut_kitchen', faction: 'elyra',
      publicFace: 'A herb-witch the village half fears and half needs.',
      baseSecret: 'I sell cures and poisons alike, and I have an old pact with what lives in the forest.',
      alibiClaim: 'In the forest, gathering night herbs by moonlight.', alibiHole: 'No one can vouch for her in the forest — and the forest remembers more than people.',
      goal: 'Be left in peace — or make them all pay for their suspicion.', tells: ['cold stillness', 'eyes on the door before anyone knocks'] },
    igan: { name: 'Igan', station: 'Stablemaster', home: 'stables', homePlace: 'stable_yard', faction: 'igan',
      publicFace: 'A loud, stubborn horse-trader who talks too much when nervous.',
      baseSecret: 'The dead held my debt ledger and laughed — and Mira never looks at me the way I look at her.',
      alibiClaim: 'In the stables, drinking alone and counting keys.', alibiHole: 'His own hands were out at the well that night — one of them will say so.',
      goal: 'Win Mira\'s hand and keep my stables out of my enemies\' hands.', tells: ['talks too fast', 'cracks his knuckles'] },
    bram: { name: 'Bram', station: 'Tavern owner, Mira\'s father', home: 'tavern', homePlace: 'tavern_cellar', faction: 'bram',
      publicFace: 'The steady keeper of the Gilded Ram, slow to anger, slow to trust.',
      baseSecret: 'The Ram is forfeit if my debt is called in; I keep Mira close because I am afraid to lose her.',
      alibiClaim: 'Locking up the Ram and counting cups.', alibiHole: 'The cellar hatch was unbolted from the inside after closing.',
      goal: 'Keep the Gilded Ram and Mira safe, whatever the cost.', tells: ['wipes the same tankard', 'a jaw that tightens at the name of the dead'] },
    mira: { name: 'Mira', station: 'Barmaid, Bram\'s daughter', home: 'tavern', homePlace: 'tavern_cellar', faction: 'mira',
      publicFace: 'A quick, tired barmaid who hears everything and forgets nothing.',
      baseSecret: 'I have been putting by coin to buy my way out of Elderglen.',
      alibiClaim: 'Cleaning up the taproom and counting the day\'s secrets.', alibiHole: 'Her tray came back from the cellar with one cup too many.',
      goal: 'Buy my freedom from Elderglen and build a life of my own.', tells: ['a serving rag wrung too hard', 'a smile that arrives a breath late'] }
  };
  // Extra archetypes: who guards what, what they want, what they know.
  const EXTRA_PROFILES = {
    guard_adder: { name: 'Serpent\'s Eye guard (Adder)', archetype: 'guard', faction: 'harmon', home: 'village_square', want: 'a quiet watch and no trouble from the Lord', secret: 'I dozed at my post the night of the murder.' },
    guard_viper: { name: 'Serpent\'s Eye gate guard (Viper)', archetype: 'guard', faction: 'harmon', home: 'lord_castle', want: 'to keep the gate and be noticed by the Lord', secret: 'I let someone pass the gate without a pass.' },
    guard_cobra: { name: 'Captain Cobra', archetype: 'captain', faction: 'harmon', home: 'lord_castle', want: 'a culprit to hand the Lord before supper', secret: 'I will arrest whoever the Lord points at.' },
    guard_mamba: { name: 'The Executioner (Mamba)', archetype: 'executioner', faction: 'harmon', home: 'lord_castle', want: 'silence and a sharp blade', secret: 'I have been paid to forget a face.' },
    spy_red: { name: 'The spy in red', archetype: 'spy', faction: 'harmon', home: 'tavern', want: 'secrets worth coin', secret: 'I report every word spoken in the Ram to the castle.' },
    spy_black: { name: 'The spy in black', archetype: 'spy', faction: 'harmon', home: 'village_square', want: 'leverage on the Lord\'s enemies', secret: 'I trade in rumours and I forge some of them.' },
    spy_ghost: { name: 'The ghost agent', archetype: 'agent', faction: 'harmon', home: 'lord_castle', want: 'to move unseen and know everything', secret: 'I have been inside every room of the keep — and the hut.' },
    hand_haystack: { name: 'Haystack', archetype: 'stablehand', faction: 'igan', home: 'stables', want: 'steady wages and no trouble', secret: 'I sleep in the loft and hear everything.' },
    hand_stablehand: { name: 'The strong-arm', archetype: 'stablehand', faction: 'igan', home: 'stables', want: 'to be paid and left alone', secret: 'I owe Igan more than I can repay.' },
    hand_foreman: { name: 'The foreman', archetype: 'foreman', faction: 'igan', home: 'stables', want: 'the stables to stay out of the Lord\'s hands', secret: 'I know where Igan keeps his ledger.' },
    local_heckler: { name: 'The tavern loudmouth', archetype: 'local', faction: 'neutral', home: 'tavern', want: 'an audience and free ale', secret: 'I was in the square at the dead hour and saw more than I say.' },
    local_comedian: { name: 'The tavern storyteller', archetype: 'local', faction: 'neutral', home: 'tavern', want: 'a tale worth a cup', secret: 'I make my stories better than the truth — and one of them is true.' },
    rebel_rogue: { name: 'The rebel scout', archetype: 'rebel', faction: 'rebel', home: 'forest', want: 'to watch the roads and count the Lord\'s men', secret: 'I saw who went into the forest that night.' },
    rebel_guerilla: { name: 'The rebel saboteur', archetype: 'rebel', faction: 'rebel', home: 'forest', want: 'to make the Lord\'s grip slip', secret: 'The rebels were paid to make the Ram fall.' },
    rebel_boss: { name: 'The rebel Boss', archetype: 'rebel boss', faction: 'rebel', home: 'forest', want: 'to pull the village out from under the Lord', secret: 'The dead was my go-between with the Ram.' },
    spirit_influence: { name: 'Spirit of the forest', archetype: 'spirit', faction: 'elyra', home: 'forest', want: 'the old pact kept', secret: 'I saw the warm shape pass, and the cold shape follow.' },
    spirit_madness: { name: 'Spirit of madness', archetype: 'spirit', faction: 'elyra', home: 'forest', want: 'to be heard and feared', secret: 'I whisper the truth into the wrong ears.' },
    spirit_serpent: { name: 'Old power of the forest', archetype: 'spirit', faction: 'elyra', home: 'forest', want: 'the wyrm under the keep to wake', secret: 'The old bargain is nearly broken.' }
  };

  // ---------------------------------------------------------------- access gates (per-seed opening methods)
  function buildGates(seed) {
    const rg = rngFor(seed, 'story', 'gates');
    const hutMethods = [
      { id: 'offering', kind: 'favor', label: 'Bring back the rowan charm she lost in the forest (a night-blooming herb will do)', requires: { item: 'forest_herb', npc: 'elyra' } },
      { id: 'invite', kind: 'social', label: 'Earn Elyra\'s trust (≥ 0.35) and she invites you past the ward', requires: { npc: 'elyra', trust: 0.35 } },
      { id: 'stealth', kind: 'stealth', label: 'Slip in behind her back (hard Stealth; a failure wakes the ward and the whole square hears of it)', requires: { check: 'stealth', difficulty: 'hard' } }
    ];
    if (rg() < 0.6) hutMethods.push({ id: 'night', kind: 'time', label: 'Come after dusk — the wards thin when the moon is up', requires: { timeOfDay: 'night' } });
    if (rg() < 0.5) hutMethods.push({ id: 'token', kind: 'item', label: 'Show a rowan twig cut at the forest\'s edge', requires: { item: 'rowan_twig', npc: 'elyra' } });
    const castleMethods = [
      { id: 'report', kind: 'social', label: 'Bring the guard captain a culprit or a real lead and he grants a pass', requires: { npc: 'guard_cobra', favor: 'report' } },
      { id: 'lady_invite', kind: 'social', label: 'The Lady invites you in once you bring her something worth hearing', requires: { npc: 'lady_harmon', trust: 0.3 } },
      { id: 'service', kind: 'favor', label: 'Swear the Lord a favour — he opens the hall and closes the hook', requires: { npc: 'lord_harmon', favor: 'service' } }
    ];
    if (rg() < 0.6) castleMethods.push({ id: 'summons', kind: 'social', label: 'The Lord summons you once your name carries weight in the village', requires: { npc: 'lord_harmon', standing: 0.45 } });
    else castleMethods.push({ id: 'disguise', kind: 'stealth', label: 'Walk in under the castle\'s colours — a spy\'s cloak or a guard\'s tabard', requires: { item: 'spy_cloak', check: 'stealth', difficulty: 'standard' } });
    const forestMethods = [
      { id: 'daylight', kind: 'time', label: 'Walk the forest road by daylight', requires: { timeOfDay: 'day' } },
      { id: 'elyra_token', kind: 'social', label: 'Carry Elyra\'s token (trust ≥ 0.25) — the trees let her friends pass', requires: { npc: 'elyra', trust: 0.25 } }
    ];
    return {
      tavern_in: { space: 'tavern_in', location: 'tavern', open: true, methods: [{ id: 'open', kind: 'open', label: 'You woke here; the taproom is open to you.' }] },
      square: { space: 'square', location: 'village_square', open: true, methods: [{ id: 'open', kind: 'open', label: 'The square is open ground; all roads start here.' }] },
      stables_in: { space: 'stables_in', location: 'stables', open: true, gatekeeper: 'igan', methods: [{ id: 'open', kind: 'open', label: 'Igan lets strangers look at the horses; the yard is open.' }] },
      hut_ext: { space: 'hut_ext', location: 'herbalist_shack', open: true, gatekeeper: 'elyra', methods: [{ id: 'open', kind: 'open', label: 'The garden fence is open.' }, { id: 'knock', kind: 'social', label: 'Knock and speak through the door — Elyra answers from behind the ward.' }] },
      hut_in: { space: 'hut_in', location: 'herbalist_shack', open: false, gatekeeper: 'elyra', lock: 'ward', methods: hutMethods,
        refuse: 'The air at the crooked door grows cold and thick; a voice from inside says: "Not past the threshold, stranger. Say what you want through the door."' },
      castle_ext: { space: 'castle_ext', location: 'lord_castle', open: true, gatekeeper: 'guard_viper', methods: [{ id: 'open', kind: 'open', label: 'You may stand before the gate and the wyrm-carved wall, and speak to the watch.' }] },
      castle_in: { space: 'castle_in', location: 'lord_castle', open: false, gatekeeper: 'guard_cobra', lock: 'guards', methods: castleMethods,
        refuse: 'A halberd bars the gate. "No pass, no hall. The Lord does not receive strangers off the road."' },
      forest: { space: 'forest', location: 'forest', open: true, dayOpen: true, nightLocked: true, gatekeeper: null, lockAtNight: 'spirits', methods: forestMethods,
        refuse: 'After dusk the path frays into roots and whispers; the old power does not let strangers stumble through its trees uninvited.' }
    };
  }

  // ---------------------------------------------------------------- clue assembly
  function placeForClue(location, category, rc) {
    const list = (PLACES_BY_LOCATION[location] || []).slice();
    let cands = list;
    if (location === 'lord_castle') cands = list.filter(p => p.space === (category === 'side' ? 'castle_ext' : 'castle_in'));
    else if (location === 'herbalist_shack') cands = list.filter(p => p.space === (category === 'false' || category === 'side' ? 'hut_ext' : 'hut_in'));
    if (!cands.length) cands = list;
    return pick(rc, cands);
  }
  function witnessPoolFor(location, killer) {
    const ids = (LOCATION_WITNESSES[location] || []).filter(id => id !== killer && (CORE_IDS.includes(id) || EXTRA_IDS.includes(id)));
    // prefer core and the default roster extras first, then other archetypes
    const rank = id => CORE_IDS.includes(id) ? 0 : ROSTER_EXTRAS.includes(id) ? 1 : 2;
    return ids.sort((a, b) => rank(a) - rank(b));
  }

  function generateCase(seed, opts) {
    opts = opts || {};
    seed = Number(seed) >>> 0;
    const sk = skeletonDraw(seed);
    const rc = rngFor(seed, 'story', 'constellation');
    const killerId = opts.killerId || sk.killerId;
    const killerName = CORE_NAMES[killerId];
    const frame = sk.frame;
    const victim = sk.victim;
    // v4: the method and motive are drawn per case from pools (not one fixed pair per killer)
    const kindPool = CASE_METHOD_KINDS[killerId] || ['blade'];
    const kind = kindPool[Math.floor(rc() * kindPool.length)];
    const motivePool = CASE_MOTIVES[killerId] || ['{alias} knew something that could not be allowed to be said aloud.'];
    const motive = String(motivePool[Math.floor(rc() * motivePool.length)]).replace(/\{alias\}/g, victim.alias);
    const styles = METHOD_STYLES[kind] || ['It was done with purpose.'];
    const style = styles[Math.floor(rc() * styles.length)];
    // source of the means (prefer someone other than the killer)
    const srcPool = SOURCES[kind];
    const nonKillerSources = srcPool.filter(s => s.holder !== killerId);
    const useOwnSource = !nonKillerSources.length || rc() < 0.25;   // sometimes the killer\'s own supply is the source
    const source = clone(pick(rc, useOwnSource ? srcPool : nonKillerSources));
    // murder site: a concrete place, never at the source\'s own place unless nothing else fits
    const sitePool = SITE_POOL[kind].filter(pid => pid !== source.place);
    const site = PLACES[pick(rc, sitePool.length ? sitePool : SITE_POOL[kind])];
    // method label is derived from the chosen source + site, so the means, the weapon clue and the cavity agree
    let methodLabel;
    if (kind === 'poison') methodLabel = 'A slow poison from ' + source.label + ' — ' + source.what + '. ' + style;
    else if (kind === 'blade') methodLabel = 'A blade from ' + source.label + ' — ' + source.what + '. ' + style;
    else if (kind === 'blunt') methodLabel = 'A heavy blow with ' + source.label + ' — ' + source.what + '. ' + style;
    else if (kind === 'fall') methodLabel = 'A prepared fall at ' + site.label + ' — ' + source.what + '. ' + style;
    else methodLabel = 'A sealed writ of execution — ' + source.what + '. ' + style;
    // political execution: the Lord has already had an innocent condemned for the murder by decree
    let political = null;
    if (kind === 'decree') {
      const condemned = POLITICAL_SCAPEGOATS[Math.floor(rc() * POLITICAL_SCAPEGOATS.length)];
      political = { condemned, claim: 'By the Lord\'s warrant, ' + condemned + ' was condemned for the murder of ' + victim.alias + ' and the village was told the case was closed.' };
    }
    const method = { kind, label: methodLabel, political: !!political };

    // --- hidden layers: 1-2 per case (a rare one only sometimes)
    const layerIds = Object.keys(LAYERS).filter(id => !(LAYERS[id].rare && rc() > 0.45));
    const l1 = pick(rc, layerIds);
    let rest = layerIds.filter(id => id !== l1);
    if (rc() < 0.2) rest = rest.filter(id => !LAYERS[id].magic);   // sometimes a purely mundane pair
    const l2 = pick(rc, rest.length ? rest : layerIds.filter(id => id !== l1));
    const layers = [l1, l2].map(id => ({ id, title: LAYERS[id].title, owners: LAYERS[id].owners.slice(), summary: LAYERS[id].summary, pressure: LAYERS[id].pressure, magic: !!LAYERS[id].magic, gateUnlock: (LAYERS[id].gateUnlock || []).slice() }));
    const magicActive = !!(LAYERS[l1].magic || LAYERS[l2].magic) || rc() < 0.25;
    const magicFlavor = layers.some(l => l.magic) ? pick(rc, ['pact', 'omen', 'herb']) : pick(rc, ['omen', 'herb', 'whisper']);

    // --- partial witness (+ optional second witness who only heard something). Spirits only testify when the old power is awake.
    const spiritOk = id => id !== 'spirit_influence' || magicActive;
    const wPool = witnessPoolFor(site.location, killerId).filter(spiritOk);
    // v4: the principal witness is always a core villager (so the cast always contains the witness); extras remain second witnesses
    const coreAtSite = wPool.filter(id => CORE_IDS.includes(id) && id !== killerId && id !== frame && WITNESS_ROLES[id]);
    const coreAll = CORE_IDS.filter(id => id !== killerId && id !== frame && WITNESS_ROLES[id]);
    const poolCore = coreAtSite.length ? coreAtSite : coreAll;
    const witnessWho = poolCore[Math.floor(rc() * poolCore.length)] || coreAll[0];
    const wrole = WITNESS_ROLES[witnessWho];
    const witness = {
      who: witnessWho, saw: wrole.saw.replace('{site}', site.label), silent: wrole.silent, whySilent: wrole.why,
      breaksBy: clone(wrole.breaks), name: CORE_NAMES[witnessWho] || (EXTRA_PROFILES[witnessWho] && EXTRA_PROFILES[witnessWho].name) || witnessWho
    };
    let witness2 = null;
    const w2Pool = (LOCATION_WITNESSES[site.location] || []).filter(id => id !== killerId && id !== witnessWho && id !== frame && WITNESS_ROLES[id] && spiritOk(id));
    if (w2Pool.length && rc() < 0.7) {
      const w2 = pick(rc, w2Pool);
      const r2 = WITNESS_ROLES[w2];
      witness2 = { who: w2, saw: r2.saw.replace('{site}', site.label), silent: r2.silent, whySilent: r2.why, breaksBy: clone(r2.breaks), heardOnly: true, name: CORE_NAMES[w2] || (EXTRA_PROFILES[w2] && EXTRA_PROFILES[w2].name) || w2 };
    }

    // --- frame setup: which false lead "proves" the frame, and what clears them
    const frameLeadIdx = 0;   // c4 is always the frame lead
    const frameLead = clone(FRAME_LEAD[frame] || GENERIC_FALSE[0]);
    const genPool = GENERIC_FALSE.slice();
    const g1 = genPool.splice(Math.floor(rc() * genPool.length), 1)[0];
    const g2 = genPool.splice(Math.floor(rc() * genPool.length), 1)[0];

    // --- side hooks from layers (+ generic town hook to fill c7..c9)
    const hooks = [];
    for (const l of layers) for (const h of LAYERS[l.id].hooks) hooks.push({ layer: l.id, fragment: h.fragment, detail: h.detail, burnable: !!h.burnable });
    for (const h of TOWN_HOOKS) { if (hooks.length >= 3) break; hooks.push({ layer: null, fragment: h.fragment, detail: h.detail, burnable: !!h.burnable }); }

    // --- nine clue passports + optional omen
    const layout = sk.layout;
    const trace = KILLER_TRACE[killerId];
    const clues = [];
    const mk = (id, category, definitive, extra) => {
      const location = layout[id];
      const place = placeForClue(location, category, rc);
      const base = Object.assign({
        id, category, definitive, location, space: place.space, place: place.id, placeLabel: place.label,
        state: 'intact', knownBy: [], discovery: ['search'],
        physical: { burnable: false, stealable: true, plantable: true, concealed: false },
        implicates: [], contradicts: [], layerHook: null, omen: false, requires: null
      }, extra);
      clues.push(base);
    };
    // c1 suspect trace (definitive, points at the killer's world)
    mk('c1', 'suspect', true, { text: { fragment: trace[0], detail: trace[1] }, implicates: [killerId], physical: { burnable: true, stealable: true, plantable: true, concealed: true }, discovery: ['search', 'sight'] });
    // c2 weapon (definitive, points at the source)
    mk('c2', 'weapon', true, {
      text: { fragment: source.fragment, detail: source.detail + ' It comes from ' + source.label + '.' },
      implicates: [killerId], sourceOf: source.id, sourceHolder: source.holder,
      contradicts: [], physical: { burnable: false, stealable: true, plantable: true, concealed: true }, discovery: ['search', 'sight']
    });
    // c3 place trace (definitive, points at the site)
    mk('c3', 'location', true, {
      text: { fragment: 'Scuffed boot prints, pacing back and forth near ' + site.label + ', too small for a guard.', detail: 'The prints are small and elegant, made by someone who hesitated before striking. They stop dead at ' + site.label + '.' },
      implicates: [killerId], site: site.id, physical: { burnable: false, stealable: false, plantable: false, concealed: false }, discovery: ['search', 'sight', 'track']
    });
    // c4 the frame lead (false)
    mk('c4', 'false', false, { text: { fragment: frameLead.fragment, detail: frameLead.detail }, implicates: [frame], frameLead: true, contradicts: [killerId], physical: { burnable: true, stealable: true, plantable: true, concealed: false }, discovery: ['search', 'sight'] });
    // c5, c6 generic false leads
    mk('c5', 'false', false, { text: { fragment: g1.fragment, detail: g1.detail }, implicates: [], physical: { burnable: true, stealable: true, plantable: true, concealed: false } });
    mk('c6', 'false', false, { text: { fragment: g2.fragment, detail: g2.detail }, implicates: [], physical: { burnable: true, stealable: true, plantable: true, concealed: false } });
    // c7..c9 side hooks (tied to the hidden layers)
    ['c7', 'c8', 'c9'].forEach((id, i) => {
      const h = hooks[i] || hooks[hooks.length - 1];
      mk(id, 'side', false, { text: { fragment: h.fragment, detail: h.detail }, layerHook: h.layer, implicates: h.layer && LAYERS[h.layer] ? LAYERS[h.layer].owners.slice(0, 1) : [], physical: { burnable: !!h.burnable, stealable: true, plantable: true, concealed: true }, discovery: ['search', 'sight'] });
    });
    let omenClue = null;
    if (magicActive) {
      const place = pick(rc, PLACES_BY_LOCATION[site.location] || [site]);
      omenClue = {
        id: 'o1', category: 'omen', definitive: false, omen: true, location: site.location, space: place.space, place: place.id, placeLabel: place.label,
        state: 'intact', knownBy: [], discovery: ['omen'], requires: { lore: true, actor: 'elyra' },
        physical: { burnable: false, stealable: false, plantable: false, concealed: false },
        text: { fragment: 'A cold spot lingers near ' + site.label + '; the candle flame leans away from nothing.', detail: 'The old power took notice of what was done here. The herbalist — or the forest\'s spirits — could read what it means.' },
        implicates: [], contradicts: [], layerHook: layers.find(l => l.magic) ? layers.find(l => l.magic).id : null
      };
    }

    // --- cast sheets: secret / alibi / knows / tells / breaking point
    const cast = {};
    const killerSrc = source.holder === killerId;
    for (const id of CORE_IDS) {
      const b = CAST_BASE[id];
      const sheet = {
        id, name: b.name, station: b.station, role: 'core', home: b.home, homePlace: b.homePlace, publicFace: b.publicFace,
        goal: b.goal, tells: b.tells.slice(), layers: layers.filter(l => l.owners.includes(id)).map(l => l.id),
        secret: b.baseSecret, alibi: { claim: b.alibiClaim, truthful: true, hole: b.alibiHole, breaksBy: null }, knows: layers.filter(l => l.owners.includes(id)).map(l => 'layer:' + l.id), breakingPoint: null, isKiller: id === killerId, isFrame: id === frame
      };
      if (id === killerId) {
        sheet.secret = 'I killed ' + victim.alias + ': ' + motive + ' ' + method.label;
        sheet.alibi = { claim: b.alibiClaim + ' — and I saw ' + (frame ? (CAST_BASE[frame].name) : 'someone') + ' near the square that night.', truthful: false, hole: 'the ' + source.label + ' trail and the ' + site.label + ' prints', breaksBy: ['c1', 'c2', 'c3', witness.who], scapegoat: frame };
        sheet.knows = ['killer:truth', 'site:' + site.id, 'source:' + source.id, 'frameSetup:' + (frame || 'none')].concat(sheet.knows);
        sheet.breakingPoint = { evidence: ['c1', 'c2', 'c3'], witness: witness.who, trust: null, note: 'confronted with the traces and the witness, the lie collapses (CONFESS → truthTold)' };
      } else if (id === frame) {
        sheet.alibi = { claim: b.alibiClaim, truthful: true, hole: b.alibiHole, breaksBy: [frameLeadIdx >= 0 ? 'c4' : 'c1'], note: 'the lead that points at ' + b.name + ' is planted; ' + b.name + ' knows someone is laying a trail' };
        sheet.knows = sheet.knows.concat(['framed', 'frameSetup:' + (frame || 'none')]).concat(killerSrc ? [] : ['sourceHint:' + source.id]);
        sheet.breakingPoint = { evidence: ['c4'], note: 'clears ' + b.name + ' when the planted lead is questioned' };
      } else if (id === source.holder) {
        sheet.knows = sheet.knows.concat(['source:' + source.id + ':' + source.what]);
        sheet.alibi = { claim: b.alibiClaim, truthful: true, hole: b.alibiHole, breaksBy: ['c2'], note: 'will speak about ' + source.label + ' once shown c2 or trusted' };
        sheet.breakingPoint = { evidence: ['c2'], trust: 0.4, note: source.what };
      } else {
        sheet.alibi = { claim: b.alibiClaim, truthful: true, hole: b.alibiHole, breaksBy: null };
      }
      if (id === witness.who) { sheet.knows.push('witness:' + witness.saw); }
      if (id === source.holder && id !== killerId) { const k = 'source:' + source.id + ':' + source.what; if (!sheet.knows.includes(k)) sheet.knows.push(k); }
      cast[id] = sheet;
    }
    const extras = {};
    for (const id of EXTRA_IDS) {
      const p = EXTRA_PROFILES[id];
      extras[id] = { id, name: p.name, archetype: p.archetype, faction: p.faction, home: p.home, want: p.want, secret: p.secret,
        knows: layers.filter(l => l.owners.includes(id)).map(l => 'layer:' + l.id), roster: ROSTER_EXTRAS.includes(id), witness: witness.who === id || (witness2 && witness2.who === id),
        gatekeeper: id === 'guard_cobra' ? 'castle_in' : id === 'guard_viper' ? 'castle_ext' : null };
      if (witness.who === id) extras[id].knows.push('witness:' + witness.saw);
      if (witness2 && witness2.who === id) extras[id].knows.push('witness:' + witness2.saw);
      if (source.holder === id) extras[id].knows.push('source:' + source.id + ':' + source.what);
    }

    // --- gates
    const gates = buildGates(seed);
    // the old pact opens the forest to those who carry its bond
    if (magicActive && layers.some(l => l.id === 'old_pact')) gates.forest.methods.push({ id: 'forest_bond', kind: 'magic', label: 'The old pact marks you — the forest lets you through at night', requires: { layer: 'old_pact' } });

    const cs = {
      v: 1, seed,
      truth: { killer: killerId, killerName, frame, frameName: CORE_NAMES[frame] || String(frame), victim, method, motive, political: !!political },
      political, publicCaseNote: political ? political.claim : null,
      murder: { site: site.id, placeLabel: site.label, space: site.space, location: site.location, zone: site.zone, time: 'night' },
      source,
      witness, witness2,
      frameSetup: { frame, clueId: 'c4', planted: frameLead.fragment, clearsBy: ['c3', 'c1', 'c2'].filter(Boolean), rumor: 'the killer whispers that ' + (CORE_NAMES[frame] || 'the frame') + ' had cause' },
      layers, magic: { active: magicActive, flavor: magicFlavor, omenClueId: omenClue ? omenClue.id : null, omenPlace: omenClue ? omenClue.place : null },
      clues, omenClue,
      cast, extras,
      gates,
      spaces: clone(SPACES), spacesByLocation: clone(SPACES_BY_LOCATION),
      roster: { core: CORE_IDS.slice(), extras: ROSTER_EXTRAS.slice() },
      clocks: { lord_patience: { value: 0, max: 8 }, dawn: { value: 0, max: 10 }, rumor_fire: { value: 0, max: 5 } }
    };
    return cs;
  }

  // ---------------------------------------------------------------- checks
  const SKILLS = ['observation', 'charm', 'stealth', 'combat'];
  function checkCase(cs) {
    const issues = [];
    const err = m => issues.push(m);
    if (!cs || cs.v !== 1) return { ok: false, issues: ['bad case object'] };
    const t = cs.truth || {};
    if (!CORE_IDS.includes(t.killer)) err('killer must be one of the core characters');
    if (!t.motive) err('motive missing');
    if (cs.political && t.killer !== 'lord_harmon') err('only the Lord can use a political execution');
    if (!CORE_IDS.includes(t.frame)) err('frame must be a core character');
    if (t.frame === t.killer) err('frame equals killer');
    if (!t.victim || !t.victim.alias) err('victim missing');
    if (!cs.murder || !PLACES[cs.murder.site]) err('murder site unknown');
    if (!cs.source || !cs.source.holder) err('source missing');
    else if (!CORE_IDS.includes(cs.source.holder) && !EXTRA_IDS.includes(cs.source.holder)) err('source holder unknown: ' + cs.source.holder);
    if (!cs.witness || cs.witness.who === t.killer) err('witness must exist and not be the killer');
    else { if (!cs.witness.breaksBy || !cs.witness.breaksBy.kind) err('witness has no breaking point'); if (!cs.witness.saw || !cs.witness.whySilent) err('witness incomplete'); }
    const ids = cs.clues.map(c => c.id).join(',');
    if (ids !== 'c1,c2,c3,c4,c5,c6,c7,c8,c9') err('expected 9 clues c1..c9, got ' + ids);
    const allClues = cs.clues.concat(cs.omenClue ? [cs.omenClue] : []);
    for (const c of allClues) {
      if (!c.text || !c.text.fragment || !c.text.detail) err(c.id + ' has no text');
      if (!PLACES[c.place]) err(c.id + ' place unknown: ' + c.place);
      else { if (PLACES[c.place].location !== c.location) err(c.id + ' place/location mismatch'); if (c.space !== PLACES[c.place].space) err(c.id + ' space mismatch'); }
      if (!Array.isArray(c.discovery) || !c.discovery.length) err(c.id + ' has no discovery mode');
      if (!Array.isArray(c.implicates)) err(c.id + ' implicates must be an array');
    }
    for (const id of ['c1', 'c2', 'c3']) { const c = cs.clues.find(x => x.id === id); if (!c || !c.definitive) err(id + ' must be definitive'); if (c && !c.implicates.includes(t.killer)) err(id + ' must implicate the killer'); }
    for (const id of ['c4', 'c5', 'c6']) { const c = cs.clues.find(x => x.id === id); if (!c || c.definitive) err(id + ' must be a false lead'); }
    const c4 = cs.clues.find(x => x.id === 'c4'); if (c4 && !c4.implicates.includes(t.frame)) err('c4 must implicate the frame');
    for (const id of ['c7', 'c8', 'c9']) { const c = cs.clues.find(x => x.id === id); if (!c || c.category !== 'side') err(id + ' must be a side clue'); }
    if (!Array.isArray(cs.layers) || cs.layers.length < 1 || cs.layers.length > 2) err('expected 1-2 hidden layers');
    for (const l of cs.layers || []) { if (!LAYERS[l.id]) err('unknown layer ' + l.id); else for (const o of l.owners) if (!CORE_IDS.includes(o) && !EXTRA_IDS.includes(o)) err('layer owner unknown: ' + o); }
    // gates: every closed gate must be openable; every requirement must reference known things
    for (const sid of Object.keys(cs.gates || {})) {
      const g = cs.gates[sid];
      if (!SPACES[sid]) err('gate for unknown space ' + sid);
      if (!Array.isArray(g.methods) || !g.methods.length) err('gate ' + sid + ' has no methods');
      if (!g.open && !(g.methods || []).some(m => m.kind !== 'open')) err('closed gate ' + sid + ' has no opening method');
      for (const m of g.methods || []) {
        const r = m.requires || {};
        if (r.npc && !CORE_IDS.includes(r.npc) && !EXTRA_IDS.includes(r.npc)) err('gate ' + sid + '/' + m.id + ' npc unknown: ' + r.npc);
        if (r.trust != null && (r.trust < 0 || r.trust > 1)) err('gate ' + sid + '/' + m.id + ' trust out of range');
        if (r.standing != null && (r.standing < 0 || r.standing > 1)) err('gate ' + sid + '/' + m.id + ' standing out of range');
        if (r.check && !SKILLS.includes(r.check)) err('gate ' + sid + '/' + m.id + ' check unknown');
        if (r.item && typeof r.item !== 'string') err('gate ' + sid + '/' + m.id + ' bad item');
        if (r.layer && !cs.layers.some(l => l.id === r.layer)) err('gate ' + sid + '/' + m.id + ' requires an active layer');
      }
    }
    for (const must of ['tavern_in', 'square', 'stables_in', 'hut_ext', 'hut_in', 'castle_ext', 'castle_in', 'forest']) if (!cs.gates[must]) err('missing gate ' + must);
    if (cs.gates.hut_in && cs.gates.hut_in.open) err('hut_in must be locked by the ward');
    if (cs.gates.castle_in && cs.gates.castle_in.open) err('castle_in must be locked by the guards');
    // magic consistency
    if (cs.magic && cs.magic.active && !cs.omenClue) err('magic active but no omen clue');
    if (cs.omenClue && (!cs.omenClue.requires || !cs.omenClue.requires.lore)) err('omen clue must require lore');
    if (cs.omenClue && cs.magic && cs.magic.omenClueId !== cs.omenClue.id) err('omenClueId mismatch');
    // cast
    for (const id of CORE_IDS) {
      const sh = cs.cast && cs.cast[id];
      if (!sh) { err('cast missing ' + id); continue; }
      if (!sh.secret || !sh.alibi || !sh.alibi.claim) err('cast ' + id + ' missing secret/alibi');
      if (id === t.killer && (sh.alibi.truthful !== false || !sh.secret.includes(t.victim.alias))) err('killer sheet inconsistent');
      if (id !== t.killer && id !== t.frame && sh.alibi.truthful !== true) err('non-killer ' + id + ' alibi should be truthful');
    }
    // at least two independent ways to the truth: 3 definitive clues + witness + (killer sheet)
    const paths = 3 + (cs.witness ? 1 : 0) + (cs.source.holder !== t.killer ? 1 : 0);
    if (paths < 4) err('too few independent evidence paths: ' + paths);
    // every definitive clue must be physically reachable: its space is either open ground or a gate with >= 1 method
    for (const c of cs.clues.filter(x => x.definitive)) { const g = cs.gates[c.space]; if (!g || (!g.open && !g.methods.some(m => m.kind !== 'open'))) err('definitive clue ' + c.id + ' sits behind an unopenable gate'); }
    // serialisable & compact
    let json = '';
    try { json = JSON.stringify(cs); } catch (e) { err('case is not JSON-serialisable'); }
    if (json.length > 40000) err('case too large: ' + json.length);
    return { ok: issues.length === 0, issues };
  }

  // ---------------------------------------------------------------- variety report + summary
  function varietyReport(cases) {
    const count = (fn) => { const m = {}; for (const c of cases) { const k = String(fn(c)); m[k] = (m[k] || 0) + 1; } return m; };
    const gateSig = c => Object.keys(c.gates).map(k => k + ':' + c.gates[k].methods.map(m => m.id).join('+')).join('|');
    return {
      n: cases.length,
      killers: count(c => c.truth.killer),
      frames: count(c => c.truth.frame),
      methods: count(c => c.truth.method.kind),
      sources: count(c => c.source.id),
      sites: count(c => c.murder.site),
      witnesses: count(c => c.witness.who),
      layerPairs: count(c => c.layers.map(l => l.id).slice().sort().join('+')),
      layerSets: count(c => c.layers.map(l => l.id).slice().sort().join('+')),
      magic: count(c => c.magic.active ? 'active' : 'off'),
      gateVariants: count(gateSig),
      combos: count(c => [c.truth.killer, c.source.id, c.murder.site, c.witness.who, c.layers.map(l => l.id).sort().join('+'), gateSig(c)].join(' / ')),
      truthVectors: count(c => c.truth.killer + '>' + c.truth.frame + '>' + c.source.id + '>' + c.murder.site)
    };
  }
  function caseSummary(cs) {
    const L = [];
    L.push('CASE seed ' + cs.seed + ' — killer: ' + cs.truth.killerName + ' (' + cs.truth.method.kind + '), frame: ' + cs.truth.frameName + ', victim: ' + cs.truth.victim.alias + ' (' + cs.truth.victim.occupation + ')');
    L.push('  motive: ' + cs.truth.motive);
    L.push('  method: ' + cs.truth.method.label);
    L.push('  site:   ' + cs.murder.placeLabel + ' [' + cs.murder.space + ']');
    L.push('  source: ' + cs.source.label + ' (holder ' + cs.source.holder + ': ' + cs.source.what + ')');
    L.push('  witness: ' + cs.witness.name + ' — saw ' + cs.witness.saw + ' | silent: ' + cs.witness.silent + ' (' + cs.witness.whySilent + ') | breaks by ' + cs.witness.breaksBy.kind);
    if (cs.witness2) L.push('  witness2 (heard): ' + cs.witness2.name + ' — ' + cs.witness2.saw);
    L.push('  frame setup: planted lead c4 "' + cs.frameSetup.planted + '"');
    L.push('  layers: ' + cs.layers.map(l => l.title + ' [' + l.owners.join(',') + ']').join(' + '));
    L.push('  magic: ' + (cs.magic.active ? cs.magic.flavor + (cs.omenClue ? ' — omen clue at ' + cs.omenClue.placeLabel : '') : 'off'));
    L.push('  clues: ' + cs.clues.map(c => c.id + ' ' + c.category + ' @' + c.place + (c.layerHook ? '(' + c.layerHook + ')' : '')).join('; '));
    L.push('  gates: hut_in=[' + cs.gates.hut_in.methods.map(m => m.id).join(',') + '] castle_in=[' + cs.gates.castle_in.methods.map(m => m.id).join(',') + '] forest=[' + cs.gates.forest.methods.map(m => m.id).join(',') + ']');
    return L.join('\n');
  }

  const api = { SPACES, SPACES_BY_LOCATION, PLACES, PLACES_BY_LOCATION, LOCATION_IDS, CORE_IDS, EXTRA_IDS, CORE_NAMES, VICTIMS, METHODS, MOTIVES, METHOD_KIND, KILLER_TRACE, SOURCES, SITE_POOL, WITNESS_ROLES, LOCATION_WITNESSES, LAYERS, TOWN_HOOKS, FRAME_LEAD, GENERIC_FALSE, CAST_BASE, EXTRA_PROFILES, ROSTER_EXTRAS, CASE_MOTIVES, CASE_METHOD_KINDS, METHOD_STYLES, VICTIM_ROLES, VICTIM_FATES, generateVictim, rngFor, hash32, clueLayout, skeletonDraw, buildGates, generateCase, checkCase, varietyReport, caseSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGStoryCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
