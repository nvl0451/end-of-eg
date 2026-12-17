// Elderglen v2 — M1 minds: an external mind loop that drives the living-sim body with MotorProgram directives.
// The body (living.js, M0) only executes directives; decisions come from here:
//   - mockDecide(obs): deterministic local planner (no server) — stands in for an LLM in tests/demos;
//   - llm mode: the browser posts the actor's observation packet to POST /api/mind (agents/mind.js → DeepSeek)
//     and performs the returned program (go_to / say / act / hold...).
// Pure planners are exported for Node (require) so tools/test-mind.test.js and agents/mind.js can share them.
(function (root) {
  'use strict';

  const LINES = {
    mira: ['Evening! Ale or answers — both cost coin.', 'I see everything from behind this bar, stranger.', 'Mind the cups; the night has been strange enough.', 'Bram, we are short on clean tankards again.'],
    bram: ['The Ram is open. Keep your trouble outside.', 'You ask a lot of questions for a paying customer.', 'Quiet night. Too quiet for my liking.', 'Mira, mind the hearth while I count the till.'],
    igan: ['Horses know more than folk think.', 'Easy there — the stables are my business.', 'I have enough troubles without yours.', 'Another ale, Bram. Leave the jug.'],
    elyra: ['The herbs know who has been walking the mere.', 'Careful what you ask the forest, stranger.', 'I sell cures, not answers.', 'The night-birds are restless tonight.'],
    generic: ['Hm.', 'Watch yourself.', 'A strange night for strangers.']
  };
  const ANCHOR_PREFS = {
    mira: ['tableA_side', 'tableB_side', 'bar_front_1', 'hearth_1'],
    bram: ['bar_front_2', 'bar_back_1', 'bar_back_2', 'hearth_2'],
    igan: ['tableB_side', 'tableA_side', 'hearth_1'],
    elyra: ['hearth_1', 'tableB_side', 'tableA_side']
  };
  const ACT_PREFS = {
    mira: ['serve', 'talk', 'work', 'idle'],
    bram: ['work', 'talk', 'idle'],
    igan: ['sit_drink', 'sit_talk', 'talk', 'idle'],
    elyra: ['play_lute', 'talk', 'idle']
  };
  const PERSONA = {
    mira: { name: 'Mira', role: 'Barmaid at the Gilded Ram, Bram\'s daughter. Quick, watchful, tired; hears everything, forgets nothing.', goal: 'Serve the taproom, keep the Ram afloat, and keep her own counsel.' },
    bram: { name: 'Bram', role: 'Tavern keeper, Mira\'s father. Steady, slow to trust, wary of debt and of the Lord.', goal: 'Protect the Ram and Mira, keep the evening running.' },
    igan: { name: 'Igan', role: 'Stablemaster. Loud, stubborn, talks too much when nervous.', goal: 'Drink at the Ram and work up the nerve to talk to Mira.' },
    elyra: { name: 'Elyra', role: 'The village\'s only elf and herbalist. Cold, distant, half feared.', goal: 'Watch the room, play her lute, and give nothing away for free.' }
  };
  const ALLOWED_OPS = ['go_to', 'face', 'act', 'emote', 'set_posture', 'say', 'wait', 'hold', 'follow', 'flee'];

  function hashPick(arr, seed) { if (!arr || !arr.length) return null; const s = String(seed == null ? 0 : seed); let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); h >>>= 0; } return arr[(h >>> 0) % arr.length]; }
  function pickAnchor(obs, id) {
    const free = (obs && obs.scene && obs.scene.anchors) || [];
    const prefs = ANCHOR_PREFS[id] || [];
    for (const p of prefs) if (free.includes(p)) return p;
    return free.length ? free[(obs.lastSeq || 0) % free.length] : null;
  }
  function pickAct(obs, id) {
    const avail = (obs && obs.availableActions) || [];
    const prefs = ACT_PREFS[id] || ['talk', 'idle'];
    for (const p of prefs) if (avail.includes(p)) return p;
    return avail.includes('idle') ? 'idle' : null;
  }

  // Deterministic mock mind: turns one observation packet into { thought, program }.
  function mockDecide(obs, opts) {
    opts = opts || {};
    if (!obs || !obs.self) return { thought: 'No senses — holding still.', program: { intent: 'idle', priority: 1, ttl: 2, steps: [{ op: 'hold', dur: 2 }] } };
    const id = obs.self.id || obs.actor || 'generic';
    const name = obs.self.name || id;
    const seq = obs.lastSeq || 0;
    const fire = obs.scene && obs.scene.fire;
    if (fire && fire.active) {
      return { thought: 'Fire in the room — get out now!', program: { intent: 'escape the fire', priority: 12, ttl: 8, steps: [{ op: 'say', text: 'Fire! Get out!' }, { op: 'flee' }] }, speech: 'Fire! Get out!' };
    }
    const visible = (obs.scene && obs.scene.visible) || [];
    const player = visible.find(v => v.id === 'player');
    const lines = LINES[id] || LINES.generic;
    const line = hashPick(lines, id + ':' + Math.floor(seq / 3) + ':' + (obs.scene && obs.scene.timeOfDay));
    const steps = [];
    let thought = '', intent = '';
    if (player && player.dist != null && player.dist <= 3.4) {
      thought = `The stranger is close (${player.dist}m). Speak to them and watch their hands.`;
      intent = 'greet the stranger';
      steps.push({ op: 'face', actor: 'player' });
      steps.push({ op: 'say', text: line, target: 'player', volume: 'public' });
      const act = pickAct(obs, id); if (act) steps.push({ op: 'act', action: act, dur: 1.4, face: 'player' });
      steps.push({ op: 'wait', dur: 1.8 });
    } else {
      thought = `${obs.self.action || 'Standing'} at ${obs.self.zone || 'the room'} — go about my business and keep an eye on the room.`;
      intent = 'go about my business';
      const anchor = pickAnchor(obs, id);
      if (anchor) steps.push({ op: 'go_to', anchor });
      steps.push({ op: 'say', text: line, volume: 'public' });
      const act = pickAct(obs, id); if (act) steps.push({ op: 'act', action: act, dur: 1.8 });
      steps.push({ op: 'wait', dur: 2.6 });
    }
    return { thought, program: { intent, priority: 3, ttl: 11, steps: steps.slice(0, 6) }, speech: line };
  }

  // Validate & clamp an LLM-generated program against what the body reported as possible right now.
  function sanitizeProgram(raw, obs) {
    if (!raw || typeof raw !== 'object') return null;
    const src = Array.isArray(raw.steps) ? raw.steps.slice(0, 6) : [];
    const avail = (obs && obs.availableActions) || [];
    const anchors = (obs && obs.scene && obs.scene.anchors) || [];
    const visible = ((obs && obs.scene && obs.scene.visible) || []).map(v => v.id);
    const targetOk = t => t != null && (t === 'player' || visible.includes(String(t)) || t === 'self');
    const steps = [];
    for (const s of src) {
      if (!s || typeof s !== 'object') continue;
      const op = String(s.op || '').toLowerCase();
      if (!ALLOWED_OPS.includes(op)) continue;
      if (op === 'go_to') {
        const a = s.anchor != null ? String(s.anchor) : null;
        const t = s.actor != null ? String(s.actor) : null;
        if (a && anchors.includes(a)) steps.push({ op: 'go_to', anchor: a });
        else if (t && targetOk(t)) steps.push({ op: 'go_to', actor: t, dist: Math.max(0.8, Math.min(3, Number(s.dist) || 1.4)) });
        else if (Number.isFinite(Number(s.x)) && Number.isFinite(Number(s.z))) steps.push({ op: 'go_to', x: Number(s.x), z: Number(s.z) });
      } else if (op === 'face') {
        if (targetOk(s.actor)) steps.push({ op: 'face', actor: String(s.actor) });
      } else if (op === 'say') {
        const text = String(s.text || '').replace(/\s+/g, ' ').trim().slice(0, 220); if (!text) continue;
        const out = { op: 'say', text, volume: ['whisper', 'public', 'shout'].includes(s.volume) ? s.volume : 'public' };
        if (targetOk(s.target)) out.target = String(s.target);
        steps.push(out);
      } else if (op === 'act' || op === 'emote') {
        const action = String(s.action || s.name || ''); if (!action) continue;
        if (avail.length && !avail.includes(action)) continue;
        const out = { op: 'act', action, dur: Math.max(0.4, Math.min(4, Number(s.dur) || 1.5)) };
        if (targetOk(s.face)) out.face = String(s.face); else if (targetOk(s.faceTo)) out.faceTo = String(s.faceTo);
        steps.push(out);
      } else if (op === 'set_posture') {
        const p = String(s.posture || '').toLowerCase();
        if (['stand', 'sit', 'kneel', 'crouch', 'lean'].includes(p)) steps.push({ op: 'set_posture', posture: p });
      } else if (op === 'wait' || op === 'hold') {
        steps.push({ op, dur: Math.max(0.3, Math.min(12, Number(s.dur) || 2)) });
      } else if (op === 'follow') {
        if (targetOk(s.actor)) steps.push({ op: 'follow', actor: String(s.actor), mode: ['shadow', 'escort', 'hunt'].includes(s.mode) ? s.mode : 'shadow' });
      } else if (op === 'flee') {
        steps.push({ op: 'flee' });
      }
    }
    if (!steps.length) return null;
    return {
      intent: String(raw.intent || 'follow my own mind').slice(0, 100),
      label: raw.label ? String(raw.label).slice(0, 100) : null,
      priority: Math.max(1, Math.min(8, Math.round(Number(raw.priority) || 3))),
      ttl: Math.max(2, Math.min(20, Number(raw.ttl) || 12)),
      steps
    };
  }

  const API = { mockDecide, sanitizeProgram, PERSONA, LINES, ALLOWED_OPS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  // ================================================================ browser controller + Mind console
  const M = {
    stage: null, mode: 'offline', actors: ['mira', 'bram'], intervalMs: 900, mockDelayMs: 1800, llmDelayMs: 4500,
    since: {}, lastAt: {}, busy: {}, memory: {}, last: {}, log: [], calls: 0, errors: 0, lastMs: 0, timer: 0, started: false,
    consoleOpen: false, reqSeq: 0
  };

  function stageApi() { return root.EGTavernStage || null; }
  function note(actor, mode, text, tone) {
    M.log.unshift({ at: new Date().toLocaleTimeString(), actor, mode, text: String(text || '').slice(0, 420), tone: tone || '' });
    if (M.log.length > 40) M.log.length = 40;
    if (M.consoleOpen) paintConsole();
  }
  function obsSummary(obs) {
    return {
      actor: obs.actor, self: { id: obs.self.id, name: obs.self.name, zone: obs.self.zone, posture: obs.self.posture, action: obs.self.action, body: obs.self.body, activePlan: obs.self.activePlan || null },
      scene: { venue: obs.scene.venue, timeOfDay: obs.scene.timeOfDay, smoke: obs.scene.smoke, fire: obs.scene.fire ? { active: obs.scene.fire.active, level: obs.scene.fire.level, burning: obs.scene.fire.burning } : null, visible: (obs.scene.visible || []).slice(0, 8), anchors: (obs.scene.anchors || []).slice(0, 18), exits: obs.scene.exits },
      percepts: (obs.percepts || []).slice(-6).map(p => ({ t: p.t, kind: p.kind, text: p.summary || p.text || '', weight: p.weight })),
      availableVerbs: obs.availableVerbs, availableActions: obs.availableActions, lastSeq: obs.lastSeq
    };
  }
  function compactObsForApi(obs) {
    const sum = obsSummary(obs);
    sum.scene.anchors = (obs.scene.anchors || []).slice(0, 26);
    sum.availableActions = (obs.availableActions || []).slice(0, 30);
    return sum;
  }
  async function think(actorId, opts) {
    opts = opts || {};
    const stage = stageApi(); if (!stage || !stage.simObserveMind) return { ok: false, code: 'no_stage' };
    const sim = stage.sim && stage.sim(); if (!sim) return { ok: false, code: 'no_sim' };
    const mode = opts.mode || M.mode;
    if (mode === 'offline') return { ok: false, code: 'offline' };
    if (M.busy[actorId] && !opts.force) return { ok: false, code: 'busy' };
    const obs = stage.simObserveMind(actorId, M.since[actorId] || 0);
    if (!obs) return { ok: false, code: 'no_actor' };
    // while a directive plan is still running, let the body finish it (and keep percepts queued for the next think)
    const ap = obs.self && obs.self.activePlan;
    if (!opts.force && ap && ap.ttlLeft != null && ap.ttlLeft > 1.5 && ap.steps) {
      M.last[actorId] = Object.assign(M.last[actorId] || {}, { waitingOn: ap.intent || 'plan', ttlLeft: ap.ttlLeft });
      return { ok: true, skipped: 'active_plan', intent: ap.intent || null };
    }
    M.since[actorId] = Math.max(M.since[actorId] || 0, obs.lastSeq || 0);
    M.last[actorId] = Object.assign(M.last[actorId] || {}, { obs: obsSummary(obs), t: Date.now(), waitingOn: null });
    if (mode === 'mock') {
      const dec = mockDecide(obs, { memory: M.memory[actorId] });
      const r = applyProgram(actorId, dec.program);
      M.memory[actorId] = { lastThought: dec.thought, lastIntent: dec.program && dec.program.intent };
      M.last[actorId].thought = dec.thought; M.last[actorId].program = dec.program; M.last[actorId].result = r; M.last[actorId].mode = 'mock';
      note(actorId, 'mock', dec.thought + ' → ' + (dec.program ? dec.program.intent + ' [' + dec.program.steps.map(s => s.op).join('>') + ']' : 'idle') + (r && r.ok ? '' : ' (rejected: ' + (r && r.code || '?') + ')'), r && r.ok ? '' : 'warn');
      return { ok: true, mode: 'mock', thought: dec.thought, program: dec.program, result: r };
    }
    // llm mode: ask the server agent (DeepSeek) for a program
    M.busy[actorId] = true;
    const t0 = Date.now(); const seq = ++M.reqSeq;
    try {
      const res = await fetch('/api/mind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actorId, mode: 'llm', observation: compactObsForApi(obs), memory: M.memory[actorId] || null }) });
      const data = await res.json().catch(() => ({ error: 'bad response' }));
      M.lastMs = Date.now() - t0; if (seq > (M.lastSeq || 0)) M.lastSeq = seq;
      if (!res.ok || !data.ok) throw new Error(data.error || ('HTTP ' + res.status));
      M.calls++;
      const program = sanitizeProgram(data.program, obs);
      const r = program ? applyProgram(actorId, program) : { ok: false, code: 'empty_program' };
      M.memory[actorId] = { lastThought: data.thought || '', lastSpeech: data.speech || '', lastIntent: program ? program.intent : null, lastResult: r && r.ok ? 'ok' : (r && r.code) || 'none' };
      M.last[actorId] = Object.assign(M.last[actorId] || {}, { thought: data.thought || '', speech: data.speech || '', program, result: r, mode: 'llm', ms: M.lastMs, model: data.model || 'llm' });
      note(actorId, 'llm', (data.thought || '(no thought)') + (data.speech ? ' — "' + data.speech + '"' : '') + ' → ' + (program ? program.intent + ' [' + program.steps.map(s => s.op).join('>') + ']' : 'no program') + ' · ' + M.lastMs + 'ms' + (r && r.ok ? '' : ' (rejected: ' + (r && r.code || '?') + ')'), r && r.ok ? 'llm' : 'warn');
      return { ok: true, mode: 'llm', thought: data.thought, speech: data.speech, program, result: r, ms: M.lastMs };
    } catch (e) {
      M.errors++;
      M.last[actorId] = Object.assign(M.last[actorId] || {}, { mode: 'llm', error: String(e && e.message || e) });
      note(actorId, 'llm', 'error: ' + (e && e.message || e), 'bad');
      return { ok: false, code: 'llm_error', error: String(e && e.message || e) };
    } finally { M.busy[actorId] = false; if (M.consoleOpen) paintConsole(); }
  }
  function applyProgram(actorId, program) {
    const stage = stageApi(); if (!stage || !stage.simPerform) return { ok: false, code: 'no_stage' };
    if (!program || !program.steps || !program.steps.length) return { ok: false, code: 'empty_program' };
    if (stage.simBrainMode && stage.simBrainMode() === 'offline') return { ok: false, code: 'offline' };
    const opts = {};
    if (program.planId) opts.planId = program.planId;
    if (program.priority != null) opts.priority = program.priority;
    return stage.simPerform(actorId, program, opts) || { ok: false, code: 'perform_failed' };
  }
  function setMode(mode) {
    if (!['offline', 'mock', 'llm'].includes(mode)) return false;
    M.mode = mode;
    const stage = stageApi();
    if (stage && stage.simSetBrainMode) stage.simSetBrainMode(mode);
    if (mode === 'offline') { M.busy = {}; }
    note('system', mode, mode === 'offline' ? 'Minds off — the body runs its offline routine.' : mode === 'mock' ? 'Mock minds on — local deterministic planner drives the body.' : 'LLM minds on — DeepSeek plans through POST /api/mind.', mode === 'offline' ? '' : mode);
    paintConsole();
    return true;
  }
  function tick() {
    const stage = stageApi(); const sim = stage && stage.sim && stage.sim();
    if (!sim) return;
    if (stage.simBrainMode && stage.simBrainMode() !== M.mode) stage.simSetBrainMode(M.mode);
    if (M.mode === 'offline') return;
    const now = Date.now(), delay = M.mode === 'mock' ? M.mockDelayMs : M.llmDelayMs;
    for (const id of M.actors) {
      if (M.busy[id]) continue;
      if (now - (M.lastAt[id] || 0) < delay) continue;
      M.lastAt[id] = now;
      think(id).catch(() => {});
      if (M.mode === 'llm') break; // stagger LLM minds: one request at a time
    }
  }
  function start() {
    if (M.started) return; M.started = true;
    document.addEventListener('DOMContentLoaded', init, { once: true });
    if (document.readyState === 'loading') return; else init();
  }
  function init() {
    if (M.timer) return;
    ensureDom();
    M.mode = 'offline';
    try {
      const q = new URLSearchParams(location.search);
      const mq = q.get('mind');
      if (mq === 'mock' || mq === 'llm' || mq === 'offline') M.mode = mq;
      const al = q.get('actors'); if (al) { const list = al.split(',').map(s => s.trim()).filter(Boolean); if (list.length) M.actors = list; }
      if (q.get('mindconsole') === '1') M.consoleOpen = true;
    } catch (e) { /* ignore */ }
    M.timer = setInterval(tick, M.intervalMs);
    paintConsole();
    if (M.mode !== 'offline' && stageApi() && stageApi().simSetBrainMode) { try { stageApi().simSetBrainMode(M.mode); } catch (e) { /* ignore */ } note('system', M.mode, 'URL requested ' + M.mode + ' mind mode.', M.mode); }
    // expose a tiny probe hook
    root.__egMind = { state: () => ({ mode: M.mode, actors: M.actors.slice(), calls: M.calls, errors: M.errors, lastMs: M.lastMs, since: { ...M.since }, last: M.last, log: M.log.slice(0, 12), consoleOpen: M.consoleOpen }) };
  }

  // ---------------------------------------------------------------- Mind console DOM
  function ensureDom() {
    if (document.getElementById('eg-mind-launch')) return;
    const btn = document.createElement('button'); btn.id = 'eg-mind-launch'; btn.type = 'button'; btn.className = 'eg-mind-launch';
    btn.addEventListener('click', () => { M.consoleOpen = !M.consoleOpen; paintConsole(); });
    document.body.appendChild(btn);
    const panel = document.createElement('section'); panel.id = 'eg-mind-panel'; panel.className = 'eg-mind-panel hidden';
    panel.innerHTML = `
      <header class="eg-mind-head"><div><span class="eg-mind-kicker">M1 · MINDS</span><h3>Who drives the body</h3></div><button type="button" class="eg-mind-x" id="eg-mind-close">×</button></header>
      <div class="eg-mind-modes" id="eg-mind-modes">
        <button type="button" data-mind-mode="offline">Offline</button>
        <button type="button" data-mind-mode="mock">Mock mind</button>
        <button type="button" data-mind-mode="llm">LLM · DeepSeek</button>
      </div>
      <div class="eg-mind-status" id="eg-mind-status"></div>
      <div class="eg-mind-actors" id="eg-mind-actors"></div>
      <div class="eg-mind-log" id="eg-mind-log"></div>
      <footer class="eg-mind-foot">The body only executes directives; reflexes still fire locally. LLM calls go to <code>POST /api/mind</code>.</footer>`;
    document.body.appendChild(panel);
    panel.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-mind-mode]');
      if (b) { setMode(b.dataset.mindMode); return; }
      const a = e.target.closest && e.target.closest('[data-mind-think]');
      if (a) { const id = a.dataset.mindThink; M.lastAt[id] = 0; think(id, { force: true, mode: M.mode === 'offline' ? 'mock' : M.mode }).catch(() => {}); }
    });
    const x = document.getElementById('eg-mind-close'); if (x) x.addEventListener('click', () => { M.consoleOpen = false; paintConsole(); });
  }
  function paintConsole() {
    const btn = document.getElementById('eg-mind-launch'); const panel = document.getElementById('eg-mind-panel');
    if (!btn || !panel) return;
    btn.textContent = 'MIND · ' + M.mode.toUpperCase() + (M.mode !== 'offline' ? (M.calls ? ' · ' + M.calls : '') : '');
    btn.className = 'eg-mind-launch' + (M.mode !== 'offline' ? ' on' : '') + (M.mode === 'llm' ? ' llm' : '');
    panel.classList.toggle('hidden', !M.consoleOpen);
    if (!M.consoleOpen) return;
    for (const b of panel.querySelectorAll('[data-mind-mode]')) b.classList.toggle('on', b.dataset.mindMode === M.mode);
    const stage = stageApi(); const sim = stage && stage.sim && stage.sim();
    document.getElementById('eg-mind-status').innerHTML = sim
      ? `body mode <b>${(stage.simBrainMode && stage.simBrainMode()) || '?'}</b> · calls <b>${M.calls}</b> · errors <b>${M.errors}</b> · last <b>${M.lastMs || 0}ms</b> · fps <b>${stage.debug ? stage.debug().fps : '?'}</b>`
      : 'Living sim is not mounted yet — open the tavern (or the Animation Lab).';
    const acts = document.getElementById('eg-mind-actors');
    acts.innerHTML = M.actors.map(id => {
      const l = M.last[id]; const does = l && l.thought ? l.thought : '—';
      const prog = l && l.program ? l.program.steps.map(s => s.op + (s.anchor ? ':' + s.anchor : s.action ? ':' + s.action : s.actor ? ':' + s.actor : '')).join(' › ') : '—';
      const res = l && l.result ? (l.result.ok ? 'plan ' + (l.result.planId || 'ok') : 'rejected ' + (l.result.code || '?')) : '';
      return `<div class="eg-mind-actor"><div class="eg-mind-actor-head"><b>${id}</b><span>${esc(l && l.mode || M.mode)}</span>${res ? `<em class="${l.result.ok ? 'ok' : 'bad'}">${esc(res)}</em>` : ''}<button type="button" data-mind-think="${id}">Think now</button></div><p class="eg-mind-thought">${esc(does)}</p><p class="eg-mind-prog">${esc(prog)}</p></div>`;
    }).join('');
    const log = document.getElementById('eg-mind-log');
    log.innerHTML = M.log.map(e => `<div class="eg-mind-line ${esc(e.tone || '')}"><span>${esc(e.at)} · ${esc(e.actor)} · ${esc(e.mode)}</span>${esc(e.text)}</div>`).join('') || '<p class="eg-mind-empty">No mind decisions yet.</p>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  root.EGMind = {
    mockDecide, sanitizeProgram, PERSONA, LINES,
    setMode, think, start,
    on: () => setMode('mock'),
    state: () => ({ mode: M.mode, actors: M.actors.slice(), calls: M.calls, errors: M.errors, lastMs: M.lastMs, last: M.last, log: M.log.slice(0, 20), since: { ...M.since } }),
    log: () => M.log.slice(),
    openConsole: on => { M.consoleOpen = !!on; paintConsole(); },
    _state: M
  };
  start();
})(typeof globalThis !== 'undefined' ? globalThis : this);
