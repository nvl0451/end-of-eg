// M2 Living Adapter: bridges kernel turns (view / visualCues / dialogue / scenes) into the 60 fps living body.
// - syncView(view): presence + body adjustments for the current location (no utility decisions; body stays in own brainMode).
// - applyCue(cue): FIRE/BLACKOUT/CHANDELIER_FALL/BRAWL/MUSIC/SCENE_FRAME/DIRECT_BEAT/VENUE/ATTACK/SAY -> stimuli, overlays, scene scripts.
// - collectDigest(): compact body digest sent with POST /api/turn (merged into SceneDigest for the Director).
// - saveCheckpoint(sessionId) / restoreCheckpoint(cp): sceneCheckpoint through /api/live/checkpoint + /api/resume.
(function (root) {
  'use strict';
  const A = { view: null, activeScene: null, scenes: {}, beats: [], applied: 0, bannerEl: null, lastCueAt: 0, checkpointAt: 0, speakerTurns: {}, seenEvents: {}, overlayActions: null };

  function stage() { return root.EGTavernStage || null; }
  function sim() { const st = stage(); try { return st && st.sim ? st.sim() : null; } catch { return null; } }
  function inTavern() { const st = stage(); try { const d = st && st.debug ? st.debug() : null; return !!(d && d.game && d.game.tavern); } catch { return false; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function note(text, tone) {
    try { const wrap = document.getElementById('stage-wrap'); if (!wrap) return; let el = document.getElementById('eg-adapter-note'); if (!el) { el = document.createElement('div'); el.id = 'eg-adapter-note'; el.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:82;padding:7px 14px;border-radius:999px;border:1px solid rgba(236,231,218,.25);background:rgba(8,12,14,.86);color:#f0e6cc;font:12px system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .25s;max-width:78vw;text-align:center;'; document.body.appendChild(el); } el.textContent = String(text || '').slice(0, 160); el.style.opacity = '1'; el.style.borderColor = tone === 'bad' ? 'rgba(217,122,122,.6)' : 'rgba(236,231,218,.25)'; clearTimeout(A._noteT); A._noteT = setTimeout(() => { el.style.opacity = '0'; }, 2400); } catch { /* ignore */ }
  }
  function banner(text) {
    try {
      if (!A.bannerEl) { A.bannerEl = document.createElement('div'); A.bannerEl.id = 'eg-scene-banner'; A.bannerEl.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:81;padding:6px 16px;border-radius:999px;border:1px solid rgba(217,186,133,.55);background:rgba(8,12,14,.9);color:#f2e7cc;font:600 13px Georgia,serif;letter-spacing:.04em;pointer-events:none;'; document.body.appendChild(A.bannerEl); }
      A.bannerEl.textContent = String(text || '').slice(0, 120); A.bannerEl.style.display = text ? 'block' : 'none';
    } catch { /* ignore */ }
  }

  // ---------------------------------------------------------------- presence & view sync
  function syncView(view) {
    A.view = view || null;
    if (!view || !inTavern()) return;
    const s = sim(); if (!s || !s.setActorActive) return;
    const playerLoc = view.player && view.player.location;
    const chars = view.characters || [];
    for (const c of chars) {
      if (!c || !s.actors || !s.actors.get(c.id)) continue;
      const present = c.status === 'alive' && c.location === playerLoc && !c.hidden;
      try { s.setActorActive(c.id, !!present); } catch { /* ignore */ }
      try {
        const hpPct = (c.hp != null && c.maxHp) ? Math.max(0, Math.min(1, c.hp / c.maxHp)) : 1;
        // time-of-day mood curve: night lowers energy and raises baseline fear; bad lighting adds startle tension
        const vis = view.visual || {};
        const night = vis.timeOfDay === 'night' || vis.timeOfDay === 'dusk';
        const ambient = vis.lighting != null && Number.isFinite(Number(vis.lighting.ambient)) ? Number(vis.lighting.ambient) : 1;
        const dark = ambient < 0.5;
        const baseFear = c.affect && typeof c.affect.fear === 'number' ? Math.max(0, Math.min(1, c.affect.fear)) : 0;
        const mood = {
          fear: Math.max(0, Math.min(1, baseFear + (night ? 0.06 : 0) + (dark ? 0.08 : 0))),
          energy: Math.max(0.12, Math.min(1, 0.25 + 0.75 * hpPct - (night ? 0.15 : 0))),
          pain: Math.max(0, Math.min(0.8, (1 - hpPct) * 0.8))
        };
        if (root.EGTavernStage.simSetBodyMood) root.EGTavernStage.simSetBodyMood(c.id, mood);
      } catch { /* ignore */ }
    }
  }

  // ---------------------------------------------------------------- scene scripts (M5: OPEN_SCENE roles/positions -> body)
  const SCENE_ANCHORS = {
    feast: ['tableA_side', 'tableB_side', 'tableA_front', 'tableB_front', 'bar_front_1', 'hearth_1'],
    trial: ['tableA_side', 'tableB_side', 'tableA_front', 'bar_front_1', 'hearth_1'],
    duel: ['tableA_side', 'tableB_side', 'hearth_1'],
    interrogation: ['tableA_front', 'tableA_side', 'hearth_1']
  };
  function openScene(cue) {
    const sceneId = String(cue.sceneId || 'scene');
    const participants = Array.isArray(cue.participants) ? cue.participants : [];
    const roles = cue.roles && typeof cue.roles === 'object' ? cue.roles : {};
    const params = cue.params && typeof cue.params === 'object' ? cue.params : {};
    const loc = cue.location || (A.view && A.view.player && A.view.player.location) || (inTavern() ? 'tavern' : null);
    A.activeScene = { sceneId, location: loc, participants, roles, params, openedTurn: A.view ? A.view.turn : 0 };
    A.scenes[sceneId] = A.activeScene;
    const label = sceneId.replace(/_/g, ' ');
    banner(label.toUpperCase() + (loc && loc !== 'tavern' ? ' · ' + loc.replace(/_/g, ' ') : ''));
    note('A scene opens: ' + label);
    // send role percepts + a staged move to the body (if the scene is in the tavern and the body is mounted)
    const s = sim(); if (!s || !inTavern()) return;
    const anchorList = SCENE_ANCHORS[sceneId] || ['tableA_side', 'tableB_side', 'hearth_1'];
    let slot = 0;
    for (const id of participants) {
      if (id === 'player') continue;
      if (!s.actors || !s.actors.get(id)) continue;
      const role = roles[id] || 'participant';
      try {
        s.stimulus({ type: 'percept', text: 'A ' + label + ' has begun. Your part is: ' + role + '.', data: { sceneId, role }, salience: 0.75 });
      } catch { /* ignore */ }
      const pos = params.positions && params.positions[id];
      let anchor = null;
      if (pos && s.observeForMind) { try { const obs = s.observeForMind(id, 1e9); if (obs && obs.scene && obs.scene.anchors && obs.scene.anchors.includes(pos)) anchor = pos; } catch { /* ignore */ } }
      if (!anchor) anchor = anchorList[slot % anchorList.length];
      slot++;
      const steps = [{ op: 'go_to', anchor }];
      const act = sceneId === 'duel' ? 'guard' : sceneId === 'feast' ? 'sit_talk' : sceneId === 'trial' ? 'stand' : 'talk';
      const avail = s.observeForMind ? (() => { try { return (s.observeForMind(id, 1e9) || {}).availableActions || []; } catch { return []; } })() : [];
      const chosen = avail.includes(act) ? act : (avail.includes('talk') ? 'talk' : null);
      if (chosen) steps.push({ op: 'act', action: chosen, dur: 2.0 });
      steps.push({ op: 'wait', dur: 3.2 });
      try { if (root.EGTavernStage.simPerform) root.EGTavernStage.simPerform(id, { intent: 'scene:' + label + ' (' + role + ')', priority: 4, ttl: 26, steps }, {}); } catch { /* ignore */ }
    }
  }
  function closeScene(cue) {
    const id = String(cue.sceneId || (A.activeScene && A.activeScene.sceneId) || '');
    if (A.activeScene && A.activeScene.sceneId === id) A.activeScene = null;
    delete A.scenes[id];
    banner('');
    note('Scene closes' + (cue.outcome ? ': ' + cue.outcome : ''));
  }
  const BEAT_ACTIONS = {
    toast: 'cheer', raise_cups: 'cheer', drink: 'drink', laugh: 'laugh', applause: 'clap', clap: 'clap',
    guards_enter: 'stand', stand: 'stand', sit: 'sit', bow: 'bow', nod: 'nod', music: 'play_lute', dance: 'dance'
  };
  function directBeat(cue) {
    const beat = String(cue.beat || '');
    const participants = Array.isArray(cue.participants) ? cue.participants : (A.activeScene ? A.activeScene.participants : []);
    const key = beat.toLowerCase().replace(/[^a-z_]+/g, '_');
    let action = BEAT_ACTIONS[key] || null;
    if (!action) { for (const k of Object.keys(BEAT_ACTIONS)) if (key.includes(k)) { action = BEAT_ACTIONS[k]; break; } }
    if (!action && /blackout|lights?|dark/.test(key)) action = null;
    note('[' + (cue.sceneId || 'scene') + '] ' + beat);
    A.beats.push({ beat, sceneId: cue.sceneId || null, at: Date.now() });
    if (A.beats.length > 24) A.beats.shift();
    const st = stage();
    for (const id of participants) {
      if (id === 'player') continue;
      if (key.includes('blackout') || /lights?_?out|dark/.test(key)) { try { const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'percept', text: 'The lights go out.', data: { beat }, salience: 0.8 }); } catch { /* ignore */ } continue; }
      if (key.includes('guards') || key.includes('enter')) { try { const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'percept', text: 'Guards enter the room.', data: { beat }, salience: 0.85 }); } catch { /* ignore */ } continue; }
      if (action && st && st.simPlayOverlay) { try { st.simPlayOverlay(id, action, 1.8); } catch { /* ignore */ } }
      try { const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'percept', text: 'The room stirs: ' + beat + '.', data: { beat }, salience: 0.5 }); } catch { /* ignore */ }
    }
  }

  // ---------------------------------------------------------------- cue bridge
  function applyCue(c) {
    if (!c || typeof c !== 'object') return;
    const type = String(c.type || '').toUpperCase();
    A.applied++; A.lastCueAt = Date.now();
    try {
      const st = stage();
      if (type === 'FIRE' || type === 'FIRE_STARTS') {
        const loc = c.location || (A.view && A.view.player && A.view.player.location);
        if (loc === 'tavern' && inTavern() && st && st.startFire) st.startFire();
        else note('Fire breaks out at ' + String(loc || 'the village').replace(/_/g, ' '), 'bad');
      } else if (type === 'BLACKOUT') {
        if (inTavern() && st && st.setFx) st.setFx({ ambient: 0.12, lamps: 0.05, hearth: 0.05, moon: 0.2, grade: 'ash' });
        const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'percept', text: 'Every light gutters out; darkness swallows the room.', data: { cue: 'blackout' }, salience: 0.8 });
        note('The lights go out', 'bad');
      } else if (type === 'CHANDELIER_FALL') {
        if (inTavern() && st && st.dropChandelier) st.dropChandelier();
        const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'chandelier_fall' });
      } else if (type === 'BRAWL') {
        const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'percept', text: 'A brawl bursts across the room!', data: { cue: 'brawl' }, salience: 0.9 });
        if (inTavern() && st && st.shape) { /* noop */ }
        note('A brawl bursts out', 'bad');
      } else if (type === 'MUSIC') {
        const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'percept', text: 'Music strikes up in the room.', data: { cue: 'music' }, salience: 0.35 });
      } else if (type === 'SCENE_FRAME') {
        if (c.open) openScene(c); else closeScene(c);
      } else if (type === 'DIRECT_BEAT') { directBeat(c); }
      else if (type === 'VENUE') {
        note('The venue changes: ' + String(c.venue || '').replace(/_/g, ' '));
        if (inTavern() && st && st.setVenue) { try { st.setVenue(c.venue === 'fight_club' ? 'fight_club' : 'tavern'); } catch { /* ignore */ } }
      } else if (type === 'ATTACK' || type === 'STRIKE') {
        const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'impact', intensity: 0.4 });
      } else if (type === 'NPC_ARRIVE' || type === 'PATROL_ARRIVE') {
        const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'percept', text: c.type === 'PATROL_ARRIVE' ? 'Boots and lanterns: a patrol arrives.' : 'A newcomer steps in from the night.', data: { cue: type }, salience: 0.6 });
      } else if (type === 'SAY' || type === 'SPEECH' || type === 'LIVE_SAY') {
        const s = sim(); const actor = c.actor || c.speaker || c.id;
        if (s && s.stimulus) { s.stimulus({ type: 'say', actor, text: c.text || c.line || '' }); }
        if (inTavern() && actor && st && st.simPlayOverlay) { const now = Date.now(); if (!A.speakerTurns[actor] || now - A.speakerTurns[actor] > 1200) { A.speakerTurns[actor] = now; try { st.simPlayOverlay(actor, 'talk', 1.4); } catch { /* ignore */ } } }
      } else if (type === 'OMEN') {
        // M6 #26: omen visual channel - the lamplight gutters, moonlight leans in, everyone feels the cold spot
        const prev = (root.EGLivingAdapter && root.EGLivingAdapter._state && root.EGLivingAdapter._state.view && root.EGLivingAdapter._state.view.visual) || {};
        const l = prev.lighting || {};
        if (inTavern() && st && st.setFx) { try { st.setFx({ ambient: 0.4, lamps: 0.45, hearth: 0.65, moon: 0.95, grade: 'cold' }); } catch { /* ignore */ } }
        const s = sim(); if (s && s.stimulus) { try { s.stimulus({ type: 'percept', text: 'The lamplight gutters and leans away; a cold spot lingers at ' + String(c.place || 'the scene') + '.', data: { cue: 'omen', event: 'omen' }, salience: 0.9 }); } catch { /* ignore */ } }
        if (inTavern() && st && st.setFx) {
          const t = setTimeout(() => { try { st.setFx({ ambient: l.ambient != null ? l.ambient : 1, lamps: l.lamps != null ? l.lamps : 1, hearth: l.hearth != null ? l.hearth : 1, moon: l.moon != null ? l.moon : 0.35, grade: prev.colorGrade || 'neutral' }); } catch { /* ignore */ } }, 1500);
          if (t && t.unref) t.unref();
        }
      } else if (type === 'GATE') {
        const s = sim(); if (s && s.stimulus) s.stimulus({ type: 'percept', text: c.opened ? 'The ward opens with a whisper of cold air.' : 'The ward shudders shut.', data: { cue: 'gate' }, salience: 0.55 });
      }
    } catch (e) { /* the adapter must never break a turn */ }
  }

  // ---------------------------------------------------------------- turn reactions (M2/M3 polish: kernel speech & deeds reach the body and live minds)
  function overlayActions() {
    if (A.overlayActions) return A.overlayActions;
    const set = new Set(['talk', 'nod', 'shrug', 'think', 'idle_look', 'stand', 'sit', 'cheer', 'clap', 'drink', 'laugh', 'bow']);
    try { const st = stage(); const list = st && st.describeActions ? st.describeActions() : []; if (list && list.length) { const avail = new Set(list.map(d => d.id)); A.overlayActions = new Set([...set].filter(a => avail.has(a))); return A.overlayActions; } } catch { /* ignore */ }
    A.overlayActions = set; return set;
  }
  function safeOverlay(id, action, dur) {
    try {
      const st = stage(); if (!st || !st.simPlayOverlay) return false;
      const okSet = overlayActions();
      const act = okSet.has(action) ? action : (okSet.has('idle_look') ? 'idle_look' : (okSet.has('talk') ? 'talk' : null));
      if (!act) return false;
      return st.simPlayOverlay(id, act, dur || 1.5);
    } catch { return false; }
  }
  function speakBody(actor, text, target, volume) {
    if (!actor || !text) return;
    const s = sim();
    if (s && s.stimulus) { try { s.stimulus({ type: 'say', actor, text, target: target || undefined, volume: volume || 'public' }); } catch { /* ignore */ } }
    if (inTavern()) { const now = Date.now(); if (!A.speakerTurns[actor] || now - A.speakerTurns[actor] > 900) { A.speakerTurns[actor] = now; safeOverlay(actor, 'talk', 1.6); } }
  }
  function presentNpcs() {
    const s = sim(); const out = [];
    if (!s || !s.actors) return out;
    for (const [id, a] of s.actors) if (a && a.active && !a.outside && !a.dead) out.push(id);
    return out;
  }
  function perceptAll(text, data, salience) {
    const s = sim(); if (!s || !s.stimulus) return;
    try { s.stimulus({ type: 'percept', text, data: data || {}, salience: salience == null ? 0.65 : salience }); } catch { /* ignore */ }
  }
  function reactEvent(e) {
    if (!e || typeof e !== 'object') return;
    const id = e.id || (e.type + ':' + (e.actor || ''));
    if (id && A.seenEvents[id]) return;
    if (id) { A.seenEvents[id] = Date.now(); if (Object.keys(A.seenEvents).length > 200) { const keys = Object.keys(A.seenEvents).sort((a, b) => A.seenEvents[a] - A.seenEvents[b]).slice(0, 80); for (const k of keys) delete A.seenEvents[k]; } }
    const type = String(e.type || '').toUpperCase(); const actor = e.actor; const p = e.payload || {};
    switch (type) {
      case 'ACCUSE':
        if (actor === 'player') { perceptAll('You are accused before the whole room!', { event: 'accuse', target: p.target || (e.targets || [])[0] }, 0.85); presentNpcs().forEach(n => safeOverlay(n, 'talk', 1.4)); }
        break;
      case 'ARREST':
        perceptAll('Hands seize ' + (p.target || 'someone') + '!', { event: 'arrest' }, 0.85); presentNpcs().forEach(n => safeOverlay(n, 'shrug', 1.4));
        if (A.view) syncView(A.view);
        break;
      case 'WITNESS_SPEAKS': case 'SOURCE_SPEAKS': case 'CONFESSION': case 'TRUTH':
        if ((type === 'CONFESSION' || type === 'TRUTH') && p.text) { presentNpcs().forEach(n => safeOverlay(n, 'nod', 1.6)); perceptAll('A confession hangs in the air: ' + String(p.text).slice(0, 90), { event: 'confession' }, 0.9); }
        else { speakBody(actor, p.text || e.text || '', null, 'public'); presentNpcs().forEach(n => { if (n !== actor) safeOverlay(n, 'idle_look', 1.4); }); }
        break;
      case 'CLEARED':
        perceptAll((p.name || actor) + ' is cleared of the whispers against them.', { event: 'cleared' }, 0.5); break;
      case 'OMEN_READ':
        applyCue({ type: 'OMEN', place: p.place, fragment: p.fragment });
        perceptAll('The candle flame leans away from nothing; a cold spot lingers at ' + (p.place || 'the scene') + '.', { event: 'omen' }, 0.8);
        note('You read the omen: ' + String(p.fragment || '').slice(0, 90)); break;
      case 'CLUE_DESTROYED':
        perceptAll('Something burns to ash in the fire!', { event: 'clue_destroyed', clueId: p.clueId || null }, 0.8); break;
      case 'ATTACK': case 'STRIKE': case 'DUEL_ROUND': case 'DUEL_START':
        { const s = sim(); if (s && s.stimulus) { try { s.stimulus({ type: 'impact', intensity: 0.45 }); } catch { /* ignore */ } } presentNpcs().forEach(n => safeOverlay(n, 'idle_look', 1.2)); }
        break;
      case 'LIVE_SAY':
        if (p.text || e.text) speakBody(actor, p.text || e.text, p.target || null, p.volume || 'public');
        break;
      case 'TRIGGERED_EVENT':
        if (p.text) note(String(p.text).slice(0, 120)); break;
      default:
        // live beats committed with several tools arrive as LIVE_<TOOL,TOOL> - any live speech still reaches the body
        if (type.startsWith('LIVE_') && (p.text || e.text)) speakBody(actor, p.text || e.text, p.target || null, p.volume || 'public');
        break;
    }
  }
  function reactTurn(res) {
    if (!res || typeof res !== 'object') return;
    if (res.view) A.view = res.view;
    try {
      const loc = A.view && A.view.player && A.view.player.location;
      if (loc === 'tavern') {
        for (const d of (res.dialogue || [])) if (d && d.text && d.id && d.id !== 'player') speakBody(d.id, d.text, d.target || null, d.volume || 'public');
        for (const e of (res.events || [])) reactEvent(e);
        for (const e of (res.liveEvents || [])) reactEvent(e);
        if (res.view) syncView(res.view);
      }
    } catch { /* best effort */ }
  }

  // ---------------------------------------------------------------- digest + checkpoint
  function collectDigest() {
    try {
      const st = stage(); const s = sim();
      const d = st && st.simDigest ? st.simDigest() : null;
      if (!d && !A.view) return null;
      const body = {
        digestVersion: 1, t: d ? +d.time : undefined, venue: (d && d.venue) || (A.view && A.view.scene && A.view.scene.venue) || 'tavern',
        fire: d && d.fire ? { active: !!d.fire.active, level: d.fire.level, smoke: d.fire.smoke, burning: (d.fire.burning || []).slice(0, 8), burnt: (d.fire.burnt || []).slice(0, 8) } : null,
        actors: d && Array.isArray(d.actors) ? d.actors.slice(0, 6).map(a => ({ id: a.id, present: a.present != null ? a.present : a.active, zone: a.zone || null, activity: a.activity || '', state: a.state || 'ok', intent: a.intent || null, fear: a.fear != null ? a.fear : 0 })) : [],
        notable: (d && d.notable || []).slice(-6).map(n => ({ type: n.type || n.kind || 'note', actor: n.actor || null, id: n.id || null, summary: n.text || n.summary || '' })),
        liveBeats: (A.beats || []).slice(-4).map(b => ({ actor: 'director', summary: 'beat: ' + b.beat })),
        activeScene: A.activeScene ? { sceneId: A.activeScene.sceneId, location: A.activeScene.location, participants: A.activeScene.participants, roles: A.activeScene.roles } : null
      };
      return body;
    } catch { return null; }
  }
  async function saveCheckpoint(sessionId) {
    try {
      if (!sessionId || !root.EGTavernStage || !root.EGTavernStage.simCheckpoint) return false;
      const now = Date.now(); if (now - A.checkpointAt < 1800) return false;
      const cp = root.EGTavernStage.simCheckpoint(); if (!cp) return false;
      A.checkpointAt = now;
      const res = await fetch('/api/live/checkpoint', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId, turn: A.view ? A.view.turn : 0, sceneCheckpoint: cp }) });
      return res.ok;
    } catch { return false; }
  }
  function restoreCheckpoint(cp) {
    try { if (!cp || !root.EGTavernStage || !root.EGTavernStage.simApplyCheckpoint) return false; return !!root.EGTavernStage.simApplyCheckpoint(cp); } catch { return false; }
  }
  async function liveCommit(sessionId, actorId, beatId, commands) {
    try {
      if (!sessionId) return null;
      const res = await fetch('/api/live/commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId, actorId, beatId, commands }) });
      const data = await res.json().catch(() => null);
      if (data && data.ok) { for (const c of (data.cues || [])) applyCue(c); }
      return data;
    } catch { return null; }
  }

  root.EGLivingAdapter = { syncView, applyCue, collectDigest, saveCheckpoint, restoreCheckpoint, liveCommit, openScene, closeScene, directBeat, reactTurn, reactEvent, speakBody, _state: A };
})(typeof globalThis !== 'undefined' ? globalThis : this);
