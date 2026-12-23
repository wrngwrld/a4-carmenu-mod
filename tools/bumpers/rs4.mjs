// The RS 4's front, rear, sills and wider body (B9, 2018) for the A4's 3D model. The new parts were modelled in Blender: points
// and edges found on several photos at once, surfaces drawn between the edges. rs4_parts.json has them as grids of points.
import { readFileSync } from 'node:fs';
import { lampUV, refine, ss } from './refine.mjs';
const { front: F, rear: R } = JSON.parse(readFileSync(new URL('./rs4_parts.json', import.meta.url)));
const S = 2048, AXLES = [-2.223, 2.005];
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]);
const itp = (X, Y, x) => { if (x <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (x <= X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1] || 1); return Y.at(-1); };

// ---- the wider body
/** the wheels' move outwards */
export const TRACK = 0.036;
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
export const widen = (id) => (x, y, z) => {
  const a = Math.abs(z), side = ss((a - .97) / .2);
  if (!side || (x > -.45 && x < .25)) return 0;
  const lamp = x > 0 ? ss((y - 1.128 - REAR[id].y) / .048) : ss((y - .966) / .014), beside = 1 - lamp + lamp * ss(behind(id, x, y) / .036);      // next to the lamps a step, below them none
  const d = (x > 0 ? OUT_R(y) * run((x - .25) / 1.3) : OUT_F(y) * run((-.45 - x) / 1.2)) * beside * side, k = .010;
  if (!d) return 0;
  const lip = a > 1.1 && y > .3 ? .010 * (1 - ss((Math.hypot(x - AXLES[x < 0 ? 0 : 1], y - .49) - .628) / .05)) : 0;               // the wheel arches' edge
  return Math.max(0, d - k * Math.log(1 + Math.exp((a + d - LIMIT) / k))) + lip;
};

// ---- pictures in the body texture: honeycomb, plain tones, the paint's brightnesses
/** places in the body texture: honeycomb, plain tones */
export const PLACE={AU492:{g:[1312,1336,228,104],t:[1010,1330,120,12]},AU491:{g:[1071,1263,228,104],t:[940,1290,120,12]}};
const TONES={black:4,gloss:12,dark:30,ring:70,trim:215,pipe:215},PERIOD=[96,80];                       // the honeycomb's piece in texels: one cell and its gap wide, four rows high
/** which: g honeycomb, t tones; grey w x h */
export function picture(which,w,h){const out=new Uint8Array(w*h),K=4;
 if(which==='t')return out.map((_,i)=>Object.values(TONES)[Math.floor((i%w)/20)]);
 const shade={
  g(i,j){const u=i/PERIOD[0],v=j/PERIOD[1]*4;let d=[9,9],c=0;const r=Math.round(v);           // flat, wide cells: long level edges, short slanted ones
   for(let q=r-2;q<=r+2;q++){const o=q&1?.5:0,k=Math.round(u-o);for(let e=-1;e<=1;e++){const l=Math.hypot(u-(k+e)-o,(v-q)*.19);if(l<d[0]){d=[l,d[0]];c=v-q}else if(l<d[1])d[1]=l}}
   const e=d[1]-d[0];if(e<.030)return 40;if(e<.11&&c>.25)return 20;                             // the walls' edge, and the lower wall seen from above
   return 4+5*Math.max(0,c)}}[which];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){let s=0;for(let a=0;a<K;a++)for(let b=0;b<K;b++)s+=shade(i+(a+.5)/K,j+(b+.5)/K);out[j*w+i]=Math.round(Math.max(0,Math.min(255,s/K/K)))}return out}

/** a strip of the paint's brightnesses, dark to bright: the new panels take the tone of the metal next to them */
export const RAMP={AU492:[1010,1312,200,12],AU491:[940,1272,120,12]},SHADES=[30,130];
export const ramp=(w,h)=>Uint8Array.from({length:w*h},(_,i)=>Math.round(SHADES[0]+(SHADES[1]-SHADES[0])*Math.max(0,Math.min(1,((i%w)-3)/(w-7)))));
// ---- the parts
const FO = [[0, 1.070], [.30, 1.070], [.528, 1.069], [.556, 1.060], [.712, .928], [.725, .905], [.722, .882], [.600, .520], [.583, .488], [.545, .472], [.3, .470], [0, .470]];      // grille frame, outside [z, y]
const FI = FO.map(([z, y], i) => (i === 0 ? [0, 1.046] : i === 11 ? [0, .494] : [z - (z > .4 ? .022 : 0), y + (y > 1 ? -.024 : y < .5 ? .024 : 0)]));
const pick = (n, k) => [...new Set(Array.from({ length: Math.min(n, k) }, (_, i) => Math.round(i * (n - 1) / (Math.min(n, k) - 1))))];

/** E: Audi's mesh. Points of the result with a src (not NaN) are on Audi's surface, moved outwards; the others are new */
export function build(E, atlas, region, id) {
  const push = widen(id), r = refine(E, push, .0034, 8, (x, y) => (x > 2.5 ? .85 * ss((y - 1.07 - REAR[id].y) / .05) * (1 - ss((y - 1.20 - REAR[id].y) / .03)) : 0)), pos = r.positions, nor = r.normals, uvs = r.uvs, src = r.src, subs = r.subs, list = (k) => subs.find((s) => s.mat === k);
  // the sedan's body behind is a few mm longer and narrower where the new bumper begins
  const fit = (p) => { if (id === 'AU492') return p; const w = ss((p[1] - .75) / .118), a = ss((p[2] - 1.1) / .15); return [p[0] + .009 * w * (1 - a), p[1], p[2] - .006 * w * a]; }, fitted = (G) => G.map((row) => row.map(fit));

  const sizeF = { upper: [6, 20], side: [5, 14], strip: [3, 15], under: [3, 13], chamfer_top: [3, 15], chamfer_side: [3, 8], ledge: [2, 6], centre: [2, 4] }, sizeR = { back: [6, 27], side: [8, 6], foot: [4, 10], return: [2, 24], under: [2, 8] };
  // cutting Audi's metal where the new parts are
  const V = (i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], nor[3 * i], nor[3 * i + 1], nor[3 * i + 2], uvs[2 * i], uvs[2 * i + 1], src[3 * i], src[3 * i + 1], src[3 * i + 2]];
  const add = (v) => { pos.push(...v.slice(0, 3)); nor.push(...norm(v.slice(3, 6))); uvs.push(v[6], v[7]); src.push(...(v.length > 8 ? v.slice(8) : [NaN, NaN, NaN])); return pos.length / 3 - 1; };
  const clip = (f, when) => {
    const s = list(336), out = [], cuts = new Map();
    for (let t = 0; t < s.indices.length; t += 3) {
      const I = s.indices.slice(t, t + 3), T = I.map(V);
      if (!T.every((v) => when(v) && !lampUV(v[6], v[7]))) { out.push(...I); continue; }
      const d = T.map(f);
      if (d.every((x) => x >= 0)) { out.push(...I); continue; }
      if (d.every((x) => x <= 0)) continue;
      const q = [];
      for (let k = 0; k < 3; k++) {
        const j = (k + 1) % 3, x = d[k], y = d[j];
        if (x >= 0) q.push(I[k]);
        if (x >= 0 !== y >= 0) { const flip = I[k] > I[j], e = flip ? `${I[j]} ${I[k]}` : `${I[k]} ${I[j]}`; if (!cuts.has(e)) cuts.set(e, add(flip ? lerp(T[j], T[k], y / (y - x)) : lerp(T[k], T[j], x / (x - y)))); q.push(cuts.get(e)); }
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
  clip(([x, y, z]) => y - (x > -2.95 ? .944 : x > -3.10 && Math.abs(z) > 1.12 ? .966 : itp(tz, ty, Math.abs(z))), ([x, , z]) => x < -2.45 && Math.abs(z) > .55);
  clip(([, y]) => y - .476, ([x, y, z]) => x < -2.6 && Math.abs(z) <= .66 && y < .60);
  clip(([, y, z]) => Math.abs(z) - itp(gy, gz, y) + .012, ([x, y]) => x < -3.2 && y > .47 && y < 1.066);
  clip(([x, y, z]) => y - (x > 3.1 ? itp(rz, ry, Math.abs(z)) : .868), ([x]) => x > 2.45);
  kill(337, (x, y, z) => (x < -2.75 && y < 1.09 && (z > .23 || y < .87 || y > 1.05)) || (x > 2.75 && y < .80));
  kill(338, (x) => x > 2.6); kill(339, (x, y) => x > 2.6 && y < .85);
  kill(335, (x, y, z) => (x < -3.38 && !(z < .23 && y > .86 && y < 1.04)) || (x > 3.1 && z > .3 && y > .9 && y < 1.25));
  if (id === 'AU491') kill(336, (x, y, a, z, T) => x > 3.355 && x < 3.385 && y > 1.105 && y < 1.163 && z > .555 && z < .692 && T.every((p, i) => Math.hypot(...sub(p, T[(i + 1) % 3])) < .06));      // the A4 badge (the Avant's is in the aluminium)
  const up = REAR[id].y, vent = (f) => (f ? [.968, 1.160] : [1.181 + up, 1.380 + up / 2]);
  clip(([x, y]) => { const e = behind(id, x, y); return Math.max(e - .040, -.002 - e); }, ([x, y, z]) => Math.abs(z) > 1.1 && (x < 0 ? x < -2.6 : x > 2.5) && y > vent(x < 0)[0] && y < vent(x < 0)[1]);

  // the new panels take the brightness of the metal next to them
  const wrap = (v) => ((v % 1) + 1) % 1;
  const near = [...new Set(E.subs.find((s) => s.mat === 336).indices)].filter((i) => { const [x, y, z] = E.positions.subarray(3 * i, 3 * i + 3); return y < 1.05 && y > .45 && ((x < -2.6 && (y > .80 || Math.abs(z) > 1.27)) || (x > 2.45 && y > .80)); }).map((i) => {
    const x = Math.floor(wrap(E.uvs[2 * i]) * S), y = Math.floor(wrap(1 - E.uvs[2 * i + 1]) * S), t = [];
    for (let a = -6; a <= 6; a += 3) for (let b = -6; b <= 6; b += 3) { const o = Math.max(0, Math.min(S - 1, y + a)) * S + Math.max(0, Math.min(S - 1, x + b)); if (region[o] === 1) t.push(atlas[o]); }
    t.sort((p, q) => p - q); return [...E.positions.subarray(3 * i, 3 * i + 3), t.length ? t[t.length >> 1] : 0];
  }).filter((p) => p[3] > 30);
  const paint = (more = 0) => (p) => {
    const o = near.map((q) => [Math.hypot(q[0] - p[0], q[1] - p[1], Math.abs(q[2]) - Math.abs(p[2])), q[3]]).sort((a, b) => a[0] - b[0]).slice(0, 40), [ax, ay, aw, ah] = RAMP[id];
    let q = 0, w = 0; for (const [d, t] of o) { const k = 1 / (d + .10) ** 2; q += t * k; w += k; }
    return [(ax + 3.5 + (aw - 7) * Math.max(0, Math.min(1, (q / w + more - SHADES[0]) / (SHADES[1] - SHADES[0])))) / S, 1 - (ay + ah / 2) / S];
  };
  const tone = (k) => { const [a, b, , h] = PLACE[id].t; return [(a + 20 * Object.keys(TONES).indexOf(k) + 10) / S, 1 - (b + h / 2) / S]; };

  // a grid of points, both sides of the car; light directions from all its points, triangles between some of them
  const put = (G, uv, { rows = 5, cols = 14, mat = 336, n: fixed, calm = 0, face = 0 } = {}) => {
    const A = G.length, C = G[0].length, ri = pick(A, rows), ci = pick(C, cols), w = ci.length;
    const raw = (i, j) => norm(cross(sub(G[i][Math.min(C - 1, j + 1)], G[i][Math.max(0, j - 1)]), sub(G[Math.min(A - 1, i + 1)][j], G[Math.max(0, i - 1)][j])));
    let N = raw;
    const end = Math.sign(G.flat().reduce((s, p) => s + p[0], 0)); let o = 0;
    for (const i of ri) for (const j of ci) { const v = N(i, j); o += v[0] * end * 1.2 + v[2] * .8 + v[1] * .05; }
    const s = o < 0 ? -1 : 1;
    if (calm || face) {                                        // light directions evened out (calm: rounds), or turned towards the front (face), so that small panels reflect quietly
      let M = G.map((row, i) => row.map((_, j) => raw(i, j)));
      for (let r = 0; r < calm; r++) M = M.map((row, i) => row.map((v, j) => norm(v.map((x, k) => 2 * x + row[Math.max(0, j - 1)][k] + row[Math.min(C - 1, j + 1)][k] + M[Math.max(0, i - 1)][j][k] + M[Math.min(A - 1, i + 1)][j][k]))));
      N = (i, j) => (face ? norm(M[i][j].map((x, k) => (1 - face) * x + face * s * [end * .97, 0, .24][k])) : M[i][j]);
    }
    for (const side of [1, -1]) {
      const at = pos.length / 3, I = list(mat).indices;
      for (const i of ri) for (const j of ci) { const p = G[i][j], v = fixed || N(i, j).map((x) => x * s); add([p[0], p[1], p[2] * side, v[0], v[1], v[2] * side, ...(typeof uv === 'function' ? uv(p) : uv)]); }
      for (let a = 0; a + 1 < ri.length; a++) for (let b = 0; b + 1 < w; b++) { const e = at + a * w + b; I.push(e, e + 1, e + w + 1, e, e + w + 1, e + w); }
    }
  };
  for (const [k, G] of Object.entries(F.paint)) { const [rows, cols] = sizeF[k] || [2, 5]; put(G, k.startsWith('slotwall') ? tone('gloss') : paint(k === 'under' ? -8 : 0), { rows, cols, calm: { upper: 40, side: 12, chamfer_top: 12, strip: 12 }[k] || 0, face: /^(rec|gusset|ledge)/.test(k) ? .75 : 0 }); }
  for (const [k, G] of Object.entries(R.paint)) put(fitted(G), k === 'return' ? tone('gloss') : paint(k === 'under' ? -12 : 0), { rows: sizeR[k][0], cols: sizeR[k][1] });
  for (const [k, G] of Object.entries(F.blade)) put(G, tone('gloss'), { rows: k === 'shelf' ? 3 : 2, cols: k.startsWith('up') ? 5 : 12, ...(k === 'shelf' || k === 'nose' ? { n: norm([-.62, -.78, .1]) } : {}) });
  for (const [k, G] of Object.entries(F.lip)) put(G, tone(k === 'duct' ? 'black' : 'gloss'), { rows: 2, cols: 9, n: norm({ duct: [-.6, -.8, 0], top: [-.35, .93, 0], front: [-.95, -.3, .1], under: [-.2, -.98, 0] }[k]) });
  const sizeB = (k) => (k === 'diff' ? [9, 21] : k === 'band_o' ? [3, 15] : k === 'bar' ? [4, 3] : k.startsWith('fin') ? [4, 2] : [2, 7]);
  for (const [k, G] of Object.entries(R.black)) put(G, tone(k.startsWith('fin') || k === 'bar' ? 'ring' : 'gloss'), { rows: sizeB(k)[0], cols: sizeB(k)[1], ...(k === 'band_o' ? { mat: 337 } : {}), ...(k === 'diff' ? { n: norm([.72, -.69, 0]) } : {}) });
  put(R.under, tone('black'), { rows: 2, cols: 8, n: [.2, -.98, 0] }); put(R.trim, tone('trim'), { rows: 4, cols: 26 });
  put([[[1.38, .60, 0], [1.38, .60, .7], [1.38, .60, 1.29]], [[1.38, .352, 0], [1.38, .352, .7], [1.38, .352, 1.29]]], tone('black'), { rows: 2, cols: 3, mat: 337, n: [.2, -.98, 0] });      // nothing to see through below the car
  { // reflectors, with Audi's own texture
    const o = []; for (const i of E.subs.find((s) => s.mat === 339).indices) { const [x, y, z] = E.positions.subarray(3 * i, 3 * i + 3); if (x > 2.9 && y < .8 && z > 0) o.push([z, y, E.uvs[2 * i], E.uvs[2 * i + 1]]); }
    const far = (g) => o.reduce((q, p) => (g(p) > g(q) ? p : q)), a = far((p) => p[1] * 3 - p[0]), b = far((p) => -p[1] * 3 + p[0]);
    put(R.reflector, [(a[2] + b[2]) / 2, (a[3] + b[3]) / 2], { rows: 2, cols: 8, mat: 339 });
  }
  { // oval tailpipes
    const [cx, cy, cz] = R.pipe, n = 18, ring = (k, d) => Array.from({ length: n + 1 }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + d - .34 * .124 * k * Math.cos(a), cy + .079 * (1 - (1 - k) * 1.5) * Math.sin(a), cz + .124 * k * Math.cos(a)]; });
    const wall = (G, uv, N) => { for (const side of [1, -1]) { const at = pos.length / 3, I = list(336).indices; G.forEach((row) => row.forEach((p, i) => { const v = norm(N(2 * Math.PI * i / n)); add([p[0], p[1], p[2] * side, v[0], v[1], v[2] * side, ...uv]); })); for (let r = 0; r + 1 < G.length; r++) for (let i = 0; i < n; i++) { const e = at + r * (n + 1) + i; I.push(e, e + 1, e + n + 2, e, e + n + 2, e + n + 1); } } };
    wall([ring(1, -.12), ring(1, -.003)], tone('gloss'), (a) => [.2, Math.sin(a), Math.cos(a)]);
    wall([ring(1.01, -.003), ring(.945, .006)], tone('pipe'), (a) => [1, .5 * Math.sin(a), .5 * Math.cos(a)]);
    wall([ring(.945, .006), ring(.88, -.07), ring(.02, -.08)], tone('black'), () => [.8, -.6, 0]);
  }
  // grille: frame in Audi's aluminium, honeycomb painted
  const fx = (z, y) => itp([.47, .60, .80, .90, 1.0, 1.07], [-3.520, -3.512, -3.505, -3.486, -3.458, -3.430], y) + .16 * Math.max(0, z - .42) ** 1.6;
  let alu, best = 1e9;
  for (const i of new Set(E.subs.find((s) => s.mat === 335).indices)) { if (E.positions[3 * i] > -3.38) continue; const e = Math.abs(atlas[Math.floor(wrap(1 - E.uvs[2 * i + 1]) * S) * S + Math.floor(wrap(E.uvs[2 * i]) * S)] - 235); if (e < best) { best = e; alu = [E.uvs[2 * i], E.uvs[2 * i + 1]]; } }
  const loop = (P, d) => P.map(([z, y]) => [fx(z, y) + d, y, z]);
  put([loop(FO.map(([z, y], i) => [z + (i > 1 && i < 10 ? .016 : 0), y]), .014), loop(FO, -.002)], alu, { rows: 2, cols: 12, mat: 335 }); put([loop(FO, -.002), loop(FI, -.006)], alu, { rows: 2, cols: 12, mat: 335, n: norm([-1, .15, 0]) });
  put([loop(FI, -.006), loop(FI, .03)], tone('black'), { rows: 2, cols: 12, n: norm([-.8, -.6, 0]) });
  /** fills the convex outline G [z, y] with the honeycomb's piece, w wide; at: the point in space */
  const comb = (G, w, at, n, z0, y0) => {
    const h = w * .757, [a, b] = PLACE[id].g, I = list(336).indices, zs = G.map((p) => p[0]), ys = G.map((p) => p[1]);
    if (G.reduce((s, p, i) => { const q = G[(i + 1) % G.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) G = G.slice().reverse();
    for (let r = Math.floor((Math.min(...ys) - y0) / h); y0 + r * h < Math.max(...ys); r++) for (let c = Math.floor((Math.min(...zs) - z0) / w); z0 + c * w < Math.max(...zs); c++) {
      const Z = z0 + c * w, Y = y0 + r * h; let q = [[Z, Y], [Z + w, Y], [Z + w, Y + h], [Z, Y + h]];
      for (let e = 0; e < G.length && q.length; e++) { const A = G[e], B = G[(e + 1) % G.length], f = (p) => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]), o = []; for (let k = 0; k < q.length; k++) { const p = q[k], m = q[(k + 1) % q.length], x = f(p), y = f(m); if (x >= 0) o.push(p); if (x >= 0 !== y >= 0) o.push(lerp(p, m, x / (x - y))); } q = o; }
      if (q.length < 3) continue;
      const ids = q.map((p) => add([...at(p), ...n, (a + PERIOD[0] * (1 + (p[0] - Z) / w)) / S, 1 - (b + 12 + PERIOD[1] * (1 - (p[1] - Y) / h)) / S]));
      for (let k = 1; k + 1 < ids.length; k++) I.push(ids[0], ids[k], ids[k + 1]);
    }
  };
  comb([...FI.slice(1, -1), ...FI.slice(1, -1).reverse().map(([z, y]) => [-z, y])], .107, ([z, y]) => [fx(Math.abs(z), y) + .022, y, z], norm([-.93, -.36, 0]), 0, .9);
  { // intakes: honeycomb behind the opening, the opening's walls
    const e = F.edges, some = (L, n) => pick(L.length, n).map((i) => L[i]), P = (z) => itp(F.plan.map((p) => p[0]), F.plan.map((p) => p[1]), z);
    const q = [...some(e.rim_in, 3), ...some(e.rim_top, 6), ...some(e.rim_side, 4), ...some(F.blade.shelf[0], 4)].map((p) => [p[2], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (Q) => { const o = []; for (const p of Q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } return o.slice(0, -1); }, hull = [...half(q), ...half(q.slice().reverse())];
    for (const s of [1, -1]) comb(hull.map(([z, y]) => [z * s, y]), .112, ([z, y]) => [P(Math.abs(z)) + .030, y, z], norm([-.9, -.4, .15 * s]), .8 * s, .5);
    for (const k of ['rim_top', 'rim_side', 'rim_in']) put([e[k], e[k].map((p) => [p[0] + .034, p[1], p[2] - .004])], tone('gloss'), { rows: 2, cols: 8, n: norm([-.6, -.78, 0]) });
    const b = F.slot_back; if (b) put([[b[0], b[1]], [b[3], b[2]]], tone('black'), { rows: 2, cols: 2, n: norm([-.6, -.78, 0]) });
  }
  // grilles beside the lamps, sills
  const paintI = E.subs.find((s) => s.mat === 336).indices, flank = (x, y) => { let b = 0; for (let t = 0; t < paintI.length; t += 3) { const [a, c, d] = [0, 1, 2].map((j) => E.positions.subarray(3 * paintI[t + j], 3 * paintI[t + j] + 3)); if (a[2] < .9) continue; const ar = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]); if (Math.abs(ar) < 1e-9) continue; const u = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / ar, v = ((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / ar; if (u >= 0 && v >= 0 && u + v <= 1) b = Math.max(b, a[2] + u * (c[2] - a[2]) + v * (d[2] - a[2])); } return b; };
  for (const f of [true, false]) {
    const [a, b] = vent(f), Y = Array.from({ length: 11 }, (_, i) => a + (b - a) * i / 10), X = (y, d) => (f ? -2.813 - (1.166 - y) * .95 + d : REAR[id].x + (1.386 - y) * 1.02 - d);
    put([0, .02, .041].map((d) => Y.map((y) => { const x = X(y, d), z = flank(x, y) || flank(x + (f ? .02 : -.02), y) || 1.2; return [x, y, z + push(x, y, z)]; })), (p) => tone(Math.round((p[1] - a) / (b - a) * 10) % 2 ? 'dark' : 'black'), { rows: 3, cols: 11, n: norm([f ? -.4 : .4, -.88, .25]) });
  }
  const lo = (x) => .352 + .012 * (x + 1.5), hi = (x) => lo(x) + .036 * Math.min(1, (x + 1.52) / .35, (1.31 - x) / .30) + .002, X = [-1.52, -1.40, -1.0, -.5, 0, .5, 1.0, 1.20, 1.31], Z = X.map((x) => { const z = Math.max(1.25, flank(x, .386)); return z + push(x, .386, z); });
  put([X.map((x, i) => [x, hi(x) + .013, Z[i] - .002]), X.map((x, i) => [x, hi(x), Z[i] + .018]), X.map((x, i) => [x, lo(x), Z[i] + .026]), X.map((x, i) => [x, lo(x) - .008, Z[i] - .004])], tone('trim'), { rows: 4, cols: 9 });
  return { positions: Float64Array.from(pos), normals: Float64Array.from(nor), uvs: Float64Array.from(uvs), src: Float64Array.from(src), count: pos.length / 3, subs: subs.map((s) => ({ mat: s.mat, indices: Uint32Array.from(s.indices) })) };
}
