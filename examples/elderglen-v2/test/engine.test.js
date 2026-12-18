'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const { buildRollPacket, resolveCheck, chanceFor, visualMods, rngFor, SKILLS } = require('../engine/rng.js');
const { TOOLS, validateToolCall, catalogFor } = require('../engine/registry.js');
const { executeTool, executeDirectorTool } = require('../engine/commit.js');
const R = require('../engine/rules.js');
const { runStartAgent } = require('../agents/start.js');

function mk(cfg = {}) {
  return W.createSkeleton({ maxChars: 10, seed: 555, persona: 'a silver-tongued courtier', godEntity: 'Aphrodite', difficulty: 'forgiving', ...cfg });
}
function packet(state, overrides = {}) {
  const p = buildRollPacket(state.meta.seed, Math.max(1, state.meta.turn), ['player', ...state.roster]);
  for (const [actorId, skills] of Object.entries(overrides)) for (const [sk, val] of Object.entries(skills)) if (p.actors[actorId]) p.actors[actorId][sk] = val;
  return p;
}
const findAt = (state, loc) => state.clues.find(c => c.location === loc && !c.found);

test('deterministic skeleton + clue layout: max 2 per location, all 6 locations, replayable seed', () => {
  const a = mk({ seed: 991 }), b = mk({ seed: 991 });
  assert.equal(a.truth.killer_id, b.truth.killer_id);
  assert.equal(a.truth.mask.alias, b.truth.mask.alias);
  assert.deepEqual(a.clues.map(c => c.location), b.clues.map(c => c.location));
  assert.deepEqual(a.roster, b.roster);
  const counts = {};
  for (const c of a.clues) counts[c.location] = (counts[c.location] || 0) + 1;
  assert.equal(a.clues.length, 9);
  assert.equal(Object.keys(counts).length, 6);
  assert.ok(Object.values(counts).every(n => n <= 2), 'never more than 2 clues per location');
  assert.deepEqual(a.clues.map(c => c.category), ['suspect', 'weapon', 'location', 'false', 'false', 'false', 'side', 'side', 'side']);
  assert.equal(a.roster.length, 8, 'v2 cast is capped at 8 (6 core + 2 extras)');
  assert.ok(a.characters[a.truth.killer_id].identityDoc.secret.length > 10);
});

test('pre-rolled dice: all actors x all skills generated before any LLM call; checks are deterministic', () => {
  const s = mk({ seed: 4242 });
  const p1 = buildRollPacket(s.meta.seed, 3, ['player', ...s.roster]);
  const p2 = buildRollPacket(s.meta.seed, 3, ['player', ...s.roster]);
  assert.deepEqual(p1, p2);
  for (const id of ['player', ...s.roster]) for (const sk of SKILLS) assert.ok(p1.actors[id][sk] >= 1 && p1.actors[id][sk] <= 100);
  assert.ok(p1.global && p1.global.chaos >= 1 && p1.global.chaos <= 100);
  p1.actors.player.observation = 1;
  const chk = resolveCheck(s, p1, 'player', 'observation', 'standard');
  assert.equal(chk.roll, 1);
  assert.equal(chk.success, true);
  p1.actors.player.observation = 100;
  assert.equal(resolveCheck(s, p1, 'player', 'observation', 'standard').success, false);
});

test('tool registry: every tool is typed and has both logical and visual description; role permissions enforced', () => {
  const names = Object.keys(TOOLS);
  assert.ok(names.length >= 55);
  for (const n of names) {
    const t = TOOLS[n];
    assert.ok(t.logical && t.logical.length > 3, n + ' logical');
    assert.ok(t.visual && t.visual.length > 3, n + ' visual');
    assert.ok(Array.isArray(t.who) && t.who.length, n + ' who');
    assert.ok(Array.isArray(t.required), n + ' required');
  }
  assert.ok(catalogFor('character').length >= 20);
  assert.ok(catalogFor('director').length >= 15);
  assert.ok(catalogFor('start').length >= 8);
  assert.ok(catalogFor('chapter').length >= 3);
  assert.ok(catalogFor('ending').length >= 4);
  assert.equal(validateToolCall({ tool: 'SET_WEATHER', args: { type: 'storm' } }, 'director').ok, true);
  assert.equal(validateToolCall({ tool: 'SET_WEATHER', args: { type: 'storm' } }, 'character').ok, false);
  assert.equal(validateToolCall({ tool: 'SAY', args: {} }, 'character').ok, false);
  assert.equal(validateToolCall({ tool: 'NOPE', args: {} }, 'character').ok, false);
});

test('start creation tools validate constraints and keep deterministic clue locations/killer', async () => {
  const s = mk({ seed: 77 });
  const killer = s.truth.killer_id;
  const beforeLoc = s.clues.map(c => c.location);
  const fake = { async call() { return { json: { commands: [
    { tool: 'SET_PLAYER_SKILLS', args: { observation: 1, charm: 3, stealth: 1, combat: 0 } },
    { tool: 'SET_PLAYER_SKILLS', args: { observation: 1, charm: 1, stealth: 1, combat: 0 } },
    { tool: 'SET_OPENING', args: { text: 'Rain drums on the roof of the Gilded Ram.' } },
    { tool: 'SET_START_ATMOSPHERE', args: { weather: { type: 'rain', intensity: 0.7 }, timeOfDay: 'dusk' } },
    { tool: 'SET_CAST_MASK', args: { npc: killer, secret: 'He likes ale.' } },
    { tool: 'SELECT_EXTRAS', args: { extras: [{ id: 'guard_cobra', location: 'village_square', disposition: 'hostile', agenda: 'Find a culprit fast', secret: 'Owes a gambling debt' }] } },
    { tool: 'SET_RELATION_MODIFIER', args: { from: 'guard_cobra', to: 'player', tags: ['rival'] } },
    { tool: 'SET_MYSTERY', args: { motive: 'The dead knew too much.', method: 'A blade in the dark.' } },
    { tool: 'NOT_ALLOWED', args: {} }
  ] } }; } };
  const res = await runStartAgent({ state: s, client: fake });
  assert.deepEqual(s.player.skills, { observation: 1, charm: 3, stealth: 1, combat: 0 });
  assert.equal(s.opening, 'Rain drums on the roof of the Gilded Ram.');
  assert.equal(s.visual.weather.type, 'rain');
  assert.equal(s.truth.killer_id, killer, 'killer is fixed by the deterministic skeleton');
  assert.deepEqual(s.clues.map(c => c.location), beforeLoc, 'clue locations are engine-fixed');
  assert.match(s.characters[killer].identityDoc.secret, /killed|murder|blade|poison|stab|уби/i);
  assert.ok(s.roster.includes('guard_cobra'));
  assert.ok(res.rejected.some(r => /skills must total|NOT_ALLOWED|unknown tool/i.test(r.reason || '')));
  assert.equal(s.relations['guard_cobra>player'].tags.includes('rival'), true);
});

test('search is deterministic via pre-rolled observation; location gates clues; one clue is never found in the wrong place', () => {
  const s = mk({ seed: 202 });
  const loc = s.clues[0].location;
  s.player.location = loc;
  const here = s.clues.filter(c => c.location === loc && !c.found);
  assert.ok(here.length >= 1 && here.length <= 2);
  const rp = packet(s, { player: { observation: 100 } });
  const fail = executeTool(s, 'player', 'SEARCH', { target: 'the area' }, { rollPacket: rp, used: {} });
  assert.equal(fail.result.success, false);
  assert.deepEqual(fail.result.found, []);
  // cat-and-mouse: a blind search is noisy and yields at most one clue; a lead makes it focused (up to two)
  assert.equal(fail.result.blind, true);
  const rp2 = packet(s, { player: { observation: 1 } });
  require('../engine/deduction.js').addNote(s, 'You heard about the area and its clues.', { keywords: ['area', 'clues'] });
  const ok = executeTool(s, 'player', 'SEARCH', { target: 'the area' }, { rollPacket: rp2, used: {} });
  assert.equal(ok.result.success, true);
  assert.equal(ok.result.lead, true);
  assert.deepEqual(ok.result.found, here.map(c => c.id).slice(0, 2));
  assert.equal(s.clues.filter(c => c.found).length, here.length);
  assert.ok(s.clues.filter(c => c.found).every(c => c.raw === true && !c.verified), 'fresh clues are raw until verified');
  assert.equal(R.updateProgress(s), undefined);
});

test('tavern progress is deterministic through social/business OFFER checks; village unlock requires solved murder + owned tavern', () => {
  const s = mk({ seed: 303 });
  const rp = packet(s, { player: { charm: 1 } });
  // v4: offers are social-casino gambles; a tailored offer succeeds within a few attempts on a fixed seed
  const offerOk = (target, terms) => { let last = null; for (let t = 1; t <= 8; t++) { s.meta.turn = t; last = executeTool(s, 'player', 'OFFER', { target, terms }, { rollPacket: rp, used: {} }); if (last.ok && last.result && last.result.success) return last; } return last; };
  let r = offerOk('bram', 'Give me a stake in the tavern and I will clear its debt.');
  assert.equal(r.ok, true); assert.equal(r.result.success, true);
  assert.equal(s.progress.tavernStep, 1);
  r = offerOk('mira', 'Sign the deed over and I will clear the Ram debt, run the feast, and see you a new start away from here.');
  assert.equal(r.result.success, true);
  assert.equal(s.progress.tavernStep, 2);
  assert.equal(s.progress.villageUnlocked, false, 'murder still unsolved');
  const killer = stateKiller(s);
  // murder requires both 4+ clues AND killer punished
  const four = s.clues.slice(0, 4);
  const ev = s.clues.find(c => c.id === four[3].id);
  s.clues.slice(0, 4).forEach(c => { c.found = true; });
  // cat-and-mouse trial chain: three verified definitive clues + a standing witness
  s.clues.filter(c => ['c1', 'c2', 'c3'].includes(c.id)).forEach(c => { c.found = true; c.verified = true; c.raw = false; });
  for (const id of [s.case.witness && s.case.witness.who, s.case.witness2 && s.case.witness2.who]) if (id && s.characters[id]) s.story.witnessBroken[id] = true;
  const D2 = require('../engine/deduction.js');
  for (const slot of ['presence', 'method', 'motive']) { const dd = D2.deduce(s, { suspectId: killer, slot, claim: slot + ' claim' }); assert.equal(dd.success, true, slot + ': ' + JSON.stringify(dd)); }
  s.player.location = s.characters[killer].location;
  const accUse = executeTool(s, 'player', 'ACCUSE', { target: killer, evidence: four.map(c => c.id), reason: 'You killed them.' }, { rollPacket: rp, used: {} });
  assert.equal(accUse.ok, true);
  assert.equal(s.characters[killer].status, 'arrested');
  assert.equal(s.progress.murderSolved, true);
  assert.equal(s.progress.villageUnlocked, true);
  function stateKiller(st) { return st.truth.killer_id; }
});

test('strikes run to 10 (enraged at 5, lethal at 10); lethal strike sets pending ending', () => {
  const s = mk({ seed: 88 });
  const target = s.roster.find(id => stateAlive(s, id));
  function stateAlive(st, id) { return st.characters[id].status === 'alive'; }
  for (let i = 1; i <= 4; i++) { const r = R.addStrike(s, target, 1, 'test'); assert.equal(s.characters[target].strikes, i); assert.equal(s.pendingEnding, undefined); }
  R.addStrike(s, target, 1, 'test');
  assert.equal(s.characters[target].strikes, 5);
  assert.equal(s.characters[target].mode, 'enraged');
  for (let i = 6; i <= 9; i++) R.addStrike(s, target, 1, 'test');
  assert.equal(s.pendingEnding, undefined);
  R.addStrike(s, target, 1, 'test');
  assert.equal(s.characters[target].strikes, 10);
  assert.ok(s.pendingEnding && s.pendingEnding.reason === 'insta_kill');
});

test('duel: challenge starts deathmatch, pre-rolled rounds resolve deterministically, killing opponent fires progress', () => {
  const s = mk({ seed: 909 });
  const opp = 'bram';
  s.characters[opp].location = s.player.location;
  let rp = packet(s, { player: { combat: 1 }, [opp]: { combat: 100 } });
  const r = executeTool(s, 'player', 'CHALLENGE_DUEL', { target: opp, stakes: 'to the death' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, true);
  assert.equal(s.duel.active, true);
  for (let i = 0; i < 20 && s.duel.active; i++) {
    s.meta.turn++;
    rp = packet(s, { player: { combat: 1 }, [opp]: { combat: 100 } });
    executeTool(s, 'player', 'ATTACK', { target: opp }, { rollPacket: rp, used: {} });
  }
  assert.equal(s.duel.active, false);
  assert.equal(s.duel.result, 'won');
  assert.equal(s.characters[opp].status, 'dead');
});

test('cast is capped at 8; every character starts with a personal goal and deterministic daily routine; player has three goals', () => {
  const s = mk({ maxChars: 15, seed: 556 });
  assert.equal(s.config.maxChars, 8, 'requested 15 is clamped to 8');
  assert.equal(s.roster.length, 8);
  for (const id of s.roster) {
    const c = s.characters[id];
    assert.ok(c.personalGoal && c.personalGoal.text.length > 5, id + ' has a goal');
    assert.ok(W.GOAL_PROFILES.includes(c.personalGoal.profile.type), id + ' goal profile is one of the known kinds');
    assert.equal(c.personalGoal.progress, 0);
    assert.equal(c.personalGoal.achieved, false);
    for (const slot of W.TIME_SLOTS) {
      assert.ok(W.LOCATION_IDS.includes(c.routine[slot].location), id + ' ' + slot + ' routine location');
      assert.ok(c.routine[slot].activity.length > 2, id + ' ' + slot + ' routine activity');
    }
  }
  assert.deepEqual(s.player.goals.map(g => g.id), ['murder', 'tavern', 'village']);
  assert.ok(s.player.goals.every(g => g.done === false));
  assert.equal(s.characters.bram.routine.noon.location, 'tavern');
  assert.equal(s.characters.guard_adder.routine.noon.location, 'village_square');
  assert.equal(s.characters.spy_red.routine.night.location, 'lord_castle');
});

test('start agent can layer LLM-authored routines and goals over deterministic defaults', async () => {
  const s = mk({ seed: 78 });
  const bramMorningBefore = s.characters.bram.routine.morning.location;
  const fake = { async call() { return { json: { commands: [
    { tool: 'SET_ROUTINE', args: { npc: 'bram', routine: { noon: { location: 'village_square', activity: 'haggling for herbs at the market' }, night: 'tavern' } } },
    { tool: 'SET_CAST_MASK', args: { npc: 'mira', goal: 'Marry a rich merchant and leave Elderglen forever.', routine: { dusk: { location: 'lord_castle', activity: 'serving wine at the castle' } } } },
    { tool: 'SET_CAST_MASK', args: { npc: { id: 'elyra', name: 'Elyra' }, voice: 'soft, sharp, tired' } },
    { tool: 'SET_ROUTINE', args: { npc: 'nobody', routine: { noon: 'tavern' } } }
  ] } }; } };
  const res = await runStartAgent({ state: s, client: fake });
  assert.ok(res.applied.includes('SET_ROUTINE'));
  assert.ok(res.applied.includes('SET_CAST_MASK'));
  assert.equal(s.characters.elyra.identityDoc.voice, 'soft, sharp, tired', 'object-form npc arg resolved to its id');
  assert.equal(s.characters.bram.routine.noon.location, 'village_square');
  assert.equal(s.characters.bram.routine.noon.activity, 'haggling for herbs at the market');
  assert.equal(s.characters.bram.routine.morning.location, bramMorningBefore, 'unspecified phases keep deterministic defaults');
  assert.equal(s.characters.bram.routine.night.location, 'tavern', 'string shorthand keeps the previous activity');
  assert.equal(s.characters.mira.routine.dusk.location, 'lord_castle');
  assert.equal(s.characters.mira.personalGoal.text, 'Marry a rich merchant and leave Elderglen forever.');
  assert.equal(s.characters.mira.personalGoal.profile.type, 'wealth');
  assert.ok(res.rejected.some(r => r.tool === 'SET_ROUTINE' && /unknown npc/i.test(r.reason || '')));
  // a bare keyword passed as "goal" must not overwrite the default goal
  const elyraBefore = s.characters.elyra.personalGoal.text;
  const fake2 = { async call() { return { json: { commands: [{ tool: 'SET_CAST_MASK', args: { npc: 'elyra', goal: 'protect', voice: 'soft and sharp' } }] } }; } };
  const res2 = await runStartAgent({ state: s, client: fake2 });
  assert.equal(s.characters.elyra.personalGoal.text, elyraBefore, 'bare keyword goal rejected');
  assert.equal(s.characters.elyra.identityDoc.voice, 'soft and sharp', 'other mask fields still applied');
  assert.ok(res2.rejected.some(r => /goal must be a full sentence/.test(r.reason || '')));
});

test('routines move characters during the day; busy orders, duels and hiding override routine', () => {
  const s = mk({ seed: 559 });
  s.meta.turn = 1;
  s.clocks.dawn.value = 3; // +1 at turn start = 4 -> noon
  s.characters.guard_adder.location = 'tavern';
  s.characters.mira.location = 'village_square';
  s.characters.bram.location = 'forest';
  s.characters.elyra.location = 'forest';
  s.characters.elyra.orders = { duty: 'search', assignedBy: 'lord_harmon', target: 'player', reason: 'test', priority: 2 };
  s.characters.spy_red.location = 'tavern'; s.characters.spy_red.hidden = true;
  const { events, cues } = require('../engine/turn.js').processTurnStart(s, 1);
  assert.equal(s.visual.timeOfDay, 'noon');
  assert.equal(s.characters.guard_adder.location, 'village_square', 'guard goes on the noon patrol');
  assert.equal(s.characters.guard_adder.currentActivity, 'patrolling the square');
  assert.equal(s.characters.mira.location, 'tavern', 'Mira returns to the Ram at noon');
  assert.equal(s.characters.bram.location, 'tavern');
  assert.equal(s.characters.elyra.location, 'forest', 'busy search order beats routine');
  assert.equal(s.characters.spy_red.location, 'tavern', 'hidden character is not moved by routine');
  assert.ok(events.length >= 3);
  assert.ok(cues.some(c => c.type === 'NPC_ROUTINE' && c.actor === 'guard_adder'));
  assert.ok(s.eventLog.some(e => e.turn === 1 && e.type === 'ROUTINE' && e.actor === 'mira'));
});

test('personal goals advance deterministically and NPCs become proud once a goal is achieved', () => {
  const s = mk({ seed: 557 });
  const g = s.characters.guard_adder;
  let r = executeDirectorTool(s, 'SET_ORDER', { npc: 'guard_adder', order: 'search', targetLocation: 'village_square', reason: 'rumours' });
  assert.equal(r.ok, true);
  assert.equal(g.personalGoal.profile.type, 'favor');
  assert.equal(g.personalGoal.progress, 18, 'receiving an order is strong progress toward a guard goal');
  assert.equal(g.personalGoal.achieved, false);
  R.advanceGoal(s, 'guard_adder', 'kept the peace', 60);
  assert.equal(g.personalGoal.progress, 78);
  assert.equal(g.proud, false);
  const done = R.advanceGoal(s, 'guard_adder', 'caught the culprit', 50);
  assert.equal(done.progress, 100);
  assert.equal(done.achieved, true);
  assert.equal(done.achievedTurn, 0);
  assert.equal(g.proud, true, 'achieving a goal makes the character proud');
  assert.ok(s.eventLog.some(e => e.type === 'GOAL_ACHIEVED' && e.actor === 'guard_adder'));
  assert.ok(s.journal.some(j => /achieves a personal goal/.test(j)));
  const again = R.advanceGoal(s, 'guard_adder', 'more', 20);
  assert.equal(again.progress, 100, 'achieved goal does not overflow');
});

test('goal profiles differ: routine WORK advances a goal, courtship is strongest for the woo profile, off-target deeds barely count', () => {
  const s = mk({ seed: 558 });
  assert.equal(s.characters.igan.personalGoal.profile.type, 'woo');
  assert.equal(s.characters.igan.personalGoal.profile.target, 'mira');
  assert.equal(s.characters.bram.personalGoal.profile.type, 'protect_tavern');
  assert.equal(s.characters.elyra.personalGoal.profile.type, 'vengeance');
  assert.equal(s.characters.mira.personalGoal.profile.type, 'wealth');
  assert.equal(s.characters.lord_harmon.personalGoal.profile.type, 'standing');

  s.meta.turn = 1;
  s.clock = null; delete s.clock;
  s.visual.timeOfDay = 'morning';
  const igan = s.characters.igan;
  igan.location = 'stables'; // morning routine location for Igan
  const rp = packet(s, { igan: { observation: 50, charm: 1 } });
  const w = executeTool(s, 'igan', 'WORK', {}, { rollPacket: rp, used: {} });
  assert.equal(w.ok, true);
  assert.equal(w.result.onRoutine, true);
  assert.equal(w.result.activity, igan.routine.morning.activity);
  assert.equal(igan.personalGoal.progress, 6, 'routine WORK advances the woo goal a little');
  assert.ok(s.eventLog.some(e => e.type === 'WORK' && e.actor === 'igan'));

  // off-routine WORK advances less
  igan.location = 'forest';
  const w2 = executeTool(s, 'igan', 'WORK', { activity: 'daydreaming about Mira' }, { rollPacket: rp, used: {} });
  assert.equal(w2.result.onRoutine, false);
  assert.equal(igan.personalGoal.progress, 10, 'off-routine work gives 60% progress');

  // seducing Mira is the goal-aligned action; seducing someone else barely counts
  R.rewardGoal(s, 'igan', 'seduce', { target: 'mira' });
  assert.equal(igan.personalGoal.progress, 40);
  const before = igan.personalGoal.progress;
  R.rewardGoal(s, 'igan', 'seduce', { target: 'lady_harmon' });
  assert.ok(igan.personalGoal.progress - before <= 8, 'off-target seduction is heavily discounted');
  // routine work alone can never finish a goal: it stalls at 50 until real goal-aligned deeds happen
  for (let i = 0; i < 20; i++) R.rewardGoal(s, 'igan', 'work');
  assert.equal(igan.personalGoal.progress, 50, 'work alone stops at 50');
  assert.equal(igan.personalGoal.achieved, false);
  R.rewardGoal(s, 'igan', 'seduce', { target: 'mira' });
  assert.equal(igan.personalGoal.progress, 80, 'goal-aligned action breaks past the work cap');
  // Bram's protect_tavern goal advances strongly by helping neighbours, not by theft
  const bram = s.characters.bram;
  const b0 = bram.personalGoal.progress;
  R.rewardGoal(s, 'bram', 'help', { target: 'mira' });
  const b1 = bram.personalGoal.progress;
  assert.equal(b1 - b0, 18);
  R.rewardGoal(s, 'bram', 'steal', { target: 'mira' });
  assert.equal(bram.personalGoal.progress, b1, 'theft does not advance a protect-the-tavern goal');
});

test('legacy sessions are migrated: missing goals/routines/pending fields are filled without touching data', () => {
  const s = mk({ seed: 560 });
  delete s.player.goals; delete s.meta.pendingTurn; delete s.meta.lastTurnId; delete s.meta.lastTurnResponse;
  for (const id of s.roster) { delete s.characters[id].personalGoal; delete s.characters[id].routine; delete s.characters[id].proud; delete s.characters[id].currentActivity; if (s.characters[id].identityDoc) s.characters[id].identityDoc.goal = 'Advance my own standing in Elderglen.'; }
  W.migrateState(s);
  assert.equal(s.player.goals.length, 3);
  assert.equal(s.meta.pendingTurn, null);
  for (const id of s.roster) {
    const c = s.characters[id];
    assert.ok(c.personalGoal && c.personalGoal.text.length > 5, id + ' goal restored');
    assert.ok(!/Advance my own standing/i.test(c.personalGoal.text), id + ' generic legacy goal replaced by its real default');
    assert.ok(c.routine && W.LOCATION_IDS.includes(c.routine.noon.location), id + ' routine restored');
    assert.equal(c.proud, false);
    assert.ok(c.currentActivity.length > 2);
  }
  assert.equal(s.characters.bram.personalGoal.profile.type, 'protect_tavern');
  assert.equal(s.characters.guard_adder.personalGoal.profile.type, 'favor');
  const view = W.publicView(s);
  assert.equal(view.pending, null);
  assert.equal(view.playerGoals.length, 3);
  assert.ok(view.characters.every(c => c.personalGoal && c.personalGoal.text));
});

test('NPC clue search is rare: only fitting roles, hard check, one clue, long cooldown and global spacing', () => {
  const s = mk({ seed: 202 });
  s.meta.turn = 1;
  const loc = s.clues[0].location;
  const bram = s.characters.bram; bram.location = loc;
  let rp = packet(s, { bram: { observation: 1 } });
  let r = executeTool(s, 'bram', 'SEARCH', { target: 'the area' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, true);
  assert.deepEqual(r.result.found, [], 'non-investigative NPC does not collect clues');
  assert.equal(r.result.clueSearch, false);
  assert.ok(!(s.clues[0].knownBy || []).includes('bram'));
  assert.equal(R.canNpcFindClue(s, bram), false);

  const guard = s.characters.guard_adder;
  guard.location = loc;
  guard.orders = { duty: 'search', assignedBy: 'lord_harmon', target: 'player', reason: 'test', priority: 2 };
  rp = packet(s, { guard_adder: { observation: 1 } });
  r = executeTool(s, 'guard_adder', 'SEARCH', { target: 'the area' }, { rollPacket: rp, used: {} });
  assert.equal(r.result.found.length, 1, 'fit guard finds at most one clue');
  assert.equal(r.result.skill, 'observation');
  assert.ok(r.result.chance <= 45, 'NPC clue search is hard even with high observation: ' + r.result.chance);
  assert.equal(guard.searchCooldownUntil, 6);
  assert.equal(s.meta.lastNpcClueTurn, 1);

  s.meta.turn = 2;
  const otherLoc = s.clues.find(c => c.location !== loc && !(c.knownBy || []).includes('guard_adder')).location;
  guard.location = otherLoc;
  rp = packet(s, { guard_adder: { observation: 1 } });
  r = executeTool(s, 'guard_adder', 'SEARCH', { target: 'the area' }, { rollPacket: rp, used: {} });
  assert.deepEqual(r.result.found, [], 'cooldown blocks the next search');
  assert.equal(R.canNpcFindClue(s, guard), false);

  s.meta.turn = 5;
  assert.equal(R.canNpcFindClue(s, guard), false, 'still on cooldown / global spacing');
  s.meta.turn = 6;
  assert.equal(R.canNpcFindClue(s, guard), true, 'allowed again after 5 turns');
  s.meta.turn = 7;
  guard.searchCooldownUntil = 0;
  s.meta.lastNpcClueTurn = 6; // some other NPC found a clue at turn 6
  assert.equal(R.canNpcFindClue(s, guard), false, 'global spacing: no second NPC clue within 4 turns');
  s.meta.turn = 10;
  assert.equal(R.canNpcFindClue(s, guard), true);
});

test('director tools affect both logic/VisualState and validate permissions', () => {
  const s = mk({ seed: 111 });
  const baseStealth = visualMods(s, 'player').stealth;
  let r = executeDirectorTool(s, 'SET_WEATHER', { type: 'storm', intensity: 0.9, duration: 3 });
  assert.equal(r.ok, true); assert.equal(s.visual.weather.type, 'storm');
  r = executeDirectorTool(s, 'SPAWN_SMOKE', { density: 0.8, duration: 2 });
  assert.equal(r.ok, true); assert.equal(s.visual.atmosphere.smoke, 0.8);
  r = executeDirectorTool(s, 'SET_LIGHT', { level: 0.15 });
  assert.equal(r.ok, true); assert.ok(s.visual.lighting.ambient <= 0.2);
  r = executeDirectorTool(s, 'DROP_PROP', { prop: 'lamp', mode: 'break' });
  assert.equal(r.ok, true); assert.equal(s.visual.props.lamp, 'broken');
  assert.ok(visualMods(s, 'player').stealth > baseStealth, 'darkness/smoke/rain grant stealth bonus');
  r = executeDirectorTool(s, 'SET_ORDER', { npc: 'guard_adder', order: 'search', targetLocation: 'village_square', reason: 'rumors' });
  assert.equal(r.ok, true); assert.equal(s.characters.guard_adder.orders.duty, 'search'); assert.equal(s.characters.guard_adder.searchState.next, 'village_square');
  const bad = executeDirectorTool(s, 'SET_WEATHER', { type: 'lava' });
  // weather arg validation is in patch; type not in whitelist simply ignored? should not crash
  assert.ok(bad.ok !== undefined);
  assert.equal(validateToolCall({ tool: 'SET_WEATHER', args: { type: 'rain' } }, 'character').ok, false);
});
