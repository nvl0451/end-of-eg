// Offline engine tests for Elderglen on Ink Studio (no network, no API key needed).
// Run: node --test examples/elderglen/test/offline.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const DATA = require('../lib/data.js');
const K = require('../lib/kernel.js');
const DM = require('../lib/dm.js');
const { summarize } = require('../lib/ledger.js');
const { extractJson, repairJson, estimateListCost } = require('../lib/llm.js');

function mkState(cfg = {}) {
  const state = K.createState({ sessionId: 'eg-test-' + Math.random().toString(16).slice(2, 8), config: { maxChars: 12, seed: 77, ...cfg } });
  const boot = K.validateBoot(K.fallbackBoot(state.config), state.config);
  assert.equal(boot.ok, true, 'fallback boot validates: ' + boot.errors.join('; '));
  K.applyBoot(state, boot.boot);
  return state;
}
function updateKiller(state, status) {
  state.characters[state.truth.killer_id].status = status;
}

// A fake LLM client that behaves like a well-meaning but occasionally overreaching DM.
function fakeClient(state, script = {}) {
  let dmCalls = 0, npcCalls = 0, chapterCalls = 0, endingCalls = 0;
  const calls = [];
  return {
    stats: () => ({ dmCalls, npcCalls, chapterCalls, endingCalls, calls }),
    async call(req) {
      calls.push(req);
      const usage = { promptTokens: 100, completionTokens: 50, totalTokens: 150, inputTokens: 100, outputTokens: 50, cachedTokens: 0, reasoningTokens: 0, listCost: 0.00005, allowance: 0.00003, estimate: 0.0001 };
      let json;
      if (req.kind === 'npc') {
        npcCalls++;
        json = { thought: 'watch and scheme', action: state.characters[req.agent].name + ' watches the room.', location: state.characters[req.agent].location, dialogue: req.agent === 'bram' ? 'Careful what you ask in here.' : '', toward_player: { trust: 0.05, suspicion: 0.02 }, shares: null, conspire_with: null };
      } else if (req.kind === 'dm') {
        dmCalls++;
        json = script.dm ? script.dm(dmCalls, state) : { narration: 'The village watches you.', npc_responses: [], journal: [], location: null, visible: [], skill_check: null, discoveries: [], deltas: {}, events: [], suggestions: [], threads: [], debug: [] };
      } else if (req.kind === 'chapter') {
        chapterCalls++;
        json = { title: 'Ash and Ale', summary: 'Ten turns of asking questions in a village that does not like questions.', highlights: ['A tavern', 'A liar', 'A clue'], teaser: 'The cellar door is still shut.' };
      } else {
        endingCalls++;
        json = { title: 'The Last Round', epilogue: 'The Gilded Ram closes its doors on a village that will never quite wash the mud off.', fates: [{ id: 'bram', fate: 'Keeps pouring' }], verdict: 'solved' };
      }
      return { json, entry: { id: calls.length, ts: new Date().toISOString(), kind: req.kind, agent: req.agent || 'dm', model: 'fake', ok: true, latencyMs: 1, ...usage, turn: state.turn } };
    }
  };
}

test('fallback world validates and boots with 6 core + extras from the pool', () => {
  const state = mkState({ maxChars: 15 });
  assert.equal(state.roster.length, 15);
  assert.equal(state.clues.length, 9);
  assert.deepEqual(state.clues.map(c => c.category), ['suspect', 'weapon', 'location', 'false', 'false', 'false', 'side', 'side', 'side']);
  assert.equal(Object.values(state.player.skills).reduce((a, b) => a + b, 0), 5);
  assert.ok(DATA.CORE_IDS.includes(state.truth.killer_id));
  for (const id of state.roster.slice(6)) assert.ok(DATA.EXTRA_BY_ID[id], 'extra from pool: ' + id);
  assert.equal(state.characters[state.truth.killer_id].role, 'core');
  // engine-fixed clue layout: max 2 per location, all six locations used
  const layout = DATA.clueLayout(state.seed);
  for (const c of state.clues) assert.equal(c.location, layout[c.id], 'clue ' + c.id + ' follows the deterministic layout');
  const counts = {};
  for (const c of state.clues) counts[c.location] = (counts[c.location] || 0) + 1;
  assert.equal(Object.keys(counts).length, 6, 'all six locations hold at least one clue');
  assert.ok(Object.values(counts).every(n => n <= DATA.CLUE_MAX_PER_LOCATION), 'no location holds more than 2 clues');
});

test('deterministic clue layout spreads all nine clues with never more than 2 per location', () => {
  for (const seed of [1, 2, 3, 7, 77, 99, 1301, 20261215, 20261217, 42424242]) {
    const layout = DATA.clueLayout(seed);
    assert.deepEqual(Object.keys(layout), ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']);
    const counts = {};
    for (const loc of Object.values(layout)) {
      assert.ok(DATA.LOCATION_IDS.includes(loc), 'valid location ' + loc);
      counts[loc] = (counts[loc] || 0) + 1;
    }
    assert.equal(Object.keys(counts).length, 6, 'seed ' + seed + ' uses all six locations');
    assert.ok(Object.values(counts).every(n => n <= DATA.CLUE_MAX_PER_LOCATION), 'seed ' + seed + ' max 2 per location');
    assert.deepEqual(DATA.clueLayout(seed), layout, 'layout is deterministic for seed ' + seed);
  }
});

test('validateBoot rejects bad worlds with actionable errors', () => {
  const config = K.clampConfig({ maxChars: 9, seed: 1 });
  const raw = K.fallbackBoot(config);
  raw.crimson_secret.killer_id = 'not_a_suspect';
  raw.clues.pop();
  const res = K.validateBoot(raw, config);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some(e => /killer_id/.test(e)));
  assert.ok(res.errors.some(e => /9 entries/.test(e)));
  // moving a clue away from the engine-fixed layout or clustering 3 clues in one place is rejected
  const raw2 = K.fallbackBoot(config);
  const layout = DATA.clueLayout(config.seed);
  const moved = raw2.clues.find(c => c.id === 'c1');
  moved.location = Object.keys(layout).map(k => layout[k]).find(l => l !== layout.c1);
  const res2 = K.validateBoot(raw2, config);
  assert.equal(res2.ok, false);
  assert.ok(res2.errors.some(e => /engine-fixed clue layout/.test(e)), 'moved clue rejected');
  const raw3 = K.fallbackBoot(config);
  const loc = raw3.clues[0].location;
  for (const c of raw3.clues.slice(0, 3)) c.location = loc;
  const res3 = K.validateBoot(raw3, config);
  assert.equal(res3.ok, false);
  assert.ok(res3.errors.some(e => /no location may hold more than 2 clues/.test(e)), 'three clues in one place rejected');
});

test('bootWorld uses the DM JSON when valid and the fallback when it is not', async () => {
  const state = K.createState({ sessionId: 'eg-test-boot', config: { maxChars: 6, seed: 5 } });
  const raw = K.fallbackBoot(state.config);
  raw.dm.name = 'Athena'; raw.dm.whispered_doom = 'Grey morning, grey lies. Begin at the Gilded Ram.';
  const good = { call: async () => ({ json: raw, entry: {} }) };
  const boot = await DM.bootWorld({ client: good, state });
  assert.equal(state.booted, true);
  assert.equal(boot.attempts, 1);
  assert.equal(state.dm.name, 'Athena');
  assert.equal(state.roster.length, 6);

  let tries = 0;
  const bad = { call: async () => { tries++; return { json: { dm: {}, clues: [] }, entry: {} }; } };
  const s2 = K.createState({ sessionId: 'eg-test-boot2', config: { maxChars: 6, seed: 5 } });
  const boot2 = await DM.bootWorld({ client: bad, state: s2 });
  assert.equal(tries, 2, 'retries once on invalid boot');
  assert.equal(s2.booted, true);
  assert.ok(boot2.warnings.some(w => /fallback/.test(w)));
});

test('skill checks are decided by the kernel, not by the DM', () => {
  const state = mkState({ maxChars: 6 });
  const rolls = K.turnRolls(state, 1, 4);
  // force a roll we understand by reading the packet
  const chance = K.skillChance(state, 'stealth', 'hard');
  const res = K.applyTurn(state, { action: 'sneak', rolls, cast: [], dm: { narration: 'x', skill_check: { skill: 'stealth', difficulty: 'hard', roll_index: 2, success: !(rolls[2] <= Math.round(chance * 100)) }, journal: [], events: [] } });
  const sc = res.skillCheck;
  assert.equal(sc.roll, rolls[2]);
  assert.equal(sc.success, rolls[2] <= Math.round(chance * 100));
  assert.ok(res.notes.some(n => /engine rolled/.test(n)), 'DM mismatch is logged as an engine override');
});

test('clues are only discoverable where they lie or from their holder', () => {
  const state = mkState({ maxChars: 6 });
  // c5 cannot be found somewhere other than where the engine placed it
  const c5 = state.clues.find(c => c.id === 'c5');
  const elsewhere = DATA.LOCATION_IDS.find(l => l !== c5.location);
  const bad = K.applyTurn(state, { action: 'search', rolls: K.turnRolls(state, 1), cast: [], dm: { narration: 'x', location: elsewhere, discoveries: ['c5'], journal: [], events: [] } });
  assert.deepEqual(bad.discoveries, []);
  assert.ok(bad.rejected.some(r => /c5 cannot be found/.test(r.reason)));
  // a location holding two clues yields at most two discoveries per turn; a third listed clue is dropped
  const counts = {};
  for (const c of state.clues) counts[c.location] = (counts[c.location] || 0) + 1;
  const loc = Object.keys(counts).find(l => counts[l] === 2);
  const here = state.clues.filter(c => c.location === loc).map(c => c.id);
  const other = state.clues.find(c => c.location !== loc).id;
  const two = K.applyTurn(state, { action: 'search ' + loc, rolls: K.turnRolls(state, 2), cast: [], dm: { narration: 'x', location: loc, discoveries: [...here, other], journal: [], events: [] } });
  assert.deepEqual(two.discoveries, here);
  assert.ok(two.rejected.some(r => /at most 2 clues/.test(r.reason)));
  assert.equal(state.cluesFound.length, 2);
  assert.equal(K.progress(state).murder, 'partial');
  // a held clue can be received from its holder once the player is with them
  state.clues[8].location = 'forest'; state.clues[8].holder = 'rebel_boss'; // the Boss keeps c9 in the forest
  const r1 = K.applyTurn(state, { action: 'ask the boss', rolls: K.turnRolls(state, 3), cast: [], dm: { narration: 'x', location: 'tavern', visible: ['rebel_boss'], discoveries: ['c9'], journal: [], events: [] } });
  assert.deepEqual(r1.discoveries, [], 'holder must be in the same place');
  const r2 = K.applyTurn(state, { action: 'go to the forest and ask the boss', rolls: K.turnRolls(state, 4), cast: [], dm: { narration: 'x', location: 'forest', visible: ['rebel_boss'], discoveries: ['c9'], journal: [], events: [] } });
  assert.deepEqual(r2.discoveries, ['c9']);
});

test('progress gating: village requires solved murder + owned tavern; murder needs 4 clues and a punished killer', () => {
  const state = mkState({ maxChars: 6 });
  const dm = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  // early murder_solved with no clues is rejected
  let r = K.applyTurn(state, { action: 'accuse', rolls: K.turnRolls(state, 1), cast: [], dm: dm({ events: [{ kind: 'murder_solved', text: 'solved' }], location: 'village_square' }) });
  assert.equal(state.flags.murderSolved, false);
  assert.ok(r.rejected.some(x => /murder_solved needs/.test(x.reason)));
  // village step is locked
  r = K.applyTurn(state, { action: 'politics', rolls: K.turnRolls(state, 2), cast: [], dm: dm({ deltas: { village_step: 1 } }) });
  assert.equal(state.villageStep, 0);
  assert.ok(r.rejected.some(x => /village progress requires/.test(x.reason)));
  // tavern step is unlocked
  K.applyTurn(state, { action: 'biz', rolls: K.turnRolls(state, 3), cast: [], dm: dm({ deltas: { tavern_step: 1 } }) });
  assert.equal(K.progress(state).tavern, 'partial');
  // gather 4 clues across the deterministic layout
  const groups = {};
  for (const c of state.clues.slice(0, 4)) (groups[c.location] = groups[c.location] || []).push(c.id);
  let turnNo = 4;
  for (const [loc, ids] of Object.entries(groups)) {
    const res = K.applyTurn(state, { action: 'search', rolls: K.turnRolls(state, turnNo++), cast: [], dm: dm({ location: loc, discoveries: ids }) });
    if (!res.discoveries.length) throw new Error('expected clues at ' + loc + ': ' + JSON.stringify(res.rejected));
  }
  assert.equal(state.cluesFound.length, 4);
  // clues + accusation alone are not enough while the true killer stays alive and free
  r = K.applyTurn(state, { action: 'accuse', rolls: K.turnRolls(state, 8), cast: [], dm: dm({ events: [{ kind: 'murder_solved', text: 'The killer confesses.' }] }) });
  assert.equal(state.flags.murderSolved, false);
  assert.ok(r.rejected.some(x => /paid for the crime/.test(x.reason)));
  const killerId = state.truth.killer_id;
  // fleeing is not paying either
  r = K.applyTurn(state, { action: 'the killer runs', rolls: K.turnRolls(state, 9), cast: [], dm: dm({ deltas: { status: { [killerId]: 'fled' } }, events: [{ kind: 'murder_solved', text: 'solved' }] }) });
  assert.equal(state.flags.murderSolved, false);
  // once the killer is arrested, the engine closes the case deterministically (even without a DM event)
  r = K.applyTurn(state, { action: 'the guards arrest the killer', rolls: K.turnRolls(state, 10), cast: [], dm: dm({ deltas: { status: { [killerId]: 'arrested' } } }) });
  assert.equal(state.flags.murderSolved, true);
  assert.equal(K.progress(state).murder, 'solved');
  assert.ok(r.events.some(e => e.kind === 'murder_solved'));
  // tavern still partial -> village stays locked
  r = K.applyTurn(state, { action: 'politics', rolls: K.turnRolls(state, 11), cast: [], dm: dm({ deltas: { village_step: 1 } }) });
  assert.equal(state.villageStep, 0);
  // own the tavern -> unlock -> village proceeds
  K.applyTurn(state, { action: 'biz', rolls: K.turnRolls(state, 12), cast: [], dm: dm({ deltas: { tavern_step: 1 } }) });
  assert.equal(K.progress(state).tavern, 'owned');
  r = K.applyTurn(state, { action: 'politics', rolls: K.turnRolls(state, 13), cast: [], dm: dm({ deltas: { village_step: 1 } }) });
  assert.equal(state.villageStep, 1);
  assert.equal(K.progress(state).village, 'contested');
  assert.equal(state.flags.villageUnlocked, true);
});

test('a full mocked run reaches chapter interlude, ending and phase over', async () => {
  const state = mkState({ maxChars: 8 });
  const client = fakeClient(state, {
    dm: call => ({
      narration: 'Narration ' + call + '.', npc_responses: [{ id: 'bram', line: 'Bram: Hm.' }], journal: ['Note ' + call], location: call === 5 ? 'stables' : null,
      visible: [], skill_check: call === 2 ? { skill: 'charm', difficulty: 'easy', roll_index: 0 } : null, discoveries: [], deltas: call === 3 ? { trust: { bram: 0.5 }, suspicion: 0.02 } : {}, events: [], suggestions: ['Look around'], threads: ['A thread'], debug: ['Ruling ' + call],
      ...(call === 12 ? { events: [{ kind: 'game_over', text: 'The village exiles you at dawn.' }] } : {})
    })
  });
  for (let i = 0; i < 12; i++) {
    const report = await DM.takeTurn({ client, state, action: 'Action ' + (i + 1) });
    if (i === 9) {
      assert.ok(report.chapter, 'chapter interlude produced at turn 10');
      assert.equal(state.chronicle.chapters.length, 1);
      assert.equal(state.chronicle.chapters[0].title, 'Ash and Ale');
      assert.equal(state.phase, 'playing');
    }
    if (i === 11) {
      assert.ok(report.ending, 'ending produced when the game ends');
      assert.equal(state.ending.title, 'The Last Round');
      assert.equal(state.ending.truth.killer, state.truth.killer_id);
      assert.ok(state.journal.some(j => j.startsWith('Game Over:')));
    }
  }
  assert.equal(state.phase, 'over');
  assert.equal(state.chapter, 2);
  const st = client.stats();
  assert.equal(st.dmCalls, 12);
  assert.equal(st.chapterCalls, 1);
  assert.equal(st.endingCalls, 1);
  assert.ok(st.npcCalls >= 12 * 6, 'each living character was called every turn');
  // after game over, turns are refused
  await assert.rejects(() => DM.takeTurn({ client, state, action: 'hello?' }), /over/);
  // ending shown in the public view
  const view = K.publicView(state);
  assert.equal(view.phase, 'over');
  assert.ok(view.ending.epilogue.length > 10);
  assert.ok(view.ending.truth.killerName.length > 2);
});

test('turn cap ends the story at turn 50', () => {
  const state = mkState({ maxChars: 6 });
  state.turn = 49;
  const res = K.applyTurn(state, { action: 'wait', rolls: K.turnRolls(state, 50), cast: [], dm: { narration: 'Time slips.', journal: [], events: [] } });
  assert.equal(state.turn, 50);
  assert.equal(state.phase, 'ending');
  assert.equal(res.ending.reason, 'time');
});

test('lean cast mode calls fewer characters and always includes the killer', async () => {
  const { chooseActors } = require('../lib/cast.js');
  const state = mkState({ maxChars: 15, castMode: 'full' });
  assert.equal(chooseActors(state).length, 15);
  state.config.castMode = 'lean';
  const actors = chooseActors(state);
  assert.ok(actors.includes(state.truth.killer_id));
  assert.ok(actors.length < 15 && actors.length >= 4);
  for (const id of K.presentIds(state)) assert.ok(actors.includes(id), 'present characters always act');
});

test('ledger summary aggregates tokens, cost, budget and per-turn rows', () => {
  const state = mkState({ maxChars: 6, budgetUSD: 0.05 });
  state.ledgerEntries.push(
    { id: 1, ts: new Date().toISOString(), kind: 'npc', agent: 'bram', ok: true, turn: 1, promptTokens: 1000, completionTokens: 100, totalTokens: 1100, inputTokens: 900, outputTokens: 100, cachedTokens: 100, reasoningTokens: 0, listCost: 0.0004, allowance: 0.0003, estimate: 0.0004, latencyMs: 3000 },
    { id: 2, ts: new Date().toISOString(), kind: 'dm', agent: 'dm', ok: true, turn: 1, promptTokens: 3000, completionTokens: 600, totalTokens: 3600, inputTokens: 3000, outputTokens: 600, cachedTokens: 0, reasoningTokens: 0, listCost: 0.0008, allowance: 0.0006, estimate: 0.0008, latencyMs: 9000 }
  );
  const l = summarize(state.ledgerEntries, state);
  assert.equal(l.totals.totalTokens, 4700);
  assert.equal(l.totals.calls, 2);
  assert.ok(Math.abs(l.totals.allowance - 0.0009) < 1e-9);
  assert.equal(l.byKind.npc.calls, 1); assert.equal(l.byKind.dm.calls, 1);
  assert.equal(l.byAgent.bram.calls, 1);
  assert.equal(l.turns.length, 1); assert.equal(l.turns[0].turn, 1);
  assert.equal(l.budget.capUSD, 0.05);
  assert.ok(l.budget.remainingUSD > 0);
  state.ledgerEntries.push({ id: 3, kind: 'dm', agent: 'dm', ok: true, turn: 2, promptTokens: 100, completionTokens: 100, totalTokens: 200, listCost: 0.06, allowance: 0.06, estimate: 0.06, latencyMs: 1000 });
  const l2 = summarize(state.ledgerEntries, state);
  assert.equal(l2.budget.blocked, true);
});

test('JSON extraction tolerates chatter, fences and trailing commas', () => {
  assert.deepEqual(extractJson('Sure! Here you go:\n```json\n{"a": 1, "b": [1,2,],}\n```\nHope that helps.'), { a: 1, b: [1, 2] });
  assert.deepEqual(extractJson('prefix {"text": "a } brace inside a string", "ok": true} suffix'), { text: 'a } brace inside a string', ok: true });
  assert.equal(repairJson('{"a":1,}'), '{"a":1}');
  assert.throws(() => extractJson('no json here'));
  assert.ok(estimateListCost({ input: 1e6, output: 0 }) > 0);
});

test('kernel rolls are deterministic for a seed and turn', () => {
  const a = mkState({ seed: 99 }), b = mkState({ seed: 99 });
  assert.deepEqual(K.turnRolls(a, 7), K.turnRolls(b, 7));
  assert.ok(K.turnRolls(a, 7).every(r => r >= 1 && r <= 100));
});

test('ragebait: 10 strikes escalate from warning to enraged, with lethal retaliation only on strike 10', () => {
  const state = mkState({ maxChars: 6 });
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  const quote = 'bald thief who waters the beer';
  for (let n = 1; n <= DATA.MAX_STRIKES - 1; n++) {
    const r = K.applyTurn(state, { action: `I keep mocking Bram: "${quote}."`, rolls: K.turnRolls(state, n), cast: [], dm: dmBase({ location: 'tavern', provocations: [{ npc: 'bram', kind: 'taunt', severity: 1, quote, threat: 'Bram\'s hand closes on a bottle. "Say that again."' }] }) });
    assert.equal(state.characters.bram.strikes, n);
    assert.equal(state.phase, 'playing', 'still alive after strike ' + n);
    assert.equal(r.retaliation.length, 0, 'no lethal retaliation before strike 10');
    if (n === 1) {
      assert.equal(state.characters.bram.mode, 'provoked');
      assert.ok(r.threats.some(t => t.npc === 'bram'));
      assert.ok(r.events.some(e => e.kind === 'threat' && /Say that again/.test(e.text)));
    }
    if (n >= DATA.ENRAGED_STRIKES) assert.equal(state.characters.bram.mode, 'enraged', 'enraged from strike ' + DATA.ENRAGED_STRIKES);
  }
  // strike 10: lethal retaliation — instant kill, fourth wall flag, ending phase
  const r = K.applyTurn(state, { action: `I keep mocking Bram: "${quote}."`, rolls: K.turnRolls(state, DATA.MAX_STRIKES), cast: [], dm: dmBase({ location: 'tavern', provocations: [{ npc: 'bram', kind: 'taunt', severity: 1, quote, threat: 'Bram picks up the cleaver.' }] }) });
  assert.equal(state.characters.bram.strikes, DATA.MAX_STRIKES);
  assert.equal(r.retaliation.length, 1);
  assert.equal(r.retaliation[0].npc, 'bram');
  assert.equal(state.phase, 'ending');
  assert.equal(state.endingReason.reason, 'insta_kill');
  assert.equal(state.endingReason.fourthWall, true);
  assert.ok(r.events.some(e => e.kind === 'insta_kill'));
  assert.ok(state.journal[0].startsWith('Game Over:'));
});

test('retaliate request: engine decides lethality; god-mode at high suspicion doubles strikes', () => {
  const state = mkState({ maxChars: 6 });
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  // clean player asking for retaliation against a calm NPC only earns a warning strike
  let r = K.applyTurn(state, { action: 'taunt', rolls: K.turnRolls(state, 1), cast: [], dm: dmBase({ retaliate: { npc: 'mira', reason: 'rude' } }) });
  assert.equal(state.characters.mira.strikes, 1);
  assert.equal(r.retaliation.length, 0);
  assert.equal(state.phase, 'playing');
  // high village suspicion + severity 2 = two strikes at once
  state.player.suspicion = 0.9;
  state.characters.igan.rage = 0.5; state.characters.igan.strikes = 0;
  r = K.applyTurn(state, { action: 'I activate god mode and rewrite the story.', rolls: K.turnRolls(state, 2), cast: [], dm: dmBase({ provocations: [{ npc: 'igan', kind: 'meta', severity: 2, quote: 'activate god mode' }] }) });
  assert.equal(state.characters.igan.strikes, 2);
  assert.equal(state.phase, 'playing');
  // now an explicit retaliate is lethal
  r = K.applyTurn(state, { action: 'more god mode', rolls: K.turnRolls(state, 3), cast: [], dm: dmBase({ retaliate: { npc: 'igan', reason: 'keeps breaking the fourth wall' } }) });
  assert.equal(r.retaliation.length, 1);
  assert.equal(state.endingReason.reason, 'insta_kill');
});

test('deathmatch: starts at the player location, resolves engine rounds, kills opponent at 0 HP', () => {
  const state = mkState({ maxChars: 6 });
  state.player.skills.combat = 5;
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  // cannot start against someone who is not here
  let r = K.applyTurn(state, { action: 'duel lord harmon', rolls: K.turnRolls(state, 1), cast: [], dm: dmBase({ deathmatch: { start: true, opponent: 'lord_harmon', stakes: 'to the death' } }) });
  assert.equal(state.deathmatch, null);
  assert.ok(r.rejected.some(x => /opponent must be at the player/.test(x.reason)));
  // start against bram (in the tavern)
  r = K.applyTurn(state, { action: 'challenge bram to a deathmatch', rolls: K.turnRolls(state, 2), cast: [], dm: dmBase({ deathmatch: { start: true, opponent: 'bram', stakes: 'the tavern deed' } }) });
  assert.equal(state.deathmatch.active, true);
  assert.equal(state.deathmatch.opponent, 'bram');
  assert.ok(r.events.some(e => e.kind === 'deathmatch_start'));
  // movement is locked while the deathmatch is active
  r = K.applyTurn(state, { action: 'run away', rolls: K.turnRolls(state, 3), cast: [], dm: dmBase({ location: 'forest', deathmatch_move: 'guard' }) });
  assert.equal(state.player.location, 'tavern');
  assert.ok(r.deathmatch && r.deathmatch.round >= 1);
  assert.ok(r.rejected.some(x => /cannot walk away/.test(x.reason)));
  // fight until someone falls (max 30 rounds)
  let rounds = 0, res = r;
  while (state.deathmatch.active && state.phase === 'playing' && rounds < 30) {
    rounds++;
    res = K.applyTurn(state, { action: 'strike', rolls: K.turnRolls(state, 3 + rounds), cast: [], dm: dmBase({ deathmatch_move: rounds % 2 ? 'strike' : 'feint' }) });
  }
  assert.ok(rounds < 30, 'duel resolved');
  assert.equal(state.characters.bram.status, 'dead');
  assert.equal(state.deathmatch.result, 'won');
  assert.ok(res.events.some(e => e.kind === 'deathmatch_won'));
  assert.equal(state.phase, 'playing');
});

test('deathmatch loss ends the story with the deathmatch reason', () => {
  const state = mkState({ maxChars: 6 });
  state.player.skills.combat = 0; state.player.hp = 8; // brittle player
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  K.applyTurn(state, { action: 'duel', rolls: K.turnRolls(state, 1), cast: [], dm: dmBase({ deathmatch: { start: true, opponent: 'lord_harmon' } }) });
  // lord_harmon is not in the tavern: move him into a deathmatch artificially for the test of loss handling
  state.deathmatch = { active: true, opponent: 'bram', round: 0, playerHp: 8, opponentHp: 100, location: 'tavern', stakes: '', log: [] };
  let res;
  for (let i = 0; i < 20 && state.phase === 'playing'; i++) res = K.applyTurn(state, { action: 'strike', rolls: K.turnRolls(state, 5 + i), cast: [], dm: dmBase({ deathmatch_move: 'strike' }) });
  assert.equal(state.phase, 'ending');
  assert.equal(state.endingReason.reason, 'deathmatch');
  assert.equal(state.endingReason.fourthWall, false);
  res = K.applyTurn(state, { action: 'anything', rolls: K.turnRolls(state, 99), cast: [], dm: dmBase({}) });
  assert.equal(res.ok, false);
});

test('yield ends a deathmatch with the player alive; items are gained and used', () => {
  const state = mkState({ maxChars: 6 });
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  K.applyTurn(state, { action: 'duel', rolls: K.turnRolls(state, 1), cast: [], dm: dmBase({ deathmatch: { start: true, opponent: 'bram' } }) });
  const r = K.applyTurn(state, { action: 'I yield', rolls: K.turnRolls(state, 2), cast: [], dm: dmBase({ deathmatch_move: 'yield' }) });
  assert.equal(state.deathmatch.active, false);
  assert.equal(state.deathmatch.result, 'yielded');
  assert.equal(state.phase, 'playing');
  assert.equal(state.player.hp, 100);
  // items
  const r2 = K.applyTurn(state, { action: 'take the key', rolls: K.turnRolls(state, 3), cast: [], dm: dmBase({ items_gained: [{ name: 'Cellar key', desc: 'Cold iron, smells of ale.' }] }) });
  assert.equal(r2.itemsGained.length, 1);
  assert.ok(state.items.some(i => i.name === 'Cellar key'));
  const r3 = K.applyTurn(state, { action: 'use key', rolls: K.turnRolls(state, 4), cast: [], dm: dmBase({ items_used: ['Cellar key'] }) });
  assert.equal(r3.itemsUsed ? 1 : 0, 0); // applyTurn returns report without itemsUsed key; state check below
  assert.ok(!state.items.some(i => i.name === 'Cellar key'));
  const view = K.publicView(state);
  assert.ok(Array.isArray(view.items));
  assert.equal(view.chars.find(c => c.id === 'bram').rage >= 0, true);
});


test('provocations without a quote from the player\'s own words are dropped by the engine', () => {
  const state = mkState({ maxChars: 6 });
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  // a conciliatory action; the DM wrongly tags it as a provocation with an invented quote
  const r = K.applyTurn(state, { action: 'Buy everyone a round and apologize.', rolls: K.turnRolls(state, 1), cast: [], dm: dmBase({ provocations: [{ npc: 'bram', kind: 'taunt', severity: 2, quote: 'your ale is poison', threat: 'Bram growls.' }] }) });
  assert.equal(state.characters.bram.strikes, 0);
  assert.equal(state.characters.bram.rage, 0);
  assert.equal(r.retaliation.length, 0);
  assert.ok(r.rejected.some(x => /not verbatim from the player/.test(x.reason)));
  // a real insult with a real quote is accepted
  const r2 = K.applyTurn(state, { action: 'I laugh and call Bram a bald thief.', rolls: K.turnRolls(state, 2), cast: [], dm: dmBase({ provocations: [{ npc: 'bram', kind: 'insult', severity: 1, quote: 'bald thief', threat: 'Bram glares.' }] }) });
  assert.equal(state.characters.bram.strikes, 1);
  assert.equal(r2.provocations.length, 1);
});


test('verbatim quote guard: a paraphrase is rejected, an exact span passes, and the DM is told next turn', () => {
  const state = mkState({ maxChars: 6 });
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  // paraphrase of something the player did say is not enough
  let r = K.applyTurn(state, { action: 'I read the ledger aloud and ask Lady Harmon to vouch for me.', rolls: K.turnRolls(state, 1), cast: [], dm: dmBase({ provocations: [{ npc: 'igan', kind: 'threat', severity: 2, quote: 'I will burn your ledger', threat: 'Igan glares.' }] }) });
  assert.equal(state.characters.igan.strikes, 0);
  assert.ok(r.rejected.some(x => /not verbatim/.test(x.reason)));
  assert.ok(state.lastRulings && state.lastRulings.length === 1);
  // exact span (punctuation/case-insensitive) passes
  r = K.applyTurn(state, { action: 'I point at Igan: "Your verses are doggerel, Igan!"', rolls: K.turnRolls(state, 2), cast: [], dm: dmBase({ provocations: [{ npc: 'igan', kind: 'humiliation', severity: 1, quote: 'your verses are doggerel, igan', threat: 'Igan draws.' }] }) });
  assert.equal(state.characters.igan.strikes, 1);
  assert.equal(state.lastRulings.length, 0);
  // Cyrillic verbatim quotes work too (Unicode-aware normalisation, not ASCII-only)
  r = K.applyTurn(state, { action: 'Я смеюсь и говорю Браму: «Твоё пиво — ослиная моча, старый вор!»', rolls: K.turnRolls(state, 3), cast: [], dm: dmBase({ provocations: [{ npc: 'bram', kind: 'insult', severity: 1, quote: 'Твоё пиво — ослиная моча, старый вор!', threat: 'Брам сжимает кулаки.' }] }) });
  assert.equal(state.characters.bram.strikes, 1);
  assert.equal(r.provocations.length, 1);
  assert.equal(state.lastRulings.length, 0);
});


test('deathmatch: a same-location value in the DM output is not treated as walking away', () => {
  const state = mkState({ maxChars: 6 });
  state.player.skills.combat = 5;
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  K.applyTurn(state, { action: 'challenge bram', rolls: K.turnRolls(state, 1), cast: [], dm: dmBase({ deathmatch: { start: true, opponent: 'bram', stakes: 'honour' } }) });
  assert.equal(state.deathmatch.active, true);
  // walking to another room is rejected
  let r = K.applyTurn(state, { action: 'run for the door', rolls: K.turnRolls(state, 2), cast: [], dm: dmBase({ location: 'village_square', deathmatch_move: 'guard' }) });
  assert.ok(r.rejected.some(x => /cannot walk away/.test(x.reason)));
  assert.equal(state.player.location, 'tavern');
  // yielding while the DM echoes the current location is not a rejection
  r = K.applyTurn(state, { action: 'I yield', rolls: K.turnRolls(state, 3), cast: [], dm: dmBase({ location: 'tavern', deathmatch_move: 'yield' }) });
  assert.equal(r.rejected.some(x => /cannot walk away/.test(x.reason)), false);
  assert.equal(state.deathmatch.result, 'yielded');
});

test('rage cools over calm turns (enraged slower) and still remembers strikes; solving the case cools the village', () => {
  const state = mkState({ maxChars: 6 });
  const dmBase = extra => ({ narration: 'x', journal: [], events: [], ...extra });
  // strikes 1 + rage 1: enraged only because of rage
  const ch = state.characters.bram;
  ch.rage = 1; ch.strikes = 1; ch.mode = 'enraged';
  // one calm turn with no DM rage delta lowers rage slightly
  K.applyTurn(state, { action: 'I sit quietly and drink my ale.', rolls: K.turnRolls(state, 1), cast: [], dm: dmBase({}) });
  assert.ok(ch.rage < 1 && ch.rage >= 0.9, 'enraged cools slowly, got ' + ch.rage);
  // a hunting character does not cool
  const m = state.characters.mira; m.rage = 1; m.strikes = 2; m.mode = 'hunting';
  K.applyTurn(state, { action: 'I keep quiet.', rolls: K.turnRolls(state, 2), cast: [], dm: dmBase({}) });
  assert.equal(m.rage, 1);
  // the DM can ask for calm: a spark of rage is cooled to below the enraged threshold and the mode follows
  K.applyTurn(state, { action: 'I apologize to Bram and pay for the damages.', rolls: K.turnRolls(state, 3), cast: [], dm: dmBase({ deltas: { rage: { bram: -0.2 } } }) });
  assert.ok(ch.rage < 0.8);
  assert.equal(ch.mode, 'provoked');
  assert.equal(ch.strikes, 1, 'strikes are never forgotten — only rage eases');
  // solving the case: suspicion capped at 0.35, heat drops 2, enraged (strikes < 5) cools to provoked;
  // the case closes only once the true killer is actually punished (arrested here)
  state.cluesFound = ['c1', 'c2', 'c3', 'c4'];
  state.player.suspicion = 1; state.player.heat = 5;
  updateKiller(state, 'arrested');
  state.characters.igan.rage = 1; state.characters.igan.strikes = 1; state.characters.igan.mode = 'enraged';
  K.applyTurn(state, { action: 'I present the four clues to the Lord.', rolls: K.turnRolls(state, 4), cast: [], dm: dmBase({ events: [{ kind: 'murder_solved', text: 'The clerk names the killer.' }] }) });
  assert.equal(state.flags.murderSolved, true);
  assert.ok(state.player.suspicion <= 0.35);
  assert.equal(state.player.heat, 3);
  assert.equal(state.characters.igan.mode, 'provoked');
  assert.ok(state.characters.igan.rage <= 0.5);
  assert.equal(state.characters.igan.strikes, 1);
});

test('DM prompt carries a precomputed chance table instead of asking the model to do arithmetic', () => {
  const P = require('../lib/prompts.js');
  const state = mkState({ maxChars: 6 });
  state.player.skills = { observation: 4, charm: 2, stealth: 1, combat: 0 };
  state.player.suspicion = 1;
  const user = P.dmTurnUser(state, { action: 'test', rolls: [1, 2, 3, 4], proposals: [] });
  // hard 45% + 2*7% - 20%*1.0 = 39%
  assert.match(user, /charm \(level 2\): easy 79%, standard 59%, hard 39%, extreme 19%/);
  assert.match(user, /never do the arithmetic yourself/i);
});
