// The pictures of the car on the MMI's other screens (main menu, navigation compass, parking aid, trailer assist, boot
// animation), drawn from the MMI's 3D model, with the same paint, light and reflections as in the car menu. Audi's
// pictures are renders of the same model: their cameras (models.js, views) were found by fitting the model's outline to them.
import { drawCar } from './draw.js';
import { MAT } from './kzb.js';
import { carPages } from './pages.js';
import { clamp01, polyMask } from './raster.js';

// Light and reflections are placed as in the car menu, seen by its camera: the lights of one of its pages, and for every
// view one of the MMI's points for the paint's reflections, chosen so that they follow the car's lines from there.
const EYE = [18.2, 3.6, 4.5], TURN = 92, TILT = -7.7, LIGHTS = 'Aussenbeleuchtung';
const SHINE = { MAINWIZARD0: [31.2, -4.4, 24.5], MEKKA_COMPASS0: [18.2, 1.6, 4.5], OPS0: [25.2, 0.1, 16.5], OPS1: [58.2, -2.9, 11.5],
  OPS2: [58.2, -2.9, 11.5], ARA0: [18.2, 3.6, 4.5], boot: [18.2, 3.6, 4.5] };
const GAIN = { [MAT.PAINT]: 0.5, [MAT.ALU]: 0.5, [MAT.PLASTIC]: 0.3, [MAT.PLASTIC_DARK]: 0.3 }, REAR = 1.6;      // reflections; rear lights' brightness

const rad = (a) => (a * Math.PI) / 180;
const [cy, sy, cx, sx] = [Math.cos(rad(TURN)), Math.sin(rad(TURN)), Math.cos(rad(TILT)), Math.sin(rad(TILT))];
const C = [[cy, sy * sx, sy * cx], [0, cx, -sx], [-sy, cy * sx, cy * cx]];      // the car menu's camera: columns right, up, back

/** view: {M: rows right, up, forward (each with its offset), F, cx, cy: focal length and middle in pixels, side: the
 *  picture lies on its side, the light stays with the car} */
function scene(car, { M, F, cx: mx, cy: my, side }, name) {
  const page = carPages(car).find((p) => p.id === LIGHTS), rows = side ? [M[1], M[0].map((v) => -v), M[2]] : M;
  const seen = (p, w) => rows.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + w * r[3]);
  const place = (q, w) => C.map((r, i) => r[0] * q[0] + r[1] * q[1] - r[2] * q[2] + w * EYE[i]);
  const at = (p) => place(seen(p, 1), 1);
  return {
    place: at, turn: (n) => place(seen(n, 0), 0), eye: EYE,
    project: (p) => {
      const q = p.map((v, i) => v - EYE[i]), [x, y, z] = [0, 1, 2].map((c) => C[0][c] * q[0] + C[1][c] * q[1] + C[2][c] * q[2]);
      const [u, v] = side ? [-y, x] : [x, y];
      return [mx - (F * u) / z, my + (F * v) / z, -z];
    },
    lights: car.lights('carMenu').map((l, i) => ({ ...l, pos: at(page.lights[i].pos), att: page.lights[i].att })),
    body: SHINE[name], glass: page.glass.map((v, i) => v + EYE[i]),
  };
}

const meshes = new WeakMap(), rear = new WeakMap();
const once = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };

/**
 * the car as the view `name` of models.js sees it: {data, lamps} as from drawCar. car: the car menu file with the chosen
 * wheels in it, look: {materials, atlasBW, cube [side, up, down], cubeWindow [side, up], dy} as for the preview (render.js)
 */
export function drawView(car, look, model, name, w, h, { blackOptic, ss = 3, dy = look.dy }) {
  const { atlasBW, cube: [s, u, d], cubeWindow: [ws, wu] } = look, materials = { ...look.materials };
  for (const [id, g] of Object.entries(GAIN)) if (blackOptic || +id !== MAT.ALU) materials[id] = { ...materials[id], cube: materials[id].cube.map((v) => v * g) };
  const lamp = materials[MAT.REAR];
  materials[MAT.REAR] = { ...lamp, ambient: lamp.ambient.map((v) => v * REAR), diffuse: lamp.diffuse.map((v) => v * REAR) };
  return drawCar({
    meshes: once(meshes, car, () => Object.fromEntries(['Exterior', 'Glas', 'Interior', 'Tires'].map((n) => [n, car.mesh(n)]))),
    scene: scene(car, model.views[name], name), w, h, ss,
    look: { materials, dy, rgb: once(rear, car, () => car.image('ATLAS_RGB').img), cube: [d, s, u, d, d, d], cubeWindow: [ws, ws, wu, ws, ws, ws],
      atlas: { width: 2048, height: 2048, channels: atlasBW.length > 2048 * 2048 ? 3 : 1, data: atlasBW } },
  });
}

/** colours multiplied with the alpha, 0..1 -> RGBA pixels */
function pixels(data) {
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (!a) continue;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(255 * Math.min(1, data[i + c] / a));
    out[i + 3] = Math.round(255 * a);
  }
  return out;
}

/** one of the pictures (as from pictures() in build.js) in this look: its new pixels */
export function carPicture(car, look, model, { img, id, kind }, blackOptic, ss = 3) {
  const { width: w, height: h } = img;
  if (kind === 'main') return mainMenu(car, look, model, img, blackOptic, ss);
  if (kind === 'ara') return trailer(car, look, model, img, blackOptic, ss);
  // the parking aid's signs are drawn around the car at stock height
  return pixels(drawView(car, look, model, id, w, h, { blackOptic, ss: ss + 1, ...(kind === 'top' ? { dy: 0 } : {}) }).data);
}

// ------------------------------------------------------------------ main menu

// The headlights are Audi's own, fitted into the model's, which has hardly any detail there; so are the rings.
// The headlights' corners in Audi's picture and where the model has them (Avant, stock height; model.menu: other cars)
const LAMPS = [{ from: [[200, 102.5], [209.4, 117.7], [253, 107.5]], to: [[196.9, 102.1], [205.6, 117.8], [252.5, 107.8]] },
  { from: [[320, 86.9], [313.1, 95.6], [328.1, 98.8]], to: [[319.4, 87.1], [311.9, 97.1], [325.6, 100.3]] }];
const FAR_LAMP = 0.85;                                 // the second one lies right of this share of the width
const RINGS = { box: [[278, 103], [302, 102], [302, 117], [278, 118]], shift: [-1.4, 1.5] };
const DOWN = 62.5;                                     // pixels per mesh unit that the front moves down when lowered

/** maps the triangle a onto b */
function affine([[x0, y0], [x1, y1], [x2, y2]], b) {
  const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  return (x, y) => {
    const u = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d, v = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d;
    return [0, 1].map((i) => b[0][i] + u * (b[1][i] - b[0][i]) + v * (b[2][i] - b[0][i]));
  };
}

function mainMenu(car, look, model, img, blackOptic, ss) {
  const { width: w, height: h } = img, { scale, dx, dy } = model.menu;
  const { data, lamps } = drawView(car, look, model, 'MAINWIZARD0', w, h, { blackOptic, ss });
  const put = ([x, y]) => [scale * x + dx, scale * y + dy], low = -look.dy * DOWN * scale;
  const audi = (x, y, c) => {
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
    const px = (a, b) => (a >= 0 && b >= 0 && a < w && b < h ? img.data[4 * (b * w + a) + c] / 255 : 0);
    return (px(x0, y0) * (1 - fx) + px(x0 + 1, y0) * fx) * (1 - fy) + (px(x0, y0 + 1) * (1 - fx) + px(x0 + 1, y0 + 1) * fx) * fy;
  };
  const toAudi = LAMPS.map((l) => affine(l.to.map(put), l.from.map(put)));
  const [rx, ry] = [RINGS.shift[0] * scale, RINGS.shift[1] * scale + low];
  const rings = polyMask(w, h, [RINGS.box.map(put).map(([x, y]) => [x + rx, y + ry])], 1, 0.8);
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) + 0.5, y = Math.floor(i / w) + 0.5, a = data[4 * i + 3], m = lamps[i], ring = rings[i];
    if (!a || (!m && !ring)) continue;
    const from = m > 0 && toAudi[x > FAR_LAMP * w ? 1 : 0](x, y - low);
    for (let c = 0; c < 3; c++) {
      let v = data[4 * i + c];
      if (from) v = v * (1 - m) + audi(from[0], from[1], c) * m * a;
      if (ring > 0) v = Math.max(v, ring * (blackOptic ? 0.75 * audi(x - rx, y - ry, c) ** 1.5 : audi(x - rx, y - ry, c)));
      data[4 * i + c] = v;
    }
  }
  return pixels(data);
}

// ------------------------------------------------------------------ trailer assist

// Audi's picture stays from the bumper's lower trim down: exhaust, trailer hitch, floor and shadow. Outlines of the car
// and of the part above the trim: left halves, at three times the size from x = 250, mirrored in the middle.
const both = (half) => [...half, ...half.map(([x, y]) => [1570 - x, y]).reverse()].map(([x, y]) => [250 + x / 3, y / 3]);
const CAR = both([[128, -30], [130, 0], [148, 110], [178, 190], [203, 245], [250, 297], [320, 330], [470, 350], [620, 359], [785, 362]]);
const ABOVE = both([[60, -30], [60, 200], [200, 262], [262, 303], [330, 328], [470, 346], [620, 354], [785, 357]]);

function trailer(car, look, model, img, blackOptic, ss) {
  const { width: w, channels: ch } = img, h = 128, out = Uint8Array.from(img.data);
  const { data } = drawView(car, look, model, 'ARA0', w, h, { blackOptic, ss: ss - 1, dy: 0 });
  const was = polyMask(w, h, [CAR], 1, 1), above = polyMask(w, h, [ABOVE], 1, 0.7);
  for (let i = 0; i < w * h; i++) {
    const m = above[i], a = data[4 * i + 3];
    if (!m) continue;
    for (let c = 0; c < 3; c++) {
      const under = (img.data[ch * i + c] / 255) * (1 - 0.8 * was[i]);        // next to the new car nothing of Audi's silver one is left
      out[ch * i + c] = Math.round(255 * clamp01((img.data[ch * i + c] / 255) * (1 - m) + m * (data[4 * i + c] + under * (1 - a))));
    }
  }
  return out;
}
