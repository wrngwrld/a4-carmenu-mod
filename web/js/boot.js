// The boot animation in the chosen look. Audi's animation (.canim) is a zlib-packed list of drawing commands and six
// RGBA pictures; the car in it is drawn anew from the MMI's 3D model (carpics.js), the floor and the rest stay. The format was worked out by
// HightowerxXXx (https://github.com/HightowerxXXx/MHI2Q_Startanimation, MIT).
import { unzlibSync, zlibSync } from '../vendor/fflate.js';
import { NATIVE, zlibNative } from './png.js';
import { clamp01, polyMask } from './raster.js';

/** the two letterings; model.boot has the names of the car's animations (some cars only have the quattro's), model.bootLabels
 *  what they are called on other cars. The quattro's is always needed: it shows the floor that the car hides in the other. */
export const BOOT = {
  a4: { label: 'A4', dx: 0 },
  quattro: { label: 'A4 quattro', dx: -71 },     // the same car, further left
};

const W = 1024, H = 480, HORIZON = 66, SHADE = 0, CAR = 1, GLOW = 5;      // picture numbers: the dark car at the start, car with floor, light around the lamps
const ARGS = { 17: 5, 204: 1, 201: 1, 162: 1, 161: 1, 228: 1, 202: 1, 205: 1 };      // numbers after a command

const unpacked = new WeakMap();        // the originals, unpacked once
export function readAnimation(bytes) {
  if (!unpacked.has(bytes)) unpacked.set(bytes, unzlibSync(bytes));
  const raw = unpacked.get(bytes).slice();
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (String.fromCharCode(...raw.subarray(0, 5)) !== 'ANIM1') throw new Error('not a boot animation');
  const cmds = [], images = [];
  for (let i = 24, op = 0; op !== 228;) {
    op = dv.getUint32(i, true);
    const args = Array.from({ length: ARGS[op] || 0 }, (_, k) => dv.getUint32(i + 4 + 4 * k, true));
    cmds.push({ op, at: i, args });
    i += 4 + 4 * args.length;
    if (op === 228) for (const c of cmds) if (c.op === 17) images.push({ w: c.args[1], h: c.args[2], ch: c.args[3], off: i + 4 + c.args[4] });
  }
  // some pictures have no alpha (three bytes a pixel): these are read into a copy, and written back by store()
  const rgba = (m) => { const o = new Uint8Array(4 * m.w * m.h).fill(255); for (let p = 0; p < m.w * m.h; p++) for (let c = 0; c < 3; c++) o[4 * p + c] = raw[m.off + 3 * p + c]; return o; };
  return { raw, dv, cmds, images: images.map((m) => ({ ...m, data: m.ch === 3 ? rgba(m) : raw.subarray(m.off, m.off + 4 * m.w * m.h) })) };
}

const BOX = { x: 88, y: 56, w: 492, h: 366 };                // the part of the picture with the car as Audi has it (model.views.boot); the Q models are higher (model.bootBox)
const SHADOW = [[60, 318], [432, 318], [440, 352], [52, 352]];         // on the floor under the car
/** Audi's scene is at night: the light is on the front, around the lamps, and fades towards the roof. y: 0 (roof) .. 1 */
const night = (v, y) => (0.3 + 0.65 * Math.exp(-(((y - 0.58) / (y < 0.58 ? 0.2 : 0.62)) ** 2))) * Math.pow(v, 0.94);
const DOWN = 161;                                           // rows per mesh unit that the front moves down when lowered

/** the floor without a car, 0..1: right of the quattro's car it is free, the left side is its mirror image */
function emptyFloor(quattro) {
  const q = quattro.images[CAR].data, at = (x, y) => q[4 * (y * W + x)] / 255;
  return (x, y) => { const m = clamp01((x - 470) / 42); return at(W - 1 - x, y) * (1 - m) + at(x, y) * m; };
}

/** the animation in this look. files: {name: bytes} with both of Audi's; camera: see carpics.js; light: coloured light on
 *  the scene (sceneLight in build.js) or null; returns what readAnimation returns */
export function bootLook(files, model, which, camera, light = null) {
  const dx = model.bootDx?.[which] ?? BOOT[which].dx, { x: X0, y: Y0, w: CW, h: HIGH } = model.bootBox || BOX, CH = H - Y0, anim = readAnimation(files[model.boot[which]]);
  if (anim.images.length !== 6 || anim.images[CAR].w !== W || anim.images[CAR].h !== H) throw new Error('unexpected boot animation');
  const floor = emptyFloor(readAnimation(files[model.boot.quattro])), px = anim.images[CAR].data;
  const lit = Array.from({ length: H }, (_, y) => (light ? light(y - HORIZON) : [1, 1, 1]));
  if (light) for (let o = 0; o < px.length; o++) if (o % 4 < 3) px[o] = Math.min(255, Math.round(px[o] * lit[Math.floor(o / (4 * W))][o % 4]));
  // drawn down to the picture's edge: a very low car reaches below the box
  const { data } = camera.view('boot', CW, CH), shadow = polyMask(CW, CH, [SHADOW], 1, 8);
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const i = y * CW + x, X = X0 + dx + x, Y = Y0 + y, o = 4 * (Y * W + X), ground = floor(X, Y) * (1 - 0.8 * shadow[i]) * (1 - data[4 * i + 3]);
      for (let c = 0; c < 3; c++) px[o + c] = Math.round(255 * clamp01(ground * lit[Y][c] + night(data[4 * i + c], y / HIGH)));
    }
  }
  const down = Math.round((-camera.dy * DOWN * (model.unit || 668.4)) / 668.4);
  if (down > 0) lowerLights(anim, down);
  store(anim);
  return anim;
}

function store({ raw, images }) {
  for (const m of images) if (m.ch === 3) for (let p = 0; p < m.w * m.h; p++) for (let c = 0; c < 3; c++) raw[m.off + 3 * p + c] = m.data[4 * p + c];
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
    if (c.op !== 3) return;
    const [y, x, layer] = cmds.slice(Math.max(0, j - 6), j).filter((q) => q.op !== 230).slice(-3);         // 230: a whole number (161) is meant as one with decimals
    if (layer?.op !== 201 || ![11, 12].includes(layer.args[0]) || y.op !== 162 || ![161, 162].includes(x.op)) return;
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
