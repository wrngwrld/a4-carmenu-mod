// Small image helpers without canvas (so the build also runs in Node for tests).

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
    const s = area > 0 ? 1 : -1;
    for (let py = minY; py <= maxY; py++) {
      const cy = py + 0.5;
      for (let px = minX; px <= maxX; px++) {
        const cx = px + 0.5;
        // half a pixel of tolerance along each edge, like a filled outline
        const e0 = s * ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / Math.hypot(x2 - x1, y2 - y1);
        const e1 = s * ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / Math.hypot(x0 - x2, y0 - y2);
        const e2 = s * ((x0 - cx) * (y1 - cy) - (x1 - cx) * (y0 - cy)) / Math.hypot(x1 - x0, y1 - y0);
        if (e0 >= -0.5 && e1 >= -0.5 && e2 >= -0.5) mask[py * w + px] = 1;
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

/** square dilation (PIL MaxFilter(k)), k odd */
export function maxFilter(mask, w, h, k) {
  const r = (k - 1) >> 1;
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let d = -r; d <= r && !m; d++) { const xx = x + d; if (xx >= 0 && xx < w) m = mask[y * w + xx]; }
      tmp[y * w + x] = m;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let d = -r; d <= r && !m; d++) { const yy = y + d; if (yy >= 0 && yy < h) m = tmp[yy * w + x]; }
      out[y * w + x] = m;
    }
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

/** soft polygon mask (0..1 floats): drawn 4x larger, averaged down, then blurred (as the Python build) */
export function polyMask(w, h, polys, scale = 1 / 4, blur = 0.6) {
  const k = 4, W = w * k, H = h * k;
  const big = new Uint8Array(W * H);
  for (const p of polys) {
    const pts = p.map(([x, y]) => [x * scale * k, y * scale * k]);
    // scanline, even-odd
    for (let py = 0; py < H; py++) {
      const cy = py + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + (cy - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = Math.max(0, Math.ceil(xs[i] - 0.5)), x1 = Math.min(W - 1, Math.floor(xs[i + 1] - 0.5));
        if (x1 >= x0) big.fill(1, py * W + x0, py * W + x1 + 1);
      }
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += big[(y * k + j) * W + x * k + i];
      out[y * w + x] = s / (k * k);
    }
  }
  return gaussianBlur(out, w, h, blur);
}

/** the first channel of a picture */
export const greyOf = ({ width, height, channels, data }) => Uint8Array.from({ length: width * height }, (_, i) => data[i * channels]);
export const smooth = (t) => t * t * (3 - 2 * t);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
