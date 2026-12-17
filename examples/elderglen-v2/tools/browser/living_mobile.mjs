// Phone (390x844 DPR3 iPhone) living-sim probe: FPS, splats, fire, fight club, screenshots.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9433;
const outDir = 'C:/Users/А/AppData/Local/Temp/opencode/shots/mobile_living'; fs.mkdirSync(outDir, { recursive: true });
const profileDir = path.join(os.tmpdir(), 'eg-mliv-' + Date.now()); fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--window-size=390,844', '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeOcclusion', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, send, ev, id = 0; const pending = new Map(); const logs = [];
async function main() {
  for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(200); } }
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const page = targets.find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); else if (m.method === 'Runtime.consoleAPICalled' && /error/i.test(m.params.type)) logs.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300)); };
  send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, timeout: 600000 }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
  const shot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(s.data, 'base64')); console.log('shot', name); };
  const perf = async (label, ms = 3000) => {
    const res = await ev(`new Promise(res => { const ts = []; const t0 = performance.now(); function f(t) { ts.push(t); if (t - t0 < ${ms}) requestAnimationFrame(f); else { let long = 0, gap = 0; const ds = []; for (let i = 1; i < ts.length; i++) { const d = ts[i] - ts[i - 1]; ds.push(d); if (d > 25) { long++; if (d > gap) gap = d; } } ds.sort((a, b) => a - b); res({ frames: ts.length, span: +(ts[ts.length - 1] - ts[0]).toFixed(0), fps: +((ts.length - 1) / ((ts[ts.length - 1] - ts[0]) / 1000)).toFixed(1), p50: +(ds[ds.length >> 1] || 0).toFixed(1), p99: +(ds[Math.floor(ds.length * 0.99)] || 0).toFixed(1), long, gap: +gap.toFixed(1) }); } } requestAnimationFrame(f); })`);
    console.log('PERF', label, JSON.stringify(res)); return res;
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844 });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await send('Page.navigate', { url: 'http://127.0.0.1:8790/' });
  for (let i = 0; i < 250; i++) { if (await ev(`!!(window.EGTavernStage && window.EGLiving && document.getElementById('tavern-lab-open'))`).catch(() => false)) break; await sleep(100); }
  const t0 = Date.now();
  await ev(`document.getElementById('tavern-lab-open').click(); true`);
  for (let i = 0; i < 400; i++) { const d = await ev(`(() => { try { const d = window.EGTavernStage.debug(); return d.ready && d.lab.active; } catch { return false; } })()`).catch(() => false); if (d) break; await sleep(100); }
  console.log('lab ready', Date.now() - t0, 'ms');
  const info = await ev(`(() => { const d = window.EGTavernStage.debug(); const g = EGGraphics.state; return { worldCount: d.worldCount, fps: d.fps, res: g.resolution, detail: g.detail, mobile: EGGraphics.isMobile, canvas: [window.EGTavernStage.world().count] }; })()`);
  console.log('INFO', JSON.stringify(info));
  await sleep(1500); await shot('m01_center'); await perf('center', 2500);
  await ev(`window.EGTavernStage.labMode('ambient'); true`);
  await sleep(2500); await perf('living-routine', 3500); await shot('m02_living');
  await ev(`window.EGTavernStage.startFire(); true`);
  await sleep(3500); await perf('living-fire', 3000); await shot('m03_fire');
  await new Promise(r => setTimeout(r, 3500)); await shot('m04_fire2'); await perf('living-fire2', 2500);
  await ev(`window.EGTavernStage.resetScene(); window.EGTavernStage.setVenue('fight_club'); true`);
  await sleep(3500); await perf('club-call', 2500); await shot('m05_club');
  await sleep(3000); await perf('club-round', 3000); await shot('m06_club_round');
  const layout = await ev(`(() => { const p = document.querySelector('.eg-lab-panel'), m = document.querySelector('#tavern-lab-mount'); const pb = p.getBoundingClientRect(), mb = m.getBoundingClientRect(); return { scrollH: p.scrollHeight, clientH: p.clientHeight, mountH: Math.round(mb.height), vh: window.innerHeight, overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 }; })()`);
  console.log('LAYOUT', JSON.stringify(layout));
  console.log('errors', logs.length ? logs.slice(0, 5) : 'none');
  ws.close();
}
main().catch(e => { console.error('ERR', e.message); process.exitCode = 1; }).finally(async () => { try { ws && ws.close(); } catch {} try { chrome.kill(); } catch {} await sleep(200); try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} process.exit(process.exitCode || 0); });
