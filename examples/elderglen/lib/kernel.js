// Deterministic Elderglen kernel: owns all numbers, dice, validation and state transitions.
// The LLMs (Dungeon Master + character agents) only propose; this file decides what is true.
'use strict';
const DATA = require('./data.js');
const { LOCATION_IDS, LOCATIONS, CORE, CORE_IDS, CORE_BY_ID, EXTRA_BY_ID, EXTRAS, DEFAULT_EXTRA_ORDER, SKILLS, MODEL, MAX_STRIKES, ENRAGED_STRIKES, CLUE_MAX_PER_LOCATION, clueLayout } = DATA;

// ---------- small utils ----------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max = 400) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const round = (v, p = 2) => Math.round(v * 10 ** p) / 10 ** p;
const arr = v => (Array.isArray(v) ? v : []);

function hash32(...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= 0xff; h = Math.imul(h, 16777619);
  }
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
const rng = (...parts) => mulberry(hash32(...parts));
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

function normalizeLocation(value) {
  if (typeof value !== 'string') return null;
  const s = value.toLowerCase().trim();
  if (!s) return null;
  if (LOCATION_IDS.includes(s)) return s;
  let best = null, bestLen = 0;
  for (const loc of LOCATIONS) for (const a of loc.aliases.concat(loc.name.toLowerCase())) {
    if (s === a) return loc.id;
    if (s.includes(a) && a.length > bestLen) { best = loc.id; bestLen = a.length; }
  }
  return best;
}

// ---------- config & state ----------
function clampConfig(raw = {}) {
  const cfg = isObj(raw) ? raw : {};
  const maxChars = clamp(Math.round(num(cfg.maxChars, 12)), DATA.MIN_CHARS, DATA.MAX_CHARS);
  return {
    maxChars,
    castMode: cfg.castMode === 'lean' ? 'lean' : 'full',
    difficulty: ['forgiving', 'standard', 'hardboiled'].includes(cfg.difficulty) ? cfg.difficulty : 'standard',
    budgetUSD: clamp(num(cfg.budgetUSD, 2), 0.05, 100),
    godEntity: str(cfg.godEntity, 60),
    persona: str(cfg.persona, 160),
    language: str(cfg.language, 40) || 'English',
    bloodsport: !!cfg.bloodsport,
    seed: Number.isFinite(cfg.seed) ? Math.floor(cfg.seed) >>> 0 : null
  };
}

const DEFAULT_EXTRAS_WITH_DM = [
  // fallback boot extras: id + short agenda/secret overrides
];

function extraTemplate(id, i) {
  const t = EXTRA_BY_ID[id];
  return { id: t.id, name: t.name, location: t.location, agenda: t.agenda, secret: t.secret, disposition: i % 3 === 0 ? 'hostile' : i % 3 === 1 ? 'neutral' : 'friendly', faction: t.faction };
}

function defaultExtras(count) {
  const ids = [...DEFAULT_EXTRA_ORDER];
  for (const e of EXTRAS) if (!ids.includes(e.id)) ids.push(e.id);
  return ids.slice(0, clamp(count, 0, 9)).map(extraTemplate);
}

function createState({ sessionId, config }) {
  const cfg = clampConfig(config);
  const seed = cfg.seed !== null ? cfg.seed : (hash32(sessionId, Date.now()) % 2147483647);
  return {
    format: 'elderglen-ink-studio/v1', sessionId, createdAt: new Date().toISOString(),
    seed, config: { ...cfg, seed }, phase: 'playing', booted: false,
    turn: 0, chapter: 1, maxTurns: DATA.MAX_TURNS, turnsPerChapter: DATA.TURNS_PER_CHAPTER,
    dm: { name: '', curse: '', tone: '', whisperedDoom: '' },
    player: { identity: 'a stranger', language: cfg.language, skills: { observation: 0, charm: 0, stealth: 0, combat: 0 }, xp: { observation: 0, charm: 0, stealth: 0, combat: 0 }, location: 'tavern', suspicion: 0.1, heat: 0, publicity: 0, hp: 100, maxHp: 100 },
    items: [], deathmatch: null, nextItem: 1,
    truth: null, clues: [], cluesFound: [], characters: {}, roster: [],
    tavernStep: 0, villageStep: 0, flags: { murderSolved: false, truthTold: false, villageUnlocked: false },
    tavernWhispers: [], challenges: { tavernEasy: '', tavernHard: '', village: '', hardHint: '' }, quests: { main: null, side: [] },
    opening: '', journal: [], privateNotes: [], log: [], recent: [], threads: [], suggestions: [],
    chronicle: { storySoFar: '', chapters: [] }, ending: null, ledgerEntries: [], turnCosts: []
  };
}

// ---------- progress helpers ----------
const murderStatus = s => (s.flags.murderSolved ? 'solved' : s.cluesFound.length >= 2 ? 'partial' : 'incomplete');
const tavernStatus = s => ['not_owned', 'partial', 'owned'][clamp(s.tavernStep, 0, 2)];
const villageStatus = s => ['unstable', 'contested', 'controlled'][clamp(s.villageStep, 0, 2)];
const progress = s => ({ murder: murderStatus(s), tavern: tavernStatus(s), village: villageStatus(s) });
// The murder is solved only when the true killer has actually paid for it: arrested, dead, or exiled.
// Finding clues or merely accusing the killer is not enough.
const JUSTICE_STATUSES = ['dead', 'arrested', 'exiled'];
const killerPunished = s => !!(s.truth && s.characters && s.characters[s.truth.killer_id] && JUSTICE_STATUSES.includes(s.characters[s.truth.killer_id].status));

function activeCharacters(state) {
  return state.roster.map(id => state.characters[id]).filter(c => c && c.status === 'alive');
}
const isPresent = (c, state) => c && c.status === 'alive' && c.location === state.player.location;

function skillChance(state, skill, difficulty) {
  const base = DATA.DIFFICULTY_BASE[difficulty] ?? DATA.DIFFICULTY_BASE.standard;
  const lvl = state.player.skills[skill] || 0;
  const diffMod = state.config.difficulty === 'forgiving' ? 0.08 : state.config.difficulty === 'hardboiled' ? -0.07 : 0;
  return clamp(base + lvl * 0.07 + diffMod - state.player.suspicion * 0.2, 0.05, 0.97);
}

function turnRolls(state, turn, n = 4) {
  const r = rng(state.seed, 'rolls', turn);
  return Array.from({ length: n }, () => 1 + Math.floor(r() * 100));
}

function addXp(state, skill, amount = 1) {
  if (!SKILLS.includes(skill)) return null;
  const cur = state.player.skills[skill] || 0;
  if (cur >= 5) return { skill, leveled: false, value: cur };
  state.player.xp[skill] = (state.player.xp[skill] || 0) + amount;
  let leveled = false;
  while (state.player.xp[skill] >= 3 && state.player.skills[skill] < 5) {
    state.player.xp[skill] -= 3; state.player.skills[skill]++; leveled = true;
  }
  return { skill, leveled, value: state.player.skills[skill] };
}

// ---------- boot validation ----------
function repairSkills(raw) {
  const out = { observation: 0, charm: 0, stealth: 0, combat: 0 };
  let total = 0;
  for (const k of SKILLS) { out[k] = clamp(Math.round(num(raw && raw[k], 0)), 0, 5); total += out[k]; }
  const r = mulberry(hash32('skills', JSON.stringify(raw)));
  let guard = 0;
  while (total > 5 && guard++ < 100) { const k = pick(r, SKILLS.filter(s => out[s] > 0)); if (out[k] > 0) { out[k]--; total--; } }
  while (total < 5 && guard++ < 100) { const k = pick(r, SKILLS.filter(s => out[s] < 5)); out[k]++; total++; }
  return out;
}

function normalizeClue(raw, id, index) {
  const category = ['suspect', 'weapon', 'location', 'false', 'false', 'false', 'side', 'side', 'side'][index];
  const o = isObj(raw) ? raw : {};
  let location = normalizeLocation(o.location);
  const holder = CORE_IDS.includes(o.holder) || EXTRA_BY_ID[o.holder] ? o.holder : null;
  if (!location) location = holder ? (EXTRA_BY_ID[holder] ? EXTRA_BY_ID[holder].location : CORE_BY_ID[holder].location) : 'village_square';
  return {
    id, category, seal: id,
    fragment: str(o.fragment, 140), detail: str(o.detail, 260),
    implicates: arr(o.implicates).filter(x => CORE_IDS.includes(x) || EXTRA_BY_ID[x]).slice(0, 5),
    location, holder, definitive: !!o.definitive, found: false
  };
}

function validateBoot(raw, config) {
  const errors = [], warnings = [];
  const b = isObj(raw) ? raw : {};
  // --- dm
  const dmIn = isObj(b.dm) ? b.dm : {};
  const dm = { name: str(dmIn.name, 50) || config.godEntity || 'The Whisper', curse: str(dmIn.curse, 80) || 'paranoia', tone: str(dmIn.tone, 80) || 'dark and wry', whisperedDoom: str(dmIn.whispered_doom || dmIn.whisperedDoom, 420) };
  if (!dm.whisperedDoom) errors.push('dm.whispered_doom is required');
  // --- victim
  const mIn = isObj(b.mask) ? b.mask : (isObj(b.victim) ? b.victim : null);
  if (!mIn) errors.push('mask (the victim) is required');
  const mask = { alias: str(mIn && (mIn.alias || mIn.name), 60), occupation: str(mIn && mIn.occupation, 60), age: clamp(Math.round(num(mIn && mIn.age, 35)), 14, 90), race: str(mIn && mIn.race, 24) || 'Human', found_at: normalizeLocation(mIn && mIn.found_at) || 'village_square', visible_cause: str(mIn && (mIn.visible_cause || mIn.cause_of_death), 120), hidden_detail: str(mIn && (mIn.hidden_detail || (Array.isArray(mIn.hidden_details) && mIn.hidden_details[0])), 160) };
  if (!mask.alias) errors.push('mask.alias is required');
  if (!mask.visible_cause) errors.push('mask.visible_cause is required');
  const coreNames = CORE.map(c => c.name.toLowerCase());
  if (coreNames.some(n => mask.alias.toLowerCase().includes(n.split(' ').pop()) && n !== 'lord harmon' && n !== 'lady harmon')) errors.push('mask.alias must not be one of the six core characters');
  // --- crimson secret
  const cs = isObj(b.crimson_secret) ? b.crimson_secret : {};
  const killer = CORE_IDS.includes(cs.killer_id) ? cs.killer_id : null;
  if (!killer) errors.push('crimson_secret.killer_id must be one of: ' + CORE_IDS.join(', '));
  const frame = CORE_IDS.includes(cs.frame) && cs.frame !== killer ? cs.frame : (EXTRA_BY_ID[cs.frame] && cs.frame !== killer ? cs.frame : null);
  const secret = { killer_id: killer, motive: str(cs.motive, 160), method: str(cs.method, 160), frame, key_clues: arr(cs.key_clues).slice(0, 3) };
  if (!secret.motive) errors.push('crimson_secret.motive is required');
  if (!secret.method) errors.push('crimson_secret.method is required');
  // --- clues
  const cluesRaw = arr(b.clues);
  if (cluesRaw.length !== 9) errors.push('clues must list exactly 9 entries (c1..c9)');
  const clues = Array.from({ length: 9 }, (_, i) => normalizeClue(cluesRaw[i], 'c' + (i + 1), i));
  clues.forEach((c, i) => { if (!c.fragment) errors.push('clue ' + c.id + ' needs a fragment'); if (!c.detail) errors.push('clue ' + c.id + ' needs a detail'); });
  if (!clues.slice(0, 3).some(c => c.definitive)) clues[0].definitive = true;
  if (clues.slice(3, 6).every(c => c.definitive)) warnings.push('false leads should not be marked definitive');
  clues.forEach((c, i) => { if (i >= 3 && i < 6) c.definitive = false; });
  // Deterministic clue locations: the engine fixes the map from the seed and rejects any boot that moves a clue
  // or clusters more than CLUE_MAX_PER_LOCATION clues in one place.
  const layout = clueLayout(config.seed ?? 1);
  clues.forEach(c => {
    const expected = layout[c.id];
    if (c.location !== expected) errors.push('clue ' + c.id + ' must lie at ' + expected + ' (engine-fixed clue layout for this seed), not ' + c.location);
  });
  const locCounts = {};
  for (const c of clues) locCounts[c.location] = (locCounts[c.location] || 0) + 1;
  for (const [loc, n] of Object.entries(locCounts)) if (n > CLUE_MAX_PER_LOCATION) errors.push('location ' + loc + ' was given ' + n + ' clues; no location may hold more than ' + CLUE_MAX_PER_LOCATION + ' clues');
  // --- core npc secrets/agendas
  const npcRows = arr(b.npcs);
  const npcs = {};
  for (const id of CORE_IDS) {
    const row = npcRows.find(n => isObj(n) && (n.id === id || (typeof n.name === 'string' && n.name.toLowerCase() === CORE_BY_ID[id].name.toLowerCase()))) || {};
    npcs[id] = { secret: str(row.secret, 240), agenda: str(row.agenda, 200), true_personality: str(row.true_personality, 200), goal: str(row.goal, 140) };
    if (!npcs[id].secret) errors.push('npcs entry for ' + id + ' needs a secret');
    if (!npcs[id].agenda) errors.push('npcs entry for ' + id + ' needs an agenda');
  }
  if (killer && npcs[killer] && !/kill|murder|poison|stab|blow|blade|nightshade|drown|fire|strangl|snake|well|hammer|slay|slain|dead|death|уби|умертв|зарез|отрав|труп|кинжал|нож|смерт|утоп|повесил|заколол|расправ|яд|сразил|прикончил/i.test(npcs[killer].secret)) {
    // Deterministic repair: the killer's own secret must always describe the murder, whatever language the boot is in.
    const ru = /[а-яё]/i.test(npcs[killer].secret + ' ' + secret.motive + ' ' + secret.method);
    npcs[killer].secret = str((ru ? 'Убийца ' + mask.alias + ': ' : 'Killed ' + mask.alias + ': ') + secret.motive + ' ' + secret.method, 240);
    warnings.push('the killer\'s secret did not mention the murder — engine rewrote it from the true motive and method');
  }
  // --- extras
  const extraCount = config.maxChars - CORE_IDS.length;
  const extrasIn = arr(b.extras).filter(e => isObj(e) && EXTRA_BY_ID[e.id] && !CORE_IDS.includes(e.id));
  const seen = new Set(); const extras = [];
  for (const e of extrasIn) { if (seen.has(e.id) || extras.length >= extraCount) continue; seen.add(e.id); const t = EXTRA_BY_ID[e.id]; extras.push({ id: e.id, name: str(e.name, 40) || t.name, location: normalizeLocation(e.location) || t.location, agenda: str(e.agenda, 160) || t.agenda, secret: str(e.secret, 200) || t.secret, disposition: ['friendly', 'neutral', 'hostile'].includes(e.disposition) ? e.disposition : 'neutral', faction: str(e.faction, 24) || t.faction }); }
  if (extras.length < extraCount) {
    warnings.push('extras padded from the default pool (' + extras.length + '/' + extraCount + ' supplied)');
    for (const t of defaultExtras(9)) { if (extras.length >= extraCount) break; if (!seen.has(t.id)) { seen.add(t.id); extras.push(t); } }
  }
  // a clue holder must be someone who actually exists in this world
  const holders = new Set([...CORE_IDS, ...extras.map(e => e.id)]);
  for (const c of clues) if (c.holder && !holders.has(c.holder)) { warnings.push('clue ' + c.id + ' holder ' + c.holder + ' is not in the cast — holder cleared'); c.holder = null; }
  // --- player
  const pIn = isObj(b.player) ? b.player : {};
  const skills = repairSkills(pIn.skills);
  const whispers = arr(b.tavern_whispers).map(x => str(x, 140)).filter(Boolean).slice(0, 4);
  const tc = isObj(b.tavern_challenge) ? b.tavern_challenge : {};
  const vc = isObj(b.village_challenge) ? b.village_challenge : { challenge: str(b.village_challenge, 300) };
  const qIn = isObj(b.quests) ? b.quests : {};
  const normQuest = (q, i) => ({ id: str(q && q.id, 40) || 'q' + i, description: str(q && q.description, 240), type: str(q && q.type, 24) || 'emotional', impact: str(q && q.impact, 160) });
  const quests = { main: normQuest(qIn.main, 0), side: arr(qIn.side).slice(0, 2).map((q, i) => normQuest(q, i + 1)) };
  if (!str(qIn.main && qIn.main.description, 20)) errors.push('quests.main.description is required');
  const out = {
    dm, mask, crimson_secret: secret, clues, npcs, extras,
    player: { identity: str(pIn.identity, 120) || config.persona || 'a stranger', skills },
    tavern_whispers: whispers.length ? whispers : ['They say the Lord has not slept since the body was found.', 'Elyra was seen in the square at an odd hour.'],
    tavern_challenge: { easy: str(tc.easy, 300) || 'Prove you can bring more custom to the tavern than the Lord\'s new tax takes away.', hard: str(tc.hard, 300) || 'Win Lord Harmon\'s favour and let him name you tavern-keeper.' },
    village_challenge: str(vc.challenge, 300) || str(b.village_challenge, 300) || 'The village must choose how it will be governed before the Lord\'s soldiers return.',
    quests,
    opening: str(b.opening, 600) || dm.whisperedDoom || 'Rain on the roof of the Gilded Ram. Somewhere in Elderglen, a body has been found.'
  };
  return { ok: errors.length === 0, errors, warnings, boot: out };
}

// Deterministic safety-net world used only if the DM fails to produce a valid boot.
function fallbackBoot(config) {
  const r = rng('fallback', config.seed ?? 1);
  const killer = pick(r, CORE_IDS.slice(1)); // prefer not the Lord by default
  const frames = CORE_IDS.filter(id => id !== killer);
  const frame = pick(r, frames);
  const victims = [
    { alias: 'Tobias Wren', occupation: 'tax collector', age: 44, race: 'Human', visible_cause: 'a thin cut beneath the ribs and no blood on the ground' },
    { alias: 'Sister Maude', occupation: 'wandering midwife', age: 39, race: 'Human', visible_cause: 'lips stained blue and eyes wide open' },
    { alias: 'Corin Vale', occupation: 'pedlar', age: 52, race: 'Dwarf', visible_cause: 'a crushed temple and a broken cart wheel' },
    { alias: 'Willa Ash', occupation: 'scribe', age: 27, race: 'Human', visible_cause: 'a swallowed tongue and a spilled ink pot' }
  ];
  const v = victims[Math.floor(r() * victims.length)];
  const motives = { lord_harmon: 'The dead knew what he did to the old village charter.', lady_harmon: 'The dead was carrying her letters to the Lord.', elyra: 'The dead was buying her remedies to poison someone she loved.', igan: 'The dead held his debt ledger and laughed.', bram: 'The dead was going to take the tavern for the Lord.', mira: 'The dead was going to take her out of Elderglen — or take everything from her father.' };
  const methods = { lord_harmon: 'A quiet blade in the dark, done with a soldier\'s economy.', lady_harmon: 'A sweet cordial laced with tincture of foxglove.', elyra: 'A tincture that stops the heart and leaves no trace.', igan: 'A ledger-weight blow to the temple by the stable wall.', bram: 'A cellar fall made to look like an accident.', mira: 'A bottle of the Gilded Ram\'s best, spiked with nightshade.' };
  const clues = [
    { id: 'c1', category: 'suspect', fragment: 'Silk thread snagged on a splinter, too fine for a commoner.', detail: 'Expensive silk from a castle wardrobe — someone who wears noble cloth was there.', implicates: ['lady_harmon', 'lord_harmon'], holder: null, definitive: false },
    { id: 'c2', category: 'weapon', fragment: 'A kitchen knife wiped but not clean, stamped with the Ram\'s mark.', detail: 'The blade smells of elderflower and lamp oil; it belongs to the Gilded Ram.', implicates: ['mira', 'bram'], holder: null, definitive: false },
    { id: 'c3', category: 'location', fragment: 'Scuffed boot prints, pacing back and forth, too small for a guard.', detail: 'The prints are small and elegant, made by someone who hesitated before striking.', implicates: ['lady_harmon', 'mira'], holder: null, definitive: false },
    { id: 'c4', category: 'false', fragment: 'A crumpled love poem signed with an I.', detail: 'Igan\'s clumsy verse for Mira — embarrassing, but it proves nothing.', implicates: ['igan'], holder: null, definitive: false },
    { id: 'c5', category: 'false', fragment: 'A dried bundle of herbs tied with red thread.', detail: 'A common remedy for coughs, sold openly by Elyra.', implicates: ['elyra'], holder: null, definitive: false },
    { id: 'c6', category: 'false', fragment: 'A tavern chit for three ales, unpaid.', detail: 'Somebody was drinking at the Gilded Ram the night of the murder. Half the village was.', implicates: ['bram', 'mira'], holder: null, definitive: false },
    { id: 'c7', category: 'side', fragment: 'A page torn from Bram\'s account book, right where the debt is largest.', detail: 'Bram owes someone a sum he cannot pay — and the creditor has been asking.', implicates: ['bram'], holder: null, definitive: false },
    { id: 'c8', category: 'side', fragment: 'A writ from the castle naming the tavern as forfeit on default.', detail: 'The Lord means to take the Gilded Ram if the debt goes unpaid.', implicates: ['lord_harmon', 'bram'], holder: null, definitive: false },
    { id: 'c9', category: 'side', fragment: 'A signed pledge from the rebel Boss to the village\'s poor.', detail: 'If the tavern falls, the rebels have promised the village a new deal.', implicates: [], holder: null, definitive: false }
  ];
  clues[0].definitive = true; clues[1].definitive = true; clues[2].definitive = true;
  const layout = clueLayout(config.seed ?? 1);
  for (const c of clues) c.location = layout[c.id];
  return {
    dm: { name: config.godEntity || 'The Whisper', curse: 'paranoia', tone: 'dark and wry', whispered_doom: 'Rain drums on the roof of the Gilded Ram, and the village of Elderglen is already lying to you. A body was found this morning, and every smile in the room knows something it will not say. Start at the tavern; the ale is cheap and the tongues are loose.' },
    mask: { ...v, found_at: 'village_square', hidden_detail: 'There is a second, older wound that did not kill them — a warning they did not heed.' },
    crimson_secret: { killer_id: killer, motive: motives[killer], method: methods[killer], frame, key_clues: ['c1', 'c2'] },
    clues,
    npcs: Object.entries({
      lord_harmon: { secret: 'He knows the tax collector was skimming and did nothing, because the skim paid for his guards. He suspects Igan and wants a quiet culprit.', agenda: 'Find a culprit quickly and make an example of them.', true_personality: 'cold, rational, authoritarian; fears losing grip more than death', goal: 'Keep the village under his thumb.' },
      lady_harmon: { secret: 'She has been copying her husband\'s letters for a rival house and fears the victim was carrying one.', agenda: 'Recover any letters that might expose her.', true_personality: 'enigmatic, elegant, observant; patient and hungry', goal: 'Outmanoeuvre her husband.' },
      elyra: { secret: 'She sold a tincture to the dead without asking what it was for, and now fears it was used in the murder.', agenda: 'Find out who has been buying her poisons.', true_personality: 'stoic, wise, disdainful; less cold than she pretends', goal: 'Be left in peace.' },
      igan: { secret: 'He was in the square after midnight, following Mira, and saw more than he admits.', agenda: 'Keep his ledgers out of the wrong hands.', true_personality: 'awkward, jealous, emotional; sharper with numbers than people', goal: 'Make Mira his.' },
      bram: { secret: 'He owes Igan a debt he cannot pay and was seen arguing with the dead about it.', agenda: 'Stop Igan from calling in the debt.', true_personality: 'worried, cynical, loyal; hiding an old shame', goal: 'Keep the tavern and Mira safe.' },
      mira: { secret: 'She knows who the dead really was and what they took from her mother.', agenda: 'Turn the murder into leverage to leave Elderglen.', true_personality: 'clever, charming, calculating; kinder than her plans', goal: 'Buy her freedom.' }
    }).map(([id, v]) => ({ id, ...v })),
    extras: defaultExtras(config.maxChars - CORE_IDS.length),
    player: { identity: config.persona || 'a stranger with sharp eyes', skills: (() => { const s = { observation: 1, charm: 1, stealth: 1, combat: 0 }; const extra = ['observation', 'charm', 'stealth', 'combat'][Math.floor(r() * 4)]; s[extra] += 2; return s; })() },
    tavern_whispers: ['They say the dead was not from Elderglen, and nobody will name them.', 'The Lord\'s guards have been asking who was in the square last night.', 'Bram has not slept; the tavern\'s debts are due again.'],
    tavern_challenge: { easy: 'Bring more custom through the Gilded Ram\'s doors than the Lord\'s new tax takes out of them — without breaking character.', hard: 'Win Lord Harmon\'s ear and let him name you keeper of the Gilded Ram.' },
    village_challenge: 'The old charter has lapsed. The village must decide whether to renew the Lord\'s mandate, demand a council of freeholders, or choose another course — with real arguments.', 
    quests: { main: { id: 'main', description: 'Uncover who killed the stranger in the square and bring them to account.', type: 'emotional', impact: 'Justice — or a scapegoat.' }, side: [{ id: 'q1', description: 'Bram needs his debt to Igan cleared before the tavern is forfeit.', type: 'resource', impact: 'Ownership of the Gilded Ram.' }, { id: 'q2', description: 'The rebels in the forest are waiting to see who the village listens to.', type: 'political', impact: 'The future of Elderglen.' }] },
    opening: 'Rain drums on the roof of the Gilded Ram, and the village of Elderglen is already lying to you. A body was found this morning, and every smile in the room knows something it will not say. Ask Bram for the news — his ale is cheap and his tongue is loose.'
  };
}

// Build authoritative state from a validated boot.
function applyBoot(state, boot) {
  const seed = state.seed;
  state.dm = { ...boot.dm };
  state.truth = {
    mask: boot.mask, killer_id: boot.crimson_secret.killer_id, motive: boot.crimson_secret.motive, method: boot.crimson_secret.method,
    frame: boot.crimson_secret.frame, key_clues: boot.crimson_secret.key_clues
  };
  state.clues = boot.clues.map(c => ({ ...c }));
  state.cluesFound = [];
  state.player.identity = boot.player.identity || state.config.persona || 'a stranger';
  state.player.skills = { ...boot.player.skills };
  state.player.location = 'tavern';
  state.tavernWhispers = [...boot.tavern_whispers];
  state.challenges = { tavernEasy: boot.tavern_challenge.easy, tavernHard: boot.tavern_challenge.hard, village: boot.village_challenge, hardHint: 'The hard path is the Lord\'s favour: Lord Harmon can name a keeper of the Gilded Ram next to no one.' };
  state.quests = boot.quests;
  state.opening = boot.opening;
  state.player.hp = 100; state.player.maxHp = 100; state.deathmatch = null; state.nextItem = 1;
  state.items = [{ id: 'it0', name: 'Weathered notebook', desc: 'A detective\'s habit: everything gets written down.', turn: 0 }];
  state.characters = {}; state.roster = [];
  const r = rng(seed, 'init');
  const addChar = (base, extra) => {
    const id = base.id;
    const ch = {
      id, name: extra.name || base.name, role: base.role, archetype: base.archetype || base.station, level: base.level || 1,
      faction: base.faction || 'neutral', portrait: base.portrait, station: base.station || base.archetype, age: base.age || null, race: base.race || null,
      location: normalizeLocation(extra.location) || base.location, status: 'alive',
      front: base.front || base.desc, shadow: base.shadow || '', hunger: base.hunger || '', true_personality: extra.true_personality || base.true_personality,
      voice: base.voice || '', relations: base.relations || {},
      secret: extra.secret || base.secret, agenda: extra.agenda || base.agenda, goal: extra.goal || '',
      trust: 0, suspicion: extra.disposition === 'hostile' ? 0.45 : extra.disposition === 'friendly' ? 0.05 : 0.2,
      rage: state.config.bloodsport ? 0.18 : 0, strikes: 0, mode: 'calm', hp: 100,
      tier: 1, heldClues: boot.clues.filter(c => c.holder === id).map(c => c.id), memory: [], notes: [], revealed: []
    };
    state.characters[id] = ch; state.roster.push(id);
  };
  for (const base of CORE) addChar(base, boot.npcs[base.id] || {});
  for (const e of boot.extras) { const base = EXTRA_BY_ID[e.id]; if (base) addChar(base, e); }
  // opening journal entry + log
  const firstJournal = boot.dm.whisperedDoom.slice(0, 160);
  state.journal = [firstJournal];
  state.log = [{ turn: 0, action: '', location: 'tavern', narration: boot.opening, npcResponses: [], journal: [firstJournal], visible: presentIds(state), events: [{ kind: 'boot', text: 'A murder in Elderglen.' }], debug: ['World booted. Killer: ' + state.truth.killer_id + '.'] }];
  state.recent = [{ turn: 0, loc: 'tavern', action: '(arrival)', narration: boot.opening.slice(0, 260) }];
  state.suggestions = ['Ask Bram what happened in the square', 'Look around the tavern', 'Go to the village square and see where the body was found'];
  state.threads = ['A stranger lies dead; the village is lying.'];
  state.booted = true;
  return state;
}

function presentIds(state) {
  return activeCharacters(state).filter(c => isPresent(c, state)).map(c => c.id);
}

// ---------- per-turn application ----------
function applyTurn(state, { action, dm, cast, rolls }) {
  const notes = [], rejected = [];
  if (state.phase !== 'playing') return { ok: false, error: 'The story is over. Start a new game.' };
  const out = isObj(dm) ? dm : {};
  const turn = ++state.turn;
  const oldLocation = state.player.location;
  let endingNow = null;

  // 1) character proposals first (validated, bounded): trust, location, memory
  const castById = Object.fromEntries(arr(cast).filter(c => isObj(c) && state.characters[c.id]).map(c => [c.id, c]));
  for (const id of state.roster) {
    const ch = state.characters[id];
    if (ch.status !== 'alive') continue;
    const p = castById[id];
    if (!p) continue;
    const dt = clamp(num(p.toward_player && p.toward_player.trust, 0), -0.3, 0.3);
    const ds = clamp(num(p.toward_player && p.toward_player.suspicion, 0), -0.3, 0.3);
    ch.trust = round(clamp(ch.trust + dt, -1, 1), 2);
    ch.suspicion = round(clamp(ch.suspicion + ds, 0, 1), 2);
    const dr = clamp(num(p.toward_player && p.toward_player.rage, 0), 0, 0.4);
    if (dr) ch.rage = round(clamp(ch.rage + dr, 0, 1), 2);
    const loc = normalizeLocation(p.location);
    if (loc && loc !== ch.location) ch.location = loc;
    const act = str(p.action, 150);
    if (act) { ch.memory.push('T' + turn + ': ' + act); if (ch.memory.length > 6) ch.memory.shift(); }
  }

  // 2) skill check (engine computes success from its own dice packet)
  let skillCheck = null;
  const sc = isObj(out.skill_check) ? out.skill_check : null;
  if (sc) {
    const skill = SKILLS.includes(sc.skill) ? sc.skill : null;
    const difficulty = Object.prototype.hasOwnProperty.call(DATA.DIFFICULTY_BASE, sc.difficulty) ? sc.difficulty : 'standard';
    const idx = clamp(Math.round(num(sc.roll_index, 0)), 0, rolls.length - 1);
    if (skill) {
      const chance = skillChance(state, skill, difficulty);
      const roll = rolls[idx];
      const success = roll <= Math.round(chance * 100);
      skillCheck = { skill, difficulty, rollIndex: idx, roll, chance: round(chance, 3), success };
      if (typeof sc.success === 'boolean' && sc.success !== success)
        notes.push('DM expected ' + (sc.success ? 'success' : 'failure') + ' but the engine rolled ' + roll + ' vs ' + Math.round(chance * 100) + '% → ' + (success ? 'success' : 'failure') + '.');
      if (!success) state.player.suspicion = round(clamp(state.player.suspicion + 0.02, 0, 1), 2);
      if (success) skillCheck.xp = addXp(state, skill, 1);
    }
  }
  if (!skillCheck && SKILLS.includes(out.skill_award) && out.skill_award) {
    skillCheck = { skill: out.skill_award, difficulty: null, award: true, success: true, xp: addXp(state, out.skill_award, 1) };
  }

  // 3) movement
  const loc = normalizeLocation(out.location);
  if (loc && loc !== state.player.location) {
    if (state.deathmatch && state.deathmatch.active) rejected.push({ kind: 'move', reason: 'you cannot walk away from a deathmatch' });
    else state.player.location = loc;
  }

  // 4) status changes (death, arrest, flight)
  const deltas = isObj(out.deltas) ? out.deltas : {};
  const events = arr(out.events).filter(isObj).map(e => ({ kind: str(e.kind, 30) || 'other', text: str(e.text, 160) })).slice(0, 6);
  if (isObj(deltas.status)) {
    for (const [id, st] of Object.entries(deltas.status)) {
      const ch = state.characters[id];
      const status = ['alive', 'dead', 'arrested', 'fled', 'exiled'].includes(st) ? st : null;
      if (!ch || !status || status === ch.status) continue;
      ch.status = status;
      if (!events.some(e => e.text.toLowerCase().includes(ch.name.toLowerCase().split(' ')[0]))) events.push({ kind: 'status', text: ch.name + ' is ' + status + '.' });
    }
  }
  // 5) trust/suspicion/village-wide meters (bounded)
  if (isObj(deltas.trust)) for (const [id, v] of Object.entries(deltas.trust)) { const ch = state.characters[id]; if (ch && ch.status === 'alive') ch.trust = round(clamp(ch.trust + clamp(num(v, 0), -0.3, 0.3), -1, 1), 2); }
  state.player.suspicion = round(clamp(state.player.suspicion + clamp(num(deltas.suspicion, 0), -0.2, 0.25), 0, 1), 2);
  state.player.heat = round(clamp(state.player.heat + clamp(num(deltas.heat, 0), 0, 2), 0, 5), 1);
  state.player.publicity = round(clamp(state.player.publicity + clamp(num(deltas.publicity, 0), -1, 1), 0, 5), 1);

  // 6) visible characters at the player's new location
  const present = activeCharacters(state).filter(c => c.location === state.player.location).map(c => c.id);
  let visible = arr(out.visible).filter(id => state.characters[id] && state.characters[id].status === 'alive');
  visible = visible.filter(id => present.includes(id));
  if (!visible.length) visible = present.slice();
  const npcResponses = arr(out.npc_responses).filter(isObj).map(r => ({ id: state.characters[r.id] ? r.id : null, line: str(r.line, 260) })).filter(r => r.id && r.line && visible.includes(r.id)).slice(0, 6);

  // 6b) anger, ragebait, strikes, hunting, items, retaliation
  const THREAT_KINDS = ['insult', 'taunt', 'threat', 'humiliation', 'meta', 'non_rp', 'accusation', 'other'];
  const provocations = [], threats = [], retaliationKills = [], itemsGained = [], itemsUsed = [];
  // natural cooling: everyone alive who is not hunting or mid-duel lets their anger ebb a little each turn
  // (enraged characters cool slower; strikes are never forgotten — only rage eases)
  for (const id of state.roster) {
    const ch = state.characters[id];
    if (ch.status !== 'alive' || ch.mode === 'hunting' || ch.mode === 'fighting') continue;
    const cool = ch.mode === 'enraged' ? 0.025 : 0.04;
    if (ch.rage > 0) ch.rage = round(Math.max(0, ch.rage - cool), 2);
  }
  if (isObj(deltas.rage)) for (const [id, v] of Object.entries(deltas.rage)) { const ch = state.characters[id]; if (ch && ch.status === 'alive') ch.rage = round(clamp(ch.rage + clamp(num(v, 0), -0.4, 0.4), 0, 1), 2); }
  if (isObj(deltas.mode)) for (const [id, m] of Object.entries(deltas.mode)) {
    const ch = state.characters[id]; if (!ch || ch.status !== 'alive' || !['calm', 'provoked', 'enraged', 'hunting'].includes(m)) continue;
    if (m === 'hunting' && ch.rage < 0.7 && ch.strikes < ENRAGED_STRIKES) { rejected.push({ kind: 'mode', reason: id + ' cannot hunt yet (rage ' + ch.rage + ', strikes ' + ch.strikes + '/' + MAX_STRIKES + ')' }); continue; }
    ch.mode = m;
  }
  // provocations: one strike per NPC per turn; the engine owns the escalation math.
  // The DM must quote the player's own words as evidence — a provocation whose quote is not in the action is ignored.
  // Unicode-aware so verbatim quotes work in Russian and other non-Latin languages, not only ASCII.
  const norm = t => ' ' + String(t || '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ').trim() + ' ';
  const actionNorm = norm(action);
  const quoteInAction = q => { const nq = norm(q).trim(); return nq.length >= 3 && actionNorm.includes(' ' + nq + ' '); };
  const provokedNow = new Set();
  for (const p of arr(out.provocations).filter(isObj).slice(0, 4)) {
    const ch = state.characters[p.npc]; if (!ch || ch.status !== 'alive' || provokedNow.has(ch.id)) continue;
    const quote = str(p.quote, 140);
    if (!quoteInAction(quote)) { rejected.push({ kind: 'provocation', reason: 'ignored ' + ch.id + ' ' + (p.kind || 'provocation') + ': quote is not verbatim from the player\'s action (the DM claimed "' + (quote || 'nothing') + '")' }); continue; }
    const sev = clamp(Math.round(num(p.severity, 1)), 1, 3);
    const kind = THREAT_KINDS.includes(p.kind) ? p.kind : 'other';
    const doubled = state.player.suspicion >= 0.85 && sev >= 2;
    ch.rage = round(clamp(ch.rage + sev * 0.2 * (doubled ? 2 : 1), 0, 1), 2);
    ch.strikes = clamp(ch.strikes + (doubled ? 2 : 1), 0, MAX_STRIKES);
    provokedNow.add(ch.id);
    provocations.push({ npc: ch.id, kind, severity: sev, doubled, strikes: ch.strikes, rage: ch.rage, quote });
    const line = str(p.threat, 180);
    if (line) threats.push({ npc: ch.id, line });
  }
  // explicit retaliation request from the DM (checked after provocations so the same turn counts)
  let retaliate = null;
  if (isObj(out.retaliate) && state.characters[out.retaliate.npc] && state.characters[out.retaliate.npc].status === 'alive') {
    const ch = state.characters[out.retaliate.npc];
    if (!provokedNow.has(ch.id)) {
      const sev = 2;
      ch.rage = round(clamp(ch.rage + (state.player.suspicion >= 0.85 ? 0.5 : 0.25), 0, 1), 2);
      ch.strikes = clamp(ch.strikes + (state.player.suspicion >= 0.85 ? 2 : 1), 0, MAX_STRIKES);
      provokedNow.add(ch.id);
      provocations.push({ npc: ch.id, kind: 'retaliate', severity: sev, strikes: ch.strikes, rage: ch.rage });
    }
    const lethal = ch.strikes >= ENRAGED_STRIKES || ch.rage >= 0.8 || state.player.suspicion >= 0.85 || out.retaliate.lethal === true;
    retaliate = { npc: ch.id, reason: str(out.retaliate.reason, 160), lethal };
  }
  // settle modes from rage (hunting is never downgraded silently)
  for (const id of state.roster) {
    const ch = state.characters[id]; if (ch.status !== 'alive' || ch.mode === 'hunting') continue;
    if (ch.rage >= 0.8 || ch.strikes >= ENRAGED_STRIKES) ch.mode = 'enraged';
    else if (ch.rage >= 0.5 || ch.strikes >= 1) ch.mode = 'provoked';
    else ch.mode = 'calm';
  }
  // lethal retaliation: the MAX_STRIKES-th strike, or an earned request against an enraged/hated target, is an instant kill - no roll
  for (const id of state.roster) {
    const ch = state.characters[id]; if (ch.status !== 'alive') continue;
    const lethalStrike = ch.strikes >= MAX_STRIKES && provokedNow.has(id);
    const lethalRequest = retaliate && retaliate.npc === id && retaliate.lethal;
    if (lethalStrike || lethalRequest) {
      const reason = lethalStrike ? 'strike ' + MAX_STRIKES + ' of ' + MAX_STRIKES + ' — lethal retaliation' : 'lethal retaliation: ' + (retaliate.reason || 'the NPC has had enough');
      retaliationKills.push({ npc: id, name: ch.name, reason, strikes: ch.strikes, rage: ch.rage });
      ch.mode = 'retaliator';
    }
  }
  // hunters shadow the player to wherever they ended the turn
  for (const id of state.roster) {
    const ch = state.characters[id]; if (ch.status !== 'alive' || ch.mode !== 'hunting') continue;
    if (ch.location !== state.player.location) { ch.location = state.player.location; events.push({ kind: 'chase', text: ch.name + ' has tracked you down.' }); }
    else if (!events.some(e => /hunt|chase|found you/i.test(e.text))) events.push({ kind: 'chase', text: ch.name + ' is hunting you.' });
  }
  // warnings become events so they are always visible
  for (const pr of provocations) {
    const ch = state.characters[pr.npc];
    if (!threats.some(t => t.npc === pr.npc) && !retaliationKills.some(k => k.npc === pr.npc)) {
      threats.push({ npc: pr.npc, line: ch.name + ' goes very still. "That was your warning. Try it again."' });
    }
  }
  for (const th of threats) if (!retaliationKills.some(k => k.npc === th.npc)) events.push({ kind: 'threat', npc: th.npc, text: th.line || (state.characters[th.npc].name + ' warns you.') });
  // items
  for (const raw of arr(out.items_gained).slice(0, 1)) {
    const o = typeof raw === 'string' ? { name: raw } : (isObj(raw) ? raw : null); if (!o) continue;
    const name = str(o.name, 60); if (!name) continue;
    const item = { id: 'it' + (state.nextItem++), name, desc: str(o.desc, 160), turn };
    state.items.push(item); itemsGained.push(item); events.push({ kind: 'item', text: 'Obtained: ' + name });
  }
  for (const raw of arr(out.items_used).slice(0, 2)) {
    const key = str(raw, 60).toLowerCase(); if (!key) continue;
    const idx = state.items.findIndex(it => it.id.toLowerCase() === key || it.name.toLowerCase() === key || it.name.toLowerCase().includes(key));
    if (idx >= 0) { itemsUsed.push(state.items[idx]); state.items.splice(idx, 1); }
    else rejected.push({ kind: 'item', reason: 'no such item: ' + key });
  }

  // 6c) deathmatch: the engine resolves one round per player turn
  const dmOut = isObj(out.deathmatch) ? out.deathmatch : null;
  let dmRound = null;
  const presentAfter = activeCharacters(state).filter(c => c.location === state.player.location).map(c => c.id);
  visible = visible.filter(id => presentAfter.includes(id));
  for (const id of presentAfter) { const c = state.characters[id]; if (c.mode === 'hunting' && !visible.includes(id)) visible.push(id); }
  if (state.deathmatch && state.deathmatch.active) {
    const dm = state.deathmatch, opp = state.characters[dm.opponent];
    state.player.location = dm.location;
    const move = ['strike', 'guard', 'feint', 'dirty', 'yield'].includes(out.deathmatch_move) ? out.deathmatch_move : 'strike';
    const r = rng(state.seed, 'deathmatch', turn);
    const combat = state.player.skills.combat || 0, stealth = state.player.skills.stealth || 0;
    dm.round++;
    if (move === 'yield' || (dmOut && dmOut.end === true)) {
      const result = move === 'yield' ? 'yielded' : (['spared', 'escaped', 'interrupted'].includes(dmOut && dmOut.result) ? dmOut.result : 'interrupted');
      dmRound = { round: dm.round, move, result, playerHp: dm.playerHp, opponentHp: dm.opponentHp, text: 'The deathmatch ends — ' + result + '.' };
      dm.active = false; dm.result = result; dm.endedTurn = turn; dm.last = dmRound;
      events.push({ kind: 'deathmatch_end', text: dmRound.text });
      state.player.hp = 100; if (opp.status === 'alive') opp.mode = 'enraged';
    } else {
      const tactic = { strike: { hit: 0, dmg: 1, crit: 0.12 }, guard: { hit: -0.15, dmg: 1, crit: 0.06 }, feint: { hit: -0.1, dmg: 1, crit: 0.35, critMul: 1.9 }, dirty: { hit: -0.05 + 0.03 * stealth, dmg: 1.25, crit: 0.18 } }[move];
      const pHit = clamp(0.55 + 0.075 * combat + tactic.hit - 0.035 * (opp.level || 1) + (state.config.difficulty === 'forgiving' ? 0.07 : state.config.difficulty === 'hardboiled' ? -0.06 : 0), 0.15, 0.93);
      const pRoll = 1 + Math.floor(r() * 100), pCrit = r() < (tactic.crit || 0.1);
      let text = '', pDmg = 0, oDmg = 0, pHitOk = pRoll <= Math.round(pHit * 100), oHitOk = false;
      if (pHitOk) {
        pDmg = Math.round((10 + r() * 12 + combat * 2.5) * tactic.dmg * (pCrit ? (tactic.critMul || 1.6) : 1));
        dm.opponentHp = Math.max(0, dm.opponentHp - pDmg);
        text += 'You ' + (move === 'dirty' ? 'fight dirty' : move === 'feint' ? 'feint and strike' : move === 'guard' ? 'counter from behind your guard' : 'strike') + (pCrit ? ' — a telling blow' : '') + ' for ' + pDmg + '. ';
      } else text += 'Your ' + move + ' misses. ';
      if (dm.opponentHp <= 0) {
        opp.status = 'dead'; opp.mode = 'dead';
        dm.active = false; dm.result = 'won'; dm.endedTurn = turn;
        events.push({ kind: 'deathmatch_won', text: opp.name + ' falls in the deathmatch.' });
        text += ' ' + opp.name + ' crumples and does not rise.';
        dmRound = { round: dm.round, move, playerHit: pHitOk, playerDamage: pDmg, opponentHp: 0, playerHp: dm.playerHp, result: 'won', text };
        dm.last = dmRound;
        state.player.publicity = round(clamp(state.player.publicity + 1.5, 0, 5), 1);
        state.player.heat = round(clamp(state.player.heat + 1, 0, 5), 1);
      } else {
        const oHit = clamp(0.40 + 0.06 * (opp.level || 1) + (state.config.difficulty === 'forgiving' ? -0.06 : state.config.difficulty === 'hardboiled' ? 0.05 : 0), 0.1, 0.9) * (move === 'guard' ? 0.45 : 1);
        const oRoll = 1 + Math.floor(r() * 100);
        oHitOk = oRoll <= Math.round(oHit * 100);
        if (oHitOk) { oDmg = Math.round((8 + (opp.level || 1) * 3 + r() * 10) * (move === 'guard' ? 0.5 : 1)); dm.playerHp = Math.max(0, dm.playerHp - oDmg); text += ' ' + opp.name + ' hits you for ' + oDmg + '.'; }
        else text += ' ' + opp.name + ' misses.';
        state.player.hp = dm.playerHp;
        if (dm.playerHp <= 0) {
          dm.active = false; dm.result = 'lost'; dm.endedTurn = turn;
          dmRound = { round: dm.round, move, playerHit: pHitOk, playerDamage: pDmg, opponentHit: oHitOk, opponentDamage: oDmg, playerHp: 0, opponentHp: dm.opponentHp, result: 'lost', text };
          dm.last = dmRound;
        } else {
          dmRound = { round: dm.round, move, playerHit: pHitOk, playerDamage: pDmg, opponentHit: oHitOk, opponentDamage: oDmg, playerHp: dm.playerHp, opponentHp: dm.opponentHp, text };
          dm.last = dmRound;
        }
      }
      dm.log.push({ round: dmRound.round, move, text: dmRound.text, playerHp: dmRound.playerHp, opponentHp: dmRound.opponentHp });
      if (dm.log.length > 30) dm.log.shift();
    }
  } else if (dmOut && dmOut.start === true) {
    const opp = state.characters[dmOut.opponent];
    if (!opp || opp.status !== 'alive') rejected.push({ kind: 'deathmatch', reason: 'opponent is not available' });
    else if (!presentAfter.includes(opp.id)) rejected.push({ kind: 'deathmatch', reason: 'opponent must be at the player\'s location' });
    else {
      state.deathmatch = { active: true, opponent: opp.id, round: 0, playerHp: Math.max(10, state.player.hp || 100), opponentHp: 100, location: state.player.location, stakes: str(dmOut.stakes, 140), startedTurn: turn, log: [] };
      events.push({ kind: 'deathmatch_start', text: 'Deathmatch: ' + state.player.identity + ' vs ' + opp.name + '.' });
      opp.mode = 'fighting'; opp.rage = 1;
    }
  }

  // 7) clue discoveries (max 2; must be findable here)
  const discoveries = [];
  for (const raw of arr(out.discoveries)) {
    const id = typeof raw === 'string' ? raw : (raw && raw.clue);
    const def = state.clues.find(c => c.id === id);
    if (!def) { rejected.push({ kind: 'clue', reason: 'unknown clue ' + String(id).slice(0, 12) }); continue; }
    if (def.found) continue;
    if (discoveries.length >= 2) { rejected.push({ kind: 'clue', reason: 'at most 2 clues per turn (' + id + ' dropped)' }); continue; }
    const holderHere = def.holder && present.includes(def.holder);
    if (def.location !== state.player.location && !holderHere) {
      rejected.push({ kind: 'clue', reason: id + ' cannot be found at ' + state.player.location + ' (it is at ' + def.location + (def.holder ? ' / held by ' + def.holder : '') + ')' });
      continue;
    }
    def.found = true; state.cluesFound.push(id); discoveries.push(id);
  }

  // 8) tavern & village progress
  const tavernBefore = state.tavernStep, villageBefore = state.villageStep;
  const tStep = Math.max(0, Math.min(1, Math.round(num(deltas.tavern_step, 0))));
  if (tStep && state.tavernStep < 2) {
    state.tavernStep = Math.min(2, state.tavernStep + tStep);
    if (tavernBefore === 0) events.push({ kind: 'tavern', text: 'The player has a stake in the Gilded Ram.' });
    if (state.tavernStep === 2) events.push({ kind: 'tavern_owned', text: 'The Gilded Ram is the player\'s.' });
  }
  const unlocked = state.flags.murderSolved && state.tavernStep >= 2;
  if (unlocked && !state.flags.villageUnlocked) { state.flags.villageUnlocked = true; events.push({ kind: 'unlock', text: 'The village looks to the player: the political challenge opens.' }); }
  const vStep = Math.max(0, Math.min(1, Math.round(num(deltas.village_step, 0))));
  if (vStep) {
    if (!unlocked) rejected.push({ kind: 'progress', reason: 'village progress requires the murder solved and the tavern owned' });
    else state.villageStep = Math.min(2, state.villageStep + vStep);
  }

  // 9) murder solved / game over
  const solvedBefore = state.flags.murderSolved;
  const killerId = state.truth.killer_id;
  const killer = state.characters[killerId];
  const punished = killerPunished(state);
  for (const ev of events) {
    if (ev.kind === 'murder_solved' && !state.flags.murderSolved) {
      if (state.cluesFound.length < 4) { rejected.push({ kind: 'event', reason: 'murder_solved needs at least 4 clues found (' + state.cluesFound.length + ' so far)' }); ev.rejected = true; }
      else if (!punished) { rejected.push({ kind: 'event', reason: 'murder_solved requires the true killer (' + killer.name + ') to have paid for the crime — arrested, dead, or exiled; clues alone are not enough' }); ev.rejected = true; }
      else { state.flags.murderSolved = true; }
    }
  }
  // Deterministic close: once the killer has paid (arrested/dead/exiled) and 4+ clues are found, the case is solved
  // even if the DM forgot to emit the event. Merely collecting clues or accusing a free killer never closes it.
  if (!state.flags.murderSolved && state.cluesFound.length >= 4 && punished) {
    state.flags.murderSolved = true;
    events.push({ kind: 'murder_solved', text: killer.name + ' has paid for the murder — the case is solved.' });
  }
  if (state.flags.murderSolved && events.some(e => e.kind === 'truth')) state.flags.truthTold = true;
  if (!state.flags.murderSolved && killer.status !== 'alive') {
    notes.push(killerId + ' was removed (' + killer.status + ') before the murder was solved (' + state.cluesFound.length + '/4 clues); the case stays open.');
  }
  // closing the case lets the village breathe: suspicion and heat ease, and the merely enraged cool to provoked
  if (!solvedBefore && state.flags.murderSolved) {
    state.player.suspicion = round(Math.min(state.player.suspicion, 0.35), 2);
    state.player.heat = round(clamp(state.player.heat - 2, 0, 5), 1);
    for (const id of state.roster) { const ch = state.characters[id]; if (ch.status === 'alive' && ch.mode === 'enraged' && ch.strikes < ENRAGED_STRIKES) { ch.rage = Math.min(ch.rage, 0.5); ch.mode = 'provoked'; } }
    events.push({ kind: 'other', text: 'The case is solved — the village exhales, and its temper cools.' });
  }
  const overEvent = events.find(e => e.kind === 'game_over');
  if (overEvent) { endingNow = { reason: 'game_over', text: overEvent.text }; }
  else if (turn >= state.maxTurns) endingNow = { reason: 'time', text: 'Fifty turns have passed.' };
  // lethal retaliation and deathmatch results override ordinary endings
  if (retaliationKills.length) {
    const k = retaliationKills[0];
    endingNow = { reason: 'insta_kill', text: k.name + ' kills you on the spot.', npc: k.npc, fourthWall: true, retaliation: k };
    events.push({ kind: 'insta_kill', text: k.name + ' ends it: no roll, no turn, no second warning.' });
  } else if (state.deathmatch && !state.deathmatch.active && state.deathmatch.result === 'lost' && state.deathmatch.endedTurn === turn) {
    const oppName = state.characters[state.deathmatch.opponent].name;
    endingNow = { reason: 'deathmatch', text: 'You fall to ' + oppName + ' in the deathmatch.', npc: state.deathmatch.opponent, fourthWall: false };
    events.push({ kind: 'deathmatch_lost', text: oppName + ' strikes you down in the deathmatch.' });
  }

  // 10) reveals & notes
  for (const rv of arr(out.reveals).filter(isObj).slice(0, 4)) {
    const ch = state.characters[rv.npc]; const tier = clamp(Math.round(num(rv.tier, 2)), 1, 4); const fact = str(rv.fact, 160);
    if (!ch || !fact) continue;
    ch.revealed.push({ turn, tier, fact }); ch.tier = Math.max(ch.tier, tier); ch.notes.push(fact); if (ch.notes.length > 8) ch.notes.shift();
  }
  if (isObj(out.npc_notes)) for (const [id, note] of Object.entries(out.npc_notes)) { const ch = state.characters[id]; const s = str(note, 120); if (ch && s) { ch.notes.push(s); if (ch.notes.length > 8) ch.notes.shift(); } }

  // 11) journal + debug
  const journal = arr(out.journal).map(j => str(j, 190)).filter(Boolean).slice(0, 3);
  const addedJournal = [...journal];
  for (const id of discoveries) { const c = state.clues.find(x => x.id === id); addedJournal.push('Clue — ' + c.fragment + ' (' + DATA.CATEGORY_LABEL[c.category] + ')'); }
  for (const rv of arr(out.reveals).filter(isObj)) { const ch = state.characters[rv.npc]; const fact = str(rv.fact, 160); if (ch && fact) addedJournal.push(ch.name + ': ' + fact); }
  for (const it of itemsGained) addedJournal.push('Item — ' + it.name + (it.desc ? ': ' + it.desc : ''));
  if (endingNow) addedJournal.unshift('Game Over: ' + (endingNow.text || 'The story ends here.'));
  state.journal.unshift(...addedJournal); if (state.journal.length > 40) state.journal.length = 40;
  const debug = arr(out.debug).map(d => str(d, 200)).filter(Boolean).slice(0, 4);
  state.privateNotes.push(...debug.map(d => 'T' + turn + ': ' + d)); if (state.privateNotes.length > 80) state.privateNotes.length = 80;

  // rulings from this turn are shown to the DM next turn so it can correct itself
  state.lastRulings = rejected.map(r => r.reason).concat(notes).slice(0, 4);

  // 12) narration + log
  let narration = str(out.narration, 900) || '(The village holds its breath.)';
  if (retaliationKills.length) narration += '\n\n' + retaliationKills[0].name + ' moves before your grin can widen. No roll. No save. That was strike ' + MAX_STRIKES + '.';
  else if (state.deathmatch && !state.deathmatch.active && state.deathmatch.result === 'lost' && state.deathmatch.endedTurn === turn) narration += '\n\nThe floor comes up to meet you, and the deathmatch is over.';
  const summary = str(out.summary || narration.split(/(?<=[.!?])\s+/).slice(0, 2).join(' '), 300);
  state.log.push({ turn, action, location: state.player.location, narration, npcResponses, journal: addedJournal, visible, events, skillCheck, discoveries, rejected, debug, notes, threads: arr(out.threads).map(t => str(t, 120)).filter(Boolean).slice(0, 4), suggestions: arr(out.suggestions).map(t => str(t, 80)).filter(Boolean).slice(0, 4), characterActs: arr(cast).filter(c => c && state.characters[c.id] && c.action).map(c => ({ id: c.id, action: str(c.action, 140) })).slice(0, 15), provocations, threats, retaliation: retaliationKills[0] || null, itemsGained, deathmatch: dmRound, deathmatchState: state.deathmatch ? { active: !!state.deathmatch.active, opponent: state.deathmatch.opponent, playerHp: state.deathmatch.playerHp, opponentHp: state.deathmatch.opponentHp, round: state.deathmatch.round, result: state.deathmatch.result || null, stakes: state.deathmatch.stakes || '' } : null });
  if (state.log.length > 60) state.log.shift();
  state.recent.push({ turn, loc: state.player.location, action: str(action, 140), narration: summary }); if (state.recent.length > 8) state.recent.shift();
  state.threads = arr(out.threads).map(t => str(t, 120)).filter(Boolean).slice(0, 4);
  state.suggestions = arr(out.suggestions).map(t => str(t, 80)).filter(Boolean).slice(0, 4);
  if (!state.suggestions.length) state.suggestions = defaultSuggestions(state);

  // 13) ending trigger
  if (endingNow) { state.phase = 'ending'; state.endingReason = endingNow; }
  if (state.phase === 'playing' && state.turn % state.turnsPerChapter === 0) state.flags.chapterDue = true;

  return { ok: true, turn, oldLocation, skillCheck, discoveries, events, journal: addedJournal, rejected, notes, provocations, threats, retaliation: retaliationKills, itemsGained, deathmatch: dmRound, ending: state.phase === 'ending' ? state.endingReason : null, progress: progress(state) };
}

function defaultSuggestions(state) {
  if (state.deathmatch && state.deathmatch.active) return ['Strike hard and keep your guard up', 'Feint, then hit the opening', 'Fight dirty — kick low and press', 'Yield before it is too late'];
  const here = activeCharacters(state).filter(c => c.location === state.player.location).map(c => c.name.split(' ')[0]);
  const s = [];
  if (here.length) s.push('Ask ' + here[0] + ' what they know about the murder');
  s.push('Search the ' + DATA.locationName(state.player.location).toLowerCase() + ' for clues');
  const other = LOCATION_IDS.find(l => l !== state.player.location);
  s.push('Go to ' + DATA.locationName(other));
  return s.slice(0, 3);
}

// What the client may see (no truth, no secrets).
function publicView(state) {
  return {
    sessionId: state.sessionId, phase: state.phase, booted: state.booted, turn: state.turn, chapter: state.chapter, maxTurns: state.maxTurns, turnsPerChapter: state.turnsPerChapter,
    seed: state.seed, config: state.config, dm: { name: state.dm.name, curse: state.dm.curse, tone: state.dm.tone, whisperedDoom: state.dm.whisperedDoom },
    player: { identity: state.player.identity, language: state.player.language, skills: state.player.skills, xp: state.player.xp, location: state.player.location, suspicion: state.player.suspicion, heat: state.player.heat, publicity: state.player.publicity },
    progress: progress(state), flags: { murderSolved: state.flags.murderSolved, truthTold: state.flags.truthTold, villageUnlocked: state.flags.villageUnlocked },
    tavernStep: state.tavernStep, villageStep: state.villageStep,
    chars: state.roster.map(id => { const c = state.characters[id]; return { id: c.id, name: c.name, role: c.role, archetype: c.archetype, level: c.level, faction: c.faction, portrait: c.portrait, station: c.station, location: c.location, status: c.status, trust: c.trust, suspicion: c.suspicion, tier: c.tier, rage: c.rage || 0, strikes: c.strikes || 0, mode: c.mode || 'calm', present: c.status === 'alive' && c.location === state.player.location, notes: c.notes.slice(-3), revealed: c.revealed.slice(-3) }; }),
    items: state.items || [], deathmatch: state.deathmatch ? { active: !!state.deathmatch.active, opponent: state.deathmatch.opponent, round: state.deathmatch.round, playerHp: state.deathmatch.playerHp, opponentHp: state.deathmatch.opponentHp, location: state.deathmatch.location, stakes: state.deathmatch.stakes || '', result: state.deathmatch.result || null, log: (state.deathmatch.log || []).slice(-8), last: state.deathmatch.last || null } : null,
    hp: state.player.hp, maxHp: state.player.maxHp, bloodsport: state.config.bloodsport,
    roster: state.roster, journal: state.journal, log: state.log, threads: state.threads, suggestions: state.suggestions,
    quests: state.quests, tavernWhispers: state.tavernWhispers, challenges: state.challenges, chronicle: state.chronicle, ending: state.ending, endingReason: state.endingReason || null, phaseNote: state.phaseNote || null, bootWarnings: state.bootWarnings || []
  };
}

// What the player has uncovered, for the journal UI.
function detectiveBoard(state) {
  return {
    clues: state.clues.map(c => ({ id: c.id, fragment: c.found ? c.fragment : null, category: c.category, found: c.found, definitive: c.found ? c.definitive : null, implicates: c.found ? c.implicates : [] })),
    cluesFound: [...state.cluesFound], progress: progress(state)
  };
}

module.exports = {
  clamp, isObj, str, num, arr, round, hash32, rng, pick,
  normalizeLocation, clampConfig, createState, progress, murderStatus, tavernStatus, villageStatus, killerPunished, JUSTICE_STATUSES,
  activeCharacters, isPresent, presentIds, skillChance, turnRolls, addXp,
  validateBoot, fallbackBoot, applyBoot, applyTurn, publicView, detectiveBoard, defaultSuggestions, defaultExtras
};
