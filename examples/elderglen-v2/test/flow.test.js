'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSession, playTurn, retryTurn } = require('../engine/turn.js');
const { createSkeleton } = require('../engine/world.js');
const { runCharacterAgents } = require('../agents/character.js');
const { buildRollPacket } = require('../engine/rng.js');

function makeClient(opts = {}) {
  const calls = [];
  const client = {
    calls,
    async call(req) {
      calls.push(req);
      if (req.kind === 'start') {
        const s = typeof opts.start === 'function' ? await opts.start(req) : opts.start;
        return { json: s || { commands: [] } };
      }
      if (req.kind === 'character') {
        const h = opts.characters && opts.characters[req.agent];
        const out = typeof h === 'function' ? await h(req) : h;
        return { json: out || { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} } };
      }
      if (req.kind === 'director') {
        const d = typeof opts.director === 'function' ? await opts.director(req) : opts.director;
        return { json: d || { narration: 'The village holds its breath.', commands: [] } };
      }
      if (req.kind === 'chapter') {
        const c = typeof opts.chapter === 'function' ? await opts.chapter(req) : opts.chapter;
        return { json: c || { commands: [{ tool: 'WRITE_CHAPTER', args: { title: 'A Quiet Chapter', summary: 'The village endured.', highlights: ['Something happened'], teaser: 'More awaits.' } }] } };
      }
      if (req.kind === 'ending') {
        const e = typeof opts.ending === 'function' ? await opts.ending(req) : opts.ending;
        return { json: e || { commands: [] } };
      }
      if (req.kind === 'intent') return { json: { intents: [] } };
      return { json: {} };
    }
  };
  return client;
}

test('start session uses creation tools and keeps deterministic skeleton; full turn = pre-rolls + agents + director + VisualState', async () => {
  const cfg = { maxChars: 10, seed: 31001, godEntity: 'Aphrodite', persona: 'a charming courtier', difficulty: 'forgiving', language: 'English', castMode: 'full', bloodsport: false };
  const startClient = makeClient({ start: { commands: [
    { tool: 'SET_PLAYER_SKILLS', args: { observation: 1, charm: 3, stealth: 1, combat: 0 } },
    { tool: 'SET_OPENING', args: { text: 'Fog clings to the tavern windows.' } }
  ] } });
  const started = await startSession(cfg, { client: startClient });
  const s = started.state;
  assert.equal(started.view.opening, 'Fog clings to the tavern windows.');
  assert.deepEqual(s.player.skills, { observation: 1, charm: 3, stealth: 1, combat: 0 });
  const killer = s.truth.killer_id;
  const locations = s.clues.map(c => c.location);

  const turnClient = makeClient({
    characters: {
      bram: { commands: [{ tool: 'SAY', args: { target: 'player', text: 'Mind your tongue, courtier.' } }], affect_deltas: { trust: 0.1 } }
    },
    director: { narration: 'The tavern falls quiet as the two of you speak.', commands: [
      { tool: 'SET_WEATHER', args: { type: 'storm', intensity: 0.8, duration: 2 } },
      { tool: 'SPAWN_SMOKE', args: { density: 0.6, duration: 2 } }
    ] }
  });
  const res = await playTurn(s, { action: 'I ask Bram about the dead man and promise to help the Ram.', client: turnClient, turnId: 'turn-1' });
  assert.equal(res.turn, 1);
  assert.equal(res.narration, 'The tavern falls quiet as the two of you speak.');
  assert.ok(res.dialogue.some(d => d.text === 'Mind your tongue, courtier.'), 'character SAY is shown verbatim');
  assert.ok(!res.narration.includes('Mind your tongue'), 'Director does not duplicate dialogue in narration');
  assert.equal(s.visual.weather.type, 'storm');
  assert.equal(s.visual.atmosphere.smoke, 0.6);
  assert.equal(res.director.applied.length, 2);
  assert.ok(res.timing.charsMs >= 0 && res.timing.directorMs >= 0 && res.timing.totalMs >= 0);
  assert.ok(turnClient.calls.some(c => c.kind === 'character' && c.agent === 'bram'));
  assert.ok(turnClient.calls.some(c => c.kind === 'director'));
  assert.equal(s.truth.killer_id, killer);
  assert.deepEqual(s.clues.map(c => c.location), locations);
  // pre-rolled packet exists for every actor and was generated before any call
  assert.ok(s.rolls && s.rolls.actors.player && s.rolls.actors.bram);
  // affect delta applied by kernel
  assert.ok(s.characters.bram.affect.trust >= 0.1);
});

test('character agents run in parallel and keep full personal history (no memory_write/amnesia)', async () => {
  const s = createSkeleton({ maxChars: 10, seed: 444, persona: 'a detective', godEntity: 'Athena' });
  s.meta.sessionId = 'eg2-test';
  const rollPacket = buildRollPacket(s.meta.seed, 1, ['player', ...s.roster]);
  let active = 0, maxActive = 0;
  const slowClient = { async call(req) { active++; maxActive = Math.max(maxActive, active); await new Promise(r => setTimeout(r, 40)); active--; return { json: { commands: [{ tool: 'WAIT', args: {} }], affect_deltas: {} } }; } };
  const alive = s.roster.filter(id => s.characters[id].status === 'alive').length;
  const t0 = Date.now();
  const results = await runCharacterAgents({ state: s, rollPacket, turn: 1, client: slowClient });
  const elapsed = Date.now() - t0;
  assert.equal(results.length, alive);
  assert.equal(maxActive, alive, 'all character agents were called concurrently');
  assert.ok(elapsed < 40 * alive * 0.8, 'parallel wall time much less than sequential sum: ' + elapsed + 'ms');
  assert.equal(s.agentSessions.bram.history.length, 1);
  assert.ok(!('memory_write' in (s.agentSessions.bram.history[0] || {})));
  const r2 = await runCharacterAgents({ state: s, rollPacket, turn: 2, client: slowClient });
  assert.equal(s.agentSessions.bram.history.length, 2);
  const probe = makeClient({});
  const s2 = createSkeleton({ maxChars: 10, seed: 445, persona: 'a detective', godEntity: 'Athena' });
  s2.meta.sessionId = 'eg2-test2';
  await runCharacterAgents({ state: s2, rollPacket, turn: 1, client: probe });
  await runCharacterAgents({ state: s2, rollPacket, turn: 2, client: probe });
  const secondBram = probe.calls.filter(c => c.kind === 'character' && c.agent === 'bram')[1];
  assert.match(secondBram.user, /PAST TURN 1/);
  assert.match(secondBram.user, /FULL PERSONAL HISTORY/);
  assert.ok(!/memory_write\s*":/.test(secondBram.system), 'system prompt does not request memory_write');
});

test('guard belief: searched tavern, meets player unexpectedly in the square, says so verbatim; belief updates after sighting', async () => {
  const started = await startSession({ maxChars: 10, seed: 31004, godEntity: 'Hermes', persona: 'a rumour-monger', difficulty: 'standard', castMode: 'full', language: 'English' }, { client: makeClient({}) });
  const s = started.state;
  const guard = s.characters.guard_adder;
  assert.ok(guard, 'guard_adder is in the default 10-char roster');
  guard.location = 'village_square';
  guard.orders = { duty: 'search', assignedBy: 'lord_harmon', target: 'player', reason: 'slandering the Lord', priority: 2 };
  guard.beliefs.playerLastKnown = { location: 'tavern', turn: 1, source: 'witness', confidence: 0.8 };
  guard.searchState = { lastKnownPlayer: guard.beliefs.playerLastKnown, previousBelief: null, searched: ['tavern'], next: 'village_square' };
  s.player.location = 'tavern';
  let guardPrompt = null;
  const turnClient = makeClient({
    characters: {
      guard_adder: req => { guardPrompt = req.user; return { commands: [{ tool: 'SAY', args: { target: 'player', text: 'Вот ты где! А я искал тебя в таверне.' } }], affect_deltas: { anger: 0.2 } }; }
    },
    director: { narration: 'A guard freezes at the edge of the square, then turns toward you.', commands: [] }
  });
  const res = await playTurn(s, { action: 'I go to the village square.', intents: [{ tool: 'MOVE', args: { to: 'village_square' } }], client: turnClient });
  assert.equal(s.player.location, 'village_square');
  assert.ok(guardPrompt, 'guard agent was called');
  assert.match(guardPrompt, /"playerAction":"I go to the village square\."/, 'the raw player action reaches character agents');
  assert.match(guardPrompt, /"previousBelief":\{"location":"tavern"/);
  assert.match(guardPrompt, /"searched":\["tavern"\]/);
  assert.match(guardPrompt, /"presentVisible":\[\{"id":"player"/);
  assert.ok(res.dialogue.some(d => d.id === 'guard_adder' && d.text === 'Вот ты где! А я искал тебя в таверне.'));
  assert.equal(guard.beliefs.playerLastKnown.location, 'village_square');
  assert.ok(guard.searchState.searched.includes('tavern'), 'search history is kept');
  assert.ok(guard.affect.anger > 0);
});

test('chapter boundary runs Chapter Agent and queues a director beat for the next turn', async () => {
  const started = await startSession({ maxChars: 8, seed: 610, godEntity: 'Athena', persona: 'a clerk', difficulty: 'forgiving', castMode: 'full', language: 'English' }, { client: makeClient({}) });
  const s = started.state;
  s.meta.turn = 9;
  const chapterClient = makeClient({
    chapter: { commands: [
      { tool: 'WRITE_CHAPTER', args: { title: 'Smoke and Lies', summary: 'The village closed ranks around its secrets.', highlights: ['A clue surfaced', 'A guard took notice'], teaser: 'The next chapter will cost someone dearly.' } },
      { tool: 'QUEUE_NEXT_BEAT', args: { command: { tool: 'SET_WEATHER', args: { type: 'fog', intensity: 0.8, duration: 3 } } } }
    ] },
    director: { narration: 'The tenth turn closes under watchful eyes.', commands: [] }
  });
  const res = await playTurn(s, { action: 'I wait and listen.', client: chapterClient });
  assert.equal(res.turn, 10);
  assert.ok(res.chapter);
  assert.equal(res.chapter.title, 'Smoke and Lies');
  assert.equal(s.chronicle.chapters.length, 1);
  assert.equal(s.meta.chapter, 2);
  assert.equal(s.queuedBeats.length, 1);
  const res2 = await playTurn(s, { action: 'I wait again.', client: makeClient({ director: { narration: 'Fog rolls into the streets.', commands: [] } }) });
  assert.equal(s.queuedBeats.length, 0);
  assert.equal(s.visual.weather.type, 'fog');
});

test('partial failure (character): successful answers are kept, only the failed agent is retried, no fallback WAIT', async () => {
  const started = await startSession({ maxChars: 8, seed: 710, godEntity: 'Nyx', persona: 'a soldier', difficulty: 'forgiving', castMode: 'full', language: 'English' }, { client: makeClient({}) });
  const s = started.state;
  const badClient = makeClient({
    characters: { bram: () => { throw new Error('gateway exploded'); } }
  });
  const res = await playTurn(s, { action: 'I wait and listen.', client: badClient });
  assert.equal(res.ok, true);
  assert.equal(res.partial, true, 'turn is preserved as partial, not discarded');
  assert.equal(res.pending, true);
  assert.equal(res.retryable, true);
  assert.equal(res.stage, 'characters');
  assert.deepEqual(res.failedCharacters, ['bram']);
  assert.match(res.error, /bram: gateway exploded/);
  assert.equal(res.narration, null, 'no template narration is invented');
  assert.equal(s.meta.turn, 1, 'turn and all successful results are kept');
  assert.deepEqual(Object.keys(s.meta.pendingTurn.failedCharacters), ['bram']);
  assert.equal(s.agentSessions.bram.history.length, 0, 'failed character has no invented history');
  assert.ok(s.agentSessions.mira.history.length === 1, 'successful character history is committed immediately');
  assert.ok(!s.eventLog.some(e => e.turn === 1 && e.actor === 'bram'), 'no WAIT/fallback event was recorded for the failed agent');
  await assert.rejects(() => playTurn(s, { action: 'I try to skip.', client: badClient }), /awaiting retry/i);

  const retryClient = makeClient({ director: { narration: 'The village exhales and moves on.', commands: [] } });
  const done = await retryTurn(s, { client: retryClient });
  assert.equal(done.partial, false);
  assert.equal(done.pending, false);
  assert.equal(done.narration, 'The village exhales and moves on.');
  assert.equal(s.meta.pendingTurn, null);
  const retriedChars = retryClient.calls.filter(c => c.kind === 'character').map(c => c.agent);
  assert.deepEqual(retriedChars, ['bram'], 'only the failed character agent is called again');
  assert.equal(s.agentSessions.bram.history.length, 1);
  assert.equal(s.agentSessions.mira.history.length, 1, 'successful agent was not re-run or duplicated');
  assert.equal(done.turn, 1);
});

test('partial failure (Director): all character results are kept; empty narration is retryable too', async () => {
  const started = await startSession({ maxChars: 8, seed: 711, godEntity: 'Nyx', persona: 'a soldier', difficulty: 'forgiving', castMode: 'full', language: 'English' }, { client: makeClient({}) });
  const s = started.state;
  const charClient = makeClient({
    characters: { bram: { commands: [{ tool: 'SAY', args: { target: 'player', text: 'Keep your voice down, soldier.' } }], affect_deltas: { trust: 0.05 } } },
    director: () => { throw new Error('director timeout'); }
  });
  const res = await playTurn(s, { action: 'I wait and listen.', client: charClient });
  assert.equal(res.partial, true);
  assert.equal(res.stage, 'director');
  assert.deepEqual(res.failedCharacters, []);
  assert.match(res.error, /Director call failed \(no fallback\): director timeout/);
  assert.ok(res.dialogue.some(d => d.id === 'bram' && d.text === 'Keep your voice down, soldier.'), 'character dialogue survives a Director failure');
  assert.equal(s.agentSessions.bram.history.length, 1);
  assert.equal(s.agentSessions.bram.history[0].commands[0].tool, 'SAY');
  assert.equal(s.meta.turn, 1);

  const emptyClient = makeClient({ director: { narration: '   ', commands: [] } });
  const still = await retryTurn(s, { client: emptyClient });
  assert.equal(still.partial, true);
  assert.equal(still.stage, 'director');
  assert.match(still.error, /narration is empty/);
  assert.equal(emptyClient.calls.filter(c => c.kind === 'character').length, 0, 'characters are not re-run when only the Director failed');
  assert.equal(s.agentSessions.bram.history.length, 1, 'no duplicate history entry');

  const good = makeClient({ director: { narration: 'Dawn light climbs the tavern wall.', commands: [] } });
  const done = await retryTurn(s, { client: good });
  assert.equal(done.partial, false);
  assert.equal(done.narration, 'Dawn light climbs the tavern wall.');
  assert.equal(done.turn, 1);
  assert.equal(s.meta.pendingTurn, null);
  assert.deepEqual(good.calls.filter(c => c.kind === 'character'), [], 'retry after Director failure only calls the Director');
  assert.equal(s.agentSessions.bram.history.length, 1);
});

test('ending agent cannot contradict engine facts: verdict downgraded, impossible fate replaced, scene staged', async () => {
  const started = await startSession({ maxChars: 8, seed: 611, godEntity: 'Nyx', persona: 'a soldier', difficulty: 'forgiving', castMode: 'full', language: 'English' }, { client: makeClient({}) });
  const s = started.state;
  s.meta.turn = 49;
  s.characters.bram.status = 'dead';
  const endingClient = makeClient({
    director: { narration: 'Fifty turns weigh on the village.', commands: [] },
    ending: { commands: [
      { tool: 'SET_VERDICT', args: { verdict: 'solved' } },
      { tool: 'SET_FATE', args: { npc: 'bram', fate: 'Bram lives freely and rules the village.' } },
      { tool: 'WRITE_EPILOGUE', args: { title: 'The Dust Settles', paragraphs: ['The square emptied.', 'Elderglen remembered.'] } },
      { tool: 'STAGE_ENDING_SCENE', args: { weather: { type: 'storm', intensity: 0.8 }, lighting: { ambient: 0.25 }, colorGrade: 'ash' } }
    ] }
  });
  const res = await playTurn(s, { action: 'I wait for the dawn.', client: endingClient });
  assert.equal(res.turn, 50);
  assert.ok(res.ending);
  assert.equal(s.meta.phase, 'over');
  assert.notEqual(res.ending.verdict, 'solved', 'solved verdict downgraded when the murder is not solved');
  assert.equal(res.ending.verdict, 'unsolved');
  const bramFate = res.ending.fates.find(f => f.id === 'bram');
  assert.ok(bramFate && !/lives freely/i.test(bramFate.fate), 'inconsistent fate replaced by kernel fallback');
  assert.equal(res.ending.title, 'The Dust Settles');
  assert.match(res.ending.epilogue, /square emptied/);
  assert.equal(s.visual.weather.type, 'storm');
  assert.equal(s.visual.colorGrade, 'ash');
});
