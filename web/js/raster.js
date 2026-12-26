// Small image helpers without canvas (so the build also runs in Node for tests). In the car they run on a phone without a compiler for
// JavaScript: what the browser does itself (indexOf, fill, set) is fast there, a step per pixel is not.

/** fill triangles into mask (Uint8Array w*h, value 1): pixel centres inside or on an edge */
export function fillTriangles(mask, w, h, tris) {
  // tris: Float64Array/Array of x0,y0,x1,y1,x2,y2 in pixels
  for (let i = 0; i < tris.length; i += 6) {
    const x0 = tris[i], y0 = tris[i + 1], x1 = tris[i + 2], y1 = tris[i + 3], x2 = tris[i + 4], y2 = tris[i + 5];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 0.5));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2) - 0.5));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
    if (Math.abs(area) < 1e-12) {           // degenerate: its pixels still count (as an outline would)
      for (const [x, y] of [[x0, y0], [x1, y1], [x2, y2]]) {
        const px = Math.floor(x), py = Math.floor(y);
        if (px >= 0 && py >= 0 && px < w && py < h) mask[py * w + px] = 1;
      }
      continue;
    }
    const s = area > 0 ? 1 : -1, l0 = Math.hypot(x2 - x1, y2 - y1), l1 = Math.hypot(x0 - x2, y0 - y2), l2 = Math.hypot(x1 - x0, y1 - y0);
    for (let py = minY; py <= maxY; py++) {
      const cy = py + 0.5;
      for (let px = minX, on = false; px <= maxX; px++) {
        const cx = px + 0.5;
        // half a pixel of tolerance along each edge, like a filled outline
        if (s * ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / l0 >= -0.5 && s * ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / l1 >= -0.5
          && s * ((x0 - cx) * (y1 - cy) - (x1 - cx) * (y0 - cy)) / l2 >= -0.5) { mask[py * w + px] = 1; on = true; } else if (on) break;
      }
    }
  }
  return mask;
}

/** where a mesh has its picture: a mask (S x S) of its triangles' texture coordinates; use(material, its three points): which of them */
export function uvMask({ subs, uvs }, S, use = () => true) {
  const tris = [];
  for (const { mat, indices } of subs) {
    for (let i = 0; i < indices.length; i += 3) {
      const v = [indices[i], indices[i + 1], indices[i + 2]];
      if (!use(mat, v)) continue;
      const u0 = Math.floor(Math.min(uvs[2 * v[0]], uvs[2 * v[1]], uvs[2 * v[2]])), v0 = Math.floor(Math.min(uvs[2 * v[0] + 1], uvs[2 * v[1] + 1], uvs[2 * v[2] + 1]));
      for (const k of v) tris.push((uvs[2 * k] - u0) * S, (1 - (uvs[2 * k + 1] - v0)) * S);
    }
  }
  return fillTriangles(new Uint8Array(S * S), S, S, tris);
}

/** a mask of 0 and 1 grown to all sides (PIL MaxFilter(k), k odd); of = 0: its holes grow instead */
export function maxFilter(mask, w, h, k, of = 1) {
  const r = (k - 1) >> 1, out = new Uint8Array(w * h).fill(1 - of);
  for (let a = mask.indexOf(of), b = 0; a >= 0;) {              // from run to run
    if (b <= a) { b = mask.indexOf(1 - of, a); if (b < 0) b = w * h; }
    const y = Math.floor(a / w), end = Math.min(b, (y + 1) * w), from = Math.max(0, a - y * w - r), to = Math.min(w, end - y * w + r);
    for (let Y = Math.max(0, y - r), last = Math.min(h - 1, y + r); Y <= last; Y++) out.fill(of, Y * w + from, Y * w + to);
    a = end < b ? end : b < w * h ? mask.indexOf(of, b) : -1;
  }
  return out;
}

/** rectangles (in 1/1500 of the image, like the Python build) as a mask */
export function boxMask(w, h, rects) {
  const m = new Uint8Array(w * h);
  for (const [a, b, c, d] of rects) {
    const x0 = Math.round(a * w / 1500), y0 = Math.round(b * h / 1500);
    const x1 = Math.min(w - 1, Math.round(c * w / 1500)), y1 = Math.min(h - 1, Math.round(d * h / 1500));
    for (let y = Math.max(0, y0); y <= y1; y++) m.fill(1, y * w + Math.max(0, x0), y * w + x1 + 1);
  }
  return m;
}

/** separable gaussian blur of a Float32Array (w*h), sigma in pixels */
export function gaussianBlur(src, w, h, sigma) {
  if (sigma <= 0) return Float32Array.from(src);
  const r = Math.ceil(sigma * 3);
  const k = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); sum += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let i = -r; i <= r; i++) a += k[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))];
      tmp[y * w + x] = a;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let i = -r; i <= r; i++) a += k[i + r] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x];
      out[y * w + x] = a;
    }
  }
  return out;
}

/** the part of a w x h picture that polyMask can touch: [left, top, right, bottom], the last two not included */
export function polyBox(w, h, polys, scale = 1 / 4, blur = 0.6) {
  const far = Math.ceil(blur * 3) + 1, box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of polys) for (const q of p) for (const a of [0, 1]) { box[a] = Math.min(box[a], q[a] * scale); box[a + 2] = Math.max(box[a + 2], q[a] * scale); }
  return [0, 1, 2, 3].map((k) => { const size = k % 2 ? h : w; return Math.max(0, Math.min(size, k < 2 ? Math.floor(box[k]) - far : Math.ceil(box[k]) + far)); });
}

/** soft polygon mask (0..1 floats): drawn 4x larger, averaged down, then blurred (as the Python build). Only where the polygons are */
export function polyMask(w, h, polys, scale = 1 / 4, blur = 0.6) {
  const k = 4, all = new Float32Array(w * h), [x0, y0, x1, y1] = polyBox(w, h, polys, scale, blur), nx = x1 - x0, ny = y1 - y0, W = nx * k, H = ny * k;
  if (nx <= 0 || ny <= 0) return all;
  const big = new Uint8Array(W * H);
  for (const p of polys) {
    const pts = p.map(([x, y]) => [x * scale * k, y * scale * k]);
    // scanline, even-odd
    for (let py = 0; py < H; py++) {
      const cy = y0 * k + py + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + (cy - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const from = Math.max(0, Math.ceil(xs[i] - 0.5) - x0 * k), to = Math.min(W - 1, Math.floor(xs[i + 1] - 0.5) - x0 * k);
        if (to >= from) big.fill(1, py * W + from, py * W + to + 1);
      }
    }
  }
  const part = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      let s = 0;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += big[(y * k + j) * W + x * k + i];
      part[y * nx + x] = s / (k * k);
    }
  }
  const soft = gaussianBlur(part, nx, ny, blur);
  for (let y = 0; y < ny; y++) all.set(soft.subarray(y * nx, (y + 1) * nx), (y0 + y) * w + x0);
  return all;
}

/** the first channel of a picture */
export const greyOf = ({ width, height, channels, data }) => Uint8Array.from({ length: width * height }, (_, i) => data[i * channels]);
export const smooth = (t) => t * t * (3 - 2 * t);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
