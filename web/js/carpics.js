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
const SHINE = { MAINWIZARD0: [31.2, -4.4, 24.5], MEKKA_COMPASS0: [18.2, 1.6, 4.5], OPS0: [25.2, 0.1, 16.5], OPS1: [30, -20, 4.5],
  OPS2: [30, -20, 4.5], ARA0: [18.2, 3.6, 4.5], boot: [18.2, 3.6, 4.5] };
const LIFTED = ['MAINWIZARD0', 'MEKKA_COMPASS0'];
const GAIN = { [MAT.PAINT]: 0.5, [MAT.ALU]: 0.5, [MAT.PLASTIC]: 0.3, [MAT.PLASTIC_DARK]: 0.3 }, REAR = 1.6;      // reflections; rear lights' brightness

const rad = (a) => (a * Math.PI) / 180;
const [cy, sy, cx, sx] = [Math.cos(rad(TURN)), Math.sin(rad(TURN)), Math.cos(rad(TILT)), Math.sin(rad(TILT))];
const C = [[cy, sy * sx, sy * cx], [0, cx, -sx], [-sy, cy * sx, cy * cx]];      // the car menu's camera: columns right, up, back

/**
 * The view `name` of models.js in the car menu's scene: {R (3 x 3, by rows), t: the car's place; C: the camera's
 * directions (columns right, up, back), eye; F, cx, cy: focal length and middle in pixels; lights, body, glass; soft: with soft reflections;
 * lift: how many pixels higher than in Audi's picture}. h: the picture's height, low: how far the body is lowered
 */
export function viewScene(car, model, name, h = 0, low = 0) {
  // M: rows right, up, forward (each with its offset); side: the picture lies on its side, the light stays with the car
  const { M, F, cx: mx, cy: my, side } = model.views[name], page = carPages(car).find((p) => p.id === LIGHTS), rows = side ? [M[1], M[0].map((v) => -v), M[2]] : M;
  const R = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => C[i][0] * rows[0][j] + C[i][1] * rows[1][j] - C[i][2] * rows[2][j]));
  const t = [0, 1, 2].map((i) => C[i][0] * rows[0][3] + C[i][1] * rows[1][3] - C[i][2] * rows[2][3] + EYE[i]);
  const at = (p) => [0, 1, 2].map((i) => R[3 * i] * p[0] + R[3 * i + 1] * p[1] + R[3 * i + 2] * p[2] + t[i]);
  // Audi's pictures of the A4s end right below the tyres: the front of a very low car reaches further down, so it goes up by that much
  let lift = 0;
  if (low && LIFTED.includes(name)) {
    const { positions: p, count } = car.mesh('Exterior'), [, u, f] = rows, y = (v, a) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2] + v[3];
    for (let i = 0; i < count; i++) { const a = [p[3 * i], p[3 * i + 1] + low, p[3 * i + 2]]; lift = Math.max(lift, my - (F * y(u, a)) / y(f, a) + 0.5 - h); }
  }
  return { R, t, C: C.flatMap(([r, u, b]) => (side ? [-u, r, b] : [r, u, b])), eye: EYE, F, cx: mx, cy: my - lift, lift,
    lights: car.lights('carMenu').map((l, i) => ({ ...l, pos: at(page.lights[i].pos), att: page.lights[i].att })),
    body: (name === 'MAINWIZARD0' && model.menuShine) || SHINE[name], soft: name.startsWith('OPS'), glass: page.glass.map((v, i) => v + EYE[i]) };
}

// Audi's car fills its pictures to the edge; the RS4 is wider and is drawn a little smaller in two of them: [scale, x, y]
const SMALLER = { rs4: { MAINWIZARD0: [0.96, 5.3, 6], MEKKA_COMPASS0: [0.96, 2.9, 4.7] } };
/** the model with the pictures' cameras for these bumpers */
export function viewsFor(model, bumpers) {
  const small = SMALLER[bumpers];
  if (!small) return model;
  const views = Object.fromEntries(Object.entries(model.views).map(([n, v]) => { const [k, x, y] = small[n] || [1, 0, 0]; return [n, { ...v, F: k * v.F, cx: k * v.cx + x, cy: k * v.cy + y }]; }));
  return { ...model, views, small };
}

/** the materials as the pictures use them; full: the paint reflects as strongly as in the 3D car */
export function viewMaterials(from, blackOptic, full) {
  const m = { ...from };
  for (const id of Object.keys(m)) {
    const trim = +id === MAT.ALU || (id >= 350 && id < 360), g = trim ? GAIN[MAT.ALU] : full && +id === MAT.PAINT ? 1 : GAIN[id];
    if (g && (blackOptic || !trim)) m[id] = { ...m[id], cube: m[id].cube.map((v) => v * g) };
  }
  m[MAT.REAR] = { ...m[MAT.REAR], ambient: m[MAT.REAR].ambient.map((v) => v * REAR), diffuse: m[MAT.REAR].diffuse.map((v) => v * REAR) };
  return m;
}

export const fully = (model, name) => name === 'MAINWIZARD0' && !!model.menuShine;

/**
 * What takes the pictures: {view(name, w, h, dy) -> {data: RGBA 0..1, colours multiplied with the alpha; lamps: 0..1, how
 * much of a pixel the headlights cover}, dy: how far the body is lowered}. This one works without a graphics card, for the
 * build; the page has the same with one (render.js, camera). car: the car menu file with the chosen wheels in it, look:
 * {materials, atlasBW, cube, cubeWindow (reflections() in build.js), cubeSoft, dy}
 */
export function cpuCamera(car, model, look, blackOptic) {
  const S = [1024, 2048].find((q) => look.atlasBW.length === q * q || look.atlasBW.length === 3 * q * q);
  const { atlasBW, cube, cubeWindow, cubeSoft, dy } = look;
  const meshes = Object.fromEntries(['Exterior', 'Glas', 'Interior', 'Tires'].map((n) => [n, car.mesh(n)]));
  const materials = [false, true].map((full) => viewMaterials(look.materials, blackOptic, full));
  const drawn = { rgb: car.image('ATLAS_RGB').img, cube, cubeWindow,
    atlas: { width: S, height: S, channels: atlasBW.length > S * S ? 3 : 1, data: atlasBW } };
  return { dy, small: model.small, view(name, w, h, low = dy) {
    const { R, t, C: K, eye, F, cx: mx, cy: my, soft, lift, ...scene } = viewScene(car, model, name, h, low);
    const turn = (p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
    const drawing = drawCar({ meshes, w, h, ss: w * h < 40000 ? 4 : w * h < 100000 ? 3 : 2, look: { ...drawn, materials: materials[+fully(model, name)], cube: soft ? cubeSoft : cube, dy: low }, scene: { ...scene, eye, turn,
      place: (p) => { const q = turn(p); return [q[0] + t[0], q[1] + t[1], q[2] + t[2]]; },
      project: (p) => {
        const a = p[0] - eye[0], b = p[1] - eye[1], c = p[2] - eye[2], z = -(K[2] * a + K[5] * b + K[8] * c);
        return [mx + (F * (K[0] * a + K[3] * b + K[6] * c)) / z, my - (F * (K[1] * a + K[4] * b + K[7] * c)) / z, z];
      } } });
    return { ...drawing, lift };
  } };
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

const isMultiplied = new WeakMap();
/** does Audi keep the colours of this picture multiplied with the alpha? The MMI shows it as it is kept: a bright edge that is not multiplied becomes a
 *  dotted white line. In all main menu pictures and most others no colour is above its alpha; a few have them unmultiplied */
export function multiplied(img) {
  if (img.channels !== 4) return false;
  if (!isMultiplied.has(img)) {
    let edge = 0, above = 0;
    for (let i = 0, d = img.data; i < d.length; i += 4) if (d[i + 3] && d[i + 3] < 255) { edge++; if (Math.max(d[i], d[i + 1], d[i + 2]) > d[i + 3] + 2) above++; }
    isMultiplied.set(img, above < 0.02 * edge);
  }
  return isMultiplied.get(img);
}

/** one of the pictures (as from pictures() in build.js) in this look: its new pixels, kept as Audi keeps them */
export function carPicture(camera, model, picture, blackOptic) {
  const out = drawPicture(camera, model, picture, blackOptic);
  if (multiplied(picture.img)) for (let i = 0; i < out.length; i += 4) if (out[i + 3] < 255) for (let c = 0; c < 3; c++) out[i + c] = Math.round((out[i + c] * out[i + 3]) / 255);
  return out;
}

function drawPicture(camera, model, { img, id, kind }, blackOptic) {
  const { width: w, height: h } = img;
  if (kind === 'main') return mainMenu(camera, model, img, blackOptic);
  if (kind === 'ara') return trailer(camera, img);
  if (kind === 'ground') return onGround(camera, id, img);
  if (kind === 'floor') return onFloor(camera, id, img);
  // the parking aid's signs are drawn around the car at stock height
  return pixels(camera.view(id, w, h, kind === 'top' ? 0 : camera.dy).data);
}

// ------------------------------------------------------------------ pictures with a shadow

/** how much the car at stock height covers each pixel, one pixel larger all around */
function covered(camera, id, w, h) {
  const { data } = camera.view(id, w, h, 0), a = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = data[4 * i + 3];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) m = Math.max(m, a[Y * w + X]); }
      out[y * w + x] = m;
    }
  }
  return out;
}

/** main menu and compass of the other cars: Audi's shadow and reflection on the ground stay, with the new car on top. Where Audi's
 *  car was and the new one is not, the ground is the one below it; next to the car nothing is left over. */
function onGround(camera, id, img) {
  const { width: w, height: h, data: was } = img, { data } = camera.view(id, w, h), old = covered(camera, id, w, h), kept = multiplied(img);
  const out = new Float32Array(4 * w * h), bottom = Math.floor(0.5 * h);
  for (let x = 0; x < w; x++) {
    let ground = 0;                             // the shadow's strength, from the bottom up
    for (let y = h - 1; y >= 0; y--) {
      const i = y * w + x, a = data[4 * i + 3];
      let g = 0, c = [0, 0, 0];
      if (old[i] < 0.02) { g = was[4 * i + 3] / 255; c = [0, 1, 2].map((k) => (was[4 * i + k] / 255) * (kept ? 1 : g)); if (y < bottom || Math.max(...c) > 0.25) { g = 0; c = [0, 0, 0]; } ground = g; }
      else if (y >= bottom) g = ground;
      for (let k = 0; k < 3; k++) out[4 * i + k] = data[4 * i + k] + c[k] * (1 - a);
      out[4 * i + 3] = a + g * (1 - a);
    }
  }
  return pixels(out);
}

/** trailer assist of the other cars: the car on Audi's floor, which has nothing of the silver car left where the new one ends */
function onFloor(camera, id, img) {
  const { width: w, channels: ch } = img, h = Math.min(img.height, 160), out = Uint8Array.from(img.data);
  const { data } = camera.view(id, w, h, 0), old = covered(camera, id, w, h);
  for (let i = 0; i < w * h; i++) {
    const a = data[4 * i + 3];
    if (!old[i]) continue;
    for (let c = 0; c < 3; c++) out[ch * i + c] = Math.round(255 * clamp01(data[4 * i + c] + Math.min(img.data[ch * i + c] / 255, 0.06) * (1 - a)));
  }
  return out;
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

function mainMenu(camera, model, img, blackOptic) {
  const { width: w, height: h } = img, { scale, dx, dy } = model.menu;
  const { data, lamps, lift } = camera.view('MAINWIZARD0', w, h);
  const [k, kx, ky] = camera.small?.MAINWIZARD0 || [1, 0, 0];                 // the car drawn smaller than Audi's
  const put = ([x, y]) => [scale * x + dx, scale * y + dy], now = ([x, y]) => [k * x + kx, k * y + ky], low = -camera.dy * DOWN * scale * k - lift;
  const audi = (x, y, c) => {
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
    const px = (a, b) => (a >= 0 && b >= 0 && a < w && b < h ? img.data[4 * (b * w + a) + c] / 255 : 0);
    return (px(x0, y0) * (1 - fx) + px(x0 + 1, y0) * fx) * (1 - fy) + (px(x0, y0 + 1) * (1 - fx) + px(x0 + 1, y0 + 1) * fx) * fy;
  };
  const toAudi = LAMPS.map((l) => affine(l.to.map(put).map(now), l.from.map(put)));
  const [rx, ry] = [RINGS.shift[0] * scale * k, RINGS.shift[1] * scale * k + low];
  const rings = polyMask(w, h, [RINGS.box.map(put).map(now).map(([x, y]) => [x + rx, y + ry])], 1, 0.8);
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) + 0.5, y = Math.floor(i / w) + 0.5, a = data[4 * i + 3], m = lamps[i], ring = rings[i];
    if (!a || (!m && !ring)) continue;
    const from = m > 0 && toAudi[x > FAR_LAMP * w ? 1 : 0](x, y - low);
    for (let c = 0; c < 3; c++) {
      let v = data[4 * i + c];
      if (from) v = v * (1 - m) + audi(from[0], from[1], c) * m * a;
      if (ring > 0) v = Math.max(v, ring * (blackOptic ? (model.menuShine ? 0.3 : 0.75) * audi((x - rx - kx) / k, (y - ry - ky) / k, c) ** 1.5 : audi((x - rx - kx) / k, (y - ry - ky) / k, c)));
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

function trailer(camera, img) {
  const { width: w, channels: ch } = img, h = 128, out = Uint8Array.from(img.data);
  const { data } = camera.view('ARA0', w, h, 0);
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
