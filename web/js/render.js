// WebGL2 preview of the car menu model with the MMI's own data: meshes, materials, textures, reflection
// images and the lights of the two scenes. Shading is a per-pixel port of car_cubeMapShader and GlassShader
// Reflections are looked up from the scene's ReflectionAdjustment point (REFL).
import { fully, viewMaterials, viewScene } from './carpics.js';
import { isGlass, MAT } from './kzb.js';

const UNLIT = { [MAT.INTERIOR_BW]: 2, [MAT.INTERIOR_RGB]: 3 };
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
function lookAtRot(eye, target) {   // camera-to-world rotation (row-major)
  const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const fl = Math.hypot(...f); f.forEach((v, i) => (f[i] = v / fl));
  let r = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0];   // f x up
  const rl = Math.hypot(...r); r = r.map((v) => v / rl);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  // columns: right, up, back
  return [r[0], u[0], -f[0], r[1], u[1], -f[1], r[2], u[2], -f[2]];
}

// the two MMI scenes: car turn and scale, camera, field of view, and the part of the 800x480 screen shown
// Where the reflections are looked up from (the shaders' ReflectionAdjustment, in world space). The car's nodes
// bind it to a point + (18.2, 3.6, 4.5): in drive select their own ReflectionAdjustment_DS, in the car menu the
// (Window)ReflectionAdjustmentNode, which every page's animation clip places (here: 0_Default_Position).
// Only the glass in drive select is looked up from its point as it is (both seen in what the MMI hands to its graphics chip).
const EYE = [18.2, 3.6, 4.5], from = (p) => p.map((v, i) => v + EYE[i]);
const refl = (body, glass) => ({ body: from(body), glass: from(glass) }), reflDrive = (body, glass) => ({ body: from(body), glass });
const REFL = { driveSelect: reflDrive([64, 21, 92], [-20, 9, 26]), carMenu: refl([-29, -20, 38], [0, 7, 0]) };

// The car menu's sub-pages: the scene fills the 1024 pixel wide screen (camera B9_masterCam, 48.46 degrees across,
// aspect 1.667), the pictures lie in a frame 650 pixels wide and 480 high at its right edge.
export const PAGE = { w: 1024, h: 614.4, x: 375, y: 67.2, fw: 650, fh: 480, eye: [18.2, 3.6, 4.5], cam: mul3(mat3RotY(92), mat3RotX(-7.7)), fov: 48.46 };
function mat3RotZ(a) { const c = Math.cos(deg(a)), s = Math.sin(deg(a)); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
const euler = ([x, y, z]) => mul3(mat3RotZ(z), mul3(mat3RotY(y), mat3RotX(x)));
const apply = (R, p, t) => [0, 1, 2].map((i) => R[3 * i] * p[0] + R[3 * i + 1] * p[1] + R[3 * i + 2] * p[2] + t[i]);

/** a direction of the car (its own coordinates) on a page, in the scene's */
export const inScene = (page, v) => apply(euler(page.rot), v, [0, 0, 0]);

// Audi drive select, the MMI's screen of 1024 x 480 (in coordinates of PAGE: 67.2 further down). The car's view is 1440
// wide with 60 degrees across; its height was found with Audi's shadow picture and a photo. The mode's pictures lie in
// a group at (190, 194).
const DRIVE = { eye: [-1.65, 3.739, 14.3], cam: mat3RotX(-9), fov: 60, w: 1440, cx: 512, cy: 182, turn: 51, scale: 0.936, x: 190 - PAGE.x, y: 194 };

/** The floor behind it. On the MMI this is a picture of the menus, not part of the car's files: here it is calculated,
 *  tiles in the same perspective and a light above their middle. */
export function driveFloor() {
  const w = 1024, h = 548, data = new Uint8Array(w * h);
  const V = [[0, 6], [5, 9], [20, 21], [35, 37], [45, 47], [55, 56], [65, 63], [66, 80], [68, 66], [70, 58], [74, 54], [80, 49], [90, 43], [100, 38], [140, 40], [180, 42], [290, 43], [410, 40], [548, 39]];
  const level = (y) => { let k = 1; while (V[k][0] < y && k < V.length - 1) k++; const [[a, p], [b, q]] = [V[k - 1], V[k]]; return p + ((q - p) * (y - a)) / (b - a); };
  const line = (d, px) => {                         // a dark joint with a light edge; px: its width
    const dark = Math.max(0, Math.min(1, px / 2 + 0.5 - Math.abs(d))), edge = Math.max(0, 1 - Math.abs(d - px / 2 - 0.6));
    return (1 - 0.92 * dark) * (1 + 0.32 * edge * Math.min(1, px));
  };
  for (let y = 0; y < h; y++) {
    const c = level(y), t = Math.max(0, Math.min(1, (y - 60) / 25)), depth = y + 15.7, col = 0.2154 * depth;
    let row = 1;
    if (y > 70) {
      const n = Math.round((1000 / depth - 2.311) / 0.2823), at = 1000 / (2.311 + 0.2823 * n) - 15.7, step = 0.2823e-3 * depth * depth;
      row = line(at - y, step * 0.03);
    }
    for (let x = 0; x < w; x++) {
      const dx = x - 510, glow = 1 / (1 + (dx / 230) ** 2), light = 0.12 + 0.88 / (1 + (dx / 335) ** 2);
      let v = c * (glow + (light - glow) * t);
      if (y > 70) { const u = dx / col - 0.5; v *= row * line((u - Math.round(u)) * col * (dx < 0 ? -1 : 1), col * 0.022); }
      data[y * w + x] = Math.min(255, v + 0.5);
    }
  }
  return { width: w, height: h, channels: 1, data };
}

const VIEWS = {
  driveSelect: { lights: 'driveSelect', turn: 51, scale: 0.936, eye: [-1.65, 3.739, 14.3], cam: mat3RotX(-9), fov: 34, crop: [325, 195, 630, 371] },
  carMenu: { lights: 'carMenu', turn: 0, scale: 1, eye: [18.2, 3.6, 4.5], cam: mul3(mat3RotY(92), mat3RotX(-7.7)), fov: 30, crop: [560, 180, 800, 319] },
};

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// ------------------------------------------------------------------ shaders
// The car: Materials/car_cubeMapShader and GlassShader. As on the MMI the lights are worked out per vertex, only the
// reflection per pixel, and a normal that points away from the viewer stays as it is.
const VS = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec2 aUv;
uniform mat4 uModel, uViewProj; uniform mat3 uNrm;
uniform vec3 uAmb, uDif, uSpec, uEye; uniform float uExp;
uniform vec3 uLPos[2], uLCol[2]; uniform float uLAtt[2];
out vec3 vPos; out vec3 vNrm; out vec2 vUv; out vec3 vAd; out vec3 vSp;
void main() {
  vec4 p = uModel * vec4(aPos, 1.0);
  vec3 n = normalize(uNrm * aNrm), V = normalize(p.xyz - uEye);
  vAd = uAmb; vSp = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    vec3 L = normalize(uLPos[k] - p.xyz), H = normalize(-V + L);
    vAd += max(dot(L, n), 0.0) * uDif * uLAtt[k] * uLCol[k];
    vSp += uSpec * pow(max(dot(n, H), 0.0), uExp) * uLAtt[k] * uLCol[k];
  }
  vPos = p.xyz; vNrm = n; vUv = vec2(aUv.x, 1.0 - aUv.y);
  gl_Position = uViewProj * p;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNrm; in vec2 vUv; in vec3 vAd; in vec3 vSp;
uniform int uMode;                  // 0 lit grey atlas, 1 lit RGB atlas, 2/3 unlit, 4 glass, 5 only where it is
uniform sampler2D uBW, uRGB; uniform samplerCube uCube, uCubeWin;
uniform vec3 uCubeCol; uniform float uBlend; uniform bool uWindow;
uniform vec3 uRA;
out vec4 o;
void main() {
  if (uMode == 5) { o = vec4(1.0); return; }
  vec3 tex = (uMode == 1 || uMode == 3) ? texture(uRGB, vUv).rgb : texture(uBW, vUv).rgb;
  if (uMode == 2 || uMode == 3) { o = vec4(tex, 1.0); return; }
  vec3 R = reflect(normalize(vPos - uRA), normalize(vNrm));
  if (uMode == 4) { o = vec4(vSp + (uWindow ? texture(uCubeWin, R).rgb : texture(uCube, R).rgb) * uCubeCol, uBlend); return; }
  o = vec4(vAd * tex + vSp + texture(uCube, R).rgb * uCubeCol, 1.0);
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

// floor, horizon, shadow and the pictures of the car menu's pages: common_textured, common_coloredAlpha
const TX_VS = `#version 300 es
in vec3 aPos; in vec2 aUv; uniform mat4 uMvp; out vec2 vUv;
void main() { vUv = aUv; gl_Position = uMvp * vec4(aPos, 1.0); }`;
const TX_FS = `#version 300 es
precision mediump float; in vec2 vUv; uniform sampler2D uTex; uniform float uGain; uniform int uKind; out vec4 o;
void main() {
  vec4 t = texture(uTex, vUv);
  if (uKind == 1) o = vec4(0.0, 0.0, 0.0, t.r) * uGain;       // black, cut out by a grey picture
  else o = t * uGain;                                          // stored with the alpha multiplied in
}`;

// the body texture in the paint: Audi's grey one, what its texels are (build.js, atlasMasks) and the paint's colours
const PT_VS = `#version 300 es
in vec2 aP; void main() { gl_Position = vec4(aP, 0.0, 1.0); }`;
const PT_FS = `#version 300 es
precision highp float; uniform sampler2D uGrey, uRegion, uTable; uniform float uFrame; out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float g = texelFetch(uGrey, p, 0).r; int r = int(texelFetch(uRegion, p, 0).r * 255.0 + 0.5);
  o = vec4(r == 1 ? texelFetch(uTable, ivec2(int(g * 255.0 + 0.5), 0), 0).rgb : vec3(r == 2 ? g * uFrame : r == 3 && uFrame < 1.0 ? g * 0.09 : g), 1.0);
}`;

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
    this.viewName = 'driveSelect';
    this.orbit = { yaw: -40, pitch: 12, dist: 15 };
    this.setUp();
  }

  /** what is on the graphics card from the start. Again when a phone has taken it all away in the meantime (webglcontextrestored): then
   *  the meshes and pictures have to be given again, too */
  setUp() {
    const { gl } = this;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.car = program(gl, VS, FS);
    this.bg = program(gl, BG_VS, BG_FS);
    this.sh = program(gl, SH_VS, SH_FS);
    this.tx = program(gl, TX_VS, TX_FS);
    this.pt = program(gl, PT_VS, PT_FS);
    this.quads = gl.createBuffer();
    this.overlays = [];
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.floor = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floor);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-4.2, -1.95, 4.2, -1.95, 4.2, 1.95, -4.2, -1.95, 4.2, 1.95, -4.2, 1.95]), gl.STATIC_DRAW);
    this.tex = {};
    this.given = {};                      // by texture: the picture it was made from
    this.parts = this.painted = this.mirror = this.gridBuf = null;
    this.scene = false;
  }

  /** has the texture this picture already? While a slider moves, only what it changes goes to the graphics card */
  has(key, img) {
    if (this.given[key] === img) return true;
    this.given[key] = img;
    return false;
  }

  /** the bound texture is drawn from smaller copies where it is small, and sharp at a slant (as in the car's files, buildCarmenu in build.js) */
  smooth(slant = 8) {
    const { gl } = this, sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.max(1, slant));
  }

  /** the meshes of a car, in place of the last one's */
  setMeshes(meshes) {
    this.parts ||= [];
    for (const [name, m] of Object.entries(meshes)) this.setMesh(name, m);
  }

  /** add or replace one mesh. It is drawn with the next look: a new car's meshes do not fit the last one's paint */
  setMesh(name, m) {
    const gl = this.gl, vbo = gl.createBuffer(), data = new Float32Array(m.count * 8);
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
    const subs = m.subs.map((s) => {
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, s.indices, gl.STATIC_DRAW);
      return { mat: s.mat, ibo, count: s.indices.length };
    });
    gl.bindVertexArray(null);
    const part = { name, vao, vbo, subs, lowered: name !== 'Tires' && name !== 'Reflection' }, i = this.parts.findIndex((p) => p.name === name);
    if (i < 0) { this.parts.push(part); return; }
    const old = this.parts[i];
    gl.deleteVertexArray(old.vao);
    for (const buffer of [old.vbo, ...old.subs.map((x) => x.ibo)]) gl.deleteBuffer(buffer);
    this.parts[i] = part;
  }

  /** what surrounds the car in the car menu: {grid: mesh, reflection: mesh, images: {grid, horizon, shade, shadow}, slant: how sharp the floor is at one} */
  setScene({ grid, reflection, images, slant }) {
    const { parts } = this;
    this.parts = this.mirror ? [this.mirror] : [];                      // built like the car's meshes, drawn separately
    this.setMesh('Reflection', reflection);
    [this.mirror] = this.parts;
    this.parts = parts;
    const verts = [];
    for (const { indices } of grid.subs) {
      for (const v of indices) verts.push(...[0, 1, 2].map((c) => grid.positions[3 * v + c]), grid.uvs[2 * v], 1 - grid.uvs[2 * v + 1]);
    }
    const gl = this.gl;
    this.gridBuf ||= gl.createBuffer();
    this.gridCount = verts.length / 5;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gridBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    for (const [k, img] of Object.entries(images)) this.picture('scene_' + k, img, k === 'grid', slant);
    this.scene = true;
    this.draw();
  }

  /** an RGBA texture from a decoded picture of any kind */
  picture(key, img, tiled = false, slant = 8) {
    if (this.has(key, img)) return;
    const gl = this.gl, n = img.width * img.height, ch = img.channels, px = new Uint8Array(4 * n);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) px[4 * i + c] = img.data[ch * i + (ch > 2 ? c : 0)];
      px[4 * i + 3] = ch === 2 || ch === 4 ? img.data[ch * i + ch - 1] : 255;
    }
    const t = this.tex[key] ||= gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, img.width, img.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (tiled) this.smooth(slant); else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = tiled ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  /** page of the car menu (models.js) and its pictures: [{img, x, y, turn}] */
  setPage(page, overlays) {
    this.page = page;
    this.overlays = overlays.map(({ img, x, y, turn, scale: [sx, sy] = [1, 1] }, i) => {
      this.picture('overlay' + i, img);
      return { key: 'overlay' + i, x, y, turn, w: img.width * sx, h: img.height * sy };
    });
    this.draw();
  }

  /** textured triangles; verts: Float32Array of x y z u v, or a buffer with a count */
  textured(key, mvp, verts, { kind = 0, gain = 1, count = 0 } = {}) {
    const gl = this.gl, T = this.tx;
    gl.useProgram(T.p);
    gl.bindVertexArray(null);
    if (count) gl.bindBuffer(gl.ARRAY_BUFFER, verts);
    else { gl.bindBuffer(gl.ARRAY_BUFFER, this.quads); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW); }
    const locs = [['aPos', 3, 0], ['aUv', 2, 12]].map(([a, size, off]) => {
      const l = gl.getAttribLocation(T.p, a);
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 20, off);
      return l;
    });
    gl.uniformMatrix4fv(T.u.uMvp, false, mvp);
    gl.uniform1i(T.u.uTex, 0); gl.uniform1i(T.u.uKind, kind); gl.uniform1f(T.u.uGain, gain);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[key]);
    gl.drawArrays(gl.TRIANGLES, 0, count || verts.length / 5);
    locs.forEach((l) => gl.disableVertexAttribArray(l));
  }

  /** a picture at x, y (pixels of the page's frame), turned clockwise by some degrees about that corner */
  sprite(key, win, x, y, w, h, kind = 0, turn = 0) {
    const X = (v) => (2 * (PAGE.x + v - win.x0)) / win.w - 1, Y = (v) => 1 - (2 * (PAGE.y + v - win.y0)) / win.h;
    const c = Math.cos(deg(turn)), s = Math.sin(deg(turn));
    const at = (u, v) => [X(x + u * w * c - v * h * s), Y(y + u * w * s + v * h * c), 0, u, v];
    this.textured(key, IDENTITY, [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]].flatMap(([u, v]) => at(u, v)), { kind });
  }

  texture2d(key, w, h, format, data) {
    const gl = this.gl;
    let t = this.tex[key];
    if (!t) { t = this.tex[key] = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_2D, t);
    const internal = format === 'R' ? gl.LUMINANCE : gl.RGB8, fmt = format === 'R' ? gl.LUMINANCE : gl.RGB;   // grey in all three channels
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, fmt, gl.UNSIGNED_BYTE, data);
    this.smooth();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = key === 'shadow' ? gl.CLAMP_TO_EDGE : gl.REPEAT;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  cube(key, faces, size) {
    if (this.has(key, faces)) return;
    const gl = this.gl;
    let t = this.tex[key];
    if (!t) { t = this.tex[key] = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
    const format = faces[0].length > size * size ? gl.RGB : gl.LUMINANCE;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    faces.forEach((f, i) => gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, format, size, size, 0, format, gl.UNSIGNED_BYTE, f));
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);        // some cars' files say no to this, but it is closer to pictures of the real screen, which the MMI smooths at the end
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /**
   * look: {materials, atlasRGB {w,h,data}, cube, cubeWindow (reflections() in build.js), shadow {w,h,data}, dy,
   *        lights: {driveSelect, carMenu}}
   * Only what is given is replaced.
   */
  setLook(look) {
    this.look = { ...this.look, ...look };
    if (look.atlasRGB) this.texture2d('rgb', look.atlasRGB.w, look.atlasRGB.h, 'RGB', look.atlasRGB.data);
    if (look.shadow) this.texture2d('shadow', look.shadow.w, look.shadow.h, 'R', look.shadow.data);
    if (look.cube) this.cube('cube', look.cube, 256);
    if (look.cubeWindow) this.cube('cubeWin', look.cubeWindow, 256);
    if (look.cubeSoft) this.cube('cubeSoft', look.cubeSoft, 256);
    if (look.horizon) this.picture('scene_horizon', look.horizon);
    if (look.floor) this.picture('drivefloor', look.floor);
    this.draw();
  }

  /** the body texture's source, a square: Audi's grey picture (with the chosen wheels) and what its texels are (null: leave them) */
  setBody(name, grey, region) {
    const gl = this.gl, S = this.bodySize = Math.sqrt(grey.length);
    for (const [key, data] of [['grey_', grey], ['region_', region || new Uint8Array(grey.length)]]) {
      const t = this.tex[key + name] ||= gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, S, S, 0, gl.RED, gl.UNSIGNED_BYTE, data);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    }
  }

  /** paints the body texture. table: 256 times [r, g, b], frame: brightness of grille frame and roof rails */
  paint(name, table, frame) {
    const gl = this.gl, S = this.bodySize, P = this.pt;
    if (this.painted && this.paintedSize !== S) { gl.deleteFramebuffer(this.painted); gl.deleteTexture(this.tex.bw); this.painted = null; }
    if (!this.painted) {
      this.paintedSize = S;
      this.painted = gl.createFramebuffer();
      this.tex.bw = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex.bw);
      gl.texStorage2D(gl.TEXTURE_2D, Math.log2(S) + 1, gl.RGBA8, S, S);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.painted);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex.bw, 0);
    }
    const t = this.tex.table ||= gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, 256, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, Uint8Array.from(table.flat()));
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.painted);
    gl.viewport(0, 0, S, S);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(P.p);
    [['uGrey', 'grey_' + name], ['uRegion', 'region_' + name], ['uTable', 'table']].forEach(([u, k], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[k]); gl.uniform1i(P.u[u], i); });
    gl.uniform1f(P.u.uFrame, frame);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const loc = gl.getAttribLocation(P.p, 'aP');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(loc);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.bw);
    this.smooth();
  }

  /** takes the pictures of the other screens in the present look, as cpuCamera in carpics.js */
  photographer(car, model, blackOptic) {
    const { look } = this, materials = [false, true].map((full) => viewMaterials(look.materials, blackOptic, full));
    return { dy: look.dy, small: model.small, view: (name, w, h, dy = look.dy) => {
      this.look = { ...look, materials: materials[+fully(model, name)], dy };
      const scene = viewScene(car, model, name, h, dy);
      try { return { ...this.photo(scene, w, h, name === 'MAINWIZARD0'), lift: scene.lift }; } finally { this.look = look; }
    } };
  }

  photo({ R, t, C, eye, F, cx, cy, lights, body, glass, soft }, w, h, wantLamps) {
    const gl = this.gl, W = 2 * w, H = 2 * h, n = 0.5;            // twice as large and with multisampling, then made smaller
    const target = (format, samples, width, height, depth) => {
      const fb = gl.createFramebuffer(), made = [];
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      for (const [f, at] of [[format, gl.COLOR_ATTACHMENT0], ...(depth ? [[gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] : [])]) {
        const rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, rb);
        made.push(rb);
      }
      return { fb, drop() { gl.deleteFramebuffer(fb); made.forEach((rb) => gl.deleteRenderbuffer(rb)); } };
    };
    const many = target(gl.RGBA8, 4, W, H, true), one = target(gl.RGBA8, 0, W, H), small = target(gl.RGBA8, 0, w, h);
    const read = () => {
      const px = new Uint8Array(4 * w * h);
      for (const [from, to, tw, th, how] of [[many, one, W, H, gl.NEAREST], [one, small, w, h, gl.LINEAR]]) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fb);
        gl.blitFramebuffer(0, 0, W, H, 0, 0, tw, th, gl.COLOR_BUFFER_BIT, how);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.fb);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
    // upside down, so that the first row read is the top one
    const proj = frustum((-cx * n) / F, ((w - cx) * n) / F, (cy * n) / F, (-(h - cy) * n) / F, n, 100);
    const cam = { R, t, s: 1, eye, refl: { body, glass }, lamps: lights, soft, photo: true }, vp = mul4(proj, view(C, eye));
    const clear = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, many.fb); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
    clear();
    this.drawCar(cam, vp, this.parts);
    const px = read(), data = new Float32Array(px.length), lamps = new Float32Array(w * h);
    for (let i = 0; i < px.length; i++) data[i] = px[i] / 255;
    if (wantLamps) {
      clear();
      this.drawCar(cam, vp, this.parts, MAT.HEADLIGHT_GLASS);
      const m = read();
      for (let i = 0; i < lamps.length; i++) lamps[i] = m[4 * i + 3] / 255;
    }
    for (const x of [many, one, small]) x.drop();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { data, lamps };
  }

  setView(name) { this.viewName = name; this.draw(); }

  camera() {
    const W = this.canvas.width, H = this.canvas.height, aspect = W / H, n = 0.5, f = 100;
    if (this.viewName === 'orbit') {
      const o = this.orbit, target = o.target || [0, 0.8, 0];
      const cy = Math.cos(deg(o.pitch));
      const eye = [target[0] + o.dist * cy * Math.sin(deg(o.yaw)), target[1] + o.dist * Math.sin(deg(o.pitch)), target[2] + o.dist * cy * Math.cos(deg(o.yaw))];
      const t = Math.tan(deg(11)) * n;
      return { eye, C: lookAtRot(eye, target), proj: frustum(-t * aspect, t * aspect, -t, t, n, f), lights: 'carMenu', R: mat3RotY(0), s: 1,
        refl: { body: eye, glass: eye } };          // no screen of the MMI: real reflections, they move as you turn
    }
    if (this.viewName === 'driveSelect' && this.drive) {
      // right-aligned part of the screen, like the car menu's pages
      const w = Math.min(PAGE.w, Math.max(PAGE.fw, PAGE.fh * aspect)), h = w / aspect;
      const win = { w, h, x0: PAGE.w - w, y0: PAGE.h / 2 - h / 2 }, top = win.y0 - PAGE.y, k = (2 * Math.tan(deg(DRIVE.fov / 2)) * n) / DRIVE.w;
      const proj = frustum((win.x0 - DRIVE.cx) * k, (win.x0 + w - DRIVE.cx) * k, (DRIVE.cy - top - h) * k, (DRIVE.cy - top) * k, n, f);
      return { eye: DRIVE.eye, C: DRIVE.cam, proj, lights: 'driveSelect', R: mat3RotY(DRIVE.turn), s: this.look.driveScale || DRIVE.scale, win, drive: true };
    }
    if (this.viewName === 'carMenu' && this.page && this.scene) {
      const P = this.page, R = euler(P.rot);
      // right-aligned part of the screen, as high as the screen, at least as wide as the page's frame
      const w = Math.min(PAGE.w, Math.max(PAGE.fw, PAGE.fh * aspect)), h = w / aspect;
      const win = { w, h, x0: PAGE.w - w, y0: PAGE.h / 2 - h / 2 };
      const tx = Math.tan(deg(PAGE.fov / 2)) * n, k = (2 * tx) / PAGE.w;
      const proj = frustum((win.x0 - PAGE.w / 2) * k, tx, -(h / 2) * k, (h / 2) * k, n, 1200);
      return { eye: PAGE.eye, C: PAGE.cam, proj, lights: 'carMenu', R, s: 1, t: P.pos, win, refl: refl(P.body, P.glass),
        lamps: this.look.lights.carMenu.map((l, i) => ({ ...l, pos: apply(R, P.lights[i].pos, P.pos), att: P.lights[i].att })) };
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
    return { eye: v.eye, C: v.cam, proj: frustum(l, r, b, t, n, f), lights: v.lights, R: mat3RotY(v.turn), s: v.scale };
  }

  draw() {
    const gl = this.gl, L = this.look;
    if (!this.parts || !L || !L.materials) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const [cw, ch] = this.size || [Math.round(this.canvas.clientWidth * dpr), Math.round(this.canvas.clientHeight * dpr)];
    if (cw && ch && (this.canvas.width !== cw || this.canvas.height !== ch)) { this.canvas.width = cw; this.canvas.height = ch; }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const cam = this.camera();
    const vp = mul4(cam.proj, view(cam.C, cam.eye));

    if (cam.drive) this.drawDrive(cam.win, false); else if (cam.win) this.drawFloor(cam, vp); else this.drawStudio(cam, vp);
    const page = cam.win && !cam.drive ? this.page : {};
    if (!page.hidden) this.drawCar(page.shift ? { ...cam, t: apply(cam.R, page.shift.car, cam.t) } : cam, vp, this.parts);
    if (cam.drive) this.drawDrive(cam.win, true); else if (cam.win) this.drawOverlays(cam.win);
  }

  /** what the preview shows now, w x h pixels, drawn onto a 2D canvas (at x, y) */
  snapshot(g, x, y, w, h) {
    this.size = [w, h];
    try { this.draw(); g.drawImage(this.canvas, x, y); } finally { this.size = null; this.draw(); }
  }

  /** plain background with the car's shadow */
  drawStudio(cam, vp) {
    const gl = this.gl;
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
  }

  /** drive select's mode: [{img, x, y, kind}], kind: 'floor', 'shadow' (black, cut out) or 'top' (over the car) */
  setDrive(pictures) {
    this.drive = pictures.map(({ img, ...p }, i) => { this.picture('drive' + i, img); return { ...p, key: 'drive' + i, w: img.width, h: img.height }; });
    this.draw();
  }

  drawDrive(win, top) {
    const gl = this.gl;
    if (!top) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (!top) this.sprite('drivefloor', win, -PAGE.x, 0, PAGE.w, 548);
    for (const o of this.drive) if ((o.kind === 'top') === top) this.sprite(o.key, win, DRIVE.x + o.x, DRIVE.y + o.y, o.w, o.h, o.kind === 'shadow' ? 1 : 0);
    gl.disable(gl.BLEND);
  }

  /** the car menu's scene (Scenes/B9_grid): horizon, the car mirrored in the floor, floor, shadow */
  drawFloor(cam, vp) {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // the horizon tilts with the car but does not turn with it; a plane of 500 x 70 at (-450, 27, 0)
    const [rx, ry, rz] = this.page.rot;
    const far = mul4(vp, model(mul3(euler([rx, ry, rz]), mat3RotY(-ry)), 1, cam.t));
    const [y0, y1] = [27 - 35, 27 + 35], z = 250, x = -450;
    this.textured('scene_horizon', far, [x, y1, z, 0, 0, x, y0, z, 0, 1, x, y0, -z, 1, 1, x, y1, z, 0, 0, x, y0, -z, 1, 1, x, y1, -z, 1, 0]);
    if (!this.page.hidden) this.drawCar({ ...cam, t: apply(cam.R, this.page.shift.mirror, cam.t) }, vp, [this.mirror]);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { floor, shadow, pole } = this.page.shift, at = ({ pos }, R = cam.R, s = 1) => mul4(vp, model(R, s, apply(cam.R, pos, cam.t)));
    this.textured('scene_grid', at(floor, cam.R, floor.size[0]), this.gridBuf, { gain: 0.92, count: this.gridCount });
    if (this.page.id === 'Serviceintervalle') {          // the lifting platform's column
      const [w, h] = pole.size.map((v) => v / 2);
      this.textured('scene_pole', at(pole, mul3(cam.R, euler(pole.rot))), [-w, h, 0, 0, 0, -w, -h, 0, 0, 1, w, -h, 0, 1, 1, -w, h, 0, 0, 0, w, -h, 0, 1, 1, w, h, 0, 1, 0]);
    }
    const { shade = 1 } = this.page;
    if (shade && this.page.id !== 'Oelstand') {
      const [w, d] = shadow.size.map((v) => v / 2);
      this.textured('scene_shadow', at(shadow), [-w, 0, -d, 0, 0, w, 0, -d, 1, 0, w, 0, d, 1, 1, -w, 0, -d, 0, 0, w, 0, d, 1, 1, -w, 0, d, 0, 1], { kind: 1, gain: shade });
    }
  }

  /** the page's pictures and the fade to black towards the menu list */
  drawOverlays(win) {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const o of this.overlays) this.sprite(o.key, win, o.x, o.y, o.w, o.h, 0, o.turn);
    this.sprite('scene_shade', win, 0, -200, PAGE.fw, PAGE.fh + 400, 1);
    if (win.x0 < PAGE.x) {
      const x = Math.ceil(((PAGE.x - win.x0) / win.w) * this.canvas.width);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, x, this.canvas.height);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST);
    }
    gl.disable(gl.BLEND);
  }

  /** only: a glass material, drawn white where it is seen (over what is there already) */
  drawCar(cam, vp, parts, only = 0) {
    const gl = this.gl, L = this.look;
    const P = this.car;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uViewProj, false, vp);
    gl.uniform3fv(P.u.uEye, cam.eye);
    const lights = cam.lamps || L.lights[cam.lights], points = cam.refl || (cam.lights === 'driveSelect' && L.driveRefl && reflDrive(...L.driveRefl)) || REFL[cam.lights];
    gl.uniform3fv(P.u.uLPos, lights.flatMap((l) => l.pos));
    gl.uniform3fv(P.u.uLCol, lights.flatMap((l) => l.color));
    const nrm = new Float32Array([cam.R[0], cam.R[3], cam.R[6], cam.R[1], cam.R[4], cam.R[7], cam.R[2], cam.R[5], cam.R[8]]);
    gl.uniformMatrix3fv(P.u.uNrm, false, nrm);
    [['uBW', 'bw', gl.TEXTURE_2D], ['uRGB', 'rgb', gl.TEXTURE_2D], ['uCube', cam.soft ? 'cubeSoft' : 'cube', gl.TEXTURE_CUBE_MAP], ['uCubeWin', 'cubeWin', gl.TEXTURE_CUBE_MAP]]
      .forEach(([u, k, target], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(target, this.tex[k]); gl.uniform1i(P.u[u], i); });

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    if (!only) gl.clear(gl.DEPTH_BUFFER_BIT);
    const pass = (glass) => {
      for (const part of parts) {
        gl.bindVertexArray(part.vao);
        // lowering: the node's TranslationY, in the car's own frame (before the scene's turn and scale)
        const dy = part.lowered ? L.dy : 0;
        gl.uniformMatrix4fv(P.u.uModel, false, model(cam.R, cam.s, apply(cam.R, [0, dy * cam.s, 0], cam.t || [0, 0, 0])));
        for (const s of part.subs) {
          if (only ? s.mat !== only : isGlass(s.mat) !== glass) continue;
          const m = L.materials[s.mat];
          const mode = only ? 5 : glass ? 4 : s.mat in UNLIT ? UNLIT[s.mat] : s.mat === MAT.REAR ? 1 : 0;
          gl.uniform1i(P.u.uMode, mode);
          gl.uniform3fv(P.u.uRA, part.lowered ? points[glass ? 'glass' : 'body'] : m?.at || [0, 0, 0]);   // the wheels' and the mirrored car's nodes set no point
          if (m) {
            gl.uniform3fv(P.u.uAmb, m.ambient); gl.uniform3fv(P.u.uDif, m.diffuse); gl.uniform3fv(P.u.uSpec, m.spec);
            gl.uniform3fv(P.u.uCubeCol, m.cube); gl.uniform1f(P.u.uExp, m.exp);
            gl.uniform1f(P.u.uBlend, m.blend ?? 1); gl.uniform1i(P.u.uWindow, m.window);
            gl.uniform1fv(P.u.uLAtt, glass ? m.lc : lights.map((l) => l.att));
          }
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.ibo);
          gl.drawElements(gl.TRIANGLES, s.count, gl.UNSIGNED_INT, 0);
        }
      }
    };
    if (!only) pass(false);
    // through the windows the MMI shows no other pane from behind (CullMode of Composers/Carmenuepass_transparent, only there). photo()'s pictures
    // are upside down, and the ones the build draws have both sides (draw.js)
    if (!cam.photo) gl.enable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    pass(true);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(null);
  }

  /** drag to turn, wheel or two fingers to zoom (switches to the free view) */
  enableOrbit(onSwitch) {
    const c = this.canvas, down = new Map();            // the fingers on the canvas (or the mouse): where they are
    const turn = (yaw, pitch, zoom) => {
      const o = this.orbit;
      if (this.viewName !== 'orbit') { this.viewName = 'orbit'; onSwitch?.('orbit'); }
      o.yaw += yaw; o.pitch = Math.max(-5, Math.min(70, o.pitch + pitch)); o.dist = Math.max(7, Math.min(30, o.dist * zoom));
      this.draw();
    };
    const apart = () => { const [a, b] = [...down.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
    c.addEventListener('pointerdown', (e) => { down.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); });
    for (const ev of ['pointerup', 'pointercancel']) c.addEventListener(ev, (e) => down.delete(e.pointerId));
    c.addEventListener('pointermove', (e) => {
      const from = down.get(e.pointerId), to = [e.clientX, e.clientY];
      if (!from) return;
      const was = down.size > 1 && apart();
      down.set(e.pointerId, to);
      if (was) turn(0, 0, was / apart()); else turn((from[0] - to[0]) * 0.4, (to[1] - from[1]) * 0.3, 1);
    });
    c.addEventListener('wheel', (e) => { e.preventDefault(); turn(0, 0, 1 + e.deltaY * 0.001); }, { passive: false });
  }
}
