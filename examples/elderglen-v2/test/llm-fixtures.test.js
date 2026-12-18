'use strict';
// M6 #30: recorded-LLM fixtures - deterministic CI coverage with realistic DeepSeek-shaped responses and no key/network.
// Fixtures live in tools/fixtures/llm/*.json and are kept separate from the live smoke/playtest tools.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const W = require('../engine/world.js');
const { playTurn } = require('../engine/turn.js');

const DIR = path.join(__dirname, '..', 'tools', 'fixtures', 'llm');
const load = name => JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8'));

function makeFixtureClient() {
  const start = load('start-55123.json');
  const turns = [load('turn1-55123.json'), load('turn2-55123.json')];
  let turnIndex = -1; let current = null;
  const calls = [];
  return {
    calls,
    beginTurn(i) { turnIndex = i; current = turns[Math.min(i, turns.length - 1)]; },
    async call(req) {
      calls.push(req.kind);
      if (req.kind === 'start') return { json: start };
      if (req.kind === 'character') return { json: (current && current.characters[req.agent]) || { commands: [{ tool: 'WORK', args: { activity: 'about their business' } }], affect_deltas: {} } };
      if (req.kind === 'intent') return { json: (current && current.intent) || { intents: [] } };
      if (req.kind === 'director') return { json: current.director };
      if (req.kind === 'chapter') return { json: { commands: [] } };
      if (req.kind === 'ending') return { json: { commands: [] } };
      return { json: {} };
    }
  };
}

test('recorded-LLM fixtures replay two realistic turns without any key or network: opening, tavern dialogue, move to the herbalist, Elyra reply', async () => {
  const client = makeFixtureClient();
  const s = W.createSkeleton({ maxChars: 6, seed: 55123, persona: 'a disgraced city detective with a sharp eye and a soft spot for lost causes', godEntity: 'Hermes', difficulty: 'standard' });
  s.meta.sessionId = 'fixture-55123';
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  // Start fixture applies through the real Start Agent path
  const { runStartAgent } = require('../agents/start.js');
  const sr = await runStartAgent({ state: s, client });
  assert.ok(!sr.failed);
  assert.match(s.opening, /Gilded Ram/);
  assert.match(s.opening, /herbalist's hearth/);
  // Turn 1: talk in the tavern
  client.beginTurn(0);
  const r1 = await playTurn(s, { action: 'I ask Bram and Mira when they last saw Sister Maude alive.', client });
  assert.equal(r1.ok, true); assert.equal(r1.partial, false);
  assert.match(r1.narration, /Morning light spills thin and grey/);
  const dlg1 = r1.dialogue.map(d => d.id + ':' + d.text).join('\n');
  assert.match(dlg1, /mira:.*heading for the herbalist's/);
  assert.match(dlg1, /bram:.*Maude's dead/);
  assert.equal(r1.view.player.location, 'tavern');
  // Turn 2: walk to the herbalist's shack and ask Elyra
  client.beginTurn(1);
  const r2 = await playTurn(s, { action: "I cross to the herbalist's shack and ask Elyra what Maude came to buy.", client });
  assert.equal(r2.ok, true); assert.equal(r2.partial, false);
  assert.equal(r2.view.player.location, 'herbalist_shack');
  const dlg2 = r2.dialogue.map(d => d.id + ':' + d.text).join('\n');
  assert.match(dlg2, /elyra:.*She came for a tincture/);
  assert.match(r2.narration, /crooked door of the herbalist's shack/);
  // Fixture files are self-describing and never call the network
  assert.ok(client.calls.includes('start') && client.calls.includes('character') && client.calls.includes('director'));
});
