// Node test of the customizer's build (web/js): defaults against the Python build in files/*.mod.kzb.
//   node tests/test_web_build.mjs            (needs files/*.orig.kzb and *.mod.kzb, see make_files.sh)
// Bytes outside the replaced PNGs must be identical; the PNGs are encoded differently, so their pixels are
// compared (the pictures use a port of PIL's blur and polygon drawing: small differences allowed).
import { readFileSync } from 'node:fs';
import { buildAll, DEFAULTS, doorPng, DOORS, NAMES, overlayPlaces, pageFor, pictures } from '../web/js/build.js';
import { CarFile } from '../web/js/kzb.js';
import { decodePng } from '../web/js/png.js';
import { DONOR, halfRoundTrip, swapWheels } from '../web/js/wheels.js';

const root = new URL('..', import.meta.url).pathname;
const data = JSON.parse(readFileSync(root + 'web/data/au492.json', 'utf8'));
const orig = {}, py = {};
for (const n of NAMES) {
  orig[n] = new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`));
  py[n] = new Uint8Array(readFileSync(`${root}files/${n}.mod.kzb`));
}
let pass = 0, fail = 0;
const check = (what, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL:', what, info); } };

const t0 = Date.now();
const built = buildAll(orig, data, DEFAULTS);
console.log(`built in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
// the main menu wheels follow the rim choice in the customizer; the ready-made look keeps them silver
built.MAINWIZARD_AU492 = buildAll(orig, data, { ...DEFAULTS, rims: 'stock' }).MAINWIZARD_AU492;

for (const n of NAMES) {
  const a = built[n], b = py[n];
  check(n + ' size', a.length === b.length);
  // replaced PNG ranges
  let ranges;
  if (n === 'CARMENU_AU492') {
    const car = new CarFile(orig[n], data.carmenu);
    ranges = ['Car_Tex/AU492_Atlas_BW.png', 'Cubemap/minus_z.png', 'Cubemap/plus_y.png', 'Cubemap_Window/grau.png',
      'Cubemap_Window/plus_y.png'].map((name) => { const im = car.image(name); return [name, im.off, im.length]; });
  } else {
    ranges = pictures(orig[n], data.pictures[n]).map((p) => [p.off.toString(16), p.off, p.length]);
  }
  const inside = new Uint8Array(a.length);
  if (n === 'CARMENU_AU492') {           // the doors are recoloured by the customizer only, checked below
    const car = new CarFile(orig[n], data.carmenu);
    for (const name of Object.keys(DOORS)) { const im = car.image(name); inside.fill(1, im.off, im.off + im.length); }
    for (const p of data.pages) for (const o of p.overlays) inside.fill(1, o.off, o.off + 8);
    for (const p of data.pages) for (const off of p.at || []) inside.fill(1, off, off + 4);      // moved with the body, checked below
  }
  for (const [, off, len] of ranges) inside.fill(1, off, off + len);
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (!inside[i] && a[i] !== b[i]) diff++;
  check(n + ' bytes outside the pictures identical', diff === 0, diff + ' differ');
  for (const [name, off, len] of ranges) {
    const pa = decodePng(a.subarray(off, off + len)), pb = decodePng(b.subarray(off, off + len));
    let sum = 0, big = 0;
    for (let i = 0; i < pa.data.length; i++) {
      const d = Math.abs(pa.data[i] - pb.data[i]);
      sum += d; if (d > 24) big++;
    }
    const mean = sum / pa.data.length, share = big / pa.data.length;
    const ok = mean < 1.5 && share < 0.01;
    check(`${n} ${name} pixels`, ok, `mean ${mean.toFixed(3)}, >24: ${(100 * share).toFixed(3)}%`);
    if (process.env.VERBOSE) console.log(`  ${n} ${name}: mean ${mean.toFixed(3)}, >24 ${(100 * share).toFixed(3)}%`);
  }
}
// the car's own door on two pages of the car menu
{
  const car = new CarFile(orig.CARMENU_AU492, data.carmenu), now = new CarFile(built.CARMENU_AU492, data.carmenu);
  const spots = { 'Overlays_AU491/HUD.png': [[400, 450], [560, 210]], 'Overlays_AU492/Belegung_Lenkradtaste_AU492.png': [[560, 425], [545, 330]],
    'Overlays_AU492/Sitze_AU492.png': [[200, 12], [135, 105]], 'Overlays_AU491/zentralverriegelung.png': [[232, 107], [150, 170]] };
  for (const name of Object.keys(DOORS)) {
    const im = car.image(name), b = now.image(name).img, a = im.img, at = (i, [x, y]) => i.data[i.channels * (y * i.width + x)];
    const [door, other] = spots[name];
    if (a.channels === 4) check(name + ' silver cut out', a.data[4 * (door[1] * a.width + door[0]) + 3] > 60 && b.data[4 * (door[1] * a.width + door[0]) + 3] < 30);
    check(name + ' door is dark', at(b, door) < at(a, door) * 0.4 && at(a, door) > 60, `${at(a, door)} -> ${at(b, door)}`);
    check(name + ' rest stays', Math.abs(at(a, other) - at(b, other)) <= 4, `${at(a, other)} -> ${at(b, other)}`);
    for (const paint of ['#3c3f44', '#a9adb2', '#e9e9e6', '#ffffff', '#1f4f9a', '#8a0f12', '#1f3a2c', '#ffcc00']) {
      let step = 99;
      try { step = doorPng(im, name, { ...DEFAULTS, paint }).step; } catch { /* reported below */ }
      check(`${name} ${paint} fits`, step <= 6, 'step ' + step);
      if (process.env.VERBOSE) console.log(`  ${name} ${paint}: step ${step}`);
    }
  }
}
// the car menu's pages (tools/car_pages.py)
{
  const car = new CarFile(orig.CARMENU_AU492, data.carmenu);
  check('28 pages', data.pages.length === 28);
  const start = data.pages[0], lights = car.lights('carMenu');
  check('start page: lights as in the scene', start.lights.every((l, i) => l.pos.every((v, k) => Math.abs(v - lights[i].pos[k]) < 1e-3)),
    JSON.stringify([start.lights, lights]));
  let bad = '';
  for (const p of data.pages) for (const { img } of p.overlays) { try { car.image(img); } catch (e) { bad += e.message + ' '; } }
  check('page pictures readable', !bad, bad);
  const at = (buf, o) => [0, 4].map((k) => new DataView(buf.buffer, buf.byteOffset).getFloat32(o.off + k, true));
  const page = (id) => data.pages.find((p) => p.id === id);
  let moved = '', stay = '';
  for (const p of data.pages) p.overlays.forEach((o, i) => {
    const want = overlayPlaces(p, DEFAULTS)[i], got = at(built.CARMENU_AU492, o);
    if (want.join() !== got.join()) moved += p.id + ' ';
    if (overlayPlaces(p, { ...DEFAULTS, lowerCm: 0 })[i].join() !== [o.x, o.y].join()) stay += p.id + ' ';
  });
  check('pictures moved in the file as in the preview', !moved, moved);
  check('stock height: pictures stay', !stay, stay);
  const dy = overlayPlaces(page('Reifendruckkontrolle'), DEFAULTS)[0][1] - page('Reifendruckkontrolle').overlays[0].y;
  check('tyre pressure picture about 9 pixels lower', dy >= 7 && dy <= 10, dy);
  const wheel = page('Belegung_Lenkradtaste'), f32 = (buf, off) => new DataView(buf.buffer, buf.byteOffset).getFloat32(off, true);
  const up = pageFor(wheel, DEFAULTS).pos;
  check('steering wheel page: car raised by the lowering', Math.abs(Math.hypot(...up.map((v, k) => v - wheel.pos[k])) - 0.136) < 1e-3 && up[1] > wheel.pos[1]);
  check('steering wheel page: raised in the file', wheel.at.every((off, k) => f32(built.CARMENU_AU492, off) === up[k]));
  check('steering wheel page: stock height stays', pageFor(wheel, { ...DEFAULTS, lowerCm: 0 }) === wheel);
  check('road pictures stay', overlayPlaces(page('ACC'), DEFAULTS)[0].join() === '157,1');
  if (process.env.VERBOSE) for (const p of data.pages) p.overlays.forEach((o, i) => { const q = overlayPlaces(p, DEFAULTS)[i]; if (q[0] !== o.x || q[1] !== o.y) console.log(`  ${p.id}: ${q[0] - o.x}, ${q[1] - o.y}`); });
}
// A5 wheels (web/js/wheels.js), if files/CARMENU_AU493.orig.kzb is there
const donorPath = `${root}files/${DONOR.name}.orig.kzb`;
let donorBytes = null;
try { donorBytes = new Uint8Array(readFileSync(donorPath)); } catch { console.log('skip A5 wheels: no ' + donorPath); }
if (donorBytes) {
  orig[DONOR.name] = donorBytes;
  const donor = { bytes: donorBytes, entries: data.donor.entries };
  check('half floats', [0.49, -2.224, 1.165, 0.0001, 3.5].every((v) => Math.abs(halfRoundTrip(v) - v) <= Math.abs(v) * 1e-3 + 1e-4));
  const sw = swapWheels(orig.CARMENU_AU492, data.carmenu, donor);
  check('A5 swap size', sw.bytes.length === orig.CARMENU_AU492.length);
  const a4 = new CarFile(orig.CARMENU_AU492, data.carmenu).mesh('AU492_Tires');
  const m = new CarFile(sw.bytes, data.carmenu).mesh('AU492_Tires');
  const a5 = new CarFile(donorBytes, data.donor.entries).mesh(DONOR.mesh);
  check('A5 swap vertex count', m.count === a4.count);
  check('A5 swap materials', m.subs.map((x) => x.mat).join() === a4.subs.map((x) => x.mat).join());
  const real = (sub) => { let n = 0; for (let i = 0; i < sub.indices.length; i += 3) { const [a, b, c] = sub.indices.subarray(i, i + 3); if (a !== b && b !== c && a !== c) n++; } return n; };
  const want = { 340: DONOR.rim, 341: DONOR.rubber };
  for (const sub of m.subs) check(`A5 swap triangles ${sub.mat}`, real(sub) === real(a5.subs.find((x) => x.mat === want[sub.mat])));
  // each wheel's tyre sits where the A4 tyre was
  const centre = (mesh, mat) => {
    const out = {};
    for (const i of mesh.subs.find((x) => x.mat === mat).indices) {
      const p = mesh.positions.subarray(3 * i, 3 * i + 3), k = `${Math.sign(p[0])}${Math.sign(p[2])}`;
      const b = out[k] ||= [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], p[a]); b[a + 3] = Math.max(b[a + 3], p[a]); }
    }
    return Object.fromEntries(Object.entries(out).map(([k, b]) => [k, [0, 1, 2].map((a) => (b[a] + b[a + 3]) / 2)]));
  };
  const c4 = centre(a4, 341), cm = centre(m, 341);
  check('A5 wheels in place', Object.keys(c4).length === 4 && Object.keys(c4).every((k) => c4[k].every((v, a) => Math.abs(v - cm[k][a]) < 0.004)), JSON.stringify(cm));
  // texels: the A5 rim's are copied
  const at5 = new CarFile(donorBytes, data.donor.entries).image(DONOR.atlas).img.data;
  let same = 0, n = 0;
  const rim = a5.subs.find((x) => x.mat === DONOR.rim);
  for (let i = 0; i < rim.indices.length; i += 97) {
    const v = rim.indices[i], x = Math.floor((a5.uvs[2 * v] % 1) * 2048), y = Math.floor((1 - (a5.uvs[2 * v + 1] % 1)) * 2048);
    if (x < 0 || y < 0 || x >= 2048 || y >= 2048) continue;
    n++; if (sw.atlas.data[y * 2048 + x] === at5[y * 2048 + x]) same++;
  }
  check('A5 texels copied', n > 50 && same === n, `${same}/${n}`);
  for (const o of [{ ...DEFAULTS, wheels: 'a5' }, { ...DEFAULTS, wheels: 'a5', rims: 'black', paint: '#a9adb2' }]) {
    const b = buildAll(orig, data, o);
    check(`A5 build ${o.rims} size`, b.CARMENU_AU492.length === orig.CARMENU_AU492.length);
    const car = new CarFile(b.CARMENU_AU492, data.carmenu);
    check(`A5 build ${o.rims} mesh`, car.mesh('AU492_Tires').count === a4.count);
    check(`A5 build ${o.rims} atlas decodes`, car.image('Car_Tex/AU492_Atlas_BW.png').img.width === 2048);
  }
  let threw = '';
  try { buildAll({ ...orig, [DONOR.name]: undefined }, data, { ...DEFAULTS, wheels: 'a5' }); } catch (e) { threw = e.message; }
  check('A5 without the file: clear error', /CARMENU_AU493/.test(threw), threw);
}

console.log(`web build: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
