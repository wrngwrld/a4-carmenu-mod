// How much of its surroundings a point sees (ambient occlusion), by rays against a mesh and the ground: what Audi's body
// texture has baked in, and what the new panels need too.
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** meshes: [{positions, subs}]; returns hit(origin, direction, far): distance or Infinity */
export function tree(meshes, want = () => true) {
  const T = [];
  for (const m of meshes) for (const s of m.subs) for (let t = 0; t < s.indices.length; t += 3) {
    const P = [0, 1, 2].map((j) => { const i = 3 * s.indices[t + j]; return [m.positions[i], m.positions[i + 1], m.positions[i + 2]]; });
    if (P.some((p) => !Number.isFinite(p[0]))) continue;
    const c = [0, 1, 2].map((a) => (P[0][a] + P[1][a] + P[2][a]) / 3);
    if (want(s.mat, c)) T.push([P[0], sub(P[1], P[0]), sub(P[2], P[0]), c, P]);
  }
  const box = [], kids = [], leaf = [];
  const make = (L) => {
    const n = kids.length / 2, lo = [9, 9, 9], hi = [-9, -9, -9]; kids.push(-1, -1); leaf.push(null);
    for (const t of L) for (const p of t[4]) for (let a = 0; a < 3; a++) { if (p[a] < lo[a]) lo[a] = p[a]; if (p[a] > hi[a]) hi[a] = p[a]; }
    for (let a = 0; a < 3; a++) { box[6 * n + a] = lo[a]; box[6 * n + 3 + a] = hi[a]; }
    if (L.length <= 6) { leaf[n] = Float64Array.from(L.flatMap((t) => [...t[0], ...t[1], ...t[2]])); return n; }
    const d = [0, 1, 2].map((a) => hi[a] - lo[a]), a = d.indexOf(Math.max(...d)); L.sort((x, y) => x[3][a] - y[3][a]);
    kids[2 * n] = make(L.slice(0, L.length >> 1)); kids[2 * n + 1] = make(L.slice(L.length >> 1)); return n;
  };
  make(T); const B = Float64Array.from(box), K = Int32Array.from(kids), stack = new Int32Array(128);
  return (o, d, far) => {
    let best = far, top = 1; stack[0] = 0; const ix = 1 / (d[0] || 1e-12), iy = 1 / (d[1] || 1e-12), iz = 1 / (d[2] || 1e-12);
    while (top) {
      const n = stack[--top], b = 6 * n; let a0 = (B[b] - o[0]) * ix, a1 = (B[b + 3] - o[0]) * ix, t0 = Math.min(a0, a1), t1 = Math.max(a0, a1);
      a0 = (B[b + 1] - o[1]) * iy; a1 = (B[b + 4] - o[1]) * iy; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
      a0 = (B[b + 2] - o[2]) * iz; a1 = (B[b + 5] - o[2]) * iz; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
      if (t1 < Math.max(0, t0) || t0 > best) continue;
      const L = leaf[n]; if (!L) { stack[top++] = K[2 * n]; stack[top++] = K[2 * n + 1]; continue; }
      for (let i = 0; i < L.length; i += 9) {
        const e1x = L[i + 3], e1y = L[i + 4], e1z = L[i + 5], e2x = L[i + 6], e2y = L[i + 7], e2z = L[i + 8];
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
        const sx = o[0] - L[i], sy = o[1] - L[i + 1], sz = o[2] - L[i + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) / det; if (t > 1e-5 && t < best) best = t;
      }
    }
    return best < far ? best : Infinity;
  };
}

/** [open to the sky, open downwards]: shares of a point's hemisphere (weighted as a matt surface sees it) that nothing covers, the ground being at y 0 */
export function seen(hit, p, n, rays = 64, seed = 0, off = .008) {
  const t = norm(cross(Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], n)), b = cross(n, t), o = p.map((v, i) => v + off * n[i]); let sky = 0, low = 0;
  for (let i = 0; i < rays; i++) {
    const r = Math.sqrt((i + .5) / rays), a = 2.399963 * i + seed, x = r * Math.cos(a), y = r * Math.sin(a), z = Math.sqrt(1 - r * r), d = [0, 1, 2].map((k) => x * t[k] + y * b[k] + z * n[k]);
    const h = hit(o, d, 2.5), g = d[1] < 0 ? -o[1] / d[1] : Infinity;
    if (h < Math.min(g, 2.5)) continue;
    if (d[1] >= 0) sky += 1; else low += Math.min(1, g / 2);                // the ground: darker the nearer it is
  }
  return [sky / rays, low / rays];
}
