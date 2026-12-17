// Real-LLM smoke test (needs a running server with OPENCODE_API_KEY): M1 mind endpoint + engine start/turn flow.
// Usage: node tools/llm-smoke.cjs [baseUrl]   (default http://127.0.0.1:8790)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.argv[2] || 'http://127.0.0.1:8790';
async function post(p, body) {
  const t0 = Date.now();
  const res = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'bad json' }));
  return { status: res.status, data, ms: Date.now() - t0 };
}
async function get(p) { const res = await fetch(BASE + p); return { status: res.status, data: await res.json().catch(() => null) }; }
function validObs(actorId = 'mira') {
  return {
    self: { id: actorId, name: actorId === 'bram' ? 'Bram' : 'Mira', zone: 'bar', posture: 'stand', action: 'serving', holding: ['tray'], body: { energy: 0.8, breath: 0.9, pain: 0, intoxication: 0, adrenaline: 0.05, fear: 0.1, temperature: 0.5 } },
    scene: { venue: 'tavern', timeOfDay: 'night', weather: 'clear', smoke: 0, fire: null, visible: [{ id: 'player', name: 'The stranger', role: 'player', zone: 'bar', dist: 2.2, facing: true, doing: 'watching' }, { id: 'bram', name: 'Bram', role: 'core', zone: 'bar', dist: 2.6, doing: 'tending the bar' }], anchors: ['tableA_side', 'bar_front_1', 'hearth_1', 'tableB_side'], exits: ['door', 'window'] },
    percepts: [{ t: 12.1, kind: 'sound', summary: 'The tavern door bangs shut.', weight: 0.5 }],
    availableVerbs: ['say', 'go_to', 'face', 'follow', 'act', 'emote', 'set_posture', 'hold', 'wait', 'use_item', 'take_item', 'give_item', 'attack', 'defend', 'flee', 'hide', 'leave', 'stop'],
    availableActions: ['idle', 'talk', 'serve', 'walk_tray', 'work', 'sit_talk', 'sit_drink'],
    lastSeq: 4
  };
}
(async () => {
  const out = { base: BASE, startedAt: new Date().toISOString() };
  console.log('== 1) M1 mind endpoint — real LLM');
  const mind1 = await post('/api/mind', { actorId: 'mira', mode: 'llm', observation: validObs('mira'), memory: { lastThought: 'A quiet evening until the stranger walked in.' } });
  out.mind = { status: mind1.status, ms: mind1.ms, ok: mind1.data.ok, model: mind1.data.model, thought: mind1.data.thought, speech: mind1.data.speech, program: mind1.data.program, error: mind1.data.error };
  console.log(JSON.stringify(out.mind).slice(0, 900));
  const mind2 = await post('/api/mind', { actorId: 'bram', mode: 'mock', observation: validObs('bram') });
  out.mindMock = { status: mind2.status, ok: mind2.data.ok, mode: mind2.data.mode, thought: mind2.data.thought, speech: mind2.data.speech, steps: mind2.data.program && mind2.data.program.steps.map(s => s.op) };
  console.log('mock:', JSON.stringify(out.mindMock));
  console.log('== 2) Engine /api/start — real LLM Start Agent + story core case');
  const cfg = { seed: 12345, maxChars: 6, godEntity: 'Hermes', persona: 'a disgraced city detective with a sharp eye and a soft spot for lost causes', difficulty: 'standard' };
  const st = await post('/api/start', { config: cfg });
  out.start = { status: st.status, ms: st.ms, ok: st.data.ok, sessionId: st.data.sessionId, bootMs: st.data.bootMs, opening: st.data.start && st.data.start.opening, mind: st.data.view && st.data.view.story && { case: st.data.view.story.case, gates: Object.keys(st.data.view.story.gates), difficulty: st.data.view.story.difficulty, coins: st.data.view.story.coins }, roster: st.data.view && st.data.view.roster, startWarnings: st.data.view && st.data.view.warnings };
  console.log(JSON.stringify({ status: out.start.status, ms: out.start.ms, sessionId: out.start.sessionId, bootMs: out.start.bootMs, opening: String(out.start.opening || '').slice(0, 180), story: out.start.mind, roster: out.start.roster }).slice(0, 900));
  const sid = st.data.sessionId;
  async function turn(action, turnId) {
    let r = await post('/api/turn', { sessionId: sid, action, turnId });
    let retries = 0;
    while (r.data && r.data.partial && retries < 2) { console.log('   partial (' + r.data.stage + '): ' + String(r.data.error || '').slice(0, 120) + ' → retry'); const rr = await post('/api/turn/retry', { sessionId: sid }); r = { ...rr, data: rr.data, ms: r.ms + rr.ms }; retries++; }
    const d = r.data || {};
    return { status: r.status, ms: r.ms, retries, ok: d.ok, partial: d.partial, error: d.error, turn: d.turn, timing: d.timing, narration: d.narration, dialogue: (d.dialogue || []).slice(0, 4), events: (d.events || []).map(e => e.type + (e.actor ? ':' + e.actor : '') + ' · ' + String(e.text || '').slice(0, 90)).slice(0, 16), playerResults: (d.playerResults || []).map(p => p.tool + (p.ok ? '' : '!') + ' ' + JSON.stringify(p.result || p.rejected).slice(0, 140)), characterResults: (d.characterResults || []).map(c => c.actor + ':' + c.tool + (c.ok ? '' : '!') + (c.result && c.result.plan ? ' plan' + (c.result.plan.progressed ? '+' : '') : '')).slice(0, 12), director: d.director, story: d.view && d.view.story && { heat: d.view.story.heat, coins: d.view.story.coins, gates: d.view.story.gates && Object.fromEntries(Object.entries(d.view.story.gates).map(([k, v]) => [k, v && v.open])), clues: d.view.cluesFound && d.view.cluesFound.map(c => c.id), witnesses: d.view.story.witnessesBroken, verdict: d.view.story.verdict }, phase: d.view && d.view.phase };
  }
  console.log('== 3) Engine /api/turn #1 — LLM characters + Director, player searches the tavern');
  const t1 = await turn('I carefully search the tavern for clues and ask Mira what she saw last night.', 'smoke-t1');
  out.turn1 = t1;
  console.log(JSON.stringify({ status: t1.status, ms: t1.ms, retries: t1.retries, partial: t1.partial, error: t1.error, narration: String(t1.narration || '').slice(0, 220), dialogue: t1.dialogue, events: t1.events, playerResults: t1.playerResults, characterResults: t1.characterResults, story: t1.story, timing: t1.timing }).slice(0, 1800));
  console.log('== 4) Engine /api/turn #2 — travel to the herbalist shack, gather herbs, try the ward gate');
  const t2 = await turn('I walk to the herbalist\'s shack, gather night-blooming herbs and try to get into the hut past the ward.', 'smoke-t2');
  out.turn2 = t2;
  console.log(JSON.stringify({ status: t2.status, ms: t2.ms, retries: t2.retries, partial: t2.partial, error: t2.error, narration: String(t2.narration || '').slice(0, 220), dialogue: t2.dialogue, events: t2.events, playerResults: t2.playerResults, characterResults: t2.characterResults, story: t2.story, timing: t2.timing }).slice(0, 1800));
  const h = await get('/api/health'); out.health = h.data;
  console.log('== health:', JSON.stringify(h.data));
  const file = path.join(require('node:os').tmpdir(), 'opencode', 'llm_smoke_result.json');
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log('saved', file);
  const okMind = out.mind.status === 200 && out.mind.ok && out.mind.program && out.mind.program.steps && out.mind.program.steps.length;
  const okStart = out.start.status === 200 && out.start.ok && !!sid;
  const okTurn1 = out.turn1.ok && !out.turn1.partial && !!sid;
  console.log('SUMMARY', JSON.stringify({ mindLLM: okMind, mindMs: out.mind.ms, start: okStart, startMs: out.start.ms, turn1: okTurn1, turn1Ms: out.turn1.ms, turn2ok: !!(out.turn2 && (out.turn2.ok || out.turn2.error)), turn2Ms: out.turn2 && out.turn2.ms }));
  process.exit(okMind && okStart && okTurn1 ? 0 : 1);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
