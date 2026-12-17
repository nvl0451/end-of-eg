// Browser probe for Story Mode: loads ?story=12345, clicks through a whole generated case via the real DOM,
// checks stage transitions/screenshots/console errors (desktop 1280x800 and MOBILE=1 390x844).
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9461;
const outDir = path.join(os.tmpdir(), 'opencode', 'shots', 'story'); fs.mkdirSync(outDir, { recursive: true });
const MOBILE_MODE = !!process.env.MOBILE;
const VW = MOBILE_MODE ? 390 : 1280, VH = MOBILE_MODE ? 844 : 800;
const prof = path.join(os.tmpdir(), 'eg-story-' + Date.now()); fs.mkdirSync(prof, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', `--window-size=${VW},${VH}`, '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, send, ev, id = 0; const pend = new Map(); const logs = [];
for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(200); } }
const t = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(x => x.type === 'page');
ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400));
  else if (m.method === 'Runtime.consoleAPICalled' && /error/i.test(m.params.type)) logs.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 400));
};
send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true, timeout: 600000 }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
const shot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); const f = path.join(outDir, name + '.png'); fs.writeFileSync(f, Buffer.from(s.data, 'base64')); console.log('shot', f); };

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
if (MOBILE_MODE) {
  await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: 3, mobile: true, screenWidth: VW, screenHeight: VH });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
} else await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: 1, mobile: false, screenWidth: VW, screenHeight: VH });
await send('Page.navigate', { url: 'http://127.0.0.1:8790/?story=12345' });
const waitFor = async (expr, ms = 120000, label = expr) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(120); } throw new Error('timeout waiting for ' + label); };
await waitFor(`!!(window.EGStoryUI && window.EGStoryUI.session && document.getElementById('story-ui') && !document.getElementById('story-ui').classList.contains('hidden'))`, 60000, 'story ui');
await waitFor(`document.getElementById('st-loading').classList.contains('hidden')`, 60000, 'tavern stage');
await sleep(MOBILE_MODE ? 1400 : 1600);
console.log('start state', await ev(`(() => { const s = EGStoryUI.session.snapshot(); return JSON.stringify({ loc: s.loc, space: s.space, here: s.here.map(n => n.name), turn: s.turn, travel: s.travel.length }); })()`));
await shot('story_01_tavern_' + (MOBILE_MODE ? 'phone' : 'desk'));

// quick manual checks through the DOM: search, open an NPC, ask, socialise, close, casebook, close
await ev(`document.querySelector('[data-act="search"]').click(); true`); await sleep(350);
console.log('after search:', await ev(`JSON.stringify(EGStoryUI.session.snapshot().feed.slice(-2).map(f => f.type + ': ' + f.text.slice(0, 70)))`));
await ev(`document.querySelector('[data-act="npc"][data-id="mira"]').click(); true`); await sleep(300);
await ev(`document.querySelector('#st-npc [data-op="talk"]').click(); true`); await sleep(250);
await ev(`document.querySelector('#st-npc [data-op="socialize"]').click(); true`); await sleep(250);
await shot('story_02_npc_' + (MOBILE_MODE ? 'phone' : 'desk'));
console.log('npc modal:', await ev(`(() => { const m = document.getElementById('st-npc'); const s = EGStoryUI.session.G.run; return JSON.stringify({ open: !m.classList.contains('hidden'), trustMira: s.trust.mira || 0, turn: s.turn }); })()`));
await ev(`document.querySelector('#st-npc [data-act="close-npc"]').click(); true`); await sleep(150);
await ev(`document.querySelector('[data-act="open-cb"]').click(); true`); await sleep(350);
await shot('story_03_casebook_' + (MOBILE_MODE ? 'phone' : 'desk'));
await ev(`document.querySelector('#st-casebook [data-act="close-cb"]').click(); true`); await sleep(150);

if (!MOBILE_MODE) {
  // Stage transition tour: stables → keep exterior → hut exterior → forest (locked message, wait dawn)
  const click = async (sel, waitMs = 250) => { const ok = await ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el || el.disabled) return false; el.click(); return true; })()`); if (!ok) throw new Error('cannot click ' + sel); await sleep(waitMs); };
  const settle = async () => { await waitFor(`document.getElementById('st-loading').classList.contains('hidden')`, 60000, 'stage settle'); await sleep(500); };
  await click('[data-act="travel"][data-loc="stables"]', 100); await settle(); await shot('story_04_stables'); console.log('stables:', await ev(`EGStoryUI.session.snapshot().loc + ' / ' + (EGTavernStage.space ? EGStoryUI.session.snapshot().space : '')`));
  await click('[data-act="travel"][data-loc="lord_castle"]', 100); await settle(); await sleep(1200); await shot('story_05_castle'); console.log('castle:', await ev(`JSON.stringify({ loc: EGStoryUI.session.snapshot().loc, world: EGStoryUI.session.snapshot().space, splats: EGTavernStage.world().count })`));
  await click('[data-act="travel"][data-loc="herbalist_shack"]', 100); await settle(); await sleep(1200); await shot('story_06_hut'); console.log('hut:', await ev(`JSON.stringify({ loc: EGStoryUI.session.snapshot().loc, world: EGStoryUI.session.snapshot().space })`));
  await click('[data-act="travel"][data-loc="forest"]', 250);
  console.log('forest locked toast:', await ev(`document.getElementById('st-toast').textContent.slice(0, 90)`), '| loc:', await ev(`EGStoryUI.session.snapshot().loc`));
  await click('[data-act="errand"][data-kind="wait"]', 250);
  await click('[data-act="travel"][data-loc="forest"]', 100); await settle(); await shot('story_07_forest'); console.log('forest:', await ev(`JSON.stringify({ loc: EGStoryUI.session.snapshot().loc, time: EGStoryUI.session.snapshot().time, here: EGStoryUI.session.snapshot().here.map(n => n.id) })`));
}

// Full DOM-driven playthrough from here (desktop only; phone: jump straight to a short budget check)
if (!MOBILE_MODE) {
  await ev(`window.confirm = () => true; true`);
  const driver = `
  (async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const q = sel => document.querySelector(sel);
    const S = () => EGStoryUI.session;
    const snap = () => S().snapshot();
    const waitIdle = async () => { for (let i = 0; i < 600; i++) { if (q('#st-loading').classList.contains('hidden')) break; await sleep(100); } await sleep(80); };
    const click = async (sel, ms = 60) => { const el = q(sel); if (!el) throw new Error('missing ' + sel); if (el.disabled) throw new Error('disabled ' + sel); el.click(); await sleep(ms); return el; };
    const travel = async loc => { if (snap().loc === loc && !snap().isInside) return; if (q('#st-casebook') && !q('#st-casebook').classList.contains('hidden')) await click('#st-casebook [data-act="close-cb"]'); await click('[data-act="travel"][data-loc="' + loc + '"]', 80); await waitIdle(); };
    const searchAll = async () => { for (let i = 0; i < 14; i++) { const b = q('[data-act="search"]'); if (!b || b.disabled) break; b.click(); await sleep(110); if (snap().ending) break; } };
    const errand = async kind => { await click('[data-act="open-cb"]', 140); await click('#st-casebook [data-act="errand"][data-kind="' + kind + '"]', 140); await click('#st-casebook [data-act="close-cb"]', 100); };
    const openNpc = async id => { const pill = q('[data-act="npc"][data-id="' + id + '"]'); if (!pill) throw new Error('npc not here: ' + id); pill.click(); await sleep(120); };
    const closeNpc = async () => { const x = q('#st-npc [data-act="close-npc"]'); if (x) { x.click(); await sleep(80); } };
    const npcOp = async (id, op, arg) => { await openNpc(id); const sel = '#st-npc [data-op="' + op + '"]' + (arg != null ? '[data-arg="' + arg + '"]' : ''); try { await click(sel, 140); } finally { await sleep(40); } const still = q('#st-npc') && !q('#st-npc').classList.contains('hidden'); if (still && !q('#st-ending').classList.contains('hidden') === false) { /* keep open */ } };
    const closeIfOpen = async () => { if (q('#st-npc') && !q('#st-npc').classList.contains('hidden')) await closeNpc(); };
    const goNpc = async id => { await closeIfOpen(); const p = S().G.run.case; const GP = EGStoryPlay; const loc = GP.placeOf(p, id); await travel(loc.loc); const d = GP.LOC_BY_ID[loc.loc]; if (d.inner && loc.space === d.inner && !snap().isInside) { if (!S().G.run.gatesOpen[d.inner]) await tryOpen(d.inner); if (S().G.run.gatesOpen[d.inner]) { await click('[data-act="enter"]', 80); await waitIdle(); } } };
    const tryOpen = async gate => {
      const methods = snap().gate ? snap().gate.methods : [];
      const order = gate === 'hut_in' ? ['offering', 'invite', 'night', 'token', 'stealth'] : ['service', 'report', 'disguise', 'summons'];
      for (const mid of order) {
        const m = methods.find(x => x.id === mid); if (!m) continue;
        const req = S().G.run.case.gates[gate].methods.find(x => x.id === mid).requires || {};
        if (req.item === 'forest_herb') await errand('forest_herb');
        if (req.item === 'rowan_twig') await errand('rowan_twig');
        if (req.item === 'spy_cloak') { for (let k = 0; k < 5 && !S().G.run.items.spy_cloak; k++) { if (S().G.run.coins < 6) await errand('coin'); await errand('spy_cloak'); } }
        if (mid === 'report') { for (let k = 0; k < 3 && !S().G.run.favor['guard_cobra:report']; k++) await errand('report'); }
        if (req.favor && snap().here.some(n => n.id === req.npc)) await npcOp(req.npc, 'favor');
        if (req.trust != null && snap().here.some(n => n.id === req.npc)) { for (let k = 0; k < 4 && (S().G.run.trust[req.npc] || 0) < req.trust; k++) await npcOp(req.npc, 'socialize'); }
        if (req.timeOfDay === 'day' && S().G.run.time !== 'day') await errand('wait');
        if (req.timeOfDay === 'night' && S().G.run.time !== 'night') await errand('wait');
        await closeIfOpen();
        const b = q('[data-act="gate"][data-method="' + mid + '"]'); if (b) { b.click(); await sleep(140); }
        if (S().G.run.gatesOpen[gate]) return true;
      }
      return !!S().G.run.gatesOpen[gate];
    };
    const breakWitness = async w => {
      const b = w.breaksBy || {}, who = w.who, cs = S().G.run.case, GP = EGStoryPlay;
      if (S().G.run.witnessBroken[who]) return;
      if (b.kind === 'trust') { await goNpc(who); for (let k = 0; k < 6 && !S().G.run.witnessBroken[who]; k++) { await closeIfOpen(); await npcOp(who, 'socialize'); } }
      else if (b.kind === 'evidence') {
        const c = cs.clues.find(x => x.id === b.clue); const loc = GP.placeOf(cs, who);
        const cLoc = c.location, cd = GP.LOC_BY_ID[cLoc]; await travel(cLoc);
        if (c.space === cd.inner && !snap().isInside) { if (!S().G.run.gatesOpen[cd.inner]) await tryOpen(cd.inner); if (S().G.run.gatesOpen[cd.inner]) { await click('[data-act="enter"]', 80); await waitIdle(); } }
        await closeIfOpen(); await searchAll(); if (snap().isInside) { await closeIfOpen(); await click('[data-act="leave"]', 80); await waitIdle(); }
        for (const l2 of ['tavern', 'village_square', 'stables', 'herbalist_shack', 'lord_castle', 'forest']) { if (EGStoryRuntime.baseFound(S().G.run) >= 2) break; const any = cs.clues.some(x => x.location === l2 && !S().G.run.cluesFound.includes(x.id)); if (!any) continue; if (l2 === 'forest' && !EGStoryRuntime.isAccessible(S().G.run, 'forest', S().G.run.time)) await errand('wait'); await travel(l2); await closeIfOpen(); await searchAll(); if (snap().isInside) { await closeIfOpen(); await click('[data-act="leave"]', 80); await waitIdle(); } }
        await goNpc(who); await closeIfOpen(); await openNpc(who); const ev = S().G.run.cluesFound.includes(b.clue) ? b.clue : S().G.run.cluesFound[0]; if (ev) await click('#st-npc [data-op="present"][data-arg="' + ev + '"]', 140);
      }
      else if (b.kind === 'favor') { await goNpc(who); await closeIfOpen(); await npcOp(who, 'favor'); }
      else if (b.kind === 'threat') { await goNpc(who); await closeIfOpen(); await npcOp(who, 'threaten'); }
      else if (b.kind === 'payment') { let need = b.value || 4, guard = 0; while (S().G.run.coins < need && guard++ < 6) await errand('coin'); await goNpc(who); await closeIfOpen(); await openNpc(who); const b2 = q('#st-npc [data-op="pay"][data-arg="' + need + '"]'); if (b2 && !b2.disabled) b2.click(); else if (q('#st-npc [data-op="pay"][data-arg="8"]') && !q('#st-npc [data-op="pay"][data-arg="8"]').disabled) q('#st-npc [data-op="pay"][data-arg="8"]').click(); await sleep(140); }
      else if (b.kind === 'lore') { await travel('herbalist_shack'); await closeIfOpen(); await openNpc('elyra'); await closeNpc(); const ec = EGStoryPlay.placeOf(cs, 'elyra'); await closeIfOpen(); for (let k = 0; k < 3 && (S().G.run.trust.elyra || 0) < 0.25; k++) await npcOp('elyra', 'socialize'); const oc = cs.omenClue, od = GP.LOC_BY_ID[oc.location]; if (oc.location === 'forest' && !EGStoryRuntime.isAccessible(S().G.run, 'forest', S().G.run.time)) await errand('wait'); await closeIfOpen(); await travel(oc.location); if (od.inner && oc.space === od.inner && !snap().isInside) { if (!S().G.run.gatesOpen[od.inner]) await tryOpen(od.inner); if (S().G.run.gatesOpen[od.inner]) { await click('[data-act="enter"]', 80); await waitIdle(); } } await closeIfOpen(); const ob = q('[data-act="omen"]'); if (ob) { ob.click(); await sleep(140); } if (snap().isInside) { await closeIfOpen(); await click('[data-act="leave"]', 80); await waitIdle(); } }
      await closeIfOpen();
    };
    const cs = S().G.run.case;
    // 1) explore everything
    for (const loc of ['tavern', 'village_square', 'stables', 'herbalist_shack', 'lord_castle']) {
      const d = EGStoryPlay.LOC_BY_ID[loc]; await travel(loc); await closeIfOpen(); await searchAll();
      if (d.inner) { if (!S().G.run.gatesOpen[d.inner] && loc === 'herbalist_shack') { await openNpc('elyra'); await closeNpc(); } if (loc === 'herbalist_shack' && (S().G.run.trust.elyra || 0) < 0.15) await npcOp('elyra', 'socialize'); await closeIfOpen(); if (!S().G.run.gatesOpen[d.inner]) await tryOpen(d.inner); if (S().G.run.gatesOpen[d.inner]) { await closeIfOpen(); await click('[data-act="enter"]', 80); await waitIdle(); await searchAll(); await closeIfOpen(); await click('[data-act="leave"]', 80); await waitIdle(); } }
      await closeIfOpen();
      for (const n of snap().here) { await openNpc(n.id); await click('#st-npc [data-op="talk"]', 90); await closeNpc(); }
    }
    if (!EGStoryRuntime.isAccessible(S().G.run, 'forest', S().G.run.time)) await errand('wait');
    await travel('forest'); await searchAll();
    for (const n of snap().here) { await openNpc(n.id); await click('#st-npc [data-op="talk"]', 90); await closeNpc(); }
    // 2) omen
    if (cs.magic.active && cs.omenClue) {
      await travel('herbalist_shack'); await closeIfOpen(); for (let k = 0; k < 3 && (S().G.run.trust.elyra || 0) < 0.25; k++) await npcOp('elyra', 'socialize');
      const oc = cs.omenClue, od = GP.LOC_BY_ID[oc.location]; await closeIfOpen();
      if (oc.location === 'forest' && !EGStoryRuntime.isAccessible(S().G.run, 'forest', S().G.run.time)) await errand('wait');
      await travel(oc.location);
      if (od.inner && oc.space === od.inner && !snap().isInside) { if (!S().G.run.gatesOpen[od.inner]) await tryOpen(od.inner); if (S().G.run.gatesOpen[od.inner]) { await click('[data-act="enter"]', 80); await waitIdle(); } }
      await closeIfOpen(); const ob = q('[data-act="omen"]'); if (ob) { ob.click(); await sleep(160); }
      if (snap().isInside) { await closeIfOpen(); await click('[data-act="leave"]', 80); await waitIdle(); }
    }
    // 3) witnesses
    for (const w of [cs.witness, cs.witness2]) if (w) await breakWitness(w);
    // 4) accuse: most implicated suspect
    const counts = {}; for (const id of ['c1', 'c2', 'c3']) if (S().G.run.cluesFound.includes(id)) { const c = cs.clues.find(x => x.id === id); for (const tt of c.implicates) counts[tt] = (counts[tt] || 0) + 1; }
    let best = null, bn = 0; for (const k of Object.keys(counts)) if (counts[k] > bn) { best = k; bn = counts[k]; }
    if (!best) best = cs.truth.killer;
    const need = EGStoryPlay.needForAccuse(S().G.run), have = EGStoryRuntime.baseFound(S().G.run);
    if (have < need) return { fail: 'not enough clues', have, need, turn: S().G.run.turn, clues: S().G.run.cluesFound, gates: S().G.run.gatesOpen, verdict: S().G.run.verdict };
    await goNpc(best); await closeIfOpen(); await openNpc(best); await click('#st-npc [data-op="accuse"]', 400);
    return { best, need, have, verdict: S().G.run.verdict, reason: S().G.run.reason, turn: S().G.run.turn, clues: S().G.run.cluesFound.length, gates: S().G.run.gatesOpen, witnesses: Object.keys(S().G.run.witnessBroken), endingOpen: !q('#st-ending').classList.contains('hidden'), endingTitle: q('#st-ending h1') ? q('#st-ending h1').textContent : null };
  })()`;
  const res = await ev(driver);
  console.log('DOM playthrough:', JSON.stringify(res));
  await sleep(700);
  await shot('story_08_ending');
  const endingInfo = await ev(`(() => { const e = document.getElementById('st-ending'); const s = EGStoryUI.session.snapshot(); return JSON.stringify({ endingOpen: !e.classList.contains('hidden'), title: e.querySelector('h1') && e.querySelector('h1').textContent, cls: e.className, verdict: s.verdict, fps: +EGTavernStage.debug().fps.toFixed(1) }); })()`);
  console.log('ending overlay:', endingInfo);
  // Next case button restarts the case with the next seed and shows the tavern
  await ev(`document.querySelector('[data-act="ending-next"]').click(); true`);
  await waitFor(`document.getElementById('st-loading').classList.contains('hidden')`, 30000, 'next case');
  await sleep(400);
  console.log('next case:', await ev(`JSON.stringify({ seed: EGStoryUI.session.G.run.seed, turn: EGStoryUI.session.snapshot().turn, endingHidden: document.getElementById('st-ending').classList.contains('hidden'), loc: EGStoryUI.session.snapshot().loc, feed: EGStoryUI.session.snapshot().feed.length })`));
} else {
  // phone: check layout widths, no horizontal overflow, compact tray
  const layout = await ev(`(() => { const tray = document.querySelector('.st-tray').getBoundingClientRect(); const top = document.querySelector('.st-top').getBoundingClientRect(); const feed = document.getElementById('st-feed'); return JSON.stringify({ vw: innerWidth, scrollW: document.documentElement.scrollWidth, tray: { top: Math.round(tray.top), h: Math.round(tray.height) }, topH: Math.round(top.height), feedHidden: feed.classList.contains('hidden') }); })()`);
  console.log('phone layout:', layout);
  await ev(`document.querySelector('[data-act="toggle-feed"]').click(); true`); await sleep(300);
  await shot('story_04_feed_phone');
  console.log('phone feed open:', await ev(`!document.getElementById('st-feed').classList.contains('hidden')`));
  await ev(`document.querySelector('[data-act="travel"][data-loc="stables"]').click(); true`);
  await waitFor(`document.getElementById('st-loading').classList.contains('hidden')`, 60000, 'phone stables');
  await sleep(800);
  await ev(`document.querySelector('[data-act="toggle-feed"]').click(); true`); await sleep(200);
  await shot('story_05_stables_phone');
  console.log('phone fps:', await ev(`+EGTavernStage.debug().fps.toFixed(1)`), 'space:', await ev(`EGTavernStage.space()`));
}
console.log('console errors:', logs.length ? logs.slice(0, 8) : 'none');
ws.close(); chrome.kill(); await sleep(200); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(logs.length ? 1 : 0);
