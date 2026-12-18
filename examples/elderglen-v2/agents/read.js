// Social referee (LLM read): reads the player's raw action the way an attentive human GM would.
// No keyword lists: the LLM decides whether the move is hostile, what approach it is, whether it speaks to a
// present character's real interests (tailored), whether it defames the Lord, and what a jailed player is doing.
// The deterministic kernel then rolls the social casino and applies consequences using these hints.
'use strict';
const { callWithRetry } = require('./call.js');
const Gates = require('../engine/gates.js');
const str = (v, n = 200) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

const APPROACHES = ['ask', 'help', 'deal', 'threat', 'insult', 'flirt', 'other'];
const JAIL_ACTIONS = ['escape', 'wait', 'talk', 'bribe', 'other'];
const JAIL_APPROACHES = ['stealth', 'combat', 'charm'];

function neutralRead() {
  return { hostile: false, approach: 'ask', defamesLord: false, targets: {}, jail: { action: 'wait', approach: 'stealth' }, source: 'neutral' };
}

function presentForRead(state) {
  const here = state.player.location;
  return (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && c.location === here && !c.hidden && !Gates.hiddenInKeep(state, c)).map(c => ({
    id: c.id, name: c.name, role: c.archetype || c.station || c.role,
    publicFace: c.identityDoc && c.identityDoc.front,
    privateSelf: c.identityDoc && c.identityDoc.true_personality,
    agenda: c.identityDoc && c.identityDoc.agenda,
    goal: c.personalGoal && c.personalGoal.text,
    attitude: { trust: (c.affect && c.affect.trust) || 0, suspicion: (c.affect && c.affect.suspicion) || 0, anger: (c.affect && c.affect.anger) || 0, fear: (c.affect && c.affect.fear) || 0 }
  }));
}

const SYSTEM_READ = `You are the SOCIAL REFEREE of Elderglen, a deterministic RPG. Read the player's action the way an attentive human game master would: by meaning, tone and context, never by matching words from a list.
Return ONLY JSON:
{"hostile":boolean,"approach":"ask|help|deal|threat|insult|flirt|other","defamesLord":boolean,"targets":{"<characterId>":{"tailored":boolean,"reason":"<=15 words"}},"jail":{"action":"escape|wait|talk|bribe|other","approach":"stealth|combat|charm"}}
Rules:
- hostile: true when the act is aggressive, abusive, insulting, threatening or violent toward the people present.
- approach: the one best label for the player's social move.
- targets: for EVERY character in "present", judge tailored from their profile, goal and attitude: true only when this exact move speaks to that person's real interests, values, fears, ambitions or offers them a concrete reason to cooperate. Generic questions, empty flattery and things they would not care about are tailored=false. Give a short reason either way.
- defamesLord: true when the words spread damaging allegations or slander against Lord Harmon, his wife or his household, or deny his right to rule (spoken or as a rumour).
- jail: only meaningful when "jailed" is true (the player sits in the cells under the keep); otherwise return {"action":"wait","approach":"stealth"}. If jailed, classify what the player's action is trying to do about it: escape (force the lock, slip out, overpower or trick the guard), wait, talk, bribe, or other; approach is the main skill used to get out.
- Judge the fiction, not game jargon.`;

function sanitizeRead(obj, state) {
  const out = neutralRead();
  if (!obj || typeof obj !== 'object') return out;
  out.hostile = !!obj.hostile;
  if (APPROACHES.includes(obj.approach)) out.approach = obj.approach;
  out.defamesLord = !!obj.defamesLord;
  if (obj.targets && typeof obj.targets === 'object') {
    for (const id of (state.roster || [])) {
      const x = obj.targets[id]; if (!x || typeof x !== 'object') continue;
      out.targets[id] = { tailored: !!x.tailored, reason: str(x.reason, 120) };
    }
  }
  const j = obj.jail && typeof obj.jail === 'object' ? obj.jail : {};
  out.jail = { action: JAIL_ACTIONS.includes(j.action) ? j.action : 'wait', approach: JAIL_APPROACHES.includes(j.approach) ? j.approach : 'stealth' };
  out.source = 'llm';
  return out;
}

async function analyzeRead(state, raw, { client = null } = {}) {
  const action = str(raw, 800);
  if (!action || !client) return { read: neutralRead(), entry: null };
  try {
    const payload = { action, location: state.player.location, jailed: !!(state.player && state.player.jailed), present: presentForRead(state) };
    const res = await callWithRetry(client, { kind: 'read', agent: 'read', system: SYSTEM_READ, user: JSON.stringify(payload), maxTokens: 420, temperature: 0, sessionKey: ((state.meta && state.meta.sessionId) || 'eg') + ':read', reasoningEffort: 'none' }, { totalMs: 8000, attemptMs: 4000, attempts: 2 });
    const body = res && res.json;
    return { read: sanitizeRead(body, state), entry: (res && res.entry) || null };
  } catch (e) {
    return { read: neutralRead(), entry: null };
  }
}

module.exports = { analyzeRead, neutralRead, sanitizeRead, presentForRead, SYSTEM_READ };
