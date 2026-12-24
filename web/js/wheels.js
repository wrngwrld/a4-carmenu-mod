// Another rim design: the A5's wheels (tyre and rim, from CARMENU_AU493.kzb of the same firmware) in place of
// the A4 Avant's, in the 3D model. Everything stays in place: the A5 wheel has fewer vertices and triangles
// than the A4 one, so the rest is filled with copies of its last vertex and empty triangles. In the body texture
// the A5 wheel only uses the A4 wheel's own area and texels nothing else uses, so its texture coordinates stay
// as they are and its texels are copied over. The main menu picture shows the A5 rim already.
// Or one of the own wheels (data/wheels.json, made by tools/make_wheels.py): see ownWheels below. Every design in every size: resize.
import { CarFile, HALF, MAT } from './kzb.js';
import { decodePng } from './png.js';
import { fillTriangles, maxFilter } from './raster.js';

export const DONOR = {
  name: 'CARMENU_AU493', label: 'A5', sha: '345aae679ff08f628111e69cb6ec9bd90a8db1f5a9dd83ecedd2b33781b056a3',
  meshes: { Tires: 'AU493_Wheels' }, images: { ATLAS: 'Car_Tex/AU493_Atlas_BW.png' },
};
/** the wheels modelled for this project: key in data/wheels.json -> name */
export const OWN = { yspoke: '5-Y-spoke', rotor: 'Rotor', blade: '5-twin-spoke', fork: '10-Y-spoke' };
/** rim sizes in inches: the smallest and the largest, and how large a design is as it comes: Audi's in the model, and the own ones */
export const SIZES = { min: 17, max: 21, audi: 19, own: 20 };
export const rimSize = (opts) => opts.rimSize || (OWN[opts.wheels] ? SIZES.own : SIZES.audi);
const TIRES = 'Tires', ATLAS = 'ATLAS';

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** float -> half float bits (round to nearest) */
export function toHalf(v) {
  f32[0] = v;
  const x = u32[0], sign = (x >>> 16) & 0x8000;
  const e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff;
  if (e >= 31) return sign | 0x7c00;
  if (e <= 0) {
    if (e < -10) return sign;
    const mm = (m | 0x800000) >> (1 - e);
    return sign | ((mm + 0x1000) >> 13);
  }
  return (sign | (e << 10) | (m >> 13)) + ((m >> 12) & 1);
}

/** pixel mask (S x S) of a mesh's texture coordinates, all its triangles */
function uvMask(mesh, S) {
  const tris = [];
  for (const { indices } of mesh.subs) {
    for (let i = 0; i < indices.length; i += 3) {
      let mu = Infinity, mv = Infinity;
      for (let k = 0; k < 3; k++) {
        mu = Math.min(mu, mesh.uvs[2 * indices[i + k]]);
        mv = Math.min(mv, mesh.uvs[2 * indices[i + k] + 1]);
      }
      const fu = Math.floor(mu), fv = Math.floor(mv);
      for (let k = 0; k < 3; k++) tris.push((mesh.uvs[2 * indices[i + k]] - fu) * S, (1 - (mesh.uvs[2 * indices[i + k] + 1] - fv)) * S);
    }
  }
  return fillTriangles(new Uint8Array(S * S), S, S, tris);
}

/** centre of each wheel (by the sign of x and z) of the tyre material */
function wheelCentres(mesh, rubber) {
  const box = {};
  const sub = mesh.subs.find((s) => s.mat === rubber);
  for (const i of sub.indices) {
    const x = mesh.positions[3 * i], y = mesh.positions[3 * i + 1], z = mesh.positions[3 * i + 2];
    const k = `${Math.sign(x)}${Math.sign(z)}`;
    const b = box[k] ||= [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    [x, y, z].forEach((v, a) => { b[a] = Math.min(b[a], v); b[a + 3] = Math.max(b[a + 3], v); });
  }
  if (Object.keys(box).length !== 4) throw new Error('wheels: expected four wheels');
  return Object.fromEntries(Object.entries(box).map(([k, b]) => [k, [0, 1, 2].map((a) => (b[a] + b[a + 3]) / 2)]));
}

/** {bytes, atlas}: the car menu file with the A5 wheels in its mesh (texture not yet written) and the
 *  body texture's pixels with the A5 wheel's texels in it. donor: the bytes of CARMENU_AU493. */
export function swapWheels(orig, model, donor) {
  const out = Uint8Array.from(orig);
  const src = new CarFile(orig, model), don = new CarFile(donor, DONOR);
  const L4 = src.meshLayout(TIRES), L5 = don.meshLayout(TIRES);
  const shape = (L) => L.attrs.map((a) => `${a.sem}:${a.typ}:${a.cnt}`).join();
  if (L4.stride !== L5.stride || shape(L4) !== shape(L5)) throw new Error('wheels: vertex layouts differ');
  if (L5.nv > L4.nv) throw new Error('wheels: too many vertices');
  const m4 = src.mesh(TIRES), m5 = don.mesh(TIRES);
  const c4 = wheelCentres(m4, MAT.RUBBER), c5 = wheelCentres(m5, MAT.RUBBER);

  // vertices: the A5's, each wheel moved onto the A4 wheel's place; the rest copies of the last one
  const st = L4.stride, dv = new DataView(out.buffer);
  for (let v = 0; v < L4.nv; v++) {
    const s = Math.min(v, L5.nv - 1);
    out.set(donor.subarray(L5.base + s * st, L5.base + (s + 1) * st), L4.base + v * st);
    const p = [0, 1, 2].map((a) => m5.positions[3 * s + a]);
    const k = `${Math.sign(p[0])}${Math.sign(p[2])}`;
    for (let a = 0; a < 3; a++) dv.setUint16(L4.base + v * st + 2 * a, toHalf(p[a] + c4[k][a] - c5[k][a]), true);
  }
  // triangles: the A5's tyre and rim lists in the A4's, the rest empty (all three corners the same vertex)
  for (const sub of L4.subs) {
    const from = m5.subs.find((s) => s.mat === sub.mat);
    if (!from) throw new Error(`wheels: no material for ${sub.mat}`);
    if (from.indices.length > sub.cnt) throw new Error('wheels: too many triangles');
    const last = from.indices[from.indices.length - 1];
    for (let i = 0; i < sub.cnt; i++) {
      const idx = i < from.indices.length ? from.indices[i] : last;
      if (sub.width === 2) dv.setUint16(sub.off + 2 * i, idx, true); else dv.setUint32(sub.off + 4 * i, idx, true);
    }
  }

  // texture: the A5 wheel's texels; the A4 wheel's own texels that are left over flat (they pack small)
  const a4 = src.image(ATLAS).img, a5 = don.image(ATLAS).img;
  if (a4.width !== a5.width || a4.height !== a5.height || a4.channels !== 1 || a5.channels !== 1) {
    throw new Error('wheels: textures differ');
  }
  const S = a4.width;
  const take = maxFilter(uvMask(m5, S), S, S, 9), old = maxFilter(uvMask(m4, S), S, S, 5);
  const data = Uint8Array.from(a4.data);
  for (let i = 0; i < data.length; i++) {
    if (take[i]) data[i] = a5.data[i];
    else if (old[i]) data[i] = 0;
  }
  return { bytes: out, atlas: { ...a4, data } };
}

// 20 inch look: the rim a bit larger than Audi's (0.3755), the tyre's side wall narrower to match. The tyre's outside
// stays, so the car keeps its height. TYRE: the side wall's rings, radius -> new radius.
const RIM_R = 0.398, DEPTH = 0.3755, LIP = 0.176;               // LIP: the lip's place outwards of the tyre's centre
const TYRE = [[0.3755, 0.398], [0.4055, 0.424], [0.4715, 0.476]];
const FRONT = { x: 339.8, y: 1446.7, cap: 27 };                 // the wheel's front view in the body texture, pixels; the hub cap inside stays the car's own, with more contrast

/** {bytes, atlas} as swapWheels: one of the own wheels (key of OWN) in place of the A4 rim. set: data/wheels.json */
export function ownWheels(orig, model, set, key) {
  const w = set[key], nv = w.p.length / 3;
  const out = Uint8Array.from(orig), dv = new DataView(out.buffer);
  const src = new CarFile(orig, model), L = src.meshLayout(TIRES), m = src.mesh(TIRES);
  const centre = wheelCentres(m, MAT.RUBBER), st = L.stride;
  const at = (i) => `${Math.sign(m.positions[3 * i])}${Math.sign(m.positions[3 * i + 2])}`;
  const rimSub = L.subs.find((s) => s.mat === MAT.RIM), rim = m.subs.find((s) => s.mat === MAT.RIM);
  const rubber = m.subs.find((s) => s.mat === MAT.RUBBER);
  if (rimSub.width !== 2 || 4 * w.t.length > rimSub.cnt) throw new Error('wheels: too many triangles');
  const slots = {};                                             // the A4 rim's vertices, by wheel
  for (const i of new Set(rim.indices)) (slots[at(i)] ||= []).push(i);
  const S = 2048;
  let n = 0;
  for (const [k, c] of Object.entries(centre)) {
    const side = k.endsWith('-1') ? -1 : 1;                     // the car's other side: turned by 180 degrees
    const ids = slots[k].sort((a, b) => a - b);
    if (ids.length < nv) throw new Error('wheels: too many vertices');
    ids.forEach((id, j) => {                                    // left-over vertices: copies of the last one
      const s = Math.min(j, nv - 1), [x, y, z] = w.p.slice(3 * s, 3 * s + 3);
      [c[0] + side * x * RIM_R, c[1] + y * RIM_R, c[2] + side * (LIP + z * DEPTH),
        side * w.n[3 * s], w.n[3 * s + 1], side * w.n[3 * s + 2],
        (FRONT.x + w.uv[2 * s] * set.px) / S, 1 - (FRONT.y - w.uv[2 * s + 1] * set.px) / S,
      ].forEach((v, a) => dv.setUint16(L.base + id * st + 2 * a, toHalf(v), true));
    });
    for (const t of w.t) dv.setUint16(rimSub.off + 2 * n++, ids[t], true);
  }
  const last = dv.getUint16(rimSub.off + 2 * (n - 1), true);
  while (n < rimSub.cnt) dv.setUint16(rimSub.off + 2 * n++, last, true);
  for (const i of new Set(rubber.indices)) {
    const c = centre[at(i)], dx = m.positions[3 * i] - c[0], dy = m.positions[3 * i + 1] - c[1], r = Math.hypot(dx, dy);
    const ring = TYRE.find(([a]) => Math.abs(a - r) < 0.003);
    if (!ring) continue;
    dv.setUint16(L.base + i * st, toHalf(c[0] + (dx * ring[1]) / r), true);
    dv.setUint16(L.base + i * st + 2, toHalf(c[1] + (dy * ring[1]) / r), true);
  }

  const a4 = src.image(ATLAS).img, data = Uint8Array.from(a4.data);
  const tex = decodePng(Uint8Array.from(atob(w.png), (c) => c.charCodeAt(0)));
  const x0 = Math.round(FRONT.x - set.size / 2), y0 = Math.round(FRONT.y - set.size / 2);
  for (let y = y0; y < y0 + set.size; y++) {
    for (let x = x0; x < x0 + set.size; x++) {
      const dx = x - FRONT.x, dy = y - FRONT.y, r = Math.hypot(dx, dy);
      if (r < set.px) data[y * S + x] = r < FRONT.cap ? Math.min(255, 20 + Math.max(0, a4.data[y * S + x] - 95) * 1.4) : tex.data[(y - y0) * set.size + x - x0];
    }
  }
  return { bytes: out, atlas: { ...a4, data } };
}

const INCH = 0.0127 / 0.6684;                                  // radius per inch of diameter, in the model's units
/** the car menu file with its rims in another size: they grow around the hub, the tyre's side wall gives way and its outside
 *  stays, so the car keeps its height. bytes: from ownWheels, swapWheels or Audi's; wheels: which design it has */
export function resize(bytes, model, opts) {
  const step = rimSize(opts) - (OWN[opts.wheels] ? SIZES.own : SIZES.audi);
  if (!step) return bytes;
  const out = Uint8Array.from(bytes), dv = new DataView(out.buffer), src = new CarFile(bytes, model), L = src.meshLayout(TIRES), m = src.mesh(TIRES);
  const centre = wheelCentres(m, MAT.RUBBER), used = (mat) => new Set(m.subs.find((s) => s.mat === mat).indices);
  const place = (i) => { const c = centre[`${Math.sign(m.positions[3 * i])}${Math.sign(m.positions[3 * i + 2])}`], dx = m.positions[3 * i] - c[0], dy = m.positions[3 * i + 1] - c[1]; return [c, dx, dy, Math.hypot(dx, dy)]; };
  const rim = used(MAT.RIM), rubber = used(MAT.RUBBER), far = (ids) => [...ids].reduce((q, i) => Math.max(q, place(i)[3]), 0);
  const from = far(rim), to = from + step * INCH, end = far(rubber);
  const move = (i, scale) => { const [c, dx, dy, r] = place(i), k = scale(r); [c[0] + dx * k, c[1] + dy * k].forEach((v, a) => dv.setUint16(L.base + i * L.stride + 2 * a, toHalf(v), true)); };
  for (const i of rim) move(i, () => to / from);
  for (const i of rubber) if (!rim.has(i)) move(i, (r) => (r <= from ? to / from : r >= end ? 1 : (to + ((r - from) * (end - to)) / (end - from)) / r));
  return out;
}

/** quick check that a value written as half float reads back (used by the tests) */
export const halfRoundTrip = (v) => HALF[toHalf(v)];
