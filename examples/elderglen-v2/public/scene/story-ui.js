// Elderglen v2 — Story Mode UI (browser). Renders EGStoryPlay sessions over the live Ink Studio stage.
// Vanilla DOM, no build step: loaded by public/app.js on demand (story-core.js → story-runtime.js → story-play.js → this).
(function (root) {
  'use strict';
  const GP = root.EGStoryPlay;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);
  const capFirst = s => { s = String(s || ''); return s ? s[0].toUpperCase() + s.slice(1) : s; };
  const isPhone = () => !!(window.matchMedia && window.matchMedia('(max-width: 760px)').matches);
  function sfx(name, opts) { try { const A = window.EGSfx; if (A && typeof A.play === 'function') A.play(name, opts); } catch (e) { /* ignore */ } }

  const GATE_SHORT = {
    offering: 'Bring night-blooming herbs', invite: 'Earn Elyra\'s trust', stealth: 'Slip in unseen (Stealth)',
    night: 'Come after dusk', token: 'Show a rowan twig', report: 'Show the captain a lead',
    lady_invite: 'Earn the Lady\'s invite', service: 'Swear the Lord a favour', summons: 'The Lord summons you',
    disguise: 'Wear a spy\'s cloak (Stealth)'
  };
  const U = { S: null, stageToken: 0, endingShown: false, npc: null, cb: false, feedOpen: false, toastTimer: 0, dialog: [], dialogOpen: false };

  function loadCss() {
    if (document.querySelector('link[data-story-css]')) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/scene/story-mode.css'; l.dataset.storyCss = '1';
    document.head.appendChild(l);
  }

  function ensureDom() {
    if ($('story-ui')) return;
    const wrap = document.createElement('div'); wrap.id = 'story-ui'; wrap.className = 'hidden';
    wrap.innerHTML = `
      <header class="st-top">
        <div class="st-brand"><b>Elderglen</b><span class="st-brand-sub">Story Mode</span></div>
        <div class="st-stats">
          <span class="st-chip st-seed">Seed <b id="st-seed"></b></span>
          <span class="st-chip">Turn <b id="st-turn"></b></span>
          <span class="st-chip">Coins <b id="st-coins"></b></span>
          <span class="st-chip st-heat">Heat <b id="st-heat"></b></span>
          <span class="st-chip st-time" id="st-time"></span>
        </div>
        <div class="st-top-actions">
          <button class="hbtn" type="button" data-act="toggle-feed" id="st-btn-story">Story</button>
          <button class="hbtn" type="button" data-act="open-cb">Casebook <kbd>J</kbd></button>
          <button class="hbtn" type="button" data-act="menu">Menu</button>
        </div>
      </header>
      <div class="st-loc-banner"><span class="st-k">Elderglen</span><h2 id="st-loc-name"></h2><p id="st-loc-desc"></p></div>
      <aside class="st-feed-panel" id="st-feed">
        <div class="st-feed-head"><h3>Chronicle</h3><span id="st-feed-sub"></span></div>
        <div class="st-feed-list" id="st-feed-list"></div>
      </aside>
      <div class="st-tray">
        <div id="st-gate-row"></div>
        <div class="st-row" id="st-travel"></div>
        <div class="st-row st-wrap" id="st-actions"></div>
        <div class="st-row" id="st-people"></div>
      </div>
      <div class="st-modal hidden" id="st-npc"></div>
      <div class="st-modal hidden" id="st-casebook"></div>
      <div class="st-dialog hidden" id="st-dialog" data-act="dialog-next" role="button" tabindex="0" aria-live="polite"></div>
      <div class="st-toast" id="st-toast"></div>
      <div class="st-loading hidden" id="st-loading"><div class="st-spin"></div><p id="st-loading-text"></p><small>Unfolding the scene…</small></div>
      <div class="st-ending hidden" id="st-ending"></div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', onClick);
  }

  // ---------------------------------------------------------------- toasts & loading
  function toast(text, ms) {
    const el = $('st-toast'); if (!el) return;
    el.textContent = String(text || ''); el.classList.add('show');
    clearTimeout(U.toastTimer); U.toastTimer = setTimeout(() => el.classList.remove('show'), ms || 3400);
  }
  function showLoading(s) {
    const el = $('st-loading'); if (!el) return;
    $('st-loading-text').textContent = s && s.locName ? `Unfolding ${s.locName}…` : 'Unfolding the scene…';
    el.classList.remove('hidden');
  }
  function hideLoading() { const el = $('st-loading'); if (el) el.classList.add('hidden'); }

  // ---------------------------------------------------------------- start / restart
  function persist() {
    try { if (U.S) localStorage.setItem(GP.SAVE_KEY, GP.serialize(U.S.G)); } catch (e) { /* storage may be unavailable */ }
  }
  function enterGameUi() {
    const startEl = $('start-screen'), gameEl = $('game-screen');
    if (startEl) startEl.classList.add('hidden');
    if (gameEl) gameEl.classList.remove('hidden');
    document.body.classList.add('story-mode');
    $('story-ui').classList.remove('hidden');
    $('st-npc').classList.add('hidden'); $('st-casebook').classList.add('hidden'); $('st-ending').classList.add('hidden');
    U.endingShown = false; U.npc = null; U.cb = false; U.feedOpen = !isPhone();
    U.dialog = []; U.dialogOpen = false; const dlg = $('st-dialog'); if (dlg) dlg.classList.add('hidden');
  }
  function start(opts) {
    opts = opts || {};
    if (!GP) { toast('Story mode scripts are missing.'); return null; }
    loadCss(); ensureDom();
    const seed = Number(opts.seed) || 41001;
    U.S = GP.start(seed, { difficulty: opts.difficulty });
    enterGameUi();
    persist(); render(); syncStage();
    return U.S;
  }
  function resume() {
    if (!GP) return null;
    let save = null; try { save = localStorage.getItem(GP.SAVE_KEY); } catch (e) { /* ignore */ }
    if (!save) { toast('No saved story mode case found.'); return null; }
    loadCss(); ensureDom();
    U.S = GP.restore(save);
    enterGameUi();
    render(); syncStage();
    const s = U.S.snapshot();
    if (s.ending) showEnding(s.ending);
    else if (s.inside || s.loc !== 'tavern') { /* stage update handled by syncStage */ }
    return U.S;
  }
  function newCase(seed) {
    const difficulty = U.S && U.S.G && U.S.G.run ? U.S.G.run.difficulty : undefined;
    U.S = GP.start(seed, { difficulty });
    U.endingShown = false; U.npc = null; U.cb = false;
    $('st-ending').classList.add('hidden');
    persist(); render(); syncStage();
  }

  // ---------------------------------------------------------------- stage bridge
  async function syncStage() {
    const T = root.EGTavernStage; if (!T || typeof T.showLocation !== 'function' || !U.S) return;
    const s = U.S.snapshot();
    const token = ++U.stageToken;
    showLoading(s);
    const castIds = s.here.map(n => n.id).filter(id => GP.STAGE_CAST.includes(id));
    try { await T.showLocation(s.loc, castIds, s.space); } catch (e) { console.warn('[story] stage failed', e); }
    if (token !== U.stageToken) return;
    T.world()?.setDomainState?.(s.sitePhase,true,s.wardBroken);
    hideLoading();
  }

  // ---------------------------------------------------------------- actions
  function act(fn) {
    const seq0 = U.S.G.feedSeq || 0;
    const r = fn() || {};
    if (r && r.ok === false && r.text) toast(r.text);
    else if (r && r.already && r.text) toast(r.text);
    const dirty = U.S.takeStageDirty();
    persist(); render();
    if (dirty) syncStage();
    const s = U.S.snapshot();
    // fresh villager lines become visual-novel dialogue cards (skip lines of the NPC whose sheet is already open)
    const fresh = U.S.G.feed.filter(f => (f.seq || 0) > seq0 && f.type === 'npc' && f.who && f.text && !f.calm && (!U.npc || f.who !== U.npc));
    for (const f of fresh) U.dialog.push({ who: f.who, name: f.name, text: f.text, topic: f.topic || null, tone: f.tone || null, witness: !!f.witness, confession: !!f.confession });
    if (fresh.length) showNextDialog();
    if (s.ending && !U.endingShown) { U.dialog = []; U.dialogOpen = false; const d = $('st-dialog'); if (d) d.classList.add('hidden'); showEnding(s.ending); }
    return r;
  }
  function showNextDialog() {
    const el = $('st-dialog'); if (!el) return;
    if (!U.dialog.length) { U.dialogOpen = false; el.classList.add('hidden'); return; }
    const d = U.dialog[0]; U.dialogOpen = true;
    const portrait = GP.portraitOf(d.who);
    const kicker = d.confession ? 'Confession' : d.witness ? 'Witness speaks' : (d.topic && GP.TOPIC_LABELS[d.topic]) || 'Says';
    el.className = 'st-dialog' + (d.tone ? ' st-tone-' + d.tone : '');
    el.innerHTML = (portrait ? `<img src="${esc(portrait)}" alt="" onerror="this.style.display='none'">` : '') +
      `<div class="st-dialog-txt"><span class="st-dialog-k">${esc(d.name || '')} · ${esc(kicker)}</span><p>${esc(d.text)}</p></div>` +
      `<button type="button" class="st-dialog-next" data-act="dialog-next">${U.dialog.length > 1 ? U.dialog.length + ' ▸' : 'Continue ▸'}</button>`;
    el.classList.remove('hidden');
  }
  function nextDialog() {
    if (!U.dialogOpen) return;
    U.dialog.shift();
    if (U.dialog.length) showNextDialog();
    else { U.dialogOpen = false; const el = $('st-dialog'); if (el) el.classList.add('hidden'); }
  }
  function toll() {
    try {
      if (window.EGSfx && !window.EGSfx.isEnabled()) return;
      const ctx=new AudioContext(), t=ctx.currentTime;
      for(const frequency of [98,196,293,408,521,783]){
        const osc=ctx.createOscillator(), gain=ctx.createGain();
        osc.frequency.value=frequency;
        gain.gain.setValueAtTime(.052,t);
        gain.gain.exponentialRampToValueAtTime(.0001,t+5);
        osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t+5);
      }
      setTimeout(()=>ctx.close(),5500);
    } catch { sfx('door'); }
  }
  function onClick(e) {
    const btn = e.target.closest && e.target.closest('[data-act]');
    if (!btn) {
      const m = e.target.closest && e.target.closest('.st-modal');
      if (m && e.target === m) { if (m.id === 'st-npc') closeNpc(); else if (m.id === 'st-casebook') closeCb(); }
      return;
    }
    if (btn.disabled) return;
    const a = btn.dataset.act;
    const id = btn.dataset.id, op = btn.dataset.op, arg = btn.dataset.arg;
    switch (a) {
      case 'travel': sfx('click'); { const r = act(() => U.S.travel(btn.dataset.loc)); if (r && r.ok) { U.npc = null; syncNpcModal(); } break; }
      case 'inspect':
        root.EGTavernStage?.labFocus(id);
        if (arg) toast(arg,4200);
        break;
      case 'site': {
        const r = act(() => U.S.intervene(id));
        if (r?.ok) {
          const s = U.S.snapshot();
          root.EGTavernStage?.world()?.setDomainState?.(s.sitePhase,false,s.wardBroken);
          root.EGTavernStage?.labFocus(s.space === 'forest' ? (s.sitePhase === 1 ? 'bell' : 'witness') : 'wide');
          if (s.space === 'forest' && s.sitePhase === 1) toll();
          else sfx('door');
        }
        break;
      }
      case 'search': sfx('click'); act(() => U.S.search()); break;
      case 'omen': sfx('click'); act(() => U.S.readOmen()); break;
      case 'enter': sfx('door'); act(() => U.S.enterInterior()); break;
      case 'leave': sfx('door'); act(() => U.S.leaveInterior()); break;
      case 'gate': sfx('click'); act(() => U.S.tryGate(btn.dataset.gate, btn.dataset.method)); break;
      case 'errand': sfx('click'); act(() => U.S.errand(btn.dataset.kind)); break;
      case 'npc': sfx('click'); U.npc = id; syncNpcModal(); renderNpc(); break;
      case 'close-npc': closeNpc(); break;
      case 'open-cb': sfx('click'); U.cb = true; $('st-casebook').classList.remove('hidden'); renderCasebook(); break;
      case 'close-cb': closeCb(); break;
      case 'toggle-feed': sfx('click'); U.feedOpen = !U.feedOpen; renderFeedShell(); break;
      case 'menu': sfx('back'); if (root.confirm('Leave the case and return to the title screen?')) location.reload(); break;
      case 'npc-op': sfx(op === 'accuse' ? 'confirm' : 'click'); npcOp(id, op, arg); break;
      case 'ending-same': newCase(U.S.G.run.seed); break;
      case 'ending-next': newCase((U.S.G.run.seed + 1) >>> 0); break;
      case 'ending-title': location.reload(); break;
      case 'dialog-next': nextDialog(); break;
      case 'scroll-cb-errands': { const el = $('st-cb-errands'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); break; }
      default: break;
    }
    if (a === 'travel' || a === 'enter' || a === 'leave') syncNpcModal();
  }
  function closeNpc() { U.npc = null; $('st-npc').classList.add('hidden'); }
  function closeCb() { U.cb = false; $('st-casebook').classList.add('hidden'); }
  function syncNpcModal() {
    if (!U.npc) { $('st-npc').classList.add('hidden'); return; }
    const s = U.S.snapshot();
    if (!s.here.some(n => n.id === U.npc)) { closeNpc(); return; }
    $('st-npc').classList.remove('hidden'); renderNpc();
  }
  function npcOp(id, op, arg) {
    let r;
    if (op === 'talk') r = act(() => U.S.talk(id, arg || undefined));
    else if (op === 'present') r = act(() => U.S.present(id, arg));
    else if (op === 'socialize') r = act(() => U.S.socialize(id));
    else if (op === 'favor') r = act(() => U.S.doFavor(id));
    else if (op === 'pay') r = act(() => U.S.pay(id, Number(arg) || 4));
    else if (op === 'threaten') r = act(() => U.S.threaten(id));
    else if (op === 'accuse') {
      if (!root.confirm('Accuse ' + (U.S.snapshot().here.find(n => n.id === id) || {}).name + ' before the whole village?')) return;
      r = act(() => U.S.accuse(id));
    }
    if (r && r.ok === false && r.text) toast(r.text, 4200);
    const s = U.S.snapshot();
    if (!s.here.some(n => n.id === id)) closeNpc();
  }

  // ---------------------------------------------------------------- render
  function render() {
    if (!U.S) return;
    const s = U.S.snapshot();
    $('st-seed').textContent = '#' + s.seed;
    $('st-turn').textContent = s.turn + ' / ' + s.maxTurns;
    $('st-coins').textContent = s.coins;
    $('st-heat').textContent = (Math.round(s.heat * 10) / 10).toFixed(1);
    $('st-time').innerHTML = (s.time === 'day' ? '☀ Day' : '☾ Night') + ' <b style="opacity:.55">· ' + esc(s.locName) + '</b>';
    const def = GP.LOC_BY_ID[s.loc] || {};
    $('st-loc-name').textContent = s.inside ? (def.innerName || s.spaceName) : s.locName;
    $('st-loc-desc').textContent = s.inside ? ('Inside — ' + s.locName) : (def.desc || '');
    renderFeedShell(); renderFeed(s);
    renderTray(s);
    if (U.npc) syncNpcModal(); else $('st-npc').classList.add('hidden');
    if (U.cb) renderCasebook();
  }
  function renderFeedShell() {
    const panel = $('st-feed'); if (!panel) return;
    panel.classList.toggle('hidden', !U.feedOpen);
    const btn = $('st-btn-story'); if (btn) btn.classList.toggle('on', U.feedOpen);
  }
  function renderFeed(s) {
    const list = $('st-feed-list'); if (!list) return;
    $('st-feed-sub').textContent = 'Turn ' + s.turn + ' · ' + (s.time === 'day' ? 'day' : 'night');
    const html = s.feed.map(f => {
      const meta = f.type === 'npc' ? ((f.name || '') + (f.topic ? ' · ' + (GP.TOPIC_LABELS[f.topic] || f.topic) : '')) : typeLabel(f.type) + ' · turn ' + f.turn;
      let body = esc(f.text);
      if (f.type === 'npc') body = `<span class="st-f-who">${esc(f.name || '')}</span>${esc(f.text)}`;
      else if (f.detail) body += `<span class="st-f-detail">${esc(f.detail)}</span>`;
      return `<div class="st-f st-f-${esc(f.type)}${f.tone ? ' st-tone-' + esc(f.tone) : ''}"><span class="st-f-meta">${esc(meta)}</span>${body}</div>`;
    }).join('');
    list.innerHTML = html;
    list.scrollTop = list.scrollHeight;
  }
  function typeLabel(t) {
    return ({ brief: 'Case', travel: 'Travel', search: 'Search', clue: 'Clue', sys: 'Note', npc: 'Villager', omen: 'Omen', time: 'Time', gate: 'Gate', gate_fail: 'Gate', prepare: 'Errand', ending: 'Ending' })[t] || t;
  }
  function renderTray(s) {
    const travel = $('st-travel');
    travel.innerHTML = '<span class="st-row-label">Go to</span>' + s.travel.map(t =>
      `<button type="button" class="st-pill${t.current ? ' st-on' : ''}${t.locked ? ' st-locked st-dim' : ''}" data-act="travel" data-loc="${esc(t.id)}" title="${esc(t.why || t.name)}"><span class="st-dot ${t.locked ? 'locked' : t.current ? 'open' : ''}"></span>${esc(t.name)}${t.innerOpen && !t.current ? ' <span class="st-sub">unlocked</span>' : ''}</button>`
    ).join('');

    // gate panel for the current location's locked interior
    const gateRow = $('st-gate-row');
    if (s.gate && !s.gate.open) {
      const hints = s.gate.methods.filter(m => !m.available && m.hint).map(m => m.hint);
      gateRow.innerHTML = `<div class="st-gate-panel"><span class="st-gate-title">The way into ${esc(s.gate.name)}:</span>` +
        s.gate.methods.map(m => `<button type="button" class="st-pill${m.available ? ' st-primary' : ' st-ghost st-dim'}" data-act="gate" data-gate="${esc(s.gate.id)}" data-method="${esc(m.id)}" title="${esc(m.hint || m.label)}">${esc(GATE_SHORT[m.id] || m.label)}</button>`).join('') +
        (hints.length ? `<p class="st-gate-hint">${hints.slice(0, 3).map(esc).join(' · ')}</p>` : '') + '</div>';
    } else if (s.gate && s.gate.open && !s.isInside) {
      gateRow.innerHTML = `<div class="st-gate-panel"><span class="st-gate-title">The way into ${esc(s.gate.name)} is open.</span></div>`;
    } else gateRow.innerHTML = '';

    const acts = [];
    if (!s.ending) {
      if(s.details.length){
        acts.push('<button type="button" class="st-pill" data-act="inspect" data-id="wide">Wide view</button>');
        for(const [id,label,detail] of s.details) acts.push('<button type="button" class="st-pill" data-act="inspect" data-id="'+esc(id)+'" data-arg="'+esc(detail)+'">'+esc(label)+'</button>');
        for(const a of s.siteActions) acts.push('<button type="button" class="st-pill st-primary" data-act="site" data-id="'+esc(a.id)+'">'+esc(a.label)+' <span class="st-sub">'+esc(a.cost)+'</span></button>');
      }
      const placeShort = s.inside ? (s.gate ? '' : (s.locName + ' — inside')) : s.locName;
      acts.push(`<button type="button" class="st-pill st-primary" data-act="search"${s.canSearch ? '' : ' disabled title="' + esc(s.searchHint) + '"'}>Search <span class="st-sub">1 turn</span></button>`);
      if (!s.canSearch && s.searchHint) acts.push(`<span class="st-muted">${esc(s.searchHint)}</span>`);
      if (s.omen.active && s.omen.here && !s.omen.found) acts.push(`<button type="button" class="st-pill st-primary" data-act="omen">Read the omen <span class="st-sub">1 turn${s.omen.loreOk ? '' : ' · needs lore'}</span></button>`);
      if (s.isInside) acts.push(`<button type="button" class="st-pill" data-act="leave">Leave — back outside</button>`);
      else if (s.gate && s.gate.open) acts.push(`<button type="button" class="st-pill st-primary" data-act="enter">Enter ${esc(s.gate.name)}</button>`);
      acts.push(`<button type="button" class="st-pill" data-act="errand" data-kind="wait">Wait for ${s.time === 'night' ? 'dawn' : 'dusk'} <span class="st-sub">1 turn</span></button>`);
      acts.push(`<button type="button" class="st-pill" data-act="open-cb">Errands, clues &amp; notes</button>`);
    }
    $('st-actions').innerHTML = '<span class="st-row-label">Actions</span>' + acts.join('');

    const ppl = $('st-people');
    const people = s.here.map(n => {
      let flag = '';
      if (n.confessed) flag = ' · confessed';
      else if (n.witnessBroken) flag = ' · spoke';
      else if (n.cleared) flag = ' · cleared';
      else if (n.brokenSource) flag = ' · talked';
      const img = n.portrait ? `<img src="${esc(n.portrait)}" alt="" onerror="this.style.display='none'">` : '';
      return `<button type="button" class="st-pill st-npc-pill${n.witnessBroken ? ' st-witness-broken' : ''}" data-act="npc" data-id="${esc(n.id)}" title="${esc(n.station)}">${img}${esc(n.name)}${flag ? `<span class="st-npc-flags">${esc(flag)}</span>` : ''}</button>`;
    }).join('');
    ppl.innerHTML = '<span class="st-row-label">People</span>' + (people || '<span class="st-muted">No one else is here.</span>');
  }

  // ---------------------------------------------------------------- NPC sheet
  function renderNpc() {
    const id = U.npc; if (!id) return;
    const modal = $('st-npc'), s = U.S.snapshot(), n = s.here.find(x => x.id === id);
    if (!n) { closeNpc(); return; }
    const body = modal.querySelector('.st-sheet-body');
    const keepScroll = body ? body.scrollTop : 0;
    const talks = (U.S.G.talks[id] || []).slice(-8);
    const conv = talks.length ? talks.map(t => `<div class="st-line"><b>${esc(t.name)}${t.topic && GP.TOPIC_LABELS[t.topic] ? ' · ' + esc(GP.TOPIC_LABELS[t.topic]) : ''}</b>${esc(t.text)}</div>`).join('') : '';
    const fav = n.favor ? `${n.favor.label} <span class="st-sub">1 turn</span>` : 'Lend a hand with a chore <span class="st-sub">1 turn</span>';
    const ev = GP.evidenceOptions(U.S.G, id);
    const trustPct = Math.round(Math.max(0, Math.min(1, n.trust)) * 100);
    const badges = [
      `<span class="st-badge">Trust ${n.trust.toFixed(2)}</span>`,
      n.threat > 0 ? `<span class="st-badge warn">Threat ${n.threat.toFixed(2)}</span>` : '',
      n.paid > 0 ? `<span class="st-badge gold">Paid ${n.paid} coin</span>` : '',
      n.presented > 0 ? `<span class="st-badge gold">Shown ${n.presented} piece${n.presented === 1 ? '' : 's'}</span>` : '',
      n.cleared ? '<span class="st-badge good">Cleared — the lead was planted</span>' : '',
      n.witnessBroken ? '<span class="st-badge good">Has told what they saw</span>' : '',
      n.brokenSource ? '<span class="st-badge good">Spoke about the means</span>' : '',
      n.confessed ? '<span class="st-badge good">Confessed</span>' : '',
      n.favorDone ? '<span class="st-badge good">You did them a favour</span>' : ''
    ].filter(Boolean).join('');
    modal.innerHTML = `
      <div class="st-sheet" role="dialog" aria-modal="true">
        <div class="st-sheet-head">
          <div class="st-sheet-title">
            ${n.portrait ? `<img src="${esc(n.portrait)}" alt="" onerror="this.style.display='none'">` : ''}
            <div><span class="st-sheet-kicker">${esc(n.role === 'core' ? 'Villager' : 'Village')} · ${esc(n.station)}</span><h2>${esc(n.name)}</h2><small>${esc(s.locName)}${s.inside ? ' — inside' : ''}</small></div>
          </div>
          <button type="button" class="st-x" data-act="close-npc" aria-label="Close">×</button>
        </div>
        <div class="st-sheet-body">
          <div class="st-badges">${badges}</div>
          <div class="st-meter" title="Trust ${n.trust.toFixed(2)}"><i style="width:${trustPct}%"></i></div>
          <div class="st-block">
            <h4>What they say</h4>
            ${n.statement != null ? `<p class="st-quote">${esc(n.statement)}</p>` : '<p class="st-muted">You have not spoken with them yet.</p>'}
            ${conv ? `<div class="st-convo" style="margin-top:8px">${conv}</div>` : ''}
          </div>
          <div class="st-block">
            <h4>Talk &amp; pressure</h4>
            <div class="st-actions-grid">
              ${(GP.TOPIC_ORDER || ['night']).map(tp => `<button type="button" class="st-pill${tp === 'night' ? ' st-primary' : ''}" data-act="npc-op" data-op="talk" data-arg="${esc(tp)}" data-id="${esc(id)}">${esc(GP.TOPIC_LABELS[tp] || tp)}</button>`).join('')}
              <button type="button" class="st-pill" data-act="npc-op" data-op="socialize" data-id="${esc(id)}">Spend time together <span class="st-sub">1 turn · trust +0.15</span></button>
              <button type="button" class="st-pill" data-act="npc-op" data-op="favor" data-id="${esc(id)}">${fav}</button>
              <button type="button" class="st-pill" data-act="npc-op" data-op="pay" data-arg="4" data-id="${esc(id)}"${s.coins < 4 ? ' disabled' : ''}>Pay 4 coins</button>
              <button type="button" class="st-pill" data-act="npc-op" data-op="pay" data-arg="5" data-id="${esc(id)}"${s.coins < 5 ? ' disabled' : ''}>Pay 5 coins</button>
              <button type="button" class="st-pill" data-act="npc-op" data-op="pay" data-arg="8" data-id="${esc(id)}"${s.coins < 8 ? ' disabled' : ''}>Pay 8 coins</button>
              <button type="button" class="st-pill" data-act="npc-op" data-op="threaten" data-id="${esc(id)}">Threaten <span class="st-sub">1 turn · heat +0.5</span></button>
              <button type="button" class="st-pill st-danger" data-act="npc-op" data-op="accuse" data-id="${esc(id)}">Accuse of murder</button>
            </div>
            <p class="st-muted" style="margin:7px 0 0">Accusing needs ${s.stats.needAccuse} solid clues in hand (you have ${s.stats.baseFound}${s.stats.truthTold ? ' · confession: threshold lowered' : ''}). A false accusation raises heat and costs the village's trust.</p>
          </div>
          <div class="st-block">
            <h4>Present evidence</h4>
            ${ev.length ? `<div class="st-evidence-list">${ev.map(o => `<button type="button" class="st-evidence-btn" data-act="npc-op" data-op="present" data-arg="${esc(o.id)}" data-id="${esc(id)}"><small>${esc(o.title)}</small>${esc(o.label)}</button>`).join('')}</div>` : '<p class="st-muted">You have nothing to show them yet. Search the places you can reach.</p>'}
          </div>
        </div>
      </div>`;
    modal.classList.remove('hidden');
    const nb = modal.querySelector('.st-sheet-body'); if (nb) nb.scrollTop = keepScroll;
  }

  // ---------------------------------------------------------------- casebook
  function renderCasebook() {
    const modal = $('st-casebook'); if (!modal) return;
    const s = U.S.snapshot();
    const body = modal.querySelector('.st-sheet-body'); const keepScroll = body ? body.scrollTop : 0;
    const counts = s.clues.filter(c => c.found).length;
    const clueHtml = s.clues.map(c => {
      if (!c.found) {
        return `<div class="st-cb-clue empty"><div class="st-cb-clue-k">${esc(c.title)}<span>${esc({ suspect: 'trace', weapon: 'trace', location: 'trace', false: 'lead', side: 'thread' }[c.category] || 'clue')}</span></div><p>Not yet found. Somewhere in ${esc(placeLabelOf(c.location))}${c.space === 'hut_in' || c.space === 'castle_in' ? ' — inside' : ''}.</p></div>`;
      }
      const points = c.implicates && c.implicates.length ? `<p class="st-detail">Points toward: ${esc(c.implicates.map(id => GP.nameOf(U.S.G.run.case, id)).join(', '))}</p>` : '';
      return `<div class="st-cb-clue found"><div class="st-cb-clue-k">${esc(c.title)}<span>${esc(c.placeLabel || '')}</span></div><p>${esc(c.fragment)}</p><p class="st-detail">${esc(c.detail || '')}</p>${points}</div>`;
    }).join('');
    const witnesses = s.witnesses.length ? s.witnesses.map(w => `<div class="st-cb-item"><div><b>${esc(w.name)}</b><small>${esc(w.text)}</small></div></div>`).join('') : '<p class="st-muted">No one has told you what they saw yet. Press the people who were near the scene — trust, favours, coin, threats or hard evidence loosen tongues.</p>';
    const omen = s.omen.active ? (s.omen.found ? '<p class="st-muted">You have read the omen — it is in your evidence.</p>' : `<p class="st-muted">Old signs gather near <b>${esc(s.omen.placeLabel || '')}</b> (${esc(placeLabelOf(s.case.omenHint.loc))}). ${s.omen.loreOk ? 'Stand there and read them.' : 'You need the lore first: earn Elyra\'s trust (≥ 0.25) or carry the forest\'s bond.'}</p>`) : '<p class="st-muted">No old magic clings to this case — no omen to read.</p>';
    const items = s.items.length ? s.items.map(i => `<span class="st-badge gold">${esc(i.label)}</span>`).join(' ') : '<span class="st-muted">Nothing in your pockets yet.</span>';
    const gates = Object.keys(s.stats.gates).length ? Object.keys(s.stats.gates).map(g => `<span class="st-badge good">${esc(g === 'hut_in' ? 'Hut open' : g === 'castle_in' ? 'Keep hall open' : g)}</span>`).join(' ') : '<span class="st-muted">No sealed place opened yet.</span>';
    const travel = s.travel.map(t => `<div class="st-cb-item"><div><b>${esc(t.name)}</b><small>${t.current ? 'You are here' : t.locked ? t.why : (t.hasInner ? (t.innerOpen ? 'Interior unlocked' : 'Interior sealed') : 'Open ground')}</small></div><div class="st-cb-act"><button type="button" class="st-pill${t.current ? ' st-on' : ''}" data-act="travel" data-loc="${esc(t.id)}"${t.current ? ' disabled' : ''}>${t.current ? 'Here' : 'Go'}</button></div></div>`).join('');
    modal.innerHTML = `
      <div class="st-sheet" role="dialog" aria-modal="true">
        <div class="st-sheet-head">
          <div class="st-sheet-title"><div><span class="st-sheet-kicker">Casebook · seed #${esc(s.seed)}</span><h2>${esc(s.case.victim)} — ${esc(s.case.victimOccupation)}</h2><small>Found at ${esc(s.case.site)} · ${esc(s.case.visibleCause)}</small></div></div>
          <button type="button" class="st-x" data-act="close-cb" aria-label="Close">×</button>
        </div>
        <div class="st-sheet-body">
          <div class="st-block">
            <h4>The case so far</h4>
            <div class="st-badges">
              <span class="st-badge">Turn ${s.turn} / ${s.maxTurns}</span>
              <span class="st-badge">${esc(s.difficultyLabel || 'Standard')}</span>
              <span class="st-badge ${s.heat >= 3 ? 'warn' : ''}">Heat ${s.heat.toFixed(1)}</span>
              <span class="st-badge">Coins ${s.coins}</span>
              <span class="st-badge">Standing ${s.standing.toFixed(2)}</span>
              <span class="st-badge gold">Clues in hand ${s.stats.baseFound} / needed ${s.stats.needAccuse}</span>
              ${s.omen.active ? `<span class="st-badge ${s.omen.found ? 'good' : ''}">Omen ${s.omen.found ? 'read' : 'unread'}</span>` : ''}
            </div>
            <p class="st-muted" style="margin:7px 0 0">${esc(s.case.witnessHint)} Time costs turns: searching, gates, socialising, favours, threats, omens and waiting each spend turns; asking and showing evidence are free. At 0 turns left the culprit walks.</p>
            <div class="st-badges" style="margin-top:6px">${gates}</div>
            <div class="st-badges" style="margin-top:6px">${items}</div>
          </div>
          <div class="st-block" id="st-cb-errands">
            <h4>Errands &amp; preparation</h4>
            <div class="st-actions-grid">
              ${s.errands.map(e => {
                const dis = e.id === 'hit' ? '' : '';
                const done = (e.id === 'forest_herb' || e.id === 'rowan_twig' || e.id === 'spy_cloak') && U.S.G.run.items[e.id];
                return `<button type="button" class="st-pill" data-act="errand" data-kind="${esc(e.id)}" title="${esc(e.turn)}"${done ? ' disabled' : ''}>${esc(done ? e.label + ' · done' : e.label)} <span class="st-sub">${esc(e.turn)}</span></button>`;
              }).join('')}
            </div>
          </div>
          <div class="st-block">
            <h4>Clues &amp; traces — ${counts} / ${s.clues.length}</h4>
            <div class="st-cb-grid">${clueHtml}</div>
          </div>
          <div class="st-block">
            <h4>Testimony &amp; omens</h4>
            <div class="st-cb-list">${witnesses}</div>
            <div style="margin-top:8px">${omen}</div>
          </div>
          <div class="st-block">
            <h4>Places</h4>
            <div class="st-cb-list">${travel}</div>
          </div>
        </div>
      </div>`;
    modal.classList.remove('hidden');
    const nb = modal.querySelector('.st-sheet-body'); if (nb) nb.scrollTop = keepScroll;
  }
  function placeLabelOf(loc) {
    const l = GP.LOC_BY_ID[loc]; return l ? l.name : loc;
  }

  // ---------------------------------------------------------------- ending
  function showEnding(e) {
    U.endingShown = true; U.npc = null; U.cb = false;
    $('st-npc').classList.add('hidden'); $('st-casebook').classList.add('hidden');
    const el = $('st-ending');
    el.className = 'st-ending ' + (e.tone === 'victory' ? 'victory' : 'defeat');
    const layers = e.layers.map(l => `<div class="st-block"><h4>${esc(l.magic ? 'Old thread' : 'Hidden thread')}</h4><p><b>${esc(l.title)}</b><br>${esc(l.summary)} ${l.owners.length ? '<br><span style="color:var(--muted)">Touches: ' + esc(l.owners.join(', ')) + '</span>' : ''}</p></div>`).join('');
    const witness = `<div class="st-block"><h4>What the witness saw</h4><p>${esc(e.witness.name)} saw ${esc(e.witness.saw)}${e.witness.broke ? ' — and eventually spoke.' : ' — but never spoke in time.'}${e.witness2 ? `<br>${esc(e.witness2.name)} heard: ${esc(e.witness2.saw)}${e.witness2.broke ? '.' : ' (never confirmed).'}` : ''}</p></div>`;
    const omen = e.omen ? `<div class="st-block"><h4>The omen</h4><p>Near ${esc(e.omen.place)}: “${esc(e.omen.fragment)}”${e.omen.found ? ' — you read it.' : ' — you never read it.'}</p></div>` : '';
    el.innerHTML = `
      <div class="st-ending-scroll">
        <span class="st-k">Case closed · seed #${esc(U.S.G.run.seed)}</span>
        <h1>${esc(e.title)}</h1>
        <div class="st-sub">${esc(e.subtitle)} · ${esc(e.verdict)}</div>
        <div class="st-truth">${esc(e.text)}</div>
        <div class="st-reveal">
          <div class="st-block"><h4>The killer</h4><p><b>${esc(e.killerName)}</b> — ${esc(e.killerStation)}<br>${esc(e.motive)}<br><span style="color:var(--muted)">${esc(e.method)}</span></p></div>
          <div class="st-block"><h4>The victim &amp; the place</h4><p>${esc(e.victim)}, ${esc(e.victimOccupation)}, at ${esc(e.site)}. <span style="color:var(--muted)">${esc(capFirst(e.sourceWhat))}.</span></p></div>
          <div class="st-block"><h4>The planted lead</h4><p>${e.frameName ? `<b>${esc(e.frameName)}</b> was meant to carry the blame — the lead was planted, and the real traces pointed elsewhere.` : 'There was no planted lead in this case.'}</p></div>
          ${witness}
          ${omen}
          ${layers}
          <div class="st-block wide"><h4>Your investigation</h4>
            <div class="st-stat-grid">
              <span class="st-badge">Turns ${esc(e.stats.turn)} / ${esc(e.stats.maxTurns)}</span>
              <span class="st-badge gold">Clues ${esc(e.stats.cluesBase)} / 9${e.stats.omen ? ' + omen' : ''}</span>
              <span class="st-badge ${e.stats.heat >= 3 ? 'warn' : ''}">Heat ${esc(e.stats.heat.toFixed ? e.stats.heat.toFixed(1) : e.stats.heat)}</span>
              <span class="st-badge">False accusations ${esc(e.stats.falseAccusations)}</span>
              <span class="st-badge ${e.stats.confession ? 'good' : ''}">Confession ${e.stats.confession ? 'obtained' : 'not obtained'}</span>
              <span class="st-badge">Gates opened ${esc(e.stats.gates.length)}</span>
            </div>
          </div>
        </div>
        <div class="st-ending-actions">
          <button type="button" class="hbtn primary" data-act="ending-next">Next case (seed #${(U.S.G.run.seed + 1) >>> 0})</button>
          <button type="button" class="hbtn" data-act="ending-same">Replay this case</button>
          <button type="button" class="hbtn" data-act="ending-title">Back to title</button>
        </div>
      </div>`;
    el.classList.remove('hidden');
    el.scrollTop = 0;
  }

  // ---------------------------------------------------------------- keyboard
  document.addEventListener('keydown', e => {
    if (!U.S || !$('story-ui') || $('story-ui').classList.contains('hidden')) return;
    if (e.key === 'Escape') {
      if (U.dialogOpen) { U.dialog = []; U.dialogOpen = false; const d = $('st-dialog'); if (d) d.classList.add('hidden'); e.preventDefault(); return; }
      if (U.npc) { closeNpc(); e.preventDefault(); return; }
      if (U.cb) { closeCb(); e.preventDefault(); return; }
      if (U.feedOpen) { U.feedOpen = false; renderFeedShell(); e.preventDefault(); return; }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (U.dialogOpen && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); nextDialog(); return; }
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.key === 'j' || e.key === 'J') { e.preventDefault(); if (U.cb) closeCb(); else { U.cb = true; $('st-casebook').classList.remove('hidden'); renderCasebook(); } }
    else if (e.key === 'l' || e.key === 'L') { e.preventDefault(); U.feedOpen = !U.feedOpen; renderFeedShell(); }
  }, true);

  root.EGStoryUI = { start, resume, newCase, SAVE_KEY: 'eg2_story_save_v1', get session() { return U.S; }, _state: U };
})(typeof globalThis !== 'undefined' ? globalThis : this);
