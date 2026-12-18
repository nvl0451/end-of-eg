// Deterministic tool executor (characters + director). Agents only propose commands; this is the only place state changes.
'use strict';
const { clamp, resolveCheck, SKILLS, DIFFS } = require('./rng.js');
const { normalizeLocation, routes, appendEvent, presentAt, actorsAlive, getActor, LOCATION_IDS, MAX_STRIKES } = require('./world.js');
const { validateToolCall } = require('./registry.js');
const { patchVisual, setProp } = require('./visual.js');
const R = require('./rules.js');
const P = require('./plans.js');
const ITEMS = require('./items.js');
const ST = require('./story.js');
const E = require('./epics.js');
const T = require('./trial.js');
const CP = require('./counterplay.js');
const D = require('./deduction.js');
const Social = require('./social.js');
const LW = require('./lifeworld.js');
const Blast = require('./blast.js');
const SR = require('./showrunner.js');
const Gates = require('./gates.js');
const Jail = require('./jail.js');
const { str, num, round2 } = R;

const PRIORITY = { MOVE: 10, HIDE: 11, FLEE: 12, ADAPT_PLAN: 15, LOOK: 20, SEARCH: 21, INTERACT: 22, TAKE_ITEM: 23, USE_ITEM: 24, DROP_PROP: 25, WORK: 26, SAY: 30, SHARE_RUMOR: 31, LIE: 31, OFFER: 32, SEDUCE: 33, HELP: 34, THREATEN: 35, GIVE_CLUE: 36, REPORT: 40, DETAIN: 41, ATTACK: 50, DEFEND: 51, CHALLENGE_DUEL: 52, STEAL: 53, ACCUSE: 60, CONFESS: 61, FOLLOW: 62, WAIT: 99 };

function okResult(actorId, tool, extra = {}) { return { ok: true, actor: actorId, tool, events: [], visualCues: [], result: {}, ...extra }; }
function rejectResult(actorId, tool, reason) { return { ok: false, actor: actorId, tool, events: [], visualCues: [], result: null, rejected: reason }; }
function titleNameSafe(state, id) { const c = state.characters && state.characters[id]; return c ? c.name : id; }
function pushEvent(state, res, evt) {
  const e = appendEvent(state, evt);
  res.events.push(e.id);
  if (e.visualCue) res.visualCues.push(e.visualCue);
  return e;
}
function targetRef(state, id) {
  if (id === 'player') return state.player;
  return state.characters[id] || null;
}
function samePlace(a, b) { return !!a && !!b && a.location === b.location; }
function visibleToActor(state, actorId, target) {
  if (!target || target.status && target.status !== 'alive' && target.status !== undefined) return false;
  if (target.id === 'player' && state.player && state.player.jailed) return false;
  // a character inside the keep behind a shut gate cannot see or reach the player unless the player is inside too
  if (actorId !== 'player' && target.id === 'player' && Gates.hiddenInKeep(state, state.characters[actorId])) return false;
  if (!samePlace(getActor(state, actorId), target)) return false;
  if (target.hidden && (actorId !== 'player' && actorId !== target.id)) return false;
  return true;
}

function startDuel(state, actorId, targetId, args, rollPacket, res) {
  const target = state.characters[targetId];
  if (!target || target.status !== 'alive') return rejectResult(actorId, 'CHALLENGE_DUEL', 'opponent is not available');
  if (target.location !== state.player.location) return rejectResult(actorId, 'CHALLENGE_DUEL', 'opponent must be at your location');
  if (state.duel && state.duel.active) return rejectResult(actorId, 'CHALLENGE_DUEL', 'a duel is already active');
  state.duel = { active: true, opponent: targetId, round: 0, playerHp: state.player.hp, opponentHp: target.hp || 100, location: state.player.location, stakes: str(args.stakes || 'honour', 140), startedTurn: state.meta.turn, result: null, log: [], resolvedTurn: null };
  target.mode = 'fighting';
  target.orders = { ...target.orders, duty: 'duel', target: 'player', reason: 'deathmatch', assignedBy: actorId };
  pushEvent(state, res, { type: 'DUEL_START', actor: actorId, targets: [targetId], location: state.player.location, payload: { opponent: targetId, stakes: state.duel.stakes }, visualCue: { type: 'DUEL', opponent: targetId } });
  res.result = { opponent: targetId, stakes: state.duel.stakes };
  return res;
}
function duelRound(state, actorId, targetId, move, rollPacket, res) {
  const d = state.duel;
  if (!d || !d.active) return null;
  if (d.resolvedTurn === state.meta.turn) return res;
  const opp = state.characters[d.opponent];
  if (!opp || opp.status !== 'alive') { d.active = false; d.result = 'won'; return res; }
  d.round++;
  const attackerIsPlayer = actorId === 'player';
  const atkId = attackerIsPlayer ? 'player' : opp.id;
  const defId = attackerIsPlayer ? opp.id : 'player';
  const atkSkill = getActor(state, atkId).skills.combat || 0;
  const defSkill = getActor(state, defId).skills.combat || 0;
  const atkRoll = rollPacket && rollPacket.actors[atkId] ? rollPacket.actors[atkId].combat : 50;
  const defRoll = rollPacket && rollPacket.actors[defId] ? rollPacket.actors[defId].combat : 50;
  const tactic = { strike: { hit: 0, dmg: 1, crit: 0.12 }, guard: { hit: -0.15, dmg: 1, crit: 0.06 }, feint: { hit: -0.1, dmg: 1, crit: 0.35 }, dodge: { hit: -0.2, dmg: 1, crit: 0.05 } }[move] || { hit: 0, dmg: 1, crit: 0.12 };
  const pHitChance = clamp(0.55 + 0.075 * atkSkill - 0.035 * (getActor(state, defId).level || 3) + tactic.hit, 0.15, 0.93);
  const pSuccess = atkRoll <= Math.round(pHitChance * 100);
  let text = '';
  if (pSuccess) {
    const dmg = Math.max(4, Math.round((10 + (atkRoll % 12) + atkSkill * 2.5) * tactic.dmg));
    if (attackerIsPlayer) d.opponentHp = Math.max(0, d.opponentHp - dmg); else d.playerHp = Math.max(0, d.playerHp - dmg);
    text = `${attackerIsPlayer ? 'You strike' : opp.name + ' strikes'} for ${dmg}.`;
  } else text = `${attackerIsPlayer ? 'Your strike misses' : opp.name + ' misses'}.`;
  if (d.opponentHp <= 0) {
    d.active = false; d.result = 'won'; d.resolvedTurn = state.meta.turn;
    opp.status = 'dead'; opp.mode = 'dead'; opp.hidden = false; state.player.hp = d.playerHp;
    pushEvent(state, res, { type: 'DUEL_WON', actor: 'player', targets: [opp.id], location: d.location, payload: { text: text + ' ' + opp.name + ' falls.' }, visualCue: { type: 'DUEL_END', result: 'won' } });
    state.journal.push(`${opp.name} falls in the deathmatch.`);
    R.updateProgress(state);
  } else if (d.playerHp <= 0) {
    d.active = false; d.result = 'lost'; d.resolvedTurn = state.meta.turn; state.player.hp = 0;
    pushEvent(state, res, { type: 'DUEL_LOST', actor: opp.id, targets: ['player'], location: d.location, payload: { text: text + ' You fall.' }, visualCue: { type: 'DUEL_END', result: 'lost' } });
    state.pendingEnding = { reason: 'deathmatch', text: `You fall to ${opp.name} in the deathmatch.`, npc: opp.id };
  } else {
    d.resolvedTurn = state.meta.turn; state.player.hp = d.playerHp;
    pushEvent(state, res, { type: 'DUEL_ROUND', actor: actorId, targets: [defId], location: d.location, payload: { round: d.round, text, playerHp: d.playerHp, opponentHp: d.opponentHp }, visualCue: { type: 'STRIKE', actor: actorId, target: defId } });
  }
  d.log.push({ round: d.round, move, text, playerHp: d.playerHp, opponentHp: d.opponentHp });
  res.result = { round: d.round, move, text, playerHp: d.playerHp, opponentHp: d.opponentHp, result: d.result || null };
  return res;
}

function executeTool(state, actorId, toolName, rawArgs, ctx = {}) {
  const name = String(toolName || '').toUpperCase();
  const v = validateToolCall({ tool: name, args: rawArgs || {} }, 'character');
  if (!v.ok) return rejectResult(actorId, name, v.reason);
  const args = v.args;
  const actor = getActor(state, actorId);
  if (!actor) return rejectResult(actorId, name, 'unknown actor ' + actorId);
  if (actorId !== 'player' && actor.status !== 'alive') return rejectResult(actorId, name, 'actor is not alive');
  if (actorId === 'player' && (state.player.hp <= 0 || state.meta.phase !== 'playing')) return rejectResult(actorId, name, 'player cannot act');
  if (actorId === 'player' && Jail.isJailed(state)) return rejectResult(actorId, name, 'you are locked in the cells under the keep');
  // a blow commits you to the spot: no slipping away in the same turn you strike someone
  if (actorId === 'player' && ctx.used && ctx.used.playerStruck && ['MOVE', 'FLEE', 'HIDE'].includes(name)) return rejectResult(actorId, name, 'you struck a blow this turn — you are still standing over them and cannot slip away');
  const rollPacket = ctx.rollPacket;
  const turn = state.meta.turn;
  ctx.used = ctx.used || {};
  const u = ctx.used[actorId] || (ctx.used[actorId] = { count: 0, tools: {} });
  const maxCommands = actorId === 'player' ? 4 : 2;
  if (u.count >= maxCommands) return rejectResult(actorId, name, 'too many commands for this actor this turn');
  const toolDef = v.tool;
  const key = name;
  // social referee hints (LLM read of the player's action this turn; absent in direct kernel calls -> neutral)
  const hintFor = (tid) => {
    const rd = ctx.read && typeof ctx.read === 'object' ? ctx.read : null;
    if (!rd) return null;
    const th = rd.targets && rd.targets[tid] ? rd.targets[tid] : null;
    return th ? { ...th, approach: th.approach || rd.approach } : { approach: rd.approach };
  };
  if (toolDef.maxPerTurn && (u.tools[key] || 0) >= toolDef.maxPerTurn) return rejectResult(actorId, name, toolDef.maxPerTurn === 1 ? `tool ${name} once per turn` : `tool ${name} at most ${toolDef.maxPerTurn} times per turn`);
  const res = okResult(actorId, name);
  const loc = actor.location;
  // Shut keep gate: the player on the step cannot reach Lord/Lady inside (SAY is converted to speech at the gate below).
  if (actorId === 'player' && name !== 'SAY' && state.story) {
    const targetArg = args.target && args.target !== 'player' && state.characters[args.target] ? args.target : null;
    const toArg = (name === 'GIVE_CLUE' || name === 'REPORT') && args.to && state.characters[args.to] ? args.to : null;
    const blocked = targetArg || toArg;
    if (blocked && Gates.hiddenInKeep(state, state.characters[blocked])) return rejectResult(actorId, name, 'the keep gate is shut — ' + state.characters[blocked].name + ' is inside and out of reach from the step');
  }
  const storyBefore = state.story ? ST.snap(state) : null;
  // Lord/Lady Harmon: they may interrogate each other, but only in one direction per turn.
  const spouseQ = P.spouseInterrogation(state, actorId, name, args);
  if (spouseQ && state.meta.spouseQuarrelTurn === turn && state.meta.spouseQuarrelBy && state.meta.spouseQuarrelBy !== actorId) {
    return rejectResult(actorId, name, 'the Harmon couple already had their quarrel this turn — only one of them can interrogate the other per turn');
  }

  switch (name) {
    case 'MOVE': {
      const to = normalizeLocation(args.to);
      if (!to) return rejectResult(actorId, name, 'unknown location ' + args.to);
      if (actorId === 'player' && state.player && state.player.jailed) return rejectResult(actorId, name, 'you are locked in the cells under the keep until turn ' + state.player.jailed.untilTurn + ' (or break out)');
      if (actorId === 'player' && to === 'tavern') {
        try { const CON = require('./consequences.js'); if (CON.isBarredFromTavern(state, turn)) return rejectResult(actorId, name, 'you are barred from the Gilded Ram until turn ' + CON.tavernBanUntil(state)); } catch { /* ignore */ }
      }
      if (state.duel && state.duel.active && (actorId === 'player' || state.duel.opponent === actorId)) return rejectResult(actorId, name, 'you cannot walk away from a deathmatch');
      if (actorId === 'lord_harmon' && to !== 'lord_castle') {
        try { const Wt = require('./watch.js'); const openLord = ((state.legal && state.legal.warrants) || []).some(w => w.status === 'open' && w.againstLord); if (Wt.hasActiveHunt(state) || openLord) return rejectResult(actorId, name, 'the Lord rules from the keep; the watch does the chasing'); } catch { /* ignore */ }
      }
      if (actorId !== 'player' && to !== 'lord_castle') {
        let inside = false; try { inside = Gates.insideKeep(state, actor); } catch { /* ignore */ }
        if (inside) return rejectResult(actorId, name, 'the keep gate is barred — you stay inside');
      }
      const from = actor.location;
      let interceptHit = null;
      if (to !== from) {
        try { const w = require('./magic.js').rootingWard(state, actorId, from); if (w) return rejectResult(actorId, name, 'the ward "' + w.label + '" holds your feet here — break the circle first'); } catch { /* ignore */ }
        actor.location = to; actor.hidden = false;
        if (actorId !== 'player' && actor.inKeep && to !== 'lord_castle') actor.inKeep = false;
        if (actorId === 'player') {
          state.player.insideKeep = false;
          state.visual.sceneId = to; res.visualCues.push({ type: 'SCENE', location: to });
          // walking onto waiting watchmen while wanted: seized on the spot, no free blow from inside their reach
          try { interceptHit = require('./watch.js').intercept(state, 'player', turn); if (interceptHit) pushEvent(state, res, interceptHit.event); } catch { /* ignore */ }
        } else res.visualCues.push({ type: 'NPC_MOVE', actor: actorId, from, to });
        pushEvent(state, res, { type: 'MOVE', actor: actorId, location: to, payload: { from, to }, visualCue: { type: 'MOVE', actor: actorId, from, to } });
      }
      res.result = { from, to, ...(interceptHit ? { jailed: true, arrested: true } : {}) };
      break;
    }
    case 'LOOK': {
      pushEvent(state, res, { type: 'LOOK', actor: actorId, location: loc, payload: { target: str(args.target, 80) }, visualCue: { type: 'FOCUS', target: str(args.target, 80) } });
      res.result = R.describeScene(state, loc);
      break;
    }
    case 'SEARCH': {
      const isNpc = actorId !== 'player';
      const npcAllowed = !isNpc || R.canNpcFindClue(state, actor);
      // cat-and-mouse #3/#4: a lead makes the search focused; blind rummaging is harder, noisier and finds at most one thing
      const plan = isNpc ? null : CP.searchPlan(state, loc, args);
      const checkDiff = isNpc ? 'hard' : (plan.blind ? 'hard' : (args.difficulty || 'standard'));
      const check = resolveCheck(state, rollPacket, actorId, 'observation', checkDiff);
      const target = str(args.target || args.detail || 'the area', 100);
      const found = [];
      if (check.success && npcAllowed) {
        const cand = state.clues.filter(c => {
          if (actorId === 'player') {
            if (c.found) return false;
            if (!ST.searchAccessible(state, c, loc)) return false;   // S3 space-scoped search: interiors stay hidden until the gate opens
          } else if ((c.knownBy || []).includes(actorId)) return false;
          const holderHere = c.holder && state.characters[c.holder] && state.characters[c.holder].location === loc && state.characters[c.holder].status === 'alive';
          return c.location === loc || holderHere;
        }).slice(0, isNpc ? 1 : (plan ? plan.maxFind : 2));
        for (const c of cand) {
          if (R.discoverClueFor(state, actorId, c, 'search')) {
            found.push(c.id);
            if (isNpc) { actor.searchCooldownUntil = state.meta.turn + 5; state.meta.lastNpcClueTurn = state.meta.turn; }
          }
        }
        if (actorId === 'player') {
          const cpEvs = CP.afterPlayerSearch(state, { loc, target, success: check.success, found, plan });
          for (const evt of cpEvs) pushEvent(state, res, evt);
          if (found.length) ST.afterSearch(state);
        }
      } else if (actorId === 'player') {
        const cpEvs = CP.afterPlayerSearch(state, { loc, target, success: check.success, found, plan });
        for (const evt of cpEvs) pushEvent(state, res, evt);
      }
      res.result = { skill: 'observation', roll: check.roll, chance: check.chance, success: check.success, found, target, lead: plan ? !!plan.lead : null, blind: plan ? !!plan.blind : null, ...(isNpc && !npcAllowed ? { clueSearch: false } : {}) };
      res.visualCues.push({ type: 'SEARCH', actor: actorId, location: loc, success: check.success });
      pushEvent(state, res, { type: 'SEARCH', actor: actorId, location: loc, payload: { target, success: check.success, found, lead: plan ? !!plan.lead : null, blind: plan ? !!plan.blind : null }, roll: check, visualCue: { type: 'SEARCH', actor: actorId, location: loc } });
      break;
    }
    case 'SAY': {
      const text = str(args.text, 420); if (!text) return rejectResult(actorId, name, 'empty speech');
      const volume = ['whisper', 'public', 'shout'].includes(args.volume) ? args.volume : 'public';
      let targetId = args.target && (args.target === 'player' || state.characters[args.target]) ? args.target : null;
      if (actorId === 'player' && targetId && targetId !== 'player') {
        const tc = state.characters[targetId];
        // addressing someone who is not in the room (or is inside the keep behind a shut gate) is speech where you stand
        if (!tc || tc.status !== 'alive' || tc.location !== loc || tc.hidden || Gates.hiddenInKeep(state, tc)) targetId = null;
      }
      if (actorId !== 'player' && targetId && targetId !== 'player') { const tc = state.characters[targetId]; if (!tc || tc.location !== loc) return rejectResult(actorId, name, titleNameSafe(state, targetId) + ' is not here'); }
      const speakerName = actorId === 'player' ? 'You' : (actor.name || 'Someone');
      const e = pushEvent(state, res, { type: 'SAY', actor: actorId, targets: targetId ? [targetId] : [], location: loc, payload: { text, target: targetId, volume, name: speakerName }, visualCue: { type: 'SPEECH', actor: actorId, name: speakerName, text, target: targetId, volume } });
      res.result = { text, eventId: e.id, target: targetId, volume };
      if (actorId === 'player') {
        const rd = ctx.read || null;
        if (targetId && targetId !== 'player') {
          CP.onPlayerSpeech(state, targetId, text);
          const th = rd && rd.targets ? rd.targets[targetId] : null;
          const hint = th ? { ...th, approach: th.approach || rd.approach } : (rd ? { approach: rd.approach } : null);
          const soc = Social.resolve(state, { targetId, tool: 'SAY', text, turn, hint });
          for (const evt of (soc.events || [])) pushEvent(state, res, evt);
          res.result.social = soc.result || { outcome: soc.outcome };
        } else if (!targetId) {
          // speaking to the room (no target): everyone present hears it and reacts to the referee's read
          CP.onPlayerSpeech(state, null, text);
          const soc = Social.resolveRoom(state, { text, volume, turn, hint: rd ? { hostile: rd.hostile, approach: rd.approach } : null });
          for (const evt of (soc.events || [])) pushEvent(state, res, evt);
          res.result.social = soc.result || { outcome: soc.outcome };
        }
        // public slander against the Lord (judged by the social referee, not keywords) is a crime
        if (rd && rd.defamesLord && volume !== 'whisper') {
          const wits = R.witnessedBy(state, loc, actorId);
          const crime = R.addCrime(state, 'player', 'slander', loc, wits, { againstLord: true, warrant: true, reason: 'slander against Lord Harmon' });
          res.result.slander = { crimeId: crime.id };
        }
      }
      break;
    }
    case 'INTERACT': {
      const target = str(args.target, 80), verb = str(args.verb, 30);
      if (/light|ignite/i.test(verb) || /lamp|candle|torch|hearth/i.test(target)) {
        if (/douse|extinguish/i.test(verb)) { patchVisual(state, { lighting: { ambient: Math.max(0.05, state.visual.lighting.ambient - 0.2) } }); setProp(state, target, 'out'); }
        else { patchVisual(state, { lighting: { ambient: Math.min(1, state.visual.lighting.ambient + 0.2) } }); setProp(state, target, 'burning'); }
        res.visualCues.push({ type: 'LIGHT', target, verb });
      } else {
        state.props[target] = verb; res.visualCues.push({ type: 'PROP', target, verb });
      }
      pushEvent(state, res, { type: 'INTERACT', actor: actorId, location: loc, payload: { target, verb }, visualCue: { type: 'INTERACT', target, verb } });
      res.result = { target, verb };
      break;
    }
    case 'USE_ITEM': {
      const fx = ITEMS.useInventoryItem(state, actorId, args, { rollPacket });
      if (!fx.ok) return rejectResult(actorId, name, fx.reason);
      for (const cue of fx.visualCues || []) res.visualCues.push(cue);
      pushEvent(state, res, fx.event);
      res.result = fx.result;
      break;
    }
    case 'TAKE_ITEM': {
      const id = str(args.itemId, 60);
      const clue = state.clues.find(c => c.id === id);
      if (clue) {
        if (!(clue.location === loc || clue.holder === actorId)) return rejectResult(actorId, name, 'clue is not here');
        const ok = R.discoverClueFor(state, actorId, clue, 'take');
        res.result = { clueId: id, found: ok };
        pushEvent(state, res, { type: 'TAKE_ITEM', actor: actorId, location: loc, payload: { itemId: id, clue: true }, visualCue: { type: 'TAKE', actor: actorId, itemId: id } });
      } else {
        const inst = state.items[id];
        if (!inst) return rejectResult(actorId, name, 'item not available: ' + id);
        if (actor.inventory.includes(id)) return rejectResult(actorId, name, 'item already in inventory: ' + id);
        if (inst.consumed) return rejectResult(actorId, name, 'item was already used up: ' + id);
        if (inst.holder && inst.holder !== actorId) return rejectResult(actorId, name, 'item belongs to someone else: ' + id);
        if (!inst.holder && inst.location && inst.location !== loc) return rejectResult(actorId, name, 'item is not here: ' + id);
        inst.holder = actorId; inst.location = null;
        actor.inventory.push(id);
        pushEvent(state, res, { type: 'TAKE_ITEM', actor: actorId, location: loc, payload: { itemId: id, itemName: inst.name }, visualCue: { type: 'TAKE', actor: actorId, itemId: id } });
        res.result = { itemId: id, itemName: inst.name };
      }
      break;
    }
    case 'GIVE_CLUE': {
      const targetId = args.to && (args.to === 'player' || state.characters[args.to]) ? args.to : null;
      const clue = state.clues.find(c => c.id === args.clueId);
      if (!targetId || !clue) return rejectResult(actorId, name, 'target or clue unknown');
      const target = getActor(state, targetId);
      if (!target || target.location !== loc) return rejectResult(actorId, name, 'target not present');
      const knows = actorId === 'player' ? clue.found : ((clue.knownBy || []).includes(actorId) || clue.holder === actorId);
      if (!knows) return rejectResult(actorId, name, 'you do not know that clue');
      if (actorId === 'player' && (clue.state === 'destroyed' || clue.lost)) return rejectResult(actorId, name, 'that evidence is lost — it was destroyed before it could be secured');
      if (actorId === 'player') {
        const we = CP.witnessEntry(state, targetId);
        if (we && we.retracted && (state.meta.turn || 0) < (we.lockUntil || 0)) return rejectResult(actorId, name, titleNameSafe(state, targetId) + ' is too frightened to look at evidence right now — protect and re-secure them first');
      }
      if (targetId === 'player') R.discoverClueFor(state, 'player', clue, 'given');
      else {
        target.beliefs.cluesKnown = target.beliefs.cluesKnown || [];
        if (!target.beliefs.cluesKnown.includes(clue.id)) target.beliefs.cluesKnown.push(clue.id);
        if (!clue.knownBy) clue.knownBy = [];
        if (!clue.knownBy.includes(targetId)) clue.knownBy.push(targetId);
        R.addAffect(state, targetId, { trust: 0.1 });
      }
      pushEvent(state, res, { type: 'CLUE_SHARED', actor: actorId, targets: [targetId], location: loc, payload: { clueId: clue.id, fragment: clue.fragment }, visualCue: { type: 'GIVE_CLUE', actor: actorId, to: targetId, clueId: clue.id } });
      if (actorId === 'player' && targetId !== 'player') {
        const pres = ST.storySocial(state, targetId, 'present', { clueId: clue.id });
        res.result = { to: targetId, clueId: clue.id, storyPresented: !!pres.ok, presented: pres.presented || null };
        CP.onGiveClue(state, targetId, clue);
      } else res.result = { to: targetId, clueId: clue.id };
      break;
    }
    case 'SHARE_RUMOR': case 'LIE': {
      const text = str(args.text || args.claim, 220); if (!text) return rejectResult(actorId, name, 'empty rumor');
      if (actorId !== 'player' && state.meta.lastNpcRumorTurn === state.meta.turn) return rejectResult(actorId, name, 'a rumour is already stirring in the village this turn');
      const rumor = R.addRumor(state, actorId, text, { truthValue: name === 'LIE' ? 0.1 : 0.6, targets: args.targets, location: args.location || loc });
      if (actorId !== 'player') state.meta.lastNpcRumorTurn = state.meta.turn;
      const last = state.eventLog[state.eventLog.length - 1]; res.events.push(last.id);
      res.result = { rumorId: rumor.id, targets: rumor.targets };
      // slander against the Lord / his house is a crime — the referee's read decides whether these words defame him
      if (actorId === 'player' && ctx.read && ctx.read.defamesLord) {
        const wits = R.witnessedBy(state, loc, actorId);
        const crime = R.addCrime(state, 'player', 'slander', loc, wits, { againstLord: true, warrant: true, reason: 'spreading slander against Lord Harmon' });
        res.result.slander = { crimeId: crime.id };
      }
      break;
    }
    case 'FOLLOW': {
      const targetId = args.target && (args.target === 'player' || state.characters[args.target]) ? args.target : null;
      if (!targetId || targetId === actorId) return rejectResult(actorId, name, 'invalid target');
      actor.orders = { duty: 'follow', assignedBy: actorId, target: targetId, reason: str(args.mode || 'follow', 30), priority: 1 };
      if (targetId === 'player') {
        const t = state.player;
        actor.beliefs.playerLastKnown = { location: t.location, turn, source: 'sighting', confidence: 0.9 };
        actor.searchState.lastKnownPlayer = actor.beliefs.playerLastKnown;
        actor.searchState.previousBelief = null;
      }
      pushEvent(state, res, { type: 'FOLLOW', actor: actorId, targets: [targetId], location: loc, payload: { target: targetId }, visualCue: { type: 'PATH', actor: actorId, target: targetId } });
      res.result = { target: targetId };
      break;
    }
    case 'HIDE': {
      try { const w = require('./magic.js').rootingWard(state, actorId, loc); if (w) return rejectResult(actorId, name, 'the ward "' + w.label + '" leaves no shadow to hide in'); } catch { /* ignore */ }
      actor.hidden = true;
      if (args.stealthCheck) { /* hidden flag already covers detection in this deterministic core */ }
      pushEvent(state, res, { type: 'HIDE', actor: actorId, location: loc, visibility: 'private:' + actorId, payload: { spot: str(args.spot, 80) }, visualCue: { type: 'HIDE', actor: actorId } });
      res.result = { hidden: true };
      break;
    }
    case 'REPORT': {
      const to = args.to && ((state.characters && state.characters[args.to]) || (state.offscreen && state.offscreen[args.to])) ? ((state.characters && state.characters[args.to]) || state.offscreen[args.to]) : null;
      if (!to) return rejectResult(actorId, name, 'unknown recipient');
      to.beliefs = to.beliefs || { rumorsHeard: [], cluesKnown: [], crimesWitnessed: [], playerLastKnown: null };
      to.orders = to.orders || { duty: 'none', assignedBy: null, target: null, reason: '', priority: 0 };
      to.searchState = to.searchState || { lastKnownPlayer: null, searched: [], next: null };
      const subject = str(args.subject, 120), info = str(args.info, 240);
      const aboutPlayer = /player|stranger|suspect/i.test(subject + ' ' + info) || !!args.targetLocation;
      if (aboutPlayer) {
        const knownLoc = normalizeLocation(args.targetLocation || args.location) || loc;
        to.beliefs.playerLastKnown = { location: knownLoc, turn, source: 'report', confidence: 0.8 };
        to.searchState.lastKnownPlayer = to.beliefs.playerLastKnown;
        if (to.orders.duty === 'none' || to.orders.duty === 'patrol') to.orders = { duty: 'search', assignedBy: actorId, target: 'player', reason: subject, priority: 2 };
      }
      if (to.offscreen) { to.inbox = to.inbox || []; to.inbox.push({ from: actorId, subject, info, turn }); if (to.inbox.length > 12) to.inbox.shift(); }
      if (actorId !== 'player') R.rewardGoal(state, actorId, 'report', { target: to.id, reason: 'filed a report' });
      pushEvent(state, res, { type: 'REPORT', actor: actorId, targets: [to.id], location: loc, payload: { to: to.id, subject, info }, visualCue: { type: 'ALERT', target: to.id } });
      if (actorId === 'player') { const rep = ST.runErrand(state, 'report'); res.result = { to: to.id, subject, storyReport: rep.ok ? 'filed' : (rep.why || 'needs a lead') }; } else res.result = { to: to.id, subject };
      break;
    }
    case 'DETAIN': {
      const targetId = args.target === 'player' ? 'player' : (args.target && state.characters[args.target] ? args.target : null);
      const target = targetId ? getActor(state, targetId) : null;
      if (!target || !visibleToActor(state, actorId, target)) return rejectResult(actorId, name, 'target not present');
      if (targetId === actorId) return rejectResult(actorId, name, 'cannot detain yourself');
      if (targetId === 'player' && actorId !== 'player') {
        // an NPC may seize the player only with an open warrant or a witnessed crime from this turn
        const openWarrant = ((state.legal && state.legal.warrants) || []).some(w => w.status === 'open');
        const freshCrime = ((state.legal && state.legal.crimes) || []).some(cr => cr.actor === 'player' && cr.turn === turn && (cr.witnesses || []).includes(actorId));
        if (!openWarrant && !freshCrime) return rejectResult(actorId, name, 'no warrant or witnessed crime — cannot detain the stranger');
      }
      const check = resolveCheck(state, rollPacket, actorId, 'combat', 'standard') || { roll: null, chance: 1, success: true };
      if (targetId === 'player' && actorId !== 'player') check.success = true; // the watch seizes a wanted culprit holding still; no dice death
      const reason = str(args.reason || 'detained', 100);
      if (check.success) {
        if (targetId === 'player') {
          const byName = actorId !== 'player' ? titleNameSafe(state, actorId) : 'the watch';
          const jr = Jail.jailPlayer(state, { by: byName, byId: actorId, reason, turn, nights: 3 });
          pushEvent(state, res, { type: 'ARREST', actor: actorId, targets: ['player'], location: loc, payload: { target: 'player', reason, text: 'You are taken by ' + byName + ' for ' + reason + ' and locked in the cells under the keep.' }, visualCue: { type: 'ARREST', target: 'player' } });
          res.result = { target: 'player', jailed: true, arrested: true, sentence: jr.sentence, untilTurn: jr.untilTurn, reason };
        } else {
          target.status = 'arrested'; target.mode = 'calm'; target.hidden = false; target.strikes = 0;
          if (actorId !== 'player') R.rewardGoal(state, actorId, 'arrest', { reason: 'made an arrest' });
          pushEvent(state, res, { type: 'ARREST', actor: actorId, targets: [targetId], location: loc, payload: { target: targetId, reason }, visualCue: { type: 'ARREST', target: targetId } });
          res.result = { target: targetId, arrested: true };
          R.updateProgress(state);
        }
      } else {
        if (targetId === 'player') state.player.heat = clamp((state.player.heat || 0) + 1, 0, 5);
        else if (target.affect) target.affect.anger = round2(clamp(target.affect.anger + 0.2, 0, 1));
        const failText = targetId === 'player' ? titleNameSafe(state, actorId) + ' reaches for you and you twist free. The warrant still stands.' : titleNameSafe(state, actorId) + ' fails to take ' + (target.name || targetId) + ' into custody.';
        pushEvent(state, res, { type: 'DETAIN_FAILED', actor: actorId, targets: [targetId], location: loc, payload: { target: targetId, text: failText }, visualCue: { type: 'THREAT', actor: targetId } });
        res.result = { target: targetId, arrested: false };
      }
      break;
    }
    case 'ATTACK': {
      const targetIdRaw = args.target;
      const hunter = targetIdRaw && targetIdRaw !== 'player' ? (((state.watch && state.watch.hunters) || []).find(h => h.id === targetIdRaw)) || null : null;
      const targetId = targetIdRaw === 'player' ? 'player' : (state.characters[targetIdRaw] ? targetIdRaw : (hunter ? targetIdRaw : null));
      if (!targetId || targetId === actorId) return rejectResult(actorId, name, 'invalid target');
      const target = targetId === 'player' ? state.player : (state.characters[targetId] || hunter);
      if (!target || (target.status && target.status !== 'alive')) return rejectResult(actorId, name, 'target is not available');
      if (target.location !== loc) return rejectResult(actorId, name, 'target is not here');
      if (targetId === 'player' && actorId !== 'player') {
        if (Jail.isJailed(state)) return rejectResult(actorId, name, 'the stranger is locked in the cells under the keep — out of reach');
        if (state.player.hidden) return rejectResult(actorId, name, 'the stranger is hidden — you cannot reach them');
      }
      if (state.duel && state.duel.active) {
        if ((actorId === 'player' && state.duel.opponent === targetId) || (actorId === state.duel.opponent && targetId === 'player')) {
          { const dr = duelRound(state, actorId, targetId, ['strike', 'guard', 'feint', 'dodge'].includes(args.style) ? args.style : 'strike', rollPacket, res); if (dr && dr !== res) res.result = dr; }
          break;
        }
        return rejectResult(actorId, name, 'a deathmatch is already active');
      }
      if (targetId === 'player') {
        // A character attacking the player starts a formal deathmatch (engine resolves rounds, no arbitrary LLM kill).
        const attacker = state.characters[actorId];
        state.duel = { active: true, opponent: actorId, round: 0, playerHp: state.player.hp, opponentHp: attacker.hp || 100, location: state.player.location, stakes: 'your life', startedTurn: turn, result: null, log: [], resolvedTurn: null };
        attacker.mode = 'fighting';
        pushEvent(state, res, { type: 'DUEL_START', actor: actorId, targets: ['player'], location: loc, payload: { opponent: actorId, stakes: state.duel.stakes }, visualCue: { type: 'DUEL', opponent: actorId } });
        res.result = { opponent: actorId, stakes: state.duel.stakes };
        break;
      }
      const witnesses = R.witnessedBy(state, loc, actorId);
      const check = resolveCheck(state, rollPacket, actorId, 'combat', args.difficulty || 'standard') || { roll: 50, chance: 1, success: true };
      if (actorId === 'player') { state.player.hidden = false; check.success = true; check.auto = true; }
      let dmg = check.success ? Math.max(4, Math.round(10 + (check.roll % 12) + ((getActor(state, actorId).skills.combat || 0) * 2.5))) : 0;
      let downedNow = false, finished = false;
      if (dmg && target && targetId !== 'player') {
        const maxHp = Number(target.maxHp) || 100;
        const helpless = target.status === 'alive' && Number(target.incapacitatedUntil) > turn;
        if (helpless) {
          // a downed, senseless or trapped victim cannot survive another landed blow
          target.hp = 0; finished = true;
        } else {
          target.hp = Math.max(0, (target.hp == null ? 100 : target.hp) - dmg);
          // a landed blow drops an ordinary villager at once; the fight is not ground down hit-point by hit-point
          if (target.hp > 0 && !(target.id && target.id === 'player') && !R.isFighterChar(target)) target.hp = Math.min(target.hp, 12);
          const downAt = Math.max(12, Math.round(maxHp * 0.25));
          if (target.hp > 0 && target.hp <= downAt && target.status === 'alive') {
            target.incapacitatedUntil = Math.max(Number(target.incapacitatedUntil) || 0, turn + 3);
            downedNow = true;
            try { target.conditions = Array.from(new Set([...(target.conditions || []), 'downed', 'bleeding'])); } catch { /* ignore */ }
          }
        }
        if (target.hp <= 0) { target.hp = 0; if (target.status === 'alive') { target.status = 'dead'; target.mode = 'dead'; target.hidden = false; } try { target.incapacitatedUntil = 0; } catch { /* ignore */ } }
      }
      if (target.affect) {
        target.affect.anger = round2(clamp(target.affect.anger + (dmg ? 0.4 : 0.2), 0, 1));
        if (target.status === 'alive' && !downedNow && (target.affect.anger >= 0.8 || target.strikes >= 5)) target.mode = 'enraged';
      }
      if (downedNow) { target.mode = 'downed'; try { target.conditions = Array.from(new Set([...(target.conditions || []), 'downed', 'bleeding'])); } catch { /* ignore */ } }
      if (actorId === 'player') { ctx.used.playerStruck = true; ctx.used.playerAttackCount = (ctx.used.playerAttackCount || 0) + 1; }
      if (witnesses.length) R.addCrime(state, actorId, 'assault', loc, witnesses);
      const downAfter = !!(target.status === 'alive' && Number(target.incapacitatedUntil) > turn);
      pushEvent(state, res, { type: 'ATTACK', actor: actorId, targets: [targetId], location: loc, payload: { target: targetId, hit: check.success, damage: dmg, hp: target.hp, dead: target.status === 'dead', downed: downAfter, finished }, roll: check, visualCue: { type: 'STRIKE', actor: actorId, target: targetId, hit: check.success } });
      if (dmg && actorId !== 'player') R.rewardGoal(state, actorId, 'attack', { target: targetId, reason: 'drew blood' });
      if (target.status === 'dead') { state.journal.push(`${target.name} is killed.`); R.updateProgress(state); }
      res.result = { target: targetId, hit: check.success, damage: dmg, hp: target.hp, dead: target.status === 'dead', downed: downAfter, finished };
      break;
    }
    case 'DEFEND': {
      const stance = ['guard', 'dodge', 'parry'].includes(args.stance) ? args.stance : 'guard';
      if (state.duel && state.duel.active) { const dr = duelRound(state, actorId, state.duel.opponent, stance === 'dodge' ? 'dodge' : 'guard', rollPacket, res); if (dr && dr !== res) res.result = dr; break; }
      actor.conditions = [...new Set([...(actor.conditions || []), 'defending'])];
      pushEvent(state, res, { type: 'DEFEND', actor: actorId, location: loc, payload: { stance }, visualCue: { type: 'GUARD', actor: actorId } });
      res.result = { stance };
      break;
    }
    case 'CHALLENGE_DUEL': {
      const targetId = args.target === 'player' ? 'player' : (state.characters[args.target] ? args.target : null);
      if (!targetId) return rejectResult(actorId, name, 'invalid opponent');
      if (actorId === 'player' && targetId === 'player') return rejectResult(actorId, name, 'invalid opponent');
      if (actorId !== 'player' && targetId !== 'player') {
        // Character challenges another character: deterministic acceptance is not needed for the player duel; record the challenge.
        pushEvent(state, res, { type: 'DUEL_CHALLENGE', actor: actorId, targets: [targetId], location: loc, payload: { stakes: str(args.stakes || 'honour', 100) }, visualCue: { type: 'DUEL', opponent: targetId } });
        res.result = { opponent: targetId, accepted: false };
        break;
      }
      const oppId = actorId === 'player' ? targetId : actorId;
      const opp = state.characters[oppId];
      if (!opp || opp.status !== 'alive' || opp.location !== state.player.location) return rejectResult(actorId, name, 'opponent must be present and alive');
      startDuel(state, actorId, oppId, args, rollPacket, res);
      break;
    }
    case 'FLEE': {
      const to = normalizeLocation(args.to) || null;
      if (state.duel && state.duel.active) {
        const check = resolveCheck(state, rollPacket, actorId, 'stealth', 'standard');
        if (actorId === 'player') {
          if (check.success) {
            const d = state.duel; d.active = false; d.result = 'escaped'; d.resolvedTurn = turn;
            const dest = to || (routes[loc] || ['village_square'])[0]; state.player.location = dest; state.player.insideKeep = false; state.visual.sceneId = dest;
            pushEvent(state, res, { type: 'DUEL_END', actor: 'player', location: loc, payload: { result: 'escaped', to: dest }, visualCue: { type: 'SCENE', location: dest } });
            let fledHit = null; try { fledHit = require('./watch.js').intercept(state, 'player', turn); if (fledHit) pushEvent(state, res, fledHit.event); } catch { /* ignore */ }
            res.result = { escaped: true, to: dest, ...(fledHit ? { jailed: true, arrested: true } : {}) };
          } else {
            state.player.hp = Math.max(0, state.player.hp - 8);
            pushEvent(state, res, { type: 'FLEE_FAILED', actor: 'player', location: loc, payload: { hp: state.player.hp }, visualCue: { type: 'STRIKE', actor: state.duel.opponent, target: 'player', hit: true } });
            if (state.player.hp <= 0) state.pendingEnding = { reason: 'deathmatch', text: 'You fall while trying to flee the deathmatch.', npc: state.duel.opponent };
            res.result = { escaped: false, hp: state.player.hp };
          }
        } else {
          // opponent flees the duel
          state.duel.active = false; state.duel.result = 'opponent_fled';
          pushEvent(state, res, { type: 'DUEL_END', actor: actorId, location: loc, payload: { result: 'opponent_fled' }, visualCue: { type: 'RUN', actor: actorId } });
          res.result = { fled: true };
        }
        break;
      }
      const dest = to || (routes[loc] || ['village_square'])[0];
      actor.location = dest; actor.hidden = false;
      if (actorId !== 'player' && actor.inKeep && dest !== 'lord_castle') actor.inKeep = false;
      let fleeHit = null;
      if (actorId === 'player') {
        state.player.insideKeep = false;
        state.visual.sceneId = dest;
        try { fleeHit = require('./watch.js').intercept(state, 'player', turn); if (fleeHit) pushEvent(state, res, fleeHit.event); } catch { /* ignore */ }
      }
      pushEvent(state, res, { type: 'FLEE', actor: actorId, location: dest, payload: { from: loc, to: dest }, visualCue: { type: 'RUN', actor: actorId } });
      res.result = { to: dest, ...(fleeHit ? { jailed: true, arrested: true } : {}) };
      break;
    }
    case 'STEAL': {
      const targetId = args.target === 'player' ? 'player' : (state.characters[args.target] ? args.target : null);
      const target = targetId ? getActor(state, targetId) : null;
      if (!target || targetId === actorId || target.location !== loc) return rejectResult(actorId, name, 'target not present');
      const check = resolveCheck(state, rollPacket, actorId, 'stealth', 'hard');
      const itemId = str(args.itemId, 60);
      const clue = state.clues.find(c => c.id === itemId);
      if (check.success) {
        if (clue) {
          if (targetId === 'player') clue.found = false;
          else { target.beliefs.cluesKnown = (target.beliefs.cluesKnown || []).filter(x => x !== clue.id); }
          if (!clue.knownBy) clue.knownBy = [];
          if (!clue.knownBy.includes(actorId)) clue.knownBy.push(actorId);
          if (actorId === 'player') { clue.found = true; state.journal.push('Clue — ' + clue.fragment); R.updateProgress(state); }
        } else if (Array.isArray(target.inventory) && target.inventory.includes(itemId)) {
          target.inventory = target.inventory.filter(x => x !== itemId); actor.inventory.push(itemId);
          if (state.items && state.items[itemId]) { state.items[itemId].holder = actorId; state.items[itemId].location = null; }
        }
        if (actorId !== 'player') R.rewardGoal(state, actorId, 'steal', { target: targetId, reason: 'stole something useful' });
        pushEvent(state, res, { type: 'STEAL', actor: actorId, targets: [targetId], location: loc, payload: { itemId, success: true }, visualCue: { type: 'STEAL', actor: actorId, target: targetId } });
        res.result = { success: true, itemId };
      } else {
        const witnesses = R.witnessedBy(state, loc, actorId);
        if (witnesses.length) R.addCrime(state, actorId, 'theft', loc, witnesses);
        pushEvent(state, res, { type: 'STEAL_FAILED', actor: actorId, targets: [targetId], location: loc, payload: { itemId, success: false }, visualCue: { type: 'ALERT', target: targetId } });
        res.result = { success: false, itemId };
      }
      break;
    }
    case 'OFFER': {
      const targetId = args.target === 'player' ? 'player' : (state.characters[args.target] ? args.target : null);
      const target = targetId ? getActor(state, targetId) : null;
      if (!target || targetId === actorId || target.location !== loc) return rejectResult(actorId, name, 'target not present');
      const terms = str(args.terms, 300);
      // v4: the player's offers and promises are social gambles through the casino (tailored wants, patience, leverage, great/ok/snag/backfire), spoken aloud as a real line
      if (actorId === 'player' && targetId !== 'player') {
        const soc = Social.resolve(state, { targetId, tool: 'OFFER', text: terms, act: 'offer', turn, hint: hintFor(targetId) });
        pushEvent(state, res, { type: 'SAY', actor: 'player', targets: [targetId], location: loc, payload: { text: terms, target: targetId, volume: 'public', name: 'You' }, visualCue: { type: 'SPEECH', actor: 'player', name: 'You', text: terms, target: targetId, volume: 'public' } });
        for (const evt of (soc.events || [])) pushEvent(state, res, evt);
        if (soc.success) {
          if (['bram', 'mira', 'lord_harmon'].includes(targetId) && /tavern|ram|deed|stake|debt|ledger|feast|license|keeper|lease|favour|favor/i.test(terms) && state.progress.tavernStep < 2) {
            state.progress.tavernStep++; state.flags.tavernStep = state.progress.tavernStep;
            pushEvent(state, res, { type: state.progress.tavernStep === 2 ? 'TAVERN_OWNED' : 'TAVERN', actor: 'player', targets: [targetId], location: loc, payload: { step: state.progress.tavernStep, terms }, visualCue: { type: 'DEAL', actor: 'player', target: targetId } });
            state.journal.push(state.progress.tavernStep === 2 ? 'The Gilded Ram passes into your keeping.' : 'You win a stake in the Gilded Ram.');
            R.updateProgress(state);
          }
          if (state.progress.villageUnlocked && targetId === 'lord_harmon' && /charter|council|freeholders|village|petition|rights|frankpledge/i.test(terms) && state.progress.villageStep < 2) {
            state.progress.villageStep++; state.flags.villageStep = state.progress.villageStep;
            pushEvent(state, res, { type: 'VILLAGE_STEP', actor: 'player', targets: [targetId], location: loc, payload: { step: state.progress.villageStep }, visualCue: { type: 'DEAL', actor: 'player', target: targetId } });
            R.updateProgress(state);
          }
        }
        pushEvent(state, res, { type: 'OFFER', actor: 'player', targets: [targetId], location: loc, payload: { terms, success: soc.success, outcome: soc.outcome, roll: soc.result && soc.result.roll, chance: soc.result && soc.result.chance }, visualCue: { type: 'DEAL', actor: 'player', target: targetId } });
        res.result = { target: targetId, success: soc.success, outcome: soc.outcome, terms, social: soc.result || null };
        break;
      }
      const check = resolveCheck(state, rollPacket, actorId, 'charm', args.difficulty || 'standard');
      if (check.success && targetId !== 'player') {
        R.addAffect(state, targetId, { trust: 0.15, suspicion: -0.05 });
        const rel = R.relationFor(state, actorId, targetId); rel.trust = round2(clamp(rel.trust + 0.15, -1, 1));
        if (actorId !== 'player') R.rewardGoal(state, actorId, 'negotiate', { target: targetId, reason: 'won a negotiation' });
        if (actorId === 'player') {
          ST.storySocial(state, targetId, 'socialize');
          if (['bram', 'mira', 'lord_harmon'].includes(targetId) && /tavern|ram|deed|stake|debt|ledger|feast|license|keeper|lease|favour|favor/i.test(terms) && state.progress.tavernStep < 2) {
            state.progress.tavernStep++; state.flags.tavernStep = state.progress.tavernStep;
            appendEvent(state, { type: state.progress.tavernStep === 2 ? 'TAVERN_OWNED' : 'TAVERN', actor: 'player', targets: [targetId], location: loc, payload: { step: state.progress.tavernStep, terms }, visualCue: { type: 'DEAL', actor: 'player', target: targetId } });
            state.journal.push(state.progress.tavernStep === 2 ? 'The Gilded Ram passes into your keeping.' : 'You win a stake in the Gilded Ram.');
            R.updateProgress(state);
          }
          if (state.progress.villageUnlocked && targetId === 'lord_harmon' && /charter|council|freeholders|village|petition|rights|frankpledge/i.test(terms) && state.progress.villageStep < 2) {
            state.progress.villageStep++; state.flags.villageStep = state.progress.villageStep;
            appendEvent(state, { type: 'VILLAGE_STEP', actor: 'player', targets: [targetId], location: loc, payload: { step: state.progress.villageStep }, visualCue: { type: 'DEAL', actor: 'player', target: targetId } });
            R.updateProgress(state);
          }
        }
      } else if (!check.success) {
        if (targetId !== 'player') R.addAffect(state, targetId, { suspicion: 0.05 });
      }
      pushEvent(state, res, { type: 'OFFER', actor: actorId, targets: [targetId], location: loc, payload: { terms, success: check.success }, roll: check, visualCue: { type: 'DEAL', actor: actorId, target: targetId } });
      res.result = { target: targetId, success: check.success, terms };
      break;
    }
    case 'SEDUCE': {
      const targetId = args.target === 'player' ? 'player' : (state.characters[args.target] ? args.target : null);
      const target = targetId ? getActor(state, targetId) : null;
      if (!target || targetId === actorId || target.location !== loc) return rejectResult(actorId, name, 'target not present');
      if (targetId === 'player') return rejectResult(actorId, name, 'invalid target');
      const check = resolveCheck(state, rollPacket, actorId, 'charm', args.difficulty || 'standard');
      if (check.success) {
        R.addAffect(state, targetId, { desire: 0.25, trust: 0.1 });
        const rel = R.relationFor(state, actorId, targetId); if (!rel.tags.includes('desire')) rel.tags.push('desire'); rel.trust = round2(clamp(rel.trust + 0.1, -1, 1));
        if (targetId === 'lady_harmon' && target.affect.desire >= 0.5) state.flags['romance:lady_harmon'] = true;
        if (actorId !== 'player') R.rewardGoal(state, actorId, 'seduce', { target: targetId, reason: 'won a heart' });
        else ST.storySocial(state, targetId, 'socialize');
      }
      pushEvent(state, res, { type: 'SEDUCE', actor: actorId, targets: [targetId], location: loc, payload: { success: check.success, approach: str(args.approach || '', 100) }, roll: check, visualCue: { type: 'HEART', actor: actorId, target: targetId } });
      res.result = { target: targetId, success: check.success };
      break;
    }
    case 'HELP': {
      const targetId = args.target === 'player' ? 'player' : (state.characters[args.target] ? args.target : null);
      const target = targetId ? getActor(state, targetId) : null;
      if (!target || targetId === actorId || target.location !== loc) return rejectResult(actorId, name, 'target not present');
      if (actorId !== 'player') {
        if (targetId !== 'player') { R.addAffect(state, targetId, { trust: 0.1 }); const rel = R.relationFor(state, actorId, targetId); rel.trust = round2(clamp(rel.trust + 0.1, -1, 1)); }
        R.rewardGoal(state, actorId, 'help', { target: targetId, reason: 'helped a neighbour' });
      }
      pushEvent(state, res, { type: 'HELP', actor: actorId, targets: [targetId], location: loc, payload: { action: str(args.action || '', 120) }, visualCue: { type: 'HELP', actor: actorId, target: targetId } });
      res.result = { target: targetId };
      if (actorId === 'player' && targetId !== 'player') {
        const soc = Social.resolve(state, { targetId, tool: 'HELP', text: str(args.action || '', 300) || 'I help you.', act: 'help', turn, hint: hintFor(targetId) });
        for (const evt of (soc.events || [])) pushEvent(state, res, evt);
        res.result.social = soc.result || { outcome: soc.outcome };
      }
      break;
    }
    case 'THREATEN': {
      const targetId = args.target === 'player' ? 'player' : (state.characters[args.target] ? args.target : null);
      const target = targetId ? getActor(state, targetId) : null;
      if (!target || targetId === actorId || target.location !== loc) return rejectResult(actorId, name, 'target not present');
      const check = resolveCheck(state, rollPacket, actorId, 'charm', args.difficulty || 'standard');
      let strike = null;
      if (targetId === 'player') {
        // a character threatening the player pushes heat/publicity instead of a strike counter
        if (check.success) {
          state.player.heat = clamp((state.player.heat || 0) + 1, 0, 5);
          state.player.publicity = clamp((state.player.publicity || 0) + 0.05, 0, 1);
        }
        pushEvent(state, res, { type: 'THREATEN', actor: actorId, targets: ['player'], location: loc, payload: { demand: str(args.demand || '', 120), success: check.success, text: check.success ? titleNameSafe(state, actorId) + ' makes the threat plain: "' + str(args.demand || 'Stay out of this.', 120) + '"' : titleNameSafe(state, actorId) + ' threatens you, but the words carry no weight.' }, roll: check, visualCue: { type: 'THREAT', actor: actorId } });
        res.result = { target: 'player', success: check.success, strike: null };
        break;
      }
      if (check.success) { R.addAffect(state, targetId, { fear: 0.2, anger: 0.1 }); if (actorId === 'player') { strike = R.addStrike(state, targetId, args.severity || 1, 'threat'); ST.storySocial(state, targetId, 'threaten'); } if (actorId !== 'player') R.rewardGoal(state, actorId, 'threat', { target: targetId, reason: 'made a threat stick' }); }
      else R.addAffect(state, targetId, { anger: 0.1 });
      pushEvent(state, res, { type: 'THREATEN', actor: actorId, targets: [targetId], location: loc, payload: { demand: str(args.demand || '', 120), success: check.success }, roll: check, visualCue: { type: 'THREAT', actor: targetId } });
      res.result = { target: targetId, success: check.success, strike };
      break;
    }
    case 'ACCUSE': {
      const targetId = args.target && state.characters[args.target] ? args.target : null;
      const target = targetId ? state.characters[targetId] : null;
      if (!target || target.location !== loc) return rejectResult(actorId, name, 'target not present');
      const evidence = Array.isArray(args.evidence) ? args.evidence.filter(id => state.clues.some(c => c.id === id)) : [];
      const validEvidence = evidence.filter(id => { const c = state.clues.find(x => x.id === id); return actorId === 'player' ? c.found : ((c.knownBy || []).includes(actorId) || c.holder === actorId); });
      if (!validEvidence.length) return rejectResult(actorId, name, 'no valid evidence presented');
      // cat-and-mouse #10: the accusation is a trial clash — it needs a verified chain and a standing witness
      let assessment = null;
      if (actorId === 'player') {
        assessment = CP.assessAccusation(state, targetId, validEvidence);
        // HARD MODE: accusing the Lord without a complete case and real backing destroys the accuser on the spot
        if (targetId === 'lord_harmon') {
          const complete = D.theoryComplete(state, targetId);
          const securedWitness = Object.keys((state.story && state.story.witnessBroken) || {}).some(id => { const w = CP.witnessEntry(state, id); return w && (w.secured || w.spoken) && w.secured; });
          const standing = Number(state.story && state.story.trust && state.story.trust.__standing__ || 0) / 10;
          const allies = (state.roster || []).filter(id => state.characters[id] && id !== 'lord_harmon' && ((state.characters[id].affect && state.characters[id].affect.trust) || 0) >= 0.5).length;
          const ownsRam = !!state.flags.tavernOwned || (state.progress && state.progress.tavernStep >= 2);
          const backing = securedWitness || standing >= 0.45 || allies >= 2 || ownsRam;
          if (!(assessment.ok && complete && backing)) {
            pushEvent(state, res, { type: 'ACCUSE', actor: actorId, targets: [targetId], location: loc, payload: { evidence: validEvidence, text: str(args.reason || '', 160), failed: true }, visualCue: { type: 'POINT', actor: actorId, target: targetId } });
            pushEvent(state, res, { type: 'LORD_CRUSHES', actor: 'system', targets: [targetId], location: loc, payload: { target: targetId, text: 'You name the Lord a murderer in the open without the shield of sworn proof and allies. His guards take you by the arms before the echo dies; the Lord smiles, calls you the killer, and the village believes him.' } });
            const arb = SR.arbitrate(state, 'story', 'the Lord cannot be accused without backing', 'the hard-mode story rule overrides the normal accusation mechanics: an unprepared accuser is seized and named the murderer'); if (arb) pushEvent(state, res, arb);
            state.pendingEnding = { reason: 'crushed_by_lord', text: 'You called the Lord a murderer before you had the proof and allies to survive saying it. His guards drag you to the cells, and the Lord tells the square he has caught the killer.' };
            state.endingReason = state.pendingEnding;
            res.ok = true; res.result = { target: targetId, arrested: false, failed: true, crushed: true, reasons: ['the Lord is only vulnerable with a complete case and real backing'] };
            break;
          }
        }
        if (!assessment.ok) {
          const cw = CP.ensure(state); cw.failedAccusations = (cw.failedAccusations || 0) + 1;
          state.player.heat = clamp((state.player.heat || 0) + 1, 0, 5);
          const defText = CP.defenseText(state, targetId, assessment, true);
          pushEvent(state, res, { type: 'ACCUSE', actor: actorId, targets: [targetId], location: loc, payload: { evidence: validEvidence, text: str(args.reason || '', 160), failed: true }, visualCue: { type: 'POINT', actor: actorId, target: targetId } });
          pushEvent(state, res, { type: 'TRIAL_FAILED', actor: 'system', targets: [targetId], location: loc, payload: { defense: defText, reasons: assessment.reasons, chain: assessment.chainPoints, need: assessment.chainNeed, text: 'The accusation collapses. ' + defText + ' (' + assessment.reasons.join('; ') + ')' } });
          if (Array.isArray(state.journal)) state.journal.push('The accusation against ' + target.name + ' collapses under its own gaps (' + assessment.reasons.join('; ') + ').');
          const kid2 = state.truth.killer_id; const k2 = state.characters[kid2];
          if (k2 && k2.status === 'alive') CP.notify(state, kid2, 'accused', 'The stranger tried to accuse ' + target.name + ' in public' + (targetId === kid2 ? ' — the case collapsed, but they are hunting you.' : '.'), { target: targetId });
          const arbFail = SR.arbitrate(state, 'mechanics', 'weak accusation collapses in court', 'the trial clash needs all three insights plus a standing witness; the story beat is pushed back to another turn'); if (arbFail) pushEvent(state, res, arbFail);
          CP.recomputePressure(state);
          res.ok = false; res.rejected = 'weak case — ' + assessment.reasons.join('; ');
          res.result = { target: targetId, arrested: false, failed: true, defense: defText, chain: assessment.chainPoints, chainNeed: assessment.chainNeed, reasons: assessment.reasons };
          break;
        }
      }
      pushEvent(state, res, { type: 'ACCUSE', actor: actorId, targets: [targetId], location: loc, payload: { evidence: validEvidence, text: str(args.reason || '', 160) }, visualCue: { type: 'POINT', actor: actorId, target: targetId } });
      let arrested = false;
      if (actorId === 'player') {
        const st = ST.accuse(state, targetId);
        if (!st.res.ok && st.res.why === 'not_enough_evidence') return rejectResult(actorId, name, 'not enough solid evidence — ' + st.res.clues + '/' + st.res.need + ' clues');
        if (st.res.ok && st.res.arrested) {
          target.status = 'arrested'; target.mode = 'calm'; target.hidden = false;
          arrested = true;
          if (assessment) pushEvent(state, res, { type: 'TRIAL_DEFENSE', actor: 'system', targets: [targetId], location: loc, payload: { text: 'Trial clash — ' + CP.defenseText(state, targetId, assessment, false), chain: assessment.chainPoints, secured: assessment.secured.length, verified: assessment.verifiedDef }, visualCue: null });
          pushEvent(state, res, { type: 'ARREST', actor: 'system', targets: [targetId], location: loc, payload: { target: targetId, reason: 'accused with evidence' }, visualCue: { type: 'ARREST', target: targetId } });
          if (targetId === 'lord_harmon' && targetId === state.truth.killer_id) pushEvent(state, res, { type: 'LORD_FALLS', actor: 'system', targets: [targetId], location: loc, payload: { target: targetId, text: 'Lord Harmon is dragged from the hall in his own chains, still shouting that he knows who really did it. Not one guard looks at him; the whole village hears the doors close.' } });
          state.journal.push(target.name + ' is arrested for the murder.');
          ST.markSolved(state);
          R.updateProgress(state);
          // M6 #24: a successful tavern accusation with a crowd opens a short trial mini-scene with kernel reactions
          var trialScene = T.maybeOpenTrial(state, actorId, targetId, evt => pushEvent(state, res, evt));
        } else {
          R.addAffect(state, targetId, { anger: 0.2, suspicion: 0.1 });
          ST.syncRunFromState(state);
          state.player.heat = clamp((state.player.heat || 0) + 1, 0, 5);
        }
      } else {
        if (targetId === state.truth.killer_id && state.clues.filter(c => c.found).length >= 4) {
          target.status = 'arrested'; arrested = true;
          pushEvent(state, res, { type: 'ARREST', actor: 'system', targets: [targetId], location: loc, payload: { target: targetId, reason: 'accused with evidence' } });
          R.updateProgress(state);
        } else R.addAffect(state, targetId, { anger: 0.2, suspicion: 0.1 });
      }
      res.result = { target: targetId, evidence: validEvidence, arrested };
      if (assessment) res.result.chain = assessment.chainPoints;
      if (typeof trialScene !== 'undefined' && trialScene) res.result.trial = trialScene;
      break;
    }
    case 'CONFESS': {
      if (actorId !== 'player' && actorId === state.truth.killer_id) {
        state.flags.truthTold = true; state.progress.truthTold = true; ST.onNpcConfess(state, actorId);
        pushEvent(state, res, { type: 'TRUTH', actor: actorId, location: loc, payload: { text: str(args.crime || 'I killed them.', 200), public: !!args.public }, visualCue: { type: 'CONFESS', actor: actorId } });
        state.journal.push(`${actor.name} confesses: ${str(args.crime || 'I killed them.', 160)}`);
        R.updateProgress(state);
      } else {
        pushEvent(state, res, { type: 'CONFESS', actor: actorId, location: loc, payload: { text: str(args.crime || '', 200), public: !!args.public }, visualCue: { type: 'CONFESS', actor: actorId } });
      }
      res.result = { confessed: true };
      break;
    }
    case 'ADAPT_PLAN': {
      const adapted = P.adaptActiveBeat(state, actor, args);
      if (!adapted.ok) return rejectResult(actorId, name, adapted.reason);
      pushEvent(state, res, adapted.event);
      res.result = { adapted: true, beatId: adapted.beat.id, intent: adapted.beat.intent, advanceOn: adapted.beat.advanceOn, target: adapted.beat.target, location: adapted.beat.location, need: adapted.beat.need, reason: adapted.beat.adaptReason };
      break;
    }
    case 'WORK': {
      const slot = state.visual.timeOfDay || 'morning';
      const entry = actor.routine && actor.routine[slot] ? actor.routine[slot] : null;
      const onRoutine = !!(entry && entry.location === loc);
      const fallbackActivity = (entry && entry.activity) || actor.currentActivity || 'going about daily work';
      const activity = str(args.activity || fallbackActivity, 120);
      if (actorId !== 'player') R.rewardGoal(state, actorId, 'work', { reason: activity, mult: onRoutine ? 1 : 0.6 });
      if (onRoutine) actor.currentActivity = activity;
      pushEvent(state, res, { type: 'WORK', actor: actorId, location: loc, payload: { activity, onRoutine, slot }, visualCue: { type: 'WORK', actor: actorId, activity, location: loc } });
      res.result = { activity, onRoutine, slot };
      break;
    }
    case 'WAIT': {
      pushEvent(state, res, { type: 'WAIT', actor: actorId, location: loc, payload: { reason: str(args.reason || '', 80) }, visualCue: { type: 'TIME' } });
      res.result = { waited: true };
      break;
    }
    case 'GATE': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'only the player drives the case gates');
      const out = ST.attemptGate(state, args.space ? String(args.space) : null, args.method ? String(args.method) : null);
      res.result = { gate: out.space || null, method: out.method || null, opened: !!out.ok, already: !!out.already, why: out.why || null, text: out.text || '', notes: out.notes || [] };
      pushEvent(state, res, { type: 'GATE_ATTEMPT', actor: 'player', location: loc, payload: { gate: res.result.gate, method: res.result.method, opened: !!out.ok, why: res.result.why, text: res.result.text }, visualCue: { type: 'GATE', opened: !!out.ok, gate: res.result.gate } });
      break;
    }
    case 'BLAST_ACT': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'blast actions are the player\'s');
      const out = Blast.act(state, { action: args.action, actorId, turn });
      if (!out.ok) return rejectResult(actorId, name, out.why || 'cannot act in the blast now');
      for (const evt of (out.events || [])) pushEvent(state, res, evt);
      res.result = out.result || { action: args.action };
      break;
    }
    case 'EPIC_ACT': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'only the player can face an epic boss');
      const out = E.epicAct(state, { epicId: args.epicId || null, approach: args.approach, rollPacket, turn });
      if (!out.ok) return rejectResult(actorId, name, out.why || 'no epic confrontation');
      for (const ev of (out.events || [])) pushEvent(state, res, ev);
      res.result = out.result || {};
      break;
    }
    case 'STORY_ERRAND': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'errands are a player investigation action');
      const out = ST.runErrand(state, args.kind, args);
      if (!out.ok) return rejectResult(actorId, name, out.text || out.why || 'errand failed');
      pushEvent(state, res, { type: 'ERRAND', actor: 'player', location: loc, payload: { kind: String(args.kind), text: out.text || '', via: out.via || null }, visualCue: { type: 'ERRAND', kind: String(args.kind) } });
      res.result = out;
      break;
    }
    case 'STORY_SOCIAL': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'story social actions are player-only');
      const targetId = args.target && state.characters[args.target] ? args.target : null;
      const target = targetId ? state.characters[targetId] : null;
      if (!target || target.location !== loc) return rejectResult(actorId, name, 'target not present');
      const act = String(args.act || '').toLowerCase();
      if (act === 'present') {
        const c0 = state.clues.find(c => c.id === (args.clueId || args.clue));
        if (c0 && (c0.state === 'destroyed' || c0.lost)) return rejectResult(actorId, name, 'that evidence is lost — it was destroyed before it could be secured');
        const we = CP.witnessEntry(state, targetId);
        if (we && we.retracted && (state.meta.turn || 0) < (we.lockUntil || 0)) return rejectResult(actorId, name, titleNameSafe(state, targetId) + ' is too frightened to answer right now — protect and re-secure them first');
        const out = ST.storySocial(state, targetId, act, args);
        if (!out.ok) return rejectResult(actorId, name, out.text || out.why || 'action failed');
        pushEvent(state, res, { type: 'STORY_SOCIAL', actor: 'player', targets: [targetId], location: loc, payload: Object.assign({ act, text: out.text || '' }, out), visualCue: { type: 'STORY_SOCIAL', target: targetId, act } });
        res.result = out;
        break;
      }
      if (['socialize', 'chat', 'befriend', 'favor'].includes(act)) {
        // every social move is a gamble: tailored to what this person wants (or backed by hard leverage), or it sours
        const text = str(args.text || args.what || args.topic || act, 320);
        const soc = Social.resolve(state, { targetId, tool: act === 'favor' ? 'HELP' : 'SAY', text, act, turn, hint: hintFor(targetId) });
        for (const evt of (soc.events || [])) pushEvent(state, res, evt);
        let out = { ok: true, act, text: '' };
        if (soc.success && (act === 'favor' || act === 'socialize' || act === 'chat' || act === 'befriend')) {
          try { out = act === 'favor' ? ST.storySocial(state, targetId, 'favor', args) : ST.storySocial(state, targetId, 'socialize', args); } catch { /* ignore */ }
        }
        pushEvent(state, res, { type: 'STORY_SOCIAL', actor: 'player', targets: [targetId], location: loc, payload: { act, outcome: soc.outcome, text: out.text || '' }, visualCue: { type: 'STORY_SOCIAL', target: targetId, act } });
        res.result = Object.assign({}, out, { outcome: soc.outcome, social: soc.result || null });
        break;
      }
      const out = ST.storySocial(state, targetId, act, args);
      if (!out.ok) return rejectResult(actorId, name, out.text || out.why || 'action failed');
      if (act === 'threaten') R.addAffect(state, targetId, { fear: 0.2, anger: 0.1 });
      pushEvent(state, res, { type: 'STORY_SOCIAL', actor: 'player', targets: [targetId], location: loc, payload: Object.assign({ act, text: out.text || '' }, out), visualCue: { type: 'STORY_SOCIAL', target: targetId, act } });
      res.result = out;
      break;
    }
    case 'DEDUCE': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'only the player forms theories');
      const out = D.deduce(state, { suspectId: args.suspect && state.characters[args.suspect] ? args.suspect : null, slot: args.slot, claim: str(args.claim || '', 400), evidenceIds: args.evidenceIds, turn });
      if (!out.ok) return rejectResult(actorId, name, out.why || 'that deduction does not hold yet');
      for (const evt of (out.events || [])) pushEvent(state, res, evt);
      res.result = out.result || { success: !!out.success };
      break;
    }
    case 'VERIFY_CLUE': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'only the player verifies evidence');
      let clueId = str(args.clueId || args.clue || '', 20);
      if (!clueId) { const raw = (state.clues || []).find(c => c.found && c.raw && !c.verified && !c.plantedExposed && c.state !== 'destroyed' && !c.lost); if (raw) clueId = raw.id; }
      const withId = args.with && state.characters[args.with] ? args.with : null;
      const out = CP.verifyClue(state, { clueId, withId, rollPacket, turn });
      if (!out.ok) return rejectResult(actorId, name, out.why || 'cannot verify that');
      for (const evt of (out.events || [])) pushEvent(state, res, evt);
      res.result = out.result || { clueId, verified: !!out.success, success: !!out.success };
      break;
    }
    case 'SECURE_WITNESS': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'only the player protects witnesses');
      let targetId = args.target && state.characters[args.target] ? args.target : null;
      if (!targetId) {
        const here = CP.witnessIds(state).find(id => state.characters[id] && state.characters[id].location === loc && CP.witnessEntry(state, id).spoken && !CP.witnessEntry(state, id).secured);
        targetId = here || null;
      }
      if (!targetId) return rejectResult(actorId, name, 'no witness here to secure');
      const out = CP.secureWitness(state, { targetId, rollPacket, turn });
      if (!out.ok) return rejectResult(actorId, name, out.why || 'cannot secure that witness');
      for (const evt of (out.events || [])) pushEvent(state, res, evt);
      res.result = out.result || { witnessId: targetId, secured: !!out.success, success: !!out.success };
      break;
    }
    case 'WATCH_SCENE': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'only the player watches scenes');
      const wanted = args.location ? normalizeLocation(args.location) : null;
      const out = CP.watchScene(state, { location: wanted || loc, turn });
      if (!out.ok) return rejectResult(actorId, name, out.why || 'cannot watch that place');
      for (const evt of (out.events || [])) pushEvent(state, res, evt);
      res.result = out.result || { location: wanted || loc };
      break;
    }
    case 'READ_OMEN': {
      if (actorId !== 'player') return rejectResult(actorId, name, 'only the player reads the omen');
      const out = ST.readOmen(state);
      if (!out.ok) return rejectResult(actorId, name, out.text || out.why || 'no omen');
      res.result = out;
      break;
    }
    default:
      return rejectResult(actorId, name, 'tool not executable: ' + name);
  }
  u.count++; u.tools[name] = (u.tools[name] || 0) + 1;
  if (spouseQ && res.ok) { state.meta.spouseQuarrelTurn = turn; state.meta.spouseQuarrelBy = actorId; }
  // Personal storyline progress: deterministic, only from real executed actions of an NPC (never from the LLM's claims).
  if (actorId !== 'player' && res.ok) {
    const planFx = P.onCharacterAction(state, actor, name, args, res);
    if (planFx) {
      for (const evt of planFx.events || []) pushEvent(state, res, evt);
      if (planFx.progress > 0) R.advanceGoal(state, actorId, 'advanced a personal storyline', planFx.progress);
      res.result = { ...(res.result || {}), plan: { progressed: !!planFx.progressed, beatDone: planFx.beatDone || null, planComplete: !!planFx.planComplete, progress: planFx.progress || 0 } };
    }
  }
  if (state.story && res.ok && storyBefore) {
    ST.syncRunFromState(state);
    const evts = ST.diffEvents(state, storyBefore);
    for (const ev of evts) {
      pushEvent(state, res, ev);
      if (ev.type === 'OMEN_READ') state.journal.push('Omen - ' + String((ev.payload && ev.payload.fragment) || '').slice(0, 160));
    }
  }
  return res;
}

// ---------- Director tools ----------
const TRIGGER_TEMPLATES = {
  messenger_arrives: { visual: { type: 'NPC_ARRIVE', actor: 'messenger' }, text: 'A dusty messenger arrives.' },
  fire_starts: { visual: { type: 'FIRE' }, text: 'Flames catch in the rafters.' },
  bell_tolls: { visual: { type: 'SOUND', cue: 'bell' }, text: 'The warning bell tolls.' },
  debt_collector: { visual: { type: 'NPC_ARRIVE', actor: 'debt_collector' }, text: 'A debt collector appears with a ledger.' },
  patrol_arrives: { visual: { type: 'PATROL_ARRIVE' }, text: 'A patrol arrives.' },
  crowd_gathers: { visual: { type: 'CROWD' }, text: 'A crowd gathers.' },
  rumor_wave: { visual: { type: 'RUMOR_RIPPLE' }, text: 'A rumour sweeps through the lanes.' },
  blackout: { visual: { type: 'BLACKOUT' }, text: 'Every lamp and hearth gutters out at once; darkness swallows the room.' },
  chandelier_falls: { visual: { type: 'CHANDELIER_FALL' }, text: 'The iron chandelier tears loose and crashes onto the floor.' },
  brawl_starts: { visual: { type: 'BRAWL' }, text: 'A brawl bursts across the room.' },
  music_starts: { visual: { type: 'MUSIC' }, text: 'Music strikes up.' },
  roof_collapse: { visual: { type: 'SHAKE', intensity: 0.8 }, text: 'Beams crack overhead and the roof gives way.' }
};

// Director V2 scene helpers
function venueAllowed(state, venue) {
  if (venue === 'tavern') return { ok: true };
  if (venue === 'fight_club') {
    const owned = (state.scene && state.scene.owner === 'player') || state.progress.tavernStep >= 2 || !!state.flags.tavernOwned;
    if (!owned) return { ok: false, reason: 'changing the Ram into a fight club requires owning the tavern first (TAVERN_OWNED)' };
    return { ok: true };
  }
  return { ok: false, reason: 'unknown venue ' + venue + ' (allowed: tavern, fight_club)' };
}
function normalizeSceneParams(raw) {
  const p = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const out = {};
  if (p.venue && ['tavern'].includes(String(p.venue))) out.venue = String(p.venue);
  if (p.positions && typeof p.positions === 'object') {
    out.positions = {};
    for (const [id, a] of Object.entries(p.positions)) if ((id === 'player' || state_characters_in(p, id)) && a) out.positions[id] = String(a).slice(0, 60);
  }
  if (p.rules) out.rules = Array.isArray(p.rules) ? p.rules.slice(0, 6).map(x => str(x, 80)) : str(p.rules, 240);
  if (p.roleHints && typeof p.roleHints === 'object') {
    out.roleHints = {};
    for (const [id, h] of Object.entries(p.roleHints)) if (id === 'player' || /^[a-z_]+$/.test(id)) out.roleHints[id] = str(h, 80);
  }
  if (Number.isFinite(Number(p.durationTurns))) out.durationTurns = clamp(Math.round(Number(p.durationTurns)), 1, 20);
  return out;
}
function state_characters_in(p, id) { return true; }
function sanitizeSceneId(raw) { const s = String(raw || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30); return s; }
function executeDirectorTool(state, toolName, rawArgs) {
  const name = String(toolName || '').toUpperCase();
  const v = validateToolCall({ tool: name, args: rawArgs || {} }, 'director');
  if (!v.ok) return rejectResult('director', name, v.reason);
  const a = v.args;
  const res = okResult('director', name);
  const locDefault = normalizeLocation(a.location) || state.player.location;
  switch (name) {
    case 'ADVANCE_CLOCK': {
      const c = state.clocks[a.clock]; if (!c) return rejectResult('director', name, 'unknown clock ' + a.clock);
      if (a.clock === 'dawn') return rejectResult('director', name, 'the day clock advances on its own');
      const delta = clamp(Math.round(num(a.delta, 1)), -10, 10);
      c.value = clamp(c.value + delta, 0, c.max);
      pushEvent(state, res, { type: 'CLOCK', actor: 'director', location: locDefault, payload: { clock: a.clock, value: c.value, max: c.max, delta }, visualCue: { type: 'CLOCK', clock: a.clock, value: c.value, max: c.max } });
      res.result = { clock: a.clock, value: c.value };
      break;
    }
    case 'SET_PRESSURE': {
      const thread = state.threads.find(t => t.id === a.thread) || null;
      if (thread) thread.pressure = round2(clamp((thread.pressure || 1) + num(a.delta, 1), 0, 10));
      state.pressures[a.thread] = (state.pressures[a.thread] || 0) + num(a.delta, 1);
      pushEvent(state, res, { type: 'PRESSURE', actor: 'director', location: locDefault, payload: { thread: a.thread, delta: num(a.delta, 1) }, visualCue: { type: 'PRESSURE', thread: a.thread } });
      res.result = { thread: a.thread, pressure: thread ? thread.pressure : state.pressures[a.thread] };
      break;
    }
    case 'SET_ORDER': {
      const ch = state.characters[a.npc]; if (!ch || ch.status !== 'alive') return rejectResult('director', name, 'unknown or dead npc ' + a.npc);
      const order = ['search', 'arrest', 'guard', 'report', 'summon', 'patrol', 'none'].includes(a.order) ? a.order : null;
      if (!order) return rejectResult('director', name, 'invalid order');
      ch.orders = { duty: order, assignedBy: 'director', target: a.target || 'player', reason: str(a.reason || '', 160), priority: 2 };
      const tl = normalizeLocation(a.targetLocation);
      if (tl) ch.searchState.next = tl;
      if (order !== 'none') R.rewardGoal(state, ch.id, 'order', { reason: 'received an important order' });
      pushEvent(state, res, { type: 'ORDER', actor: 'director', targets: [ch.id], location: ch.location, payload: { npc: ch.id, order, targetLocation: tl || null, reason: ch.orders.reason }, visualCue: { type: 'ORDER', actor: ch.id, order } });
      res.result = { npc: ch.id, order, targetLocation: tl || null };
      break;
    }
    case 'DISPATCH_PATROL': {
      const ids = (Array.isArray(a.guards) ? a.guards : [a.guards]).filter(id => state.characters[id] && state.characters[id].status === 'alive');
      if (!ids.length) return rejectResult('director', name, 'no living guards');
      const loc = normalizeLocation(a.location); if (!loc) return rejectResult('director', name, 'unknown location');
      const level = clamp(Math.round(num(a.alertLevel, 1)), 1, 5);
      for (const id of ids) {
        const g = state.characters[id];
        g.orders = { duty: 'search', assignedBy: 'director', target: a.target || 'player', reason: 'patrol/order at ' + loc, priority: 2 };
        g.searchState.next = loc; g.beliefs.playerLastKnown = g.beliefs.playerLastKnown || { location: loc, turn: state.meta.turn, source: 'order', confidence: 0.5 };
        R.rewardGoal(state, g.id, 'patrol', { reason: 'joined a patrol' });
      }
      if (state.locations[loc]) state.locations[loc].security = Math.max(state.locations[loc].security || 0, level);
      pushEvent(state, res, { type: 'PATROL', actor: 'director', targets: ids, location: loc, payload: { guards: ids, alertLevel: level }, visualCue: { type: 'PATROL', guards: ids, location: loc, alertLevel: level } });
      res.result = { guards: ids, location: loc, alertLevel: level };
      break;
    }
    case 'TRIGGER_EVENT': {
      const tpl = TRIGGER_TEMPLATES[a.eventId]; if (!tpl) return rejectResult('director', name, 'unknown event template ' + a.eventId);
      const loc = normalizeLocation(a.location); if (!loc) return rejectResult('director', name, 'unknown location');
      if (a.eventId === 'fire_starts') {
        patchVisual(state, { atmosphere: { smoke: 0.6 }, lighting: { ambient: 0.35 } }); res.visualCues.push({ type: 'FIRE', location: loc }, { type: 'SMOKE', density: 0.6 });
        state.scene = state.scene || {}; state.scene.fire = { active: true, location: loc, turn: state.meta.turn };
        // burnable clue carriers in this location are destroyed by the fire (S3/S4 physical clue state)
        const destroyed = ST.destroyBurnableClues(state, loc);
        for (const id of destroyed) { const c = state.clues.find(x => x.id === id); pushEvent(state, res, { type: 'CLUE_DESTROYED', actor: 'system', location: loc, payload: { clueId: id, fragment: c ? c.fragment : '' }, visualCue: { type: 'FIRE', location: loc } }); }
      }
      if (a.eventId === 'bell_tolls') { state.visual.soundCue = 'bell'; res.visualCues.push({ type: 'SOUND', cue: 'bell' }); }
      if (a.eventId === 'blackout') { patchVisual(state, { lighting: { ambient: 0.12, sources: { hearth: 0.05, lamps: 0.05, moon: 0.2 } } }); res.visualCues.push({ type: 'BLACKOUT', location: loc }, { type: 'LIGHT', level: 0.12 }); }
      if (a.eventId === 'chandelier_falls') { setProp(state, 'chandelier', 'dropped'); res.visualCues.push({ type: 'CHANDELIER_FALL', location: loc }, { type: 'PROP', prop: 'chandelier', mode: 'drop', state: 'dropped' }, { type: 'SHAKE', intensity: 0.6 }); }
      if (a.eventId === 'music_starts') { state.visual.soundCue = 'music'; res.visualCues.push({ type: 'MUSIC', location: loc }, { type: 'SOUND', cue: 'music' }); }
      if (a.eventId === 'brawl_starts') {
        res.visualCues.push({ type: 'BRAWL', location: loc }, { type: 'CROWD' });
        // nearby hot-headed characters get angrier; nobody is forced to fight
        for (const ch of actorsAlive(state)) if (ch.location === loc && (ch.id === 'igan' || ch.mode === 'provoked' || ch.strikes > 0)) { ch.affect.anger = round2(clamp(ch.affect.anger + 0.2, 0, 1)); if (ch.affect.anger >= 0.5 && ch.mode === 'calm') ch.mode = 'provoked'; }
      }
      if (a.eventId === 'roof_collapse') { res.visualCues.push({ type: 'SHAKE', intensity: 0.8 }, tpl.visual); }
      if (a.eventId === 'crowd_gathers' || a.eventId === 'rumor_wave') res.visualCues.push(tpl.visual);
      if (a.eventId === 'messenger_arrives' || a.eventId === 'debt_collector' || a.eventId === 'patrol_arrives') res.visualCues.push(tpl.visual);
      pushEvent(state, res, { type: 'TRIGGERED_EVENT', actor: 'director', targets: Array.isArray(a.participants) ? a.participants : [], location: loc, payload: { eventId: a.eventId, params: a.params || {}, text: tpl.text }, visualCue: tpl.visual });
      res.result = { eventId: a.eventId, location: loc };
      break;
    }
    case 'SPREAD_RUMOR': {
      const lastTurn = state.meta.lastDirectorRumorTurn;
      if (lastTurn !== null && lastTurn !== undefined && state.meta.turn - lastTurn < 3) return rejectResult('director', name, 'rumours need time to simmer (the Director seeds at most one every 3 turns)');
      const rumor = R.addRumor(state, 'director', str(a.text, 220), { targets: a.targets, location: normalizeLocation(a.location) || locDefault, truthValue: 0.4 });
      state.meta.lastDirectorRumorTurn = state.meta.turn;
      const last = state.eventLog[state.eventLog.length - 1]; res.events.push(last.id);
      res.result = { rumorId: rumor.id, targets: rumor.targets };
      break;
    }
    case 'ESCALATE_SECURITY': {
      const loc = normalizeLocation(a.location); if (!loc) return rejectResult('director', name, 'unknown location');
      const level = clamp(Math.round(num(a.level, 1)), 1, 5);
      if (state.locations[loc]) state.locations[loc].security = level;
      pushEvent(state, res, { type: 'SECURITY', actor: 'director', location: loc, payload: { level }, visualCue: { type: 'SECURITY', location: loc, level } });
      res.result = { location: loc, level };
      break;
    }
    case 'SET_VENUE': {
      const venue = String(a.venue || '').toLowerCase();
      const chk = venueAllowed(state, venue); if (!chk.ok) return rejectResult('director', name, chk.reason);
      state.scene = state.scene || { venue: 'tavern', owner: null, activeScene: null, fire: null, checkpoint: null };
      const prev = state.scene.venue || 'tavern'; state.scene.venue = venue;
      pushEvent(state, res, { type: 'VENUE', actor: 'director', location: state.player.location, payload: { venue, prev, reason: str(a.reason || '', 140) }, visualCue: { type: 'VENUE', venue, prev } });
      res.result = { venue, prev };
      break;
    }
    case 'SET_GATE': {
      const space = String(a.space || '').toLowerCase();
      if (!['hut_in', 'castle_in', 'forest'].includes(space)) return rejectResult('director', name, 'unknown gate ' + space);
      const open = a.open === undefined ? true : !!a.open;
      const r = ST.setGate(state, space, open, a.method ? String(a.method) : 'director', str(a.reason || '', 140));
      if (!r.ok) return rejectResult('director', name, r.reason || 'gate failed');
      pushEvent(state, res, { type: open ? 'GATE_OPEN' : 'GATE_CLOSED', actor: 'director', location: r.location || state.player.location, payload: { gate: space, method: r.method || null, label: r.label, reason: str(a.reason || '', 140) }, visualCue: { type: 'GATE', gate: space, opened: open } });
      res.result = { gate: space, open, method: r.method };
      break;
    }
    case 'OPEN_SCENE': {
      const loc = normalizeLocation(a.location); if (!loc) return rejectResult('director', name, 'unknown location');
      const sceneId = sanitizeSceneId(a.sceneId); if (!sceneId) return rejectResult('director', name, 'sceneId must be a short slug');
      const participants = (Array.isArray(a.participants) ? a.participants : []).filter(id => state.characters[id] || id === 'player').slice(0, 9);
      const params = normalizeSceneParams(a.params || {});
      const roles = {};
      for (const id of participants) {
        const hint = (params.roleHints && params.roleHints[id]) || (sceneId === 'trial' && id === 'player' ? 'accuser' : sceneId === 'trial' && id === state.truth.killer_id ? 'accused' : sceneId === 'duel' && id === 'player' ? 'duelist' : sceneId === 'feast' ? 'guest' : sceneId === 'interrogation' ? (id === 'player' ? 'investigator' : 'witness') : 'participant');
        roles[id] = hint;
      }
      const scene = { sceneId, location: loc, participants, roles, params, venue: state.scene && state.scene.venue || 'tavern', startedTurn: state.meta.turn, open: true, phase: 'open', beats: [] };
      state.scenes.push(scene);
      state.scene = state.scene || {}; state.scene.activeScene = { sceneId, location: loc, participants: participants.slice(), roles, phase: 'open', openedTurn: state.meta.turn, params, beats: [] };
      pushEvent(state, res, { type: 'SCENE_OPEN', actor: 'director', location: loc, payload: scene, visualCue: { type: 'SCENE_FRAME', sceneId, open: true, location: loc, participants: participants.slice(), roles, params } });
      res.result = { sceneId, location: loc, participants, roles, params };
      break;
    }
    case 'DIRECT_BEAT': {
      const sceneId = sanitizeSceneId(a.sceneId || (state.scene && state.scene.activeScene && state.scene.activeScene.sceneId) || '');
      const beat = str(a.beat, 120); if (!beat) return rejectResult('director', name, 'beat required');
      const active = state.scene && state.scene.activeScene;
      const scene = [...state.scenes].reverse().find(s => s.open && (!sceneId || s.sceneId === sceneId));
      const participants = (Array.isArray(a.participants) ? a.participants : (scene ? scene.participants : active ? active.participants : [])).filter(id => id === 'player' || state.characters[id]).slice(0, 9);
      const params = a.params && typeof a.params === 'object' ? a.params : {};
      const evt = { sceneId: sceneId || (scene && scene.sceneId) || null, beat, participants, params };
      if (scene) scene.beats.push(evt);
      if (active && (!sceneId || active.sceneId === sceneId)) active.beats = (active.beats || []).concat(evt);
      pushEvent(state, res, { type: 'DIRECT_BEAT', actor: 'director', targets: participants, location: (scene && scene.location) || state.player.location, payload: evt, visualCue: Object.assign({ type: 'DIRECT_BEAT' }, evt) });
      res.result = evt;
      break;
    }
    case 'CLOSE_SCENE': {
      const scene = [...state.scenes].reverse().find(s => s.open && s.sceneId === a.sceneId);
      if (scene) { scene.open = false; scene.phase = 'closed'; scene.outcome = a.outcome || null; scene.closedTurn = state.meta.turn; }
      if (state.scene && state.scene.activeScene && state.scene.activeScene.sceneId === a.sceneId) state.scene.activeScene = null;
      pushEvent(state, res, { type: 'SCENE_CLOSE', actor: 'director', location: locDefault, payload: { sceneId: a.sceneId, outcome: a.outcome || null }, visualCue: { type: 'SCENE_FRAME', sceneId: a.sceneId, open: false } });
      res.result = { sceneId: a.sceneId, closed: !!scene };
      break;
    }
    case 'SCHEDULE_ARRIVAL': {
      const ch = state.characters[a.npc]; if (!ch) return rejectResult('director', name, 'unknown npc ' + a.npc);
      const loc = normalizeLocation(a.location); if (!loc) return rejectResult('director', name, 'unknown location');
      const inTurns = clamp(Math.round(num(a.inTurns, 1)), 1, 10);
      const item = { npc: a.npc, location: loc, dueTurn: state.meta.turn + inTurns, reason: str(a.reason || '', 120) };
      state.scheduled.push(item);
      pushEvent(state, res, { type: 'SCHEDULE', actor: 'director', targets: [a.npc], location: loc, payload: item, visualCue: { type: 'SCHEDULE', npc: a.npc, location: loc, dueTurn: item.dueTurn } });
      res.result = item;
      break;
    }
    case 'SET_WEATHER': {
      const cues = patchVisual(state, { weather: { type: a.type, intensity: a.intensity !== undefined ? a.intensity : 0.6, duration: a.duration } });
      res.visualCues.push(...cues);
      pushEvent(state, res, { type: 'WEATHER', actor: 'director', location: locDefault, payload: { type: state.visual.weather.type, intensity: state.visual.weather.intensity }, visualCue: cues[0] });
      res.result = { weather: state.visual.weather };
      break;
    }
    case 'SET_ATMOSPHERE': {
      const cues = patchVisual(state, { atmosphere: { fog: a.fog, smoke: a.smoke, dust: a.dust, vignette: a.vignette } });
      if (a.colorGrade) patchVisual(state, { colorGrade: a.colorGrade });
      res.visualCues.push(...cues);
      pushEvent(state, res, { type: 'ATMOSPHERE', actor: 'director', location: locDefault, payload: { ...state.visual.atmosphere }, visualCue: cues[0] });
      res.result = { atmosphere: state.visual.atmosphere };
      break;
    }
    case 'SET_LIGHT': {
      const level = clamp(num(a.level, 0.4), 0, 1);
      const patch = a.source && a.source !== 'all' ? { lighting: { sources: { [a.source]: level }, ambient: Math.min(state.visual.lighting.ambient, Math.max(0.1, level + 0.15)), flicker: !!a.flicker } } : { lighting: { ambient: level, flicker: !!a.flicker } };
      const cues = patchVisual(state, patch);
      res.visualCues.push(...cues);
      pushEvent(state, res, { type: 'LIGHT', actor: 'director', location: locDefault, payload: { level, source: a.source || 'all', ambient: state.visual.lighting.ambient }, visualCue: { type: 'LIGHT', ambient: state.visual.lighting.ambient } });
      res.result = { lighting: state.visual.lighting };
      break;
    }
    case 'SPAWN_SMOKE': {
      const density = clamp(num(a.density, 0.5), 0, 1);
      const cues = patchVisual(state, { atmosphere: { smoke: density } });
      res.visualCues.push(...cues);
      pushEvent(state, res, { type: 'SMOKE', actor: 'director', location: locDefault, payload: { density, area: a.area || locDefault, duration: a.duration || 3 }, visualCue: { type: 'SMOKE', density, area: a.area || locDefault } });
      res.result = { smoke: density };
      break;
    }
    case 'DROP_PROP': {
      const prop = str(a.prop || 'lamp', 40);
      const rawMode = String(a.mode || 'drop');
      const modeMap = { drop: 'dropped', break: 'broken', broken: 'broken', ignite: 'burning', burning: 'burning', douse: 'out', out: 'out' };
      const propState = modeMap[rawMode] || 'dropped';
      setProp(state, prop, propState);
      res.visualCues.push({ type: 'PROP', prop, mode: rawMode, state: propState });
      pushEvent(state, res, { type: 'PROP', actor: 'director', location: locDefault, payload: { prop, mode: rawMode, state: propState }, visualCue: { type: 'PROP', prop, mode: rawMode, state: propState } });
      res.result = { prop, mode: rawMode, state: propState };
      break;
    }
    case 'SHAKE_CAMERA': {
      patchVisual(state, { camera: { shake: clamp(num(a.intensity, 0.5), 0, 1) } });
      res.visualCues.push({ type: 'SHAKE', intensity: clamp(num(a.intensity, 0.5), 0, 1) });
      pushEvent(state, res, { type: 'CAMERA', actor: 'director', location: locDefault, payload: { shake: state.visual.camera.shake }, visualCue: { type: 'SHAKE', intensity: state.visual.camera.shake } });
      res.result = { shake: state.visual.camera.shake };
      break;
    }
    case 'FOCUS_CAMERA': {
      const target = str(a.target || 'player', 60);
      patchVisual(state, { camera: { focus: target } });
      res.visualCues.push({ type: 'FOCUS', target });
      pushEvent(state, res, { type: 'CAMERA', actor: 'director', location: locDefault, payload: { focus: target }, visualCue: { type: 'FOCUS', target } });
      res.result = { focus: target };
      break;
    }
    case 'PLAY_SOUND_CUE': {
      state.visual.soundCue = str(a.cue, 40);
      res.visualCues.push({ type: 'SOUND', cue: state.visual.soundCue });
      pushEvent(state, res, { type: 'SOUND', actor: 'director', location: locDefault, payload: { cue: state.visual.soundCue }, visualCue: { type: 'SOUND', cue: state.visual.soundCue } });
      res.result = { cue: state.visual.soundCue };
      break;
    }
    default: return rejectResult('director', name, 'director tool not executable: ' + name);
  }
  return res;
}

module.exports = { executeTool, executeDirectorTool, PRIORITY, startDuel, duelRound, TRIGGER_TEMPLATES };
