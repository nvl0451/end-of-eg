// Start Agent v4: the deterministic skeleton already fixed the village, the prelude, the victim, the killer and a
// coherent case bible. The agent only adds creative colour: opening prose, skills, optional extras/masks/routines.
'use strict';
const { catalogFor, validateToolCall } = require('../engine/registry.js');
const { applyStartCommands, appendEvent, LOCATION_IDS, str } = require('../engine/world.js');
const SR = require('../engine/showrunner.js');

const SYSTEM_START = (config, ctx = {}) => {
  const menu = catalogFor('start').map(t => t.name + (t.required.length ? '(' + t.required.join(',') + ')' : '')).join(' ');
  const foundAt = (ctx && ctx.foundAt) || 'the village square';
  return `You are the START AGENT of ELDERGLEN. The deterministic engine already fixed the killer, the victim, the coherent case bible (motive, method, means, clues), the ten-day prelude that happened BEFORE the player arrived, the core cast's voices and the initial act plan. Never change any of those. Add concise creative colour via tools only.
Tools (required args): ${menu}
MUST include (in this order, compact):
1. SET_PLAYER_SKILLS: observation+charm+stealth+combat = exactly 5 (ints 0..5) matching persona/god.
2. SET_OPENING: 2–3 plain, concrete sentences in ${config.language || 'English'} (<= 60 words) set in the tavern (the Gilded Ram — keep its proper name; the player wakes there on the murder morning). Write directly: who died, where and how, plus one fact that makes the case strange. No metaphors, no decorative weather, no 'held breath' phrasing. The body was found at ${foundAt} (victim.found_at) — use that exact place as the scene of the crime; do NOT move the body into the tavern. Weave in one live stake from the prelude (a debt, a quarrel, a rumour) and the case's public face. If the brief says political is true, the opening MUST say the Lord's court has already condemned someone for the murder and told the village the case is closed — and that the stranger is not convinced.
3. SELECT_EXTRAS: {"extras":[{...}]} — the key MUST be "extras", array length MUST equal extraCount; never omit the extras array when extras are required; each item {"id":"<id from extraPool>","location":"<one of locations>","disposition":"friendly|neutral|hostile","agenda":"short","secret":"short"}. Use only ids from extraPool. If extraCount is 0, omit this tool.
4. SET_CAST_MASK for up to 2 core npcs ONLY when it deepens their voice/goal without contradicting the case bible: "goal" must be a full sentence in the npc's own words. Never mask the killer.
5. OPTIONAL (only if it fits under the size limit): SET_ROUTINE for at most 2 npcs; SET_NPC_PLAN for at most 2 npcs; SET_RELATION_MODIFIER (max 4 tags); SET_START_ATMOSPHERE.
DO NOT call SET_CLUE_TEXT or SET_MYSTERY: clue texts and the method/motive are canon and protected for coherence.
Hard limit: about 330 words of args total; if unsure, omit optional commands rather than risk a cut-off JSON. Prose language: ${config.language || 'English'}.
Return ONLY valid, complete JSON: {"commands":[{"tool":"TOOL_NAME","args":{}}]}`;
};

function skeletonBrief(state) {
  const extraCount = state.config.maxChars - 6;
  const pool = (state.bootExtraPool || []).map(e => ({ id: e.id, name: e.name, archetype: e.archetype, location: e.location }));
  const sr = SR.ensure(state);
  const victim = state.truth.mask;
  return {
    seed: state.meta.seed, language: state.config.language, god: state.config.godEntity, persona: state.config.persona, bloodsport: state.config.bloodsport,
    killer: { id: state.truth.killer_id, name: state.characters[state.truth.killer_id].name },
    victim: { alias: victim.alias, occupation: victim.occupation, found_at: victim.found_at, visible_cause: victim.visible_cause, tie: victim.tie || '', public_story: victim.occupation + '; ' + (victim.tie || '') },
    motive: state.truth.motive, method: state.truth.method,
    political: !!(state.case && state.case.political),
    publicCaseNote: (state.case && state.case.publicCaseNote) || null,
    preludeHighlights: ((sr.prelude && sr.prelude.events) || []).slice(0, 5).map(e => e.text),
    clueLayout: state.clues.map(c => ({ id: c.id, cat: c.category, loc: c.location })),
    core: state.roster.filter(id => state.characters[id].role === 'core').map(id => ({ id, name: state.characters[id].name, station: state.characters[id].station })),
    extraCount, extraPool: pool,
    locations: LOCATION_IDS,
    baseRelations: Object.entries(state.relations).slice(0, 12).map(([k, v]) => ({ pair: k, tags: v.tags, trust: v.trust }))
  };
}

async function runStartAgent({ state, client }) {
  let commands = [], failed = false, error = null, entry = null;
  if (client) {
    try {
      const res = await client.call({ kind: 'start', agent: 'start', system: SYSTEM_START(state.config, { foundAt: state.truth && state.truth.mask && state.truth.mask.found_at }), user: JSON.stringify(skeletonBrief(state)), maxTokens: 1000, temperature: 0.8, timeoutMs: Math.max(9000, Number(process.env.EG_START_TIMEOUT_MS) || 18000), maxRetries: 0, sessionKey: state.meta.sessionId + ':start', reasoningEffort: 'none' });
      entry = res && res.entry ? res.entry : null;
      const raw = res && res.json && typeof res.json === 'object' ? res.json : {};
      commands = Array.isArray(raw.commands) ? raw.commands.slice(0, 16) : [];
      // tolerant normalisation for SELECT_EXTRAS
      commands = commands.map(c => {
        if (!c || typeof c !== 'object') return c;
        const tool = String(c.tool || c.op || c.name || '').toUpperCase();
        if (!tool.includes('SELECT_EXTRAS')) return c;
        const a = c.args && typeof c.args === 'object' ? Object.assign({}, c.args) : {};
        const top = !a.extras && (Array.isArray(c.extras) ? c.extras : Array.isArray(c.picks) ? c.picks : Array.isArray(c.extra) ? c.extra : null);
        if (top) a.extras = top;
        if (!Array.isArray(a.extras)) {
          if (a.extras && typeof a.extras === 'object' && a.extras.id) a.extras = [a.extras];
          else {
            const anyArr = Object.keys(a).map(k => a[k]).find(v => Array.isArray(v) && v.some(x => x && typeof x === 'object' && x.id));
            if (anyArr) a.extras = anyArr;
            else if (a.id) a.extras = [{ id: a.id, location: a.location, disposition: a.disposition, agenda: a.agenda, secret: a.secret }];
          }
        }
        if (Array.isArray(a.extras)) a.extras = a.extras.map(x => typeof x === 'string' ? { id: x } : x).slice(0, 6);
        return Object.assign({}, c, { tool: 'SELECT_EXTRAS', args: a });
      });
      // protected canon: clue texts / method / motive are generated coherently by the showrunner
      commands = commands.filter(c => !/SET_CLUE_TEXT|SET_MYSTERY/i.test(String(c && (c.tool || c.op || c.name) || '')));
      const extraNeeded = Math.max(0, (Number(state.config && state.config.maxChars) || 6) - 6);
      if (extraNeeded <= 0) commands = commands.filter(c => !/SELECT_EXTRAS/i.test(String(c && (c.tool || c.op || c.name) || '')));
    } catch (e) { failed = true; error = str(e && e.message ? e.message : String(e), 180); }
  } else { failed = true; error = 'no client — deterministic skeleton used'; }
  const valid = [], rejected = [];
  for (const cmd of commands) {
    const v = validateToolCall(cmd, 'start');
    if (!v.ok) { rejected.push({ tool: cmd && (cmd.tool || cmd.op), reason: v.reason }); continue; }
    valid.push({ tool: v.name, args: v.args });
  }
  const appliedRes = applyStartCommands(state, valid);
  state.bootWarnings = [...(state.bootWarnings || []), ...rejected.map(r => 'start tool rejected: ' + r.tool + ' ' + r.reason), ...appliedRes.rejected.map(r => 'start tool rejected: ' + r.tool + ' ' + r.reason)];
  if (failed) state.bootWarnings.push('start agent fallback: ' + error);
  if (failed || !state.opening) {
    try { const arb = SR.arbitrate(state, 'mechanics', 'Start agent creative pass unavailable — deterministic opening stands', error || 'no opening returned; the deterministic skeleton opening is used'); if (arb) appendEvent(state, arb); } catch { /* ignore */ }
  }
  // enrich any newly promoted extras with a voice card and prelude memory
  try { SR.enrichCards(state); } catch { /* ignore */ }
  if (!state.eventLog.some(e => e.type === 'START')) {
    appendEvent(state, { type: 'START', actor: 'system', location: 'tavern', payload: { opening: state.opening || '', warnings: state.bootWarnings || [] }, visualCue: { type: 'SCENE', location: 'tavern', ...state.visual } });
  }
  return { applied: appliedRes.applied, rejected: [...rejected, ...appliedRes.rejected], failed, error, warnings: state.bootWarnings || [], entry };
}

module.exports = { runStartAgent, SYSTEM_START, skeletonBrief };
