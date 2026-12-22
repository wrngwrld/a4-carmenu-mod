// Reading CARMENU_AU492.kzb (and the A5's CARMENU_AU493.kzb for its wheels): property records, meshes and images, at the directory entries in data/au492.json.
import { decodePng, pngLength } from './png.js';

export const P = {
  AMBIENT: 0x728, DIFFUSE: 0x72f, CUBEMAP: 0x20,       // which is which: measured on screenshots of the MMI
  SPECULAR: 0x733, SPEC_EXP: 0x734,
  GLASS_OPACITY: 0x729, GLASS_LC0: 0x98, GLASS_LC1: 0x99,
  LIGHT_COLOR: 0x714, LIGHT_ATT: 0x715, SRT: 0x6b2, TRANS_Y: 0x6bb,
};
// material numbers used in the meshes (directory index of the material)
export const MAT = { ALU: 335, PAINT: 336, PLASTIC: 337, PLASTIC_DARK: 338, REAR: 339, RIM: 340, RUBBER: 341,
  GLASS: 344, HEADLIGHT_GLASS: 345, INTERIOR_BW: 298, INTERIOR_RGB: 299 };
export const MAT_NAMES = {
  335: 'car_cubeMapShader/B9_Alu', 336: 'car_cubeMapShader/B9_CarPaintMaterial', 337: 'car_cubeMapShader/B9_Plastic',
  338: 'car_cubeMapShader/B9_Plastic_darker', 339: 'car_cubeMapShader/B9_RearLights', 340: 'car_cubeMapShader/B9_rim',
  341: 'car_cubeMapShader/B9_Rubber', 344: 'GlassShader/Glass_New', 345: 'GlassShader/Scheinwerfer_Glass',
};
export const IMAGES = '/Resource Files/Images/';

export const HALF = new Float32Array(65536);
for (let h = 0; h < 65536; h++) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff;
  HALF[h] = e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15);
}
const TYPE_SIZE = { 6: 2, 7: 4, 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4 };

export class CarFile {
  constructor(bytes, entries) {
    this.buf = bytes;                       // Uint8Array, the whole file
    this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.entries = entries;                 // path -> [off, size]
  }

  entry(path) {
    const e = this.entries[path];
    if (!e) throw new Error('not in data/au492.json: ' + path);
    return e;
  }

  /** offset and float count of property `pid` inside entry `path`: exactly one record must match */
  record(path, pid) {
    const [start, size] = this.entry(path);
    const end = start + size, hits = [];
    for (let o = start; o + 16 <= end; o++) {
      const L = this.dv.getUint32(o, true);
      if (this.dv.getUint32(o + 4, true) === pid && this.dv.getUint32(o + 8, true) === 2 &&
          this.dv.getUint32(o + 12, true) === 0 && L > 16 && L <= 0x80 && o + L <= end) {
        hits.push([o + 16, (L - 16) / 4]);
      }
    }
    if (hits.length !== 1) throw new Error(`${path} property ${pid.toString(16)}: ${hits.length} matches`);
    return hits[0];
  }

  prop(path, pid) {
    const [off, n] = this.record(path, pid);
    return Array.from({ length: n }, (_, i) => this.dv.getFloat32(off + 4 * i, true));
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
    const names = scene === 'driveSelect'
      ? ['/Scenes/B9_driveSelect/Point Light1', '/Scenes/B9_driveSelect/Point Light']
      : ['/Scenes/B9/CarmenueObjects/Point Light_1', '/Scenes/B9/CarmenueObjects/Point Light_2'];
    return names.map((n) => ({ pos: this.prop(n, P.SRT).slice(7, 10), color: this.prop(n, P.LIGHT_COLOR).slice(0, 3),
      att: this.prop(n, P.LIGHT_ATT)[0] }));
  }

  rideHeight() { return this.prop('/Prefabs/AU492/b9/Au492/Exterior', P.TRANS_Y)[0]; }

  /** {off, length, png (subarray), img} of an image entry; the PNG starts 4 bytes into the entry */
  image(name) {
    const [off, size] = this.entry(IMAGES + name);
    const start = off + 4;
    if (pngLength(this.buf, start) !== size) throw new Error(name + ': PNG length does not match the directory');
    const png = this.buf.subarray(start, start + size);
    return { off: start, length: size, png, img: decodePng(png) };
  }

  /** byte layout of a mesh entry: where the vertices and the index lists are (for in-place edits) */
  meshLayout(name) {
    const [off, size] = this.entry('/Mesh Data/' + name);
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
        const mat = dv.getUint32(q, true), cnt = dv.getUint32(q + 4, true), width = dv.getUint32(q + 8, true);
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
