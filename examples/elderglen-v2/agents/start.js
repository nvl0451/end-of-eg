// Start Agent: deterministic skeleton already exists; agent only fills nondeterministic creative fields via creation tools.
'use strict';
const { catalogFor, validateToolCall } = require('../engine/registry.js');
const { applyStartCommands, appendEvent, LOCATION_IDS } = require('../engine/world.js');
const { str } = require('../engine/world.js');

const SYSTEM_START = (config, ctx = {}) => {
  const menu = catalogFor('start').map(t => t.name + (t.required.length ? '(' + t.required.join(',') + ')' : '')).join(' ');
  const foundAt = (ctx && ctx.foundAt) || 'the village square';
  return `You are the START AGENT of ELDERGLEN. The deterministic skeleton already fixed the killer, the 9 clue locations/categories, core cast, base relationships, default daily routines and default personal goals. Add concise creative colour via tools only; never change the killer or clue locations.
Tools (required args): ${menu}
MUST include (in this order, compact):
1. SET_PLAYER_SKILLS: observation+charm+stealth+combat = exactly 5 (ints 0..5) matching persona/god.
2. SET_OPENING: 2 atmospheric sentences in ${config.language || 'English'} (<=45 words), set in the tavern (the Gilded Ram — keep its proper name; the player wakes there on the murder morning). The body was found at ${foundAt} (victim.found_at) — use that exact place as the scene of the crime; do NOT move the body or the murder scene into the tavern.
3. SELECT_EXTRAS: {"extras":[{...}]} — the key MUST be "extras" and the array length MUST equal extraCount; each item {"id":"<id from extraPool>","location":"<one of locations>","disposition":"friendly|neutral|hostile","agenda":"short","secret":"short"}. Use only ids from extraPool; never omit the extras array.
4. SET_CAST_MASK for the killer: short secret that explicitly says they killed the victim, plus short agenda/voice and a GOAL written as a full sentence (e.g. "Keep the village silent and bury the truth."). Optional SET_CAST_MASK for up to 2 other core npcs: "goal" must be a full sentence in the npc's own words (never a single word like "protect" or "wealth").
5. SET_CLUE_TEXT: short fragment (<=10 words) + detail (<=12 words) for the 3 TRUE clues c1,c2,c3 that fit their FIXED locations; optional short fragments for c4..c9.
OPTIONAL (only if it fits under the size limit): SET_ROUTINE for at most 2 npcs (phases morning/noon/dusk/night, each {location, activity}); SET_NPC_PLAN for at most 2 npcs (title + 2-3 short beats {intent, advanceOn:[deeds], target?, location?, need?}; advanceOn from: work, move, search, found_clue, say, offer, seduce, help, threaten, steal, attack, report, detain, accuse, confess, follow, hide, wait, rumor, lie, interact; these are intentions the NPC will adapt in play); SET_RELATION_MODIFIER (max 4 tags like rival/ally/owes_favour/fears/protects); SET_START_ATMOSPHERE.
Hard limit: about 330 words of args total; if unsure, omit optional commands (routine/plan/relations) rather than risk a cut-off JSON. Prose language: ${config.language || 'English'}.
Return ONLY valid, complete JSON: {"commands":[{"tool":"TOOL_NAME","args":{}}]}`;
};

function skeletonBrief(state) {
  const extraCount = state.config.maxChars - 6;
  const pool = (state.bootExtraPool || []).map(e => ({ id: e.id, name: e.name, archetype: e.archetype, location: e.location }));
  return {
    seed: state.meta.seed, language: state.config.language, god: state.config.godEntity, persona: state.config.persona, bloodsport: state.config.bloodsport,
    killer: { id: state.truth.killer_id, name: state.characters[state.truth.killer_id].name },
    victim: { alias: state.truth.mask.alias, occupation: state.truth.mask.occupation, found_at: state.truth.mask.found_at, visible_cause: state.truth.mask.visible_cause },
    method: state.truth.method, motive: state.truth.motive,
    clueLayout: state.clues.map(c => ({ id: c.id, cat: c.category, loc: c.location, holder: c.holder, def: c.definitive })),
    core: state.roster.filter(id => state.characters[id].role === 'core').map(id => ({ id, name: state.characters[id].name, station: state.characters[id].station })),
    extraCount, extraPool: pool,
    locations: LOCATION_IDS,
    baseRelations: Object.entries(state.relations).slice(0, 12).map(([k, v]) => ({ pair: k, tags: v.tags, trust: v.trust }))
  };
}

async function runStartAgent({ state, client }) {
  let commands = [], failed = false, error = null, usageEntry = null;
  if (client) {
    try {
      const res = await client.call({ kind: 'start', agent: 'start', system: SYSTEM_START(state.config, { foundAt: state.truth && state.truth.mask && state.truth.mask.found_at }), user: JSON.stringify(skeletonBrief(state)), maxTokens: 900, temperature: 0.8, timeoutMs: Math.max(9000, Number(process.env.EG_START_TIMEOUT_MS) || 15000), maxRetries: 0, sessionKey: state.meta.sessionId + ':start', reasoningEffort: 'none' });
      usageEntry = res && res.entry ? res.entry : null;
      const raw = res && res.json && typeof res.json === 'object' ? res.json : {};
      commands = Array.isArray(raw.commands) ? raw.commands.slice(0, 16) : [];
      // tolerant normalisation: models sometimes wrap the extras list in another key or send a bare item
      commands = commands.map(c => {
        if (!c || typeof c !== 'object') return c;
        const tool = String(c.tool || c.op || c.name || '').toUpperCase();
        if (!tool.includes('SELECT_EXTRAS')) return c;
        const a = c.args && typeof c.args === 'object' ? Object.assign({}, c.args) : {};
        // tolerate top-level keys next to tool, any array-valued key, a single object, or a bare item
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
      // when the cast needs no extras (maxChars 6), drop noisy SELECT_EXTRAS calls instead of reporting a rejection
      const extraNeeded = Math.max(0, (Number(state.config && state.config.maxChars) || 6) - 6);
      if (extraNeeded <= 0) commands = commands.filter(c => !/SELECT_EXTRAS/i.test(String(c && (c.tool || c.op || c.name) || '')));
    } catch (e) { failed = true; error = str(e && e.message ? e.message : String(e), 180); }
  } else { failed = true; error = 'no client — deterministic skeleton used'; }
  // validate tool names/permissions before applying
  const valid = [], rejected = [];
  for (const cmd of commands) {
    const v = validateToolCall(cmd, 'start');
    if (!v.ok) { rejected.push({ tool: cmd && (cmd.tool || cmd.op), reason: v.reason }); continue; }
    valid.push({ tool: v.name, args: v.args });
  }
  const appliedRes = applyStartCommands(state, valid);
  state.bootWarnings = [...(state.bootWarnings || []), ...rejected.map(r => 'start tool rejected: ' + r.tool + ' ' + r.reason), ...appliedRes.rejected.map(r => 'start tool rejected: ' + r.tool + ' ' + r.reason)];
  if (failed) state.bootWarnings.push('start agent fallback: ' + error);
  if (!state.eventLog.some(e => e.type === 'START')) {
    appendEvent(state, { type: 'START', actor: 'system', location: 'tavern', payload: { opening: state.opening || '', warnings: state.bootWarnings || [] }, visualCue: { type: 'SCENE', location: 'tavern', ...state.visual } });
  }
  return { applied: appliedRes.applied, rejected: [...rejected, ...appliedRes.rejected], failed, error, warnings: state.bootWarnings || [], entry: usageEntry };
}

module.exports = { runStartAgent, SYSTEM_START, skeletonBrief };
