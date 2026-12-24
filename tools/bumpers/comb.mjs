// The honeycomb of the RS4's grille and intakes as a picture with depth: for every texel a line of sight goes into the
// cells and ends on a rib's front, on a cell's inner wall or in the dark behind. Seen from in front of the car and a
// little above; both halves of the car share it, mirrored, so each side shows the walls that face the middle.
const ss = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const RISE = 0.757 / 4;                    // a row's height, in cell widths: flat, wide cells

/** where a point lies between the cells: [distance to the nearest wall, that wall's direction (z, y) away from it] */
function cell(u, v) {
  const r = Math.round(v / RISE); let a = [9], b = [9];
  for (let q = r - 2; q <= r + 2; q++) {
    const o = q & 1 ? 0.5 : 0, k = Math.round(u - o);
    for (let e = -1; e <= 1; e++) { const x = k + e + o, y = q * RISE, l = Math.hypot(u - x, (v - y) * 1.15); if (l < a[0]) { b = a; a = [l, x, y]; } else if (l < b[0]) b = [l, x, y]; }
  }
  const dx = a[1] - b[1], dy = a[2] - b[2], n = Math.hypot(dx, dy);
  return [b[0] - a[0], dx / n, dy / n];
}

/** distance from [z, y] to the outline L, in units */
export const toLine = (p, L) => L.reduce((b, v, i) => { if (!i) return b; const u = L[i - 1], e = [v[0] - u[0], v[1] - u[1]], k = Math.max(0, Math.min(1, ((p[0] - u[0]) * e[0] + (p[1] - u[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1))); return Math.min(b, Math.hypot(p[0] - u[0] - k * e[0], p[1] - u[1] - k * e[1])); }, 9);

/** box [x, y, w, h] in the texture; z0, y1: its left and upper edge on the car, unit: texels per unit, size: a cell's
 *  width; shade(z, y): light at that place, 0..1; top: brightest */
export function honeycomb([, , w, h], { z0, y1, unit, size, shade, top }) {
  const out = new Uint8Array(w * h), K = 4, RIB = 0.075, DEEP = 0.62;
  const look = (z, y) => {
    let u = z / size, v = y / size;
    const [d, , ny] = cell(u, v);
    if (d < RIB) return d < RIB * 0.5 ? 0.40 : Math.max(0.2, 0.42 + 0.62 * ny);                     // the rib's front, dark; its edge is round and bright where it faces up
    const du = 0.10 + 0.30 * Math.min(1, z / 1.0), dv = -0.17, N = 26;
    for (let i = 1; i <= N; i++) {
      const t = DEEP * i / N, [e, nx, my] = cell(u + du * t / 0.62, v + dv * t / 0.62);
      if (e < RIB) return Math.max(0.03, (0.10 + 0.52 * Math.max(0, my) + 0.16 * Math.max(0, -nx)) * Math.exp(-2.2 * t / DEEP));      // inner wall: lit from above, darker inside
    }
    return 0.015;
  };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let s = 0;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) s += look(z0 + (i + (b + 0.5) / K) / unit, y1 - (j + (a + 0.5) / K) / unit);
    out[j * w + i] = 4 * Math.round(Math.max(3, Math.min(255, top * s / K / K * shade(z0 + (i + 0.5) / unit, y1 - (j + 0.5) / unit))) / 4);                // in steps of 4: packs smaller
  }
  return out;
}
