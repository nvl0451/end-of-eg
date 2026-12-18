'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server.js');

function fakeLLM() {
  return {
    calls: 0,
    async call(req) {
      this.calls++;
      if (req.kind === 'start') return { json: { commands: [{ tool: 'SET_PLAYER_SKILLS', args: { observation: 2, charm: 1, stealth: 1, combat: 1 } }, { tool: 'SET_OPENING', args: { text: 'The fog parts over the Gilded Ram.' } }] } };
      if (req.kind === 'character') return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} } };
      if (req.kind === 'director') return { json: { narration: 'The village watches in silence.', commands: [] } };
      if (req.kind === 'chapter') return { json: { commands: [] } };
      if (req.kind === 'ending') return { json: { commands: [] } };
      return { json: {} };
    }
  };
}

test('HTTP API: health, static UI, start, turn, idempotency, resume, sessions', async () => {
  const client = fakeLLM();
  const app = createApp({ client });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const port = app.address().port;
  const base = `http://127.0.0.1:${port}`;
  try {
    const h = await (await fetch(base + '/api/health')).json();
    assert.equal(h.ok, true); assert.equal(h.version, 'v2'); assert.equal(h.hasLLM, true);
    const html = await (await fetch(base + '/')).text();
    assert.match(html, /ELDERGLEN/);
    const startRes = await fetch(base + '/api/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config: { maxChars: 6, seed: 777, persona: 'a clerk', godEntity: 'Athena', difficulty: 'forgiving', castMode: 'full', language: 'English' } }) });
    assert.equal(startRes.status, 200);
    const started = await startRes.json();
    assert.ok(started.sessionId.startsWith('eg2-'));
    assert.equal(started.view.opening, 'The fog parts over the Gilded Ram.');
    assert.deepEqual(started.view.player.skills, { observation: 2, charm: 1, stealth: 1, combat: 1 });
    const turnBody = { sessionId: started.sessionId, action: 'I wait and listen.', turnId: 'same-id' };
    const turn1 = await (await fetch(base + '/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(turnBody) })).json();
    assert.equal(turn1.ok, true); assert.equal(turn1.turn, 1);
    assert.equal(turn1.narration, 'The village watches in silence.');
    const callsAfter = client.calls;
    const turnReplay = await (await fetch(base + '/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(turnBody) })).json();
    assert.equal(turnReplay.replayed, true);
    assert.equal(turnReplay.turn, 1, 'idempotent replay does not advance turn');
    assert.equal(client.calls, callsAfter, 'replayed turn does not call the LLM again');
    const resumed = await (await fetch(base + '/api/resume', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: started.sessionId }) })).json();
    assert.equal(resumed.view.turn, 1);
    assert.equal(turn1.action, 'I wait and listen.', 'turn response echoes the raw player action');
    assert.ok(Array.isArray(resumed.history) && resumed.history.length === 1, 'resume returns the saved transcript');
    assert.equal(resumed.history[0].action, 'I wait and listen.');
    assert.equal(resumed.history[0].narration, 'The village watches in silence.');
    assert.ok(resumed.history[0].dialogue.some(d => d.name === 'You' && /wait and listen/.test(d.text)), 'the player line stays in the transcript');
    const list = await (await fetch(base + '/api/sessions')).json();
    assert.ok(list.sessions.some(s => s.sessionId === started.sessionId));
    const notFound = await fetch(base + '/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'eg2-nope', action: 'x' }) });
    assert.equal(notFound.status, 404);
  } finally {
    await new Promise(resolve => app.close(resolve));
  }
});

test('HTTP API: partial turn is preserved, /api/turn is blocked until retry, /api/turn/retry finishes only missing agents', async () => {
  let failBram = true;
  const calls = [];
  const client = {
    async call(req) {
      calls.push(req);
      if (req.kind === 'start') return { json: { commands: [] } };
      if (req.kind === 'character') {
        if (req.agent === 'bram' && failBram) throw new Error('gateway timeout');
        if (req.agent === 'bram') return { json: { commands: [{ tool: 'SAY', args: { target: 'player', text: 'I am here now.' } }], affect_deltas: {} } };
        return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} } };
      }
      if (req.kind === 'director') return { json: { narration: 'The Ram settles.', commands: [] } };
      return { json: {} };
    }
  };
  const app = createApp({ client });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.address().port}`;
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const started = await (await post('/api/start', { config: { maxChars: 8, seed: 888, persona: 'a clerk', godEntity: 'Athena', difficulty: 'forgiving', castMode: 'full', language: 'English' } })).json();
    assert.equal(started.view.characters.length, 8);
    const first = await post('/api/turn', { sessionId: started.sessionId, action: 'I ask Bram what happened.', turnId: 'retry-1' });
    assert.equal(first.status, 200);
    const partial = await first.json();
    assert.equal(partial.partial, true);
    assert.equal(partial.pending, true);
    assert.equal(partial.retryable, true);
    assert.deepEqual(partial.failedCharacters, ['bram']);
    assert.equal(partial.narration, null);
    assert.match(partial.error, /bram: gateway timeout/);
    const resumed = await (await post('/api/resume', { sessionId: started.sessionId })).json();
    assert.equal(resumed.view.turn, 1);
    assert.equal(resumed.view.pending.stage, 'characters');
    assert.deepEqual(resumed.view.pending.failedCharacters, ['bram']);
    const blocked = await post('/api/turn', { sessionId: started.sessionId, action: 'I run away.', turnId: 'retry-2' });
    assert.equal(blocked.status, 409);
    const blockedBody = await blocked.json();
    assert.equal(blockedBody.pending, true);
    assert.equal(blockedBody.retryable, true);

    failBram = false;
    const before = calls.length;
    const retried = await post('/api/turn/retry', { sessionId: started.sessionId });
    assert.equal(retried.status, 200);
    const done = await retried.json();
    assert.equal(done.partial, false);
    assert.equal(done.pending, false);
    assert.equal(done.narration, 'The Ram settles.');
    assert.ok(done.dialogue.some(d => d.id === 'bram' && d.text === 'I am here now.'));
    const retryKinds = calls.slice(before).map(c => c.kind + ':' + (c.agent || ''));
    assert.deepEqual(retryKinds.sort(), ['character:bram', 'director:director'], 'only failed character + director are called on retry');
    const resumed2 = await (await post('/api/resume', { sessionId: started.sessionId })).json();
    assert.equal(resumed2.view.pending, null);
    assert.equal(resumed2.view.turn, 1);
    assert.equal(resumed2.lastResponse.partial, false);

    const beforeReplay = calls.length;
    const replay = await (await post('/api/turn', { sessionId: started.sessionId, action: 'I ask Bram what happened.', turnId: 'retry-1' })).json();
    assert.equal(replay.replayed, true);
    assert.equal(replay.partial, false);
    assert.equal(replay.narration, 'The Ram settles.');
    assert.equal(calls.length, beforeReplay, 'replayed turn does not call the LLM again');
  } finally {
    await new Promise(resolve => app.close(resolve));
  }
});
