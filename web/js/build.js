// The modification itself, as functions of the options. Port of tools/build_au492_mod.py (3D model) and
// tools/build_images_mod.py (pictures); with DEFAULTS and the A4's wheels it gives the ready-made look (A4 Avant).
// `model` is the car, from models.js.
// Everything is an in-place edit: file sizes and directories stay the same.
import { CarFile, MAT, P } from './kzb.js';
import { colourHeader, encodePngExact, NATIVE } from './png.js';
import { inScene } from './render.js';
import { bootLook, packAnimation } from './boot.js';
import { carPicture, cpuCamera, viewsFor } from './carpics.js';
import { boxMask, clamp01, gaussianBlur, greyOf, maxFilter, polyMask, smooth, uvMask } from './raster.js';
import { carPages } from './pages.js';
import { BUMPERS, otherBumpers } from './bumpers.js';
import { MODELS } from './models.js';
import { RIMS } from './rims.js';
import { isPut, lean, lowest, OWN, ownWheels, resize, rimSize, swapWheels, UNIT } from './wheels.js';

export const DEFAULTS = {
  paint: '#000000',        // body colour
  gloss: 0.75,             // the paint's reflections (3D): strength, and below 0.55 softness
  blackOptic: true,        // rings, badges, window trim, roof rails, grille frame gloss black
  wheels: 'rotor',         // rim design: 'a4' (Audi's for this car) | an own one (OWN in wheels.js) | another car's (RIMS in rims.js; 'a5' in the A4s: with its tyre)
  rimSize: 20,             // inches, see rimSize in wheels.js
  bumpers: 'a4',           // 'a4' (Audi's in the model) | 'sline' | 'rs4', see bumpers.js
  lowerCm: 9,              // from 0 down to the ground, see lowest in wheels.js
  windowTint: 0.82,        // glass opacity, stock 0.6
  boot: 'off',             // boot animation: 'off' (left as it is) | 'a4' | 'quattro' (the lettering), see boot.js
};

/** how dark Audi's windows are: the A5's are lighter */
export const stockTint = (model) => model.tint || 0.6;

/** do two cars have the same rim in their files? */
const sameRim = (a, b) => { const design = (id) => ({ AU491: 'AU492', AU496: 'AU492', AU494: 'AU493', AU495: 'AU493' }[id] || id); return design(a) === design(b); };
/** Audi's rims that this car can have besides its own: [key, ...] */
export const rimsFor = (model) => Object.keys(RIMS).filter((k) => !sameRim(model.id, RIMS[k].car) && (model.front || k !== 'rA5'));

/** the options as far as this car has them: bumpers and the A5's rims only for the A4, rim sizes, boot animation */
export function optionsFor(model, opts) {
  const o = { ...opts }, a4 = !model.front;                // the A4s' wheels are where the A5's fit
  if (!model.bumpers) o.bumpers = 'a4';
  if (!a4 && o.wheels === 'a5') o.wheels = 'rA5';
  if (a4 && o.wheels === 'rA5') o.wheels = 'a5';                       // there the tyre comes too
  if (RIMS[o.wheels] && sameRim(model.id, RIMS[o.wheels].car)) o.wheels = 'a4';       // the car's own
  if (o.boot !== 'off' && !model.boot[o.boot]) o.boot = model.boot.quattro ? 'quattro' : 'off';
  o.rimSize = rimSize(o, model.rims);
  o.lowerCm = Math.min(lowest(model, o.bumpers).max, o.lowerCm);
  o.windowTint = Math.max(stockTint(model), o.windowTint);
  return o;
}

// ------------------------------------------------------------------ colour helpers

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}

/** the paint in the 3D model, the same way for every colour: body texture and material. The headlights share the
 *  paint's material, so it stays neutral and the paint is in the texture: `paint` is the colour of the body's
 *  texels. `rgb`: the texture has to be a colour one (neutral paints keep a grey one). */
function paintModel(opts) {
  const c = hexToRgb(opts.paint);
  const max = Math.max(...c), min = Math.min(...c), sat = max > 1e-3 ? (max - min) / max : 0;
  const sharp = clamp01((opts.gloss - 0.55) / 0.35), g = sharp ? 1 + 0.12 * sharp : opts.gloss / 0.55;
  const rgb = sat > 0.07 && max - min > 0.015;
  const white = Math.pow(max, 6) * (1 - sat), a = 0.48 + 0.36 * white;
  return {
    paint: (rgb ? c : [max, max, max]).map((v) => 0.03 + 0.97 * v), rgb, white,     // black: a trace of the panels' shading
    // little base light and Audi's own reflection images: depth, dark at the bottom and bright on top.
    // White needs more base light, or it reads as silver.
    ambient: [a, a, a], diffuse: [0.75, 0.75, 0.77], cube: [0.6 * g, 0.6 * g, 0.62 * g],
    blur: Math.max(0, 0.55 - opts.gloss) * 90,                    // less gloss: weaker and softer reflections
    sharp,                                                        // more: hard edges in the reflection images ...
    lamps: 1 - 0.92 * sharp,                                      // ... and without the lamps' spots, which are always soft
  };
}

// ------------------------------------------------------------------ 3D model (CARMENU)

const LOWER_PER_CM = 0.136 / 9;          // mesh units per cm (0.136 = about 9 cm)
const GRILLE_FRAME = [495, 995, 812, 1280];
const ROOF_RAILS = [1208, 1246, 1310, 1290];
/** material values to write: [material id, property, values] */
function materialEdits(opts, model) {
  const p = paintModel(opts);
  const e = [
    [MAT.PAINT, P.AMBIENT, p.ambient], [MAT.PAINT, P.DIFFUSE, p.diffuse], [MAT.PAINT, P.CUBEMAP, p.cube],
    ...(p.sharp ? [[MAT.PAINT, P.SPECULAR, [p.lamps, p.lamps, p.lamps]]] : []),
    ...(model.cladding ? [] : [      // cars with cladding keep its matt grey
      [MAT.PLASTIC, P.DIFFUSE, [0.06, 0.06, 0.065]], [MAT.PLASTIC, P.CUBEMAP, [0.35, 0.35, 0.35]],
      [MAT.PLASTIC_DARK, P.DIFFUSE, [0.03, 0.03, 0.034]], ...(model.front ? [] : [[MAT.PLASTIC_DARK, P.CUBEMAP, [0.35, 0.35, 0.35]]])]),        // in the A5 it is also in the wheel arches and the Cabriolet's roof: matt
    ...(model.windows || [MAT.GLASS]).map((id) => [id, P.GLASS_OPACITY, [opts.windowTint]]),
    // the Q models' windows have much stronger lights on them, which look like fog: the A4's values
    ...(model.unit ? model.windows : []).flatMap((id) => [[id, P.SPECULAR, [0.11, 0.119, 0.125]], [id, P.SPEC_EXP, [10]], [id, P.CUBEMAP, [0.145, 0.145, 0.145]]]),
  ];
  // the own rims were drawn for the A4's rim material; the Q models' are brighter
  if (model.unit && isPut(opts.wheels)) e.push([MAT.RIM, P.AMBIENT, [0.39, 0.39, 0.39]], [MAT.RIM, P.DIFFUSE, [1, 1, 1]], [MAT.RIM, P.CUBEMAP, [0.13, 0.13, 0.13]], [MAT.RIM, P.SPECULAR, [0.55, 0.55, 0.55]], [MAT.RIM, P.SPEC_EXP, [30]]);
  if (opts.blackOptic) {
    for (const id of model.trims || [MAT.ALU]) e.push([id, P.DIFFUSE, [0.05, 0.05, 0.055]], [id, P.AMBIENT, [0.04, 0.04, 0.045]],
      [id, P.SPECULAR, [0.45, 0.45, 0.45]], [id, P.SPEC_EXP, [40]], [id, P.CUBEMAP, [0.22, 0.22, 0.23]]);
  }
  return e;
}

const materialCache = new WeakMap();
/** material table as the shaders see it: stock values from the file with the edits applied */
export function materials(car, opts) {
  if (!materialCache.has(car)) materialCache.set(car, Object.fromEntries(Object.keys(car.mats).filter((id) => id > 300).map((id) => [id, car.material(+id)])));
  const m = Object.fromEntries(Object.entries(materialCache.get(car)).map(([id, v]) => [id, { ...v }]));
  if (!opts) return m;
  const key = { [P.DIFFUSE]: 'diffuse', [P.AMBIENT]: 'ambient', [P.CUBEMAP]: 'cube', [P.SPECULAR]: 'spec' };
  for (const [id, pid, v] of materialEdits(opts, car.model)) {
    if (pid === P.SPEC_EXP) m[id].exp = v[0];
    else if (pid === P.GLASS_OPACITY) m[id].blend = v[0];
    else m[id][key[pid]] = v.slice(0, 3);
  }
  return m;
}

/** how far the body is lowered, in the model's units; the Q models are drawn to other scales (model.unit: mm) */
export const lowerUnits = (opts, model = {}) => (opts ? Math.max(0, Math.min(lowest(model, opts.bumpers).max, opts.lowerCm)) * LOWER_PER_CM * (model.unit ? UNIT / model.unit : 1) : 0);

const masksCache = new WeakMap();
/** what the body texture's texels are (computed once per file): 0 untouched, 1 body, 2 grille frame / roof rails (and
 *  3: the RS4's trims, see bumpers.js) */
export function atlasMasks(car) {
  if (masksCache.has(car)) return masksCache.get(car);
  const S = car.image('ATLAS').img.width;
  const ext = car.mesh('Exterior');
  const others = uvMask(ext, S, (mat) => mat !== MAT.PAINT && mat !== MAT.REAR);          // rear lights: other texture
  const exact = uvMask(ext, S, (mat) => mat === MAT.PAINT), paint = maxFilter(exact, S, S, 7);
  // in the cars that came later some of the inside lies close to painted parts: only what is really painted counts there
  const inside = car.model.bumpers ? null : uvMask(car.mesh('Interior'), S, (mat) => mat === MAT.INTERIOR_BW);
  const keep = boxMask(S, S, car.model.keep), housing = car.model.housing && polyMask(S, S, [car.model.housing.map((p) => p.map((v) => (v * S) / 1500))], 1);
  const alu = uvMask(ext, S, (mat) => mat === MAT.ALU);
  const frameBox = boxMask(S, S, [car.model.frame || GRILLE_FRAME]), rails = boxMask(S, S, car.model.rails || [ROOF_RAILS]);
  const region = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    if (car.model.paintedFrame && paint[i] && frameBox[i]) region[i] = 2;            // the Q7's grille frame has the paint's material
    else if (paint[i] && !others[i] && !keep[i] && !housing?.[i] && !(inside?.[i] && !exact[i])) region[i] = 1;
    else if ((alu[i] && frameBox[i]) || rails[i]) region[i] = 2;
  }
  masksCache.set(car, region);
  return region;
}

/** the colours of the body's texels for every brightness of Audi's (256 times [r, g, b], 0..255); step: coarser levels.
 *  Audi's texture is about 0.3 on the body and carries the shading of the panels */
export function paintTable(opts, step = 1) {
  const { paint, white } = paintModel(opts), top = 0.9 - 0.16 * white;                  // white: brighter, so that it does not read as silver
  return Array.from({ length: 256 }, (_, v) => {
    const k = Math.pow(Math.floor(v / step) * step / 255 / 0.34, 1.15);
    return paint.map((c) => Math.round(255 * Math.min(1, c * (top * Math.min(k, 1) + 0.16 * Math.min(1, Math.max(0, k - 1))))));
  });
}
const TITAN = 0.09;               // the same for the RS4's trims
export const FRAME = 0.12;               // black optic: brightness of grille frame and roof rails

/** the atlas for these options: one byte per texel, or three for a coloured paint.
 *  step: coarser levels to make it pack smaller, 34 = by 4 on the body, by 3 elsewhere */
export function atlas(car, img, opts, step = 1) {
  const region = atlasMasks(car);
  const { rgb } = paintModel(opts);
  const src = img.data, n = src.length;
  const grey = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const v = src[i] / 255;
    let r = v;
    const g = region[i];
    if (g > 1 && opts.blackOptic) r = v * (g === 2 ? FRAME : TITAN);
    grey[i] = Math.min(255, Math.max(0, Math.round(r * 255)));
  }
  const bodyStep = step % 10 || 1, restStep = Math.floor(step / 10) || 1, table = paintTable(opts, bodyStep);
  if (!rgb) {
    for (let i = 0; i < n; i++) grey[i] = region[i] === 1 ? table[src[i]][0] : Math.floor(grey[i] / restStep) * restStep;
    return grey;
  }
  const out = new Uint8Array(3 * n);
  for (let i = 0; i < n; i++) {
    if (region[i] === 1) out.set(table[src[i]], 3 * i);
    else out.fill(Math.floor(grey[i] / restStep) * restStep, 3 * i, 3 * i + 3);
  }
  return out;
}

/** The studio lights the car reflects. The paint's (Cubemap/*) are Audi's own, blurred at low gloss, with hard edges at high gloss; the
 *  windows' lose their flat grey haze and half of the light above. */
const CUBE_FACES = ['Cubemap/minus_z.png', 'Cubemap/plus_y.png', 'Cubemap_Window/grau.png', 'Cubemap_Window/plus_y.png'];

/** pixel data of a reflection image (grey or grey+alpha) for these options */
export function cubeFace(img, name, opts) {
  const { width: w, height: h, channels: ch } = img, n = w * h, out = Uint8Array.from(img.data);
  if (name === 'Cubemap_Window/grau.png') return out.fill(0);          // all zero packs smallest; alpha is not used
  if (name === 'Cubemap_Window/plus_y.png') {
    for (let i = 0; i < n; i++) out[ch * i] = Math.round(0.45 * img.data[ch * i]);
    return out;
  }
  const { blur, sharp } = paintModel(opts);
  if (sharp) {
    let max = 0;
    for (let i = 0; i < n; i++) max = Math.max(max, img.data[ch * i]);
    for (let i = 0; i < n; i++) {
      const x = img.data[ch * i] / (max || 1);
      const hard = name === 'Cubemap/plus_y.png' ? smooth(clamp01((x - 0.45) / 0.18)) : (0.35 + 0.65 * x) * smooth(clamp01((x - 0.4) / 0.12));
      out[ch * i] = Math.round(max * (x + (hard - x) * sharp));
    }
    return out;
  }
  if (!blur) return out;
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = img.data[ch * i];
  const s = gaussianBlur(v, w, h, blur);
  for (let i = 0; i < n; i++) out[ch * i] = Math.round(s[i]);
  return out;
}

/** a picture of the car menu's pages with its bits of Audi's silver car changed (outlines: from model.doors). RGBA pictures store their colours multiplied with the alpha. */
export function doorPicture(img, outlines, opts) {
  const { width: w, height: h, channels: ch } = img, C = hexToRgb(opts.paint), out = Uint8Array.from(img.data);
  for (const [what, outline] of outlines) {
    if ((what === 'trim' || what === 'dark') && !opts.blackOptic) continue;
    const mask = polyMask(w, h, [outline], 1, what === 'light' || what === 'paint' ? 1.5 : 0.25);
    for (let i = 0; i < w * h; i++) {
      const m = mask[i], p = ch * i;
      if (!m) continue;
      const bright = Math.max(out[p], out[p + 1], out[p + 2]);
      for (let c = 0; c < 3; c++) {
        const f = what === 'paint' ? 0.3 + 1.0 * C[c] : what === 'dark' ? 0.22 : 0;
        out[p + c] = Math.round(Math.min(255, out[p + c] * (1 - m + m * f)));
      }
      if (what === 'light') out[p + 3] = Math.round(out[p + 3] - Math.min(out[p + 3], 1.6 * bright) * m);
      else if (what === 'cut' || what === 'trim') out[p + 3] = Math.round(out[p + 3] * (1 - m));
      else if (ch === 4) for (let c = 0; c < 3; c++) out[p + c] = Math.min(out[p + c], out[p + 3]);
    }
  }
  return out;
}

/** the page as it is with these options. Many of Audi's pictures are drawn around the car at stock height (glow on
 *  the headlights, holes in the shape of the car): there a lowered car is raised again by as much, with the floor
 *  and its shadow, which move with it. */
export function pageFor(page, opts, model) {
  const low = lowerUnits(opts, model);
  if (!page.at || !low) return page;
  return { ...page, pos: inScene(page, [0, low, 0]).map((v, i) => Math.fround(page.pos[i] + v)) };
}

/** the first of `steps` (how coarse the picture is) whose PNG fits: {png, step}, or null. make(step): the picture.
 *  The browser's fast packer first, for the first `fine` steps, which look the same; then the one that packs smallest (not with `once`). */
async function firstFit(steps, fine, make, header, length, once = false) {
  for (const quick of (NATIVE ? [true, false] : [false]).slice(0, once ? 1 : 2)) {
    for (const step of quick ? steps.slice(0, fine) : steps) {
      const png = await encodePngExact(make(step), header, length, quick);
      if (png) return { png, step };
    }
  }
  return null;
}

const COARSER = [1, 2, 3, 4, 6, 8, 11, 16];
/** quantise the changed pixels more coarsely until the PNG fits ({png, step}); whole: all pixels; fine: the others too, up to this step */
async function fit(img, was, header, length, what, whole = false, fine = 1) {
  const found = await tryFit(img, was, header, length, whole, fine, COARSER);
  if (found) return found;
  throw new Error(`${what}: does not fit into ${length} bytes`);
}
async function tryFit(img, was, header, length, whole, fine, steps, once = false) {
  if (img.channels === 4) {               // fully transparent pixels: colour does not matter, zero packs best
    const d = Uint8Array.from(img.data);
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 0) d[i] = d[i + 1] = d[i + 2] = 0;
    img = { ...img, data: d };
  }
  const coarse = (step) => ({ ...img, data: step === 1 ? img.data : img.data.map((v, i) => ((whole ? img.channels < 4 || i % 4 < 3 : v !== was[i]) ? Math.floor(v / step) * step : fine > 1 ? Math.floor(v / Math.min(step, fine)) * Math.min(step, fine) : v)) });
  return firstFit(steps, 5, coarse, header, length, once);
}

/** a reflection image as a PNG of the original's length. Soft ones are packed tightly in some cars: after a few coarser levels
 *  come larger pixels (step 21: 2 x 2 of them, 42: 4 x 4 and by 2), which the MMI smooths again */
async function fitReflection(img, was, header, length, what) {
  const { width: w, height: h, channels: ch, data } = img;
  const larger = (step) => {
    const out = Uint8Array.from(data), b = Math.floor(step / 10), by = step % 10;
    for (let y = 0; y < h; y += b) for (let x = 0; x < w; x += b) {
      let sum = 0;
      for (let k = 0; k < b * b; k++) sum += data[ch * ((y + Math.floor(k / b)) * w + x + (k % b))];
      const v = Math.min(255, Math.round(sum / (b * b) / by) * by);
      for (let k = 0; k < b * b; k++) out[ch * ((y + Math.floor(k / b)) * w + x + (k % b))] = v;
    }
    return { ...img, data: out };
  };
  const found = await tryFit(img, was, header, length, false, 1, COARSER.slice(0, 5)) || await firstFit([21, 22, 23, 24, 41, 42, 44, 84], 8, larger, header, length);
  if (found) return found;
  throw new Error(`${what}: does not fit into ${length} bytes`);
}

/** a door picture as a PNG of the original's length (coarser steps in all of it if needed: it is packed tightly) */
export function doorPng(im, name, outlines, opts) {
  return fit({ ...im.img, data: doorPicture(im.img, outlines, opts) }, im.img.data, im.png, im.length, name, true);
}

/** In Audi's A5 Coupé the windows have the headlights' glass and the other way round (they are quite clear on the MMI):
 *  the two materials' numbers in the mesh change places, so that the tint works as in the other cars. */
export function swapGlass(orig, model) {
  if (!model.glassSwapped) return orig;
  const out = Uint8Array.from(orig), dv = new DataView(out.buffer), subs = new CarFile(orig, model).meshLayout('Glas').subs;
  const at = (mat) => subs.find((s) => s.mat === mat).off - 12, [a, b] = [at(MAT.GLASS), at(MAT.HEADLIGHT_GLASS)], no = dv.getUint32(a, true);
  dv.setUint32(a, dv.getUint32(b, true), true); dv.setUint32(b, no, true);
  return out;
}

/** the car menu file to start from and its body texture's pixels: Audi's, or with other wheels in it.
 *  donor: the bytes of CARMENU_AU493, needed for wheels 'a5'; own: data/wheels.json, for the keys of OWN, with
 *  data/sline.json and data/rs4.json as its `sline` and `rs4`, for the bumpers. */
export function baseCar(orig, model, opts, donor, own) {
  orig = swapGlass(orig, model);
  // donor: the A5's file, or a function that gives a car menu file by its car
  const file = typeof donor === 'function' ? donor : (id) => (id === 'AU493' ? donor : null), other = RIMS[opts.wheels]?.car || (opts.wheels === 'a5' ? 'AU493' : null);
  if (other && !file(other)) throw new Error(`these rims need CARMENU_${other}.kzb (from the backup)`);
  const made = isPut(opts.wheels) ? ownWheels(orig, model, own, opts.wheels, other && { bytes: file(other), model: MODELS[other] }) : other ? swapWheels(orig, model, file(other)) : { bytes: orig, atlas: null };
  const base = { ...made, bytes: resize(made.bytes, model, opts) };
  const low = (bytes) => lean(bytes, model, opts, -lowerUnits(opts, model));          // last: it measures the wheels against the body
  if (!BUMPERS[opts.bumpers] || opts.bumpers === 'a4') { const bytes = low(base.bytes); return { ...base, bytes, car: new CarFile(bytes, model) }; }
  const car = new CarFile(base.bytes, model);
  const { bytes: with_, atlas: px, region } = otherBumpers(base.bytes, model, base.atlas || car.image('ATLAS').img, atlasMasks(car), own[opts.bumpers]);
  const bytes = low(with_), changed = new CarFile(bytes, model);
  masksCache.set(changed, region);
  return { bytes, atlas: px, car: changed };
}

/** what building consists of, for the progress bar: [[what, time it takes (measured, roughly in seconds on a computer)]] */
export function buildSteps(model, opts) {
  opts = optionsFor(model, opts);
  const colour = paintModel(opts).rgb, time = { ARA: 0.5, OPS: 0.8, MEKKA_COMPASS: 0.6, MAINWIZARD: 0.4 };
  return [
    ...(isPut(opts.wheels) || opts.wheels === 'a4' ? [['wheels', 0.1]] : []),
    ...Object.keys(model.fileOf).flatMap((f) => (f === 'CARMENU' ? [['body', colour ? 2.2 : 1], ['pages', 0.6]] : [[f, time[f]]])),
    ...(opts.boot === 'off' ? [] : [['boot', 0.6]]),
  ];
}

/** the car menu file, modified (a new Uint8Array). base: from baseCar; step: told when the next of buildSteps begins */
export async function buildCarmenu(orig, model, opts, base, log = () => {}, step = () => {}) {
  step('body');
  log(`${OWN[opts.wheels] || RIMS[opts.wheels]?.label || opts.wheels.toUpperCase()} wheels, ${rimSize(opts, model.rims)} inch, in the 3D model`);
  if (opts.bumpers !== 'a4') log(`${BUMPERS[opts.bumpers]} bumpers in the 3D model`);
  const out = Uint8Array.from(base.bytes);
  const car = new CarFile(out, model);
  const src = base.car;
  for (const [id, pid, vals] of materialEdits(opts, model)) {
    const [off, n] = car.record('/Materials/' + car.mats[id], pid);
    if (vals.length > n) throw new Error('record too short');
    vals.forEach((v, i) => car.dv.setFloat32(off + 4 * i, v, true));
  }
  const lower = lowerUnits(opts, model);
  for (const node of model.nodes) {
    const [off] = car.record(node, P.SRT);
    const srt = Array.from({ length: 10 }, (_, i) => src.dv.getFloat32(off + 4 * i, true));
    if (srt.slice(1, 4).some((v) => Math.abs(v) !== 1) || srt.slice(7, 10).some((v) => v !== 0)) {
      throw new Error(node + ': unexpected transform');
    }
    car.dv.setFloat32(off + 32, -lower, true);
  }
  const moved = new Set();                      // two pages can share a value
  for (const page of carPages(src)) {
    for (const p of [page, page.rhd]) {
      if (!p?.at) continue;
      const { pos } = pageFor(p, opts, model);
      p.at.forEach((off, k) => {
        if (moved.has(off)) { if (Math.abs(car.dv.getFloat32(off, true) - pos[k]) > 1e-3) throw new Error(page.id + ': shares its position'); return; }
        moved.add(off);
        if (Math.abs(car.dv.getFloat32(off, true) - p.pos[k]) > 1e-3) throw new Error(page.id + ': unexpected car position');
        if (pos[k] !== p.pos[k]) car.dv.setFloat32(off, pos[k], true);
      });
    }
  }
  const at = src.image('ATLAS'), rgb = paintModel(opts).rgb;
  // black, grey, silver and white in Audi's grey texture: only the body's texels coarser, as long as that is enough
  const plain = rgb ? null : await tryFit({ ...at.img, data: atlas(src, base.atlas || at.img, opts) }, at.img.data, at.png, at.length, false, 1, COARSER.slice(0, 5), true);
  if (plain) {
    out.set(plain.png, at.off);
    log(`ATLAS: ${at.length} bytes${plain.step > 1 ? ', step ' + plain.step : ''}`);
  } else {
    // a colour PNG in the same place: the MMI takes the format from the picture, its texture record is the same
    // for Audi's grey and colour textures. Or a light paint in a car whose texture Audi has packed to the last byte: the rest a little coarser too
    const found = await firstFit(rgb ? [22, 24, 34, 36, 38, 48, 68] : [12, 22, 23, 24, 34, 36, 48, 68], 4, (step) => ({ width: at.img.width, height: at.img.height, channels: rgb ? 3 : 1, data: atlas(src, base.atlas || at.img, opts, step) }), rgb ? colourHeader(at.png) : at.png, at.length);
    if (!found) throw new Error('body texture: does not fit');
    const { png, step } = found;
    out.set(png, at.off);
    log(`body texture: ${at.length} bytes${rgb ? ', in colour' : ''}, step ${step}`);
  }
  for (const name of CUBE_FACES) {
    const im = src.image(name), data = cubeFace(im.img, name, opts);
    if (!data.some((v, i) => v !== im.img.data[i])) continue;
    const { png, step } = await fitReflection({ ...im.img, data }, im.img.data, im.png, im.length, name);
    out.set(png, im.off);
    log(`${name}: ${im.length} bytes${step > 1 ? ', step ' + step : ''}`);
  }
  step('pages');
  for (const [name, outlines] of Object.entries(model.doors)) {
    const im = src.image(name), { png, step } = await doorPng(im, name, outlines, opts);
    out.set(png, im.off);
    log(`${name}: ${im.length} bytes${step > 1 ? ', step ' + step : ''}`);
  }
  if (out.length !== orig.length) throw new Error('size changed');
  return out;
}

// ------------------------------------------------------------------ pictures

/** the reflection images for these options (null: Audi's): {cube: [side, up, down], cubeWindow: [side, up]}, grey */
export function reflections(car, opts) {
  const face = (name) => {
    const { img } = car.image(name);
    return greyOf(opts && CUBE_FACES.includes(name) ? { ...img, data: cubeFace(img, name, opts) } : img);
  };
  return { cube: ['Cubemap/minus_z.png', 'Cubemap/plus_y.png', 'Cubemap/minus_y.png'].map(face),
    cubeWindow: ['Cubemap_Window/grau.png', 'Cubemap_Window/plus_y.png'].map(face) };
}

/** the pictures of one file ('MAINWIZARD', 'OPS' ...): [{id, off, length, png, img, kind}] */
export function pictures(bytes, model, file) {
  const car = new CarFile(bytes, model);
  return model.pictures[file].map(({ name, size, kind }, i) => {
    const im = car.image(name);
    if (im.img.width !== size[0] || im.img.height !== size[1]) throw new Error(name + ': unexpected picture size');
    return { ...im, id: file + i, name, kind };
  });
}

/** what the pictures are drawn with, see carpics.js: once for all of them. base: from baseCar */
export const pictureCamera = ({ car, atlas: px }, model, opts) => cpuCamera(car, viewsFor(model, opts.bumpers), { materials: materials(car, opts),
  atlasBW: atlas(car, px || car.image('ATLAS').img, opts), ...reflections(car, opts), dy: -lowerUnits(opts, model) }, opts.blackOptic);

/** one file's pictures, drawn anew. camera: from pictureCamera */
export async function buildPictures(orig, model, file, opts, camera, log = () => {}) {
  const out = Uint8Array.from(orig);
  for (const p of pictures(orig, model, file)) {
    const { png, step } = await fit({ ...p.img, data: carPicture(camera, model, p, opts.blackOptic) }, p.img.data, p.png, p.length, p.name, false, p.kind === 'ara' ? 2 : 1);
    out.set(png, p.off);
    log(`${p.name} ${p.img.width}x${p.img.height}: ${p.length} bytes${step > 1 ? ', step ' + step : ''}`);
  }
  return out;
}

let last = {};
/** the car with its wheels and what the pictures are drawn with; kept for the boot animation, which comes after the files */
function prepare(originals, model, wheels, opts) {
  const from = originals['CARMENU_' + model.id], key = JSON.stringify(opts);
  if (last.from !== from || last.key !== key) {
    const base = baseCar(from, model, opts, (id) => originals['CARMENU_' + id], wheels);
    last = { from, key, base, camera: pictureCamera(base, model, opts) };
  }
  return last;
}

/** all five files; originals: {NAME: Uint8Array}, wheels: data/wheels.json */
export async function buildAll(originals, model, wheels, opts, log = () => {}, step = () => {}) {
  opts = optionsFor(model, opts);
  if (opts.wheels !== 'a5') step('wheels');
  const out = {}, carmenu = originals['CARMENU_' + model.id];
  const { base, camera } = prepare(originals, model, wheels, opts);
  for (const [file, name] of Object.entries(model.fileOf)) {
    log(name);
    if (file !== 'CARMENU') step(file);
    out[name] = file === 'CARMENU' ? await buildCarmenu(carmenu, model, opts, base, log, step)
      : await buildPictures(originals[name], model, file, opts, camera, log);
  }
  return out;
}

/** the boot animation in this look, packed */
export async function bootFile(originals, model, wheels, opts) {
  opts = optionsFor(model, opts);
  const { camera } = prepare(originals, model, wheels, opts);
  return packAnimation(bootLook(originals, model, opts.boot, camera));
}
