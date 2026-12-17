// Dialogue-card probe: seed 104 (Bram is an evidence witness; breaks via search) — breakthrough line must pop as a VN card.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9465;
const outDir = path.join(os.tmpdir(), 'opencode', 'shots', 'story'); fs.mkdirSync(outDir, { recursive: true });
const prof = path.join(os.tmpdir(), 'eg-dialog-' + Date.now()); fs.mkdirSync(prof, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--window-size=1280,800', '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, send, ev, id = 0; const pend = new Map(); const logs = [];
for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(200); } }
const t = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(x => x.type === 'page');
ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300)); else if (m.method === 'Runtime.consoleAPICalled' && /error/i.test(m.params.type)) logs.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300)); };
send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true, timeout: 600000 }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
const shot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); const f = path.join(outDir, name + '.png'); fs.writeFileSync(f, Buffer.from(s.data, 'base64')); console.log('shot', f); };
const waitFor = async (expr, ms = 90000, label = expr) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(120); } throw new Error('timeout ' + label); };
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 });
await send('Page.navigate', { url: 'http://127.0.0.1:8790/?story=104' });
await waitFor(`!!(window.EGStoryUI && EGStoryUI.session && document.getElementById('story-ui') && !document.getElementById('story-ui').classList.contains('hidden'))`, 60000, 'ui');
await waitFor(`document.getElementById('st-loading').classList.contains('hidden')`, 60000, 'stage'); await sleep(500);
// search stables for c1, then other open places until the second base clue breaks Bram (evidence witness) during a search
const seq = ['stables', 'tavern', 'village_square'];
for (const loc of seq) {
  await ev(`document.querySelector('[data-act="travel"][data-loc="${loc}"]').click(); true`);
  await waitFor(`document.getElementById('st-loading').classList.contains('hidden')`, 60000, loc); await sleep(250);
  for (let i = 0; i < 10; i++) {
    const state = await ev(`(() => { const r = EGStoryUI.session.G.run; const dlg = document.getElementById('st-dialog'); if (!dlg.classList.contains('hidden')) return 'dialog'; if (!EGStoryUI.session.snapshot().canSearch) return 'done'; if (EGStoryRuntime.baseFound(r) >= 2 && r.cluesFound.includes('c1')) return 'two'; document.querySelector('[data-act="search"]').click(); return 'clicked'; })()`);
    if (state === 'dialog' || state === 'two') break;
    if (state === 'done') break;
    await sleep(160);
    const now = await ev(`(() => { const r = EGStoryUI.session.G.run; const dlg = document.getElementById('st-dialog'); return JSON.stringify({ dlg: !dlg.classList.contains('hidden'), base: EGStoryRuntime.baseFound(r), c1: r.cluesFound.includes('c1'), wb: Object.keys(r.witnessBroken) }); })()`);
    const st = JSON.parse(now);
    if (st.dlg || (st.base >= 2 && st.c1 && st.wb.length)) break;
  }
  const chk = await ev(`JSON.stringify({ dlg: !document.getElementById('st-dialog').classList.contains('hidden'), base: EGStoryRuntime.baseFound(EGStoryUI.session.G.run), clues: EGStoryUI.session.G.run.cluesFound, wb: Object.keys(EGStoryUI.session.G.run.witnessBroken), loc: EGStoryUI.session.snapshot().loc, turn: EGStoryUI.session.G.run.turn })`);
  console.log(loc, chk);
  if (JSON.parse(chk).dlg) break;
}
const info = await ev(`(() => { const d = document.getElementById('st-dialog'); return JSON.stringify({ open: !d.classList.contains('hidden'), text: d.textContent.replace(/\\s+/g, ' ').trim().slice(0, 180), cls: d.className }); })()`);
console.log('dialog:', info);
await shot('dialog_01_breakthrough');
await ev(`document.querySelector('#st-dialog .st-dialog-next').click(); true`); await sleep(250);
console.log('after continue:', await ev(`JSON.stringify({ open: !document.getElementById('st-dialog').classList.contains('hidden'), queue: EGStoryUI._state.dialog.length, open2: EGStoryUI._state.dialogOpen })`));
console.log('console errors:', logs.length ? logs.slice(0, 6) : 'none');
ws.close(); chrome.kill(); await sleep(200); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(logs.length ? 1 : 0);
