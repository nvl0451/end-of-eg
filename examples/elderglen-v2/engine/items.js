// Inventory runtime: executes typed item uses from the catalogue through deterministic kernel effects.
// Effects are declarative; checks use the pre-rolled RollPacket; the LLM never decides numbers or outcomes.
'use strict';
const C = require('./item-catalog.js');
const R = require('./rules.js');
const { resolveCheck, clamp } = require('./rng.js');
const { patchVisual, setProp } = require('./visual.js');
const { normalizeLocation, routes } = require('./world.js');

const KNOWN_EFFECT_KEYS = [
  'actorHp', 'targetHp', 'conditionAdd', 'conditionRemove', 'targetConditionAdd', 'targetConditionRemove',
  'affect', 'playerSuspicion', 'playerHeat', 'playerPublicity', 'playerWanted', 'strikeTarget',
  'light', 'setLight', 'smoke', 'fog', 'dust', 'weather', 'prop', 'sound', 'focus', 'shake', 'colorGrade',
  'hide', 'escape', 'moveActor', 'flag', 'clearFlag', 'journal', 'hintClue', 'tavernStep', 'villageStep', 'goalProgress'
];
const KNOWN_EFFECT_SET = new Set(KNOWN_EFFECT_KEYS);
const round2 = v => Math.round(v * 100) / 100;

function getActor(state, actorId) { return actorId === 'player' ? state.player : state.characters[actorId]; }
function ensureInventory(actor) { if (!Array.isArray(actor.inventory)) actor.inventory = []; return actor.inventory; }
function ensureInstance(state, def) {
  if (!state.items) state.items = {};
  if (!state.items[def.id]) state.items[def.id] = { id: def.id, name: def.name, category: def.category, desc: def.desc, consumable: def.consumable, location: null, holder: null };
  return state.items[def.id];
}
function listAsArray(v, fallback) { return Array.isArray(v) ? v : (v === undefined ? fallback : [v]); }

function addConditions(actor, raw, add = true) {
  const list = listAsArray(raw, []);
  if (!Array.isArray(actor.conditions)) actor.conditions = [];
  for (const c of list) {
    const cond = String(c || '').trim(); if (!cond) continue;
    if (add) { if (!actor.conditions.includes(cond)) actor.conditions.push(cond); }
    else actor.conditions = actor.conditions.filter(x => x !== cond);
  }
}

function applyHarm(state, targetId, delta) {
  const target = getActor(state, targetId); if (!target) return;
  const maxHp = target.maxHp || 100;
  const cur = target.hp === undefined ? maxHp : target.hp;
  const min = targetId === 'player' ? 1 : 0; // items never kill the player outright
  target.hp = clamp(cur + Number(delta || 0), min, maxHp);
  if (targetId !== 'player' && target.hp <= 0 && target.status === 'alive') {
    target.status = 'dead'; target.mode = 'dead'; target.hidden = false;
    state.journal.push(`${target.name} dies.`);
  }
}

function applyEffect(state, actorId, targetId, effect, ctx) {
  const actor = getActor(state, actorId);
  if (!actor || !effect || typeof effect !== 'object') return { cues: [], outcomeBits: [] };
  const cues = [], outcomeBits = [];
  const item = ctx.item, use = ctx.use;
  const other = targetId && targetId !== actorId ? getActor(state, targetId) : null;
  if (effect.actorHp !== undefined) { applyHarm(state, actorId, effect.actorHp); outcomeBits.push('hp ' + (effect.actorHp >= 0 ? '+' : '') + effect.actorHp); }
  if (effect.targetHp !== undefined) {
    const tid = other ? targetId : actorId;
    applyHarm(state, tid, effect.targetHp);
    outcomeBits.push((tid === actorId ? 'self' : tid) + ' hp ' + (effect.targetHp >= 0 ? '+' : '') + effect.targetHp);
  }
  if (effect.conditionAdd !== undefined) { addConditions(actor, effect.conditionAdd, true); outcomeBits.push('condition +'); }
  if (effect.conditionRemove !== undefined) { addConditions(actor, effect.conditionRemove, false); outcomeBits.push('condition -'); }
  if (other) {
    if (effect.targetConditionAdd !== undefined) addConditions(other, effect.targetConditionAdd, true);
    if (effect.targetConditionRemove !== undefined) addConditions(other, effect.targetConditionRemove, false);
  }
  // working magic: "warded" raises a real ward over the caster's location; well_tainted poisons the well there
  const condAdd = Array.isArray(effect.conditionAdd) ? effect.conditionAdd : (effect.conditionAdd !== undefined ? [effect.conditionAdd] : []);
  const condTarget = Array.isArray(effect.targetConditionAdd) ? effect.targetConditionAdd : (effect.targetConditionAdd !== undefined ? [effect.targetConditionAdd] : []);
  if (condAdd.includes('warded') || condTarget.includes('warded')) {
    try { require('./magic.js').raiseWard(state, { ownerId: actorId, location: actor.location, turn: state.meta.turn, label: actorId === 'player' ? 'Your ward' : ((actor.name || actorId) + "'s ward") }); } catch { /* ignore */ }
  }
  if (effect.flag === 'well_tainted') {
    try { require('./magic.js').taintWell(state, { by: actorId, location: actor.location, turn: state.meta.turn }); } catch { /* ignore */ }
  }
  if (effect.affect !== undefined) {
    const tgt = other ? targetId : (actorId !== 'player' ? actorId : null);
    if (tgt) { const res = R.addAffect(state, tgt, effect.affect); if (res && Object.keys(res).length) outcomeBits.push('affect'); }
  }
  for (const k of ['playerSuspicion', 'playerHeat', 'playerPublicity', 'playerWanted']) {
    if (effect[k] === undefined) continue;
    const d = Number(effect[k]) || 0;
    if (k === 'playerSuspicion') state.player.suspicion = round2(clamp((state.player.suspicion || 0) + clamp(d, -0.5, 0.5), 0, 1));
    else if (k === 'playerHeat') state.player.heat = clamp((state.player.heat || 0) + clamp(d, -3, 3), 0, 5);
    else if (k === 'playerPublicity') state.player.publicity = clamp((state.player.publicity || 0) + clamp(d, -3, 3), 0, 5);
    else state.player.wantedLevel = clamp((state.player.wantedLevel || 0) + clamp(d, -3, 3), 0, 5);
  }
  if (effect.strikeTarget !== undefined && other && other.status === 'alive') {
    R.addStrike(state, targetId, effect.strikeTarget, use.name);
    outcomeBits.push('strike +' + effect.strikeTarget);
  }
  // ----- visual state -----
  const vpatch = {};
  if (effect.light !== undefined) vpatch.lighting = { ...(vpatch.lighting || {}), ambient: clamp((state.visual.lighting.ambient || 0) + Number(effect.light), 0, 1) };
  if (effect.setLight !== undefined) vpatch.lighting = { ...(vpatch.lighting || {}), ambient: clamp(Number(effect.setLight), 0, 1) };
  if (effect.smoke !== undefined || effect.fog !== undefined || effect.dust !== undefined) {
    vpatch.atmosphere = {};
    if (effect.smoke !== undefined) vpatch.atmosphere.smoke = clamp(Number(effect.smoke), 0, 1);
    if (effect.fog !== undefined) vpatch.atmosphere.fog = clamp(Number(effect.fog), 0, 1);
    if (effect.dust !== undefined) vpatch.atmosphere.dust = clamp(Number(effect.dust), 0, 1);
  }
  if (effect.weather) vpatch.weather = effect.weather;
  if (effect.sound) vpatch.soundCue = String(effect.sound);
  if (effect.focus) vpatch.camera = { ...(vpatch.camera || {}), focus: String(effect.focus) };
  if (effect.shake !== undefined) vpatch.camera = { ...(vpatch.camera || {}), shake: clamp(Number(effect.shake), 0, 1) };
  if (effect.colorGrade) vpatch.colorGrade = effect.colorGrade;
  if (Object.keys(vpatch).length) cues.push(...patchVisual(state, vpatch));
  if (effect.prop) {
    const p = typeof effect.prop === 'string' ? { prop: effect.prop, mode: 'moved' } : effect.prop;
    cues.push(setProp(state, p.prop || p.name || 'prop', p.mode || p.state || 'moved'));
  }
  // ----- movement / stealth -----
  if (effect.hide !== undefined) { actor.hidden = !!effect.hide; outcomeBits.push(effect.hide ? 'hidden' : 'revealed'); }
  if (effect.escape || effect.moveActor) {
    let dest = null;
    if (effect.moveActor && effect.moveActor !== true && effect.moveActor !== 'escape') dest = normalizeLocation(effect.moveActor);
    if (!dest) dest = (routes[actor.location] || ['village_square']).find(l => l !== actor.location) || 'village_square';
    if (dest) {
      actor.location = dest; actor.hidden = false;
      if (actorId === 'player') state.visual.sceneId = dest;
      if (state.duel && state.duel.active && (actorId === 'player' || state.duel.opponent === actorId)) { state.duel.active = false; state.duel.result = 'escaped'; }
      outcomeBits.push('→ ' + dest);
    }
  }
  // ----- flags, journal, clues, progress -----
  if (effect.flag) { state.flags[String(effect.flag)] = true; outcomeBits.push('flag ' + effect.flag); }
  if (effect.clearFlag) { delete state.flags[String(effect.clearFlag)]; }
  if (effect.journal && actorId === 'player') state.journal.push(String(effect.journal).slice(0, 240));
  if (effect.hintClue !== undefined) {
    const count = Math.max(1, Math.min(3, Math.round(Number(effect.hintClue) || 1)));
    const pool = (state.clues || []).filter(c => !c.found);
    const offset = pool.length ? ((state.meta.turn || 0) + String(item.id).length + String(use.id).length) % pool.length : 0;
    const chosen = [];
    for (let i = 0; i < Math.min(count, pool.length); i++) chosen.push(pool[(offset + i) % pool.length]);
    for (const clue of chosen) {
      clue.hinted = (clue.hinted || 0) + 1;
      if (!Array.isArray(clue.hintedBy)) clue.hintedBy = [];
      if (!clue.hintedBy.includes(actorId)) clue.hintedBy.push(actorId);
    }
    ctx.hinted = chosen.map(c => ({ id: c.id, location: c.location }));
    if (actorId === 'player') {
      if (chosen.length) state.journal.push(`${item.name} points toward something hidden: ${chosen.map(c => c.location).join(', ')}.`);
      else state.journal.push(`${item.name} reveals nothing new.`);
    }
    outcomeBits.push(chosen.length ? 'hint ' + chosen.map(c => c.id + '@' + c.location).join(',') : 'no new hint');
  }
  if (effect.tavernStep !== undefined) {
    const before = state.progress.tavernStep || 0;
    state.progress.tavernStep = clamp(before + Math.round(Number(effect.tavernStep) || 0), 0, 2);
    state.flags.tavernStep = state.progress.tavernStep;
    if (state.progress.tavernStep !== before) { state.journal.push('The Gilded Ram passes a little further into your hands.'); R.updateProgress(state); }
    outcomeBits.push('Gilded Ram ' + state.progress.tavernStep + '/2');
  }
  if (effect.villageStep !== undefined) {
    if (state.progress.villageUnlocked) {
      const before = state.progress.villageStep || 0;
      state.progress.villageStep = clamp(before + Math.round(Number(effect.villageStep) || 0), 0, 2);
      state.flags.villageStep = state.progress.villageStep;
      if (state.progress.villageStep !== before) { state.journal.push('The village leans a little further toward you.'); R.updateProgress(state); }
      outcomeBits.push('village ' + state.progress.villageStep + '/2');
    } else outcomeBits.push('village still locked');
  }
  if (effect.goalProgress !== undefined && actorId !== 'player') {
    R.advanceGoal(state, actorId, item.name + ': ' + use.name, Number(effect.goalProgress) || 0);
    outcomeBits.push('goal +' + effect.goalProgress);
  }
  return { cues, outcomeBits };
}

// Execute one typed use of an inventory item. Returns { ok, reason? , result?, event?, visualCues? }.
function useInventoryItem(state, actorId, args = {}, ctx = {}) {
  const actor = getActor(state, actorId);
  if (!actor) return { ok: false, reason: 'unknown actor ' + actorId };
  if (actorId !== 'player' && actor.status !== 'alive') return { ok: false, reason: 'actor is not alive' };
  if (actorId === 'player' && (state.player.hp <= 0 || state.meta.phase !== 'playing')) return { ok: false, reason: 'player cannot act' };
  const itemId = String(args.itemId || '').trim();
  const def = C.getItemDef(itemId);
  if (!def) return { ok: false, reason: 'unknown item ' + itemId };
  const inventory = ensureInventory(actor);
  if (!inventory.includes(def.id)) return { ok: false, reason: 'item not in inventory: ' + def.id };
  const use = C.matchItemUse(def, args.use, { text: args.text || '', hasTarget: !!args.target });
  if (!use) return { ok: false, reason: 'unknown use for ' + def.name + ': ' + (args.use || '') };
  // target validation
  let targetId = null;
  if (use.target === 'other') {
    targetId = args.target ? String(args.target) : null;
    if (!targetId) return { ok: false, reason: def.name + ' (' + use.name + ') needs a target' };
    if (targetId === actorId) return { ok: false, reason: 'choose someone else as the target' };
    const target = targetId === 'player' ? state.player : (state.characters[targetId] || (state.offscreen && state.offscreen[targetId]));
    if (!target) return { ok: false, reason: 'unknown target ' + targetId };
    if (target.status && target.status !== 'alive') return { ok: false, reason: 'target is not available: ' + targetId };
    if (targetId === 'player') { if (actorId === 'player' || state.player.location !== actor.location) return { ok: false, reason: 'target is not here' }; }
    else if (target.offscreen || target.location !== actor.location) return { ok: false, reason: 'target is not here' };
  }
  // deterministic skill check (uses the turn's pre-rolled packet)
  let success = true, roll = null;
  if (use.check) {
    roll = resolveCheck(state, ctx.rollPacket, actorId, use.check.skill, use.check.difficulty || 'standard');
    success = !!roll.success;
  }
  const effect = success ? use.effect : (use.fail || {});
  const instance = ensureInstance(state, def);
  // The shut Black Keep gate can be acted on by the right item uses (explosives, acid, hammer, hook, rope):
  // the use breaches or climbs instead of its generic prop/escape effect.
  let keepSiege = null;
  try {
    const Gates = require('./gates.js');
    if (success && actorId === 'player' && actor.location === 'lord_castle' && !Gates.castleGateOpen(state) && !Gates.playerInsideKeep(state) && !state.player.jailed) {
      const Siege = require('./siege.js');
      const gu = Siege.gateUseFor(def.id, use.id);
      if (gu) {
        keepSiege = gu.mode === 'climb'
          ? Siege.climbKeep(state, { by: 'player', method: def.name + ' — ' + gu.how, turn: state.meta.turn })
          : Siege.damageGate(state, { power: gu.power, method: def.name + ' — ' + gu.how, by: 'player', turn: state.meta.turn });
      }
    }
  } catch { /* fall back to the generic effect */ }
  const fx = keepSiege ? { cues: [], outcomeBits: [keepSiege.log || 'the keep gate'] } : applyEffect(state, actorId, targetId, effect, { item: def, use, rollPacket: ctx.rollPacket });
  const consumed = use.consume !== undefined ? !!use.consume : !!def.consumable;
  if (consumed) {
    const inv = ensureInventory(actor); const idx = inv.indexOf(def.id); if (idx >= 0) inv.splice(idx, 1);
    instance.consumed = true; instance.holder = null; instance.location = null;
  }
  const outcome = success ? use.desc : (use.failText || (use.desc + ' — it does not go as planned.'));
  const effectKeys = Object.keys(effect);
  const payload = {
    itemId: def.id, itemName: def.name, useId: use.id, useName: use.name, desc: use.desc, outcome,
    success, consumed, target: targetId, roll: roll || null, effectKeys, hints: fx.hinted || null
  };
  const event = {
    type: 'ITEM_USED', actor: actorId, targets: targetId ? [targetId] : [], location: actor.location,
    payload, visualCue: { type: 'ITEM', itemId: def.id, useId: use.id, actor: actorId, target: targetId }
  };
  return {
    ok: true, result: { itemId: def.id, useId: use.id, useName: use.name, success, consumed, target: targetId, outcome, effectKeys, hints: fx.hinted || null },
    event, visualCues: fx.cues
  };
}

module.exports = { KNOWN_EFFECT_KEYS, KNOWN_EFFECT_SET, useInventoryItem, getActor };
