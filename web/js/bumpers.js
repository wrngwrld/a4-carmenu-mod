// Other bumpers in the 3D model, modelled for this project by tools/make_bumpers.mjs: the A4's S line ones (model year 2019),
// and front and rear of the RS 4 (2018), with a wider body. data/sline.json and data/rs4.json say which triangles and points of Audi's mesh change. The mesh keeps its size: the new parts take the
// place of the old bumpers', and of triangles saved where the body is nearly flat.
import { unzlibSync } from '../vendor/fflate.js';
import { CarFile, HALF } from './kzb.js';
import { smooth, clamp01 } from './raster.js';
import { toHalf } from './wheels.js';

export const BUMPERS = { a4: 'Standard', sline: 'S line', rs4: 'RS4' };
const S = 2048;

const bytes = (s) => unzlibSync(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const words = (s) => { const b = bytes(s); return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

// The RS4's body is wider around the wheels, by a formula: how far a point moves outwards, and how far the wheels do
const WIDE = 0.05, TRACK = 0.035;
const step = (t) => smooth(clamp01(t));
export const widen = (x, y, z) => WIDE * Math.max(step((-1.25 - x) / 0.45), step((x - 1.05) / 0.45)) * (1 - step((y - 0.46) / 0.68)) * step((Math.abs(z) - 0.95) / 0.27);

/** widens the body in the file's bytes (dv), its light directions too, and moves the wheels out */
function widenCar(dv, src) {
  for (const name of ['Exterior', 'Glas', 'Tires']) {
    const { base, stride, nv, attrs } = src.meshLayout(name), h = 0.004;
    if (attrs[0].cnt !== 3 || attrs[1].sem !== 1) throw new Error('bumpers: unexpected vertex layout');
    for (let i = 0; i < nv; i++) {
      const o = base + i * stride, get = (k) => HALF[dv.getUint16(o + 2 * k, true)], z = get(2), s = Math.sign(z);
      if (name === 'Tires') { dv.setUint16(o + 4, toHalf(z + s * TRACK), true); continue; }
      if (Math.abs(z) < 0.94) continue;
      const x = get(0), y = get(1);
      if ((x > -1.25 && x < 1.05) || y > 1.15) continue;
      const slope = (a, b, c) => (widen(x + a, y + b, Math.abs(z) + c) - widen(x - a, y - b, Math.abs(z) - c)) / (2 * h);
      const nz = get(5) / (1 + slope(0, 0, h)), n = [get(3) - s * slope(h, 0, 0) * nz, get(4) - s * slope(0, h, 0) * nz, nz], l = Math.hypot(...n);
      dv.setUint16(o + 4, toHalf(z + s * widen(x, y, z)), true);
      if (l) n.forEach((v, k) => dv.setUint16(o + 6 + 2 * k, toHalf(v / l), true));
    }
  }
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
  for (let i = 0; i < cut.length; i += 6) {                       // points on Audi's surface: between three of its own
    const w0 = cut[i + 4] / 65535, w1 = cut[i + 5] / 65535, w = [w0, w1, 1 - w0 - w1];
    const v = Array.from({ length: 8 }, (_, k) => {
      const [a, n, c] = k < 3 ? [m.positions, 3, k] : k < 6 ? [m.normals, 3, k - 3] : [m.uvs, 2, k - 6];
      return w.reduce((sum, x, j) => sum + x * a[n * cut[i + 1 + j] + c], 0);
    }), l = Math.hypot(v[3], v[4], v[5]) || 1;
    v.forEach((x, k) => put(cut[i], k, toHalf(k > 2 && k < 6 ? x / l : x)));
  }
  for (const [mat, list] of Object.entries(d.tris)) {
    const sub = L.subs.find((s) => s.mat === +mat), t = words(list);
    if (sub.width !== 2) throw new Error('bumpers: unexpected triangle list');
    for (let i = 0; i < t.length; i += 4) for (let j = 0; j < 3; j++) dv.setUint16(sub.off + 6 * t[i] + 2 * j, t[i + 1 + j], true);
  }

  if (set.wide) widenCar(dv, src);

  // texture: the shadow around the old openings evened out, the new parts' pictures where nothing else is
  const data = Uint8Array.from(img.data), what = Uint8Array.from(region), runs = words(d.shadow);
  for (let i = 0; i < runs.length; i += 3) for (let o = runs[i] * S + runs[i + 1]; o < runs[i] * S + runs[i + 2]; o++) data[o] = Math.max(data[o], set.lift);
  for (const { box: [x, y, w, h], grey } of d.pics) {
    const px = bytes(grey);
    for (let j = 0; j < h; j++) data.set(px.subarray(j * w, (j + 1) * w), (y + j) * S + x);
  }
  for (const [x0, y0, x1, y1] of d.trims) for (let y = y0; y < y1; y++) what.fill(2, y * S + x0, y * S + x1);      // trims: dark with the black optic
  for (const [x0, y0, x1, y1] of d.paint || []) for (let y = y0; y < y1; y++) what.fill(1, y * S + x0, y * S + x1);         // the paint's colour
  return { bytes: out, atlas: { ...img, data }, region: what };
}
