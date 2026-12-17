'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSkeleton } = require('../engine/world.js');
const { parseRules } = require('../agents/intent.js');

test('intent parser follows movement destination (not origin alias), then hide/search/say', () => {
  const s = createSkeleton({ maxChars: 10, seed: 1, persona: 'a rogue' });
  let intents = parseRules("I slip out of the Gilded Ram and go to the herbalist's shack, where I hide behind the shelves and watch the road.", s);
  assert.equal(intents[0].tool, 'MOVE');
  assert.equal(intents[0].args.to, 'herbalist_shack');
  assert.ok(intents.some(i => i.tool === 'HIDE'));
  intents = parseRules('I go to the village square and search the well.', s);
  assert.deepEqual(intents.map(i => i.tool), ['MOVE', 'SEARCH']);
  assert.equal(intents[0].args.to, 'village_square');
  assert.match(intents[1].args.target, /well/i);
  intents = parseRules('I spread a rumor: Lord Harmon skims the tax silver and buys guards with stolen grain.', s);
  assert.equal(intents[0].tool, 'SHARE_RUMOR');
  assert.match(intents[0].args.text, /^Lord Harmon skims/);
  intents = parseRules('I tell Bram: "Careful, friend."', s);
  assert.equal(intents[0].tool, 'SAY');
  assert.equal(intents[0].args.text, 'Careful, friend.');
});

test('intent parser prefers a character present in the scene over an absent one mentioned later, and ignores generic titles', () => {
  const s = createSkeleton({ maxChars: 8, seed: 2, persona: 'a detective' });
  // player starts in the tavern with Bram and Mira; Lord Harmon is at the castle
  let intents = parseRules("I step up to the bar, ask Bram what he saw last night, and offer to help him keep the Gilded Ram out of the Lord's hands.", s);
  assert.equal(intents[0].tool, 'OFFER');
  assert.equal(intents[0].args.target, 'bram');
  intents = parseRules('I ask Mira about the Lord and the castle.', s);
  assert.equal(intents[0].tool, 'SAY');
  assert.equal(intents[0].args.target, 'mira');
  // absent named character still resolves when nobody present is addressed
  intents = parseRules('I seduce Lady Harmon.', s);
  assert.equal(intents[0].tool, 'SEDUCE');
  assert.equal(intents[0].args.target, 'lady_harmon');
  // a sentence about "the Lord" alone does not become an action aimed at Lord Harmon
  intents = parseRules('I search the bar for clues about the Lord.', s);
  assert.equal(intents[0].tool, 'SEARCH');
});


