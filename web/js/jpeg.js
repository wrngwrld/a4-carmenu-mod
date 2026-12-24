// A small reader for baseline JPEG pictures (one of the Q2's textures is one): enough for the 3D view, where the browser's own
// reader cannot be used (the worker and the tests need the pixels at once).
const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36,
  29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const COS = Array.from({ length: 8 }, (_, x) => Array.from({ length: 8 }, (_, u) => Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u ? 0.5 : Math.SQRT1_2 / 2)));

export const isJpeg = (b, at = 0) => b[at] === 0xff && b[at + 1] === 0xd8;

/** {width, height, channels: 3, data} */
export function decodeJpeg(b) {
  const u16 = (i) => (b[i] << 8) | b[i + 1], quant = [], huff = {}, comps = [];
  let i = 2, width = 0, height = 0, every = 0, adobe = 1, scan = [];
  for (;;) {
    while (b[i] === 0xff && b[i + 1] === 0xff) i++;
    const kind = b[i + 1], end = i + 2 + u16(i + 2);
    let p = i + 4;
    if (b[i] !== 0xff) throw new Error('JPEG not understood');
    if (kind === 0xdb) while (p < end) { const id = b[p++], wide = id >> 4; quant[id & 15] = Array.from({ length: 64 }, () => { const v = wide ? u16(p) : b[p]; p += wide ? 2 : 1; return v; }); }
    else if (kind === 0xc4) {
      while (p < end) {
        const id = b[p++], counts = b.subarray(p, p + 16), table = new Map();
        p += 16;
        for (let len = 1, code = 0; len <= 16; len++, code <<= 1) for (let n = counts[len - 1]; n--;) table.set((len << 16) | code++, b[p++]);
        huff[id] = table;
      }
    } else if (kind === 0xc0 || kind === 0xc1) {
      height = u16(p + 1); width = u16(p + 3);
      for (let c = 0; c < b[p + 5]; c++) comps.push({ id: b[p + 6 + 3 * c], h: b[p + 7 + 3 * c] >> 4, v: b[p + 7 + 3 * c] & 15, q: b[p + 8 + 3 * c] });
    } else if (kind > 0xc1 && kind < 0xd0) throw new Error('only baseline JPEG');
    else if (kind === 0xdd) every = u16(p);
    else if (kind === 0xee && String.fromCharCode(...b.subarray(p, p + 5)) === 'Adobe') adobe = b[p + 11];
    else if (kind === 0xda) {
      scan = Array.from({ length: b[p] }, (_, c) => { const o = comps.find((q) => q.id === b[p + 1 + 2 * c]), t = b[p + 2 + 2 * c]; return Object.assign(o, { dc: huff[t >> 4], ac: huff[16 | (t & 15)], last: 0 }); });
      i = end;
      break;
    }
    i = end;
  }
  let bits = 0, have = 0;
  const bit = () => {
    if (!have) { bits = b[i++]; have = 8; if (bits === 0xff) { if (b[i] === 0) i++; else { i--; bits = 0; } } }
    return (bits >> --have) & 1;
  };
  const read = (n) => { let v = 0; for (let k = 0; k < n; k++) v = (v << 1) | bit(); return v; };
  const signed = (n) => { if (!n) return 0; const v = read(n); return v < 1 << (n - 1) ? v - (1 << n) + 1 : v; };
  const symbol = (t) => { for (let len = 1, code = 0; len <= 16; len++) { code = (code << 1) | bit(); const v = t.get((len << 16) | code); if (v !== undefined) return v; } throw new Error('JPEG damaged'); };
  const H = Math.max(...comps.map((c) => c.h)), V = Math.max(...comps.map((c) => c.v)), across = Math.ceil(width / (8 * H)), down = Math.ceil(height / (8 * V));
  for (const c of comps) { c.w = across * c.h * 8; c.px = new Uint8Array(c.w * down * c.v * 8); }
  const f = new Float32Array(64), t = new Float32Array(64);
  const block = (c, x0, y0) => {
    const q = quant[c.q];
    f.fill(0);
    c.last += signed(symbol(c.dc)); f[0] = c.last * q[0];
    for (let k = 1; k < 64; k++) { const s = symbol(c.ac), n = s & 15; if (!n) { if (s !== 0xf0) break; k += 15; continue; } k += s >> 4; f[ZIGZAG[k]] = signed(n) * q[k]; }
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { let v = 0; for (let u = 0; u < 8; u++) v += COS[x][u] * f[8 * y + u]; t[8 * y + x] = v; }
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { let v = 0; for (let u = 0; u < 8; u++) v += COS[y][u] * t[8 * u + x]; c.px[(y0 + y) * c.w + x0 + x] = Math.max(0, Math.min(255, Math.round(v + 128))); }
  };
  for (let m = 0; m < across * down; m++) {
    if (every && m && m % every === 0) { have = 0; while (!(b[i] === 0xff && b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7)) i++; i += 2; for (const c of comps) c.last = 0; }
    for (const c of scan) for (let y = 0; y < c.v; y++) for (let x = 0; x < c.h; x++) block(c, ((m % across) * c.h + x) * 8, (Math.floor(m / across) * c.v + y) * 8);
  }
  const data = new Uint8Array(3 * width * height), clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [Y, B, R] = comps.map((c) => c.px[Math.floor((y * c.v) / V) * c.w + Math.floor((x * c.h) / H)]), o = 3 * (y * width + x);
      if (B === undefined) data.fill(Y, o, o + 3);
      else if (!adobe) data.set([Y, B, R], o);
      else data.set([clamp(Y + 1.402 * (R - 128)), clamp(Y - 0.344136 * (B - 128) - 0.714136 * (R - 128)), clamp(Y + 1.772 * (B - 128))], o);
    }
  }
  return { width, height, channels: 3, data };
}
