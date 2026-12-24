// Audi's rims of the other cars, for every car: the shape and the picture of a rim are taken from that car's own car menu file
// (every MMI has the files of all cars) and brought into the form of the rims modelled for this project (data/wheels.json), so
// that ownWheels in wheels.js can put them in. A finer rim than the car has room for is simplified first.
import { CarFile, MAT } from './kzb.js';

/** the designs: key -> the car they come from. ppu: pixels per unit of its rim's picture (negative: mirrored), gain: its material is
 *  brighter or darker than the A4's */
export const RIMS = {
  rA4: { car: 'AU492', label: 'A4', front: { x: 339.8, y: 1446.7 }, ppu: 712, gain: 1 },
  rA5: { car: 'AU493', label: 'A5', front: { x: 347.3, y: 1447.5 }, ppu: 715, gain: 1 },
  rQ2: { car: 'AU276', label: 'Q2', front: { x: 174.8, y: 702.4 }, ppu: 302.5, gain: 1.35 },
  rQ5: { car: 'AU426', label: 'Q5', front: { x: 339.6, y: 1448.5 }, ppu: 632.6, gain: 1.3 },
  rQ7: { car: 'AU736', label: 'Q7', front: { x: 339.4, y: 1446.5 }, ppu: -595, gain: 1.2 },
};
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** fewer triangles: edges are drawn together where it shows least (error quadrics), until `fits`. P: points, T: [a, b, c, tone, normals] */
function simplify(P, T, fits) {
  const Q = P.map(() => new Float64Array(10));
  const add = (q, n, d, w) => { const v = [n[0], n[1], n[2], d]; let k = 0; for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) q[k++] += w * v[i] * v[j]; };
  const cost = (q, p) => { const v = [p[0], p[1], p[2], 1]; let k = 0, s = 0; for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) s += (i === j ? 1 : 2) * q[k++] * v[i] * v[j]; return s; };
  const normal = (t) => { const n = cross(sub3(P[t[1]], P[t[0]]), sub3(P[t[2]], P[t[0]])), l = Math.hypot(...n); return [n.map((v) => v / (l || 1)), l]; };
  const edges = new Map();
  for (const t of T) {
    const [n, l] = normal(t);
    for (const i of t.slice(0, 3)) add(Q[i], n, -dot(n, P[t[0]]), l);
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const k = [t[a], t[b]].sort((x, y) => x - y).join(); edges.set(k, (edges.get(k) || []).concat([[t, n]])); }
  }
  for (const [k, l] of edges) {                    // open edges and changes of the picture stay where they are
    if (l.length === 2 && (l[0][0][3] === null) === (l[1][0][3] === null)) continue;
    const [a, b] = k.split(',').map(Number), e = sub3(P[b], P[a]), n = cross(e, l[0][1]), len = Math.hypot(...n) || 1, m = n.map((v) => v / len);
    for (const i of [a, b]) add(Q[i], m, -dot(m, P[a]), 4 * dot(e, e));
  }
  let live = T;
  while (!fits(live)) {
    const seen = new Set(), list = [];
    for (const t of live) for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
      if (a === b) continue;
      const k = a < b ? a * 65536 + b : b * 65536 + a;
      if (seen.has(k)) continue;
      seen.add(k);
      const q = Q[a].map((v, i) => v + Q[b][i]), ca = cost(q, P[a]), cb = cost(q, P[b]), len = dot(sub3(P[a], P[b]), sub3(P[a], P[b]));
      list.push(ca < cb ? [ca + 1e-7 * len, b, a] : [cb + 1e-7 * len, a, b]);       // the first goes to the second
    }
    list.sort((x, y) => x[0] - y[0]);
    const touched = new Set();
    let done = 0;
    for (const [, from, to] of list) {
      if (done >= 12 || (done && fits(live))) break;
      if (touched.has(from) || touched.has(to)) continue;
      const around = live.filter((t) => t[0] === from || t[1] === from || t[2] === from);
      const flips = around.some((t) => { if (t[0] === to || t[1] === to || t[2] === to) return false; const [n, l] = normal(t), [m, k] = normal(t.slice(0, 3).map((i) => (i === from ? to : i))); return l > 1e-9 && (k < 1e-9 || dot(n, m) < 0.4); });
      if (flips) continue;
      for (const t of around) { for (const i of t.slice(0, 3)) touched.add(i); for (let k = 0; k < 3; k++) if (t[k] === from) t[k] = to; }
      Q[from].forEach((v, i) => { Q[to][i] += v; });
      live = live.filter((t) => t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]);
      done++;
    }
    if (!done) throw new Error('rim: cannot be made simpler');
  }
  return live;
}

const cache = new WeakMap();
/**
 * the rim `key` as {p, n, uv, t, pixels}, like an entry of data/wheels.json: radius 1, seen from outside. bytes: the car menu file it
 * comes from; model: that car; room: {tris, verts} for one wheel, disc: the car keeps its own brake disc, so the rim comes without
 * one. size, px: of the picture (as in data/wheels.json)
 */
export function borrowed(key, bytes, model, room, { size, px }) {
  const mine = cache.get(bytes) || {}, id = `${key} ${room.tris} ${room.verts} ${!!room.disc}`;
  if (mine[id]) return mine[id];
  const { front, ppu, gain } = RIMS[key], car = new CarFile(bytes, model), g = car.mesh('Tires'), img = car.image('ATLAS').img, S = img.width;
  const rim = g.subs.find((s) => s.mat === MAT.RIM).indices, rubber = g.subs.find((s) => s.mat === MAT.RUBBER).indices;
  const at = (i) => [g.positions[3 * i], g.positions[3 * i + 1], g.positions[3 * i + 2]], one = (i) => g.positions[3 * i] < 0 && g.positions[3 * i + 2] > 0;      // front wheel on the side z > 0
  const box = [9, 9, 9, -9, -9, -9];
  for (const i of rubber) if (one(i)) at(i).forEach((v, a) => { box[a] = Math.min(box[a], v); box[a + 3] = Math.max(box[a + 3], v); });
  const c = [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2];
  let R = 0, lip = -9;
  for (const i of rim) if (one(i)) { const [x, y, z] = at(i); R = Math.max(R, Math.hypot(x - c[0], y - c[1])); lip = Math.max(lip, z); }
  const P = [], index = new Map(), T = [];
  const point = (i) => { const [x, y, z] = at(i), k = [x, y, z].map((v) => Math.round(v * 2e3)).join(); if (!index.has(k)) { index.set(k, P.length); P.push([(x - c[0]) / R, (y - c[1]) / R, (z - lip) / R]); } return index.get(k); };
  const flat = Math.abs(ppu) * R;                                 // the rim's radius in its picture
  for (let i = 0; i < rim.length; i += 3) {
    const v = [rim[i], rim[i + 1], rim[i + 2]];
    if (!v.every(one)) continue;
    const uv = v.map((x) => [g.uvs[2 * x] * S, (1 - g.uvs[2 * x + 1]) * S]);
    // most of the rim has its picture from the front; parts that have another one (the drum) only keep how bright that is
    const seen = uv.every(([x, y], k) => { const [X, Y] = at(v[k]); return Math.hypot(x - front.x - (X - c[0]) * ppu, y - front.y + (Y - c[1]) * Math.abs(ppu)) < (6 * S) / 2048; });
    let tone = null;
    if (!seen) { const [x, y] = [0, 1].map((a) => (uv[0][a] + uv[1][a] + uv[2][a]) / 3); tone = img.data[Math.min(S - 1, Math.max(0, Math.floor(y))) * S + Math.min(S - 1, Math.max(0, Math.floor(x)))]; }
    const t = [...v.map(point), tone, v.map((x) => [g.normals[3 * x], g.normals[3 * x + 1], g.normals[3 * x + 2]])];
    const disc = tone !== null && t.slice(0, 3).every((k) => Math.hypot(P[k][0], P[k][1]) < 0.7 && P[k][2] < -0.2 && Math.abs(P[k][2] - P[t[0]][2]) < 0.01);
    if (!(disc && room.disc) && t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) T.push(t);
  }
  // the disc and the drum: one spot of their picture for each triangle would give a patchwork. All that lie at the same radius and
  // depth and face the same way get their mean
  const rings = new Map(), ring = (t) => {
    const [a, b, d] = t.slice(0, 3).map((i) => P[i]), m = [0, 1, 2].map((k) => (a[k] + b[k] + d[k]) / 3), n = cross(sub3(b, a), sub3(d, a)), l = Math.hypot(...n) || 1;
    return [`${Math.round(Math.hypot(m[0], m[1]) * 7)} ${Math.round(m[2] * 7)} ${Math.round(Math.abs(n[2] / l))}`, l];
  };
  for (const t of T) if (t[3] !== null) { const [k, l] = ring(t), q = rings.get(k) || [0, 0]; rings.set(k, [q[0] + l * t[3], q[1] + l]); }
  for (const t of T) if (t[3] !== null) { const [q, l] = rings.get(ring(t)[0]); t[3] = Math.round(q / l); }
  // the picture, seen from the front at this project's size
  const pixels = new Uint8Array(size * size), mid = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const X = front.x + (((x - mid) / px) * flat * Math.sign(ppu)), Y = front.y + ((y - mid) / px) * flat, x0 = Math.floor(X - 0.5), y0 = Math.floor(Y - 0.5), fx = X - 0.5 - x0, fy = Y - 0.5 - y0;
    const q = (a, b) => img.data[Math.min(S - 1, Math.max(0, b)) * S + Math.min(S - 1, Math.max(0, a))];
    pixels[y * size + x] = Math.min(255, gain * ((q(x0, y0) * (1 - fx) + q(x0 + 1, y0) * fx) * (1 - fy) + (q(x0, y0 + 1) * (1 - fx) + q(x0 + 1, y0 + 1) * fx) * fy));
  }
  // a spot of the picture for each brightness of the other parts
  const spots = [];
  for (let y = 20; y < size - 20; y += 6) for (let x = 20; x < size - 20; x += 6) {
    if (Math.hypot(x - mid, y - mid) > px * 0.93) continue;
    let lo = 255, hi = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const v = pixels[(y + a) * size + x + b]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    spots.push([(lo + hi) / 2, hi - lo, (x - mid) / px, (mid - y) / px]);
  }
  const spot = (tone) => spots.reduce((b, s) => { const e = Math.abs(s[0] - tone * gain) + 1.5 * s[1]; return e < b[0] ? [e, s] : b; }, [1e9, null])[1].slice(2);
  const corners = (list) => {
    const out = { p: [], n: [], uv: [], t: [] }, seen = new Map();
    for (const [a, b, d, tone, normals] of list) [a, b, d].forEach((i, k) => {
      const n = normals[k], id = `${i} ${n.map((v) => Math.round(v * 6)).join()} ${tone === null ? '' : tone >> 4}`;
      if (!seen.has(id)) {
        seen.set(id, out.p.length / 3);
        out.p.push(...P[i]); out.n.push(...n); out.uv.push(...(tone === null ? [P[i][0], P[i][1]] : spot((tone & 0xf0) + 8)));
      }
      out.t.push(seen.get(id));
    });
    return out;
  };
  const list = simplify(P, T, (l) => l.length <= room.tris && corners(l).p.length / 3 <= room.verts);
  const made = { ...corners(list), pixels, was: T.length };
  cache.set(bytes, { ...mine, [id]: made });
  return made;
}
