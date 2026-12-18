'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSkeleton } = require('../engine/world.js');
const { parseIntent, normalizeIntents, PLAYER_TOOLS } = require('../agents/intent.js');

function fakeLLM(intents) {
  const calls = [];
  return {
    calls,
    async call(req) { calls.push(req); return { json: typeof intents === 'function' ? intents(req) : { intents }, entry: { kind: 'intent', promptTokens: 10, completionTokens: 5 } }; }
  };
}

test('player intent parsing is LLM-only: the raw action goes to the model, hints are normalized to ids, unknown intents are dropped', async () => {
  const s = createSkeleton({ maxChars: 8, seed: 2, persona: 'a detective' });
  // put a guard in the tavern so the present-target rule can be checked
  const guard = s.roster.find(id => /guard|captain/i.test(id + ' ' + (s.characters[id].archetype || '')));
  assert.ok(guard, 'a guard is in the roster');
  s.characters[guard].location = 'tavern';
  const c = fakeLLM([
    { tool: 'SAY', args: { text: 'Watch your mouth!', target: 'the guard' } },
    { tool: 'ATTACK', args: { target: 'the guard' } },
    { tool: 'SAY', args: { text: 'The Lord is a coward.', target: 'the lord' } },
    { tool: 'NOT_A_TOOL', args: {} }
  ]);
  const res = await parseIntent('I scream at the guard and punch him, and call the Lord a coward.', s, { client: c });
  assert.equal(res.parser, 'llm');
  assert.equal(c.calls.length, 1);
  assert.equal(c.calls[0].kind, 'intent');
  assert.match(c.calls[0].system, /SAY/);
  assert.match(c.calls[0].user, /I scream at the guard and punch him/);
  assert.equal(res.intents.length, 3, 'the invalid tool is dropped: ' + JSON.stringify(res.intents));
  assert.equal(res.intents[0].tool, 'SAY');
  assert.equal(res.intents[0].args.target, guard, 'role alias resolves to the present guard id');
  assert.equal(res.intents[1].tool, 'ATTACK');
  assert.equal(res.intents[1].args.target, guard);
  // role names resolve to ids in the hints ("the lord" -> lord_harmon, even though he is away at the castle)
  assert.equal(res.intents[2].args.target, 'lord_harmon');
  // spoken lines must come from the player's own words: an invented line is replaced with the raw action
  const raw = 'I scream at the guard and punch him, and call the Lord a coward.';
  assert.equal(res.intents[0].args.text, raw);
  // trimming "I say ..." is fine when the trimmed words are literally a substring of the action
  const trimmed = normalizeIntents([{ tool: 'SAY', args: { text: 'Watch your mouth!', target: guard } }], s, 'I say "Watch your mouth!" to the guard.');
  assert.equal(trimmed[0].args.text, 'Watch your mouth!');
  assert.ok(PLAYER_TOOLS.includes('SAY') && PLAYER_TOOLS.includes('ATTACK'));
  // an unresolved target drops the harmful hint instead of executing a bogus action
  assert.deepEqual(normalizeIntents([{ tool: 'ATTACK', args: { target: 'nobody at all' } }, { tool: 'SAY', args: {} }], s), []);
  // typos resolve through the roster ("Kobra" -> "Cobra") when such a character exists
  if (/cobra/i.test(s.characters[guard].name)) assert.equal(normalizeIntents([{ tool: 'ATTACK', args: { target: 'the King Kobra guard' } }], s)[0].args.target, guard);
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
