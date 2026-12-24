// Reading the car's .kzb files (Kanzi): directory, property records, meshes and images. Everything is found by its name in
// the file, so one code reads every car; what the parts are called in each car's file is in models.js.
// That references in the data are 1-based numbers (first all files, then the property names) was worked out by
// HightowerxXXx (https://github.com/HightowerxXXx/MHI2Q_CarMenu_Editor, MIT).
import { decodePng, pngLength } from './png.js';

/** property names (/PropertyTypeLibrary/...) */
export const P = {
  AMBIENT: 'Ambient', DIFFUSE: 'Diffuse', CUBEMAP: 'CubemapColor', SPECULAR: 'SpecularColor', SPEC_EXP: 'SpecularExponent',
  GLASS_OPACITY: 'BlendIntensity', GLASS_LC0: 'lightConstant0', GLASS_LC1: 'lightConstant1',
  LIGHT_COLOR: 'PointLightColor', LIGHT_ATT: 'PointLightAttenuation', SRT: 'Transformation',
};
// the materials' numbers in this code; meshes are read with these, whatever the number in their file is
export const MAT = { ALU: 335, PAINT: 336, PLASTIC: 337, PLASTIC_DARK: 338, REAR: 339, RIM: 340, RUBBER: 341,
  GLASS: 344, HEADLIGHT_GLASS: 345, INTERIOR_BW: 298, INTERIOR_RGB: 299 };
export const MAT_NAMES = {
  335: 'car_cubeMapShader/B9_Alu', 336: 'car_cubeMapShader/B9_CarPaintMaterial', 337: 'car_cubeMapShader/B9_Plastic',
  338: 'car_cubeMapShader/B9_Plastic_darker', 339: 'car_cubeMapShader/B9_RearLights', 340: 'car_cubeMapShader/B9_rim',
  341: 'car_cubeMapShader/B9_Rubber', 344: 'GlassShader/Glass_New', 345: 'GlassShader/Scheinwerfer_Glass',
};
const MAT_BY_PATH = { '/Materials/car_surfaceShader/InteriorBWMaterial': MAT.INTERIOR_BW, '/Materials/car_surfaceShader/InteriorRGBMaterial': MAT.INTERIOR_RGB,
  ...Object.fromEntries(Object.entries(MAT_NAMES).map(([id, n]) => ['/Materials/' + n, +id])) };

/** the file's directory: entries (path -> [offset, size]) and what the reference numbers in the data mean (ref) */
export function readDirectory(bytes) {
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

export const IMAGES = '/Resource Files/Images/';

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
    const texture = this.ref[this.dv.getUint32(this.record(path, name)[0], true)], [at, size] = this.body(texture);
    const img = this.ref[this.dv.getUint32(at + size - 4, true)];
    if (!img?.startsWith(IMAGES)) throw new Error(texture + ': no picture');
    return img.slice(IMAGES.length);
  }

  /** material values for the shaders */
  material(id) {
    const p = '/Materials/' + MAT_NAMES[id];
    const m = {
      diffuse: this.prop(p, P.DIFFUSE).slice(0, 3), ambient: this.prop(p, P.AMBIENT).slice(0, 3),
      cube: this.prop(p, P.CUBEMAP).slice(0, 3), spec: this.prop(p, P.SPECULAR).slice(0, 3),
      exp: this.prop(p, P.SPEC_EXP)[0],
    };
    if (MAT_NAMES[id].startsWith('Glass')) {
      m.blend = this.prop(p, P.GLASS_OPACITY)[0];
      m.lc = [this.prop(p, P.GLASS_LC0)[0], this.prop(p, P.GLASS_LC1)[0]];
    }
    return m;
  }

  lights(scene) {
    const at = '/Scenes/' + (this.model.scene || 'B9'), names = scene === 'driveSelect'
      ? [at + '_driveSelect/Point Light1', at + '_driveSelect/Point Light']
      : [at + '/CarmenueObjects/Point Light_1', at + '/CarmenueObjects/Point Light_2'];
    return names.map((n) => ({ pos: this.prop(n, P.SRT).slice(7, 10), color: this.prop(n, P.LIGHT_COLOR).slice(0, 3),
      att: this.prop(n, P.LIGHT_ATT)[0] }));
  }

  rideHeight() { return this.prop(this.model.nodes[0], P.SRT)[8]; }

  /** {off, length, png (subarray), img} of an image; name: below IMAGES, or 'ATLAS' / 'ATLAS_RGB' (the car's textures) */
  image(name) {
    const [start, size] = this.body(IMAGES + (this.model.images[name] || name));
    if (pngLength(this.buf, start) !== size) throw new Error(name + ': PNG length does not match the directory');
    const png = this.buf.subarray(start, start + size);
    return { off: start, length: size, png, img: decodePng(png) };
  }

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
        const no = dv.getUint32(q, true), mat = MAT_BY_PATH[this.ref[no]] ?? no, cnt = dv.getUint32(q + 4, true), width = dv.getUint32(q + 8, true);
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
    return out;
  }
}
