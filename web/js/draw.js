// Draws the car from the MMI's 3D model into a picture, without a graphics card (the build runs in a worker, the tests
// in Node). The same calculation as the preview's shaders (render.js): light per vertex, reflection per pixel.
import { isGlass, MAT } from './kzb.js';

const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** a texture's value at u, v (between its texels, repeated); tex: {width, height, channels, data} */
function sample({ width: w, height: h, channels: ch, data }, u, v, out) {
  const x = u * w - 0.5, y = v * h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const xa = ((x0 % w) + w) % w, xb = (xa + 1) % w, ya = ((y0 % h) + h) % h, yb = (ya + 1) % h;
  for (let c = 0; c < 3; c++) {
    const k = ch > 2 ? c : 0;
    out[c] = ((data[ch * (ya * w + xa) + k] * (1 - fx) + data[ch * (ya * w + xb) + k] * fx) * (1 - fy)
      + (data[ch * (yb * w + xa) + k] * (1 - fx) + data[ch * (yb * w + xb) + k] * fx) * fy) / 255;
  }
}

/** a reflection in a direction; faces: +x -x +y -y +z -z, null for a black one, else size x size, grey or in colour */
function sampleCube(faces, size, x, y, z, out) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let f, s, t, m;
  if (ax >= ay && ax >= az) { m = ax; f = x > 0 ? 0 : 1; s = x > 0 ? -z : z; t = -y; }
  else if (ay >= az) { m = ay; f = y > 0 ? 2 : 3; s = x; t = y > 0 ? z : -z; }
  else { m = az; f = z > 0 ? 4 : 5; s = z > 0 ? x : -x; t = -y; }
  const d = faces[f];
  if (!d) { out[0] = out[1] = out[2] = 0; return; }
  const px = Math.min(size - 1, Math.max(0, ((s / m + 1) / 2) * size - 0.5)), py = Math.min(size - 1, Math.max(0, ((t / m + 1) / 2) * size - 0.5));
  const x0 = Math.floor(px), y0 = Math.floor(py), x1 = Math.min(size - 1, x0 + 1), y1 = Math.min(size - 1, y0 + 1), fx = px - x0, fy = py - y0;
  const ch = d.length > size * size ? 3 : 1, a = ch * (y0 * size + x0), b = ch * (y0 * size + x1), c = ch * (y1 * size + x0), e = ch * (y1 * size + x1);
  for (let q = 0; q < 3; q++) {
    const k = ch > 1 ? q : 0;
    out[q] = ((d[a + k] * (1 - fx) + d[b + k] * fx) * (1 - fy) + (d[c + k] * (1 - fx) + d[e + k] * fx) * fy) / 255;
  }
}

/**
 * {data: Float32Array RGBA 0..1, colours multiplied with the alpha; lamps: 0..1, how much of a pixel the headlights cover}.
 * meshes: {Exterior, Glas, Interior, Tires}; look: {materials, atlas, rgb, cube, cubeWindow (six faces each), dy}
 * scene: {place(p) -> scene, turn(n) -> scene, project(scene) -> [x, y, depth], eye, lights: [{pos, color, att}], body, glass}
 */
export function drawCar({ meshes, look, scene, w, h, ss = 4 }) {
  const W = w * ss, H = h * ss, depth = new Float32Array(W * H).fill(Infinity), px = new Float32Array(4 * W * H), lamp = new Uint8Array(W * H);
  const { eye, lights } = scene, t3 = [0, 0, 0], shine = [0, 0, 0], drawn = [W, H, 0, 0];           // drawn: the part of the picture with something in it
  const pass = (glass) => {
    for (const [name, mesh] of Object.entries(meshes)) {
      const own = name !== 'Tires', n = mesh.count, dy = own ? look.dy : 0;
      if (!mesh.subs.some((s) => isGlass(s.mat) === glass)) continue;
      const pos = new Float32Array(3 * n), nrm = new Float32Array(3 * n), at = new Float32Array(3 * n);
      for (let i = 0; i < n; i++) {
        const p = scene.place([mesh.positions[3 * i], mesh.positions[3 * i + 1] + dy, mesh.positions[3 * i + 2]]);
        pos.set(p, 3 * i); at.set(scene.project(p), 3 * i);
        nrm.set(unit(scene.turn([mesh.normals[3 * i], mesh.normals[3 * i + 1], mesh.normals[3 * i + 2]])), 3 * i);
      }
      for (const { mat, indices } of mesh.subs) {
        if (isGlass(mat) !== glass) continue;
        const flat = mat === MAT.INTERIOR_BW || mat === MAT.INTERIOR_RGB, m = look.materials[mat];
        if (!flat && !m) continue;
        const ra = own ? (glass ? scene.glass : scene.body) : m?.at;
        const tex = mat === MAT.REAR || mat === MAT.INTERIOR_RGB ? look.rgb : look.atlas, cube = m?.window ? look.cubeWindow : look.cube;
        const lit = new Float32Array(6 * n), done = new Uint8Array(n);       // light per vertex: ambient + diffuse, shine
        const light = (i) => {
          if (done[i]) return;
          done[i] = 1;
          const p = pos.subarray(3 * i, 3 * i + 3), N = nrm.subarray(3 * i, 3 * i + 3), V = unit([p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]]);
          for (let c = 0; c < 3; c++) lit[6 * i + c] = m.ambient[c];
          lights.forEach((l, k) => {
            const L = unit([l.pos[0] - p[0], l.pos[1] - p[1], l.pos[2] - p[2]]), Hv = unit([L[0] - V[0], L[1] - V[1], L[2] - V[2]]);
            const a = glass ? m.lc[k] : l.att, d = Math.max(0, L[0] * N[0] + L[1] * N[1] + L[2] * N[2]) * a;
            const s = Math.max(0, N[0] * Hv[0] + N[1] * Hv[1] + N[2] * Hv[2]) ** m.exp * a;
            for (let c = 0; c < 3; c++) { lit[6 * i + c] += d * m.diffuse[c] * l.color[c]; lit[6 * i + 3 + c] += s * m.spec[c] * l.color[c]; }
          });
        };
        for (let t = 0; t < indices.length; t += 3) {
          const i = indices[t], j = indices[t + 1], k = indices[t + 2];
          const ax = at[3 * i] * ss, ay = at[3 * i + 1] * ss, bx = at[3 * j] * ss, by = at[3 * j + 1] * ss, cx = at[3 * k] * ss, cy = at[3 * k + 1] * ss;
          const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
          if (Math.abs(area) < 1e-9) continue;
          const xe = Math.min(W - 1, Math.max(ax, bx, cx) - 0.5), ye = Math.min(H - 1, Math.max(ay, by, cy) - 0.5);
          const xs = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), ys = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
          if (xs > xe || ys > ye) continue;
          drawn[0] = Math.min(drawn[0], xs); drawn[1] = Math.min(drawn[1], ys); drawn[2] = Math.max(drawn[2], xe + 1); drawn[3] = Math.max(drawn[3], ye + 1);
          if (!flat) { light(i); light(j); light(k); }
          const za = 1 / at[3 * i + 2], zb = 1 / at[3 * j + 2], zc = 1 / at[3 * k + 2];
          for (let y = ys; y <= ye; y++) {
            for (let x = xs, inside = false; x <= xe; x++) {
              const X = x + 0.5, Y = y + 0.5;
              let b = ((cx - X) * (ay - Y) - (cy - Y) * (ax - X)) / area, c = ((ax - X) * (by - Y) - (ay - Y) * (bx - X)) / area, a = 1 - b - c;
              if (a < -1e-6 || b < -1e-6 || c < -1e-6) { if (inside) break; continue; }
              inside = true;
              a *= za; b *= zb; c *= zc;                                  // right in perspective
              const z = 1 / (a + b + c), o = y * W + x;
              if (z >= depth[o]) continue;
              a *= z; b *= z; c *= z;
              const mix = (arr, s, q) => a * arr[s * i + q] + b * arr[s * j + q] + c * arr[s * k + q];
              if (mat === MAT.HEADLIGHT_GLASS) lamp[o] = 1;
              if (!glass) { depth[o] = z; sample(tex, mix(mesh.uvs, 2, 0), 1 - mix(mesh.uvs, 2, 1), t3); }
              if (flat) { for (let q = 0; q < 3; q++) px[4 * o + q] = t3[q]; px[4 * o + 3] = 1; continue; }
              let nx = mix(nrm, 3, 0), ny = mix(nrm, 3, 1), nz = mix(nrm, 3, 2);
              const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
              const vx = mix(pos, 3, 0) - ra[0], vy = mix(pos, 3, 1) - ra[1], vz = mix(pos, 3, 2) - ra[2], d = 2 * (vx * nx + vy * ny + vz * nz);
              const keep = glass ? 1 - m.blend : 0;
              sampleCube(cube, 256, vx - d * nx, vy - d * ny, vz - d * nz, shine);
              for (let q = 0; q < 3; q++) {
                const v = mix(lit, 6, 3 + q) + shine[q] * m.cube[q] + (glass ? 0 : mix(lit, 6, q) * t3[q]);
                px[4 * o + q] = Math.min(1, v + px[4 * o + q] * keep);
              }
              px[4 * o + 3] = glass ? m.blend + px[4 * o + 3] * keep : 1;
            }
          }
        }
      }
    }
  };
  pass(false); pass(true);
  const data = new Float32Array(4 * w * h), lamps = new Float32Array(w * h), f = 1 / (ss * ss);
  for (let y = drawn[1]; y < drawn[3]; y++) {
    for (let x = drawn[0]; x < drawn[2]; x++) {
      const o = y * W + x, i = Math.floor(y / ss) * w + Math.floor(x / ss);
      for (let c = 0; c < 4; c++) data[4 * i + c] += px[4 * o + c] * f;
      if (lamp[o]) lamps[i] += f;
    }
  }
  return { data, lamps };
}
