// Story core integration (S3/S4): the deterministic case constellation from story-core drives truth/clues/gates/
// witnesses/omens inside the kernel, with the story-runtime reference referee executing the rules. The existing
// engine systems (agent turns, plans, items, combat, Director) stay intact; this layer adds the generated case,
// access gates, space-scoped clue searching, evidence presentation, witness breaking, omens and story verdicts.
'use strict';
const path = require('node:path');
const SC = require(path.join(__dirname, '..', 'public', 'scene', 'story-core.js'));
const RT = require(path.join(__dirname, '..', 'public', 'scene', 'story-runtime.js'));
const CP = require('./counterplay.js');

const CORE_IDS = ['lord_harmon', 'lady_harmon', 'elyra', 'igan', 'bram', 'mira'];
const FAVOR_WHAT = { elyra: 'return_charm', lord_harmon: 'service', guard_viper: 'report', rebel_rogue: 'pledge', guard_cobra: 'report' };
const GATE_SPACE_BY_LOC = { herbalist_shack: 'hut_in', lord_castle: 'castle_in', forest: 'forest' };
const GATE_ORDER = {
  hut_in: ['offering', 'invite', 'night', 'token', 'stealth'],
  castle_in: ['report', 'service', 'summons', 'lady_invite', 'disguise'],
  forest: ['daylight', 'elyra_token']
};
const ITEM_LABEL = { forest_herb: 'night-blooming herbs', rowan_twig: 'a rowan twig', spy_cloak: "a spy's cloak" };

function clone(o) { return JSON.parse(JSON.stringify(o)); }

// Build the story case and its engine-facing clue/truth records for a fresh world skeleton.
function buildWorldStory(seed, config = {}) {
  const cs = SC.generateCase(seed);
  const run = RT.createRun(seed, { case: cs, difficulty: config.difficulty });
  const truthMask = clone(cs.truth.victim);
  // the public murder site and the story-core case site must agree (opening, chapter title, journal, Start Agent)
  if (cs.murder && cs.murder.placeLabel) truthMask.found_at = cs.murder.placeLabel;
  const truth = {
    killer_id: cs.truth.killer, motive: cs.truth.motive, method: cs.truth.method.label,
    frame: cs.truth.frame, mask: truthMask
  };
  const clues = cs.clues.map(c => ({
    id: c.id, category: c.category, location: c.location, holder: c.sourceHolder || null,
    definitive: !!c.definitive, found: false,
    fragment: c.text.fragment, detail: c.text.detail, implicates: (c.implicates || []).slice(),
    // S3 passport fields (space-scoped search, physical carrier, layer hook)
    space: c.space, place: c.place, placeLabel: c.placeLabel, physical: clone(c.physical || {}), state: 'intact',
    discovery: (c.discovery || ['search']).slice(), layerHook: c.layerHook || null,
    frameLead: !!c.frameLead, sourceOf: c.sourceOf || null, sourceHolder: c.sourceHolder || null,
    text: { fragment: c.text.fragment, detail: c.text.detail }
  }));
  return { cs, run, truth, clues };
}

function story(state) {
  if (!state.story) {
    const w = buildWorldStory(state.meta.seed, state.config || {});
    state.case = state.case || w.cs; state.story = w.run;
  }
  return state.story;
}
function caseOf(state) {
  story(state);
  return state.case || (state.case = state.story.case);
}
function nameOf(state, id) {
  const c = state.characters[id] || state.offscreen[id];
  if (c && c.name) return c.name;
  const cs = caseOf(state); const sh = cs.cast && cs.cast[id]; const ex = cs.extras && cs.extras[id];
  return (sh && sh.name) || (ex && ex.name) || id;
}
function narratorName(cs, id) {
  const sh = cs.cast && cs.cast[id]; const ex = cs.extras && cs.extras[id];
  return (sh && sh.name) || (ex && ex.name) || id;
}
function timeOfState(state) { return state.visual && state.visual.timeOfDay === 'night' ? 'night' : 'day'; }

// ---- synchronisation between the engine world state and the story-runtime run ----
function syncRunFromState(state) {
  const run = story(state);
  const found = [];
  for (const c of state.clues) if (c.found) { found.push(c.id); if (run.case.clues) { /* keep case clue state aligned lazily */ } }
  run.cluesFound = found;
  if (state.case && state.case.omenClue) run.omenFound = !!state.case.omenClue.found || !!run.omenFound;
  // reflect engine relationships (trust / favour / payments / threats) in the story run
  for (const id of Object.keys(state.characters || {})) {
    const ch = state.characters[id]; if (!ch || ch.role === 'player') continue;
    const t = ch.affect && Number.isFinite(ch.affect.trust) ? ch.affect.trust : 0;
    if (t > 0) run.trust[id] = Math.max(run.trust[id] || 0, Math.min(1, Math.round(t * 100) / 100));
  }
  return run;
}
function snap(state) {
  const run = story(state);
  return {
    witness: Object.keys(run.witnessBroken), broken: Object.keys(run.broken), cleared: Object.keys(run.cleared),
    confession: !!run.confession, omen: !!run.omenFound, gates: Object.keys(run.gatesOpen), verdict: run.verdict, heat: run.heat
  };
}
function syncClueState(state, beforeFound) {
  const run = story(state), cs = caseOf(state);
  for (const id of run.cluesFound) {
    const c = state.clues.find(x => x.id === id);
    if (c) { c.found = true; if (c.state === 'intact') c.state = 'found'; if (c.physical) c.physical.state = 'found'; }
    const sc = cs.clues && cs.clues.find(x => x.id === id); if (sc) { sc.state = 'found'; sc.discovered = true; }
    if (beforeFound && !beforeFound.includes(id)) {
      // discovered through the story layer (e.g. errand/omen flow): emit a standard clue event
      if (state.meta && state.meta.storyEventSink) state.meta.storyEventSink({ type: 'CLUE_FOUND', actor: 'player', location: state.player.location, payload: { clueId: id, fragment: (c && c.fragment) || (sc && sc.text && sc.text.fragment) || id, source: 'search' }, visualCue: { type: 'CLUE', clueId: id } });
    }
  }
  if (run.omenFound && state.case && state.case.omenClue) state.case.omenClue.found = true;
}

// Diff story state before/after an action into engine events (witness breaks, confession, omen, gate, verdict).
function diffEvents(state, before) {
  const run = story(state), cs = caseOf(state), out = [];
  const loc = state.player.location;
  const locOf = id => { const c = state.characters[id] || state.offscreen[id]; return (c && c.location) || loc; };
  for (const id of Object.keys(run.cleared).filter(x => run.cleared[x])) if (!before.cleared.includes(id)) {
    out.push({ type: 'CLEARED', actor: id, location: locOf(id), payload: { npc: id, name: nameOf(state, id) }, visualCue: { type: 'CLEARED', actor: id } });
  }
  for (const id of Object.keys(run.broken).filter(x => run.broken[x] === 'source')) if (!before.broken.includes(id)) {
    const a = RT.ask(run, id);
    out.push({ type: 'SOURCE_SPEAKS', actor: id, location: locOf(id), payload: { npc: id, name: nameOf(state, id), text: a.text }, visualCue: { type: 'SOURCE_SPEAKS', actor: id } });
  }
  for (const id of Object.keys(run.witnessBroken).filter(x => run.witnessBroken[x])) if (!before.witness.includes(id)) {
    const a = RT.ask(run, id);
    out.push({ type: 'WITNESS_SPEAKS', actor: id, location: locOf(id), payload: { npc: id, name: nameOf(state, id), text: a.text }, visualCue: { type: 'WITNESS_SPEAKS', actor: id } });
  }
  if (run.confession && !before.confession) {
    const k = cs.truth.killer, a = RT.ask(run, k);
    state.flags.truthTold = true; state.progress.truthTold = true;
    out.push({ type: 'CONFESSION', actor: k, location: locOf(k), payload: { npc: k, name: nameOf(state, k), text: a.text }, visualCue: { type: 'CONFESS', actor: k } });
  }
  if (run.omenFound && !before.omen) {
    const oc = cs.omenClue;
    if (oc) { oc.found = true; oc.state = 'found'; }
    out.push({ type: 'OMEN_READ', actor: 'player', location: loc, payload: { place: oc.placeLabel, fragment: oc.text.fragment, detail: oc.text.detail }, visualCue: { type: 'OMEN', place: oc.placeLabel } });
  }
  for (const g of Object.keys(run.gatesOpen)) if (!before.gates.includes(g)) {
    out.push({ type: 'GATE_OPEN', actor: 'player', location: GATE_LOCATION[g] || loc, payload: { gate: g, method: run.gatesOpen[g], label: gateLabel(state, g) }, visualCue: { type: 'GATE_OPEN', gate: g } });
  }
  if (Number(run.heat) !== Number(before.heat)) {
    out.push({ type: 'HEAT', actor: 'player', location: loc, payload: { heat: run.heat, delta: Math.round((run.heat - before.heat) * 100) / 100 }, visibility: 'private:player' });
  }
  if (run.verdict && !before.verdict) {
    if (run.verdict === 'unsolved') state.pendingEnding = state.pendingEnding || { reason: run.reason || 'unsolved', text: endingText(state) };
    out.push({ type: 'STORY_VERDICT', actor: 'system', location: loc, payload: { verdict: run.verdict, reason: run.reason, text: endingText(state) }, visualCue: { type: run.verdict === 'solved' ? 'SOLVED' : 'FAILED' } });
  }
  return out;
}
const GATE_LOCATION = { hut_in: 'herbalist_shack', castle_in: 'lord_castle', forest: 'forest' };
function gateLabel(state, g) { const gate = caseOf(state).gates[g]; return gate ? (gate.space === 'hut_in' ? "Elyra's ward" : gate.space === 'castle_in' ? 'the keep gate' : 'the forest road') : g; }

function endingText(state) {
  const run = story(state), cs = caseOf(state), killer = RT && cs.truth ? narratorName(cs, cs.truth.killer) : 'the killer';
  if (run.verdict === 'solved') return run.reason === 'confession_and_evidence' ? `${killer} confessed before the whole village — the evidence sealed it.` : `${killer} is taken for the murder of ${cs.truth.victim.alias}.`;
  if (run.reason === 'time') return 'Dawn breaks and the trail goes cold. The killer walks free.';
  if (run.reason === 'exposed') return 'You pushed too hard and too loud. The village closes ranks and drives you out.';
  if (run.reason === 'false_accusations') return 'You accused the wrong people once too often. Nobody believes you now.';
  return 'The case goes cold.';
}

// Called at the start of each engine turn: align the story clock with the engine day slot.
function onTurnStart(state, slot) {
  const run = story(state);
  run.time = slot === 'night' ? 'night' : 'day';
  run.turn = state.meta.turn;
  syncRunFromState(state);
}

// ---- queries used by commit / rules ----
function currentGateSpace(state) { return GATE_SPACE_BY_LOC[state.player.location] || null; }
// Which story space is searched when the player searches `loc`? (null = no space filter: gate is open or open ground)
function searchSpaceFilter(state, loc) {
  const run = story(state);
  if (loc === 'herbalist_shack') return run.gatesOpen.hut_in ? null : 'hut_ext';
  if (loc === 'lord_castle') return run.gatesOpen.castle_in ? null : 'castle_ext';
  return null;
}
function searchAccessible(state, clue, loc) {
  const run = story(state);
  const filter = searchSpaceFilter(state, loc);
  if (filter && clue.space && clue.space !== filter) return false;
  if (clue.space && clue.space !== 'tavern_in' && clue.space !== 'square' && clue.space !== 'stables_in' && !RT.isAccessible(run, clue.space, run.time)) return false;
  return true;
}
function afterSearch(state) {
  // called after player SEARCH found clues (state.clues already marked): sync + witness breaking
  const run = syncRunFromState(state);
  RT.checkBreaking(run, null);
  return snap(state);
}
function gateHint(state, space, m) {
  const run = syncRunFromState(state), cs = caseOf(state);
  const av = RT.gateMethodAvailable(run, space, m);
  if (av.ok) return { ok: true, text: '' };
  const r = m.requires || {};
  if (av.why === 'trust') return { ok: false, why: av.why, text: `Needs ${narratorName(cs, r.npc)}'s trust ≥ ${r.trust} (now ${(run.trust[r.npc] || 0).toFixed(2)}).` };
  if (av.why === 'standing') return { ok: false, why: av.why, text: `Needs village standing ≥ ${r.standing} (report evidence to the captain).` };
  if (av.why === 'favor') return { ok: false, why: av.why, text: `Needs a favour from ${narratorName(cs, r.npc)} (${r.favor}).` };
  if (av.why === 'item') return { ok: false, why: av.why, text: `Needs ${ITEM_LABEL[r.item] || r.item}.` };
  if (av.why === 'layer') return { ok: false, why: av.why, text: 'Needs a hidden thread no one has spoken of yet.' };
  if (av.why === 'time') return { ok: false, why: av.why, text: `Needs ${r.timeOfDay === 'day' ? 'daylight' : 'night'}.` };
  return { ok: false, why: av.why || 'unavailable', text: 'There is no gate here.' };
}

// Prep a gate method the way the story-mode UI does (bring the herb, swear the favour, earn trust, report a lead).
function prepGate(state, space, m) {
  const run = syncRunFromState(state), cs = caseOf(state), r = m.requires || {}, notes = [];
  if (r.item && !run.items[r.item]) {
    if (r.item === 'spy_cloak' && run.coins < 6) RT.acquire(run, 'coin');
    const got = RT.acquire(run, r.item);
    if (got.ok) notes.push(r.item === 'spy_cloak' ? "You buy a spy's cloak." : r.item === 'forest_herb' ? 'You gather night-blooming herbs at the forest edge.' : r.item === 'rowan_twig' ? "You cut a rowan twig at the forest's edge." : 'You get ' + r.item + '.');
  }
  if (m.id === 'report' && !run.favor['guard_cobra:report']) {
    const rep = RT.reportToCaptain(run);
    if (rep.ok) notes.push('You lay your findings before the captain.');
  }
  if (r.favor && !run.favor[r.npc + ':' + r.favor] && r.npc !== 'guard_cobra') {
    RT.doFavor(run, r.npc, r.favor); notes.push(`You do ${narratorName(cs, r.npc)} a favour.`);
  }
  if (r.trust != null) {
    let guard = 0;
    while ((run.trust[r.npc] || 0) < r.trust && guard++ < 8) RT.socialize(run, r.npc, 1);
    if (guard) notes.push(`You spend time with ${narratorName(cs, r.npc)} and earn their trust.`);
  }
  if (r.timeOfDay === 'day' && run.time !== 'day') { RT.setTime(run, 'day'); notes.push('You wait for daylight.'); }
  if (r.timeOfDay === 'night' && run.time !== 'night') { RT.setTime(run, 'night'); notes.push('You come back after dusk.'); }
  return notes;
}

// Player gate attempt. method optional → tries the authored methods in order, prepping what can be prepped.
function attemptGate(state, space, method) {
  const run = syncRunFromState(state), cs = caseOf(state);
  run.time = timeOfState(state);
  if (!space) space = currentGateSpace(state);
  if (!space) return { ok: false, why: 'no_gate', text: 'There is no sealed way here.' };
  const gate = cs.gates[space]; if (!gate) return { ok: false, why: 'no_gate' };
  if (gate.location !== state.player.location) return { ok: false, why: 'wrong_place', text: 'You are not there.' };
  if (run.gatesOpen[space]) return { ok: true, already: true, space, method: run.gatesOpen[space] };
  if (run.verdict) return { ok: false, why: 'ended', text: 'The case is over.' };
  // A wanted stranger does not talk his way past the keep gate on a manhunt: the guard holds the barred gate.
  if (space === 'castle_in') {
    try {
      const W = require('./watch.js');
      const wanted = ((state.legal && state.legal.warrants) || []).some(w => w.status === 'open');
      if (wanted && W.isAlert(state, state.meta && state.meta.turn)) {
        return { ok: false, why: 'barred', space, text: 'The gate guard will not open the Black Keep to a wanted stranger — the gate stays barred while the watch is hunting you.' };
      }
    } catch { /* ignore */ }
  }
  const tryMethod = (mid) => {
    const m = gate.methods.find(x => x.id === mid); if (!m) return null;
    const notes = prepGate(state, space, m);
    const res = RT.tryGate(run, space, mid);
    return { m, notes, res };
  };
  if (method) {
    const out = tryMethod(method);
    if (!out) return { ok: false, why: 'no_method', text: 'No such way in.' };
    if (out.res.ok) return { ok: true, space, method, notes: out.notes, text: `The way is open (${out.m.label}).` };
    if (out.res.why === 'check_failed') return { ok: false, why: 'check_failed', roll: out.res.roll, notes: out.notes, text: `The attempt fails (d100 ${out.res.roll}). Someone saw you — heat rises.` };
    const hint = gateHint(state, space, out.m);
    return { ok: false, why: out.res.why, text: hint.text || 'The way stays shut.' };
  }
  // auto: try methods in authored preference order
  const order = (GATE_ORDER[space] || gate.methods.map(m => m.id)).filter(id => gate.methods.some(m => m.id === id));
  for (const id of order) {
    const out = tryMethod(id);
    if (out && out.res.ok) return { ok: true, space, method: id, notes: out.notes, text: `The way is open (${out.m.label}).` };
    if (out && out.res.why === 'check_failed') return { ok: false, why: 'check_failed', roll: out.res.roll, notes: out.notes, text: `The attempt fails (d100 ${out.res.roll}). Heat rises.` };
    if (run.verdict) break;
  }
  return { ok: false, why: 'unavailable', text: 'None of the ways in will open yet — you need a lead, a favour or a friend.' };
}

// Player errands: herbs/twig/cloak/coin/report/wait (same set as story mode).
function runErrand(state, kind, opts = {}) {
  const run = syncRunFromState(state), r = String(kind || '').toLowerCase();
  if (run.verdict) return { ok: false, why: 'ended', text: 'The case is over.' };
  if (r === 'wait' || r === 'dawn' || r === 'dusk' || r === 'day' || r === 'night') {
    const until = String((opts && opts.until) || '').toLowerCase();
    const askedDay = r === 'day' || r === 'dawn' || until === 'day';
    const askedNight = r === 'night' || r === 'dusk' || until === 'night';
    // explicit direction wins: "wait for daylight" while it is already day stays day instead of flipping to night
    let target;
    if (askedDay && !askedNight) target = 'day';
    else if (askedNight && !askedDay) target = 'night';
    else target = run.time === 'night' ? 'day' : 'night';
    RT.setTime(run, target);
    if (state.visual) state.visual.timeOfDay = target === 'night' ? 'night' : 'morning';
    // keep the day clock in step with the time skip so the next turn starts in the right slot
    if (state.clocks && state.clocks.dawn) { const dc = state.clocks.dawn; dc.value = target === 'night' ? Math.max(0, Math.min(dc.max, 8)) : 0; }
    return { ok: true, kind: 'wait', time: run.time, text: `Time passes — it is now ${run.time}.` };
  }
  if (r === 'report') {
    const res = RT.reportToCaptain(run);
    if (!res.ok) return { ok: false, why: res.why, text: 'The captain wants a real lead first — find at least one solid clue.' };
    return { ok: true, kind: 'report', text: 'You lay your findings before the captain. Your standing rises.' };
  }
  if (['forest_herb', 'rowan_twig', 'spy_cloak', 'coin'].includes(r)) {
    const res = RT.acquire(run, r);
    if (!res.ok) return { ok: false, why: res.why || 'failed', text: r === 'spy_cloak' ? 'The theft goes wrong — someone saw you. Heat rises.' : 'It does not work.' };
    if (res.already) return { ok: true, already: true, kind: r, text: 'You already have that.' };
    const texts = { forest_herb: 'You gather night-blooming herbs at the forest edge.', rowan_twig: "You cut a rowan twig at the forest's edge.", spy_cloak: res.via === 'paid' ? "A spy's cloak changes hands — six coins lighter." : "Your fingers find a spy's cloak in the dark.", coin: 'You take a shift for coin. (+4 coins)' };
    return { ok: true, kind: r, via: res.via || null, text: texts[r] };
  }
  return { ok: false, why: 'unknown_errand', text: 'Unknown errand.' };
}

// Player social actions mapped onto the story referee (in addition to the engine's own affect/check mechanics).
function storySocial(state, targetId, act, args = {}) {
  const run = syncRunFromState(state), cs = caseOf(state);
  if (!cs.cast[targetId] && !cs.extras[targetId]) return { ok: false, why: 'unknown_npc' };
  act = String(act || '').toLowerCase();
  if (act === 'socialize' || act === 'chat' || act === 'befriend') { RT.socialize(run, targetId, 1); return { ok: true, act, trust: run.trust[targetId] || 0 }; }
  if (act === 'favor' || act === 'favour') {
    const what = (args.what && String(args.what)) || (FAVOR_WHAT[targetId] || 'help');
    RT.doFavor(run, targetId, what); return { ok: true, act, what };
  }
  if (act === 'pay') {
    const coins = Math.max(1, Math.min(12, Math.round(Number(args.coins) || 4)));
    if (run.coins < coins) return { ok: false, why: 'no_coins', text: `You need ${coins} coins (you have ${run.coins}).` };
    RT.pay(run, targetId, coins); return { ok: true, act, coins, left: run.coins };
  }
  if (act === 'threaten') { RT.threaten(run, targetId); return { ok: true, act, heat: run.heat }; }
  if (act === 'ask' || act === 'question') { const a = RT.ask(run, targetId, args.topic ? String(args.topic) : undefined); return { ok: true, act, text: a.text, knows: a.knows }; }
  if (act === 'present') {
    const clueId = String(args.clueId || args.clue || ''); if (!clueId) return { ok: false, why: 'no_evidence' };
    const lc = (state.clues || []).find(c => c.id === clueId); if (lc && (lc.state === 'destroyed' || lc.lost)) return { ok: false, why: 'lost', text: 'That evidence was destroyed before it could be secured.' };
    const res = RT.present(run, targetId, clueId);
    if (!res.ok) return { ok: false, why: res.why, text: 'You do not have that to show.' };
    return { ok: true, act, presented: res.presented };
  }
  return { ok: false, why: 'unknown_act' };
}

function readOmen(state) {
  const run = syncRunFromState(state);
  run.time = timeOfState(state);
  const res = RT.readOmen(run, { loc: state.player.location });
  if (res.ok) return Object.assign({ ok: true }, res.already ? { already: true, text: 'You have already read the omen.' } : {});
  const hints = { no_omen: 'No omen lingers in this case.', other_place: 'The signs are not here.', blocked: 'The place where the omen lingers is barred to you for now.', no_lore: "You do not know how to read it yet — earn Elyra's trust (or carry the forest's bond)." };
  return { ok: false, why: res.why, text: hints[res.why] || 'Nothing answers.' };
}

function accuse(state, targetId) {
  const run = syncRunFromState(state);
  const before = snap(state);
  // a complete interpreted theory (all three insights + standing witness) replaces the old raw-clue count gate
  try { const D = require('./deduction.js'); if (D.theoryComplete(state, targetId) && (run.rules.accuseThreshold || 4) > 3) run.rules.accuseThreshold = 3; } catch { /* ignore */ }
  const res = RT.accuse(run, targetId);
  return { res, before };
}
function markSolved(state) {
  const cs = caseOf(state), killer = cs.truth.killer, ch = state.characters[killer];
  if (ch) { ch.status = 'arrested'; ch.mode = 'calm'; ch.hidden = false; }
  state.flags.murderSolved = true;
  if (state.progress) state.progress.murderSolved = true;
}
function onNpcConfess(state, actorId) {
  if (actorId !== caseOf(state).truth.killer) return;
  const run = syncRunFromState(state);
  run.confession = true; run.truthTold = true; run.broken[actorId] = 'confession';
  state.flags.truthTold = true; state.progress.truthTold = true;
}

// Called after all player/character tools for a turn have been committed: turn-based story checks & endings.
function afterTurn(state, turn) {
  const run = syncRunFromState(state);
  run.turn = turn;
  const cs = caseOf(state);
  // Direct evidence manipulated by tests/Director (found flags) still clears the frame / breaks evidence witnesses.
  RT.checkBreaking(run, null);
  // Act I verdict does NOT end the story: solving the murder lights the fuse of Act II — The Blast.
  if (run.verdict === 'unsolved' && !state.pendingEnding) state.pendingEnding = { reason: run.reason || 'unsolved', text: endingText(state) };
  const solvedNow = run.verdict === 'solved' || state.progress.murderSolved;
  const blast = state.blast || null;
  if (solvedNow && (!blast || (!blast.active && !blast.outcome)) && !state.pendingEnding) {
    try {
      const Blast = require('./blast.js');
      const out = Blast.ignite(state, 'solved');
      const W = require('./world.js');
      for (const evt of (out.events || [])) W.appendEvent(state, evt);
      if (out.events && out.events.length) { state.pendingBlastCues = (out.events || []).map(e => e.visualCue).filter(Boolean); }
    } catch (e) { state.bootWarnings = (state.bootWarnings || []).concat('blast ignite failed: ' + String(e && e.message || e).slice(0, 120)); }
  }
  if (turn >= run.maxTurns && !state.pendingEnding && state.meta.phase === 'playing') state.pendingEnding = { reason: 'time', text: endingText(state) };
  // keep engine truth in sync with Start Agent SET_MYSTERY edits
  if (state.truth && cs.truth) {
    cs.truth.motive = state.truth.motive || cs.truth.motive;
    cs.truth.method = { kind: cs.truth.method && cs.truth.method.kind || 'blade', label: state.truth.method || (cs.truth.method && cs.truth.method.label) || '' };
    if (state.truth.frame && cs.truth.frame !== state.truth.frame) cs.truth.frame = state.truth.frame;
    if (state.truth.mask) cs.truth.victim = Object.assign({}, cs.truth.victim, state.truth.mask);
  }
  return run;
}

// Sync Start Agent modifications of the mystery/clue text back into the story case/run.
function syncMysteryToStory(state) {
  const cs = caseOf(state); if (!cs || !state.truth) return;
  cs.truth.motive = state.truth.motive || cs.truth.motive;
  if (state.truth.method) cs.truth.method = { kind: (cs.truth.method && cs.truth.method.kind) || 'blade', label: state.truth.method };
  cs.truth.frame = state.truth.frame;
  if (state.truth.mask) cs.truth.victim = Object.assign({}, cs.truth.victim, state.truth.mask);
  for (const c of state.clues) { const sc = cs.clues.find(x => x.id === c.id); if (sc) { sc.text = { fragment: c.fragment, detail: c.detail }; sc.implicates = (c.implicates || []).slice(); } }
}
function syncClueTextToStory(state) { syncMysteryToStory(state); }

// Public (player-visible) story state for publicView: gates & methods with hints, witness/omen progress, verdict.
function publicStory(state) {
  const run = story(state), cs = caseOf(state);
  const gateView = (space) => {
    const g = cs.gates[space]; if (!g) return null;
    return {
      id: space, location: g.location, open: !!run.gatesOpen[space], openedBy: run.gatesOpen[space] || null, lock: g.lock || null, refuse: g.refuse || null,
      methods: g.methods.map(m => { const h = gateHint(state, space, m); return { id: m.id, kind: m.kind, label: m.label, available: h.ok, why: h.why || null, hint: h.text }; })
    };
  };
  const gates = {
    hut_in: gateView('hut_in'), castle_in: gateView('castle_in'),
    forest: { id: 'forest', location: 'forest', open: RT.isAccessible(run, 'forest', run.time), night: run.time === 'night', methods: gateView('forest').methods }
  };
  const witnessSaid = [];
  for (const w of [cs.witness, cs.witness2]) if (w && run.witnessBroken[w.who]) witnessSaid.push({ id: w.who, name: narratorName(cs, w.who), text: 'I saw ' + w.saw + '.' });
  const oc = cs.omenClue;
  const loreOk = (run.trust.elyra || 0) >= 0.25 || run.gatesOpen.forest === 'forest_bond' || !!run.omenReader;
  return {
    difficulty: run.difficulty || 'standard', time: run.time, turn: run.turn, maxTurns: run.maxTurns,
    verdict: run.verdict, reason: run.reason, text: run.verdict ? endingText(state) : null,
    coins: run.coins, heat: run.heat, standing: Math.round((0.2 + 0.1 * (run.trust.__standing__ || 0)) * 100) / 100,
    items: Object.keys(run.items).filter(k => run.items[k]),
    gates, witnessSaid,
    omen: oc ? { active: !!cs.magic.active, found: !!run.omenFound, placeLabel: oc.placeLabel, location: oc.location, loreOk } : { active: false, found: false },
    case: { victim: cs.truth.victim.alias, occupation: cs.truth.victim.occupation, site: cs.murder.placeLabel, magic: !!cs.magic.active, witnessHint: 'Someone in the village saw something — and is afraid to speak.' },
    confession: !!run.confession, truthTold: !!run.truthTold, witnessesBroken: Object.keys(run.witnessBroken), cleared: Object.keys(run.cleared).filter(k => run.cleared[k]),
    // no shopping list: only what the player has actually found is exposed; unfound clues are not listed anywhere
    clues: (state.clues || []).filter(c => c.found).map(c => { const sc = c; return { id: c.id, found: true, fragment: c.fragment, detail: c.detail, location: c.location, space: c.space, placeLabel: c.placeLabel, verified: !!sc.verified, raw: !!sc.raw, lost: sc.state === 'destroyed' || !!sc.lost, falseLead: !!sc.falseLead, epic: !!c.epic, state: sc.state }; })
  };
}

// NPC belief brief for LLM character observations (what this villager knows about the investigation).
function observationForNpc(state, ch) {
  const cs = caseOf(state), run = story(state);
  // cat-and-mouse #1: no omniscient global clue counter. A character only knows what they saw, heard or were told (CP awareness).
  const out = {
    caseBrief: `${cs.truth.victim.alias} (${cs.truth.victim.occupation}) was found dead at ${cs.murder.placeLabel}. The stranger is asking questions.`,
    gatesOpen: Object.keys(run.gatesOpen),
    witnessesSpoken: Object.keys(run.witnessBroken).filter(id => run.witnessBroken[id]).map(id => ({ id, name: narratorName(cs, id) })),
    trustTowardPlayer: run.trust[ch.id] || 0,
    favourDone: !!run.favor[ch.id + ':' + (FAVOR_WHAT[ch.id] || 'help')]
  };
  try {
    const cw = CP.ensure(state);
    const know = CP.npcKnowledge(state, ch.id);
    if (know.length) out.whatYouKnow = know.slice(-6);
    const pw = CP.powerFor(ch.id);
    if (pw) out.yourLeverage = pw.name + ' — ' + pw.desc;
    // only the people who actually heard/witnessed it know who has spoken (plus the killer through their awareness)
    const ownWitness = Object.keys(run.witnessBroken).filter(id => run.witnessBroken[id] && (state.characters[id] && state.characters[id].location === ch.location));
    out.witnessesHere = ownWitness.map(id => narratorName(cs, id));
  } catch { /* observation must stay safe */ }
  if (ch.id === cs.truth.killer) out.youKnow = 'You killed them. Never confess without proof and a witness against you.';
  else if (ch.id === cs.truth.frame) out.youKnow = 'A false lead points at you. You are innocent.';
  if (ch.id === cs.witness.who || (cs.witness2 && ch.id === cs.witness2.who)) {
    const w = cs.witness.who === ch.id ? cs.witness : cs.witness2;
    out.youSaw = 'You saw ' + w.saw + '. You are silent because: ' + w.whySilent + '. ' + (run.witnessBroken[ch.id] ? 'You have already told the stranger.' : 'It would take pressure, trust, coin or a favour to make you talk.');
  }
  return out;
}

// Director / story layer: open or close a gate directly (SET_GATE) with a reason/method.
function setGate(state, space, open, method, reason) {
  const run = syncRunFromState(state), cs = caseOf(state);
  const g = cs.gates[space];
  if (!g) return { ok: false, reason: 'unknown gate ' + space };
  const before = snap(state);
  if (open === false) { delete run.gatesOpen[space]; }
  else { run.gatesOpen[space] = String(method || 'director'); if (space === 'forest' && run.time === 'night') { /* forest bond / method lets the night road open */ } }
  ST_note(state, open === false ? 'gate_closed' : 'gate_open', { space, method: method || (open === false ? null : 'director'), reason: reason || '' });
  return { ok: true, space, open: open !== false, method: run.gatesOpen[space] || null, before, label: gateLabel(state, space), location: GATE_LOCATION[space] || g.location };
}
function ST_note(state, type, data) { const run = story(state); run.log = run.log || []; run.log.push(Object.assign({ turn: state.meta.turn, type }, data || {})); }

// Fire/destruction: burnable, not-yet-found clue carriers at a location are destroyed (clue.state='destroyed').
function destroyBurnableClues(state, loc) {
  const destroyed = [];
  for (const c of state.clues) {
    if (c.location !== loc || c.found || !(c.physical && c.physical.burnable)) continue;
    c.state = 'destroyed'; if (c.physical) c.physical.state = 'destroyed';
    const cs = caseOf(state), sc = cs.clues.find(x => x.id === c.id); if (sc) { sc.state = 'destroyed'; sc.physical = Object.assign({}, sc.physical, { state: 'destroyed' }); }
    destroyed.push(c.id);
  }
  if (destroyed.length) { const run = story(state); run.destroyed = Array.from(new Set((run.destroyed || []).concat(destroyed))); }
  return destroyed;
}

module.exports = {
  setGate, destroyBurnableClues, ST_note,
  buildWorldStory, story, caseOf, syncRunFromState, syncClueState, snap, diffEvents, onTurnStart, afterTurn,
  currentGateSpace, searchSpaceFilter, searchAccessible, afterSearch, gateHint, prepGate, attemptGate, runErrand,
  storySocial, readOmen, accuse, markSolved, onNpcConfess, syncMysteryToStory, syncClueTextToStory, publicStory,
  observationForNpc, endingText, nameOf, narratorName, timeOfState, GATE_LOCATION, GATE_ORDER, FAVOR_WHAT
};
