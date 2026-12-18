// Showrunner v4: the story layer of Elderglen.
// Generates what happened BEFORE the player arrived (10 days of village history), rich character cards and
// voices, the Director-persona bible (style + mechanical bias), the act/beat plan, and an arbitration ledger
// that records every time the hard mechanics and the soft story disagree and one of them takes precedence.
'use strict';
const RNG = require('./rng.js');
const str = (v, n = 240) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => Math.round(v * 100) / 100;

const VOICE_BIBLE = {
  lord_harmon: { rhythm: 'measured and formal; one or two short sentences and says exactly what he means', lexicon: 'law, order, writ, duty, must, shall, the village', taboo: 'slang, shouting, empty threats, riddles', habit: 'states the rule or the consequence directly', sample: '"You are asking questions in my village. Tell me what you want, and do not waste my time."' },
  lady_harmon: { rhythm: 'calm and polite; answers indirectly but in clear words', lexicon: 'perhaps, I think, the household, letters, my husband, influence', taboo: 'crude words, shouting, open insults', habit: 'denies things politely and asks for proof', sample: '"I did not send that letter. If you have proof otherwise, show it to me plainly."' },
  elyra: { rhythm: 'short and blunt; often one sentence', lexicon: 'herbs, roots, garden, work, fool, leave, ward', taboo: 'small talk, flattery, long explanations', habit: 'gives a direct answer or tells the other person to go away', sample: '"I saw someone leave the hearth and run toward the square. I will not repeat it for a crowd."' },
  igan: { rhythm: 'fast and nervous; plain words, repeats himself when scared', lexicon: 'keys, stalls, feed, debt, Mira, I swear, look', taboo: 'smooth courtly speech, confident speeches', habit: 'over-explains and then asks what the other person wants', sample: '"I was in the yard counting keys. That is all I was doing. What did you hear?"' },
  bram: { rhythm: 'short and blunt; gets louder when angry', lexicon: 'my bar, my girl, the Ram, ale, pay, out that door', taboo: 'soft confessions, long speeches, fancy words', habit: 'states a demand and repeats it', sample: '"Stop asking my daughter questions. Buy a drink or leave the bar."' },
  mira: { rhythm: 'quick, casual and friendly; short answers that change the subject', lexicon: 'another cup, fresh bread, I only serve drinks, stranger', taboo: 'long speeches, open threats, admitting fear', habit: 'answers a dangerous question with an offer of service or a plain denial', sample: '"I only serve drinks. If you want to know about Bettina, ask someone who was not behind the bar."' }
};

const CONTRADICTIONS = {
  lord_harmon: ['Speaks of law and order as sacred, yet keeps a private cell roster and has never pardoned anyone.', 'Cold to his wife before the household, yet cannot bear to be laughed at by her.'],
  lady_harmon: ['Gracious to servants and remembers every slight for years.', 'Preaches patience while quietly counting the days to her husband\'s fall.'],
  elyra: ['Swears she wants only to be left in peace, yet cannot resist showing how much she knows.', 'Hates the village\'s fear of her, and feeds it whenever it suits her.'],
  igan: ['Loud and boastful, but keeps exact accounts of every kindness and every humiliation.', 'Proud horse-trader who would sell his best stallion for one kind word from Mira.'],
  bram: ['Slow to anger with strangers, endlessly forgiving of regulars who never pay their tab.', 'Swears he only wants to keep Mira safe, and keeps her close like a locked door.'],
  mira: ['Sweet to everyone and says nothing true; remembers every secret she is ever told.', 'Dreams of the road south, yet packs only a coin and an excuse.']
};
const EXTRA_CONTRADICTIONS = ['Bold in a crowd and afraid of one honest question.', 'Swears loyalty to the highest bidder and keeps a grudge against every buyer.', 'Quiet until paid, then talks like a fairground barker.', 'Knows everyone\'s business and cannot keep out of it.'];

const DIRECTOR_BIBLES = {
  zeus: { style: 'direct and commanding; short declarative sentences, states consequences as verdicts', imagery: 'courts, guards, official orders, storms', pacing: 'pressure builds in plain steps, then a clear decision lands', bias: ['SET_PRESSURE', 'DISPATCH_PATROL', 'SET_WEATHER', 'TRIGGER_EVENT'], biasWords: 'patrols, storms, official declarations, trials', sample: '"The patrol returns to the square and arrests the first man who resists."' },
  hera: { style: 'watchful and exact; names the slight and the consequence plainly', imagery: 'households, marriages, feasts, servants, old promises', pacing: 'private pressure first, public punishment later', bias: ['SET_ORDER', 'SPREAD_RUMOR', 'SET_ATMOSPHERE', 'SET_PRESSURE'], biasWords: 'marriages, jealousies, households, gossip', sample: '"The supper table is set for two, but only one chair has been pulled out."' },
  poseidon: { style: 'calm and direct; describes water and weather as facts, not symbols', imagery: 'wells, the mere, rain, flooded roads, ships', pacing: 'slow changes, then a sudden flood or injury', bias: ['SET_WEATHER', 'SET_ATMOSPHERE', 'TRIGGER_EVENT', 'SET_GATE'], biasWords: 'the mere, rain, floods, blocked roads', sample: '"The wells have risen a hand\'s width overnight. The low road is under water."' },
  demeter: { style: 'plain and practical; talks about weather, food and work directly', imagery: 'grain, frost, gardens, the forest edge', pacing: 'slow pressure from scarcity, then a hard choice', bias: ['SET_ATMOSPHERE', 'SET_WEATHER', 'SET_GATE', 'SET_PRESSURE'], biasWords: 'gardens, harvests, scarcity, the forest', sample: '"Frost has killed the low rows overnight. The village is counting what food is left."' },
  athena: { style: 'clear and strategic; states what is known, what is suspected and what must be proved', imagery: 'scales, ledgers, laws, maps, guards', pacing: 'steady procedure, arguments, and clear reveals', bias: ['SET_ORDER', 'SET_GATE', 'ADVANCE_CLOCK', 'SET_PRESSURE'], biasWords: 'writs, gate guards, documents, formal challenges', sample: '"The captain reads the order, seals it, and sends two guards to find the man it names."' },
  apollo: { style: 'sharp and blunt; states the truth and the damage it causes', imagery: 'dawn, fire, fever, public songs, gold', pacing: 'quick reveals, then an immediate consequence', bias: ['SET_LIGHT', 'TRIGGER_EVENT', 'SET_WEATHER', 'SPREAD_RUMOR'], biasWords: 'fires, fevers, bright daylight, public mockery', sample: '"Dawn finds the square bright and a mocking song about the dead woman is already spreading."' },
  artemis: { style: 'cool and spare; reports tracks, movement and distance directly', imagery: 'moon, tracks, arrows, night paths, hounds, trees', pacing: 'quiet pursuit, then a sudden strike', bias: ['SET_GATE', 'SET_ATMOSPHERE', 'TRIGGER_EVENT', 'SCHEDULE_ARRIVAL'], biasWords: 'the forest, night hunts, watchers in the trees', sample: '"Something moves between the trees at the edge of the ward-line, then stops."' },
  ares: { style: 'hot and blunt; short sentences, physical detail, no metaphors', imagery: 'blood, iron, broken tables, smoke, fists, ash', pacing: 'fast escalation from words to violence', bias: ['TRIGGER_EVENT', 'SET_PRESSURE', 'SHAKE_CAMERA', 'DISPATCH_PATROL'], biasWords: 'brawls, blades, fires, open confrontations', sample: '"The bench goes over before the cup stops rolling, and everyone in the Ram watches."' },
  aphrodite: { style: 'warm and observant; names desire, vanity and jealousy plainly', imagery: 'clothes, perfume, glances, wine, gifts, gossip', pacing: 'slow attraction, then a sharp public snub', bias: ['SPREAD_RUMOR', 'DIRECT_BEAT', 'SET_ATMOSPHERE', 'SET_ORDER'], biasWords: 'romance, jealousy, flirtation, public humiliation', sample: '"She laughs a moment too late at the Lord\'s remark, and the whole table notices."' },
  hephaestus: { style: 'rough and concrete; describes tools, weight, heat and damage directly', imagery: 'forges, hinges, gears, smoke, iron, mortar, locks', pacing: 'slow construction, then a sudden failure or trap', bias: ['TRIGGER_EVENT', 'DROP_PROP', 'SET_ATMOSPHERE', 'SET_GATE'], biasWords: 'fire, locks, collapsing props, smoke and iron', sample: '"The old hinge snaps. The door that was shut now hangs open."' },
  hermes: { style: 'quick and practical; reports who moved, who spoke and what was carried', imagery: 'roads, letters, coins, lanterns, travellers, rumours', pacing: 'fast turns, arrivals and departures, information changing hands', bias: ['SCHEDULE_ARRIVAL', 'SPREAD_RUMOR', 'SET_GATE', 'DIRECT_BEAT'], biasWords: 'messengers, stolen letters, travellers arriving, market gossip', sample: '"A carter\'s lantern appears at the lane mouth. Within minutes a dozen doors know why he came."' },
  hades: { style: 'grave and direct; states what is buried and what has come back without decoration', imagery: 'graves, coins, roots, cold earth, the tunnels under the keep', pacing: 'steady dread, then an old threat becomes visible', bias: ['SET_ATMOSPHERE', 'TRIGGER_EVENT', 'SET_GATE', 'SET_LIGHT'], biasWords: 'omens, the dead, the old power under the keep, cold and dark', sample: '"The candle flames bend away from the stair. Something is moving below the keep."' },
  dionysus: { style: 'loud and immediate; reports crowd behaviour and drink plainly', imagery: 'wine, masks, torches, dancing, a crowd turning ugly', pacing: 'a feast that becomes a riot in a few exchanges', bias: ['TRIGGER_EVENT', 'SPREAD_RUMOR', 'DIRECT_BEAT', 'SET_ATMOSPHERE'], biasWords: 'feasts, drinking songs, mobs, public insults', sample: '"Someone refills every cup on the long table, and the talk turns reckless."' },
  hecate: { style: 'precise and guarded; states what is at each threshold and what it costs', imagery: 'crossroads, keys, doorways, dogs, night, herb smoke', pacing: 'a choice at a boundary, then a clear consequence', bias: ['SET_GATE', 'SET_ATMOSPHERE', 'TRIGGER_EVENT', 'SPREAD_RUMOR'], biasWords: 'thresholds, wards, omens, doorways and night errands', sample: '"Two roads leave the square tonight. Only one of them has lamps."' },
  nemesis: { style: 'exact and retributive; states each debt and each consequence plainly', imagery: 'scales, debts, ledgers, footprints, old wrongs', pacing: 'delayed consequences return on schedule', bias: ['ADVANCE_CLOCK', 'SET_PRESSURE', 'SET_ORDER', 'SPREAD_RUMOR'], biasWords: 'debts called in, writs, old wrongs surfacing', sample: '"The ledger lies open where everyone can see it. One name has been circled twice."' }
};
function defaultBible(name, seed) {
  const pool = ['gothic', 'chronicle', 'noir-fable', 'ballad'];
  const pick = pool[Math.abs(Number(seed) || 0) % pool.length];
  return { id: 'director', name: name || 'The Director', style: 'a ' + pick + ' storyteller whose voice is distinct: concrete, patient, never repeats yesterday\'s image', imagery: 'thresholds, debts, firelight, the black mere, letters passed in silence', pacing: 'scene first, consequence second, one unanswered question last', bias: ['SET_ATMOSPHERE', 'SET_PRESSURE', 'SPREAD_RUMOR', 'SCHEDULE_ARRIVAL'], biasWords: 'mood shifts, pressure, rumour, unexpected arrivals', sample: '"The door closes softly, and the room takes a breath it does not let out."' };
}
function bibleFor(godEntity, seed) {
  const key = String(godEntity || '').trim().toLowerCase();
  let hit = DIRECTOR_BIBLES[key] || null;
  if (!hit && (key.includes('kojima') || key.includes('kadzima') || key.includes('kazima') || key.includes('hideo') || key.includes('кодзим') || key.includes('кадзим'))) hit = { style: 'cinematic and direct: builds clear scenes, lets characters state their ideas plainly, then cuts to the consequence; no flowery prose', imagery: 'stages, cameras, covert messages, maps, military hardware, codecs, battlefields, hands, doors', pacing: 'slow tension, a clear reveal, a sudden change of situation, then a direct explanation of what it means', bias: ['OPEN_SCENE', 'DIRECT_BEAT', 'SET_ORDER', 'SPREAD_RUMOR', 'SET_WEATHER'], biasWords: 'staged scenes, covert messages, betrayals, old machines, clear reveals', sample: '"This village is a stage, and everyone here is acting. I intend to find out who wrote the script."' };
  if (!hit) hit = defaultBible(godEntity, seed); else hit = Object.assign({ name: godEntity }, hit);
  return hit;
}

function ensure(state) {
  if (!state.showrunner) state.showrunner = { prelude: null, cards: {}, directorBible: null, plan: { act: 'fuse', chapter: 1, beats: [], completed: [], log: [] }, arbitrations: [], beats: {} };
  const sr = state.showrunner;
  if (!sr.cards) sr.cards = {};
  if (!sr.arbitrations) sr.arbitrations = [];
  if (!sr.plan) sr.plan = { act: 'fuse', chapter: 1, beats: [], completed: [], log: [] };
  if (!Array.isArray(sr.plan.beats)) sr.plan.beats = [];
  if (!Array.isArray(sr.plan.completed)) sr.plan.completed = [];
  if (!Array.isArray(sr.plan.log)) sr.plan.log = [];
  if (!sr.beats) sr.beats = {};
  return sr;
}

// ---- arbitration ledger: the soft story vs the hard mechanics ----
function arbitrate(state, winner, topic, detail, opts = {}) {
  const sr = ensure(state);
  const w = winner === 'story' ? 'story' : winner === 'mechanics' ? 'mechanics' : 'compromise';
  const turn = (state.meta && state.meta.turn) || 0;
  const entry = { turn, winner: w, topic: str(topic, 90), detail: str(detail, 220) };
  sr.arbitrations.push(entry); if (sr.arbitrations.length > 80) sr.arbitrations.shift();
  if (opts.event === false) return null;
  return {
    type: w === 'story' ? 'STORY_OVER_MECHANICS' : w === 'mechanics' ? 'MECHANICS_OVER_STORY' : 'COMPROMISE',
    actor: 'system', targets: [], location: (state.player && state.player.location) || 'village_square',
    payload: { topic: entry.topic, detail: entry.detail, winner: w, text: (w === 'story' ? 'STORY TAKES PRECEDENCE: ' : w === 'mechanics' ? 'MECHANICS TAKE PRECEDENCE: ' : 'COMPROMISE: ') + entry.topic + ' — ' + entry.detail }
  };
}
function arbitrationCounts(state) {
  const a = ensure(state).arbitrations; const out = { story: 0, mechanics: 0, compromise: 0, total: a.length };
  for (const x of a) out[x.winner] = (out[x.winner] || 0) + 1;
  return out;
}

// ---- prelude: the ten days before the player arrives ----
const PRELUDE_TEMPLATES = [
  { kind: 'debt', actors: ['bram', 'lord_harmon'], text: 'Day {d}: Bram came back from the keep with the Ram\'s debt note folded in his fist and would not say what the Lord wanted for it.', effect: { rel: { a: 'bram', b: 'lord_harmon', trust: -0.08, fear: 0.05 }, affect: { bram: { suspicion: 0.08, anger: 0.05 } } } },
  { kind: 'dream', actors: ['mira'], text: 'Day {d}: Mira priced a cart seat south with a carter and paid a coin she could not spare. She has carried the rest of the fare in her sleeve ever since.', effect: { affect: { mira: { desire: 0.08 } } } },
  { kind: 'verse', actors: ['igan', 'mira'], text: 'Day {d}: Igan left a verse on the back of a feed bill at the Ram. Mira read it, laughed once, and folded it into her apron.', effect: { affect: { igan: { desire: 0.06 }, mira: { suspicion: 0.03 } } } },
  { kind: 'letter', actors: ['lady_harmon', 'lord_harmon'], text: 'Day {d}: Lady Harmon burned a letter in the solar and kept its seal. The Lord\'s steward asked twice who had written it.', effect: { rel: { a: 'lord_harmon', b: 'lady_harmon', trust: -0.05 }, affect: { lady_harmon: { fear: 0.04 } } } },
  { kind: 'ward', actors: ['elyra'], text: 'Day {d}: Elyra turned a traveller from her garden and closed the ward an hour early. The lane outside her fence grew very quiet.', effect: { affect: { elyra: { suspicion: 0.05 } } } },
  { kind: 'rumour', actors: ['bram', 'igan'], text: 'Day {d}: A fishwife swore a lantern crossed the square after midnight and that two men argued by the well until the watch coughed.', effect: { affect: { igan: { fear: 0.04 }, bram: { suspicion: 0.04 } } } },
  { kind: 'keep', actors: ['lord_harmon', 'guard_cobra'], text: 'Day {d}: Captain Cobra doubled the gate watch and began asking who had business beyond the wall. The Lord signed the order without looking up.', effect: { flagsPrelude: ['watch_doubled'], affect: { lord_harmon: { suspicion: 0.05 } } } },
  { kind: 'ale', actors: ['bram', 'mira'], text: 'Day {d}: Bram barred the cellar hatch early and told Mira to keep away from it. She waited until he slept and tried the latch anyway.', effect: { affect: { bram: { suspicion: 0.04, fear: 0.03 }, mira: { anger: 0.03 } } } },
  { kind: 'garden', actors: ['elyra', 'mira'], text: 'Day {d}: Mira came to the herbalist\'s garden asking after a tea that would let a body sleep through a bad evening. Elyra watched her hands while she asked.', effect: { rel: { a: 'elyra', b: 'mira', trust: -0.05, fear: 0.03 } } },
  { kind: 'court', actors: ['lady_harmon', 'elyra'], text: 'Day {d}: A servant of the Lady bought a small stoppered phial from the herbalist and was told not to bring the cork back.', effect: { flagsPrelude: ['lady_bought_phial'], affect: { lady_harmon: { suspicion: 0.04 }, elyra: { fear: 0.03 } } } },
  { kind: 'stables', actors: ['igan', 'bram'], text: 'Day {d}: Igan tried to pay off part of a lodge debt at the Ram and Bram would not count it without the rest. The two of them stood nose to nose by the till.', effect: { rel: { a: 'igan', b: 'bram', trust: -0.06 } } },
  { kind: 'mystery', actors: ['mira', 'igan'], text: 'Day {d}: A stranger asked at the stables the way to the herbalist\'s hut, and Igan noticed Mira listening from the yard gate.', effect: { affect: { igan: { suspicion: 0.03 }, mira: { fear: 0.03 } } } }
];
function initPrelude(state) {
  const sr = ensure(state); if (sr.prelude) return sr.prelude;
  const seed = (state.meta && state.meta.seed) || 1;
  const r = RNG.rngFor(seed, 'prelude', 'v4');
  const cs = state.case || {}; const victim = (cs.truth && cs.truth.victim) || { alias: 'the dead', occupation: 'villager' };
  const killerId = cs.truth && cs.truth.killer; const frameId = cs.truth && cs.truth.frame;
  const witnessId = cs.witness && cs.witness.who; const site = cs.murder && cs.murder.placeLabel;
  const roster = state.roster || [];
  const names = id => (state.characters && state.characters[id] && state.characters[id].name) || id;
  const events = [];
  const byNpc = {}; for (const id of roster) byNpc[id] = [];
  const rel = (a, b) => require('./world.js').baseRelation(state, a, b);
  const addMemory = (id, day, text, personal) => {
    if (!byNpc[id]) return; if (byNpc[id].some(m => m.text === text)) return;
    byNpc[id].push({ day, text, personal: !!personal });
  };
  const chosen = PRELUDE_TEMPLATES.slice();
  for (let i = chosen.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = chosen[i]; chosen[i] = chosen[j]; chosen[j] = t; }
  const bonus = [
    { kind: 'victim', actors: [], text: 'Day {d}: ' + victim.alias + ' (' + victim.occupation + ') was seen at ' + (site || 'the square') + ' after dark, counting something on their fingers and looking over one shoulder.' },
    { kind: 'victim-tie', actors: [frameId || killerId].filter(Boolean), text: 'Day {d}: ' + victim.alias + ' and ' + names(frameId || killerId) + ' exchanged hard words by the square well. ' + victim.alias + ' walked away smiling.' },
    { kind: 'witness', actors: [witnessId].filter(Boolean), text: 'Day {d}: ' + (witnessId ? names(witnessId) : 'A villager') + ' was seen near ' + (site || 'the square') + ' late, then hurrying home with their hood up.' },
    { kind: 'victim-secret', actors: [killerId].filter(Boolean), text: 'Day {d}: ' + victim.alias + ' was heard asking who in the village would pay to keep an old ledger closed. ' + (killerId ? names(killerId) : 'Someone') + ' left the room before the answer.' }
  ];
  for (const b of bonus) chosen.unshift(b);
  const picked = chosen.slice(0, 13);
  picked.forEach((tpl, idx) => {
    const day = -10 + Math.floor(idx * 10 / picked.length);
    const text = tpl.text.replace(/\{d\}/g, String(day));
    const actorIds = (tpl.actors || []).filter(id => id && state.characters && state.characters[id]);
    events.push({ day, kind: tpl.kind, text, actors: actorIds.slice() });
    if (tpl.effect) {
      const e = tpl.effect;
      if (e.rel && state.characters[e.rel.a] && state.characters[e.rel.b]) {
        const relAB = rel(e.rel.a, e.rel.b);
        if (e.rel.trust) relAB.trust = clamp(r2((relAB.trust || 0) + e.rel.trust), -1, 1);
        if (e.rel.fear) relAB.fear = clamp(r2((relAB.fear || 0) + e.rel.fear), 0, 1);
      }
      if (e.affect) for (const [id, d] of Object.entries(e.affect)) { const c = state.characters[id]; if (!c) continue; for (const [k, v] of Object.entries(d)) c.affect[k] = clamp(r2((c.affect[k] || 0) + v), 0, 1); }
      if (e.flagsPrelude) { sr.preludeFlags = sr.preludeFlags || {}; for (const f of e.flagsPrelude) sr.preludeFlags[f] = true; }
    }
    for (const id of actorIds) addMemory(id, day, text, true);
    const others = roster.filter(id => !actorIds.includes(id));
    if (others.length) { const b1 = others[Math.floor(r() * others.length)]; addMemory(b1, day, 'Rumour (day ' + day + '): ' + text.replace(/^Day -?\d+: /, ''), false); }
    if (others.length > 1 && ['rumour', 'ale', 'debt', 'mystery', 'court'].includes(tpl.kind)) { const b2 = others[Math.floor(r() * others.length)]; addMemory(b2, day, 'Rumour (day ' + day + '): ' + text.replace(/^Day -?\d+: /, ''), false); }
  });
  sr.prelude = {
    days: 10, events,
    byNpc: Object.fromEntries(Object.entries(byNpc).map(([id, arr]) => [id, arr.slice(-6)])),
    summary: 'In the ten days before the stranger arrived: ' + events.slice(0, 7).map(e => e.text.replace(/^Day -?\d+: /, '')).join(' ') + (cs.publicCaseNote ? ' ' + cs.publicCaseNote : ''),
    publicScope: 'Elderglen already had debts, appetites, quarrels and secrets before the player came; each villager remembers a slice of them.'
  };
  return sr.prelude;
}
function preludeFor(state, id) { const p = ensure(state).prelude; if (!p || !p.byNpc) return []; return (p.byNpc[id] || []).map(m => m.text); }

// ---- character cards (voice + contradictions) ----
function cardTextFor(card) {
  if (!card) return '';
  const v = card.voice || {};
  return 'Voice: ' + v.rhythm + '. Lexicon: ' + v.lexicon + '. Avoid: ' + v.taboo + '. Habit: ' + v.habit + '. Style sample (never quote verbatim): ' + v.sample + ' Contradiction: ' + card.contradiction + '.';
}
function enrichCards(state) {
  const sr = ensure(state); const roster = state.roster || [];
  for (const id of roster) {
    const ch = state.characters && state.characters[id]; if (!ch) continue;
    const seed = ((state.meta && state.meta.seed) || 1) + ':' + id;
    const r = RNG.rngFor(seed, 'card', 'v4');
    const base = VOICE_BIBLE[id];
    const voice = base ? Object.assign({}, base) : { rhythm: 'plain and guarded at first, warmer once trusted', lexicon: 'work, village, keep, coin, neighbour', taboo: 'grand speeches', habit: 'watches hands more than faces', sample: '"I keep my own counsel until I know whose counsel I am keeping."' };
    const contras = CONTRADICTIONS[id] || EXTRA_CONTRADICTIONS;
    const contradiction = contras[Math.floor(r() * contras.length)] || contras[0];
    const card = { id, name: ch.name, role: ch.station || ch.archetype, contradiction, voice: { rhythm: voice.rhythm, lexicon: voice.lexicon, taboo: voice.taboo, habit: voice.habit, sample: voice.sample }, tells: Array.isArray(ch.identityDoc && ch.identityDoc.tells) ? ch.identityDoc.tells : [], past: preludeFor(state, id).slice(0, 4) };
    sr.cards[id] = card;
    try {
      ch.identityDoc.contradiction = contradiction;
      ch.identityDoc.voiceGuide = voice.rhythm + '. Words: ' + voice.lexicon + '. Never: ' + voice.taboo + '. Habit: ' + voice.habit + '. Example line (style only, never repeat verbatim): ' + voice.sample;
      if (!ch.identityDoc.voice) ch.identityDoc.voice = voice.rhythm;
    } catch { /* ignore */ }
  }
  return sr.cards;
}
function characterVoiceFor(state, ch) { const sr = ensure(state); const card = sr.cards[ch.id]; if (card) return cardTextFor(card); return (ch.identityDoc && ch.identityDoc.voiceGuide) || ''; }

// ---- director persona ----
function initDirectorBible(state) { const sr = ensure(state); if (!sr.directorBible) sr.directorBible = bibleFor(state.config && state.config.godEntity, state.meta && state.meta.seed); return sr.directorBible; }
function directorBibleFor(state) { const sr = ensure(state); return sr.directorBible || initDirectorBible(state); }
function directorStyleNote(state) {
  const b = directorBibleFor(state);
  return { name: b.name, style: b.style, imagery: b.imagery, pacing: b.pacing, bias: b.bias, biasWords: b.biasWords, sample: b.sample };
}

// ---- beat plan (Act I: the fuse; Act II is owned by blast.js) ----
function initialBeats(state) {
  const cs = state.case || {};
  const witnessNames = [cs.witness && cs.witness.who, cs.witness2 && cs.witness2.who].filter(Boolean).map(id => state.characters && state.characters[id] ? state.characters[id].name : id);
  return [
    { id: 'arrival', title: 'A loaded room', goal: 'Open on the village\'s nerves and one live stake from the prelude; make the first exchange cost or earn something.', done: false },
    { id: 'first_thread', title: 'The first real thread', goal: 'Let a first organic trace, lead or pointed memory surface through talk, search or verification.', done: false },
    { id: 'pushback', title: 'The village pushes back', goal: 'Show the village reacting to the stranger\'s questions — a rumour, a snub, a guard, a writ or a door closed.', done: false },
    { id: 'salted_trail', title: 'A salted trail', goal: 'Bring a false or planted lead into view, with a believable reason someone would believe it.', done: false },
    { id: 'witness_edge', title: 'The witness on the edge', goal: (witnessNames.length ? 'Make ' + witnessNames.join(' / ') + ' approachable — the testimony should cost initiative.' : 'Let a near-witness look ready to talk.'), done: false }
  ];
}
function initPlan(state) {
  const sr = ensure(state);
  if (!sr.plan || !sr.plan.beats || !sr.plan.beats.length) sr.plan = { act: 'fuse', chapter: 1, beats: initialBeats(state), completed: [], log: [{ turn: 0, text: 'Plan set: Act I — The Fuse.' }] };
  return sr.plan;
}
function ensurePlan(state) { const sr = ensure(state); if (!sr.plan || !Array.isArray(sr.plan.beats) || !sr.plan.beats.length) initPlan(state); return sr.plan; }
function completeBeat(state, beatId, note) {
  const plan = ensurePlan(state); const beat = plan.beats.find(b => b.id === beatId);
  if (!beat || beat.done) return null;
  beat.done = true; plan.completed.push({ id: beatId, turn: (state.meta && state.meta.turn) || 0, note: str(note || '', 120) });
  const sr = ensure(state); sr.beats[beatId] = true;
  plan.log.push({ turn: (state.meta && state.meta.turn) || 0, text: 'Beat reached: ' + beat.title + (note ? ' (' + note + ')' : '') });
  if (plan.log.length > 40) plan.log.shift();
  return beat;
}
function setPlan(state, beats, opts = {}) {
  const sr = ensure(state); const prev = ensurePlan(state);
  const list = (beats || []).map((b, i) => typeof b === 'string' ? { id: 'beat_' + (i + 1), title: b.slice(0, 60), goal: b, done: false } : Object.assign({ id: b.id || ('beat_' + (i + 1)), title: str(b.title || b.intent || b, 70), goal: str(b.goal || b.intent || b, 200), done: !!b.done }, b));
  sr.plan = { act: opts.act || prev.act || 'fuse', chapter: opts.chapter != null ? opts.chapter : prev.chapter, note: opts.note || '', beats: list, completed: (prev.completed || []).slice(), log: (prev.log || []).concat([{ turn: (state.meta && state.meta.turn) || 0, text: opts.note || 'Plan updated.' }]).slice(-40) };
  return sr.plan;
}
function observe(state, turn) {
  const sr = ensure(state); const plan = ensurePlan(state);
  if (!plan.beats || !plan.beats.length || plan.act !== 'fuse') return { events: [], beats: [] };
  const events = []; const just = [];
  const mark = (id, note) => { const b = completeBeat(state, id, note); if (b) just.push(b.id); };
  const clues = state.clues || []; const story = state.story || {};
  if ((turn || 0) >= 1 && (state.eventLog || []).some(e => e.turn >= 1 && ['SAY', 'SEARCH', 'MOVE', 'OFFER', 'HELP', 'VERIFY_CLUE', 'DEDUCE'].includes(e.type))) mark('arrival', 'player acted');
  if (clues.some(c => c.found && (c.verified || c.raw)) || ((story.witnessBroken && Object.keys(story.witnessBroken).length))) mark('first_thread', 'trace found');
  if ((state.player && ((state.player.heat || 0) > 0 || (state.player.suspicion || 0) > 0.25)) || clues.some(c => c.found && c.verified) || (state.eventLog || []).some(e => ['SOCIAL_SNAG', 'SOCIAL_BACKFIRE', 'WORLD', 'PRESSURE', 'FLIGHT_WARNING'].includes(e.type) && e.turn >= 1)) mark('pushback', 'the village answered');
  if (clues.some(c => c.found && (c.planted || c.plantedExposed || c.falseLead)) || (state.eventLog || []).some(e => e.type === 'COUNTER_TELL')) mark('salted_trail', 'false trail seen');
  if ((story.witnessBroken && Object.keys(story.witnessBroken).length) || [state.case && state.case.witness && state.case.witness.who, state.case && state.case.witness2 && state.case.witness2.who].filter(Boolean).some(id => state.characters && state.characters[id] && state.characters[id].status === 'dead')) mark('witness_edge', (story.witnessBroken && Object.keys(story.witnessBroken).length) ? 'testimony spoken' : 'witness lost');
  if (!plan._lossLogged && [state.case && state.case.witness && state.case.witness.who, state.case && state.case.witness2 && state.case.witness2.who].filter(Boolean).some(id => state.characters && state.characters[id] && state.characters[id].status !== 'alive')) {
    plan._lossLogged = true; const ev = arbitrate(state, 'mechanics', 'witness lost before their planned scene', 'death or arrest removed the witness from the board; the story beat is re-planned around the absence'); if (ev) events.push(ev);
  }
  return { events, beats: just };
}

function init(state) {
  const sr = ensure(state);
  if (!sr.prelude) initPrelude(state);
  enrichCards(state);
  initDirectorBible(state);
  initPlan(state);
  return sr;
}
function publicView(state) {
  const sr = ensure(state); const counts = arbitrationCounts(state); const plan = ensurePlan(state);
  return {
    act: plan.act || 'fuse', chapter: plan.chapter || 1,
    planBeats: (plan.beats || []).map(b => ({ id: b.id, title: b.title, done: !!b.done })),
    director: sr.directorBible ? { name: sr.directorBible.name, style: sr.directorBible.style } : null,
    arbitration: { counts, recent: sr.arbitrations.slice(-12) },
    preludeDays: sr.prelude ? sr.prelude.days : 0
  };
}
module.exports = { ensure, init, arbitrate, arbitrationCounts, initPrelude, preludeFor, enrichCards, cardTextFor, characterVoiceFor, initDirectorBible, directorBibleFor, directorStyleNote, initPlan, ensurePlan, completeBeat, setPlan, observe, publicView, VOICE_BIBLE, CONTRADICTIONS, DIRECTOR_BIBLES, bibleFor };
