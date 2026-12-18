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
const Gates = require('../engine/gates.js');
const Siege = require('../engine/siege.js');
const Hide = require('../engine/hide.js');
const ST = require('../engine/story.js');
const { playTurn, processTurnStart } = require('../engine/turn.js');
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

test('the watch chases a culprit it sees bolt; hiding in the forest does not shake them; hiding at the scene is found; walking onto waiting watchmen gets you seized on entry with no free blow', () => {
  // A) after the challenge, the player bolts from the tavern (where the watch stands) and hides in the forest:
  // the watch sees the flight, follows, searches the trees and hauls the player out. No easy trail-breaking.
  const s = mk(41022, 1); s.player.location = 'tavern';
  R.addCrime(s, 'player', 'slander', 'tavern', [], { againstLord: true, warrant: true, reason: 'slander' });
  CON.tick(s, 1);
  s.meta.turn = 2; s.meta.playerStart = { turn: 2, location: 'tavern', hidden: false };
  const mv = executeTool(s, 'player', 'MOVE', { to: 'forest' }, ctx(s, 2));
  assert.equal(mv.ok, true);
  executeTool(s, 'player', 'HIDE', { spot: 'under the ferns' }, ctx(s, 2));
  const fx2 = CON.tick(s, 2);
  assert.ok(fx2.events.some(e => e.type === 'WATCH_MOVES' && e.payload.pursuing === true && e.location === 'forest'), 'the watch gives chase: ' + JSON.stringify(fx2.events.map(e => e.type)));
  assert.ok(fx2.events.some(e => e.type === 'WATCH_FINDS_YOU' && e.location === 'forest'), 'hidden in the forest is found: ' + JSON.stringify(fx2.events.map(e => e.type)));
  assert.equal(s.player.hidden, false);
  assert.ok(fx2.events.some(e => e.type === 'WATCH_CHALLENGE' && e.location === 'forest'));
  assert.equal(s.player.jailed, undefined, 'still alive for one turn to obey, fight or use a trick');
  // B) hiding at the reported scene itself does not save you either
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
  // C) walking onto watchmen who are already waiting, with an open warrant: seized as you step in — no free attack
  const s3 = mk(41022, 3); s3.player.location = 'village_square';
  for (const h of s3.watch && s3.watch.hunters || []) h.status = 'dead';
  R.addCrime(s3, 'player', 'assault', 'tavern', ['bram'], { severity: 'capital' });
  // put the two watchmen waiting in the tavern, the player on the square, then walk in
  const hs = s3.watch.hunters.filter(h => h.status === 'alive');
  assert.equal(hs.length, 2);
  for (const h of hs) { h.location = 'tavern'; h.arrivedTurn = 1; }
  s3.player.location = 'village_square'; s3.player.hidden = false; s3.meta.turn = 3;
  const c3 = ctx(s3, 3);
  const walkIn = executeTool(s3, 'player', 'MOVE', { to: 'tavern' }, c3);
  assert.equal(walkIn.ok, true); assert.equal(walkIn.result.jailed, true, 'seized on entry: ' + JSON.stringify(walkIn.result));
  assert.ok(s3.player.jailed, 'in the cells');
  assert.ok(walkIn.events.map(id => s3.eventLog.find(e => e.id === id)).some(e => e && e.type === 'ARREST'));
  const atk = executeTool(s3, 'player', 'ATTACK', { target: 'mira' }, c3);
  assert.equal(atk.ok, false); assert.match(atk.rejected, /cells/i, 'no blow lands after being seized: ' + atk.rejected);
});

test('violence is decisive, not an HP grind: a landed blow drops an ordinary villager; the blow commits you to the spot; a second blow in the same turn finishes; a third attack is refused', () => {
  const s = mk(41022, 1); s.player.location = 'tavern';
  const c = ctx(s, 1, { player: 100 });
  const a1 = executeTool(s, 'player', 'ATTACK', { target: 'bram' }, c);
  assert.equal(a1.ok, true, JSON.stringify(a1.rejected));
  assert.equal(a1.result.hit, true); assert.equal(a1.result.downed, true, 'ordinary villager drops on the first landed blow');
  assert.equal(s.characters.bram.status, 'alive'); assert.equal(s.characters.bram.hp, 12, 'no 100-hp punchbag');
  assert.ok(s.characters.bram.incapacitatedUntil >= 4, 'downed for the next turns');
  // one landed blow commits the turn: no walking, fleeing or hiding in the same turn
  for (const [tool, args] of [['MOVE', { to: 'forest' }], ['FLEE', { to: 'forest' }], ['HIDE', { spot: 'under a table' }]]) {
    const r = executeTool(s, 'player', tool, args, c);
    assert.equal(r.ok, false, tool + ' must be refused after a blow');
    assert.match(r.rejected, /struck a blow|slip away/i);
  }
  assert.equal(s.player.location, 'tavern'); assert.equal(s.player.hidden, false);
  // second blow on the same turn kills the downed man; a third ATTACK that turn is refused
  const a2 = executeTool(s, 'player', 'ATTACK', { target: 'bram' }, c);
  assert.equal(a2.ok, true, JSON.stringify(a2.rejected));
  assert.equal(a2.result.dead, true, 'finishing a downed victim kills'); assert.equal(s.characters.bram.status, 'dead');
  const a3 = executeTool(s, 'player', 'ATTACK', { target: 'mira' }, c);
  assert.equal(a3.ok, false); assert.match(a3.rejected, /ATTACK/i, 'at most two attacks per turn: ' + a3.rejected);
  // a trained fighter takes real damage first and only goes down when badly hurt
  const s2 = mk(41022, 1); s2.player.location = 'tavern';
  const gid = (s2.roster || []).find(id => /guard/i.test(id + ' ' + (s2.characters[id].archetype || ''))) || 'guard_adder';
  s2.characters[gid].location = 'tavern';
  const hp0 = s2.characters[gid].hp;
  const g1 = executeTool(s2, 'player', 'ATTACK', { target: gid }, ctx(s2, 1));
  assert.equal(g1.ok, true, JSON.stringify(g1.rejected));
  assert.ok(s2.characters[gid].hp < hp0 && s2.characters[gid].hp > 12, 'guard takes ordinary damage: ' + s2.characters[gid].hp + ' from ' + hp0);
  assert.equal(g1.result.downed, false, 'a guard is not dropped by one blow');
});

test('on a manhunt ordinary villagers and the downed take cover inside the keep behind the shut gate; they are unreachable from the step and come out when the watch stands down', () => {
  const s = mk(41022, 1); s.player.location = 'herbalist_shack';
  const hit = executeTool(s, 'player', 'ATTACK', { target: 'elyra' }, ctx(s, 1));
  assert.equal(hit.ok, true); assert.equal(hit.result.downed, true);
  assert.ok(s.legal.warrants.some(w => w.status === 'open' && w.type === 'assault'), 'the downed victim still witnessed the blow: warrant open');
  const fx = CON.tick(s, 1);
  assert.ok(fx.events.some(e => e.type === 'VILLAGERS_TAKE_COVER'), 'villagers take cover: ' + JSON.stringify(fx.events.map(e => e.type)));
  for (const id of ['elyra', 'igan', 'bram', 'mira']) {
    assert.equal(s.characters[id].location, 'lord_castle', id + ' hurried to the keep');
    assert.equal(s.characters[id].inKeep, true, id + ' is inside');
    assert.equal(Gates.insideKeep(s, s.characters[id]), true, id + ' is behind the shut gate');
  }
  assert.equal(s.characters.elyra.status, 'alive'); assert.ok(s.characters.elyra.incapacitatedUntil > 1, 'the wounded herbalist was carried in');
  assert.ok(fx.events.some(e => e.type === 'WATCH_CHALLENGE'), 'the watch reached the shack and challenged');
  assert.equal(Watch.activeHunters(s, 1).every(h => h.location === 'herbalist_shack'), true);
  // from the keep step nobody sheltered inside can be targeted, and they do not walk out of the shut keep
  s.player.location = 'lord_castle';
  const atk = executeTool(s, 'player', 'ATTACK', { target: 'bram' }, ctx(s, 1));
  assert.equal(atk.ok, false); assert.match(atk.rejected, /keep gate is shut/i);
  const out = executeTool(s, 'igan', 'MOVE', { to: 'stables' }, ctx(s, 1));
  assert.equal(out.ok, false); assert.match(out.rejected, /barred|stay inside/i);
  // a wanted player walking into a refuges' old shop finds nobody
  s.player.location = 'tavern';
  assert.notEqual(s.characters.bram.location, 'tavern', 'Bram is not at the Ram');
  assert.equal(s.characters.bram.location, 'lord_castle');
  assert.equal(Watch.activeHunters(s, 1).length, 2);
  // the watch stands down and the warrant is settled: the alert lifts and the villagers come back out
  for (const w of s.legal.warrants) w.status = 'served';
  for (const h of s.watch.hunters) h.status = 'dead';
  const fx2 = CON.tick(s, 2);
  assert.ok(fx2.events.some(e => e.type === 'VILLAGERS_EMERGE'), 'emerged: ' + JSON.stringify(fx2.events.map(e => e.type)));
  assert.equal(s.characters.bram.location, 'village_square'); assert.equal(s.characters.bram.inKeep, false);
  assert.equal(s.characters.lord_harmon.inKeep, undefined, 'the Lord already lives in the keep');
});

test('hiding and striking from the shadows: a hidden attacker downs a villager with one blow, is revealed by the blow and still cannot slip away that turn', () => {
  const s = mk(41022, 1); s.player.location = 'herbalist_shack';
  executeTool(s, 'player', 'HIDE', { spot: 'behind the drying racks' }, ctx(s, 1));
  assert.equal(s.player.hidden, true);
  const c = ctx(s, 1);
  const a = executeTool(s, 'player', 'ATTACK', { target: 'elyra' }, c);
  assert.equal(a.ok, true); assert.equal(a.result.downed, true); assert.equal(s.player.hidden, false, 'the blow gives the attacker away');
  const flee = executeTool(s, 'player', 'HIDE', { spot: 'again' }, c);
  assert.equal(flee.ok, false, 'no vanishing in the same turn as the blow');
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

function fakeTurnClient() {
  return {
    async call(req) {
      if (req.kind === 'intent') return { json: { intents: [] }, entry: { ok: true } };
      if (req.kind === 'read') return { json: { hostile: true, approach: 'attack', defamesLord: false, targets: {}, jail: { action: 'wait', approach: 'stealth' } }, entry: { ok: true } };
      if (req.kind === 'character') return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} }, entry: { ok: true } };
      if (req.kind === 'director') return { json: { narration: 'The room goes still; steel shows and the watch comes up the street.', commands: [] }, entry: { ok: true } };
      if (req.kind === 'ending') return { json: { commands: [] }, entry: { ok: true } };
      return { json: {}, entry: { ok: true } };
    }
  };
}

test('playTurn integration: a strike commits the whole turn; the watch arrives and challenges; the village takes cover; next turn the watch chases a runner into the forest', async () => {
  const s = mk(41022, 1); s.player.location = 'tavern'; s.runLog = []; s.recent = [];
  const c = fakeTurnClient();
  const res = await playTurn(s, { action: 'I stab Bram with the carving knife and bolt for the forest.', intents: [{ tool: 'ATTACK', args: { target: 'bram' } }, { tool: 'MOVE', args: { to: 'forest' } }, { tool: 'HIDE', args: { spot: 'under the ferns' } }], client: c });
  assert.equal(res.ok, true, String(res.error || ''));
  const prs = res.playerResults || [];
  assert.equal(prs[0].ok, true); assert.equal(prs[0].result.downed, true, 'Bram drops from one blow');
  assert.equal(prs[1].ok, false, 'MOVE after the blow is refused'); assert.match(prs[1].rejected, /slip away|struck a blow/i);
  assert.equal(prs[2].ok, false, 'HIDE after the blow is refused');
  assert.equal(s.player.location, 'tavern', 'still at the scene when the watch arrives');
  assert.equal(s.player.hidden, false);
  const tA = s.meta.turn;
  const types = s.eventLog.filter(e => e.turn === tA).map(e => e.type);
  assert.ok(types.includes('ATTACK')); assert.ok(types.includes('WARRANT'));
  assert.ok(types.includes('WATCH_CHALLENGE'), 'watch arrived and challenged: ' + types.join(','));
  assert.ok(types.includes('VILLAGERS_TAKE_COVER'), 'villagers take cover: ' + types.join(','));
  assert.equal(s.characters.bram.location, 'lord_castle'); assert.equal(s.characters.bram.inKeep, true); assert.equal(s.characters.bram.status, 'alive');
  assert.equal(s.player.jailed, undefined, 'challenged, not yet seized');
  // turn 2: the player bolts for the forest and hides; the watch saw it and gives chase
  const res2 = await playTurn(s, { action: 'I run for the forest and hide under the ferns.', intents: [{ tool: 'MOVE', args: { to: 'forest' } }, { tool: 'HIDE', args: { spot: 'under the ferns' } }], client: c });
  assert.equal(res2.ok, true, String(res2.error || ''));
  assert.equal(s.player.location, 'forest');
  const tB = s.meta.turn;
  const types2 = s.eventLog.filter(e => e.turn === tB).map(e => e.type);
  assert.ok(s.eventLog.some(e => e.turn === tB && e.type === 'WATCH_MOVES' && e.payload && e.payload.pursuing === true && e.location === 'forest'), 'the watch gives chase: ' + types2.join(','));
  // ordinary watchmen search the scene, but finding a hidden runner is a check now, not a certainty
  if (types2.includes('WATCH_FINDS_YOU')) { assert.equal(s.player.hidden, false); assert.ok(types2.includes('WATCH_CHALLENGE')); }
  else { assert.equal(s.player.hidden, true, 'hiding in the forest can beat ordinary watchmen'); assert.equal(types2.includes('WATCH_CHALLENGE'), false); }
  assert.equal(s.player.jailed, undefined);
});

test('the Lord does not run out of watchmen: when the whole watch is dead, two fresh men are mustered after a full turn and march on the last report', () => {
  const s = mk(41022, 1); s.player.location = 'tavern';
  R.addCrime(s, 'player', 'slander', 'tavern', [], { againstLord: true, warrant: true, reason: 'slander' });
  CON.tick(s, 1);
  assert.equal(Watch.activeHunters(s, 1).length, 2);
  for (const h of s.watch.hunters) { h.status = 'dead'; h.hp = 0; }
  s.meta.turn = 2; s.player.location = 'forest';
  const fx = CON.tick(s, 2);
  assert.equal(Watch.activeHunters(s, 2).length, 0, 'no instant replacement');
  assert.equal(fx.events.some(e => e.type === 'WATCH_MUSTER'), false);
  s.meta.turn = 3; s.player.location = 'herbalist_shack';
  const fx3 = CON.tick(s, 3);
  assert.ok(fx3.events.some(e => e.type === 'WATCH_MUSTER'), JSON.stringify(fx3.events.map(e => e.type)));
  assert.equal(Watch.activeHunters(s, 3).length, 2, 'two fresh watchmen on the road');
  assert.ok(fx3.events.some(e => e.type === 'WATCH_MOVES' && e.location === 'tavern'), 'fresh watchmen march on the last report');
});

test('manhunt lockdown holds: only real guards get search orders; the keep interior never marches out; a stray shelterer is pulled back; routine cannot drag the sheltered out', () => {
  const s = mk(41022, 1); s.player.location = 'tavern';
  R.addCrime(s, 'player', 'assault', 'tavern', ['lord_harmon', 'lady_harmon', 'guard_adder', 'bram'], { severity: 'capital' });
  assert.notEqual(s.characters.lord_harmon.orders.duty, 'search', 'the Lord is never given a search order');
  assert.notEqual(s.characters.lady_harmon.orders.duty, 'search', 'the Lady is never given a search order');
  assert.equal(s.characters.guard_adder.orders.duty, 'search', 'a real guard gets the search order');
  CON.tick(s, 1);
  assert.equal(s.characters.lord_harmon.location, 'lord_castle'); assert.equal(s.characters.lady_harmon.location, 'lord_castle');
  assert.equal(s.characters.elyra.inKeep, true); assert.equal(s.characters.elyra.location, 'lord_castle');
  // even with forced search orders and a fresh sighting, neither the Lord nor sheltered Igan marches out
  s.characters.lord_harmon.orders = { duty: 'search', assignedBy: 'director', target: 'player', reason: 'test', priority: 2 };
  s.characters.lord_harmon.beliefs.playerLastKnown = { location: 'tavern', turn: 1, source: 'sighting', confidence: 1 };
  s.characters.igan.orders = { duty: 'search', assignedBy: 'director', target: 'player', reason: 'test', priority: 2 };
  s.characters.igan.beliefs.playerLastKnown = { location: 'tavern', turn: 1, source: 'sighting', confidence: 1 };
  s.player.location = 'forest'; s.meta.turn = 2;
  R.updateBeliefsForTurn(s, 2);
  assert.equal(s.characters.lord_harmon.location, 'lord_castle', 'the Lord rules from the keep');
  assert.equal(s.characters.igan.location, 'lord_castle', 'sheltered Igan stays behind the gate');
  // a sheltered villager who leaked out is pulled straight back on the alert tick
  s.characters.igan.location = 'village_square';
  s.characters.guard_adder.location = 'stables';
  const fx2 = CON.tick(s, 2);
  assert.equal(s.player.jailed, undefined, 'setup: no guard at the forest');
  assert.ok(fx2.events.some(e => e.type === 'VILLAGERS_TAKE_COVER'), 'stray shelterer pulled back: ' + JSON.stringify(fx2.events.map(e => e.type)));
  assert.equal(s.characters.igan.location, 'lord_castle', 'Igan pulled back inside the keep');
  // routine does not drag the sheltered out of the keep while the gate is shut (even if their orders are cleared)
  s.meta.turn = 3; s.characters.igan.orders = { duty: 'none', assignedBy: null, target: null, reason: '', priority: 0 };
  for (const k of Object.keys(s.characters.igan.routine || {})) s.characters.igan.routine[k] = { location: 'stables', activity: 'mucking stalls' };
  processTurnStart(s, 3);
  assert.equal(s.characters.igan.location, 'lord_castle', 'routine does not drag a sheltered villager out');
  assert.equal(s.characters.lord_harmon.location, 'lord_castle');
});

test('manhunt fixes: the wanted cannot talk the keep gate open; a jail escape comes up hidden, the watch does not chase from the cells, the square camper cannot grab you and is pulled back; jail cancels duels and blocks attacks', () => {
  const s = mk(41022, 3); s.player.location = 'lord_castle';
  R.addCrime(s, 'player', 'slander', 'village_square', [], { againstLord: true, warrant: true, reason: 'slander' });
  const gate = executeTool(s, 'player', 'GATE', { space: 'castle_in', method: 'service' }, ctx(s, 3));
  assert.equal(gate.result.opened, false, 'service does not open the shut keep to a wanted stranger: ' + JSON.stringify(gate.result));
  assert.equal(gate.result.why, 'barred');
  assert.equal(!!(s.story.gatesOpen && s.story.gatesOpen.castle_in), false, 'gate stays shut');
  assert.equal(Gates.insideKeep(s, s.characters.lord_harmon), true);
  // jail escape: hidden in the square; Igan the camper cannot detain a hidden escapee; the alert tick pulls him back
  const s2 = mk(41022, 5);
  s2.characters.igan.location = 'village_square'; s2.characters.igan.inKeep = true;
  s2.characters.igan.orders = { duty: 'search', assignedBy: 'director', target: 'player', reason: 'test', priority: 2 };
  Jail.jailPlayer(s2, { by: 'igan', byId: 'igan', reason: 'assault', turn: 5, nights: 3 });
  s2.meta.turn = 6; s2.meta.playerStart = { turn: 6, location: 'lord_castle', hidden: false, jailed: true };
  const esc = Jail.attemptEscape(s2, { approach: 'stealth', rollPacket: rp(s2, 6, { player: 1 }), turn: 6 });
  assert.equal(esc.escaped, true); assert.equal(s2.player.hidden, true, 'escapee comes up in the shadows');
  const det = executeTool(s2, 'igan', 'DETAIN', { target: 'player' }, ctx(s2, 6));
  assert.equal(det.ok, false, 'hidden escapee is not in plain reach: ' + JSON.stringify(det.result));
  assert.equal(!!s2.player.jailed, false, 'still free');
  // two watchmen waiting at the keep; the jail break is reported there and was NOT seen as a flight from the yard
  const w = Watch.ensure(s2); w.bounty = 0; w.outlaw = false; w.lastKnown = { location: 'lord_castle', turn: 6, reason: 'escaping the cells under the keep' };
  Watch.spawnWatchmen(s2, 6, 2);
  for (const h of w.hunters) { h.status = 'alive'; h.location = 'lord_castle'; h.arrivedTurn = null; h.incapacitatedUntil = 0; }
  const fx = CON.tick(s2, 6);
  assert.equal(fx.events.some(e => e.type === 'WATCH_MOVES' && e.payload && e.payload.pursuing === true), false, 'no false "saw you break" chase out of the cells');
  assert.equal(w.hunters.every(h => h.location === 'lord_castle'), true, 'watch keeps to the keep cells report, not the square');
  assert.equal(s2.player.hidden, true, 'still hidden at the square');
  assert.equal(s2.characters.igan.location, 'lord_castle', 'the camper is pulled back into the keep by the alert');
  assert.equal(!!s2.player.jailed, false, 'not re-arrested by a camper');
  // however, walking visibly onto waiting watchmen while wanted is still seized on entry
  s2.player.hidden = false; s2.meta.turn = 7;
  const walkIn = executeTool(s2, 'player', 'MOVE', { to: 'lord_castle' }, ctx(s2, 7));
  assert.equal(walkIn.result.jailed, true, 'seized walking into the watch: ' + JSON.stringify(walkIn.result));
  assert.ok(s2.player.jailed);
  // jailed players cannot be attacked; jail cancels an active deathmatch
  const s4 = mk(41022, 7); s4.characters.igan.location = 'village_square'; s4.player.location = 'village_square';
  const d0 = executeTool(s4, 'igan', 'ATTACK', { target: 'player' }, ctx(s4, 7));
  assert.equal(d0.ok, true); assert.equal(s4.duel && s4.duel.active, true);
  Jail.jailPlayer(s4, { by: 'the watch', byId: 'watch_1', reason: 'assault', turn: 7, nights: 3 });
  assert.equal(s4.duel.active, false, 'jail cancels the deathmatch');
  s4.meta.turn = 8;
  const atkJail = executeTool(s4, 'igan', 'ATTACK', { target: 'player' }, ctx(s4, 8));
  assert.equal(atkJail.ok, false, 'cannot attack a jailed player: ' + JSON.stringify(atkJail.result));
});

test('a dead tavern-keeper cannot throw anyone out: no EJECTED teleport when Bram is dead', () => {
  const s = mk(41022, 1); s.player.location = 'tavern'; s.player.heat = 5;
  s.characters.bram.status = 'dead'; s.characters.bram.location = 'tavern';
  const fx = CON.tick(s, 1);
  assert.equal(fx.events.some(e => e.type === 'EJECTED' || e.type === 'WARNING'), false);
  assert.equal(s.player.location, 'tavern');
  const s2 = mk(41022, 1); s2.player.location = 'tavern'; s2.player.heat = 5;
  const fx2 = CON.tick(s2, 1);
  assert.ok(fx2.events.some(e => e.type === 'WARNING' || e.type === 'EJECTED'), 'living Bram still reacts');
});

test('hiding from guards vs spies: spies get search orders and find a hidden player far more often than guards do', () => {
  const s = mk(41022, 1); s.player.location = 'village_square'; s.player.skills.stealth = 1; s.player.hidden = true;
  const guard = { id: 'guard_adder', archetype: "Serpent's Eye guard", station: 'guard', skills: { observation: 2 }, orders: { duty: 'search' } };
  const spy = { id: 'spy_red', archetype: "Serpent's Eye spy", station: 'spy', skills: { observation: 2 }, orders: { duty: 'search' } };
  const gc = Hide.searcherChance(s, guard), sc = Hide.searcherChance(s, spy);
  assert.ok(sc >= 0.9, 'a searching spy almost always finds a hidden player: ' + sc);
  assert.ok(gc < 0.6 && sc - gc >= 0.3, 'guards are much worse than spies at finding hiders: guard ' + gc + ', spy ' + sc);
  assert.equal(R.isPatrolGuard(spy), true, 'spies can search (they get search orders)');
  assert.equal(R.isWatchAuthority(s, s.characters.spy_red), true, 'the word of the watch reaches the spies');
  // deterministic simulation over 100 turns: spy finds far more often than a guard / ordinary watchman
  let spyFound = 0, guardFound = 0, watchFound = 0;
  for (let t = 1; t <= 100; t++) {
    const a = mk(41022, 1); a.player.location = 'village_square'; a.player.skills.stealth = 1; a.player.hidden = true;
    a.characters.spy_red.location = 'village_square'; a.characters.spy_red.orders = { duty: 'search' }; a.meta.turn = t;
    if (Hide.searchForHidden(a, t).events.length) { spyFound++; assert.equal(a.player.hidden, false); assert.equal(a.eventLog[a.eventLog.length - 1].type, 'HIDDEN_FOUND'); }
    const b = mk(41022, 1); b.player.location = 'village_square'; b.player.skills.stealth = 1; b.player.hidden = true;
    b.characters.guard_adder.location = 'village_square'; b.characters.guard_adder.orders = { duty: 'search' }; b.meta.turn = t;
    if (Hide.searchForHidden(b, t).events.length) guardFound++;
    const w = mk(41022, 1); w.player.skills.stealth = 1; if (Hide.watchFindsHidden(w, { id: 'watch_1' }, t)) watchFound++;
  }
  assert.ok(spyFound >= 85, 'spy finds in ' + spyFound + '/100 turns');
  assert.ok(guardFound <= 65 && guardFound >= 15, 'guard finds less often: ' + guardFound + '/100');
  assert.ok(watchFound <= 60, 'ordinary watchmen miss hidden runners often: ' + watchFound + '/100');
  assert.ok(spyFound - guardFound >= 25, 'spies beat guards by a wide margin: ' + spyFound + ' vs ' + guardFound);
});

test('siege: IMPROVISE breach destroys the keep gate (3 points) and it stays broken; IMPROVISE climb puts the player inside the hall while the gate stays shut', async () => {
  const s = mk(41022, 3); s.player.location = 'lord_castle'; ST.story(s);
  const fireClient = { async call() { return { json: { ok: true, object: { name: 'Oil Rag Ritual', description: 'Rags soaked in lamp oil wedged into the gate bars, lit with a candle stub.', setupText: 'You wedge the oil-soaked rags into the gate bars and touch them off.', triggerText: 'Flame roars up the gate bars and the old oak splits.', kind: 'ritual', location: 'lord_castle', hidden: false, trigger: { on: 'now' }, effects: [{ type: 'breach', target: 'gate', mode: 'destroy', power: 3 }] } }, entry: { ok: true } }; } };
  const r = await IMP.improvise(s, { intent: 'burn the keep gate down', action: 'I wedge oil rags in the gate bars and set them alight.', client: fireClient, turn: 3 });
  assert.equal(r.ok, true, JSON.stringify(r.rejected));
  assert.equal(Siege.gateBroken(s), true, 'power 3 breaks the 3-point gate');
  assert.equal(Gates.castleGateOpen(s), true, 'broken gate stands open');
  assert.equal(Gates.insideKeep(s, s.characters.lord_harmon), false, 'the hall is no longer sealed');
  const types = s.eventLog.filter(e => e.turn === 3).map(e => e.type);
  assert.ok(types.includes('GATE_HIT') && types.includes('GATE_BREACHED'), 'gate events: ' + types.join(','));
  assert.ok(s.legal.warrants.some(w => w.status === 'open' && w.type === 'sedition'), 'breaking the keep gate is a capital crime with a warrant');
  // the shelter tick cannot close a broken gate, and the Lord in the open hall can be attacked
  const fx = CON.tick(s, 3);
  assert.equal(Gates.castleGateOpen(s), true, 'broken gate stays open after the alert tick');
  assert.equal(fx.events.some(e => e.type === 'GATE_CLOSED'), false);
  const atk = executeTool(s, 'player', 'ATTACK', { target: 'lord_harmon' }, ctx(s, 3));
  assert.equal(atk.ok, true, 'the hall stands open: ' + JSON.stringify(atk.rejected));
  assert.equal(atk.result.downed, true);
  // --- climb the wall while the gate stays shut ---
  const s2 = mk(41022, 4); s2.player.location = 'lord_castle'; ST.story(s2);
  const climbClient = { async call() { return { json: { ok: true, object: { name: 'Grappling Line', description: 'A knotted rope with an iron hook from the market awning.', setupText: 'You swing the hook over the keep wall and pull the rope taut.', triggerText: 'You climb the rope and drop inside the wall.', kind: 'device', location: 'lord_castle', hidden: false, trigger: { on: 'now' }, effects: [{ type: 'breach', target: 'castle', mode: 'climb', power: 1 }] } }, entry: { ok: true } }; } };
  const c = await IMP.improvise(s2, { intent: 'climb over the keep wall into the hall', action: 'I hook a rope over the keep wall and climb in.', client: climbClient, turn: 4 });
  assert.equal(c.ok, true, JSON.stringify(c.rejected));
  assert.equal(Gates.playerInsideKeep(s2), true, 'player is inside the hall while the gate stays shut');
  assert.equal(Gates.castleGateOpen(s2), false, 'gate itself still shut');
  assert.equal(Gates.atClosedCastleGate(s2), false, 'no longer standing on the gate step');
  assert.ok(s2.eventLog.some(e => e.turn === 4 && e.type === 'KEEP_CLIMBED'));
  const atk2 = executeTool(s2, 'player', 'ATTACK', { target: 'lord_harmon' }, ctx(s2, 4));
  assert.equal(atk2.ok, true, 'inside the hall the player can strike an inside villager: ' + JSON.stringify(atk2.rejected));
  assert.equal(atk2.result.downed, true);
  assert.ok(s2.legal.warrants.some(w => w.status === 'open'), 'climbing into the keep is a crime with a warrant');
  // leaving the keep clears the inside flag (remove the watch first so entry seizure does not muddy the move)
  for (const h of (s2.watch && s2.watch.hunters) || []) h.status = 'dead';
  const mv = executeTool(s2, 'player', 'MOVE', { to: 'village_square' }, ctx(s2, 4));
  assert.equal(mv.ok, true);
  assert.equal(Gates.playerInsideKeep(s2), false);
});

test('carried gear can breach or climb the keep gate too: a fireball scroll blasts it open, a grappling hook carries the player over the wall', () => {
  const s = mk(41022, 5); s.player.location = 'lord_castle'; ST.story(s);
  (s.player.inventory = s.player.inventory || []).push('it_scroll_fireball');
  const use = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_scroll_fireball', use: 'u2' }, ctx(s, 5));
  assert.equal(use.ok, true, JSON.stringify(use.rejected));
  assert.equal(use.result.success, true);
  assert.equal(Siege.gateBroken(s), true, 'scroll of fireball u2 destroys the 3-point gate');
  assert.equal(Gates.castleGateOpen(s), true);
  assert.ok(s.eventLog.some(e => e.type === 'GATE_BREACHED' && e.turn === 5));
  assert.equal((s.player.inventory || []).includes('it_scroll_fireball'), false, 'the scroll is consumed');
  // a grappling hook gets the player over the wall of a still-shut keep
  const s2 = mk(41022, 6); s2.player.location = 'lord_castle'; ST.story(s2);
  (s2.player.inventory = s2.player.inventory || []).push('it_grappling_hook');
  const climb = executeTool(s2, 'player', 'USE_ITEM', { itemId: 'it_grappling_hook', use: 'u1' }, ctx(s2, 6, { player: 1 }));
  assert.equal(climb.ok, true, JSON.stringify(climb.rejected));
  assert.equal(climb.result.success, true);
  assert.equal(Gates.playerInsideKeep(s2), true, 'grappling hook climbs the keep wall');
  assert.equal(Gates.castleGateOpen(s2), false, 'gate still shut');
  assert.ok(s2.eventLog.some(e => e.type === 'KEEP_CLIMBED' && e.turn === 6));
});

test('improvised "now" effects catch watchmen standing there too: a dropped awning can knock out both watchmen', async () => {
  const s = mk(41022, 1); s.player.location = 'village_square';
  const w = Watch.ensure(s);
  Watch.spawnWatchmen(s, 1, 2);
  for (const h of w.hunters) { h.location = 'village_square'; h.arrivedTurn = 1; }
  const client = { async call() { return { json: { ok: true, object: { name: 'Dropped Awning', description: 'The market awning and its lead counterweights cut loose from the stall posts.', setupText: 'You slash the awning ropes and the whole rig comes down.', triggerText: 'The canvas and its weights crash onto the watchmen below.', kind: 'device', location: 'village_square', hidden: false, trigger: { on: 'now' }, effects: [{ type: 'damage', target: 'all', amount: 25, lethal: false }, { type: 'damage', target: 'all', amount: 25, lethal: false }, { type: 'incapacitate', target: 'all', turns: 3 }] } }, entry: { ok: true } }; } };
  const r = await IMP.improvise(s, { intent: 'drop the market awning on the two watchmen', action: 'I slash the awning ropes so it falls on the watchmen.', client, turn: 1 });
  assert.equal(r.ok, true, JSON.stringify(r.rejected));
  assert.equal(w.hunters.length, 2);
  for (const h of w.hunters) { assert.ok(h.hp <= 5, h.id + ' took the blast: hp ' + h.hp); assert.ok(h.incapacitatedUntil >= 4, h.id + ' knocked out'); assert.equal(h.status, 'alive'); }
  assert.equal(Watch.activeHunters(s, 1).length, 0, 'both watchmen are out of the fight');
  const fx = CON.tick(s, 1);
  assert.equal(!!s.player.jailed, false, 'knocked-out watchmen cannot seize the player');
  assert.equal(fx.events.some(e => e.type === 'ARREST'), false);
});
