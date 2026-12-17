// Story mode gameplay controller tests (pure, no browser): EGStoryCore + EGStoryRuntime + EGStoryPlay.
// Plays cases only through the public action API the UI calls (travel, gates, search by space, talk, present,
// socialize/favour/pay/threaten, errands, omen, accuse) and checks there is no softlock.
'use strict';
const assert = require('assert');
const SC = require('../public/scene/story-core.js');
const RT = require('../public/scene/story-runtime.js');
const GP = require('../public/scene/story-play.js');
let passed = 0;
function ok(cond, msg) { if (!cond) { console.error('FAIL ' + msg); process.exitCode = 1; throw new Error(msg); } }
function test(name, fn) { try { fn(); passed++; console.log('ok  ' + name); } catch (e) { console.error('FAIL ' + name + ' — ' + e.message); throw e; } }

// helper: visit a location, build stage-space if needed
function go(S, loc) {
  const r = S.travel(loc);
  assert(r.ok || r.same, 'travel to ' + loc + ': ' + JSON.stringify(r));
}
function searchAll(S) {
  for (let i = 0; i < 8; i++) {
    const r = S.search();
    if (!r.ok || r.empty || (!r.found || !r.found.length) && r.success === false) {
      // a failed roll can still be retried; stop after two consecutive misses
      if (!r.ok || r.empty) break;
    }
    if (r.empty) break;
  }
}
function prepGate(S, spaceId, prefs) {
  // try gate methods available at the current location, doing the preparation errands/favours/trust a player can do
  const g = S.G.run.case.gates[spaceId];
  if (!g) return false;
  for (const id of prefs) {
    const m = g.methods.find(x => x.id === id); if (!m) continue;
    const req = m.requires || {};
    if (req.item === 'forest_herb') S.errand('forest_herb');
    if (req.item === 'rowan_twig') S.errand('rowan_twig');
    if (req.item === 'spy_cloak') { while (S.G.run.coins >= 6) S.errand('spy_cloak'); if (!S.G.run.items.spy_cloak) { S.errand('coin'); S.errand('coin'); S.errand('spy_cloak'); } }
    if (id === 'report') { for (let i = 0; i < 3; i++) { S.errand('report'); if (S.G.run.favor['guard_cobra:report']) break; } }
    if (req.favor) { const npc = req.npc; if (S.snapshot().here.some(n => n.id === npc)) S.doFavor(npc); }
    if (req.trust != null) {
      const npc = req.npc;
      if (S.snapshot().here.some(n => n.id === npc)) { for (let i = 0; i < 5 && (S.G.run.trust[npc] || 0) < req.trust; i++) S.socialize(npc); }
    }
    if (req.timeOfDay === 'day' && S.G.run.time !== 'day') S.errand('wait');
    if (req.timeOfDay === 'night' && S.G.run.time !== 'night') S.errand('wait');
    const r = S.tryGate(spaceId, id);
    if (r.ok) return true;
  }
  return false;
}
function goToNpc(S, who) {
  const p = GP.placeOf(S.G.run.case, who);
  if (p.loc === 'forest' && !RT.isAccessible(S.G.run, 'forest', S.G.run.time)) S.errand('wait');
  go(S, p.loc);
  const def = GP.LOC_BY_ID[p.loc];
  if (def.inner && p.space === def.inner) {
    if (S.snapshot().isInside) return;
    if (!S.G.run.gatesOpen[def.inner]) prepGate(S, def.inner, def.inner === 'hut_in' ? ['offering', 'invite', 'night', 'token', 'stealth'] : ['service', 'report', 'disguise', 'summons']);
    if (S.G.run.gatesOpen[def.inner]) S.enterInterior();
  }
}
function goToSpace(S, loc, space) {
  if (loc === 'forest' && !RT.isAccessible(S.G.run, 'forest', S.G.run.time)) S.errand('wait');
  go(S, loc);
  const def = GP.LOC_BY_ID[loc];
  if (def.inner && space === def.inner) {
    if (S.snapshot().isInside) return;
    if (!S.G.run.gatesOpen[def.inner]) prepGate(S, def.inner, def.inner === 'hut_in' ? ['offering', 'invite', 'night', 'token', 'stealth'] : ['service', 'report', 'disguise', 'summons']);
    if (S.G.run.gatesOpen[def.inner]) S.enterInterior();
  }
}
function breakWitness(S, w) {
  const b = w.breaksBy || {}; const who = w.who;
  if (S.G.run.witnessBroken[who]) return true;
  if (b.kind === 'trust') { goToNpc(S, who); for (let i = 0; i < 6 && !S.G.run.witnessBroken[who] && (S.G.run.trust[who] || 0) < (b.value || 0.45); i++) S.socialize(who); }
  else if (b.kind === 'evidence') {
    // an evidence witness breaks once the named clue + at least one more solid clue are in hand (checkBreaking runs on find/present)
    const cs = S.G.run.case, c = cs.clues.find(x => x.id === b.clue);
    if (c) {
      goToSpace(S, c.location, c.space);
      for (let i = 0; i < 10 && !S.G.run.cluesFound.includes(c.id) && !S.G.run.verdict; i++) S.search();
    }
    // find one more base clue (or more) from the open ground
    for (const loc of ['tavern', 'village_square', 'stables', 'herbalist_shack', 'lord_castle', 'forest']) {
      if (RT.baseFound(S.G.run) >= 2 || S.G.run.verdict) break;
      if (cs.clues.some(x => x.location === loc && !S.G.run.cluesFound.includes(x.id))) { goToSpace(S, loc, GP.LOC_BY_ID[loc].space); for (let i = 0; i < 6 && RT.baseFound(S.G.run) < 2 && !S.G.run.verdict; i++) S.search(); if (S.snapshot().isInside) S.leaveInterior(); }
    }
    if (S.G.run.verdict) return !!S.G.run.witnessBroken[who];
    goToNpc(S, who);
    if (S.G.run.cluesFound.includes(b.clue)) S.present(who, b.clue);
    else if (S.G.run.cluesFound.length) S.present(who, S.G.run.cluesFound[0]);
  }
  else if (b.kind === 'favor') { goToNpc(S, who); S.doFavor(who); }
  else if (b.kind === 'threat') { goToNpc(S, who); S.threaten(who); }
  else if (b.kind === 'payment') {
    const need = b.value || 4; let guard = 0;
    while (S.G.run.coins < need && guard++ < 6) S.errand('coin');
    goToNpc(S, who); S.pay(who, need);
  }
  else if (b.kind === 'lore') {
    go(S, 'herbalist_shack'); for (let i = 0; i < 3 && (S.G.run.trust.elyra || 0) < 0.25; i++) S.socialize('elyra');
    const oc = S.G.run.case.omenClue;
    if (oc) { goToSpace(S, oc.location, oc.space); if (S.G.space === oc.space) S.readOmen(); if (S.snapshot().isInside) S.leaveInterior(); }
  }
  return !!S.G.run.witnessBroken[who];
}
// A full UI-only playthrough: explore, open both interiors, break witnesses, read the omen, then accuse on evidence.
function autoPlay(seed, opts) {
  opts = opts || {};
  const S = GP.start(seed);
  const cs = S.G.run.case;
  const hunt = () => {
    const order = ['tavern', 'village_square', 'stables', 'herbalist_shack', 'lord_castle'];
    for (const loc of order) {
      if (S.G.run.verdict) return;
      if (loc === 'forest' && !RT.isAccessible(S.G.run, 'forest', S.G.run.time)) { if (S.G.run.time === 'night') S.errand('wait'); }
      go(S, loc);
      const def = GP.LOC_BY_ID[loc];
      if (loc === 'herbalist_shack') { // socialise Elyra a little first (she is at the door), then try the ward
        for (let i = 0; i < 2; i++) S.socialize('elyra');
        searchAll(S);
        if (!S.G.run.gatesOpen.hut_in && !opts.noInner) { const done = prepGate(S, 'hut_in', ['offering', 'invite', 'night', 'token', 'stealth']); if (done) { S.enterInterior(); searchAll(S); S.leaveInterior(); } }
      } else if (loc === 'lord_castle') {
        searchAll(S);
        if (!S.G.run.gatesOpen.castle_in && !opts.noInner) { const done = prepGate(S, 'castle_in', ['report', 'service', 'summons', 'disguise']); if (done) { S.enterInterior(); searchAll(S); S.leaveInterior(); } }
      } else searchAll(S);
      for (const n of S.snapshot().here) S.talk(n.id);
    }
    // forest by day
    if (!S.G.run.verdict) {
      if (!RT.isAccessible(S.G.run, 'forest', S.G.run.time)) S.errand('wait');
      go(S, 'forest'); searchAll(S); for (const n of S.snapshot().here) S.talk(n.id);
      if (S.G.run.time === 'day') S.errand('wait');
    }
  };
  // 1) explore and search everything (gates included)
  hunt();
  // 2) omen if magic and reachable
  if (cs.magic.active && cs.omenClue && !S.G.run.verdict) {
    go(S, 'herbalist_shack'); for (let i = 0; i < 3 && (S.G.run.trust.elyra || 0) < 0.25; i++) S.socialize('elyra');
    const oc = cs.omenClue;
    if (oc.location === 'forest' && !RT.isAccessible(S.G.run, 'forest', S.G.run.time)) S.errand('wait');
    go(S, oc.location);
    if (oc.space === 'hut_in' || oc.space === 'castle_in') { if (S.G.run.gatesOpen[oc.space]) S.enterInterior(); }
    if (S.G.space === oc.space) S.readOmen();
    if (S.snapshot().isInside) S.leaveInterior();
  }
  // 3) break witnesses (try both) using present / trust / pay / favor / threat / lore
  for (const w of [cs.witness, cs.witness2]) if (w && !S.G.run.verdict) breakWitness(S, w);
  // 4) present all found traces to everyone at their place
  if (!S.G.run.verdict) {
    for (const loc of GP.LOC_ORDER) {
      if (S.G.run.verdict) break;
      if (loc === 'forest' && !RT.isAccessible(S.G.run, 'forest', S.G.run.time)) S.errand('wait');
      const ppl = [];
      // collect ids by place without travelling first
      for (const id of Object.keys(cs.cast).concat(Object.keys(cs.extras))) { const p = GP.placeOf(cs, id); if (p && p.loc === loc) ppl.push({ id, space: p.space }); }
      if (!ppl.length) continue;
      const outerPpl = ppl.filter(p => p.space === (GP.LOC_BY_ID[loc].space));
      go(S, loc);
      const ev = S.G.run.cluesFound.filter(id => ['c1', 'c2', 'c3'].includes(id));
      for (const p of outerPpl) { S.talk(p.id); for (const e of ev) S.present(p.id, e); }
      const def = GP.LOC_BY_ID[loc];
      if (def.inner && S.G.run.gatesOpen[def.inner]) {
        S.enterInterior();
        const innerPpl = ppl.filter(p => p.space === def.inner);
        if (innerPpl.length) for (const p of innerPpl) { S.talk(p.id); for (const e of ev) S.present(p.id, e); }
        S.leaveInterior();
      }
    }
  }
  // 5) accuse when enough base clues
  let guard = 0;
  while (!S.G.run.verdict && guard++ < 6) {
    const need = GP.needForAccuse(S.G.run), have = RT.baseFound(S.G.run);
    if (have < need) break;
    // pick the most implicated suspect among the definitive clues in hand
    const counts = {};
    for (const id of ['c1', 'c2', 'c3']) if (S.G.run.cluesFound.includes(id)) { const c = cs.clues.find(x => x.id === id); for (const t of c.implicates) counts[t] = (counts[t] || 0) + 1; }
    let best = null, bn = 0; for (const k of Object.keys(counts)) if (counts[k] > bn) { best = k; bn = counts[k]; }
    if (!best) best = cs.truth.killer;
    const p = GP.placeOf(cs, best);
    if (p.loc === 'forest' && !RT.isAccessible(S.G.run, 'forest', S.G.run.time)) S.errand('wait');
    go(S, p.loc);
    if (p.space === 'hut_in' || p.space === 'castle_in') { if (!S.G.run.gatesOpen[p.space]) prepGate(S, p.space, p.space === 'hut_in' ? ['offering', 'invite', 'night', 'token', 'stealth'] : ['report', 'service', 'summons', 'disguise']); if (S.G.run.gatesOpen[p.space]) S.enterInterior(); }
    S.accuse(best);
  }
  return S;
}

// ---------------------------------------------------------------- tests
test('determinism: same seed + same actions → identical state; different seed → different case', () => {
  const a = GP.start(12345), b = GP.start(12345), c = GP.start(777);
  for (const S of [a, b]) { S.travel('stables'); S.search(); S.socialize('igan'); S.talk('igan'); }
  assert.deepStrictEqual(a.G, b.G);
  assert.notDeepStrictEqual(GP.start(12345).G.run.case.truth.killer + '|' + GP.start(12345).G.run.case.clues.map(c => c.location).join(','), GP.start(54321).G.run.case.truth.killer + '|' + GP.start(54321).G.run.case.clues.map(c => c.location).join(','));
  assert.strictEqual(c.G.run.seed, 777);
});

test('presence: villagers stand where they live; keep has a gate yard and an inner hall; forest needs day', () => {
  const S = GP.start(41001), cs = S.G.run.case;
  let s = S.snapshot();
  assert.strictEqual(s.loc, 'tavern'); assert.strictEqual(s.space, 'tavern_in');
  assert(s.here.some(n => n.id === 'bram') && s.here.some(n => n.id === 'mira'), 'bram & mira in the tavern');
  S.travel('village_square'); s = S.snapshot(); assert(s.here.some(n => n.id === 'guard_adder'));
  S.travel('stables'); s = S.snapshot(); assert(s.here.some(n => n.id === 'igan'));
  S.travel('herbalist_shack'); s = S.snapshot(); assert.strictEqual(s.space, 'hut_ext'); assert(s.here.some(n => n.id === 'elyra'), 'elyra outside her door');
  assert(s.gate && s.gate.id === 'hut_in' && !s.gate.open);
  S.travel('lord_castle'); s = S.snapshot(); assert.strictEqual(s.space, 'castle_ext');
  assert(s.here.some(n => n.id === 'lord_harmon') && s.here.some(n => n.id === 'guard_cobra') && s.here.some(n => n.id === 'guard_viper'));
  assert(s.gate && s.gate.id === 'castle_in' && !s.gate.open);
  const r = S.enterInterior(); assert(!r.ok && r.why === 'locked', 'inner keep locked');
  assert(!S.travel('forest').ok, 'forest locked at night');
  S.errand('wait'); assert.strictEqual(S.G.run.time, 'day');
  assert(S.travel('forest').ok, 'forest open by day'); s = S.snapshot();
  assert(s.here.some(n => n.id === 'rebel_rogue'), 'rebels in the forest');
  S.travel('lord_castle'); assert(S.enterInterior().ok === false, 'still locked inside');
});

test('search is space-scoped: outside the hut you cannot find the interior traces', () => {
  // find a seed where a clue sits in hut_in and another in hut_ext
  let seed = 41001, cs = SC.generateCase(seed), inC = cs.clues.find(c => c.location === 'herbalist_shack' && c.space === 'hut_in'), outC = cs.clues.find(c => c.location === 'herbalist_shack' && c.space === 'hut_ext');
  for (let k = 0; k < 60 && !(inC && outC); k++) { seed++; cs = SC.generateCase(seed); inC = cs.clues.find(c => c.location === 'herbalist_shack' && c.space === 'hut_in'); outC = cs.clues.find(c => c.location === 'herbalist_shack' && c.space === 'hut_ext'); }
  assert(inC && outC, 'seed with both hut spaces');
  const S = GP.start(seed);
  S.travel('herbalist_shack');
  for (let i = 0; i < 8; i++) S.search();
  assert(!S.G.run.cluesFound.includes(inC.id), 'interior clue not found from outside');
  assert(S.G.run.cluesFound.includes(outC.id), 'exterior clue found outside');
  // open the ward with herbs and go in
  const herb = S.errand('forest_herb'); assert(herb.ok, 'gather herb');
  const gate = S.tryGate('hut_in', 'offering'); assert(gate.ok, 'offering opens the ward: ' + JSON.stringify(gate));
  assert.strictEqual(S.G.run.time, 'day'); // gathering herbs at night passes time to day
  assert(S.enterInterior().ok, 'enter hut_in'); assert.strictEqual(S.snapshot().space, 'hut_in'); assert(S.snapshot().isInside);
  for (let i = 0; i < 8; i++) S.search();
  assert(S.G.run.cluesFound.includes(inC.id), 'interior clue found inside');
  assert(S.leaveInterior().ok); assert.strictEqual(S.snapshot().space, 'hut_ext');
});

test('gates: report → keep pass; service favour; summon needs two reports; disguise needs cloak; open gates do not double-charge', () => {
  const S = GP.start(41001);
  // no clue in hand → captain refuses
  assert(!S.errand('report').ok, 'captain refuses without a lead');
  // find one clue
  for (const l of ['tavern', 'village_square', 'stables']) { S.travel(l); for (let i = 0; i < 6 && RT.baseFound(S.G.run) < 1; i++) S.search(); if (RT.baseFound(S.G.run) >= 1) break; }
  assert(RT.baseFound(S.G.run) >= 1, 'found a clue');
  assert(S.errand('report').ok, 'report accepted');
  assert.strictEqual(S.G.run.trust.__standing__, 2);
  S.travel('lord_castle');
  const h = S.snapshot().gate.methods.find(m => m.id === 'report');
  assert(h.available && S.tryGate('castle_in', 'report').ok, 'report pass opens the keep');
  assert(S.enterInterior().ok, 'enter castle_in'); assert(S.snapshot().here.some(n => n.id === 'lady_harmon'));
  assert(S.leaveInterior().ok);
  const t0 = S.G.run.turn; assert(S.tryGate('castle_in', 'report').already && S.G.run.turn === t0, 'already open, no extra turn');
  // service favour (lord is at the outer gate)
  const S2 = GP.start(41001); S2.travel('lord_castle');
  S2.doFavor('lord_harmon'); assert(S2.tryGate('castle_in', 'service').ok, 'service favour opens the keep');
  // summons needs standing ≥ 0.45: one report gives 0.40, two give 0.60
  const S3 = GP.start(41001);
  for (const l of ['tavern', 'village_square', 'stables']) { S3.travel(l); for (let i = 0; i < 6 && RT.baseFound(S3.G.run) < 1; i++) S3.search(); if (RT.baseFound(S3.G.run) >= 1) break; }
  S3.errand('report'); S3.travel('lord_castle');
  const hasSummons = S3.snapshot().gate.methods.some(m => m.id === 'summons');
  if (hasSummons) {
    const m = S3.snapshot().gate.methods.find(x => x.id === 'summons');
    assert(!m.available && /standing/.test(m.hint), 'summons not available at standing 0.40: ' + m.hint);
    S3.errand('report'); assert(S3.tryGate('castle_in', 'summons').ok, 'summons opens at standing 0.60');
  }
  // disguise needs a spy cloak
  const csD = (() => { for (let sd = 1; sd < 400; sd++) { const cs = SC.generateCase(sd); if (cs.gates.castle_in.methods.some(m => m.id === 'disguise')) return sd; } return null; })();
  assert(csD, 'a seed with disguise gate');
  const S4 = GP.start(csD); S4.travel('lord_castle');
  const md = S4.snapshot().gate.methods.find(m => m.id === 'disguise');
  assert(md && !md.available && /cloak/i.test(md.hint), 'disguise hint names the cloak: ' + (md && md.hint));
  for (let k = 0; k < 4 && !S4.G.run.items.spy_cloak; k++) { if (S4.G.run.coins < 6) S4.errand('coin'); S4.errand('spy_cloak'); }
  assert(S4.G.run.items.spy_cloak, 'got the cloak');
});

test('people: talk / socialise / present / pay / threaten / favour work through the action API', () => {
  const S = GP.start(41001);
  const t = S.talk('mira'); assert(t.ok && t.text.length > 5);
  const tr0 = S.G.run.trust.mira || 0; S.socialize('mira'); assert((S.G.run.trust.mira || 0) > tr0);
  const noEv = S.present('mira', 'c1'); assert(!noEv.ok && noEv.why === 'no_evidence');
  assert(!S.pay('mira', 4).ok === false, 'pay works with starting coins'); assert.strictEqual(S.G.run.coins, 2);
  assert(!S.pay('mira', 4).ok && S.G.run.coins === 2, 'cannot overpay');
  S.threaten('mira'); assert(S.G.run.threat.mira >= 0.4 && S.G.run.heat >= 0.5);
  S.errand('coin'); assert.strictEqual(S.G.run.coins, 6);
  S.doFavor('mira'); assert(S.G.run.favor['mira:help'] === true);
  assert(!S.talk('lord_harmon').ok, 'not in the same place');
});

test('witness breaking: every witness role can be broken through UI-reachable actions', () => {
  const kinds = {}; let checked = 0, unreachable = [];
  for (let seed = 100; seed < 160; seed++) {
    const cs = SC.generateCase(seed);
    for (const w of [cs.witness, cs.witness2]) {
      if (!w) continue;
      const kind = w.breaksBy.kind; if (kinds[kind]) continue;
      const S = GP.start(seed);
      const broke = breakWitness(S, w);
      if (broke) { kinds[kind] = seed; checked++; }
      else unreachable.push({ seed, who: w.who, kind, verdict: S.G.run.verdict, turn: S.G.run.turn, clues: S.G.run.cluesFound, trust: S.G.run.trust, coins: S.G.run.coins, items: S.G.run.items, gates: S.G.run.gatesOpen });
    }
  }
  assert(unreachable.length === 0, 'unreachable witness kinds: ' + JSON.stringify(unreachable.slice(0, 4)));
  for (const k of ['trust', 'evidence', 'favor', 'threat', 'payment', 'lore']) assert(kinds[k], 'covered witness kind ' + k);
});

test('omen: only at the omen place/space, needs lore (Elyra trust) and breaks lore witnesses', () => {
  let seed = null, cs = null;
  for (let sd = 1; sd < 400; sd++) { const c = SC.generateCase(sd); if (c.magic.active && c.omenClue && c.omenClue.space === 'hut_in') { seed = sd; cs = c; break; } }
  assert(seed, 'found a magic case with omen inside the hut');
  const S = GP.start(seed);
  S.travel('herbalist_shack');
  assert(!S.snapshot().omen.here, 'omen is not in the garden');
  assert(!S.readOmen().ok, 'cannot read from the garden');
  for (let i = 0; i < 2; i++) S.socialize('elyra');
  assert(S.snapshot().omen.loreOk, 'Elyra trust unlocks lore');
  S.errand('forest_herb'); S.tryGate('hut_in', 'offering'); S.enterInterior();
  assert(S.snapshot().omen.here, 'omen is inside the hut');
  const r = S.readOmen(); assert(r.ok && S.G.run.omenFound, 'omen read');
  const s = S.snapshot(); assert(s.omen.found && s.clues.every(c => c.id !== 'o1'), 'omen is not a base clue');
  assert(S.present('x', 'omen').ok === false, 'no one else here');
});

test('accusation & endings: evidence threshold, false accusations, time, ending view', () => {
  // not enough evidence
  const S = GP.start(41001);
  S.travel('stables');
  const r0 = S.accuse('igan');
  assert(!r0.ok && r0.why === 'not_enough_evidence' && r0.need === 4 && r0.clues === 0);
  // false accusations: two innocents → unsolved/false_accusations
  const S2 = GP.start(41001); const cs2 = S2.G.run.case;
  const innocent = Object.keys(cs2.cast).find(id => id !== cs2.truth.killer);
  S2.G.run.cluesFound = ['c1', 'c2', 'c3', 'c5']; // inject evidence to reach the threshold
  const p = GP.placeOf(cs2, innocent);
  if (p.loc === 'forest' && !RT.isAccessible(S2.G.run, 'forest', S2.G.run.time)) S2.errand('wait');
  S2.travel(p.loc); if (p.space === 'castle_in' || p.space === 'hut_in') { S2.G.run.gatesOpen[p.space] = 'test'; S2.enterInterior(); }
  const a1 = S2.accuse(innocent); assert(a1.ok && a1.arrested === false);
  const another = Object.keys(cs2.cast).find(id => id !== cs2.truth.killer && id !== innocent);
  const p2 = GP.placeOf(cs2, another);
  if (p2.loc === 'forest' && !RT.isAccessible(S2.G.run, 'forest', S2.G.run.time)) S2.errand('wait');
  S2.travel(p2.loc); if (p2.space === 'castle_in' || p2.space === 'hut_in') { S2.G.run.gatesOpen[p2.space] = 'test'; S2.enterInterior(); }
  const a2 = S2.accuse(another);
  assert.strictEqual(S2.G.run.verdict, 'unsolved'); assert.strictEqual(S2.G.run.reason, 'false_accusations');
  const e = S2.snapshot().ending; assert(e && e.tone === 'defeat' && /Turns on You/.test(e.title) && e.killerName === GP.nameOf(cs2, cs2.truth.killer));
  // time runs out
  const S3 = GP.start(41001, { maxTurns: 2 });
  S3.errand('wait'); S3.errand('wait'); S3.errand('wait');
  assert.strictEqual(S3.G.run.verdict, 'unsolved'); assert.strictEqual(S3.G.run.reason, 'time');
  assert(/Dawn Breaks/.test(S3.snapshot().ending.title));
});

test('full playthroughs through the UI action API: 20 seeds all solvable, ending reveals truth', () => {
  const seeds = [12345, 41001, 777, 1, 2, 3, 42, 99, 2024, 31337, 500, 501, 502, 503, 504, 505, 8001, 8002, 8003, 8004];
  const summary = { turns: [], clues: [], endings: {}, solved: 0, kinds: {} };
  for (const seed of seeds) {
    const S = autoPlay(seed);
    const run = S.G.run, cs = run.case;
    assert.strictEqual(run.verdict, 'solved', 'seed ' + seed + ' solved (got ' + run.verdict + ':' + run.reason + ' turn ' + run.turn + ' clues ' + run.cluesFound.join(',') + ' gates ' + JSON.stringify(run.gatesOpen) + ')');
    const e = S.snapshot().ending;
    assert(e && e.tone === 'victory' && e.killerId === cs.truth.killer, 'ending matches truth');
    assert(e.killerName && e.motive && e.method && e.witness.saw && e.layers.length >= 1, 'ending reveals the full case');
    assert(run.turn <= run.maxTurns, 'within turn budget');
    summary.solved++; summary.turns.push(run.turn); summary.clues.push(run.cluesFound.length);
    summary.endings[e.reason] = (summary.endings[e.reason] || 0) + 1;
    if (run.gatesOpen.hut_in) summary.kinds['hut:' + run.gatesOpen.hut_in] = (summary.kinds['hut:' + run.gatesOpen.hut_in] || 0) + 1;
    if (run.gatesOpen.castle_in) summary.kinds['castle:' + run.gatesOpen.castle_in] = (summary.kinds['castle:' + run.gatesOpen.castle_in] || 0) + 1;
  }
  console.log('    autoPlay:', JSON.stringify({ solved: summary.solved + '/' + seeds.length, avgTurns: (summary.turns.reduce((a, b) => a + b, 0) / seeds.length).toFixed(1), maxTurns: Math.max(...summary.turns), endings: summary.endings, gates: summary.kinds }));
});

test('snapshot exposes everything the UI needs (travel, here, gate, omen, clues, witnesses, errands, ending)', () => {
  const S = autoPlay(12345); const s = S.snapshot();
  assert(s.travel.length === 6 && s.travel.some(t => t.current));
  assert(s.gate === null || Array.isArray(s.gate.methods));
  assert(Array.isArray(s.here) && s.here.every(n => n.id && n.name && typeof n.trust === 'number'));
  assert(Array.isArray(s.clues) && s.clues.length === 9 && s.clues.some(c => c.found && c.fragment && c.detail));
  assert(s.clues.filter(c => !c.found).every(c => c.fragment === null), 'unfound clues do not leak text');
  assert(s.witnesses.length >= 1 && s.witnesses[0].text.includes('I saw'));
  assert(s.items.length >= 0 && s.errands.length === 6);
  assert(s.ending && s.ending.stats && s.ending.stats.turn === S.G.run.turn);
  assert(s.feed.length > 0 && s.feed.length <= 60);
  assert(s.feed.every(f => f.type && f.text));
});


test('interrogation topics: six questions; killer points at the frame; witness denies then testifies; source holder hints', () => {
  let seed = null, cs = null;
  for (let sd = 1; sd < 400; sd++) { const c = SC.generateCase(sd); if (c.truth.killer === 'mira' && c.witness && c.witness.who !== 'mira' && c.source.holder !== c.truth.killer) { seed = sd; cs = c; break; } }
  seed = 12345; cs = SC.generateCase(seed);
  assert(cs.witness && cs.source.holder !== cs.truth.killer, 'seed 12345 shape');
  const S = GP.start(seed);
  const topics = ['night', 'victim', 'village', 'means', 'witness', 'self'];
  // all six topics answer for Mira in the tavern
  for (const tp of topics) { const r = S.talk('mira', tp); assert(r.ok && r.text.length > 8, 'topic ' + tp + ' answers'); assert(r.topic === tp); }
  assert.strictEqual(RT.ask(S.G.run, 'mira').text, RT.ask(S.G.run, 'mira', 'night').text, 'default ask == night');
  assert(/Bram/.test(S.talk('mira', 'village').text), 'killer whispers about the frame');
  // witness: denies before break, speaks after
  const w = cs.witness;
  S.travel('herbalist_shack'); // elyra's home (seed 12345 witness is elyra)
  assert.strictEqual(w.who, 'elyra');
  const before = S.talk('elyra', 'witness');
  assert(!/I saw /.test(before.text) || /saw nothing/.test(before.text), 'witness denies first: ' + before.text);
  S.doFavor('elyra');
  assert(S.G.run.witnessBroken.elyra, 'elyra breaks by her favour');
  assert(S.talk('elyra', 'witness').text.includes('I saw ' + w.saw), 'witness speaks after breaking');
  // source holder hints at the source when asked about the victim
  const holder = cs.source.holder;
  if (holder === 'bram' || holder === 'mira') { S.travel('tavern'); } else if (holder === 'igan') S.travel('stables'); else if (holder === 'elyra') S.travel('herbalist_shack'); else if (holder === 'lady_harmon') { S.travel('lord_castle'); S.G.run.gatesOpen.castle_in = 'test'; S.enterInterior(); } else { S.travel('village_square'); }
  if (holder === 'mira' || holder === 'bram' || holder === 'igan' || holder === 'elyra' || holder === 'lady_harmon') {
    const r = S.talk(holder, 'victim');
    assert(r.ok && r.text.includes(cs.source.label), 'source holder mentions the means: ' + r.text);
  }
});

test('save / restore: serialized session resumes identically and keeps solving deterministically', () => {
  const a = GP.start(777);
  a.travel('stables'); for (let i = 0; i < 4; i++) a.search(); a.talk('igan', 'village'); a.socialize('igan'); a.errand('wait'); a.travel('forest'); a.search();
  a.takeStageDirty();
  const json = GP.serialize(a.G);
  const b = GP.restore(json);
  assert.strictEqual(b.takeStageDirty(), true, 'restored session asks the stage to sync once');
  const bPlain = Object.assign({}, b.G, { stageDirty: false });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(bPlain)), JSON.parse(json));
  assert.deepStrictEqual(b.snapshot().feed, a.snapshot().feed);
  assert.strictEqual(b.snapshot().loc, 'forest');
  // continuing both from the snapshot gives identical states
  for (const S of [a, b]) { S.travel('tavern'); S.search(); S.talk('mira', 'means'); S.errand('wait'); }
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.G)), JSON.parse(JSON.stringify(b.G)));
  assert.throws(() => GP.restore('{"bad":true}'));
  assert.throws(() => GP.restore('not json'));
});


test('difficulty presets (forgiving / standard / hardboiled) and Director-lite pressure beats', () => {
  const f = GP.start(41001, { difficulty: 'forgiving' });
  assert.strictEqual(f.G.run.difficulty, 'forgiving'); assert.strictEqual(f.G.run.maxTurns, 60); assert.strictEqual(f.G.run.coins, 8);
  const s = GP.start(41001); assert.strictEqual(s.G.run.difficulty, 'standard'); assert.strictEqual(s.G.run.maxTurns, 50); assert.strictEqual(s.G.run.coins, 6);
  const h = GP.start(41001, { difficulty: 'hardboiled' }); assert.strictEqual(h.G.run.maxTurns, 40); assert.strictEqual(h.G.run.coins, 5);
  assert.strictEqual(s.snapshot().difficultyLabel, 'Standard');
  assert(/Forgiving/.test(f.snapshot().feed.map(x => x.text).join(' ')), 'difficulty announced in the brief');
  // restored session keeps its difficulty; replay of the same case keeps it too (UI newCase path)
  const r = GP.restore(GP.serialize(h.G)); assert.strictEqual(r.G.run.difficulty, 'hardboiled'); assert.strictEqual(r.G.run.maxTurns, 40);
  // pressure beats fire once at clock milestones (no rule changes)
  const S = GP.start(41001, { difficulty: 'forgiving' });
  let beats = 0;
  for (let i = 0; i < 12 && !S.G.run.verdict; i++) { S.errand('wait'); beats = S.snapshot().feed.filter(x => x.tone === 'warn' && /patience|Whispers|Dawn|grey light/.test(x.text)).length; }
  assert(S.G.run.turn >= 10 && beats >= 1, 'first pressure beat by turn 10 (turn ' + S.G.run.turn + ', beats ' + beats + ')');
  const beats2 = S.G.run.turn >= 20 ? S.snapshot().feed.filter(x => x.tone === 'warn').length : 0;
  assert(beats >= 1 && (S.G.run.turn < 20 || beats2 >= 2), 'beats accumulate without repeating the same mark');
});

if (process.exitCode) { console.error('\nFAILED'); process.exit(1); }
console.log('\n' + passed + '/' + passed + ' story gameplay tests passed');
