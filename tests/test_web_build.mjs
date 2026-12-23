// Node test of the customizer's build (web/js): defaults against the Python build in files/*.mod.kzb.
//   node tests/test_web_build.mjs            (needs files/*.orig.kzb and *.mod.kzb, see make_files.sh)
// Bytes outside the replaced PNGs must be identical; the PNGs are encoded differently, so their pixels are
// compared (the pictures use a port of PIL's blur and polygon drawing: small differences allowed).
import { readFileSync } from 'node:fs';
import { baseCar, buildAll, buildPictures, DEFAULTS, doorPng, pageFor, pictures, recolour } from '../web/js/build.js';
import { CarFile } from '../web/js/kzb.js';
import { MODELS } from '../web/js/models.js';
import { carPages, driveModes } from '../web/js/pages.js';
import { decodePng } from '../web/js/png.js';
import { DONOR, halfRoundTrip, OWN, ownWheels, swapWheels } from '../web/js/wheels.js';

const root = new URL('..', import.meta.url).pathname;
const model = MODELS.AU492, NAMES = model.files, DOORS = model.doors;
const wheels = JSON.parse(readFileSync(root + 'web/data/wheels.json', 'utf8'));
const orig = {}, py = {};
for (const n of NAMES) {
  orig[n] = new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`));
  py[n] = new Uint8Array(readFileSync(`${root}files/${n}.mod.kzb`));
}
let pass = 0, fail = 0;
const check = (what, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL:', what, info); } };

const t0 = Date.now();
const READY = { ...DEFAULTS, wheels: 'a4' };              // the Python build has no 20 inch wheels
const built = await buildAll(orig, model, wheels, READY);
console.log(`built in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

for (const n of NAMES) {
  const a = built[n], b = py[n];
  check(n + ' size', a.length === b.length);
  // replaced PNG ranges
  let ranges;
  if (n === 'CARMENU_AU492') {
    const car = new CarFile(orig[n], model);
    ranges = ['ATLAS', 'Cubemap/minus_z.png', 'Cubemap/plus_y.png', 'Cubemap_Window/grau.png',
      'Cubemap_Window/plus_y.png'].map((name) => { const im = car.image(name); return [name, im.off, im.length]; });
  } else {
    ranges = pictures(orig[n], model, n.slice(0, -6)).map((p) => [p.off.toString(16), p.off, p.length]);
  }
  const inside = new Uint8Array(a.length);
  if (n === 'CARMENU_AU492') {           // the doors are recoloured by the customizer only, checked below
    const car = new CarFile(orig[n], model);
    for (const name of Object.keys(DOORS)) { const im = car.image(name); inside.fill(1, im.off, im.off + im.length); }
    for (const p of carPages(car)) for (const off of [...(p.at || []), ...(p.rhd?.at || [])]) inside.fill(1, off, off + 4);      // moved with the body, checked below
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
    if (n === 'MAINWIZARD_AU492') continue;      // the customizer draws it from the 3D model, the Python build recolours it
    const mean = sum / pa.data.length, share = big / pa.data.length;
    const ok = mean < 1.5 && share < 0.01;
    check(`${n} ${name} pixels`, ok, `mean ${mean.toFixed(3)}, >24: ${(100 * share).toFixed(3)}%`);
    if (process.env.VERBOSE) console.log(`  ${n} ${name}: mean ${mean.toFixed(3)}, >24 ${(100 * share).toFixed(3)}%`);
  }
}
// the pictures: only the painted panels take the colour (points: [picture, x, y, painted?]), and every paint fits
{
  const spots = [['MEKKA_COMPASS_AU492', 0, 70, 68, 1], ['MEKKA_COMPASS_AU492', 0, 45, 32, 0], ['OPS_AU492', 0, 55, 80, 1], ['OPS_AU492', 0, 55, 140, 0],
    ['OPS_AU492', 1, 180, 62, 1], ['OPS_AU492', 1, 100, 62, 0], ['OPS_AU492', 2, 52, 150, 1], ['OPS_AU492', 2, 52, 80, 0], ['ARA_AU492', 0, 512, 60, 1], ['ARA_AU492', 0, 512, 300, 0]];
  for (const [n, k, x, y, painted] of spots) {
    const p = pictures(orig[n], model, n.slice(0, -6))[k], d = recolour(p, { ...DEFAULTS, paint: '#8a0f12' }), i = p.img.channels * (y * p.img.width + x);
    const red = d[i] - Math.max(d[i + 1], d[i + 2]);
    check(`picture ${n} ${k} at ${x},${y} ${painted ? 'painted' : 'not painted'}`, painted ? red > 25 : red <= 8, `${d[i]},${d[i + 1]},${d[i + 2]}`);
  }
  for (const paint of ['#ffffff', '#ffcc00', '#1f4f9a', '#8a0f12', '#1f3a2c', '#ff00ff']) {
    let bad = '';
    for (const n of ['MEKKA_COMPASS', 'OPS', 'ARA']) { try { await buildPictures(orig[n + '_AU492'], model, n, { ...DEFAULTS, paint }); } catch (e) { bad += e.message + ' '; } }
    check('pictures fit in ' + paint, !bad, bad);
  }
}
// a coloured paint: colour texture in the same place, lamps and rims stay grey
{
  const log = [], blue = (await buildAll(orig, model, wheels, { ...DEFAULTS, paint: '#1f4f9a' }, (l) => log.push(l))).CARMENU_AU492;
  const car = new CarFile(blue, model), im = car.image('ATLAS').img, was = new CarFile(orig.CARMENU_AU492, model).image('ATLAS').img;
  check('colour: file size', blue.length === orig.CARMENU_AU492.length);
  check('colour: texture is RGB, 2048', im.channels === 3 && im.width === 2048 && im.height === 2048);
  let tinted = 0, off = 0, lamp = 0;
  for (let i = 0; i < 2048 * 2048; i++) {
    const [r, g, b] = [im.data[3 * i], im.data[3 * i + 1], im.data[3 * i + 2]];
    if (r !== g || g !== b) { tinted++; if (!(b >= g && g >= r)) off++; }
  }
  for (let y = 1405; y < 1670; y++) for (let x = 1095; x < 1750; x++) { const i = y * 2048 + x; if (was.data[i] > 200 && Math.abs(im.data[3 * i] - was.data[i]) > 2) lamp++; }
  check('colour: only the body is tinted', tinted > 0.1 * 2048 * 2048 && tinted < 0.25 * 2048 * 2048, tinted);
  check('colour: right hue', off === 0, off);
  check('colour: headlights as in stock', lamp === 0, lamp);
  check('colour: material stays neutral', Math.abs(car.material(336).cube[0] - car.material(336).cube[2]) < 0.05);
}
// gloss: Audi's reflection images from the default on, blurred below it; they must fit at every setting
{
  const { cubeFace } = await import('../web/js/build.js'), { encodePngExact } = await import('../web/js/png.js');
  const car = new CarFile(orig.CARMENU_AU492, model);
  for (const name of ['Cubemap/minus_z.png', 'Cubemap/plus_y.png']) {
    const im = car.image(name), at = (gloss) => cubeFace(im.img, name, { ...DEFAULTS, paint: '#1f4f9a', gloss });
    check(name + ' stock at default gloss', at(0.55).every((v, i) => v === im.img.data[i]));
    for (const g of [0.2, 0.3, 0.4, 0.5, 0.54, 0.6, 0.7, 0.8, 0.9]) {
      const d = at(g), tries = await Promise.all([1, 2, 3, 4, 6, 8, 11, 16].map((s) => encodePngExact({ ...im.img, data: d.map((v, i) => (v !== im.img.data[i] ? Math.floor(v / s) * s : v)) }, im.png, im.length))), ok = tries.some(Boolean);
      check(`${name} fits at gloss ${g}`, ok);
    }
  }
}
// white: brighter than Audi's silver, still a grey texture; the headlights stay
{
  const car = new CarFile((await buildAll(orig, model, wheels, { ...DEFAULTS, paint: '#ffffff' })).CARMENU_AU492, model), im = car.image('ATLAS').img;
  const was = new CarFile(orig.CARMENU_AU492, model).image('ATLAS').img;
  let up = 0; for (let i = 0; i < im.data.length; i++) if (im.data[i] > 1.5 * was.data[i] && im.data[i] > 100) up++;
  check('white: grey texture', im.channels === 1);
  check('white: body brighter than stock', up > 0.08 * im.data.length, up);
}
// index.html asks for the current version of every script before it starts them
{
  const { readdirSync } = await import('node:fs'), html = readFileSync(root + 'web/index.html', 'utf8');
  const missing = readdirSync(root + 'web/js').filter((f) => f.endsWith('.js') && !html.includes(`'${f.slice(0, -3)}'`));
  check('index.html refreshes all scripts', !missing.length, missing.join());
}
// the car's own door on two pages of the car menu
{
  const car = new CarFile(orig.CARMENU_AU492, model), now = new CarFile(built.CARMENU_AU492, model);
  const spots = { 'Overlays_AU491/HUD.png': [[400, 450], [560, 210]], 'Overlays_AU492/Belegung_Lenkradtaste_AU492.png': [[560, 425], [545, 330]],
    'Overlays_AU492/SideAssist_492.png': [[270, 139], [165, 300]], 'Overlays_AU491/laneAssist.png': null, 'Overlays_AU491/umluft.png': [[6, 38], [90, 80]],
    'Overlays_AU491/nightvision.png': [[142, 249], [100, 200]], 'Overlays_AU492/AdBLue_AU492.png': [[200, 11], [120, 110]],
    'Overlays_AU492/Sitze_AU492.png': [[200, 12], [135, 105]], 'Overlays_AU491/zentralverriegelung.png': [[232, 107], [150, 170]] };
  for (const name of Object.keys(DOORS)) {
    const im = car.image(name), b = now.image(name).img, a = im.img, at = (i, [x, y]) => i.data[i.channels * (y * i.width + x)];
    if (spots[name] === null) {        // dark outline: nothing may be left of it
      let left = 0;
      for (let y = 165; y < 190; y++) for (let x = 53; x < 72; x++) left = Math.max(left, b.data[4 * (y * b.width + x) + 3]);
      check(name + ' outline gone', left < 4, left);
      continue;
    }
    const [door, other] = spots[name];
    if (a.channels === 4) check(name + ' silver cut out', a.data[4 * (door[1] * a.width + door[0]) + 3] > 60 && b.data[4 * (door[1] * a.width + door[0]) + 3] < 30);
    check(name + ' door is dark', at(b, door) < at(a, door) * 0.4 && at(a, door) > 60, `${at(a, door)} -> ${at(b, door)}`);
    check(name + ' rest stays', Math.abs(at(a, other) - at(b, other)) <= 4, `${at(a, other)} -> ${at(b, other)}`);
    for (const paint of ['#3c3f44', '#a9adb2', '#e9e9e6', '#ffffff', '#1f4f9a', '#8a0f12', '#1f3a2c', '#ffcc00']) {
      let step = 99;
      try { step = (await doorPng(im, name, DOORS[name], { ...DEFAULTS, paint })).step; } catch { /* reported below */ }
      check(`${name} ${paint} fits`, step <= 6, 'step ' + step);
      if (process.env.VERBOSE) console.log(`  ${name} ${paint}: step ${step}`);
    }
  }
}
// the car menu's pages (web/js/pages.js)
{
  const car = new CarFile(orig.CARMENU_AU492, model), pages = carPages(car);
  check('35 pages', pages.length === 35);
  const start = pages[0], lights = car.lights('carMenu');
  check('start page: lights as in the scene', start.lights.every((l, i) => l.pos.every((v, k) => Math.abs(v - lights[i].pos[k]) < 1e-3)),
    JSON.stringify([start.lights, lights]));
  let bad = '';
  for (const p of pages) for (const { img } of p.overlays) { try { car.image(img); } catch (e) { bad += e.message + ' '; } }
  check('page pictures readable', !bad, bad);
  const f32 = (buf, off) => new DataView(buf.buffer, buf.byteOffset).getFloat32(off, true);
  let file = '', far = '';
  for (const p of pages) {
    const q = pageFor(p, DEFAULTS);
    if (p.at && !p.at.every((off, k) => f32(orig.CARMENU_AU492, off).toFixed(3) === p.pos[k].toFixed(3) && f32(built.CARMENU_AU492, off) === q.pos[k])) file += p.id + ' ';
    if (p.rhd) { const r = pageFor(p.rhd, DEFAULTS); if (!p.rhd.at.every((off, k) => f32(orig.CARMENU_AU492, off).toFixed(3) === p.rhd.pos[k].toFixed(3) && f32(built.CARMENU_AU492, off) === r.pos[k])) file += p.id + '_RHD '; }
    if (Math.abs(Math.hypot(...q.pos.map((v, k) => v - p.pos[k])) - (p.at ? 0.136 : 0)) > 1e-3) far += p.id + ' ';
  }
  check('pages: car raised in the file as in the preview', !file, file);
  check('pages: raised by the lowering, or not at all', !far, far);
  check('right-hand drive clips raised too', pages.filter((p) => p.rhd).length === 5);
  check('stock height: pages stay', pages.every((p) => pageFor(p, { ...DEFAULTS, lowerCm: 0 }) === p));
  check('start page and icons stay', pages.filter((p) => !p.at).length === 9, pages.filter((p) => !p.at).map((p) => p.id).join());
}
// A5 wheels (web/js/wheels.js), if files/CARMENU_AU493.orig.kzb is there
const donorPath = `${root}files/${DONOR.name}.orig.kzb`;
let donorBytes = null;
try { donorBytes = new Uint8Array(readFileSync(donorPath)); } catch { console.log('skip A5 wheels: no ' + donorPath); }
if (donorBytes) {
  orig[DONOR.name] = donorBytes;
  check('half floats', [0.49, -2.224, 1.165, 0.0001, 3.5].every((v) => Math.abs(halfRoundTrip(v) - v) <= Math.abs(v) * 1e-3 + 1e-4));
  const sw = swapWheels(orig.CARMENU_AU492, model, donorBytes);
  check('A5 swap size', sw.bytes.length === orig.CARMENU_AU492.length);
  const a4 = new CarFile(orig.CARMENU_AU492, model).mesh('Tires');
  const m = new CarFile(sw.bytes, model).mesh('Tires');
  const a5 = new CarFile(donorBytes, DONOR).mesh('Tires');
  check('A5 swap vertex count', m.count === a4.count);
  check('A5 swap materials', m.subs.map((x) => x.mat).join() === a4.subs.map((x) => x.mat).join());
  const real = (sub) => { let n = 0; for (let i = 0; i < sub.indices.length; i += 3) { const [a, b, c] = sub.indices.subarray(i, i + 3); if (a !== b && b !== c && a !== c) n++; } return n; };
  const want = { 340: 340, 341: 341 };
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
  const at5 = new CarFile(donorBytes, DONOR).image('ATLAS').img.data;
  let same = 0, n = 0;
  const rim = a5.subs.find((x) => x.mat === 340);
  for (let i = 0; i < rim.indices.length; i += 97) {
    const v = rim.indices[i], x = Math.floor((a5.uvs[2 * v] % 1) * 2048), y = Math.floor((1 - (a5.uvs[2 * v + 1] % 1)) * 2048);
    if (x < 0 || y < 0 || x >= 2048 || y >= 2048) continue;
    n++; if (sw.atlas.data[y * 2048 + x] === at5[y * 2048 + x]) same++;
  }
  check('A5 texels copied', n > 50 && same === n, `${same}/${n}`);
  for (const o of [{ ...DEFAULTS, wheels: 'a5' }, { ...DEFAULTS, wheels: 'a5', paint: '#a9adb2' }]) {
    const b = await buildAll(orig, model, wheels, o);
    check(`A5 build ${o.paint} size`, b.CARMENU_AU492.length === orig.CARMENU_AU492.length);
    const car = new CarFile(b.CARMENU_AU492, model);
    check(`A5 build ${o.paint} mesh`, car.mesh('Tires').count === a4.count);
    check(`A5 build ${o.paint} atlas decodes`, car.image('ATLAS').img.width === 2048);
  }
  let threw = '';
  try { await buildAll({ ...orig, [DONOR.name]: undefined }, model, wheels, { ...DEFAULTS, wheels: 'a5' }); } catch (e) { threw = e.message; }
  check('A5 without the file: clear error', /CARMENU_AU493/.test(threw), threw);
}
// the own 20 inch wheels (data/wheels.json)
for (const key of Object.keys(OWN)) {
  const a4 = new CarFile(orig.CARMENU_AU492, model), b4 = a4.mesh('Tires'), w = wheels[key];
  const own = ownWheels(orig.CARMENU_AU492, model, wheels, key);
  check(`${key} size`, own.bytes.length === orig.CARMENU_AU492.length);
  const m = new CarFile(own.bytes, model).mesh('Tires');
  check(`${key} counts`, m.count === b4.count && m.subs.every((x, i) => x.mat === b4.subs[i].mat && x.indices.length === b4.subs[i].indices.length));
  const box = (mesh, mat) => {
    const o = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const i of mesh.subs.find((x) => x.mat === mat).indices) for (let a = 0; a < 3; a++) { const v = mesh.positions[3 * i + a]; o[a] = Math.min(o[a], v); o[a + 3] = Math.max(o[a + 3], v); }
    return o;
  };
  check(`${key} tyre outside stays`, box(b4, 341).every((v, a) => Math.abs(v - box(m, 341)[a]) < 1e-6));
  check(`${key} rim larger, not wider`, box(m, 340).every((v, a) => { const d = (v - box(b4, 340)[a]) * (a < 3 ? -1 : 1); return a % 3 === 2 ? d < 0.012 : d > 0.015 && d < 0.03; }), box(m, 340).join());
  const rim = m.subs.find((x) => x.mat === 340).indices;
  let real = 0, wrong = 0;
  for (let i = 0; i < rim.length; i += 3) {
    const t = [rim[i], rim[i + 1], rim[i + 2]];
    if (new Set(t).size < 3) continue;
    real++;
    const [a, b, c] = t.map((v) => m.positions.subarray(3 * v, 3 * v + 3)), u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => c[k] - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (t.reduce((s, x) => s + [0, 1, 2].reduce((q, k) => q + n[k] * m.normals[3 * x + k], 0), 0) < -1e-9) wrong++;
  }
  check(`${key} triangles`, real === (4 * w.t.length) / 3, `${real}`);
  check(`${key} triangles face their normals`, wrong === 0, `${wrong}`);
  const t4 = a4.image('ATLAS').img.data;
  let outside = 0, inside = 0;
  for (let y = 0; y < 2048; y++) for (let x = 0; x < 2048; x++) if (own.atlas.data[y * 2048 + x] !== t4[y * 2048 + x]) { if (Math.hypot(x - 339.8, y - 1446.7) < 262) inside++; else outside++; }
  check(`${key} texture: only the rim`, outside === 0 && inside > 50000, `${inside} ${outside}`);
  for (const paint of ['#000000', '#e9e9e6']) {
    const b = await buildAll(orig, model, wheels, { ...DEFAULTS, wheels: key, paint });
    const car = new CarFile(b.CARMENU_AU492, model);
    check(`${key} build ${paint}`, b.CARMENU_AU492.length === orig.CARMENU_AU492.length && car.image('ATLAS').img.width === 2048
      && car.mesh('Tires').positions.every((v, i) => v === m.positions[i])
      && b.MAINWIZARD_AU492.length === orig.MAINWIZARD_AU492.length && b.MAINWIZARD_AU492.some((v, i) => v !== orig.MAINWIZARD_AU492[i]));
  }
}

// the main menu picture, drawn from the 3D model: where Audi's car is, painted, lowered, with the chosen wheels
for (const m of Object.values(MODELS)) {
  let files;
  try { files = Object.fromEntries(m.files.map((n) => [n, new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`))])); } catch { continue; }
  const audi = pictures(files['MAINWIZARD_' + m.id], m, 'MAINWIZARD')[0].img, { w, h } = m.menu;
  const make = async (o) => {
    const full = { ...DEFAULTS, ...o };
    return pictures(await buildPictures(files['MAINWIZARD_' + m.id], m, 'MAINWIZARD', full, undefined, baseCar(files['CARMENU_' + m.id], m, full, donorBytes, wheels)), m, 'MAINWIZARD')[0].img.data;
  };
  const red = await make({ paint: '#8a0f12', lowerCm: 0, wheels: 'rotor' }), other = await make({ paint: '#8a0f12', lowerCm: 0, wheels: 'yspoke' }), low = await make({ paint: '#8a0f12', lowerCm: 9, wheels: 'rotor' });
  const top = (d, x) => { for (let y = 0; y < h; y++) if (d[4 * (y * w + x) + 3] > 128) return y; return -1; }, at = (d, x, y) => [...d.subarray(4 * (y * w + x), 4 * (y * w + x) + 4)];
  let both = 0, any = 0, inW = 0, outW = 0;
  for (let i = 0; i < w * h; i++) {
    const a = audi.data[4 * i + 3] > 128, b = red[4 * i + 3] > 128, x = i % w, y = Math.floor(i / w);
    if (a || b) any++; if (a && b) both++;
    if ([0, 1, 2].some((c) => red[4 * i + c] !== other[4 * i + c])) { if ((x > 146 && x < 188 && y > 105 && y < 172) || (x > 7 && x < 42 && y > 70 && y < 130)) inW++; else outW++; }
  }
  check(`${m.label} main menu: same place as Audi's car`, both / any > 0.95, (both / any).toFixed(3));
  check(`${m.label} main menu: only the wheels depend on the wheels`, inW > 1200 && outW === 0, `${inW} ${outW}`);
  check(`${m.label} main menu: lowered`, Math.abs(top(low, 150) - top(red, 150) - 8) <= 1, `${top(red, 150)} ${top(low, 150)}`);
  const hood = at(red, 240, 75), glass = at(red, 175, 42);
  check(`${m.label} main menu: hood painted, glass not`, hood[0] > hood[1] + 40 && Math.max(...glass.slice(0, 3)) - Math.min(...glass.slice(0, 3)) < 12, `${hood} ${glass}`);
  let bright = 0;
  for (let y = 98; y < 120; y++) for (let x = 196; x < 255; x++) { const [r, g, b] = at(red, x, y); if (Math.min(r, g, b) > 170) bright++; }
  check(`${m.label} main menu: headlight bright`, bright > 100, bright);
}

// every car: its files are found by name, the names in models.js fit, and every look can be built
{
  const { createHash } = await import('node:crypto');
  for (const m of Object.values(MODELS)) {
    let files;
    try { files = Object.fromEntries(m.files.map((n) => [n, new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`))])); } catch { console.log('skip ' + m.label + ': no files'); continue; }
    for (const n of m.files) check(`${n} checksum`, createHash('sha256').update(files[n]).digest('hex') === m.sums[n]);
    const installer = readFileSync(root + 'sd_package/mod/custom.sh', 'utf8');
    for (const n of m.files) check(`${n} in the installer`, installer.includes(`${n}) OSHA=${m.sums[n]}\n`));
    for (const n of m.bootFiles) check(`${n} in the installer`, installer.includes(`${n}:${m.bootSums[n]}`));
    const car = new CarFile(files['CARMENU_' + m.id], m), pages = carPages(car), modes = driveModes(car);
    check(m.label + ' pages', pages.length === 35 && pages.every((p) => [...p.pos, ...p.rot, ...p.body, ...p.glass, ...p.lights.flatMap((l) => [...l.pos, l.att])].every(Number.isFinite)));
    let bad = '';
    for (const n of [...pages.flatMap((p) => p.overlays.map((o) => o.img)), ...Object.values(modes).flat().map(([n]) => n), ...Object.keys(m.doors)]) try { car.image(n); } catch (e) { bad += e.message + ' '; }
    check(m.label + ' page pictures', !bad, bad);
    if (m === model) continue;               // the Avant is tested above
    if (donorBytes) files[DONOR.name] = donorBytes;
    for (const paint of ['#000000', '#ffffff', '#a9adb2', '#8a0f12', '#1f4f9a', '#ffcc00', '#ff00ff']) {
      for (const [k, w] of Object.entries({ '#000000': 'rotor', '#8a0f12': 'a4', '#a9adb2': donorBytes ? 'a5' : 'a4' })) {
        if (k !== paint && k !== '#000000') continue;
        let why = '';
        try {
          const b = await buildAll(files, m, wheels, { ...DEFAULTS, paint, wheels: w });
          for (const n of m.files) if (b[n].length !== files[n].length || b[n].every((v, i) => v === files[n][i])) why += n + ' ';
          const now = new CarFile(b['CARMENU_' + m.id], m);
          if (Math.abs(now.rideHeight() + 0.136) > 1e-6) why += 'ride height ';
          if (now.image('ATLAS').img.channels !== (['#8a0f12', '#1f4f9a', '#ffcc00', '#ff00ff'].includes(paint) ? 3 : 1)) why += 'texture ';
        } catch (e) { why = e.message; }
        check(`${m.label} build ${paint} ${w}`, !why, why);
      }
    }
  }
  // the sedan's boot lid takes the paint, its headlight does not (their places in the texture differ from the Avant's)
  const m = MODELS.AU491;
  try {
    const f = new Uint8Array(readFileSync(`${root}files/CARMENU_AU491.orig.kzb`)), { atlas } = await import('../web/js/build.js');
    const car = new CarFile(f, m), im = car.image('ATLAS').img, d = atlas(car, im, { ...DEFAULTS, paint: '#8a0f12' });
    const red = (x, y) => { const i = 3 * (y * 2048 + x); return d[i] - d[i + 2]; };
    check('sedan: boot lid painted', red(1950, 1650) > 50, red(1950, 1650));
    check('sedan: headlight not painted', red(1950, 1470) === 0, red(1950, 1470));
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
}

console.log(`web build: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
