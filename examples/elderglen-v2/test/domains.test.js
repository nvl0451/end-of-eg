'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../public/scene/story-play.js');

test('An offering brings Elyra into the stillroom without opening other gates', () => {
  const s = game.start(6);
  s.errand('forest_herb');
  s.travel('herbalist_shack');
  assert.equal(s.intervene('force').ok, false);
  assert.equal(s.enterInterior().ok, false);
  assert.ok(s.tryGate('hut_in', 'offering').ok);
  s.enterInterior();
  assert.ok(s.snapshot().here.some(n => n.id === 'elyra'));
  const trust = s.G.run.trust.elyra || 0;
  assert.ok(s.intervene('help').ok);
  assert.ok(s.G.run.trust.elyra > trust);
  assert.equal(s.intervene('force').ok, false);
  s.leaveInterior();
  assert.equal(s.intervene('restore').ok, false);
  s.travel('lord_castle');
  assert.equal(s.enterInterior().ok, false);
});

test('Only a broken rowan ward leaves marks on the glass after a reload', () => {
  for (const action of ['force','help']) {
    const s = game.start(6);
    s.errand('forest_herb');
    s.travel('herbalist_shack');
    s.tryGate('hut_in','offering');
    s.enterInterior();
    assert.ok(s.intervene(action).ok);
    const saved = game.restore(game.serialize(s.G));
    assert.equal(saved.snapshot().sitePhase, 1);
    assert.equal(saved.snapshot().wardBroken, action === 'force');
    assert.ok(saved.intervene('restore').ok);
    assert.equal(saved.snapshot().wardBroken, false);
  }
});

test('The church requires old magic and rowan. Changes survive reload, travel and repair', () => {
  const mundane = game.start(1);
  mundane.errand('rowan_twig');
  mundane.travel('forest');
  assert.equal(mundane.intervene('force').ok, false);
  const s = game.start(6);
  s.errand('wait');
  assert.ok(s.travel('forest').ok);
  assert.equal(s.intervene('force').ok, false);
  s.errand('rowan_twig');
  const turn = s.G.run.turn;
  assert.ok(s.intervene('force').ok);
  assert.equal(s.G.run.turn, turn + 1);
  const saved = game.restore(game.serialize(s.G));
  assert.equal(saved.snapshot().sitePhase, 1);
  saved.travel('stables');
  assert.equal(saved.snapshot().sitePhase, 0);
  assert.ok(saved.intervene('help').ok);
  assert.ok(saved.intervene('restore').ok);
  assert.equal(saved.intervene('restore').ok, false);
  saved.travel('forest');
  assert.equal(saved.snapshot().sitePhase, 1);
  assert.equal(saved.intervene('force').ok, false);
  assert.deepEqual(saved.G.run.sites, {forest:1,stables_in:2});
});

test('The seal is inside the keep. Access and end-of-game checks apply', () => {
  const s = game.start(6);
  s.travel('lord_castle');
  assert.equal(s.intervene('help').ok,false);
  s.G.run.gatesOpen.castle_in = 'service';
  s.enterInterior();
  assert.ok(s.intervene('help').ok);
  s.G.run.verdict = 'solved';
  assert.equal(s.intervene('restore').ok,false);
  assert.deepEqual(s.snapshot().siteActions,[]);
});

test('The votive hollow gives up a name only after the parish register is read', () => {
  const s = game.start(6);
  s.errand('wait');
  assert.ok(s.travel('forest').ok);
  s.errand('rowan_twig');
  const hollow = session => session.snapshot().details.find(([id]) => id === 'witness')[2];
  const before = hollow(s);
  assert.ok(s.intervene('force').ok);
  assert.equal(hollow(s), before);
  assert.ok(s.intervene('restore').ok);
  assert.notEqual(hollow(s), before);
  const loaded = game.restore(game.serialize(s.G));
  assert.equal(loaded.snapshot().sitePhase, 2);
  assert.equal(hollow(loaded), hollow(s));
  assert.equal(loaded.intervene('force').ok, false);
});
