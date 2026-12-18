// Story core (S0) unit tests: deterministic case-constellation generator. Run: node tools/test-story.cjs
// Covers kernel-compatible skeleton draws, determinism, variety across seeds, clue/gate/cast/magic invariants,
// tamper detection in checkCase, and the seed 12345 example case.
'use strict';
const assert = require('node:assert');
const path = require('node:path');
const S = require(path.join(__dirname, '..', 'public', 'scene', 'story-core.js'));
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('skeleton draws match the kernel (killer, frame, victim, clue layout)', () => {
  const fx = {
    1: { killer: 'elyra', frame: 'igan', victim: 'Cedric Tanner', layout: 'tavern,herbalist_shack,village_square,lord_castle,forest,stables,tavern,herbalist_shack,village_square' },
    7: { killer: 'mira', frame: 'lord_harmon', victim: 'Perrin Sallow' },
    99: { killer: 'mira', frame: 'lady_harmon', victim: 'Orvin Fenwick' },
    4242: { killer: 'mira', frame: 'lord_harmon', victim: 'Ysolde Tanner' },
    12345: { killer: 'mira', frame: 'bram', victim: 'Orvin Tanner', layout: 'tavern,village_square,stables,herbalist_shack,forest,lord_castle,tavern,village_square,stables' }
  };
  for (const seed of Object.keys(fx)) {
    const d = S.skeletonDraw(Number(seed));
    const c = S.generateCase(Number(seed));
    assert.strictEqual(d.killerId, fx[seed].killer, 'killer ' + seed);
    assert.strictEqual(d.frame, fx[seed].frame, 'frame ' + seed);
    assert.strictEqual(d.victim.alias, fx[seed].victim, 'victim ' + seed);
    assert.strictEqual(c.truth.killer, d.killerId); assert.strictEqual(c.truth.frame, d.frame);
    if (fx[seed].layout) {
      const got = c.clues.map(x => x.location).join(',');
      assert.strictEqual(got, fx[seed].layout, 'layout ' + seed);
    }
    // layout rule: c1..c3 on three distinct locations, c4..c6 on the other three, c7..c9 back on the first three
    const locs = c.clues.map(x => x.location);
    assert.strictEqual(new Set(locs.slice(0, 3)).size, 3);
    assert.deepStrictEqual(locs.slice(6, 9), locs.slice(0, 3));
    for (let i = 0; i < 3; i++) assert.ok(!locs.slice(3, 6).includes(locs[i]));
  }
  assert.ok(!S.CORE_IDS.slice(1).includes('lord_harmon') && S.CORE_IDS[0] === 'lord_harmon');
});

test('determinism: same seed -> identical case; JSON-serialisable and compact', () => {
  for (const seed of [5, 12345, 777777]) {
    const a = S.generateCase(seed), b = S.generateCase(seed);
    assert.deepStrictEqual(a, b);
    const json = JSON.stringify(a);
    assert.ok(json.length < 40000, 'size ' + json.length);
    const round = JSON.parse(json);
    assert.deepStrictEqual(round, a);
  }
  // different seeds differ (killer/frame/site/source/layers)
  assert.notDeepStrictEqual(S.generateCase(1), S.generateCase(2));
});

test('all generated cases pass checkCase across 300 seeds', () => {
  let bad = 0; const issues = {};
  for (let i = 0; i < 300; i++) {
    const cs = S.generateCase(i * 7919 + 13);
    const r = S.checkCase(cs);
    if (!r.ok) { bad++; for (const m of r.issues) issues[m] = (issues[m] || 0) + 1; }
  }
  assert.strictEqual(bad, 0, 'failing cases: ' + JSON.stringify(issues));
});

test('variety: 300 seeds give many different constellations (not one play with new names)', () => {
  const cases = [];
  for (let i = 0; i < 300; i++) cases.push(S.generateCase(i * 7919 + 13));
  const rep = S.varietyReport(cases);
  assert.strictEqual(Object.keys(rep.killers).length, 6, 'all six core characters — the Lord included — can be the killer');
  assert.strictEqual(Object.keys(rep.frames).length, 6, 'all six core characters can be framed');
  // v4: the Lord is a live killer with a political-execution method, so blade and decree kinds are live too
  assert.ok(Object.keys(rep.methods).length >= 4 && rep.methods.blade > 0 && rep.methods.decree > 0, 'live method kinds: ' + JSON.stringify(rep.methods));
  assert.ok(Object.keys(rep.sources).length >= 9, 'sources varied: ' + Object.keys(rep.sources).length);
  assert.ok(Object.keys(rep.sites).length >= 10, 'sites varied: ' + Object.keys(rep.sites).length);
  // v4: the principal witness is always a core villager (so the minimal cast always contains the witness); extras remain optional second witnesses
  assert.ok(Object.keys(rep.witnesses).length >= 5, 'principal witnesses varied across the core cast: ' + JSON.stringify(rep.witnesses));
  assert.ok(Object.keys(rep.layerSets).length >= 15, 'layer pairs varied: ' + Object.keys(rep.layerSets).length);
  assert.ok(Object.keys(rep.gateVariants).length >= 8, 'gate variants: ' + Object.keys(rep.gateVariants).length);
  assert.ok(Object.keys(rep.combos).length >= 280, 'distinct case combos: ' + Object.keys(rep.combos).length);
  assert.ok(rep.magic.active > 60 && rep.magic.off > 60, 'magic on and off: ' + JSON.stringify(rep.magic));
  // every killer appears with at least 3 different hidden-layer pairs and 2 different method sites
  for (const k of Object.keys(rep.killers)) {
    const mine = cases.filter(c => c.truth.killer === k);
    assert.ok(new Set(mine.map(c => c.murder.site)).size >= 3, k + ' sites');
    assert.ok(new Set(mine.map(c => c.source.id)).size >= 3, k + ' sources');
    assert.ok(new Set(mine.map(c => c.witness.who)).size >= 4, k + ' witnesses');
    assert.ok(mine.some(c => c.source.holder !== k && c.source.holder !== c.truth.frame), k + ' has a third-party source holder');
  }
});

test('clue passports: each clue is physical, discoverable, and tells the truth about what it implicates', () => {
  for (let i = 0; i < 60; i++) {
    const cs = S.generateCase(1000 + i * 37);
    const by = Object.fromEntries(cs.clues.map(c => [c.id, c]));
    for (const id of ['c1', 'c2', 'c3']) assert.deepStrictEqual(by[id].implicates, [cs.truth.killer], id + ' implicates killer');
    assert.deepStrictEqual(by.c4.implicates, [cs.truth.frame], 'c4 implicates the frame');
    assert.strictEqual(by.c4.text.fragment, S.FRAME_LEAD[cs.truth.frame].fragment, 'frame lead text');
    assert.ok(by.c1.text.fragment === S.KILLER_TRACE[cs.truth.killer][0], 'c1 trace text follows the killer');
    assert.strictEqual(by.c2.sourceOf, cs.source.id); assert.strictEqual(by.c2.sourceHolder, cs.source.holder);
    assert.strictEqual(by.c3.site, cs.murder.site);
    for (const c of cs.clues.concat(cs.omenClue ? [cs.omenClue] : [])) {
      const p = S.PLACES[c.place];
      assert.ok(p, c.id + ' place exists');
      assert.strictEqual(p.location, c.location, c.id + ' location matches place');
      assert.strictEqual(c.space, S.SPACES[p.space] ? c.space : 'bad-space', c.id + ' space exists');
      assert.ok(c.discovery.length >= 1 && typeof c.physical.burnable === 'boolean' && typeof c.physical.stealable === 'boolean');
    }
    for (const id of ['c7', 'c8', 'c9']) { assert.ok(by[id].layerHook === null || cs.layers.some(l => l.id === by[id].layerHook), id + ' hook layer'); }
    // at least one clue is burnable and one is not
    assert.ok(cs.clues.some(c => c.physical.burnable) || cs.omenClue, 'something can burn');
    // herb hut & castle split: definitive clues in those locations go inside, false/side stay outside
    for (const c of cs.clues) {
      if (c.location === 'lord_castle') assert.strictEqual(c.space, c.category === 'side' ? 'castle_ext' : 'castle_in');
      if (c.location === 'herbalist_shack') assert.strictEqual(c.space, (c.category === 'false' || c.category === 'side') ? 'hut_ext' : 'hut_in');
    }
  }
});

test('access gates: locked ward/guards/night forest with per-seed methods; every lock is openable', () => {
  let nightHut = 0, tokenHut = 0, summons = 0, disguise = 0, oldPactBond = 0, oldPact = 0;
  for (let i = 0; i < 200; i++) {
    const cs = S.generateCase(300 + i * 53);
    const g = cs.gates;
    for (const openId of ['tavern_in', 'square', 'stables_in', 'hut_ext', 'castle_ext']) { assert.ok(g[openId].open, openId + ' open'); }
    assert.strictEqual(g.hut_in.open, false); assert.strictEqual(g.hut_in.lock, 'ward'); assert.strictEqual(g.hut_in.gatekeeper, 'elyra');
    for (const m of ['offering', 'invite', 'stealth']) assert.ok(g.hut_in.methods.some(x => x.id === m), 'hut_in has ' + m);
    if (g.hut_in.methods.some(x => x.id === 'night')) nightHut++;
    if (g.hut_in.methods.some(x => x.id === 'token')) tokenHut++;
    assert.strictEqual(g.castle_in.open, false); assert.strictEqual(g.castle_in.gatekeeper, 'guard_cobra');
    for (const m of ['report', 'lady_invite', 'service']) assert.ok(g.castle_in.methods.some(x => x.id === m), 'castle_in has ' + m);
    const hasS = g.castle_in.methods.some(x => x.id === 'summons'), hasD = g.castle_in.methods.some(x => x.id === 'disguise');
    assert.ok(hasS !== hasD, 'castle variant is either summons or disguise, not both/neither');
    if (hasS) summons++; if (hasD) disguise++;
    for (const m of ['daylight', 'elyra_token']) assert.ok(g.forest.methods.some(x => x.id === m), 'forest has ' + m);
    const hasPact = cs.layers.some(l => l.id === 'old_pact');
    if (hasPact) { oldPact++; if (g.forest.methods.some(x => x.id === 'forest_bond')) oldPactBond++; }
    else assert.ok(!g.forest.methods.some(x => x.id === 'forest_bond'), 'forest_bond only with old_pact layer');
    assert.ok(typeof g.hut_in.refuse === 'string' && typeof g.castle_in.refuse === 'string');
  }
  assert.ok(nightHut > 30 && nightHut < 170, 'night ward variant sometimes: ' + nightHut);
  assert.ok(tokenHut > 30 && tokenHut < 170, 'token variant sometimes: ' + tokenHut);
  assert.ok(summons > 30 && disguise > 30, 'castle interior variants: summons ' + summons + ' disguise ' + disguise);
  assert.strictEqual(oldPactBond, oldPact, 'every old_pact case opens the night forest via forest_bond');
});

test('cast sheets: killer lies, frame is truthful but framed, source holder & witness know something', () => {
  for (let i = 0; i < 60; i++) {
    const cs = S.generateCase(2000 + i * 29);
    const k = cs.cast[cs.truth.killer], f = cs.cast[cs.truth.frame];
    assert.strictEqual(k.isKiller, true); assert.strictEqual(k.alibi.truthful, false);
    assert.ok(k.secret.includes(cs.truth.victim.alias) && k.secret.includes('I killed'), 'killer secret names the victim');
    assert.ok(k.knows.includes('killer:truth') && k.knows.some(x => x.startsWith('site:')) && k.knows.some(x => x.startsWith('source:')));
    assert.ok(k.breakingPoint && k.breakingPoint.evidence.length >= 3 && k.breakingPoint.witness, 'killer breaking point');
    assert.strictEqual(f.isFrame, true); assert.strictEqual(f.alibi.truthful, true);
    assert.ok(f.knows.includes('framed') && f.breakingPoint.evidence.includes('c4'), 'frame knows and clears via c4');
    const holder = cs.source.holder;
    if (holder !== cs.truth.killer) {
      const h = cs.cast[holder] || cs.extras[holder];
      assert.ok(h && h.knows.some(x => x.startsWith('source:')), 'non-killer source holder knows about the missing means: ' + holder);
    }
    const w = cs.cast[cs.witness.who] || cs.extras[cs.witness.who];
    assert.ok(w && w.knows.some(x => x.startsWith('witness:')), 'witness knows what they saw');
    assert.ok(cs.witness.breaksBy && cs.witness.breaksBy.kind && cs.witness.silent && cs.witness.whySilent);
    assert.notStrictEqual(cs.witness.who, cs.truth.killer);
    if (cs.witness.breaksBy.kind === 'lore') assert.ok(cs.magic.active, 'a lore witness only testifies when magic is awake');
    if (!cs.magic.active) assert.notStrictEqual(cs.witness.who, 'spirit_influence', 'no spirit witness when magic is off');
    if (cs.witness2 && cs.witness2.breaksBy.kind === 'lore') assert.ok(cs.magic.active, 'witness2 lore only with magic');
    assert.strictEqual(Object.keys(cs.extras).length, 18);
    assert.strictEqual(Object.keys(cs.cast).length, 6);
    // layers are owned by real characters and every layer owner knows about the layer
    for (const l of cs.layers) for (const o of l.owners) { const s = cs.cast[o] || cs.extras[o]; assert.ok(s, 'owner exists ' + o); assert.ok(s.knows.includes('layer:' + l.id), o + ' knows layer ' + l.id); }
  }
});

test('magic layer: active cases carry an omen clue that only lore-aware actors can read', () => {
  let on = 0, off = 0;
  for (let i = 0; i < 80; i++) {
    const cs = S.generateCase(4000 + i * 17);
    if (cs.magic.active) {
      on++;
      assert.ok(cs.omenClue, 'omen clue present');
      assert.strictEqual(cs.omenClue.id, 'o1'); assert.strictEqual(cs.omenClue.category, 'omen'); assert.strictEqual(cs.omenClue.omen, true);
      assert.deepStrictEqual(cs.omenClue.requires, { lore: true, actor: 'elyra' });
      assert.deepStrictEqual(cs.omenClue.discovery, ['omen']);
      assert.strictEqual(cs.omenClue.location, cs.murder.location);
      assert.strictEqual(cs.magic.omenClueId, 'o1');
      assert.ok(['pact', 'omen', 'herb', 'whisper'].includes(cs.magic.flavor));
    } else { off++; assert.strictEqual(cs.omenClue, null); assert.strictEqual(cs.magic.omenClueId, null); }
  }
  assert.ok(on > 20 && off > 10, 'both kinds generated: on ' + on + ' off ' + off);
});

test('checkCase catches tampering', () => {
  const base = S.generateCase(12345);
  assert.strictEqual(S.checkCase(base).ok, true);
  const mut = fn => { const c = JSON.parse(JSON.stringify(base)); fn(c); return S.checkCase(c); };
  assert.strictEqual(mut(c => { c.truth.frame = c.truth.killer; }).ok, false, 'frame == killer');
  assert.strictEqual(mut(c => { c.truth.killer = 'lord_harmon'; }).ok, false, 'Lord cannot be the killer');
  assert.strictEqual(mut(c => { c.clues[0].implicates = [c.truth.frame]; }).ok, false, 'definitive clue must implicate killer');
  assert.strictEqual(mut(c => { c.clues[3].implicates = []; }).ok, false, 'c4 must implicate frame');
  assert.strictEqual(mut(c => { c.gates.hut_in.open = true; }).ok, false, 'hut_in must stay locked');
  assert.strictEqual(mut(c => { c.gates.castle_in.open = true; }).ok, false, 'castle_in must stay locked');
  assert.strictEqual(mut(c => { c.gates.hut_in.methods = []; }).ok, false, 'closed gate needs a method');
  assert.strictEqual(mut(c => { c.gates.castle_in.methods[0].requires.npc = 'nobody'; }).ok, false, 'unknown npc in gate requires');
  assert.strictEqual(mut(c => { c.cast.mira.alibi.truthful = true; }).ok, false, 'killer alibi must be a lie');
  assert.strictEqual(mut(c => { c.witness.who = c.truth.killer; }).ok, false, 'killer cannot be the witness');
  assert.strictEqual(mut(c => { c.clues = c.clues.slice(0, 8); }).ok, false, 'nine clues required');
  assert.strictEqual(mut(c => { c.magic.active = true; c.omenClue = null; c.magic.omenClueId = null; }).ok, false, 'magic active needs omen');
  assert.strictEqual(mut(c => { c.murder.site = 'moon'; }).ok, false, 'unknown site');
  assert.strictEqual(mut(c => { c.source.holder = 'ghost_x'; }).ok, false, 'unknown source holder');
});

test('example case seed 12345: Mira killed Orvin Tanner, Bram is framed — coherent chain', () => {
  const cs = S.generateCase(12345);
  assert.strictEqual(cs.truth.killer, 'mira'); assert.strictEqual(cs.truth.frame, 'bram');
  assert.strictEqual(cs.truth.victim.alias, 'Orvin Tanner');
  assert.ok(['poison', 'blade', 'blunt', 'fall', 'decree'].includes(cs.truth.method.kind));
  assert.ok(cs.truth.method.label.length > 20 && cs.truth.motive.includes('Orvin Tanner'), 'generated motive and means');
  assert.ok(cs.source && cs.source.holder !== 'mira' && cs.source.holder !== 'bram', 'source holder is a third party: ' + cs.source.holder);
  assert.strictEqual(cs.clues[3].text.fragment, S.FRAME_LEAD.bram.fragment, 'planted tavern chit points at Bram');
  assert.ok(cs.cast.mira.secret.includes('I killed Orvin Tanner') && cs.cast.mira.alibi.truthful === false);
  assert.ok(cs.cast.mira.alibi.scapegoat === 'bram' && /near the square/.test(cs.cast.mira.alibi.claim));
  assert.ok(cs.layers.length >= 1 && cs.layers.length <= 2, '1-2 hidden layers');
  assert.ok(cs.layers.every(l => l.title && l.owners.length && l.summary), 'layers are described');
  assert.ok(cs.witness && cs.witness.who !== 'mira' && cs.witness.who !== 'bram' && cs.witness.breaksBy.kind);
  const summary = S.caseSummary(cs);
  assert.ok(/CASE seed 12345/.test(summary) && /killer: Mira/.test(summary) && /frame: Bram/.test(summary));
  assert.ok(cs.clues.every(c => !/undefined|NaN/.test(c.text.fragment + c.text.detail)), 'no template leaks');
});

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log('ok  ' + name); }
  catch (e) { failed++; console.error('FAIL ' + name + '\n   ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n   ') : e)); }
}
console.log('\n' + (tests.length - failed) + '/' + tests.length + ' story-core tests passed');
process.exit(failed ? 1 : 0);
