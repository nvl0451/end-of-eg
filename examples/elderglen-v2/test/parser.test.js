'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSkeleton } = require('../engine/world.js');
const { parseIntent, normalizeIntents, findCharacter, PLAYER_TOOLS } = require('../agents/intent.js');

function fakeLLM(replies) {
  const calls = [];
  return {
    calls,
    async call(req) {
      calls.push(req);
      const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
      return { json: typeof reply === 'function' ? reply(req, calls.length) : reply, entry: { kind: 'intent', promptTokens: 10, completionTokens: 5 } };
    }
  };
}

test('intent hints are LLM-only: ids are kept, SAY text comes from the player\'s own words, unknown tools are dropped, EPIC_ACT without an active epic becomes IMPROVISE', async () => {
  const s = createSkeleton({ maxChars: 8, seed: 2, persona: 'a detective' });
  const guard = s.roster.find(id => /guard|captain/i.test(id + ' ' + (s.characters[id].archetype || '')));
  assert.ok(guard, 'a guard is in the roster');
  s.characters[guard].location = 'tavern';
  const raw = 'I punch the guard in the face and do a triple backflip.';
  const c = fakeLLM([[{ tool: 'ATTACK', args: { target: guard } }, { tool: 'SAY', args: { text: 'Ha! Out cold!', target: guard } }, { tool: 'NOT_A_TOOL', args: {} }, { tool: 'EPIC_ACT', args: { approach: 'triple backflip' } }]]);
  const res = await parseIntent(raw, s, { client: c });
  assert.equal(res.parser, 'llm');
  assert.equal(c.calls.length, 1);
  assert.ok(Array.isArray(c.calls[0].messages) && c.calls[0].messages[0].role === 'system');
  assert.match(c.calls[0].messages[0].content, /IMPROVISE/);
  const atk = res.intents.find(i => i.tool === 'ATTACK');
  assert.equal(atk.args.target, guard);
  // invented speech is replaced with the raw action; trimmed real words would be kept
  const say = res.intents.find(i => i.tool === 'SAY');
  assert.equal(say.args.text, raw);
  // EPIC_ACT with no active epic is routed to the improviser
  const imp = res.intents.find(i => i.tool === 'IMPROVISE');
  assert.ok(imp && /triple backflip/.test(imp.args.intent), JSON.stringify(res.intents));
  assert.ok(!res.intents.some(i => i.tool === 'NOT_A_TOOL' || i.tool === 'EPIC_ACT'));
  // exact ids / names resolve; made-up role aliases are NOT hardcoded (the LLM must return a roster id and gets repaired if not)
  assert.equal(findCharacter('Bram', s), 'bram');
  assert.equal(findCharacter('the lord', s), null);
  assert.ok(PLAYER_TOOLS.includes('IMPROVISE') && PLAYER_TOOLS.includes('SAY'));
});

test('an incomplete tool call (SEARCH without target) is sent back to the LLM with the validation error and repaired in the same parse', async () => {
  const s = createSkeleton({ maxChars: 8, seed: 2, persona: 'a detective' });
  const c = fakeLLM([
    { intents: [{ tool: 'SEARCH', args: { detail: 'secret magic' } }] },
    { intents: [{ tool: 'SEARCH', args: { target: 'the herbalist shack for secret magic', detail: 'secret magic' } }] }
  ]);
  const res = await parseIntent('I search for the secret magic in the shack.', s, { client: c });
  assert.equal(res.parser, 'llm-repaired');
  assert.equal(res.repairs, 1);
  assert.equal(c.calls.length, 2);
  assert.equal(res.intents[0].tool, 'SEARCH');
  assert.match(res.intents[0].args.target, /secret magic/i);
  const repairMsg = c.calls[1].messages[c.calls[1].messages.length - 1];
  assert.match(repairMsg.content, /SEARCH \(tool SEARCH missing required arg: target\)/);
  assert.equal(c.calls[1].messages.length, 4, 'system, user, assistant (bad), user (repair)');
});

test('an unknown target is rejected with a concrete error and repaired; unresolved targets never execute', async () => {
  const s = createSkeleton({ maxChars: 8, seed: 2, persona: 'a detective' });
  const guard = s.roster.find(id => /guard|captain/i.test(id + ' ' + (s.characters[id].archetype || '')));
  s.characters[guard].location = 'tavern';
  const c = fakeLLM([
    { intents: [{ tool: 'ATTACK', args: { target: 'the guard' } }] },
    { intents: [{ tool: 'ATTACK', args: { target: guard } }] }
  ]);
  const res = await parseIntent('I punch the guard.', s, { client: c });
  assert.equal(res.parser, 'llm-repaired');
  assert.equal(res.intents[0].args.target, guard);
  assert.match(c.calls[1].messages[c.calls[1].messages.length - 1].content, /not a roster character id/);
  // a still-broken answer is not executed: normalizeIntents drops it
  assert.deepEqual(normalizeIntents([{ tool: 'ATTACK', args: { target: 'nobody at all' } }, { tool: 'SAY', args: {} }], s), []);
});

test('without a working LLM the raw words are the fallback action (public SAY), never a keyword guess', async () => {
  const s = createSkeleton({ maxChars: 8, seed: 2, persona: 'a detective' });
  const bad = { async call() { throw new Error('model down'); } };
  const res = await parseIntent('Who the fuck is the killer here?', s, { client: bad });
  assert.equal(res.parser, 'fallback');
  assert.equal(res.intents.length, 1);
  assert.equal(res.intents[0].tool, 'SAY');
  assert.match(res.intents[0].args.text, /killer/);
  const noClient = await parseIntent('I knock out the guard.', s, { client: null });
  assert.equal(noClient.parser, 'fallback');
  assert.equal(noClient.intents[0].tool, 'SAY');
  assert.equal((await parseIntent('   ', s, { client: null })).intents.length, 0);
});
