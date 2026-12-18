// Deterministic world skeleton + creation-tool application. This module never calls an LLM.
'use strict';
const DATA = require('../../elderglen/lib/data.js');
const { hash32, rngFor, d100, clamp, SKILLS, DIFFS, buildRollPacket } = require('./rng.js');
const { defaultVisual, patchVisual, setProp } = require('./visual.js');
const P = require('./plans.js');
const C = require('./item-catalog.js');
const ST = require('./story.js');

const { CORE, CORE_IDS, CORE_BY_ID, EXTRAS, EXTRA_BY_ID, LOCATION_IDS, MAX_STRIKES, ENRAGED_STRIKES, CLUE_MAX_PER_LOCATION, clueLayout, DEFAULT_EXTRA_ORDER, MAX_TURNS, TURNS_PER_CHAPTER } = DATA;
const str = (v, n = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const routes = {
  tavern: ['village_square', 'stables', 'herbalist_shack', 'lord_castle', 'forest'],
  village_square: ['tavern', 'stables', 'herbalist_shack', 'lord_castle', 'forest'],
  stables: ['tavern', 'village_square', 'herbalist_shack', 'lord_castle', 'forest'],
  herbalist_shack: ['tavern', 'village_square', 'stables', 'lord_castle', 'forest'],
  lord_castle: ['tavern', 'village_square', 'stables', 'herbalist_shack', 'forest'],
  forest: ['tavern', 'village_square', 'stables', 'herbalist_shack', 'lord_castle']
};
const locAliases = {
  tavern: ['tavern', 'ram', 'gilded ram', 'inn', 'bar'],
  village_square: ['square', 'village square', 'market', 'plaza'],
  stables: ['stables', 'stable', 'barn', 'stalls'],
  herbalist_shack: ['herbalist', 'herbalist shack', 'shack', 'hut', 'witch'],
  lord_castle: ['castle', "lord's castle", 'lords castle', 'keep'],
  forest: ['forest', 'woods', 'trees']
};

const MAX_CHARS = 8; // v2 limitation for now
const TIME_SLOTS = ['morning', 'noon', 'dusk', 'night'];
const GOAL_PROFILES = ['favor', 'woo', 'protect_tavern', 'investigate', 'vengeance', 'wealth', 'standing'];
const CORE_GOALS = {
  lord_harmon: 'Keep the village under my thumb and crush any challenge to my rule.',
  lady_harmon: 'Win power of my own and eclipse my cold husband.',
  elyra: 'Be left in peace — or make them all pay for their suspicion.',
  igan: 'Win Mira\'s hand and keep my stables out of my enemies\' hands.',
  bram: 'Keep the Gilded Ram and Mira safe, whatever the cost.',
  mira: 'Buy my freedom from Elderglen and build a life of my own.'
};

function clampConfig(raw = {}) {
  const maxChars = clamp(Math.round(Number(raw.maxChars) || MAX_CHARS), 6, MAX_CHARS);
  return {
    maxChars,
    castMode: raw.castMode === 'lean' ? 'lean' : 'full',
    difficulty: ['forgiving', 'standard', 'hardboiled'].includes(raw.difficulty) ? raw.difficulty : 'standard',
    budgetUSD: clamp(Number(raw.budgetUSD) || 1, 0.05, 100),
    godEntity: str(raw.godEntity, 60),
    persona: str(raw.persona, 180),
    language: str(raw.language, 40) || 'English',
    bloodsport: !!raw.bloodsport,
    seed: Number.isFinite(Number(raw.seed)) ? Math.round(Number(raw.seed)) >>> 0 : null
  };
}
function normalizeLocation(value) {
  const s = String(value || '').toLowerCase().trim();
  if (!s) return null;
  if (LOCATION_IDS.includes(s)) return s;
  for (const loc of LOCATION_IDS) if (locAliases[loc].some(a => s === a || s.includes(a))) return loc;
  return null;
}
function defaultSkillsForPersona(persona) {
  const p = String(persona || '').toLowerCase();
  if (/soldier|fighter|pit|executioner|mercenary|warrior|butcher/.test(p)) return { observation: 1, charm: 0, stealth: 1, combat: 3 };
  if (/charm|seduc|courtier|silver|diplomat|bard|charmer|liaison/.test(p)) return { observation: 1, charm: 3, stealth: 1, combat: 0 };
  if (/stealth|thief|rogue|smuggl|runaway|shadows|pickpocket/.test(p)) return { observation: 1, charm: 0, stealth: 3, combat: 1 };
  if (/detective|clerk|scribe|scholar|investigator|advocate|law/.test(p)) return { observation: 3, charm: 1, stealth: 1, combat: 0 };
  return { observation: 2, charm: 1, stealth: 1, combat: 1 };
}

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
// Location-neutral fallback clue texts (Start Agent customizes them via SET_CLUE_TEXT).
const FALLBACK_CLUES = [
  ['suspect', 'A silk thread snagged on a splinter, too fine for a commoner.', 'Expensive silk from a castle wardrobe — someone who wears noble cloth was there.'],
  ['weapon', 'A kitchen knife wiped but not clean, stamped with the Ram\'s mark.', 'The blade smells of elderflower and lamp oil; it belongs to the Gilded Ram.'],
  ['location', 'Scuffed boot prints, pacing back and forth, too small for a guard.', 'The prints are small and elegant, made by someone who hesitated before striking.'],
  ['false', 'A crumpled love poem signed with an I.', 'Igan\'s clumsy verse for Mira — embarrassing, but it proves nothing.'],
  ['false', 'A dried bundle of herbs tied with red thread.', 'A common remedy for coughs, sold openly by Elyra.'],
  ['false', 'A tavern chit for three ales, unpaid.', 'Somebody was drinking at the Gilded Ram the night of the murder. Half the village was.'],
  ['side', 'A page torn from Bram\'s account book, right where the debt is largest.', 'Bram owes someone a sum he cannot pay — and the creditor has been asking.'],
  ['side', 'A writ from the castle naming the tavern as forfeit on default.', 'The Lord means to take the Gilded Ram if the debt goes unpaid.'],
  ['side', 'A signed pledge from the rebel Boss to the village\'s poor.', 'If the tavern falls, the rebels have promised the village a new deal.']
];
const CLUE_CATS = ['suspect', 'weapon', 'location', 'false', 'false', 'false', 'side', 'side', 'side'];
const BASE_HOLDERS = { c4: 'igan', c5: 'elyra', c7: 'bram' };

function baseRelation(state, from, to) {
  const key = from + '>' + to;
  if (!state.relations[key]) state.relations[key] = { trust: 0, fear: 0, loyalty: 0, tags: [] };
  return state.relations[key];
}
function cloneRel(r) { return { trust: r.trust, fear: r.fear, loyalty: r.loyalty, tags: [...r.tags] }; }

function defaultGoalFor(id, base, core) {
  if (core && CORE_GOALS[id]) return CORE_GOALS[id];
  const raw = base.goal || base.agenda || '';
  if (raw) return /[.!?]$/.test(raw) ? raw : raw + '.';
  if (/guard/i.test(base.archetype || '')) return 'Earn the Lord\'s notice and keep the peace in Elderglen.';
  if (/spy/i.test(base.archetype || '')) return 'Trade secrets for coin and favour without getting caught.';
  if (/rebel/i.test(base.faction || '')) return 'Weaken the Lord\'s grip on the village.';
  if (/tavern/i.test(base.archetype || '')) return 'Profit from the village\'s thirst and gossip.';
  return 'Advance my own standing in Elderglen.';
}
function inferGoalProfile(text) {
  const t = String(text || '').toLowerCase();
  // English + Russian goal phrasing (the game may be played in either language).
  if (/mira.*(love|marry|hand|heart|woo)|win mira|woo mira|marry mira/.test(t) || /(мир[аеуы]|миру|мирой).*(люб|замуж|руку|сердц|жен)|завоевать мир|жениться на мире/.test(t)) return { type: 'woo', target: 'mira' };
  if ((/protect|keep|save|safe/.test(t) && /tavern|ram|mira|bram|daughter|stables/.test(t)) || /(защит|сбереч|сохран|убереч|спасти|оберег|не дать).*(таверн|трактир|\bрам\b|овн|мир[аеуы]|бар|дочер|конюшн)/.test(t)) return { type: 'protect_tavern', target: null };
  if (/freedom|leave|escape|independent/.test(t) || /свобод|уехать|уйти|покинуть|вырваться|остаться в элдерглен/i.test(t)) return { type: 'wealth', target: null };
  if (/investigat|murder|killer|clue|truth|justice|crime|evidence|\blaw\b|enforce/.test(t) || /расслед|убийц|убийств|улик|истин|справедлив|преступ|закон|сыщик|детектив/.test(t)) return { type: 'investigate', target: null };
  if (/revenge|avenge|vengeance|blood|\bkill|make .* pay|punish/.test(t) || /мест[ьи]|отомст|кровь|убить|заплат|поплат|наказать|возмезд|отрав/.test(t)) return { type: 'vengeance', target: null };
  if (/coin|gold|debt|ledger|money|rich|wealth|fortune|profit|trade|sell|buy/.test(t) || /монет|золот|долг|деньг|богат|состояни|нажив|прибыл|торгов|продать|купить|подкуп/.test(t)) return { type: 'wealth', target: null };
  if ((/power|rule|thumb|eclipse|standing|reputation|respect|status/.test(t) && !/\blord\b|harmon/.test(t)) || /власт|править|господств|затмить|положени|репутац|уважен|статус|влияни|величие|кулак|под каблук/.test(t)) return { type: 'standing', target: null };
  if (/lord|harmon|favor|favour|promotion|notice|court/.test(t) || /лорд|хармон|милост|расположен|повышен|заметит|двор|служб/.test(t)) return { type: 'favor', target: 'lord_harmon' };
  return { type: 'standing', target: 'lord_harmon' };
}
function defaultRoutineFor(id, base) {
  const home = normalizeLocation(base.location) || 'tavern';
  const mk = (location, activity) => ({ location, activity });
  const r = { morning: mk(home, 'going about daily work'), noon: mk(home, 'going about daily work'), dusk: mk(home, 'going about daily work'), night: mk(home, 'going about daily work') };
  if (id === 'bram') { r.morning = mk('tavern', 'tending the bar'); r.noon = mk('tavern', 'counting cups and debts'); r.dusk = mk('tavern', 'serving the evening crowd'); r.night = mk('tavern', 'locking up the Gilded Ram'); }
  else if (id === 'mira') { r.morning = mk('tavern', 'serving breakfast and listening'); r.noon = mk('tavern', 'running errands for the Ram'); r.dusk = mk('tavern', 'working the taproom'); r.night = mk('tavern', 'cleaning up and counting secrets'); }
  else if (id === 'lord_harmon') { r.morning = mk('lord_castle', 'holding court'); r.noon = mk('lord_castle', 'reviewing taxes and writs'); r.dusk = mk('lord_castle', 'dining with the Lady'); r.night = mk('lord_castle', 'watching the walls'); }
  else if (id === 'lady_harmon') { r.morning = mk('lord_castle', 'reading in the solar'); r.noon = mk('lord_castle', 'receiving quiet visitors'); r.dusk = mk('lord_castle', 'dining with the Lord'); r.night = mk('lord_castle', 'walking the dark corridors'); }
  else if (id === 'elyra') { r.morning = mk('herbalist_shack', 'grinding herbs'); r.noon = mk('herbalist_shack', 'tending her garden'); r.dusk = mk('herbalist_shack', 'brewing remedies'); r.night = mk('forest', 'gathering night herbs by moonlight'); }
  else if (id === 'igan') { r.morning = mk('stables', 'mucking stalls and counting keys'); r.noon = mk('stables', 'inspecting horses'); r.dusk = mk('stables', 'arguing over debts'); r.night = mk('tavern', 'drinking alone at the Ram'); }
  else if (/guard|viper|mamba|cobra|adder/i.test(id + ' ' + (base.archetype || ''))) { r.morning = mk(home, 'standing watch'); r.noon = mk('village_square', 'patrolling the square'); r.dusk = mk('tavern', 'watching the Ram\'s crowd'); r.night = mk('village_square', 'night watch'); }
  else if (/spy/i.test(id) || /spy/i.test(base.archetype || '')) { r.morning = mk('tavern', 'listening over breakfast'); r.noon = mk('village_square', 'trading gossip'); r.dusk = mk('tavern', 'working the evening crowd'); r.night = mk('lord_castle', 'reporting to the castle'); }
  else if (/rebel/i.test(id) || /rebel/i.test(base.faction || '')) { r.morning = mk('forest', 'watching the road'); r.noon = mk('forest', 'guarding the camp'); r.dusk = mk('village_square', 'meeting sympathisers'); r.night = mk('forest', 'planning in the dark'); }
  else if (/hand_|stablehand|foreman/i.test(id)) { r.morning = mk('stables', 'mucking stalls'); r.noon = mk('stables', 'hauling hay and feed'); r.dusk = mk('stables', 'settling the horses'); r.night = mk('tavern', 'drinking after work'); }
  else if (/local_|heckler|comedian/i.test(id)) { r.morning = mk('tavern', 'holding court at the bar'); r.noon = mk('village_square', 'working the crowd'); r.dusk = mk('tavern', 'entertaining for coins'); r.night = mk('tavern', 'drinking on credit'); }
  else if (/spirit/i.test(id)) { for (const s of TIME_SLOTS) r[s] = mk('forest', 'drifting among the trees'); }
  return r;
}
function resolveNpcArg(state, raw) {
  let v = raw;
  if (v && typeof v === 'object') v = v.id || v.npc || v.name || '';
  if (typeof v !== 'string') return null;
  v = v.trim();
  if (!v) return null;
  if (state.characters[v]) return v;
  const lower = v.toLowerCase();
  for (const id of state.roster || []) {
    const c = state.characters[id]; if (!c) continue;
    const full = String(c.name || '').toLowerCase();
    if (c.id.toLowerCase() === lower || full === lower || full.split(/\s+/)[0] === lower) return id;
  }
  return v;
}
function applyRoutineToChar(ch, routine) {
  if (!routine || typeof routine !== 'object') return 0;
  let n = 0;
  for (const slot of TIME_SLOTS) {
    const entry = routine[slot];
    if (!entry) continue;
    const loc = normalizeLocation(typeof entry === 'string' ? entry : entry.location);
    if (!loc) continue;
    const activity = typeof entry === 'object' && entry.activity ? str(entry.activity, 100) : ch.routine[slot].activity;
    ch.routine[slot] = { location: loc, activity };
    n++;
  }
  return n;
}

function makeCharacter(state, id, extra = {}) {
  const core = CORE_BY_ID[id];
  const pool = EXTRA_BY_ID[id];
  if (!core && !pool) return null;
  const base = core || pool;
  const level = base.level || 1;
  const name = extra.name || (core ? base.name : base.name);
  const goalText = str(extra.goal || defaultGoalFor(id, base, core), 160);
  const goalProfile = inferGoalProfile(goalText);
  const routine = defaultRoutineFor(id, base);
  const ch = {
    id, name, role: core ? 'core' : 'extra', archetype: base.archetype || base.station || 'Villager',
    station: base.station || base.archetype || 'Villager', portrait: base.portrait || '', level, faction: base.faction || 'neutral',
    location: normalizeLocation(extra.location) || normalizeLocation(base.location) || 'tavern',
    status: 'alive', hp: 100, maxHp: 100, hidden: false,
    skills: { observation: clamp(1 + Math.floor(level / 2), 0, 4), charm: clamp(Math.floor(level / 2), 0, 4), stealth: clamp(1 + Math.floor((level - 1) / 3), 0, 4), combat: clamp(level - 1, 0, 5) },
    affect: { trust: 0, suspicion: extra.disposition === 'hostile' ? 0.45 : extra.disposition === 'friendly' ? 0.05 : 0.2, anger: 0.1, fear: 0, desire: 0 },
    mode: 'calm', strikes: 0,
    inventory: [],
    conditions: [],
    identityDoc: {
      front: str(extra.front || base.front || base.desc || '', 300),
      true_personality: str(extra.true_personality || base.true_personality || base.voice || '', 200),
      voice: str(extra.voice || base.voice || '', 200),
      agenda: str(extra.agenda || base.agenda || '', 200),
      secret: str(extra.secret || base.secret || '', 240),
      goal: goalText
    },
    personalGoal: { id: 'personal', text: goalText, profile: goalProfile, progress: 0, achieved: false, achievedTurn: null, lastReason: '' },
    plan: (() => { const p = P.pickPlanFor(id, base, goalProfile.type, (state.meta && state.meta.seed) || 0); p.source = 'pool'; return p; })(),
    socialAvoid: [],
    routine, currentActivity: routine.morning.activity, proud: false,
    orders: { duty: 'none', assignedBy: null, target: null, reason: '', priority: 0 },
    searchState: { lastKnownPlayer: null, searched: [], next: null },
    beliefs: { rumorsHeard: [], cluesKnown: [], crimesWitnessed: [] },
    memorySummary: '',
    lastSpokeTurn: 0, searchCooldownUntil: 0
  };
  if (extra.routine) applyRoutineToChar(ch, extra.routine);
  if (core && base.relations) {
    // deterministic base relations among core characters (simple, predictable)
    for (const [otherId, text] of Object.entries(base.relations || {})) {
      if (!CORE_BY_ID[otherId]) continue;
      const rel = baseRelation(state, id, otherId);
      if (/daughter|son|father|mother|sister|brother|family|wife|husband/i.test(text)) { rel.trust = Math.max(rel.trust, 0.4); rel.loyalty = Math.max(rel.loyalty, 0.4); if (/daughter|son|father|mother/.test(text)) rel.tags.push('family'); }
      if (/debt|owed|creditor|owes/i.test(text)) { rel.tags.push('debt'); }
      if (/love|unrequited|obsession|fascination|admire/i.test(text)) rel.tags.push('desire');
      if (/cold|distrust|tense|resentful|scorn|wary|hostile/i.test(text)) rel.trust = Math.min(rel.trust, -0.1);
      rel.tags = [...new Set(rel.tags)];
    }
  }
  return ch;
}

// Off-stage cast: every extra not currently on-screen still exists in the world (rebel bosses, guard captains,
// spies, stable hands...). They can receive reports, be plan targets and be referred to by the AI, but they do not
// act or appear in scenes unless promoted to the roster.
function syncOffscreen(state) {
  if (!state.offscreen) state.offscreen = {};
  for (const id of Object.keys(state.offscreen)) if (state.characters[id]) delete state.offscreen[id];
  for (const e of EXTRAS) {
    if (state.characters[e.id]) { delete state.offscreen[e.id]; continue; }
    if (!state.offscreen[e.id]) {
      state.offscreen[e.id] = {
        id: e.id, name: e.name, archetype: e.archetype || e.station || 'Villager', station: e.station || e.archetype || 'Villager',
        level: e.level || 1, faction: e.faction || 'neutral', location: normalizeLocation(e.location) || 'tavern', portrait: e.portrait || '',
        status: 'alive', offscreen: true, hidden: true,
        affect: { trust: 0, suspicion: 0.2, anger: 0.1, fear: 0, desire: 0 },
        orders: { duty: 'none', assignedBy: null, target: null, reason: '', priority: 0 },
        searchState: { lastKnownPlayer: null, searched: [], next: null },
        beliefHistory: [],
        beliefs: { rumorsHeard: [], cluesKnown: [], crimesWitnessed: [], playerLastKnown: null }
      };
    }
  }
  return state.offscreen;
}

// Deterministic item placement: thematic starting inventories for core characters + on-screen extras,
// every remaining catalogue item is placed on the ground across the six locations.
const ITEM_HOLDERS = {
  player: ['it_weathered_notebook'],
  bram: ['it_tankard_ale', 'it_iron_key', 'it_contract_debt'],
  mira: ['it_red_apple', 'it_silver_coin', 'it_loaf_bread'],
  lord_harmon: ['it_signet_ring', 'it_deed_ownership', 'it_sealed_letter', 'it_gold_chalice'],
  lady_harmon: ['it_pearl_necklace', 'it_sleeping_draught', 'it_silver_ring'],
  elyra: ['it_antidote', 'it_poison_vial', 'it_grimoire', 'it_healing_herbs'],
  igan: ['it_hand_axe', 'it_rope_coil', 'it_gold_coin'],
  guard_adder: ['it_spear', 'it_iron_helmet', 'it_torch'],
  spy_red: ['it_hooded_cloak', 'it_lockpick_set', 'it_smoke_bomb']
};
const EXTRA_ITEM_POOLS = {
  guard: ['it_short_sword', 'it_leather_armor', 'it_lantern', 'it_iron_key'],
  spy: ['it_iron_dagger', 'it_travelers_cloak', 'it_wax_candle', 'it_worn_map'],
  rebel: ['it_hunting_bow', 'it_leather_boots', 'it_dried_meat', 'it_waterskin'],
  hand: ['it_shovel', 'it_pickaxe', 'it_rope_coil', 'it_dried_meat'],
  local: ['it_bottle_wine', 'it_quarterstaff', 'it_cheese_wheel', 'it_compass'],
  spirit: ['it_wax_candle', 'it_amulet', 'it_ancient_coin', 'it_smoke_bomb'],
  default: ['it_iron_dagger', 'it_travelers_cloak', 'it_loaf_bread', 'it_compass']
};
function extraItemPool(id, ch) {
  const text = id + ' ' + ((ch && ch.archetype) || '') + ' ' + ((ch && ch.faction) || '');
  if (/guard|serpent/i.test(text)) return EXTRA_ITEM_POOLS.guard;
  if (/spy|agent/i.test(text)) return EXTRA_ITEM_POOLS.spy;
  if (/rebel/i.test(text)) return EXTRA_ITEM_POOLS.rebel;
  if (/hand|stable|foreman/i.test(text)) return EXTRA_ITEM_POOLS.hand;
  if (/spirit/i.test(text)) return EXTRA_ITEM_POOLS.spirit;
  if (/local|heckler|comedian|tavern/i.test(text)) return EXTRA_ITEM_POOLS.local;
  return EXTRA_ITEM_POOLS.default;
}
function makeItemInstance(def, { holder = null, location = null } = {}) {
  return { id: def.id, name: def.name, category: def.category, desc: def.desc, consumable: def.consumable, holder, location, consumed: false };
}
function seedItems(state) {
  if (!state.items) state.items = {};
  const used = new Set();
  // drop the legacy placeholder
  if (state.items.it0) delete state.items.it0;
  if (Array.isArray(state.player.inventory)) state.player.inventory = state.player.inventory.filter(x => x !== 'it0');
  const assign = (holderId, itemId) => {
    const def = C.getItemDef(itemId); if (!def) return false;
    if (used.has(itemId) || state.items[itemId]) return false;
    const holder = holderId === 'player' ? state.player : state.characters[holderId];
    if (!holder) return false;
    used.add(itemId);
    state.items[itemId] = makeItemInstance(def, { holder: holderId, location: null });
    if (!Array.isArray(holder.inventory)) holder.inventory = [];
    if (!holder.inventory.includes(itemId)) holder.inventory.push(itemId);
    return true;
  };
  for (const [holderId, list] of Object.entries(ITEM_HOLDERS)) for (const itemId of list) assign(holderId, itemId);
  for (const id of state.roster || []) {
    if (ITEM_HOLDERS[id]) continue;
    const ch = state.characters[id]; if (!ch) continue;
    let given = 0;
    for (const itemId of extraItemPool(id, ch)) {
      if (given >= 2) break;
      if (assign(id, itemId)) given++;
    }
  }
  let n = 0;
  for (const def of C.ITEMS) {
    used.add(def.id);
    if (state.items[def.id]) continue;
    state.items[def.id] = makeItemInstance(def, { holder: null, location: LOCATION_IDS[n % LOCATION_IDS.length] });
    n++;
  }
  // make sure legacy inventories referencing catalogue items have instances
  for (const id of state.roster || []) {
    const ch = state.characters[id]; if (!ch || !Array.isArray(ch.inventory)) continue;
    for (const itemId of ch.inventory) {
      const def = C.getItemDef(itemId);
      if (def && !state.items[itemId]) state.items[itemId] = makeItemInstance(def, { holder: id, location: null });
    }
  }
  if (Array.isArray(state.player.inventory)) for (const itemId of state.player.inventory) {
    const def = C.getItemDef(itemId);
    if (def && !state.items[itemId]) state.items[itemId] = makeItemInstance(def, { holder: 'player', location: null });
  }
  return state.items;
}
function itemView(state, id) {
  const d = C.getItemDef(id); const inst = state.items ? state.items[id] : null;
  if (!d) return inst ? { ...inst } : null;
  return {
    id: d.id, name: d.name, category: d.category, desc: d.desc, consumable: d.consumable, extra: !!d.extra,
    uses: d.uses.map(u => ({ id: u.id, name: u.name, desc: u.desc, target: u.target || 'self' })),
    holder: inst ? inst.holder : null, location: inst ? inst.location : null
  };
}

function createSkeleton(rawConfig) {
  const cfg = clampConfig(rawConfig);
  const seed = cfg.seed !== null ? cfg.seed : (hash32(Date.now(), Math.random()) % 2147483647);
  const config = { ...cfg, seed };
  // Story core (S3/S4): the generated case constellation is the source of truth for killer/frame/victim/clues
  // (same skeleton RNG stream and clue layout as the legacy kernel, enriched with sources, witnesses, layers,
  // space passports, gates and the omen clue).
  const storyBuild = ST.buildWorldStory(seed, config);
  const killerId = storyBuild.truth.killer_id;
  const frame = storyBuild.truth.frame;
  const victim = JSON.parse(JSON.stringify(storyBuild.truth.mask));
  const layout = clueLayout(seed);
  const clues = storyBuild.clues;
  const state = {
    meta: { schema: 'elderglen-v2/1', sessionId: null, seed, turn: 0, phase: 'playing', chapter: 1, turnsPerChapter: TURNS_PER_CHAPTER, maxTurns: MAX_TURNS, language: config.language, createdAt: null, lastDirectorRumorTurn: null, lastNpcRumorTurn: null, pendingTurn: null, lastTurnId: null, lastTurnResponse: null, spouseQuarrelTurn: null, spouseQuarrelBy: null },
    config, player: {
      id: 'player', identity: config.persona || 'a stranger with sharp eyes', location: 'tavern',
      skills: defaultSkillsForPersona(config.persona), hp: 100, maxHp: 100,
      suspicion: 0.1, heat: 0, publicity: 0, inventory: [], conditions: [], hidden: false, wantedLevel: 0,
      goals: [
        { id: 'murder', text: 'Solve the murder', done: false },
        { id: 'tavern', text: 'Take the Gilded Ram', done: false },
        { id: 'village', text: 'Take control of the village', done: false }
      ]
    },
    characters: {}, roster: [], relations: {},
    truth: { killer_id: killerId, motive: storyBuild.truth.motive, method: storyBuild.truth.method, frame, mask: victim },
    case: storyBuild.cs, story: storyBuild.run, clues, items: {},
    props: {}, locations: Object.fromEntries(LOCATION_IDS.map(loc => [loc, { id: loc, name: loc, security: 0, exits: routes[loc].slice(), objects: [] }])),
    clocks: { lord_patience: { value: 0, max: 8 }, dawn: { value: 0, max: 10 }, rumor_fire: { value: 0, max: 5 } },
    threads: [{ id: 'murder', text: `A body lies at ${victim.found_at || 'the village square'}; the village is already whispering.`, pressure: 1 }],
    rumors: {}, legal: { warrants: [], crimes: [], witnesses: [] },
    improvised: [],
    progress: { murderSolved: false, truthTold: false, tavernStep: 0, villageStep: 0, villageUnlocked: false },
    flags: {}, scenes: [], scheduled: [], pressures: {}, offscreen: {},
    epics: { active: [], completed: [], history: [] },
    scene: { venue: 'tavern', owner: null, activeScene: null, fire: null, checkpoint: null },
    live: { liveLog: [], beats: {}, commitsThisTurn: 0, turn: 0, paused: false, lastSeq: 0 },
    visual: defaultVisual(), eventLog: [], journal: [], recent: [],
    chronicle: { chapters: [], storySoFar: '' }, ending: null, endingReason: null,
    agentSessions: {}, startMeta: { relationModifiers: 0 }, bootWarnings: [], turnCounter: 0,
    lastTurnId: null, lastTurnResponse: null
  };
  state.meta.createdAt = new Date().toISOString();
  state.opening = '';
  state.queuedBeats = [];
  state.bootExtraPool = EXTRAS.map(e => ({ id: e.id, name: e.name, archetype: e.archetype, location: e.location, faction: e.faction, agenda: e.agenda, secret: e.secret }));
  // extras: deterministic default order
  const extraCount = config.maxChars - CORE_IDS.length;
  const extras = DEFAULT_EXTRA_ORDER.slice(0, extraCount);
  for (const base of CORE) { const ch = makeCharacter(state, base.id); state.characters[ch.id] = ch; state.roster.push(ch.id); }
  for (const id of extras) { const ch = makeCharacter(state, id); if (ch) { state.characters[ch.id] = ch; state.roster.push(ch.id); } }
  // ensure the killer's secret describes the murder (deterministic repair, language-aware)
  const killer = state.characters[killerId];
  if (killer) {
    const hasMurder = /kill|murder|poison|stab|blade|nightshade|drown|strangl|hammer|slain|dead|уби|умертв|зарез|отрав|труп|кинжал|нож|смерт|яд/i.test(killer.identityDoc.secret);
    if (!hasMurder) {
      const ru = /[а-яё]/i.test(killer.identityDoc.secret + state.truth.motive + state.truth.method);
      killer.identityDoc.secret = str((ru ? 'Убийца ' + victim.alias + ': ' : 'Killed ' + victim.alias + ': ') + state.truth.motive + ' ' + state.truth.method, 240);
      state.bootWarnings.push('killer secret repaired from truth');
    }
  }
  for (const id of state.roster) state.agentSessions[id] = { history: [] };
  syncOffscreen(state);
  seedItems(state);
  state.journal = ['A body has been found in Elderglen.'];
  appendEvent(state, { type: 'BOOT', actor: 'system', visibility: 'public', location: 'village_square', payload: { text: 'A body lies in the mud.' } });
  try { require('./showrunner.js').init(state); } catch (e) { state.bootWarnings.push('showrunner init failed: ' + String(e && e.message || e).slice(0, 120)); }
  return state;
}

function appendEvent(state, evt) {
  state.meta.eventSeq = (state.meta.eventSeq || 0) + 1;
  const e = {
    id: 'evt_' + String(state.meta.eventSeq).padStart(6, '0'), turn: state.meta.turn, seq: state.meta.eventSeq,
    type: evt.type || 'OTHER', actor: evt.actor || 'system', targets: Array.isArray(evt.targets) ? evt.targets : (evt.targets ? [evt.targets] : []),
    location: evt.location || null, visibility: evt.visibility || 'public', payload: evt.payload || {},
    roll: evt.roll || null, causes: evt.causes || [], visualCue: evt.visualCue || null
  };
  state.eventLog.push(e);
  return e;
}
const isIncapacitated = (state, ch) => !!(ch && ch.incapacitatedUntil && ch.incapacitatedUntil > (((state && state.meta && state.meta.turn) || 0)));
const actorsAlive = state => state.roster.map(id => state.characters[id]).filter(c => c && c.status === 'alive' && !isIncapacitated(state, c));
const actorsAll = state => [{ id: 'player', ...state.player }, ...state.roster.map(id => state.characters[id])];
const getActor = (state, id) => (id === 'player' ? state.player : state.characters[id]);
// Everyone standing or lying there (downed/knocked-out living people are still visible in the room);
// actorsAlive() is the list that gets to act.
const presentAt = (state, loc, exclude = null) => (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && c.location === loc && c.id !== exclude && !c.hidden);

// ---------- creation tools (Start Agent) ----------
const ALLOWED_REL_TAGS = ['family', 'rival', 'ally', 'owes_favour', 'secret_lover', 'fears', 'protects', 'debt', 'desire', 'wariness'];

function ensureExtra(state, id, extra) {
  const base = EXTRA_BY_ID[id];
  if (!base) return null;
  const ch = makeCharacter(state, id, extra || {});
  state.characters[id] = ch;
  if (state.offscreen) delete state.offscreen[id];
  if (!state.roster.includes(id)) state.roster.push(id);
  if (!state.agentSessions[id]) state.agentSessions[id] = { history: [] };
  return ch;
}

function applyStartCommands(state, commands) {
  const applied = [], rejected = [];
  const list = Array.isArray(commands) ? commands : [];
  for (const raw of list) {
    const tool = raw && (raw.tool || raw.op);
    const a = (raw && raw.args) || {};
    try {
      if (tool === 'SET_PLAYER_SKILLS') {
        const vals = {}; let sum = 0;
        for (const sk of SKILLS) { const v = Number(a[sk]); if (!Number.isInteger(v) || v < 0 || v > 5) throw new Error('skill must be whole 0..5: ' + sk); vals[sk] = v; sum += v; }
        if (sum !== 5) throw new Error('player skills must total exactly 5 (got ' + sum + ')');
        state.player.skills = vals; applied.push(tool);
      } else if (tool === 'SET_MYSTERY') {
        const v = a.victim && typeof a.victim === 'object' ? a.victim : {};
        if (v.alias) state.truth.mask.alias = str(v.alias, 60);
        if (v.occupation) state.truth.mask.occupation = str(v.occupation, 60);
        if (Number.isFinite(Number(v.age))) state.truth.mask.age = clamp(Math.round(Number(v.age)), 14, 90);
        if (v.race) state.truth.mask.race = str(v.race, 24);
        if (v.visible_cause) state.truth.mask.visible_cause = str(v.visible_cause, 120);
        if (v.hidden_detail) state.truth.mask.hidden_detail = str(v.hidden_detail, 160);
        if (a.motive) state.truth.motive = str(a.motive, 160);
        if (a.method) state.truth.method = str(a.method, 160);
        if (Object.prototype.hasOwnProperty.call(a, 'frame')) {
          const f = a.frame === null ? null : String(a.frame);
          if (f && (!state.characters[f] || f === state.truth.killer_id)) throw new Error('frame must be a non-killer character id or null');
          state.truth.frame = f;
        }
        applied.push(tool);
      } else if (tool === 'SET_CLUE_TEXT') {
        const rows = Array.isArray(a.clues) ? a.clues : [];
        for (const row of rows) {
          const c = state.clues.find(x => x.id === row.id); if (!c) continue;
          if (row.fragment) c.fragment = str(row.fragment, 140);
          if (row.detail) c.detail = str(row.detail, 260);
          if (Array.isArray(row.implicates)) c.implicates = row.implicates.filter(id => state.characters[id]).slice(0, 5);
        }
        applied.push(tool);
      } else if (tool === 'SET_CAST_MASK') {
        const id = resolveNpcArg(state, a.npc !== undefined ? a.npc : a.id); const ch = id ? state.characters[id] : null;
        if (!ch || ch.role !== 'core') throw new Error('SET_CAST_MASK targets core npc id only: ' + (id || 'none'));
        for (const f of ['front', 'true_personality', 'voice', 'agenda', 'secret']) if (a[f]) ch.identityDoc[f] = str(a[f], f === 'front' ? 300 : 240);
        // A personal goal must be a full sentence, not a bare profile keyword like "protect" (models sometimes do that).
        const goalText = str(a.goal, 160);
        if (goalText && goalText.length >= 12 && /\s/.test(goalText)) {
          ch.identityDoc.goal = goalText;
          ch.personalGoal.text = goalText;
          ch.personalGoal.profile = inferGoalProfile(goalText);
          // A changed goal reshapes the deterministic default storyline unless Start Agent assigns a custom plan later.
          if (!ch.plan || ['default', 'pool', 'migrated'].includes(ch.plan.source)) {
            ch.plan = P.pickPlanFor(id, CORE_BY_ID[id] || EXTRA_BY_ID[id] || {}, ch.personalGoal.profile.type, (state.meta && state.meta.seed) || 0);
            ch.plan.source = 'pool';
          }
        } else if (a.goal) {
          rejected.push({ tool, reason: 'goal must be a full sentence (>=12 chars), kept the default goal' });
        }
        if (a.routine) applyRoutineToChar(ch, a.routine);
        if (id === state.truth.killer_id && !/kill|murder|poison|stab|blade|nightshade|drown|strangl|hammer|slain|dead|уби|умертв|зарез|отрав|труп|кинжал|нож|смерт|яд/i.test(ch.identityDoc.secret)) {
          const ru = /[а-яё]/i.test(ch.identityDoc.secret + state.truth.motive + state.truth.method);
          ch.identityDoc.secret = str((ru ? 'Убийца ' + state.truth.mask.alias + ': ' : 'Killed ' + state.truth.mask.alias + ': ') + state.truth.motive + ' ' + state.truth.method, 240);
        }
        applied.push(tool);
      } else if (tool === 'SET_ROUTINE') {
        const id = resolveNpcArg(state, a.npc); const ch = id ? state.characters[id] : null;
        if (!ch) throw new Error('SET_ROUTINE unknown npc ' + (id || 'none'));
        state.startMeta = state.startMeta || { relationModifiers: 0 };
        if ((state.startMeta.routineOverrides || 0) >= 2) throw new Error('too many routine overrides (max 2)');
        const n = applyRoutineToChar(ch, a.routine);
        if (!n) throw new Error('SET_ROUTINE needs at least one valid phase/location');
        state.startMeta.routineOverrides = (state.startMeta.routineOverrides || 0) + 1;
        applied.push(tool);
      } else if (tool === 'SET_NPC_PLAN') {
        const id = resolveNpcArg(state, a.npc); const ch = id ? state.characters[id] : null;
        if (!ch) throw new Error('SET_NPC_PLAN unknown npc ' + (id || 'none'));
        state.startMeta = state.startMeta || { relationModifiers: 0 };
        if ((state.startMeta.planOverrides || 0) >= 3) throw new Error('too many plan overrides (max 3)');
        const plan = P.buildLlmPlan(state, a, ch);
        plan.source = 'llm';
        ch.plan = plan;
        state.startMeta.planOverrides = (state.startMeta.planOverrides || 0) + 1;
        applied.push(tool);
      } else if (tool === 'SELECT_EXTRAS') {
        const rows = Array.isArray(a.extras) ? a.extras.filter(e => e && EXTRA_BY_ID[e.id] && !CORE_BY_ID[e.id]) : [];
        const wantCount = state.config.maxChars - CORE_IDS.length;
        const seen = new Set(); const chosen = [];
        for (const e of rows) { if (seen.has(e.id)) continue; seen.add(e.id); chosen.push(e); if (chosen.length >= wantCount) break; }
        for (const id of DEFAULT_EXTRA_ORDER) { if (chosen.length >= wantCount) break; if (!seen.has(id)) { seen.add(id); chosen.push({ id }); } }
        // drop old extras
        for (const id of [...state.roster]) if (state.characters[id].role === 'extra') { delete state.characters[id]; delete state.agentSessions[id]; state.roster = state.roster.filter(x => x !== id); }
        for (const e of chosen) {
          const loc = normalizeLocation(e.location) || EXTRA_BY_ID[e.id].location;
          ensureExtra(state, e.id, { ...e, location: loc, name: e.name || EXTRA_BY_ID[e.id].name });
        }
        syncOffscreen(state);
        applied.push(tool);
      } else if (tool === 'SET_RELATION_MODIFIER') {
        const from = a.from, to = a.to;
        if (!state.characters[from] && from !== 'player') throw new Error('unknown from ' + from);
        if (!state.characters[to] && to !== 'player') throw new Error('unknown to ' + to);
        if (state.startMeta.relationModifiers >= 6) throw new Error('too many relation modifiers (max 6)');
        const rel = baseRelation(state, from, to);
        const deltas = a.deltas && typeof a.deltas === 'object' ? a.deltas : {};
        for (const k of ['trust', 'fear', 'loyalty']) if (deltas[k] !== undefined) rel[k] = clamp(Number(deltas[k]) || 0, k === 'trust' ? -1 : 0, 1);
        for (const tag of Array.isArray(a.tags) ? a.tags : []) if (ALLOWED_REL_TAGS.includes(tag) && !rel.tags.includes(tag)) rel.tags.push(tag);
        state.startMeta.relationModifiers++;
        applied.push(tool);
      } else if (tool === 'SET_OPENING') {
        if (a.text) state.opening = str(a.text, 600);
        applied.push(tool);
      } else if (tool === 'SET_START_ATMOSPHERE') {
        patchVisual(state, a); applied.push(tool);
      } else if (tool === 'SET_WEATHER' || tool === 'SET_ATMOSPHERE' || tool === 'SET_LIGHT' || tool === 'SPAWN_SMOKE' || tool === 'DROP_PROP' || tool === 'SET_START_HOOKS') {
        // optional convenience for start agent; not required
        if (tool === 'SET_WEATHER') patchVisual(state, { weather: a });
        else if (tool === 'SET_ATMOSPHERE') patchVisual(state, { atmosphere: a });
        else if (tool === 'SET_LIGHT') patchVisual(state, { lighting: a });
        else if (tool === 'SPAWN_SMOKE') patchVisual(state, { atmosphere: { smoke: clamp(Number(a.density) || 0, 0, 1) } });
        else if (tool === 'DROP_PROP') setProp(state, a.prop || 'lamp', a.mode || 'drop');
        applied.push(tool);
      } else {
        rejected.push({ tool, reason: 'start agent cannot use tool ' + tool });
      }
    } catch (e) { rejected.push({ tool, reason: e.message }); }
  }
  if (!state.opening) {
    state.opening = `${state.truth.mask.alias} lies dead in the square, and every door in ${state.config.godEntity || 'the village'} seems to be listening. The Gilded Ram is warm with ale and cold with secrets.`;
  }
  ST.syncMysteryToStory(state);
  state.meta.turn = 0;
  return { applied, rejected };
}

// Backward compatibility for sessions saved before routines/goals/pending-retry existed.
function migrateState(state) {
  if (!state || !state.player) return state;
  if (!Array.isArray(state.player.goals)) {
    const p = state.progress || {};
    state.player.goals = [
      { id: 'murder', text: 'Solve the murder', done: !!p.murderSolved },
      { id: 'tavern', text: 'Take the Gilded Ram', done: (p.tavernStep || 0) >= 2 },
      { id: 'village', text: 'Take control of the village', done: (p.villageStep || 0) >= 2 }
    ];
  }
  if (!state.meta) state.meta = {};
  if (state.meta.pendingTurn === undefined) state.meta.pendingTurn = null;
  if (state.meta.lastTurnId === undefined) state.meta.lastTurnId = null;
  if (state.meta.lastTurnResponse === undefined) state.meta.lastTurnResponse = null;
  if (!state.startMeta) state.startMeta = { relationModifiers: 0 };
  if (!state.epics) state.epics = { active: [], completed: [], history: [] };
  if (!state.scene) state.scene = { venue: 'tavern', owner: null, activeScene: null, fire: null, checkpoint: null };
  if (!state.scene.venue) state.scene.venue = 'tavern';
  if (!state.live) state.live = { liveLog: [], beats: {}, commitsThisTurn: 0, turn: state.meta.turn || 0, paused: false, lastSeq: 0 };
  if (!Array.isArray(state.live.liveLog)) state.live.liveLog = [];
  if (!state.live.beats) state.live.beats = {};
  if (state.meta.lastDirectorRumorTurn === undefined) state.meta.lastDirectorRumorTurn = null;
  if (state.meta.lastNpcRumorTurn === undefined) state.meta.lastNpcRumorTurn = null;
  if (state.meta.spouseQuarrelTurn === undefined) state.meta.spouseQuarrelTurn = null;
  if (state.meta.spouseQuarrelBy === undefined) state.meta.spouseQuarrelBy = null;
  if (!state.agentSessions) state.agentSessions = {};
  for (const id of state.roster || []) {
    const c = state.characters[id]; if (!c) continue;
    const base = CORE_BY_ID[id] || EXTRA_BY_ID[id] || { location: c.location };
    if (!c.personalGoal) {
      const oldGoal = c.identityDoc && c.identityDoc.goal ? str(c.identityDoc.goal, 160) : '';
      const generic = !oldGoal || /^advance my own standing/i.test(oldGoal);
      const goalText = CORE_BY_ID[id]
        ? (CORE_GOALS[id] || oldGoal || defaultGoalFor(id, base, true))
        : (generic ? defaultGoalFor(id, base, false) : oldGoal);
      c.personalGoal = { id: 'personal', text: goalText, profile: inferGoalProfile(goalText), progress: 0, achieved: false, achievedTurn: null, lastReason: '' };
      if (c.identityDoc) c.identityDoc.goal = goalText;
    }
    if (!c.routine) c.routine = defaultRoutineFor(id, base);
    if (!c.plan) {
      const profileType = (c.personalGoal && c.personalGoal.profile && c.personalGoal.profile.type) || inferGoalProfile((c.personalGoal && c.personalGoal.text) || '').type;
      c.plan = P.pickPlanFor(id, base, profileType, (state.meta && state.meta.seed) || 0);
      c.plan.source = 'migrated';
    }
    if (!Array.isArray(c.socialAvoid)) c.socialAvoid = [];
    if (c.currentActivity === undefined) c.currentActivity = (c.routine.morning && c.routine.morning.activity) || 'about their business';
    if (c.proud === undefined) c.proud = !!c.personalGoal.achieved;
    if (c.searchCooldownUntil === undefined) c.searchCooldownUntil = 0;
    if (!c.searchState) c.searchState = { lastKnownPlayer: null, searched: [], next: null };
    if (!state.agentSessions[id]) state.agentSessions[id] = { history: [] };
  }
  if (!state.story || !state.case) {
    const w = ST.buildWorldStory(state.meta.seed || 1, state.config || {});
    state.case = state.case || w.cs; state.story = state.story || w.run;
  }
  syncOffscreen(state);
  seedItems(state);
  return state;
}

function publicView(state) {
  const player = state.player;
  return {
    sessionId: state.meta.sessionId, schema: state.meta.schema, turn: state.meta.turn, phase: state.meta.phase, chapter: state.meta.chapter, maxTurns: state.meta.maxTurns,
    config: state.config, dm: { name: state.config.godEntity || 'The Whisper', tone: 'deterministic referee' },
    opening: state.opening || '',
    player: { identity: player.identity, location: player.location, skills: player.skills, hp: player.hp, maxHp: player.maxHp, suspicion: player.suspicion, heat: player.heat, publicity: player.publicity, inventory: player.inventory, hidden: player.hidden, wantedLevel: player.wantedLevel },
    progress: { ...state.progress }, flags: { ...state.flags }, tavernStep: state.progress.tavernStep, villageStep: state.progress.villageStep,
    playerGoals: (state.player.goals || []).map(g => ({ ...g })), pending: state.meta.pendingTurn ? { turn: state.meta.pendingTurn.turn, stage: state.meta.pendingTurn.stage, failedCharacters: Object.keys(state.meta.pendingTurn.failedCharacters || {}), error: state.meta.pendingTurn.error || null } : null,
    characters: state.roster.map(id => {
      const c = state.characters[id];
      // the killer's true goal is a hidden truth: show a guarded facade until the case breaks
      const killerHidden = !!(state.truth && state.truth.killer_id === c.id) && state.meta.phase === 'playing' && c.status === 'alive' && !(state.story && state.story.verdict === 'solved');
      const GOAL_FACADE = { lord_harmon: 'Keep the village under my thumb.', lady_harmon: 'Win a power of my own.', elyra: 'Be left in peace — or make them all pay for their suspicion.', igan: "Win Mira's hand and keep my stables out of my enemies' hands.", bram: 'Keep the Gilded Ram afloat.', mira: 'Buy my freedom from Elderglen and build a life of my own.' };
      // the killer's real goal is masked with their plausible public facade (never a unique "guarded" marker that would give them away)
      const goalText = killerHidden ? (GOAL_FACADE[c.id] || 'Mind my own business and keep my place in the village.') : c.personalGoal.text;
      return { id: c.id, name: c.name, role: c.role, archetype: c.archetype, station: c.station, level: c.level, faction: c.faction, portrait: c.portrait, location: c.location, status: c.status, mode: c.mode, strikes: c.strikes, affect: { ...c.affect }, hidden: c.hidden, inventory: c.inventory, orders: c.orders.duty === 'none' ? null : { ...c.orders }, searchState: { lastKnownPlayer: c.searchState.lastKnownPlayer, previousBelief: c.searchState.previousBelief || null, searched: c.searchState.searched, next: c.searchState.next }, beliefs: { playerLastKnown: c.beliefs.playerLastKnown, rumorsHeardCount: (c.beliefs.rumorsHeard || []).length, cluesKnown: c.beliefs.cluesKnown.slice(-4) }, personalGoal: { text: goalText, progress: killerHidden ? 0 : c.personalGoal.progress, achieved: killerHidden ? false : c.personalGoal.achieved }, plan: P.planSummary(c.plan), currentActivity: c.currentActivity || '', routine: c.routine, proud: !!c.proud };
    }),
    roster: state.roster.slice(),
    cluesFound: state.clues.filter(c => c.found).map(c => ({ id: c.id, fragment: c.fragment, detail: c.detail, location: c.location, holder: c.holder, space: c.space, placeLabel: c.placeLabel, state: c.state, verified: !!c.verified, raw: !!c.raw, lost: c.state === 'destroyed' || !!c.lost, falseLead: !!c.falseLead, planted: !!c.planted, plantedExposed: !!c.plantedExposed, epic: !!c.epic })),
    casework: (() => { const CP = require('./counterplay.js'), D = require('./deduction.js'), Social = require('./social.js'), LW = require('./lifeworld.js'); const dv = D.publicView(state); return Object.assign({}, CP.publicView(state), { notebook: dv.notes, insights: dv.insights, credibility: dv.credibility, wrong: dv.wrong, completeFor: dv.completeFor, world: LW.publicView(state), social: Social.publicView(state) }); })(),
    story: ST.publicStory(state),
    showrunner: (() => { try { return require('./showrunner.js').publicView(state); } catch { return null; } })(),
    blast: (() => { try { return require('./blast.js').publicView(state); } catch { return { active: false }; } })(),
    items: player.inventory.map(id => itemView(state, id)).filter(Boolean),
    hereItems: Object.values(state.items || {}).filter(it => it && it.location === player.location && !it.holder && !it.consumed).map(it => ({ id: it.id, name: it.name, category: it.category })),
    visual: state.visual,
    scene: { venue: (state.scene && state.scene.venue) || 'tavern', owner: (state.scene && state.scene.owner) || null, activeScene: state.scene && state.scene.activeScene ? { ...state.scene.activeScene } : null, fire: state.scene && state.scene.fire ? { ...state.scene.fire } : null },
    live: { commits: state.live && state.live.liveLog ? state.live.liveLog.length : 0, recent: state.live && state.live.liveLog ? state.live.liveLog.slice(-6).map(b => ({ beatId: b.beatId || null, actor: b.actorId || b.actor, tool: b.tool, text: b.text || b.summary || '', turn: b.turn })) : [] },
    scenes: state.scenes, clocks: state.clocks, threads: state.threads, journal: state.journal.slice(-12),
    offscreenCast: Object.values(state.offscreen || {}).map(c => ({ id: c.id, name: c.name, archetype: c.archetype, location: c.location, status: c.status })),
    epics: { active: (state.epics && state.epics.active || []).map(e => ({ id: e.id, title: e.title, stage: e.stage, stageId: e.stageId || null, stageTitle: e.stageTitle, stageText: e.stageText || '', location: e.location, visualCue: e.visualCue || null, boss: e.boss ? { name: e.boss.name, resolve: e.boss.resolve, maxResolve: e.boss.maxResolve, active: !!e.boss.active } : null })), completed: (state.epics && state.epics.completed || []).map(e => ({ id: e.id, title: e.title, completedTurn: e.completedTurn, outcome: e.outcome || null, outcomeText: e.outcomeText || '' })) },
    log: state.recent.slice(-10), chronicle: state.chronicle, ending: state.ending, endingReason: state.endingReason,
    warnings: state.bootWarnings || [], atmosphereText: visualText(state)
  };
}

function visualText(state) {
  const v = state.visual, w = v.weather || {}, a = v.atmosphere || {};
  const bits = [];
  if (v.timeOfDay) bits.push(v.timeOfDay);
  if (w.type && w.type !== 'clear') bits.push(`${w.type} ${Math.round((w.intensity || 0) * 100)}%`);
  if ((a.smoke || 0) > 0.2) bits.push(`smoke ${Math.round(a.smoke * 100)}%`);
  if ((a.fog || 0) > 0.2) bits.push(`fog ${Math.round(a.fog * 100)}%`);
  if (v.lighting && v.lighting.ambient < 0.6) bits.push(`dim light ${Math.round(v.lighting.ambient * 100)}%`);
  if (v.colorGrade && v.colorGrade !== 'neutral') bits.push(v.colorGrade);
  return bits.join(' · ');
}

module.exports = {
  CORE_IDS, CORE_BY_ID, EXTRA_BY_ID, LOCATION_IDS, routes, locAliases, SKILLS, DIFFS, MAX_STRIKES, ENRAGED_STRIKES, CLUE_MAX_PER_LOCATION, MAX_CHARS, TIME_SLOTS, isIncapacitated,
  clampConfig, normalizeLocation, defaultSkillsForPersona, cloneRel, createSkeleton, appendEvent, actorsAlive, actorsAll, getActor,
  presentAt, baseRelation, applyStartCommands, publicView, visualText, str, FALLBACK_CLUES, CLUE_CATS, applyRoutineToChar, inferGoalProfile, defaultRoutineFor, GOAL_PROFILES, migrateState, syncOffscreen, seedItems, itemView
};
