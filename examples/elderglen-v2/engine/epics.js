// Epic events: staged large story arcs with boss confrontations.
// Content is OFF by default; enable with EG_EPICS=1 (def.flag === 'EG_EPICS'). The procedure itself is always live
// and tested with custom definitions (test/features.test.js).
//
// A definition:
// {
//   id, title, enabled?, status?, flag?, once?: true, summoner?, location?, tags?,
//   triggers: { fromTurn?, flagsAll?, flagsAny?, plansCompleted?, beatsDone?, predicate?(state) },
//   triggerText?, visualCue?,
//   stages?: [{ id, title, text, visualCue?, boss?: true, onEnter?(state, def, stage, entry) -> extraEvents[] }],
//   advance?(state, entry, def, turn) -> bool,        // kernel condition to advance one stage this turn
//   boss?: { name, title, resolve, moves: [], approaches: { key: { label, skill, difficulty, damage?, failDamage? } }, bonus?, turnEffect?, outcomes?: {} },
//   onTrigger?(state, def), onStage?(state, def, stage), onComplete?(state, def, entry, approach), epilogue?
// }
'use strict';

const RNG = require('./rng.js');

function envOn(name) {
  const v = process.env[name];
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}
function defEnabled(def) {
  if (!def || !def.id) return false;
  if (def.enabled === false || def.status === 'draft') return false;
  if (def.flag && !envOn(def.flag)) return false;
  return true;
}

// ---------- state helpers (tolerant of partial test states) ----------
function runOf(state) { return state.story || {}; }
function layersOf(state) { return ((state.case && state.case.layers) || []).map(l => l.id); }
function hasLayer(state, id) { return layersOf(state).includes(id); }
function clueFound(state, id) { return (state.clues || []).some(c => c.id === id && c.found); }
function clueDestroyed(state, id) { return (state.clues || []).some(c => c.id === id && c.state === 'destroyed'); }
function gateOpen(state, space) { return !!(runOf(state).gatesOpen && runOf(state).gatesOpen[space]); }
function omenFound(state) { return !!(state.case && state.case.omenClue && state.case.omenClue.found) || !!runOf(state).omenFound; }
function truthTold(state) { return !!runOf(state).truthTold || !!state.flags.truthTold || !!(state.progress && state.progress.truthTold); }
function heatOf(state) { return Number(runOf(state).heat) || 0; }
function trustOf(state, id) { const t = runOf(state).trust; if (t && Number.isFinite(t[id])) return t[id]; const c = state.characters && state.characters[id]; return c && c.affect ? (Number(c.affect.trust) || 0) : 0; }
function witnessBroken(state) { const w = runOf(state).witnessBroken || {}; return Object.keys(w).filter(k => w[k]); }
function clockOf(state, id) { return (state.clocks && state.clocks[id] && Number(state.clocks[id].value)) || 0; }
function timeOfDay(state) { return (state.visual && state.visual.timeOfDay === 'night') ? 'night' : 'day'; }
function turnsSince(entry, t) { const s = Number.isFinite(Number(entry && entry.startedTurn)) ? Number(entry.startedTurn) : t; return t - s; }
function hasEvent(state, pred) { return (state.eventLog || []).some(pred); }

function ensureEpics(state) {
  if (!state.epics) state.epics = { active: [], completed: [], history: [] };
  if (!Array.isArray(state.epics.active)) state.epics.active = [];
  if (!Array.isArray(state.epics.completed)) state.epics.completed = [];
  if (!Array.isArray(state.epics.history)) state.epics.history = [];
  return state.epics;
}

function flagsOk(state, flagsAll, flagsAny) {
  const f = state.flags || {};
  if (Array.isArray(flagsAll) && flagsAll.length && !flagsAll.every(k => !!f[k])) return false;
  if (Array.isArray(flagsAny) && flagsAny.length && !flagsAny.some(k => !!f[k])) return false;
  return true;
}

function epicRequirementsMet(state, def, turn) {
  if (!defEnabled(def)) return false;
  const t = Number.isFinite(Number(turn)) ? Number(turn) : ((state.meta && state.meta.turn) || 0);
  const tr = def.triggers || {};
  if (tr.fromTurn !== undefined && tr.fromTurn !== null && t < Number(tr.fromTurn)) return false;
  if (tr.toTurn !== undefined && tr.toTurn !== null && t > Number(tr.toTurn)) return false;
  if (!flagsOk(state, tr.flagsAll, tr.flagsAny)) return false;
  if (Array.isArray(tr.plansCompleted) && !tr.plansCompleted.every(id => state.characters && state.characters[id] && state.characters[id].plan && state.characters[id].plan.completed)) return false;
  if (Array.isArray(tr.beatsDone)) {
    for (const row of tr.beatsDone) {
      const c = state.characters && state.characters[row.npc];
      const done = c && c.plan ? c.plan.beats.filter(b => b.status === 'done').length : 0;
      if (done < (row.count || 1)) return false;
    }
  }
  if (typeof tr.predicate === 'function') {
    let ok = false;
    try { ok = !!tr.predicate(state); } catch { ok = false; }
    if (!ok) return false;
  }
  return true;
}

function resolveValue(v, state, def, entry) {
  try { return typeof v === 'function' ? v(state, def, entry) : v; } catch { return null; }
}

// ---------- epic clues (granted by stages; findable in the journal and presentable as evidence) ----------
function grantEpicClue(state, c) {
  if (!c || !c.id) return null;
  state.clues = state.clues || [];
  const existing = state.clues.find(x => x.id === c.id);
  if (existing) { existing.found = true; if (existing.state === 'intact' || !existing.state) existing.state = 'found'; return existing; }
  const clue = {
    id: c.id, category: c.category || 'epic', definitive: !!c.definitive, found: true,
    fragment: c.fragment, detail: c.detail || '', implicates: (c.implicates || []).slice(),
    location: c.location || (state.player && state.player.location) || 'village_square', space: c.space || null, placeLabel: c.placeLabel || '',
    physical: {}, state: 'found', discovery: ['epic'], text: { fragment: c.fragment, detail: c.detail || '' }, epic: true, epicId: c.epicId || null
  };
  state.clues.push(clue);
  if (Array.isArray(state.journal)) state.journal.push('Clue - ' + clue.fragment);
  return clue;
}
function clueEvent(state, clue, epicId, turn) {
  return {
    type: 'CLUE_FOUND', actor: 'player', target: [], location: (state.player && state.player.location) || 'village_square',
    payload: { clueId: clue.id, fragment: clue.fragment, source: 'epic', epicId, turn }, visualCue: { type: 'CLUE', clueId: clue.id }
  };
}

// ---------- boss helpers ----------
function startBoss(state, def, stage, entry, turn) {
  const b = def.boss || {};
  entry.boss = {
    id: def.id + '_boss', name: b.name || def.title || def.id, title: b.title || '',
    resolve: b.resolve || 3, maxResolve: b.resolve || 3, round: 0, active: true,
    sinceTurn: Number.isFinite(Number(turn)) ? Number(turn) : ((state.meta && state.meta.turn) || 0), lastActTurn: null
  };
  return entry.boss;
}
function activeBossEntry(state) {
  const epics = ensureEpics(state);
  for (const e of epics.active) if (e && e.boss && e.boss.active) return e;
  return null;
}
function findDef(epicId, defs) { return ((defs || EPIC_DEFS) || {})[epicId] || null; }

function bossInfo(state) {
  const entry = activeBossEntry(state);
  if (!entry) return null;
  const def = findDef(entry.id);
  if (!def || !def.boss) return null;
  return { id: entry.id, title: entry.title, stageTitle: entry.stageTitle, boss: entry.boss, approaches: def.boss.approaches || {} };
}

// Boss turn pulse: the boss acts once per turn (unless the player just acted against it or it just appeared).
function bossPulse(state, entry, def, turn) {
  const b = def && def.boss ? def.boss : null;
  if (!b || !entry.boss || !entry.boss.active) return null;
  if (!(entry.boss.sinceTurn < turn)) return null;
  if (entry.boss.lastActTurn === turn) return null;
  const moves = Array.isArray(b.moves) && b.moves.length ? b.moves : ['It stirs in the dark.'];
  const r = RNG.rngFor((state.meta && state.meta.seed) || 1, 'epic_boss', def.id, turn, entry.boss.round || 0);
  const move = moves[Math.floor(r() * moves.length) % moves.length];
  const atPlace = state.player && state.player.location === (entry.location || def.location);
  let hpLost = 0;
  if (b.turnEffect) { try { const eff = b.turnEffect(state, entry, turn) || {}; hpLost = eff.hpLost || 0; } catch { /* ignore */ } }
  else if (atPlace) hpLost = 4;
  if (hpLost > 0 && state.player) state.player.hp = Math.max(1, Number(state.player.hp || 100) - hpLost);
  entry.boss.round = (entry.boss.round || 0) + 1;
  const resolve = entry.boss.resolve, maxResolve = entry.boss.maxResolve;
  return {
    type: 'EPIC_BOSS', actor: def.boss.name || def.title || def.id, targets: ['player'],
    location: entry.location || (state.player && state.player.location) || 'village_square',
    payload: { epicId: def.id, name: entry.boss.name, move, text: move + ' (' + resolve + '/' + maxResolve + ' resolve left)', resolve, maxResolve, round: entry.boss.round, hpLost },
    visualCue: { type: 'EPIC_BOSS', epicId: def.id, round: entry.boss.round }
  };
}

function completeEpic(state, entry, def, approach, turn) {
  const epics = ensureEpics(state);
  epics.active = epics.active.filter(e => e.id !== entry.id);
  const outcomeText = def && def.boss && def.boss.outcomes ? (def.boss.outcomes[approach] || def.boss.outcomes.default || '') : (def && def.epilogue || '');
  const done = { ...entry, status: 'completed', completedTurn: turn, outcome: approach || null, outcomeText, visualCue: null, boss: entry.boss ? { ...entry.boss, active: false } : null };
  if (done.boss) { done.bossText = done.boss.name; delete done.boss; }
  epics.completed.push(done);
  epics.history.push({ id: entry.id, turn, event: 'completed', outcome: approach || null });
  if (state.flags) { state.flags['epic_' + entry.id] = true; if (approach) state.flags['epic_' + entry.id + '_outcome'] = approach; }
  if (Array.isArray(state.journal) && outcomeText) state.journal.push(entry.title + ': ' + String(outcomeText).slice(0, 200));
  if (def && typeof def.onComplete === 'function') { try { def.onComplete(state, def, done, approach || null); } catch { /* keep going */ } }
  const event = {
    type: 'EPIC_COMPLETE', actor: 'system', location: entry.location || (state.player && state.player.location) || 'village_square',
    payload: { epicId: entry.id, title: entry.title, outcome: approach || null, text: outcomeText, summoner: entry.summoner || null },
    visualCue: { type: 'EPIC_COMPLETE', epicId: entry.id, outcome: approach || null }
  };
  return { event, done };
}

// ---------- stage advance (manual API, keeps the original contract) ----------
function advanceEpicStage(state, epicId, { defs = EPIC_DEFS, turn = null } = {}) {
  const epics = ensureEpics(state);
  const entry = epics.active.find(e => e.id === epicId);
  if (!entry) return { ok: false, reason: 'epic is not active: ' + epicId, events: [] };
  const def = (defs && defs[epicId]) || null;
  const t = turn === null || turn === undefined ? ((state.meta && state.meta.turn) || 0) : turn;
  const stages = def && Array.isArray(def.stages) ? def.stages : [];
  entry.stage = (entry.stage || 0) + 1;
  if (!def || entry.stage >= stages.length) {
    const { event, done } = completeEpic(state, entry, def, def && def.boss ? 'default' : null, t);
    return { ok: true, completed: true, entry: done, event, events: [event] };
  }
  const st = stages[entry.stage] || {};
  entry.stageId = st.id || ('stage_' + (entry.stage + 1));
  entry.stageTitle = st.title || '';
  entry.stageText = st.text || '';
  entry.visualCue = st.visualCue || null;
  const extra = [];
  if (typeof st.onEnter === 'function') {
    try { const r = st.onEnter(state, def, st, entry, t); if (Array.isArray(r)) extra.push(...r); } catch { /* ignore */ }
  }
  if (typeof def.onStage === 'function') { try { const r = def.onStage(state, def, st, entry, t); if (Array.isArray(r)) extra.push(...r); } catch { /* ignore */ } }
  epics.history.push({ id: epicId, turn: t, event: 'stage', stage: entry.stage, stageId: entry.stageId });
  const event = {
    type: 'EPIC_STAGE', actor: 'system', location: entry.location || (state.player && state.player.location) || 'village_square',
    payload: { epicId, title: entry.title, stage: entry.stage, stageId: entry.stageId, stageTitle: entry.stageTitle, text: entry.stageText, visualCue: entry.visualCue, boss: entry.boss ? { name: entry.boss.name, resolve: entry.boss.resolve, maxResolve: entry.boss.maxResolve } : null },
    visualCue: entry.visualCue || null
  };
  return { ok: true, completed: false, entry, event, events: [event, ...extra] };
}

// ---------- evaluate triggers + advance active epics + boss turn pulse ----------
function evaluateEpics(state, { defs = EPIC_DEFS, turn = null } = {}) {
  const epics = ensureEpics(state);
  const t = turn === null || turn === undefined ? ((state.meta && state.meta.turn) || 0) : turn;
  const triggered = [], advanced = [], completed = [], events = [];
  for (const def of Object.values(defs || {})) {
    if (!defEnabled(def)) continue;
    if (epics.active.some(e => e.id === def.id) || epics.completed.some(e => e.id === def.id)) continue;
    if (def.once !== false && epics.history.some(h => h.id === def.id && h.event === 'triggered')) continue;
    if (!epicRequirementsMet(state, def, t)) continue;
    const visualCue = resolveValue(def.visualCue, state, def) || null;
    const triggerText = resolveValue(def.triggerText, state, def) || '';
    if (typeof def.onTrigger === 'function') { try { def.onTrigger(state, def); } catch { /* keep the kernel moving */ } }
    const stages = Array.isArray(def.stages) ? def.stages : [];
    const base = { id: def.id, title: def.title || def.id, summoner: def.summoner || null, location: def.location || null, tags: def.tags || [], startedTurn: t };
    let entry;
    const extra = [];
    if (stages.length) {
      const st = stages[0];
      entry = { ...base, status: 'active', stage: 0, stageId: st.id || 'stage_1', stageTitle: st.title || '', stageText: st.text || '', visualCue: st.visualCue || visualCue, boss: null };
      epics.active.push(entry);
      if (typeof st.onEnter === 'function') { try { const r = st.onEnter(state, def, st, entry, t); if (Array.isArray(r)) extra.push(...r); } catch { /* ignore */ } }
    } else {
      entry = { ...base, status: 'completed', stage: 0, completedTurn: t };
      epics.completed.push(entry);
    }
    epics.history.push({ id: def.id, turn: t, event: 'triggered' });
    const event = {
      type: 'EPIC_TRIGGER', actor: 'system', location: def.location || (state.player && state.player.location) || 'village_square',
      payload: { epicId: def.id, title: entry.title, summoner: entry.summoner, status: entry.status, stageId: entry.stageId || null, text: triggerText, visualCue, boss: entry.boss ? { name: entry.boss.name, resolve: entry.boss.resolve, maxResolve: entry.boss.maxResolve } : null },
      visualCue: visualCue || null
    };
    triggered.push({ epic: entry, def, event });
    events.push(event, ...extra);
  }
  // advance active epics one stage per turn when their kernel condition holds (never on the turn they started)
  for (const entry of epics.active.slice()) {
    const def = (defs && defs[entry.id]) || null;
    if (!def || typeof def.advance !== 'function') continue;
    if (!(turnsSince(entry, t) >= 1)) continue;
    if (entry.boss && entry.boss.active) continue;
    let can = false; try { can = !!def.advance(state, entry, def, t); } catch { can = false; }
    if (!can) continue;
    const r = advanceEpicStage(state, entry.id, { defs, turn: t });
    if (!r.ok) continue;
    events.push(...(r.events || [r.event]));
    if (r.completed) completed.push(r); else advanced.push(r);
  }
  // boss turn pulse
  for (const entry of epics.active.slice()) {
    const def = (defs && defs[entry.id]) || null;
    if (!def || !def.boss) continue;
    const ev = bossPulse(state, entry, def, t);
    if (ev) events.push(ev);
  }
  return { triggered, advanced, completed, events };
}

// ---------- player boss action ----------
function epicAct(state, { epicId = null, approach = '', rollPacket = null, defs = EPIC_DEFS, turn = null } = {}) {
  const epics = ensureEpics(state);
  const entry = epicId ? epics.active.find(e => e.id === epicId && e.boss && e.boss.active) : activeBossEntry(state);
  if (!entry) return { ok: false, why: 'no epic confrontation is active' };
  const def = findDef(entry.id, defs);
  if (!def || !def.boss) return { ok: false, why: 'no boss for this epic' };
  const t = turn === null || turn === undefined ? ((state.meta && state.meta.turn) || 0) : turn;
  const key = String(approach || '').toLowerCase();
  const ap = (def.boss.approaches || {})[key];
  if (key !== 'flee' && !ap) return { ok: false, why: 'unknown approach (use: ' + Object.keys(def.boss.approaches || {}).join(', ') + ', flee)' };
  const events = [];
  const loc = entry.location || (state.player && state.player.location) || 'village_square';
  entry.boss.lastActTurn = t;
  if (key === 'flee') {
    const lost = Math.min(Number(state.player.hp || 100) - 1, 6);
    state.player.hp = Math.max(1, Number(state.player.hp || 100) - Math.max(0, lost));
    const ev = { type: 'EPIC_RETREAT', actor: 'player', targets: [entry.id], location: loc, payload: { epicId: entry.id, text: 'You break away from ' + entry.boss.name + '; it is still waiting.', hpLost: Math.max(0, lost) }, visualCue: { type: 'EPIC', epicId: entry.id, action: 'retreat' } };
    return { ok: true, result: { approach: key, fled: true, hp: state.player.hp, resolve: entry.boss.resolve }, events: [ev], check: null, completed: false };
  }
  let bonus = 0;
  if (typeof def.boss.bonus === 'function') { try { bonus = Number(def.boss.bonus(state, entry, key)) || 0; } catch { bonus = 0; } }
  const check = resolveCheckSafe(state, rollPacket, 'player', ap.skill, ap.difficulty || 'standard', bonus);
  if (!check) return { ok: false, why: 'no roll packet for this turn' };
  entry.boss.round = (entry.boss.round || 0) + 1;
  if (check.success) {
    entry.boss.resolve = Math.max(0, entry.boss.resolve - (ap.damage || 1));
    const ev = {
      type: 'EPIC_ACT', actor: 'player', targets: [entry.id], location: loc,
      payload: { epicId: entry.id, approach: key, success: true, skill: check.skill, roll: check.roll, chance: check.chance, resolve: entry.boss.resolve, maxResolve: entry.boss.maxResolve, text: ap.label + ' — it works (' + entry.boss.resolve + '/' + entry.boss.maxResolve + ' resolve left).' },
      visualCue: { type: 'EPIC', epicId: entry.id, action: key, success: true }
    };
    events.push(ev);
    if (entry.boss.resolve <= 0) {
      const { event: compEv } = completeEpic(state, entry, def, key, t);
      events.push(compEv);
      return { ok: true, result: { approach: key, success: true, check, resolve: 0, completed: true, outcome: key, outcomeText: compEv.payload.text }, events, check, completed: true };
    }
    return { ok: true, result: { approach: key, success: true, check, resolve: entry.boss.resolve, completed: false }, events, check, completed: false };
  }
  const dmg = Math.max(1, Number(ap.failDamage) || (10 + Math.min(8, (entry.boss.round || 0) * 2)));
  state.player.hp = Math.max(1, Number(state.player.hp || 100) - dmg);
  const fail = {
    type: 'EPIC_BOSS_HIT', actor: def.boss.name || entry.id, targets: ['player'], location: loc,
    payload: { epicId: entry.id, approach: key, success: false, skill: check.skill, roll: check.roll, chance: check.chance, hpLost: dmg, resolve: entry.boss.resolve, text: entry.boss.name + ' turns your ' + key + ' aside (d100 ' + check.roll + ' vs ' + Math.round(check.chance * 100) + '). You lose ' + dmg + ' HP.' },
    visualCue: { type: 'EPIC', epicId: entry.id, action: key, success: false }
  };
  events.push(fail);
  return { ok: true, result: { approach: key, success: false, check, resolve: entry.boss.resolve, hpLost: dmg, hp: state.player.hp, completed: false }, events, check, completed: false };
}
function resolveCheckSafe(state, rollPacket, actorId, skill, difficulty, extra) {
  try { return RNG.resolveCheck(state, rollPacket, actorId, skill, difficulty, extra); } catch { return null; }
}

function epicContext(state) {
  const epics = ensureEpics(state);
  const drafts = Object.values(EPIC_DEFS).filter(d => !defEnabled(d)).map(d => ({ id: d.id, title: d.title, summoner: d.summoner || null }));
  return { active: epics.active, completed: epics.completed.slice(-6), draftCount: drafts.length, enabled: envOn('EG_EPICS') };
}

// =====================================================================================================
// CONTENT — three epic arcs (behind EG_EPICS=1). Design notes: docs/EPICS_V3_DESIGN.md.
// =====================================================================================================

// ---------- 1. The serpent under the keep ----------
const castleWyrm = {
  id: 'castle_wyrm', title: 'The Serpent Beneath the Keep', flag: 'EG_EPICS', enabled: true, status: 'ready', once: true,
  summoner: 'lord_harmon', location: 'lord_castle', tags: ['castle', 'serpent', 'boss'],
  triggers: {
    predicate: (state) => {
      if (state.flags && state.flags.epic_castle_wyrm_force) return true;
      let score = 0;
      const oldPact = hasLayer(state, 'old_pact') || hasLayer(state, 'serpents_wake');
      if (oldPact && omenFound(state)) score++;
      if (gateOpen(state, 'castle_in')) score++;
      if (clockOf(state, 'lord_patience') >= 6 && truthTold(state)) score++;
      if (hasEvent(state, e => e.location === 'lord_castle' && ['ATTACK', 'FIRE', 'BRAWL', 'DUEL_ROUND', 'DUEL_WON'].includes(e.type))) score++;
      if (state.clues && state.clues.some(c => c.id === 'c2' && c.found && state.player && state.player.location === 'lord_castle')) score++;
      return score >= 2;
    }
  },
  triggerText: 'The braziers in the Black Keep gutter as one. Beneath the flagstones something older than the Harmon line turns over in its sleep, and the carved serpent over the gate seems to open one eye.',
  visualCue: { type: 'DIRECT_BEAT', beat: 'serpent_eyes', location: 'lord_castle' },
  stages: [
    {
      id: 'whispers', title: 'Whispers in the Stonework',
      text: 'Scratching under the keep cellar. The serpent relief is warm to the touch, and a black scale, wet, lies shed on the keep stair.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'serpent_eyes', location: 'lord_castle' },
      onEnter: (state, def, stage, entry, turn) => {
        state.flags.epic_castle_wyrm_stirring = true;
        const clue = grantEpicClue(state, { id: 'e1', category: 'epic', fragment: 'A black scale, wet, shed on the keep stair.', detail: 'It is warm and too large for any snake the village knows.', location: 'lord_castle', space: 'castle_in', placeLabel: 'the keep stair', epicId: 'castle_wyrm' });
        return clue ? [clueEvent(state, clue, 'castle_wyrm', turn)] : [];
      }
    },
    {
      id: 'stair', title: 'The Stair That Should Not Exist',
      text: 'Behind a tapestry in the great hall a stair descends past the cellars to a door of black iron. A prayer-chain of iron lies snapped on the stair, and Lord Harmon offers a deal: silence for a pass into the keep.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'castle_stair', location: 'lord_castle' },
      onEnter: (state, def, stage, entry, turn) => {
        state.flags.epic_castle_stair_open = true;
        const c = state.clocks && state.clocks.lord_patience; if (c) c.value = Math.min(c.max, c.value + 1);
        const clue = grantEpicClue(state, { id: 'e2', category: 'epic', fragment: 'A prayer-chain of iron, snapped and recently broken.', detail: 'The old pact kept the wyrm asleep. Someone has cut its links.', location: 'lord_castle', space: 'castle_in', placeLabel: 'the stair under the keep', epicId: 'castle_wyrm' });
        return clue ? [clueEvent(state, clue, 'castle_wyrm', turn)] : [];
      }
    },
    {
      id: 'feeding', title: 'Feeding the Wyrm',
      text: 'The keep smells of cold stone and fear. Lord Harmon hints that the wyrm only sleeps if the village is given someone to blame - a culprit, any culprit. The choice is yours: keep the truth, or feed the dark.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'doors_seal', location: 'lord_castle' },
      onEnter: (state) => { state.flags.epic_castle_wyrm_hungry = true; return []; }
    },
    {
      id: 'one_eye', title: 'The Serpent Opens One Eye', boss: true,
      text: 'The flagstones heave. The great hall catches fire as the wyrm turns under the keep, and its one open eye fixes on you. Fight it, bind it with the old pact, or offer it a name.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'blackout', location: 'lord_castle' },
      onEnter: (state, def, stage, entry, turn) => {
        startBoss(state, def, stage, entry, turn);
        state.flags.epic_castle_wyrm_awake = true;
        const c = state.clocks && state.clocks.lord_patience; if (c) c.value = Math.min(c.max, c.value + 2);
        const clue = grantEpicClue(state, { id: 'e3', category: 'epic', fragment: 'Serpent-scale dust on the Lord\'s sleeve.', detail: 'The Lord has been feeding what sleeps under his own hall.', location: 'lord_castle', space: 'castle_in', placeLabel: 'the great hall', epicId: 'castle_wyrm' });
        return clue ? [clueEvent(state, clue, 'castle_wyrm', turn)] : [];
      }
    }
  ],
  advance: (state, entry, def, t) => {
    if (entry.stage === 0) return true;
    if (entry.stage === 1) return clockOf(state, 'lord_patience') >= 4 || truthTold(state) || heatOf(state) >= 2 || turnsSince(entry, t) >= 3;
    if (entry.stage === 2) return true;
    return false;
  },
  boss: {
    name: 'The Wyrm Beneath the Keep', title: 'Serpent of the Black Keep', resolve: 3,
    moves: ['The wyrm coils under the flagstones; the floor cracks.', 'Fire runs along the tapestries; a beam falls.', 'Its eye narrows on you and the air goes cold.', 'The great doors groan shut and the dark leans in.'],
    approaches: {
      fight: { label: 'Strike the wyrm', skill: 'combat', difficulty: 'hard', failDamage: 14 },
      bind: { label: 'Bind it again with the old pact', skill: 'observation', difficulty: 'standard', failDamage: 8 },
      parley: { label: 'Offer it a name', skill: 'charm', difficulty: 'standard', failDamage: 10 }
    },
    bonus: (state, entry, approach) => {
      let b = 0;
      if (approach === 'bind' && (hasLayer(state, 'old_pact') || omenFound(state) || truthTold(state))) b += 0.2;
      if (approach === 'parley' && (truthTold(state) || witnessBroken(state).length > 0)) b += 0.15;
      if (approach === 'fight' && (state.player && (state.player.skills && state.player.skills.combat >= 3))) b += 0.1;
      if (state.clues && state.clues.some(c => c.id === 'e2' && c.found)) b += 0.05;
      return b;
    },
    outcomes: {
      fight: 'The wyrm is driven back beneath the keep and the stair is sealed with fire and stone. The keep stands, cracked, and the Lord owes you a debt he will hate.',
      bind: 'The prayer-chain closes around the old pact once more. The serpent sinks into sleep, the braziers steady, and the keep stands as it did before the Harmons came.',
      parley: 'You give the wyrm a name. It takes the offered shadow and sinks back, content; the great hall falls silent, and the dark under the keep is fed.',
      default: 'The wyrm settles beneath the keep.'
    },
    turnEffect: (state, entry) => {
      const here = state.player && state.player.location === (entry.location || 'lord_castle');
      if (state.clocks && state.clocks.lord_patience && here) state.clocks.lord_patience.value = Math.min(state.clocks.lord_patience.max, state.clocks.lord_patience.value + 1);
      return { hpLost: here ? 5 : 0 };
    }
  },
  onComplete: (state, def, done, approach) => {
    if (approach === 'bind') { const r = runOf(state); if (r.standing !== undefined) r.standing = Math.min(1, (Number(r.standing) || 0) + 0.15); const c = state.clocks && state.clocks.lord_patience; if (c) c.value = Math.max(0, c.value - 2); }
    else if (approach === 'fight') { const r = runOf(state); if (r.heat !== undefined) r.heat = Math.min(6, (Number(r.heat) || 0) + 1); }
    else if (approach === 'parley') { state.flags.epic_wyrm_traded = true; const r = runOf(state); if (r.heat !== undefined) r.heat = Math.min(6, (Number(r.heat) || 0) + 1); }
  },
  epilogue: 'Beneath the Black Keep the serpent sleeps again - for now.'
};

// ---------- 2. The spirit beneath the mere (at the herbalist's hut) ----------
const mereSpirit = {
  id: 'mere_spirit', title: 'The Spirit Beneath the Mere', flag: 'EG_EPICS', enabled: true, status: 'ready', once: true,
  summoner: 'elyra', location: 'herbalist_shack', tags: ['mere', 'spirit', 'boss'],
  triggers: {
    predicate: (state) => {
      if (state.flags && state.flags.epic_mere_spirit_force) return true;
      const magic = !!(state.case && state.case.magic && state.case.magic.active);
      if (!magic) return false;
      let score = 0;
      if (omenFound(state)) score++;
      if (gateOpen(state, 'hut_in')) score++;
      if (trustOf(state, 'elyra') >= 0.25) score++;
      if (clockOf(state, 'rumor_fire') >= 3) score++;
      if (state.player && state.player.location === 'herbalist_shack') score++;
      if (hasLayer(state, 'old_pact')) score++;
      return score >= 2;
    }
  },
  triggerText: 'The black mere beside Elyra\'s shack stops reflecting the trees. For a breath the water seems to inhale, and every reed at the edge bends away from the bank.',
  visualCue: { type: 'DIRECT_BEAT', beat: 'wrong_reflection', location: 'herbalist_shack' },
  stages: [
    {
      id: 'mirror', title: 'The Breathing Mirror',
      text: 'The mere breathes in and out. Elyra\'s pestle has stopped; she watches the water the way one watches a sleeping dog. Something under the surface is dreaming of hands.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'ripples_stop', location: 'herbalist_shack' },
      onEnter: (state) => { state.flags.epic_mere_awake = true; return []; }
    },
    {
      id: 'hands', title: 'The Drowned Hands',
      text: 'At night the lake edge grows cold. A silt-stained ribbon is knotted round a reed, and the water at the bank swirls as if something had just let go.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'cold_bank', location: 'herbalist_shack' },
      onEnter: (state, def, stage, entry, turn) => {
        const clue = grantEpicClue(state, { id: 'm1', category: 'epic', fragment: 'A silt-stained ribbon knotted around a reed.', detail: 'It was tied by hand, and recently - and it is wet on the inside only.', location: 'herbalist_shack', placeLabel: 'the reeds at the mere', epicId: 'mere_spirit' });
        return clue ? [clueEvent(state, clue, 'mere_spirit', turn)] : [];
      }
    },
    {
      id: 'bargain', title: 'The Bargain Under Water',
      text: 'The spirit speaks through reflections and cold breezes. It offers to trade a truth for a memory, a name, or a thing dropped in the water. Elyra says nothing, but her hands shake.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'whisper_lake', location: 'herbalist_shack' },
      onEnter: (state) => { state.flags.epic_mere_bargain = true; return []; }
    },
    {
      id: 'rises', title: 'The Mere Rises', boss: true,
      text: 'Water spills over the causeway and climbs the garden rows. The mere takes a shape of reeds and drowned cloth, and the spirit looks at you with eyes made of still water.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'mere_rises', location: 'herbalist_shack' },
      onEnter: (state, def, stage, entry, turn) => {
        startBoss(state, def, stage, entry, turn);
        state.flags.epic_mere_risen = true;
        const clue = grantEpicClue(state, { id: 'm2', category: 'epic', fragment: 'A drowned lantern with a name scratched inside the glass.', detail: 'It remembers a name the village chose to forget.', location: 'herbalist_shack', placeLabel: 'the mere bank', epicId: 'mere_spirit' });
        return clue ? [clueEvent(state, clue, 'mere_spirit', turn)] : [];
      }
    }
  ],
  advance: (state, entry, def, t) => {
    if (entry.stage === 0) return true;
    if (entry.stage === 1) return trustOf(state, 'elyra') >= 0.3 || omenFound(state) || truthTold(state) || turnsSince(entry, t) >= 3;
    if (entry.stage === 2) return true;
    return false;
  },
  boss: {
    name: 'The Mere Spirit', title: 'The Held Breath of the Black Mere', resolve: 3,
    moves: ['The water climbs the garden rows and pulls at your boots.', 'A reflection in the mere copies you a half-second late.', 'Cold fingers of mist close round your throat.', 'The reeds whisper a name you almost recognize.'],
    approaches: {
      bind: { label: 'Lay it to rest and bind the mere', skill: 'observation', difficulty: 'standard', failDamage: 9 },
      parley: { label: 'Speak with the spirit and offer it something', skill: 'charm', difficulty: 'standard', failDamage: 10 },
      fight: { label: 'Scatter the spirit with fire and iron', skill: 'combat', difficulty: 'hard', failDamage: 13 }
    },
    bonus: (state, entry, approach) => {
      let b = 0;
      if (approach === 'bind' && (truthTold(state) || trustOf(state, 'elyra') >= 0.4 || hasLayer(state, 'old_pact'))) b += 0.2;
      if (approach === 'parley' && (clueFound(state, 'm1') || clueFound(state, 'm2'))) b += 0.1;
      if (approach === 'fight' && state.player && state.player.skills && state.player.skills.combat >= 3) b += 0.1;
      return b;
    },
    outcomes: {
      bind: 'You speak the drowned name from the lantern and lay it to rest. The mere sinks back into its banks, quiet at last, and the reeds stand straight for the first time in years.',
      parley: 'You strike a bargain with the spirit: a memory for a truth. The water stills, a witness\'s silence loosens, and Elyra owes you more than coin.',
      fight: 'Fire and iron break the shape on the water. The spirit scatters into mist and the mere goes dark and sullen; the garden stinks of pond-weed for a week.',
      default: 'The mere sinks back into its banks.'
    },
    turnEffect: (state, entry) => {
      const here = state.player && state.player.location === (entry.location || 'herbalist_shack');
      const c = state.clocks && state.clocks.rumor_fire; if (c) c.value = Math.min(c.max, c.value + 1);
      return { hpLost: here ? 4 : 0 };
    }
  },
  onComplete: (state, def, done, approach) => {
    if (approach === 'bind') {
      const clue = grantEpicClue(state, { id: 'm3', category: 'epic', fragment: 'A lake-worn ring bearing the drowned spirit\'s name.', detail: 'The mere has kept it safe for a generation. Now it can rest.', location: 'herbalist_shack', placeLabel: 'the mere bank', epicId: 'mere_spirit' });
      const t = state.story && state.story.trust; if (t) t.elyra = Math.min(1, Math.round(((Number(t.elyra) || 0) + 0.2) * 100) / 100);
    } else if (approach === 'parley') {
      state.flags.epic_mere_bargained = true;
      const r = runOf(state); if (r.heat !== undefined) r.heat = Math.min(6, (Number(r.heat) || 0) + 1);
    }
  },
  epilogue: 'The black mere keeps its own counsel again.'
};

// ---------- 3. The drowned church under the forest lake ----------
const drownedChurch = {
  id: 'drowned_church', title: 'The Church Under the Lake', flag: 'EG_EPICS', enabled: true, status: 'ready', once: true,
  summoner: 'elyra', location: 'forest', tags: ['lake', 'church', 'boss'],
  triggers: {
    predicate: (state) => {
      if (state.flags && state.flags.epic_drowned_church_force) return true;
      let score = 0;
      if (gateOpen(state, 'forest') && timeOfDay(state) === 'night') score++;
      if (omenFound(state)) score++;
      if (witnessBroken(state).length > 0) score++;
      if (state.player && state.player.location === 'forest') score++;
      if (hasEvent(state, e => e.type === 'TRIGGERED_EVENT' && /bell/i.test(JSON.stringify(e.payload || {})))) score++;
      return score >= 2;
    }
  },
  triggerText: 'A single bell tolls from the black lake in the forest. No church stands on that shore - but the sound rolls over the water all the same, and the boatmen on the bank go very still.',
  visualCue: { type: 'DIRECT_BEAT', beat: 'bell_underwater', location: 'forest' },
  stages: [
    {
      id: 'bell', title: 'The Far Bell',
      text: 'The bell tolls once at dusk. Fishermen whisper that the lake is remembering, and the forest road fills with the sound of wet ropes and old prayers.',
      visualCue: { type: 'SOUND', cue: 'bell', location: 'forest' },
      onEnter: (state) => { state.flags.epic_church_bell = true; const c = state.clocks && state.clocks.rumor_fire; if (c) c.value = Math.min(c.max, c.value + 1); return []; }
    },
    {
      id: 'weathercock', title: 'Bubbles and Rooftops',
      text: 'Bubbles break the surface of the forest lake and a barnacled weathercock thrusts up among the reeds, still warm to the touch.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'weathercock', location: 'forest' },
      onEnter: (state, def, stage, entry, turn) => {
        const clue = grantEpicClue(state, { id: 'f1', category: 'epic', fragment: 'A barnacled weathercock, still warm to the touch.', detail: 'It came off a steeple that no map of Elderglen remembers.', location: 'forest', placeLabel: 'the forest lake bank', epicId: 'drowned_church' });
        return clue ? [clueEvent(state, clue, 'drowned_church', turn)] : [];
      }
    },
    {
      id: 'tide', title: 'The Tide That Climbs',
      text: 'The lake rises over the forest path. The old road is under water, and drowned bells answer each other beneath the surface.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'tide_climbs', location: 'forest' },
      onEnter: (state) => { state.flags.epic_church_flood = true; const c = state.clocks && state.clocks.rumor_fire; if (c) c.value = Math.min(c.max, c.value + 1); return []; }
    },
    {
      id: 'church', title: 'The Church Rises', boss: true,
      text: 'The black lake parts and the drowned church breaks the surface, spire first, weeds streaming like banners. On its steps stands a shape in waterlogged vestments, bell-clapper in hand, and the lake listens to it.',
      visualCue: { type: 'DIRECT_BEAT', beat: 'spire_rises', location: 'forest' },
      onEnter: (state, def, stage, entry, turn) => {
        startBoss(state, def, stage, entry, turn);
        state.flags.epic_church_risen = true;
        const extras = [];
        const c2 = grantEpicClue(state, { id: 'f2', category: 'epic', fragment: 'The priest\'s ledger, ink still wet.', detail: 'It names the old lord\'s first crime, and the name of the church the lake took.', location: 'forest', placeLabel: 'the drowned church steps', epicId: 'drowned_church' });
        const c3 = grantEpicClue(state, { id: 'f3', category: 'epic', fragment: 'A bell-clapper wrapped in the old lord\'s writ.', detail: 'The clapper can ring the bell for the dead - or call something worse.', location: 'forest', placeLabel: 'the drowned church steps', epicId: 'drowned_church' });
        if (c2) extras.push(clueEvent(state, c2, 'drowned_church', turn));
        if (c3) extras.push(clueEvent(state, c3, 'drowned_church', turn));
        return extras;
      }
    }
  ],
  advance: (state, entry, def, t) => {
    if (entry.stage === 0) return true;
    if (entry.stage === 1) return true;
    if (entry.stage === 2) return witnessBroken(state).length > 0 || timeOfDay(state) === 'night' || omenFound(state) || turnsSince(entry, t) >= 2;
    return false;
  },
  boss: {
    name: 'The Drowned Bell-Priest', title: 'Keeper of the Church Under the Lake', resolve: 3,
    moves: ['The bell tolls under the water and the sound drains the warmth from your limbs.', 'The priest lifts the clapper; the lake climbs another step.', 'Waterlogged vestments turn toward you and the church doors creak open.', 'A cold tide pulls at your ankles and whispers your name backwards.'],
    approaches: {
      ring: { label: 'Ring the bell for the dead', skill: 'observation', difficulty: 'standard', failDamage: 9 },
      fight: { label: 'Fight the drowned priest', skill: 'combat', difficulty: 'hard', failDamage: 14 },
      parley: { label: 'Speak the old words and treat with the priest', skill: 'charm', difficulty: 'standard', failDamage: 10 },
      plunder: { label: 'Take the ledger and run', skill: 'stealth', difficulty: 'standard', failDamage: 11 }
    },
    bonus: (state, entry, approach) => {
      let b = 0;
      if (approach === 'ring' && (clueFound(state, 'f3') || hasLayer(state, 'old_pact') || omenFound(state))) b += 0.2;
      if (approach === 'parley' && (clueFound(state, 'f2') || truthTold(state))) b += 0.15;
      if (approach === 'fight' && state.player && state.player.skills && state.player.skills.combat >= 3) b += 0.1;
      if (approach === 'plunder' && state.player && state.player.skills && state.player.skills.stealth >= 2) b += 0.1;
      return b;
    },
    outcomes: {
      ring: 'You ring the bell for the dead. The church sinks back into the lake without a ripple, the old silence breaks, and the forest witnesses remember how to speak.',
      fight: 'The clapper breaks in your hands and the priest comes apart into weed and water. The church groans and settles half-risen in the shallows; the rebels will make of that what they will.',
      parley: 'You speak the old words. The priest bows its head, gives up the ledger\'s seal, and the lake keeps the church - for a price nobody will name aloud.',
      plunder: 'You tear the wet ledger free and run as the lake takes the church back. The knowledge is yours; the forest will remember the theft.',
      default: 'The church sinks back beneath the black lake.'
    },
    turnEffect: (state, entry) => {
      const here = state.player && state.player.location === (entry.location || 'forest');
      const c = state.clocks && state.clocks.rumor_fire; if (c) c.value = Math.min(c.max, c.value + 1);
      return { hpLost: here ? 4 : 0 };
    }
  },
  onComplete: (state, def, done, approach) => {
    const r = runOf(state);
    if (approach === 'ring') {
      if (r.standing !== undefined) r.standing = Math.min(1, (Number(r.standing) || 0) + 0.15);
      if (r.trust) r.trust.elyra = Math.min(1, Math.round(((Number(r.trust.elyra) || 0) + 0.15) * 100) / 100);
      state.flags.forest_bond = true;
    } else if (approach === 'plunder') {
      state.flags.epic_church_ledger = true;
      if (r.heat !== undefined) r.heat = Math.min(6, (Number(r.heat) || 0) + 1);
    } else if (approach === 'fight') {
      if (r.rumor_fire !== undefined) { const c = state.clocks && state.clocks.rumor_fire; if (c) c.value = Math.min(c.max, c.value + 1); }
    } else if (approach === 'parley') {
      state.flags.epic_church_pact = true;
    }
  },
  epilogue: 'The black lake keeps its drowned church, and the bell is silent again.'
};

const EPIC_DEFS = { castle_wyrm: castleWyrm, mere_spirit: mereSpirit, drowned_church: drownedChurch };

module.exports = {
  EPIC_DEFS, envOn, defEnabled, ensureEpics, epicRequirementsMet, evaluateEpics, advanceEpicStage, epicContext,
  epicAct, activeBossEntry, activeBoss: activeBossEntry, bossInfo, grantEpicClue
};
