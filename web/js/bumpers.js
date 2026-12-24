// Other bumpers in the 3D model, modelled for this project by tools/make_bumpers.mjs: the A4's S line ones (model year 2019),
// and front and rear of the RS 4 (2018), with a wider body. data/sline.json and data/rs4.json say which triangles and points of Audi's mesh change. The mesh keeps its size: the new parts take the
// place of the old bumpers', and of triangles saved where the body is nearly flat.
import { unzlibSync } from '../vendor/fflate.js';
import { CarFile, HALF } from './kzb.js';
import { toHalf } from './wheels.js';

export const BUMPERS = { a4: 'Standard', sline: 'S line', rs4: 'RS4' };
const S = 2048;

const bytes = (s) => unzlibSync(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const words = (s) => { const b = bytes(s); return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

/** a point on Audi's surface, by [slot, three points of the mesh, two weights]: its eight values */
export function between(m, [, a, b, c, w0, w1]) {
  const w = [w0 / 65535, w1 / 65535, 1 - w0 / 65535 - w1 / 65535], I = [a, b, c];
  return Array.from({ length: 8 }, (_, k) => {
    const [from, n, at] = k < 3 ? [m.positions, 3, k] : k < 6 ? [m.normals, 3, k - 3] : [m.uvs, 2, k - 6];
    return w.reduce((sum, x, j) => sum + x * from[n * I[j] + at], 0);
  });
}

/** {bytes, atlas, region}: the car menu file with these bumpers in its mesh (texture not yet written), the body texture's pixels
 *  and what its texels are (as atlasMasks in build.js). from: the file so far; img: its body texture; region: of the
 *  file with Audi's bumpers; set: data/sline.json or data/rs4.json */
export function otherBumpers(from, model, img, region, set) {
  const d = set[model.id], out = Uint8Array.from(from), dv = new DataView(out.buffer), src = new CarFile(from, model);
  const L = src.meshLayout('Exterior'), st = L.stride;
  if (L.attrs.map((a) => `${a.sem}:${a.cnt}`).join() !== '0:3,1:3,3:2') throw new Error('bumpers: unexpected vertex layout');
  const m = src.mesh('Exterior');
  const put = (slot, k, half) => dv.setUint16(L.base + slot * st + 2 * k, half, true);
  const own = words(d.own), cut = words(d.cut);
  for (let i = 0; i < own.length; i += 9) for (let k = 0; k < 8; k++) put(own[i], k, own[i + 1 + k]);
  const lie = (slot, v) => { const l = Math.hypot(v[3], v[4], v[5]) || 1; v.forEach((x, k) => put(slot, k, toHalf(k > 2 && k < 6 ? x / l : x))); };
  for (let i = 0; i < cut.length; i += 6) lie(cut[i], between(m, cut.subarray(i, i + 6)));              // points on Audi's surface
  const moved = d.moved ? words(d.moved) : [];                    // the same, moved outwards and turned: the wider body
  for (let i = 0; i < moved.length; i += 12) lie(moved[i], between(m, moved.subarray(i, i + 6)).map((x, k) => (k < 6 ? x + HALF[moved[i + 6 + k]] : x)));
  for (const [mat, list] of Object.entries(d.tris)) {
    const sub = L.subs.find((s) => s.mat === +mat), t = words(list);
    if (sub.width !== 2) throw new Error('bumpers: unexpected triangle list');
    for (let i = 0; i < t.length; i += 4) for (let j = 0; j < 3; j++) dv.setUint16(sub.off + 6 * t[i] + 2 * j, t[i + 1 + j], true);
  }

  if (set.track) {                                               // the wheels move out with the body
    const { base, stride, nv } = src.meshLayout('Tires');
    for (let i = 0; i < nv; i++) { const o = base + i * stride + 4, z = HALF[dv.getUint16(o, true)]; dv.setUint16(o, toHalf(z + Math.sign(z) * set.track), true); }
  }

  // texture: the shadow around the old openings evened out, the new parts' pictures where nothing else is
  const data = Uint8Array.from(img.data), what = Uint8Array.from(region), runs = words(d.shadow);
  for (let i = 0; i < runs.length; i += 3) for (let o = runs[i] * S + runs[i + 1]; o < runs[i] * S + runs[i + 2]; o++) data[o] = Math.max(data[o], set.lift);
  for (const { box: [x, y, w, h], grey } of d.pics) {
    const px = bytes(grey);
    for (let j = 0; j < h; j++) data.set(px.subarray(j * w, (j + 1) * w), (y + j) * S + x);
  }
  for (const [x0, y0, x1, y1] of d.plain || []) for (let y = y0; y < y1; y++) what.fill(0, y * S + x0, y * S + x1);         // as drawn, in the place of the old grille
  for (const [x0, y0, x1, y1] of d.trims) for (let y = y0; y < y1; y++) what.fill(2, y * S + x0, y * S + x1);      // trims: dark with the black optic
  for (const [x0, y0, x1, y1] of d.titan || []) for (let y = y0; y < y1; y++) what.fill(3, y * S + x0, y * S + x1);         // trims: only darker with the black optic
  for (const [x0, y0, x1, y1] of d.paint || []) for (let y = y0; y < y1; y++) what.fill(1, y * S + x0, y * S + x1);         // the paint's colour
  return { bytes: out, atlas: { ...img, data }, region: what };
}
