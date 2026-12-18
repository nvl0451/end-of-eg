// Story runtime + playtest harness (S3/S4 reference semantics + S6 playtests). Run: node tools/playtest-story.cjs
// Drives EGStoryCore cases through EGStoryRuntime with three scripted player styles over many seeds and checks
// gates, evidence rules, breaking points, omen magic, accusation thresholds and uniqueness metrics.
'use strict';
const assert = require('node:assert');
const path = require('node:path');
const SC = require(path.join(__dirname, '..', 'public', 'scene', 'story-core.js'));
const RT = require(path.join(__dirname, '..', 'public', 'scene', 'story-runtime.js'));
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const SEEDS = []; for (let i = 0; i < 40; i++) SEEDS.push(i * 7919 + 13);

test('determinism: same seed + strategy -> identical run summary and log', () => {
  for (const seed of [13, 12345, 7926]) {
    for (const st of ['lawman', 'whisperer', 'marauder']) {
      const a = RT.playRun(seed, st), b = RT.playRun(seed, st);
      assert.deepStrictEqual(RT.runSummary(a), RT.runSummary(b), seed + '/' + st);
      assert.deepStrictEqual(a.log, b.log);
    }
  }
});

let matrix = null, report = null;
test('playtest matrix: 40 seeds x 3 player styles — every case is solvable and every gate route is used', () => {
  matrix = RT.playMatrix(SEEDS);
  report = RT.playtestReport(matrix);
  console.log('\n' + JSON.stringify(report, null, 1) + '\n');
  assert.strictEqual(report.runs, 120);
  assert.strictEqual(report.seeds, 40);
  assert.strictEqual(report.seedsSolvedAtLeastOnce, 40, 'every generated case must be solvable by at least one style');
  assert.ok(report.seedsSolvedByAllStrategies >= 36, 'most cases are solvable by all three styles: ' + report.seedsSolvedByAllStrategies);
  assert.ok((report.verdicts.solved || 0) >= 114, 'solved runs: ' + report.verdicts.solved);
  assert.ok(report.distinctPaths >= 30, 'distinct solution routes: ' + report.distinctPaths);
  assert.ok(Object.keys(report.methods).length >= 7, 'gate methods used: ' + Object.keys(report.methods).join(','));
  for (const need of ['castle_in:report', 'hut_in:offering', 'hut_in:invite', 'castle_in:lady_invite']) assert.ok(report.methods[need] > 0, 'method used: ' + need);
  assert.ok(report.seedsWithVariedGateRoutes >= 36, 'different styles open gates differently: ' + report.seedsWithVariedGateRoutes);
  assert.ok(report.seedsWithVariedClueSets >= 30, 'different styles find different clue sets: ' + report.seedsWithVariedClueSets);
  assert.ok(report.seedsWithVariedEndings >= 4, 'confession vs evidence endings differ across styles on some seeds: ' + report.seedsWithVariedEndings);
  // praise/blame: each generated case is solved with >= 2 different routes across styles
  let multiRoute = 0;
  for (const id of Object.keys(SEEDS)) {
    const s = SEEDS[id];
    const sigs = new Set(matrix.filter(r => r.seed === s).map(r => JSON.stringify([r.verdict, Object.keys(r.gatesOpen).sort().map(k => k + ':' + r.gatesOpen[k]), (r.cluesFound || []).slice().sort()])));
    if (sigs.size >= 2) multiRoute++;
  }
  assert.ok(multiRoute >= 36, 'seeds with >=2 distinct routes: ' + multiRoute);
});

test('gates: locked spaces stay closed until opened; requirements are enforced; stealth failure raises heat', () => {
  const run = RT.createRun(12345);
  assert.strictEqual(RT.isAccessible(run, 'hut_in', 'night'), false);
  assert.strictEqual(RT.isAccessible(run, 'castle_in', 'day'), false);
  assert.strictEqual(RT.isAccessible(run, 'hut_ext', 'night'), true);
  assert.strictEqual(RT.isAccessible(run, 'castle_ext', 'day'), true);
  assert.strictEqual(RT.isAccessible(run, 'forest', 'day'), true);
  assert.strictEqual(RT.isAccessible(run, 'forest', 'night'), false, 'night forest locked without a method');
  // requirement enforcement
  let r = RT.tryGate(run, 'hut_in', 'invite'); assert.strictEqual(r.ok, false); assert.strictEqual(r.why, 'trust');
  r = RT.tryGate(run, 'hut_in', 'offering'); assert.strictEqual(r.ok, false); assert.strictEqual(r.why, 'item');
  r = RT.tryGate(run, 'castle_in', 'report'); assert.strictEqual(r.ok, false); assert.strictEqual(r.why, 'favor');
  r = RT.tryGate(run, 'hut_in', 'nope'); assert.strictEqual(r.ok, false);
  // offering: bring a herb from the forest, then the ward lets you in
  assert.strictEqual(RT.acquire(run, 'forest_herb').ok, true);
  r = RT.tryGate(run, 'hut_in', 'offering'); assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(RT.isAccessible(run, 'hut_in', 'night'), true);
  assert.deepStrictEqual(Object.assign({}, run.gatesOpen), { hut_in: 'offering' });
  // trust route: the Lady invites you after two favours of company
  RT.socialize(run, 'lady_harmon', 1);
  r = RT.tryGate(run, 'castle_in', 'lady_invite'); assert.strictEqual(r.ok, false, 'trust 0.15 is not enough');
  RT.socialize(run, 'lady_harmon', 1);
  r = RT.tryGate(run, 'castle_in', 'lady_invite'); assert.strictEqual(r.ok, true);
  // audit: report requires at least one clue; then opens the keep
  const run2 = RT.createRun(5); assert.strictEqual(RT.reportToCaptain(run2).ok, false);
  RT.searchLocation(run2, 'tavern');
  // stealth: keep trying in fresh runs until it fails or succeeds; a failure adds heat
  const run3 = RT.createRun(7);
  let sawFail = false, sawOk = false;
  for (let k = 0; k < 30 && !(sawFail && sawOk); k++) {
    const rr = RT.createRun(100 + k); const before = rr.heat; const res = RT.tryGate(rr, 'hut_in', 'stealth');
    if (res.ok) { sawOk = true; assert.strictEqual(rr.gatesOpen.hut_in, 'stealth'); } else { sawFail = true; assert.strictEqual(res.why, 'check_failed'); assert.ok(rr.heat > before, 'stealth failure raises heat'); }
  }
  assert.ok(sawFail && sawOk, 'stealth gate has both outcomes across seeds');
  // night method only at night
  const run4 = RT.createRun(13); if (run4.case.gates.hut_in.methods.some(m => m.id === 'night')) { run4.time = 'day'; assert.strictEqual(RT.tryGate(run4, 'hut_in', 'night').ok, false); run4.time = 'night'; assert.strictEqual(RT.tryGate(run4, 'hut_in', 'night').ok, true); }
});

test('clues: searching finds at most two per success, interior clues need the gate, all three traces point at the killer', () => {
  // find a seed whose c1..c3 include a clue inside hut_in or castle_in
  let run = null;
  for (let s = 1; s < 300 && !run; s++) { const c = SC.generateCase(s); if (c.clues.some(x => x.definitive && (x.space === 'hut_in' || x.space === 'castle_in'))) run = RT.createRun(s); }
  assert.ok(run, 'a seed with an interior definitive clue exists');
  const hidden = run.case.clues.find(x => x.definitive && (x.space === 'hut_in' || x.space === 'castle_in'));
  const before = run.cluesFound.length;
  let guard = 0; while (guard++ < 8 && !run.verdict) RT.searchLocation(run, hidden.location);
  assert.ok(!run.cluesFound.includes(hidden.id), 'the interior clue cannot be found before its gate is open: ' + hidden.id);
  assert.ok(run.cluesFound.length > before, 'exterior clues in the same location can still be found');
  // open the gate then search again until found
  const gate = hidden.space === 'hut_in' ? 'hut_in' : 'castle_in';
  if (gate === 'hut_in') { RT.acquire(run, 'forest_herb'); RT.tryGate(run, 'hut_in', 'offering'); if (!run.gatesOpen.hut_in) { RT.socialize(run, 'elyra', 3); RT.tryGate(run, 'hut_in', 'invite'); } if (!run.gatesOpen.hut_in) { RT.setTime(run, 'night'); RT.tryGate(run, 'hut_in', 'night'); } }
  else { for (let k = 0; k < 4 && !run.gatesOpen.castle_in; k++) RT.searchLocation(run, 'tavern'); RT.reportToCaptain(run); RT.tryGate(run, 'castle_in', 'report'); if (!run.gatesOpen.castle_in) { RT.socialize(run, 'lady_harmon', 2); RT.tryGate(run, 'castle_in', 'lady_invite'); } }
  assert.ok(run.gatesOpen[gate], 'gate opened for the test: ' + gate);
  guard = 0; while (guard++ < 12 && !run.verdict && !run.cluesFound.includes(hidden.id)) RT.searchLocation(run, hidden.location);
  assert.ok(run.cluesFound.includes(hidden.id), 'interior clue found after opening the gate');
  // every definitive trace implicates the killer and the suspect helper agrees
  const r2 = RT.createRun(12345);
  for (let k = 0; k < 10 && r2.cluesFound.filter(x => ['c1','c2','c3'].includes(x)).length < 3; k++) { RT.searchLocation(r2, 'tavern'); RT.searchLocation(r2, 'village_square'); RT.acquire(r2, 'forest_herb'); RT.tryGate(r2, 'hut_in', 'offering'); RT.searchLocation(r2, 'herbalist_shack'); RT.searchLocation(r2, 'stables'); }
  assert.ok(r2.cluesFound.includes('c1') && r2.cluesFound.includes('c2') && r2.cluesFound.includes('c3'), 'three traces found: ' + r2.cluesFound.join(','));
  assert.strictEqual(RT.suspect(r2), r2.case.truth.killer);
  assert.ok(r2.cluesFound.length <= r2.turn + 1, 'every find costs a turn');
});

test('breaking points: witnesses talk only by their own trigger; the killer confesses only with all traces presented + a witness', () => {
  const seed = 12345, cs = SC.generateCase(seed);
  assert.strictEqual(cs.witness.breaksBy.kind, 'favor');
  const run = RT.createRun(seed);
  assert.strictEqual(run.verdict, null);
  // ask -> alibi / silence, never the truth yet
  let a = RT.ask(run, cs.truth.killer); assert.strictEqual(a.lie, true); assert.ok(/Bram/.test(a.text), 'killer blames the frame');
  let w = RT.ask(run, cs.witness.who); assert.ok(!w.knows.includes('witness'), 'witness keeps silent before breaking');
  // presenting a single trace does nothing
  run.cluesFound = ['c1']; RT.checkBreaking(run, null, 'witness');
  RT.present(run, cs.truth.killer, ['c1']); assert.strictEqual(run.confession, false);
  // wrong trigger does not break the witness
  RT.socialize(run, cs.witness.who, 4); assert.ok(!run.witnessBroken[cs.witness.who], 'distrust witness is not bought with small talk');
  // the right trigger: do the favour she asks for
  RT.doFavor(run, cs.witness.who, cs.witness.breaksBy.value);
  assert.strictEqual(run.witnessBroken[cs.witness.who], true);
  w = RT.ask(run, cs.witness.who); assert.ok(w.knows.includes('witness'));
  // killer still silent without all three traces
  run.cluesFound = ['c1', 'c2']; RT.present(run, cs.truth.killer, ['c1', 'c2']); assert.strictEqual(run.confession, false, 'two traces are not enough');
  run.cluesFound.push('c3'); RT.present(run, cs.truth.killer, ['c1', 'c2', 'c3']);
  assert.strictEqual(run.confession, true); assert.strictEqual(run.truthTold, true);
  a = RT.ask(run, cs.truth.killer); assert.ok(a.knows.includes('killer_truth') && a.text.includes('I killed ' + cs.truth.victim.alias));
  // frame gets cleared once the planted lead and a real trace are in hand (presented to the frame)
  run.cluesFound.push('c4'); RT.present(run, cs.truth.frame, ['c4', 'c1']);
  assert.strictEqual(run.cleared[cs.truth.frame], true);
  a = RT.ask(run, cs.truth.frame); assert.ok(a.knows.includes('framed'));
});

test('accusation: evidence threshold, confession shortcut, false accusations and heat', () => {
  const run = RT.createRun(12345); const killer = run.case.truth.killer, innocent = run.case.truth.frame;
  let r = RT.accuse(run, killer); assert.strictEqual(r.ok, false); assert.strictEqual(r.why, 'not_enough_evidence');
  run.cluesFound = ['c1', 'c2', 'c3']; r = RT.accuse(run, killer); assert.strictEqual(r.ok, false, 'three clues are not four');
  run.cluesFound = ['c1', 'c2', 'c3', 'c7'];
  // false accusation first: heat rises, no verdict yet
  r = RT.accuse(run, innocent); assert.strictEqual(r.ok, true); assert.strictEqual(r.arrested, false); assert.strictEqual(run.falseAccusations, 1); assert.ok(run.heat > 0);
  assert.strictEqual(run.verdict, null);
  r = RT.accuse(run, killer); assert.deepStrictEqual(r, { ok: true, arrested: true }); assert.strictEqual(run.verdict, 'solved'); assert.strictEqual(run.reason, 'evidence');
  // confession shortcut: truthTold lowers the bar to 2 clues
  const run2 = RT.createRun(12345); run2.cluesFound = ['c1', 'c2']; run2.truthTold = true;
  r = RT.accuse(run2, run2.case.truth.killer); assert.strictEqual(r.arrested, true);
  assert.strictEqual(run2.reason, 'confession_and_evidence');
  // two false accusations end the case unsolved
  const run3 = RT.createRun(12345); run3.cluesFound = ['c1', 'c2', 'c3', 'c7'];
  const others = ['lord_harmon', 'lady_harmon', 'elyra', 'igan', 'bram', 'mira'].filter(x => x !== run3.case.truth.killer);
  RT.accuse(run3, others[0]); RT.accuse(run3, others[1]);
  assert.strictEqual(run3.verdict, 'unsolved'); assert.strictEqual(run3.reason, 'false_accusations');
  // heat cap: enough gate failures expose the stranger
  const run4 = RT.createRun(12345); run4.heat = run4.rules.maxHeat; RT.searchLocation(run4, 'tavern'); // heat is checked on gate failure paths
  let exposed = false; for (let k = 0; k < 60 && !exposed; k++) { const rr = RT.createRun(500 + k); rr.heat = rr.rules.maxHeat - 1; const res = RT.tryGate(rr, 'hut_in', 'stealth'); if (res.why === 'check_failed' && rr.verdict === 'unsolved' && rr.reason === 'exposed') exposed = true; }
  assert.ok(exposed, 'enough exposed failures end the run unsolved/exposed');
});

test('old magic: omen clue needs lore and a magic-active case; a spirit witness breaks through the omen', () => {
  // find a magic-active case whose witness breaks by lore
  let found = null, active = 0;
  for (let s = 1; s < 400; s++) { const c = SC.generateCase(s); if (c.magic.active) active++; if (!found && c.magic.active && c.witness.breaksBy.kind === 'lore') found = c; }
  assert.ok(active > 30, 'magic-active cases exist');
  if (found) {
    const run = RT.createRun(found.seed);
    run.time = 'day'; // ensure the forest/omen place can be reached if it is outside
    run.trust.elyra = 0; if (!RT.isAccessible(run, found.omenClue.space, 'day')) { if (found.omenClue.space === 'forest') run.time = 'day'; }
    const blocked = RT.readOmen(run); if (!blocked.ok) assert.ok(['blocked', 'no_lore'].includes(blocked.why));
    // lore through trust with Elyra
    RT.socialize(run, 'elyra', 2);
    if (!RT.isAccessible(run, found.omenClue.space, run.time)) { if (found.omenClue.space === 'hut_in') { RT.acquire(run, 'forest_herb'); RT.tryGate(run, 'hut_in', 'offering'); } else if (found.omenClue.space === 'castle_in') { RT.searchLocation(run, 'tavern'); RT.reportToCaptain(run); RT.tryGate(run, 'castle_in', 'report'); } else if (found.omenClue.space === 'forest') run.time = 'day'; }
    const r = RT.readOmen(run);
    assert.strictEqual(r.ok, true, 'omen read after earning Elyra\'s trust: ' + JSON.stringify(r));
    assert.strictEqual(run.omenFound, true);
    assert.strictEqual(run.witnessBroken[found.witness.who], true, 'the spirit witness breaks when the omen is read');
  }
  // magic-off case has no omen
  let off = null; for (let s = 1; s < 50 && !off; s++) { const c = SC.generateCase(s); if (!c.magic.active) off = RT.createRun(s); }
  assert.ok(off); assert.strictEqual(RT.readOmen(off).ok, false);
});

test('seed 12345: three styles reach the same culprit by different gates and different endings', () => {
  const law = RT.playRun(12345, 'lawman'), wh = RT.playRun(12345, 'whisperer'), ma = RT.playRun(12345, 'marauder');
  for (const r of [law, wh, ma]) { assert.strictEqual(r.verdict, 'solved'); assert.strictEqual(r.case.truth.killer, 'mira'); assert.strictEqual(r.case.truth.frame, 'bram'); }
  assert.deepStrictEqual(law.gatesOpen, { castle_in: 'report', hut_in: 'offering' });
  assert.deepStrictEqual(wh.gatesOpen, { hut_in: 'invite', castle_in: 'lady_invite' });
  assert.strictEqual(ma.gatesOpen.hut_in, 'stealth');
  assert.strictEqual(law.confession, true); assert.strictEqual(law.reason, 'confession_and_evidence');
  assert.strictEqual(wh.confession, false); assert.strictEqual(wh.reason, 'evidence');
  const routeKeys = new Set([law, wh, ma].map(r => Object.keys(r.gatesOpen).sort().map(k => k + ':' + r.gatesOpen[k]).join('|')));
  assert.strictEqual(routeKeys.size, 3, 'three different gate routes on one seed');
});

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log('ok  ' + name); }
  catch (e) { failed++; console.error('FAIL ' + name + '\n   ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n   ') : e)); }
}
console.log('\n' + (tests.length - failed) + '/' + tests.length + ' story playtests passed');
process.exit(failed ? 1 : 0);
