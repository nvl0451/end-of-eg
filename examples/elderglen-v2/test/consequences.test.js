'use strict';
// Act I consequences: the room reacts to what the player says, the Ram ejects trouble, warrants become arrests.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const { executeTool, executeDirectorTool } = require('../engine/commit.js');
const CON = require('../engine/consequences.js');
const Jail = require('../engine/jail.js');
const R = require('../engine/rules.js');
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
  const c4 = ctx(s, 4); c4.read = { hostile: true, approach: 'insult', targets: {} };
  const r = executeTool(s, 'player', 'SAY', { target: 'lord_harmon', text: 'Lord Harmon is a coward and his wife is a whore.' }, c4);
  assert.equal(r.ok, true);
  assert.equal(r.result.target, null);
  assert.equal(r.result.social.outcome, 'outburst');
  assert.ok(s.eventLog.some(e => e.turn === 4 && e.type === 'ROOM_REACTS' && e.payload.hostile));
  assert.ok(s.player.heat >= 1);
});

test('punching the guard records a serious crime and an open warrant; next turn the watch jails the player; after 3 nights the hangman takes them (executed ending)', () => {
  const s = mk(41001, 7);
  const gid = guardOf(s); const guard = s.characters[gid];
  guard.location = 'tavern';
  // player punches the guard in the tavern with witnesses present
  const atk = executeTool(s, 'player', 'ATTACK', { target: gid }, ctx(s, 7, { player: 5 }));
  assert.equal(atk.ok, true, JSON.stringify(atk.rejected));
  const crime = s.legal.crimes.find(c => c.actor === 'player' && c.type === 'assault');
  assert.ok(crime && crime.severity === 'capital', 'assault is a capital crime');
  const warrant = s.legal.warrants.find(w => w.crimeId === crime.id);
  assert.ok(warrant && warrant.status === 'open' && warrant.severity === 'capital', 'a require-witness warrant opens for the assault');
  assert.equal(s.player.wantedLevel, 1);
  assert.ok(s.eventLog.some(e => e.turn === 7 && e.type === 'WARRANT'));
  // same turn: no arrest yet (the hint executes first, the watch moves after)
  let fx = CON.tick(s, 7);
  assert.equal(fx.events.some(e => e.type === 'EJECTED'), false);
  // next turn: guard is face to face with the player and the roll succeeds -> DETAIN(player) jails the player with a death sentence
  s.meta.turn = 8;
  s.rolls = rp(s, 8, { [gid]: 1 });
  fx = CON.tick(s, 8);
  assert.equal(s.player.arrested, true);
  assert.ok(s.player.jailed && s.player.jailed.untilTurn === 11, 'detention puts the player in the cells for 3 nights: ' + JSON.stringify(s.player.jailed));
  assert.equal(s.player.jailed.sentence, 'death', 'a serious crime carries a death sentence');
  assert.equal(s.pendingEnding, undefined, 'arrest no longer ends the story on the spot');
  assert.equal(warrant.status, 'served');
  const arrestEv = s.eventLog.find(e => e.turn === 8 && e.type === 'ARREST');
  assert.match(arrestEv.payload.reason, /assault/);
  const jailedEv = s.eventLog.find(e => e.turn === 8 && e.type === 'JAILED');
  assert.equal(jailedEv.payload.sentence, 'death');
  assert.match(jailedEv.payload.text, /hang|executed/i);
  // doing nothing: still jailed on 9 and 10, executed at dawn on 11 (ending, game over)
  s.meta.turn = 9; CON.tick(s, 9); assert.ok(s.player.jailed, 'still in the cell on turn 9');
  s.meta.turn = 10; CON.tick(s, 10); assert.ok(s.player.jailed, 'still in the cell on turn 10');
  s.meta.turn = 11; const ex = CON.tick(s, 11);
  assert.equal(s.player.jailed, null, 'taken out of the cell on turn 11');
  assert.ok(ex.events.some(e => e.type === 'EXECUTED' && /hang/i.test(e.payload.text)), 'execution event: ' + JSON.stringify(ex.events.map(e => e.type)));
  assert.ok(s.pendingEnding && s.pendingEnding.reason === 'executed', 'execution is the ending: ' + JSON.stringify(s.pendingEnding));
  assert.equal(s.endingReason.reason, 'executed');
  assert.equal(defaultVerdict(s), 'slain');
  assert.equal(fallbackEnding(s).title, 'Hanged in the Square');
});

test('a minor crime (theft) is served: release after 3 nights with no execution', () => {
  const s = mk(41001, 9);
  R.addCrime(s, 'player', 'theft', 'tavern', ['bram']);
  const w = s.legal.warrants.find(x => x.status === 'open');
  assert.ok(w && w.severity === 'minor');
  const jr = Jail.jailPlayer(s, { by: 'the watch', byId: guardOf(s), reason: 'theft at the tavern', turn: 9, nights: 3 });
  assert.equal(jr.sentence, 'release');
  assert.equal(s.player.jailed.sentence, 'release');
  s.meta.turn = 10; CON.tick(s, 10); assert.ok(s.player.jailed);
  s.meta.turn = 11; CON.tick(s, 11); assert.ok(s.player.jailed);
  s.meta.turn = 12; const rel = CON.tick(s, 12);
  assert.equal(s.player.jailed, null);
  assert.equal(s.player.location, 'village_square');
  assert.ok(rel.events.some(e => e.type === 'RELEASED'));
  assert.equal(s.pendingEnding, undefined);
});

test('NPC DETAIN(player) / THREATEN(player): without cause rejected, with an open warrant the seizure is deterministic (no dice) and jails; THREATEN works', () => {
  const s = mk(41001, 9);
  const gid = guardOf(s); const guard = s.characters[gid]; guard.location = 'tavern';
  // without a warrant or a witnessed crime from this turn an NPC cannot seize the player
  const noCause = executeTool(s, gid, 'DETAIN', { target: 'player', reason: 'being rude' }, ctx(s, 9, { [gid]: 1 }));
  assert.equal(noCause.ok, false); assert.match(noCause.rejected, /no warrant|witnessed crime/i);
  // the watch has an open warrant for an earlier assault
  s.legal.warrants.push({ id: 'warrant_1', crimeId: null, type: 'assault', turn: 8, status: 'open', reason: 'assault at tavern' });
  // even with an atrocious combat roll the NPC seizes the wanted player: no dice decides whether the arrest lands
  const ok = executeTool(s, gid, 'DETAIN', { target: 'player', reason: 'assault at tavern' }, ctx(s, 9, { [gid]: 100 }));
  assert.equal(ok.ok, true); assert.equal(ok.result.arrested, true);
  assert.ok(s.player.jailed && s.player.jailed.untilTurn === 12, 'NPC DETAIN(player) jails for 3 nights: ' + JSON.stringify(s.player.jailed));
  assert.equal(s.pendingEnding, undefined);
  // a Lord threatening the player is no longer rejected as an invalid target
  const s2 = mk(41001, 10);
  s2.characters.lord_harmon.location = 'tavern';
  const th = executeTool(s2, 'lord_harmon', 'THREATEN', { target: 'player', demand: 'Stay out of my village.' }, ctx(s2, 10, { lord_harmon: 1 }));
  assert.equal(th.ok, true, JSON.stringify(th.rejected));
  assert.equal(th.result.target, 'player');
  assert.ok(s2.player.heat >= 1);
  assert.ok(s2.eventLog.some(e => e.turn === 10 && e.type === 'THREATEN' && e.targets.includes('player')));
});

test('high Lord patience and open defiance issue a Lord arrest warrant', () => {
  const s = mk(41001, 5);
  s.clocks.lord_patience.value = 6; s.player.heat = 2;
  const fx = CON.tick(s, 5);
  const w = fx.events.find(e => e.type === 'WARRANT' && e.actor === 'lord_harmon');
  assert.ok(w, 'Lord patience threshold creates a warrant: ' + JSON.stringify(fx.events));
  assert.equal(s.flags.lordArrestOrder, true);
});

test('slander against the Lord: the referee read opens a warrant; the Lord stays in the keep, signs a decree, and the watch comes for the player; next turn they jail him', () => {
  const s = mk(41001, 1);
  s.player.location = 'village_square';
  s.characters.lord_harmon.location = 'lord_castle';
  const c1 = ctx(s, 1);
  c1.read = { hostile: true, approach: 'insult', defamesLord: true, targets: {} };
  const say = executeTool(s, 'player', 'SAY', { text: 'Lord Harmon is a tyrant and a bastard, his wife rules his bed and his house.', volume: 'public' }, c1);
  assert.equal(say.ok, true);
  assert.ok(say.result.slander && say.result.slander.crimeId, 'slander crime recorded from the referee read');
  const w = s.legal.warrants.find(x => x.status === 'open');
  assert.ok(w && w.againstLord === true && w.type === 'slander');
  assert.equal(s.player.wantedLevel, 1);
  const fx = CON.tick(s, 1);
  const dec = fx.events.find(e => e.type === 'LORD_DECREES');
  assert.ok(dec && /outlawry|watch/i.test(dec.payload.text), 'the Lord signs a decree instead of leaving the keep: ' + JSON.stringify(fx.events.map(e => e.type)));
  assert.equal(fx.events.some(e => e.type === 'LORD_COMES'), false);
  assert.equal(s.characters.lord_harmon.location, 'lord_castle', 'the Lord does not leave the keep');
  const Wt = require('../engine/watch.js');
  assert.equal(Wt.activeHunters(s).length, 2, 'two watchmen are sent');
  assert.ok(Wt.activeHunters(s).every(h => h.location === 'village_square'), 'the watch reaches the reported scene');
  assert.ok(fx.events.some(e => e.type === 'WATCH_CHALLENGE'), 'the watch challenges the visible culprit once');
  assert.equal(s.player.jailed, undefined, 'no seizure in the arrival turn');
  // next turn without moving/hiding/stopping them: seized deterministically (no dice)
  s.meta.turn = 2;
  const fx2 = CON.tick(s, 2);
  assert.ok(s.player.jailed, 'jailed on the following turn: ' + JSON.stringify(s.player.jailed));
  assert.equal(s.player.jailed.sentence, 'death');
  assert.equal(s.meta.phase, 'playing');
  // no escape: the execution falls on the deadline turn
  const due = s.player.jailed.untilTurn;
  s.meta.turn = due; const fx3 = CON.tick(s, due);
  assert.ok(fx3.events.some(e => e.type === 'EXECUTED'));
  assert.ok(s.pendingEnding && s.pendingEnding.reason === 'executed');
});

test('jail: serving time releases the player; a successful stealth/combat/charm escape breaks out, a failed attempt just costs the turn (no extra night)', () => {
  // release path is covered above; here test escape mechanics directly
  const Jail = require('../engine/jail.js');
  const s = mk(41001, 9);
  Jail.jailPlayer(s, { by: 'the watch', byId: 'guard_adder', reason: 'assault', turn: 9, nights: 3 });
  assert.equal(s.player.jailed.untilTurn, 12);
  // failed escape: the deadline stays where it was (the escape attempt uses an easy check and no longer adds a night)
  const fail = Jail.attemptEscape(s, { approach: 'stealth', rollPacket: rp(s, 9, { player: 100 }), turn: 9 });
  assert.equal(fail.escaped, false);
  assert.equal(s.player.jailed.untilTurn, 12);
  assert.ok(s.eventLog.some(e => e.type === 'JAIL_ESCAPE_FAILED'));
  // successful escape with a forced low roll -> free in the square, escape warrant opened, watch told
  const s2 = mk(41001, 9);
  Jail.jailPlayer(s2, { by: 'the watch', byId: 'guard_adder', reason: 'assault', turn: 9, nights: 3 });
  const ok = Jail.attemptEscape(s2, { approach: 'charm', rollPacket: rp(s2, 9, { player: 1 }), turn: 9 });
  assert.equal(ok.escaped, true);
  assert.equal(s2.player.jailed, null);
  assert.equal(s2.player.location, 'village_square');
  assert.ok(s2.eventLog.some(e => e.type === 'JAIL_ESCAPE'));
  assert.ok(s2.legal.warrants.some(w => w.type === 'jail_escape' && w.status === 'open'));
});

test('death row escape: getting out before the deadline avoids the execution entirely', () => {
  const s = mk(41001, 20);
  const jr = Jail.jailPlayer(s, { by: 'the watch', byId: guardOf(s), reason: 'assault', turn: 20, nights: 3, capital: true });
  assert.equal(jr.sentence, 'death'); assert.equal(s.player.jailed.untilTurn, 23);
  const ok = Jail.attemptEscape(s, { approach: 'combat', rollPacket: rp(s, 20, { player: 1 }), turn: 20 });
  assert.equal(ok.escaped, true); assert.equal(s.player.jailed, null); assert.equal(s.player.location, 'village_square');
  const fx = CON.tick(s, 23);
  assert.equal(fx.events.some(e => e.type === 'EXECUTED'), false, 'an escaped player is not executed at the old deadline');
  assert.equal(s.pendingEnding, undefined);
});

test('execution ends the run through playTurn/ending: death row past the deadline -> phase over, verdict slain, title Hanged in the Square', async () => {
  const s = mk(41001, 4);
  Jail.jailPlayer(s, { by: 'the watch', byId: guardOf(s), reason: 'assault', turn: 2, nights: 3, capital: true });
  assert.equal(s.player.jailed.untilTurn, 5);
  const client = {
    async call(req) {
      if (req.kind === 'intent') return { json: { intents: [{ tool: 'WAIT', args: { reason: 'in the cells' } }] }, entry: { ok: true } };
      if (req.kind === 'read') return { json: { hostile: false, approach: 'ask', defamesLord: false, targets: {}, jail: { action: 'wait', approach: 'stealth' } }, entry: { ok: true } };
      if (req.kind === 'character') return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} }, entry: { ok: true } };
      if (req.kind === 'director') return { json: { narration: 'At dawn the guards come for you; the square is waiting.', commands: [] }, entry: { ok: true } };
      if (req.kind === 'ending') return { json: { commands: [] }, entry: { ok: true } };
      return { json: {}, entry: { ok: true } };
    }
  };
  const res = await playTurn(s, { action: 'I wait in the cell.', client });
  assert.equal(res.ok, true);
  assert.equal(s.meta.phase, 'over');
  assert.ok(res.ending && res.ending.verdict === 'slain', JSON.stringify(res.ending && { v: res.ending.verdict, t: res.ending.title }));
  assert.equal(res.ending.title, 'Hanged in the Square');
  assert.ok((res.events || []).some(e => e.type === 'EXECUTED'));
  assert.equal(res.ending.epilogue.includes('hang') || res.ending.epilogue.length > 20, true);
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

