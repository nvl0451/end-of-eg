#!/usr/bin/env python3
"""Fast WebGL previews of Elderglen scenes in one headless Chromium session.
usage:
  preview.py --out /tmp/a.png --scene tavern --actors '[{"id":"bram"}]' [--w 960 --h 600 --t 1.3 --detail 42]
  preview.py --shots '[{"name":"a","actors":[{"id":"bram"}],"t":1.3},{"name":"b","actors":[],"t":1.3}]' --outdir /tmp [--w 960 --h 600]
Requires a static server on --base serving the ink-studio checkout root (default http://127.0.0.1:8799).
"""
import argparse, base64, json, sys, time, urllib.parse
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='')
ap.add_argument('--outdir', default='/tmp')
ap.add_argument('--scene', default='tavern')
ap.add_argument('--w', type=int, default=1280)
ap.add_argument('--h', type=int, default=720)
ap.add_argument('--art', type=int, default=2)
ap.add_argument('--t', type=float, default=1.3)
ap.add_argument('--detail', type=float, default=0)
ap.add_argument('--actors', default='[]')
ap.add_argument('--shots', default='')
ap.add_argument('--shots-file', default='')
ap.add_argument('--base', default='http://127.0.0.1:8799')
ap.add_argument('--sw', action='store_true')
a = ap.parse_args()

def expand(act):
    if act == 'core': return [{'id': i} for i in ['lord_harmon', 'lady_harmon', 'elyra', 'igan', 'bram', 'mira']]
    if act == 'tavern': return [{'id': i} for i in ['bram', 'mira', 'elyra', 'igan', 'lord_harmon', 'local_heckler', 'spy_red', 'spy_black', 'local_comedian']]
    return act

if a.shots or a.shots_file:
    shots = json.load(open(a.shots_file)) if a.shots_file else json.loads(a.shots)
    for s in shots:
        s['scene'] = s.get('scene', a.scene); s['w'] = s.get('w', a.w); s['h'] = s.get('h', a.h); s['art'] = s.get('art', a.art)
        if 'actors' in s: s['actors'] = expand(s['actors'])
        if a.detail and 'detail' not in s: s['detail'] = a.detail
        s['out'] = s.get('out') or f"{a.outdir.rstrip('/')}/{s['name']}.png"
else:
    shots = [{'name': 'preview', 'scene': a.scene, 'w': a.w, 'h': a.h, 'art': a.art, 't': a.t, 'actors': expand(json.loads(a.actors)), 'out': a.out or '/tmp/preview.png', **({'detail': a.detail} if a.detail else {})}]

with sync_playwright() as p:
    if a.sw:
        b = p.chromium.launch(headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    else:
        import os
        os.environ.setdefault('DISPLAY', '')
        b = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl'])
        print('gpu launch: chrome/metal', flush=True)
    page = b.new_context(viewport={'width': max(int(s['w'] / s['art']) for s in shots), 'height': max(int(s['h'] / s['art']) for s in shots)}, device_scale_factor=1).new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:300]))
    page.goto(a.base + '/examples/elderglen/preview.html', wait_until='load', timeout=180000)
    page.wait_for_function('() => window.__pageReady === true', timeout=180000)
    print(f'page ready in {time.time():.0f}', flush=True)
    for i, s in enumerate(shots):
        t0 = time.time()
        info = page.evaluate('(o) => window.runPreview(o)', s)
        if not info or not info.get('ok'):
            print('FAILED', s.get('name'), json.dumps(info, indent=1)[:1200]); continue
        w, h = s['w'], s['h']; aw, ah = info.get('aw', w), info.get('ah', h)
        if i > 0 and (aw > page.viewport_size['width'] or ah > page.viewport_size['height']):
            page.set_viewport_size({'width': aw, 'height': ah})
        png = info.get('png') or ''
        if png.startswith('data:image/png;base64,'):
            raw = base64.b64decode(png.split(',', 1)[1])
            if (aw, ah) != (w, h):
                from PIL import Image
                import io
                im = Image.open(io.BytesIO(raw)).convert('RGB').resize((w, h), Image.NEAREST)
                im.save(s['out'])
            else:
                open(s['out'], 'wb').write(raw)
        else:
            page.screenshot(path=s['out'], clip={'x': 0, 'y': 0, 'width': aw, 'height': ah}, timeout=120000)
        print(f"{s['name']}: {s['out']} {w}x{h} (art {aw}x{ah}) | splats {info.get('count')} | build {info.get('buildMs')}ms | frame {info.get('renderMs')}ms | total {time.time()-t0:.1f}s | compat {json.dumps(info.get('compat'))[:140]}", flush=True)
    if errs: print('errors:', ' | '.join(errs[:5]))
    b.close()
