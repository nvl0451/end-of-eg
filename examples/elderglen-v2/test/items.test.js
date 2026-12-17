'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const C = require('../engine/item-catalog.js');
const ITEMS = require('../engine/items.js');
const W = require('../engine/world.js');
const { buildRollPacket } = require('../engine/rng.js');
const { executeTool } = require('../engine/commit.js');
const { parseRules } = require('../agents/intent.js');

function mk(seed = 1001) {
  return W.createSkeleton({ maxChars: 8, seed, persona: 'a detective', godEntity: 'Athena', difficulty: 'forgiving', language: 'English', castMode: 'full' });
}
function packet(state, overrides = {}) {
  const p = buildRollPacket(state.meta.seed, Math.max(1, state.meta.turn), ['player', ...state.roster]);
  for (const [actorId, skills] of Object.entries(overrides)) for (const [sk, val] of Object.entries(skills)) if (p.actors[actorId]) p.actors[actorId][sk] = val;
  return p;
}
function give(state, actorId, itemId) {
  const def = C.getItemDef(itemId); assert.ok(def, 'known item ' + itemId);
  const actor = actorId === 'player' ? state.player : state.characters[actorId];
  if (!actor.inventory.includes(itemId)) actor.inventory.push(itemId);
  state.items[itemId] = { id: def.id, name: def.name, category: def.category, desc: def.desc, consumable: def.consumable, holder: actorId, location: null, consumed: false };
}

test('item catalogue: 100 icon-sheet items + bonus fishing rod; exactly 10 typed uses each (1010 uses); categories match the icon catalogue', () => {
  assert.equal(C.catalogSize(), 100, 'the icon catalogue has 100 items');
  assert.equal(C.EXTRA_ITEMS.length, 1, 'one bonus item (fishing rod, absent from the icon sheet)');
  assert.equal(C.ITEMS.length, 101);
  assert.equal(C.usesCount(), 1010);
  const counts = {};
  for (const it of C.CATALOG_ITEMS) counts[it.category] = (counts[it.category] || 0) + 1;
  assert.deepEqual(counts, { weapon: 18, armor: 12, potion: 14, scroll: 12, tool: 12, treasure: 14, food: 8, gear: 8, quest: 2 });
  // The icon sheet really has no fishing rod; our extra item supplies it with 10 uses and Russian/English keywords.
  const rod = C.getItemDef('it_fishing_rod');
  assert.ok(rod && rod.extra === true && rod.uses.length === 10);
  assert.ok(rod.keywords.includes('удочка') && rod.keywords.includes('fishing rod'));
  assert.ok(!C.CATALOG_ITEMS.some(i => /fish|fishing rod|удоч/i.test(i.id + ' ' + i.name)), 'no rod among the 100 icons');

  // ids/categories stay in sync with the generated icon catalogue used by the visual layer
  const iconFile = path.join(__dirname, '..', 'public', 'item-icons.js');
  if (fs.existsSync(iconFile)) {
    const ctx = { window: {} }; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(iconFile, 'utf8'), ctx);
    const icons = Array.from(ctx.window.EGItemIcons.items, i => ({ id: String(i.id), category: String(i.category) }));
    assert.equal(icons.length, 100);
    assert.deepEqual(icons.map(i => i.id).sort(), C.CATALOG_ITEMS.map(i => i.id).sort(), 'catalog ids match icon items');
    for (const ic of icons) assert.equal(C.getItemDef(ic.id).category, ic.category, ic.id + ' category matches icon');
  }

  // structural validation of all 1010 uses
  for (const it of C.ITEMS) {
    assert.ok(it.desc && it.desc.length > 8, it.id + ' desc');
    assert.equal(it.uses.length, 10, it.id + ' must have 10 uses');
    assert.deepEqual(it.uses.map(u => u.id), ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9', 'u10'], it.id + ' use ids');
    for (const u of it.uses) {
      assert.ok(u.name && u.name.length >= 3, it.id + ' ' + u.id + ' name');
      assert.ok(u.desc && u.desc.length >= 8, it.id + ' ' + u.id + ' desc');
      assert.ok(u.effect && typeof u.effect === 'object' && Object.keys(u.effect).length >= 1, it.id + ' ' + u.id + ' effect');
      for (const k of Object.keys(u.effect)) assert.ok(ITEMS.KNOWN_EFFECT_SET.has(k), it.id + ' ' + u.id + ' unknown effect key ' + k);
      if (u.fail) for (const k of Object.keys(u.fail)) assert.ok(ITEMS.KNOWN_EFFECT_SET.has(k), it.id + ' ' + u.id + ' unknown fail key ' + k);
      if (u.target) assert.equal(u.target, 'other', it.id + ' ' + u.id + ' target');
      if (u.check) {
        assert.ok(['observation', 'charm', 'stealth', 'combat'].includes(u.check.skill), it.id + ' ' + u.id + ' check skill');
        assert.ok(['easy', 'standard', 'hard'].includes(u.check.difficulty), it.id + ' ' + u.id + ' check difficulty');
      }
    }
    // every item has a healthy mix of self and other-targeting uses
    const otherUses = it.uses.filter(u => u.target === 'other').length;
    assert.ok(otherUses >= 1, it.id + ' should have at least one use on someone else');
  }
});

test('starting placement: player and NPCs hold thematic items, all 101 items exist, the rest are spread across the 6 locations', () => {
  const s = mk(1002);
  assert.ok(s.player.inventory.includes('it_weathered_notebook'));
  assert.equal(s.player.inventory.includes('it0'), false, 'legacy placeholder gone');
  assert.ok(s.characters.bram.inventory.includes('it_tankard_ale'));
  assert.ok(s.characters.bram.inventory.includes('it_contract_debt'));
  assert.ok(s.characters.lord_harmon.inventory.includes('it_signet_ring'));
  assert.ok(s.characters.lady_harmon.inventory.includes('it_pearl_necklace'));
  assert.ok(s.characters.elyra.inventory.includes('it_grimoire'));
  assert.ok(s.characters.igan.inventory.includes('it_hand_axe'));
  assert.ok(s.characters.guard_adder.inventory.includes('it_spear'));
  assert.ok(s.characters.spy_red.inventory.includes('it_lockpick_set'));
  // Every catalogue item exists exactly once, either held by someone or lying in a valid location.
  for (const def of C.ITEMS) {
    const inst = s.items[def.id];
    assert.ok(inst, 'instance for ' + def.id);
    assert.equal(inst.consumed, false);
    if (inst.holder) {
      const holder = inst.holder === 'player' ? s.player : s.characters[inst.holder];
      assert.ok(holder, 'known holder ' + inst.holder);
      assert.ok(holder.inventory.includes(def.id), def.id + ' is in holder inventory');
      assert.equal(inst.location, null);
    } else {
      assert.ok(W.LOCATION_IDS.includes(inst.location), def.id + ' has a valid ground location');
    }
  }
  const ground = Object.values(s.items).filter(it => !it.holder && !it.consumed);
  assert.ok(ground.length >= 40, 'plenty of items to find: ' + ground.length);
  for (const loc of W.LOCATION_IDS) assert.ok(ground.filter(it => it.location === loc).length >= 5, loc + ' has items');
  // no duplicate inventory entries, every inventory entry is a real item
  const seen = new Set();
  for (const holder of [s.player, ...Object.values(s.characters)]) for (const id of holder.inventory) {
    assert.ok(C.getItemDef(id), 'inventory item is catalogued: ' + id);
    assert.ok(!seen.has(id), 'item is in two inventories at once: ' + id);
    seen.add(id);
  }
  const view = W.publicView(s);
  assert.ok(view.items.some(i => i.id === 'it_weathered_notebook' && i.uses.length === 10), 'carried items expose their 10 uses');
  assert.ok(Array.isArray(view.hereItems) && view.hereItems.length >= 5, 'items lying in the current location are listed');
});

test('inventory mechanics: TAKE_ITEM only local ground items, USE_ITEM consumes/keeps, needs targets, uses pre-rolled checks', () => {
  const s = mk(1003);
  s.meta.turn = 1;
  s.player.skills = { observation: 5, charm: 5, stealth: 5, combat: 5 };
  const rp = () => packet(s, { player: { observation: 1, charm: 1, stealth: 1, combat: 1 } });
  s.player.location = 'tavern'; s.characters.mira.location = 'tavern';

  // TAKE_ITEM: a ground item in the tavern can be picked up; one in another location cannot.
  const groundHere = Object.values(s.items).find(it => it.location === 'tavern' && !it.holder && !it.consumed);
  let r = executeTool(s, 'player', 'TAKE_ITEM', { itemId: groundHere.id }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, true);
  assert.ok(s.player.inventory.includes(groundHere.id));
  assert.equal(s.items[groundHere.id].holder, 'player');
  assert.equal(s.items[groundHere.id].location, null);
  r = executeTool(s, 'player', 'TAKE_ITEM', { itemId: groundHere.id }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /already in inventory/);
  const groundFar = Object.values(s.items).find(it => it.location === 'lord_castle' && !it.holder && !it.consumed);
  r = executeTool(s, 'player', 'TAKE_ITEM', { itemId: groundFar.id }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /not here/);
  // another character's item cannot simply be taken
  r = executeTool(s, 'player', 'TAKE_ITEM', { itemId: 'it_iron_key' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /belongs to someone else/);

  // Consumable healing potion: heal and consume
  give(s, 'player', 'it_healing_potion'); s.player.hp = 50;
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_healing_potion', use: 'u1' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.useId, 'u1');
  assert.equal(r.result.consumed, true);
  assert.equal(s.player.hp, 70);
  assert.ok(!s.player.inventory.includes('it_healing_potion'));
  assert.equal(s.items.it_healing_potion.consumed, true);
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_healing_potion', use: 'u1' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /not in inventory/);

  // Reusable tool: torch stays after use, light increases
  give(s, 'player', 'it_torch'); s.visual.lighting.ambient = 0.5; const lightBefore = s.visual.lighting.ambient;
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_torch', use: 'u1' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.consumed, false);
  assert.ok(s.player.inventory.includes('it_torch'));
  assert.ok(s.visual.lighting.ambient > lightBefore, 'light effect applied');

  // Target validation: poison vial u2 needs a target, and target must be present
  give(s, 'player', 'it_poison_vial');
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_poison_vial', use: 'u2' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /needs a target/);
  s.characters.mira.location = 'forest';
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_poison_vial', use: 'u2', target: 'mira' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, false);
  assert.match(r.rejected, /not here/);
  s.characters.mira.location = 'tavern'; const hpBefore = s.characters.mira.hp;
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_poison_vial', use: 'u2', target: 'mira' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.success, true, 'pre-rolled stealth 1 succeeds');
  assert.ok(s.characters.mira.hp < hpBefore);
  assert.ok(s.characters.mira.conditions.includes('poisoned'));

  // Skill check failure: a poor combat roll means the attack use fails but still produces an event (and keeps a non-consumed weapon)
  give(s, 'player', 'it_rusty_dagger'); s.player.skills = { observation: 0, charm: 0, stealth: 0, combat: 0 };
  const miraHp = s.characters.mira.hp;
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_rusty_dagger', use: 'u1', target: 'mira' }, { rollPacket: packet(s, { player: { combat: 100 } }), used: {} });
  assert.equal(r.ok, true);
  assert.equal(r.result.success, false);
  assert.equal(s.characters.mira.hp, miraHp, 'failed check applies no damage');
  assert.ok(s.player.inventory.includes('it_rusty_dagger'), 'weapon not consumed');
  assert.ok(s.eventLog.some(e => e.type === 'ITEM_USED' && e.payload.useId === 'u1'));

  // Unknown use / unknown item is rejected cleanly
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_torch', use: 'u99' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, false);
  r = executeTool(s, 'player', 'USE_ITEM', { itemId: 'it_nope', use: 'u1' }, { rollPacket: rp(), used: {} });
  assert.equal(r.ok, false);
});

test('every single use in the catalogue executes successfully through the kernel (101 items x 10 uses = 1010)', () => {
  let count = 0;
  for (const def of C.ITEMS) {
    const s = W.createSkeleton({ maxChars: 8, seed: 2000 + count, persona: 'a detective', godEntity: 'Athena', difficulty: 'forgiving', language: 'English', castMode: 'full' });
    s.meta.turn = 1;
    s.player.skills = { observation: 5, charm: 5, stealth: 5, combat: 5 };
    give(s, 'player', def.id);
    const mira = s.characters.mira;
    for (const u of def.uses) {
      // reset the volatile bits so uses do not poison each other's preconditions
      s.player.location = 'tavern'; s.player.hp = 100; s.player.maxHp = 100; s.player.conditions = []; s.player.hidden = false; s.player.suspicion = 0.1; s.player.heat = 0; s.player.publicity = 0; s.player.wantedLevel = 0;
      mira.location = 'tavern'; mira.hp = 100; mira.maxHp = 100; mira.status = 'alive'; mira.mode = 'calm'; mira.conditions = []; mira.hidden = false; mira.affect = { trust: 0, suspicion: 0.2, anger: 0.1, fear: 0, desire: 0 };
      s.duel = { active: false }; s.pendingEnding = undefined;
      s.visual.lighting.ambient = 1; s.visual.atmosphere = { fog: 0, smoke: 0, dust: 0, vignette: 0 }; s.visual.weather = { type: 'clear', intensity: 0, untilTurn: null };
      if (!s.player.inventory.includes(def.id)) s.player.inventory.push(def.id);
      s.items[def.id].holder = 'player'; s.items[def.id].location = null; s.items[def.id].consumed = false;
      const rp = buildRollPacket(s.meta.seed, 1, ['player', 'mira', ...s.roster]);
      rp.actors.player = { observation: 1, charm: 1, stealth: 1, combat: 1 };
      if (rp.actors.mira) rp.actors.mira = { observation: 1, charm: 1, stealth: 1, combat: 1 };
      const args = { itemId: def.id, use: u.id };
      if (u.target === 'other') args.target = 'mira';
      const fx = ITEMS.useInventoryItem(s, 'player', args, { rollPacket: rp });
      assert.equal(fx.ok, true, def.id + ' ' + u.id + ' (' + u.name + '): ' + (fx.reason || 'not ok'));
      assert.equal(fx.result.success, true, def.id + ' ' + u.id + ' (' + u.name + '): check failed with roll 1');
      assert.equal(fx.result.consumed, !!def.consumable, def.id + ' consumption flag');
      assert.equal(fx.event.type, 'ITEM_USED');
      assert.ok(fx.event.payload.useName === u.name);
      count++;
    }
  }
  assert.equal(count, 1010);
});

test('intent parser recognises carried-item uses and taking items from the ground', () => {
  const s = mk(1004);
  s.characters.mira.location = 'tavern';
  give(s, 'player', 'it_healing_potion');
  let intents = parseRules('I drink the healing potion.', s);
  assert.equal(intents[0].tool, 'USE_ITEM');
  assert.equal(intents[0].args.itemId, 'it_healing_potion');
  assert.equal(intents[0].args.use, 'u1');
  intents = parseRules('I offer the healing potion to Mira.', s);
  assert.equal(intents[0].tool, 'USE_ITEM');
  assert.equal(intents[0].args.itemId, 'it_healing_potion');
  assert.equal(intents[0].args.target, 'mira');
  assert.equal(C.getItemDef('it_healing_potion').uses.find(u => u.id === intents[0].args.use).target, 'other');
  // take a ground item that is actually in the tavern
  const here = Object.values(s.items).find(it => it.location === 'tavern' && !it.holder && !it.consumed && /loaf|bread|apple|torch|rope|key|dagger/i.test(it.name));
  assert.ok(here, 'a recognisable ground item in the tavern');
  // make sure it is unambiguous (avoid e.g. two items with the same word)
  s.items = Object.fromEntries(Object.entries(s.items).filter(([id]) => id === here.id || id === 'it_weathered_notebook' || id === 'it_healing_potion'));
  s.player.inventory = ['it_weathered_notebook', 'it_healing_potion'];
  intents = parseRules('I pick up the ' + here.name + '.', s);
  assert.equal(intents[0].tool, 'TAKE_ITEM');
  assert.equal(intents[0].args.itemId, here.id);
  // a carried tool still parses as a use, not a search/look
  give(s, 'player', 'it_torch');
  intents = parseRules('I light the torch.', s);
  assert.equal(intents[0].tool, 'USE_ITEM');
  assert.equal(intents[0].args.itemId, 'it_torch');
});
