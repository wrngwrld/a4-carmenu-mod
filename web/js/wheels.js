// Another rim design: the A5's wheels (tyre and rim, from CARMENU_AU493.kzb of the same firmware) in place of
// the A4 Avant's, in the 3D model. Everything stays in place: the A5 wheel has fewer vertices and triangles
// than the A4 one, so the rest is filled with copies of its last vertex and empty triangles. In the body texture
// the A5 wheel only uses the A4 wheel's own area and texels nothing else uses, so its texture coordinates stay
// as they are and its texels are copied over. The main menu picture keeps Audi's A4 rim (it is a picture).
import { CarFile, HALF, MAT } from './kzb.js';
import { fillTriangles, maxFilter } from './raster.js';

export const DONOR = {
  name: 'CARMENU_AU493', label: 'A5', mesh: 'AU493_Wheels', atlas: 'Car_Tex/AU493_Atlas_BW.png',
  rim: 342, rubber: 343,                    // material numbers in CARMENU_AU493.kzb
};
const TIRES = 'AU492_Tires', ATLAS = 'Car_Tex/AU492_Atlas_BW.png';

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
 *  body texture's pixels with the A5 wheel's texels in it. donor: {bytes, entries} of CARMENU_AU493. */
export function swapWheels(orig, entries, donor) {
  const out = Uint8Array.from(orig);
  const src = new CarFile(orig, entries), don = new CarFile(donor.bytes, donor.entries);
  const L4 = src.meshLayout(TIRES), L5 = don.meshLayout(DONOR.mesh);
  const shape = (L) => L.attrs.map((a) => `${a.sem}:${a.typ}:${a.cnt}`).join();
  if (L4.stride !== L5.stride || shape(L4) !== shape(L5)) throw new Error('wheels: vertex layouts differ');
  if (L5.nv > L4.nv) throw new Error('wheels: too many vertices');
  const m4 = src.mesh(TIRES), m5 = don.mesh(DONOR.mesh);
  const c4 = wheelCentres(m4, MAT.RUBBER), c5 = wheelCentres(m5, DONOR.rubber);

  // vertices: the A5's, each wheel moved onto the A4 wheel's place; the rest copies of the last one
  const st = L4.stride, dv = new DataView(out.buffer);
  for (let v = 0; v < L4.nv; v++) {
    const s = Math.min(v, L5.nv - 1);
    out.set(donor.bytes.subarray(L5.base + s * st, L5.base + (s + 1) * st), L4.base + v * st);
    const p = [0, 1, 2].map((a) => m5.positions[3 * s + a]);
    const k = `${Math.sign(p[0])}${Math.sign(p[2])}`;
    for (let a = 0; a < 3; a++) dv.setUint16(L4.base + v * st + 2 * a, toHalf(p[a] + c4[k][a] - c5[k][a]), true);
  }
  // triangles: the A5's tyre and rim lists in the A4's, the rest empty (all three corners the same vertex)
  const kind = { [MAT.RIM]: DONOR.rim, [MAT.RUBBER]: DONOR.rubber };
  for (const sub of L4.subs) {
    const from = m5.subs.find((s) => s.mat === kind[sub.mat]);
    if (!from) throw new Error(`wheels: no material for ${sub.mat}`);
    if (from.indices.length > sub.cnt) throw new Error('wheels: too many triangles');
    const last = from.indices[from.indices.length - 1];
    for (let i = 0; i < sub.cnt; i++) {
      const idx = i < from.indices.length ? from.indices[i] : last;
      if (sub.width === 2) dv.setUint16(sub.off + 2 * i, idx, true); else dv.setUint32(sub.off + 4 * i, idx, true);
    }
  }

  // texture: the A5 wheel's texels; the A4 wheel's own texels that are left over flat (they pack small)
  const a4 = src.image(ATLAS).img, a5 = don.image(DONOR.atlas).img;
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

/** quick check that a value written as half float reads back (used by the tests) */
export const halfRoundTrip = (v) => HALF[toHalf(v)];
