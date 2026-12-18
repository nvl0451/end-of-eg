'use strict';
// The Black Keep gate: a shut gate keeps Lord/Lady inside and unreachable from the step; the gate guard holds it;
// word of the stranger's tavern conduct reaches the keep and the watch.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const { executeTool } = require('../engine/commit.js');
const CON = require('../engine/consequences.js');
const Gates = require('../engine/gates.js');
const R = require('../engine/rules.js');
const ST = require('../engine/story.js');
const { buildRollPacket } = require('../engine/rng.js');
const { buildObservation } = require('../agents/character.js');
const { buildDirectorContext } = require('../agents/director.js');
const { fallbackEnding, defaultVerdict } = require('../agents/ending.js');
const { presentTurn } = require('../engine/turn.js');

const CFG = { maxChars: 8, castMode: 'full', difficulty: 'standard', budgetUSD: 1, godEntity: 'Hermes', persona: 'a stranger', language: 'English', bloodsport: false, seed: 41001 };
function mk(seed = 41001, turn = 3) {
  const s = W.createSkeleton({ ...CFG, seed });
  s.meta.sessionId = 'eg2-gate-' + seed; s.meta.turn = turn;
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  return s;
}
function guardOf(state) { const id = state.roster.find(x => CON.isGuardChar(state, state.characters[x])); assert.ok(id, 'a roster guard exists: ' + state.roster.join(',')); return id; }
function rp(state, turn, rolls = {}) {
  const p = buildRollPacket(state.meta.seed, turn, ['player', ...state.roster]);
  for (const [id, v] of Object.entries(rolls)) for (const k of Object.keys(p.actors[id])) p.actors[id][k] = v;
  return p;
}
function ctx(state, turn, rolls) { return { rollPacket: rp(state, turn, rolls), used: {} }; }

test('shut keep gate: the guard holds the step, Lord/Lady are inside and unreachable, speech at the gate goes to the guard', () => {
  const s = mk(41001, 3);
  const gid = guardOf(s);
  assert.equal(s.story.gatesOpen.castle_in, undefined, 'castle gate starts shut');
  const mv = executeTool(s, 'player', 'MOVE', { to: 'lord_castle' }, ctx(s, 3));
  assert.equal(mv.ok, true);
  const fx = CON.tick(s, 3);
  const block = fx.events.find(e => e.type === 'GATE_BLOCKED');
  assert.ok(block, 'arrival at the shut gate is blocked: ' + JSON.stringify(fx.events));
  assert.match(block.payload.text, /gate of the Black Keep is shut/i);
  assert.equal(block.actor, gid, 'the roster guard is stationed on the gate');
  assert.equal(s.characters[gid].location, 'lord_castle');
  assert.equal(s.characters.lord_harmon.location, 'lord_castle');
  assert.equal(Gates.atClosedCastleGate(s), true);
  assert.equal(Gates.insideKeep(s, s.characters.lord_harmon), true);

  // speaking to the Lord from the step is speech at the gate: the target is dropped, the guard answers, the Lord does not hear it
  const lordAnger0 = s.characters.lord_harmon.affect.anger;
  const say = executeTool(s, 'player', 'SAY', { target: 'lord_harmon', text: 'Lord Harmon, you coward, come out and face me!' }, ctx(s, 3));
  assert.equal(say.ok, true);
  assert.equal(say.result.target, null, 'Lord inside is not a valid target from the step');
  const evs = say.events.map(id => s.eventLog.find(e => e.id === id)).filter(Boolean);
  assert.ok(evs.some(e => e.type === 'SAY' && e.actor === gid && /gate|step|business/i.test(e.payload.text)), 'the gate guard answers instead: ' + JSON.stringify(evs.map(e => e.type + ':' + e.actor)));
  assert.equal(s.characters.lord_harmon.affect.anger, lordAnger0, 'the Lord inside does not react to words at the gate');

  // social / combat tools aimed at the Lord from the step are rejected by the closed gate
  for (const [tool, args] of [['OFFER', { target: 'lord_harmon', terms: 'Open the gate.' }], ['ACCUSE', { target: 'lord_harmon', evidence: ['c1'], reason: 'test' }], ['ATTACK', { target: 'lord_harmon' }], ['THREATEN', { target: 'lord_harmon', demand: 'Open!' }]]) {
    const r = executeTool(s, 'player', tool, args, ctx(s, 3));
    assert.equal(r.ok, false, tool + ' should be rejected at the shut gate: ' + JSON.stringify(r.result));
    assert.match(r.rejected, /keep gate is shut/i, tool + ': ' + r.rejected);
  }

  // observations: Lord/Lady inside do not see or hear the player; the gate guard does
  const roll = rp(s, 3);
  const lordObs = buildObservation(s, s.characters.lord_harmon, roll, 3, { playerOutcomes: [{ tool: 'SAY', ok: true, result: {} }], playerAction: 'Lord Harmon, you coward, come out!' });
  assert.equal(lordObs.scene.playerAction, null);
  assert.equal(lordObs.scene.playerPublicOutcomes.length, 0);
  assert.ok(!lordObs.scene.presentVisible.some(p => p.id === 'player'), 'player is not visible inside the hall');
  assert.deepEqual(lordObs.scene.gate, { space: 'castle_in', open: false, youAreInside: true });
  assert.ok(!lordObs.scene.newEvents.some(e => e.actor === 'player'), 'player events at the gate do not reach the hall');
  const guardObs = buildObservation(s, s.characters[gid], roll, 3, { playerOutcomes: [{ tool: 'SAY', ok: true, result: {} }], playerAction: 'Lord Harmon, you coward, come out!' });
  assert.equal(guardObs.scene.playerAction, 'Lord Harmon, you coward, come out!');
  assert.ok(guardObs.scene.presentVisible.some(p => p.id === 'player'));
  assert.deepEqual(guardObs.scene.gate, { space: 'castle_in', open: false, youAreInside: false });
  assert.ok(!guardObs.scene.presentVisible.some(p => p.id === 'lord_harmon'), 'the guard on the step does not see the Lord inside');

  // the player's turn payload must not show dialogue spoken inside the hall (lord/lady talking to each other)
  s.eventLog.push({ id: 'gate_t_say_inside', turn: 3, seq: 9001, type: 'SAY', actor: 'lord_harmon', targets: ['lady_harmon'], location: 'lord_castle', payload: { text: 'Who whispered to you before Pike died?', name: 'Lord Harmon', target: 'lady_harmon' } });
  const pres = presentTurn(s, 3);
  assert.ok(!pres.dialogue.some(d => d.id === 'lord_harmon'), 'speech inside the hall is not shown to the player on the step: ' + JSON.stringify(pres.dialogue.map(d => d.id)));
  assert.ok(!pres.events.some(e => e.actor === 'lord_harmon'), 'events inside the hall are hidden from the player on the step');

  // Director context knows the player is outside the shut gate, not in the hall
  const dctx = buildDirectorContext(s, { turn: 3, action: 'I go to the castle.', intents: [], playerResults: [], characterResults: [], events: [], dialogue: [] });
  assert.equal(dctx.playerSpace.atClosedGate, true);
  assert.equal(dctx.playerSpace.gate, 'castle_in');
  assert.equal(dctx.playerSpace.inside, false);
  assert.equal(dctx.story.castleGateOpen, false);
  assert.equal(dctx.characters.find(c => c.id === 'lord_harmon').inside, true);
});

test('lingering at the shut gate: the guard walks the player back to the square; opening the gate makes Lord/Lady reachable', () => {
  const s = mk(41001, 3);
  const gid = guardOf(s);
  const home = s.characters[gid].location;
  executeTool(s, 'player', 'MOVE', { to: 'lord_castle' }, ctx(s, 3));
  CON.tick(s, 3);
  // next turn still at the shut gate, gate not opened -> turned away
  s.meta.turn = 4;
  const fx = CON.tick(s, 4);
  const away = fx.events.find(e => e.type === 'GATE_TURNED_AWAY');
  assert.ok(away, 'lingering on the shut step gets the player marched off: ' + JSON.stringify(fx.events));
  assert.equal(s.player.location, 'village_square');
  assert.equal(s.characters[gid].location, home, 'the borrowed guard returns to his post');
  // opening the gate (legitimately) makes the Lord reachable
  const s2 = mk(41001, 3);
  s2.story.gatesOpen.castle_in = 'report';
  s2.player.location = 'lord_castle';
  const roll = rp(s2, 3);
  const obs = buildObservation(s2, s2.characters.lord_harmon, roll, 3, { playerOutcomes: [], playerAction: 'I bow and state my business.' });
  assert.equal(obs.scene.gate.open, true);
  assert.ok(obs.scene.presentVisible.some(p => p.id === 'player'));
  assert.equal(obs.scene.playerAction, 'I bow and state my business.');
  const say = executeTool(s2, 'player', 'SAY', { target: 'lord_harmon', text: 'My lord, I bring word of the tavern.' }, ctx(s2, 3));
  assert.equal(say.ok, true);
  assert.equal(say.result.target, 'lord_harmon');
});

test('a wanted player at the shut gate is seized by the gate guard, jailed with a death sentence, and executed after 3 nights', () => {
  const s = mk(41001, 7);
  const gid = guardOf(s);
  // witnessed assault by the player in the tavern on turn 7 -> open capital warrant
  R.addCrime(s, 'player', 'assault', 'tavern', ['bram', 'mira', 'local_heckler'].filter(id => s.characters[id]));
  assert.equal(s.legal.warrants.length, 1);
  assert.ok(s.legal.warrants[0].severity === 'capital');
  s.meta.turn = 8; s.player.location = 'lord_castle';
  s.rolls = rp(s, 8, { [gid]: 1 }); // forced successful combat roll for the guard
  const fx = CON.tick(s, 8);
  assert.ok(s.player.jailed, 'gate guard jails the wanted player: ' + JSON.stringify(s.player.jailed));
  assert.equal(s.player.jailed.sentence, 'death');
  assert.equal(s.pendingEnding, undefined, 'arrest does not end the story on the spot');
  assert.equal(s.player.arrested, true);
  assert.ok(s.eventLog.some(e => e.turn === 8 && e.type === 'ARREST' && e.payload.target === 'player'));
  assert.ok(fx.events.some(e => e.type === 'GATE_BLOCKED'));
  const until = s.player.jailed.untilTurn;
  s.meta.turn = until; const ex = CON.tick(s, until);
  assert.equal(s.player.jailed, null);
  assert.ok(ex.events.some(e => e.type === 'EXECUTED'));
  assert.ok(s.pendingEnding && s.pendingEnding.reason === 'executed');
  assert.equal(defaultVerdict(s), 'slain');
  assert.equal(fallbackEnding(s).title, 'Hanged in the Square');
});

test('word of tavern chaos reaches the Lord and the watch: reports, insults and rumours update their beliefs and cityWatch', () => {
  const s = mk(41001, 1);
  const lord = s.characters.lord_harmon;
  // a hostile shout at the tavern mentioning the Lord reaches the keep
  const r = executeTool(s, 'player', 'SAY', { text: 'The Lord is a whore and a bastard and his whole keep stinks!', volume: 'shout' }, ctx(s, 1));
  assert.equal(r.ok, true);
  assert.equal(r.result.social.outcome, 'outburst');
  assert.ok((lord.beliefs.rumorsHeard || []).some(x => x.source === 'rumour' && /stranger/i.test(x.text) && /shouting|insults|filth/i.test(x.text)), 'Lord gets word of the outburst: ' + JSON.stringify((lord.beliefs.rumorsHeard || []).slice(-3)));
  // a witnessed player crime sends a watch report + opens a warrant the Lord's cityWatch shows
  R.addCrime(s, 'player', 'assault', 'tavern', ['bram', 'mira']);
  assert.ok((lord.beliefs.rumorsHeard || []).some(x => x.source === 'watch' && /stranger committed assault/i.test(x.text)), 'Watch report reaches the Lord: ' + JSON.stringify((lord.beliefs.rumorsHeard || []).slice(-2)));
  const roll = rp(s, 1);
  const obs = buildObservation(s, lord, roll, 1, {});
  assert.ok(obs.cityWatch && obs.cityWatch.openWarrants.length === 1 && /assault/i.test(obs.cityWatch.openWarrants[0].reason));
  assert.ok(obs.beliefs.rumorsHeard.some(x => /stranger committed assault/i.test(x.text)));
  // gossip about the stranger crosses to the keep and the watch even if started in the tavern
  const gid = guardOf(s);
  const rumor = R.addRumor(s, 'bram', 'The stranger insulted the Lord and struck Mira in the Ram before the whole room.', { location: 'tavern' });
  assert.ok(rumor.targets.includes('lord_harmon'), 'rumour target list includes the Lord: ' + JSON.stringify(rumor.targets));
  assert.ok(rumor.targets.includes(gid));
  assert.ok((lord.beliefs.rumorsHeard || []).some(x => /insulted the Lord and struck Mira/i.test(x.text)));
  // the gate guard's observation also carries cityWatch
  const guard = s.characters[gid]; guard.location = 'tavern';
  const gobs = buildObservation(s, guard, roll, 1, {});
  assert.ok(gobs.cityWatch && gobs.cityWatch.openWarrants.length === 1);
});
