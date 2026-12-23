// The boot animation in the chosen look. Audi's animation (.canim) is a zlib-packed list of drawing commands and six
// RGBA pictures; the car's picture is recoloured and lowered, everything else stays. The format was worked out by
// HightowerxXXx (https://github.com/HightowerxXXx/MHI2Q_Startanimation, MIT).
import { unzlibSync, zlibSync } from '../vendor/fflate.js';
import { NATIVE, zlibNative } from './png.js';
import { clamp01, gaussianBlur, polyMask } from './raster.js';

/** the two letterings; model.boot has the names of the car's two animations. Both are needed: each shows the floor that
 *  the car hides in the other. */
export const BOOT = {
  a4: { label: 'A4', dx: 0 },
  quattro: { label: 'A4 quattro', dx: -71 },     // the same car, further left
};

const W = 1024, H = 480, SHADE = 0, CAR = 1, GLOW = 5;      // picture numbers: the dark car at the start, car with floor, light around the lamps
const ARGS = { 17: 5, 204: 1, 201: 1, 162: 1, 161: 1, 228: 1, 202: 1, 205: 1 };      // numbers after a command

export const readAnimation = (bytes) => parseAnimation(unzlibSync(bytes));
/** raw: the unpacked animation */
export function parseAnimation(raw) {
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (String.fromCharCode(...raw.subarray(0, 5)) !== 'ANIM1') throw new Error('not a boot animation');
  const cmds = [], images = [];
  for (let i = 24, op = 0; op !== 228;) {
    op = dv.getUint32(i, true);
    const args = Array.from({ length: ARGS[op] || 0 }, (_, k) => dv.getUint32(i + 4 + 4 * k, true));
    cmds.push({ op, at: i, args });
    i += 4 + 4 * args.length;
    if (op === 228) for (const c of cmds) if (c.op === 17) images.push({ w: c.args[1], h: c.args[2], off: i + 4 + c.args[4] });
  }
  return { raw, dv, cmds, images: images.map((m) => ({ ...m, data: raw.subarray(m.off, m.off + 4 * m.w * m.h) })) };
}

// outlines in the A4's picture, drawn at twice its size: the left half mirrored at x = 462
const mir = (p) => p.map(([x, y]) => [924 - x, y]);
const both = (p) => [p, mir(p)];
const HALF = [[462, 56], [300, 60], [262, 56], [245, 75], [225, 110], [185, 190], [150, 262], [143, 225], [135, 206], [100, 205],
  [74, 225], [72, 245], [88, 257], [128, 262], [140, 268], [112, 305], [86, 352], [60, 385], [52, 470], [62, 560], [66, 645],
  [140, 668], [230, 676], [290, 681], [462, 681]];
const AREAS = {
  car: [[[...HALF, ...mir(HALF).reverse()]], 0.5],
  glass: [[[[250, 108], [462, 104], [674, 108], [745, 262], [462, 268], [180, 262]]], 0.7],
  roof: [[[[268, 66], [656, 66], [684, 106], [240, 106]]], 0.7],
  grille: [[[[270, 442], [654, 442], [686, 492], [640, 632], [626, 672], [298, 672], [286, 632], [238, 492]]], 0.7],
  lamps: [both([[88, 392], [128, 396], [272, 440], [236, 474], [130, 486], [82, 466]]), 0.7],
  fog: [both([[88, 560], [205, 580], [236, 644], [120, 640], [78, 612]]), 0.7],
  tyres: [both([[56, 560], [180, 560], [180, 700], [165, 712], [75, 712], [58, 690]]), 1],
  under: [[[[100, 640], [824, 640], [850, 712], [74, 712]]], 7],
};
const X0 = 88, Y0 = 56, CW = 492, CH = 366;                 // the part of the picture with the car
let cached = null;
function areas() {
  if (cached) return cached;
  cached = {};
  for (const [k, [polys, blur]] of Object.entries(AREAS)) {
    cached[k] = polyMask(CW, CH, polys.map((p) => p.map(([x, y]) => [x / 2 + 102 - X0, y / 2 + 50 - Y0])), 1, blur);
  }
  return cached;
}

/** the floor without a car, 0..1: right of the quattro's car it is free, the left side is its mirror image */
function emptyFloor(quattro) {
  const q = quattro.images[CAR].data, at = (x, y) => q[4 * (y * W + x)] / 255;
  return (x, y) => { const m = clamp01((x - 470) / 42); return at(W - 1 - x, y) * (1 - m) + at(x, y) * m; };
}

const rowsDown = (opts) => Math.round(Math.max(0, Math.min(11, opts.lowerCm)));

/** Audi's silver (0..1, grey) -> the paint. Black keeps only the light on the panels; white is lifted, or it would look
 *  like the silver that it is made from. */
function paintOf(hex) {
  const n = parseInt(hex.slice(1), 16), rgb = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255), c = rgb.map((v) => v / 0.68);
  const light = Math.min(1, 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]), least = Math.min(...rgb);
  const white = clamp01((least - 0.75) / 0.15);
  /** v: Audi's picture, even: the same without its grain, which would show when lifted */
  return (v, ch, even) => {
    const p = v * (0.07 + 0.93 * Math.min(1.35, c[ch])) + 0.5 * (1 - light) * Math.pow(Math.max(0, v - 0.17), 1.2);
    return p + white * (rgb[ch] * Math.min(1.08, 1.28 * Math.pow(even, 0.58)) * clamp01(even / 0.1) - p);
  };
}

/** the animation in this look. files: {name: bytes} with both of Audi's; returns what readAnimation returns */
export function bootLook(files, model, which, opts) {
  const { dx } = BOOT[which], anim = readAnimation(files[model.boot[which]]);
  if (anim.images.length !== 6 || anim.images[CAR].w !== W || anim.images[CAR].h !== H) throw new Error('unexpected boot animation');
  const floor = emptyFloor(readAnimation(files[model.boot.quattro]));
  const m = areas(), down = rowsDown(opts), paint = paintOf(opts.paint), px = anim.images[CAR].data;
  const src = Uint8Array.from(px), tint = clamp01(1 - (opts.windowTint - 0.6) * 1.8), shade = 0.55 * down / 11;
  const grain = Float32Array.from({ length: CW * CH }, (_, i) => src[4 * ((Y0 + Math.floor(i / CW)) * W + X0 + dx + (i % CW))] / 255), soft = gaussianBlur(grain, CW, CH, 2.5);
  const even = grain.map((v, i) => { const d = v - soft[i]; return soft[i] + Math.sign(d) * Math.max(0, Math.abs(d) - 0.02); });
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const i = y * CW + x, X = X0 + dx + x, Y = Y0 + y, o = 4 * (Y * W + X);
      const above = y >= down ? i - down * CW : -1;           // the body comes from further up
      const c = above >= 0 ? m.car[above] : 0, v = above >= 0 ? src[o - 4 * W * down] / 255 : 0;
      const own = src[o] / 255, ty = m.tyres[i], f = floor(X, Y);
      const ground = (f * (1 - ty) + own * ty) * (1 - shade * m.under[i]);
      for (let ch = 0; ch < 3; ch++) {
        let p = 0;
        if (c > 0) {
          const mix = (a, b, k) => a * (1 - k) + b * k;
          p = mix(paint(v, ch, even[above]), opts.blackOptic ? v * 0.55 : v, m.roof[above]);
          p = mix(p, v * tint, m.glass[above]);
          p = mix(p, opts.blackOptic ? v * 0.25 : v, m.fog[above]);
          p = mix(p, v, m.lamps[above]);
          p = mix(p, opts.blackOptic ? 0.08 * v + 0.26 * Math.max(0, v - 0.3) : v, m.grille[above]);
        }
        px[o + ch] = Math.round(255 * clamp01(ground * (1 - c) + p * c));
      }
    }
  }
  if (down) lowerLights(anim, down);
  return anim;
}

/** the dark outline, the lamps' two pictures and the light around them follow the body */
function lowerLights(anim, down) {
  const { cmds, dv } = anim;
  for (const { data, w, h } of [anim.images[SHADE], anim.images[GLOW]]) {
    const was = Uint8Array.from(data), row = 4 * w;
    for (let y = 0; y < h; y++) { const from = Math.max(0, y - down); data.set(was.subarray(row * from, row * (from + 1)), row * y); }
  }
  let moved = 0;
  cmds.forEach((c, j) => {                                    // "y x layer position": layers 11 and 12
    const [y, x, layer] = cmds.slice(j - 3, j);
    if (c.op !== 3 || layer?.op !== 201 || ![11, 12].includes(layer.args[0]) || y.op !== 162 || x.op !== 162) return;
    dv.setFloat32(y.at + 4, dv.getFloat32(y.at + 4, true) + down, true); moved++;
  });
  if (moved !== 2) throw new Error('boot animation: lamps not found');
}

export const packAnimation = async (anim) => (NATIVE ? zlibNative(anim.raw) : zlibSync(anim.raw, { level: 9 }));

/** for the preview: pictures in drawing order with their centre, and how visible each is at a time (ms) */
export function bootFrames(anim) {
  const f = (c) => (c.op === 162 ? anim.dv.getFloat32(c.at + 4, true) : c.args[0]);
  const layers = {}, order = [];
  let time = 0, stack = [];
  for (const c of anim.cmds) {
    if (c.op === 161 || c.op === 162 || c.op === 201) stack.push(c);
    else if (c.op === 165) stack = [];
    else if ([1, 3, 6, 10, 15].includes(c.op)) {
      const n = stack.filter((s) => s.op !== 201).map(f), id = stack.find((s) => s.op === 201)?.args[0];
      const l = id === undefined ? null : (layers[id] ||= { img: anim.images[id - 8], fades: [] });
      if (c.op === 15) time += n[0];
      else if (c.op === 1) order.push(l);
      else if (c.op === 3) [l.y, l.x] = n;
      else if (c.op === 6) l.fades.push([time, 0, n[0] / 100]);
      else l.fades.push([time, n[0], n[1] / 100]);
      stack = [];
    } else if (c.op !== 230) stack = [];
  }
  const alpha = (fades, t) => {
    let v = 0;
    fades.forEach(([at, dur, to], k) => {
      if (t < at) return;
      const from = k ? alpha(fades.slice(0, k), at) : 0;
      v = dur ? from + (to - from) * Math.min(1, (t - at) / dur) : to;
    });
    return v;
  };
  return { order, duration: time, alpha: (l, t) => clamp01(alpha(l.fades, t)) };
}
