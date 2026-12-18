'use strict';
// The Lord's watch (no personal Lord trips), working Elyra magic (wards, poisoned wells), and relaxed player checks.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const { executeTool } = require('../engine/commit.js');
const CON = require('../engine/consequences.js');
const R = require('../engine/rules.js');
const IMP = require('../engine/improvised.js');
const Magic = require('../engine/magic.js');
const Watch = require('../engine/watch.js');
const Jail = require('../engine/jail.js');
const { resolveCheck, buildRollPacket, chanceFor } = require('../engine/rng.js');

const CFG = { maxChars: 8, castMode: 'full', difficulty: 'standard', budgetUSD: 1, godEntity: 'Hermes', persona: 'a grinning gutter rat', language: 'English', bloodsport: false, seed: 41022 };
function mk(seed = 41022, turn = 1) {
  const s = W.createSkeleton({ ...CFG, seed });
  s.meta.sessionId = 'eg2-wm-' + seed; s.meta.turn = turn;
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  return s;
}
function rp(state, turn, rolls = {}) {
  const p = buildRollPacket(state.meta.seed, turn, ['player', ...state.roster]);
  for (const [id, v] of Object.entries(rolls)) if (p.actors[id]) for (const k of Object.keys(p.actors[id])) p.actors[id][k] = v;
  return p;
}
function ctx(state, turn, rolls = {}) { return { rollPacket: rp(state, turn, rolls), used: {} }; }
function ensureItem(s, id, itemId) { const inv = s.characters[id].inventory || (s.characters[id].inventory = []); if (!inv.includes(itemId)) inv.push(itemId); }

test('the Lord stays in the keep and sends the watch: decree + bounty, watch challenge, then deterministic seizure only if you are still standing there next turn', () => {
  const s = mk(41022, 1); s.player.location = 'tavern';
  R.addCrime(s, 'player', 'slander', 'tavern', [], { againstLord: true, warrant: true, reason: 'slander against Lord Harmon' });
  assert.equal(Watch.activeHunters(s, 1).length, 2, 'capital/slander crime sends two watchmen');
  assert.ok(Watch.activeHunters(s, 1).every(h => h.location === 'village_square'));
  const fx = CON.tick(s, 1);
  assert.ok(fx.events.some(e => e.type === 'LORD_DECREES' && /outlawry|watch/i.test(e.payload.text)), 'decree event');
  assert.equal(fx.events.some(e => e.type === 'LORD_COMES'), false, 'the Lord never comes himself');
  assert.equal(s.characters.lord_harmon.location, 'lord_castle', 'Lord stays in his keep');
  assert.equal(s.watch.bounty, 100);
  assert.ok(fx.events.some(e => e.type === 'WATCH_MOVES'), 'watchmen move on the watch report');
  assert.ok(fx.events.some(e => e.type === 'WATCH_CHALLENGE'), 'the watch challenges a visible culprit once');
  assert.equal(s.player.jailed, undefined, 'no seizure on the arrival turn');
  // the Lord cannot be ordered out of the keep while the hunt is on
  const mv = executeTool(s, 'lord_harmon', 'MOVE', { to: 'tavern' }, ctx(s, 1));
  assert.equal(mv.ok, false); assert.match(mv.rejected, /rules from the keep/i);
  assert.equal(s.characters.lord_harmon.location, 'lord_castle');
  // next turn the player is STILL in the tavern: deterministic seizure (no dice)
  s.meta.turn = 2;
  const fx2 = CON.tick(s, 2);
  assert.ok(s.player.jailed && s.player.jailed.sentence === 'death', 'seized on the second turn in view: ' + JSON.stringify(s.player.jailed));
  assert.ok(fx2.jailed);
  assert.equal(s.meta.phase, 'playing');
});

test('smart evasion: moving away or hiding outside the reported scene before the watch arrives avoids seizure; hiding AT the reported scene is found', () => {
  // A) after the challenge, move to the forest and hide: the watch stays at the old report and does not catch you
  const s = mk(41022, 1); s.player.location = 'tavern';
  R.addCrime(s, 'player', 'slander', 'tavern', [], { againstLord: true, warrant: true, reason: 'slander' });
  CON.tick(s, 1);
  s.meta.turn = 2;
  const mv = executeTool(s, 'player', 'MOVE', { to: 'forest' }, ctx(s, 2));
  assert.equal(mv.ok, true);
  executeTool(s, 'player', 'HIDE', { spot: 'under the ferns' }, ctx(s, 2));
  const fx2 = CON.tick(s, 2);
  assert.equal(s.player.jailed, undefined, 'the watch lost the trail: ' + JSON.stringify(fx2.events.map(e => e.type)));
  assert.equal(s.player.hidden, true);
  // B) hiding in the reported scene itself does not save you: the watch searches it and hauls you out
  const s2 = mk(41022, 1); s2.player.location = 'tavern';
  executeTool(s2, 'player', 'HIDE', { spot: 'under a table' }, ctx(s2, 1));
  R.addCrime(s2, 'player', 'slander', 'tavern', [], { againstLord: true, warrant: true, reason: 'slander' });
  s2.meta.turn = 1;
  const fxb = CON.tick(s2, 1);
  assert.ok(fxb.events.some(e => e.type === 'WATCH_FINDS_YOU'), 'hidden at the reported scene is found: ' + JSON.stringify(fxb.events.map(e => e.type)));
  assert.equal(s2.player.hidden, false);
  assert.ok(fxb.events.some(e => e.type === 'WATCH_CHALLENGE'));
  assert.equal(s2.player.jailed, undefined);
  s2.meta.turn = 2; CON.tick(s2, 2);
  assert.ok(s2.player.jailed, 'still there next turn -> seized');
});

test('improvised traps catch watchmen; player can fight a watchman directly and attacks land deterministically; attacks reveal the hidden attacker', async () => {
  const s = mk(41022, 1); s.player.location = 'tavern';
  const client = { async call() { return { json: { ok: true, object: { name: 'Tripwire Beam', description: 'A beam on a cord.', setupText: 'You rig a beam over the tavern door.', triggerText: 'The beam crashes down on the first watchman through the door.', kind: 'trap', location: 'tavern', hidden: true, trigger: { on: 'enter' }, effects: [{ type: 'damage', target: 'entrant', amount: 20, lethal: false }, { type: 'incapacitate', target: 'entrant', turns: 2 }] } }, entry: { ok: true } }; } };
  const imp = await IMP.improvise(s, { intent: 'rig a hidden beam over the tavern door for the watch', action: 'I rig a trap for the watch at the tavern door.', client, turn: 1 });
  assert.equal(imp.ok, true, JSON.stringify(imp.rejected));
  R.addCrime(s, 'player', 'slander', 'tavern', [], { againstLord: true, warrant: true, reason: 'slander' });
  CON.tick(s, 1);
  const ticked = IMP.tick(s, 1);
  const trig = ticked.events.find(e => e.type === 'IMPROVISED_TRIGGERED');
  assert.ok(trig && /^watch_/.test(trig.payload.entrant), 'the watchman is the entrant caught by the trap: ' + JSON.stringify(ticked.events.map(e => e.type)));
  const h1 = s.watch.hunters.find(h => h.id === trig.payload.entrant);
  assert.equal(h1.hp, 35); assert.ok(h1.incapacitatedUntil >= 3);
  assert.equal(Watch.activeHunters(s, 2).some(h => h.id === h1.id), false, 'knocked-out watchman is off the hunt for now');
  // the other watchman can be attacked directly (always hits for the player, even with combat roll 100)
  const h2 = s.watch.hunters.find(h => h.status === 'alive' && h.id !== h1.id && h.hp > 0);
  h2.location = 'tavern'; s.player.location = 'tavern';
  const hp0 = h2.hp;
  executeTool(s, 'player', 'HIDE', { spot: 'under a table' }, ctx(s, 1));
  assert.equal(s.player.hidden, true);
  const atk = executeTool(s, 'player', 'ATTACK', { target: h2.id }, ctx(s, 1, { player: 100 }));
  assert.equal(atk.ok, true, JSON.stringify(atk.rejected));
  assert.equal(atk.result.hit, true, 'player strikes always land (roll 100 still hits)');
  assert.ok(h2.hp < hp0, 'watchman takes damage: ' + h2.hp + ' from ' + hp0);
  assert.equal(s.player.hidden, false, 'striking reveals the attacker');
});

test('Elyra\'s ward is real: raises over the room, reveals hidden intruders, blocks hiding and movement for non-owners, falls to dispel or the caster\'s fall', async () => {
  const s = mk(41022, 3); s.player.location = 'herbalist_shack'; s.characters.elyra.location = 'herbalist_shack';
  ensureItem(s, 'elyra', 'it_grimoire');
  executeTool(s, 'player', 'HIDE', { spot: 'behind the herb racks' }, ctx(s, 3));
  assert.equal(s.player.hidden, true);
  const use = executeTool(s, 'elyra', 'USE_ITEM', { itemId: 'it_grimoire', use: 'u6' }, ctx(s, 3));
  assert.equal(use.ok, true, JSON.stringify(use.rejected));
  const ward = Magic.activeWardAt(s, 'herbalist_shack', 3);
  assert.ok(ward && ward.ownerId === 'elyra', 'ward exists over the shack');
  assert.ok(s.eventLog.some(e => e.type === 'WARD_RAISED'));
  assert.equal(s.player.hidden, false, 'the ward reveals the hidden intruder');
  const hide = executeTool(s, 'player', 'HIDE', { spot: 'again behind the racks' }, ctx(s, 3));
  assert.equal(hide.ok, false); assert.match(hide.rejected, /ward|shadow/i);
  const mv = executeTool(s, 'player', 'MOVE', { to: 'village_square' }, ctx(s, 3));
  assert.equal(mv.ok, false); assert.match(mv.rejected, /hold your feet|break the circle/i);
  assert.equal(s.player.location, 'herbalist_shack');
  // the caster herself can still move in her own ward
  const mvE = executeTool(s, 'elyra', 'MOVE', { to: 'forest' }, { rollPacket: rp(s, 3), used: {} });
  assert.equal(mvE.ok, true);
  s.characters.elyra.location = 'herbalist_shack';
  // player dispels it with an improvised counter-ritual (auto-success, no dice)
  const cl = { async call() { return { json: { ok: true, object: { name: 'Scratched-out circle', description: 'Breaking the ward lines with a spilled pinch of salt.', setupText: 'You drag your heel through the ward lines and spit the counter-word.', triggerText: 'The chalked circle breaks with a smell of burnt roots and the roots let go of your boots.', kind: 'ritual', location: 'herbalist_shack', hidden: false, trigger: { on: 'now' }, effects: [{ type: 'dispel', target: 'ward' }] } }, entry: { ok: true } }; } };
  const disp = await IMP.improvise(s, { intent: 'break the ward', action: 'I break the ward lines.', client: cl, turn: 3 });
  assert.equal(disp.ok, true, JSON.stringify(disp.rejected));
  assert.ok(s.eventLog.some(e => e.type === 'WARD_BROKEN'));
  assert.equal(Magic.activeWardAt(s, 'herbalist_shack', 3), null);
  const mv2 = executeTool(s, 'player', 'MOVE', { to: 'village_square' }, ctx(s, 3));
  assert.equal(mv2.ok, true, 'after the ward breaks the roots release: ' + JSON.stringify(mv2.rejected));
  // warding the room again: knocking out / killing the caster drops the ward on the next magic tick
  const use2 = executeTool(s, 'elyra', 'USE_ITEM', { itemId: 'it_grimoire', use: 'u6' }, ctx(s, 4));
  assert.equal(use2.ok, true);
  assert.ok(Magic.activeWardAt(s, 'herbalist_shack', 4));
  s.characters.elyra.incapacitatedUntil = 10;
  Magic.tick(s, 4);
  assert.equal(Magic.activeWardAt(s, 'herbalist_shack', 4), null, 'caster down breaks the ward');
  assert.ok(s.eventLog.filter(e => e.type === 'WARD_BROKEN').length >= 2);
});

test('Elyra\'s poisoned well is real: pouring the Poison Vial taints the water; characters at that location are poisoned and lose hp on later turns, while the poisoner is spared', () => {
  const s = mk(41022, 5); s.characters.elyra.location = 'village_square'; s.characters.bram.location = 'village_square'; s.player.location = 'tavern';
  ensureItem(s, 'elyra', 'it_poison_vial');
  const use = executeTool(s, 'elyra', 'USE_ITEM', { itemId: 'it_poison_vial', use: 'u5' }, ctx(s, 5));
  assert.equal(use.ok, true, JSON.stringify(use.rejected));
  const well = s.taintedWells && s.taintedWells[0];
  assert.ok(well && well.location === 'village_square' && well.by === 'elyra', 'tainted well record');
  assert.ok(s.eventLog.some(e => e.type === 'WELL_TAINTED'));
  const hp0 = s.characters.bram.hp; const elyraHp = s.characters.elyra.hp;
  s.meta.turn = 6;
  const fx = Magic.tick(s, 6);
  assert.ok(s.characters.bram.conditions.includes('poisoned'), 'bystander poisoned');
  assert.equal(s.characters.bram.hp, hp0 - 4, 'bystander loses hp');
  assert.ok(fx.events.some(e => e.type === 'WELL_POISONED' && e.payload.victim === 'bram'));
  assert.equal(s.characters.elyra.hp, elyraHp, 'the poisoner is not poisoned');
  assert.ok(!s.characters.elyra.conditions.includes('poisoned'));
  // the poison wears off: after the taint expires nobody new is poisoned
  s.meta.turn = 20; s.characters.bram.conditions = []; const hp1 = s.characters.bram.hp;
  assert.equal(Magic.tick(s, 20).events.some(e => e.type === 'WELL_POISONED'), false);
  assert.equal(s.characters.bram.hp, hp1);
});

test('relaxed checks: suspicion no longer penalizes the player, floor is 0.35, jail escape fails without adding nights and uses the easy table', () => {
  const s = mk(41022, 1);
  s.player.skills.observation = 0; s.player.suspicion = 0;
  const clean = chanceFor(s, 'player', 'observation', 'standard');
  s.player.suspicion = 1;
  const suspected = chanceFor(s, 'player', 'observation', 'standard');
  assert.equal(suspected, clean, 'notoriety does not lower the player\'s checks');
  s.characters.bram.skills.observation = 0; s.player.suspicion = 0;
  assert.ok(clean >= 0.35, 'player floor is 0.35, got ' + clean);
  assert.ok(chanceFor(s, 'bram', 'observation', 'extreme') < 0.35, 'NPC floor unchanged');
  const easyChance = chanceFor(s, 'player', 'stealth', 'easy');
  assert.ok(easyChance >= 0.85, 'easy jail escape chance is high: ' + easyChance);
  // jail escape failure: same deadline, just lose the turn
  const s2 = mk(41022, 9); s2.player.location = 'lord_castle';
  Jail.jailPlayer(s2, { by: 'the watch', byId: 'watch_1', reason: 'assault', turn: 9, nights: 3, capital: true });
  assert.equal(s2.player.jailed.untilTurn, 12);
  const fail = Jail.attemptEscape(s2, { approach: 'stealth', rollPacket: rp(s2, 9, { player: 100 }), turn: 9 });
  assert.equal(fail.escaped, false);
  assert.equal(s2.player.jailed.untilTurn, 12, 'failed escape does not extend the deadline');
  assert.equal(s2.player.jailed.executionTurn, 12);
  assert.match(s2.eventLog[s2.eventLog.length - 1].payload.text, /still comes on turn 12/i);
});
