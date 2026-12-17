// M1 mind agent (server-side): turns an observation packet from the living body into one MotorProgram.
// mode 'mock' → deterministic local planner from public/scene/mind.js;
// mode 'llm'  → DeepSeek via the shared OpenCode client, with strict JSON schema + sanitisation against the observation.
'use strict';
const MIND = require('../public/scene/mind.js');
const str = (v, n = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const MIND_TIMEOUT_MS = Math.max(1500, Number(process.env.EG_MIND_TIMEOUT_MS) || 18000);

const SYSTEM_MIND = (actorId) => {
  const p = MIND.PERSONA[actorId] || { name: actorId, role: 'A villager in the Gilded Ram tavern.', goal: 'Mind your own business, keep an eye on the room.' };
  return `You are the MIND of ${p.name} — ${p.role} ${p.goal}
Your body lives in a 60fps tavern simulation (Elderglen, a dark-fantasy village). You do NOT animate joints: you issue ONE short typed MotorProgram (1-5 steps) and the body executes it. Local reflexes (flinch, dodge, fire evacuation) may override you.
Choose ops from this closed list:
- {"op":"go_to","anchor":"<anchor id from observation.scene.anchors>"} or {"op":"go_to","actor":"<visible id>","dist":1.4}
- {"op":"face","actor":"player|<visible id>"}
- {"op":"say","text":"<= 22 words, spoken verbatim","target":"player|<visible id>","volume":"public|whisper|shout"}
- {"op":"act","action":"<one of observation.availableActions>","dur":1.5,"face":"<optional actor>"}
- {"op":"emote","action":"<one of observation.availableActions>","dur":1.0}
- {"op":"set_posture","posture":"stand|sit|kneel|crouch|lean"}
- {"op":"wait","dur":2.5} or {"op":"hold","dur":3}
Stay in character: react to what you see (the stranger asking questions, other villagers, fire/smoke), use your routine and the anchors that are free. Never invent anchors, actions or characters that are not in the observation. Keep speech short and in English. Do not write dialogue for anyone else. If observation.knowledge is present, it is what the village is saying in the turn-based story (public journal/narration) - let it colour your thought and speech, never cite it as game mechanics.
Optional live kernel actions (0-2) if the scene calls for them: "liveActions":[{"tool":"TAKE_ITEM","args":{"itemId":"<id>"}},{"tool":"HIDE","args":{"spot":"<short spot>"}},{"tool":"OFFER","args":{"target":"<visible id>","terms":"<short>"}},{"tool":"GIVE_CLUE","args":{"to":"<visible id>","clueId":"<id>"}},{"tool":"INTERACT","args":{"target":"<thing>","verb":"<verb>"}},{"tool":"WORK","args":{}}]. Only use visible characters as targets and never invent item ids; omit the field when unsure.
Return ONLY this JSON object:
{"thought":"one short in-character sentence","speech":"optional spoken line or null","program":{"intent":"short intent","priority":3,"ttl":12,"steps":[...]},"liveActions":[]}`;
};

const LIVE_ACTION_TOOLS = { TAKE_ITEM: ['itemId'], HIDE: ['spot'], OFFER: ['target', 'terms'], GIVE_CLUE: ['to', 'clueId'], INTERACT: ['target', 'verb'], WORK: [] };
function sanitizeLiveActions(raw, obs) {
  const list = Array.isArray(raw) ? raw.slice(0, 8) : [];
  const vis = new Set(['player']);
  for (const v of ((obs && obs.scene && obs.scene.visible) || [])) if (v && v.id) vis.add(String(v.id));
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const tool = String(item.tool || item.op || '').toUpperCase();
    if (!(tool in LIVE_ACTION_TOOLS)) continue;
    const src = item.args && typeof item.args === 'object' && !Array.isArray(item.args) ? item.args : {};
    const args = {};
    let ok = true;
    for (const k of LIVE_ACTION_TOOLS[tool]) {
      const val = str(src[k], k === 'terms' ? 200 : 80);
      if (!val) { ok = false; break; }
      args[k] = val;
    }
    if (!ok) continue;
    if ((tool === 'OFFER' && !vis.has(args.target)) || (tool === 'GIVE_CLUE' && !vis.has(args.to))) continue;
    if (tool === 'TAKE_ITEM' && !/^[a-z0-9_\-]{2,48}$/i.test(args.itemId)) continue;
    out.push({ tool, args });
    if (out.length >= 2) break;
  }
  return out;
}
async function runMind({ actorId, mode = 'llm', observation, memory = null, client = null }) {
  const actor = str(actorId, 40) || 'mira';
  if (!observation || typeof observation !== 'object') throw new Error('observation required');
  if (mode === 'mock') {
    const dec = MIND.mockDecide(observation, { memory });
    const program = MIND.sanitizeProgram(dec.program, observation) || dec.program;
    return { ok: true, mode: 'mock', actorId: actor, thought: dec.thought, speech: dec.speech || null, program, liveActions: [], model: 'mock-mind' };
  }
  if (!client) throw new Error('LLM mind requires an LLM client (set OPENCODE_API_KEY).');
  const system = SYSTEM_MIND(actor);
  const user = JSON.stringify({
    actorId: actor,
    self: observation.self || null,
    scene: observation.scene ? { venue: observation.scene.venue, timeOfDay: observation.scene.timeOfDay, smoke: observation.scene.smoke, fire: observation.scene.fire || null, visible: (observation.scene.visible || []).slice(0, 6), anchors: (observation.scene.anchors || []).slice(0, 14), exits: observation.scene.exits || [] } : null,
    percepts: Array.isArray(observation.percepts) ? observation.percepts.slice(-5) : [],
    availableActions: (observation.availableActions || []).slice(0, 18),
    availableVerbs: observation.availableVerbs || [],
    knowledge: observation.knowledge || null,
    memory: memory || null
  });
  let res;
  try {
    res = await client.call({ kind: 'mind', agent: actor, system, user, maxTokens: 280, temperature: 0.72, timeoutMs: MIND_TIMEOUT_MS, maxRetries: 0, sessionKey: 'mind:' + actor, reasoningEffort: 'none' });
  } catch (e) { throw new Error('mind call failed: ' + str(e && e.message ? e.message : String(e), 260)); }
  const raw = res && res.json && typeof res.json === 'object' ? res.json : null;
  if (!raw) throw new Error('mind returned no JSON');
  const thought = str(raw.thought, 300) || '(no thought)';
  const sayStep = raw.program && Array.isArray(raw.program.steps) ? raw.program.steps.find(s => s && String(s.op).toLowerCase() === 'say') : null;
  const speech = raw.speech ? str(raw.speech, 220) : (sayStep && sayStep.text ? str(sayStep.text, 220) : null);
  let program = MIND.sanitizeProgram(raw.program, observation);
  if (!program) {
    // keep the mind alive even if the model's program was unusable: a short spoken/held beat if possible
    const steps = [];
    if (speech) steps.push({ op: 'say', text: speech, volume: 'public' });
    steps.push({ op: 'wait', dur: 2.5 });
    program = MIND.sanitizeProgram({ intent: str(raw.intent, 80) || 'pause and watch', priority: 2, ttl: 8, steps }, observation);
  }
  const liveActions = sanitizeLiveActions(raw.liveActions || raw.live_actions, observation);
  return { ok: true, mode: 'llm', actorId: actor, thought, speech, program, liveActions, model: 'deepseek-v4.1-flash', usage: res && res.usage ? res.usage : undefined };
}

module.exports = { runMind, SYSTEM_MIND, MIND_TIMEOUT_MS, sanitizeLiveActions, LIVE_ACTION_TOOLS };
