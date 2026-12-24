// Another rim design: the A5's wheels (tyre and rim, from CARMENU_AU493.kzb of the same firmware) in place of
// the A4 Avant's, in the 3D model. Everything stays in place: the A5 wheel has fewer vertices and triangles
// than the A4 one, so the rest is filled with copies of its last vertex and empty triangles. In the body texture
// the A5 wheel only uses the A4 wheel's own area and texels nothing else uses, so its texture coordinates stay
// as they are and its texels are copied over. The main menu picture shows the A5 rim already.
// Or one of the own wheels (data/wheels.json, made by tools/make_wheels.py): see ownWheels below. Every design in every size: resize.
import { CarFile, HALF, MAT } from './kzb.js';
import { decodePng } from './png.js';
import { fillTriangles, maxFilter } from './raster.js';
import { borrowed, RIMS } from './rims.js';

export const DONOR = {
  name: 'CARMENU_AU493', label: 'A5', sha: '345aae679ff08f628111e69cb6ec9bd90a8db1f5a9dd83ecedd2b33781b056a3',
  meshes: { Tires: 'AU493_Wheels' }, images: { ATLAS: 'Car_Tex/AU493_Atlas_BW.png' },
};
/** the wheels modelled for this project: key in data/wheels.json -> name */
export const OWN = { yspoke: '5-Y-spoke', rotor: 'Rotor', blade: '5-twin-spoke', fork: '10-Y-spoke' };
/** is this a design that is put in place of the car's rim, in this project's form? The four own ones, and Audi's of other cars */
export const isPut = (key) => !!(OWN[key] || RIMS[key]);
/** rim sizes in inches: the smallest and the largest, and how large a design is as it comes: Audi's in the model, and the own ones */
export const SIZES = { min: 17, max: 23, audi: 19, own: 20 };
/** sizes: the car's own ones, if it has others (model.rims) */
export const rimSize = (opts, sizes = SIZES) => (opts.rimSize ? Math.max(sizes.min, Math.min(sizes.max, opts.rimSize)) : isPut(opts.wheels) ? SIZES.own : sizes.audi);
/** how many mm one unit of the A4's model is */
export const UNIT = 668.4;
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

/** {bytes, atlas} as swapWheels: one of the own wheels (key of OWN) in place of the car's rim, or Audi's rim of another car (key of
 *  RIMS; from: {bytes, model} of that car). set: data/wheels.json */
export function ownWheels(orig, model, set, key, from) {
  const out = Uint8Array.from(orig), dv = new DataView(out.buffer);
  const src = new CarFile(orig, model), L = src.meshLayout(TIRES), m = src.mesh(TIRES);
  const centre = wheelCentres(m, MAT.RUBBER), st = L.stride;
  const at = (i) => `${Math.sign(m.positions[3 * i])}${Math.sign(m.positions[3 * i + 2])}`;
  const rimSub = L.subs.find((s) => s.mat === MAT.RIM), rim = m.subs.find((s) => s.mat === MAT.RIM);
  const rubber = m.subs.find((s) => s.mat === MAT.RUBBER);
  if (rimSub.width !== 2) throw new Error('wheels: triangles not understood');
  const slots = {};                                             // the A4 rim's vertices, by wheel
  for (const i of new Set(rim.indices)) (slots[at(i)] ||= []).push(i);
  const disc = rubber.indices.some((i) => { const c = centre[at(i)]; return Math.hypot(m.positions[3 * i] - c[0], m.positions[3 * i + 1] - c[1]) < c[1] / 2; });      // some cars have it with the tyre: it stays
  const w = OWN[key] ? set[key] : borrowed(key, from.bytes, from.model, { tris: Math.floor(rimSub.cnt / 12), verts: Math.min(...Object.values(slots).map((s) => s.length)), disc }, set), nv = w.p.length / 3;
  if (4 * w.t.length > rimSub.cnt) throw new Error('wheels: too many triangles');
  // The A4's wheel is where it was measured; the other cars' (model.front) are a little different, and drawn to another scale
  const a4 = src.image(ATLAS).img, S = a4.width, z = S / 2048, front = model.front || FRONT, k = model.unit ? UNIT / model.unit : 1, rimR = RIM_R * k;
  const used = [...new Set(rim.indices)], lip = model.front ? used.reduce((q, i) => Math.max(q, Math.abs(m.positions[3 * i + 2]) - Math.abs(centre[at(i)][2])), 0) - 0.001 : LIP;
  let n = 0;
  for (const [key, c] of Object.entries(centre)) {
    const side = key.endsWith('-1') ? -1 : 1;                     // the car's other side: turned by 180 degrees
    const ids = slots[key].sort((a, b) => a - b);
    if (ids.length < nv) throw new Error('wheels: too many vertices');
    ids.forEach((id, j) => {                                    // left-over vertices: copies of the last one
      const s = Math.min(j, nv - 1), [x, y, depth] = w.p.slice(3 * s, 3 * s + 3);
      [c[0] + side * x * rimR, c[1] + y * rimR, c[2] + side * (lip + depth * DEPTH * k),
        side * w.n[3 * s], w.n[3 * s + 1], side * w.n[3 * s + 2],
        (front.x + w.uv[2 * s] * set.px * z) / S, 1 - (front.y - w.uv[2 * s + 1] * set.px * z) / S,
      ].forEach((v, a) => dv.setUint16(L.base + id * st + 2 * a, toHalf(v), true));
    });
    for (const t of w.t) dv.setUint16(rimSub.off + 2 * n++, ids[t], true);
  }
  const last = dv.getUint16(rimSub.off + 2 * (n - 1), true);
  while (n < rimSub.cnt) dv.setUint16(rimSub.off + 2 * n++, last, true);
  if (model.front) fitTyre(dv, L, m, centre, used, rubber.indices, rimR);
  else for (const i of new Set(rubber.indices)) {
    const c = centre[at(i)], dx = m.positions[3 * i] - c[0], dy = m.positions[3 * i + 1] - c[1], r = Math.hypot(dx, dy);
    const ring = TYRE.find(([a]) => Math.abs(a - r) < 0.003);
    if (!ring) continue;
    dv.setUint16(L.base + i * st, toHalf(c[0] + (dx * ring[1]) / r), true);
    dv.setUint16(L.base + i * st + 2, toHalf(c[1] + (dy * ring[1]) / r), true);
  }

  const data = Uint8Array.from(a4.data);
  const tex = w.pixels ? { data: w.pixels } : decodePng(Uint8Array.from(atob(w.png), (c) => c.charCodeAt(0)));
  const size = Math.round(set.size * z), x0 = Math.round(front.x - size / 2), y0 = Math.round(front.y - size / 2);
  for (let y = y0; y < y0 + size; y++) {
    for (let x = x0; x < x0 + size; x++) {
      const dx = x - front.x, dy = y - front.y, r = Math.hypot(dx, dy) / z;
      if (r < set.px) data[y * S + x] = r < FRONT.cap && !w.pixels ? Math.min(255, 20 + Math.max(0, a4.data[y * S + x] - 95) * 1.4) : tex.data[Math.min(set.size - 1, Math.floor((y - y0) / z)) * set.size + Math.min(set.size - 1, Math.floor((x - x0) / z))];
    }
  }
  return { bytes: out, atlas: { ...a4, data } };
}

/** the tyre's side wall goes from the new rim's edge to the tyre's outside, which stays */
function fitTyre(dv, L, m, centre, rim, rubber, to) {
  const place = (i) => { const c = centre[`${Math.sign(m.positions[3 * i])}${Math.sign(m.positions[3 * i + 2])}`], dx = m.positions[3 * i] - c[0], dy = m.positions[3 * i + 1] - c[1]; return [c, dx, dy, Math.hypot(dx, dy)]; };
  const far = (ids) => ids.reduce((q, i) => Math.max(q, place(i)[3]), 0), from = far(rim), all = [...new Set(rubber)], end = far(all);
  for (const i of all) {
    const [c, dx, dy, r] = place(i), k = r <= from ? to / from : r >= end ? 1 : (to + ((r - from) * (end - to)) / (end - from)) / r;
    [c[0] + dx * k, c[1] + dy * k].forEach((v, a) => dv.setUint16(L.base + i * L.stride + 2 * a, toHalf(v), true));
  }
}

const INCH = 0.0127 / 0.6684;                                  // radius per inch of diameter, in the model's units
/** the car menu file with its rims in another size: they grow around the hub, the tyre's side wall gives way and its outside
 *  stays, so the car keeps its height. bytes: from ownWheels, swapWheels or Audi's; wheels: which design it has */
export function resize(bytes, model, opts) {
  const sizes = model.rims || SIZES, step = rimSize(opts, sizes) - (isPut(opts.wheels) ? SIZES.own : sizes.audi);
  if (!step) return bytes;
  const out = Uint8Array.from(bytes), dv = new DataView(out.buffer), src = new CarFile(bytes, model), L = src.meshLayout(TIRES), m = src.mesh(TIRES);
  const centre = wheelCentres(m, MAT.RUBBER), used = (mat) => new Set(m.subs.find((s) => s.mat === mat).indices);
  const place = (i) => { const c = centre[`${Math.sign(m.positions[3 * i])}${Math.sign(m.positions[3 * i + 2])}`], dx = m.positions[3 * i] - c[0], dy = m.positions[3 * i + 1] - c[1]; return [c, dx, dy, Math.hypot(dx, dy)]; };
  const rim = used(MAT.RIM), rubber = used(MAT.RUBBER), far = (ids) => [...ids].reduce((q, i) => Math.max(q, place(i)[3]), 0);
  const from = far(rim), to = from + step * INCH * (model.unit ? UNIT / model.unit : 1), end = far(rubber);
  const move = (i, scale) => { const [c, dx, dy, r] = place(i), k = scale(r); [c[0] + dx * k, c[1] + dy * k].forEach((v, a) => dv.setUint16(L.base + i * L.stride + 2 * a, toHalf(v), true)); };
  for (const i of rim) move(i, () => to / from);
  for (const i of rubber) if (!rim.has(i)) move(i, (r) => (r <= from ? to / from : r >= end ? 1 : (to + ((r - from) * (end - to)) / (end - from)) / r));
  return out;
}

/** the lowest a car can go in cm: down to the ground, as with an air suspension; and from where on its wheels lean in at the top, by how
 *  many degrees at the lowest at least. The RS4's sills are lower */
const LOW = { max: 20, lean: 11, by: 3 }, RS4 = 17;
export const lowest = (model, bumpers) => { const low = model.low || LOW; return bumpers === 'rs4' ? { ...low, lean: 9, max: Math.min(low.max, RS4) } : low; };
/** how much the wheels lean, in degrees */
export const camber = (model, lowerCm, bumpers) => { const { max, lean, by } = lowest(model, bumpers); return (by * Math.max(0, Math.min(max, lowerCm) - lean)) / (max - lean); };

const CELL = 0.008, GAP = 0.004, WIDER = 0.045;                // measuring grid; what stays free under the wing; how far wheels may move out at most
const MOST = Math.tan((5 * Math.PI) / 180);                   // more would look odd
/** the car menu file with the wheels of a very low car flush with the wings: they lean in at the top, around their hubs, a little or as
 *  much as it takes to fit under the wing (up to a limit, then they move in), each axle by itself.
 *  dy: how far the body is lowered, in the model's units */
export function lean(bytes, model, opts, dy) {
  const slope = Math.tan((camber(model, opts.lowerCm, opts.bumpers) * Math.PI) / 180);
  if (!slope) return bytes;
  const out = Uint8Array.from(bytes), dv = new DataView(out.buffer), src = new CarFile(bytes, model), L = src.meshLayout(TIRES), T = src.mesh(TIRES), E = src.mesh('Exterior');
  const centre = wheelCentres(T, MAT.RUBBER), wide = T.positions.reduce((q, v, i) => (i % 3 === 2 ? Math.max(q, v) : q), 0);
  const shift = {}, tilt = {}, limit = {};
  for (const k of ['-11', '11']) {                               // the front and the rear wheel on the side z > 0
    const [cx, cy] = centre[k], n = Math.ceil((2.6 * cy) / CELL), x0 = cx - 1.3 * cy, skin = new Float32Array(n * n).fill(-9), wheel = new Float32Array(n * n).fill(-9);
    // the outermost point of each cell of a side view (paint), or the highest of a view from above (over)
    const draw = (buf, p, rows) => {
      const e = [p[1][0] - p[0][0], p[1][1] - p[0][1]], f = [p[2][0] - p[0][0], p[2][1] - p[0][1]], area = e[0] * f[1] - e[1] * f[0];
      if (Math.abs(area) < 1e-9) return;
      const range = (a, o) => [Math.max(0, Math.floor((Math.min(p[0][a], p[1][a], p[2][a]) - o) / CELL)), Math.min((a ? rows : n) - 1, Math.ceil((Math.max(p[0][a], p[1][a], p[2][a]) - o) / CELL))];
      const [xa, xb] = range(0, x0), [ya, yb] = range(1, 0);
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const X = (x + 0.5) * CELL + x0 - p[0][0], Y = (y + 0.5) * CELL - p[0][1], u = (X * f[1] - Y * f[0]) / area, w = (e[0] * Y - e[1] * X) / area;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const z = p[0][2] + u * (p[1][2] - p[0][2]) + w * (p[2][2] - p[0][2]);
        if (z > buf[y * n + x]) buf[y * n + x] = z;
      }
    };
    const paint = (buf, p) => draw(buf, p, n), over = (buf, p) => draw(buf, p, Math.ceil(1.7 / CELL));
    const near = (p) => p.some((q) => Math.abs(q[0] - cx) < 1.3 * cy) && p.every((q) => q[2] > 0);
    const corner = (g, i) => [g.positions[3 * i], g.positions[3 * i + 1], g.positions[3 * i + 2]];
    for (const { mat, indices } of E.subs) {
      if (mat !== MAT.PAINT && mat !== MAT.PLASTIC && mat !== MAT.PLASTIC_DARK) continue;
      for (let i = 0; i < indices.length; i += 3) {
        const v = [indices[i], indices[i + 1], indices[i + 2]], p = v.map((q) => corner(E, q));
        if (!near(p) || (p[0][2] + p[1][2] + p[2][2]) / 3 < wide - 0.22 || v.reduce((q, a) => q + E.normals[3 * a + 2] / 3, 0) < 0.45) continue;      // the outside of the wing, not the arch behind it
        for (const q of p) q[1] += dy;
        paint(skin, p);
      }
    }
    for (const { indices } of T.subs) for (let i = 0; i < indices.length; i += 3) {
      const p = [indices[i], indices[i + 1], indices[i + 2]].map((q) => corner(T, q));
      if (near(p)) paint(wheel, p);
    }
    // leaning moves a point by its height above the hub: how much room is left at a slope, and which slope makes room for a shift
    const cells = [];
    for (let i = 0; i < n * n; i++) if (skin[i] > 0 && wheel[i] > 0) cells.push([skin[i] - wheel[i] - GAP, (Math.floor(i / n) + 0.5) * CELL - cy]);
    const room = (s) => cells.reduce((q, [free, up]) => Math.min(q, free + up * s), 9);
    const axle = k[0] === '-' ? -1 : 1, want = cells.length ? Math.max(0, Math.min(room(slope), WIDER)) : 0;
    let s = slope;
    for (const [free, up] of cells) if (up > 0.4 * cy && want - free > up * s) s = Math.min(MOST, (want - free) / up);
    tilt[axle] = s;
    shift[axle] = cells.length ? Math.min(want, room(s)) : want;
    // from above: how high a wheel may reach below the wing and the bonnet
    const zn = Math.ceil(1.7 / CELL), roof = new Float32Array(n * zn).fill(-9);
    for (const { mat, indices } of E.subs) {
      if (mat !== MAT.PAINT && mat !== MAT.PLASTIC && mat !== MAT.PLASTIC_DARK) continue;
      for (let i = 0; i < indices.length; i += 3) {
        const v = [indices[i], indices[i + 1], indices[i + 2]], p = v.map((q) => corner(E, q));
        if (!near(p) || Math.min(p[0][1], p[1][1], p[2][1]) < cy || v.reduce((q, a) => q + E.normals[3 * a + 1] / 3, 0) < 0.12) continue;
        over(roof, p.map(([x, y, z]) => [x, z, y + dy]));
      }
    }
    limit[axle] = (x, z) => { let y = 9; for (let a = -4; a <= 4; a += 2) for (let b = -4; b <= 4; b += 2) { const X = Math.floor((x - x0) / CELL) + a, Z = Math.floor(z / CELL) + b, r = X >= 0 && Z >= 0 && X < n && Z < zn ? roof[Z * n + X] : -9; if (r > 0) y = Math.min(y, r); } return y - 7 * GAP; };
  }
  for (let i = 0; i < L.nv; i++) {
    const [x, y, z] = [0, 1, 2].map((a) => T.positions[3 * i + a]), side = Math.sign(z), axle = Math.sign(x), [, cy] = centre[`${axle}${side}`];
    const Z = z + side * (shift[axle] - (y - cy) * tilt[axle]);
    dv.setUint16(L.base + i * L.stride + 4, toHalf(Z), true);
    // very low there is less room under the wing than the tyre is high: up there, where nobody sees it, it is pressed flat
    if (y > cy) { const top = limit[axle](x, Math.abs(Z)); if (y > top) dv.setUint16(L.base + i * L.stride + 2, toHalf(Math.max(cy, top)), true); }
  }
  return out;
}

/** quick check that a value written as half float reads back (used by the tests) */
export const halfRoundTrip = (v) => HALF[toHalf(v)];
