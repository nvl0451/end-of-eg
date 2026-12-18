'use strict';
// Cat-and-mouse difficulty pass tests: information channels, leads/targeted search, raw vs verified evidence,
// living witnesses, watch, planting, pressure/escalation/flight, trial clash, and per-character leverage powers.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const CP = require('../engine/counterplay.js');
const { executeTool } = require('../engine/commit.js');
const { buildRollPacket } = require('../engine/rng.js');
const { observationForNpc } = require('../engine/story.js');
const { parseRules } = require('../agents/intent.js');
const D = require('../engine/deduction.js');

function mk(seed = 20078, cfg = {}) {
  const s = W.createSkeleton({ maxChars: 6, seed, persona: 'a detective', godEntity: 'Hermes', difficulty: 'standard', ...cfg });
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  s.meta.sessionId = 'cp-' + seed; s.meta.turn = 3;
  CP.ensure(s);
  return s;
}
function rpFor(s, actor, rolls = {}) {
  const rp = buildRollPacket(s.meta.seed, Math.max(1, s.meta.turn || 1), [actor, ...s.roster]);
  for (const [k, v] of Object.entries(rolls)) if (rp.actors[actor]) rp.actors[actor][k] = v;
  return rp;
}
function act(s, tool, args, rolls = {}, actor = 'player') {
  return executeTool(s, actor, tool, args, { rollPacket: rpFor(s, actor, rolls), used: {} });
}
function findClue(s, loc) { return s.clues.find(c => c.location === loc && !c.found && !c.planted); }
function setDay(s) { s.visual.timeOfDay = 'morning'; s.story.time = 'day'; s.story.gatesOpen.forest = s.story.gatesOpen.forest || 'daylight'; }
function verifyClue(s, id) { const c = s.clues.find(x => x.id === id); c.found = true; c.verified = true; c.raw = false; c.state = 'found'; return c; }

test('1 honest info: no omniscient clue counter in NPC observations; domain/witness awareness only', () => {
  const s = mk(20078); // killer bram, domain tavern
  const bram = s.characters.bram;
  let obs = observationForNpc(s, bram);
  assert.equal(obs.cluesTheStrangerHasFound, undefined, 'global found count leaked to NPCs before');
  assert.ok(obs.yourLeverage && /Hospitality/.test(obs.yourLeverage));
  assert.ok(!obs.whatYouKnow || !obs.whatYouKnow.some(x => /search/i.test(x)));
  // the player searches the tavern without a lead: noisy, but Bram is in his domain and notices
  CP.addLead(s, 'tavern', 'test lead', 'test');
  const r = act(s, 'SEARCH', { target: 'the hearth' }, { observation: 1 });
  assert.equal(r.ok, true);
  obs = observationForNpc(s, bram);
  assert.ok(obs.whatYouKnow && obs.whatYouKnow.some(x => /search/i.test(x)), 'Bram learns about the search in his own tavern');
  const cw = CP.ensure(s);
  assert.ok((cw.awareness.bram || []).length > 0);
  // searching in an open field with nobody from the domain leaves the killer unwarned (unless present)
  const s2 = mk(20078); s2.player.location = 'village_square'; s2.characters.bram.location = 'tavern';
  CP.addLead(s2, 'village_square', 'lead', 'test');
  act(s2, 'SEARCH', { target: 'the stalls' }, { observation: 1 });
  assert.ok(!(CP.ensure(s2).awareness.bram || []).some(x => x.kind === 'saw_search'), 'absent non-domain killer did not see the square search');
});

test('3/4/6 (no shopping list): there is no unfound-clue list; contextual search is focused, blind search is noisy, clues and talk feed the notebook', () => {
  const s = mk(20078); setDay(s); // forest has c3 + c9
  const view = W.publicView(s);
  assert.ok(!('leads' in view.casework), 'no lead shopping list in public view');
  assert.ok(view.casework.notebook.length >= 1, 'notebook starts with what the case publicly says');
  assert.ok(view.story.clues.every(c => c.found), 'story clue list exposes only found clues');
  assert.ok(!/somewhere in|Still out there|accuse needs/i.test(JSON.stringify(view.story)), 'no location/category list of unfound clues');
  s.player.location = 'forest';
  const blindPlan = CP.searchPlan(s, 'forest', { target: 'the trees' });
  assert.equal(blindPlan.blind, true); assert.equal(blindPlan.maxFind, 1); assert.equal(blindPlan.difficulty, 'hard');
  const heat0 = s.player.heat;
  const rb = act(s, 'SEARCH', { target: 'the trees' }, { observation: 1 });
  assert.equal(rb.result.lead, false); assert.equal(rb.result.found.length, 1);
  assert.ok(s.player.heat > heat0, 'blind rummaging raises heat');
  assert.equal(CP.ensure(s).exposure >= 2, true);
  // focused search only when the player uses something they actually learned (here: the clearing from a conversation/note)
  D.addNote(s, 'A stablehand mentioned the clearing behind the trees.', { keywords: ['clearing', 'trees'] });
  const s3 = mk(20078); setDay(s3); s3.player.location = 'forest';
  D.addNote(s3, 'You heard about the clearing and the old cart track.', { keywords: ['clearing', 'track', 'cart'] });
  const rf2 = act(s3, 'SEARCH', { target: 'the clearing and the cart track' }, { observation: 1 });
  assert.equal(rf2.result.lead, true);
  assert.equal(rf2.result.found.length, 2, 'focused search yields two clues');
  const foundClue = s3.clues.find(c => c.id === rf2.result.found[0]);
  assert.equal(foundClue.raw, true); assert.equal(foundClue.verified, false);
  assert.ok(D.ensure(s3).notes.some(n => /Evidence noted/.test(n.text)), 'found clue goes into the organic notebook');
});

test('5 verify: raw clue becomes verified and tamper-proof; planted and false leads are exposed by verification', () => {
  const s = mk(20078); setDay(s); s.player.location = 'forest'; D.addNote(s, 'You heard about the clearing.', { keywords: ['clearing'] });
  s.meta.turn = 3;
  const r = act(s, 'SEARCH', { target: 'the clearing' }, { observation: 1 });
  const id = r.result.found.find(x => /^c/.test(x) || true);
  const clue = s.clues.find(c => c.id === id);
  const bad = act(s, 'VERIFY_CLUE', { clueId: id }, { observation: 100 });
  assert.equal(bad.ok, true); assert.equal(bad.result.verified, false);
  s.meta.turn = 4;
  const good = act(s, 'VERIFY_CLUE', { clueId: id }, { observation: 1 });
  assert.equal(good.ok, true); assert.equal(good.result.verified, true);
  assert.equal(clue.verified, true); assert.equal(clue.raw, false);
  assert.ok(s.eventLog.some(e => e.type === 'CLUE_VERIFIED' && e.payload.clueId === id));
  assert.ok(s.journal.some(j => /^Verified - /.test(j)));
  // verified clue cannot be destroyed even if the killer knows it
  CP.notifyKiller(s, 'saw_verify', 'saw it', { clueId: id });
  assert.equal(CP.knownRawClues(s, CP.ensure(s)).some(c => c.id === id), false, 'verified clues are not raw targets');
  assert.equal(CP.destroyRawClue(s, CP.ensure(s), clue, [], 'test'), false, 'destroyRawClue refuses verified evidence');
  // planted clue: found then verified -> exposed, not counted as genuine
  const evs = []; CP.ensure(s).plantedCount = 0;
  assert.equal(CP.plantClue(s, CP.ensure(s), evs), true);
  const planted = s.clues.find(c => c.planted); assert.ok(planted && planted.id.startsWith('p'));
  planted.found = true; planted.raw = true; planted.state = 'found';
  s.meta.turn = 5;
  const exp = act(s, 'VERIFY_CLUE', { clueId: planted.id }, { observation: 1 });
  assert.equal(exp.result.exposed, 'planted');
  assert.equal(planted.plantedExposed, true);
  assert.ok(s.eventLog.some(e => e.type === 'PLANTED_EXPOSED'));
  const assess = CP.assessAccusation(s, 'x', [planted.id]);
  assert.equal(assess.verifiedBase, 1, 'only the earlier genuine verified clue counts; planted evidence does not');
  // a false base clue verifies as a false lead
  const s2 = mk(20078); const fc = s2.clues.find(c => c.category === 'false'); fc.found = true; fc.raw = true; s2.meta.turn = 4;
  const fv = act(s2, 'VERIFY_CLUE', { clueId: fc.id }, { observation: 1 });
  assert.equal(fv.result.falseLead, true); assert.equal(fc.falseLead, true);
  assert.ok(s2.eventLog.some(e => e.type === 'CLUE_VERIFIED' && e.payload.falseLead));
});

test('6 living witness: speaking makes them fragile; killer can silence an unsecured witness; securing protects testimony and is required for some chains', () => {
  const s = mk(20078); const mira = s.characters.mira; s.player.location = mira.location;
  verifyClue(s, 'c7'); // pressure: one verified side clue + witness = 25 (spooked)
  // Mira speaks (as RT would set it)
  s.story.witnessBroken.mira = true; s.meta.turn = 4;
  const cw0 = CP.ensure(s); cw0.nextSabotageTurn = 99;
  const out = CP.afterTurn(s, 4);
  assert.ok(CP.ensure(s).witness.mira && CP.ensure(s).witness.mira.spoken);
  assert.ok(D.ensure(s).notes.some(n => /saw:/.test(n.text)), 'witness statement goes into the notebook');
  // killer present in the tavern (Bram's domain) knows Mira talked
  assert.equal(CP.ensure(s).witness.mira.known, true, 'Bram knows his daughter talked');
  // next sabotage tick silences her before protection
  const cw = CP.ensure(s); cw.nextSabotageTurn = 4; s.meta.turn = 4;
  const o2 = CP.afterTurn(s, 4);
  assert.ok(o2.events.some(e => e.type === 'WITNESS_SILENCED'), 'silenced: ' + JSON.stringify(o2.events.map(e => e.type)));
  assert.equal(s.story.witnessBroken.mira, false);
  assert.equal(cw.witness.mira.retracted, true);
  // immediate re-presentation fails while frightened
  s.meta.turn = 5;
  const clue = s.clues.find(c => c.id === 'c1'); clue.found = true; clue.raw = true;
  const blocked = act(s, 'GIVE_CLUE', { to: 'mira', clueId: clue.id });
  assert.equal(blocked.ok, false); assert.match(blocked.rejected, /frightened/i);
  // secure her: restores and protects the testimony
  s.meta.turn = 5;
  const sec = act(s, 'SECURE_WITNESS', { target: 'mira' }, { charm: 1 });
  assert.equal(sec.ok, true); assert.equal(sec.result.secured, true, JSON.stringify(sec.result));
  assert.equal(s.story.witnessBroken.mira, true);
  assert.equal(cw.witness.mira.secured, true); assert.equal(cw.witness.mira.retracted, false);
  // later sabotage cannot silence a secured witness
  cw.nextSabotageTurn = 6; s.meta.turn = 6; verifyClue(s, 'c2');
  const o3 = CP.afterTurn(s, 6);
  assert.ok(!o3.events.some(e => e.type === 'WITNESS_SILENCED'), 'secured witness cannot be frightened away');
});

test('7 watch scene: watching the location foils tampering and raises pressure; the clue survives', () => {
  const s = mk(20078); setDay(s); s.player.location = 'forest'; verifyClue(s, 'c1'); verifyClue(s, 'c2'); D.addNote(s, 'You heard about the clearing.', { keywords: ['clearing'] }); s.meta.turn = 4;
  const r = act(s, 'SEARCH', { target: 'the clearing' }, { observation: 1 });
  const id = r.result.found[0]; const clue = s.clues.find(c => c.id === id); const cw = CP.ensure(s);
  // killer knows the raw clue
  CP.notifyKiller(s, 'saw_search', 'saw it', { clueId: id, location: 'forest' });
  cw.nextSabotageTurn = 4;
  s.meta.turn = 4;
  const w = act(s, 'WATCH_SCENE', { location: 'forest' });
  assert.equal(w.ok, true); assert.equal(cw.watch.location, 'forest');
  const out = CP.afterTurn(s, 4);
  assert.ok(out.events.some(e => e.type === 'TAMPER_FOILED'), 'tamper foiled: ' + JSON.stringify(out.events.map(e => e.type)));
  assert.equal(clue.state === 'destroyed', false); assert.equal(clue.lost, undefined);
  assert.ok(!CP.ensure(s).powerUsed, 'no power wasted yet');
});

test('7/9/8 escalation: aware killer destroys raw clues, plants traps, and power moves differ per character; pressure rises with verified evidence', () => {
  const s = mk(20078); const cw = CP.ensure(s);
  // give the killer an aware raw clue at the tavern (Bram domain) and real pressure from verified evidence
  const c = s.clues.find(x => x.id === 'c1'); c.found = true; c.raw = true; c.state = 'found'; c.location = 'tavern'; c.placeLabel = 'the great hall';
  verifyClue(s, 'c2'); verifyClue(s, 'c3'); verifyClue(s, 'c7'); verifyClue(s, 'c8'); verifyClue(s, 'c9');
  CP.notifyKiller(s, 'saw_search', 'saw it', { clueId: 'c1', location: 'tavern' });
  const p0 = CP.recomputePressure(s);
  assert.ok(p0 >= 50 && p0 < 75, 'cornered pressure: ' + p0);
  cw.nextSabotageTurn = 4; s.meta.turn = 4;
  const out = CP.afterTurn(s, 4);
  assert.ok(out.events.some(e => e.type === 'POWER_MOVE' && e.payload.power === "The Ram's Hospitality"), 'Bram uses his leverage: ' + JSON.stringify(out.events.map(e => e.type)));
  assert.equal(cw.powerUsed, true);
  assert.ok(c.state === 'destroyed' || c.lost, 'raw clue destroyed by the tavern hearth/power');
  // the killer now plants a trap when aware of nothing (power already spent; pressure from verified evidence)
  const s2 = mk(20078); const cw2 = CP.ensure(s2); cw2.killer = 'bram';
  verifyClue(s2, 'c2'); verifyClue(s2, 'c3'); verifyClue(s2, 'c7'); verifyClue(s2, 'c8'); verifyClue(s2, 'c9');
  cw2.powerUsed = true; s2.meta.turn = 6; cw2.nextSabotageTurn = 6;
  CP.afterTurn(s2, 6);
  const planted = s2.clues.find(x => x.planted);
  assert.ok(planted, 'killer plants a decoy clue when cornered');
  assert.equal(planted.found, false);
  assert.ok(Array.isArray(planted.decoyLocation) === false && planted.decoyLocation);
  // all six core characters have distinct leverage powers with concrete effects
  const names = new Set();
  for (const id of ['lord_harmon', 'lady_harmon', 'elyra', 'igan', 'bram', 'mira']) {
    const st = mk(20078); const c3 = CP.ensure(st); c3.killer = id;
    const raw = st.clues.find(x => x.id === 'c2'); raw.found = true; raw.raw = true; raw.state = 'found'; raw.location = 'herbalist_shack';
    CP.notify(st, id, 'saw', 'raw', { clueId: 'c2' });
    const p = CP.powerFor(id); names.add(p.name);
    const evs = p.use(st, c3, {});
    assert.ok(Array.isArray(evs) && evs.some(e => e.type === 'POWER_MOVE' && e.payload.power === p.name), id + ' power fires');
    assert.ok((p.domain || []).length > 0, id + ' has a home domain');
  }
  assert.equal(names.size, 6, 'six distinct powers');
});

test('9 pressure & flight (legacy opt-in EG_FLIGHT=1): verified chain + witness push pressure to desperate; warning first, then the killer flees if not accused', () => {
  const savedFlight = process.env.EG_FLIGHT; process.env.EG_FLIGHT = '1';
  try {
  const s = mk(20078, { difficulty: 'standard' }); const cw = CP.ensure(s);
  const vite = ['c1', 'c2', 'c3', 'c7', 'c8', 'c9'];
  for (const id of vite) { const c = s.clues.find(x => x.id === id); c.found = true; c.verified = true; c.raw = false; c.definitive = /^c[123]$/.test(id); }
  s.story.witnessBroken.mira = true; cw.witness.mira = { id: 'mira', spoken: true, secured: true, retracted: false, lockUntil: 0, known: false };
  const p = CP.recomputePressure(s);
  assert.ok(p >= 75, 'pressure high with 3 verified definitive + secured witness: ' + p);
  assert.equal(cw.stage, 'desperate');
  cw.nextSabotageTurn = 10; s.meta.turn = 10;
  const o1 = CP.afterTurn(s, 10);
  assert.ok(o1.events.some(e => e.type === 'FLIGHT_WARNING'), 'first warning: ' + JSON.stringify(o1.events.map(e => e.type)));
  assert.equal(o1.ending, null);
  // the warning grants one full turn of grace to finish the case; failure to act lets the culprit bolt
  cw.nextSabotageTurn = 11; s.meta.turn = 11;
  const o2 = CP.afterTurn(s, 11);
  assert.ok(!o2.events.some(e => e.type === 'KILLER_FLED'), 'grace turn after warning');
  cw.nextSabotageTurn = 12; s.meta.turn = 12;
  const o2c = CP.afterTurn(s, 12);
  assert.ok(!o2c.events.some(e => e.type === 'KILLER_FLED'), 'second grace turn after warning');
  cw.nextSabotageTurn = 13; s.meta.turn = 13;
  const o2b = CP.afterTurn(s, 13);
  assert.ok(o2b.events.some(e => e.type === 'KILLER_FLED'));
  assert.ok(o2b.ending && o2b.ending.reason === 'killer_fled');
  assert.equal(s.characters.bram.status, 'fled'); assert.equal(cw.fled, true);
  } finally { if (savedFlight === undefined) delete process.env.EG_FLIGHT; else process.env.EG_FLIGHT = savedFlight; }
});

test('9b flight is disabled by default: high pressure never warns or flees; the killer stays and keeps fighting', () => {
  const savedFlight = process.env.EG_FLIGHT; delete process.env.EG_FLIGHT;
  try {
    const s = mk(20078, { difficulty: 'standard' }); const cw = CP.ensure(s);
    for (const id of ['c1', 'c2', 'c3', 'c7', 'c8', 'c9']) { const c = s.clues.find(x => x.id === id); c.found = true; c.verified = true; c.raw = false; }
    s.story.witnessBroken.mira = true; cw.witness.mira = { id: 'mira', spoken: true, secured: true, retracted: false, lockUntil: 0, known: false };
    const p = CP.recomputePressure(s); assert.ok(p >= 75, 'pressure still high: ' + p);
    assert.equal(CP.flightEnabled(), false);
    for (let t = 10; t <= 16; t++) { cw.nextSabotageTurn = t; s.meta.turn = t; const o = CP.afterTurn(s, t); assert.ok(!o.events.some(e => e.type === 'FLIGHT_WARNING' || e.type === 'KILLER_FLED'), 'no flight at turn ' + t); assert.equal(o.ending, null); }
    assert.ok(s.characters.bram.status === 'alive', 'killer never flees by clock'); assert.equal(cw.fled, false);
  } finally { if (savedFlight === undefined) delete process.env.EG_FLIGHT; else process.env.EG_FLIGHT = savedFlight; }
});

test('10 trial clash: a verified theory (presence/method/motive) + witness convicts; without the deduction it collapses with defense and heat', () => {
  const s = mk(20078); const killer = s.truth.killer_id; s.player.location = s.characters[killer].location;
  const first4 = s.clues.slice(0, 4); first4.forEach(c => { c.found = true; c.raw = true; c.state = 'found'; });
  const heat0 = s.player.heat;
  const fail = act(s, 'ACCUSE', { target: killer, evidence: first4.map(c => c.id), reason: 'too fast' });
  assert.equal(fail.ok, false); assert.match(fail.rejected, /weak case/);
  assert.equal(fail.result.failed, true); assert.match(fail.result.defense, /counsel/i);
  assert.ok(s.eventLog.some(e => e.type === 'TRIAL_FAILED'));
  assert.ok(s.player.heat > heat0); assert.equal(CP.ensure(s).failedAccusations, 1);
  // verify the three defining traces + secure witness testimony somewhere the killer cannot hear
  s.clues.filter(c => ['c1', 'c2', 'c3'].includes(c.id)).forEach(c => { c.found = true; c.verified = true; c.raw = false; c.definitive = true; if (Array.isArray(c.implicates) && !c.implicates.includes(killer)) c.implicates.push(killer); });
  const w = CP.rosterWitnessIds(s)[0]; s.characters[w].location = 'village_square'; s.story.witnessBroken[w] = true; s.meta.turn = 6;
  CP.ensure(s).nextSabotageTurn = 99;
  CP.afterTurn(s, 6);
  // before deducing, the accusation still collapses — no checklist shortcut
  let early = CP.assessAccusation(s, killer, []);
  assert.equal(early.ok, false); assert.ok(early.missing.includes('presence') && early.missing.includes('method') && early.missing.includes('motive'));
  // player forms the three insights
  for (const slot of ['presence', 'method', 'motive']) {
    s.meta.turn = 7;
    const d = act(s, 'DEDUCE', { suspect: killer, slot, claim: slot === 'method' ? 'this is how it was done' : slot === 'motive' ? 'this is why they did it' : 'they were there' });
    assert.equal(d.ok, true, slot + ' ' + JSON.stringify(d.rejected || d.result)); assert.equal(d.result.success, true, slot);
  }
  const a = CP.assessAccusation(s, killer, []);
  assert.equal(a.ok, true, 'theory should hold: ' + JSON.stringify(a.reasons));
  s.meta.turn = 8; s.player.heat = 0;
  const okr = act(s, 'ACCUSE', { target: killer, evidence: ['c1', 'c2', 'c3'], reason: 'the theory is complete' });
  assert.equal(okr.ok, true, JSON.stringify(okr.rejected || okr.result));
  assert.equal(okr.result.arrested, true);
  assert.ok(s.eventLog.some(e => e.type === 'TRIAL_DEFENSE' && /Presence|Method|Motive/.test(e.payload.text)), 'trial defense clash recorded');
  assert.equal(s.story.verdict, 'solved');
});

test('parser maps natural language to VERIFY_CLUE, SECURE_WITNESS and WATCH_SCENE', () => {
  const s = mk(20078); s.player.location = 'tavern';
  let p = parseRules('I verify the evidence c1 with Igan to confirm it is genuine', s);
  assert.equal(p[0].tool, 'VERIFY_CLUE'); assert.equal(p[0].args.clueId, 'c1'); assert.equal(p[0].args.with, 'igan');
  p = parseRules('I protect Mira\'s testimony and take her sworn statement', s);
  assert.equal(p[0].tool, 'SECURE_WITNESS'); assert.equal(p[0].args.target, 'mira');
  p = parseRules('I stake out the Gilded Ram tonight', s);
  assert.equal(p[0].tool, 'WATCH_SCENE'); assert.equal(p[0].args.location, 'tavern');
  p = parseRules('I keep watch here in case someone comes for the evidence', s);
  assert.equal(p[0].tool, 'WATCH_SCENE'); assert.equal(p[0].args.location, undefined);
  // a purpose clause ("to enter the hut") is not a destination; gate intent survives next to MOVE
  const g = parseRules("I walk to the herbalist's shack and try to enter the hut past the ward now that night has thinned the wards", s);
  assert.equal(g[0].tool, 'MOVE'); assert.equal(g[0].args.to, 'herbalist_shack');
  assert.ok(g.some(i => i.tool === 'GATE' && i.args.space === 'hut_in'));
  // accusation wording with "Mira's sworn statement" is not hijacked by the secure-witness rule
  const a = parseRules("I walk back to the Gilded Ram and accuse Bram of killing Tobias Vane with the verified evidence and Mira's sworn statement", s);
  assert.ok(a.some(i => i.tool === 'ACCUSE' && i.args.target === 'bram'));
  assert.ok(!a.some(i => i.tool === 'SECURE_WITNESS'));
});
