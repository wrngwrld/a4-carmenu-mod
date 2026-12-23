// SHA-256 in plain JavaScript: browsers have their own only on https pages, and the MMI's page (wifi_card/) is http.
const K = new Uint32Array(64), H0 = new Uint32Array(8);
{
  const frac = (x) => Math.floor((x - Math.floor(x)) * 2 ** 32);
  let n = 0;
  for (let p = 2; n < 64; p++) {
    let prime = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (n < 8) H0[n] = frac(Math.sqrt(p));
    K[n++] = frac(Math.cbrt(p));
  }
}

/** hex SHA-256 of a Uint8Array */
export function sha256js(bytes) {
  const h = Uint32Array.from(H0), w = new Uint32Array(64), full = bytes.length >> 6;
  const tail = new Uint8Array(((bytes.length & 63) < 56 ? 1 : 2) * 64);
  tail.set(bytes.subarray(full * 64));
  tail[bytes.length & 63] = 0x80;
  const tv = new DataView(tail.buffer);
  tv.setUint32(tail.length - 8, Math.floor(bytes.length / 2 ** 29));
  tv.setUint32(tail.length - 4, (bytes.length << 3) >>> 0);
  const block = (b, o) => {
    for (let i = 0; i < 16; i++, o += 4) w[i] = (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      w[i] = w[i - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) + w[i - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10));
    }
    let [A, B, C, D, E, F, G, H] = h;
    for (let i = 0; i < 64; i++) {
      const t = (H + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) + ((E & F) ^ (~E & G)) + K[i] + w[i]) | 0;
      const u = (((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + ((A & B) ^ (A & C) ^ (B & C))) | 0;
      H = G; G = F; F = E; E = (D + t) | 0; D = C; C = B; B = A; A = (t + u) | 0;
    }
    [A, B, C, D, E, F, G, H].forEach((v, i) => { h[i] += v; });
  };
  for (let i = 0; i < full; i++) block(bytes, i * 64);
  for (let i = 0; i < tail.length; i += 64) block(tail, i);
  return Array.from(h, (v) => v.toString(16).padStart(8, '0')).join('');
}
