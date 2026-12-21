// WebGL2 preview of the car menu model with the MMI's own data: meshes, materials, textures, reflection
// images and the lights of the two scenes. Shading is a per-pixel port of car_cubeMapShader and GlassShader
// (as tools/render_car.py). Reflections are looked up from the scene's ReflectionAdjustment point (REFL_DS).
import { MAT } from './kzb.js';

const GLASS = new Set([MAT.GLASS, MAT.HEADLIGHT_GLASS]);
const UNLIT = { [MAT.INTERIOR_BW]: 2, [MAT.INTERIOR_RGB]: 3 };
const KNOWN = new Set([335, 336, 337, 338, 339, 340, 341, 344, 345, 298, 299]);

// ------------------------------------------------------------------ small matrix helpers (column-major)
const deg = (a) => (a * Math.PI) / 180;
function mat3RotY(a) { const c = Math.cos(deg(a)), s = Math.sin(deg(a)); return [c, 0, s, 0, 1, 0, -s, 0, c]; }   // row-major
function mat3RotX(a) { const c = Math.cos(deg(a)), s = Math.sin(deg(a)); return [1, 0, 0, 0, c, -s, 0, s, c]; }
function mul3(a, b) {   // row-major 3x3
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[3 * r + c] = a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c];
  return o;
}
/** model: row-major rotation R, uniform scale s, translation t -> column-major mat4 */
function model(R, s, t) {
  return new Float32Array([R[0] * s, R[3] * s, R[6] * s, 0, R[1] * s, R[4] * s, R[7] * s, 0, R[2] * s, R[5] * s, R[8] * s, 0, t[0], t[1], t[2], 1]);
}
/** view from a camera-to-world rotation C (row-major) and eye */
function view(C, e) {
  // world -> camera = C^T (p - e)
  const m = new Float32Array(16);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) m[4 * c + r] = C[3 * c + r];
    m[12 + r] = -(C[r] * e[0] + C[3 + r] * e[1] + C[6 + r] * e[2]);
  }
  m[15] = 1;
  return m;
}
function frustum(l, r, b, t, n, f) {
  return new Float32Array([2 * n / (r - l), 0, 0, 0, 0, 2 * n / (t - b), 0, 0, (r + l) / (r - l), (t + b) / (t - b), -(f + n) / (f - n), -1,
    0, 0, -2 * f * n / (f - n), 0]);
}
function mul4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[4 * k + r] * b[4 * c + k];
    o[4 * c + r] = s;
  }
  return o;
}
function lookAtRot(eye, target) {   // camera-to-world rotation (row-major), as render_car.look_at
  const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const fl = Math.hypot(...f); f.forEach((v, i) => (f[i] = v / fl));
  let r = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0];   // f x up
  const rl = Math.hypot(...r); r = r.map((v) => v / rl);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  // columns: right, up, back
  return [r[0], u[0], -f[0], r[1], u[1], -f[1], r[2], u[2], -f[2]];
}

// the two MMI scenes: car turn and scale, camera, field of view, and the part of the 800x480 screen shown
// Where the reflections are looked up from (the shader's ReflectionAdjustment). In drive select the car's
// prefab nodes carry ReflectionAdjustment_DS (Prefabs/AU492/b9/Au492/Exterior and …/Glas), in the car's own
// frame; this matches photos of the real screen. Elsewhere the materials' own value, 0, is used.
const REFL_DS = { body: [64, 21, 92], glass: [-20, 9, 26] };

export const VIEWS = {
  driveSelect: { refl: REFL_DS, lights: 'driveSelect', turn: 51, scale: 0.936, eye: [-1.65, 3.739, 14.3], cam: mat3RotX(-9), fov: 34, crop: [325, 195, 630, 371] },
  carMenu: { lights: 'carMenu', turn: 0, scale: 1, eye: [18.2, 3.6, 4.5], cam: mul3(mat3RotY(92), mat3RotX(-7.7)), fov: 30, crop: [560, 180, 800, 319] },
};

// ------------------------------------------------------------------ shaders
const VS = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec2 aUv;
uniform mat4 uModel, uViewProj; uniform mat3 uNrm;
out vec3 vPos; out vec3 vNrm; out vec2 vUv;
void main() {
  vec4 p = uModel * vec4(aPos, 1.0);
  vPos = p.xyz; vNrm = uNrm * aNrm; vUv = vec2(aUv.x, 1.0 - aUv.y);
  gl_Position = uViewProj * p;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNrm; in vec2 vUv;
uniform int uMode;                  // 0 lit grey atlas, 1 lit RGB atlas, 2/3 unlit, 4 glass
uniform sampler2D uBW, uRGB; uniform samplerCube uCube, uCubeWin;
uniform vec3 uAmb, uDif, uSpec, uCubeCol; uniform float uExp, uBlend;
uniform vec3 uLPos[2], uLCol[2]; uniform float uLAtt[2];
uniform vec3 uEye, uRA;
out vec4 o;
void main() {
  vec3 tex = (uMode == 1 || uMode == 3) ? texture(uRGB, vUv).rgb : vec3(texture(uBW, vUv).r);
  if (uMode == 2 || uMode == 3) { o = vec4(tex, 1.0); return; }
  vec3 n = normalize(vNrm), V = normalize(vPos - uEye);
  if (dot(n, V) > 0.0) n = -n;                                  // two-sided
  vec3 ad = uAmb, sp = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    vec3 L = normalize(uLPos[k] - vPos), H = normalize(-V + L);
    ad += max(dot(L, n), 0.0) * uDif * uLAtt[k] * uLCol[k];
    sp += uSpec * pow(max(dot(n, H), 0.0), uExp) * uLAtt[k] * uLCol[k];
  }
  vec3 R = reflect(normalize(vPos - uRA), n);
  if (uMode == 4) { o = vec4(sp + texture(uCubeWin, R).r * uCubeCol, uBlend); return; }
  o = vec4(ad * tex + sp + texture(uCube, R).r * uCubeCol, 1.0);
}`;
const BG_VS = `#version 300 es
in vec2 aP; out float vY;
void main() { vY = 0.5 - 0.5 * aP.y; gl_Position = vec4(aP, 0.0, 1.0); }`;
const BG_FS = `#version 300 es
precision mediump float; in float vY; out vec4 o;
void main() { o = vec4((0.13 - 0.07 * vY) * vec3(1.0, 1.02, 1.08), 1.0); }`;
const SH_VS = `#version 300 es
in vec2 aP; uniform mat4 uModel, uViewProj; out vec2 vUv;
void main() { vUv = vec2(aP.x / 8.4 + 0.5, 1.0 - (aP.y / 3.9 + 0.5)); gl_Position = uViewProj * uModel * vec4(aP.x, 0.0, aP.y, 1.0); }`;
const SH_FS = `#version 300 es
precision mediump float; in vec2 vUv; uniform sampler2D uShadow; out vec4 o;
void main() { o = vec4(0.0, 0.0, 0.0, 0.85 * texture(uShadow, vUv).r); }`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, gl.getActiveUniform(p, i).name);
  }
  return { p, u };
}

export class Preview {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 is not available in this browser');
    this.gl = gl;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.car = program(gl, VS, FS);
    this.bg = program(gl, BG_VS, BG_FS);
    this.sh = program(gl, SH_VS, SH_FS);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.floor = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floor);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-4.2, -1.95, 4.2, -1.95, 4.2, 1.95, -4.2, -1.95, 4.2, 1.95, -4.2, 1.95]), gl.STATIC_DRAW);
    this.tex = {};
    this.viewName = 'driveSelect';
    this.orbit = { yaw: -40, pitch: 12, dist: 15 };
  }

  /** meshes of the car (once per file) */
  setMeshes(meshes) {
    this.parts = [];
    for (const [name, m] of Object.entries(meshes)) this.setMesh(name, m);
  }

  /** add or replace one mesh */
  setMesh(name, m) {
    const gl = this.gl;
    {
      const vbo = gl.createBuffer(), data = new Float32Array(m.count * 8);
      for (let v = 0; v < m.count; v++) {
        data.set(m.positions.subarray(3 * v, 3 * v + 3), 8 * v);
        data.set(m.normals.subarray(3 * v, 3 * v + 3), 8 * v + 3);
        data.set(m.uvs.subarray(2 * v, 2 * v + 2), 8 * v + 6);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      for (const [attr, size, off] of [['aPos', 3, 0], ['aNrm', 3, 12], ['aUv', 2, 24]]) {
        const loc = gl.getAttribLocation(this.car.p, attr);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, off);
      }
      const subs = m.subs.filter((s) => KNOWN.has(s.mat)).map((s) => {
        const ibo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, s.indices, gl.STATIC_DRAW);
        return { mat: s.mat, ibo, count: s.indices.length };
      });
      gl.bindVertexArray(null);
      const part = { name, vao, vbo, subs, lowered: name !== 'AU492_Tires' };
      const i = this.parts.findIndex((p) => p.name === name);
      if (i >= 0) {                       // free the old buffers
        const old = this.parts[i];
        gl.deleteVertexArray(old.vao);
        if (old.vbo) gl.deleteBuffer(old.vbo);
        for (const s of old.subs) gl.deleteBuffer(s.ibo);
        this.parts[i] = part;
      } else this.parts.push(part);
    }
    this.draw?.();
  }

  texture2d(key, w, h, format, data) {
    const gl = this.gl;
    let t = this.tex[key];
    if (!t) { t = this.tex[key] = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_2D, t);
    const internal = format === 'R' ? gl.R8 : gl.RGB8, fmt = format === 'R' ? gl.RED : gl.RGB;
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, fmt, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = key === 'shadow' ? gl.CLAMP_TO_EDGE : gl.REPEAT;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  cube(key, faces, size) {
    const gl = this.gl;
    let t = this.tex[key];
    if (!t) { t = this.tex[key] = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
    faces.forEach((f, i) => gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, f));
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /**
   * look: {materials, atlasBW (2048² grey), atlasRGB {w,h,data}, cube [side, up, down] grey 256²,
   *        cubeWindow [side, up], shadow {w,h,data}, dy, lights: {driveSelect, carMenu}}
   * Only what is given is replaced.
   */
  setLook(look) {
    this.look = { ...this.look, ...look };
    if (look.atlasBW) this.texture2d('bw', 2048, 2048, 'R', look.atlasBW);
    if (look.atlasRGB) this.texture2d('rgb', look.atlasRGB.w, look.atlasRGB.h, 'RGB', look.atlasRGB.data);
    if (look.shadow) this.texture2d('shadow', look.shadow.w, look.shadow.h, 'R', look.shadow.data);
    // Car_Cube_Map slots (+x -x +y -y +z -z): side, side, up, down, down, down (as render_car.py)
    if (look.cube) { const [s, u, d] = look.cube; this.cube('cube', [s, s, u, d, d, d], 256); }
    if (look.cubeWindow) { const [s, u] = look.cubeWindow; this.cube('cubeWin', [s, s, u, s, s, s], 256); }
    this.draw();
  }

  setView(name) { this.viewName = name; this.draw(); }

  camera() {
    const W = this.canvas.width, H = this.canvas.height, aspect = W / H, n = 0.5, f = 100;
    if (this.viewName === 'orbit') {
      const o = this.orbit, target = [0, 0.8, 0];
      const cy = Math.cos(deg(o.pitch));
      const eye = [target[0] + o.dist * cy * Math.sin(deg(o.yaw)), target[1] + o.dist * Math.sin(deg(o.pitch)), target[2] + o.dist * cy * Math.cos(deg(o.yaw))];
      const t = Math.tan(deg(11)) * n;
      return { eye, C: lookAtRot(eye, target), proj: frustum(-t * aspect, t * aspect, -t, t, n, f), lights: 'carMenu', R: mat3RotY(0), s: 1 };
    }
    const v = VIEWS[this.viewName];
    // the MMI's projection (800x480, fov vertical), cut to the crop; widened to the canvas' aspect
    const ty = Math.tan(deg(v.fov / 2)) * n, tx = ty * 800 / 480;
    let [x0, y0, x1, y1] = v.crop;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let w = x1 - x0, h = y1 - y0;
    if (w / h < aspect) w = h * aspect; else h = w / aspect;
    x0 = cx - w / 2; x1 = cx + w / 2; y0 = cy - h / 2; y1 = cy + h / 2;
    const l = (x0 / 400 - 1) * tx, r = (x1 / 400 - 1) * tx, t = (1 - y0 / 240) * ty, b = (1 - y1 / 240) * ty;
    const R = mat3RotY(v.turn), toWorld = (q) => [0, 1, 2].map((i) => v.scale * (R[3 * i] * q[0] + R[3 * i + 1] * q[1] + R[3 * i + 2] * q[2]));
    const refl = v.refl && { body: toWorld(v.refl.body), glass: toWorld(v.refl.glass) };
    return { eye: v.eye, C: v.cam, proj: frustum(l, r, b, t, n, f), lights: v.lights, R, s: v.scale, refl };
  }

  draw() {
    const gl = this.gl, L = this.look;
    if (!this.parts || !L || !L.materials) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const cw = Math.round(this.canvas.clientWidth * dpr), ch = Math.round(this.canvas.clientHeight * dpr);
    if (cw && ch && (this.canvas.width !== cw || this.canvas.height !== ch)) { this.canvas.width = cw; this.canvas.height = ch; }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const cam = this.camera();
    const vp = mul4(cam.proj, view(cam.C, cam.eye));

    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(this.bg.p);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    let loc = gl.getAttribLocation(this.bg.p, 'aP');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const base = model(cam.R, cam.s, [0, 0, 0]);
    gl.useProgram(this.sh.p);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floor);
    loc = gl.getAttribLocation(this.sh.p, 'aP');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(this.sh.u.uModel, false, base);
    gl.uniformMatrix4fv(this.sh.u.uViewProj, false, vp);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.shadow);
    gl.uniform1i(this.sh.u.uShadow, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disableVertexAttribArray(loc);

    const P = this.car;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uViewProj, false, vp);
    gl.uniform3fv(P.u.uEye, cam.eye);
    const lights = L.lights[cam.lights];
    gl.uniform3fv(P.u.uLPos, lights.flatMap((l) => l.pos));
    gl.uniform3fv(P.u.uLCol, lights.flatMap((l) => l.color));
    const nrm = new Float32Array([cam.R[0], cam.R[3], cam.R[6], cam.R[1], cam.R[4], cam.R[7], cam.R[2], cam.R[5], cam.R[8]]);
    gl.uniformMatrix3fv(P.u.uNrm, false, nrm);
    [['uBW', 'bw', gl.TEXTURE_2D], ['uRGB', 'rgb', gl.TEXTURE_2D], ['uCube', 'cube', gl.TEXTURE_CUBE_MAP], ['uCubeWin', 'cubeWin', gl.TEXTURE_CUBE_MAP]]
      .forEach(([u, k, target], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(target, this.tex[k]); gl.uniform1i(P.u[u], i); });

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const pass = (glass) => {
      for (const part of this.parts) {
        gl.bindVertexArray(part.vao);
        // lowering: the node's TranslationY, in the car's own frame (before the scene's turn and scale)
        const dy = part.lowered ? L.dy : 0;
        gl.uniformMatrix4fv(P.u.uModel, false, model(cam.R, cam.s, [0, dy * cam.s, 0]));
        for (const s of part.subs) {
          if (GLASS.has(s.mat) !== glass) continue;
          const m = L.materials[s.mat];
          const mode = glass ? 4 : s.mat in UNLIT ? UNLIT[s.mat] : s.mat === MAT.REAR ? 1 : 0;
          gl.uniform1i(P.u.uMode, mode);
          gl.uniform3fv(P.u.uRA, cam.refl ? (glass ? cam.refl.glass : cam.refl.body) : [0, 0, 0]);
          if (m) {
            gl.uniform3fv(P.u.uAmb, m.ambient); gl.uniform3fv(P.u.uDif, m.diffuse); gl.uniform3fv(P.u.uSpec, m.spec);
            gl.uniform3fv(P.u.uCubeCol, m.cube); gl.uniform1f(P.u.uExp, m.exp);
            gl.uniform1f(P.u.uBlend, m.blend ?? 1);
            gl.uniform1fv(P.u.uLAtt, glass ? m.lc : lights.map((l) => l.att));
          }
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.ibo);
          gl.drawElements(gl.TRIANGLES, s.count, gl.UNSIGNED_INT, 0);
        }
      }
    };
    pass(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    pass(true);
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  /** drag to turn, wheel to zoom (switches to the free view) */
  enableOrbit(onSwitch) {
    let last = null;
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { last = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointerup', () => { last = null; });
    c.addEventListener('pointermove', (e) => {
      if (!last) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1];
      last = [e.clientX, e.clientY];
      if (this.viewName !== 'orbit') { this.viewName = 'orbit'; onSwitch?.('orbit'); }
      this.orbit.yaw -= dx * 0.4;
      this.orbit.pitch = Math.max(-5, Math.min(70, this.orbit.pitch + dy * 0.3));
      this.draw();
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.viewName !== 'orbit') { this.viewName = 'orbit'; onSwitch?.('orbit'); }
      this.orbit.dist = Math.max(7, Math.min(30, this.orbit.dist * (1 + e.deltaY * 0.001)));
      this.draw();
    }, { passive: false });
  }
}
