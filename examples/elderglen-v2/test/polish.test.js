'use strict';
// M6 polish tests: LLM memory compaction, live percepts in Turn-Mind observations, usage accounting,
// Start Agent extras normalisation, Director living-guard hints, adapter turn reactions.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const { playTurn } = require('../engine/turn.js');
const { buildObservation, buildCharacterContext, historyTextFor, SYSTEM_CHARACTER } = require('../agents/character.js');
const { buildDirectorContext, SYSTEM_DIRECTOR } = require('../agents/director.js');
const { runStartAgent, SYSTEM_START } = require('../agents/start.js');
const { buildRollPacket } = require('../engine/rng.js');

function mk(seed = 12345, cfg = {}) { return W.createSkeleton({ maxChars: 6, seed, persona: 'a detective', godEntity: 'Hermes', difficulty: 'standard', ...cfg }); }
function fakeClient(handler) { const calls = []; return { calls, async call(req) { calls.push(req); return handler(req, calls.length); } }; }
const usageEntry = (kind, inT, outT) => ({ kind, promptTokens: inT, completionTokens: outT, totalTokens: inT + outT, cachedTokens: kind === 'director' ? 40 : 0, latencyMs: 100, estimate: 0.0001 });

test('character memory compaction: older turns become condensed archive entries, recent turns stay verbatim, full history retained', async () => {
  const s = mk(12345);
  const client = fakeClient((req) => {
    if (req.kind === 'character') return { json: { commands: [{ tool: 'WORK', args: { activity: 'watching the door ' + (req.agent || '') } }], affect_deltas: {} }, entry: usageEntry('character', 1000, 50) };
    if (req.kind === 'director') return { json: { narration: 'The taproom hums with quiet suspicion.', commands: [] }, entry: usageEntry('director', 500, 80) };
    return { json: {} };
  });
  for (let t = 1; t <= 4; t++) {
    const r = await playTurn(s, { action: 'look', intents: [{ tool: 'LOOK', args: { target: 'the room' } }], client });
    assert.equal(r.ok, true); assert.equal(r.partial, false, 'turn ' + t);
  }
  const bram = s.characters.bram;
  assert.equal(s.agentSessions.bram.history.length, 4, 'full history retained in state');
  const prompt = historyTextFor(s, bram);
  assert.match(prompt, /PAST TURN 1: \{"archived":true,"summary":/);
  assert.match(prompt, /PAST TURN 2: \{/); assert.ok(!/PAST TURN 2: \{"archived"/.test(prompt), 'recent turns verbatim');
  assert.match(prompt, /did WORK/); assert.match(prompt, /result WORK ok/);
  // naive full-history stringify must be larger than the compact prompt
  const naive = s.agentSessions.bram.history.map(h => `PAST TURN ${h.turn}: ${JSON.stringify(h)}`).join('\n');
  assert.ok(prompt.length < naive.length, 'archive prompt smaller than full: ' + prompt.length + ' vs ' + naive.length);
  const ctx = buildCharacterContext(s, bram, buildRollPacket(s.meta.seed, 5, ['player', ...s.roster]), 5, []);
  assert.match(ctx.user, /FULL PERSONAL HISTORY/);
  assert.match(ctx.user, /PAST TURN 1: \{"archived"/);
  const sys = SYSTEM_CHARACTER(s, bram);
  assert.match(sys, /Older turns are kept as condensed archive entries/);
  assert.match(sys, /no amnesia/i);
});

test('live mind events reach Turn-Mind observations as LIVE_* newEvents and scene venue/activeScene role', () => {
  const s = mk(12345);
  s.live.liveLog.push({ id: 'live_1', seq: 1, beatId: 'b1', turn: 0, actorId: 'mira', actor: 'mira', tool: 'SAY', text: 'Mira says: "The cellar is locked."', summary: 'Mira says: "The cellar is locked."', targets: ['player'], location: 'tavern', consumedByTurn: null });
  const rp = buildRollPacket(s.meta.seed, 1, ['player', ...s.roster]);
  const obs = buildObservation(s, s.characters.bram, rp, 1, {});
  assert.ok(obs.scene.newEvents.some(e => e.type === 'LIVE_SAY' && e.live === true && /cellar is locked/.test(e.payload.text)), 'live SAY visible to present NPC');
  assert.equal(obs.scene.venue, 'tavern');
  assert.equal(obs.scene.activeScene, null);
  const { executeDirectorTool } = require('../engine/commit.js');
  executeDirectorTool(s, 'OPEN_SCENE', { sceneId: 'trial', location: 'tavern', participants: ['player', 'bram'], params: { roleHints: { bram: 'witness' } } });
  const obs2 = buildObservation(s, s.characters.bram, rp, 1, {});
  assert.equal(obs2.scene.activeScene.sceneId, 'trial'); assert.equal(obs2.scene.activeScene.role, 'witness');
  // consumed live events disappear from the next observation
  s.live.liveLog[0].consumedByTurn = 1;
  const obs3 = buildObservation(s, s.characters.bram, rp, 2, {});
  assert.ok(!obs3.scene.newEvents.some(e => e.type === 'LIVE_SAY'), 'consumed live beat no longer repeated');
});

test('usage accounting: per-turn usage, totals and byKind are recorded from LLM entries (characters + director)', async () => {
  const s = mk(12345);
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  const client = fakeClient((req) => {
    if (req.kind === 'character') return { json: { commands: [{ tool: 'WORK', args: { activity: 'tending' } }], affect_deltas: {} }, entry: usageEntry('character', 1000, 50) };
    if (req.kind === 'director') return { json: { narration: 'The village watches.', commands: [] }, entry: usageEntry('director', 600, 90) };
    return { json: {} };
  });
  const r = await playTurn(s, { action: 'look', intents: [{ tool: 'LOOK', args: { target: 'the room' } }], client });
  assert.equal(r.ok, true);
  assert.ok(r.usage && r.timing && r.timing.usage === r.usage, 'usage on response + timing');
  assert.equal(r.usage.calls, s.roster.length + 1, 'every character + director counted');
  assert.equal(r.usage.byKind.character.calls, s.roster.length);
  assert.equal(r.usage.byKind.director.calls, 1);
  assert.equal(r.usage.promptTokens, s.roster.length * 1000 + 600);
  assert.equal(r.usage.completionTokens, s.roster.length * 50 + 90);
  assert.equal(r.usage.cachedTokens, 40);
  assert.ok(r.usageTotals && r.usageTotals.calls === r.usage.calls);
  assert.equal(s.meta.usage.calls, s.roster.length + 1);
});

test('Start Agent prompt requires the extras array and tolerates alternative extras keys; usage entry recorded', async () => {
  const s = mk(777, { maxChars: 8 });
  const fake = fakeClient((req) => ({ json: { commands: [{ tool: 'SELECT_EXTRAS', args: { picks: [{ id: 'guard_cobra', location: 'village_square', disposition: 'hostile', agenda: 'find a culprit', secret: 'owes a debt' }, { id: 'spy_black', location: 'village_square' }] } }, { tool: 'SET_OPENING', args: { text: 'Rain on the roof.' } }] }, entry: usageEntry('start', 800, 120) }));
  const res = await runStartAgent({ state: s, client: fake });
  assert.ok(s.roster.includes('guard_cobra'), 'alt extras key normalised and applied');
  assert.ok(res.applied.includes('SELECT_EXTRAS'));
  assert.ok(!res.rejected.some(r => /extras/.test(String(r.reason || ''))), 'no missing extras rejection');
  assert.ok(res.entry && res.entry.promptTokens === 800);
  const sys = SYSTEM_START(s.config);
  assert.match(sys, /the key MUST be "extras"/);
  assert.match(sys, /never omit the extras array/i);
  // when the cast needs no extras (maxChars 6) a noisy SELECT_EXTRAS call is dropped silently, no rejection noise
  const s0 = mk(778, { maxChars: 6 });
  s0.bootExtraPool = [{ id: 'guard_cobra', name: 'Guard Cobra', archetype: 'guard', location: 'village_square' }];
  const res0 = await runStartAgent({ state: s0, client: fakeClient(() => ({ json: { commands: [{ tool: 'SELECT_EXTRAS', args: {} }, { tool: 'SET_OPENING', args: { text: 'Fog.' } }] } })) });
  assert.ok(!res0.rejected.some(r => /SELECT_EXTRAS/.test(String(r.tool || ''))), 'no SELECT_EXTRAS rejection noise at maxChars 6');
  assert.ok(res0.applied.includes('SET_OPENING'));
});

test('Director hints: guardsAlive/validOrders in context and constraints in the system prompt', () => {
  const s = mk(12345, { maxChars: 8 });
  const ctx = buildDirectorContext(s, { turn: 1, intents: [], playerResults: [], characterResults: [], events: [], dialogue: [] });
  assert.ok(Array.isArray(ctx.validOrders) && ctx.validOrders.includes('search') && ctx.validOrders.includes('none'));
  assert.ok(Array.isArray(ctx.guardsAlive));
  assert.ok(Array.isArray(ctx.rosterAlive) && ctx.rosterAlive.length === s.roster.length);
  // guardsAlive only lists living harmon guards from the roster
  for (const g of ctx.guardsAlive) assert.ok(/guard|adder|viper|cobra|mamba/i.test(g.id + ' ' + (s.characters[g.id].archetype || '')));
  const sys = SYSTEM_DIRECTOR(s);
  assert.match(sys, /guardsAlive/); assert.match(sys, /validOrders/); assert.match(sys, /DISPATCH_PATROL/);
  assert.match(sys, /SET_VENUE fight_club only when canSetFightClub is true/);
});

test('intent rules: a later destination clause wins over an earlier one ("walk out into the square and make my way to the herbalist\'s shack")', () => {
  const { parseRules } = require('../agents/intent.js');
  const s = mk(12345);
  const intents = parseRules("I thank Mira and walk out into the square, then make my way to the herbalist's shack to ask Elyra about Maude", s);
  const move = intents.find(i => i.tool === 'MOVE');
  assert.ok(move, 'MOVE intent parsed');
  assert.equal(move.args.to, 'herbalist_shack');
  // a named target right after the verb wins over an earlier mentioned bystander
  let p = parseRules('When Bram turns to the till, I slide two coins across the table to tip Mira and ask her what she saw.', s);
  assert.equal(p[0].tool, 'STORY_SOCIAL'); assert.equal(p[0].args.target, 'mira'); assert.equal(p[0].args.act, 'pay'); assert.equal(p[0].args.coins, 2);
  const back = parseRules('go into the tavern and then to the stables to look around', s);
  assert.equal(back.find(i => i.tool === 'MOVE').args.to, 'stables');
});

test('day clock wraps at dawn max instead of pinning the world in endless night (real-playtest fix)', () => {
  const { processTurnStart } = require('../engine/turn.js');
  const s = mk(12345);
  s.clocks.dawn.value = s.clocks.dawn.max;
  s.visual.timeOfDay = 'night';
  s.characters.elyra.location = 'forest';
  processTurnStart(s, 12);
  assert.equal(s.clocks.dawn.value, 0, 'clock wraps to a new day');
  assert.equal(s.visual.timeOfDay, 'morning');
  assert.equal(s.characters.elyra.location, 'herbalist_shack', 'Elyra returns to her daytime routine (shack is reachable again)');
});

test('systemic playtest fixes: killer goal masked in public view, site matches story case, Director cannot advance dawn, wait until daylight stays day', () => {
  const { publicView } = require('../engine/world.js');
  const { fallbackChapter } = require('../agents/chapter.js');
  const { executeDirectorTool, executeTool } = require('../engine/commit.js');
  const { parseRules } = require('../agents/intent.js');
  const s = mk(55123, { maxChars: 6 });
  const killer = s.truth.killer_id;
  s.characters[killer].personalGoal.text = 'Keep the village silent and bury the truth of what I sold her.';
  let view = publicView(s);
  const kg = view.characters.find(c => c.id === killer).personalGoal.text;
  assert.ok(kg.length > 5 && !/bury the truth/i.test(kg), 'killer goal masked');
  assert.ok(!/Guarded/i.test(kg), 'no unique guarded marker that would single out the killer');
  assert.ok(!view.characters.some(c => /bury the truth of what I sold her/i.test(c.personalGoal.text)), 'killer goal never leaks');
  assert.equal(view.characters.find(c => c.id !== killer).personalGoal.text, s.characters[s.roster.find(id => id !== killer)].personalGoal.text, 'other goals untouched');
  // still intact internally for plans/spoiler-free engine
  assert.match(s.characters[killer].personalGoal.text, /bury the truth/i);
  s.meta.phase = 'over';
  assert.equal(publicView(s).characters.find(c => c.id === killer).personalGoal.text, s.characters[killer].personalGoal.text, 'revealed after the case ends');
  // opening/site sync: truth.found_at equals story case murder site, Start prompt and chapter fallback use it
  s.meta.phase = 'playing';
  assert.equal(s.truth.mask.found_at, s.case.murder.placeLabel, 'truth found_at matches case site');
  assert.match(s.threads[0].text, new RegExp(s.case.murder.placeLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  const sys = SYSTEM_START(s.config, { foundAt: s.truth.mask.found_at });
  assert.ok(sys.includes('The body was found at ' + s.case.murder.placeLabel));
  const ch = fallbackChapter(s, 1, { characters: [], cluesFound: [], events: [] });
  assert.ok(ch.title.length <= 48, 'chapter title compact: ' + ch.title);
  assert.ok(!/Square/.test(ch.title) || /square/i.test(s.case.murder.placeLabel), 'chapter title follows the real site: ' + ch.title);
  // Director never sees/advances dawn
  const { buildDirectorContext } = require('../agents/director.js');
  const ctx = buildDirectorContext(s, { turn: 1, intents: [], playerResults: [], characterResults: [], events: [], dialogue: [] });
  assert.ok(!ctx.validClocks.includes('dawn'), 'dawn hidden from Director validClocks');
  assert.ok(ctx.validClocks.includes('lord_patience'));
  const rejected = executeDirectorTool(s, 'ADVANCE_CLOCK', { clock: 'dawn' });
  assert.equal(rejected.ok, false); assert.match(rejected.rejected, /day clock advances on its own/);
  // wait semantics
  s.visual.timeOfDay = 'morning'; s.story.time = 'day'; s.clocks.dawn.value = 3;
  const w = executeTool(s, 'player', 'STORY_ERRAND', { kind: 'wait', until: 'day' }, { rollPacket: buildRollPacket(s.meta.seed, 1, ['player', ...s.roster]), used: {} });
  assert.equal(w.ok, true); assert.equal(s.story.time, 'day'); assert.equal(s.clocks.dawn.value, 0, 'wait for daylight resets day clock');
  const w2 = executeTool(s, 'player', 'STORY_ERRAND', { kind: 'wait' }, { rollPacket: buildRollPacket(s.meta.seed, 2, ['player', ...s.roster]), used: {} });
  assert.equal(w2.ok, true); assert.equal(s.story.time, 'night'); assert.equal(s.clocks.dawn.value, 8, 'wait flips to night and sets clock');
  const intents = parseRules('I wait for daylight by the door', s);
  assert.equal(intents[0].tool, 'STORY_ERRAND'); assert.equal(intents[0].args.until, 'day');
  const intents2 = parseRules('I wait by the fire until night falls', s);
  assert.equal(intents2[0].tool, 'STORY_ERRAND'); assert.equal(intents2[0].args.until, 'night');
});

test('living adapter reacts to kernel turns: dialogue -> body speech percept + gesture, ACCUSE/CONFESSION/OMEN events reach the body once', () => {
  delete require.cache[require.resolve('../public/scene/living-adapter.js')];
  delete globalThis.EGLivingAdapter;
  require('../public/scene/living-adapter.js');
  const A = globalThis.EGLivingAdapter;
  const stimuli = [], overlays = [];
  const fakeSim = {
    actors: new Map([['mira', { id: 'mira', active: true, outside: false, dead: false, x: 0, z: 0 }], ['bram', { id: 'bram', active: true, outside: false, dead: false, x: 1, z: 0 }]]),
    stimulus(s) { stimuli.push(s); }, setActorActive() { return true; }, perform() { return { ok: true }; }, observeForMind() { return { availableActions: [], scene: { anchors: [] } }; }
  };
  globalThis.EGTavernStage = {
    debug: () => ({ game: { tavern: true }, fps: 60 }), sim: () => fakeSim,
    describeActions: () => [{ id: 'talk' }, { id: 'shrug' }, { id: 'nod' }, { id: 'idle_look' }, { id: 'cheer' }],
    simPlayOverlay: (id, action, dur) => { overlays.push(id + ':' + action); return true; },
    simDigest: () => null
  };
  try {
    const view = { player: { location: 'tavern' }, characters: [{ id: 'mira', status: 'alive', location: 'tavern', hp: 40, maxHp: 100, affect: { fear: 0.3 } }] };
    A.reactTurn({
      view,
      dialogue: [{ id: 'mira', name: 'Mira', text: 'Evening. Speak your business.', target: 'player', volume: 'public' }],
      events: [
        { id: 'ev_acc', type: 'ACCUSE', actor: 'player', targets: ['mira'], payload: { target: 'mira' } },
        { id: 'ev_conf', type: 'CONFESSION', actor: 'bram', payload: { text: 'I killed them.' } },
        { id: 'ev_omen', type: 'OMEN_READ', actor: 'player', payload: { place: 'the village square', fragment: 'A cold spot lingers.' } },
        { id: 'ev_att', type: 'ATTACK', actor: 'mira', payload: { target: 'bram' } }
      ],
      liveEvents: []
    });
    assert.ok(stimuli.some(s => s.type === 'say' && s.actor === 'mira' && /Speak your business/.test(s.text)), 'dialogue becomes body speech stimulus (live minds hear it)');
    assert.ok(overlays.includes('mira:talk'), 'speaker gestures');
    assert.ok(stimuli.some(s => s.type === 'percept' && /accused/i.test(s.text)), 'accusation percept');
    assert.ok(stimuli.some(s => s.type === 'percept' && /confession/i.test(s.text)), 'confession percept');
    assert.ok(overlays.some(o => /nod/.test(o)), 'listeners nod on confession');
    assert.ok(stimuli.some(s => s.type === 'percept' && /omen|cold spot/i.test(s.text)), 'omen percept');
    assert.ok(stimuli.some(s => s.type === 'impact'), 'violence impact stimulus');
    assert.ok(A._state.seenEvents.ev_conf, 'events remembered to avoid duplicate reactions');
    const countBefore = stimuli.length;
    A.reactTurn({ view, dialogue: [], events: [{ id: 'ev_conf', type: 'CONFESSION', actor: 'bram', payload: { text: 'I killed them.' } }] });
    assert.equal(stimuli.length, countBefore, 'same event id is not replayed twice');
  } finally { delete globalThis.EGTavernStage; delete globalThis.EGLivingAdapter; }
});
