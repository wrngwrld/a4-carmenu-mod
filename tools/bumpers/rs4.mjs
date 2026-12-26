// The RS 4's front, rear, sills and wider body (B9, 2018) for the A4's 3D model. The new parts were modelled in Blender: points
// and edges found on several photos at once, surfaces drawn between the edges. rs4_parts.json has them as grids of points.
import { readFileSync } from 'node:fs';
import { honeycomb, toLine } from './comb.mjs';
import { seen, tree } from './bake.mjs';
import { lampUV, refine, ss } from './refine.mjs';
const { front: F, rear: R } = JSON.parse(readFileSync(new URL('./rs4_parts.json', import.meta.url)));
const S = 2048, COMB = [686, 1496, 400, 294], COMBS = [1090, 1636, 312, 148], AXLES = [-2.223, 2.005];
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
// Grille, intakes and lip are flat, so they reflect one point of the surroundings all over: facing down more than this, they turn
// light grey as a whole on pages that look at the car from above (rain sensor, wiper change)
export const DARK = norm([-.978, -.208, 0]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]);
const itp = (X, Y, x) => { if (x <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (x <= X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1] || 1); return Y.at(-1); };

// ---- the wider body
/** the wheels' move outwards */
// how far the wheels move out, front and rear: the tyres are flush with the widest part of the body, as on photos from straight ahead and
// behind. Audi's track is wider at the front, too (1598 and 1588 mm)
export const TRACK = [0.0745, 0.055];
const LIMIT = 1.396;                                          // the real car: 1866 mm wide
const REAR = { AU492: { x: 2.834, y: 0 }, AU491: { x: 2.875, y: 0.019 } };      // the rear lamps' edge towards the wheels at y 1.386, and how much higher they sit
const table = (Y, V) => {                                    // a smooth curve through points
  const n = 400, a = Y[0], b = Y.at(-1), T = Array.from({ length: n }, (_, i) => { let s = 0, w = 0; for (let k = -12; k <= 12; k++) { const g = Math.exp(-((k / 6) ** 2)), j = Math.max(0, Math.min(n - 1, i + k)); s += g * itp(Y, V, a + (b - a) * j / (n - 1)); w += g; } return s / w; });
  return (y) => { const t = Math.max(0, Math.min(n - 1.001, (y - a) / (b - a) * (n - 1))), i = Math.floor(t); return T[i] + (T[i + 1] - T[i]) * (t - i); };
};
const OUT_R = table([.30, .45, .60, .75, .90, 1.05, 1.14, 1.23, 1.32, 1.36, 1.40, 1.43], [.045, .055, .066, .075, .073, .073, .077, .086, .077, .050, .012, 0]);
const OUT_F = table([.30, .45, .60, .75, .90, 1.02, 1.08, 1.13, 1.17, 1.21, 1.25], [.045, .052, .058, .062, .064, .064, .060, .042, .016, 0, 0]);
const run = (t) => { t = Math.max(0, Math.min(1, t)); return .75 * t + .25 * ss(t); };                 // runs out over the doors
/** distance behind the lamps' edge: x towards the wheels */
const behind = (id, x, y) => (x > 0 ? REAR[id].x + (1.386 - y) * 1.02 - x : x + 2.813 + (1.166 - y) * .95);
const widen = (id) => (x, y, z) => {
  const a = Math.abs(z), side = ss((a - .97) / .2);
  if (!side || (x > -.45 && x < .25)) return 0;
  const lamp = x > 0 ? ss((y - 1.128 - REAR[id].y) / .048) : ss((y - .948) / .032), beside = 1 - lamp + lamp * ss(behind(id, x, y) / .036);      // next to the lamps a step, below them none
  const d = (x > 0 ? OUT_R(y) * run((x - .25) / 1.3) : OUT_F(y) * run((-.45 - x) / 1.2)) * beside * side, k = .010;
  if (!d) return 0;
  const lip = a > 1.1 && y > .3 ? .010 * (1 - ss((Math.hypot(x - AXLES[x < 0 ? 0 : 1], y - .49) - .628) / .05)) : 0;               // the wheel arches' edge
  return Math.max(0, d - k * Math.log(1 + Math.exp((a + d - LIMIT) / k))) + lip;
};

// ---- pictures in the body texture: honeycomb, plain tones, the paint's brightnesses
/** places in the body texture: black to grey, plain tones */
export const PLACE={AU492:{g:[1312,1336,90,12],t:[1010,1330,120,12]},AU491:{g:[1071,1290,90,12],t:[940,1290,120,12]}};
const TONES={black:4,gloss:12,dark:30,ring:70,edge:100,trim:215,pipe:215,glint:215};
const GREYS=[4,78,140];                         // black to grey: from, width in texels, brightest
/** which: g black to grey, t tones; grey w x h */
export function picture(which,w,h){const out=new Uint8Array(w*h);
 if(which==='t')return out.map((_,i)=>Object.values(TONES)[Math.floor((i%w)/15)]);
 return out.map((_,i)=>Math.round(GREYS[2]*Math.max(0,Math.min(1,(i%w-GREYS[0])/GREYS[1]))))}

/** a strip of the paint's brightnesses, dark to bright: the new panels take the tone of the metal next to them */
export const RAMP={AU492:[1010,1317,200,12],AU491:[940,1275,120,12]},SHADES=[30,130];
export const ramp=(w,h)=>Uint8Array.from({length:w*h},(_,i)=>Math.round(SHADES[0]+(SHADES[1]-SHADES[0])*Math.max(0,Math.min(1,((i%w)-3)/(w-7)))));
// ---- the panels' own picture: shading, gaps and lids, in a place of the body texture that nothing uses, about as fine as
// Audi's picture of the body. Across: the way around the corner; down: the height. Both sides of the car share it
const CHART = { AU492: [933, 1034, 465, 282], AU491: [927, 1034, 471, 239] };
const HALF = { front: { x: 3.57, top: .985, low: .245, from: 0, to: .565, long: 2.22 }, rear: { x: 3.56, top: .905, low: .335, from: .565, to: 1, long: 2.28 } };
const way2 = (c, p) => Math.abs(p[2]) + .8 * (c.x - Math.abs(p[0]));
/** a point's place in the picture, in texels from the picture's corner */
const place = (id, p) => { const c = HALF[p[0] < 0 ? 'front' : 'rear'], [, , w, h] = CHART[id]; return [2 + (w - 4) * way2(c, p) / c.long, h * c.from + 2 + (h * (c.to - c.from) - 4) * (c.top - p[1]) / (c.top - c.low)]; };
// what is drawn on it: [y, z] outlines seen from the front or from behind, [y, x] from the side; from photos
const round = (P, r, n = 5) => P.flatMap((p, i) => {          // an outline with round corners
  const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], to = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return lerp(p, q, Math.min(.45, r / l)); }, u = to(a), v = to(b);
  return Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return lerp(lerp(u, p, t), lerp(p, v, t), t); });
});
const LID = round([[.921, 1.062], [.921, .962], [.852, .941], [.857, 1.040]], .022);
const GAP = [[.990, -3.031], ...round([[.990, -3.031], [.866, -3.031], [.858, -2.6]], .045).slice(6, 12), [.858, -2.6]];      // wing and bumper: down from the lamp, round, back to the wheel
const DOTS = { front: [[.846, 1.135]], rear: [] };

// ---- the parts
const rounded = (P) => P.flatMap((p, i) => (i < 2 || i > P.length - 3 ? [p] : [lerp(p, P[i - 1], Math.min(.25, .03 / Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]))), lerp(p, P[i + 1], Math.min(.25, .03 / Math.hypot(p[0] - P[i + 1][0], p[1] - P[i + 1][1])))]));
const FO = rounded([[0, 1.070], [.30, 1.070], [.528, 1.069], [.556, 1.060], [.712, .928], [.725, .905], [.722, .882], [.600, .520], [.583, .488], [.545, .472], [.3, .470], [0, .470]]);      // grille frame, outside [z, y]
const FI = FO.map((p, i) => { const a = FO[Math.max(0, i - 1)], b = FO[Math.min(FO.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = [p[0] + .023 * (b[1] - a[1]) / l, p[1] - .023 * (b[0] - a[0]) / l]; return i === 0 || i === FO.length - 1 ? [0, q[1]] : q; });
const pick = (n, k) => [...new Set(Array.from({ length: Math.min(n, k) }, (_, i) => Math.round(i * (n - 1) / (Math.min(n, k) - 1))))];

/** the wider wings' light directions: the mean over a few cm, or every small triangle gives the reflections a tooth. Not across edges */
function calm({ positions: P, normals: N, uvs: U, src, subs }, r = .055) {
  const I = subs.find((s) => s.mat === 336).indices, v3 = (A, i) => [A[3 * i], A[3 * i + 1], A[3 * i + 2]], wide = (i) => Math.abs(P[3 * i + 2] - src[3 * i + 2]), cells = new Map(), cell = (p) => p.map((v) => Math.floor(v / (2 * r)));
  for (let t = 0; t < I.length; t += 3) {
    const T = [I[t], I[t + 1], I[t + 2]]; if (T.some((i) => Math.abs(P[3 * i + 2]) < .9 || lampUV(U[2 * i], U[2 * i + 1]))) continue;
    const p = T.map((i) => v3(P, i)), n = T.map((i) => v3(N, i)), area = Math.hypot(...cross(sub(p[1], p[0]), sub(p[2], p[0]))), m = Math.min(8, Math.ceil(Math.max(...[0, 1, 2].map((k) => Math.hypot(...sub(p[k], p[(k + 1) % 3])))) / .02));
    for (let a = 0; a < m; a++) for (let b = 0; a + b < m; b++) { const u = (a + 1 / 3) / m, w = (b + 1 / 3) / m, mix = (A) => A[0].map((x, k) => (1 - u - w) * x + u * A[1][k] + w * A[2][k]), q = mix(p), k = cell(q).join(); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([q, norm(mix(n)), area / m / m]); }
  }
  const out = new Map();
  for (const i of new Set(I)) {
    const how = ss(wide(i) / .02); if (!how || lampUV(U[2 * i], U[2 * i + 1])) continue;
    const p = v3(P, i), n0 = v3(N, i), c = cell(p); let n = n0;
    for (let round = 0; round < 2; round++) {
      const v = [0, 0, 0]; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) for (const [q, m, w] of cells.get([c[0] + a, c[1] + b, c[2] + d].join()) || []) { const e = ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2) / r / r, like = ss((m[0] * n[0] + m[1] * n[1] + m[2] * n[2] - .86) / .10); if (e < 4 && like) { const g = w * like * Math.exp(-e); for (let k = 0; k < 3; k++) v[k] += g * m[k]; } }
      if (Math.hypot(...v) > 1e-12) n = norm(v);
    }
    out.set(i, norm(lerp(n0, n, how)));
  }
  for (const [i, n] of out) for (let k = 0; k < 3; k++) N[3 * i + k] = n[k];
}

// small corrections of the modelled parts: the panel reaches the grille's frame, and stays below the lamp
{
  const beside = (y) => .600 + (y - .520) * .337 - .006, inner = [F.paint.upper.map((row) => row[0]), F.paint.ledge.map((row) => row[0]), [F.paint.rec_top[0][0]], F.paint.rec_right[0].filter((p) => p[1] > .53)].flat();
  for (const p of inner) { p[2] = Math.min(p[2], beside(p[1])); p[0] += .014; }          // behind the frame's edge
  const U = F.paint.under, top = U[0].map((p) => [...p]), low = U.at(-1).map((p) => [...p]);      // the front's underside: towards the blade a plain face, not hollow
  U.forEach((row, i) => row.forEach((p, j) => { const t = ss((j - 24) / 9), q = lerp(top[j], low[j], i / (U.length - 1)); for (let k = 0; k < 3; k++) p[k] += t * (q[k] - p[k]); }));
  for (const p of F.paint.upper.at(-1)) p[1] -= .005 * ss((p[2] - .98) / .04) * (1 - ss((p[2] - 1.10) / .04));
}

/** where the front bumper ends at the wheel, as distance from the axle: at the wing the wing's own edge, further down more room */
const BAND = .064;                                             // Audi's wing has a darker band of this width around the wheel
const CUT = { r: .75, x: -2.122, y: .370 };                    // the front bumper ends at the wheel in one arc: it goes on where the wing's edge arrives, a little flatter
const OFF = (x, y) => Math.hypot(x - CUT.x, y - CUT.y) - CUT.r;
{
  const off = (p) => OFF(p[0], p[1]);
  const shorten = (L, from) => {                               // a line of points towards the wheel ends there; the ones up to `from` stay
    const n = L.length - 1, k = L.findIndex((p, i) => i > from && off(p) < 0); if (k < 0) return L;
    const a = off(L[k - 1]), end = k - 1 + a / (a - off(L[k])); return L.map((p, i) => { if (i <= from) return p; const t = from + (i - from) / (n - from) * (end - from), j = Math.min(n - 1, Math.floor(t)); return lerp(L[j], L[j + 1], t - j); });
  };
  F.paint.upper = F.paint.upper.map((row) => shorten(row, 30));
  const S1 = F.paint.side, cols = S1[0].map((_, j) => shorten(S1.map((row) => row[j]), 0)); F.paint.side = S1.map((_, i) => cols.map((c) => c[i]));
  // seen from the front, too, the edge goes down in one line: the modelled panel has a hollow below the wing
  const E1 = F.paint.upper.map((row) => row.at(-1)).sort((a, b) => a[1] - b[1]), Y = E1.map((p) => p[1]), low = Y[0], high = Y.at(-1), z0 = E1[0][2], z1 = 1.404, dz = Y.map((y, i) => z0 + (z1 - z0) * (y - low) / (high - low) - E1[i][2]);
  for (const row of F.paint.upper) for (const p of row) if (off(p) < .16 && p[1] >= low) p[2] += itp(Y, dz, p[1]) * (1 - ss(off(p) / .16));
}

/** E: Audi's mesh. Points of the result with a src (not NaN) are on Audi's surface, moved outwards; the others are new */
export function build(E, atlas, region, id, tires) {
  const push = widen(id), r = refine(E, push, .0034, 8, (x, y) => (x > 2.5 ? .85 * ss((y - 1.07 - REAR[id].y) / .05) * (1 - ss((y - 1.20 - REAR[id].y) / .03)) : 0)), pos = r.positions, nor = r.normals, uvs = r.uvs, src = r.src, subs = r.subs, list = (k) => subs.find((s) => s.mat === k);
  calm(r);
  // the sedan's body behind is a few mm longer and narrower where the new bumper begins
  const fit = (p) => { if (id === 'AU492') return p; const w = ss((p[1] - .75) / .118), a = ss((p[2] - 1.1) / .15); return [p[0] + .009 * w * (1 - a), p[1], p[2] - .006 * w * a]; }, fitted = (G) => G.map((row) => row.map(fit));

  const sizeF = { upper: [9, 20], side: [5, 14], strip: [3, 20], under: [3, 13], chamfer_top: [3, 20], chamfer_side: [3, 10], ledge: [2, 6], centre: [2, 4] }, sizeR = { back: [6, 34], side: [8, 6], foot: [4, 10], return: [2, 34], under: [2, 8] };
  const paintI = E.subs.find((s) => s.mat === 336).indices, flank = (x, y) => { let b = 0; for (let t = 0; t < paintI.length; t += 3) { const [a, c, d] = [0, 1, 2].map((j) => E.positions.subarray(3 * paintI[t + j], 3 * paintI[t + j] + 3)); if (a[2] < .9) continue; const ar = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]); if (Math.abs(ar) < 1e-9) continue; const u = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / ar, v = ((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / ar; if (u >= 0 && v >= 0 && u + v <= 1) b = Math.max(b, a[2] + u * (c[2] - a[2]) + v * (d[2] - a[2])); } return b; };
  { // the bumper is as far out as the wing where they meet in front of the wheel
    const U = F.paint.upper, rise = U.at(-1).map(([x, , z]) => { const w = x > -3 && flank(x, .952); return w ? (w + push(x, .952, w) - z) * ss((x + 3) / .04) : null; });
    rise.forEach((d, j) => { if (d === null) rise[j] = U.at(-1)[j][0] < -3 ? 0 : rise[j - 1]; });
    F.paint.upper = U.map((row) => row.map((p, j) => [p[0], p[1], p[2] + rise[j] * ss((p[1] - .79) / .15)]));
  }
  // cutting Audi's metal where the new parts are
  const V = (i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], nor[3 * i], nor[3 * i + 1], nor[3 * i + 2], uvs[2 * i], uvs[2 * i + 1], src[3 * i], src[3 * i + 1], src[3 * i + 2]];
  const add = (v) => { pos.push(...v.slice(0, 3)); nor.push(...norm(v.slice(3, 6))); uvs.push(v[6], v[7]); src.push(...(v.length > 8 ? v.slice(8) : [NaN, NaN, NaN])); return pos.length / 3 - 1; };
  /** keeps what is on the positive side of f; line: the cut's corners [z, y], so that a large triangle is not cut straight past them */
  const clip = (f, when, line = []) => {
    const s = list(336), out = [], cuts = new Map();
    for (let t = 0; t < s.indices.length; t += 3) {
      const I = s.indices.slice(t, t + 3), T = I.map(V);
      if (!T.every((v) => when(v) && !lampUV(v[6], v[7]))) { out.push(...I); continue; }
      const d = T.map(f);
      if (d.every((x) => x >= 0)) { out.push(...I); continue; }
      if (d.every((x) => x <= 0)) continue;
      const q = [], one = [0, 1, 2].find((k) => d[k] >= 0 && d[(k + 2) % 3] < 0);              // from the first corner that stays
      for (let m = 0; m < 3; m++) {
        const k = (one + m) % 3, j = (k + 1) % 3, x = d[k], y = d[j];
        if (x >= 0) q.push(I[k]);
        if (x >= 0 !== y >= 0) { const flip = I[k] > I[j], e = flip ? `${I[j]} ${I[k]}` : `${I[k]} ${I[j]}`; if (!cuts.has(e)) cuts.set(e, add(flip ? lerp(T[j], T[k], y / (y - x)) : lerp(T[k], T[j], x / (x - y)))); q.push(cuts.get(e)); }
      }
      const [A, B] = q.slice(-2).map(V), s0 = Math.sign(T[0][2] + T[1][2] + T[2][2]), za = s0 * A[2], zb = s0 * B[2], ar = (T[1][2] - T[0][2]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][2] - T[0][2]);
      if (Math.abs(ar) > 1e-7) {
        const more = line.filter(([z]) => z > Math.min(za, zb) + .004 && z < Math.max(za, zb) - .004).sort((a, b) => (zb > za ? a[0] - b[0] : b[0] - a[0])).flatMap(([z, y]) => {
          const w1 = ((s0 * z - T[0][2]) * (T[2][1] - T[0][1]) - (y - T[0][1]) * (T[2][2] - T[0][2])) / ar, w2 = ((T[1][2] - T[0][2]) * (y - T[0][1]) - (T[1][1] - T[0][1]) * (s0 * z - T[0][2])) / ar;
          return Math.min(w1, w2, 1 - w1 - w2) < 0 ? [] : [add(T[0].map((v, k) => v + w1 * (T[1][k] - v) + w2 * (T[2][k] - v)))];
        });
        q.splice(q.length - 1, 0, ...more);
      }
      for (let k = 1; k + 1 < q.length; k++) out.push(q[0], q[k], q[k + 1]);
    }
    s.indices = out;
  };
  const kill = (k, f) => { const s = list(k), o = []; for (let t = 0; t < s.indices.length; t += 3) { const T = [0, 1, 2].map((j) => pos.slice(3 * s.indices[t + j], 3 * s.indices[t + j] + 3)), c = [0, 1, 2].map((a) => (T[0][a] + T[1][a] + T[2][a]) / 3); if (!f(c[0], c[1], Math.abs(c[2]), c[2], T)) o.push(...s.indices.slice(t, t + 3)); } s.indices = o; };
  // the cut runs through the very points the new part has at its edge, or there would be slits
  const height = (row) => row.reduce((s, p) => s + p[1], 0) / row.length, rim = (G, cols) => { const row = height(G[0]) > height(G.at(-1)) ? G[0] : G.at(-1); return pick(row.length, cols).map((i) => row[i]).sort((a, b) => a[2] - b[2]); };
  const top = rim(F.paint.upper, sizeF.upper[1]), tz = top.map((p) => p[2]), ty = top.map((p) => p[1] - .001);
  const back = rim(fitted(R.paint.back), sizeR.back[1]).filter((p) => p[2] < 1.17), rz = back.map((p) => p[2]), ry = back.map((p) => p[1] - .001);
  const gy = FO.slice(1, -1).map((p) => p[1]).reverse(), gz = FO.slice(1, -1).map((p) => p[0]).reverse();
  const topF = ([x, y, z]) => y - (x > -2.95 ? .944 : x > -3.10 && Math.abs(z) > 1.12 ? .966 : itp(tz, ty, Math.abs(z))), atF = ([x, , z]) => x < -2.45 && Math.abs(z) > .55;
  clip(topF, atF, tz.map((z, i) => [z, ty[i]]).filter(([z]) => z < 1.12));
  clip(([, y]) => y - .476, ([x, y, z]) => x < -2.6 && Math.abs(z) <= .66 && y < .60);
  clip(([, y, z]) => Math.abs(z) - itp(gy, gz, y) + .012, ([x, y]) => x < -3.2 && y > .47 && y < 1.066);
  const topR = ([x, y, z]) => y - (x > 3.1 ? itp(rz, ry, Math.abs(z)) : .868 - .014 * ss((2.78 - x) / .08)), atR = ([x]) => x > 2.45;
  clip(topR, atR, rz.map((z, i) => [z, ry[i]]));
  kill(337, (x, y, z) => (x < -2.75 && y < 1.09 && (z > .23 || y < .87 || y > 1.05)) || (x > 2.75 && y < .80));
  kill(338, (x) => x > 2.6); kill(339, (x, y) => x > 2.6 && y < .85);
  kill(335, (x, y, z) => (x < -3.38 && !(z < .23 && y > .86 && y < 1.04)) || (x > 3.1 && z > .3 && y > .9 && y < 1.25));
  if (id === 'AU491') kill(336, (x, y, a, z, T) => x > 3.355 && x < 3.385 && y > 1.105 && y < 1.163 && z > .555 && z < .692 && T.every((p, i) => Math.hypot(...sub(p, T[(i + 1) % 3])) < .06));      // the A4 badge (the Avant's is in the aluminium)
  const up = REAR[id].y, vent = (f) => (f ? [.946, 1.160] : [1.181 + up, 1.380 + up / 2]);
  // the openings for the grilles beside the lamps: a clean four-sided hole
  const carve = (planes, when) => {
    const s = list(336), out = [], cuts = new Map();
    for (let t = 0; t < s.indices.length; t += 3) {
      const I = s.indices.slice(t, t + 3), T = I.map(V);
      if (T.some((v) => lampUV(v[6], v[7]) || !when(v)) || planes.some((f) => T.every((v) => f(v) <= 0))) { out.push(...I); continue; }
      let q = I;                                               // what is still inside
      planes.forEach((f, plane) => {
        const inn = [], off = []; if (q.length < 3) return;
        for (let k = 0; k < q.length; k++) {
          const a = q[k], b = q[(k + 1) % q.length], x = f(V(a)), y = f(V(b)); (x > 0 ? inn : off).push(a);
          if (x > 0 !== y > 0) { const e = a < b ? `${plane} ${a} ${b}` : `${plane} ${b} ${a}`; if (!cuts.has(e)) cuts.set(e, a < b ? add(lerp(V(a), V(b), x / (x - y))) : add(lerp(V(b), V(a), y / (y - x)))); inn.push(cuts.get(e)); off.push(cuts.get(e)); }
        }
        for (let k = 1; k + 1 < off.length; k++) out.push(off[0], off[k], off[k + 1]);
        q = inn;
      });
    }
    s.indices = out;
  };
  for (const f of [true, false]) { const [a, b] = vent(f); carve([([x, y]) => behind(id, x, y) + (f ? .008 : .034), ([x, y]) => .040 - behind(id, x, y), ([, y]) => y - a, ([, y]) => b - y], ([x, y, z]) => Math.abs(z) > 1.0 && (f ? x < -2.55 && x > -3.25 : x > 2.45 && x < 3.25) && y > a - .12 && y < b + .12); }
  { // crumbs of the wing that are left between lamp and grille
    const s = list(336); s.indices = Array.from({ length: s.indices.length / 3 }, (_, t) => s.indices.slice(3 * t, 3 * t + 3)).filter((I) => { const T = I.map(V); return !T.every((v) => !lampUV(v[6], v[7]) && Math.abs(v[2]) > 1.1 && v[0] < -2.96 && v[0] > -3.09 && v[1] > .943 && v[1] < 1.0 && behind(id, v[0], v[1]) < .0085); }).flat();
  }
  { // the black lining of the wheel arches stays behind the metal
    const paintUse = new Set(list(336).indices), done = new Set(); for (const i of list(337).indices) { if (done.has(i) || paintUse.has(i)) continue; done.add(i); const x = pos[3 * i], z = pos[3 * i + 2]; if (Math.abs(z) > 1.33 && Math.min(Math.abs(x - AXLES[0]), Math.abs(x - AXLES[1])) < .75) pos[3 * i + 2] = Math.sign(z) * (Math.abs(z) - .024); }
  }

  // the new panels take the brightness of the metal next to them
  const wrap = (v) => ((v % 1) + 1) % 1;
  const near = [...new Set(E.subs.find((s) => s.mat === 336).indices)].filter((i) => { const [x, y, z] = E.positions.subarray(3 * i, 3 * i + 3); return !lampUV(E.uvs[2 * i], E.uvs[2 * i + 1]) && y < 1.05 && y > .45 && ((x < -2.6 && (y > .80 || Math.abs(z) > 1.27)) || (x > 2.45 && y > .80)); }).map((i) => {
    const x = Math.floor(wrap(E.uvs[2 * i]) * S), y = Math.floor(wrap(1 - E.uvs[2 * i + 1]) * S), t = [];
    for (let a = -6; a <= 6; a += 3) for (let b = -6; b <= 6; b += 3) { const o = Math.max(0, Math.min(S - 1, y + a)) * S + Math.max(0, Math.min(S - 1, x + b)); if (region[o] === 1) t.push(atlas[o]); }
    t.sort((p, q) => p - q); return [...E.positions.subarray(3 * i, 3 * i + 3), t.length ? t[t.length >> 1] : 0];
  }).filter((p) => p[3] > 30);
  // Audi's own bumpers have their shading baked in: how bright they are at a height and for a direction, front and rear
  const baked = [...new Set(E.subs.find((s) => s.mat === 336).indices)].map((i) => {
    const [x, y, z] = E.positions.subarray(3 * i, 3 * i + 3), u = wrap(E.uvs[2 * i]) * S, v = wrap(1 - E.uvs[2 * i + 1]) * S, t = [];
    if (y > 1.05 || (x > -2.6 && x < 2.45) || lampUV(E.uvs[2 * i], E.uvs[2 * i + 1])) return null;
    for (let a = -6; a <= 6; a += 3) for (let b = -6; b <= 6; b += 3) { const o = Math.max(0, Math.min(S - 1, Math.floor(v) + a)) * S + Math.max(0, Math.min(S - 1, Math.floor(u) + b)); if (region[o] === 1) t.push(atlas[o]); }
    t.sort((p, q) => p - q); return t.length > 12 && t[t.length >> 1] > 45 ? [x > 0, y, E.normals[3 * i + 1], Math.abs(z), t[t.length >> 1]] : null;
  }).filter(Boolean);
  const bright = (p, n) => {
    const o = near.map((q) => [Math.hypot(q[0] - p[0], q[1] - p[1], Math.abs(q[2]) - Math.abs(p[2])), q[3]]).sort((a, b) => a[0] - b[0]).slice(0, 12);
    let q = 0, w = 0, u = 0, g = 0; for (const [d, t] of o) { const k = 1 / (d + .05) ** 2; q += t * k; w += k; }
    for (const b of baked) { if (b[0] !== p[0] > 0) continue; const k = Math.exp(-(((b[1] - p[1]) / .045) ** 2) - ((b[2] - n[1]) / .22) ** 2 - ((b[3] - Math.abs(p[2])) / .35) ** 2) + 1e-9; u += k * b[4]; g += k; }
    const here = p[0] > 0 ? Math.exp(-((o[0][0] / .09) ** 2)) : 0;            // at the rear: next to Audi's metal its brightness
    return here * q / w + (1 - here) * u / g;
  };
  const chart = (p) => { const [x, y] = place(id, p), [ax, ay] = CHART[id]; return [(ax + x) / S, 1 - (ay + y) / S]; };
  const paint = (more = 0) => (p, n) => {
    const [ax, ay, aw, ah] = RAMP[id], t = bright(p, n);
    return [(ax + 3.5 + (aw - 7) * Math.max(0, Math.min(1, (t + more - SHADES[0]) / (SHADES[1] - SHADES[0])))) / S, 1 - (ay + ah / 2) / S];
  };
  const grey = (v) => { const [a, b, , h] = PLACE[id].g; return [(a + GREYS[0] + GREYS[1] * v / GREYS[2] + .5) / S, 1 - (b + h / 2) / S]; };
  const tone = (k) => { const [a, b, , h] = PLACE[id].t; return [(a + 15 * Object.keys(TONES).indexOf(k) + 7.5) / S, 1 - (b + h / 2) / S]; };

  const across = (G) => (i, j) => norm(cross(sub(G[i][Math.min(G[0].length - 1, j + 1)], G[i][Math.max(0, j - 1)]), sub(G[Math.min(G.length - 1, i + 1)][j], G[Math.max(0, i - 1)][j])));
  /** 1 or -1: which of the grid's directions is outwards */
  const way = (G, raw, end) => { let o = 0; for (let i = 0; i < G.length; i += 2) for (let j = 0; j < G[0].length; j += 2) { const v = raw(i, j); o += v[0] * end * 1.2 + v[2] * .8 + v[1] * .05; } return o < 0 ? -1 : 1; };
  // the light direction at a point: the mean of all painted panels and Audi's metal around it, but not across an edge; at
  // Audi's metal the metal's own. Without this every panel's small waves and every joint are seen in the reflections
  const metal = [], panels = [];
  { const I = list(336).indices; for (let t = 0; t < I.length; t += 3) { const T = [0, 1, 2].map((j) => V(I[t + j])); if (T.some((v) => v[2] < 0 || v[1] > 1.3 || (v[0] > -2.4 && v[0] < 2.3) || lampUV(v[6], v[7]))) continue; const m = Math.min(12, Math.ceil(Math.max(...[0, 1, 2].map((k) => Math.hypot(...sub(T[k].slice(0, 3), T[(k + 1) % 3].slice(0, 3))))) / .03)); for (let a = 0; a <= m; a++) for (let b = 0; a + b <= m; b++) { const v = T[0].map((x, k) => x + (T[1][k] - x) * a / m + (T[2][k] - x) * b / m); metal.push([v.slice(0, 3), norm(v.slice(3, 6))]); } } }
  for (const [k, G] of [...Object.entries(F.paint), ...Object.entries(R.paint).map(([k, G]) => [k, fitted(G)])]) { if (/^(slotwall|rec|gusset|ledge|return)/.test(k)) continue; const raw = across(G), s = way(G, raw, Math.sign(G[0][0][0])); G.forEach((row, i) => row.forEach((p, j) => panels.push([p, raw(i, j).map((x) => x * s)]))); }
  const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const even = (p, n0, r) => {
    const round = (L, d) => L.filter(([q]) => Math.abs(q[0] - p[0]) < d && Math.abs(q[1] - p[1]) < d && Math.abs(q[2] - p[2]) < d).map(([q, m]) => [Math.hypot(...sub(q, p)), m]), all = [...round(panels, 2 * r), ...round(metal, 2 * r)]; let n = n0;
    for (let k = 0; k < 4; k++) { const v = [0, 0, 0]; for (const [d, m] of all) { const w = Math.exp(-((d / r) ** 2)) * ss((dotp(m, n) - .72) / .2); for (let a = 0; a < 3; a++) v[a] += w * m[a]; } if (Math.hypot(...v) > 1e-6) n = norm(v); }
    const by = round(metal, .06).filter(([, m]) => dotp(m, n) > .8).sort((a, b) => a[0] - b[0])[0]; return by ? norm(lerp(n, by[1], Math.exp(-((by[0] / .025) ** 2)))) : n;
  };

  // the front's upper panel is nearly where Audi's was: with Audi's light directions it reflects as calmly
  const audi = []; { const I = E.subs.find((s) => s.mat === 336).indices; for (let t = 0; t < I.length; t += 3) { const T = [0, 1, 2].map((j) => [...E.positions.subarray(3 * I[t + j], 3 * I[t + j] + 3), ...E.normals.subarray(3 * I[t + j], 3 * I[t + j] + 3)]); if (T.some((v, j) => v[2] < .6 || v[0] > -2.6 || v[1] < .73 || v[1] > .95 || lampUV(E.uvs[2 * I[t + j]], E.uvs[2 * I[t + j] + 1]))) continue; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [.5, 0], [0, .5], [.5, .5], [.33, .33], [.17, .17], [.66, .17], [.17, .66]]) { const v = T[0].map((x, k) => x + (T[1][k] - x) * a + (T[2][k] - x) * b); audi.push([v.slice(0, 3), norm(v.slice(3, 6))]); } } }
  // The large panels' light directions are one low polynomial each for the whole front and the whole rear, over the way around
  // the corner and the height: it cannot have waves, however the points lie. Front: fitted to Audi's directions where the
  // panel is Audi's in all but a few cm, and to the panels' own below
  const field = (L, x0, dA, dB, C = 3) => {
    const at = ([x, y, z]) => [Math.atan2(Math.abs(z), Math.abs(x) - x0) / .785 - 1, (y - .65) / .35], base = (p) => { const [a, b] = at(p), o = []; for (let i = 0; i <= dA; i++) for (let j = 0; j <= dB; j++) o.push(a ** i * b ** j); return o; };
    const m = (dA + 1) * (dB + 1), M = Array.from({ length: m }, (_, i) => Array.from({ length: m + C }, (_, j) => (i === j ? 1e-3 : 0)));
    for (const [p, n, w] of L) { const f = base(p); for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) M[i][j] += w * f[i] * f[j]; for (let c = 0; c < C; c++) M[i][m + c] += w * f[i] * n[c]; } }
    for (let i = 0; i < m; i++) { let k = i; for (let j = i + 1; j < m; j++) if (Math.abs(M[j][i]) > Math.abs(M[k][i])) k = j; [M[i], M[k]] = [M[k], M[i]]; for (let j = 0; j < m; j++) if (j !== i) { const q = M[j][i] / M[i][i]; if (q) for (let c = i; c < m + C; c++) M[j][c] -= q * M[i][c]; } }
    return (p) => { const f = base(p); return Array.from({ length: C }, (_, c) => f.reduce((q, v, i) => q + v * M[i][m + c] / M[i][i], 0)); };
  };
  const samples = (G, w, when = () => true) => { const raw = across(G), out = way(G, raw, Math.sign(G[0][0][0])), L = []; G.forEach((row, i) => row.forEach((p, j) => { if (when(p)) L.push([p, raw(i, j).map((x) => x * out), w / (G.length * row.length)]); })); return L; };
  const dir = (f) => (p) => norm(f(p)), FIELD = {
    front: dir(field([...audi.filter(([, m]) => m[1] < .35).map(([q, m], _, A) => [q, m, 3 / A.length]), ...samples(F.paint.side, 1), ...samples(F.paint.upper, .15, (p) => p[1] < .74)], 2.3, 3, 2)),
    rear: dir(field([...samples(fitted(R.paint.back), 2), ...samples(fitted(R.paint.side), 1), ...samples(fitted(R.paint.foot), .3, (p) => p[1] > .47)], 2.3, 5, 2)),
  };

  // the two edges the car has in these panels: around the wheel arch a rim that stands out a little, and at the rear a
  // ledge from the arch to the reflector, above which (up: 0 at the ledge, 1 at the panel's top) the metal faces upwards
  // behind the lamp the panel's top belongs to the wing, above the gap: there the light direction of the wing itself
  const wing = (p, n) => {
    if (p[0] > 0 || p[0] < -3.06 || p[1] < .80 || p[2] < 1.1) return n;
    const v = [0, 0, 0]; let g = 0; for (const [q, m] of metal) { const d = Math.hypot(q[0] - p[0], (q[1] - Math.max(p[1], .95)) * 1.5, q[2] - p[2]); if (q[0] > 0 || d > .15 || dotp(m, n) < .75) continue; const w = Math.exp(-((d / .045) ** 2)); g += w; for (let a = 0; a < 3; a++) v[a] += w * m[a]; }
    return g > .02 ? norm(lerp(n, norm(v), ss((p[1] - .80) / .13) * ss((p[0] + 3.06) / .08))) : n;
  };
  // below the lamp the panel stands steeper towards the outside: the light along its top runs out in a point and does not end cut off
  const steep = (p, n) => { const k = p[0] > 0 || p[1] < .74 ? 0 : .88 * ss((p[2] - .67) / .27) * (1 - ss((p[0] + 3.12) / .10)) * ss((p[1] - .74) / .06); return k ? norm([n[0], n[1] * (1 - k), n[2]]) : n; };
  const ARCH = .650, upward = (G, i) => (height(G[0]) < height(G.at(-1)) ? i : G.length - 1 - i) / (G.length - 1);
  const edges = ([x, y, z], n, up) => {
    const a = x - AXLES[x < 0 ? 0 : 1], b = y - .49, d = Math.hypot(a, b), rim = ss((Math.abs(z) - 1.2) / .1) * (x > 0 ? .26 * ss((y - .53) / .14) * (1 - ss((d - ARCH + .010) / .020)) : -.12 * ss((.92 - y) / .2) * (1 - ss((OFF(x, y) - BAND + .010) / .020)));      // in front Audi's way: the band turns towards the side
    const ledge = x > 0 ? .55 * (1 - ss((up - .10) / .45)) * ss((Math.abs(z) - 1.12) / .14) : .42 * (1 - ss((up - .06) / .40)) * ss((Math.abs(z) - 1.22) / .10);
    return norm([n[0] + rim * a / d, n[1] + rim * b / d + ledge, n[2]]);
  };

  // the edge around the intake: its light begins and ends softly, at the slot and where it goes round the corner
  const chamfer = (p, n) => {
    const a = .30 + .63 * (1 - ss((p[2] - .90) / .13)), b = ss((p[2] - 1.16) / .10) * (.35 + .65 * ss((p[1] - .56) / .12)), f = FIELD.front(p);
    return norm(lerp(p[1] > .60 && p[2] < 1.312 ? norm(n.map((x, k) => (1 - a) * x + a * [-.97, 0, .24][k])) : n, f, b));
  };

  // panels that meet get the same points at the joint: the later one takes the points of the earlier one's edge, and its own in
  // between go onto the straight lines between them. Otherwise there are cracks
  const seams = [], far = (a, b) => Math.hypot(...sub(a, b));
  const sew = (G, ri, ci, pins, NEAR) => {
    G = G.map((row) => row.map((p) => [...p])); const A = G.length, C = G[0].length;
    const sides = [[ci, (k) => [0, k], C], [ci, (k) => [A - 1, k], C], [ri, (k) => [k, 0], A], [ri, (k) => [k, C - 1], A]], keep = [new Set(), new Set()], done = new Set();
    sides.forEach(([, at, n], side) => { for (const L of seams) for (const q of L) { let b = NEAR, k = -1; for (let i = 0; i < n; i++) { const [y, x] = at(i), e = far(G[y][x], q), d = e < NEAR && side < 2 && pins.includes(i) ? e / 4 : e; if (d < b && !done.has(at(i).join())) { b = d; k = i; } } if (k >= 0) { const [y, x] = at(k); G[y][x] = [...q]; done.add(at(k).join()); keep[side < 2 ? 0 : 1].add(k); } } });
    const join = (own, more, n) => [...new Set([...more, ...own.filter((k) => k === 0 || k === n - 1 || ![...more].some((m) => Math.abs(m - k) < 2))])].sort((a, b) => a - b);
    ci = join(ci, keep[0], C); ri = join(ri, keep[1], A);
    for (const [L, at] of [[ci, sides[0][1]], [ci, sides[1][1]], [ri, sides[2][1]], [ri, sides[3][1]]]) for (const k of L) {
      const [y, x] = at(k); if (done.has(at(k).join())) continue; let b = NEAR, to = null;
      for (const S1 of seams) for (let i = 1; i < S1.length; i++) { const u = S1[i - 1], e = sub(S1[i], u), l = dotp(e, e); if (l < 1e-9) continue; const t = dotp(sub(G[y][x], u), e) / l; if (t < 0 || t > 1) continue; const q = lerp(u, S1[i], t), d = far(q, G[y][x]); if (d < b) { b = d; to = q; } }
      if (to) G[y][x] = to;
    }
    seams.push(ci.map((k) => G[0][k]), ci.map((k) => G[A - 1][k]), ri.map((k) => G[k][0]), ri.map((k) => G[k][C - 1]));
    return [G, ri, ci];
  };

  // a grid of points, both sides of the car; light directions from all its points, triangles between some of them
  const put = (G, uv, { rows = 5, cols = 14, mat = 336, n: fixed, soft = 0, face = 0, stock = '', free = false, ledge = false, tight = .02, turn } = {}) => {
    const A = G.length, C = G[0].length, raw = across(G); let ri = pick(A, rows), ci = pick(C, cols);             // directions from before the sewing
    let pins = [];
    if (stock && !free && G[0][0][0] > 0) {                    // at the rear three of the columns run exactly along the wheel arch's edge
      const wheel = ([x, y]) => Math.hypot(x - AXLES[x < 0 ? 0 : 1], y - .49), rims = [ARCH + .050, ARCH + .009, ARCH - .009];
      const point = (row, t) => { const k = Math.min(C - 2, Math.floor(t)); return lerp(row[k], row[k + 1], t - k); };
      const cross1 = (row, q) => { for (let k = C - 1; k > 0; k--) { const a = wheel(row[k - 1]), b = wheel(row[k]); if ((a - q) * (b - q) <= 0 && a !== b) return k - 1 + (a - q) / (a - b); } return null; };      // from the arch's side
      const at = G.map((row) => rims.map((q) => cross1(row, q))), full = at.filter((a) => a.every((t) => t !== null));
      if (full.length) {
        const col = []; rims.forEach((_, m) => { const mean = full.reduce((q, a) => q + a[m], 0) / full.length; col.push(Math.max(m ? col[m - 1] + 1 : 1, Math.min(C - 4 + m, Math.round(mean)))); });
        pins = col;
        const mean = rims.map((_, m) => full.reduce((q, a) => q + a[m], 0) / full.length);
        G = G.map((row, i) => { const A1 = [0, ...at[i].map((t, m) => t ?? mean[m]), C - 1], K = [0, ...col, C - 1]; for (let m = 1; m < 5; m++) A1[m] = Math.max(A1[m], A1[m - 1] + .05); A1[4] = C - 1; return row.map((_, k) => point(row, Math.min(C - 1, itp(K, A1, k)))); });
        ci = [...new Set([...ci.filter((k) => k === 0 || k === C - 1 || !col.some((m) => Math.abs(m - k) < 2)), ...col])].sort((a, b) => a - b);
      }
    }
    if (soft && !free) { [G, ri, ci] = sew(G, ri, ci, pins, tight); }
    const w = ci.length;
    const end = Math.sign(G.flat().reduce((s, p) => s + p[0], 0)), out = way(G, raw, end), N = (i, j) => {
      const v = raw(i, j).map((x) => x * out); if (!soft) return v;
      const n = stock ? edges(G[i][j], wing(G[i][j], steep(G[i][j], FIELD[stock](G[i][j]))), ledge ? upward(G, i) : 1) : even(G[i][j], v, soft); return turn ? turn(G[i][j], n) : face ? norm(n.map((x, k) => (1 - face) * x + face * [end * .97, 0, .24][k])) : n;
    };
    for (const side of [1, -1]) {
      const at = pos.length / 3, I = list(mat).indices;
      for (const i of ri) for (const j of ci) { const p = G[i][j], v = fixed || N(i, j); add([p[0], p[1], p[2] * side, v[0], v[1], v[2] * side, ...(typeof uv === 'function' ? uv(p, v, i / (A - 1)) : uv)]); }
      for (let a = 0; a + 1 < ri.length; a++) for (let b = 0; b + 1 < w; b++) { const e = at + a * w + b; I.push(e, e + 1, e + w + 1, e, e + w + 1, e + w); }
    }
  };
  for (const [k, G] of Object.entries(F.paint)) { const [rows, cols] = sizeF[k] || [2, 5]; put(G, k.startsWith('slotwall') ? tone('gloss') : k === 'under' ? paint(-8) : chart, { rows, cols, soft: k.startsWith('slotwall') ? 0 : k === 'strip' || k === 'chamfer_top' ? .16 : .06, stock: k === 'upper' || k === 'side' ? 'front' : '', ledge: k === 'upper', tight: /^(rec|gusset|ledge|under)/.test(k) ? .006 : .02, face: /^(rec|gusset|ledge)/.test(k) ? .96 : 0, turn: k.startsWith('chamfer') ? chamfer : k === 'strip' ? (p, n) => norm(lerp(n, FIELD.front([p[0], Math.max(.47, p[1]), p[2]]), .85)) : undefined }); }
  for (const [k, G] of Object.entries(R.paint)) put(fitted(G), k === 'return' ? tone('gloss') : k === 'under' ? tone('black') : chart, { rows: sizeR[k][0], cols: sizeR[k][1], ...(k === 'under' ? { mat: 337, n: [.2, -.98, 0] } : {}), soft: k === 'return' ? 0 : .06, stock: k === 'back' || k === 'side' ? 'rear' : '', ledge: k === 'back' });
  // a strip of paint behind the joints with Audi's metal: if the edges miss each other by a hair, it shows and not the dark inside
  for (const [G, cols] of [[F.paint.upper, sizeF.upper[1]], [fitted(R.paint.back), sizeR.back[1]]]) {
    const raw = across(G), end = Math.sign(G[0][0][0]), out = way(G, raw, end), i = height(G[0]) > height(G.at(-1)) ? 0 : G.length - 1, back = (d, up) => G[i].map((p, j) => { const n = raw(i, j).map((x) => x * out); return [p[0] - d * n[0], p[1] + (end < 0 && p[0] > -3.36 && p[0] < -2.978 ? Math.min(up, -.004) : end < 0 && p[0] > -2.68 ? Math.max(up, -.001) : end < 0 && p[0] < -3.3 ? Math.min(up, .002) : up), p[2] - d * n[2]]; });      // not in front of the lamp's edge and the grille beside it
    put([back(.004, -.012), back(.006, .010)], chart, { rows: 2, cols, soft: .06, stock: end < 0 ? 'front' : 'rear', free: true });
  }
  for (const [k, G] of Object.entries(F.blade)) if (!k.startsWith('upright')) put(G, k === 'shelf' || k === 'nose' ? (p, _, t) => grey((112 - 66 * ss((Math.abs(p[2]) - .35) / .9)) * (.35 + .65 * t)) : tone('gloss'), { rows: k === 'shelf' ? 3 : 2, cols: 18, ...(k === 'shelf' || k === 'nose' ? { n: DARK } : {}) });
  for (const [k, G] of Object.entries(F.lip)) put(G, tone({ duct: 'black', top: 'edge', front: 'dark' }[k] || 'gloss'), { rows: 2, cols: 14, ...(k === 'duct' ? { mat: 337 } : {}), n: norm({ duct: DARK, top: DARK, front: DARK, under: [-.2, -.98, 0] }[k]) });
  const sizeB = (k) => (k === 'diff' ? [5, 13] : k === 'band_o' ? [3, 20] : k === 'bar' ? [4, 3] : k.startsWith('fin') ? [4, 2] : [2, 7]);
  for (const [k, G] of Object.entries(R.black)) put(G, tone(k.startsWith('fin') || k === 'bar' ? 'ring' : 'gloss'), { rows: sizeB(k)[0], cols: sizeB(k)[1], ...(k.startsWith('band') || k === 'diff' ? { mat: 337, n: norm([.94, -.09, 0]) } : {}) });
  put(R.under, tone('black'), { rows: 2, cols: 8, mat: 337, n: [.2, -.98, 0] }); put(R.trim, tone('trim'), { rows: 4, cols: 34 });
  put([[[1.38, .60, 0], [1.38, .60, .7], [1.38, .60, 1.29]], [[1.38, .352, 0], [1.38, .352, .7], [1.38, .352, 1.29]]], tone('black'), { rows: 2, cols: 3, mat: 337, n: [.2, -.98, 0] });      // nothing to see through below the car
  { // reflectors, with Audi's own texture
    const o = []; for (const i of E.subs.find((s) => s.mat === 339).indices) { const [x, y, z] = E.positions.subarray(3 * i, 3 * i + 3); if (x > 2.9 && y < .8 && z > 0) o.push([z, y, E.uvs[2 * i], E.uvs[2 * i + 1]]); }
    const far = (g) => o.reduce((q, p) => (g(p) > g(q) ? p : q)), a = far((p) => p[1] * 3 - p[0]), b = far((p) => -p[1] * 3 + p[0]);
    put(R.reflector, [(a[2] + b[2]) / 2, (a[3] + b[3]) / 2], { rows: 2, cols: 8, mat: 339 });
  }
  { // oval tailpipes
    const [cx, cy, cz] = R.pipe, n = 28, ring = (k, d) => Array.from({ length: n + 1 }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + d - .34 * .124 * k * Math.cos(a), cy + .079 * (1 - (1 - k) * 1.5) * Math.sin(a), cz + .124 * k * Math.cos(a)]; });
    const wall = (G, uv, N, mat = 336) => { for (const side of [1, -1]) { const at = pos.length / 3, I = list(mat).indices; G.forEach((row) => row.forEach((p, i) => { const v = norm(N(2 * Math.PI * i / n)); add([p[0], p[1], p[2] * side, v[0], v[1], v[2] * side, ...uv]); })); for (let r = 0; r + 1 < G.length; r++) for (let i = 0; i < n; i++) { const e = at + r * (n + 1) + i; I.push(e, e + 1, e + n + 2, e, e + n + 2, e + n + 1); } } };
    wall([ring(1, -.12), ring(1, -.003)], tone('gloss'), (a) => [.2, Math.sin(a), Math.cos(a)]);
    wall([ring(1.01, -.003), ring(.945, .006)], tone('pipe'), (a) => [1, .5 * Math.sin(a), .5 * Math.cos(a)]);
    wall([ring(.945, .006), ring(.88, -.07), ring(.02, -.08)], tone('black'), () => [.8, -.6, 0], 337);
  }
  // grille: frame in Audi's aluminium, honeycomb painted
  const fx = (z, y) => itp([.47, .60, .80, .90, 1.0, 1.07], [-3.520, -3.512, -3.505, -3.486, -3.458, -3.430], y) + .16 * Math.max(0, z - .42) ** 1.6;
  let alu, best = 1e9;
  for (const i of new Set(E.subs.find((s) => s.mat === 335).indices)) { if (E.positions[3 * i] > -3.38) continue; const e = Math.abs(atlas[Math.floor(wrap(1 - E.uvs[2 * i + 1]) * S) * S + Math.floor(wrap(E.uvs[2 * i]) * S)] - 235); if (e < best) { best = e; alu = [E.uvs[2 * i], E.uvs[2 * i + 1]]; } }
  const loop = (P, d) => P.map(([z, y]) => [fx(z, y) + d, y, z]);
  put([loop(FO.map(([z, y], i) => [z + (i > 1 && i < FO.length - 2 ? (y < .95 ? -.002 : .016) : 0), y]), .014), loop(FO, -.002)], alu, { rows: 2, cols: 40, mat: 335 }); put([loop(FO, -.002), loop(FI, -.006)], alu, { rows: 2, cols: 40, mat: 335, n: norm([-1, .15, 0]) });
  put([loop(FI, -.006), loop(FI, .056)], tone('glint'), { rows: 2, cols: 40, mat: 337, n: norm([-.8, -.6, 0]) });
  const pics = [], spread = (box, z0, y1, unit) => (p) => [(box[0] + (Math.abs(p[2]) - z0) * unit) / S, 1 - (box[1] + (y1 - p[1]) * unit) / S];
  { // the grille's: in the shadow of bonnet and frame, brightest in its middle, a shadow under the rings
    const unit = 500, z0 = -.006, y1 = 1.056, Y = [1.047, 1.037, 1.0, .95, .91, .885, .80, .70, .60, .52, .50, .4935], edge = (y) => { let b = 0; for (let i = 1; i < FI.length; i++) { const [a, c] = [FI[i - 1], FI[i]]; if ((a[1] - y) * (c[1] - y) <= 0 && a[1] !== c[1]) b = Math.max(b, a[0] + (c[0] - a[0]) * (y - a[1]) / (c[1] - a[1])); } return b; };
    put(Y.map((y) => Array.from({ length: 9 }, (_, i) => { const z = edge(y) * i / 8; return [fx(z, y) + .050, y, z]; })), spread(COMB, z0, y1, unit), { rows: Y.length, cols: 9, n: DARK });
    pics.push({ box: COMB, grey: honeycomb(COMB, { z0, y1, unit, size: .107, top: 190, shade: (z, y) => {
      const d = toLine([z, y], FI), rings = Math.hypot(Math.max(0, z - .20) / .09, (y - .915) / .085);
      return (.30 + .70 * ss(d / .10)) * (.45 + .55 * ss((1.05 - y) / .22)) * (1 - .30 * ss((z - .15) / .6)) * (1 - .45 * Math.exp(-(rings ** 2))); } }) });
  }
  // Audi's black backing is gone where the frame's top bar is: without this one looks past the bar into the car
  put([1.03, 1.098].map((y) => [0, .28, .56].map((z) => [fx(z, y) + .062, y, z])), tone('black'), { rows: 2, cols: 3, mat: 337, n: DARK });
  { // intakes: honeycomb behind the opening, the opening's walls
    const e = F.edges, some = (L, n) => pick(L.length, n).map((i) => L[i]), P = (z) => itp(F.plan.map((p) => p[0]), F.plan.map((p) => p[1]), z);
    const q = [...some(e.rim_in, 3), ...some(e.rim_top, 6), ...some(e.rim_side, 4), ...some(F.blade.shelf[0], 4)].map((p) => [p[2], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (Q) => { const o = []; for (const p of Q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } return o.slice(0, -1); }, hull = [...half(q), ...half(q.slice().reverse())].map(([z, y]) => [z - .004 * (1 - ss((z - .9) / .15)), y - .010 * (1 - ss((y - .5) / .1))]);      // reaches behind the opening's inner and lower edge
    const zs = hull.map((p) => p[0]), z0 = Math.min(...zs), z1 = Math.max(...zs), y1 = Math.max(...hull.map((p) => p[1])), low = Math.min(...hull.map((p) => p[1])), unit = Math.min((COMBS[2] - 4) / (z1 - z0), (COMBS[3] - 4) / (y1 - low)), line = [...hull, hull[0]];
    const at = (z) => { const o = []; for (let i = 1; i < line.length; i++) { const [a, c] = [line[i - 1], line[i]]; if ((a[0] - z) * (c[0] - z) <= 0 && a[0] !== c[0]) o.push(a[1] + (c[1] - a[1]) * (z - a[0]) / (c[0] - a[0])); } return [Math.max(...o), Math.min(...o)]; }, Z = Array.from({ length: 13 }, (_, i) => z0 + (z1 - z0) * Math.max(.002, Math.min(.998, i / 12)));
    put([0, .5, 1].map((t) => Z.map((z) => { const [a, b] = at(z); return [P(z) + .034, a + (b - a) * t, z]; })), spread(COMBS, z0 - 2 / unit, y1 + 2 / unit, unit), { rows: 3, cols: 13, n: DARK });
    put([Z.map((z) => [P(z) + .034, at(z)[0] - .001, z]), Z.map((z) => [P(z) + .040, at(z)[0] + .045 * ss((at(z)[0] - .655) / .02), z])], tone('black'), { rows: 2, cols: 13, mat: 337, n: DARK });      // up to the opening's roof, seen from below
    pics.push({ box: COMBS, grey: honeycomb(COMBS, { z0: z0 - 2 / unit, y1: y1 + 2 / unit, unit, size: .112, top: 150, shade: (z, y) => (.30 + .70 * ss(toLine([z, y], line) / .07)) * (.5 + .5 * ss((at(Math.max(z0, Math.min(z1, z)))[0] - y) / .12)) }) });
    for (const k of ['rim_top', 'rim_side', 'rim_in']) put([e[k], e[k].map((p) => (k === 'rim_top' ? [p[0] + .11, p[1] + .004, p[2] - .05] : [p[0] + .040, p[1], p[2] - .004]))], tone('black'), { rows: 2, cols: 14, mat: 337, n: DARK });
    const b = F.slot_back; if (b) put([[b[0], b[1]], [b[3], b[2]]], tone('black'), { rows: 2, cols: 2, n: DARK });
  }
  // nothing to see through between wheel and wing: a dark wall behind each wheel
  { // and in front of it, where the bumper ends
    const Y = Array.from({ length: 9 }, (_, i) => .275 + i * .085), edge = F.paint.side.at(-1).concat(F.paint.upper.map((row) => row.at(-1)));
    put([0, .5, 1].map((t) => Y.map((y) => { const near1 = edge.reduce((a, b) => (Math.abs(b[1] - y) < Math.abs(a[1] - y) ? b : a)), r = CUT.r + .006; return [CUT.x - Math.sqrt(r * r - (y - CUT.y) ** 2), y, (near1[2] - .012) * t]; })), tone('black'), { rows: 3, cols: 9, mat: 337, n: [1, 0, 0] });
  }
  // grilles beside the lamps, sills
  for (const f of [true, false]) {
    const [a, b] = vent(f), Y = Array.from({ length: 11 }, (_, i) => a + (b - a) * i / 10), X = (y, d) => (f ? -2.813 - (1.166 - y) * .95 + d : REAR[id].x + (1.386 - y) * 1.02 - d);
    put((f ? [-.008, .012, .041] : [-.035, .005, .041]).map((d) => Y.map((y) => { const x = X(y, d), z = flank(x, y) || flank(x + (f ? .02 : -.02), y) || 1.2; return [x, y, z + push(x, y, z) - (f ? .040 * (1 - ss((y - .950) / .016)) + (d < 0 ? .008 : 0) : 0)]; })), (p) => tone(Math.round((p[1] - a) / (b - a) * 10) % 2 ? 'dark' : 'black'), { rows: 3, cols: 11, ...(f ? {} : { mat: 337 }), n: norm(f ? [-.41, -.77, .49] : [0, -.71, .71]) });
  }
  for (const x of [-1.50, 1.30]) { const Y = [.40, .60, .80, 1.0, 1.22]; put(Y.map((y) => { const z = flank(x, y) || 1.25, o = z + push(x, y, z) - .038; return [[x, y, .80], [x, y, o]]; }), tone('black'), { rows: 5, cols: 2, mat: 337, n: [-1, 0, 0] }); }
  const lo = (x) => .352 + .012 * (x + 1.5), hi = (x) => lo(x) + .036 * Math.min(1, (x + 1.52) / .35, (1.31 - x) / .30) + .002, X = [-1.52, -1.40, -1.0, -.5, 0, .5, 1.0, 1.20, 1.31], Z = X.map((x) => { const z = Math.max(1.25, flank(x, .386)); return z + push(x, .386, z); });
  put([X.map((x, i) => [x, hi(x) + .013, Z[i] - .002]), X.map((x, i) => [x, hi(x), Z[i] + .018]), X.map((x, i) => [x, lo(x), Z[i] + .026]), X.map((x, i) => [x, lo(x) - .008, Z[i] - .004])], tone('trim'), { rows: 4, cols: 9 });
  const mesh = { positions: Float64Array.from(pos), subs: subs.map((s) => ({ mat: s.mat, indices: s.indices })) }, wheels = { ...tires, positions: tires.positions.map((v, i, all) => (i % 3 === 2 ? v + Math.sign(v) * TRACK[all[i - 2] < 0 ? 0 : 1] : v)) };
  const picture = bake();
  function bake() {
    // Audi's rule: how bright its bumpers' texture is, from what a point sees of sky and ground and where it faces
    const stock = tree([E, tires]), rule = [], I = E.subs.find((s) => s.mat === 336).indices, terms = (sky, low, ny, y, x) => [1, sky, low, sky * sky, low * low, sky * low, ny, ny * ny, y, x > 0 ? 1 : 0], known = [];
    for (let t = 0; t < I.length; t += 3) {
      const T = [0, 1, 2].map((j) => { const i = I[t + j]; return [...E.positions.subarray(3 * i, 3 * i + 3), ...E.normals.subarray(3 * i, 3 * i + 3), ...E.uvs.subarray(2 * i, 2 * i + 2)]; }), cx = (T[0][0] + T[1][0] + T[2][0]) / 3, cy = (T[0][1] + T[1][1] + T[2][1]) / 3;
      const RIM = [[.9, .05, .05], [.05, .9, .05], [.05, .05, .9], [.48, .48, .04], [.48, .04, .48], [.04, .48, .48]];
      if (cy > 1.3 || cy < .3 || T[0][2] < 0 || (cx > -2.5 && cx < 2.35) || lampUV(T[0][6], T[0][7])) continue;
      for (const w of [[.34, .33, .33], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6], ...(cx < -2.6 && cy > .85 && cy < 1.1 ? RIM : [])]) {
        const v = T[0].map((_, k) => w[0] * T[0][k] + w[1] * T[1][k] + w[2] * T[2][k]), n = norm(v.slice(3, 6)), x = Math.floor(wrap(v[6]) * S), y = Math.floor(wrap(1 - v[7]) * S), g = [];
        if (region[y * S + x] !== 1) continue;
        for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) g.push(atlas[(y + a) * S + x + b]); g.sort((a, b) => a - b);
        if (v[0] < -2.6 && v[0] > -2.97 && v[1] > .94 && v[1] < 1.03 && n[2] > .8) known.push([v[0], v[1], Math.abs(v[2]), g[12]]);      // the wing above the joint: all of it
        const [sky, low] = seen(stock, v.slice(0, 3), n, 64); if (sky + low < .12 || g[20] - g[4] > 13) continue;
        rule.push([terms(sky, low, n[1], v[1], v[0]), g[12]]); known.push([v[0], v[1], Math.abs(v[2]), g[12]]);
      }
    }
    const m = rule[0][0].length, M = Array.from({ length: m }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === j ? 1e-6 : 0)));
    for (const [f, t] of rule) for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) M[i][j] += f[i] * f[j]; M[i][m] += f[i] * t; }
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (j !== i) { const q = M[j][i] / M[i][i]; for (let c = i; c <= m; c++) M[j][c] -= q * M[i][c]; }
    const weight = M.map((row, i) => row[m] / row[i]);
    // every texel's point on the panels
    const [, , w, h] = CHART[id], P = new Float64Array(3 * w * h), N = new Float64Array(3 * w * h), deep = new Float64Array(w * h).fill(-9), who = new Int16Array(w * h).fill(-1);
    const list = [...Object.entries(F.paint).filter(([k]) => !/^(slotwall|under)/.test(k)), ...Object.entries(R.paint).filter(([k]) => !/^(return|under)/.test(k)).map(([k, G]) => [k, fitted(G)])];
    list.forEach(([k, G], part) => {
      const raw = across(G), end = Math.sign(G[0][0][0]), out = way(G, raw, end), big = k === 'upper' || k === 'back' || k === 'side', kind = end < 0 ? 'front' : 'rear';
      const n = G.map((row, i) => row.map((p, j) => (big ? edges(p, wing(p, steep(p, FIELD[kind](p))), k === 'side' ? 1 : upward(G, i)) : /^(rec|gusset|ledge)/.test(k) ? norm(raw(i, j).map((x, q) => .3 * x * out + .7 * [-.97, 0, .24][q])) : raw(i, j).map((x) => x * out)))), at = G.map((row) => row.map((p) => place(id, p)));
      for (let i = 0; i + 1 < G.length; i++) for (let j = 0; j + 1 < G[0].length; j++) for (const C of [[[i, j], [i, j + 1], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i + 1, j]]]) {
        const [a, b, c] = C.map(([y, x]) => at[y][x]), D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(D) < 1e-9) continue;
        for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - .5)); y <= Math.min(h - 1, Math.max(a[1], b[1], c[1]) + .5); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - .5)); x <= Math.min(w - 1, Math.max(a[0], b[0], c[0]) + .5); x++) {
          const u = ((x + .5 - a[0]) * (c[1] - a[1]) - (y + .5 - a[1]) * (c[0] - a[0])) / D, v = ((b[0] - a[0]) * (y + .5 - a[1]) - (b[1] - a[1]) * (x + .5 - a[0])) / D; if (Math.min(u, v, 1 - u - v) < -.02) continue;
          const mix = (A) => [0, 1, 2].map((q) => (1 - u - v) * A[C[0][0]][C[0][1]][q] + u * A[C[1][0]][C[1][1]][q] + v * A[C[2][0]][C[2][1]][q]), p = mix(G), d = Math.abs(p[0]) + p[2], o = y * w + x;
          if (d <= deep[o]) continue; deep[o] = d; who[o] = part; P.set(p, 3 * o); N.set(norm(mix(n)), 3 * o);
        }
      }
    });
    // their brightness by Audi's rule
    const hit = tree([mesh, wheels]), tone = new Float64Array(w * h), jump = (o) => { let a = Math.imul(o ^ (o >>> 15), 0x2c1b3c6d); a = Math.imul(a ^ (a >>> 12), 0x297a2d39); return ((a ^ (a >>> 15)) >>> 0) / 4294967296 * 6.283; };
    for (let o = 0; o < w * h; o++) if (who[o] >= 0) { const p = [...P.subarray(3 * o, 3 * o + 3)], n = [...N.subarray(3 * o, 3 * o + 3)], [sky, low] = seen(hit, p, n, 128, jump(o), .016); tone[o] = Math.max(12, Math.min(150, terms(sky, low, n[1], p[1], p[0]).reduce((q, f, i) => q + f * weight[i], 0))); }
    const calm = (A, r, same) => { const out = Float64Array.from(A); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; if (who[o] < 0) continue; let q = 0, g = 0; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const X = x + b, Y = y + a, e = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || who[e] < 0 || (P[3 * e] > 0) !== (P[3 * o] > 0)) continue; const near = N[3 * e] * N[3 * o] + N[3 * e + 1] * N[3 * o + 1] + N[3 * e + 2] * N[3 * o + 2]; if (near < same) continue; const k = Math.exp(-(a * a + b * b) / (r * r * .5)); q += k * A[e]; g += k; } out[o] = q / g; } return out; };
    let t = calm(calm(calm(tone, 5, .97), 5, .97), 2, -1);                 // last: edges a texel soft, no steps
    // at the joint with Audi's metal its brightness, running out downwards
    for (const kind of ['front', 'rear']) {
      const c = HALF[kind], row = rim(kind === 'front' ? F.paint.upper : fitted(R.paint.back), 41), L = [];
      for (const p of row) {
        const near1 = known.filter((q) => q[0] > 0 === p[0] > 0 && q[1] > p[1] - .004 && q[1] < p[1] + .09).map((q) => [Math.hypot(way2(c, q) - way2(c, p), (q[1] - p[1]) * 1.5), q[3]]).sort((a, b) => a[0] - b[0]).slice(0, kind === 'front' ? 6 : 14); if (near1.length < 5 || near1[4][0] > .12) continue;
        const v = near1.map((q) => q[1]).reduce((a, b) => a + b, 0) / near1.length, [x, y] = place(id, p); let q = 0, g = 0; for (let a = 1; a < 7; a++) { const o = Math.min(h - 1, Math.round(y + a)) * w + Math.min(w - 1, Math.round(x)); if (who[o] >= 0) { q += t[o]; g++; } } if (g) L.push([x, y, v - q / g]);
      }
      for (let o = 0; o < w * h; o++) { if (who[o] < 0 || P[3 * o] > 0 !== (kind === 'rear') || !L.length) continue; const x = o % w, y = Math.floor(o / w); let q = 0, g = 0, e = 0; for (const [a, b, d] of L) { const k = Math.exp(-(((a - x) / (kind === 'front' ? 8 : 34)) ** 2)) + 1e-9; q += k * d; e += k * b; g += k; } t[o] += Math.max(-30, Math.min(30, q / g)) * (1 - ss((y - e / g) / 26)); }
    }
    // the wing in front of the wheel: column by column exactly the brightness that the metal has just above the joint
    {
      const cols = Array.from({ length: w }, () => []), I = subs.find((s) => s.mat === 336).indices;
      for (let q = 0; q < I.length; q += 3) {
        const T = [0, 1, 2].map((j) => V(I[q + j])); if (T.some((v) => Number.isNaN(v[8]) || v[2] < 1.1 || v[0] > -2.4 || v[0] < -3.1 || lampUV(v[6], v[7]))) continue;
        for (const y of [.949, .954, .960, .966, .972]) {
          const cut = [0, 1, 2].flatMap((k) => { const a = T[k], b = T[(k + 1) % 3]; return (a[1] - y) * (b[1] - y) < 0 ? [lerp(a, b, (y - a[1]) / (b[1] - a[1]))] : []; }); if (cut.length < 2) continue;
          const m = Math.ceil(Math.hypot(...sub(cut[0].slice(0, 3), cut[1].slice(0, 3))) / .003);
          for (let k = 0; k <= m; k++) { const v = lerp(cut[0], cut[1], k / m); if (v[0] < -2.985 || v[5] < .5 || Math.hypot(v[0] - AXLES[0], v[1] - .49) < .592 + BAND + .010) continue; const X = Math.round(place(id, [v[0], .945, v[2]])[0]), u = Math.floor(wrap(v[6]) * S), r = Math.floor(wrap(1 - v[7]) * S); if (X >= 0 && X < w && region[r * S + u] === 1) cols[X].push(atlas[r * S + u]); }
        }
      }
      const first = (x) => { for (let y = 0; y < h; y++) if (who[y * w + x] >= 0) return P[3 * (y * w + x)] < 0 && P[3 * (y * w + x) + 1] > .92 ? y : -1; return -1; };
      const D = cols.map((_, x) => { const L = cols.slice(Math.max(0, x - 2), x + 3).flat().sort((a, b) => a - b), y = first(x); if (L.length < 6 || y < 0) return null; let q = 0; for (let k = 1; k < 5; k++) q += t[(y + k) * w + x] / 4; return [y, L[L.length >> 1] - q]; });
      const known1 = D.flatMap((d, x) => (d ? [x] : [])), [from, to] = [known1[0], known1.at(-1)];
      for (let x = Math.max(0, from - 14); x < w; x++) {
        const near1 = known1.filter((k) => Math.abs(k - x) < 4), at = near1.length ? near1 : [x < from ? from : to], y0 = first(x); if (y0 < 0) continue;
        const d = at.reduce((q, k) => q + D[k][1], 0) / at.length * (1 - ss((from - x) / 14));
        for (let y = y0; y < Math.min(h, y0 + 48); y++) if (who[y * w + x] >= 0) t[y * w + x] += d * (1 - ss((y - y0 - 3) / 44));
      }
    }
    // gaps, lids, sensors: distances as on the surface
    const line = (p, L, closed) => { let b = 9; for (let i = closed ? 0 : 1; i < L.length; i++) { const u = L[(i + L.length - 1) % L.length], v = L[i], e = [v[0] - u[0], v[1] - u[1]], k = Math.max(0, Math.min(1, ((p[0] - u[0]) * e[0] + (p[1] - u[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2))); b = Math.min(b, Math.hypot(p[0] - u[0] - k * e[0], p[1] - u[1] - k * e[1])); } return b; };
    const groove = (d, wide) => 1 - .46 * Math.exp(-((d / wide) ** 2)), out = new Uint8Array(w * h);
    for (let o = 0; o < w * h; o++) {
      if (who[o] < 0) continue;
      const [x, y, z] = P.subarray(3 * o, 3 * o + 3), front = x < 0, across1 = Math.max(.35, Math.abs(N[3 * o])), side = Math.max(.35, Math.abs(N[3 * o + 2])); let k = 1;
      const flat = (L) => L.map(([a, b]) => [a, b / across1]), q = [y, z / across1];
      if (front) {
        if (z > .6 && y > .68 && z < 1.2) k *= groove(line(q, flat(LID), true), .0034);
        if (z > 1.15) k *= groove(line([y, x / side], GAP.map(([a, b]) => [a, b / side]), false), .0036);
      }
      for (const [a, b] of DOTS[front ? 'front' : 'rear']) k *= groove(Math.abs(Math.hypot(y - a, (z - b) / across1) - .0125), .0036);
      const wheel = Math.hypot(x - AXLES[front ? 0 : 1], y - .49), rimmed = front ? 0 : ss((z - 1.2) / .1) * ss((y - .53) / .14);
      if (front) k *= 1 - (.40 - .16 * ss((.85 - y) / .45)) * ss((z - 1.2) / .08) * (1 - ss((OFF(x, y) - BAND + .004) / .008));      // the band around the wheel goes on
      if (rimmed) k *= 1 + rimmed * (.05 * Math.exp(-(((wheel - ARCH - .012) / .014) ** 2)) - .13 * (1 - ss((wheel - ARCH + .010) / .012)));
      out[o] = Math.round(Math.max(4, Math.min(235, t[o] * k + (jump(o + 7) / 6.283 - .5) * 3)));
    }
    for (let round = 0; round < 6; round++) { const was = Uint8Array.from(out); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!was[y * w + x]) { let q = 0, g = 0; for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && was[Y * w + X]) { q += was[Y * w + X]; g++; } } if (g) out[y * w + x] = Math.round(q / g); } }
    return { box: CHART[id], grey: out };
  }
  return { baked: picture, pics, positions: Float64Array.from(pos), normals: Float64Array.from(nor), uvs: Float64Array.from(uvs), src: Float64Array.from(src), count: pos.length / 3, subs: subs.map((s) => ({ mat: s.mat, indices: Uint32Array.from(s.indices) })) };
}
