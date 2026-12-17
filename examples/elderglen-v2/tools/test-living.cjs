// Living-simulation unit tests (pure Node, no browser). Run: node tools/test-living.cjs
// Covers autonomous routine, fire spread + panic/escape (door + window), reset, venue profiles (fight club),
// LLM/owner steering & observation contracts, and hazard reflexes.
'use strict';
const assert = require('node:assert');
const path = require('node:path');
const L = require(path.join(__dirname, '..', 'public', 'scene', 'living.js'));
const G = require(path.join(__dirname, '..', 'public', 'scene', 'cast.js'));

function makeSim(seed) {
  const sim = L.createSim({ actions: G.DEFAULT_ACTIONS, seed: seed == null ? 12345 : seed });
  for (const id of ['mira', 'bram', 'igan', 'elyra']) assert.strictEqual(sim.setActorActive(id, true), true);
  sim.resume();
  return sim;
}
function run(sim, seconds, onStep) {
  const dt = 1 / 30, n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    sim.update(dt);
    if (onStep) onStep(sim, (i + 1) * dt);
  }
}
function drain(sim, out) { for (const e of sim.drainEvents()) out.push(e); }
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('routine: agents choose intents, navigate and stay inside walkable bounds', () => {
  const sim = makeSim(12345);
  const seen = new Set(), acts = new Set();
  run(sim, 42, (s) => {
    for (const e of s.drainEvents()) if (e.type === 'say') seen.add('say');
    for (const a of s.activeActors()) {
      if (a.intent) seen.add(a.intent.replace(/:.*/, ''));
      if (a.activity) acts.add(a.activity);
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.z), 'position finite');
      assert.ok(a.x > -5.4 && a.x < 5.4 && a.z > -4.6 && a.z < 5.2, 'inside room: ' + a.id + ' ' + a.x + ',' + a.z);
      // guests sit on bench seats inside the furniture collider; everyone else stands on free cells
      const seatInfo = s.scene.seats && s.scene.seats[a.id];
      const seat = seatInfo && s.scene.anchors[seatInfo.seat];
      const onSeat = !!(seat && Math.hypot(a.x - seat.x, a.z - seat.z) < 0.36);
      if (!onSeat && !(a.intent && a.intent.indexOf('guest:') === 0)) assert.ok(s.nav.isFree(a.x, a.z), 'standing on free cell: ' + a.id + ' ' + a.x + ',' + a.z);
    }
  });
  for (const role of ['serve', 'barkeep']) assert.ok(seen.has(role), 'staff routine seen: ' + role);
  assert.ok([...acts].some(a => /^minding the bar$/.test(a)), 'barkeep label');
  assert.ok([...acts].some(a => /^serving /.test(a)), 'server label: ' + [...acts].join('|'));
  assert.ok([...acts].some(a => /having a drink|waiting for an order|chatting at the table|raising a toast/.test(a)), 'guest life labels');
  assert.ok(seen.has('say'), 'barks/dialogue');
  const s = sim.snapshot();
  assert.strictEqual(s.actors.length, 4);
  assert.doesNotThrow(() => JSON.stringify(s));
  assert.strictEqual(s.fire.active, false);
});

test('fire: spreads across the room, agents notice, escape (door + window), room burns out', () => {
  const sim = makeSim(12345);
  run(sim, 1);
  assert.strictEqual(sim.igniteFire(), true);
  const evs = [];
  run(sim, 50, (s) => drain(s, evs));
  const notices = evs.filter(e => e.type === 'actor.notice');
  const escapes = evs.filter(e => e.type === 'actor.escape');
  assert.strictEqual(notices.length, 4, 'all four notice the fire');
  assert.strictEqual(escapes.length, 4, 'all four escape');
  assert.ok(escapes.some(e => e.via === 'window'), 'at least one escapes through the window when the door burns');
  assert.ok(escapes.some(e => e.via === 'door'), 'at least one escapes through the front door');
  assert.ok(evs.some(e => e.type === 'all.escaped'), 'all-escaped event');
  assert.ok(evs.some(e => e.type === 'say' && (e.kind === 'fireFirst' || e.kind === 'fireOther')), 'fire barks');
  const snap = sim.snapshot();
  for (const id of ['mira', 'bram', 'igan', 'elyra']) assert.strictEqual(snap.actors.find(a => a.id === id).outside, true);
  const bursts = evs.filter(e => e.type === 'object.burst');
  assert.ok(bursts.filter(e => e.kind === 'glass').length >= 20, 'glasses/bottles burst: ' + bursts.length);
  assert.ok(bursts.some(e => e.kind === 'wood'), 'wood splinters burst');
  for (const id of ['banner-L', 'banner-R', 'tapestry', 'gallery-banner', 'crest', 'front-door', 'runner1', 'runner4', 'tableA', 'tableB', 'barCounter', 'hutch', 'barrelL', 'crateL', 'barrelR2', 'crateR', 'beams', 'wallRight', 'wallLeft']) {
    assert.strictEqual(snap.objects[id] && snap.objects[id].state, 'charred', id + ' burnt down');
  }
  for (const z of ['back', 'left', 'right', 'ceil', 'floor']) assert.ok(snap.soot[z] > 0.95, 'soot ' + z + ' ' + snap.soot[z]);
  assert.ok(snap.fire.burntOut && !snap.fire.active, 'fire burnt out');
  assert.deepStrictEqual(sim.charredVisuals().length > 0, true);
  assert.ok(sim.parts.barCounter && sim.parts.barCounter.show === 0 && sim.parts.hutch && sim.parts.hutch.show === 0, 'charred bar/hutch hidden');
});

test('fire during routine: whatever the agents are doing, everyone still gets out', () => {
  for (const [seed, at] of [[12345, 38], [777, 22], [4242, 12]]) {
    const sim = makeSim(seed);
    run(sim, at);
    sim.igniteFire();
    const evs = [];
    run(sim, 16, (s) => drain(s, evs));
    const escapes = evs.filter(e => e.type === 'actor.escape');
    assert.strictEqual(escapes.length, 4, 'seed ' + seed + ' at ' + at + ': all escaped (' + escapes.length + ')');
    assert.ok(sim.snapshot().actors.every(a => a.outside));
  }
});

test('reset: restores objects, painted burn progress, fire and actor positions', () => {
  const sim = makeSim(12345);
  sim.igniteFire();
  run(sim, 12);
  assert.ok(sim.fire.active);
  sim.reset();
  const snap = sim.snapshot();
  assert.strictEqual(snap.fire.active, false);
  assert.deepStrictEqual(snap.objects, {});
  for (const z of ['back', 'left', 'right', 'ceil', 'floor']) assert.strictEqual(snap.soot[z], 0, 'soot reset ' + z);
  assert.ok(snap.actors.every(a => !a.outside && a.fear === 0));
  assert.strictEqual(sim.fireVisuals().length, 0);
  assert.strictEqual(sim.charredVisuals().length, 0);
  assert.strictEqual(Object.keys(sim.parts).length, 0);
  // and the routine picks up again
  let moved = false; const x0 = sim.actors.get('mira').x;
  run(sim, 6, (s) => { if (Math.abs(s.actors.get('mira').x - x0) > 0.2) moved = true; });
  assert.ok(moved, 'routine resumes after reset');
});

test('fight club venue: furniture moves, roles change, match cycles call->round->down->over->idle', () => {
  const sim = makeSim(99);
  assert.strictEqual(sim.setVenue('fight_club'), 'fight_club');
  const roles = Object.fromEntries([...sim.actors.values()].map(a => [a.id, a.role]));
  assert.deepStrictEqual(roles, { mira: 'fighter', bram: 'fighter', igan: 'referee', elyra: 'barker' });
  assert.ok(sim.parts.tableA && sim.parts.tableA.rot[1] === 90 && sim.parts.tableB && sim.parts.tableB.rot[1] === 90, 'tables move for the pit');
  assert.strictEqual(sim.nav.isFree(-0.82, 0.25), true, 'pit is clear');
  assert.strictEqual(sim.nav.isFree(-2.62, 0.55), true, 'old table A spot is cleared');
  const phases = []; let hits = 0; let says = 0;
  run(sim, 27, (s) => { for (const e of s.drainEvents()) { if (e.type === 'match.phase') phases.push(e.phase); if (e.type === 'hit') hits++; if (e.type === 'say') says++; } });
  for (const p of ['call', 'ready', 'round', 'down', 'over', 'idle']) assert.ok(phases.includes(p), 'phase ' + p + ' in ' + phases.join(','));
  assert.ok(hits >= 4, 'hits exchanged: ' + hits);
  assert.ok(says > 0, 'crowd/barker barks');
  for (const a of sim.activeActors()) {
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.z) && Number.isFinite(a.yaw), 'finite state for ' + a.id);
  }
  assert.strictEqual(sim.nav.isFree(0.05, -1.3), true, 'referee spot is free');
});

test('fight club + fire: match aborts and everyone evacuates; switching back restores the tavern', () => {
  const sim = makeSim(99);
  sim.setVenue('fight_club');
  run(sim, 8);
  sim.igniteFire();
  const evs = [];
  run(sim, 14, (s) => drain(s, evs));
  assert.ok(evs.some(e => e.type === 'match.aborted'), 'match aborted by fire');
  assert.strictEqual(evs.filter(e => e.type === 'actor.escape').length, 4, 'all escaped the club fire');
  sim.setVenue('tavern');
  const snap = sim.snapshot();
  assert.strictEqual(snap.venue, 'tavern');
  assert.deepStrictEqual(Object.keys(sim.parts), []);
  assert.ok(snap.actors.every(a => !a.outside));
  const roles = Object.fromEntries([...sim.actors.values()].map(a => [a.id, a.role]));
  assert.strictEqual(roles.mira, 'server'); assert.strictEqual(roles.bram, 'barkeep');
  assert.strictEqual(sim.nav.isFree(-2.62, 0.55), false, 'table A collider is back');
});

test('steering + observation API (LLM/owner contract): steer, say, preempt, release', () => {
  const sim = makeSim(5);
  run(sim, 2);
  assert.strictEqual(sim.steer('mira', { x: 0.6, z: 2.6, face: 30, mode: 'wave', dur: 2.0, say: 'Over here!', run: true }), true);
  const evs = [];
  run(sim, 0.2, (s) => drain(s, evs));
  const ob = sim.observe('mira');
  assert.strictEqual(ob.intent, 'steer');
  assert.strictEqual(ob.steering, true);
  assert.ok(evs.some(e => e.type === 'say' && e.actor === 'mira' && e.text === 'Over here!'));
  run(sim, 2.4, (s) => drain(s, evs));
  const mid = sim.observe('mira');
  assert.strictEqual(mid.steering, true, 'still waving at the target');
  assert.ok(Math.hypot(mid.x - 0.6, mid.z - 2.6) < 0.06, 'reached steer target: ' + mid.x + ',' + mid.z);
  run(sim, 2.2, (s) => drain(s, evs));
  assert.strictEqual(sim.observe('mira').steering, false, 'returns to autonomy after the steer plan finishes');
  // explicit steps
  assert.strictEqual(sim.steer('bram', { steps: [{ type: 'goto', x: 4.4, z: 0.2, face: 0, run: true }, { type: 'act', mode: 'bow', dur: 2.0 }], priority: 12 }), true);
  run(sim, 1.6, (s) => drain(s, evs));
  const ob2 = sim.observe('bram');
  assert.ok(Math.hypot(ob2.x - 4.4, ob2.z - 0.2) < 0.06, 'reached step target: ' + ob2.x + ',' + ob2.z);
  assert.strictEqual(ob2.steering, true);
  assert.strictEqual(sim.release('mira'), true);
  assert.strictEqual(sim.observe('mira').steering, false);
  assert.doesNotThrow(() => JSON.stringify(sim.snapshot()));
});

test('hazard reflexes: chandelier drop makes a nearby actor dodge; retain calm after fire is out', () => {
  const sim = makeSim(7);
  sim.steer('mira', { x: 2.6, z: 0.0, run: true, mode: 'idle', dur: 9 });
  run(sim, 1.2);
  assert.ok(Math.hypot(sim.observe('mira').x - 2.6, sim.observe('mira').z - 0.0) < 0.06, 'mira under the chandelier');
  sim.stimulus({ type: 'chandelier_fall' });
  const evs = [];
  run(sim, 0.4, (s) => drain(s, evs));
  const m = sim.observe('mira');
  assert.strictEqual(m.intent, 'startle', 'dodge/startle plan: ' + JSON.stringify(m.plan));
  // a shake startles the room
  sim.stimulus({ type: 'shake', intensity: 0.6 });
  run(sim, 0.3);
  assert.ok([...sim.actors.values()].some(a => a.plan && a.plan.intent === 'startle'));
});

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log('ok  ' + name); }
  catch (e) { failed++; console.error('FAIL ' + name + '\n   ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n   ') : e)); }
}
console.log('\n' + (tests.length - failed) + '/' + tests.length + ' living tests passed');
process.exit(failed ? 1 : 0);
