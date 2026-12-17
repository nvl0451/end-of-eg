'use strict';
// M6 backlog + live<->turn mind coherence (no browser):
//  #23 gossip propagation from contradictory live speech, #24 trial mini-scene, #25 time-of-day mood curve,
//  #26 omen visual channel + journal line, #27 live verbs (liveActions) through /api/mind/think,
//  #28 budget guard, and the full live-mind <-> Turn-Mind loop over the real HTTP endpoints.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const E = require('../engine/epics.js');
const Gossip = require('../engine/gossip.js');
const { executeTool } = require('../engine/commit.js');
const { buildRollPacket } = require('../engine/rng.js');
const { sanitizeLiveActions, runMind } = require('../agents/mind.js');
const { createApp } = require('../server.js');
const D = require('../engine/deduction.js');

function mk(seed = 12345, cfg = {}) {
  const s = W.createSkeleton({ maxChars: 6, seed, persona: 'a detective', godEntity: 'Hermes', difficulty: 'standard', ...cfg });
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  s.meta.sessionId = 'coh-' + seed;
  return s;
}

test('#23 gossip: contradictory live speech seeds a shadow rumour and shifts listeners weighted by trust; ordinary speech does not', () => {
  const s = mk(55123);
  s.characters.bram.location = 'tavern'; s.characters.mira.location = 'tavern'; s.characters.igan.location = 'tavern'; s.characters.elyra.location = 'forest';
  const beforeBram = s.characters.bram.affect.suspicion;
  const res = Gossip.noteLiveSpeech(s, 'mira', [{ tool: 'SAY', args: { text: "I didn't go near the cellar that night, I swear." } }]);
  assert.ok(res.rumor && res.rumor.id, 'shadow rumor seeded');
  assert.ok(s.eventLog.some(e => e.type === 'RUMOR'));
  assert.ok(s.eventLog.some(e => e.type === 'SHADOW_RUMOR'));
  const listenerIds = res.listeners.map(l => l.id).sort();
  assert.deepEqual(listenerIds, ['bram', 'igan'], 'only listeners in the room heard it (not Elyra in the forest)');
  assert.ok(s.characters.bram.affect.suspicion > beforeBram, 'listener suspicion shifted');
  assert.ok(s.characters.bram.beliefs.shadowRumor && s.characters.bram.beliefs.shadowRumor.source === 'mira');
  assert.ok(!s.characters.elyra.beliefs.shadowRumor, 'absent NPC did not hear it');
  for (const l of res.listeners) { assert.ok(l.weight >= 0.15 && l.weight <= 1); assert.ok(l.suspicionDelta > 0); }
  // ordinary small talk does not count as a contradiction
  const s2 = mk(55123);
  const none = Gossip.noteLiveSpeech(s2, 'mira', [{ tool: 'SAY', args: { text: 'Lovely fog tonight. Mind the step.' } }]);
  assert.equal(none.rumor, null);
  // LIE always seeds one
  const lie = Gossip.noteLiveSpeech(s2, 'mira', [{ tool: 'LIE', args: { text: 'The stranger paid me to say nothing.' } }]);
  assert.ok(lie.rumor);
});

test('#24 trial mini-scene: a successful tavern accusation with 4+ participants opens a trial scene and kernel reactions', () => {
  const s = mk(55123);
  const killer = s.truth.killer_id;
  for (const c of Object.values(s.characters)) c.location = 'tavern';
  for (const id of ['c1', 'c2', 'c3', 'c7']) { const c = s.clues.find(x => x.id === id); c.found = true; c.raw = true; }
  for (const id of ['c1', 'c2', 'c3']) { const c = s.clues.find(x => x.id === id); c.verified = true; c.raw = false; }
  for (const w of [s.case.witness, s.case.witness2]) if (w && s.characters[w.who]) s.story.witnessBroken[w.who] = true;
  for (const slot of ['presence', 'method', 'motive']) { const dd = D.deduce(s, { suspectId: killer, slot, claim: slot + ' claim' }); assert.equal(dd.success, true, slot + ': ' + JSON.stringify(dd)); }
  const rp = buildRollPacket(s.meta.seed, 1, ['player', ...s.roster]);
  const r = executeTool(s, 'player', 'ACCUSE', { target: killer, evidence: ['c1', 'c2', 'c3', 'c7'], reason: 'the evidence is plain' }, { rollPacket: rp, used: {} });
  assert.equal(r.ok, true, 'accusation accepted: ' + JSON.stringify(r.rejected || r.result));
  assert.equal(r.result.arrested, true);
  assert.ok(r.result.trial, 'trial mini-scene attached to the accusation result');
  assert.ok(r.result.trial.participants.length >= 4);
  assert.equal(s.scene.activeScene.sceneId, 'trial');
  assert.equal(s.scene.activeScene.roles.player, 'accuser'); assert.equal(s.scene.activeScene.roles[killer], 'accused');
  assert.ok(s.eventLog.some(e => e.type === 'SCENE_OPEN' && e.payload && e.payload.sceneId === 'trial'));
  const says = s.eventLog.filter(e => e.turn === s.meta.turn && e.type === 'SAY' && e.location === 'tavern' && e.payload && /madness|evidence|answer|proof|listening|charge|watch|trial|not do this/i.test(e.payload.text || ''));
  assert.ok(says.length >= 3, 'accused + witnesses spoke kernel reaction lines: ' + says.length);
  assert.ok(s.journal.some(j => /trial opens/i.test(j)));
  // no trial without a crowd
  const s2 = mk(55123); const k2 = s2.truth.killer_id;
  for (const c of Object.values(s2.characters)) c.location = 'forest';
  s2.characters[k2].location = 'tavern';
  for (const id of ['c1', 'c2', 'c3', 'c7']) s2.clues.find(x => x.id === id).found = true;
  for (const id of ['c1', 'c2', 'c3']) { const c = s2.clues.find(x => x.id === id); c.verified = true; c.raw = false; }
  for (const w of [s2.case.witness, s2.case.witness2]) if (w && s2.characters[w.who]) s2.story.witnessBroken[w.who] = true;
  for (const slot of ['presence', 'method', 'motive']) { const dd = D.deduce(s2, { suspectId: k2, slot, claim: slot + ' claim' }); assert.equal(dd.success, true, slot + ': ' + JSON.stringify(dd)); }
  const r2 = executeTool(s2, 'player', 'ACCUSE', { target: k2, evidence: ['c1', 'c2', 'c3', 'c7'], reason: 'alone' }, { rollPacket: buildRollPacket(s2.meta.seed, 1, ['player', ...s2.roster]), used: {} });
  assert.equal(r2.ok, true); assert.equal(r2.result.trial, undefined, 'no trial scene with fewer than 4 participants');
  assert.equal(s2.scene.activeScene, null);
});

test('#26 omen: READ_OMEN writes a journal omen card line', () => {
  let s = null, omen = null;
  for (let seed = 1; seed < 400 && !s; seed++) {
    const cand = mk(seed);
    if (cand.case && cand.case.magic && cand.case.magic.active && cand.case.omenClue) { s = cand; omen = cand.case.omenClue; }
  }
  assert.ok(s && omen, 'found a magic case with an omen');
  s.player.location = omen.location; s.visual.timeOfDay = 'morning'; s.story.time = 'day';
  if (omen.space) s.story.gatesOpen[omen.space] = 'test';
  s.story.trust.elyra = 0.6;
  const r = executeTool(s, 'player', 'READ_OMEN', {}, { rollPacket: buildRollPacket(s.meta.seed, 1, ['player', ...s.roster]), used: {} });
  assert.equal(r.ok, true, 'omen read: ' + JSON.stringify(r.rejected || r.result));
  assert.ok(s.journal.some(j => /^Omen - /.test(j)), 'journal has omen card line');
  assert.ok(s.eventLog.some(e => e.type === 'OMEN_READ'));
});

test('#25/#26 body adapter: night+dark lowers energy and raises fear; OMEN_READ pulses stage FX and sends an omen percept', () => {
  delete require.cache[require.resolve('../public/scene/living-adapter.js')];
  delete globalThis.EGLivingAdapter;
  require('../public/scene/living-adapter.js');
  const A = globalThis.EGLivingAdapter;
  const moods = {}, stimuli = [], fx = [];
  const fakeSim = {
    actors: new Map([['mira', { id: 'mira', active: true, outside: false, dead: false }]]),
    setActorActive() { return true; }, stimulus(s) { stimuli.push(s); }, observeForMind() { return { availableActions: [], scene: { anchors: [] } }; }, perform() { return { ok: true }; }
  };
  globalThis.EGTavernStage = {
    debug: () => ({ game: { tavern: true }, fps: 60 }), sim: () => fakeSim,
    describeActions: () => [{ id: 'talk' }, { id: 'idle_look' }, { id: 'nod' }],
    simPlayOverlay: () => true, simSetBodyMood: (id, m) => { moods[id] = m; }, setFx: o => fx.push(o)
  };
  try {
    const base = { characters: [{ id: 'mira', status: 'alive', location: 'tavern', hp: 50, maxHp: 100, affect: { fear: 0.2 } }], player: { location: 'tavern' } };
    A.syncView(Object.assign({}, base, { visual: { timeOfDay: 'noon', lighting: { ambient: 1 } } }));
    const day = moods.mira;
    A.syncView(Object.assign({}, base, { visual: { timeOfDay: 'night', lighting: { ambient: 0.25 } } }));
    const night = moods.mira;
    assert.ok(night.energy < day.energy, 'night energy lower: ' + night.energy + ' < ' + day.energy);
    assert.ok(night.fear > day.fear, 'night+dark fear higher: ' + night.fear + ' > ' + day.fear);
    assert.equal(night.pain, day.pain, 'pain still from HP');
    stimuli.length = 0; fx.length = 0;
    A.reactEvent({ id: 'omen-ev-1', type: 'OMEN_READ', payload: { place: 'the village square', fragment: 'A cold spot lingers by the well.' } });
    assert.ok(stimuli.some(s => s.type === 'percept' && s.data && s.data.cue === 'omen' && /cold spot/i.test(s.text)), 'omen percept sent to the body');
    assert.ok(fx.some(f => f.moon >= 0.9 && f.grade === 'cold'), 'omen FX pulse (moon/cold grade)');
  } finally { delete globalThis.EGTavernStage; delete globalThis.EGLivingAdapter; }
});

test('#27 live verbs: sanitizeLiveActions filters unknown tools/targets; runMind returns them and forwards public knowledge', async () => {
  const obs = { self: { id: 'mira' }, scene: { visible: [{ id: 'player' }, { id: 'bram' }], anchors: ['bar_front_1'] }, availableActions: ['work'] };
  const clean = sanitizeLiveActions([
    { tool: 'WORK', args: {} },
    { tool: 'OFFER', args: { target: 'ghost', terms: 'nope' } },
    { tool: 'OFFER', args: { target: 'bram', terms: 'a quiet word' } },
    { tool: 'TAKE_ITEM', args: { itemId: '../../etc' } },
    { tool: 'HIDE', args: { spot: 'behind the bar' } }
  ], obs);
  assert.deepEqual(clean.map(c => c.tool), ['WORK', 'OFFER'], 'max 2 actions, ghost target and bad item id filtered');
  assert.equal(clean[1].args.target, 'bram');
  let seen = null;
  const client = { async call(req) { seen = req; return { json: { thought: 'Deny it quietly.', speech: 'I was here all night.', program: { intent: 'work the bar', priority: 3, ttl: 10, steps: [{ op: 'say', text: 'I was here all night.' }, { op: 'act', action: 'work', dur: 1.2 }] }, liveActions: [{ tool: 'WORK', args: {} }] } }; } };
  const out = await runMind({ actorId: 'mira', mode: 'llm', observation: Object.assign({}, obs, { knowledge: { publicJournal: ['Clue - A pressed night-leaf.'], recentNarration: 'The taproom hums.' } }), client });
  assert.equal(out.liveActions.length, 1); assert.equal(out.liveActions[0].tool, 'WORK');
  const user = JSON.parse(seen.user);
  assert.ok(user.knowledge && user.knowledge.recentNarration === 'The taproom hums.');
  assert.match(seen.system, /liveActions/);
});

test('live<->turn coherence over HTTP: mind think (knowledge + liveActions) -> live commit (gossip) -> turn sees LIVE events in observations/digest -> adapter feeds dialogue/live speech to body', async () => {
  let turnNo = 0; const captured = [];
  const client = {
    async call(req) {
      captured.push(req);
      if (req.kind === 'start') return { json: { commands: [{ tool: 'SET_OPENING', args: { text: 'The fog parts over the Gilded Ram.' } }] } };
      if (req.kind === 'mind') return { json: { thought: 'Watch the stranger; deny the cellar whisper.', speech: 'Mind the ale, stranger.', program: { intent: 'greet and work', priority: 3, ttl: 10, steps: [{ op: 'say', text: 'Mind the ale, stranger.' }, { op: 'act', action: 'work', dur: 1.5 }] }, liveActions: [{ tool: 'WORK', args: {} }, { tool: 'OFFER', args: { target: 'ghost', terms: 'nope' } }] } };
      if (req.kind === 'character') {
        if (turnNo === 1 && req.agent === 'mira') return { json: { commands: [{ tool: 'SAY', args: { text: 'Evening. Speak your business before the ale goes cold.', volume: 'public' } }, { tool: 'WORK', args: { activity: 'serving the taproom' } }], affect_deltas: {} } };
        return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} } };
      }
      if (req.kind === 'director') return { json: { narration: turnNo <= 1 ? 'The taproom hums with quiet suspicion while Mira wipes the same cup twice.' : 'The village keeps its secrets a little longer.', commands: [] } };
      return { json: {} };
    }
  };
  const app = createApp({ client });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + app.address().port;
  const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() }; };
  try {
    const started = (await post('/api/start', { config: { maxChars: 6, seed: 777, persona: 'a clerk', godEntity: 'Athena', difficulty: 'forgiving', language: 'English' } })).json;
    assert.equal(started.ok, true);
    const sessionId = started.sessionId;
    const observation = { self: { id: 'mira', name: 'Mira', role: 'Barmaid', active: true }, scene: { venue: 'tavern', timeOfDay: 'night', visible: [{ id: 'player', name: 'The stranger' }, { id: 'bram', name: 'Bram' }], anchors: ['bar_front_1'], exits: ['door'], smoke: 0, fire: null }, availableActions: ['work', 'talk', 'serve'], percepts: [], lastSeq: 1 };
    // 1) live mind thinks through the server: gets public knowledge + returns sanitized liveActions
    const think1 = await post('/api/mind/think', { sessionId, actorId: 'mira', mode: 'llm', kind: 'think', requestSeq: 1, observation });
    assert.equal(think1.status, 200); assert.equal(think1.json.ok, true);
    assert.equal(think1.json.speech, 'Mind the ale, stranger.');
    assert.deepEqual(think1.json.liveActions.map(a => a.tool), ['WORK'], 'unknown target filtered, valid live verb kept');
    const mindReq = captured.filter(c => c.kind === 'mind').slice(-1)[0];
    const mindUser = JSON.parse(mindReq.user);
    assert.ok(mindUser.knowledge && Array.isArray(mindUser.knowledge.publicJournal), 'mind receives public knowledge context');
    // 2) live commit: denial speech + live action -> kernel events + shadow gossip
    const commit = await post('/api/live/commit', { sessionId, actorId: 'mira', beatId: 'coherence-b1', commands: [{ tool: 'SAY', args: { text: "I didn't go near the cellar that night, I swear." } }, { tool: 'WORK', args: {} }] });
    assert.equal(commit.status, 200); assert.equal(commit.json.ok, true);
    assert.ok(commit.json.results.every(r => r.ok), 'live commands executed by the kernel: ' + JSON.stringify(commit.json.rejected));
    assert.ok(commit.json.gossip && commit.json.gossip.rumor, 'contradictory live speech seeded a shadow rumour');
    assert.ok(commit.json.gossip.listeners.some(l => l.id === 'bram' && l.suspicionDelta > 0), 'listener suspicion shifted');
    assert.ok(commit.json.events.some(e => e.type === 'SHADOW_RUMOR' && e.live) && commit.json.events.some(e => e.type === 'RUMOR' && e.live), 'gossip events returned as live events');
    assert.ok(commit.json.events.some(e => e.type === 'SAY' && e.live && /cellar that night/.test(e.text)));
    // 3) next turn: live events reach character observations, the TurnReport and the Director digest
    turnNo = 1;
    captured.length = 0;
    const turn1 = (await post('/api/turn', { sessionId, action: 'I look around the taproom and listen.', turnId: 'coh-t1' })).json;
    assert.equal(turn1.ok, true);
    const liveInEvents = turn1.events.filter(e => e.live);
    assert.ok(liveInEvents.some(e => /cellar that night/.test(e.text || '')), 'turn response carries the live speech event');
    assert.ok(turn1.sceneDigest && Array.isArray(turn1.sceneDigest.liveEvents) && turn1.sceneDigest.liveEvents.length >= 1, 'Director SceneDigest includes live beats');
    const charReqs = captured.filter(c => c.kind === 'character' && c.agent !== 'mira');
    assert.ok(charReqs.length > 0);
    assert.ok(charReqs.some(c => /cellar that night/.test(String(c.user)) && /LIVE_/.test(String(c.user))), 'present characters see the live speech in their observation');
    assert.ok(turn1.dialogue.some(d => d.id === 'mira' && /Speak your business/.test(d.text)), 'Turn-Mind dialogue present');
    // live log consumed by turn 1
    const ms1 = (await (await fetch(base + '/api/mind/state?sessionId=' + sessionId)).json());
    const lastLog = ms1.live.log[ms1.live.log.length - 1];
    assert.equal(lastLog.consumedByTurn, 1, 'live beat marked consumed by the turn');
    // 4) second mind think sees the turn narration as public knowledge
    const think2 = await post('/api/mind/think', { sessionId, actorId: 'mira', mode: 'llm', kind: 'think', requestSeq: 2, observation: Object.assign({}, observation, { lastSeq: 5 }) });
    assert.equal(think2.status, 200);
    const mindUser2 = JSON.parse(captured.filter(c => c.kind === 'mind').slice(-1)[0].user);
    assert.match(mindUser2.knowledge.recentNarration, /taproom hums with quiet suspicion/);
    // 5) adapter bridge: turn dialogue + live speech reach the body as say stimuli (live minds can hear them)
    delete require.cache[require.resolve('../public/scene/living-adapter.js')];
    delete globalThis.EGLivingAdapter;
    require('../public/scene/living-adapter.js');
    const A = globalThis.EGLivingAdapter;
    const stimuli = [];
    const fakeSim = { actors: new Map([['mira', { id: 'mira', active: true, outside: false, dead: false }], ['bram', { id: 'bram', active: true, outside: false, dead: false }]]), setActorActive() { return true; }, stimulus(s) { stimuli.push(s); }, observeForMind() { return { availableActions: [], scene: { anchors: [] } }; }, perform() { return { ok: true }; } };
    globalThis.EGTavernStage = { debug: () => ({ game: { tavern: true }, fps: 60 }), sim: () => fakeSim, describeActions: () => [{ id: 'talk' }, { id: 'idle_look' }], simPlayOverlay: () => true, simSetBodyMood: () => {} };
    try {
      A.reactTurn(turn1);
      assert.ok(stimuli.some(s => s.type === 'say' && s.actor === 'mira' && /Speak your business/.test(s.text)), 'turn dialogue became a body speech stimulus');
      assert.ok(stimuli.some(s => s.type === 'say' && /cellar that night/.test(s.text)), 'live speech became a body speech stimulus');
    } finally { delete globalThis.EGTavernStage; delete globalThis.EGLivingAdapter; }
    // 6) next turn no longer repeats the consumed live event in its response events
    turnNo = 2;
    const turn2 = (await post('/api/turn', { sessionId, action: 'I wait and listen again.', turnId: 'coh-t2' })).json;
    assert.equal(turn2.ok, true);
    assert.ok(!turn2.events.some(e => e.live && /cellar that night/.test(e.text || '')), 'consumed live speech is not replayed next turn');
  } finally {
    await new Promise(resolve => app.close(resolve));
  }
});

test('#28 budget guard: opt-in EG_BUDGET_USD blocks /api/turn and /api/mind/think with 429 budget_exhausted and reports usage in /api/mind/state', async () => {
  const oldUsd = process.env.EG_BUDGET_USD; process.env.EG_BUDGET_USD = '0.01';
  const entry = { promptTokens: 1000, completionTokens: 100, totalTokens: 1100, cachedTokens: 0, latencyMs: 5, estimate: 0.02 };
  const client = {
    async call(req) {
      if (req.kind === 'start') return { json: { commands: [{ tool: 'SET_OPENING', args: { text: 'Fog.' } }] }, entry };
      if (req.kind === 'director') return { json: { narration: 'Silence.', commands: [] }, entry };
      if (req.kind === 'character') return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} }, entry };
      return { json: {}, entry };
    }
  };
  const app = createApp({ client });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + app.address().port;
  const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() }; };
  try {
    const started = (await post('/api/start', { config: { maxChars: 6, seed: 778, persona: 'a clerk', godEntity: 'Athena', difficulty: 'forgiving', language: 'English' } })).json;
    assert.equal(started.ok, true);
    const sessionId = started.sessionId;
    const t = await post('/api/turn', { sessionId, action: 'I look around.', turnId: 'budget-t1' });
    assert.equal(t.status, 429); assert.equal(t.json.error, 'budget_exhausted');
    assert.match(t.json.message, /budget exhausted/i);
    assert.equal(t.json.budget.exhausted, true); assert.equal(t.json.budget.limits.usd, 0.01); assert.ok(t.json.budget.used.estimateUSD >= 0.01);
    const m = await post('/api/mind/think', { sessionId, actorId: 'mira', mode: 'mock', observation: { self: { id: 'mira' }, scene: { visible: [], anchors: [] }, availableActions: [] } });
    assert.equal(m.status, 429); assert.equal(m.json.error, 'budget_exhausted');
    const st = await (await fetch(base + '/api/mind/state?sessionId=' + sessionId)).json();
    assert.equal(st.budgets.budget.exhausted, true);
    assert.equal(st.budgets.budget.remaining.usd, 0);
  } finally {
    if (oldUsd === undefined) delete process.env.EG_BUDGET_USD; else process.env.EG_BUDGET_USD = oldUsd;
    await new Promise(resolve => app.close(resolve));
  }
});
