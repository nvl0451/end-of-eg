'use strict';
// M1 minds tests: external mock/LLM mind loop driving the M0 body (living.js), program sanitisation, /api/mind HTTP.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const L = require('../public/scene/living.js');
const G = require('../public/scene/cast.js');
const MIND = require('../public/scene/mind.js');
const { runMind, SYSTEM_MIND } = require('../agents/mind.js');
const { createApp } = require('../server.js');

const fakeClient = (responder) => { const calls = []; return { calls, async call(req) { calls.push(req); return responder(req, calls.length); } }; };
function httpJson(server, method, urlPath, body) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({ host: '127.0.0.1', port: server.address().port, path: urlPath, method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} }, res => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* text */ } resolve({ status: res.statusCode, json: j }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}

test('mock mind drives the body in mock brainMode: plans accepted, speech + movement from the external decision layer', () => {
  const sim = L.createSim({ actions: G.DEFAULT_ACTIONS, seed: 4242, brainMode: 'mock' });
  for (const id of ['mira', 'bram', 'igan', 'elyra']) assert.equal(sim.setActorActive(id, true), true);
  sim.resume();
  const since = {}, lastAt = {}, events = [], thoughts = [];
  const dt = 1 / 30;
  for (let i = 0; i < 30 * 18; i++) {
    sim.update(dt);
    for (const e of sim.drainEvents()) events.push(e);
    const t = (i + 1) * dt;
    for (const id of ['mira', 'bram', 'igan', 'elyra']) {
      if (t - (lastAt[id] || -99) < 1.6) continue;
      lastAt[id] = t;
      const obs = sim.observeForMind(id, since[id] || 0);
      assert.ok(obs && obs.self && Array.isArray(obs.scene.anchors), 'observation packet');
      since[id] = obs.lastSeq;
      const dec = MIND.mockDecide(obs);
      assert.ok(dec.thought && dec.program && dec.program.steps.length, 'mock decision shape');
      thoughts.push(id + ':' + dec.program.intent);
      const prog = MIND.sanitizeProgram(dec.program, obs);
      assert.ok(prog && prog.steps.length, 'mock program survives sanitisation');
      const r = sim.perform(id, prog, { priority: prog.priority });
      // a plan may be rejected only when a higher-priority plan is still running
      if (!r.ok) assert.ok(['lower_priority', 'reflex_active'].includes(r.code), 'unexpected rejection ' + r.code);
    }
  }
  assert.equal(sim.brainMode, 'mock');
  const says = events.filter(e => e.type === 'say');
  assert.ok(says.length >= 3, 'mock minds spoke through the body: ' + says.length);
  assert.ok(says.some(e => e.actor === 'mira' && /Evening|bar|tankards|cups/i.test(e.text)), 'mira speaks her lines');
  assert.ok(says.some(e => e.actor === 'bram' && /Ram|questions|night/i.test(e.text)), 'bram speaks his lines');
  assert.ok(events.some(e => e.type === 'motor.result' || e.type === 'say' || e.type === 'motor.rejected') || thoughts.length >= 8);
  const moved = ['mira', 'bram', 'igan', 'elyra'].some(id => { const a = sim.actors.get(id); return a.plan || a.walked || a.intent; });
  assert.ok(moved, 'body executed directed movement / holds');
  // mock minds never trigger offline utility speech/plans: every active plan must come from a directive
  for (const a of sim.actors.values()) if (a.plan) assert.ok(a.plan.managed !== false, 'plan for ' + a.id + ' came from a directive');
});

test('mock mind reacts to fire with an evacuation directive (priority 12) instead of routine', () => {
  const obs = { actor: 'mira', lastSeq: 5, self: { id: 'mira', name: 'Mira', zone: 'bar', action: 'serving', body: {} }, scene: { fire: { active: true, level: 0.5, burning: ['tableA'], burnt: [] }, visible: [{ id: 'player', dist: 1.5 }], anchors: ['tableA_side'], timeOfDay: 'night', venue: 'tavern' }, availableActions: ['serve', 'talk'], percepts: [] };
  const dec = MIND.mockDecide(obs);
  assert.equal(dec.program.priority, 12);
  assert.ok(dec.program.steps.some(s => s.op === 'flee'));
  assert.ok(dec.thought && /Fire/i.test(dec.thought));
});

test('sanitizeProgram drops unknown ops, missing anchors/actions/targets, clamps lengths and step count', () => {
  const obs = { self: { id: 'mira' }, scene: { anchors: ['tableA_side'], visible: [{ id: 'bram' }] }, availableActions: ['serve', 'talk'] };
  const raw = { intent: 'x'.repeat(200), priority: 99, ttl: 999, steps: [
    { op: 'go_to', anchor: 'nowhere' }, { op: 'go_to', anchor: 'tableA_side' }, { op: 'go_to', actor: 'bram', dist: 1.5 }, { op: 'go_to', actor: 'ghost' },
    { op: 'face', actor: 'player' }, { op: 'face', actor: 'ghost' }, { op: 'say', text: '  Hello   there  ', target: 'bram' }, { op: 'say', text: '' },
    { op: 'act', action: 'fly' }, { op: 'act', action: 'serve', dur: 99 }, { op: 'emote', action: 'talk' }, { op: 'attack', target: 'bram' },
    { op: 'wait', dur: 999 }, { op: 'follow', actor: 'bram', mode: 'hunt' }, { op: 'dance' }, { op: 'hold', dur: 3 }
  ] };
  const p = MIND.sanitizeProgram(raw, obs);
  assert.ok(p);
  assert.ok(p.steps.length <= 6);
  assert.ok(p.priority <= 12 && p.ttl <= 20 && p.intent.length <= 100);
  // the first go_to came second in the raw list (first had an unknown anchor and was dropped)
  const p2 = MIND.sanitizeProgram({ steps: [{ op: 'go_to', anchor: 'nowhere' }, { op: 'go_to', anchor: 'tableA_side' }, { op: 'say', text: 'hi' }, { op: 'act', action: 'fly' }, { op: 'face', actor: 'ghost' }, { op: 'wait', dur: 5 }] }, obs);
  assert.deepEqual(p2.steps.map(s => s.op), ['go_to', 'say', 'wait']);
  assert.deepEqual(p2.steps[0], { op: 'go_to', anchor: 'tableA_side' });
  assert.equal(MIND.sanitizeProgram({ steps: [{ op: 'nope' }] }, obs), null);
  assert.equal(MIND.sanitizeProgram(null, obs), null);
});

function validObs(actorId = 'mira') {
  return {
    self: { id: actorId, name: actorId === 'bram' ? 'Bram' : 'Mira', zone: 'bar', posture: 'stand', action: 'serving', body: { energy: 0.8, fear: 0 } },
    scene: { venue: 'tavern', timeOfDay: 'night', smoke: 0, fire: null, visible: [{ id: 'player', name: 'The stranger', role: 'player', dist: 2.2, zone: 'bar' }], anchors: ['tableA_side', 'bar_front_1'], exits: ['door', 'window'] },
    percepts: [{ t: 12, kind: 'sound', summary: 'A chair scrapes.' }], availableVerbs: ['say', 'go_to', 'face', 'act', 'wait', 'hold'], availableActions: ['serve', 'talk', 'idle'], lastSeq: 7
  };
}

test('runMind: mock mode is local; llm mode calls the client with a strict system prompt and validates the program', async () => {
  const mock = await runMind({ actorId: 'mira', mode: 'mock', observation: validObs('mira') });
  assert.equal(mock.ok, true); assert.equal(mock.mode, 'mock'); assert.ok(mock.program && mock.program.steps.length);
  assert.ok(mock.thought && mock.speech);
  assert.ok(/MotorProgram|typed/i.test(SYSTEM_MIND('mira')) && /Mira/.test(SYSTEM_MIND('mira')));
  // missing client for llm → honest error
  await assert.rejects(() => runMind({ actorId: 'mira', mode: 'llm', observation: validObs() }), /LLM client/);
  // fake LLM returns a valid program
  const obs = validObs('mira');
  const client = fakeClient((req) => ({ json: { thought: 'The stranger is watching me. I will greet them warmly.', speech: 'Evening, stranger. Ale?', program: { intent: 'greet the guest', priority: 3, ttl: 10, steps: [{ op: 'face', actor: 'player' }, { op: 'say', text: 'Evening, stranger. Ale?', target: 'player' }, { op: 'act', action: 'serve', face: 'player' }, { op: 'act', action: 'fly' }] } } }));
  const out = await runMind({ actorId: 'mira', mode: 'llm', observation: obs, memory: { lastThought: 'quiet night' }, client });
  assert.equal(out.ok, true); assert.equal(out.mode, 'llm');
  assert.ok(/Evening, stranger/.test(out.speech));
  assert.deepEqual(out.program.steps.map(s => s.op), ['face', 'say', 'act'], 'unknown action dropped');
  assert.equal(client.calls.length, 1);
  const req = client.calls[0];
  assert.equal(req.kind, 'mind'); assert.equal(req.agent, 'mira');
  assert.ok(/MIND of Mira/.test(req.system) && /Return ONLY this JSON/.test(req.system));
  const userParsed = JSON.parse(req.user);
  assert.equal(userParsed.actorId, 'mira'); assert.ok(userParsed.observation === undefined && userParsed.self && userParsed.scene && Array.isArray(userParsed.availableActions));
  assert.equal(userParsed.memory.lastThought, 'quiet night');
  // bram persona is used for bram
  const c2 = fakeClient(() => ({ json: { thought: 'Counting cups.', program: { intent: 'tend bar', steps: [{ op: 'say', text: 'Mind the cups.' }, { op: 'wait', dur: 2 }] } } }));
  const out2 = await runMind({ actorId: 'bram', mode: 'llm', observation: validObs('bram'), client: c2 });
  assert.ok(/MIND of Bram/.test(c2.calls[0].system));
  assert.equal(out2.program.steps[0].op, 'say'); assert.equal(out2.speech, 'Mind the cups.');
  // garbage response falls back to a short safe hold/say program instead of throwing
  const c3 = fakeClient(() => ({ json: { thought: 'Hmm.', speech: 'Strange night.', program: { steps: [{ op: 'dance' }] } } }));
  const out3 = await runMind({ actorId: 'mira', mode: 'llm', observation: obs, client: c3 });
  assert.ok(out3.program && out3.program.steps.some(s => s.op === 'wait'));
  assert.ok(out3.program.steps.some(s => s.op === 'say' && /Strange night/.test(s.text)));
  // empty/failed response throws
  const c4 = fakeClient(() => ({ json: null }));
  await assert.rejects(() => runMind({ actorId: 'mira', mode: 'llm', observation: obs, client: c4 }), /no JSON/);
});

test('HTTP POST /api/mind: mock planner, fake-LLM mind, validation and no-key guard; health reports mind stats', async () => {
  const llmClient = fakeClient(() => ({ json: { thought: 'A guest at the bar. I will serve and listen.', speech: 'Welcome to the Ram.', program: { intent: 'greet and serve', steps: [{ op: 'go_to', anchor: 'tableA_side' }, { op: 'say', text: 'Welcome to the Ram.', target: 'player' }, { op: 'act', action: 'serve', dur: 1.4 }, { op: 'wait', dur: 2 }] } } }));
  const srv = createApp({ client: llmClient }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    const obs = validObs('mira');
    let r = await httpJson(srv, 'POST', '/api/mind', { actorId: 'mira', mode: 'mock', observation: obs });
    assert.equal(r.status, 200); assert.equal(r.json.ok, true); assert.equal(r.json.mode, 'mock'); assert.ok(r.json.program.steps.length);
    r = await httpJson(srv, 'POST', '/api/mind', { actorId: 'mira', mode: 'llm', observation: obs, memory: { lastSpeech: 'hi' } });
    assert.equal(r.status, 200); assert.equal(r.json.ok, true); assert.equal(r.json.mode, 'llm'); assert.equal(r.json.model, 'deepseek-v4.1-flash');
    assert.ok(r.json.program.steps.some(s => s.op === 'say' && /Welcome to the Ram/.test(s.text)));
    assert.equal(llmClient.calls.length, 1);
    r = await httpJson(srv, 'POST', '/api/mind', { actorId: 'mira', mode: 'llm' });
    assert.equal(r.status, 400);
    r = await httpJson(srv, 'GET', '/api/health');
    assert.equal(r.status, 200); assert.ok(r.json.mind && r.json.mind.calls >= 2 && r.json.mind.lastMode === 'llm');
  } finally { srv.close(); }
  const srv2 = createApp({ client: null }); await new Promise(r => srv2.listen(0, '127.0.0.1', r));
  try {
    let r = await httpJson(srv2, 'POST', '/api/mind', { actorId: 'mira', mode: 'llm', observation: validObs('mira') });
    assert.equal(r.status, 503); assert.match(r.json.error, /OpenCode API key/);
    r = await httpJson(srv2, 'POST', '/api/mind', { actorId: 'mira', mode: 'mock', observation: validObs('mira') });
    assert.equal(r.status, 200, 'mock mind works with no LLM key');
  } finally { srv2.close(); }
});
