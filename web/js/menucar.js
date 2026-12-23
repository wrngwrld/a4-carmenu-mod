// The car in the main menu picture, drawn from the MMI's 3D model like on the other screens. Audi's picture is a render
// of the same model: its camera was found by fitting the model's outline and rims to it (within half a pixel). The
// headlights are Audi's own, fitted into the model's, which has hardly any detail there; so are the rings.
import { drawCar } from './draw.js';
import { MAT } from './kzb.js';
import { carPages } from './pages.js';
import { polyMask } from './raster.js';

// camera of the A4 Avant's picture (rows: right, up, forward); model.menu has the difference for other cars
const M = [[-0.5928, -0.02307, 0.80502, -0.21373], [0.12562, 0.98471, 0.12072, -0.87881], [0.79549, -0.17269, 0.58083, 24.29421]];
const F = 1419.41, CX = 165.5, CY = 86.5;
// Light and reflections are placed as in the car menu, seen by its camera: the lights of one of its pages, and a point
// for the paint's reflections that puts them along the shoulder line and lightly on hood and roof.
const EYE = [18.2, 3.6, 4.5], TURN = 92, TILT = -7.7, LIGHTS = 'Aussenbeleuchtung', SHINE = [31.2, -4.4, 24.5];
const GAIN = { [MAT.PAINT]: 0.5, [MAT.ALU]: 0.5, [MAT.PLASTIC]: 0.3, [MAT.PLASTIC_DARK]: 0.3 }, REAR = 1.6;      // reflections; rear lights' brightness

// the headlights' corners in Audi's picture and where the model has them (Avant, stock height)
const LAMPS = [{ from: [[200, 102.5], [209.4, 117.7], [253, 107.5]], to: [[196.9, 102.1], [205.6, 117.8], [252.5, 107.8]] },
  { from: [[320, 86.9], [313.1, 95.6], [328.1, 98.8]], to: [[319.4, 87.1], [311.9, 97.1], [325.6, 100.3]] }];
const FAR_LAMP = 0.85;                                 // the second one lies right of this share of the width
const RINGS = { box: [[278, 103], [302, 102], [302, 117], [278, 118]], shift: [-1.4, 1.5] };
const DOWN = 62.5;                                     // pixels per mesh unit that the front moves down when lowered

const rad = (a) => (a * Math.PI) / 180;
const [cy, sy, cx, sx] = [Math.cos(rad(TURN)), Math.sin(rad(TURN)), Math.cos(rad(TILT)), Math.sin(rad(TILT))];
const C = [[cy, sy * sx, sy * cx], [0, cx, -sx], [-sy, cy * sx, cy * cx]];      // the car menu's camera: columns right, up, back

/** maps the triangle a onto b */
function affine([[x0, y0], [x1, y1], [x2, y2]], b) {
  const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  return (x, y) => {
    const u = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d, v = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d;
    return [0, 1].map((i) => b[0][i] + u * (b[1][i] - b[0][i]) + v * (b[2][i] - b[0][i]));
  };
}

function scene(car, { scale, dx, dy }) {
  const page = carPages(car).find((p) => p.id === LIGHTS);
  const seen = (p, w) => M.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + w * r[3]);
  const place = (q, w) => C.map((r, i) => r[0] * q[0] + r[1] * q[1] - r[2] * q[2] + w * EYE[i]);
  const at = (p) => place(seen(p, 1), 1);
  return {
    place: at, turn: (n) => place(seen(n, 0), 0), eye: EYE,
    project: (p) => {
      const q = p.map((v, i) => v - EYE[i]), [x, y, z] = [0, 1, 2].map((c) => C[0][c] * q[0] + C[1][c] * q[1] + C[2][c] * q[2]);
      return [scale * (CX - (F * x) / z) + dx, scale * (CY + (F * y) / z) + dy, -z];
    },
    lights: car.lights('carMenu').map((l, i) => ({ ...l, pos: at(page.lights[i].pos), att: page.lights[i].att })),
    body: SHINE, glass: page.glass.map((v, i) => v + EYE[i]),
  };
}

/**
 * the picture's pixels (Uint8Array RGBA). car: the car menu file with the chosen wheels in it, img: Audi's picture,
 * look: {materials, atlasBW, cube [side, up, down], cubeWindow [side, up], dy} as for the preview (render.js), blackOptic
 */
export function menuCar(car, look, menu, img, blackOptic, ss = 4) {
  const { w, h, scale, dx, dy } = menu, { atlasBW, cube: [s, u, d], cubeWindow: [ws, wu] } = look;
  const materials = { ...look.materials };
  for (const [id, g] of Object.entries(GAIN)) if (blackOptic || +id !== MAT.ALU) materials[id] = { ...materials[id], cube: materials[id].cube.map((v) => v * g) };
  const rear = materials[MAT.REAR];
  materials[MAT.REAR] = { ...rear, ambient: rear.ambient.map((v) => v * REAR), diffuse: rear.diffuse.map((v) => v * REAR) };
  const { data, lamps } = drawCar({
    meshes: Object.fromEntries(['Exterior', 'Glas', 'Interior', 'Tires'].map((n) => [n, car.mesh(n)])), scene: scene(car, menu), w, h, ss,
    look: { materials, dy: look.dy, rgb: car.image('ATLAS_RGB').img, cube: [d, s, u, d, d, d], cubeWindow: [ws, ws, wu, ws, ws, ws],
      atlas: { width: 2048, height: 2048, channels: atlasBW.length > 2048 * 2048 ? 3 : 1, data: atlasBW } },
  });
  const put = ([x, y]) => [scale * x + dx, scale * y + dy], low = -look.dy * DOWN * scale;
  const audi = (x, y, c) => {
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
    const px = (a, b) => (a >= 0 && b >= 0 && a < w && b < h ? img.data[4 * (b * w + a) + c] / 255 : 0);
    return (px(x0, y0) * (1 - fx) + px(x0 + 1, y0) * fx) * (1 - fy) + (px(x0, y0 + 1) * (1 - fx) + px(x0 + 1, y0 + 1) * fx) * fy;
  };
  const toAudi = LAMPS.map((l) => affine(l.to.map(put), l.from.map(put)));
  const [rx, ry] = [RINGS.shift[0] * scale, RINGS.shift[1] * scale + low];
  const rings = polyMask(w, h, [RINGS.box.map(put).map(([x, y]) => [x + rx, y + ry])], 1, 0.8);
  const out = new Uint8Array(4 * w * h);
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) + 0.5, y = Math.floor(i / w) + 0.5, a = data[4 * i + 3], m = lamps[i], ring = rings[i];
    if (!a) continue;
    const from = m > 0 && toAudi[x > FAR_LAMP * w ? 1 : 0](x, y - low);
    for (let c = 0; c < 3; c++) {
      let v = data[4 * i + c];
      if (from) v = v * (1 - m) + audi(from[0], from[1], c) * m * a;
      if (ring > 0) v = Math.max(v, ring * (blackOptic ? 0.75 * audi(x - rx, y - ry, c) ** 1.5 : audi(x - rx, y - ry, c)));
      out[4 * i + c] = Math.round(255 * Math.min(1, v / a));
    }
    out[4 * i + 3] = Math.round(255 * a);
  }
  return out;
}
