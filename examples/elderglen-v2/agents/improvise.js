// Improviser Agent: turns the player's freeform creation/performance into ONE concrete thing built from generic primitives.
// No hardcoded "trap" mechanics: the LLM composes the object (trigger + bounded effects) from the situation; the kernel executes it literally.
'use strict';
const { callWithRetry } = require('./call.js');
const Gates = require('../engine/gates.js');
const C = require('../engine/item-catalog.js');
const { LOCATION_IDS } = require('../engine/world.js');

const SYSTEM_IMPROVISE = `You are the IMPROVISER of Elderglen, a deterministic RPG kernel with generic primitives. Turn the player's attempted creation, craft, trap, charm, ritual, distraction or performance into ONE concrete improvised thing or immediate effect built ONLY from the allowed primitives. The kernel will execute it literally.
Return ONLY JSON: either {"ok":true,"object":{...}} or {"ok":false,"reason":"..."}.
object = {
 "name": short name (<= 6 words),
 "description": one plain sentence: what it is and how it is made from what is at hand,
 "setupText": one plain sentence: what the player visibly does to set it up / perform it,
 "triggerText": one plain sentence: what happens when it triggers (enter) or is performed (now),
 "kind": "trap" | "device" | "charm" | "ritual" | "stunt" | "other",
 "location": one of ${LOCATION_IDS.join(', ')} (normally the player's current location; you can only build where the player is),
 "hidden": true if it is not obvious until triggered,
 "trigger": {"on": "enter" | "now"},
 "effects": [ up to 3 effect objects ]
}
Allowed effects (closed set; anything else is rejected):
{"type":"damage","target":"entrant"|"all"|"witnesses","amount":1..25,"lethal":false|true}
{"type":"incapacitate","target":"entrant"|"all"|"witnesses","turns":1..5}
{"type":"move","target":"entrant"|"all"|"witnesses","to":locationId}
{"type":"affect","target":"entrant"|"all"|"witnesses","deltas":{"fear":-0.25..0.25,"anger":-0.25..0.25,"trust":-0.25..0.25,"suspicion":-0.25..0.25}}
{"type":"heat","delta":-2..2}
{"type":"dispel","target":"ward"}  (breaks hostile magical wards/circles at the location, e.g. counter-ritual, torn ward-lines)
{"type":"breach","target":"gate"|"castle","power":1..3,"mode":"destroy"|"climb"}  (ONLY at lord_castle against the Black Keep's shut gate: "destroy" hits the gate — fire, acid, explosives, a battering ram, a hammered hinge, a collapsing arch, a war ritual each strike for 1..3 damage; the gate has 3 points and opens for good at 0; "climb" gets the player over the wall into the hall using a rope, grappling hook, ladder, chain or other real means at hand. Never use breach anywhere else.)
Semantics:
- "enter": the thing waits at its location; when someone other than the creator arrives there later, the effects hit the first entrant ("entrant" = that character, "witnesses" = the others present, "all" = everyone present except the creator). It is consumed after one trigger. Use this for traps, lures, wards, rigged devices, barricades, hidden snares.
- "now": it happens immediately this turn. "entrant"/"witnesses"/"all" act on the people present (except the creator). Use this for stunts, performances, tricks, immediate rituals, spectacles.
- "affect" changes how those present feel (fear, anger, trust, suspicion); "heat" shifts the player's notoriety.
- "dispel" is for breaking a ward/circle at the location (tearing the lines, spilling the salt, a counter-charm).
- "breach" is ONLY for the shut Black Keep gate at lord_castle (when keepGate.open is false and keepGate.inside is false). Use mode "destroy" with power 1-3 for explosives, fire, acid, a ram, a hammer, collapsing masonry or a war ritual (power 3 only for a prepared blast or strong fire/ritual; ordinary force 1-2); the gate has 3 points and its hp is in keepGate.hp. Use mode "climb" when the player has a real means to get over the wall (rope, grappling hook, ladder, or clear handholds and a plausible athlete's route). Breaking or climbing the keep is loud and brings the watch; that is expected and fine.
- The kernel sets the player's improvising up/off without a dice roll: plan-based traps, devices, stunts and counter-rituals work as authored, scaled only by what is plausible here.
Rules:
- Stay inside what THIS player, with these skills, inventory, location and people, could plausibly pull off in one turn. No summoning items or armies out of nothing, no magic from nowhere; named characters only die if truly plausible with what is at hand (lethal true is rare; usually lethal false, damage 4-15, max 25).
- A ridiculous stunt (acrobatics, mockery, a boast, a spectacle) still happens: make it a "now" stunt with bounded social effects (affect and/or heat) rather than refusing.
- Respect the fiction: what the player described happens, filtered through what is physically possible here. No questions, no extra text — only JSON.`;

function sketch(state, payload) {
  const here = state.player.location;
  const present = (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && c.location === here && !c.hidden && !Gates.insideKeep(state, c)).map(c => ({ id: c.id, name: c.name, role: c.archetype || c.station || c.role, affect: { trust: c.affect.trust, anger: c.affect.anger, fear: c.affect.fear, suspicion: c.affect.suspicion } }));
  const inventory = (state.player.inventory || []).map(id => { try { const d = C.getItemDef(id); return d ? d.name : id; } catch { return id; } });
  const recent = (state.eventLog || []).slice(-10).map(e => e.type + ': ' + String((e.payload && (e.payload.text || e.payload.fragment || e.payload.reason)) || e.actor || '')).slice(-6);
  return {
    action: String(payload.action || '').slice(0, 600), intent: String(payload.intent || '').slice(0, 300),
    location: here, present, playerSkills: state.player.skills, inventory,
    keepGate: here === 'lord_castle' ? { open: Gates.castleGateOpen(state), inside: Gates.playerInsideKeep ? Gates.playerInsideKeep(state) : false, hp: (() => { try { return require('../engine/siege.js').gateHp(state); } catch (e) { return null; } })() } : undefined,
    objectsHere: (state.improvised || []).filter(o => !o.consumed && o.location === here).map(o => ({ name: o.name, kind: o.kind, hidden: !!o.hidden })),
    recent
  };
}

async function runImproviser(state, payload, { client = null } = {}) {
  if (!client) return { ok: false, reason: 'no improviser available' };
  try {
    const res = await callWithRetry(client, { kind: 'improvise', agent: 'improvise', system: SYSTEM_IMPROVISE, user: JSON.stringify(sketch(state, payload)), maxTokens: 520, temperature: 0.4, sessionKey: ((state.meta && state.meta.sessionId) || 'eg') + ':improvise', reasoningEffort: 'none' }, { totalMs: 9000, attemptMs: 4500, attempts: 2 });
    const body = res && res.json;
    if (!body || typeof body !== 'object') return { ok: false, reason: 'empty improviser reply' };
    if (body.ok === false) return { ok: false, reason: String(body.reason || 'cannot be improvised').slice(0, 160), entry: res.entry || null };
    const obj = body.object && typeof body.object === 'object' ? body.object : null;
    if (!obj) return { ok: false, reason: 'improviser returned no object', entry: res.entry || null };
    return { ok: true, object: obj, entry: res.entry || null };
  } catch (e) { return { ok: false, reason: String(e && e.message ? e.message : e).slice(0, 140) }; }
}

module.exports = { runImproviser, SYSTEM_IMPROVISE, sketch };
