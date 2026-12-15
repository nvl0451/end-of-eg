// Per-character agents: one DeepSeek V4.1 Flash 1214 call per active character, every turn.
'use strict';
const DATA = require('./data.js');
const K = require('./kernel.js');
const P = require('./prompts.js');
const { pool } = require('./llm.js');

// Which characters act this turn. 'full' = every living character (the default). 'lean' = present + killer + a rotating third.
function chooseActors(state) {
  const alive = state.roster.map(id => state.characters[id]).filter(c => c.status === 'alive');
  if (state.config.castMode !== 'lean') return alive.map(c => c.id);
  const ids = new Set();
  for (const c of alive) if (c.location === state.player.location) ids.add(c.id);
  const killer = state.truth.killer_id;
  if (state.characters[killer] && state.characters[killer].status === 'alive') ids.add(killer);
  const rest = alive.filter(c => !ids.has(c.id)).map(c => c.id);
  const want = Math.max(2, Math.ceil(alive.length / 3));
  const target = Math.min(alive.length, ids.size + want);
  const start = (state.turn * 2 + state.seed) % Math.max(1, rest.length);
  for (let i = 0; i < rest.length && ids.size < target; i++) ids.add(rest[(start + i) % rest.length]);
  return alive.filter(c => ids.has(c.id)).map(c => c.id);
}

function sanitizeProposal(state, ch, raw) {
  const o = K.isObj(raw) ? raw : {};
  const loc = K.normalizeLocation(o.location);
  const tp = K.isObj(o.toward_player) ? o.toward_player : {};
  let shares = null;
  if (K.isObj(o.shares)) {
    const clueId = typeof o.shares.clue === 'string' && ch.heldClues.includes(o.shares.clue) && state.clues.find(c => c.id === o.shares.clue && !c.found) ? o.shares.clue : null;
    const kind = ['clue', 'rumor', 'lie', 'demand', 'offer', 'threat', 'secret'].includes(o.shares.kind) ? o.shares.kind : 'rumor';
    const text = K.str(o.shares.text, 140);
    if (text) shares = { kind, text, clue: clueId };
  }
  const conspire = typeof o.conspire_with === 'string' && o.conspire_with !== ch.id && state.characters[o.conspire_with] && state.characters[o.conspire_with].status === 'alive' ? o.conspire_with : null;
  return {
    id: ch.id,
    thought: K.str(o.thought, 90),
    action: K.str(o.action, 160),
    location: loc || ch.location,
    dialogue: K.str(o.dialogue, 260),
    toward_player: { trust: K.round(K.clamp(K.num(tp.trust, 0), -0.3, 0.3), 2), suspicion: K.round(K.clamp(K.num(tp.suspicion, 0), -0.3, 0.3), 2), rage: K.round(K.clamp(K.num(tp.rage, 0), -0.2, 0.4), 2) },
    shares, conspire_with: conspire
  };
}

async function runCast({ client, state, action, turn, onProgress }) {
  const ids = chooseActors(state).filter(id => state.characters[id] && state.characters[id].status === 'alive');
  // stable order: core first in roster order
  const proposals = [], failures = [];
  let done = 0;
  await pool(ids, 12, async id => {
    const ch = state.characters[id];
    try {
      const res = await client.call({
        kind: 'npc', agent: id, system: P.npcSystem(state, ch), user: P.npcUser(state, ch, action, turn),
        maxTokens: 520, temperature: 0.85, timeoutMs: 60000, sessionKey: state.sessionId + ':' + id, reasoningEffort: 'none'
      });
      proposals.push(sanitizeProposal(state, ch, res.json));
    } catch (e) {
      failures.push({ id, error: K.str(e.message, 160) });
    }
    done++;
    if (onProgress) onProgress(done, ids.length);
  });
  proposals.sort((a, b) => state.roster.indexOf(a.id) - state.roster.indexOf(b.id));
  return { proposals, failures, actors: ids };
}

module.exports = { chooseActors, sanitizeProposal, runCast };
