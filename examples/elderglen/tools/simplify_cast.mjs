#!/usr/bin/env node
// Stage 2 of the GLB -> Ink Studio character pipeline.
// Simplifies the pre-collapsed UV mesh with Ink Studio's own seam-locking quadric simplifier
// (KIT.procedural.geometry.simplifyQEM) and writes the reduced geometry (points, triangles, corner UVs).
// Usage: node simplify_cast.mjs <work_dir> [targetTriangles=20000] [mira,bram]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const studio = require(path.resolve(process.cwd(), 'index.js'));
const KIT = studio.load().KIT, QEM = KIT.procedural.geometry.simplifyQEM;
const work = process.argv[2] || '/tmp/eg/meshwork';
const target = +(process.argv[3] || 20000);
const names = (process.argv[4] || 'mira,bram').split(',');
for (const name of names) {
  const t0 = Date.now();
  const pre = JSON.parse(fs.readFileSync(path.join(work, name + '_pre.json'), 'utf8'));
  const res = QEM({ points: pre.points, triangles: pre.triangles, uvs: pre.uvs }, { target, preserveBoundary: true });
  const out = path.join(work, name + '_reduced.json');
  fs.writeFileSync(out, JSON.stringify({ status: res.status, work: res.work, points: res.points.map(p => p.map(v => +v.toFixed(6))),
    triangles: res.triangles, uvs: res.uvs, sourceFaces: res.sourceFaces, pointMap: res.pointMap }));
  console.log(`${name}: ${pre.triangles.length} -> ${res.triangles.length} tris, ${res.points.length} verts, status ${res.status}, collapsed ${res.work.collapsed}, rejected ${res.work.rejected}, ${(Date.now() - t0) / 1000}s -> ${out}`);
}
