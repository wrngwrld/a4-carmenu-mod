// Audi's paint triangles for a wider body: split only where the new shape bends. For every point it also keeps where on the
// old surface it came from (src), so that make_bumpers.mjs can store it without Audi's data.
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const ss = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/** headlights are in the paint's material: known by their place in the texture */
export const lampUV = (u, v) => { const a = ((u % 1) + 1) % 1 * 1500, b = (((1 - v) % 1) + 1) % 1 * 1500; return a > 795 && a < 1288 && b > 1025 && b < 1230; };

/** E: the mesh; push(x, y, z): how far a point moves outwards; tol: distance, deg: angle of the light direction; keep: how much of
 *  the old light direction stays at a point */
export function refine(E, push, tol, deg, keep = () => 0) {
  const PAINT = 336, list = E.subs.find((s) => s.mat === PAINT).indices, cache = new Map(), id = (p) => p.map((v) => v.toFixed(5)).join();
  const moveOut = (c) => {
    if (lampUV(...c.uv)) return { p: c.p, n: c.n };
    const s = Math.sign(c.p[2]), D = (q) => [q[0], q[1], q[2] + s * push(...q)], p = D(c.p);
    if (Math.abs(c.p[2]) < 0.55 || Math.abs(p[2] - c.p[2]) < 1e-7) return { p, n: c.n };
    const t1 = norm(cross(Math.abs(c.n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], c.n)), t2 = cross(c.n, t1), h = 1.5e-3;
    const at = (a, b) => D(c.p.map((v, i) => v + a * t1[i] + b * t2[i]));
    const n = norm(cross(sub(at(h, 0), at(-h, 0)), sub(at(0, h), at(0, -h)))), k = keep(...c.p);
    return { p, n: k ? norm(lerp(n, c.n, k)) : n };
  };
  const corner = (i) => {
    if (!cache.has(i)) {
      const n = [...E.normals.subarray(3 * i, 3 * i + 3)], p = [...E.positions.subarray(3 * i, 3 * i + 3)];
      const c = { p, f: p, n: Math.hypot(...n) > 0.5 ? norm(n) : [0, 0, 1], uv: [...E.uvs.subarray(2 * i, 2 * i + 2)] };
      c.o = moveOut(c); c.k = id(c.p); cache.set(i, c);
    }
    return cache.get(i);
  };
  let T = []; const rest = [], outer = new Set(), mids = new Map(), ek = (a, b) => [a.k, b.k].sort().join('|');
  for (let t = 0; t < list.length; t += 3) { const c = [0, 1, 2].map((j) => corner(list[t + j])); (c.every((q) => Math.abs(q.p[2]) > 0.9) && c.some((q) => push(...q.p) > 1e-4) ? T : rest).push(c); }
  for (const c of rest) for (let j = 0; j < 3; j++) outer.add(ek(c[j], c[(j + 1) % 3]));
  const mid = (a, b, soft) => {
    const k = (a.k < b.k ? [a, b] : [b, a]).map((q) => `${q.k}/${q.n.map((v) => v.toFixed(2))}/${q.uv.map((v) => v.toFixed(4))}`).join('|') + soft;
    if (mids.has(k)) return mids.get(k);
    const m = lerp(a.p, b.p, 0.5), on = (c) => { const d = dot(sub(m, c.p), c.n); return m.map((v, i) => v - d * c.n[i]); }, x = on(a), y = on(b);      // soft: a little out of the flat triangle, as the light directions say
    const c = { p: soft ? m.map((v, i) => 0.25 * v + 0.375 * (x[i] + y[i])) : m, f: lerp(a.f, b.f, 0.5), n: norm(a.n.map((v, i) => v + b.n[i])), uv: lerp(a.uv, b.uv, 0.5) };
    c.o = moveOut(c); c.k = id(c.p); mids.set(k, c); return c;
  };
  for (let round = 0; round < 9; round++) {
    const edges = new Map(), mark = new Map();
    for (const c of T) for (let j = 0; j < 3; j++) { const a = c[j], b = c[(j + 1) % 3], k = ek(a, b); if (!edges.has(k)) edges.set(k, []); edges.get(k).push(a.k < b.k ? [a, b] : [b, a]); }
    for (const [k, L] of edges) {
      const [a, b] = L[0], len = Math.hypot(...sub(a.p, b.p));
      if (outer.has(k) || len < 0.022) continue;
      const soft = L.length === 2 && [0, 1].every((e) => dot(L[0][e].n, L[1][e].n) > 0.995), m = mid(a, b, soft);
      const d = Math.hypot(...sub(lerp(a.o.p, b.o.p, 0.5), m.o.p)), an = Math.acos(Math.min(1, dot(norm(a.o.n.map((v, i) => v + b.o.n[i])), m.o.n))) * 57.3;
      if (d > tol || (an > deg * (Math.abs(m.p[2]) < 1.05 ? 1.6 : 1) && len > 0.034)) mark.set(k, soft);
    }
    if (!mark.size) break;
    T = T.flatMap((c) => {
      const e = [0, 1, 2].map((j) => { const k = ek(c[j], c[(j + 1) % 3]); return mark.has(k) ? mid(c[j], c[(j + 1) % 3], mark.get(k)) : null; }), n = e.filter(Boolean).length;
      if (!n) return [c];
      if (n === 3) return [[c[0], e[0], e[2]], [e[0], c[1], e[1]], [e[2], e[1], c[2]], [e[0], e[1], e[2]]];
      const r = n === 1 ? e.findIndex(Boolean) : (e.findIndex((x) => !x) + 1) % 3, [a, b, d] = [c[r], c[(r + 1) % 3], c[(r + 2) % 3]], [x, y] = [e[r], e[(r + 1) % 3]];
      return n === 1 ? [[a, x, d], [x, b, d]] : [[x, b, y], [a, x, y], [a, y, d]];
    });
  }
  const positions = [], normals = [], uvs = [], src = [], at = new Map();
  const add = (c, o = c.o) => {
    const k = id(o.p) + o.n.map((v) => v.toFixed(3)).join() + id(c.uv);
    if (!at.has(k)) { at.set(k, positions.length / 3); positions.push(...o.p); normals.push(...o.n); uvs.push(...c.uv); src.push(...c.f); }
    return at.get(k);
  };
  const subs = E.subs.map((s) => ({ mat: s.mat, indices: s.mat === PAINT ? [...T, ...rest].flat().map((c) => add(c))
    : Array.from(s.indices, (i) => { const c = corner(i); return add(c, s.mat === 339 && c.p[0] > 2 && c.p[1] > 1.1 ? c : c.o); }) }));
  return { positions, normals, uvs, src, subs };
}
