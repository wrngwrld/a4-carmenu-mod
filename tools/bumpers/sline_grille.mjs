// The 2019 S line's grille: Audi's slats stay, each gets a new front edge with its own picture (light inserts, set off from
// slat to slat, creases, ends that rise) and there are upright ribs between them. Measured on photos: [z, y], model's units.
const PLACE = [904, 1036, 488, 208], ROW = 26, S = 2048;           // the picture, at the same place on both cars; a row per slat
const SLATS = [1.029, .965, .899, .832, .763, .695, .626, .561];    // their lower edges, from the top
const INSERT = [.423, .447, .470, .487, .470, .450, .423, .416], PERIOD = .143, LONG = .066;      // an insert's middle, next one, length
const RIBS = [[.447, .269], [.442, .266], [.436, .262, .087], [.425, .255, .085], [.415, .250, .083], [.405, .245, .082], [.395, .240, .080]];
const HIGH = .024, NOSE = .007, WIDE = .64, TONE = { edge: 62, dark: 8, band: 42, insert: 108, facet: 54, rib: 13 };
const ss = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

import { DARK } from './rs4.mjs';
export function grille(r, E) {
  const tris = [], I = E.subs.find((s) => s.mat === 337).indices, pos = [...r.positions], nor = [...r.normals], uvs = [...r.uvs], subs = r.subs.map((s) => ({ mat: s.mat, indices: [...s.indices] })), out = subs.find((s) => s.mat === 336).indices;
  for (let t = 0; t < I.length; t += 3) { const p = [0, 1, 2].map((j) => [...E.positions.subarray(3 * I[t + j], 3 * I[t + j] + 3)]); if (p.every((q) => q[0] < -3.38 && q[1] > .5)) tris.push(p); }
  /** the slats' foremost x at a place, 0: none */
  const front = (y, z) => { let b = 0; for (const [a, c, d] of tris) { const D = (c[2] - a[2]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[2] - a[2]); if (Math.abs(D) < 1e-10) continue; const u = ((z - a[2]) * (d[1] - a[1]) - (y - a[1]) * (d[2] - a[2])) / D, v = ((c[2] - a[2]) * (y - a[1]) - (c[1] - a[1]) * (z - a[2])) / D; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001) b = Math.min(b, a[0] + u * (c[0] - a[0]) + v * (d[0] - a[0])); } return b; };
  const ends = SLATS.map((y) => { let z = .4; while (z < WIDE && front(y + .004, z)) z += .002; return z - .003; });
  /** the same, or where the slat has nothing there: the nearest height that has (at the ends its lower edge rises), then a little further in */
  const depth = (y, h, z) => { for (let a = z; a >= z - .06; a -= .002) for (let q = 0; q < .03; q += .001) { const x = front(y + h - q, a) || front(y + h + q, a); if (x) return x; } throw new Error(`no slat at ${y + h}, ${z}`); };
  const add = (p, uv, n) => { pos.push(...p); nor.push(...n); uvs.push(...uv); return pos.length / 3 - 1; };
  const uv = (k, z, t) => [(PLACE[0] + 2 + (PLACE[2] - 4) * z / WIDE) / S, 1 - (PLACE[1] + ROW * k + 2 + (ROW - 4) * (1 - t)) / S];
  const N = DARK, quad = (G, side) => { for (let i = 0; i + 1 < G.length; i++) for (let j = 0; j + 1 < G[0].length; j++) { const [a, b, c, d] = [G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j]]; out.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c])); } };
  SLATS.forEach((y0, k) => {
    const from = k < 3 ? .215 : 0, Z = k < 3 ? [from, .34, .44, ends[k] - .11, ends[k] - .085, ends[k] - .04, ends[k]] : [0, .25, .40, ends[k] - .11, ends[k] - .085, ends[k] - .04, ends[k]], rows = [.0005, NOSE, k ? HIGH : .013];
    for (const side of [1, -1]) quad(rows.map((h) => Z.map((z) => { const x = depth(y0, h, z); return add([x - .0045, y0 + h, z * side], uv(k, z, h / HIGH), N); })), side);
    if (k) for (const z of RIBS[k - 1]) for (const side of [1, -1]) {      // from this slat's back up to the one above
      const top = SLATS[k - 1] + .003, low = y0 + .020, c = uv(k, .632, .5);
      quad([low, top].map((y) => [z - .0022, z + .0022].map((q) => add([depth(y0, .018, z) + .022, y, q * side], c, N))), side);
    }
  });
  const [, , w, h] = PLACE, grey = new Uint8Array(w * h), K = 4;
  const shade = (k, z, t) => {
    if (z > .626) return TONE.rib;
    const d = ends[k] - z, rise = d > .135 ? 0 : d > .095 ? ss((.135 - d) / .04) : d / .095, line = .47 + .36 * rise, y = t;      // the crease above the band goes up near the end
    if (y < .09) return TONE.edge; if (y < .17) return TONE.dark;
    if (Math.abs(y - line) < .05) return TONE.dark;
    if (y < line) { const a = (z - INSERT[k]) / PERIOD, off = Math.abs(a - Math.round(a)) * PERIOD, half = LONG / 2 - .010 * (y - .17) / .30; return ends[k] - INSERT[k] - Math.round(a) * PERIOD > .15 && off < half ? TONE.insert : TONE.band + (d < .115 ? 45 * ss((.115 - d) / .02) : 0); }
    return y > .93 ? TONE.dark : TONE.facet;
  };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = Math.min(SLATS.length - 1, Math.floor(j / ROW)); let s = 0; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) s += shade(k, WIDE * (i + (a + .5) / K - 2) / (w - 4), 1 - (j - ROW * k + (b + .5) / K - 2) / (ROW - 4)); grey[j * w + i] = Math.round(s / K / K); }
  return { ...r, positions: Float32Array.from(pos), normals: Float32Array.from(nor), uvs: Float32Array.from(uvs), count: pos.length / 3, subs: subs.map((s) => ({ mat: s.mat, indices: Uint32Array.from(s.indices) })), pics: [{ box: PLACE, grey }] };
}
