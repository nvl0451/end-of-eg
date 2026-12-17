'use strict';
// Epic arcs behind EG_EPICS=1: triggers, staged progression, epic clues, boss confrontations (EPIC_ACT),
// turn-loop integration, Director/view/ending exposure. Default (flag off) stays inert.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const E = require('../engine/epics.js');
const { executeTool } = require('../engine/commit.js');
const { buildRollPacket } = require('../engine/rng.js');
const { publicView } = W;
const { parseRules } = require('../agents/intent.js');
const { buildDirectorContext } = require('../agents/director.js');
const { endingFacts, fallbackEnding } = require('../agents/ending.js');
const { playTurn } = require('../engine/turn.js');

function mk(seed = 12345, cfg = {}) {
  const s = W.createSkeleton({ maxChars: 6, seed, persona: 'a detective', godEntity: 'Hermes', difficulty: 'standard', ...cfg });
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  s.meta.sessionId = 'epic-' + seed;
  return s;
}
function roll(s, skill = 'observation', value = 1, turn = 1) {
  const rp = buildRollPacket(s.meta.seed, turn, ['player', ...s.roster]);
  rp.actors.player[skill] = value;
  return rp;
}
function act(s, approach, rp) {
  return executeTool(s, 'player', 'EPIC_ACT', { approach }, { rollPacket: rp || roll(s, 'observation', 1, s.meta.turn || 1), used: {} });
}
function withEpics(fn) {
  const old = process.env.EG_EPICS;
  process.env.EG_EPICS = '1';
  try { return fn(); } finally { if (old === undefined) delete process.env.EG_EPICS; else process.env.EG_EPICS = old; }
}
function fakeClient() {
  return { async call(req) {
    if (req.kind === 'character') return { json: { commands: [{ tool: 'WORK', args: { activity: 'watching the shadows' } }], affect_deltas: {} } };
    if (req.kind === 'director') return { json: { narration: 'The village holds its breath while something old moves under the stones.', commands: [] } };
    return { json: {} };
  } };
}

test('epics stay inert by default; EG_EPICS=1 enables the three arcs', () => {
  const s = mk(12345);
  s.flags.epic_castle_wyrm_force = true; s.flags.epic_mere_spirit_force = true; s.flags.epic_drowned_church_force = true;
  assert.equal(E.defEnabled(E.EPIC_DEFS.castle_wyrm), false);
  assert.equal(E.evaluateEpics(s, { turn: 3 }).triggered.length, 0, 'no epic fires without EG_EPICS');
  assert.equal(s.epics.active.length, 0);
  withEpics(() => {
    assert.equal(E.defEnabled(E.EPIC_DEFS.castle_wyrm), true);
    const out = E.evaluateEpics(s, { turn: 3 });
    assert.deepEqual(out.triggered.map(t => t.epic.id).sort(), ['castle_wyrm', 'drowned_church', 'mere_spirit']);
    assert.ok(out.events.some(e => e.type === 'EPIC_TRIGGER'));
  });
});

test('real kernel predicates trigger each epic (castle wyrm, mere spirit on magic cases only, drowned church)', () => {
  withEpics(() => {
    // castle: castle hall open + Lord cornered and truth told
    const a = mk(55123);
    a.story.gatesOpen.castle_in = 'summons';
    a.clocks.lord_patience.value = 6; a.story.truthTold = true;
    const oa = E.evaluateEpics(a, { turn: 4 });
    assert.equal(oa.triggered.length, 1); assert.equal(oa.triggered[0].epic.id, 'castle_wyrm');
    // mere: only on magic cases
    const b = mk(55124);
    b.case.magic.active = false;
    b.story.gatesOpen.hut_in = 'offering'; b.player.location = 'herbalist_shack';
    assert.ok(!E.evaluateEpics(b, { turn: 4 }).triggered.some(t => t.epic.id === 'mere_spirit'), 'no spirit on a mundane case');
    const c = mk(55124);
    c.case.magic.active = true;
    c.story.gatesOpen.hut_in = 'offering'; c.player.location = 'herbalist_shack';
    assert.ok(E.evaluateEpics(c, { turn: 4 }).triggered.some(t => t.epic.id === 'mere_spirit'));
    // church: forest open at night and the player stands in the forest
    const d = mk(55125);
    d.story.gatesOpen.forest = 'daylight'; d.visual.timeOfDay = 'night'; d.player.location = 'forest';
    const od = E.evaluateEpics(d, { turn: 4 });
    assert.ok(od.triggered.some(t => t.epic.id === 'drowned_church'));
  });
});

test('castle_wyrm: stages grant clues, boss appears, turns pulse damages the player, EPIC_ACT resolves a boss battle', () => {
  withEpics(() => {
    const s = mk(55123); s.meta.turn = 5; s.flags.epic_castle_wyrm_force = true;
    let out = E.evaluateEpics(s, { turn: 5 });
    assert.equal(out.triggered.length, 1);
    assert.equal(s.epics.active[0].stageId, 'whispers');
    assert.ok(s.clues.some(c => c.id === 'e1' && c.found), 'e1 granted at stage 0');
    assert.ok(out.events.some(e => e.type === 'CLUE_FOUND' && e.payload.clueId === 'e1'));
    assert.equal(publicView(s).story.clues.find(c => c.id === 'e1').found, true, 'epic clue visible in public story');
    // turn 6 -> stair (e2), turn 7 -> feeding, turn 8 -> boss stage (e3)
    out = E.evaluateEpics(s, { turn: 6 });
    assert.equal(s.epics.active[0].stageId, 'stair');
    assert.ok(s.clues.some(c => c.id === 'e2' && c.found));
    s.story.truthTold = true;
    out = E.evaluateEpics(s, { turn: 7 });
    assert.equal(s.epics.active[0].stageId, 'feeding');
    out = E.evaluateEpics(s, { turn: 8 });
    let entry = s.epics.active[0];
    assert.equal(entry.stageId, 'one_eye');
    assert.ok(entry.boss && entry.boss.active && entry.boss.resolve === 3);
    assert.ok(s.clues.some(c => c.id === 'e3' && c.found));
    assert.ok(out.events.some(e => e.type === 'EPIC_STAGE' && e.payload.epicId === 'castle_wyrm' && e.payload.boss));
    // view + Director context expose the boss
    const view = publicView(s);
    assert.equal(view.epics.active[0].boss.name, 'The Wyrm Beneath the Keep');
    assert.equal(view.epics.active[0].boss.resolve, 3);
    const dctx = buildDirectorContext(s, { turn: 8, intents: [], playerResults: [], characterResults: [], events: [], dialogue: [], progress: s.progress, flags: s.flags });
    assert.equal(dctx.epics.active[0].boss.resolve, 3);
    // boss pulse on a new turn while the player is in the keep
    s.player.location = 'lord_castle'; const hp0 = s.player.hp;
    out = E.evaluateEpics(s, { turn: 9 });
    assert.ok(out.events.some(e => e.type === 'EPIC_BOSS' && e.payload.epicId === 'castle_wyrm'));
    assert.ok(s.player.hp < hp0, 'boss pulse hurts a player in its lair');
    assert.equal(entry.boss.round, 1);
    // failed attempt hurts and does not reduce resolve
    s.meta.turn = 10;
    const bad = act(s, 'bind', roll(s, 'observation', 100, 10));
    assert.equal(bad.ok, true); assert.equal(bad.result.success, false); assert.equal(bad.result.resolve, 3);
    assert.ok(s.player.hp < hp0);
    // successful bind sequence: 3 -> 2 -> 1 -> 0, then the epic completes with the bind outcome
    let r = act(s, 'bind', roll(s, 'observation', 1, 11)); assert.equal(r.result.resolve, 2);
    r = act(s, 'bind', roll(s, 'observation', 1, 12)); assert.equal(r.result.resolve, 1);
    r = act(s, 'bind', roll(s, 'observation', 1, 13));
    assert.equal(r.result.completed, true); assert.equal(r.result.outcome, 'bind');
    assert.equal(s.epics.active.length, 0);
    const done = s.epics.completed.find(e => e.id === 'castle_wyrm');
    assert.equal(done.outcome, 'bind'); assert.match(done.outcomeText, /pact|sleep|bind/i);
    assert.equal(s.flags.epic_castle_wyrm, true); assert.equal(s.flags.epic_castle_wyrm_outcome, 'bind');
    assert.ok(s.journal.some(j => /Serpent|wyrm|pact/i.test(j)));
    // ending facts + fallback epilogue carry the epic outcome
    const facts = endingFacts(s);
    assert.equal(facts.epics.completed[0].id, 'castle_wyrm'); assert.equal(facts.epics.completed[0].outcome, 'bind');
    assert.match(fallbackEnding(s).epilogue, /pact|sleep|bind|wyrm/i);
    // no further boss actions
    assert.equal(act(s, 'fight').ok, false);
  });
});

test('mere_spirit and drowned_church: full stage walk to bosses, approaches parsed from natural language, outcomes apply', () => {
  withEpics(() => {
    // --- mere spirit ---
    const m = mk(55124); m.meta.turn = 3; m.flags.epic_mere_spirit_force = true;
    E.evaluateEpics(m, { turn: 3 });
    assert.equal(m.epics.active[0].id, 'mere_spirit');
    E.evaluateEpics(m, { turn: 4 });
    assert.equal(m.epics.active[0].stageId, 'hands');
    assert.ok(m.clues.some(c => c.id === 'm1' && c.found));
    m.story.truthTold = true;
    E.evaluateEpics(m, { turn: 5 });
    assert.equal(m.epics.active[0].stageId, 'bargain');
    E.evaluateEpics(m, { turn: 6 });
    assert.equal(m.epics.active[0].stageId, 'rises');
    assert.ok(m.epics.active[0].boss && m.clues.some(c => c.id === 'm2' && c.found));
    // parser: "I offer the spirit a name" -> parley; "I lay the spirit to rest" -> bind; "I fight the spirit" -> fight/flee
    let p = parseRules('I offer the spirit a name and ask what it wants', m);
    assert.equal(p[0].tool, 'EPIC_ACT'); assert.equal(p[0].args.approach, 'parley');
    p = parseRules('I bind the spirit to the mere with the old rite', m);
    assert.equal(p[0].args.approach, 'bind');
    p = parseRules('I flee from the spirit into the fog', m);
    assert.equal(p[0].args.approach, 'flee');
    // flee returns no progress and costs a little hp
    const hp0 = m.player.hp; m.meta.turn = 7;
    const fl = executeTool(m, 'player', 'EPIC_ACT', { approach: 'flee' }, { rollPacket: roll(m, 'observation', 1, 7), used: {} });
    assert.equal(fl.result.fled, true); assert.equal(fl.result.resolve, 3); assert.ok(m.player.hp < hp0);
    // parley to completion
    let r = act(m, 'parley', roll(m, 'charm', 1, 8)); assert.equal(r.result.resolve, 2);
    r = act(m, 'parley', roll(m, 'charm', 1, 9)); assert.equal(r.result.resolve, 1);
    r = act(m, 'parley', roll(m, 'charm', 1, 10)); assert.equal(r.result.completed, true);
    assert.equal(m.flags.epic_mere_spirit, true); assert.equal(m.flags.epic_mere_bargained, true);

    // --- drowned church ---
    const d = mk(55125); d.meta.turn = 4; d.flags.epic_drowned_church_force = true;
    E.evaluateEpics(d, { turn: 4 });
    assert.equal(d.epics.active[0].id, 'drowned_church');
    E.evaluateEpics(d, { turn: 5 });
    assert.equal(d.epics.active[0].stageId, 'weathercock'); assert.ok(d.clues.some(c => c.id === 'f1' && c.found));
    E.evaluateEpics(d, { turn: 6 });
    assert.equal(d.epics.active[0].stageId, 'tide');
    E.evaluateEpics(d, { turn: 7 });
    assert.equal(d.epics.active[0].stageId, 'church');
    assert.ok(d.epics.active[0].boss && d.epics.active[0].boss.resolve === 3);
    assert.ok(d.clues.some(c => c.id === 'f2' && c.found) && d.clues.some(c => c.id === 'f3' && c.found));
    p = parseRules('I ring the bell for the dead and the drowned priest', d);
    assert.equal(p[0].tool, 'EPIC_ACT'); assert.equal(p[0].args.approach, 'ring');
    p = parseRules('I am ringing the bell for the dead while binding the priest to the lake', d);
    assert.equal(p[0].tool, 'EPIC_ACT'); assert.equal(p[0].args.approach, 'ring', 'gerunds parse too');
    p = parseRules('I steal the ledger from the drowned church', d);
    assert.equal(p[0].args.approach, 'plunder');
    // ring to completion (observation)
    d.meta.turn = 8;
    r = act(d, 'ring', roll(d, 'observation', 1, 8)); assert.equal(r.result.resolve, 2);
    r = act(d, 'ring', roll(d, 'observation', 1, 9)); assert.equal(r.result.resolve, 1);
    r = act(d, 'ring', roll(d, 'observation', 1, 10));
    assert.equal(r.result.completed, true); assert.equal(r.result.outcome, 'ring');
    assert.equal(d.flags.epic_drowned_church, true); assert.equal(d.flags.forest_bond, true);
    const done = d.epics.completed.find(e => e.id === 'drowned_church');
    assert.match(done.outcomeText, /bell|sinks|dead/i);
    assert.equal(publicView(d).epics.completed[0].outcome, 'ring');
  });
});

test('turn loop: epic triggers in a real playTurn response, advances next turn, and EPIC_ACT is parsed/applied from freeform input', async () => {
  const old = process.env.EG_EPICS; process.env.EG_EPICS = '1';
  try {
    const s = mk(41001); s.meta.sessionId = 'epic-loop';
    s.flags.epic_castle_wyrm_force = true;
    const client = fakeClient();
    let res = await playTurn(s, { action: 'I wait and listen for a moment.', client });
    assert.equal(res.ok, true); assert.equal(res.partial, false);
    assert.ok(res.events.some(e => e.type === 'EPIC_TRIGGER' && e.payload.epicId === 'castle_wyrm'), 'trigger is part of the turn');
    assert.equal(res.view.epics.active[0].id, 'castle_wyrm');
    assert.ok(res.timing && res.view);
    res = await playTurn(s, { action: 'I look around the taproom for anything out of place.', client });
    assert.equal(res.view.epics.active[0].stageId, 'stair', 'stage advanced on the following turn');
    s.story.truthTold = true;
    res = await playTurn(s, { action: 'I ask Bram what he knows about the keep.', client });
    assert.equal(res.view.epics.active[0].stageId, 'feeding');
    res = await playTurn(s, { action: 'I wait and listen again.', client });
    assert.equal(res.view.epics.active[0].stageId, 'one_eye');
    assert.ok(res.view.epics.active[0].boss && res.view.epics.active[0].boss.resolve === 3);
    res = await playTurn(s, { action: 'I bind the wyrm with the old pact and prayer-chain.', client });
    assert.equal(res.intent.intents[0].tool, 'EPIC_ACT');
    assert.equal(res.intent.intents[0].args.approach, 'bind');
    const pr = res.playerResults.find(r => r.tool === 'EPIC_ACT');
    assert.ok(pr && pr.ok, 'EPIC_ACT executed through the turn loop');
    assert.ok(pr.result && typeof pr.result.success === 'boolean' && typeof pr.result.resolve === 'number');
  } finally {
    if (old === undefined) delete process.env.EG_EPICS; else process.env.EG_EPICS = old;
  }
});
