// M1 browser probe: Mind console in the Animation Lab — mock mind drives Mira/Bram, then real LLM (DeepSeek) mind
// through POST /api/mind, then back to offline. Checks plans, speech bubbles, FPS and console errors.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9471;
const outDir = path.join(os.tmpdir(), 'opencode', 'shots'); fs.mkdirSync(outDir, { recursive: true });
const prof = path.join(os.tmpdir(), 'eg-m1-' + Date.now()); fs.mkdirSync(prof, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--window-size=1280,800', '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, send, ev, id = 0; const pend = new Map(); const logs = []; const net = [];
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
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.method === 'Network.responseReceived' && /\/api\/mind$/.test(m.params.response.url)) net.push(m.params.response.status); });
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 });
await send('Page.navigate', { url: 'http://127.0.0.1:8790/' });
for (let i = 0; i < 500; i++) { if (await ev(`!!(window.EGInkCast && typeof window.makeBuilder === 'function' && window.EGLiving && document.getElementById('tavern-lab-open') && window.EGMind)`).catch(() => false)) break; await sleep(60); }
console.log('egmind loaded:', await ev(`JSON.stringify({ has: !!window.EGMind, btn: !!document.getElementById('eg-mind-launch'), label: document.getElementById('eg-mind-launch') && document.getElementById('eg-mind-launch').textContent })`));
await ev(`document.getElementById('tavern-lab-open').click(); true`);
for (let i = 0; i < 900; i++) { const d = await ev(`(() => { try { const d = window.EGTavernStage.debug(); return d.ready && d.lab.active; } catch { return false; } })()`).catch(() => false); if (d) break; await sleep(50); }
await sleep(1200);
await ev(`EGMind.openConsole(true); true`);
// 1) MOCK mind via the console button
console.log('mock button click:', await ev(`(() => { const b = document.querySelector('#eg-mind-panel [data-mind-mode="mock"]'); if (!b) return false; b.click(); return true; })()`));
await sleep(300);
const mockStart = Date.now();
for (let i = 0; i < 30; i++) { await sleep(400); const n = await ev(`EGMind.log().filter(l => l.mode === 'mock' && l.actor !== 'system').length`); if (n >= 3) break; }
const mockInfo = await ev(`(() => { const s = EGTavernStage.sim(); const pick = id => { const a = s.actors.get(id); return { plan: a.plan && { intent: a.plan.intent, managed: a.plan.managed, prio: a.plan.priority }, action: a.activity, mode: a.mode, walking: !!a.walking, last: a.lastResult && (a.lastResult.ok + ':' + (a.lastResult.code || a.lastResult.label || '')) }; }; return JSON.stringify({ brainMode: EGTavernStage.simBrainMode(), el: EGMind.state().log.filter(l => l.mode === 'mock' && l.actor !== 'system').length, log0: EGMind.state().log.filter(l => l.mode === 'mock' && l.actor !== 'system').slice(0, 2).map(l => l.actor + ': ' + l.text.slice(0, 130)), mira: pick('mira'), bram: pick('bram'), bubbles: EGTavernStage.speechQueue().lab.map(b => b.actor + ':' + b.text.slice(0, 40)), fps: +EGTavernStage.debug().fps.toFixed(1) }); })()`);
console.log('MOCK:', mockInfo);
await shot('m1_01_mock_console');
// 2) LLM mind (DeepSeek): one forced think for Mira, then let the loop plan Bram/Mira for a few seconds
console.log('llm button click:', await ev(`(() => { const b = document.querySelector('#eg-mind-panel [data-mind-mode="llm"]'); if (!b) return false; b.click(); return true; })()`));
await sleep(400);
const r1 = await ev(`EGMind.think('mira', { force: true, mode: 'llm' })`);
console.log('LLM mira think:', JSON.stringify(r1).slice(0, 700));
await sleep(700);
console.log('LLM mira state:', await ev(`(() => { const s = EGTavernStage.sim(); const a = s.actors.get('mira'); return JSON.stringify({ brain: EGTavernStage.simBrainMode(), plan: a.plan && { intent: a.plan.intent, managed: a.plan.managed, prio: a.plan.priority, src: !!a.plan.sourceProgram }, last: a.lastResult && (a.lastResult.ok + ':' + (a.lastResult.code || 'ok')), bubbles: EGTavernStage.speechQueue().lab.map(b => b.actor + ': ' + b.text.slice(0, 60)), fps: +EGTavernStage.debug().fps.toFixed(1) }); })()`));
await shot('m1_02_llm_console');
// wait for the loop to think for the other actor (bram) with the real model
const t0 = Date.now(); let calls = 0;
while (Date.now() - t0 < 20000) { await sleep(800); calls = await ev(`__egMind.state().calls`); if (calls >= 2) break; }
await sleep(1200);
const stLLM = await ev(`(() => { const st = __egMind.state(); const s = EGTavernStage.sim(); const brief = id => { const a = s.actors.get(id); const l = st.last[id] || {}; return { plan: a.plan && a.plan.intent, managed: a.plan && a.plan.managed, thought: l.thought, speech: l.speech, intent: l.program && l.program.intent, steps: l.program && l.program.steps.map(x => x.op), res: l.result && (l.result.ok + ':' + (l.result.code || l.result.planId || '')), ms: l.ms }; }; return JSON.stringify({ mode: st.mode, calls: st.calls, errors: st.errors, lastMs: st.lastMs, mira: brief('mira'), bram: brief('bram'), bubbles: EGTavernStage.speechQueue().lab.map(b => b.actor + ': ' + b.text.slice(0, 70)), fps: +EGTavernStage.debug().fps.toFixed(1), log: st.log.slice(0, 5).map(l => l.actor + '[' + l.mode + ']: ' + l.text.slice(0, 120)) }); })()`);
console.log('LLM STATE:', stLLM);
await shot('m1_03_llm_running');
// 3) back to offline
await ev(`document.querySelector('#eg-mind-panel [data-mind-mode="offline"]').click(); true`);
await sleep(2500);
console.log('OFFLINE:', await ev(`JSON.stringify({ brain: EGTavernStage.simBrainMode(), fps: +EGTavernStage.debug().fps.toFixed(1), btn: document.getElementById('eg-mind-launch').textContent, acts: EGTavernStage.sim().activeActors().length })`));
console.log('network /api/mind responses:', net);
console.log('console errors:', logs.length ? logs.slice(0, 8) : 'none');
const parsed = JSON.parse(stLLM);
const okLLM = calls >= 2 && parsed.calls >= 2 && parsed.errors === 0 && parsed.mira.thought && parsed.bram.steps && parsed.bram.steps.length && net.filter(x => x === 200).length >= 2;
console.log('M1 SUMMARY', JSON.stringify({ llmCalls: parsed.calls, errors: parsed.errors, lastMs: parsed.lastMs, net200: net.filter(x => x === 200).length, miraPlan: parsed.mira.plan, bramPlan: parsed.bram.plan, ok: okLLM, consoleErrors: logs.length }));
ws.close(); chrome.kill(); await sleep(200); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(okLLM && !logs.length ? 0 : 1);
