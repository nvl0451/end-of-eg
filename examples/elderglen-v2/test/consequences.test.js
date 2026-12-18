'use strict';
// Act I consequences: the room reacts to what the player says, the Ram ejects trouble, warrants become arrests.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const { executeTool, executeDirectorTool } = require('../engine/commit.js');
const CON = require('../engine/consequences.js');
const Social = require('../engine/social.js');
const { buildHistory, playTurn } = require('../engine/turn.js');
const { fallbackEnding, defaultVerdict } = require('../agents/ending.js');

const CFG = { maxChars: 8, castMode: 'full', difficulty: 'standard', budgetUSD: 1, godEntity: 'Hermes', persona: 'a disgraced city detective with a sharp eye and a soft spot for lost causes', language: 'English', bloodsport: false, seed: 41001 };
function mk(seed = 41001, turn = 1) {
  const s = W.createSkeleton({ ...CFG, seed });
  s.meta.sessionId = 'eg2-cons-' + seed; s.meta.turn = turn;
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  return s;
}
function rp(state, turn, rolls = {}) {
  const p = require('../engine/rng.js').buildRollPacket(state.meta.seed, turn, ['player', ...state.roster]);
  for (const [id, v] of Object.entries(rolls)) for (const k of Object.keys(p.actors[id])) p.actors[id][k] = v;
  return p;
}
function guardOf(state) { const id = state.roster.find(x => CON.isGuardChar(state, state.characters[x])); if (!id) throw new Error('no guard in cast: ' + state.roster.join(',')); return id; }
function ctx(state, turn, rolls) { return { rollPacket: rp(state, turn, rolls), used: {} }; }
function say(state, text, args = {}, turn = state.meta.turn) {
  state.meta.turn = turn;
  return executeTool(state, 'player', 'SAY', { text, ...args }, ctx(state, turn));
}

test('unaddressed hostile shouting makes the room react, raises heat, then Bram warns and throws the player out with a bar ban', () => {
  const s = mk(41001, 1);
  assert.equal(s.player.location, 'tavern');
  const bram0 = s.characters.bram.affect.anger;
  // neutral public question: the room notices, nobody is angered, no heat
  let r = say(s, 'Who is the killer here?');
  assert.equal(r.ok, true); assert.equal(r.result.target, null);
  assert.ok(r.events.map(id => s.eventLog.find(e => e.id === id)).some(e => e.type === 'ROOM_REACTS' && e.payload.hostile === false));
  assert.equal(s.player.heat, 0);
  // first hostile scream at nobody in particular: room reacts, heat +1, tick turns it into Bram's warning
  r = say(s, 'You are all useless bastards and I am done asking nicely!', { volume: 'shout' });
  assert.equal(r.result.social.outcome, 'outburst');
  assert.ok(r.events.map(id => s.eventLog.find(e => e.id === id)).some(e => e.type === 'ROOM_REACTS' && e.payload.hostile === true));
  assert.equal(s.player.heat, 1);
  assert.ok(s.characters.bram.affect.anger > bram0 || s.characters.mira.affect.anger > 0, 'listeners grow angrier');
  let fx = CON.tick(s, 1);
  assert.ok(fx.events.some(e => e.type === 'WARNING' && /out that door/i.test(e.payload.text)), 'first outburst gets a warning');
  assert.equal(s.player.location, 'tavern');
  // second outburst next turn: Bram and the regulars eject the player and bar the door
  s.meta.turn = 2;
  say(s, 'Fuck every one of you, especially the Lord!', { volume: 'shout' }, 2);
  fx = CON.tick(s, 2);
  const eject = fx.events.find(e => e.type === 'EJECTED');
  assert.ok(eject, 'second outburst ejects: ' + JSON.stringify(fx.events));
  assert.equal(s.player.location, 'village_square');
  assert.match(eject.payload.text, /barred|not welcome back/i);
  const until = CON.tavernBanUntil(s);
  assert.ok(until > 2);
  // barred: walking back in is rejected until the ban expires
  s.meta.turn = 3;
  const mv = executeTool(s, 'player', 'MOVE', { to: 'tavern' }, ctx(s, 3));
  assert.equal(mv.ok, false); assert.match(mv.rejected, /barred/i);
  s.meta.turn = until;
  const mv2 = executeTool(s, 'player', 'MOVE', { to: 'tavern' }, ctx(s, until));
  assert.equal(mv2.ok, true, 'the ban expires: ' + JSON.stringify(mv2.rejected || mv2.result));
});

test('insulting a named NPC to their face always backfires (never a successful social roll) and raises heat', () => {
  const s = mk(41001, 3);
  s.characters.bram.affect.trust = 0.9; // even a warm relationship does not survive a slur
  const heat0 = s.player.heat;
  const r = executeTool(s, 'player', 'SAY', { target: 'bram', text: 'You are a stupid whore and your ale tastes like piss.' }, ctx(s, 3));
  assert.equal(r.ok, true);
  assert.equal(r.result.social.outcome, 'backfire');
  assert.ok(s.player.heat > heat0);
  assert.ok((s.social.banUntil.bram || 0) > 3, 'Bram refuses to talk for a couple of turns');
  assert.ok(s.eventLog.some(e => e.turn === 3 && e.type === 'SOCIAL_BACKFIRE'));
});

test('addressing an absent character falls back to speech to the room (and still triggers the room reaction)', () => {
  const s = mk(41001, 4);
  assert.equal(s.characters.lord_harmon.location, 'lord_castle');
  const r = executeTool(s, 'player', 'SAY', { target: 'lord_harmon', text: 'Lord Harmon is a coward and his wife is a whore.' }, ctx(s, 4));
  assert.equal(r.ok, true);
  assert.equal(r.result.target, null);
  assert.equal(r.result.social.outcome, 'outburst');
  assert.ok(s.eventLog.some(e => e.turn === 4 && e.type === 'ROOM_REACTS' && e.payload.hostile));
  assert.ok(s.player.heat >= 1);
});

test('punching the guard records a crime and an open warrant; next turn the watch detains the player -> arrest ending', () => {
  const s = mk(41001, 7);
  const gid = guardOf(s); const guard = s.characters[gid];
  guard.location = 'tavern';
  // player punches the guard in the tavern with witnesses present
  const atk = executeTool(s, 'player', 'ATTACK', { target: gid }, ctx(s, 7, { player: 5 }));
  assert.equal(atk.ok, true, JSON.stringify(atk.rejected));
  assert.equal(s.legal.crimes.filter(c => c.actor === 'player' && c.type === 'assault').length, 1);
  const warrant = s.legal.warrants.find(w => w.crimeId === s.legal.crimes[0].id);
  assert.ok(warrant && warrant.status === 'open', 'a warrant is opened for the witnessed assault');
  assert.equal(s.player.wantedLevel, 1);
  assert.ok(s.eventLog.some(e => e.turn === 7 && e.type === 'WARRANT'));
  // same turn: no arrest yet (the hint executes first, the watch moves after)
  let fx = CON.tick(s, 7);
  assert.equal(fx.events.some(e => e.type === 'EJECTED'), false);
  // next turn: guard is face to face with the player and the roll succeeds -> DETAIN(player) is executed by the kernel
  s.meta.turn = 8;
  s.rolls = rp(s, 8, { [gid]: 1 });
  fx = CON.tick(s, 8);
  assert.equal(s.player.arrested, true);
  assert.ok(s.pendingEnding && s.pendingEnding.reason === 'arrested', 'arrest sets the ending: ' + JSON.stringify(s.pendingEnding));
  assert.equal(warrant.status, 'served');
  assert.ok(s.eventLog.some(e => e.turn === 8 && e.type === 'ARREST' && e.payload.target === 'player'));
  const arrestEv = s.eventLog.find(e => e.turn === 8 && e.type === 'ARREST');
  assert.match(arrestEv.payload.reason, /assault/);
  // ending mapping: arrest is a retaliated ending with its own title and clear text
  s.endingReason = s.pendingEnding;
  assert.equal(defaultVerdict(s), 'retaliated');
  assert.equal(fallbackEnding(s).title, 'The Cells Under the Keep');
  assert.match(fallbackEnding(s).epilogue, /taken by King Cobra|cells under the keep/i);
});

test('NPC DETAIN(player) / THREATEN(player) work directly; a failed detention raises heat and keeps the warrant open', () => {
  const s = mk(41001, 9);
  const gid = guardOf(s); const guard = s.characters[gid]; guard.location = 'tavern';
  // without a warrant or a witnessed crime from this turn an NPC cannot seize the player
  const noCause = executeTool(s, gid, 'DETAIN', { target: 'player', reason: 'being rude' }, ctx(s, 9, { [gid]: 1 }));
  assert.equal(noCause.ok, false); assert.match(noCause.rejected, /no warrant|witnessed crime/i);
  // the watch has an open warrant for an earlier assault
  s.legal.warrants.push({ id: 'warrant_1', crimeId: null, type: 'assault', turn: 8, status: 'open', reason: 'assault at tavern' });
  // failed attempt: roll 100 never succeeds; the player has no affect object, so the failure path must not crash
  const fail = executeTool(s, gid, 'DETAIN', { target: 'player', reason: 'assault' }, ctx(s, 9, { [gid]: 100 }));
  assert.equal(fail.ok, true); assert.equal(fail.result.arrested, false);
  const heatAfterFail = s.player.heat;
  const df = s.eventLog.filter(e => e.turn === 9 && e.type === 'DETAIN_FAILED');
  assert.equal(df.length, 1); assert.match(df[0].payload.text, /twist free|still stands/);
  // successful attempt
  const ok = executeTool(s, gid, 'DETAIN', { target: 'player', reason: 'insulting the Lord' }, ctx(s, 9, { [gid]: 1 }));
  assert.equal(ok.ok, true); assert.equal(ok.result.arrested, true);
  assert.equal(s.pendingEnding.reason, 'arrested');
  assert.ok(heatAfterFail >= 1);
  // a Lord threatening the player is no longer rejected as an invalid target
  const s2 = mk(41001, 10);
  s2.characters.lord_harmon.location = 'tavern';
  const th = executeTool(s2, 'lord_harmon', 'THREATEN', { target: 'player', demand: 'Stay out of my village.' }, ctx(s2, 10, { lord_harmon: 1 }));
  assert.equal(th.ok, true, JSON.stringify(th.rejected));
  assert.equal(th.result.target, 'player');
  assert.ok(s2.player.heat >= 1);
  assert.ok(s2.eventLog.some(e => e.turn === 10 && e.type === 'THREATEN' && e.targets.includes('player')));
});

test('high Lord patience plus open defiance issues an arrest order; playTurn ending phase records the arrest ending', async () => {
  const s = mk(41001, 5);
  s.clocks.lord_patience.value = 6; s.player.heat = 2;
  const fx = CON.tick(s, 5);
  const w = fx.events.find(e => e.type === 'WARRANT' && e.actor === 'lord_harmon');
  assert.ok(w, 'Lord patience threshold creates a warrant: ' + JSON.stringify(fx.events));
  assert.equal(s.flags.lordArrestOrder, true);
  // now drive a real playTurn: guard in the tavern, Lord impatient, player punches someone -> next turn arrest ends the game
  const s2 = mk(41001, 1);
  const gid = guardOf(s2); const guard = s2.characters[gid]; guard.location = 'tavern';
  s2.characters.lord_harmon.location = 'tavern';
  s2.flags.lordArrestOrder = false; s2.clocks.lord_patience.value = 6;
  // the guard has full combat skill so the detention roll almost always succeeds; the player only throws the punch on turn 1
  guard.skills = { ...(guard.skills || {}), combat: 5 };
  let turnNo = 0, intentCalls = 0;
  const client = {
    async call(req) {
      if (req.kind === 'intent') { intentCalls++; return { json: { intents: intentCalls === 1 ? [{ tool: 'ATTACK', args: { target: gid } }] : [{ tool: 'WAIT', args: { reason: 'standing still' } }] } }; }
      if (req.kind === 'character') return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} } };
      if (req.kind === 'director') return { json: { narration: 'The taproom goes still after the blow.', commands: [] } };
      if (req.kind === 'ending') return { json: { commands: [] } };
      return { json: {} };
    }
  };
  let res = null; let arrestedTurn = 0;
  for (let i = 0; i < 12 && !arrestedTurn; i++) {
    turnNo++;
    res = await playTurn(s2, { action: turnNo === 1 ? 'I punch the guard in the face.' : 'I wait.', client });
    if (res.ending || s2.meta.phase === 'over') { arrestedTurn = turnNo; break; }
  }
  assert.ok(arrestedTurn > 0, 'the arrest eventually ends the run: phase=' + s2.meta.phase + ' heat=' + s2.player.heat + ' pending=' + JSON.stringify(s2.pendingEnding));
  assert.equal(s2.ending.verdict, 'retaliated');
  assert.ok(s2.ending.title && /Cells Under the Keep/i.test(s2.ending.title), 'ending title: ' + s2.ending.title);
  assert.ok(s2.ending.fates && s2.ending.fates.length === s2.roster.length);
  assert.equal(buildHistory(s2).length, arrestedTurn, 'history keeps every turn including the final arrest turn');
});

test('buildHistory returns the whole saved transcript (action, narration, dialogue, key events)', () => {
  const s = mk(41001, 2);
  s.runLog = [];
  s.recent.push({ turn: 1, loc: 'tavern', narration: 'The room turns toward you.' });
  s.recent.push({ turn: 2, loc: 'tavern', narration: 'Bram points at the door.' });
  s.runLog.push({ turn: 2, action: 'I scream at everyone.', loc: 'tavern', intents: [{ tool: 'SAY', args: { text: 'I scream at everyone.' } }], narration: 'Bram points at the door.' });
  s.eventLog.push({ id: 'e1', turn: 2, type: 'SAY', actor: 'player', targets: [], location: 'tavern', payload: { text: 'I scream at everyone.', name: 'You' } });
  s.eventLog.push({ id: 'e2', turn: 2, type: 'ROOM_REACTS', actor: 'bram', targets: ['player'], location: 'tavern', payload: { text: 'Bram turns on you.', hostile: true } });
  const h = buildHistory(s);
  assert.equal(h.length, 2);
  assert.equal(h[0].turn, 1); assert.match(h[0].narration, /room turns/);
  assert.equal(h[1].turn, 2); assert.equal(h[1].action, 'I scream at everyone.');
  assert.equal(h[1].dialogue[0].name, 'You');
  assert.ok(h[1].events.some(e => e.type === 'ROOM_REACTS' && /Bram turns on you/.test(e.text)));
});
