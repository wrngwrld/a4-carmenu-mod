// The other bumpers for the A4's 3D model, modelled here from outlines measured on photos: S line (web/data/sline.json)
// and RS4 (web/data/rs4.json, with a wider body).
//   node tools/make_bumpers.mjs files [sline | rs4]
// files: folder with CARMENU_AU492.orig.kzb and CARMENU_AU491.orig.kzb. A mesh's size in the file is fixed, so the new
// parts take the place of the old bumpers' triangles and of ones that are saved where the body is nearly flat.
// What is written has no Audi data in it: which triangles change, the new parts' own points, and for points on the old
// surface (where it is cut, or wider) only between which three points of the file they lie, and how far they move.
// web/js/bumpers.js puts it in.
import { deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { atlasMasks } from '../web/js/build.js';
import { between, evened } from '../web/js/bumpers.js';
import { CarFile, HALF } from '../web/js/kzb.js';
import { MODELS } from '../web/js/models.js';
import { toHalf } from '../web/js/wheels.js';
import * as rs4 from './bumpers/rs4.mjs';
import { build, LIFT, opening, shadow, SPOT, TRIMS } from './bumpers/sline_front.mjs';
import { buildRear, rearPicture, SPOTR, TRIMSR } from './bumpers/sline_rear.mjs';
import { grille } from './bumpers/sline_grille.mjs';
import { thin } from './bumpers/thin.mjs';

const dir = process.argv[2] || 'files', PAINT = 336;
const pack = (a) => deflateSync(Buffer.from(a.buffer, a.byteOffset, a.byteLength), { level: 9 }).toString('base64');
const sizes = (m) => Object.fromEntries(m.subs.map((s) => [s.mat, s.indices.length / 3]));

const px = ([x, y, w, h], parts) => parts.map(([a, b, c, d]) => [Math.ceil(x + a * w), Math.ceil(y + b * h), Math.floor(x + c * w), Math.floor(y + d * h)]);
/** per kind: the mesh, how bright the old openings' shadow becomes, pictures in the body texture [place, what draws them], and
 *  which parts of them are trim or paint */
const KINDS = {
  sline: { lift: LIFT, even: true, make: (m, E, img, region, id) => grille(buildRear(build(m, img, region, id), E, id), E),
    pics: (id) => [[SPOT[id], opening], [SPOTR[id], rearPicture], [rs4.RAMP[id], rs4.ramp]], trims: (id) => [...px(SPOT[id], TRIMS), ...px(SPOTR[id], TRIMSR)], paint: (id) => px(rs4.RAMP[id], [[0, 0, 1, 1]]) },
  rs4: { lift: LIFT, track: rs4.TRACK, make: (E, img, region, id, tires) => rs4.build(E, img, region, id, tires),
    pics: (id) => [...['g', 't'].map((k) => [rs4.PLACE[id][k], (w, h) => rs4.picture(k, w, h)]), [rs4.RAMP[id], rs4.ramp]],
    trims: () => [], paint: (id) => px(rs4.RAMP[id], [[0, 0, 1, 1]]), titan: (id) => px(rs4.PLACE[id].t, [[5 / 8, 0, 6 / 8, 1]]) },
};
for (const [kind, K] of Object.entries(KINDS)) {
if (process.argv[3] && process.argv[3] !== kind) continue;            // only one of them
const out = { lift: K.lift, ...(K.even ? { even: true } : {}), ...(K.track ? { track: K.track } : {}) };
for (const id of ['AU492', 'AU491']) {
  const car = new CarFile(new Uint8Array(readFileSync(`${dir}/CARMENU_${id}.orig.kzb`)), MODELS[id]);
  const E = car.mesh('Exterior'), img = car.image('ATLAS').img, region = atlasMasks(car), room = sizes(E);
  const runs = K.even ? [] : shadow(E, img.data, region, K.lift), lit = K.even ? evened(E, img.data, region, K.lift) : Uint8Array.from(img.data);
  if (K.track) for (let i = 0; i < runs.length; i += 3) for (let o = runs[i] * 2048 + runs[i + 1]; o < runs[i] * 2048 + runs[i + 2]; o++) lit[o] = Math.max(lit[o], K.lift);
  const thinned = (m, t) => ({ ...m, subs: m.subs.map((s) => (s.mat === PAINT ? { ...s, indices: t.indices } : s)) });
  let r, t;
  if (K.track) { r = K.make(E, lit, region, id, car.mesh('Tires')); t = thin(r, Math.max(0, sizes(r)[PAINT] - room[PAINT]), { limit: 4 }); r = thinned(r, t); }      // wider: nearly every point is new, merged last
  else {
    const make = (m) => K.make(m, E, lit, region, id), over = sizes(make(E))[PAINT] - room[PAINT];
    t = thin(E, Math.max(0, over + 4), { locked: ([x, y]) => (x < -2.55 && y < 0.86) || (x > 2.85 && y < 0.8) }); r = make(thinned(E, t));
  }
  const now = sizes(r);
  for (const k in room) if (now[k] > room[k]) throw new Error(`${id}: material ${k} has ${now[k]} triangles, room for ${room[k]}`);

  // triangles that are the same as before keep their place, the others go where one was given up
  const full = (m, i) => [m.positions[3 * i], m.positions[3 * i + 1], m.positions[3 * i + 2], m.normals[3 * i], m.normals[3 * i + 1], m.normals[3 * i + 2], m.uvs[2 * i], m.uvs[2 * i + 1]];
  const key = (v) => v.map(toHalf).join();
  const kOld = Array.from({ length: E.count }, (_, i) => key(full(E, i))), used = new Set(), tris = {}, fresh = [];
  for (const s of E.subs) {
    const places = new Map(), free = new Set();
    for (let p = 0; p < s.indices.length; p += 3) {
      const k = [0, 1, 2].map((j) => kOld[s.indices[p + j]]).join('|');
      if (!places.has(k)) places.set(k, []);
      places.get(k).push(p / 3); free.add(p / 3);
    }
    const ix = r.subs.find((x) => x.mat === s.mat).indices, open = [];
    for (let p = 0; p < ix.length; p += 3) {
      const was = places.get([0, 1, 2].map((j) => key(full(r, ix[p + j]))).join('|'))?.pop();
      if (was === undefined) open.push([ix[p], ix[p + 1], ix[p + 2]]);
      else { free.delete(was); for (let j = 0; j < 3; j++) used.add(s.indices[3 * was + j]); }
    }
    fresh.push([s, [...free], open]);
  }
  const at = new Map();                                        // a point -> its number in the file
  for (const i of used) at.set(kOld[i], i);
  const spare = Array.from({ length: E.count }, (_, i) => i).filter((i) => !used.has(i)), added = [];
  for (const [s, free, open] of fresh) {
    const list = [], [first] = used;
    free.forEach((place, n) => {
      const ids = n < open.length ? open[n].map((i) => {
        const v = full(r, i), k = key(v);
        if (!at.has(k)) { if (!spare.length) throw new Error(id + ': too many points'); at.set(k, spare.pop()); added.push([at.get(k), v, r.src?.subarray(3 * i, 3 * i + 3)]); }
        return at.get(k);
      }) : [first, first, first];   // left over: empty
      list.push(place, ...ids);
    });
    if (list.length) tris[s.mat] = pack(Uint16Array.from(list));
  }

  // points on the old surface: as weights of a triangle's corners
  const own = [], cut = [], moved = [], olds = [];
  for (const s of E.subs) for (let p = 0; p < s.indices.length; p += 3) olds.push([s.indices[p], s.indices[p + 1], s.indices[p + 2]]);
  const box = olds.map((I) => { const P = I.map((i) => full(E, i)); return [0, 1, 2].map((a) => [Math.min(...P.map((v) => v[a])) - 1e-4, Math.max(...P.map((v) => v[a])) + 1e-4]); });
  const stock = new Map(kOld.map((k, i) => [k, i]));
  for (const [slot, now, from] of added) {
    const on = from && !Number.isNaN(from[0]), v = on ? [...from, ...now.slice(3)] : now;             // on: moved from there
    const same = on ? undefined : stock.get(key(v));
    if (same !== undefined) { cut.push(slot, same, same, same, 65535, 0); continue; }
    let found = null;
    for (let q = 0; q < olds.length && !found && (on || !r.src); q++) {
      if (box[q].some(([a, b], k) => v[k] < a || v[k] > b)) continue;
      const [a, b, c] = olds[q].map((i) => full(E, i)), e1 = b.map((x, k) => x - a[k]), e2 = c.map((x, k) => x - a[k]), d = v.map((x, k) => x - a[k]);
      const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], d11 = dot(e1, e1), d12 = dot(e1, e2), d22 = dot(e2, e2), den = d11 * d22 - d12 * d12;
      if (den < 1e-14) continue;
      const w1 = (d22 * dot(d, e1) - d12 * dot(d, e2)) / den, w2 = (d11 * dot(d, e2) - d12 * dot(d, e1)) / den, w0 = 1 - w1 - w2;
      if (Math.min(w0, w1, w2) < -1e-3) continue;
      if (v.every((x, k) => (on && k > 2 && k < 6) || Math.abs(w0 * a[k] + w1 * b[k] + w2 * c[k] - x) < 3e-4)) found = [slot, ...olds[q], ...[w0, w1].map((w) => Math.round(65535 * Math.min(1, Math.max(0, w))))];
    }
    if (on) {
      if (!found) throw new Error(`${id}: ${now.slice(0, 3)} is not on the old surface`);
      const was = between(E, found), half = now.map((x) => HALF[toHalf(x)]);
      moved.push(...found, ...[0, 1, 2, 3, 4, 5].map((k) => toHalf(half[k] - was[k])));
    } else if (found) cut.push(...found); else own.push(slot, ...v.map(toHalf));
  }
  const baked = r.baked;
  const pics = [...K.pics(id), ...(baked ? [[baked.box, () => baked.grey]] : []), ...(r.pics || []).map((p) => [p.box, () => p.grey, true])].map(([box, draw, old]) => {
    const [x, y, w, h] = box;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (!old && region[j * 2048 + i]) throw new Error(id + ': the pictures\' place is in use');
    return { box, grey: pack(draw(w, h)) };
  });
  pics.forEach(({ box: [x, y, w, h] }, i) => { if (pics.slice(0, i).some(({ box: [a, b, c, d] }) => x < a + c && a < x + w && y < b + d && b < y + h)) throw new Error(id + ': two pictures in one place'); });
  out[id] = { tris, own: pack(Uint16Array.from(own)), cut: pack(Uint16Array.from(cut)), ...(moved.length ? { moved: pack(Uint16Array.from(moved)) } : {}), shadow: pack(Uint16Array.from(runs)), pics, trims: K.trims(id), ...(r.pics ? { plain: r.pics.map(({ box: [x, y, w, h] }) => [x, y, x + w, y + h]) } : {}), paint: [...K.paint(id), ...(baked ? px(baked.box, [[0, 0, 1, 1]]) : [])], ...(K.titan ? { titan: K.titan(id) } : {}) };
  console.log(kind, id, 'triangles', JSON.stringify(now), 'of', JSON.stringify(room), 'own points', own.length / 9, 'on the old surface', cut.length / 6, 'moved', moved.length / 12, 'spare', spare.length,
    'merged', t.gone, 'worst', t.curve.at(-1)?.[1], 'shadow runs', runs.length / 3);
}
const file = new URL(`../web/data/${kind}.json`, import.meta.url);
writeFileSync(file, JSON.stringify(out) + '\n');
console.log(kind + '.json', JSON.stringify(out).length, 'bytes');
}
