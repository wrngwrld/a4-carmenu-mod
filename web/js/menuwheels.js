// The wheels in the main menu picture. That picture is Audi's render of the same 3D model, but with the A5's rims.
// (the A4 Avant's; models.js has the difference for other cars). Its camera was found by fitting the model's outline and rims to the picture (within half a pixel). With it, the
// chosen wheels (the A4's too) are drawn into the picture at their exact place; Audi's tyre and shadows around them stay.
import { polyMask } from './raster.js';

const M = [[-0.5928, -0.02307, 0.80502, -0.21373], [0.12562, 0.98471, 0.12072, -0.87881], [0.79549, -0.17269, 0.58083, 24.29421]];
const F = 1419.41, CX = 165.5, CY = 86.5, EYE = [-19.342, 5.056, -13.833];
const WHEELS = [-2.2235, 2.00537], AXLE = 0.4896, LIP = 1.341, EDGE = 0.413;       // the car's visible side: z < 0
const SS = 5;
const KEY = [-0.3, 0.9, -0.3], SIDE = [0.45, 0.25, -0.86];                         // light from above, and towards the viewer

const projection = ({ scale, dx, dy }) => (x, y, z) => {
  const [a, b, c] = M.map((r) => r[0] * x + r[1] * y + r[2] * z + r[3]);
  return [scale * (CX + (F * a) / c) + dx, scale * (CY - (F * b) / c) + dy, c];
};
const dot = (n, l) => Math.max(0, (n[0] * l[0] + n[1] * l[1] + n[2] * l[2]) / (Math.hypot(...n) * Math.hypot(...l) || 1));

/** {mask, value} for a car's main menu picture (menu: from models.js, its size and place): where the wheels are drawn (0..1) and their brightness (0..1).
 *  mesh: Tires with the wheels in it, atlas: the body texture's pixels (2048 x 2048, grey), rim: its material;
 *  lit: the rim's texture has light painted in already (Audi's), so it gets less here */
export function menuWheels(mesh, atlas, rim, menu, lit = false) {
  const { w, h } = menu, project = projection(menu);
  const [ambient, key, side] = lit ? [0.68, 0.3, 0.2] : [0.65, 0.85, 0.6];
  const W = w * SS, H = h * SS, depth = new Float32Array(W * H).fill(Infinity), fine = new Float32Array(W * H);
  const n = mesh.positions.length / 3, at = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = project(mesh.positions[3 * i], mesh.positions[3 * i + 1], mesh.positions[3 * i + 2]);
    at[3 * i] = x * SS; at[3 * i + 1] = y * SS; at[3 * i + 2] = z;
  }
  for (const { mat, indices } of mesh.subs) {
    for (let t = 0; t < indices.length; t += 3) {
      const v = [indices[t], indices[t + 1], indices[t + 2]];
      if (mesh.positions[3 * v[0] + 2] > 0) continue;
      let facing = 0;
      for (const i of v) for (let a = 0; a < 3; a++) facing += mesh.normals[3 * i + a] * (EYE[a] - mesh.positions[3 * i + a]);
      if (facing <= 0) continue;
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = v.flatMap((i) => [at[3 * i], at[3 * i + 1], at[3 * i + 2]]);
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const x1 = Math.min(W - 1, Math.max(ax, bx, cx) - 0.5), y1 = Math.min(H - 1, Math.max(ay, by, cy) - 0.5);
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); y <= y1; y++) {
        for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); x <= x1; x++) {
          const X = x + 0.5, Y = y + 0.5;
          const b = ((cx - X) * (ay - Y) - (cy - Y) * (ax - X)) / area, c = ((ax - X) * (by - Y) - (ay - Y) * (bx - X)) / area, a = 1 - b - c;
          if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
          const z = a * az + b * bz + c * cz, i = y * W + x;
          if (z >= depth[i]) continue;
          depth[i] = z;
          const mix = (arr, k, o) => a * arr[k * v[0] + o] + b * arr[k * v[1] + o] + c * arr[k * v[2] + o];
          const tx = Math.floor(mix(mesh.uvs, 2, 0) * 2048) & 2047, ty = Math.floor((1 - mix(mesh.uvs, 2, 1)) * 2048) & 2047;
          const tex = atlas[ty * 2048 + tx] / 255;
          const nrm = [mix(mesh.normals, 3, 0), mix(mesh.normals, 3, 1), mix(mesh.normals, 3, 2)];
          const deep = Math.min(1, Math.max(0, (LIP + mix(mesh.positions, 3, 2) - 0.03) / 0.12));      // darker inside the rim
          fine[i] = mat === rim ? Math.min(1, 1.1 * tex ** 1.1 * (1 - 0.5 * deep) * (ambient + key * dot(nrm, KEY) ** 2 + side * dot(nrm, SIDE) ** 6)) : tex * 0.75;
        }
      }
    }
  }
  const value = new Float32Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) value[Math.floor(y / SS) * w + Math.floor(x / SS)] += fine[y * W + x] / (SS * SS);
  const circles = WHEELS.map((cx) => Array.from({ length: 72 }, (_, i) => {
    const a = (i * Math.PI) / 36;
    return project(cx + EDGE * Math.cos(a), AXLE + EDGE * Math.sin(a), -LIP).slice(0, 2);
  }));
  return { mask: polyMask(w, h, circles, 1, 0.4), value };
}
