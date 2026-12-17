// End-to-end browser playtest with real LLMs: start a new game through the title screen (real Start Agent),
// play one kernel turn (real Character Agents + Director), verify body/adapter/digest/speech, then wake a live LLM mind
// (DeepSeek) from the Mind console and verify the live commit path. Desktop 1280x800, headless Chrome --mute-audio.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = Number(process.env.EG_PORT || 9481);
const BASE = process.env.EG_BASE || 'http://127.0.0.1:8790';
const outDir = path.join(os.tmpdir(), 'opencode', 'shots'); fs.mkdirSync(outDir, { recursive: true });
const prof = path.join(os.tmpdir(), 'eg-llm-ui-' + Date.now()); fs.mkdirSync(prof, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--window-size=1280,800', '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, send, ev, id = 0; const pend = new Map(); const logs = [];
for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(200); } }
const t = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(x => x.type === 'page');
ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400)); else if (m.method === 'Runtime.consoleAPICalled' && /error/i.test(m.params.type)) logs.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 400)); };
send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true, timeout: 600000 }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
const shot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); const f = path.join(outDir, name + '.png'); fs.writeFileSync(f, Buffer.from(s.data, 'base64')); console.log('shot', f); };
const waitFor = async (expr, ms = 120000, label = expr) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return Date.now() - t0; await sleep(200); } throw new Error('timeout waiting for ' + label); };
const out = { base: BASE, startedAt: new Date().toISOString() };
try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 });
  await send('Page.navigate', { url: BASE + '/' });
  await waitFor(`!!(document.getElementById('start-form') && window.EGH && true) || !!document.getElementById('start-btn')`, 60000, 'title');
  await sleep(800);
  console.log('title ready, health:', await ev(`fetch('/api/health').then(r => r.json()).then(d => JSON.stringify({ hasLLM: d.hasLLM, model: d.model }))`));
  // configure + start a new game through the real form
  await ev(`(() => { document.getElementById('f-seed').value = '12345'; document.getElementById('f-chars').value = '6'; document.getElementById('f-god').value = 'Hermes'; document.getElementById('f-diff').value = 'standard'; document.getElementById('start-btn').click(); return true; })()`);
  const startWait = await waitFor(`(() => { const g = !document.getElementById('game-screen').classList.contains('hidden'); const s = window.__elderglenV2 && __elderglenV2.S; return !!(g && s && s.view && (s.view.turn === 0 || s.view.phase !== 'playing')); })()`, 120000, 'new game started');
  await sleep(600);
  const startInfo = await ev(`(() => { const v = __elderglenV2.S.view; return JSON.stringify({ session: __elderglenV2.S.sessionId, phase: v.phase, roster: v.roster && v.roster.length, opening: String(v.opening || '').slice(0, 180), victim: v.story && v.story.case.victim, gates: v.story && Object.keys(v.story.gates || {}), openingLog: (document.getElementById('feed') || {}).textContent ? document.getElementById('feed').textContent.trim().slice(0, 220) : '' }); })()`);
  console.log('start:', startInfo);
  out.start = { waitMs: startWait, info: JSON.parse(startInfo) };
  await shot('llm_ui_01_started');
  // submit one freeform turn (real characters + director)
  await ev(`(() => { const i = document.getElementById('action-input'); i.value = 'I carefully search the tavern for clues and ask Mira what she saw last night.'; document.getElementById('action-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); return true; })()`);
  const t0 = Date.now(); let turnInfo = null;
  while (Date.now() - t0 < 150000) {
    await sleep(600);
    const st = await ev(`(() => { const s = __elderglenV2.S; const v = s.view; const pb = document.getElementById('pending-box'); return JSON.stringify({ busy: s.busy, pending: !!(s.pending || v && v.pending), turn: v && v.turn, phase: v && v.phase, retryVisible: pb && !pb.classList.contains('hidden') }); })()`);
    const o = JSON.parse(st);
    if (o.pending || o.retryVisible) { console.log('   pending → clicking Try again'); await ev(`document.getElementById('retry-btn').click(); true`); await sleep(500); continue; }
    if (!o.busy && o.turn >= 1) { turnInfo = o; break; }
  }
  if (!turnInfo) throw new Error('turn did not finish in time');
  await sleep(700);
  const afterTurn = await ev(`(() => { const S = __elderglenV2; const v = S.S.view; const last = S.S.lastResponse || {}; return JSON.stringify({ turn: v.turn, phase: v.phase, narration: String(last.narration || '').slice(0, 240), dialogue: (last.dialogue || []).slice(0, 3).map(d => (d.name || d.id) + ': ' + d.text.slice(0, 90)), events: (last.events || []).map(e => e.type + ':' + (e.actor || '')).slice(0, 10), player: (last.playerResults || []).map(p => p.tool + ':' + (p.ok ? 'ok' : 'rej')).join(','), chars: (last.characterResults || []).filter(c => c.ok).length, story: last.view && last.view.story && { clues: (last.view.cluesFound || []).map(c => c.id), verdict: last.view.story.verdict, heat: last.view.story.heat }, sceneDigest: !!(last.sceneDigest || (last.director && last.director.applied)), liveEvents: (last.liveEvents || []).length, speechBubbles: document.querySelectorAll('#speech-layer .speech-bubble, #speech-layer [data-speech]').length, feedLen: (document.getElementById('feed') || { children: [] }).children.length, fps: +EGTavernStage.debug().fps.toFixed(1), adapter: !!(window.EGLivingAdapter), mindLoaded: !!(window.EGMind) }); })()`);
  console.log('after turn:', afterTurn);
  out.turn = JSON.parse(afterTurn);
  await shot('llm_ui_02_turn');
  // live mind in the running game: LLM mode + one forced think for Mira (uses /api/mind/think + live commit SAY if speech)
  await ev(`(() => { if (window.EGMind) { EGMind.openConsole(true); EGMind.setMode('llm'); } return true; })()`);
  await sleep(500);
  const mindRes = await ev(`EGMind.think('mira', { force: true, mode: 'llm' })`);
  await sleep(1500);
  const mindInfo = await ev(`(() => { const st = EGMind.state(); const s = __elderglenV2.S; return JSON.stringify({ mode: st.mode, calls: st.calls, errors: st.errors, lastMs: st.lastMs, mira: st.last.mira && { thought: st.last.mira.thought, speech: st.last.mira.speech, steps: st.last.mira.program && st.last.mira.program.steps.map(x => x.op), result: st.last.mira.result, live: st.last.mira.live || null }, fps: +EGTavernStage.debug().fps.toFixed(1), session: s.sessionId }); })()`);
  console.log('live mind:', mindInfo);
  out.mind = JSON.parse(mindInfo); out.mindResult = { ok: mindRes && mindRes.ok, code: mindRes && mindRes.code, error: mindRes && mindRes.error };
  // server-side check: live state for the session (mind calls / live log)
  out.serverMindState = await ev(`fetch('/api/mind/state?sessionId=' + encodeURIComponent(__elderglenV2.S.sessionId)).then(r => r.json()).then(d => JSON.stringify({ ok: d.ok, venue: d.venue, mindCalls: d.mind && d.mind.calls, liveCommits: d.live && d.live.commits, lastTurns: (d.mind && d.mind.lastTurns || []).length, digestTurn: d.digest && d.digest.turn }))`);
  console.log('server mind/state:', out.serverMindState);
  await shot('llm_ui_03_livemind');
  out.consoleErrors = logs.slice(0, 8);
  console.log('console errors:', logs.length ? logs.slice(0, 8) : 'none');
  const t1 = JSON.parse(afterTurn); const mi = JSON.parse(mindInfo);
  out.ok = !!(out.mindResult.ok && mi.mira && mi.mira.result && mi.mira.result.ok && t1.turn >= 1 && logs.length === 0);
  console.log('LLM UI SUMMARY', JSON.stringify({ ok: out.ok, startWaitMs: out.start.waitMs, turn: t1.turn, charsOk: t1.chars, narration: !!t1.narration, dialogue: t1.dialogue.length, fx: t1.adapter, mindOk: out.mindResult.ok, mindMs: mi.lastMs, fps: t1.fps, consoleErrors: logs.length }));
  const f = path.join(os.tmpdir(), 'opencode', 'llm_ui_playtest.json'); fs.writeFileSync(f, JSON.stringify(out, null, 2)); console.log('saved', f);
} catch (e) { console.error('FAILED', e && e.message || e); out.error = String(e && e.message || e); out.consoleErrors = logs; process.exitCode = 1; }
finally { try { ws && ws.close(); } catch {} try { chrome.kill(); } catch {} await sleep(200); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(process.exitCode || 0); }
