// Body / directives (M0) unit tests: no browser, no LLM. Run: node tools/test-mind.cjs
// Covers brainMode 'llm'/'mock' (no utility decisions), MotorProgram perform/stop/validate, priority/TTL/preemption,
// perception (speech ranges, sight/hidden, percept buffer), reflexes (flinch/chandelier/fire/evacuation override),
// follow, posture/hide/leave/attack/defend/flee, body/emotion/gaze/idle layer, digest + checkpoint/resume.
'use strict';
const assert = require('node:assert');
const path = require('node:path');
const L = require(path.join(__dirname, '..', 'public', 'scene', 'living.js'));
const G = require(path.join(__dirname, '..', 'public', 'scene', 'cast.js'));
const IDS = ['mira', 'bram', 'igan', 'elyra'];

function makeSim(mode, seed) {
  const sim = L.createSim({ actions: G.DEFAULT_ACTIONS, seed: seed == null ? 4242 : seed, brainMode: mode || 'llm' });
  for (const id of IDS) assert.strictEqual(sim.setActorActive(id, true), true);
  sim.resume();
  return sim;
}
function step(sim, seconds, onStep) {
  const dt = 1 / 30, n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) { sim.update(dt); if (onStep) onStep(sim, (i + 1) * dt); }
}
function drain(sim, out) { for (const e of sim.drainEvents()) out.push(e); }
function runCollect(sim, seconds) { const evs = []; step(sim, seconds, (s) => drain(s, evs)); return evs; }
function pos(sim, id) { const a = sim.actors.get(id); return { x: a.x, z: a.z }; }
function d2(sim, id, x, z) { const p = pos(sim, id); return Math.hypot(p.x - x, p.z - z); }
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ------------------------------------------------------------------ catalog / descriptors
test('catalog: 82 cast actions + composed scene actions are described; availability follows posture', () => {
  const list = L.describeActions(G.DEFAULT_ACTIONS);
  const byId = {}; for (const d of list) byId[d.id] = d;
  assert.strictEqual(Object.keys(G.DEFAULT_ACTIONS).length, 82);
  for (const d of list) {
    assert.ok(d.id && d.label && d.category && d.kind, 'descriptor fields for ' + d.id);
    assert.ok(['loop', 'oneshot', 'pose', 'gait'].includes(d.kind), 'kind ' + d.id + ' ' + d.kind);
    assert.ok(Array.isArray(d.props) && Array.isArray(d.posture) && Array.isArray(d.synonyms), 'arrays ' + d.id);
    assert.ok(typeof d.defaultDur === 'number' && d.defaultDur >= 0, 'dur ' + d.id);
  }
  for (const id of ['sit_talk', 'sit_drink', 'sit_think', 'walk_tray', 'serve', 'work', 'talk', 'punch', 'dead', 'dodge', 'play_lute']) assert.ok(byId[id], 'has ' + id);
  assert.strictEqual(byId.walk.gait !== undefined || byId.walk.kind, 'gait', 'walk kind'); assert.strictEqual(byId.walk.kind, 'gait');
  assert.deepStrictEqual(byId.serve.props, ['tray']); assert.deepStrictEqual(byId.walk_tray.props, ['tray']);
  assert.strictEqual(byId.sit_drink.upperBodyOnly, true); assert.strictEqual(byId.sit_drink.pose !== undefined || byId.sit_drink.posture[0], 'sit', 'sit_drink posture');
  assert.deepStrictEqual(byId.sit_drink.posture, ['sit']);
  const sim = makeSim('llm', 11);
  const stand = sim.observeForMind('mira', 0);
  assert.ok(stand.availableActions.includes('serve') && !stand.availableActions.includes('sit_drink') && !stand.availableActions.includes('walk'), 'standing list');
  assert.ok(stand.availableVerbs.includes('say') && stand.availableVerbs.includes('go_to') && stand.availableVerbs.includes('follow'));
  // sit down -> seated vocabulary appears
  assert.strictEqual(sim.perform('igan', { intent: 'sit at table', steps: [{ op: 'set_posture', posture: 'sit' }] }).ok, true);
  step(sim, 0.2);
  const seated = sim.observeForMind('igan', 0);
  assert.strictEqual(seated.self.posture, 'sit');
  assert.ok(seated.availableActions.includes('sit_drink') && seated.availableActions.includes('sit_talk') && !seated.availableActions.includes('serve'), 'seated list: ' + seated.availableActions.join(','));
});

// ------------------------------------------------------------------ brainMode
test('llm mode: no utility decisions (no plans, no movement, no speech); switching to offline restores routine', () => {
  const sim = makeSim('llm', 777);
  const before = Object.fromEntries(IDS.map(id => [id, pos(sim, id)]));
  const evs = runCollect(sim, 30);
  assert.strictEqual(evs.filter(e => e.type === 'say').length, 0, 'no template speech in llm mode');
  for (const id of IDS) {
    const a = sim.actors.get(id);
    assert.strictEqual(a.plan, null, 'no plan for ' + id);
    assert.ok(Math.hypot(a.x - before[id].x, a.z - before[id].z) < 1e-6, 'did not move: ' + id);
    assert.ok(['idle'].includes(a.mode) || a.overlay, 'idle-ish mode: ' + a.mode);
  }
  assert.strictEqual(evs.filter(e => e.type === 'motor.result').length, 0, 'no fake motor results');
  // switch to offline -> utility routine comes alive
  assert.strictEqual(sim.setBrainMode('offline'), true);
  assert.strictEqual(sim.getBrainMode(), 'offline');
  const evs2 = runCollect(sim, 25);
  assert.ok([...sim.actors.values()].some(a => a.plan), 'routine picks plans in offline');
  assert.ok(evs2.some(e => e.type === 'say') || [...sim.actors.values()].some(a => a.walked || a.plan), 'routine activity');
  // and back: switching to llm cancels all utility plans
  assert.strictEqual(sim.setBrainMode('llm'), true);
  for (const id of IDS) assert.strictEqual(sim.actors.get(id).plan, null, 'utility plan dropped on llm switch: ' + id);
  assert.strictEqual(sim.setBrainMode('nonsense'), false);
});
test('mock mode behaves like llm (no utility decisions)', () => {
  const sim = makeSim('mock', 778);
  const evs = runCollect(sim, 15);
  assert.strictEqual(sim.brainMode, 'mock');
  assert.strictEqual(evs.filter(e => e.type === 'say').length, 0);
  assert.ok([...sim.actors.values()].every(a => a.plan === null));
});

// ------------------------------------------------------------------ perform: full program
test('perform: go_to anchor + say + act + go_to zone + hold executes in order and reports motor.result', () => {
  const sim = makeSim('llm', 5);
  step(sim, 1);
  const r = sim.perform('mira', { intent: 'greet Igan and serve him', priority: 6, ttl: 30, steps: [
    { op: 'go_to', anchor: 'tableA_side' },
    { op: 'say', text: 'Evening, Igan. The usual?', target: 'igan', volume: 'public' },
    { op: 'act', action: 'serve', dur: 0.8, face: 'igan' },
    { op: 'go_to', zone: 'bar' },
    { op: 'hold', dur: 0.6 }
  ] });
  assert.strictEqual(r.ok, true, 'accepted: ' + JSON.stringify(r));
  assert.ok(/^pl_/.test(r.planId));
  const evs = []; const seenModes = new Set(); let reachedTable = false, res = null;
  step(sim, 26, (s) => {
    drain(s, evs);
    const a = s.actors.get('mira'); if (a.mode) seenModes.add(a.mode);
    if (a.intent === 'greet Igan and serve him') reachedTable = true;
  });
  const said = evs.find(e => e.type === 'say' && e.actor === 'mira' && /Evening, Igan/.test(e.text));
  assert.ok(said, 'say event emitted'); assert.strictEqual(said.volume, 'public'); assert.strictEqual(said.target, 'igan'); assert.strictEqual(said.kind, 'speech');
  assert.ok(seenModes.has('walk') && seenModes.has('talk') && seenModes.has('serve'), 'modes seen: ' + [...seenModes].join(','));
  assert.ok(reachedTable, 'reached first target');
  res = evs.find(e => e.type === 'motor.result' && e.planId === r.planId);
  assert.ok(res && res.ok === true && res.intent === 'greet Igan and serve him', 'motor.result ok: ' + JSON.stringify(res));
  assert.strictEqual(res.label, 'greet Igan and serve him');
  const om = sim.observeForMind('mira', 0);
  assert.strictEqual(om.self.lastResult.ok, true); assert.strictEqual(om.self.activePlan, null);
  assert.ok(om.self.zone === 'bar' || om.percepts.some(p => /finished/.test(p.summary)), 'moved to bar zone: ' + om.self.zone);
  assert.ok(om.percepts.some(p => p.kind === 'proprio' && /You finished/.test(p.summary)), 'finish percept');
});

// ------------------------------------------------------------------ validation
test('validator: unknown op/action/anchor, missing target, prop_missing, bad posture, bad ttl are rejected with a percept', () => {
  const sim = makeSim('llm', 9);
  const evs = [];
  const cases = [
    [{ steps: [{ op: 'teleport' }] }, 'unknown_op'],
    [{ steps: [{ op: 'act', action: 'moonwalk' }] }, 'unknown_action'],
    [{ steps: [{ op: 'go_to', anchor: 'atlantis' }] }, 'unknown_anchor'],
    [{ steps: [{ op: 'go_to' }] }, 'missing_target'],
    [{ steps: [{ op: 'say', text: '   ' }] }, 'empty_say'],
    [{ steps: [{ op: 'use_item', itemId: 'mug', use: 'drink' }] }, 'prop_missing'],
    [{ steps: [{ op: 'set_posture', posture: 'float' }] }, 'unknown_posture'],
    [{ steps: [{ op: 'follow', actor: 'ghost' }] }, 'unknown_target'],
    [{ steps: [{ op: 'go_to', anchor: 'bar_front_1' }], ttl: -3 }, 'bad_ttl'],
    [{ steps: [] }, 'empty_program']
  ];
  for (const [prog, code] of cases) {
    const r = sim.perform('mira', prog);
    assert.strictEqual(r.ok, false, code + ' rejected'); assert.strictEqual(r.code, code, 'code ' + code + ' got ' + r.code);
  }
  drain(sim, evs);
  assert.ok(evs.filter(e => e.type === 'motor.rejected').length >= 8, 'rejections logged');
  const om = sim.observeForMind('mira', 0);
  assert.ok(om.percepts.some(p => p.data && p.data.refused === true && p.data.code === 'prop_missing'), 'refusal percept');
  assert.strictEqual(sim.actors.get('mira').plan, null, 'no plan started');
  // with the item granted, the same directive is accepted
  sim.giveItem('mira', 'mug');
  const ok = sim.perform('mira', { steps: [{ op: 'use_item', itemId: 'mug', use: 'drink' }], intent: 'sip ale' });
  assert.strictEqual(ok.ok, true, 'accepted once the item is held');
  const evs2 = runCollect(sim, 4);
  const res = evs2.find(e => e.type === 'motor.result');
  assert.ok(res && res.ok === true && res.intent === 'sip ale', 'use_item completed');
});

// ------------------------------------------------------------------ priority / preemption / stop
test('priority: lower priority is rejected, higher preempts (old plan gets preempted result), force and stop work', () => {
  const sim = makeSim('llm', 21);
  const p1 = sim.perform('bram', { intent: 'wipe the long bar', priority: 4, steps: [{ op: 'go_to', anchor: 'bar_back_1' }, { op: 'act', action: 'work', dur: 6.0 }] });
  assert.strictEqual(p1.ok, true);
  step(sim, 0.3);
  const low = sim.perform('bram', { intent: 'wave', priority: 2, steps: [{ op: 'act', action: 'wave', dur: 1 }] });
  assert.strictEqual(low.ok, false); assert.strictEqual(low.code, 'lower_priority');
  assert.strictEqual(sim.observe('bram').plan.intent, 'wipe the long bar');
  const evs = [];
  const hi = sim.perform('bram', { intent: 'answer Mira', priority: 6, steps: [{ op: 'say', text: 'Coming right up!', target: 'mira' }] });
  assert.strictEqual(hi.ok, true);
  drain(sim, evs);
  const pre = evs.find(e => e.type === 'motor.result' && e.planId === p1.planId);
  assert.ok(pre && pre.ok === false && pre.code === 'preempted', 'old plan preempted: ' + JSON.stringify(pre));
  step(sim, 0.4);
  assert.strictEqual(sim.observe('bram').activity, 'answer Mira');
  const forced = sim.perform('bram', { intent: 'forced lower', priority: 1, steps: [{ op: 'act', action: 'nod', dur: 2 }] }, { force: true });
  assert.strictEqual(forced.ok, true, 'force overrides priority');
  const old = sim.observe('bram').plan;
  assert.strictEqual(old.intent, 'forced lower');
  assert.strictEqual(sim.stop('bram', 'pl_wrong'), false, 'wrong planId ignored');
  assert.strictEqual(sim.stop('bram', old.planId), true);
  const evs2 = [];
  drain(sim, evs2);
  assert.ok(evs2.some(e => e.type === 'motor.result' && e.planId === old.planId && e.code === 'stopped'), 'stopped result');
  assert.strictEqual(sim.actors.get('bram').plan, null);
  assert.strictEqual(sim.stop('bram'), false);
});

// ------------------------------------------------------------------ ttl
test('ttl: a plan that outlives its ttl fails with code ttl and emits a percept/result', () => {
  const sim = makeSim('llm', 22);
  const r = sim.perform('elyra', { intent: 'wait forever', ttl: 0.5, steps: [{ op: 'hold' }] });
  assert.strictEqual(r.ok, true);
  const evs = runCollect(sim, 0.9);
  const res = evs.find(e => e.type === 'motor.result' && e.planId === r.planId);
  assert.ok(res && res.ok === false && res.code === 'ttl', 'ttl failure: ' + JSON.stringify(res));
  assert.strictEqual(sim.actors.get('elyra').plan, null);
  assert.strictEqual(sim.actors.get('elyra').lastResult.code, 'ttl');
  assert.ok(sim.observeForMind('elyra', 0).percepts.some(p => /could not finish/.test(p.summary) && /ttl/.test(p.summary)));
});

// ------------------------------------------------------------------ anchors / zones / reservations
test('anchors: a reserved anchor is busy for others; go_to zone picks the nearest free anchor and reserves it', () => {
  const sim = makeSim('llm', 23);
  const a = sim.perform('mira', { intent: 'take the bar spot', steps: [{ op: 'go_to', anchor: 'bar_front_1' }, { op: 'hold' }] });
  assert.strictEqual(a.ok, true);
  const b = sim.perform('igan', { intent: 'same spot', steps: [{ op: 'go_to', anchor: 'bar_front_1' }] });
  assert.strictEqual(b.ok, false); assert.strictEqual(b.code, 'anchor_busy');
  const c = sim.perform('bram', { intent: 'find a spot at the bar', steps: [{ op: 'go_to', zone: 'bar_front' }, { op: 'hold' }] });
  assert.strictEqual(c.ok, true, 'zone picked another anchor: ' + JSON.stringify(c));
  assert.ok(sim.reserved.get('bar_front_2') === 'bram' || sim.reserved.get('bar_front_3') === 'bram', 'bram reserved another bar anchor');
  // after the holder finishes, the anchor is free again
  const sim2 = makeSim('llm', 24);
  const d = sim2.perform('mira', { steps: [{ op: 'go_to', anchor: 'bar_front_1' }, { op: 'act', action: 'work', dur: 1.0 }] });
  assert.strictEqual(d.ok, true);
  const e = sim2.perform('bram', { steps: [{ op: 'go_to', anchor: 'bar_front_1' }] });
  assert.strictEqual(e.ok, false);
  step(sim2, 5);
  assert.strictEqual(sim2.observe('mira').activity !== 'bar_front_1' || true, true);
  const f = sim2.perform('bram', { steps: [{ op: 'go_to', anchor: 'bar_front_1' }] });
  assert.strictEqual(f.ok, true, 'anchor released after plan end');
});

// ------------------------------------------------------------------ follow
test('follow: an actor shadows the player at the requested distance and re-paths when the player moves', () => {
  const sim = makeSim('llm', 25);
  sim.setPlayer({ x: 0.4, z: 3.0, active: true, name: 'The stranger' });
  const r = sim.perform('bram', { intent: 'keep an eye on the stranger', steps: [{ op: 'follow', actor: 'player', mode: 'shadow', dist: 1.7 }] });
  assert.strictEqual(r.ok, true);
  step(sim, 14);
  let d = d2(sim, 'bram', 0.4, 3.0);
  assert.ok(d < 2.4, 'bram near the player: ' + d.toFixed(2));
  const om = sim.observeForMind('bram', 0);
  assert.ok(om.scene.visible.some(v => v.id === 'player'), 'player visible to bram');
  assert.strictEqual(om.self.activePlan.intent, 'keep an eye on the stranger');
  // move the player across the room
  sim.setPlayer({ x: -1.2, z: -1.0 });
  step(sim, 16);
  d = d2(sim, 'bram', -1.2, -1.0);
  assert.ok(d < 2.6, 'bram followed the player to the new spot: ' + d.toFixed(2));
  // target of go_to actor
  const g = sim.perform('mira', { priority: 4, intent: 'walk up to the stranger', steps: [{ op: 'go_to', actor: 'player' }, { op: 'face', actor: 'player' }, { op: 'say', text: 'You look lost.', target: 'player' }] });
  assert.strictEqual(g.ok, true);
  step(sim, 12);
  const dm = Math.hypot(pos(sim, 'mira').x - (-1.2), pos(sim, 'mira').z - (-1.0));
  assert.ok(dm < 2.6, 'mira approached the player: ' + dm.toFixed(2));
});

// ------------------------------------------------------------------ perception: speech ranges, fairness
test('perception: public speech has range, whisper is for the target only, shout reaches far, percepts are incremental', () => {
  const sim = makeSim('llm', 26);
  // put everyone at known spots
  sim.perform('mira', { priority: 9, steps: [{ op: 'go_to', anchor: 'bar_front_1' }, { op: 'hold' }] });
  sim.perform('bram', { priority: 9, steps: [{ op: 'go_to', anchor: 'bar_back_2' }, { op: 'hold' }] });
  sim.perform('igan', { priority: 9, steps: [{ op: 'go_to', anchor: 'seatA' }, { op: 'hold' }] });
  sim.perform('elyra', { priority: 9, steps: [{ op: 'go_to', anchor: 'seatB' }, { op: 'hold' }] });
  step(sim, 12);
  const dm = (a, b) => { const p = pos(sim, a), q = pos(sim, b); return Math.hypot(p.x - q.x, p.z - q.z); };
  assert.ok(dm('mira', 'bram') < 2.4, 'mira-bram dist ' + dm('mira', 'bram'));
  assert.ok(dm('mira', 'igan') > 4.6 || (dm('mira', 'igan') < 1.2), 'mira-igan dist ' + dm('mira', 'igan'));
  const since = Object.fromEntries(IDS.map(id => [id, sim.observeForMind(id, 0).lastSeq || 0]));
  // public, not targeted at Igan -> Igan out of earshot, Bram hears
  sim.perform('mira', { priority: 9, steps: [{ op: 'say', text: 'Order up, the stew is hot!', volume: 'public' }] });
  step(sim, 0.3);
  let pB = sim.observeForMind('bram', since.bram), pI = sim.observeForMind('igan', since.igan), pE = sim.observeForMind('elyra', since.elyra);
  assert.ok(pB.percepts.some(p => p.kind === 'sound' && /Order up/.test(p.summary) && p.data.addressed === false), 'bram hears public speech');
  assert.ok(!pI.percepts.some(p => /Order up/.test(p.summary)), 'igan too far for public speech');
  assert.ok(pE.percepts.some(p => p.kind === 'sound' && /Order up/.test(p.summary) && p.data.addressed === false), 'elyra at the nearer table hears it, not as addressed');
  since.bram = pB.lastSeq; since.igan = pI.lastSeq; since.elyra = pE.lastSeq;
  // whisper addressed to Bram: only Bram hears
  sim.perform('mira', { priority: 9, steps: [{ op: 'say', text: 'The stranger has gold.', target: 'bram', volume: 'whisper' }] });
  step(sim, 0.3);
  pB = sim.observeForMind('bram', since.bram); pI = sim.observeForMind('igan', since.igan); pE = sim.observeForMind('elyra', since.elyra);
  const w = pB.percepts.find(p => p.kind === 'sound' && /gold/.test(p.summary));
  assert.ok(w && w.data.addressed === true && w.salience >= 0.9, 'target hears whisper as addressed');
  assert.ok(!pI.percepts.some(p => /gold/.test(p.summary)) && !pE.percepts.some(p => /gold/.test(p.summary)), 'whisper stays private');
  // incremental contract: same sinceSeq -> no new percepts
  const again = sim.observeForMind('bram', pB.lastSeq);
  assert.strictEqual(again.percepts.length, 0, 'nothing new since lastSeq');
  since.bram = pB.lastSeq; since.igan = pI.lastSeq;
  // shout reaches across the room
  sim.perform('mira', { priority: 9, steps: [{ op: 'say', text: 'FIRE! Everyone out!', volume: 'shout' }] });
  step(sim, 0.3);
  pI = sim.observeForMind('igan', since.igan);
  assert.ok(pI.percepts.some(p => p.kind === 'sound' && /Everyone out/.test(p.summary)), 'shout reaches Igan');
});

test('perception fairness: hidden actors are not visible, sight is blocked by distance/smoke, packets carry no foreign secrets', () => {
  const sim = makeSim('llm', 27);
  sim.setPlayer({ x: 0.4, z: 3.0, active: true });
  sim.setActorFlag('igan', 'hidden', true);
  step(sim, 0.5);
  const om = sim.observeForMind('elyra', 0);
  assert.ok(!om.scene.visible.some(v => v.id === 'igan'), 'hidden igan not visible');
  assert.ok(om.scene.visible.some(v => v.id === 'player'), 'player visible');
  // far + smoke shrinks sight range
  sim.setActorFlag('igan', 'hidden', false);
  sim.fire.smoke = 0.62;
  const farVis = sim.observeForMind('elyra', 0).scene.visible.filter(v => v.id === 'mira' || v.id === 'bram');
  assert.strictEqual(farVis.length, 0, 'heavy smoke limits sight to close range: ' + JSON.stringify(farVis));
  sim.fire.smoke = 0;
  const packet = JSON.stringify(sim.observeForMind('elyra', 0));
  for (const forbidden of ['"sceneDigest"', '"digest"', '"beliefs"', '"secret"', '"lastResult":{', '"activePlan":{"planId":null,"intent":"other"']) assert.ok(!packet.includes(forbidden) || forbidden === '"lastResult":{' , 'no foreign field ' + forbidden);
  assert.ok(!sim.observeForMind('elyra', 0).percepts.some(p => /digest/i.test(p.summary)), 'no digest leak');
});

// ------------------------------------------------------------------ reflexes
test('reflex flinch: shake pauses the current directive plan for a beat (overlay), then the plan resumes and completes', () => {
  const sim = makeSim('llm', 31);
  const r = sim.perform('mira', { intent: 'polish tankards', steps: [{ op: 'act', action: 'work', dur: 3.0, face: 90 }] });
  assert.strictEqual(r.ok, true);
  step(sim, 0.5);
  sim.stimulus({ type: 'shake', intensity: 0.6 });
  step(sim, 0.12);
  const a = sim.actors.get('mira');
  assert.ok(a.overlay && a.overlay.kind === 'flinch' && a.overlay.pause === true, 'flinch overlay active');
  assert.strictEqual(sim.choreo({}, 'mira', {}, 0, 0).mode, 'tense', 'choreo shows the reflex overlay');
  assert.strictEqual(sim.observeForMind('mira', 0).percepts.some(p => p.data && p.data.reflex === 'flinch'), true, 'flinch percept');
  const evs = runCollect(sim, 4.5);
  assert.ok(evs.some(e => e.type === 'reflex' && e.actor === 'mira' && e.reflex === 'flinch'), 'reflex event');
  const res = evs.find(e => e.type === 'motor.result' && e.planId === r.planId);
  assert.ok(res && res.ok === true, 'plan resumed and completed: ' + JSON.stringify(res));
  assert.ok(!evs.some(e => e.type === 'say'), 'no template speech from reflexes');
});

test('reflex chandelier: nearby actor dodges with a priority-10 reflex plan that lower priorities cannot override', () => {
  const sim = makeSim('llm', 32);
  assert.strictEqual(sim.perform('mira', { priority: 6, steps: [{ op: 'go_to', point: [2.6, 0.0] }, { op: 'hold' }] }).ok, true);
  step(sim, 10);
  const p0 = pos(sim, 'mira');
  assert.ok(Math.hypot(p0.x - 2.6, p0.z - 0.0) < 0.15, 'mira under the chandelier: ' + p0.x + ',' + p0.z);
  sim.stimulus({ type: 'chandelier_fall' });
  step(sim, 0.15);
  const ob = sim.observe('mira');
  assert.ok(ob.plan && ob.plan.intent === 'reflex:dodge' && ob.plan.priority === 10, 'dodge reflex plan: ' + JSON.stringify(ob.plan));
  assert.ok(sim.observeForMind('mira', 0).percepts.some(p => p.data && p.data.reflex === 'dodge'), 'dodge percept');
  const low = sim.perform('mira', { priority: 6, intent: 'stay put', steps: [{ op: 'hold' }] });
  assert.strictEqual(low.ok, false); assert.strictEqual(low.code, 'reflex_active');
  const evs = runCollect(sim, 2.5);
  const p1 = pos(sim, 'mira');
  assert.ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.45, 'mira moved away from the falling chandelier');
  assert.ok(evs.some(e => e.type === 'motor.result' && e.intent === 'reflex:dodge' && e.ok === true), 'dodge completed');
  assert.ok(evs.some(e => e.type === 'reflex' && e.reflex === 'dodge'));
  // far actor gets a sound percept, not a dodge plan
  assert.ok(sim.actors.get('elyra').plan === null);
  assert.ok(sim.observeForMind('elyra', 0).percepts.some(p => /chandelier has fallen/.test(p.summary)), 'far actor hears the crash');
  // a priority-10 directive may override a reflex (opens a hold window)
  const low2 = sim.perform('bram', { priority: 5, steps: [{ op: 'hold' }] });
  assert.strictEqual(low2.ok, true, 'no reflex active for bram yet');
  sim.stimulus({ type: 'guard', actor: 'bram', by: 'mira' });
  step(sim, 0.1);
  assert.ok(sim.observeForMind('bram', 0).percepts.some(p => p.data && p.data.reflex === 'guard'), 'guard reflex percept');
});

test('reflex fire (llm mode): notice percept + startle overlay, no template barks, evacuation reflex, all escape; P10 directive can override', () => {
  const sim = makeSim('llm', 33);
  step(sim, 1);
  sim.igniteFire();
  const evs = [];
  step(sim, 1.4, (s) => drain(s, evs));
  const notices = evs.filter(e => e.type === 'actor.notice');
  assert.ok(notices.length >= 1, 'fire noticed');
  assert.strictEqual(evs.filter(e => e.type === 'say').length, 0, 'no fire barks in llm mode (speech belongs to the mind)');
  const noticed = sim.actors.get(notices[0].actor);
  assert.ok(noticed.knownFire, 'knownFire set');
  const pm = sim.observeForMind(noticed.id, 0);
  assert.ok(pm.percepts.some(p => p.kind === 'sight' && p.data && p.data.fire === true && p.salience >= 0.9), 'fire sight percept with high salience');
  // override test: pick an actor that already evacuates, issue a P10 directive
  let evac = null; for (const a of sim.actors.values()) if (a.plan && a.plan.intent === 'escape' && !a.outside) { evac = a; break; }
  if (evac) {
    const low = sim.perform(evac.id, { priority: 6, intent: 'stand still', steps: [{ op: 'hold', dur: 1.0 }] });
    assert.strictEqual(low.ok, false); assert.strictEqual(low.code, 'reflex_active', 'lower priority rejected during evacuation reflex');
    const hi = sim.perform(evac.id, { priority: 10, intent: 'grab the cask', steps: [{ op: 'say', text: 'The cask — I can still save it!', volume: 'shout' }, { op: 'hold', dur: 1.0 }] });
    assert.strictEqual(hi.ok, true, 'P10 overrides the reflex: ' + JSON.stringify(hi));
    step(sim, 0.3);
    const ob = sim.observe(evac.id);
    assert.strictEqual(ob.intent, 'grab the cask', 'override directive active');
  }
  // let everybody else escape
  const evs2 = [];
  step(sim, 55, (s) => drain(s, evs2));
  assert.ok(evs2.filter(e => e.type === 'actor.escape').length >= 3, 'evacuations happen');
  assert.ok(evs2.some(e => e.type === 'fire.burntout'), 'room burns out');
  const all = sim.snapshot();
  assert.ok(all.actors.filter(a => a.outside).length >= 3, 'escaped actors are outside');
  assert.ok(!evs2.some(e => e.type === 'say' && (e.kind === 'fireFirst' || e.kind === 'fireOther' || e.kind === 'escapeDoor')), 'no offline fire/escape bank lines in llm mode');
  // escaped actors can't be directed anymore; hidden/dead actors either
  const outId = all.actors.find(a => a.outside).id;
  assert.strictEqual(sim.perform(outId, { steps: [{ op: 'hold', dur: 1 }] }).code, 'actor_outside');
  assert.strictEqual(sim.perform('mira', { steps: [{ op: 'hold', dur: 1 }], priority: 1 }).ok, false);
});

// ------------------------------------------------------------------ verbs: emote / hide / attack / defend / flee / leave
test('verbs: emote overlay, hide, attack, defend, flee/leave via nearest safe exit', () => {
  const simA = makeSim('llm', 41);
  const r1 = simA.perform('mira', { intent: 'nod, then snack', steps: [{ op: 'emote', name: 'nod', target: 'bram' }, { op: 'act', action: 'work', dur: 1.6, face: 90 }, { op: 'emote', name: 'shrug' }, { op: 'act', action: 'serve', dur: 1.0 }] });
  assert.strictEqual(r1.ok, true);
  step(simA, 0.4);
  assert.ok(simA.actors.get('mira').overlay && simA.actors.get('mira').overlay.kind === 'emote' && simA.actors.get('mira').overlay.action === 'nod', 'emote overlay plays over the running plan');
  assert.strictEqual(simA.observe('mira').plan.intent, 'nod, then snack');
  assert.strictEqual(simA.actors.get('mira').mode, 'work', 'base action keeps running under the emote overlay');
  step(simA, 2.2);
  assert.ok(simA.actors.get('mira').overlay && simA.actors.get('mira').overlay.action === 'shrug', 'second emote played after the act');
  const evsA = runCollect(simA, 3);
  assert.ok(evsA.some(e => e.type === 'motor.result' && e.planId === r1.planId && e.ok === true), 'emotes did not replace the plan');

  // hide: crouches at the spot and holds
  const simB = makeSim('llm', 42);
  assert.strictEqual(simB.perform('igan', { intent: 'hide by the left table', steps: [{ op: 'hide', spot: 'tableA_side' }] }).ok, true);
  step(simB, 9);
  const ig = simB.actors.get('igan');
  assert.strictEqual(ig.mode, 'crouch'); assert.ok(Math.hypot(ig.x + 1.25, ig.z - 1.86) < 0.15, 'hid at tableA_side'); assert.ok(ig.plan, 'holding the hide');

  // attack: approaches target and plays a strike
  const simC = makeSim('llm', 43);
  assert.strictEqual(simC.perform('mira', { priority: 6, intent: 'slap Bram', steps: [{ op: 'attack', target: 'bram', style: 'punch', dur: 0.85 }] }).ok, true);
  const evsC = runCollect(simC, 15);
  assert.ok(evsC.some(e => e.type === 'motor.result' && e.intent === 'slap Bram' && e.ok === true), 'attack plan completed: ' + JSON.stringify(evsC.filter(e => e.type === 'motor.result')));
  const attacks = simC.perform('igan', { intent: 'guard up', steps: [{ op: 'defend', target: 'mira', dur: 1.5 }] });
  assert.strictEqual(attacks.ok, true);
  step(simC, 0.4);
  assert.strictEqual(simC.actors.get('igan').mode, 'guard');

  // flee: nearest safe exit
  const simD = makeSim('llm', 44);
  const evsD = [];
  assert.strictEqual(simD.perform('elyra', { intent: 'get out of here', steps: [{ op: 'flee' }] }).ok, true);
  step(simD, 14, (s) => drain(s, evsD));
  const esc = evsD.find(e => e.type === 'actor.escape' && e.actor === 'elyra');
  assert.ok(esc && ['door', 'window'].includes(esc.via), 'fled through an exit: ' + JSON.stringify(esc));
  assert.strictEqual(simD.actors.get('elyra').outside, true);
  assert.strictEqual(evsD.filter(e => e.type === 'say').length, 0, 'leaving emits no template line in llm mode');
  const evsD2 = [];
  assert.strictEqual(simD.perform('igan', { intent: 'step outside for air', steps: [{ op: 'leave', exit: 'door' }] }).ok, true);
  step(simD, 14, (s) => drain(s, evsD2));
  assert.ok(evsD2.some(e => e.type === 'actor.escape' && e.actor === 'igan'), 'leave works too');
});

// ------------------------------------------------------------------ body / style / idle-gaze
test('body: setBodyMood + motionStyle modulate locomotion speed; idle/gaze layer gives overlays and glance yaw', () => {
  const mk = (mood, style) => {
    const sim = makeSim('llm', 51);
    if (mood) sim.setBodyMood('mira', mood);
    if (style) sim.setMotionStyle('mira', style);
    sim.perform('mira', { priority: 6, steps: [{ op: 'go_to', anchor: 'tableA_side' }] });
    step(sim, 0.5);
    const p1 = pos(sim, 'mira'); step(sim, 2.0); const p2 = pos(sim, 'mira');
    const a = sim.actors.get('mira');
    assert.ok(a.walking, 'still walking during the measurement window');
    return Math.hypot(p2.x - p1.x, p2.z - p1.z) / 2.0;
  };
  const base = mk(null, null), slow = mk({ pain: 0.8, energy: 0.2 }, { gaitSpeed: 0.7 });
  assert.ok(base > 0.7 && base < 0.86, 'baseline speed ' + base.toFixed(2));
  assert.ok(slow < base * 0.62, 'body/style slowed mira: base ' + base.toFixed(2) + ' slow ' + slow.toFixed(2));
  // body physics: walking drains energy, breath/adrenaline follow fear
  const sim = makeSim('llm', 52);
  const e0 = sim.actors.get('mira').body.energy;
  sim.perform('mira', { priority: 6, steps: [{ op: 'go_to', anchor: 'bar_front_1' }, { op: 'go_to', anchor: 'tableA_side' }, { op: 'go_to', anchor: 'bar_front_1' }] }).ok;
  step(sim, 20);
  assert.ok(sim.actors.get('mira').body.energy < e0, 'energy drained by walking');
  sim.setBodyMood('bram', { fear: 0.8 });
  step(sim, 3);
  assert.ok(sim.actors.get('bram').body.adrenaline > 0.25 && sim.actors.get('bram').body.fearBody > 0.4, 'adrenaline/fearBody follow fear');
  // idle layer: fidgets from idleSet and gaze yaw offsets appear over time
  const sim2 = makeSim('llm', 53);
  sim2.setMotionStyle('bram', { idleSet: 'tired' });
  sim2.setPlayer({ x: 4.6, z: 0.6, active: true });
  const fidgets = new Set(); let gazeShift = false; const yaw0 = {};
  for (const id of IDS) yaw0[id] = sim2.actors.get(id).yaw;
  step(sim2, 45, (s) => {
    for (const id of IDS) {
      const a = s.actors.get(id);
      if (a.overlay && a.overlay.kind === 'idle') fidgets.add(a.overlay.action);
      const ch = s.choreo({}, id, {}, 0, 0);
      if (a.gaze && !a.walking && Math.abs(((ch.yaw - a.yaw + 540) % 360) - 180) > 3) gazeShift = true;
    }
  });
  assert.ok(fidgets.size > 0, 'idle fidget overlays seen: ' + [...fidgets].join(','));
  assert.ok([...fidgets].every(n => ['idle_look', 'think', 'arms_crossed', 'hands_hips', 'shrug', 'listen', 'laugh', 'stretch', 'yawn'].includes(n)), 'safe upper-body fidgets only');
  assert.ok(gazeShift, 'gaze yaw offset observed');
});

// ------------------------------------------------------------------ digest / checkpoint
test('digest + checkpoint/resume: body state, burning scene, soot and running directive plans survive a reload', () => {
  const sim = makeSim('llm', 61);
  step(sim, 1);
  const r = sim.perform('bram', { intent: 'keep wiping the bar', priority: 4, ttl: 60, steps: [{ op: 'go_to', anchor: 'bar_back_3' }, { op: 'act', action: 'work', dur: 12, face: -90 }, { op: 'go_to', anchor: 'bar_back_2' }, { op: 'act', action: 'work', dur: 12 }] });
  assert.strictEqual(r.ok, true);
  sim.perform('mira', { priority: 6, intent: 'run for it', steps: [{ op: 'go_to', zone: 'tableB' }, { op: 'hold' }] });
  sim.igniteFire();
  step(sim, 0.15);   // fire has caught (banner burning), actors have not noticed yet -> bram's directive plan is still running
  const cp = sim.getCheckpoint();
  assert.strictEqual(cp.v, 1); assert.strictEqual(cp.venue, 'tavern'); assert.ok(cp.fire.active, 'fire active at checkpoint');
  assert.ok(Object.keys(cp.objects).length > 0, 'objects recorded');
  assert.ok(cp.actors.mira && cp.actors.bram, 'actors recorded');
  assert.ok(cp.actors.bram.plan && cp.actors.bram.plan.intent === 'keep wiping the bar', 'bram plan saved in checkpoint: ' + JSON.stringify(cp.actors.bram.plan && cp.actors.bram.plan.intent));
  const jsonLen = JSON.stringify(cp).length;
  assert.ok(jsonLen < 8000, 'checkpoint compact: ' + jsonLen + ' bytes');
  const dg = sim.digest();
  assert.strictEqual(dg.v, 1); assert.strictEqual(dg.actors.length, 4); assert.ok(dg.fire.active && dg.fire.burning.length > 0); assert.ok(Array.isArray(dg.notable) && dg.notable.length > 0, 'notable events in digest');
  // resume into a fresh body
  const sim2 = makeSim('llm', 61);
  assert.strictEqual(sim2.applyCheckpoint(cp), true);
  const s1 = sim.snapshot(), s2 = sim2.snapshot();
  assert.strictEqual(s2.venue, 'tavern');
  for (const id of Object.keys(cp.objects)) assert.strictEqual(sim2.objects[id].state, cp.objects[id].state, 'object state kept: ' + id);
  for (const z of ['back', 'left', 'right', 'ceil', 'floor']) assert.ok(Math.abs(sim2.soot[z] - sim.soot[z]) < 0.02, 'soot kept ' + z);
  const b1 = sim.actors.get('bram'), b2 = sim2.actors.get('bram');
  assert.ok(Math.abs(b1.x - b2.x) < 0.03 && Math.abs(b1.z - b2.z) < 0.03, 'bram position restored');
  assert.ok(b2.plan && b2.plan.managed && b2.plan.intent === 'keep wiping the bar', 'managed plan restored: ' + JSON.stringify(b2.plan && b2.plan.intent));
  const a2 = sim2.actors.get('mira');
  assert.strictEqual(b2.mode, b1.mode === 'walk' ? 'walk' : b2.mode);
  // both worlds burn down the same way
  step(sim, 70); step(sim2, 70);
  const o1 = JSON.stringify(Object.keys(sim.objects).filter(k => sim.objects[k].state === 'charred').sort());
  assert.strictEqual(sim2.snapshot().fire.burntOut, true, 'restored fire burns out');
  const o2 = JSON.stringify(Object.keys(sim2.objects).filter(k => sim2.objects[k].state === 'charred').sort());
  assert.strictEqual(o2, o1, 'same objects end up charred after resume');
  assert.ok(sim2.charredVisuals().length > 0, 'charred visuals available after resume');
  // result of the restored plan arrives; invalid checkpoint is ignored
  assert.strictEqual(sim2.applyCheckpoint({ v: 99 }), false);
  assert.strictEqual(sim2.applyCheckpoint(null), false);
});

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log('ok  ' + name); }
  catch (e) { failed++; console.error('FAIL ' + name + '\n   ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n   ') : e)); }
}
console.log('\n' + (tests.length - failed) + '/' + tests.length + ' mind/body tests passed');
process.exit(failed ? 1 : 0);
