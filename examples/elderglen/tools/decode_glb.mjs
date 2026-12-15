// Decode a meshopt-compressed GLB into raw attributes + textures for inspection/conversion.
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptDecoder } from '../../../src/vendor/meshoptimizer/meshopt_decoder.mjs';

const [src, outDir] = process.argv.slice(2);
const buf = fs.readFileSync(src);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
const binStart = 20 + jsonLen + 8;
const bin = buf.subarray(binStart);
await MeshoptDecoder.ready;
const views = [];
for (let i = 0; i < gltf.bufferViews.length; i++) {
  const v = gltf.bufferViews[i];
  const ext = v.extensions && v.extensions.EXT_meshopt_compression;
  if (ext) {
    const target = new Uint8Array(v.byteLength);
    const source = bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength);
    MeshoptDecoder.decodeGltfBuffer(target, ext.count, ext.byteStride, source, ext.mode, ext.filter);
    views.push(target);
  } else views.push(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
}
fs.mkdirSync(outDir, { recursive: true });
function acc(index) {
  const a = gltf.accessors[index], v = views[a.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const off = a.byteOffset || 0;
  if (a.componentType === 5126) return new Float32Array(v.buffer, v.byteOffset + off, a.count * comps);
  if (a.componentType === 5125) return new Uint32Array(v.buffer, v.byteOffset + off, a.count * comps);
  if (a.componentType === 5123) return new Uint16Array(v.buffer, v.byteOffset + off, a.count * comps);
  if (a.componentType === 5121) return new Uint8Array(v.buffer, v.byteOffset + off, a.count * comps);
  if (a.componentType === 5120) { // normalized int8
    const out = new Float32Array(a.count * comps);
    for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, v[off + i] / 127);
    return out;
  }
  throw new Error('componentType ' + a.componentType);
}
const prim = gltf.meshes[0].primitives[0];
const pos = acc(prim.attributes.POSITION), norm = acc(prim.attributes.NORMAL), uv = acc(prim.attributes.TEXCOORD_0), idx = acc(prim.indices);
fs.writeFileSync(path.join(outDir, 'pos.f32'), Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength));
fs.writeFileSync(path.join(outDir, 'norm.f32'), Buffer.from(norm.buffer, norm.byteOffset, norm.byteLength));
fs.writeFileSync(path.join(outDir, 'uv.f32'), Buffer.from(uv.buffer, uv.byteOffset, uv.byteLength));
fs.writeFileSync(path.join(outDir, 'idx.u32'), Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength));
console.log('verts', pos.length / 3, 'tris', idx.length / 3, 'uv', uv.length / 2);
// images: write bufferView bytes with .jpg/.png, then convert to PNG with PIL separately
for (const [i, img] of (gltf.images || []).entries()) {
  const v = views[img.bufferView];
  const ext2 = img.mimeType === 'image/png' ? '.png' : '.jpg';
  const name = (img.name || ('image' + i)).replace(/[^a-z0-9_]/gi, '_') + ext2;
  fs.writeFileSync(path.join(outDir, name), Buffer.from(v.buffer, v.byteOffset, v.byteLength));
  console.log('image', name, v.byteLength);
}
