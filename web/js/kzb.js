// Reading the car's .kzb files (Kanzi): directory, property records, meshes and images. Everything is found by its name in
// the file, so one code reads every car; what the parts are called in each car's file is in models.js.
// That references in the data are 1-based numbers (first all files, then the property names) was worked out by
// HightowerxXXx (https://github.com/HightowerxXXx/MHI2Q_CarMenu_Editor, MIT).
import { decodeJpeg, isJpeg } from './jpeg.js';
import { decodePng, pngLength } from './png.js';

/** property names (/PropertyTypeLibrary/...) */
export const P = {
  AMBIENT: 'Ambient', DIFFUSE: 'Diffuse', CUBEMAP: 'CubemapColor', SPECULAR: 'SpecularColor', SPEC_EXP: 'SpecularExponent',
  GLASS_OPACITY: 'BlendIntensity', GLASS_LC0: 'lightConstant0', GLASS_LC1: 'lightConstant1',
  LIGHT_COLOR: 'PointLightColor', LIGHT_ATT: 'PointLightAttenuation', SRT: 'Transformation',
};
// the materials' numbers in this code; meshes are read with these, whatever the number in their file is. Cars with other
// materials say in models.js (mats) what theirs are called; 346 to 347: more glass, from 350: more trims, from 360: the rest
export const MAT = { ALU: 335, PAINT: 336, PLASTIC: 337, PLASTIC_DARK: 338, REAR: 339, RIM: 340, RUBBER: 341,
  GLASS: 344, HEADLIGHT_GLASS: 345, INTERIOR_BW: 298, INTERIOR_RGB: 299 };
const MAT_NAMES = {
  335: 'car_cubeMapShader/B9_Alu', 336: 'car_cubeMapShader/B9_CarPaintMaterial', 337: 'car_cubeMapShader/B9_Plastic',
  338: 'car_cubeMapShader/B9_Plastic_darker', 339: 'car_cubeMapShader/B9_RearLights', 340: 'car_cubeMapShader/B9_rim',
  341: 'car_cubeMapShader/B9_Rubber', 344: 'GlassShader/Glass_New', 345: 'GlassShader/Scheinwerfer_Glass',
};
const INSIDE = { 298: 'car_surfaceShader/InteriorBWMaterial', 299: 'car_surfaceShader/InteriorRGBMaterial' };
export const isGlass = (mat) => mat >= 344 && mat <= 347;

/** the file's directory: entries (path -> [offset, size]) and what the reference numbers in the data mean (ref) */
function readDirectory(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), entries = {}, ref = [null];
  if (dv.getUint32(0) !== 0x2e4b5a42) throw new Error('not a .kzb file');
  let p = 0x40;
  const u32 = () => { p += 4; return dv.getUint32(p - 4); };
  const text = () => {
    const n = dv.getUint16(p), s = String.fromCharCode(...bytes.subarray(p + 2, p + 2 + n));
    p = (p + 2 + n + 3) & ~3;
    return s;
  };
  const file = (base) => { const off = u32(), size = u32(); p += 8; const path = `${base}/${text()}`; entries[path] = [off, size]; ref.push(path); };
  const folder = (base) => {
    p += 4;
    const path = `${base}/${text()}`;
    for (let n = u32(); n--;) folder(path);
    for (let n = u32(); n--;) file(path);
  };
  for (let n = dv.getUint32(0x3c); n--;) folder('');
  for (let n = u32(); n--;) file('');
  for (let n = u32(); n--;) ref.push('/' + text());
  if (ref.length - 1 !== dv.getUint32(0x30)) throw new Error('.kzb directory not understood');
  return { entries, ref };
}

const IMAGES = '/Resource Files/Images/';

export const HALF = new Float32Array(65536);
for (let h = 0; h < 65536; h++) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff;
  HALF[h] = e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15);
}
const TYPE_SIZE = { 6: 2, 7: 4, 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4 };

export class CarFile {
  /** model: the names of this car's parts, from models.js (meshes, images, nodes) */
  constructor(bytes, model) {
    this.buf = bytes;                       // Uint8Array, the whole file
    this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.model = model;
    this.mats = model.mats || MAT_NAMES;
    this.matByPath = Object.fromEntries(Object.entries({ ...INSIDE, ...this.mats }).map(([id, n]) => ['/Materials/' + n, +id]));
    Object.assign(this, readDirectory(bytes));
  }

  exists(path) { return path in this.entries; }
  entry(path) {
    const e = this.entries[path];
    if (!e) throw new Error('not in this file: ' + path);
    return e;
  }

  /** [offset, size] of an entry's content: a table (its length first) comes before it */
  body(path) {
    const [off, size] = this.entry(path);
    return [off + 4 + this.dv.getUint32(off, true), size];
  }

  /** offset and float count of property `name` inside entry `path`: all records of it */
  records(path, name) {
    const [start, size] = this.body(path), end = start + size, hits = [];
    const id = this.ref.indexOf('/PropertyTypeLibrary/' + name);
    if (id < 0) throw new Error('unknown property ' + name);
    for (let o = start; o + 16 <= end; o++) {
      const L = this.dv.getUint32(o, true);
      if (this.dv.getUint32(o + 4, true) === id && this.dv.getUint32(o + 8, true) === 2 &&
          this.dv.getUint32(o + 12, true) === 0 && L > 16 && L <= 0x80 && o + L <= end) {
        hits.push([o + 16, (L - 16) / 4]);
      }
    }
    return hits;
  }
  /** exactly one record must match */
  record(path, name) {
    const hits = this.records(path, name);
    if (hits.length !== 1) throw new Error(`${path} property ${name}: ${hits.length} matches`);
    return hits[0];
  }
  has(path, name) { return this.records(path, name).length > 0; }

  prop(path, name) {
    const [off, n] = this.record(path, name);
    return Array.from({ length: n }, (_, i) => this.dv.getFloat32(off + 4 * i, true));
  }

  /** the picture behind a texture property (name as for image()) */
  textureOf(path, name) {
    const texture = this.ref[this.dv.getUint32(this.record(path, name)[0], true)];
    if (!texture) return null;                 // a layer without a picture
    const [at, size] = this.body(texture);
    const img = this.ref[this.dv.getUint32(at + size - 4, true)];
    if (!img?.startsWith(IMAGES)) throw new Error(texture + ': no picture');
    return img.slice(IMAGES.length);
  }

  /** a layer's picture (name as for image(), null: none): most have a texture with it, some of the Q2's the picture itself */
  layerPicture(path) {
    const own = this.has(path, 'ImageLayerImage') && this.ref[this.dv.getUint32(this.record(path, 'ImageLayerImage')[0], true)];
    return this.textureOf(path, 'ImageLayerTexture') || (own ? own.slice(IMAGES.length) : null);
  }

  /** where the texture records of a picture (name as for image()) are: seven numbers, the third is the filter (1: plain, 2: with smaller
   *  copies), the sixth how sharp it stays at a slant (0 to 8 in Audi's files) */
  texturesOf(name) {
    const img = this.ref.indexOf(IMAGES + (this.model.images[name] || name)), out = [];
    for (const k of Object.keys(this.entries)) {
      if (!k.startsWith('/Textures/')) continue;
      const [o, size] = this.body(k);
      if (size === 28 && this.dv.getUint32(o, true) === 1 && this.dv.getUint32(o + 24, true) === img) out.push(o);
    }
    return out;
  }

  /** the reflections of a material: {name, faces: the pictures on the sides +x -x +y -y +z -z, at: where the file has their numbers}.
   *  Which place is which side: found with real pictures of the MMI's screen */
  cube(id) {
    const name = this.ref[this.dv.getUint32(this.record('/Materials/' + this.mats[id], 'TextureCube')[0], true)];
    if (!name) return null;
    const [o] = this.body(name), at = [5, 4, 0, 1, 2, 3].map((k) => o + 4 * (5 + k));
    return { name, at, faces: at.map((a) => this.ref[this.dv.getUint32(a, true)].slice(IMAGES.length)) };
  }

  /** material values for the shaders */
  material(id) {
    const p = '/Materials/' + this.mats[id];
    const m = {
      diffuse: this.prop(p, P.DIFFUSE).slice(0, 3), ambient: this.prop(p, P.AMBIENT).slice(0, 3),
      cube: this.prop(p, P.CUBEMAP).slice(0, 3), spec: this.prop(p, P.SPECULAR).slice(0, 3),
      exp: this.prop(p, P.SPEC_EXP)[0], window: this.cube(id)?.name !== this.cube(MAT.PAINT).name,          // window: which reflections
      at: this.has(p, 'ReflectionAdjustment') ? this.prop(p, 'ReflectionAdjustment').slice(0, 3) : [0, 0, 0],          // from where, on parts whose node does not say it: the wheels
    };
    if (isGlass(id)) {
      m.blend = this.prop(p, P.GLASS_OPACITY)[0];
      m.lc = [this.prop(p, P.GLASS_LC0)[0], this.prop(p, P.GLASS_LC1)[0]];
    }
    return m;
  }

  lights(scene) {
    const at = '/Scenes/' + (this.model.scene || 'B9'), [a, b] = this.exists(at + '/CarmenueObjects/Point Light0') ? ['Light0', 'Light1'] : ['Light_1', 'Light_2'];
    const names = scene !== 'driveSelect' ? [a, b].map((n) => `${at}/CarmenueObjects/Point ${n}`)
      : (a === 'Light0' ? ['Light1', 'Light0'] : ['Light1', 'Light']).map((n) => `${at}_driveSelect/Point ${n}`);
    return names.map((n) => ({ pos: this.prop(n, P.SRT).slice(7, 10), color: this.prop(n, P.LIGHT_COLOR).slice(0, 3),
      att: this.prop(n, P.LIGHT_ATT)[0] }));
  }

  /** where drive select's reflections are looked up from: [body, glass] (render.js adds what the car's node adds) */
  driveReflections() { return ['Exterior', 'Glas'].map((_, i) => this.prop(this.model.nodes[i], 'ReflectionAdjustment_DS').slice(0, 3)); }

  /** how large drive select shows the car: the Q models a little smaller than the A4 and A5 */
  driveScale() {
    const s = this.model.scene || 'B9', gyro = `/Scenes/${s}_driveSelect/Gyro`, size = (n) => this.prop(n, P.SRT)[1];
    return size(gyro) * size(`${gyro}/Gyro_back/Disk/plate_pivot/DriveselectObjects/${s}_instance`);
  }

  rideHeight() { return this.prop(this.model.nodes[0], P.SRT)[8]; }

  /** {off, length, png (subarray), img} of an image; name: below IMAGES, or 'ATLAS' / 'ATLAS_RGB' (the car's textures) */
  image(name) {
    const [start, size] = this.body(IMAGES + (this.model.images[name] || name));
    if (isJpeg(this.buf, start)) return { off: start, length: size, img: decodeJpeg(this.buf.subarray(start, start + size)) };
    if (pngLength(this.buf, start) !== size) throw new Error(name + ': PNG length does not match the directory');
    const png = this.buf.subarray(start, start + size);
    return { off: start, length: size, png, img: decodePng(png) };
  }

  /** how sharp a texture is kept where it is seen at a slant (anisotropy; 0: not at all) */
  slantOf(name) { return this.dv.getFloat32(this.body('/Textures/' + name)[0] + 20, true); }

  /** a picture's width, without unpacking it (PNG) */
  widthOf(name) { return this.dv.getUint32(this.body(IMAGES + (this.model.images[name] || name))[0] + 16); }

  /** width and height of a plane */
  planeSize(name) { const [at, size] = this.body(name); return [16, 12].map((k) => this.dv.getFloat32(at + size - k, true)); }

  /** byte layout of a mesh: where the vertices and the index lists are (for in-place edits).
   *  name: Exterior, Glas, Interior, Tires, Reflection (as in models.js), or the file's own name */
  meshLayout(name) {
    const [off, size] = this.entry('/Mesh Data/' + (this.model.meshes[name] || name));
    const dv = this.dv, buf = this.buf;
    for (let start = 0; start < 400; start++) {
      const n = dv.getUint32(off + start, true);
      if (n < 1 || n > 12) continue;
      let o = off + start + 4;
      const attrs = [];
      let ok = true;
      for (let a = 0; a < n && ok; a++) {
        const ln = dv.getUint16(o, true);
        if (ln < 3 || ln > 200) { ok = false; break; }
        for (let i = 0; i < ln; i++) if (buf[o + 2 + i] < 32 || buf[o + 2 + i] >= 127) ok = false;
        if (!ok) break;
        const p = o + 2 + ln;
        let found = -1;
        for (let pad = 0; pad < 4; pad++) {
          const sem = dv.getUint32(p + pad, true), typ = dv.getUint32(p + pad + 4, true), cnt = dv.getUint32(p + pad + 8, true);
          if (sem <= 12 && typ in TYPE_SIZE && cnt >= 1 && cnt <= 4) { found = pad; attrs.push({ sem, typ, cnt }); break; }
        }
        if (found < 0) { ok = false; break; }
        o = p + found + 12;
      }
      if (!ok || attrs[0].sem !== 0) continue;
      if (attrs.some((a) => a.typ !== 6)) throw new Error(name + ': only half floats are read');
      const stride = attrs.reduce((s, a) => s + a.cnt * 2, 0);
      const nv = dv.getUint32(o, true);
      const base = o + 4;
      let q = base + nv * stride;
      const count = dv.getUint32(q, true); q += 4;
      const subs = [];
      for (let s = 0; s < count; s++) {
        const no = dv.getUint32(q, true), mat = this.matByPath[this.ref[no]] ?? no, cnt = dv.getUint32(q + 4, true), width = dv.getUint32(q + 8, true);
        q += 12;
        subs.push({ mat, cnt, width, off: q });
        q += cnt * width + ((cnt * width) % 4);
      }
      if (q > off + size) throw new Error(name + ': mesh runs past its entry');
      return { attrs, stride, nv, base, subs };
    }
    throw new Error(name + ': mesh not understood');
  }

  /** mesh: positions, normals, uvs (Float32Array) and [{mat, indices}] */
  mesh(name) {
    const more = name === 'Exterior' && this.model.meshes.Rear;
    if (!more) return this.oneMesh(name);
    // the Q7's rear lights are a mesh of their own: here they are part of the body
    const a = this.oneMesh(name), b = this.oneMesh('Rear'), join = (x, y) => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
    return { positions: join(a.positions, b.positions), normals: join(a.normals, b.normals), uvs: join(a.uvs, b.uvs), count: a.count + b.count,
      subs: [...a.subs, ...b.subs.map((s) => ({ ...s, indices: s.indices.map((i) => i + a.count) }))] };
  }

  oneMesh(name) {
    const { attrs, stride, nv, base, subs } = this.meshLayout(name);
    const dv = this.dv;
    const out = {};
    let col = 0;
    for (const a of attrs) {
      const arr = new Float32Array(nv * a.cnt);
      for (let v = 0; v < nv; v++) {
        for (let c = 0; c < a.cnt; c++) arr[v * a.cnt + c] = HALF[dv.getUint16(base + v * stride + col + c * 2, true)];
      }
      if (a.sem === 0) out.positions = arr;
      else if (a.sem === 1) out.normals = arr;
      else if (a.sem === 3 && !out.uvs) out.uvs = arr;
      col += a.cnt * 2;
    }
    out.subs = subs.map(({ mat, cnt, width, off }) => {
      const idx = new Uint32Array(cnt);
      for (let i = 0; i < cnt; i++) idx[i] = width === 2 ? dv.getUint16(off + 2 * i, true) : dv.getUint32(off + 4 * i, true);
      return { mat, indices: idx };
    });
    out.count = nv;
    // materials with a plain white picture instead of the body texture: a white spot of that one
    const { white } = this.model;
    if (white) for (const s of out.subs) if (white.mats.includes(s.mat)) for (const i of s.indices) out.uvs.set(white.at, 2 * i);
    return out;
  }
}
