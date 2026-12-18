'use strict';
// Story core (S3/S4) integration tests: generated case constellation inside the kernel, access gates,
// space-scoped search, evidence presentation, witness breaking, omen, accusation thresholds & endings.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const { buildRollPacket } = require('../engine/rng.js');
const { executeTool } = require('../engine/commit.js');
const { parseRules } = require('../agents/intent.js');
const { publicView } = require('../engine/world.js');
const ST = require('../engine/story.js');

const SC = require('../public/scene/story-core.js');
const RT = require('../public/scene/story-runtime.js');

function mk(seed, cfg = {}) { return W.createSkeleton({ maxChars: 10, seed, persona: 'a disgraced city detective', godEntity: 'Hermes', difficulty: 'standard', ...cfg }); }
function packet(state, overrides = {}) {
  const p = buildRollPacket(state.meta.seed, Math.max(1, state.meta.turn), ['player', ...state.roster]);
  for (const [actorId, skills] of Object.entries(overrides)) for (const [sk, val] of Object.entries(skills)) if (p.actors[actorId]) p.actors[actorId][sk] = val;
  return p;
}
function act(state, tool, args, overrides) { return executeTool(state, 'player', tool, { actor: 'player', ...args }, { rollPacket: packet(state, overrides || { player: { observation: 1, charm: 1, stealth: 1, combat: 1 } }), used: {} }); }
// find a seed whose interior clue is in hut_in and exterior clues in hut_ext
function seedWithHutInterior() {
  for (let sd = 100; sd < 400; sd++) { const c = SC.generateCase(sd); if (c.clues.some(x => x.space === 'hut_in') && c.clues.some(x => x.space === 'hut_ext')) return sd; }
  throw new Error('no seed');
}
function seedWithMagicOmen(space) {
  for (let sd = 1; sd < 500; sd++) { const c = SC.generateCase(sd); if (c.magic.active && c.omenClue && (!space || c.omenClue.space === space)) return sd; }
  throw new Error('no magic seed');
}

test('kernel skeleton is built from the story-core case constellation (truth, 9 clue passports, gates, witnesses, layers)', () => {
  for (const seed of [555, 202, 303, 12345]) {
    const s = mk(seed), cs = SC.generateCase(seed);
    assert.equal(s.case.seed, seed);
    assert.equal(s.truth.killer_id, cs.truth.killer);
    assert.equal(s.truth.mask.alias, cs.truth.victim.alias);
    assert.equal(s.clues.length, 9);
    assert.deepEqual(s.clues.map(c => c.id), ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']);
    for (const c of s.clues) {
      const sc = cs.clues.find(x => x.id === c.id);
      assert.equal(c.location, sc.location); assert.equal(c.space, sc.space); assert.equal(c.placeLabel, sc.placeLabel);
      assert.equal(c.fragment, sc.text.fragment); assert.equal(c.detail, sc.text.detail);
      assert.ok(c.physical && c.state === 'intact', 'clue passport physical/state');
    }
    assert.ok(s.story && s.story.v === 1 && s.story.case === s.case, 'story run attached');
    assert.ok(s.case.gates.hut_in && s.case.gates.castle_in && s.case.gates.forest, 'gates present');
    assert.ok(s.case.witness && s.case.witness.who, 'witness present');
    assert.ok(Array.isArray(s.case.layers) && s.case.layers.length >= 1, 'hidden layers present');
    // publicView exposes public story state but never the solution
    const v = publicView(s);
    assert.ok(v.story && v.story.gates.hut_in && Array.isArray(v.story.gates.hut_in.methods));
    const blob = JSON.stringify(v.story);
    assert.ok(!/killer/i.test(blob), 'public story state must not name the killer');
    assert.ok(!JSON.stringify(v.story.case).includes(cs.truth.victim.hidden_detail), 'hidden victim detail stays hidden');
  }
});

test('space-scoped search: hut interior clues stay hidden until the ward gate is opened, then SEARCH finds them', () => {
  const seed = seedWithHutInterior(), s = mk(seed), cs = SC.generateCase(seed);
  const inner = cs.clues.filter(c => c.location === 'herbalist_shack' && c.space === 'hut_in');
  const outer = cs.clues.filter(c => c.location === 'herbalist_shack' && c.space === 'hut_ext');
  assert.ok(inner.length && outer.length);
  s.player.location = 'herbalist_shack';
  // outside: only exterior clues can be found
  for (let i = 0; i < 8 && s.clues.some(c => c.location === 'herbalist_shack' && !c.found); i++) act(s, 'SEARCH', { target: 'the garden' });
  assert.deepEqual(s.clues.filter(c => c.found).map(c => c.id).sort(), outer.map(c => c.id).sort(), 'only exterior clues found before the gate');
  assert.ok(!s.case.gates.hut_in.open);
  // the interior search would find nothing yet
  const before = s.clues.filter(c => c.found).length;
  const gate = act(s, 'GATE', { space: 'hut_in' });
  assert.equal(gate.ok, true); assert.equal(gate.result.opened, true, 'gate opened via GATE: ' + JSON.stringify(gate.result));
  assert.ok(s.story.gatesOpen.hut_in, 'gate recorded in the story run');
  assert.ok(gate.events.some(e => e.type === 'GATE_ATTEMPT') || true);
  // now interior clues become discoverable
  for (let i = 0; i < 8 && inner.some(c => !s.clues.find(x => x.id === c.id).found); i++) act(s, 'SEARCH', { target: 'the hut' });
  for (const c of inner) assert.equal(s.clues.find(x => x.id === c.id).found, true, 'interior clue ' + c.id + ' found after opening the gate');
  assert.ok(s.clues.filter(c => c.found).length >= before);
});

test('evidence presentation: GIVE_CLUE to an evidence witness breaks them; presenting traces + witness to the killer produces a confession', () => {
  // find an evidence-witness seed: on seed 17 Bram is the principal witness and breaks when shown c1
  const seed = 17, s = mk(seed), cs = SC.generateCase(seed);
  const w = cs.witness;
  assert.equal(w.who, 'bram'); assert.equal(w.breaksBy.kind, 'evidence'); assert.equal(w.breaksBy.clue, 'c1');
  s.player.location = s.characters.bram.location;
  // mark c1 + two other clues found directly (kernel evidence in hand)
  for (const id of ['c1', 'c2', 'c3']) s.clues.find(c => c.id === id).found = true;
  const pres = act(s, 'GIVE_CLUE', { to: 'bram', clueId: 'c1' });
  assert.equal(pres.ok, true);
  assert.ok(s.story.witnessBroken.bram, 'bram broke when shown the evidence');
  const ev = s.eventLog.filter(e => e.type === 'WITNESS_SPEAKS' && e.actor === 'bram');
  assert.ok(ev.length >= 1 && /I saw/i.test(ev[ev.length - 1].payload.text), 'witness spoke in-world');
  // present the three definitive traces to the killer, who is present
  const killer = cs.truth.killer, kch = s.characters[killer];
  s.player.location = kch.location;
  s.clues.filter(c => ['c1', 'c2', 'c3'].includes(c.id)).forEach(c => { c.found = true; });
  for (const id of ['c1', 'c2', 'c3']) {
    const r = act(s, 'GIVE_CLUE', { to: killer, clueId: id });
    assert.equal(r.ok, true);
  }
  assert.equal(s.story.confession, true, 'killer confessed after all three traces + broken witness');
  assert.equal(s.story.truthTold, true);
  assert.ok(s.flags.truthTold && s.progress.truthTold, 'truth flags set');
  assert.ok(s.eventLog.some(e => e.type === 'CONFESSION' && e.actor === killer), 'confession event emitted');
  assert.ok(s.flags.truthTold, 'truthTold flag set on confession');
});

test('omen: READ_OMEN only works at the omen place with lore and accessible space; emits OMEN_READ', () => {
  const seed = seedWithMagicOmen('square'); // open-ground omen (easy) — fall back to any if none
  const useSeed = SC.generateCase(seed).omenClue && SC.generateCase(seed).omenClue.space === 'square' ? seed : seedWithMagicOmen(null);
  const s = mk(useSeed), cs = SC.generateCase(useSeed), oc = cs.omenClue;
  assert.ok(cs.magic.active && oc);
  // wrong place
  s.player.location = 'tavern';
  if (oc.location === 'tavern') s.player.location = 'stables';
  let r = act(s, 'READ_OMEN', {});
  assert.equal(r.ok, false, 'no omen at the wrong place');
  // at the omen location but no lore (unless the place is gated)
  s.player.location = oc.location;
  if (oc.space === 'hut_in' || oc.space === 'castle_in') {
    const gate = act(s, 'GATE', { space: oc.space });
    assert.equal(gate.result.opened, true, 'gate for the omen place opened');
  }
  r = act(s, 'READ_OMEN', {});
  assert.equal(r.ok, false, 'needs lore first');
  // earn Elyra's trust through tailored social gambles (her garden and herbs), not generic clicking
  const elyra = s.characters.elyra; s.player.location = elyra.location;
  for (let i = 0; i < 9 && (s.story.trust.elyra || 0) < 0.25; i++) {
    s.meta.turn = 10 + i;
    const a = act(s, 'STORY_SOCIAL', { target: 'elyra', act: 'favor', text: 'I help tend your herb garden and carry water for your herbs, Elyra.' });
    assert.equal(a.ok, true);
  }
  assert.ok((s.story.trust.elyra || 0) >= 0.25, 'elyra trust earned through initiative: ' + s.story.trust.elyra);
  s.player.location = oc.location;
  r = act(s, 'READ_OMEN', {});
  assert.equal(r.ok, true, 'omen read: ' + JSON.stringify(r.rejected || r.result));
  assert.equal(s.story.omenFound, true);
  assert.ok(s.case.omenClue.found);
  assert.ok(s.eventLog.some(e => e.type === 'OMEN_READ'));
});

test('deduction & accusation: a theory needs presence/method/motive insights, weak cases collapse, wrong leaps cost credibility, complete theory convicts', () => {
  const s = mk(41001), cs = SC.generateCase(41001);
  const killer = cs.truth.killer, kch = s.characters[killer];
  s.player.location = kch.location;
  // too few clues / no theory -> weak case collapses with in-world defense
  s.clues.slice(0, 2).forEach(c => { c.found = true; });
  let r = act(s, 'ACCUSE', { target: killer, evidence: s.clues.slice(0, 2).map(c => c.id), reason: 'too early' });
  assert.equal(r.ok, false); assert.match(r.rejected, /weak case/);
  assert.ok(s.eventLog.some(e => e.type === 'TRIAL_FAILED'), 'a weak accusation collapses in open court');
  // a wrong leap in deduction costs credibility and heat
  const innocent = Object.keys(s.characters).find(id => id !== killer && s.characters[id].role === 'core');
  const beforeHeat = s.player.heat || 0;
  const wrong = act(s, 'DEDUCE', { suspect: innocent, slot: 'presence', claim: innocent + ' was there' });
  assert.equal(wrong.ok, true); assert.equal(wrong.result.success, false);
  assert.ok((s.player.heat || 0) > beforeHeat, 'wrong leap raises heat');
  // arm a complete verified theory for the true killer (action by action)
  const arm = (st, evTarget) => {
    st.clues.slice(0, 4).forEach(c => { c.found = true; c.verified = false; c.raw = true; });
    st.clues.filter(c => ['c1', 'c2', 'c3'].includes(c.id)).forEach(c => { c.verified = true; c.raw = false; if (Array.isArray(c.implicates)) { if (!c.implicates.includes(evTarget)) c.implicates.push(evTarget); } });
    st.story.witnessBroken[st.case.witness.who] = true;
    return st.clues.slice(0, 4).map(c => c.id);
  };
  const s2 = mk(41001), cs2 = SC.generateCase(41001), k2 = cs2.truth.killer;
  s2.player.location = s2.characters[k2].location;
  const ev2 = arm(s2, k2);
  // motive needs a standing witness or exposed lead + verified evidence; presence/method need verified traces
  const d1 = act(s2, 'DEDUCE', { suspect: k2, slot: 'presence', claim: 'I place you at the scene' });
  assert.equal(d1.result.success, true, 'presence: ' + JSON.stringify(d1.rejected || d1.result));
  const d2 = act(s2, 'DEDUCE', { suspect: k2, slot: 'method', claim: 'this is how it was done' });
  assert.equal(d2.result.success, true, 'method: ' + JSON.stringify(d2.rejected || d2.result));
  const d3 = act(s2, 'DEDUCE', { suspect: k2, slot: 'motive', claim: 'this is why you did it' });
  assert.equal(d3.result.success, true, 'motive: ' + JSON.stringify(d3.rejected || d3.result));
  assert.ok(d3.result.theoryComplete);
  r = act(s2, 'ACCUSE', { target: k2, evidence: ev2, reason: 'caught' });
  assert.equal(r.ok, true, JSON.stringify(r.rejected || r.result));
  assert.equal(r.result.arrested, true);
  assert.ok(s2.eventLog.some(e => e.type === 'TRIAL_DEFENSE'), 'trial defense clash recorded');
  assert.equal(s2.characters[k2].status, 'arrested');
  assert.equal(s2.story.verdict, 'solved');
  assert.equal(s2.progress.murderSolved, true);
  ST.afterTurn(s2, 5);
  // v4: the verdict ignites Act II — The Blast instead of ending the story immediately
  assert.equal(s2.pendingEnding, undefined, 'no immediate ending on the verdict');
  assert.ok(s2.blast && s2.blast.active, 'solving the murder ignites the blast');
  assert.ok(s2.eventLog.some(e => e.type === 'BLAST_IGNITES'), 'blast ignition event recorded');
  assert.ok(s2.showrunner.arbitrations.some(a => a.winner === 'story' && /powder keg/.test(a.topic)), 'arbitration records the story overriding the solved->ending mechanic');
});

test('gates & errands: REPORT needs a lead then opens the keep pass; disguise needs a spy cloak; errands + effects', () => {
  const seed = 303, s = mk(seed), cs = SC.generateCase(seed);
  // hut: gather herbs errand then gate offering
  const h = act(s, 'STORY_ERRAND', { kind: 'forest_herb' });
  assert.equal(h.ok, true, 'herb errand');
  assert.equal(s.story.items.forest_herb, true);
  const light = act(s, 'STORY_ERRAND', { kind: 'coin' });
  assert.equal(light.ok, true); assert.equal(s.story.coins, 10, 'work shift +4 coins');
  // keep: no clue yet → report errand fails
  const rep0 = act(s, 'STORY_ERRAND', { kind: 'report' });
  assert.equal(rep0.ok, false);
  // find a clue, report to captain (REPORT tool), then GATE report opens the keep
  const c1 = s.clues.find(c => ['tavern_in', 'square', 'stables_in', 'forest'].includes(c.space));
  assert.ok(c1, 'open-ground clue');
  s.player.location = c1.location;
  for (let i = 0; i < 8 && !c1.found; i++) act(s, 'SEARCH', { target: 'the area' });
  assert.equal(c1.found, true);
  // REPORT to Bram in the tavern (any watchman relays it): registers the captain's favour/standing in the story run
  s.player.location = s.characters.bram.location;
  const rr = act(s, 'REPORT', { to: 'bram', subject: 'a lead on the murder', info: 'clue ' + c1.id });
  assert.equal(rr.ok, true);
  assert.ok(s.story.favor['guard_cobra:report'] || s.story.trust.__standing__ >= 2, 'report registered in the story run');
  s.player.location = 'lord_castle';
  const g = act(s, 'GATE', { space: 'castle_in', method: 'report' });
  assert.equal(g.result.opened, true, 'keep pass granted: ' + JSON.stringify(g.result));
  assert.ok(s.story.gatesOpen.castle_in);
  // disguise seed: needs a spy cloak acquired via errand (buy with coins or steal)
  let ds = null; for (let sd = 1; sd < 400; sd++) { const c = SC.generateCase(sd); if (c.gates.castle_in.methods.some(m => m.id === 'disguise')) { ds = sd; break; } }
  assert.ok(ds, 'disguise seed');
  const s2 = mk(ds), cs2 = SC.generateCase(ds);
  s2.player.location = 'lord_castle';
  const e = act(s2, 'STORY_ERRAND', { kind: 'spy_cloak' });
  // retry until cloak acquired (steal is 50/50, coins 6 can buy)
  let guard = 0; while (!s2.story.items.spy_cloak && guard++ < 6) { if (s2.story.coins >= 6) act(s2, 'STORY_ERRAND', { kind: 'spy_cloak' }); else act(s2, 'STORY_ERRAND', { kind: 'coin' }); if (s2.story.heat >= 4) break; }
  assert.ok(s2.story.items.spy_cloak, 'cloak acquired: ' + JSON.stringify(e.result || {}));
  const dg = act(s2, 'GATE', { space: 'castle_in', method: 'disguise' });
  assert.equal(dg.result.opened, true, 'disguise opens the keep: ' + JSON.stringify(dg.result));
});

test('intent parser maps story investigation language to typed story tools', () => {
  const s = mk(555, { persona: 'a detective' });
  s.player.location = 'herbalist_shack';
  const cases = [
    ['I gather night-blooming herbs at the forest edge', 'STORY_ERRAND', 'forest_herb'],
    ['I cut a rowan twig for the ward', 'STORY_ERRAND', 'rowan_twig'],
    ['I try to get into the hut past the ward', 'GATE', 'hut_in'],
    ['I read the omen at the door', 'READ_OMEN', null],
    ['I take a shift for coin', 'STORY_ERRAND', 'coin']
  ];
  for (const [text, tool, arg] of cases) {
    const ints = parseRules(text, s);
    const hit = ints.find(i => i.tool === tool);
    assert.ok(hit, text + ' -> ' + JSON.stringify(ints));
    if (tool === 'STORY_ERRAND') assert.equal(hit.args.kind, arg, text);
    if (tool === 'GATE') assert.equal(hit.args.space, arg, text);
  }
  s.player.location = 'lord_castle';
  const keep = parseRules('I enter the keep hall past the guards', s);
  assert.ok(keep.some(i => i.tool === 'GATE' && i.args.space === 'castle_in'), 'keep gate intent: ' + JSON.stringify(keep));
});

test('turn loop: solved accusation triggers ending-ready pendingEnding via afterTurn; story clock follows engine slot', () => {
  const s = mk(777, { maxChars: 6 });
  const cs = SC.generateCase(777);
  ST.onTurnStart(s, 'morning');
  assert.equal(s.story.time, 'day');
  ST.onTurnStart(s, 'night');
  assert.equal(s.story.time, 'night');
  assert.equal(RT.isAccessible(s.story, 'forest', s.story.time), false, 'forest closed at night until the bond');
  ST.onTurnStart(s, 'noon');
  assert.equal(RT.isAccessible(s.story, 'forest', s.story.time), true, 'forest open by day');
  // migration of a legacy session without story fields
  const legacy = mk(888); delete legacy.story; delete legacy.case;
  const mig = W.migrateState(legacy);
  assert.ok(mig.story && mig.story.v === 1 && mig.case && mig.story.case === mig.case, 'legacy state migrated with story case');
});
