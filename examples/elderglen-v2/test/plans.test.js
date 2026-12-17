'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const P = require('../engine/plans.js');
const R = require('../engine/rules.js');
const { buildRollPacket } = require('../engine/rng.js');
const { executeTool, executeDirectorTool } = require('../engine/commit.js');
const { runStartAgent } = require('../agents/start.js');
const { buildObservation, SYSTEM_CHARACTER, compactForHistory } = require('../agents/character.js');

function mk(cfg = {}) {
  return W.createSkeleton({ maxChars: 8, seed: 1234, persona: 'a detective', godEntity: 'Athena', difficulty: 'forgiving', ...cfg });
}
function packet(state, overrides = {}) {
  const p = buildRollPacket(state.meta.seed, Math.max(1, state.meta.turn), ['player', ...state.roster]);
  for (const [actorId, skills] of Object.entries(overrides)) for (const [sk, val] of Object.entries(skills)) if (p.actors[actorId]) p.actors[actorId][sk] = val;
  return p;
}
// Put an explicit, known 3-beat plan on a character so mechanics tests do not depend on the seeded pool variant.
function setPlan(ch, beats, title = 'Test storyline') {
  ch.plan = P.makePlan(title, beats);
  ch.plan.source = 'test';
  return ch.plan;
}

test('storyline pools: every character/archetype has 10 first × 10 second × 10 third beats (1000 combos); seeded pick is deterministic and valid', () => {
  const coreIds = ['bram', 'mira', 'lord_harmon', 'lady_harmon', 'elyra', 'igan'];
  const extraIds = ['guard_adder', 'guard_cobra', 'spy_red', 'spy_black', 'rebel_rogue', 'rebel_boss', 'hand_haystack', 'hand_foreman', 'local_heckler', 'local_comedian', 'spirit_influence', 'spirit_serpent'];
  const profileFallbacks = ['favor', 'woo', 'protect_tavern', 'investigate', 'vengeance', 'wealth', 'standing'];
  const keys = new Set();
  for (const id of [...coreIds, ...extraIds]) keys.add(P.resolvePoolKey(id, {}, 'standing'));
  for (const prof of profileFallbacks) keys.add(P.resolvePoolKey('generic_' + prof, {}, prof));
  assert.ok(keys.size >= 13, 'expected dedicated pools for core + archetypes + fallback');
  for (const key of keys) {
    const st = P.poolStats(key);
    assert.ok(st.first >= 10 && st.second >= 10 && st.third >= 10, key + ' needs 10/10/10, got ' + JSON.stringify(st));
    assert.ok(st.combinations >= 1000, key + ' has at least 1000 combinations');
  }
  // Every beat in every pool is structurally valid and references only real characters/offscreen cast/locations.
  const s = mk({ seed: 4321 });
  for (const [key, pool] of Object.entries(P.POOLS)) {
    for (const stage of ['first', 'second', 'third']) {
      for (const bt of pool[stage]) {
        assert.ok(bt.intent.length >= 6, key + ' intent');
        assert.ok(bt.advanceOn.length >= 1 && bt.advanceOn.every(t => P.PLAN_ACTION_SET.has(t)), key + ' advanceOn ' + bt.intent);
        assert.ok(bt.need >= 1 && bt.need <= 3, key + ' need');
        if (bt.target) assert.ok(bt.target === 'player' || P.isKnownCharacterId(s, bt.target), key + ' target ' + bt.target + ' in ' + bt.intent);
        if (bt.location) assert.ok(W.LOCATION_IDS.includes(bt.location), key + ' location ' + bt.location);
      }
    }
  }
  // Deterministic seeded combination per character; same seed = same plan, different seeds vary.
  const combos = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const a = P.pickPlanFor('igan', {}, 'woo', seed);
    const b = P.pickPlanFor('igan', {}, 'woo', seed);
    assert.deepEqual(a.variant, b.variant, 'same seed/id gives the same variant');
    assert.equal(a.beats.length, 3);
    assert.deepEqual(a.variants, { first: 10, second: 10, third: 10 });
    assert.ok(a.variant.first >= 0 && a.variant.first < 10 && a.variant.second >= 0 && a.variant.second < 10 && a.variant.third >= 0 && a.variant.third < 10);
    assert.equal(a.source, 'pool');
    combos.add([a.variant.first, a.variant.second, a.variant.third].join('-'));
  }
  assert.ok(combos.size > 10, 'seeds produce many distinct combinations: ' + combos.size);
  // Created worlds embed a pool plan for every on-screen character.
  for (const id of s.roster) {
    const c = s.characters[id];
    assert.equal(c.plan.source, 'pool');
    assert.equal(c.plan.beats.length, 3);
    assert.deepEqual(c.plan.variants, { first: 10, second: 10, third: 10 });
  }
  assert.equal(s.player.plan, undefined, 'plans belong to NPCs');
});

test('Start Agent can replace a deterministic plan via SET_NPC_PLAN; invalid plans are rejected; overrides are limited', async () => {
  const s = mk({ seed: 77 });
  const custom = {
    title: 'Win Mira by making her laugh',
    beats: [
      { intent: 'Tell Mira a story worth smiling at', advanceOn: ['say', 'help'], target: 'mira', need: 1 },
      { intent: 'Bring Mira a gift from the market', advanceOn: ['offer', 'help'], target: 'mira', need: 1 },
      { intent: 'Walk with Mira to the edge of the forest', advanceOn: ['move'], location: 'forest' }
    ]
  };
  const fake = { async call() { return { json: { commands: [
    { tool: 'SET_NPC_PLAN', args: { npc: 'igan', ...custom } },
    { tool: 'SET_NPC_PLAN', args: { npc: 'bram', title: 'Bad', beats: [{ intent: 'Only one beat here', advanceOn: ['say'] }] } },
    { tool: 'SET_NPC_PLAN', args: { npc: 'bram', title: 'Bad tag', beats: [{ intent: 'Do a dance for everyone', advanceOn: ['dance'] }, { intent: 'Second beat is fine', advanceOn: ['say'] }] } },
    { tool: 'SET_NPC_PLAN', args: { npc: 'nobody', title: 'X', beats: [{ intent: 'First beat', advanceOn: ['say'] }, { intent: 'Second beat', advanceOn: ['say'] }] } },
    { tool: 'SET_NPC_PLAN', args: { npc: 'mira', title: 'Weird target', beats: [{ intent: 'Talk to a ghost', advanceOn: ['say'], target: 'ghost' }, { intent: 'Second beat is fine', advanceOn: ['say'] }] } },
    // off-stage characters are valid targets
    { tool: 'SET_NPC_PLAN', args: { npc: 'rebel_rogue', title: 'n/a', beats: [{ intent: 'Report to the hidden Boss', advanceOn: ['report'], target: 'rebel_boss' }, { intent: 'Second beat', advanceOn: ['say'] }] } },
    // the Lord MAY be given a plan aimed at his wife — pools/LLM can interrogate the spouse (limit is per turn, tested separately)
    { tool: 'SET_NPC_PLAN', args: { npc: 'lord_harmon', title: 'Question my wife', beats: [{ intent: 'Interrogate my wife about who whispers', advanceOn: ['say', 'threaten'], target: 'lady_harmon' }, { intent: 'Second beat', advanceOn: ['search'] }] } }
  ] } }; } };
  const res = await runStartAgent({ state: s, client: fake });
  assert.ok(res.applied.includes('SET_NPC_PLAN'));
  const igan = s.characters.igan.plan;
  assert.equal(igan.source, 'llm');
  assert.equal(igan.title, 'Win Mira by making her laugh');
  assert.equal(igan.beats.length, 3);
  assert.deepEqual(igan.beats[0].advanceOn, ['say', 'help']);
  assert.equal(igan.beats[0].target, 'mira');
  assert.equal(igan.beats[2].location, 'forest');
  assert.equal(s.characters.lord_harmon.plan.source, 'llm', 'spouse target is allowed in a custom plan');
  assert.equal(s.characters.lord_harmon.plan.beats[0].target, 'lady_harmon');
  assert.ok(s.characters.bram.plan.title.length > 3, 'invalid plan kept the default');
  assert.equal(s.characters.bram.plan.source, 'pool');
  const reasons = res.rejected.map(r => r.reason || '').join(' | ');
  assert.match(reasons, /needs 2-4 beats/);
  assert.match(reasons, /valid advanceOn/);
  assert.match(reasons, /unknown npc/);
  assert.match(reasons, /unknown plan target/);

  // Off-stage extras are not on-screen characters, so a start plan cannot target them as the NPC (only as a plan target).
  assert.ok(res.rejected.some(r => r.tool === 'SET_NPC_PLAN' && /unknown npc/.test(r.reason || '')), 'rebel_rogue is off-stage, not an on-screen NPC');
  // override limit: 3 plans max per start (igan + lord_harmon used 2 slots)
  assert.equal(s.startMeta.planOverrides, 2);
  const fake2 = { async call() { return { json: { commands: ['bram', 'mira', 'elyra', 'igan'].map(npc => ({ tool: 'SET_NPC_PLAN', args: { npc, title: 'Custom ' + npc, beats: [{ intent: 'First custom beat', advanceOn: ['say'] }, { intent: 'Second custom beat', advanceOn: ['say'] }] } })) } }; } };
  const res2 = await runStartAgent({ state: s, client: fake2 });
  assert.equal(res2.applied.filter(t => t === 'SET_NPC_PLAN').length, 1, 'bram fills the last slot');
  assert.equal(res2.rejected.filter(r => /too many plan overrides/.test(r.reason || '')).length, 3);
  assert.equal(s.startMeta.planOverrides, 3);
});

test('storyline progress needs matching deeds, one beat per turn, and completion makes the character proud', () => {
  const s = mk({ seed: 456 });
  s.meta.turn = 1;
  s.visual.timeOfDay = 'morning';
  const igan = s.characters.igan, mira = s.characters.mira, bram = s.characters.bram;
  igan.location = 'tavern'; mira.location = 'tavern'; bram.location = 'tavern';
  setPlan(igan, [
    P.beat('Catch Mira at the Ram', ['seduce', 'help', 'offer'], { target: 'mira', reward: 14 }),
    P.beat('Win Bram over', ['help', 'offer', 'say'], { target: 'bram', reward: 14 }),
    P.beat('Ask Mira to leave with me', ['seduce', 'offer', 'help'], { target: 'mira', reward: 20 })
  ]);
  const rp = packet(s, { igan: { charm: 1 } });
  const ctx = () => ({ rollPacket: rp, used: {} });

  // b1: seduce Mira -> done, reward applied, private event, next beat waits a turn
  let r = executeTool(s, 'igan', 'SEDUCE', { target: 'mira' }, ctx());
  assert.equal(r.result.success, true);
  assert.equal(r.result.plan.beatDone, 'b1');
  assert.equal(igan.plan.beats[0].status, 'done');
  assert.equal(igan.plan.activeBeatId, 'b2');
  assert.equal(igan.plan.beats[1].availableTurn, 3, 'next beat rests for one full turn (turn 1 -> ready on turn 3)');
  assert.equal(igan.personalGoal.progress, 44);
  const beatEvent = s.eventLog.find(e => e.type === 'PLAN_BEAT' && e.actor === 'igan');
  assert.ok(beatEvent && beatEvent.visibility === 'private:igan');
  assert.equal(beatEvent.payload.next, 'Win Bram over');
  // same turn: helping Bram must NOT advance b2 yet
  r = executeTool(s, 'igan', 'HELP', { target: 'bram', action: 'sweep' }, ctx());
  assert.equal(r.result.plan, undefined, 'the next beat rests on the following turn too');

  s.meta.turn = 3;
  const rp2 = packet(s, { igan: { charm: 1 } });
  // b2 targets Bram: helping Mira must NOT advance it
  r = executeTool(s, 'igan', 'HELP', { target: 'mira', action: 'carry barrels' }, { rollPacket: rp2, used: {} });
  assert.equal(r.result.plan, undefined, 'wrong target does not advance the active beat');
  assert.equal(igan.plan.activeBeatId, 'b2');
  r = executeTool(s, 'igan', 'HELP', { target: 'bram', action: 'sweep the taproom' }, { rollPacket: rp2, used: {} });
  assert.equal(r.result.plan.beatDone, 'b2');
  assert.equal(igan.plan.activeBeatId, 'b3');
  assert.equal(igan.plan.beats[2].availableTurn, 5, 'another full turn of ordinary life before b3');

  s.meta.turn = 5;
  const rp3 = packet(s, { igan: { charm: 1 } });
  r = executeTool(s, 'igan', 'SEDUCE', { target: 'mira', approach: 'Come away with me.' }, { rollPacket: rp3, used: {} });
  assert.equal(r.result.success, true);
  assert.equal(r.result.plan.planComplete, true);
  assert.equal(igan.plan.completed, true);
  assert.equal(igan.plan.activeBeatId, null);
  assert.ok(s.eventLog.some(e => e.type === 'PLAN_COMPLETE' && e.actor === 'igan' && e.visibility === 'private:igan'));
  assert.equal(igan.personalGoal.progress, 100);
  assert.equal(igan.personalGoal.achieved, true);
  assert.equal(igan.proud, true);
  assert.ok(s.eventLog.some(e => e.type === 'GOAL_ACHIEVED' && e.actor === 'igan'));
});

test('LLM adapts the active beat with ADAPT_PLAN: new intent/target/deed, count restarts, invalid parts are sanitized', () => {
  const s = mk({ seed: 457 });
  s.meta.turn = 2;
  s.visual.timeOfDay = 'morning';
  const igan = s.characters.igan, bram = s.characters.bram, mira = s.characters.mira;
  igan.location = 'tavern'; bram.location = 'tavern'; mira.location = 'tavern';
  setPlan(igan, [
    P.beat('Catch Mira at the Ram', ['help', 'offer', 'seduce'], { target: 'mira' }),
    P.beat('Win Bram over', ['help', 'say'], { target: 'bram' }),
    P.beat('Ask Mira to leave with me', ['seduce', 'help'], { target: 'mira' })
  ]);
  const rp = packet(s, { igan: { charm: 1 } });

  let r = executeTool(s, 'igan', 'ADAPT_PLAN', { intent: 'Win Bram over before courting Mira', advanceOn: ['help', 'offer'], target: 'bram', reason: 'Mira listens to her father' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.adapted, true);
  const b1 = igan.plan.beats[0];
  assert.equal(b1.intent, 'Win Bram over before courting Mira');
  assert.deepEqual(b1.advanceOn, ['help', 'offer']);
  assert.equal(b1.target, 'bram');
  assert.equal(b1.count, 0);
  assert.equal(b1.adapted, true);
  assert.equal(b1.adaptReason, 'Mira listens to her father');
  assert.equal(b1.adaptedTurn, 2);
  assert.equal(igan.plan.adapted, true);
  assert.ok(s.eventLog.some(e => e.type === 'PLAN_ADAPTED' && e.actor === 'igan' && e.visibility === 'private:igan' && e.payload.target === 'bram'));

  // invalid advanceOn and unknown target are ignored (previous values kept), valid intent is applied
  r = executeTool(s, 'igan', 'ADAPT_PLAN', { intent: 'Try yet another way to reach Bram', advanceOn: ['dance', 'sing'], target: 'nobody' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, true);
  assert.deepEqual(b1.advanceOn, ['help', 'offer']);
  assert.equal(b1.target, 'bram');
  assert.equal(b1.intent, 'Try yet another way to reach Bram');
  // too-short intent is rejected by the kernel
  r = executeTool(s, 'igan', 'ADAPT_PLAN', { intent: 'x' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /real sentence/);
  // an action matching the OLD beat (seduce Mira) must not count now
  r = executeTool(s, 'igan', 'SEDUCE', { target: 'mira' }, { rollPacket: rp, used: {} });
  assert.equal(r.result.plan, undefined, 'old deed does not advance the adapted beat');
  // adapted beat can be acted on in the same turn (ADAPT_PLAN runs before actions)
  r = executeTool(s, 'igan', 'HELP', { target: 'bram', action: 'cover a debt' }, { rollPacket: rp, used: {} });
  assert.equal(r.result.plan.beatDone, 'b1');
  assert.equal(igan.plan.activeBeatId, 'b2');
});

test('off-stage targets are real: reports reach them, plans progress, and only a truly missing target blocks a beat', () => {
  const s = mk({ seed: 458 });
  s.meta.turn = 1;
  assert.ok(s.offscreen && Object.keys(s.offscreen).length >= 7, 'off-stage cast exists');
  assert.ok(s.offscreen.guard_cobra && s.offscreen.rebel_boss && s.offscreen.spy_black);
  assert.ok(!s.offscreen.guard_adder && !s.offscreen.spy_red, 'on-screen extras are not in the off-stage cast');
  assert.ok(s.offscreen.guard_cobra.offscreen === true);

  const lord = s.characters.lord_harmon;
  setPlan(lord, [
    P.beat('Send the captain after a suspect', ['report'], { target: 'guard_cobra', reward: 12 }),
    P.beat('Have the captain report back', ['report'], { target: 'guard_cobra', reward: 12 }),
    P.beat('Reward the captain', ['report'], { target: 'guard_cobra', reward: 16 })
  ]);
  const rp = packet(s, { lord_harmon: { observation: 1 } });
  let r = executeTool(s, 'lord_harmon', 'REPORT', { to: 'guard_cobra', subject: 'Find me a culprit', info: 'The stranger will do.' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.to, 'guard_cobra');
  assert.equal(r.result.plan.beatDone, 'b1');
  assert.ok(s.offscreen.guard_cobra.inbox.length === 1 && s.offscreen.guard_cobra.inbox[0].from === 'lord_harmon');
  assert.equal(lord.plan.activeBeatId, 'b2');

  // the off-stage Boss can be reported to without being in the roster
  const s2 = mk({ seed: 459 });
  s2.meta.turn = 1;
  const mirror = { characters: { rebel_rogue: s2.offscreen.rebel_rogue } };
  assert.ok(P.isKnownCharacterId(s2, 'rebel_boss'));
  const testCh = { id: 'rebel_rogue', name: 'Rebel Scout', location: 'forest', socialAvoid: [], plan: null, status: 'alive', hp: 100, mode: 'calm', strikes: 0, hidden: false, inventory: [], affect: { trust: 0, suspicion: 0, anger: 0, fear: 0, desire: 0 }, beliefs: {}, searchState: {}, orders: { duty: 'none' } };
  testCh.plan = P.makePlan('Test', [P.beat("Report to the Boss", ['report'], { target: 'rebel_boss' }), P.beat('Report again to the Boss', ['report'], { target: 'rebel_boss' })]);
  s2.characters.rebel_rogue = testCh; s2.roster.push('rebel_rogue');
  r = executeTool(s2, 'rebel_rogue', 'REPORT', { to: 'rebel_boss', subject: 'Roads watched', info: 'Guards change at dusk.' }, { rollPacket: packet(s2, {}), used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.plan.beatDone, 'b1', 'reporting to the off-stage Boss is a real action');
  assert.ok(s2.offscreen.rebel_boss.inbox.length === 1);

  // only if the Boss is really gone does the next beat get blocked and need ADAPT_PLAN
  testCh.plan.activeBeatId = 'b2';
  delete s2.offscreen.rebel_boss;
  P.refreshPlanForTurn(s2, testCh);
  assert.equal(testCh.plan.beats[1].blockedReason, 'target is gone');
  r = executeTool(s2, 'rebel_rogue', 'ADAPT_PLAN', { intent: 'Find a new ally among the villagers instead', advanceOn: ['say', 'help'], target: 'player', reason: 'The Boss has vanished' }, { rollPacket: packet(s2, { rebel_rogue: { charm: 50 } }), used: {} });
  assert.equal(r.ok, true);
  assert.equal(testCh.plan.beats[1].target, 'player');
  assert.equal(testCh.plan.beats[1].blockedReason, null);
  assert.equal(mirror.characters.rebel_rogue.id, 'rebel_rogue');
});

test('blocked beats are surfaced to the LLM; completed plans cannot be adapted; observation exposes story state', () => {
  const s = mk({ seed: 460 });
  s.meta.turn = 3;
  s.visual.timeOfDay = 'morning';
  const igan = s.characters.igan, bram = s.characters.bram, mira = s.characters.mira;
  igan.location = 'tavern'; bram.location = 'tavern'; mira.location = 'tavern';
  setPlan(igan, [
    P.beat('Catch Mira', ['help'], { target: 'mira' }),
    P.beat('Win Bram over', ['help'], { target: 'bram' }),
    P.beat('Ask Mira to leave', ['help'], { target: 'mira' })
  ]);
  executeTool(s, 'igan', 'HELP', { target: 'mira', action: 'serve breakfast' }, { rollPacket: packet(s, {}), used: {} });
  assert.equal(igan.plan.activeBeatId, 'b2');
  bram.status = 'dead'; bram.mode = 'dead';
  P.refreshPlanForTurn(s, igan);
  assert.match(igan.plan.beats[1].blockedReason, /Bram is dead/);
  const rollPacket = buildRollPacket(s.meta.seed, 3, ['player', ...s.roster]);
  const obs = buildObservation(s, igan, rollPacket, 3, {});
  assert.equal(obs.plan.active.id, 'b2');
  assert.equal(obs.plan.active.blocked, true);
  assert.match(obs.plan.active.blockedReason, /dead/);
  assert.ok(obs.plan.upcoming.length >= 1);
  const system = SYSTEM_CHARACTER(s, igan);
  assert.match(system, /ADAPT_PLAN/);
  assert.match(system, /personal storyline/i);
  assert.match(system, /NOT a script and NOT an obsession/i, 'agents are told not to obsess over their plan');
  assert.ok(system.includes('seduce'), 'advanceOn vocabulary is shown to the agent');
  const compact = compactForHistory(obs);
  assert.equal(compact.plan.active.id, 'b2');

  let r = executeTool(s, 'igan', 'ADAPT_PLAN', { intent: 'Win Mira while she mourns her father', advanceOn: ['help', 'seduce'], target: 'mira', reason: 'Bram is dead; she needs someone' }, { rollPacket, used: {} });
  assert.equal(r.ok, true);
  assert.equal(igan.plan.beats[1].blockedReason, null);
  assert.equal(igan.plan.beats[1].target, 'mira');
  assert.deepEqual(igan.plan.beats[1].advanceOn, ['help', 'seduce']);
  executeTool(s, 'igan', 'HELP', { target: 'mira', action: 'hold her hand' }, { rollPacket, used: {} });
  assert.equal(igan.plan.activeBeatId, 'b3');
  assert.equal(igan.plan.beats[2].availableTurn, 5, 'b3 rests for a full turn after b2');
  s.meta.turn = 5;
  executeTool(s, 'igan', 'HELP', { target: 'mira', action: 'ask her to leave Elderglen' }, { rollPacket, used: {} });
  assert.equal(igan.plan.completed, true);
  r = executeTool(s, 'igan', 'ADAPT_PLAN', { intent: 'Find a new dream after Mira', advanceOn: ['say'] }, { rollPacket, used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /already complete/);
});

test('SAY advances a targeted beat only when that target shares the scene', () => {
  const s = mk({ seed: 571 });
  s.meta.turn = 1;
  const igan = s.characters.igan, mira = s.characters.mira;
  setPlan(igan, [P.beat("Catch Mira's eye", ['say', 'help'], { target: 'mira' }), P.beat('Win Bram', ['help'], { target: 'bram' }), P.beat('Ask Mira to leave', ['help'], { target: 'mira' })]);
  igan.location = 'stables'; mira.location = 'tavern';
  let r = executeTool(s, 'igan', 'SAY', { text: 'Мира — как утро над конюшней.' }, { rollPacket: packet(s, {}), used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.plan, undefined, 'no Mira in the stables -> the targeted beat is untouched');
  assert.equal(igan.plan.activeBeatId, 'b1');
  igan.location = 'tavern';
  r = executeTool(s, 'igan', 'SAY', { text: 'Мира — как утро над конюшней.' }, { rollPacket: packet(s, {}), used: {} });
  assert.equal(r.result.plan && r.result.plan.beatDone, 'b1', 'speaking to Mira at the Ram advances the beat');
  assert.equal(igan.plan.activeBeatId, 'b2');
});

test('Lord and Lady Harmon MAY interrogate each other via plans, but only one direction per turn', () => {
  // Pools include spouse-interrogation beats for both of them.
  const spouseTargets = (key, spouse) => ['first', 'second', 'third'].flatMap(st => P.POOLS[key][st]).filter(bt => bt.target === spouse);
  assert.ok(spouseTargets('lord_harmon', 'lady_harmon').length >= 1, 'Lord pool can question his wife');
  assert.ok(spouseTargets('lady_harmon', 'lord_harmon').length >= 1, 'Lady pool can probe her husband');
  const s = mk({ seed: 572 });
  s.meta.turn = 1;
  const L = s.characters.lord_harmon, Y = s.characters.lady_harmon;
  assert.deepEqual(L.socialAvoid, []);
  assert.deepEqual(Y.socialAvoid, []);
  L.location = 'lord_castle'; Y.location = 'lord_castle'; s.player.location = 'tavern';
  setPlan(L, [
    P.beat('Question Lady Harmon about the whispers', ['say', 'interact', 'threaten'], { target: 'lady_harmon', reward: 12 }),
    P.beat('Press her again about the whispering', ['say', 'search'], { target: 'lady_harmon' }),
    P.beat('Third', ['work'])
  ]);
  setPlan(Y, [
    P.beat('Probe my husband about who is afraid', ['say', 'interact', 'offer'], { target: 'lord_harmon', reward: 12 }),
    P.beat('Second', ['search']),
    P.beat('Third', ['work'])
  ]);
  const rp = packet(s, {});
  // Turn 1: Lord interrogates his wife — allowed, and his beat advances.
  let r = executeTool(s, 'lord_harmon', 'SAY', { text: 'Wife, who whispers behind my back?' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.plan.beatDone, 'b1');
  assert.equal(s.meta.spouseQuarrelTurn, 1);
  assert.equal(s.meta.spouseQuarrelBy, 'lord_harmon');
  // Same turn: Lady tries to interrogate him back -> blocked (one direction per turn).
  r = executeTool(s, 'lady_harmon', 'SAY', { text: 'Husband, answer me first.' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /already had their quarrel this turn/);
  assert.equal(Y.plan.activeBeatId, 'b1', 'her beat did not advance');
  r = executeTool(s, 'lady_harmon', 'THREATEN', { target: 'lord_harmon', demand: 'Tell me who whispers' }, { rollPacket: packet(s, { lady_harmon: { charm: 1 } }), used: {} });
  assert.equal(r.ok, false, 'explicit threat at the spouse is also blocked in the same turn');
  // Non-interrogation actions are still allowed for her in the same turn.
  r = executeTool(s, 'lady_harmon', 'WORK', {}, { rollPacket: packet(s, {}), used: {} });
  assert.equal(r.ok, true);
  // Turn 2: now she may interrogate him; he cannot answer with another interrogation in the same turn.
  s.meta.turn = 2;
  r = executeTool(s, 'lady_harmon', 'SAY', { text: 'Husband, who in this castle is afraid?' }, { rollPacket: packet(s, {}), used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.plan.beatDone, 'b1', 'Lady beat advances now');
  assert.equal(s.meta.spouseQuarrelBy, 'lady_harmon');
  r = executeTool(s, 'lord_harmon', 'SAY', { text: 'Do not question me, wife.' }, { rollPacket: packet(s, {}), used: {} });
  assert.equal(r.ok, false, 'Lord cannot interrogate her again in the same turn');
  r = executeTool(s, 'lord_harmon', 'THREATEN', { target: 'lady_harmon', demand: 'Answer me' }, { rollPacket: packet(s, { lord_harmon: { charm: 1 } }), used: {} });
  assert.equal(r.ok, false);
  // Turn 3: the Lord may interrogate again; also ADAPT_PLAN can set the spouse as target.
  s.meta.turn = 3;
  r = executeTool(s, 'lord_harmon', 'ADAPT_PLAN', { intent: 'Press my wife again about the whispering', advanceOn: ['say', 'threaten'], target: 'lady_harmon' }, { rollPacket: packet(s, {}), used: {} });
  assert.equal(r.ok, true);
  assert.equal(L.plan.beats.find(b => b.id === L.plan.activeBeatId).target, 'lady_harmon');
  const system = SYSTEM_CHARACTER(s, L);
  assert.match(system, /one interrogation of the spouse per turn/);
  assert.ok(!/Never interrogate/.test(system), 'old blanket taboo is gone');
});

test('an LLM-chosen position persists while the active beat can be pursued there; otherwise routine resumes', () => {
  const { processTurnStart } = require('../engine/turn.js');
  // Igan's active beat needs Mira: if he went to the Ram where she is, noon routine must not drag him back to the stables.
  const a = mk({ seed: 573 });
  a.meta.turn = 5; a.clocks.dawn.value = 2; // next slot = noon
  setPlan(a.characters.igan, [P.beat("Catch Mira's eye", ['help'], { target: 'mira' }), P.beat('b2', ['help']), P.beat('b3', ['help'])]);
  a.characters.igan.location = 'tavern'; a.characters.mira.location = 'tavern';
  processTurnStart(a, 5);
  assert.equal(a.visual.timeOfDay, 'noon');
  assert.equal(a.characters.igan.location, 'tavern', 'stays where Mira is while pursuing the beat');
  // Mira is not there: routine pulls him back to the stables.
  const c = mk({ seed: 574 });
  c.meta.turn = 5; c.clocks.dawn.value = 2;
  setPlan(c.characters.igan, [P.beat("Catch Mira's eye", ['help'], { target: 'mira' }), P.beat('b2', ['help']), P.beat('b3', ['help'])]);
  c.characters.igan.location = 'tavern'; c.characters.mira.location = 'lord_castle';
  processTurnStart(c, 5);
  assert.equal(c.characters.igan.location, 'stables', 'routine resumes when the beat cannot be pursued from there');
  // A beat without a target/location does not pin a character anywhere.
  const d = mk({ seed: 575 });
  d.meta.turn = 5; d.clocks.dawn.value = 2;
  setPlan(d.characters.elyra, [P.beat('b1', ['search']), P.beat('Brew something', ['work']), P.beat('b3', ['work'])]);
  d.characters.elyra.plan.activeBeatId = 'b2';
  d.characters.elyra.location = 'tavern';
  processTurnStart(d, 5);
  assert.equal(d.characters.elyra.location, 'herbalist_shack');
  // While the active beat is resting (availableTurn in the future), routine is not pinned.
  const e = mk({ seed: 576 });
  e.meta.turn = 2; e.clocks.dawn.value = 2;
  setPlan(e.characters.igan, [P.beat('b1', ['search']), P.beat('b2', ['help'], { target: 'mira' }), P.beat('b3', ['help'])]);
  e.characters.igan.plan.beats[0].status = 'done'; e.characters.igan.plan.activeBeatId = 'b2'; e.characters.igan.plan.beats[1].status = 'active'; e.characters.igan.plan.beats[1].availableTurn = 3;
  e.characters.igan.location = 'tavern'; e.characters.mira.location = 'tavern';
  processTurnStart(e, 2);
  assert.equal(e.characters.igan.location, 'stables', 'a resting beat does not override the routine');
});

test('plans never advance from Director or player actions, only from the NPC own executed tools; legacy saves get pool plans', () => {
  const s = mk({ seed: 577 });
  s.meta.turn = 1;
  const igan = s.characters.igan, mira = s.characters.mira;
  igan.location = 'tavern'; mira.location = 'tavern';
  setPlan(igan, [P.beat("Catch Mira's eye", ['help'], { target: 'mira' }), P.beat('b2', ['help']), P.beat('b3', ['help'])]);
  const rp = packet(s, { player: { charm: 1 }, igan: { charm: 1 } });
  executeDirectorTool(s, 'SET_ORDER', { npc: 'igan', order: 'report', target: 'player', reason: 'test' });
  assert.equal(igan.plan.beats[0].count, 0);
  executeTool(s, 'player', 'SEDUCE', { target: 'mira' }, { rollPacket: rp, used: {} });
  assert.equal(igan.plan.beats[0].status, 'active');
  executeTool(s, 'igan', 'HELP', { target: 'mira', action: 'wipe a table' }, { rollPacket: rp, used: {} });
  assert.equal(igan.plan.beats[0].status, 'done');

  // legacy migration: plans restored for all characters from their pool with the seed
  const legacy = mk({ seed: 578 });
  for (const id of legacy.roster) delete legacy.characters[id].plan;
  W.migrateState(legacy);
  for (const id of legacy.roster) {
    const plan = legacy.characters[id].plan;
    assert.ok(plan && plan.beats.length === 3, id + ' plan restored');
    assert.equal(plan.source, 'migrated');
    assert.deepEqual(plan.variants, { first: 10, second: 10, third: 10 });
  }
  const view = W.publicView(legacy);
  assert.ok(view.characters.every(c => c.plan && c.plan.total === 3 && c.plan.active));
  assert.ok(view.offscreenCast.length >= 7, 'off-stage cast is exposed for debugging');
});
