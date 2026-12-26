// Audi's body texture, cleaned for the paint. At the edges of its parts there are single black texels and frayed lines, the gaps between
// the panels are stairs and the areas are noisy: hardly seen on Audi's small silver car, but in a light or bright paint they are.
// Only where something is to be done is anything calculated: in the car this runs on a phone, without a compiler.

const cache = new WeakMap();           // what the texels are -> the last texture with them, and what came out
/** the texture (one byte per texel) with a clean body. region: what the texels are (build.js, atlasMasks), mask(own): 1 where the
 *  car's painted parts (true) or its others (false) have their picture; frayed: boxes with a broken line of Audi's to take out, in 1/1500; dark: boxes that Audi
 *  left dark, they go on as the body does to the right of them. Everything but the body stays as it is */
export function cleanBody(data, S, region, mask, frayed = [], dark = []) {
  const had = cache.get(region);
  if (had?.data === data) return had.out;
  const out = Uint8Array.from(data), body = [];
  if (had && sameBody(data, had, region, out)) { cache.set(region, { data, out }); return out; }
  for (let y = 1; y < S - 1; y++) for (let i = y * S + 1, end = y * S + S - 1; i < end; i++) if (region[i] === 1) body.push(i);
  for (const box of dark) {
    const [x0, y0, x1, y1] = box.map((v) => Math.round((v * S) / 1500));
    for (let y = y0; y <= y1; y++) for (let i = y * S + x0, right = y * S + x1 + 2; i < right; i++) if (region[i] === 1 && region[right] === 1) out[i] = out[right];
  }
  fill(out, S, region, frayed);
  edges(out, S, region, mask(true), mask(false), body);
  smoothen(out, S, region, body);
  gaps(out, S, region, body);
  cache.set(region, { data, out });
  return out;
}

/** other wheels: has the texture the same body as the last one? Then out gets that one's clean body */
function sameBody(data, had, region, out) {
  for (let i = 0; i < data.length; i++) if (region[i] === 1) { if (data[i] !== had.data[i]) { out.set(data); return false; } out[i] = had.out[i]; }
  return true;
}

/** takes thin dark lines out of these boxes: each texel becomes as bright as the brightest near it, then as dark as the darkest of those */
function fill(px, S, region, boxes) {
  const R = 4;
  for (const box of boxes) {
    const [x0, y0, x1, y1] = box.map((v) => Math.round((v * S) / 1500)), w = x1 - x0 + 1, h = y1 - y0 + 1;
    const step = (from, best, start) => {
      const to = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = start;
        for (let Y = Math.max(0, y - R); Y <= Math.min(h - 1, y + R); Y++) for (let X = Math.max(0, x - R); X <= Math.min(w - 1, x + R); X++) if (region[(y0 + Y) * S + x0 + X] === 1) v = best(v, from[Y * w + X]);
        to[y * w + x] = v;
      }
      return to;
    };
    const was = Uint8Array.from({ length: w * h }, (_, k) => px[(y0 + Math.floor(k / w)) * S + x0 + (k % w)]), now = step(step(was, Math.max, 0), Math.min, 255);
    for (let k = 0; k < w * h; k++) { const i = (y0 + Math.floor(k / w)) * S + x0 + (k % w); if (region[i] === 1) px[i] = now[k]; }
  }
}

/** the outermost texels of each part, and those just outside (the MMI mixes them in), take their brightness from further inside if theirs is darker,
 *  unless it is a panel gap */
function edges(px, S, region, painted, others, body) {
  const wide = S > 1500 ? 3 : 2, was = Uint8Array.from(px), known = new Uint8Array(S * S), inside = (i) => painted[i] && region[i] === 1;
  for (const i of body) known[i] = painted[i];
  const border = [];
  for (const i of body) {
    if (!painted[i] || (inside(i - 1) && inside(i + 1) && inside(i - S) && inside(i + S))) continue;
    border.push(i);
    const x = i % S, y = (i - x) / S;
    for (let Y = Math.max(0, y - wide + 1); Y < Math.min(S, y + wide); Y++) known.fill(0, Y * S + Math.max(0, x - wide + 1), Y * S + Math.min(S, x + wide));
  }
  // where another part follows (a window, cladding) Audi's soft step between the two stays: without it their edge is a saw
  const beside = new Uint8Array(S * S);
  for (const i of body) if (others[i - 1] || others[i + 1] || others[i - S] || others[i + S]) for (let d = -4 * S; d <= 4 * S; d += S) beside.fill(1, Math.max(0, i + d - 4), Math.max(0, i + d + 5));
  for (const i of body) if (beside[i]) known[i] = 1;
  // a narrow part (a lip, a bar) has no inside to take it from: it stays, too
  const deep = Uint8Array.from(known);
  for (const i of border) for (let d = -(wide + 2) * S; d <= (wide + 2) * S; d += S) deep.fill(0, Math.max(0, i + d - wide - 2), Math.max(0, i + d + wide + 3));
  const near = 2 * wide + 4, narrow = body.filter((i) => {
    if (!painted[i] || known[i]) return false;
    for (let dy = -near; dy <= near; dy += 2) for (let dx = -near; dx <= near; dx += 2) if (deep[i + dy * S + dx]) return false;
    return true;
  });
  for (const i of narrow) known[i] = 1;
  const outward = (known) => {                              // from the known texels outwards, one ring at a time
    let rim = body.filter((i) => !known[i]);
    for (let round = 0; round < 2 * wide + 4 && rim.length; round++) {
      const found = [], left = [];
      for (const i of rim) {
        let sum = 0, n = 0;
        for (const [d, w] of [[-1, 2], [1, 2], [-S, 2], [S, 2], [-S - 1, 1], [-S + 1, 1], [S - 1, 1], [S + 1, 1]]) if (known[i + d]) { sum += w * px[i + d]; n += w; }
        if (n) found.push(i, sum / n); else left.push(i);
      }
      for (let k = 0; k < found.length; k += 2) {
        const i = found[k], v = found[k + 1];
        px[i] = Math.round(!painted[i] || was[i] < 0.93 * v ? v : was[i]);
        known[i] = 1;
      }
      rim = left;
    }
  };
  const again = Uint8Array.from(known);
  outward(known);
  // a long, unbroken dark edge is a gap between two panels: that one stays, and what lies outside goes on from it
  const far = S > 1500 ? 24 : 14, dark = new Uint8Array(S * S), gap = [];
  for (const i of border) if ([0, -1, 1, -S, S].some((d) => painted[i + d] && region[i + d] === 1 && was[i + d] < 0.75 * px[i + d])) dark[i] = 1;
  const edge = new Uint8Array(S * S);
  for (const i of border) edge[i] = 1;
  for (const i of border) {
    if (!dark[i]) continue;
    const x = i % S, y = (i - x) / S;
    let all = 0, n = 0;
    for (let Y = Math.max(0, y - far); Y <= Math.min(S - 1, y + far); Y++) for (let j = Y * S + Math.max(0, x - far), end = Y * S + Math.min(S - 1, x + far); j <= end; j++) if (edge[j]) { all++; n += dark[j]; }
    if (n > 0.75 * all && n >= far) gap.push(i);
  }
  if (!gap.length) return;
  // its ends run into other edges, where fewer are dark: follow it up to there
  const seen = new Uint8Array(S * S);
  for (const i of gap) seen[i] = 1;
  for (let round = 0, rim = gap; round < far && rim.length; round++) {
    const next = [];
    for (const i of rim) for (let d = -S; d <= S; d += S) for (let j = i + d - 1; j <= i + d + 1; j++) if (dark[j] && !seen[j]) { seen[j] = 1; next.push(j); }
    gap.push(...next);
    rim = next;
  }
  for (const i of gap) for (let d = -wide * S; d <= wide * S; d += S) for (let j = i + d - wide; j <= i + d + wide; j++) if (region[j] === 1) { again[j] = painted[j]; if (painted[j]) px[j] = was[j]; }
  for (const i of body) if (known[i] && painted[i]) again[i] = 1;
  outward(again);
}

const LINE = 60, LONG = 6;            // from which change of brightness on it is a line; how far it is followed
/** each texel becomes the mean of its neighbours along the line it lies on: gaps become even and stay as narrow. Where there is
 *  no line, of the neighbours that are nearly as bright: the noise goes, the shading stays */
function smoothen(px, S, region, body) {
  const src = Uint8Array.from(px), strong = new Float32Array(S * S), near = new Uint8Array(S * S);
  for (const i of body) {
    if (region[i - 1] !== 1 || region[i + 1] !== 1 || region[i - S] !== 1 || region[i + S] !== 1) continue;
    const x = src[i + 1] - src[i - 1], y = src[i + S] - src[i - S];
    strong[i] = x * x + y * y;
    if (strong[i] > 2 * LINE) for (let d = -2 * S; d <= 2 * S; d += S) near.fill(1, Math.max(0, i + d - 2), i + d + 3);
  }
  // the line's direction (0: none) and how clearly it is one: across the strongest change around it
  const way = new Float32Array(S * S), clear = new Float32Array(S * S);
  for (const i of body) {
    if (!near[i]) continue;
    let a = 0, b = 0, c = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const j = i + dy * S + dx;
      if (!strong[j]) continue;
      const w = (3 - Math.abs(dx)) * (3 - Math.abs(dy)), x = src[j + 1] - src[j - 1], y = src[j + S] - src[j - S];
      a += w * x * x; b += w * y * y; c += w * x * y; n += w;
    }
    if (!n || a + b < LINE * n) continue;
    way[i] = 0.5 * Math.atan2(2 * c, a - b) + 4.5 * Math.PI;
    clear[i] = Math.min(1, Math.max(0, (Math.hypot(a - b, 2 * c) / (a + b) - 0.35) / 0.3));
  }
  const at = (x, y, own) => {
    const X = Math.floor(x), Y = Math.floor(y), i = Y * S + X;
    if (X < 0 || Y < 0 || X >= S - 1 || Y >= S - 1 || region[i] !== 1 || region[i + 1] !== 1 || region[i + S] !== 1 || region[i + S + 1] !== 1) return own;
    const u = x - X, v = y - Y;
    return (src[i] * (1 - u) + src[i + 1] * u) * (1 - v) + (src[i + S] * (1 - u) + src[i + S + 1] * u) * v;
  };
  for (const i of body) {
    if (!way[i]) continue;
    const x = i % S, y = (i - x) / S, own = src[i];
    let v = own, w = 1;
    for (const to of [1, -1]) {
      let X = x, Y = y, dx = Math.cos(way[i]) * to, dy = Math.sin(way[i]) * to;
      for (let k = 1; k <= LONG; k++) {
        X += dx; Y += dy;
        const j = Math.round(Y) * S + Math.round(X), g = 1 - k / (LONG + 1);
        v += g * at(X, Y, own); w += g;
        if (way[j]) {                                    // follow it round the corner
          const p = Math.cos(way[j]), q = Math.sin(way[j]), s = p * dx + q * dy < 0 ? -1 : 1;
          dx = p * s; dy = q * s;
        }
      }
    }
    px[i] = Math.round(own + (v / w - own) * clear[i]);
  }
  for (const d of [1, S]) {                              // first across, then down
    const from = Uint8Array.from(px);
    for (const i of body) {
      if (way[i]) continue;
      const own = from[i];
      let v = 2 * own, w = 2;
      for (let k = -3; k <= 3; k++) {
        const j = i + k * d;
        if (!k || region[j] !== 1) continue;
        const far = Math.abs(from[j] - own);
        if (far < 8) { v += from[j]; w++; }
      }
      px[i] = Math.round(v / w);
    }
  }
}

const FULL = 87;                      // from this brightness on the paint has its full colour (paintTable in build.js)
/** Audi's texture is brighter on some cars than on others: there the gaps between the panels are still so bright that the paint covers them.
 *  What is darker than its surroundings gets as dark as it is where the surroundings are just FULL. Wide shades stay as they are */
function gaps(px, S, region, body) {
  const R = Math.round(S / 170), N = S + 1, sum = new Float64Array(N * N), count = new Uint32Array(N * N);
  for (let y = 0; y < S; y++) for (let x = 0, v = 0, n = 0; x < S; x++) {
    const i = y * S + x, k = (y + 1) * N + x + 1;
    if (region[i] === 1) { v += px[i]; n++; }
    sum[k] = sum[k - N] + v; count[k] = count[k - N] + n;
  }
  for (const i of body) {
    const x = i % S, y = (i - x) / S, l = Math.max(0, x - R), r = Math.min(S, x + R + 1), t = Math.max(0, y - R) * N, b = Math.min(S, y + R + 1) * N;
    const around = (sum[b + r] - sum[b + l] - sum[t + r] + sum[t + l]) / (count[b + r] - count[b + l] - count[t + r] + count[t + l]);
    if (around <= FULL || px[i] >= 0.96 * around) continue;
    const much = Math.min(1, (0.96 - px[i] / around) / 0.08);
    px[i] = Math.round(px[i] * (1 + (FULL / around - 1) * much));
  }
}
