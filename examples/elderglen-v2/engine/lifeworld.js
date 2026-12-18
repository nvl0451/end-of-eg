// Living world: the village moves on its own every turn, whether or not the player does anything.
// NPC agendas (the Lord's writ, the Lady's intrigue, Igan's brawl, Mira's errand, Elyra's forest call,
// Bram's lock-up), town rumours and the culprit's own proactive moves fire on a deterministic seeded schedule.
// Worlds produce events, mood changes, openings/diversions and organic hints — never an explicit checklist.
'use strict';
const RNG = require('./rng.js');
const D = require('./deduction.js');

const OFFSET_KEYS = ['lord', 'lady', 'igan', 'mira', 'elyra', 'bram'];
function ensure(state) {
  if (!state.lifeworld) state.lifeworld = { fired: [], news: [], diversionTurn: null, targetMood: {}, moodUntil: {}, flags: {}, offsets: null, seed: null };
  const w = state.lifeworld; if (!Array.isArray(w.fired)) w.fired = []; if (!Array.isArray(w.news)) w.news = []; if (!w.targetMood) w.targetMood = {}; if (!w.moodUntil) w.moodUntil = {}; if (!w.flags) w.flags = {};
  const seed = (state.meta && state.meta.seed) || 1;
  if (!w.offsets || w.seed !== seed) {
    w.seed = seed; w.offsets = {};
    const r = RNG.rngFor(seed, 'lifeworld', 'offsets');
    for (const k of OFFSET_KEYS) w.offsets[k] = Math.floor(r() * 3); // 0..2 turns of variation
  }
  return w;
}
function mk(kind, text, extra) { return { type: 'WORLD', actor: 'system', targets: [], location: (extra && extra.location) || 'village_square', payload: Object.assign({ kind, text }, extra || {}), visualCue: null }; }
function addNews(state, evt) { const w = ensure(state); w.news.push({ turn: state.meta && state.meta.turn || 0, kind: evt.payload.kind, text: evt.payload.text }); if (w.news.length > 10) w.news.shift(); D.addNote(state, evt.payload.text, { source: 'world', keywords: D.significant(evt.payload.text).slice(0, 8) }); }

function played(state, key) { const w = ensure(state); if (w.fired.includes(key)) return true; return false; }
function fire(state, key, evt, effects) {
  const w = ensure(state); if (w.fired.includes(key)) return null;
  w.fired.push(key); addNews(state, evt); if (effects) try { effects(w); } catch { /* ignore */ } return evt;
}
// every fired living-world beat is the soft story taking precedence over the routine simulation; mark it in the ledger
function fireArb(state, key, evt) {
  try { const SR = require('./showrunner.js'); const arb = SR.arbitrate(state, 'story', 'living-world beat fired: ' + key, (evt && evt.payload && evt.payload.text) || ''); if (arb) require('./world.js').appendEvent(state, arb); } catch { /* ignore */ }
}
function mood(w, id, mood, untilTurn) { w.targetMood[id] = mood; w.moodUntil[id] = untilTurn; }

// The culprit also acts unprompted (not only when pressure rises): plant, spin, lean on people, test the room.
function killerProactive(state, turn, events) {
  const w = ensure(state); const kid = (state.truth && state.truth.killer_id); const k = state.characters && state.characters[kid];
  if (!k || k.status !== 'alive' || (state.flags && state.flags.killerFled)) return;
  const due = [5, 11, 17]; const idx = due.findIndex(t => turn >= t + (w.offsets.bram || 0));
  if (idx < 0 || played(state, 'killer_move_' + idx)) return;
  try {
    const CP = require('./counterplay.js');
    const evs = [];
    // prefer something that creates real risk: plant a decoy, silence an unsecured witness, or buy local tongues
    const cw = CP.ensure(state);
    const plant = CP.plantClue(state, cw, evs);
    if (!plant) {
      const targetW = CP.unsecuredKnownWitness && CP.unsecuredKnownWitness(state, cw);
      if (targetW) CP.silenceWitness(state, cw, targetW, evs, 'a quiet visit');
    }
    if (!evs.length) {
      // fall back to a planted whisper: the culprit makes sure the wrong story is already circulating
      const txt = 'A door closes softly somewhere in the village; by morning a new version of the night is already making the rounds.';
      evs.push(mk('COUNTER_TELL', txt, { kind: 'rumour', location: k.location }));
    }
    const worldEvt = fire(state, 'killer_move_' + idx, mk('WORLD', 'While the village argues, someone uses the noise to tidy their own trail.', { kind: 'killer_move', location: k.location }), null);
    if (worldEvt) events.push(worldEvt);
    for (const e of evs) events.push(e);
  } catch { /* ignore */ }
}

function tick(state, turn) {
  const w = ensure(state); const events = [];
  // expire old moods/diversions (this runs after the turn's player actions)
  for (const id of Object.keys(w.moodUntil)) if ((w.moodUntil[id] || 0) < turn) { delete w.targetMood[id]; delete w.moodUntil[id]; }
  if (w.diversionTurn && w.diversionTurn < turn) w.diversionTurn = null;
  const next = turn + 1; const off = w.offsets;
  // --- Mira's errand: she gets out from under Bram's eye for a day ---
  if (turn >= 3 + off.mira && !played(state, 'mira_errand')) {
    const e = fire(state, 'mira_errand', mk('WORLD', 'Mira takes her basket and slips out of the Ram toward the market stalls — away from Bram\'s watch for once.', { kind: 'mira_errand', location: 'village_square' }), null);
    mood(w, 'mira', 'open', next);
    try { state.scheduled = state.scheduled || []; state.scheduled.push({ npc: 'mira', location: 'village_square', dueTurn: next, reason: 'errand' }); } catch { /* ignore */ }
    if (e) { events.push(e); fireArb(state, 'mira_errand', e); }
  }
  // --- the Lord's writ: law and order pressure the Ram ---
  if (turn >= 4 + off.lord && !played(state, 'lord_writ')) {
    const e = mk('WORLD', 'The Lord\'s writ is posted on the Gilded Ram: taxes and deeds are to be accounted for by dusk. Guards loiter in the square, asking who has been asking questions.', { kind: 'lord_writ', location: 'village_square' });
    if (fire(state, 'lord_writ', e, w2 => { w2.flags.lordWrit = true; })) {
      w.flags.lordWrit = true; mood(w, 'bram', 'tense', next); mood(w, 'lord_harmon', 'open', next);
      events.push(e); fireArb(state, 'lord_writ', e);
    }
  }
  // --- the Lady's intrigue: letters and whispers ---
  if (turn >= 5 + off.lady && !played(state, 'lady_intrigue')) {
    const e = mk('WORLD', 'A sealed note changes hands in the shadow of the keep wall. Lady Harmon\'s people are quietly asking who in the village knows what about the dead.', { kind: 'lady_intrigue', location: 'lord_castle' });
    if (fire(state, 'lady_intrigue', e, w2 => { w2.flags.ladyIntrigue = true; })) {
      mood(w, 'lady_harmon', 'open', next); mood(w, 'lord_harmon', 'tense', next);
      D.addNote(state, 'A sealed note from the keep is in circulation; Lady Harmon is collecting leverage.', { source: 'world', keywords: ['letter', 'note', 'lady', 'secrets', 'keep'] });
      events.push(e); fireArb(state, 'lady_intrigue', e);
    }
  }
  // --- Igan's brawl at the Ram: a public diversion ---
  if (turn >= 6 + off.igan && !played(state, 'igan_brawl')) {
    const e = mk('WORLD', 'A crash and raised voices from the Ram: Igan has Bram by the apron over Mira and a spilled cup. Half the village crowds the doorway to watch the pair of them.', { kind: 'igan_brawl', location: 'tavern' });
    if (fire(state, 'igan_brawl', e, w2 => { w2.diversionTurn = next; })) {
      w.diversionTurn = next; mood(w, 'bram', 'tense', next); mood(w, 'igan', 'open', next);
      D.addNote(state, 'Igan and Bram came to blows in the Ram over Mira; the whole street was watching them, not their neighbours.', { source: 'world', keywords: ['brawl', 'fight', 'igan', 'bram', 'mira', 'tavern'] });
      events.push(e); fireArb(state, 'igan_brawl', e);
    }
  }
  // --- Elyra goes to the forest: the ward thins ---
  if (turn >= 5 + off.elyra && !played(state, 'elyra_forest')) {
    const e = mk('WORLD', 'Elyra takes her basket into the forest edge at dusk; the ward-lines around her hut thin while she is away.', { kind: 'elyra_forest', location: 'forest' });
    if (fire(state, 'elyra_forest', e, w2 => { w2.flags.elyraAway = true; })) {
      w.flags.elyraAway = true; mood(w, 'elyra', 'open', next);
      try { state.scheduled = state.scheduled || []; state.scheduled.push({ npc: 'elyra', location: 'forest', dueTurn: next, reason: 'gathering herbs' }); } catch { /* ignore */ }
      events.push(e); fireArb(state, 'elyra_forest', e);
    }
  }
  // --- Bram locks up early ---
  if (turn >= 8 + off.bram && !played(state, 'bram_lockup')) {
    const e = mk('WORLD', 'Bram bolts the taproom an hour early and drags a keg across the cellar hatch; the regulars shuffle out into the square, grumbling about what he is hiding now.', { kind: 'bram_lockup', location: 'tavern' });
    if (fire(state, 'bram_lockup', e, () => {})) {
      mood(w, 'bram', 'tense', next);
      D.addNote(state, 'Bram barred the taproom early and dragged a keg over the cellar hatch.', { source: 'world', keywords: ['bram', 'tavern', 'cellar', 'hatch', 'barred'] });
      events.push(e); fireArb(state, 'bram_lockup', e);
    }
  }
  // --- market day / fishwife gossip: another organic hint ---
  if (turn >= 3 && !played(state, 'market_news')) {
    const e = mk('WORLD', 'Market day: a fishwife swears she saw a lantern cross the square after midnight, and the crowd trades a dozen versions of the same night.', { kind: 'market_news', location: 'village_square' });
    if (fire(state, 'market_news', e, () => {})) {
      mood(w, 'mira', 'open', next);
      D.addNote(state, 'Market talk: a lantern crossed the square after midnight, and someone was washing up in a hurry before dawn.', { source: 'world', keywords: ['lantern', 'square', 'midnight', 'washed', 'hurry', 'dawn'] });
      events.push(e); fireArb(state, 'market_news', e);
    }
  }
  // --- the culprit acts proactively even if the player has done nothing ---
  killerProactive(state, turn, events);
  // keep news bounded
  if (w.news.length > 10) w.news.splice(0, w.news.length - 10);
  return { events };
}

function publicView(state) {
  const w = ensure(state);
  return { news: w.news.slice(-6).map(n => ({ turn: n.turn, kind: n.kind, text: n.text })), diversion: w.diversionTurn ? { turn: w.diversionTurn } : null, moods: { ...w.targetMood }, flags: { ...w.flags } };
}
module.exports = { ensure, tick, publicView, killerProactive };
