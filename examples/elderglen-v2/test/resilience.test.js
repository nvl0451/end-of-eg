'use strict';
// Gateway-stall resilience: bounded retries with per-attempt timeouts around the shared LLM client.
const test = require('node:test');
const assert = require('node:assert/strict');
const { callWithRetry } = require('../agents/call.js');
const W = require('../engine/world.js');
const { buildRollPacket } = require('../engine/rng.js');
const { buildObservation, callCharacterContext } = require('../agents/character.js');

test('callWithRetry retries a stalled attempt and succeeds within the total budget', async () => {
  const calls = [];
  const client = { async call(req) { calls.push(req); if (calls.length === 1) throw new Error('Request timed out after 1000ms'); return { json: { ok: true }, entry: { ok: true } }; } };
  const res = await callWithRetry(client, { kind: 'character', agent: 'bram' }, { totalMs: 5000, attemptMs: 1000, attempts: 2 });
  assert.equal(res.json.ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].timeoutMs, 1000);
  assert.equal(calls[0].maxRetries, 0);
  assert.equal(calls[1].maxRetries, 0);
  // exhausted attempts -> throws the last error
  let n = 0; const bad = { async call() { n++; throw new Error('Request timed out after 1000ms'); } };
  await assert.rejects(() => callWithRetry(bad, { kind: 'character' }, { totalMs: 2000, attemptMs: 1000, attempts: 2 }), /timed out/);
  assert.equal(n, 2);
});

test('a character agent that stalls on the first attempt is retried and still answers in the same turn', async () => {
  const s = W.createSkeleton({ maxChars: 6, seed: 777, persona: 'a clerk', godEntity: 'Athena', difficulty: 'forgiving', castMode: 'full', language: 'English' });
  s.meta.sessionId = 'resilience-1';
  const ch = s.characters.bram;
  const rp = buildRollPacket(s.meta.seed, 1, ['player', ...s.roster]);
  const obs = buildObservation(s, ch, rp, 1, { playerOutcomes: [], playerAction: 'I ask Bram about the murder.' });
  assert.equal(obs.scene.playerAction, 'I ask Bram about the murder.');
  const ctx = { ch, obs, system: 'sys', user: 'user' };
  let calls = 0;
  const client = { async call() { calls++; if (calls === 1) throw new Error('Request timed out after 9000ms'); return { json: { commands: [{ tool: 'SAY', args: { text: 'Ask someone else, stranger.' } }], affect_deltas: { trust: -0.05 } }, entry: { ok: true, promptTokens: 1, completionTokens: 1 } }; } };
  const out = await callCharacterContext({ state: s, client, ctx, turn: 1 });
  assert.equal(calls, 2, 'the stalled call was retried once');
  assert.equal(out.id, 'bram');
  assert.equal(out.commands[0].tool, 'SAY');
});
