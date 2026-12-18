'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const E = require('../engine/epics.js');
const { startSession, playTurn } = require('../engine/turn.js');
const { executeDirectorTool } = require('../engine/commit.js');
const { buildDirectorContext } = require('../agents/director.js');
const { parseIntent } = require('../agents/intent.js');

function client(handlers = {}) {
  const calls = [];
  const c = {
    calls,
    async call(req) {
      calls.push(req);
      const h = handlers[req.kind];
      if (typeof h === 'function') { const out = await h(req); return { json: out && out.json !== undefined ? out.json : out }; }
      if (h !== undefined) return { json: h };
      if (req.kind === 'character') return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} } };
      if (req.kind === 'director') return { json: { narration: 'The village watches in silence.', commands: [] } };
      if (req.kind === 'start') return { json: { commands: [] } };
      if (req.kind === 'chapter') return { json: { commands: [] } };
      if (req.kind === 'ending') return { json: { commands: [] } };
      return { json: {} };
    }
  };
  return c;
}
const mkCfg = (seed = 900) => ({ maxChars: 8, seed, persona: 'a detective', godEntity: 'Athena', difficulty: 'forgiving', castMode: 'full', language: 'English' });

test('rumours stay backstage: hidden from the player, capped per turn/3 turns for the Director, still visible to the Director', async () => {
  const started = await startSession(mkCfg(901), { client: client() });
  const s = started.state;
  let dirTurn = 0;
  const turnClient = client({
    character: req => {
      if (req.agent === 'bram') return { commands: [{ tool: 'SHARE_RUMOR', args: { text: 'Bram whispers that the stranger did it.' } }], affect_deltas: {} };
      if (req.agent === 'spy_red') return { commands: [{ tool: 'SHARE_RUMOR', args: { text: 'Redback tries to add a second whisper the same turn.' } }], affect_deltas: {} };
      return { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} };
    },
    director: () => {
      dirTurn++;
      return { narration: 'The taproom falls quiet; eyes slide toward the door and nobody quite meets your gaze.', commands: [
        { tool: 'SPREAD_RUMOR', args: { text: 'Director whispers that the Lord blames the stranger.' } }
      ] };
    }
  });
  const res1 = await playTurn(s, { action: 'I sit by the fire and listen.', client: turnClient });
  assert.equal(res1.turn, 1);
  // one NPC rumour per turn: Bram's went through, spy_red's was rejected
  const rumored = res1.characterResults.filter(r => r.tool === 'SHARE_RUMOR');
  assert.equal(rumored.length, 2);
  assert.equal(rumored.filter(r => r.ok).length, 1, 'only one character rumour may start per turn');
  assert.match(rumored.find(r => !r.ok).rejected, /already stirring/);
  const rumorEvents = s.eventLog.filter(e => e.turn === 1 && e.type === 'RUMOR');
  assert.equal(rumorEvents.length, 2, 'Bram + Director created two hidden rumours');
  // Player-facing turn payload does not expose the rumour machinery or texts
  assert.ok(!res1.events.some(e => e.type === 'RUMOR'), 'no RUMOR events in player events');
  assert.ok(!JSON.stringify(res1.events).includes('Bram whispers that the stranger did it.'));
  assert.ok(!JSON.stringify(res1.events).includes('Director whispers'), 'Director rumour text hidden too');
  assert.ok(!(res1.visualCues || []).some(c => c.type === 'RUMOR'), 'no rumour ripple cue leaking text to the player');
  assert.ok(!res1.report.events.some(e => e.type === 'RUMOR'), 'public report is filtered too');
  assert.equal(res1.view.rumors, undefined, 'raw rumours are not part of the public view');
  assert.ok(!JSON.stringify(res1.view).includes('Director whispers'), 'rumour text is not anywhere in view');
  // But the Director (and the engine) still sees them
  assert.equal(Object.keys(s.rumors).length, 2);
  const ctx = buildDirectorContext(s, { turn: 1, intents: [], playerResults: [], characterResults: [], events: s.eventLog.filter(e => e.turn === 1), dialogue: [], progress: s.progress, flags: s.flags });
  assert.ok(ctx.rumors.length >= 2, 'Director context keeps the hidden rumours');
  assert.ok(ctx.report.events.some(e => e.type === 'RUMOR'), 'Director sees rumour events in its report');

  const dirRumors = () => Object.values(s.rumors).filter(r => r.source === 'director').length;
  assert.equal(dirRumors(), 1);
  // Turn 2: Director tries SPREAD_RUMOR again -> rejected (cooldown 3 turns). Bram's own new whisper still works.
  const res2 = await playTurn(s, { action: 'I wait.', client: turnClient });
  assert.equal(res2.turn, 2);
  assert.ok(res2.director.rejected.some(r => r.tool === 'SPREAD_RUMOR' && /simmer/.test(r.reason)));
  assert.equal(dirRumors(), 1, 'no new rumour from the Director on turn 2');
  assert.ok(!res2.events.some(e => e.type === 'RUMOR'));
  // Turn 3: still on cooldown
  const res3 = await playTurn(s, { action: 'I wait.', client: turnClient });
  assert.equal(res3.turn, 3);
  assert.ok(res3.director.rejected.some(r => r.tool === 'SPREAD_RUMOR'));
  assert.equal(dirRumors(), 1);
  // Turn 4: 4 - 1 >= 3 -> allowed again
  const res4 = await playTurn(s, { action: 'I wait.', client: turnClient });
  assert.equal(res4.turn, 4);
  assert.equal(res4.director.rejected.filter(r => r.tool === 'SPREAD_RUMOR').length, 0);
  assert.equal(dirRumors(), 2);
  assert.ok(!res4.events.some(e => e.type === 'RUMOR'));
});

test('Director respects rumour cooldown even without characters in the call; game state unaffected functionally', () => {
  const s = W.createSkeleton(mkCfg(902));
  s.meta.turn = 5;
  let r = executeDirectorTool(s, 'SPREAD_RUMOR', { text: 'One' });
  assert.equal(r.ok, true);
  assert.equal(s.meta.lastDirectorRumorTurn, 5);
  s.meta.turn = 6;
  r = executeDirectorTool(s, 'SPREAD_RUMOR', { text: 'Two' });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /simmer/);
  s.meta.turn = 8;
  r = executeDirectorTool(s, 'SPREAD_RUMOR', { text: 'Three' });
  assert.equal(r.ok, true);
});

test('epic-event procedure: draft epics are inert, enabled epics trigger once by kernel rules, advance stages and reach Director/view', async () => {
  const s = W.createSkeleton(mkCfg(903));
  s.meta.turn = 2;
  // The built-in epic ideas are drafts: even if a flag is set, nothing fires yet.
  s.flags.epic_serpent_ready = true; s.flags.epic_spirits_ready = true; s.flags.epic_church_ready = true;
  assert.equal(E.evaluateEpics(s).triggered.length, 0, 'draft content never triggers');
  assert.equal(s.epics.active.length, 0);

  // Custom test defs prove the procedure.
  const defs = {
    test_bell: {
      id: 'test_bell', title: 'The Drowned Bell Tolls', enabled: true, summoner: 'elyra', location: 'forest', tags: ['test'],
      triggers: { flagsAll: ['bell_ready'], fromTurn: 2 },
      triggerText: 'A bell rings under the lake.', visualCue: { type: 'EPIC', epicId: 'test_bell', stage: 0 },
      stages: [
        { id: 's1', title: 'First Toll', text: 'The water shivers.', visualCue: { type: 'EPIC', epicId: 'test_bell', stage: 1 } },
        { id: 's2', title: 'Second Toll', text: 'The church breaks the surface.', visualCue: { type: 'EPIC', epicId: 'test_bell', stage: 2 } }
      ]
    }
  };
  s.flags.bell_ready = true;
  let out = E.evaluateEpics(s, { defs, turn: 2 });
  assert.equal(out.triggered.length, 1);
  assert.equal(out.triggered[0].event.type, 'EPIC_TRIGGER');
  assert.equal(s.epics.active.length, 1);
  assert.equal(s.epics.active[0].stageId, 's1');
  assert.equal(s.epics.history.filter(h => h.id === 'test_bell' && h.event === 'triggered').length, 1);
  // once only
  assert.equal(E.evaluateEpics(s, { defs, turn: 3 }).triggered.length, 0);
  // Director context + public view expose the active epic
  const dctx = buildDirectorContext(s, { turn: 2, intents: [], playerResults: [], characterResults: [], events: [], dialogue: [], progress: s.progress, flags: s.flags });
  assert.equal(dctx.epics.active[0].id, 'test_bell');
  assert.equal(dctx.epics.active[0].stageTitle, 'First Toll');
  const view = W.publicView(s);
  assert.equal(view.epics.active[0].id, 'test_bell');
  assert.equal(view.epics.active[0].stageTitle, 'First Toll');
  // advance through stages -> completed -> inactive
  let adv = E.advanceEpicStage(s, 'test_bell', { defs, turn: 4 });
  assert.equal(adv.ok, true);
  assert.equal(adv.completed, false);
  assert.equal(adv.entry.stage, 1);
  assert.equal(adv.entry.stageTitle, 'Second Toll');
  assert.equal(adv.event.type, 'EPIC_STAGE');
  adv = E.advanceEpicStage(s, 'test_bell', { defs, turn: 5 });
  assert.equal(adv.ok, true);
  assert.equal(adv.completed, true);
  assert.equal(adv.event.type, 'EPIC_COMPLETE');
  assert.equal(s.epics.active.length, 0);
  assert.equal(s.epics.completed.length, 1);
  assert.equal(s.epics.completed[0].completedTurn, 5);
  // cannot advance a non-active epic
  assert.equal(E.advanceEpicStage(s, 'test_bell', { defs, turn: 6 }).ok, false);

  // turn-loop integration: a registered enabled epic fires after the turn's consequences and appears in the response
  const started = await startSession(mkCfg(904), { client: client() });
  const st = started.state;
  st.flags.test_turn_epic = true;
  E.EPIC_DEFS.test_turn_epic = {
    id: 'test_turn_epic', title: 'Test Turn Epic', enabled: true, location: 'village_square', triggers: { flagsAll: ['test_turn_epic'] },
    triggerText: 'Something stirs.', visualCue: { type: 'EPIC', epicId: 'test_turn_epic', stage: 0 },
    stages: [{ id: 's1', title: 'Stirring', text: 'It opens one eye.' }]
  };
  try {
    const res = await playTurn(st, { action: 'I wait and listen.', client: client() });
    assert.ok(res.events.some(e => e.type === 'EPIC_TRIGGER' && e.payload.epicId === 'test_turn_epic'), 'epic event is part of the turn');
    assert.equal(res.view.epics.active[0].id, 'test_turn_epic');
    assert.equal(st.epics.history.filter(h => h.id === 'test_turn_epic').length, 1);
    // next turn the Director sees the active epic and the trigger event in its report (but no duplicate trigger)
    const res2 = await playTurn(st, { action: 'I wait again.', client: client() });
    assert.ok(!res2.events.some(e => e.type === 'EPIC_TRIGGER'));
  } finally { delete E.EPIC_DEFS.test_turn_epic; }
});

test('intent parser uses the LLM classifier (EG_INTENT_MODEL overrides the model, off skips the call) and falls back to the raw words', async () => {
  const s = W.createSkeleton(mkCfg(905));
  const old = process.env.EG_INTENT_MODEL;
  process.env.EG_INTENT_MODEL = 'glm-5.3-flash';
  try {
    const c = client({ intent: { intents: [{ tool: 'WAIT', args: { reason: 'thinking' } }] } });
    const res = await parseIntent('I think about the old well and its secrets.', s, { client: c });
    assert.equal(res.parser, 'llm');
    assert.equal(res.intents[0].tool, 'WAIT');
    assert.equal(c.calls.length, 1);
    assert.equal(c.calls[0].kind, 'intent');
    assert.equal(c.calls[0].model, 'glm-5.3-flash', 'intent call carries the dedicated model override');
    // if the model fails, the raw action still becomes a public SAY without throwing
    const bad = { async call() { throw new Error('model unavailable'); } };
    const fb = await parseIntent('I think about the old well and its secrets.', s, { client: bad });
    assert.equal(fb.parser, 'fallback');
    assert.equal(fb.intents[0].tool, 'SAY');
    assert.match(fb.intents[0].args.text, /old well/);
    process.env.EG_INTENT_MODEL = 'off';
    const off = await parseIntent('hello there', s, { client: c });
    assert.equal(off.parser, 'fallback'); assert.equal(off.intents[0].tool, 'SAY');
    assert.equal(c.calls.length, 1, 'EG_INTENT_MODEL=off does not call the classifier');
  } finally {
    if (old === undefined) delete process.env.EG_INTENT_MODEL; else process.env.EG_INTENT_MODEL = old;
  }
});
