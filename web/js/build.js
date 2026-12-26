// The modification itself, as functions of the options. It began as a port of tools/build_au492_mod.py (3D model) and
// tools/build_images_mod.py (pictures), which make the ready-made look (A4 Avant); paint and reflections are newer here.
// `model` is the car, from models.js.
// Everything is an in-place edit: file sizes and directories stay the same.
import { CarFile, MAT, P } from './kzb.js';
import { colourHeader, decodePng, encodePng, encodePngExact, NATIVE } from './png.js';
import { inScene, PAGE } from './render.js';
import { bootLook, packAnimation } from './boot.js';
import { carPicture, cpuCamera, viewsFor } from './carpics.js';
import { boxMask, clamp01, gaussianBlur, greyOf, maxFilter, polyBox, polyMask, smooth, uvMask } from './raster.js';
import { carPages, retouchPictures } from './pages.js';
import { BUMPERS, otherBumpers } from './bumpers.js';
import { cleanBody } from './clean.js';
import { MODELS } from './models.js';
import { RIMS } from './rims.js';
import { isPut, lean, lowest, OWN, ownWheels, resize, rimSize, swapWheels, toHalf, UNIT } from './wheels.js';

export const DEFAULTS = {
  paint: '#000000',        // body colour
  gloss: 0.75,             // the paint's reflections: how strong and how sharp
  shine: null,             // how strong the paint's reflections are, 0 to 1; null: as it suits the paint, see startShine
  blackOptic: true,        // rings, badges, window trim, roof rails, grille frame gloss black
  wheels: 'rotor',         // rim design: 'a4' (Audi's for this car) | an own one (OWN in wheels.js) | another car's (RIMS in rims.js; 'a5' in the A4s: with its tyre)
  rimSize: 20,             // inches, see rimSize in wheels.js
  bumpers: 'a4',           // 'a4' (Audi's in the model) | 'sline' | 'rs4', see bumpers.js
  lowerCm: 9,              // from 0 down to the ground, see lowest in wheels.js
  windowTint: 0.82,        // glass opacity, stock 0.6
  light: 'audi',           // (not offered on the page) the light on the horizon, in the car menu and behind the other menus: 'audi' (as it is) | a colour, #rrggbb
  lightStrength: 0.4,      // how much of that colour the car's reflections take: 0 (white light) to 1 (the full colour)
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
/** how strong a paint's reflections are until one moves the slider: weak on very dark ones. They are white, and on black they are all one sees */
export const startShine = (paint) => Math.round(20 * (1 - 0.65 * (1 - smooth(clamp01(Math.max(...hexToRgb(paint)) / 0.3))))) / 20;

function paintModel(opts) {
  const c = hexToRgb(opts.paint), max = Math.max(...c), min = Math.min(...c), sat = max > 0.02 ? (max - min) / max : 0;
  const rgb = sat > 0.07 && max - min > 0.015;
  // white needs more base light, or it reads as silver: in drive select the lamps stand behind the A4, the Q5 and the Q7
  const white = Math.max(max ** 6 * (1 - sat), smooth(clamp01((max - 0.7) / 0.2)) * (1 - sat) ** 2);
  // as a metallic paint: little base light and much from the lamps, so that the colour changes over the panels. On dark paints that
  // hardly shows, but it would take light from the headlights
  const a = 0.22 + 0.18 * (1 - max) ** 2 + 0.76 * white, d = 1 - 0.8 * white;
  const shine = opts.gloss < 0.55 ? (0.96 * opts.gloss) / 0.55 : 0.96 + 0.2 * (opts.gloss - 0.55);
  const strong = opts.shine ?? startShine(opts.paint), k = strong * shine * (0.74 - 0.14 * sat - 0.36 * white);         // what is reflected is white: on a colour less of it, or that turns milky
  return { paint: rgb ? c : [max, max, max], rgb, white, ambient: [a, a, a], diffuse: [d, d, Math.min(1, d + 0.02)], cube: [k, k, k + 0.02 * strong * shine],
    lamps: [0.08, 0.08, 0.08] };                               // the lamps' own spots are soft and grey: their light is in the reflections
}

// ------------------------------------------------------------------ 3D model (CARMENU)

const LOWER_PER_CM = 0.136 / 9;          // mesh units per cm (0.136 = about 9 cm)
const GRILLE_FRAME = [495, 995, 812, 1280];
const ROOF_RAILS = [1208, 1246, 1310, 1290];
/** material values to write: [material id, property, values] */
function materialEdits(opts, model) {
  const p = paintModel(opts);
  const e = [
    [MAT.PAINT, P.AMBIENT, p.ambient], [MAT.PAINT, P.DIFFUSE, p.diffuse], [MAT.PAINT, P.CUBEMAP, p.cube], [MAT.PAINT, P.SPECULAR, p.lamps],
    ...(model.cladding ? [] : [      // cars with cladding keep its matt grey
      ...(model.softTop ? [] : [[MAT.PLASTIC, P.DIFFUSE, [0.06, 0.06, 0.065]], [MAT.PLASTIC, P.CUBEMAP, Array(3).fill(model.front ? 0.04 : 0.2)]]),      // the A5s' grille bars are flat: more, and they are full of light patches; the Cabriolet's roof is of it
      [MAT.PLASTIC_DARK, P.DIFFUSE, [0.03, 0.03, 0.034]], ...(model.front ? [] : [[MAT.PLASTIC_DARK, P.CUBEMAP, [0.35, 0.35, 0.35]]])]),        // in the A5 it is also in the wheel arches: matt
    ...(model.mats?.[362] ? [[362, P.AMBIENT, p.ambient], [362, P.DIFFUSE, p.diffuse], [362, P.CUBEMAP, p.cube], [362, P.SPECULAR, p.lamps]] : []),      // the Q5's edge below the rear window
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
  if (!materialCache.has(car)) materialCache.set(car, Object.fromEntries(Object.keys(car.mats).filter((id) => id > 300).map((id) => [id, { ...car.material(+id), ...(+id === MAT.HEADLIGHT_GLASS && car.model.clearLamps ? { blend: 0 } : {}) }])));      // the Q5's lamps are not darkened by it on the MMI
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

const masksCache = new WeakMap(), madeFrom = new WeakMap(), paintedPart = new WeakMap();      // by car; the file a car with other wheels was made from; by what the texels are
/** what the body texture's texels are (computed once per file, other wheels do not change it): 0 untouched, 1 body, 2 grille frame / roof
 *  rails (and the A5s' trims on the wings) (and 3: the RS4's trims, see bumpers.js) */
export function atlasMasks(car) {
  const key = madeFrom.get(car) || car;
  if (masksCache.has(key)) return masksCache.get(key);
  const S = car.widthOf('ATLAS');
  const ext = car.mesh('Exterior');
  const others = uvMask(ext, S, (mat) => mat !== MAT.PAINT && mat !== MAT.REAR);          // rear lights: other texture
  const solid = maxFilter(maxFilter(others, S, S, 3, 0), S, S, 3);          // without lines one or two texels thin: across a painted part they are no part of their own
  const exact = uvMask(ext, S, (mat) => mat === MAT.PAINT), paint = maxFilter(exact, S, S, 7);
  // in the cars that came later some of the inside lies close to painted parts: only what is really painted counts there
  const inside = car.model.bumpers ? null : uvMask(car.mesh('Interior'), S, (mat) => mat === MAT.INTERIOR_BW);
  const keep = boxMask(S, S, car.model.keep), inTexels = (l) => l.map((p) => p.map((v) => (v * S) / 1500)), housing = car.model.housing && polyMask(S, S, [inTexels(car.model.housing)], 1);
  for (const p of car.model.plates || []) polyMask(S, S, [inTexels(p)], 1).forEach((v, i) => { if (v) keep[i] = 1; });
  if (housing) {      // beside it, in the A5 Sportback partly on the same texels, is the picture of the pillars at the rear window: they are more to be seen
    const part = (front) => uvMask(ext, S, (mat, v) => mat === MAT.PAINT && front === v.every((i) => ext.positions[3 * i] < -2)), lamps = part(true), body = part(false), near = maxFilter(body, S, S, 7);
    for (let i = 0; i < S * S; i++) if (body[i] || (near[i] && !lamps[i])) housing[i] = 0;
  }
  const alu = uvMask(ext, S, (mat) => mat === MAT.ALU), blades = new Uint8Array(S * S);
  for (const p of car.model.blades || []) polyMask(S, S, [inTexels(p)], 1).forEach((v, i) => { if (v) blades[i] = 1; });
  const frameBox = boxMask(S, S, [car.model.frame || GRILLE_FRAME]), rails = boxMask(S, S, car.model.rails || [ROOF_RAILS]), { paintedFrame } = car.model;
  const region = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    if (paint[i]) {
      if ((paintedFrame && frameBox[i]) || blades[i]) region[i] = 2;            // the Q7's grille frame has the paint's material
      else if (!(exact[i] ? solid : others)[i] && !keep[i] && !(housing && housing[i]) && !(inside && inside[i] && !exact[i])) region[i] = 1;
      else if ((alu[i] && frameBox[i]) || rails[i]) region[i] = 2;
    } else if (blades[i] || (alu[i] && frameBox[i]) || rails[i]) region[i] = 2;
  }
  masksCache.set(key, region);
  paintedPart.set(region, exact);
  return region;
}

/** the colours of the body's texels for every brightness of Audi's (256 times [r, g, b], 0..255); step: coarser levels.
 *  Audi's texture is about 0.34 on the body and carries the shading of the panels: a colour gets deeper in the shade, not only darker */
export function paintTable(opts, step = 1) {
  const { paint, white } = paintModel(opts), top = 0.9 - 0.04 * white, gain = 1.35 - 0.35 * white;
  return Array.from({ length: 256 }, (_, v) => {
    const k = (Math.floor(v / step) * step) / 255 / 0.34, t = Math.min(1, k), over = clamp01(k - 1);
    return paint.map((p) => {
      const c = 0.012 + 0.988 * p, colour = c ** (1 + 0.3 * (1 - t)) * t ** 1.15 + 0.15 * over * (0.7 * c + 0.3);
      const lift = 1 + 0.6 * white * smooth(clamp01((k - 0.35) / 0.3));             // the shade that Audi painted on doors and wings reads as grey on white: only the gaps keep it
      const plain = (0.03 + 0.97 * p) * (top * Math.min(1, lift * k ** 1.15) + 0.16 * clamp01(k ** 1.15 - 1));             // white: only darker
      return Math.round(255 * Math.min(1, gain * (colour * (1 - white) + plain * white)));
    });
  });
}
const TITAN = 0.09;               // the same for the RS4's trims
export const FRAME = 0.12;               // black optic: brightness of grille frame and roof rails

/** the body texture as the paint gets it: cleaned (clean.js). img: the car's own, or the one with other wheels or bumpers in it */
export function bodyTexture(car, img = car.image('ATLAS').img) {
  const region = atlasMasks(car);
  return cleanBody(img.data, img.width, region, (own) => (own && paintedPart.get(region)) || uvMask(car.mesh('Exterior'), img.width, (mat) => (mat === MAT.PAINT) === own), car.model.frayed, car.model.dark);
}

/** the atlas for these options: one byte per texel, or three for a coloured paint.
 *  step: coarser levels to make it pack smaller, 34 = by 4 on the body, by 3 elsewhere */
export function atlas(car, img, opts, step = 1) {
  const region = atlasMasks(car), src = bodyTexture(car, img), n = src.length, { rgb } = paintModel(opts), out = new Uint8Array(rgb ? 3 * n : n);
  const bodyStep = step % 10 || 1, restStep = Math.floor(step / 10) || 1, body = paintTable(opts, bodyStep);
  // the colour for every kind of texel (0 to 3) and brightness of Audi's: one look-up per texel, this may run without a compiler
  const [red, green, blue] = [0, 1, 2].map((c) => Uint8Array.from({ length: 1024 }, (_, k) => {
    const kind = k >> 8, v = k & 255;
    return kind === 1 ? body[v][c] : Math.floor(Math.round((v / 255) * (opts.blackOptic ? [1, 1, FRAME, TITAN][kind] : 1) * 255) / restStep) * restStep;
  }));
  if (!rgb) for (let i = 0; i < n; i++) out[i] = red[(region[i] << 8) | src[i]];
  else for (let i = 0, o = 0; i < n; i++) { const k = (region[i] << 8) | src[i]; out[o++] = red[k]; out[o++] = green[k]; out[o++] = blue[k]; }
  return out;
}

/** What the car reflects. Audi lights two of the six sides, the other four are black: most of the paint reflects nothing. Here it stands
 *  in a studio: all around a line of light above a dark floor, on top two long lamps. Less gloss: softer, and above 75 % harder edges.
 *  {side, top}: size x size grey, the side's rows from the top down. The same picture on all sides, so none can be in the wrong place; below it is black. */
const LINE = [[0, 0.01], [80, 0.03], [99, 0.12], [104, 0.85], [122, 1], [128, 0.05], [136, 0.01], [160, 0], [256, 0]];          // narrow, bright and with hard edges: that is what looks like gloss
// one edge hard, to the other side it fades: as glossy, but no patches that look painted on
const FADING = [[0, 0.01], [66, 0.03], [99, 0.4], [112, 0.8], [123, 1], [128, 0.05], [136, 0.01], [160, 0], [256, 0]];
const surroundingsFor = {};
export function surroundings({ gloss, bumpers }, light) {
  const key = `${gloss} ${bumpers === 'rs4'} ${light}`, across = light === 'across';
  if (surroundingsFor[key]) return surroundingsFor[key];
  // the RS4's wide body is not as even as Audi's: a hard edge of light would show it
  const N = 256, hard = clamp01((gloss - 0.75) / 0.15), blur = Math.max(bumpers === 'rs4' ? (across ? 1 : 2) : 0, (0.75 - gloss) * 60);
  const soft = (row) => (blur ? gaussianBlur(Float32Array.from(row), N, 1, blur) : row), over = (f) => Array.from({ length: N }, (_, i) => f(i + 0.5));
  const line = (across ? FADING : LINE).map(([y, v]) => [y === 99 ? 99 + 3 * hard : y === 128 ? 128 - 3 * hard : y === 136 ? 136 - 6 * hard : y, v]);
  const rows = soft(over((y) => { const k = Math.max(1, line.findIndex(([at]) => at >= y)), [a, p] = line[k - 1], [b, q] = line[k]; return p + ((q - p) * (y - a)) / (b - a); }));
  const edge = 5 - 3 * hard, panel = (from, to) => soft(over((x) => smooth(clamp01((x - from + edge) / (2 * edge))) * (1 - smooth(clamp01((x - to + edge) / (2 * edge))))));
  const lamps = [panel(64, 104), panel(152, 192)], wide = lamps[0].map((v, i) => Math.max(v, lamps[1][i])), long = panel(16 + 1.5 * blur, 240 - 1.5 * blur);             // when soft, it still ends before the side begins
  const side = new Uint8Array(N * N), top = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    side[i] = Math.round(255 * rows[Math.floor(i / N)]);
    const y = Math.floor(i / N);                               // two lamps, brighter at one end: with one large one a bonnet seen from above is a pale patch
    top[i] = Math.round(255 * Math.max(0.01, (1 - (0.25 * y) / N) * wide[i % N] * long[y]));
  }
  return (surroundingsFor[key] = { side, top });
}

/** Coloured light: Audi's scene stays, only the light on the horizon gets the colour, and the light on the car a touch of it.
 *  {sky, glow: factors for red, green and blue; shine: the light's colour, 1 at most; strength}; null: Audi's light */
export function lightTint({ light, lightStrength: strength = DEFAULTS.lightStrength }) {
  if (!light || light === 'audi') return null;
  const c = hexToRgb(light), grey = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] + 0.02, full = c.map((v) => Math.min(1.7, Math.max(0.35, (v + 0.02) / grey)));
  const most = Math.max(...full), red = Math.min(1, Math.max(0, (full[0] - Math.max(full[1], full[2]) - 0.6) / 0.5));
  return { sky: full.map((v) => 1 + (v - 1) * 0.85), glow: 1.4 - 0.45 * red, shine: full.map((v) => v / most), strength };
}
/** a grey reflection image in that light: bright light stays nearly white, where it fades it takes the colour. The same all over would paint the car */
const inShine = (px, { shine, strength }) => {
  const bright = strength ** 1.75, dim = 1 - (1 - strength) ** 5.4, touch = (g) => bright + (dim - bright) * (1 - g / 255) ** 2.5;
  const table = Array.from({ length: 256 }, (_, g) => shine.map((v) => Math.round(g * (1 + (v - 1) * touch(g)))));
  const out = new Uint8Array(3 * px.length);
  for (let i = 0; i < px.length; i++) out.set(table[px[i]], 3 * i);
  return out;
};
/** a grey picture in colour, a little brighter if wanted */
const inColour = ({ width, height, channels, data }, t, gain = 1) => {
  const out = new Uint8Array(3 * width * height);
  for (let i = 0; i < width * height; i++) for (let k = 0; k < 3; k++) out[3 * i + k] = Math.min(255, Math.round(data[i * channels] * gain * t[k]));
  return { width, height, channels: 3, data: out };
};
const HORIZON = 'Gridtexture/horizon_new.png', GROUND = 138;                // from this row on: the line where the floor begins
/** the horizon in coloured light (null: Audi's). Audi's picture has a fine noise that does not pack in colour: smoothed, the same to the eye */
export function horizon(car, opts) {
  const tint = lightTint(opts);
  if (!tint) return null;
  const { img } = car.image(HORIZON), { width: w, height: h, channels: ch, data } = img, rows = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) rows.set(gaussianBlur(Float32Array.from({ length: w }, (_, x) => data[ch * (y * w + x)]), w, 1, 24), y * w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y < 3 || y >= GROUND) { out[y * w + x] = rows[y * w + x]; continue; }
    let sum = 0;
    for (let k = -3; k <= 3; k++) sum += rows[Math.min(GROUND, y + k) * w + x];
    out[y * w + x] = sum / 7;
  }
  return inColour({ width: w, height: h, channels: 1, data: out }, tint.sky, 1.4);
}

/** the background of the MMI's menus: its checksum, and the row of its horizon */
export const MENU = { name: 'menu_background', sha: '549eb36026521ab6aaf5de27d7e9a6d6bfe27812e10e9e8bb288b614ae243dee', horizon: 68 };
/** the coloured light on such a scene: y (rows below the horizon) -> factors for red, green and blue; null: Audi's light. Above the
 *  horizon, fading out on the floor. Red is darker, for the red headline that drive select has there */
export function sceneLight(opts) {
  const tint = lightTint(opts);
  return tint && ((y) => { const w = y <= 0 ? 1 : Math.exp(-y / 26); return tint.sky.map((v) => 1 - w + w * tint.glow * v); });
}
/** that background (or the preview's drawing of it) in coloured light */
export function menuGlow({ width, height, channels, data }, opts) {
  const light = sceneLight(opts), out = new Uint8Array(3 * width * height);
  for (let y = 0; y < height; y++) {
    const f = light(y - MENU.horizon);
    for (let x = 0; x < width; x++) for (let k = 0, i = y * width + x; k < 3; k++) out[3 * i + k] = Math.min(255, Math.round(data[i * channels] * f[k]));
  }
  return { width, height, channels: 3, data: out };
}
/** the menus' background in this look as a PNG, or null if it stays Audi's (or is not there) */
export async function menuFile(originals, opts) {
  if (!originals[MENU.name] || !lightTint(opts)) return null;
  const png = originals[MENU.name], img = decodePng(png);
  return encodePng(menuGlow(img, opts), colourHeader(png), Infinity, NATIVE);
}

/** the windows' reflection images lose half of the light above and their flat grey haze (all zero packs smallest; alpha is not used) */
const windowFace = (img, top) => img.data.map((v, i) => (!top ? 0 : i % img.channels ? v : Math.round(0.45 * v)));

const BELOW = 3;                                                // of the six sides: +x -x +y -y +z -z
/** the reflection images of the finished file: [[name, picture]] */
function reflectionImages(car, opts) {
  const { side, top } = surroundings(opts, car.model.light), body = car.cube(MAT.PAINT).faces, glass = car.cube(MAT.GLASS).faces;
  const tint = lightTint(opts), N = 256;
  const grey = (name, px) => { const { img } = car.image(name); if (tint) return [name, { width: N, height: N, channels: 3, data: inShine(px, tint) }]; return [name, { ...img, data: img.data.map((v, i) => (i % img.channels ? v : px[i / img.channels])) }]; };
  return [grey(body[1], side), grey(body[2], top), ...[[glass[0], false], [glass[2], true]].map(([n, up]) => { const { img } = car.image(n); return [n, { ...img, data: windowFace(img, up) }]; })];
}

/** a picture of the car menu's pages with its bits of Audi's silver car changed (outlines: from model.doors). RGBA pictures store their colours multiplied with the alpha. */
export function doorPicture(img, outlines, opts) {
  const { width: w, height: h, channels: ch } = img, C = hexToRgb(opts.paint), out = Uint8Array.from(img.data), alpha = ch % 2 === 0, n = alpha ? ch - 1 : ch;      // n: colours (1 or 3); then the alpha, if there is one
  for (const [what, outline, [left, right] = []] of outlines) {
    if (what === 'fade') {                                     // Audi's picture ends with a hard edge on the left, which shows on a coloured car: from here to there it comes in
      const [from, to, top = 0, bottom = h] = outline;
      for (let i = top * w; i < Math.min(h, bottom) * w; i++) { const t = clamp01((i % w - from) / (to - from)); if (t < 1) for (let c = 0; c < ch; c++) out[ch * i + c] = Math.round(out[ch * i + c] * t * t * (3 - 2 * t)); }
      continue;
    }
    if ((what === 'trim' || what === 'dark') && !opts.blackOptic) continue;
    if (what === 'grille' && !opts.blackOptic && (opts.bumpers || 'a4') === 'a4') continue;      // Audi's own grille: a black one or another bumper's lies below
    if (what === 'solid') {                                    // see-through in Audi's picture, but the paint would shine through
      polyMask(w, h, [outline], 1, 0.6).forEach((m, i) => { if (m) out[ch * i + n] = Math.max(out[ch * i + n], Math.round(255 * m)); });
      continue;
    }
    const blur = what === 'light' || what === 'paint' ? 1.5 : 0.25, mask = polyMask(w, h, [outline], 1, blur), [x0, y0, x1, y1] = polyBox(w, h, [outline], 1, blur);
    for (let y = y0; y < y1; y++) for (let i = y * w + x0; i < y * w + x1; i++) {
      const m = mask[i], p = ch * i;
      if (!m) continue;
      const bright = Math.max(...out.subarray(p, p + n));
      const hue = what === 'grey' ? (bright - Math.min(...out.subarray(p, p + n))) / (bright || 1) * Math.min(1, bright / 40) : 0;          // grey: all but the coloured goes
      for (let c = 0; c < n; c++) {
        const f = what === 'paint' ? 0.3 + 1.0 * C[c] : what === 'dark' ? 0.22 : hue;
        out[p + c] = Math.round(Math.min(255, out[p + c] * (1 - m + m * f)));
      }
      if (!alpha) continue;
      if (right) { const t = clamp01((i - y * w - left) / (right - left)), stays = 1 - m * t * t * (3 - 2 * t); for (let c = 0; c < ch; c++) out[p + c] = Math.round(out[p + c] * stays); }      // from here to there the 3D car takes over
      if (what === 'grey') out[p + n] = Math.round(out[p + n] * (1 - m + m * hue));
      else if (what === 'light') out[p + n] = Math.round(out[p + n] - Math.min(out[p + n], 1.6 * bright) * m);
      else if (what === 'cut' || what === 'trim' || what === 'grille') out[p + n] = Math.round(out[p + n] * (1 - m));
      else for (let c = 0; c < n; c++) out[p + c] = Math.min(out[p + c], out[p + n]);
    }
  }
  return out;
}

/** the page as it is with these options. Many of Audi's pictures are drawn around the car at stock height (glow on
 *  the headlights, holes in the shape of the car): there a lowered car is raised again by as much, with the floor
 *  and its shadow, which move with it. Under the see-through car of the tyre pressure page the RS4's wide wings and the S line's lip
 *  would look out: there it stands a little further back. */
export function pageFor(page, opts, model) {
  const shine = opts && page.bodyAt && model?.pageShine?.[page.id];
  if (shine) page = { ...page, body: page.body.map((v, i) => v + shine[i]) };
  const low = lowerUnits(opts, model), back = page.covered && opts.bumpers && opts.bumpers !== 'a4' ? BACK : 0;
  if (!page.at || (!low && !back)) return page;
  const middle = back && inScene(page, [0, 0.7, 0]).map((v, i) => page.pos[i] + v - PAGE.eye[i]);
  return { ...page, pos: inScene(page, [0, low, 0]).map((v, i) => Math.fround(page.pos[i] + v + (back && back * middle[i]))) };
}
const BACK = 0.08;

/** the first of `steps` (how coarse the picture is) whose PNG fits: {png, step}, or null. make(step): the picture.
 *  The browser's fast packer first, for the first `fine` steps, which look the same; then the one that packs smallest (not with `once`). */
async function firstFit(steps, fine, make, header, length, once = false) {
  const seen = {};               // by step: the filter that packs it best, and its size with the browser's packer
  let filter;
  for (const quick of (NATIVE ? [true, false] : [false]).slice(0, once ? 1 : 2)) {
    for (const step of quick ? steps.slice(0, fine) : steps) {
      const known = quick ? seen[step] = {} : seen[step] || { filter };
      if (known.size * SMALLER > length) continue;
      const png = await encodePngExact(make(step), header, length, quick, known);
      if (png) return { png, step };
      filter = known.filter;
    }
  }
  return null;
}
const SMALLER = 0.87;            // more than this the other packer never saves (measured: 0.89 to 0.95), and in the car it takes seconds each time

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
  const { width: w, height: h, channels: ch, data } = img, colours = ch > 2 ? [0, 1, 2] : [0];
  const larger = (step) => {
    const out = Uint8Array.from(data), b = Math.floor(step / 10), by = step % 10;
    for (let y = 0; y < h; y += b) for (let x = 0; x < w; x += b) for (const c of colours) {
      let sum = 0;
      for (let k = 0; k < b * b; k++) sum += data[ch * ((y + Math.floor(k / b)) * w + x + (k % b)) + c];
      const v = Math.min(255, Math.round(sum / (b * b) / by) * by);
      for (let k = 0; k < b * b; k++) out[ch * ((y + Math.floor(k / b)) * w + x + (k % b)) + c] = v;
    }
    return { ...img, data: out };
  };
  const found = await tryFit(img, was, header, length, ch > 2, 1, COARSER.slice(0, 5)) || await firstFit([21, 22, 23, 24, 41, 42, 44, 82, 84], 8, larger, header, length);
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

/** Black parts that Audi has in the paint's material (mirror glass, corners of the windows) would turn white with the paint's reflections: they are
 *  turned to where the light is on no page. model.dull: where they are in the body texture, in 1/1500, and which way (on the left; right: mirrored) */
function noShine(orig, model) {
  if (!model.dull) return orig;
  const out = Uint8Array.from(orig), dv = new DataView(out.buffer), car = new CarFile(orig, model), L = car.meshLayout('Exterior'), m = car.mesh('Exterior');
  const at = (v) => model.dull.find(([x0, y0, x1, y1]) => { const x = 1500 * (m.uvs[2 * v] - Math.floor(m.uvs[2 * v])), y = 1500 * (Math.ceil(m.uvs[2 * v + 1]) - m.uvs[2 * v + 1]); return x >= x0 && x <= x1 && y >= y0 && y <= y1; });
  let k = 0;
  for (const a of L.attrs) { if (a.sem === 1) break; k += 2 * a.cnt; }
  for (const { mat, indices } of m.subs) if (mat === MAT.PAINT) for (const v of indices) at(v)?.[4].forEach((n, j) => dv.setUint16(L.base + v * L.stride + k + 2 * j, toHalf(j === 2 && m.positions[3 * v + 2] < 0 ? -n : n), true));
  return out;
}

/** the car menu file to start from and its body texture's pixels: Audi's, or with other wheels in it.
 *  donor: the bytes of CARMENU_AU493, needed for wheels 'a5'; own: data/wheels.json, for the keys of OWN, with
 *  data/sline.json and data/rs4.json as its `sline` and `rs4`, for the bumpers. */
export function baseCar(audis, model, opts, donor, own) {
  const orig = noShine(swapGlass(audis, model), model);
  // donor: the A5's file, or a function that gives a car menu file by its car
  const file = typeof donor === 'function' ? donor : (id) => (id === 'AU493' ? donor : null), other = RIMS[opts.wheels]?.car || (opts.wheels === 'a5' ? 'AU493' : null);
  if (other && !file(other)) throw new Error(`these rims need CARMENU_${other}.kzb (from the backup)`);
  const made = isPut(opts.wheels) ? ownWheels(orig, model, own, opts.wheels, other && { bytes: file(other), model: MODELS[other] }) : other ? swapWheels(orig, model, file(other)) : { bytes: orig, atlas: null };
  const base = { ...made, bytes: resize(made.bytes, model, opts) };
  const low = (bytes) => lean(bytes, model, opts, -lowerUnits(opts, model));          // last: it measures the wheels against the body
  const like = (bytes) => { const car = new CarFile(bytes, model); madeFrom.set(car, audis); return car; };
  if (!BUMPERS[opts.bumpers] || opts.bumpers === 'a4') { const bytes = low(base.bytes); return { ...base, bytes, car: like(bytes) }; }
  const car = like(base.bytes);
  const { bytes: with_, atlas: px, region } = otherBumpers(base.bytes, model, base.atlas || car.image('ATLAS').img, atlasMasks(car), own[opts.bumpers]);
  const bytes = low(with_), changed = new CarFile(bytes, model), regions = withBumpers.get(audis) || {};
  withBumpers.set(audis, regions);
  masksCache.set(changed, regions[opts.bumpers] ||= region);                 // always the same one: clean.js keeps what it made of the body by it
  return { bytes, atlas: px, car: changed };
}
const withBumpers = new WeakMap();              // Audi's file -> what the texels are with other bumpers

/** what building consists of, for the progress bar: [[what, time it takes (measured in seconds without the browser's compiler, as on the phone in the car, where one watches the bar)]] */
export function buildSteps(model, opts) {
  opts = optionsFor(model, opts);
  const colour = paintModel(opts).rgb, high = model.cladding ? 1.7 : 1, time = { ARA: 5 * high, OPS: 10, MEKKA_COMPASS: 3 * high, MAINWIZARD: 6 };
  return [
    ...(isPut(opts.wheels) || opts.wheels === 'a4' ? [['wheels', 2]] : []),
    ...Object.keys(model.fileOf).flatMap((f) => (f === 'CARMENU' ? [['body', colour ? 4.5 : 2], ['pages', 4 * high]] : [[f, time[f]]])),
    ...(opts.boot === 'off' ? [] : [['boot', 5]]),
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
  if (model.driveShine) model.nodes.forEach((node, i) => {                  // body, glass and inside, first left-hand then right-hand drive
    if (!car.has(node, 'ReflectionAdjustment_DS')) return;
    const [off] = car.record(node, 'ReflectionAdjustment_DS');
    model.driveShine[i % (model.nodes.length / 2)].forEach((v, k) => car.dv.setFloat32(off + 4 * k, v, true));
  });
  if (model.driveLamp) {
    const lamp = `/Scenes/${model.scene || 'B9'}_driveSelect/Point Light1`, [at] = car.record(lamp, P.SRT), [att] = car.record(lamp, P.LIGHT_ATT);
    model.driveLamp.pos?.forEach((v, k) => car.dv.setFloat32(at + 28 + 4 * k, v, true));
    car.dv.setFloat32(att, model.driveLamp.att, true);
  }
  const moved = new Set();                      // two pages can share a value
  for (const page of carPages(src)) {
    for (const p of [page, page.rhd]) {
      if (!p?.at) continue;
      const { pos, body } = pageFor(p, opts, model);
      p.bodyAt?.forEach((off, k) => { if (body[k] !== p.body[k]) car.dv.setFloat32(off, body[k], true); });
      p.at.forEach((off, k) => {
        if (moved.has(off)) { if (Math.abs(car.dv.getFloat32(off, true) - pos[k]) > 1e-3) throw new Error(page.id + ': shares its position'); return; }
        moved.add(off);
        if (Math.abs(car.dv.getFloat32(off, true) - p.pos[k]) > 1e-3) throw new Error(page.id + ': unexpected car position');
        if (pos[k] !== p.pos[k]) car.dv.setFloat32(off, pos[k], true);
      });
    }
  }
  // Body and rims are drawn from smaller copies of their pictures where they are small on the screen, and sharp at a slant: Audi has that in
  // the Q7 and partly in the A4s. In the other cars panel gaps and rims are ragged without it
  for (const name of ['ATLAS', 'ATLAS_RGB']) {
    const own = car.texturesOf(name);
    if (!own.length) throw new Error(name + ': no texture record');
    for (const o of own) { car.dv.setUint32(o + 8, 2, true); car.dv.setFloat32(o + 20, 8, true); }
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
  for (const [name, img] of reflectionImages(src, opts)) {
    // in colour all sides have to be: the graphics chip wants one format
    const im = src.image(name), { png, step } = await fitReflection(img, im.img.data, img.channels > 2 ? colourHeader(im.png) : im.png, im.length, name);
    out.set(png, im.off);
    log(`${name}: ${im.length} bytes${step > 1 ? ', step ' + step : ''}`);
  }
  const sky = horizon(src, opts);
  if (sky) {
    const im = src.image(HORIZON), { png, step } = await fitReflection(sky, im.img.data, colourHeader(im.png), im.length, HORIZON);
    out.set(png, im.off);
    log(`${HORIZON}: ${im.length} bytes, in colour${step > 1 ? ', step ' + step : ''}`);
  }
  // the file says which picture is on which side: the black ones get the lit side's. Below it stays black: a line of light there would
  // cut faces that look down in two (bright from the car's middle on). In coloured light it cannot stay, all six have to be of one kind
  const { at: sides, faces } = car.cube(MAT.PAINT), black = [0, 3, 4, 5];
  if (black.some((i) => faces[i] !== faces[0]) || new Set(faces).size !== 3) throw new Error('unexpected reflections');
  for (const i of black) if (i !== BELOW || lightTint(opts)) car.dv.setUint32(sides[i], car.dv.getUint32(sides[1], true), true);
  step('pages');
  for (const [name, outlines] of Object.entries(model.doors)) {
    const im = src.image(name), { png, step } = await doorPng(im, name, outlines, opts);
    out.set(png, im.off);
    log(`${name}: ${im.length} bytes${step > 1 ? ', step ' + step : ''}`);
  }
  for (const name of retouchPictures(src)) {
    const { img, png, off, length } = src.image(name);
    const empty = await encodePngExact({ ...img, data: new Uint8Array(img.data.length) }, png, length, true);
    if (!empty) throw new Error(name + ': does not fit');
    out.set(empty, off);
    log(`${name}: empty`);
  }
  if (out.length !== orig.length) throw new Error('size changed');
  return out;
}

// ------------------------------------------------------------------ pictures

/** the reflection images for these options (null: as in the file): {cube, cubeWindow, cubeSoft}: the sides
 *  +x -x +y -y +z -z, each 256 x 256, grey or in colour.
 *  cubeSoft: for the pictures from above, where a panel of light with an edge lies on the roof like a slab */
export function reflections(car, opts) {
  const made = Object.fromEntries(opts ? reflectionImages(car, opts) : []), grey = {};
  const plain = (img) => (img.channels > 2 ? img.data : greyOf(img)), of = (names) => names.map((n) => grey[n] ||= plain(made[n] || car.image(n).img));
  const [below, side, top] = car.cube(MAT.PAINT).faces, black = new Uint8Array(256 * 256);
  const around = (s, t, b) => [s, s, t, tint ? s : b, s, s], soft = opts && surroundings({ ...opts, gloss: Math.min(0.5, opts.gloss) }, car.model.light), tint = opts && lightTint(opts), lit = (px) => (tint ? inShine(px, tint) : px);
  return { cube: of(opts ? around(side, top, below) : car.cube(MAT.PAINT).faces), cubeWindow: of(car.cube(MAT.GLASS).faces), ...(soft && { cubeSoft: around(lit(soft.side), lit(soft.top), black) }) };
}

/** where drive select's reflections are looked up from in this look (null: as in the file): [body, glass] */
export const driveShine = (car, opts) => (opts && car.model.driveShine) || car.driveReflections();

/** the lamps in this look (null: as in the file) */
export function lamps(car, opts) {
  const [first, second] = car.lights('driveSelect');
  return { driveSelect: [opts && car.model.driveLamp ? { ...first, ...car.model.driveLamp } : first, second], carMenu: car.lights('carMenu') };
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
  return packAnimation(bootLook(originals, model, opts.boot, camera, sceneLight(opts)));
}
