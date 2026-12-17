// Epic events — prepared procedure for future large story arcs (serpent under the castle, spirits of the forest,
// the drowned church rising from the lake, etc.). The procedure is live; the content is intentionally left as
// disabled drafts until the story/visual pass fills it in.
//
// A definition:
// {
//   id, title, enabled: false by default, once?: true, summoner?: npcId, location?: locationId, tags?: string[],
//   triggers: { fromTurn?, flagsAll?, flagsAny?, plansCompleted?, beatsDone?: [{npc, count}] },
//   triggerText?: string|fn(state), visualCue?: object|fn(state), stages?: [{ id, title, text, visualCue, effects? }],
//   onTrigger?: fn(state, def), onStage?: fn(state, def, stage)
// }
// The kernel alone evaluates triggers and advances stages; the LLM (Director/Chapter/Ending) only gets the
// resulting state through state.epics and reacts to it. Visual/animation agents receive visualCue payloads.
'use strict';

const EPIC_DEFS = {
  serpent_awakening: {
    id: 'serpent_awakening', title: 'The Serpent Beneath the Castle', enabled: false, status: 'draft',
    summoner: 'lord_harmon', location: 'lord_castle', tags: ['castle', 'serpent', 'horror'],
    triggers: { flagsAll: ['epic_serpent_ready'] }, notes: 'Lord Harmon wakes what sleeps under his castle. Content TBD in the story pass.'
  },
  forest_spirits: {
    id: 'forest_spirits', title: 'The Spirits of the Old Forest', enabled: false, status: 'draft',
    summoner: 'elyra', location: 'forest', tags: ['forest', 'spirits', 'horror'],
    triggers: { flagsAll: ['epic_spirits_ready'] }, notes: 'Elyra calls the old powers of the forest. Content TBD in the story pass.'
  },
  drowned_church: {
    id: 'drowned_church', title: 'The Church Under the Lake', enabled: false, status: 'draft',
    summoner: 'elyra', location: 'forest', tags: ['lake', 'church', 'horror'],
    triggers: { flagsAll: ['epic_church_ready'] }, notes: 'Something ancient rises from beneath the forest lake. Content TBD in the story pass.'
  }
};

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
  if (!def || !def.id || def.enabled === false || def.status === 'draft') return false;
  const t = Number.isFinite(Number(turn)) ? Number(turn) : ((state.meta && state.meta.turn) || 0);
  const tr = def.triggers || {};
  if (tr.fromTurn !== undefined && tr.fromTurn !== null && t < Number(tr.fromTurn)) return false;
  if (tr.toTurn !== undefined && tr.toTurn !== null && t > Number(tr.toTurn)) return false;
  if (!flagsOk(state, tr.flagsAll, tr.flagsAny)) return false;
  if (Array.isArray(tr.plansCompleted) && !tr.plansCompleted.every(id => state.characters[id] && state.characters[id].plan && state.characters[id].plan.completed)) return false;
  if (Array.isArray(tr.beatsDone)) {
    for (const row of tr.beatsDone) {
      const c = state.characters[row.npc];
      const done = c && c.plan ? c.plan.beats.filter(b => b.status === 'done').length : 0;
      if (done < (row.count || 1)) return false;
    }
  }
  return true;
}

function resolveValue(v, state, def) {
  try { return typeof v === 'function' ? v(state, def) : v; } catch { return null; }
}

// Evaluates triggers for the given registry (injectable for tests). Returns triggered {epic, def, event} entries;
// the caller (turn loop) appends the events and cues to the turn.
function evaluateEpics(state, { defs = EPIC_DEFS, turn = null } = {}) {
  const epics = ensureEpics(state);
  const t = turn === null || turn === undefined ? ((state.meta && state.meta.turn) || 0) : turn;
  const triggered = [];
  for (const def of Object.values(defs || {})) {
    if (!def || !def.id || def.enabled === false || def.status === 'draft') continue;
    if (epics.active.some(e => e.id === def.id) || epics.completed.some(e => e.id === def.id)) continue;
    if (def.once !== false && epics.history.some(h => h.id === def.id && h.event === 'triggered')) continue;
    if (!epicRequirementsMet(state, def, t)) continue;
    const visualCue = resolveValue(def.visualCue, state, def) || null;
    const triggerText = resolveValue(def.triggerText, state, def) || '';
    if (typeof def.onTrigger === 'function') { try { def.onTrigger(state, def); } catch { /* keep the kernel moving */ } }
    const stages = Array.isArray(def.stages) ? def.stages : [];
    const base = { id: def.id, title: def.title || def.id, summoner: def.summoner || null, location: def.location || null, tags: def.tags || [], startedTurn: t };
    let entry;
    if (stages.length) {
      const st = stages[0];
      entry = { ...base, status: 'active', stage: 0, stageId: st.id || 'stage_1', stageTitle: st.title || '', stageText: st.text || '', visualCue: st.visualCue || visualCue };
      epics.active.push(entry);
    } else {
      entry = { ...base, status: 'completed', stage: 0, completedTurn: t };
      epics.completed.push(entry);
    }
    epics.history.push({ id: def.id, turn: t, event: 'triggered' });
    const event = { type: 'EPIC_TRIGGER', actor: 'system', location: def.location || (state.player && state.player.location) || 'village_square', payload: { epicId: def.id, title: entry.title, summoner: entry.summoner, status: entry.status, stageId: entry.stageId || null, text: triggerText, visualCue }, visualCue: visualCue || null };
    triggered.push({ epic: entry, def, event });
  }
  return { triggered };
}

// Advances an active epic to its next stage (or completes it). Stage effects are returned as descriptors for
// the kernel/Director/visual layer to consume; nothing here interprets story content by itself.
function advanceEpicStage(state, epicId, { defs = EPIC_DEFS, turn = null } = {}) {
  const epics = ensureEpics(state);
  const entry = epics.active.find(e => e.id === epicId);
  if (!entry) return { ok: false, reason: 'epic is not active: ' + epicId };
  const def = (defs && defs[epicId]) || null;
  const t = turn === null || turn === undefined ? ((state.meta && state.meta.turn) || 0) : turn;
  const stages = def && Array.isArray(def.stages) ? def.stages : [];
  entry.stage = (entry.stage || 0) + 1;
  if (!def || entry.stage >= stages.length) {
    epics.active = epics.active.filter(e => e.id !== epicId);
    const done = { ...entry, status: 'completed', completedTurn: t, stageText: '', visualCue: null };
    epics.completed.push(done);
    epics.history.push({ id: epicId, turn: t, event: 'completed' });
    const event = { type: 'EPIC_COMPLETE', actor: 'system', location: entry.location || (state.player && state.player.location) || 'village_square', payload: { epicId, title: entry.title, summoner: entry.summoner || null }, visualCue: null };
    return { ok: true, completed: true, entry: done, event };
  }
  const st = stages[entry.stage] || {};
  entry.stageId = st.id || ('stage_' + (entry.stage + 1));
  entry.stageTitle = st.title || '';
  entry.stageText = st.text || '';
  entry.visualCue = st.visualCue || null;
  if (typeof st.onEnter === 'function') { try { st.onEnter(state, def, st); } catch { /* ignore */ } }
  if (typeof def.onStage === 'function') { try { def.onStage(state, def, st); } catch { /* ignore */ } }
  epics.history.push({ id: epicId, turn: t, event: 'stage', stage: entry.stage, stageId: entry.stageId });
  const event = { type: 'EPIC_STAGE', actor: 'system', location: entry.location || (state.player && state.player.location) || 'village_square', payload: { epicId, title: entry.title, stage: entry.stage, stageId: entry.stageId, stageTitle: entry.stageTitle, text: entry.stageText, visualCue: entry.visualCue }, visualCue: entry.visualCue || null };
  return { ok: true, completed: false, entry, event };
}

function epicContext(state) {
  const epics = ensureEpics(state);
  const drafts = Object.values(EPIC_DEFS).filter(d => d.enabled === false || d.status === 'draft').map(d => ({ id: d.id, title: d.title, summoner: d.summoner || null }));
  return { active: epics.active, completed: epics.completed.slice(-6), draftCount: drafts.length };
}

module.exports = { EPIC_DEFS, ensureEpics, epicRequirementsMet, evaluateEpics, advanceEpicStage, epicContext };
