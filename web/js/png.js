// PNG reading and writing for the in-place edits: 8-bit, not interlaced, grey (0), RGB (2), grey+alpha (4)
// or RGBA (6). A new PNG must have the same header (IHDR) and exactly the byte length of the old one: it is
// written as small as possible and filled up with a private chunk that every reader skips ('paDd').
import { zlibSync, unzlibSync } from '../vendor/fflate.js';

const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };

const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[n] = c >>> 0;
}
function crc32(bytes, start = 0, end = bytes.length) {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** length of the PNG that starts at `off` (up to and including IEND) */
export function pngLength(buf, off) {
  let o = off + 8;
  const dv = new DataView(buf.buffer, buf.byteOffset);
  for (;;) {
    const len = dv.getUint32(o);
    const type = String.fromCharCode(buf[o + 4], buf[o + 5], buf[o + 6], buf[o + 7]);
    o += 12 + len;
    if (type === 'IEND') return o - off;
    if (o > buf.length) throw new Error('PNG without IEND');
  }
}

/** {width, height, channels, colorType, data: Uint8Array (rows, no filter bytes)} */
export function decodePng(png) {
  for (let i = 0; i < 8; i++) if (png[i] !== SIG[i]) throw new Error('not a PNG');
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let o = 8, width, height, colorType;
  const idat = [];
  for (;;) {
    const len = dv.getUint32(o);
    const type = String.fromCharCode(png[o + 4], png[o + 5], png[o + 6], png[o + 7]);
    const body = png.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      width = dv.getUint32(o + 8); height = dv.getUint32(o + 12);
      const depth = body[8]; colorType = body[9];
      if (depth !== 8 || !(colorType in CHANNELS) || body[12] !== 0) throw new Error('unsupported PNG format');
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  const all = new Uint8Array(idat.reduce((n, b) => n + b.length, 0));
  let p = 0;
  for (const b of idat) { all.set(b, p); p += b.length; }
  const raw = unzlibSync(all);
  const ch = CHANNELS[colorType], stride = width * ch;
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? out[dst + x - ch] : 0;
      const b = y > 0 ? out[dst - stride + x] : 0;
      const c = x >= ch && y > 0 ? out[dst - stride + x - ch] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[dst + x] = v & 0xff;
    }
  }
  return { width, height, channels: ch, colorType, data: out };
}

function filterRows(img, mode) {
  const { width, height, channels: ch, data } = img;
  const stride = width * ch;
  const out = new Uint8Array((stride + 1) * height);
  const line = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    let best = -1, bestSum = Infinity;
    for (const f of mode === 'adaptive' ? [0, 1, 2, 3, 4] : [mode]) {
      let sum = 0;
      for (let x = 0; x < stride; x++) {
        const v = data[row + x];
        const a = x >= ch ? data[row + x - ch] : 0;
        const b = y > 0 ? data[row - stride + x] : 0;
        const c = x >= ch && y > 0 ? data[row - stride + x - ch] : 0;
        let p = 0;
        if (f === 1) p = a;
        else if (f === 2) p = b;
        else if (f === 3) p = (a + b) >> 1;
        else if (f === 4) {
          const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
          p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        const r = (v - p) & 0xff;
        line[x] = r;
        sum += r < 128 ? r : 256 - r;
        if (sum >= bestSum) break;
      }
      if (sum < bestSum) { bestSum = sum; best = f; }
    }
    // write the chosen filter (recomputed: `line` holds the last tried one)
    out[y * (stride + 1)] = best;
    for (let x = 0; x < stride; x++) {
      const v = data[row + x];
      const a = x >= ch ? data[row + x - ch] : 0;
      const b = y > 0 ? data[row - stride + x] : 0;
      const c = x >= ch && y > 0 ? data[row - stride + x - ch] : 0;
      let p = 0;
      if (best === 1) p = a;
      else if (best === 2) p = b;
      else if (best === 3) p = (a + b) >> 1;
      else if (best === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * (stride + 1) + 1 + x] = (v - p) & 0xff;
    }
  }
  return out;
}

function chunk(type, body) {
  const out = new Uint8Array(12 + body.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  dv.setUint32(8 + body.length, crc32(out, 4, 8 + body.length));
  return out;
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** start of a PNG (signature and IHDR) with the size of `png`, but RGB */
export function colourHeader(png) {
  const body = Uint8Array.from(png.subarray(16, 29));
  body[9] = 2;
  return concat([Uint8Array.from(SIG), chunk('IHDR', body)]);
}

const MODES = ['adaptive', 1, 4, 0, 2];      // the likeliest to fit first
/** PNG of `img` with the IHDR of `header` (an existing PNG): the smallest this encoder can make, or with `room` the
 *  first one of at most `room` bytes (much faster), null if there is none */
export function encodePng(img, header, room = 0) {
  const ihdr = header.subarray(8, 33), frame = 8 + 25 + 12 + 12;           // signature, IHDR, IDAT's frame, IEND
  let best = null;
  for (const mode of MODES) {
    const z = zlibSync(filterRows(img, mode), { level: 9, mem: 12 });
    if (!best || z.length < best.length) best = z;
    if (img.data.length < 4096 || (room && best.length + frame <= room - 12)) break;
    // the other modes save at most 1 % on the big textures (measured: 0.6) and 10 % on the smaller pictures
    if (room && best.length + frame > room * (img.width >= 2048 ? 1.015 : 1.12)) break;
  }
  if (room && best.length + frame > room) return null;
  return concat([Uint8Array.from(SIG), ihdr, chunk('IDAT', best), chunk('IEND', new Uint8Array(0))]);
}

/** PNG of exactly `length` bytes, or null if it does not fit */
export function encodePngExact(img, header, length) {
  const png = encodePng(img, header, length);
  if (!png) return null;
  const room = length - png.length;
  if (room < 0 || (room > 0 && room < 12)) return null;
  if (room === 0) return png;
  const iend = png.subarray(png.length - 12);
  return concat([png.subarray(0, png.length - 12), chunk('paDd', new Uint8Array(room - 12)), iend]);
}
