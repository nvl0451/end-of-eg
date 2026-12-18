'use strict';
// LLM-judged social referee + LLM-composed improvised primitives (traps/stunts) + jail escape/serve-time during playTurn.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const { executeTool } = require('../engine/commit.js');
const CON = require('../engine/consequences.js');
const Jail = require('../engine/jail.js');
const IMP = require('../engine/improvised.js');
const Gates = require('../engine/gates.js');
const { buildRollPacket } = require('../engine/rng.js');
const { playTurn } = require('../engine/turn.js');
const { analyzeRead, sanitizeRead, neutralRead } = require('../agents/read.js');
const { buildObservation } = require('../agents/character.js');

const CFG = { maxChars: 8, castMode: 'full', difficulty: 'standard', budgetUSD: 1, godEntity: 'Hermes', persona: 'a stranger', language: 'English', bloodsport: false, seed: 41001 };
function mk(seed = 41001, turn = 1) {
  const s = W.createSkeleton({ ...CFG, seed });
  s.meta.sessionId = 'eg2-sandbox-' + seed; s.meta.turn = turn;
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  s.visual.timeOfDay = 'morning'; s.story.time = 'day';
  return s;
}
function guardOf(state) { const id = state.roster.find(x => CON.isGuardChar(state, state.characters[x])); assert.ok(id, 'guard in roster'); return id; }
function rp(state, turn, rolls = {}) {
  const p = buildRollPacket(state.meta.seed, turn, ['player', ...state.roster]);
  for (const [id, v] of Object.entries(rolls)) for (const k of Object.keys(p.actors[id])) p.actors[id][k] = v;
  return p;
}
function ctx(state, turn, rolls = {}) { return { rollPacket: rp(state, turn, rolls), used: {} }; }
function seedWithLowRoll(skill = 'stealth', max = 60, turn = 1) {
  for (let seed = 41000; seed < 41500; seed++) {
    const p = buildRollPacket(seed, turn, ['player']);
    if (p.actors.player[skill] <= max) return seed;
  }
  throw new Error('no seed');
}

test('social referee read: LLM judgment is sanitized; no keyword lists decide whether a move fits a character', async () => {
  const s = mk(41001, 1);
  // present: bram, mira, maybe a guard/heckler depending on seed; ensure mira is there
  const calls = [];
  const client = { async call(req) { calls.push(req); return { json: { hostile: false, approach: 'deal', defamesLord: false, targets: { mira: { tailored: true, reason: 'offers her a way out of the village' }, bram: { tailored: false, reason: 'insults his bar' }, bogus_id: { tailored: true } }, jail: { action: 'wait', approach: 'stealth' } }, entry: { ok: true, promptTokens: 10 } }; } };
  const res = await analyzeRead(s, 'I offer Mira a cart seat south and passage out of Elderglen.', { client });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].kind, 'read');
  assert.equal(res.read.source, 'llm');
  assert.equal(res.read.approach, 'deal');
  assert.equal(res.read.targets.mira.tailored, true);
  assert.equal(res.read.targets.bram.tailored, false);
  assert.ok(!('bogus_id' in res.read.targets));
  // neutral fallback when the LLM fails
  const bad = { async call() { throw new Error('down'); } };
  const fb = await analyzeRead(s, 'hello', { client: bad });
  assert.equal(fb.read.source, 'neutral');
  assert.equal(sanitizeRead({ hostile: 'yes', approach: 'nonsense', targets: {} }, s).approach, 'ask');
  assert.deepEqual(neutralRead().jail, { action: 'wait', approach: 'stealth' });
});

test('Social.resolve uses the referee hint instead of hardcoded want-regexes: same words, different hint -> different fit', () => {
  const Social = require('../engine/social.js');
  const s = mk(41001, 2);
  const mira = s.characters.mira; s.player.location = mira.location;
  const generic = Social.resolve(s, { targetId: 'mira', tool: 'SAY', text: 'I like bread.', turn: 2, hint: { tailored: false, approach: 'ask' } });
  assert.equal(generic.result.tailored, false);
  const s2 = mk(41001, 2); const mira2 = s2.characters.mira; s2.player.location = mira2.location;
  const tailored = Social.resolve(s2, { targetId: 'mira', tool: 'SAY', text: 'I like bread.', turn: 2, hint: { tailored: true, approach: 'deal', reason: 'it really matters to her' } });
  assert.equal(tailored.result.tailored, true);
  assert.ok(tailored.result.chance > generic.result.chance + 15, 'hinted fit raises the odds: ' + tailored.result.chance + ' vs ' + generic.result.chance);
  // an insult judged by the referee always backfires, whatever the words are
  const s3 = mk(41001, 3); const mira3 = s3.characters.mira; s3.player.location = mira3.location;
  const insult = Social.resolve(s3, { targetId: 'mira', tool: 'SAY', text: 'How kind of you.', turn: 3, hint: { approach: 'insult', hostile: true } });
  assert.equal(insult.outcome, 'backfire');
  assert.ok(s3.player.heat >= 1);
});

test('slander via SHARE_RUMOR: only the referee read defamesLord makes it a crime; that opens a warrant and brings the Lord at once', () => {
  const s = mk(41001, 1); s.player.location = 'tavern';
  const c = ctx(s, 1);
  const harmless = executeTool(s, 'player', 'SHARE_RUMOR', { text: 'The ale at the Ram is watered.' }, c);
  assert.equal(harmless.ok, true);
  assert.equal(s.legal.crimes.length, 0, 'a harmless rumour is not a crime without the referee read');
  const c2 = ctx(s, 1); c2.read = { hostile: true, approach: 'insult', defamesLord: true, targets: {} };
  const slander = executeTool(s, 'player', 'SHARE_RUMOR', { text: 'Lord Harmon is a bastard who stole the tax silver and beds his own household.' }, c2);
  assert.equal(slander.ok, true);
  assert.ok(slander.result.slander && slander.result.slander.crimeId);
  const w = s.legal.warrants.find(x => x.status === 'open');
  assert.ok(w && w.againstLord === true && w.type === 'slander');
  assert.equal(s.player.wantedLevel, 1);
});

test('improviser primitives: sanitize clamps effects; a hidden trap set on the square fires when a guard arrives, then is consumed', async () => {
  const s = mk(41001, 3); s.player.location = 'village_square';
  const gid = guardOf(s);
  s.characters[gid].location = 'tavern'; // the guard is not in the square when the trap is set
  const bad = IMP.sanitizeObject({ name: 'X', location: 'forest', trigger: { on: 'enter' }, effects: [{ type: 'damage', amount: 5, target: 'entrant' }] }, s, { actorId: 'player' });
  assert.equal(bad, null, 'cannot build in another location');
  const obj = IMP.sanitizeObject({ name: 'Rigged beam', description: 'A beam on a tripwire.', setupText: 'You rig a hidden tripwire.', triggerText: 'The beam drops on the first guard through the square.', kind: 'trap', location: 'village_square', hidden: true, trigger: { on: 'enter' }, effects: [{ type: 'damage', target: 'entrant', amount: 999, lethal: false }, { type: 'incapacitate', target: 'entrant', turns: 99 }, { type: 'bogus', target: 'all' }] }, s, { actorId: 'player', intent: 'rig a trap' });
  assert.equal(obj.effects.length, 2, 'unknown effects are dropped');
  assert.equal(obj.effects[0].amount, 25, 'damage clamped to 25');
  assert.equal(obj.effects[0].lethal, false);
  assert.equal(obj.effects[1].turns, 5, 'incapacitation clamped to 5 turns');
  // no one else is in the square at setup; guard arrives during the turn tick
  const client = { async call() { return { json: { ok: true, object: { name: 'Rigged beam', description: 'A beam on a tripwire.', setupText: 'You rig a hidden tripwire across the square.', triggerText: 'The beam drops on the first guard through the square.', kind: 'trap', location: 'village_square', hidden: true, trigger: { on: 'enter' }, effects: [{ type: 'damage', target: 'entrant', amount: 12, lethal: false }, { type: 'incapacitate', target: 'entrant', turns: 2 }] } }, entry: { ok: true } }; } };
  s.rolls = rp(s, 3, { player: 1 });
  const res = await IMP.improvise(s, { intent: 'set a hidden trap on the square for the guards', action: 'I set a trap on the square for the guards.', client, turn: 3, rollPacket: s.rolls });
  assert.equal(res.ok, true, JSON.stringify(res.rejected));
  assert.equal(res.result.armed, true);
  assert.ok(s.eventLog.some(e => e.type === 'IMPROVISE_SET'));
  // hidden trap is not visible to the guard before it fires
  const obsBefore = buildObservation(s, s.characters[gid], rp(s, 3), 3, {});
  assert.ok(!obsBefore.scene.improvised, 'hidden trap not shown to NPCs');
  // the guard enters the square later in the same turn
  s.characters[gid].location = 'village_square';
  const ticked = IMP.tick(s, 3);
  assert.equal(ticked.events.length, 1);
  const ev = ticked.events[0];
  assert.equal(ev.type, 'IMPROVISED_TRIGGERED');
  assert.equal(ev.payload.entrant, gid);
  assert.ok(ev.payload.text.length > 10);
  assert.equal(s.characters[gid].hp, 88, 'damage applied to the entrant');
  assert.ok((s.characters[gid].incapacitatedUntil || 0) >= 5, 'entrant knocked out for 2 turns');
  assert.equal(s.improvised.find(o => o.id === obj.id || o.id === res.result.objectId).consumed, true, 'trap is consumed after triggering');
  assert.equal(IMP.tick(s, 4).events.length, 0, 'a consumed trap does not fire again');
  // an incapacitated guard is no longer an active roster agent
  assert.ok(!W.actorsAlive(s).some(c => c.id === gid));
});

test('improviser "now" stunt happens immediately with bounded social effects (no hardcoded trick names)', async () => {
  const s = mk(41001, 4); s.player.location = 'village_square';
  // place one witness in the square
  const bram = s.characters.bram; bram.location = 'village_square';
  const client = { async call() { return { json: { ok: true, object: { name: 'Triple backflip', description: 'A full spinning backflip.', setupText: 'You sprint, leap and spin through a triple backflip.', triggerText: 'You land the triple backflip clean and the square stares.', kind: 'stunt', location: 'village_square', hidden: false, trigger: { on: 'now' }, effects: [{ type: 'affect', target: 'witnesses', deltas: { suspicion: -0.1, fear: 0.1, anger: -0.2 } }, { type: 'heat', delta: -1 }] } }, entry: { ok: true } }; } };
  s.rolls = rp(s, 4, { player: 1 }); s.player.heat = 2;
  const susp0 = bram.affect.suspicion, anger0 = bram.affect.anger;
  const res = await IMP.improvise(s, { intent: 'perform a triple backflip in the square', action: 'I do a triple backflip.', client, turn: 4, rollPacket: s.rolls });
  assert.equal(res.ok, true, JSON.stringify(res.rejected));
  assert.equal(res.result.triggered, true);
  assert.ok(s.eventLog.some(e => e.type === 'IMPROVISED'));
  assert.ok(bram.affect.suspicion < susp0, 'witness suspicion drops');
  assert.ok(bram.affect.anger < anger0, 'witness anger drops');
  assert.equal(s.player.heat, 1, 'heat delta applied');
  // stunts always happen (bounded effects) even on a bad roll
  const sStunt = mk(41001, 4); sStunt.player.location = 'village_square';
  sStunt.rolls = rp(sStunt, 4, { player: 100 });
  const rStunt = await IMP.improvise(sStunt, { intent: 'perform a triple backflip', action: 'I do a triple backflip.', client, turn: 4, rollPacket: sStunt.rolls });
  assert.equal(rStunt.ok, true);
  assert.equal(rStunt.result.triggered, true);
  assert.ok(sStunt.eventLog.some(e => e.type === 'IMPROVISED'));
  // a charm/ritual is ALSO reliable for the player: no dice gate on clever preparation
  const charmClient = { async call() { return { json: { ok: true, object: { name: 'Lucky charm', description: 'A knotted charm.', setupText: 'You knot a charm and speak over it.', triggerText: 'The charm glows and warms the room toward you.', kind: 'charm', location: 'village_square', hidden: false, trigger: { on: 'now' }, effects: [{ type: 'affect', target: 'witnesses', deltas: { trust: 0.1 } }] } }, entry: { ok: true } }; } };
  const s2 = mk(41001, 4); s2.player.location = 'village_square';
  s2.rolls = rp(s2, 4, { player: 100 });
  const r2 = await IMP.improvise(s2, { intent: 'make a lucky charm', action: 'I knot a lucky charm.', client: charmClient, turn: 4, rollPacket: s2.rolls });
  assert.equal(r2.ok, true);
  assert.equal(r2.result.triggered, true);
  assert.ok(s2.eventLog.some(e => e.type === 'IMPROVISED'));
  assert.ok(!s2.eventLog.some(e => e.type === 'IMPROVISE_FAILED'));
});

test('playTurn end-to-end: classifier hint IMPROVISE → improviser builds the trap → guard arrives → the trap goes off in the same turn', async () => {
  const seed = seedWithLowRoll('stealth', 50, 1);
  const s = mk(seed, 0); s.meta.turn = 0; s.player.location = 'village_square';
  const gid = guardOf(s); s.characters[gid].location = 'tavern';
  const calls = [];
  const client = {
    async call(req) {
      calls.push(req.kind);
      if (req.kind === 'intent') return { json: { intents: [{ tool: 'IMPROVISE', args: { intent: 'set a hidden trap in the square for the guards' } }, { tool: 'MOVE', args: { to: 'stables' } }] }, entry: { ok: true } };
      if (req.kind === 'read') return { json: { hostile: false, approach: 'ask', defamesLord: false, targets: {}, jail: { action: 'wait', approach: 'stealth' } }, entry: { ok: true } };
      if (req.kind === 'improvise') return { json: { ok: true, object: { name: 'Tripwire beam', description: 'A loose beam rigged to a cord.', setupText: 'You loop a cord across the square and balance a beam above it.', triggerText: 'The cord snaps and the beam crashes onto the first guard who steps into the square.', kind: 'trap', location: 'village_square', hidden: true, trigger: { on: 'enter' }, effects: [{ type: 'damage', target: 'entrant', amount: 14, lethal: false }, { type: 'incapacitate', target: 'entrant', turns: 2 }] } }, entry: { ok: true } };
      if (req.kind === 'character') { if (req.agent === gid) return { json: { commands: [{ tool: 'MOVE', args: { to: 'village_square' } }], affect_deltas: {} }, entry: { ok: true } }; return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} }, entry: { ok: true } }; }
      if (req.kind === 'director') return { json: { narration: 'You rig the square with a hidden beam and slip into the stables; King Cobra walks straight into the trap.', commands: [] }, entry: { ok: true } };
      if (req.kind === 'ending') return { json: { commands: [] }, entry: { ok: true } };
      return { json: {}, entry: { ok: true } };
    }
  };
  const res = await playTurn(s, { action: 'I rig a hidden trap in the square for the guard and slip away to the stables.', client });
  assert.equal(res.ok, true, JSON.stringify(res.error || res.rejected));
  assert.equal(res.intent.parser, 'llm');
  assert.equal(s.player.location, 'stables', 'player moved to the stables as ordered');
  assert.ok(calls.includes('improvise'), 'improviser agent was called for the IMPROVISE hint');
  const evs = res.events || [];
  assert.ok(evs.some(e => e.type === 'IMPROVISE_SET'), 'trap set event in the player report');
  // the trap fires at the square while the player is already in the stables: the trigger is in the event log (the Director sees it and narrates it)
  const trig = s.eventLog.find(e => e.turn === 1 && e.type === 'IMPROVISED_TRIGGERED');
  assert.ok(trig && /beam/i.test(trig.payload.text), 'trap fired when the guard entered: ' + JSON.stringify(s.eventLog.filter(e => /IMPROV/.test(e.type)).map(e => e.type)));
  assert.equal(s.characters[gid].hp, 86, 'guard took the trap damage');
  assert.ok((s.characters[gid].incapacitatedUntil || 0) >= 3, 'guard knocked out');
  assert.equal(res.view.phase, 'playing');
});

test('playTurn in the cells: escape attempt uses the referee jail hint + skill roll; success frees the player in the same turn', async () => {
  const seed = seedWithLowRoll('stealth', 50, 5);
  const s = mk(seed, 4); s.meta.turn = 4;
  Jail.jailPlayer(s, { by: 'the watch', byId: guardOf(s), reason: 'assault', turn: 4, nights: 3 });
  const client = {
    async call(req) {
      if (req.kind === 'intent') return { json: { intents: [{ tool: 'WAIT', args: { reason: 'in the cells' } }] }, entry: { ok: true } };
      if (req.kind === 'read') return { json: { hostile: false, approach: 'ask', defamesLord: false, targets: {}, jail: { action: 'escape', approach: 'stealth' } }, entry: { ok: true } };
      if (req.kind === 'character') return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} }, entry: { ok: true } };
      if (req.kind === 'director') return { json: { narration: 'You pick the cell lock and slip out into the square.', commands: [] }, entry: { ok: true } };
      if (req.kind === 'ending') return { json: { commands: [] }, entry: { ok: true } };
      return { json: {}, entry: { ok: true } };
    }
  };
  const res = await playTurn(s, { action: 'I pick the lock with a nail and slip out of the cell.', client });
  assert.equal(res.ok, true);
  assert.equal(res.playerResults[0].tool, 'JAIL_ESCAPE');
  assert.equal(s.player.jailed, null, 'escaped');
  assert.equal(s.player.location, 'village_square');
  assert.ok((res.events || []).some(e => e.type === 'JAIL_ESCAPE'));
  assert.equal(res.view.phase, 'playing');
});
