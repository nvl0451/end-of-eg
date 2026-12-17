'use strict';
// M5 / Director V2 + M2/M4 bridge tests: SET_GATE, OPEN_SCENE v2, DIRECT_BEAT, SET_VENUE, TRIGGER_EVENT consequences,
// SceneDigest in Director context, live events in TurnReport, live endpoints & checkpoint, mock-mind fixtures, adapter.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const W = require('../engine/world.js');
const { executeDirectorTool } = require('../engine/commit.js');
const { buildSceneDigest } = require('../engine/digest.js');
const { buildDirectorContext, runDirector, SYSTEM_DIRECTOR } = require('../agents/director.js');
const { runEndingAgent, defaultVerdict } = require('../agents/ending.js');
const { playTurn } = require('../engine/turn.js');
const { publicView } = require('../engine/world.js');
const { createApp } = require('../server.js');
const MIND = require('../public/scene/mind.js');
const MOCKMIND = require('../public/scene/mock-mind.js');

function mk(seed = 12345, cfg = {}) { return W.createSkeleton({ maxChars: 6, seed, persona: 'a detective', godEntity: 'Hermes', difficulty: 'standard', ...cfg }); }
function fakeClient(responder) { const calls = []; return { calls, async call(req) { calls.push(req); return responder(req, calls.length); } }; }
function httpJson(server, method, urlPath, body) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({ host: '127.0.0.1', port: server.address().port, path: urlPath, method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} }, res => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* text */ } resolve({ status: res.statusCode, json: j }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}

test('Director SET_GATE opens/closes story gates and unblocks interior searching', () => {
  let seed = null, inner = null;
  for (let sd = 100; sd < 400 && !seed; sd++) { const c = mk(sd).case; const cl = c.clues.find(x => x.location === 'herbalist_shack' && x.space === 'hut_in'); if (cl) { seed = sd; inner = cl; } }
  assert.ok(seed && inner, 'seed has a hut interior clue');
  const s = mk(seed), cs = s.case;
  let r = executeDirectorTool(s, 'SET_GATE', { space: 'hut_in', open: true, reason: 'Elyra opens her door' });
  assert.equal(r.ok, true); assert.equal(r.result.gate, 'hut_in'); assert.equal(r.result.open, true);
  assert.equal(s.story.gatesOpen.hut_in, 'director');
  assert.ok(r.visualCues.some(c => c.type === 'GATE' && c.opened === true));
  assert.ok(publicView(s).story.gates.hut_in.open);
  assert.equal(s.scene.activeScene, null);
  r = executeDirectorTool(s, 'SET_GATE', { space: 'hut_in', open: false, reason: 'ward restored' });
  assert.equal(r.ok, true); assert.equal(!!s.story.gatesOpen.hut_in, false);
  assert.ok(s.eventLog.some(e => e.type === 'GATE_CLOSED' && e.payload.gate === 'hut_in'));
  assert.equal(executeDirectorTool(s, 'SET_GATE', { space: 'nope', open: true }).ok, false);
});

test('Director OPEN_SCENE v2 (roles/positions/params), DIRECT_BEAT and CLOSE_SCENE drive activeScene + cues', () => {
  const s = mk(41001);
  s.player.location = 'tavern'; s.characters.elyra.location = 'tavern'; s.characters.bram.location = 'tavern';
  const r = executeDirectorTool(s, 'OPEN_SCENE', { sceneId: 'Trial!', location: 'tavern', participants: ['player', 'elyra', 'bram'], params: { rules: ['no blades drawn'], roleHints: { elyra: 'accuser', bram: 'witness' }, positions: { elyra: 'tableA_side' }, durationTurns: 4 } });
  assert.equal(r.ok, true);
  assert.equal(r.result.sceneId, 'trial');
  assert.equal(s.scene.activeScene.sceneId, 'trial');
  assert.equal(s.scene.activeScene.roles.player, 'accuser'); assert.equal(s.scene.activeScene.roles.elyra, 'accuser'); assert.equal(s.scene.activeScene.roles.bram, 'witness');
  assert.deepEqual(r.result.params.rules, ['no blades drawn']); assert.equal(r.result.params.durationTurns, 4);
  const cue = r.visualCues.find(c => c.type === 'SCENE_FRAME');
  assert.ok(cue && cue.open === true && cue.sceneId === 'trial' && cue.participants.includes('elyra') && cue.roles.bram === 'witness');
  const b = executeDirectorTool(s, 'DIRECT_BEAT', { sceneId: 'trial', beat: 'toast', participants: ['bram', 'elyra'] });
  assert.equal(b.ok, true); assert.equal(b.result.beat, 'toast');
  assert.ok(b.visualCues.some(c => c.type === 'DIRECT_BEAT' && c.beat === 'toast'));
  assert.equal(s.scene.activeScene.beats.length, 1);
  const close = executeDirectorTool(s, 'CLOSE_SCENE', { sceneId: 'trial', outcome: 'acquitted' });
  assert.equal(close.ok, true); assert.equal(s.scene.activeScene, null);
  assert.ok(close.visualCues.some(c => c.type === 'SCENE_FRAME' && c.open === false));
  assert.equal(executeDirectorTool(s, 'OPEN_SCENE', { sceneId: 'feast', location: 'nowhere' }).ok, false);
});

test('Director SET_VENUE requires owning the Ram for fight_club; venue changes emit VENUE cue/event', () => {
  const s = mk(777);
  let r = executeDirectorTool(s, 'SET_VENUE', { venue: 'fight_club', reason: 'test' });
  assert.equal(r.ok, false); assert.match(r.rejected, /owning the tavern|TAVERN_OWNED/i);
  r = executeDirectorTool(s, 'SET_VENUE', { venue: 'circus' });
  assert.equal(r.ok, false);
  s.scene.owner = 'player';
  r = executeDirectorTool(s, 'SET_VENUE', { venue: 'fight_club', reason: 'the Ram is mine now' });
  assert.equal(r.ok, true); assert.equal(s.scene.venue, 'fight_club');
  assert.ok(r.visualCues.some(c => c.type === 'VENUE' && c.venue === 'fight_club'));
  assert.ok(s.eventLog.some(e => e.type === 'VENUE' && e.payload.venue === 'fight_club'));
  // owner via TAVERN_OWNED progress too
  const s2 = mk(777); s2.progress.tavernStep = 2;
  assert.equal(executeDirectorTool(s2, 'SET_VENUE', { venue: 'fight_club' }).ok, true);
  assert.equal(executeDirectorTool(s2, 'SET_VENUE', { venue: 'tavern' }).ok, true);
});

test('TRIGGER_EVENT fire_starts destroys burnable clues at the location (CLUE_DESTROYED) and new catalysts emit cues', () => {
  // seed 104: c1/c7 at stables, find burnable one there
  let seed = null, loc = null, burnable = null, survive = null;
  for (let sd = 100; sd < 200 && !seed; sd++) {
    const c = W.createSkeleton({ maxChars: 6, seed: sd });
    const byLoc = {};
    for (const cl of c.clues) if (cl.physical && cl.physical.burnable) (byLoc[cl.location] = byLoc[cl.location] || []).push(cl);
    for (const l of Object.keys(byLoc)) { const keep = c.clues.filter(cl => cl.location === l && cl.id !== byLoc[l][0].id && !(cl.physical && cl.physical.burnable)); if (keep.length && byLoc[l].length) { seed = sd; loc = l; burnable = byLoc[l][0]; survive = keep[0]; break; } }
  }
  assert.ok(seed && burnable, 'found burnable clue seed');
  const s = mk(seed);
  const r = executeDirectorTool(s, 'TRIGGER_EVENT', { eventId: 'fire_starts', location: loc });
  assert.equal(r.ok, true);
  assert.ok(r.visualCues.some(c => c.type === 'FIRE'));
  assert.equal(s.scene.fire.active, true); assert.equal(s.scene.fire.location, loc);
  assert.equal(s.clues.find(c => c.id === burnable.id).state, 'destroyed');
  assert.ok(s.eventLog.some(e => e.type === 'CLUE_DESTROYED' && e.payload.clueId === burnable.id), 'CLUE_DESTROYED event');
  if (survive) assert.notEqual(s.clues.find(c => c.id === survive.id).state, 'destroyed');
  // new catalysts
  for (const [ev, cueType] of [['blackout', 'BLACKOUT'], ['chandelier_falls', 'CHANDELIER_FALL'], ['brawl_starts', 'BRAWL'], ['music_starts', 'MUSIC'], ['roof_collapse', 'SHAKE'], ['bell_tolls', 'SOUND']]) {
    const s2 = mk(seed); const rr = executeDirectorTool(s2, 'TRIGGER_EVENT', { eventId: ev, location: 'tavern' });
    assert.equal(rr.ok, true, ev); assert.ok(rr.visualCues.some(c => c.type === cueType), ev + ' cue ' + cueType + ' in ' + JSON.stringify(rr.visualCues.map(c => c.type)));
  }
  assert.equal(executeDirectorTool(mk(seed), 'TRIGGER_EVENT', { eventId: 'meteor', location: 'tavern' }).ok, false);
});

test('SceneDigest merges kernel + body digest and reaches the Director context (tools, story, liveEvents)', async () => {
  const s = mk(12345);
  executeDirectorTool(s, 'OPEN_SCENE', { sceneId: 'feast', location: 'tavern', participants: ['player', 'mira', 'bram'] });
  executeDirectorTool(s, 'SET_GATE', { space: 'hut_in', open: true });
  const bodyDigest = { t: 42.3, venue: 'tavern', fire: { active: false, level: 0, smoke: 0.1, burning: [], burnt: [] }, actors: [{ id: 'mira', present: true, zone: 'tableA_side', activity: 'serving Elyra', body: 'serve', state: 'ok', fear: 0.1, intent: 'serve table' }], notable: [{ type: 'actor.escape', actor: 'bram', summary: 'Bram slips out the window' }], liveBeats: [{ actor: 'mira', summary: 'Mira took an order' }] };
  const d = buildSceneDigest(s, { body: bodyDigest });
  assert.equal(d.digestVersion, 1); assert.equal(d.venue, 'tavern'); assert.equal(d.activeScene.sceneId, 'feast');
  const mira = d.actors.find(a => a.id === 'mira');
  assert.equal(mira.zone, 'tableA_side'); assert.equal(mira.body, 'serve'); assert.equal(mira.intent, 'serve table');
  assert.ok(d.notable.some(n => /window/.test(n.summary)));
  assert.ok(d.story.gatesOpen.includes('hut_in'));
  assert.ok(JSON.stringify(d).length < 3500, 'digest stays compact');
  const ctx = buildDirectorContext(s, { turn: 1, intents: [], playerResults: [], characterResults: [], events: [], dialogue: [] }, { bodyDigest });
  assert.ok(ctx.sceneDigest && ctx.sceneDigest.digestVersion === 1);
  assert.ok(Array.isArray(ctx.availableSceneTools) && ctx.availableSceneTools.includes('SET_GATE') && ctx.availableSceneTools.includes('DIRECT_BEAT'));
  assert.equal(ctx.scene.venue, 'tavern'); assert.equal(ctx.canSetFightClub, false);
  assert.ok(ctx.story.case.victim && ctx.story.gates.hut_in.open === true);
  assert.ok(ctx.story.layers.length >= 1);
  assert.ok(/SET_GATE/.test(SYSTEM_DIRECTOR(s)) && /DIRECT_BEAT/.test(SYSTEM_DIRECTOR(s)) && /sceneDigest/.test(SYSTEM_DIRECTOR(s)));
  // runDirector applies a Director V2 command typed by the model
  const client = fakeClient(() => ({ json: { narration: 'The keep bell tolls and the hall falls quiet.', commands: [{ tool: 'SET_GATE', args: { space: 'castle_in', open: true, reason: 'the guard relents' } }, { tool: 'DIRECT_BEAT', args: { sceneId: 'feast', beat: 'toast' } }] } }));
  const dir = await runDirector({ state: s, report: { turn: 1, events: [], dialogue: [] }, client, bodyDigest });
  assert.ok(dir.applied.length === 2, 'two commands applied: ' + JSON.stringify(dir.rejected));
  assert.equal(s.story.gatesOpen.castle_in, 'director');
  assert.ok(dir.cues.some(c => c.type === 'GATE'));
  assert.equal(s.sceneDigest.venue, 'tavern');
});

test('live commit endpoints: commit validates/applies commands with mutex + idempotency; next turn includes liveEvents; checkpoint + mind/think + state', async () => {
  const llm = fakeClient((req) => {
    if (req.kind === 'character') return { json: { commands: [{ tool: 'WORK', args: { activity: 'watching the door' } }], affect_deltas: {} } };
    if (req.kind === 'director') return { json: { narration: 'The taproom hums; the stranger\'s questions hang in the air.', commands: [] } };
    if (req.kind === 'mind') return { json: { thought: 'The stranger waits. Give them a line and watch the door.', speech: 'Evening. Speak your business.', program: { intent: 'greet the stranger', priority: 3, ttl: 10, steps: [{ op: 'face', actor: 'player' }, { op: 'say', text: 'Evening. Speak your business.', target: 'player' }, { op: 'wait', dur: 2 }] } } };
    return { json: {} };
  });
  const srv = createApp({ client: llm }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const sid = 'eg2-livetest1';
  try {
    const state = mk(12345); state.meta.sessionId = sid; srv.locals.sessions.set(sid, state);
    // mind/think endpoint (LLM shape + idempotency)
    const obs = { self: { id: 'mira', name: 'Mira' }, scene: { anchors: ['bar_front_1'], visible: [{ id: 'player', dist: 2 }], fire: null }, availableActions: ['talk'], lastSeq: 3 };
    let r = await httpJson(srv, 'POST', '/api/mind/think', { sessionId: sid, actorId: 'mira', requestSeq: 1, kind: 'addressed', observation: obs });
    assert.equal(r.status, 200); assert.equal(r.json.ok, true); assert.equal(r.json.liveTurn.thought.length > 5, true); assert.equal(r.json.liveTurn.motorPlan.steps.length, 3); assert.equal(r.json.meta.model, 'deepseek-v4.1-flash');
    const r2 = await httpJson(srv, 'POST', '/api/mind/think', { sessionId: sid, actorId: 'mira', requestSeq: 1, kind: 'addressed', observation: obs });
    assert.equal(r2.json.cached, true, 'same requestSeq cached'); assert.equal(llm.calls.filter(c => c.kind === 'mind').length, 1);
    r = await httpJson(srv, 'POST', '/api/mind/think', { sessionId: sid, actorId: 'mira', observation: null });
    assert.equal(r.status, 400);
    // live commit SAY (kernel records event + live log)
    const beforeEvents = state.eventLog.length;
    r = await httpJson(srv, 'POST', '/api/live/commit', { sessionId: sid, actorId: 'mira', beatId: 'b1', commands: [{ tool: 'SAY', args: { text: 'Evening. Speak your business.', target: 'player', volume: 'public' } }] });
    assert.equal(r.status, 200); assert.equal(r.json.ok, true); assert.equal(r.json.beatId, 'b1');
    assert.ok(r.json.results[0].ok); assert.ok(r.json.events.some(e => e.type === 'SAY' && /Speak your business/.test(e.text) && e.live === true));
    assert.ok(state.eventLog.length > beforeEvents && state.eventLog[state.eventLog.length - 1].live === true);
    const rDup = await httpJson(srv, 'POST', '/api/live/commit', { sessionId: sid, actorId: 'mira', beatId: 'b1', commands: [{ tool: 'SAY', args: { text: 'duplicate', target: 'player' } }] });
    assert.equal(rDup.json.cached, true, 'beatId idempotent'); assert.equal(state.live.liveLog.length, 1);
    // disallowed tool rejected
    r = await httpJson(srv, 'POST', '/api/live/commit', { sessionId: sid, actorId: 'mira', beatId: 'b2', commands: [{ tool: 'ACCUSE', args: { target: 'bram', evidence: ['c1'] } }] });
    assert.equal(r.json.ok, true); assert.ok(r.json.rejected && /not allowed/.test(r.json.rejected[0].reason));
    // pending turn mutex → 409 live_paused
    state.meta.pendingTurn = { turn: 1, stage: 'characters' };
    r = await httpJson(srv, 'POST', '/api/live/commit', { sessionId: sid, actorId: 'mira', beatId: 'b3', commands: [{ tool: 'SAY', args: { text: 'hi' } }] });
    assert.equal(r.status, 409); assert.equal(r.json.error, 'live_paused');
    state.meta.pendingTurn = null;
    // checkpoint store + resume returns it
    r = await httpJson(srv, 'POST', '/api/live/checkpoint', { sessionId: sid, turn: 1, sceneCheckpoint: { v: 1, venue: 'tavern', time: 12.5, actors: { mira: { x: 1.2, z: 0.4 } }, objects: { tableA: { state: 'charred', t: 3.1 } } } });
    assert.equal(r.status, 200); assert.equal(r.json.ok, true);
    const res = await httpJson(srv, 'POST', '/api/resume', { sessionId: sid });
    assert.equal(res.json.sceneCheckpoint.v, 1); assert.equal(res.json.sceneCheckpoint.time, 12.5);
    assert.equal((await httpJson(srv, 'POST', '/api/live/checkpoint', { sessionId: sid, sceneCheckpoint: { v: 2 } })).status, 400);
    // mind state endpoint
    const ms = await httpJson(srv, 'GET', '/api/mind/state?sessionId=' + sid);
    assert.equal(ms.json.ok, true); assert.ok(ms.json.digest && ms.json.digest.digestVersion === 1); assert.ok(ms.json.mind.calls >= 1); assert.ok(ms.json.live.commits >= 1);
    // next kernel turn with body digest: live event is part of the TurnReport and Director context; digest reaches the Director
    const turn = await playTurn(state, { action: 'I look around the tavern.', client: llm, digest: { t: 50.0, venue: 'tavern', actors: [{ id: 'mira', zone: 'bar', activity: 'serving', body: 'serve', fear: 0.1 }], fire: { active: false, burning: [], burnt: [] }, notable: [] } });
    assert.equal(turn.ok, true); assert.equal(turn.partial, false);
    assert.ok(turn.liveEvents.some(e => e.type === 'LIVE_SAY' && /Speak your business/.test(e.text)), 'live event in TurnReport');
    assert.ok(turn.events.some(e => e.type === 'LIVE_SAY' || /Speak your business/.test(e.text)));
    assert.ok(turn.sceneDigest && turn.sceneDigest.digestVersion === 1);
    const dirCall = llm.calls.filter(c => c.kind === 'director').pop();
    const ctxSent = JSON.parse(dirCall.user);
    assert.ok(ctxSent.liveEvents.some(e => /Speak your business/.test(e.text)), 'director context has liveEvents');
    assert.ok(ctxSent.sceneDigest && ctxSent.sceneDigest.actors.some(a => a.id === 'mira' && a.zone === 'bar'), 'director context merges body digest');
    assert.equal(state.live.liveLog[0].consumedByTurn, turn.turn, 'live beat consumed by the turn');
  } finally { srv.close(); }
});

test('ending agent respects the story verdict (unsolved cannot be solved; facts carry story/case truth)', async () => {
  const s = mk(104); s.meta.phase = 'ending'; s.meta.turn = 12;
  s.story.verdict = 'unsolved'; s.story.reason = 'false_accusations'; s.endingReason = { reason: 'false_accusations', text: 'You accused the wrong people.' };
  s.progress.murderSolved = false;
  assert.equal(defaultVerdict(s), 'unsolved');
  const client = fakeClient((req) => ({ json: { commands: [{ tool: 'SET_VERDICT', args: { verdict: 'solved' } }, { tool: 'WRITE_EPILOGUE', args: { title: 'Cold Case', paragraphs: ['The trail went cold over Elderglen.'] } }] } }));
  const res = await runEndingAgent({ state: s, client });
  assert.equal(res.ending.verdict, 'unsolved');
  assert.ok(res.rejected.some(r => r.tool === 'SET_VERDICT' && /unsolved|downgraded|murderSolved/.test(r.reason)));
  const facts = JSON.parse(client.calls[0].user);
  assert.equal(facts.story.verdict, 'unsolved'); assert.ok(facts.story.reason === 'false_accusations'); assert.ok(Array.isArray(facts.caseTruth.layers));
  // solved story case
  const s2 = mk(104); s2.meta.phase = 'ending'; s2.progress.murderSolved = true; s2.story.verdict = 'solved'; s2.story.reason = 'confession_and_evidence';
  assert.equal(defaultVerdict(s2), 'solved');
  const c2 = fakeClient(() => ({ json: { commands: [{ tool: 'SET_VERDICT', args: { verdict: 'solved' } }] } }));
  const r2 = await runEndingAgent({ state: s2, client: c2 });
  assert.equal(r2.ending.verdict, 'solved');
});

test('mock-mind fixtures: createMockMind is deterministic, picks scenarios by obs (fire/actor), and matches fixtures', async () => {
  const dir = path.join(__dirname, '..', 'tools', 'fixtures', 'mind');
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
    const fx = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const mind = MOCKMIND.createMockMind({ scenario: fx.scenario });
    const a = await mind(fx.observation), b = await mind(fx.observation);
    assert.deepEqual(a, b, 'deterministic for same observation: ' + f);
    assert.ok(a.thought && a.program && Array.isArray(a.program.steps), 'LiveTurn shape: ' + f);
    const steps = a.program.steps.map(s => s.op);
    for (const s of fx.expect.steps) assert.ok(steps.includes(s), f + ' expects step ' + s + ' in ' + steps.join(','));
    if (fx.expect.priority != null) assert.equal(a.program.priority, fx.expect.priority, f);
    if (fx.expect.intentIncludes) assert.ok(a.program.intent.includes(fx.expect.intentIncludes), f + ' intent ' + a.program.intent);
    if (fx.expect.thoughtIncludes) assert.ok(a.thought.includes(fx.expect.thoughtIncludes), f);
    // sanitizer accepts fixture programs (valid ops against the observation)
    const prog = MIND.sanitizeProgram(a.program, fx.observation);
    assert.ok(prog && prog.steps.length >= 2, 'fixture program survives sanitizer: ' + f);
  }
  const auto = MOCKMIND.createMockMind();
  const fire = await auto({ self: { id: 'mira' }, scene: { fire: { active: true }, anchors: [], visible: [] }, availableActions: [] });
  assert.ok(fire.program.steps.some(s => s.op === 'flee'));
  assert.equal(auto.scenario, 'auto');
});

test('living adapter (M2): SceneDigest collection, scene cues -> body stimuli/perform, checkpoint save/restore via API shape', async () => {
  // load adapter in Node (attaches to globalThis)
  delete require.cache[require.resolve('../public/scene/living-adapter.js')];
  require('../public/scene/living-adapter.js');
  const A = globalThis.EGLivingAdapter; assert.ok(A);
  const performed = [], stimuli = [], overlays = [];
  const fakeSim = {
    time: 30.5, venue: 'tavern', actors: new Map([['mira', { id: 'mira', name: 'Mira' }], ['bram', { id: 'bram', name: 'Bram' }]]),
    setActorActive() { return true; }, stimulus(s) { stimuli.push(s); }, perform(id, p) { performed.push(id + ':' + p.intent); return { ok: true, planId: 'pl_' + performed.length }; },
    observeForMind() { return { availableActions: ['sit_talk', 'talk'], scene: { anchors: ['tableA_side', 'bar_front_1'] } }; }
  };
  globalThis.EGTavernStage = {
    debug: () => ({ game: { tavern: true }, fps: 60 }),
    sim: () => fakeSim,
    simDigest: () => ({ time: 30.5, venue: 'tavern', fire: { active: false, level: 0, smoke: 0.1, burning: [], burnt: [] }, actors: [{ id: 'mira', active: true, present: true, zone: 'bar', activity: 'serving', state: 'ok', intent: 'serve', fear: 0.1 }], notable: [{ type: 'actor.escape', actor: 'bram', text: 'Bram escapes' }] }),
    simPlayOverlay: (id, action, dur) => { overlays.push(id + ':' + action); return true; },
    simPerform: (id, prog) => fakeSim.perform(id, prog),
    simCheckpoint: () => ({ v: 1, venue: 'tavern', time: 30.5, actors: { mira: { x: 1, z: 2 } }, objects: {} }),
    simApplyCheckpoint: cp => { A._restored = cp; return true; },
    startFire: () => { A._fire = true; }
  };
  try {
    A.syncView({ player: { location: 'tavern' }, characters: [{ id: 'mira', status: 'alive', location: 'tavern', hidden: false, affect: { fear: 0.2 } }, { id: 'bram', status: 'alive', location: 'village_square' }] });
    A.applyCue({ type: 'SCENE_FRAME', open: true, sceneId: 'feast', location: 'tavern', participants: ['player', 'mira', 'bram'], roles: { mira: 'host', bram: 'guest' }, params: {} });
    assert.ok(performed.some(p => /scene:feast/.test(p)), 'scene script performed: ' + performed.join(','));
    assert.ok(stimuli.some(s => s.type === 'percept' && /feast/.test(s.text)), 'role percept sent');
    A.applyCue({ type: 'DIRECT_BEAT', sceneId: 'feast', beat: 'toast', participants: ['mira', 'bram'] });
    assert.ok(overlays.some(o => /cheer/.test(o)), 'toast -> cheer overlay: ' + overlays.join(','));
    A.applyCue({ type: 'FIRE', location: 'tavern' });
    assert.equal(A._fire, true, 'fire cue starts the real body fire');
    A.applyCue({ type: 'BLACKOUT' }); A.applyCue({ type: 'CHAMBER' });
    assert.ok(stimuli.some(s => s.type === 'percept' && /darkness/i.test(s.text)));
    A.applyCue({ type: 'SCENE_FRAME', open: false, sceneId: 'feast' });
    assert.equal(A._state.activeScene, null);
    const digest = A.collectDigest();
    assert.ok(digest && digest.digestVersion === 1 && digest.fire && digest.fire.active === false);
    assert.ok(digest.actors.find(a => a.id === 'mira').zone === 'bar');
    assert.ok(A.restoreCheckpoint({ v: 1, time: 9 }));
    assert.equal(A._restored.time, 9);
    // checkpoint POST via API
    const srv = createApp({ client: null }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
    try {
      const sid = 'eg2-adapter1'; const s = mk(12345); s.meta.sessionId = sid; srv.locals.sessions.set(sid, s);
      const old = globalThis.fetch; globalThis.fetch = (u, o) => old('http://127.0.0.1:' + srv.address().port + u, o);
      try { const ok = await A.saveCheckpoint(sid); assert.equal(ok, true); assert.equal(s.scene.checkpoint.time, 30.5); } finally { globalThis.fetch = old; }
      // live commit from adapter posts commands and applies returned cues
      globalThis.fetch = (u, o) => old('http://127.0.0.1:' + srv.address().port + u, o);
      A._state.checkpointAt = 0;
      const lc = await A.liveCommit(sid, 'mira', 'adapter-b1', [{ tool: 'SAY', args: { text: 'Adapter line.', target: 'player', volume: 'public' } }]);
      globalThis.fetch = old;
      assert.ok(lc && lc.ok, 'live commit via adapter'); assert.ok(s.live.liveLog.some(e => /Adapter line/.test(e.text)));
    } finally { srv.close(); }
  } finally { delete globalThis.EGTavernStage; delete globalThis.EGLivingAdapter; }
});
