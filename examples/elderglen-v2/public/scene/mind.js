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
      priority: Math.max(1, Math.min(12, Math.round(Number(raw.priority) || 3))),
      ttl: Math.max(2, Math.min(20, Number(raw.ttl) || 12)),
      steps
    };
  }

  const API = { mockDecide, sanitizeProgram, PERSONA, LINES, ALLOWED_OPS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  // ================================================================ browser controller + Mind console
  const M = {
    stage: null, mode: 'offline', actors: ['mira', 'bram'], intervalMs: 450, mockDelayMs: 1800, llmDelayMs: 4200, thinkMs: 12000,
    since: {}, lastAt: {}, busy: {}, memory: {}, last: {}, log: [], calls: 0, errors: 0, lastMs: 0, timer: 0, started: false,
    consoleOpen: false, reqSeq: 0,
    // M1/M3 scheduler (V2 §13): priorities P0 (addressed) .. P5 (periodic think), one in-flight per actor, debounce,
    // coalescing, budgets (concurrent/min-interval/calls-per-minute), stale response guard, pause.
    paused: false,
    sched: { queue: {}, dirty: {}, lostSeq: {}, seenSeq: {}, prevPlan: {}, prevPlayerNear: {}, lastDelivered: {}, inFlight: 0, maxConcurrent: 2, callTimes: [], callsPerMin: 20, minIntervalMs: 2200, debounceP0: 40, debounceOther: 160, timers: {} }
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
  function resetActorMind(id) { M.since[id] = 0; M.last[id] = {}; M.memory[id] = null; M.busy[id] = false; M.lastAt[id] = 0; M.sched.queue[id] = null; M.sched.dirty[id] = false; M.sched.lostSeq[id] = 0; M.sched.seenSeq[id] = 0; M.sched.prevPlan[id] = null; M.sched.prevPlayerNear[id] = false; M.sched.lastDelivered[id] = null; }
  function resetAllMinds() { for (const id of M.actors.concat(Object.keys(M.since))) resetActorMind(id); M.sched.callTimes = []; M.sched.inFlight = 0; }
  function budgetOk() { if (M.mode === 'mock') return true; const now = Date.now(); M.sched.callTimes = M.sched.callTimes.filter(t => now - t < 60000); return M.sched.callTimes.length < M.sched.callsPerMin && M.sched.inFlight < M.sched.maxConcurrent; }
  function wake(actorId, priority, kind, reason) {
    if (M.mode === 'offline' || M.paused) return false;
    if (!M.actors.includes(actorId)) return false;
    const pr = Math.max(0, Math.min(5, priority == null ? 5 : priority));
    const cur = M.sched.queue[actorId];
    if (!cur || pr < cur.priority) M.sched.queue[actorId] = { priority: pr, kind: kind || 'think', reason: reason || '', at: Date.now() };
    if (pr <= 1) { clearTimeout(M.sched.timers[actorId]); M.sched.timers[actorId] = setTimeout(() => { dispatch(actorId); }, pr === 0 ? 40 : 90); }
    else if (!M.sched.timers[actorId]) { M.sched.timers[actorId] = setTimeout(() => { M.sched.timers[actorId] = 0; dispatch(actorId); }, M.sched.debounceOther); }
    if (M.consoleOpen) paintConsole();
    return true;
  }
  function wakeAll(priority) { for (const id of M.actors) wake(id, priority == null ? 5 : priority, 'think', 'wake-all'); }
  function dispatch(actorId) {
    const q = M.sched.queue[actorId]; if (!q) return;
    if (M.paused || M.mode === 'offline') return;
    if (M.busy[actorId]) { M.sched.dirty[actorId] = true; return; }
    if (!budgetOk()) { M.sched.dirty[actorId] = true; return; }
    M.sched.queue[actorId] = null; M.sched.dirty[actorId] = false;
    think(actorId, { force: q.priority <= 1, kind: q.kind, reason: q.reason, priority: q.priority }).catch(() => {});
  }
  // Detect wakeups from fresh percepts / scene changes (cheap observe without consuming sinceSeq)
  function detectWakeups() {
    const stage = stageApi(); const sim = stage && stage.sim && stage.sim(); if (!sim || !stage.simObserveMind) return;
    const nameOf = id => { const a = sim.actors && sim.actors.get(id); return a ? a.name : id; };
    for (const id of M.actors) {
      let obs = null; try { obs = stage.simObserveMind(id, M.sched.seenSeq[id] || 0); } catch { /* ignore */ }
      if (!obs) continue;
      const seq = obs.lastSeq || 0; if (seq === (M.sched.seenSeq[id] || 0)) continue;
      const fresh = (obs.percepts || []).filter(p => p.seq > (M.sched.seenSeq[id] || 0));
      M.sched.seenSeq[id] = seq;
      const name = nameOf(id); const lowerName = String(name || id).toLowerCase();
      let pr = null, kind = 'think', why = '';
      const fire = obs.scene && obs.scene.fire && obs.scene.fire.active;
      if (fire) { pr = 1; kind = 'reaction'; why = 'fire'; }
      else {
        for (const p of fresh) {
          const text = String((p && (p.summary || p.text || (p.data && p.data.text))) || ''); const low = text.toLowerCase();
          if (p.kind === 'speech' || /said|says|asks|shouts|whispers|"|:/.test(text)) {
            if ((p.data && (p.data.addressed === true || p.data.target === id)) || low.includes(lowerName)) { pr = 0; kind = 'addressed'; why = 'speech addressed'; break; }
            if (p.kind === 'speech' || /shout|scream/.test(low)) { const p2 = pr == null ? 3 : pr; pr = Math.min(p2, 3); kind = 'reaction'; why = 'speech heard'; }
          }
          if (p.kind === 'danger' || /fire|scream|shout|attack|falls|crash|brawl|break|shatter|alarm|bell/.test(low)) { pr = 1; kind = 'reaction'; why = 'danger percept'; break; }
          if (p.kind === 'sight' && /(stranger|player|someone enters|arrives)/.test(low)) { pr = 4; kind = 'think'; why = 'arrival seen'; }
        }
      }
      const ap = obs.self && obs.self.activePlan;
      const prevPlan = M.sched.prevPlan[id];
      if (prevPlan && !ap && pr == null) { pr = 2; kind = 'after_action'; why = 'plan finished'; }
      M.sched.prevPlan[id] = ap ? (ap.planId || ap.intent) : null;
      const playerNear = !!(obs.scene && (obs.scene.visible || []).some(v => v.id === 'player' && v.dist != null && v.dist <= 3.2));
      if (playerNear && !M.sched.prevPlayerNear[id] && pr == null) { pr = 4; kind = 'think'; why = 'player approached'; }
      M.sched.prevPlayerNear[id] = playerNear;
      const now = Date.now(); const minInt = pr != null && pr <= 1 ? 250 : M.sched.minIntervalMs;
      if (pr != null && now - (M.lastAt[id] || 0) >= minInt) wake(id, pr, kind, why);
    }
  }
  async function think(actorId, opts) {
    opts = opts || {};
    const stage = stageApi(); if (!stage || !stage.simObserveMind) return { ok: false, code: 'no_stage' };
    const sim = stage.sim && stage.sim(); if (!sim) return { ok: false, code: 'no_sim' };
    const mode = opts.mode || M.mode;
    if (mode === 'offline') return { ok: false, code: 'offline' };
    if (M.paused && !opts.force) return { ok: false, code: 'paused' };
    if (M.busy[actorId] && !opts.force) { M.sched.dirty[actorId] = true; return { ok: false, code: 'busy' }; }
    const obs = stage.simObserveMind(actorId, M.since[actorId] || 0);
    if (!obs) return { ok: false, code: 'no_actor' };
    // while a directive plan is still running, let the body finish it (and keep percepts queued for the next think)
    const ap = obs.self && obs.self.activePlan;
    if (!opts.force && !(opts.priority != null && opts.priority <= 1) && ap && ap.ttlLeft != null && ap.ttlLeft > 1.5 && ap.steps) {
      M.last[actorId] = Object.assign(M.last[actorId] || {}, { waitingOn: ap.intent || 'plan', ttlLeft: ap.ttlLeft, state: 'plan' });
      return { ok: true, skipped: 'active_plan', intent: ap.intent || null };
    }
    M.since[actorId] = Math.max(M.since[actorId] || 0, obs.lastSeq || 0);
    M.sched.seenSeq[actorId] = Math.max(M.sched.seenSeq[actorId] || 0, obs.lastSeq || 0);
    M.lastAt[actorId] = Date.now();
    M.last[actorId] = Object.assign(M.last[actorId] || {}, { obs: obsSummary(obs), t: Date.now(), waitingOn: null, state: 'thinking', kind: opts.kind || 'think', priority: opts.priority != null ? opts.priority : 5 });
    if (mode === 'mock') {
      const dec = mockDecide(obs, { memory: M.memory[actorId] });
      const r = applyProgram(actorId, dec.program);
      M.memory[actorId] = { lastThought: dec.thought, lastIntent: dec.program && dec.program.intent };
      M.last[actorId].thought = dec.thought; M.last[actorId].program = dec.program; M.last[actorId].result = r; M.last[actorId].mode = 'mock'; M.last[actorId].state = 'idle'; M.last[actorId].kind = opts.kind || 'think'; M.last[actorId].priority = opts.priority != null ? opts.priority : 5;
      note(actorId, 'mock', dec.thought + ' → ' + (dec.program ? dec.program.intent + ' [' + dec.program.steps.map(s => s.op).join('>') + ']' : 'idle') + (r && r.ok ? '' : ' (rejected: ' + (r && r.code || '?') + ')'), r && r.ok ? '' : 'warn');
      return { ok: true, mode: 'mock', thought: dec.thought, program: dec.program, result: r };
    }
    // llm mode: ask the server agent (DeepSeek) for a program
    M.busy[actorId] = true; M.sched.inFlight++;
    const t0 = Date.now(); const seq = ++M.reqSeq; M.sched.lastSeq = seq;
    const sessionId = (root.__elderglenV2 && root.__elderglenV2.S && root.__elderglenV2.S.sessionId) || null;
    const kind = opts.kind || 'think'; const priority = opts.priority != null ? opts.priority : 5;
    try {
      const payload = { actorId, mode: 'llm', kind, requestSeq: seq, observation: compactObsForApi(obs), memory: M.memory[actorId] || null };
      if (sessionId) Object.assign(payload, { sessionId, turn: (root.__elderglenV2.S.view && root.__elderglenV2.S.view.turn) || 0, deadlineMs: priority <= 1 ? 2500 : 4500 });
      const url = sessionId ? '/api/mind/think' : '/api/mind';
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({ error: 'bad response' }));
      M.lastMs = Date.now() - t0; M.sched.callTimes.push(Date.now());
      const errMsg = data && data.error ? (typeof data.error === 'string' ? data.error : (data.error.message || data.error.code || 'mind error')) : ('HTTP ' + res.status);
      if (!res.ok || !data.ok) throw new Error(errMsg);
      M.calls++;
      // stale guard: an older response arriving after a newer decision for the same actor is discarded
      if (M.sched.lastDelivered[actorId] && seq < M.sched.lastDelivered[actorId]) { note(actorId, 'llm', 'stale response discarded (seq ' + seq + ')', 'warn'); return { ok: false, code: 'stale' }; }
      M.sched.lastDelivered[actorId] = seq;
      const programRaw = data.program || (data.liveTurn && data.liveTurn.motorPlan) || null;
      const thought = data.thought != null ? data.thought : (data.liveTurn && data.liveTurn.thought) || '';
      const speech = data.speech != null ? data.speech : (data.liveTurn && data.liveTurn.speech) || '';
      const program = sanitizeProgram(programRaw, obs);
      const r = program ? applyProgram(actorId, program) : { ok: false, code: 'empty_program' };
      let live = null;
      const beatId = 'mind-' + actorId + '-' + seq;
      // M6 #27: live minds commit SAY plus optional typed kernel actions (TAKE_ITEM / HIDE / OFFER / GIVE_CLUE / INTERACT / WORK)
      const liveCmds = [];
      if (speech) liveCmds.push({ tool: 'SAY', args: { text: speech, volume: 'public' } });
      for (const a of (Array.isArray(data.liveActions) ? data.liveActions.slice(0, 2) : [])) if (a && a.tool && a.args) liveCmds.push({ tool: String(a.tool).toUpperCase(), args: a.args });
      if (liveCmds.length && sessionId && root.EGLivingAdapter && root.EGLivingAdapter.liveCommit && M.liveCommit !== false) {
        root.EGLivingAdapter.liveCommit(sessionId, actorId, beatId, liveCmds).then(d => { M.last[actorId] = Object.assign(M.last[actorId] || {}, { live: d ? (d.ok ? 'committed' : (d.error || 'rejected')) : 'no-response', liveCmds: liveCmds.map(c => c.tool) }); }).catch(() => {});
      }
      M.memory[actorId] = { lastThought: thought, lastSpeech: speech, lastIntent: program ? program.intent : null, lastResult: r && r.ok ? 'ok' : (r && r.code) || 'none' };
      M.last[actorId] = Object.assign(M.last[actorId] || {}, { thought, speech, program, result: r, mode: 'llm', ms: M.lastMs, model: data.model || (data.meta && data.meta.model) || 'llm', state: 'idle', kind, priority, seq, live });
      note(actorId, 'llm', (thought || '(no thought)') + (speech ? ' — "' + speech + '"' : '') + ' → ' + (program ? program.intent + ' [' + program.steps.map(s => s.op).join('>') + ']' : 'no program') + ' · ' + M.lastMs + 'ms' + (r && r.ok ? '' : ' (rejected: ' + (r && r.code || '?') + ')'), r && r.ok ? 'llm' : 'warn');
      return { ok: true, mode: 'llm', thought, speech, program, result: r, ms: M.lastMs, liveTurn: data.liveTurn || null };
    } catch (e) {
      M.errors++;
      const em = String(e && e.message || e);
      M.last[actorId] = Object.assign(M.last[actorId] || {}, { mode: 'llm', error: em, state: 'error' });
      note(actorId, 'llm', 'error: ' + em, 'bad');
      return { ok: false, code: 'llm_error', error: em };
    } finally { M.busy[actorId] = false; M.sched.inFlight = Math.max(0, M.sched.inFlight - 1); if (M.sched.dirty[actorId] && !M.paused) { M.sched.dirty[actorId] = false; wake(actorId, 3, 'after_action', 'dirty percepts'); } if (M.consoleOpen) paintConsole(); }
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
  function pause(on) { M.paused = on == null ? !M.paused : !!on; note('system', M.mode, M.paused ? 'Minds paused — the body keeps its reflexes and idle life.' : 'Minds resumed.', M.paused ? 'warn' : ''); paintConsole(); return M.paused; }
  function resetMinds() { resetAllMinds(); note('system', M.mode, 'Minds reset: plans, percepts, memory and inspector cleared.', ''); paintConsole(); return true; }
  function setMode(mode) {
    if (!['offline', 'mock', 'llm'].includes(mode)) return false;
    M.mode = mode; M.paused = false;
    const stage = stageApi();
    if (stage && stage.simSetBrainMode) stage.simSetBrainMode(mode);
    if (mode === 'offline') { M.busy = {}; }
    resetAllMinds();
    note('system', mode, mode === 'offline' ? 'Minds off — the body runs its offline routine.' : mode === 'mock' ? 'Mock minds on — local deterministic planner drives the body.' : 'LLM minds on — DeepSeek plans through POST /api/mind.', mode === 'offline' ? '' : mode);
    paintConsole();
    return true;
  }
  function tick() {
    const stage = stageApi(); const sim = stage && stage.sim && stage.sim();
    if (!sim) return;
    if (stage.simBrainMode && stage.simBrainMode() !== M.mode) stage.simSetBrainMode(M.mode);
    if (M.mode === 'offline' || M.paused) return;
    detectWakeups();
    const now = Date.now();
    for (const id of M.actors) {
      if (M.busy[id] || M.sched.queue[id]) continue;
      const idleFor = now - (M.lastAt[id] || 0);
      const thinkEvery = M.mode === 'mock' ? M.mockDelayMs : M.thinkMs;
      const ap = M.last[id] && M.last[id].waitingOn;
      if (ap) continue;                                  // plan still running; detectWakeups will wake on finish (P2)
      if (idleFor >= thinkEvery) wake(id, 5, 'think', 'periodic');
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
    root.__egMind = { state: () => ({ mode: M.mode, paused: M.paused, actors: M.actors.slice(), calls: M.calls, errors: M.errors, lastMs: M.lastMs, since: { ...M.since }, last: M.last, log: M.log.slice(0, 12), consoleOpen: M.consoleOpen, queue: { ...M.sched.queue } }) };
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
      <div class="eg-mind-ctrls"><button type="button" data-mind-ctl="pause" id="eg-mind-pause">Pause minds</button><button type="button" data-mind-ctl="wakeall">Wake all</button><button type="button" data-mind-ctl="reset">Reset minds</button></div>
      <div class="eg-mind-status" id="eg-mind-status"></div>
      <div class="eg-mind-actors" id="eg-mind-actors"></div>
      <div class="eg-mind-log" id="eg-mind-log"></div>
      <footer class="eg-mind-foot">The body only executes directives; reflexes still fire locally. LLM calls go to <code>POST /api/mind</code>.</footer>`;
    document.body.appendChild(panel);
    panel.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-mind-mode]');
      if (b) { setMode(b.dataset.mindMode); return; }
      const a = e.target.closest && e.target.closest('[data-mind-think]');
      if (a) { const id = a.dataset.mindThink; M.lastAt[id] = 0; think(id, { force: true, mode: M.mode === 'offline' ? 'mock' : M.mode, priority: 0, kind: 'give_thought' }).catch(() => {}); return; }
      const c = e.target.closest && e.target.closest('[data-mind-ctl]');
      if (c) {
        const ctl = c.dataset.mindCtl;
        if (ctl === 'pause') pause();
        else if (ctl === 'wakeall') { pause(false); wakeAll(5); }
        else if (ctl === 'reset') { resetMinds(); if (root.EGTavernStage && root.EGTavernStage.resetScene) { try { root.EGTavernStage.resetScene(); } catch { /* ignore */ } } }
      }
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
    const pb = document.getElementById('eg-mind-pause'); if (pb) { pb.textContent = M.paused ? 'Resume minds' : 'Pause minds'; pb.classList.toggle('on', M.paused); }
    const stage = stageApi(); const sim = stage && stage.sim && stage.sim();
    document.getElementById('eg-mind-status').innerHTML = sim
      ? `body mode <b>${(stage.simBrainMode && stage.simBrainMode()) || '?'}</b> · calls <b>${M.calls}</b> · errors <b>${M.errors}</b> · last <b>${M.lastMs || 0}ms</b> · fps <b>${stage.debug ? stage.debug().fps : '?'}</b>`
      : 'Living sim is not mounted yet — open the tavern (or the Animation Lab).';
    const acts = document.getElementById('eg-mind-actors');
    acts.innerHTML = M.actors.map(id => {
      const l = M.last[id]; const does = l && l.thought ? l.thought : '—';
      const prog = l && l.program ? l.program.steps.map(s => s.op + (s.anchor ? ':' + s.anchor : s.action ? ':' + s.action : s.actor ? ':' + s.actor : '')).join(' › ') : '—';
      const res = l && l.result ? (l.result.ok ? 'plan ' + (l.result.planId || 'ok') : 'rejected ' + (l.result.code || '?')) : '';
      const st = l && l.state ? l.state : (M.busy[id] ? 'thinking' : (M.sched.queue[id] ? 'queued' : (M.paused ? 'paused' : 'idle')));
      return `<div class="eg-mind-actor"><div class="eg-mind-actor-head"><b>${id}</b><span>${esc(l && l.mode || M.mode)} · ${esc(st)}</span>${res ? `<em class="${l.result.ok ? 'ok' : 'bad'}">${esc(res)}</em>` : ''}<button type="button" data-mind-think="${id}">Think now</button></div><p class="eg-mind-thought">${esc(does)}</p><p class="eg-mind-prog">${esc(prog)}</p></div>`;
    }).join('');
    const log = document.getElementById('eg-mind-log');
    log.innerHTML = M.log.map(e => `<div class="eg-mind-line ${esc(e.tone || '')}"><span>${esc(e.at)} · ${esc(e.actor)} · ${esc(e.mode)}</span>${esc(e.text)}</div>`).join('') || '<p class="eg-mind-empty">No mind decisions yet.</p>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  root.EGMind = {
    mockDecide, sanitizeProgram, PERSONA, LINES,
    setMode, think, start, pause, wake, wakeAll, resetMinds,
    on: () => setMode('mock'),
    state: () => ({ mode: M.mode, paused: M.paused, actors: M.actors.slice(), calls: M.calls, errors: M.errors, lastMs: M.lastMs, last: M.last, log: M.log.slice(0, 20), since: { ...M.since }, queue: { ...M.sched.queue }, inFlight: M.sched.inFlight, callsLastMin: M.sched.callTimes.filter(t => Date.now() - t < 60000).length }),
    log: () => M.log.slice(),
    openConsole: on => { M.consoleOpen = !!on; paintConsole(); },
    _state: M
  };
  start();
})(typeof globalThis !== 'undefined' ? globalThis : this);
