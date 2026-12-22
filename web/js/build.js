// The modification itself, as functions of the options. Port of tools/build_au492_mod.py (3D model) and
// tools/build_images_mod.py (pictures); with DEFAULTS it gives the ready-made look.
// Everything is an in-place edit: file sizes and directories stay the same.
import { CarFile, MAT, MAT_NAMES, P } from './kzb.js';
import { colourHeader, decodePng, encodePngExact, pngLength } from './png.js';
import { inScene } from './render.js';
import { boxMask, clamp01, fillTriangles, gaussianBlur, maxFilter, polyMask, smooth } from './raster.js';
import { DONOR, swapWheels } from './wheels.js';

export const NAMES = ['MEKKA_COMPASS_AU492', 'OPS_AU492', 'ARA_AU492', 'CARMENU_AU492', 'MAINWIZARD_AU492'];

export const DEFAULTS = {
  paint: '#000000',        // body colour
  gloss: 0.4,              // the paint's reflections (3D): strength, and below 0.55 softness
  blackOptic: true,        // rings, badges, window trim, roof rails, grille frame gloss black
  rims: 'gunmetal',        // 'stock' | 'gunmetal' | 'black'
  wheels: 'a4',            // rim design: 'a4' (Audi's for this car) | 'a5' (needs CARMENU_AU493, see wheels.js)
  lowerCm: 9,              // 0..11
  windowTint: 0.82,        // glass opacity, stock 0.6
  rearLights: 1.4,         // rear light brightness (3D), stock 1.0
};

// ------------------------------------------------------------------ colour helpers

export function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}

/** the paint in the 3D model, the same way for every colour: body texture and material. The headlights share the
 *  paint's material, so it stays neutral and the paint is in the texture: `paint` is the colour of the body's
 *  texels. `rgb`: the texture has to be a colour one (neutral paints keep a grey one). */
export function paintModel(opts) {
  const c = hexToRgb(opts.paint);
  const max = Math.max(...c), min = Math.min(...c), sat = max > 1e-3 ? (max - min) / max : 0;
  const g = opts.gloss / 0.55;
  const rgb = sat > 0.07 && max - min > 0.015;
  const white = Math.pow(max, 6) * (1 - sat), a = 0.48 + 0.36 * white;
  return {
    paint: (rgb ? c : [max, max, max]).map((v) => 0.03 + 0.97 * v), rgb, white,     // black: a trace of the panels' shading
    // little base light and Audi's own reflection images: depth, dark at the bottom and bright on top.
    // White needs more base light, or it reads as silver.
    ambient: [a, a, a], diffuse: [0.75, 0.75, 0.77], cube: [0.6 * g, 0.6 * g, 0.62 * g],
    blur: Math.max(0, 0.55 - opts.gloss) * 90,                    // less gloss: weaker and softer reflections
  };
}

// ------------------------------------------------------------------ 3D model (CARMENU)

const LOWER_PER_CM = 0.136 / 9;          // mesh units per cm (0.136 = about 9 cm)
const KEEP = [[795, 1025, 1288, 1230], [1362, 1186, 1500, 1234], [1208, 1246, 1310, 1308]];  // headlights, mirror lamps
const GRILLE_FRAME = [495, 995, 812, 1280];
const ROOF_RAILS = [1208, 1246, 1310, 1290];
export const LOWERED_NODES = [
  '/Prefabs/AU492/b9/Au492/Exterior', '/Prefabs/AU492/b9/Au492/Glas', '/Prefabs/AU492/b9/Au492/Interior',
  '/Prefabs/AU492_RHD/b9/Au492/Exterior', '/Prefabs/AU492_RHD/b9/Au492/Glas', '/Prefabs/AU492_RHD/b9/Au492/Interior',
];

/** material values to write: [material id, property, values] */
export function materialEdits(opts) {
  const p = paintModel(opts);
  const e = [
    [MAT.PAINT, P.AMBIENT, p.ambient], [MAT.PAINT, P.DIFFUSE, p.diffuse], [MAT.PAINT, P.CUBEMAP, p.cube],
    [MAT.PLASTIC, P.DIFFUSE, [0.06, 0.06, 0.065]], [MAT.PLASTIC, P.CUBEMAP, [0.35, 0.35, 0.35]],
    [MAT.PLASTIC_DARK, P.DIFFUSE, [0.03, 0.03, 0.034]], [MAT.PLASTIC_DARK, P.CUBEMAP, [0.35, 0.35, 0.35]],
    [MAT.REAR, P.DIFFUSE, [opts.rearLights, opts.rearLights, opts.rearLights]], [MAT.REAR, P.AMBIENT, [0.6, 0.6, 0.6]],
    [MAT.GLASS, P.GLASS_OPACITY, [opts.windowTint]],
  ];
  if (opts.blackOptic) {
    e.push([MAT.ALU, P.DIFFUSE, [0.05, 0.05, 0.055]], [MAT.ALU, P.AMBIENT, [0.04, 0.04, 0.045]],
      [MAT.ALU, P.SPECULAR, [0.45, 0.45, 0.45]], [MAT.ALU, P.SPEC_EXP, [40]], [MAT.ALU, P.CUBEMAP, [0.22, 0.22, 0.23]]);
  }
  if (opts.rims === 'gunmetal') {
    e.push([MAT.RIM, P.DIFFUSE, [0.85, 0.85, 0.87]], [MAT.RIM, P.AMBIENT, [0.3, 0.3, 0.31]], [MAT.RIM, P.CUBEMAP, [0.18, 0.18, 0.19]]);
  } else if (opts.rims === 'black') {
    e.push([MAT.RIM, P.DIFFUSE, [0.5, 0.5, 0.5]], [MAT.RIM, P.AMBIENT, [0.12, 0.12, 0.12]], [MAT.RIM, P.CUBEMAP, [0.14, 0.14, 0.15]],
      [MAT.RIM, P.SPECULAR, [0.5, 0.5, 0.5]], [MAT.RIM, P.SPEC_EXP, [40]]);
  }
  return e;
}

/** material table as the shaders see it: stock values from the file with the edits applied */
export function materials(car, opts) {
  const m = {};
  for (const id of Object.keys(MAT_NAMES)) m[id] = car.material(+id);
  if (!opts) return m;
  const key = { [P.DIFFUSE]: 'diffuse', [P.AMBIENT]: 'ambient', [P.CUBEMAP]: 'cube', [P.SPECULAR]: 'spec' };
  for (const [id, pid, v] of materialEdits(opts)) {
    if (pid === P.SPEC_EXP) m[id].exp = v[0];
    else if (pid === P.GLASS_OPACITY) m[id].blend = v[0];
    else m[id][key[pid]] = v.slice(0, 3);
  }
  return m;
}

export const lowerUnits = (opts) => (opts ? Math.max(0, Math.min(11, opts.lowerCm)) * LOWER_PER_CM : 0);

const masksCache = new WeakMap();
/** uv masks of the atlas (computed once per file) */
function atlasMasks(car) {
  if (masksCache.has(car)) return masksCache.get(car);
  const S = 2048;
  const uvMask = (mesh, mats) => {
    const m = new Uint8Array(S * S), tris = [];
    for (const { mat, indices } of mesh.subs) {
      if (!mats.has(mat)) continue;
      for (let i = 0; i < indices.length; i += 3) {
        let mu = Infinity, mv = Infinity;
        for (let k = 0; k < 3; k++) {
          mu = Math.min(mu, mesh.uvs[2 * indices[i + k]]);
          mv = Math.min(mv, mesh.uvs[2 * indices[i + k] + 1]);
        }
        const fu = Math.floor(mu), fv = Math.floor(mv);
        for (let k = 0; k < 3; k++) {
          const u = mesh.uvs[2 * indices[i + k]] - fu, v = mesh.uvs[2 * indices[i + k] + 1] - fv;
          tris.push(u * S, (1 - v) * S);
        }
      }
    }
    return fillTriangles(m, S, S, tris);
  };
  const ext = car.mesh('AU492_Exterior'), tires = car.mesh('AU492_Tires');
  const all = new Set(ext.subs.map((s) => s.mat));
  all.delete(MAT.PAINT); all.delete(MAT.REAR);          // rear lights: other texture
  const others = uvMask(ext, all);
  const paint = maxFilter(uvMask(ext, new Set([MAT.PAINT])), S, S, 7);
  const keep = boxMask(S, S, KEEP);
  const alu = uvMask(ext, new Set([MAT.ALU]));
  const frameBox = boxMask(S, S, [GRILLE_FRAME]), rails = boxMask(S, S, [ROOF_RAILS]);
  const rim = maxFilter(uvMask(tires, new Set([MAT.RIM])), S, S, 5);
  // 0 untouched, 1 body, 2 grille frame / roof rails, 3 rim
  const region = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    if (paint[i] && !others[i] && !keep[i]) region[i] = 1;
    else if ((alu[i] && frameBox[i]) || rails[i]) region[i] = 2;
    else if (rim[i]) region[i] = 3;
  }
  masksCache.set(car, region);
  return region;
}

/** the atlas for these options: 2048x2048, one byte per texel, or three for a coloured paint.
 *  step (colour only): coarser levels to make it pack smaller, 24 = by 4 on the body, by 2 elsewhere */
export function atlas(car, img, opts, step = 1) {
  const region = atlasMasks(car);
  const { paint, rgb, white } = paintModel(opts);
  const src = img.data, n = src.length;
  const grey = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const v = src[i] / 255;
    let r = v;
    const g = region[i];
    if (g === 2 && opts.blackOptic) r = v * 0.12;
    else if (g === 3 && opts.rims !== 'stock') {
      const t = smooth(clamp01((v - 0.62) / 0.3));
      r = opts.rims === 'gunmetal' ? v * (0.24 + 0.76 * t) : v * (0.08 + 0.3 * t);
    }
    grey[i] = Math.min(255, Math.max(0, Math.round(r * 255)));
  }
  // Audi's texture is about 0.3 on the body and carries the shading of the panels
  const bodyStep = step % 10 || 1, restStep = Math.floor(step / 10) || 1;
  const table = Array.from({ length: 256 }, (_, v) => {
    const q = Math.floor(v / bodyStep) * bodyStep / 255, k = Math.pow(q / 0.34, 1.15);
    const top = 0.9 - 0.16 * white;                  // white: brighter, so that it does not read as silver
    return paint.map((c) => Math.round(255 * Math.min(1, c * (top * Math.min(k, 1) + 0.16 * Math.min(1, Math.max(0, k - 1))))));
  });
  if (!rgb) {
    for (let i = 0; i < n; i++) if (region[i] === 1) grey[i] = table[src[i]][0];
    return grey;
  }
  const out = new Uint8Array(3 * n);
  for (let i = 0; i < n; i++) {
    if (region[i] === 1) out.set(table[src[i]], 3 * i);
    else out.fill(Math.floor(grey[i] / restStep) * restStep, 3 * i, 3 * i + 3);
  }
  return out;
}

/** The studio lights the car reflects. The paint's (Cubemap/*) are Audi's own, blurred when the gloss is low; the
 *  windows' lose their flat grey haze and half of the light above. */
export const CUBE_FACES = ['Cubemap/minus_z.png', 'Cubemap/plus_y.png', 'Cubemap_Window/grau.png', 'Cubemap_Window/plus_y.png'];

/** pixel data of a reflection image (grey or grey+alpha) for these options */
export function cubeFace(img, name, opts) {
  const { width: w, height: h, channels: ch } = img, n = w * h, out = Uint8Array.from(img.data);
  if (name === 'Cubemap_Window/grau.png') return out.fill(0);          // all zero packs smallest; alpha is not used
  if (name === 'Cubemap_Window/plus_y.png') {
    for (let i = 0; i < n; i++) out[ch * i] = Math.round(0.45 * img.data[ch * i]);
    return out;
  }
  const { blur } = paintModel(opts);
  if (!blur) return out;
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = img.data[ch * i];
  const s = gaussianBlur(v, w, h, blur);
  for (let i = 0; i < n; i++) out[ch * i] = Math.round(s[i]);
  return out;
}

// Pictures of the car menu's pages that contain bits of Audi's silver car (left-hand drive): [what to do, outline].
//   cut    take it out: the 3D car behind the picture shows
//   light  take only the light out, the shading stays
//   trim   cut, dark: chrome trim, for the black optic only: taken out, or made black
//   paint  the paint's colour (where the picture covers the 3D car, or shows a part that it does not have)
// The ready-made look (tools/build_au492_mod.py) leaves them as they are.
export const DOORS = {
  'Overlays_AU491/HUD.png': [['paint', [[205, 372], [268, 338], [330, 372], [530, 482], [205, 482]]]],     // door
  'Overlays_AU492/Belegung_Lenkradtaste_AU492.png': [
    ['light', [[240, 314], [260, 320], [400, 337], [500, 357], [645, 387], [645, 482], [240, 482]]],        // door
    ['light', [[560, 45], [645, 40], [645, 74], [560, 82]]],                                                // roof
    ['dark', [[333, 303], [345, 305], [400, 319], [500, 339], [600, 359], [628, 364], [642, 350], [646, 362],
      [633, 377], [600, 370], [500, 350], [400, 329], [340, 314]]]],                                        // window trim
  'Overlays_AU491/nightvision.png': [['cut', [[132, 246], [139, 244], [160, 242], [160, 264], [132, 264]]]],  // hood
  'Overlays_AU492/SideAssist_492.png': [
    ['cut', [[205, 125], [285, 125], [285, 150], [205, 140]]], ['cut', [[240, 300], [372, 300], [372, 322], [240, 322]]],   // hood, rear
    ['cut', [[150, 143], [167, 143], [167, 166], [150, 166]]], ['cut', [[336, 243], [350, 243], [350, 257], [336, 257]]]],  // mirror
  'Overlays_AU491/laneAssist.png': [['cut', [[50, 162], [75, 162], [75, 193], [50, 193]]]],                 // mirror
  'Overlays_AU491/umluft.png': [['light', [[-4, 26], [10, 28], [24, 38], [44, 49], [60, 58], [56, 66], [30, 60], [-4, 50]]]],   // door
  'Overlays_AU492/AdBLue_AU492.png': [['trim', [[-6, -6], [260, -6], [260, 20], [-6, 20]]],                 // roof rail
    ['paint', [[154, 108], [156, 98], [163, 80], [174, 80], [174, 112], [162, 130], [154, 130], [154, 119], [159, 112]]]],      // fuel flap
  'Overlays_AU492/Sitze_AU492.png': [['trim', [[133, -6], [260, -6], [260, 20], [133, 16]]],                // roof rail
    ['cut', [[15, 54], [27, 47], [33, 40], [66, 23], [75, 23], [75, 30], [56, 37], [38, 47], [28, 57], [22, 62], [15, 62]]]],   // pillar
  'Overlays_AU491/zentralverriegelung.png': [['trim', [[180, 90], [272, 90], [272, 144], [180, 144]]]],     // grille with rings
};
/** the picture with those bits changed. RGBA pictures store their colours multiplied with the alpha. */
export function doorPicture(img, name, opts) {
  const { width: w, height: h, channels: ch } = img, C = hexToRgb(opts.paint), out = Uint8Array.from(img.data);
  for (const [what, outline] of DOORS[name]) {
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
export function pageFor(page, opts) {
  const low = lowerUnits(opts);
  if (!page.at || !low) return page;
  return { ...page, pos: inScene(page, [0, low, 0]).map((v, i) => Math.fround(page.pos[i] + v)) };
}

/** quantise the changed pixels more coarsely until the PNG fits */
function fit(img, was, header, length, what, whole = false) {
  if (img.channels === 4) {               // fully transparent pixels: colour does not matter, zero packs best
    const d = Uint8Array.from(img.data);
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 0) d[i] = d[i + 1] = d[i + 2] = 0;
    img = { ...img, data: d };
  }
  for (const step of [1, 2, 3, 4, 6, 8, 11, 16]) {
    const data = step === 1 ? img.data : img.data.map((v, i) => ((whole ? img.channels < 4 || i % 4 < 3 : v !== was[i]) ? Math.floor(v / step) * step : v));
    const png = encodePngExact({ ...img, data }, header, length);
    if (png) return { png, step };
  }
  throw new Error(`${what}: does not fit into ${length} bytes`);
}

/** a door picture as a PNG of the original's length (coarser steps in all of it if needed: it is packed tightly) */
export function doorPng(im, name, opts) {
  return fit({ ...im.img, data: doorPicture(im.img, name, opts) }, im.img.data, im.png, im.length, name, true);
}

/** the car menu file to start from and its body texture's pixels: Audi's, or with the A5 wheels in it.
 *  donor: {bytes, entries} of CARMENU_AU493, needed for wheels 'a5'. */
export function baseCar(orig, entries, opts, donor) {
  if (opts.wheels !== 'a5') return { bytes: orig, atlas: null };
  if (!donor?.bytes) throw new Error(`the A5 wheels need ${DONOR.name}.kzb (from the backup)`);
  return swapWheels(orig, entries, donor);
}

/** CARMENU_AU492.kzb, modified (a new Uint8Array) */
export function buildCarmenu(orig, entries, opts, log = () => {}, donor = null, pages = []) {
  const base = baseCar(orig, entries, opts, donor);
  if (base.atlas) log('A5 wheels in the 3D model');
  const out = Uint8Array.from(base.bytes);
  const car = new CarFile(out, entries);
  const src = new CarFile(base.bytes, entries);
  for (const [id, pid, vals] of materialEdits(opts)) {
    const [off, n] = car.record('/Materials/' + MAT_NAMES[id], pid);
    if (vals.length > n) throw new Error('record too short');
    vals.forEach((v, i) => car.dv.setFloat32(off + 4 * i, v, true));
  }
  const lower = lowerUnits(opts);
  for (const node of LOWERED_NODES) {
    const [off] = car.record(node, P.SRT);
    const srt = Array.from({ length: 10 }, (_, i) => src.dv.getFloat32(off + 4 * i, true));
    if (srt.slice(1, 4).some((v) => Math.abs(v) !== 1) || srt.slice(7, 10).some((v) => v !== 0)) {
      throw new Error(node + ': unexpected transform');
    }
    car.dv.setFloat32(off + 32, -lower, true);
    car.dv.setFloat32(car.record(node, P.TRANS_Y)[0], -lower, true);
  }
  for (const page of pages) {
    const { pos } = pageFor(page, opts);
    page.at?.forEach((off, k) => {
      if (Math.abs(car.dv.getFloat32(off, true) - page.pos[k]) > 1e-3) throw new Error(page.id + ': unexpected car position');
      if (pos[k] !== page.pos[k]) car.dv.setFloat32(off, pos[k], true);
    });
  }
  const put = (name, data) => {
    const im = src.image(name);
    const { png, step } = fit({ ...im.img, data }, im.img.data, im.png, im.length, name);
    out.set(png, im.off);
    log(`${name}: ${im.length} bytes${step > 1 ? ', step ' + step : ''}`);
  };
  const at = src.image('Car_Tex/AU492_Atlas_BW.png');
  if (paintModel(opts).rgb) {
    // a colour PNG in the same place: the MMI takes the format from the picture, its texture record is the same
    // for Audi's grey and colour textures
    let png = null, step;
    for (step of [22, 24, 28, 38, 48, 68]) {
      png = encodePngExact({ width: 2048, height: 2048, channels: 3, data: atlas(src, base.atlas || at.img, opts, step) }, colourHeader(at.png), at.length);
      if (png) break;
    }
    if (!png) throw new Error('body texture: does not fit in colour');
    out.set(png, at.off);
    log(`Car_Tex/AU492_Atlas_BW.png: ${at.length} bytes, in colour${step > 1 ? ', step ' + step : ''}`);
  } else put('Car_Tex/AU492_Atlas_BW.png', atlas(src, base.atlas || at.img, opts));
  for (const name of CUBE_FACES) {
    const im = src.image(name), data = cubeFace(im.img, name, opts);
    if (data.some((v, i) => v !== im.img.data[i])) put(name, data);
  }
  for (const name of Object.keys(DOORS)) {
    const im = src.image(name), { png, step } = doorPng(im, name, opts);
    out.set(png, im.off);
    log(`${name}: ${im.length} bytes${step > 1 ? ', step ' + step : ''}`);
  }
  if (out.length !== orig.length) throw new Error('size changed');
  return out;
}

// ------------------------------------------------------------------ pictures

// main menu picture, coordinates at 4x (from tools/build_images_mod.py)
const REAR_WHEEL = [[46, 360], [60, 325], [90, 304], [120, 310], [150, 345], [170, 390], [185, 430], [205, 455],
  [228, 468], [230, 520], [180, 545], [110, 550], [40, 530], [20, 440]];
const FRONT_WHEEL = [[605, 490], [640, 445], [690, 432], [730, 455], [760, 510], [780, 580], [795, 620], [806, 645],
  [790, 692], [700, 692], [620, 692], [585, 620], [594, 540]];
const HEADLIGHTS = [[[805, 410], [1015, 424], [985, 472], [835, 470]], [[1245, 385], [1324, 350], [1324, 420], [1270, 425]]];
const RINGS = [[1112, 419], [1250, 411], [1250, 452], [1114, 468]];
const ARA_CAR = [[285, -5], [735, -5], [722, 60], [706, 100], [660, 122], [530, 130], [490, 130], [365, 120], [318, 95], [300, 50]];
const RECIPE = {   // gain, gamma, lo, hi, shine, edge
  main: [0.20, 4.0, 0.62, 0.92, 0.27, 0.4], rear: [0.18, 3.0, 0.55, 0.85, 0.30, 0.9],
  top: [0.10, 3.0, 0.72, 1.00, 0.20, 0.9], ara: [0.25, 3.0, 0.35, 0.75, 0.30, 0.7],
};

/** grey paint -> gloss paint of colour C: crush the midtones, keep the highlights; red lamps stay red */
function paintPixels(rgb, w, h, kind, opts) {
  const n = w * h, out = new Float32Array(n * 3);
  const [gain, gamma, lo, hi, shine, edge] = RECIPE[kind];
  const C = hexToRgb(opts.paint);
  const cMax = Math.max(...C), cSat = cMax > 1e-3 ? (cMax - Math.min(...C)) / cMax : 0;
  const litScale = 1 - 0.6 * cSat * Math.min(1, cMax * 4);        // saturated paints: fewer white highlights
  const light = cMax * cMax * (1 - cSat);                          // white and silver: brighter, flatter
  const whiteLift = 1 + 0.3 * light, whiteFill = light;
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = Math.max(rgb[3 * i], rgb[3 * i + 1], rgb[3 * i + 2]);
  const q = v.map((x) => Math.floor(x * 255) / 255);
  const soft = gaussianBlur(q, w, h, 5);
  const lamp = kind === 'main' ? 0.75 : 1.35;
  const tint = [0.97, 0.985, 1.03];
  for (let i = 0; i < n; i++) {
    const r = rgb[3 * i], g = rgb[3 * i + 1], b = rgb[3 * i + 2], x = v[i];
    const mn = Math.min(r, g, b);
    const sat = (x - mn) / Math.max(x, 1e-3);
    const t = smooth(clamp01((x - lo) / (hi - lo)));
    const lit = (shine * t + edge * clamp01(x - soft[i] - 0.02)) * litScale;
    const base = gain * Math.pow(x, gamma) + lit;
    const col = 1.2 * Math.pow(x, 1.25) * whiteLift + 0.22 * whiteFill;   // the colour of the paint (none for black)
    const red = clamp01((sat - 0.25) / 0.25) * (r >= x - 1e-6 ? 1 : 0);
    for (let c = 0; c < 3; c++) {
      const paint = base * tint[c] + 0.06 * Math.min(x, 0.25) + C[c] * col;
      out[3 * i + c] = paint * (1 - red) + lamp * rgb[3 * i + c] * red;
    }
  }
  return out;
}

function rimPixel(rgb, i, rims) {
  if (rims === 'stock') return [rgb[3 * i], rgb[3 * i + 1], rgb[3 * i + 2]];
  const v = Math.max(rgb[3 * i], rgb[3 * i + 1], rgb[3 * i + 2]);
  const t = smooth(clamp01((v - 0.62) / 0.3));
  const f = rims === 'gunmetal' ? 0.24 + 0.76 * t : 0.1 + 0.3 * t;
  return [rgb[3 * i] * f, rgb[3 * i + 1] * f, rgb[3 * i + 2] * f * 1.02];
}

/** recoloured pixels (Uint8Array, same channels as the picture: RGB or RGBA) of one decoded picture */
export function recolour(img, kind, opts) {
  const { width: w, height: h, data, channels: ch } = img;
  if (ch !== 3 && ch !== 4) throw new Error('pictures are RGB or RGBA');
  const n = w * h;
  const rgb = new Float32Array(n * 3), alpha = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    rgb[3 * i] = data[ch * i] / 255; rgb[3 * i + 1] = data[ch * i + 1] / 255; rgb[3 * i + 2] = data[ch * i + 2] / 255;
    alpha[i] = ch === 4 ? data[4 * i + 3] / 255 : 1;
  }
  const res = new Float32Array(n * 4);
  if (kind === 'ara') {            // opaque picture: the car sits at the top, the floor must not change
    const car = polyMask(w, h, [ARA_CAR], 1, 2);
    const p = paintPixels(rgb, w, h, kind, opts);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) res[4 * i + c] = rgb[3 * i + c] * (1 - car[i]) + p[3 * i + c] * car[i];
      res[4 * i + 3] = alpha[i];
    }
  } else if (kind !== 'main') {
    const p = paintPixels(rgb, w, h, kind, opts);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) res[4 * i + c] = p[3 * i + c];
      res[4 * i + 3] = alpha[i];
    }
  } else {
    const rings = polyMask(w, h, [RINGS]);
    const heads = polyMask(w, h, HEADLIGHTS);
    const wheels = polyMask(w, h, [REAR_WHEEL, FRONT_WHEEL]);
    const src = Float32Array.from(rgb);
    if (opts.blackOptic) {                                   // black rings: darker, highlights stay
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) src[3 * i + c] = rgb[3 * i + c] * (1 - rings[i]) + Math.pow(rgb[3 * i + c], 1.6) * 0.6 * rings[i];
      }
    }
    const p = paintPixels(src, w, h, kind, opts);
    const L = Math.round(Math.max(0, Math.min(11, opts.lowerCm)));
    const body = new Float32Array(n * 3), ba = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const y = Math.floor(i / w);
      const j = i - L * w;                                    // body moved down by L rows, over the wheels
      if (y >= L) {
        const keepJ = Math.max(heads[j], rings[j] * 0.8);
        for (let c = 0; c < 3; c++) body[3 * i + c] = p[3 * j + c] * (1 - keepJ) + src[3 * j + c] * keepJ;
        ba[i] = alpha[j] * (1 - wheels[j]);
      }
    }
    for (let i = 0; i < n; i++) {
      const wa = alpha[i] * wheels[i];
      const oa = ba[i] + wa * (1 - ba[i]);
      const wr = rimPixel(rgb, i, opts.rims);
      for (let c = 0; c < 3; c++) res[4 * i + c] = (body[3 * i + c] * ba[i] + wr[c] * wa * (1 - ba[i])) / Math.max(oa, 1e-4);
      res[4 * i + 3] = oa;
    }
  }
  const out = new Uint8Array(n * ch);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) out[ch * i + c] = Math.round(clamp01(res[4 * i + c]) * 255);
  return out;
}

/** the pictures of one file: [{off, length, png, img, kind}] */
export function pictures(file, list) {
  return list.map(([off, w, h, kind]) => {
    const length = pngLength(file, off);
    const png = file.subarray(off, off + length);
    const img = decodePng(png);
    if (img.width !== w || img.height !== h) throw new Error('unexpected picture size');
    // the directory lists (offset - 4, PNG length) big-endian, exactly once
    const key = new Uint8Array(8);
    new DataView(key.buffer).setUint32(0, off - 4);
    new DataView(key.buffer).setUint32(4, length);
    let hits = 0;
    for (let i = file.indexOf(key[0]); i >= 0 && i + 8 <= file.length; i = file.indexOf(key[0], i + 1)) {
      let k = 1;
      while (k < 8 && file[i + k] === key[k]) k++;
      if (k === 8) hits++;
    }
    if (hits !== 1) throw new Error(`no PNG record at ${off.toString(16)}`);
    return { off, length, png, img, kind };
  });
}

export function buildPictures(orig, list, opts, log = () => {}) {
  const out = Uint8Array.from(orig);
  for (const p of pictures(orig, list)) {
    const data = recolour(p.img, p.kind, opts);
    const { png, step } = fit({ ...p.img, data }, p.img.data, p.png, p.length, 'picture ' + p.off.toString(16));
    out.set(png, p.off);
    log(`picture ${p.off.toString(16)} ${p.img.width}x${p.img.height}: ${p.length} bytes${step > 1 ? ', step ' + step : ''}`);
  }
  return out;
}

/** all five files; originals: {NAME: Uint8Array}, data: data/au492.json */
export function buildAll(originals, data, opts, log = () => {}) {
  const out = {};
  for (const name of NAMES) {
    log(name);
    out[name] = name === 'CARMENU_AU492'
      ? buildCarmenu(originals[name], data.carmenu, opts, log, { bytes: originals[DONOR.name], entries: data.donor.entries }, data.pages)
      : buildPictures(originals[name], data.pictures[name], opts, log);
  }
  return out;
}
