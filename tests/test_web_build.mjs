// Node test of the customizer's build (web/js): defaults against the Python build in files/*.mod.kzb.
//   node tests/test_web_build.mjs            (needs files/*.orig.kzb and *.mod.kzb, see make_files.sh)
// Bytes outside the replaced PNGs must be identical; the PNGs are encoded differently, so their pixels are
// compared (the pictures use a port of PIL's blur and polygon drawing: small differences allowed).
import { readFileSync } from 'node:fs';
import { atlas, atlasMasks, baseCar, bodyTexture, bootFile, buildAll, buildCarmenu, horizon, lamps, lightTint, MENU, menuFile, buildPictures, DEFAULTS, doorPicture, doorPng, optionsFor, pageFor, rimsFor, pictureCamera, pictures, reflections, stockTint, surroundings } from '../web/js/build.js';
import { bootFrames, readAnimation } from '../web/js/boot.js';
import { cleanBody } from '../web/js/clean.js';
import { carPicture } from '../web/js/carpics.js';
import { CarFile, HALF, MAT, P } from '../web/js/kzb.js';
import { MODELS } from '../web/js/models.js';
import { carPages, driveModes, retouchPictures } from '../web/js/pages.js';
import { colourHeader, decodePng, encodePng, encodePngExact } from '../web/js/png.js';
import { maxFilter, polyBox, polyMask } from '../web/js/raster.js';
import { readCard } from '../web/js/car.js';
import { zipSync } from '../web/vendor/fflate.js';
import { installed, read } from '../web/js/tools.js';
import { choose, isBeta, newer } from '../web/js/versions.js';
import { RIMS } from '../web/js/rims.js';
import { camber, lowest, DONOR, OWN, ownWheels, resize, rimSize, SIZES, swapWheels, toHalf } from '../web/js/wheels.js';

const root = new URL('..', import.meta.url).pathname;
const model = MODELS.AU492, NAMES = model.files, DOORS = model.doors;
const wheels = { ...JSON.parse(readFileSync(root + 'web/data/wheels.json', 'utf8')), ...Object.fromEntries(['sline', 'rs4'].map((k) => [k, JSON.parse(readFileSync(`${root}web/data/${k}.json`, 'utf8'))])) };
const orig = {}, py = {};
for (const n of NAMES) {
  orig[n] = new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`));
  py[n] = new Uint8Array(readFileSync(`${root}files/${n}.mod.kzb`));
}
// the parts can run side by side: node tests/test_web_build.mjs PART (tests/all.sh does); without a name, all of them
const PARTS = ['basics', 'rims', 'cars', 'others', 'light', 'kept', ...Object.keys(MODELS).filter((id) => MODELS[id].bumpers).flatMap((id) => ['pictures-', 'sline-', 'rs4-'].map((k) => k + id)), ...Object.keys(MODELS).filter((id) => !MODELS[id].bumpers).map((id) => 'car-' + id)], ONLY = process.argv[2];
if (ONLY === 'parts') { console.log(PARTS.join('\n')); process.exit(0); }
if (ONLY && !PARTS.includes(ONLY)) { console.log('no such part, there are: ' + PARTS.join(', ')); process.exit(1); }
const part = (name) => { if (!PARTS.includes(name)) throw new Error('unknown part ' + name); return !ONLY || ONLY === name; };
let pass = 0, fail = 0;
const check = (what, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL:', what, info); } };

const t0 = Date.now();
const READY = { ...DEFAULTS, wheels: 'a4', rimSize: SIZES.audi };              // the Python build has Audi's wheels as they are
const built = part('basics') && await buildAll(orig, model, wheels, READY);
if (built) console.log(`built in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

if (built) for (const n of NAMES) {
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
    for (const p of carPages(car)) if (model.pageShine?.[p.id]) for (const off of [...p.bodyAt, ...(p.rhd?.bodyAt || [])]) inside.fill(1, off, off + 4);      // the seats page's light, checked below
    // paint and reflections are newer than the Python build: checked below, too
    for (const id of [P.AMBIENT, P.DIFFUSE, P.SPECULAR, P.CUBEMAP]) { const [off] = car.record('/Materials/' + car.mats[MAT.PAINT], id); inside.fill(1, off, off + 12); }
    if (model.driveShine) for (const node of model.nodes) if (car.has(node, 'ReflectionAdjustment_DS')) { const [off] = car.record(node, 'ReflectionAdjustment_DS'); inside.fill(1, off, off + 12); }      // checked below
    if (model.driveLamp) { const lamp = `/Scenes/${model.scene || 'B9'}_driveSelect/Point Light1`, at = car.record(lamp, P.SRT)[0], att = car.record(lamp, P.LIGHT_ATT)[0]; inside.fill(1, at + 28, at + 40); inside.fill(1, att, att + 4); }
    for (const off of car.cube(MAT.PAINT).at) inside.fill(1, off, off + 4);
    { const [off] = car.record('/Materials/' + car.mats[MAT.PLASTIC], P.CUBEMAP); inside.fill(1, off, off + 12); check('black parts reflect less than in the Python build', new CarFile(a, model).material(MAT.PLASTIC).cube.every((v) => Math.abs(v - 0.2) < 1e-6)); }
  }
  { const car = new CarFile(orig[n], model); if (n.startsWith('CARMENU')) for (const name of ['ATLAS', 'ATLAS_RGB']) for (const o of car.texturesOf(name)) { inside.fill(1, o + 8, o + 12); inside.fill(1, o + 20, o + 24); } }      // how the texture is read when small: checked in 'cars'
  for (const [, off, len] of ranges) inside.fill(1, off, off + len);
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (!inside[i] && a[i] !== b[i]) diff++;
  check(n + ' bytes outside the pictures identical', diff === 0, diff + ' differ');
  for (const [name, off, len] of ranges) {
    const pa = decodePng(a.subarray(off, off + len)), pb = decodePng(b.subarray(off, off + len));
    let sum = 0, big = 0;
    if (/^Cubemap\//.test(name)) continue;
    const stock = name === 'ATLAS' && new CarFile(orig[n], model).image('ATLAS').img.data;
    for (let i = 0; i < pa.data.length; i++) {
      if (stock && pb.data[i] !== stock[i]) continue;                        // the body
      const d = Math.abs(pa.data[i] - pb.data[i]);
      sum += d; if (d > 24) big++;
    }
    if (n !== 'CARMENU_AU492') continue;         // the customizer draws the pictures from the 3D model, the Python build recolours them
    const mean = sum / pa.data.length, share = big / pa.data.length;
    const ok = mean < 1.5 && share < 0.01;
    check(`${n} ${name} pixels`, ok, `mean ${mean.toFixed(3)}, >24: ${(100 * share).toFixed(3)}%`);
    if (process.env.VERBOSE) console.log(`  ${n} ${name}: mean ${mean.toFixed(3)}, >24 ${(100 * share).toFixed(3)}%`);
  }
}
// a coloured paint: colour texture in the same place, lamps and rims stay grey
if (built) {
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
// what the paint reflects: the same picture all around, light above and a dark floor; on every gloss it fits
if (built) {
  const car = new CarFile(built.CARMENU_AU492, model), was = new CarFile(orig.CARMENU_AU492, model), { faces } = car.cube(MAT.PAINT);
  check('reflections: Audi has black on four sides', was.cube(MAT.PAINT).faces.map((f) => f.split('/').pop()).join() === 'minus_y.png,minus_z.png,plus_y.png,minus_y.png,minus_y.png,minus_y.png', was.cube(MAT.PAINT).faces.join());
  check('reflections: one picture on all sides, black below', faces.every((f, i) => f === `Cubemap/${{ 2: 'plus_y', 3: 'minus_y' }[i] || 'minus_z'}.png`), faces.join());
  check('reflections: the windows keep theirs', car.cube(MAT.GLASS).faces.join() === was.cube(MAT.GLASS).faces.join());
  const shown = reflections(was, DEFAULTS), filed = reflections(car, null);
  check('reflections: the preview shows what is in the file', ['cube', 'cubeWindow'].every((k) => shown[k].every((f, i) => f.every((v, j) => v === filed[k][i][j]))));
  for (const gloss of [0.2, 0.4, 0.6, 0.75, 0.9]) {
    const { side, top } = surroundings({ gloss }), row = (y) => side[256 * y + 100], max = (px) => px.reduce((a, v) => Math.max(a, v), 0);
    check(`gloss ${gloss}: dark towards the black below`, row(255) < 6, row(255));
    check(`gloss ${gloss}: every row one tone`, side.every((v, i) => v === side[256 * Math.floor(i / 256)]));
    // satin spreads the narrow lamps, so they get weaker
    check(`gloss ${gloss}: light above the horizon`, row(115) > 1.5 * row(170) && row(115) > row(40) && max(top) > (gloss < 0.5 ? 0.3 : 0.7) * 255, [row(40), row(115), row(170), max(top)].join());
    check(`gloss ${gloss}: no seam where top and sides meet`, Math.abs(top[100] - side[100]) < 20 && Math.abs(top[256 * 128] - side[0]) < 20, [top[100], top[256 * 128], side[0]].join());
  }
}
// the light on the paint is neutral, for the headlights that share its material, and a coloured car gets more of it from the lamps than a black one
if (built) {
  const [red, black] = (await Promise.all(['#8a0f12', '#000000'].map((paint) => buildAll(orig, model, wheels, { ...DEFAULTS, paint, shine: 1 })))).map((f) => new CarFile(f.CARMENU_AU492, model).material(MAT.PAINT));
  check('paint: neutral light', [red, black].every((m) => m.ambient[0] === m.ambient[2] && Math.abs(m.diffuse[0] - m.diffuse[2]) < 0.03 && m.spec[0] === m.spec[2]), JSON.stringify([red, black]));
  check('paint: black keeps light for its headlights, a colour turns milky with much reflection', black.ambient[0] > red.ambient[0] + 0.05 && black.cube[0] > red.cube[0] + 0.1, JSON.stringify([red, black]));
}
// white: brighter than Audi's silver, still a grey texture; the headlights stay
if (built) {
  const car = new CarFile((await buildAll(orig, model, wheels, { ...DEFAULTS, paint: '#ffffff' })).CARMENU_AU492, model), im = car.image('ATLAS').img;
  const was = new CarFile(orig.CARMENU_AU492, model).image('ATLAS').img;
  let up = 0; for (let i = 0; i < im.data.length; i++) if (im.data[i] > 1.5 * was.data[i] && im.data[i] > 100) up++;
  check('white: grey texture', im.channels === 1);
  check('white: body brighter than stock', up > 0.08 * im.data.length, up);
}
// index.html asks for the current version of every script before it starts them
if (built) {
  const { readdirSync } = await import('node:fs'), html = readFileSync(root + 'web/index.html', 'utf8');
  const missing = readdirSync(root + 'web/js').filter((f) => f.endsWith('.js') && f !== 'tools.js' && !html.includes(`'${f.slice(0, -3)}'`));
  check('index.html refreshes all scripts', !missing.length, missing.join());
}
// the car's own door on two pages of the car menu
if (built) {
  const car = new CarFile(orig.CARMENU_AU492, model), now = new CarFile(built.CARMENU_AU492, model);
  check('drive select: the first lamp above the car, in the file as in the preview; compared with Audi\'s own car it is Audi\'s', now.lights('driveSelect')[0].pos.join() === '-8,60,18' && lamps(car, DEFAULTS).driveSelect[0].pos.join() === '-8,60,18' && lamps(car, null).driveSelect[0].pos.join() === '-6,21,92');
  const spots = { 'Overlays_AU491/HUD.png': [[400, 450], [560, 210]], 'Overlays_AU491/HUD_RHD.png': [[560, 400], [590, 270]], 'Overlays_AU492/Sitze_AU492_RHD.png': [[200, 11], [135, 105]],
    'Overlays_AU492/Belegung_Lenkradtaste_AU492.png': [[560, 425], [545, 330]],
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
    if (name === 'Overlays_AU491/umluft_RHD.png') {        // nothing cut out, only its left edge fades
      const alpha = (i, x) => { let v = 0; for (let y = 0; y < i.height; y++) v = Math.max(v, i.data[4 * (y * i.width + x) + 3]); return v; };
      check(name + ' edge fades', alpha(b, 0) < 12 && alpha(a, 0) > 40, `${alpha(a, 0)} -> ${alpha(b, 0)}`);
      check(name + ' rest stays', Math.abs(alpha(a, 60) - alpha(b, 60)) <= 4, `${alpha(a, 60)} -> ${alpha(b, 60)}`);
      continue;
    }
    if (name === 'Overlays_AU492/RDK_AU492.png') {        // the see-through car: solid beside its mirror, where the painted one would shine through
      check(name + ' solid at the mirror', b.data[2 * (110 * b.width + 213) + 1] > 240 && a.data[2 * (110 * a.width + 213) + 1] < 200, a.data[2 * (110 * a.width + 213) + 1]);
      check(name + ' rest stays', Math.abs(at(a, [120, 160]) - at(b, [120, 160])) <= 4);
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
if (built) {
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
  {
    const p = pages.find((x) => x.id === 'Sitze'), m = car.model, moved = [p, p.rhd].every((x) => { const { body } = pageFor(x, DEFAULTS, m); return body[1] === x.body[1] - 25 && x.bodyAt.every((off, k) => f32(orig.CARMENU_AU492, off).toFixed(3) === x.body[k].toFixed(3) && f32(built.CARMENU_AU492, off).toFixed(3) === body[k].toFixed(3)); });
    check('seats page: the light along the sill, left- and right-hand drive', moved);
    check('no other page has its reflections moved', pages.every((x) => x === p || pageFor(x, DEFAULTS, m).body === x.body));
  }
  check('pages: raised by the lowering, or not at all', !far, far);
  check('right-hand drive clips raised too', pages.filter((p) => p.rhd).length === 5);
  check('stock height: pages stay', pages.every((p) => pageFor(p, { ...DEFAULTS, lowerCm: 0 }) === p));
  {      // the see-through car of the tyre pressure page covers the wider S line and RS4: they stand further from the camera, in the same place of the picture
    const p = pages.find((x) => x.id === 'Reifendruckkontrolle'), eye = [18.2, 3.6, 4.5], from = (q) => q.pos.map((v, i) => v - eye[i]), far = (q) => Math.hypot(...from(q));
    const a4 = pageFor(p, { ...DEFAULTS, bumpers: 'a4' }), rs4 = pageFor(p, { ...DEFAULTS, bumpers: 'rs4' }), other = pages.find((x) => x.id === 'Zentralverriegelung');
    check('tyre pressure: RS4 stands further back', far(rs4) / far(a4) > 1.06 && far(rs4) / far(a4) < 1.1, far(rs4) / far(a4));
    check('tyre pressure: only there', pageFor(other, { ...DEFAULTS, bumpers: 'rs4' }).pos.every((v, i) => v === pageFor(other, { ...DEFAULTS, bumpers: 'a4' }).pos[i]));
    const key = 'Overlays_AU491/zentralverriegelung.png', im = car.image(key).img, grille = (o) => doorPicture(im, model.doors[key], { ...DEFAULTS, blackOptic: false, ...o })[im.channels * (107 * im.width + 232) + im.channels - 1];
    check('central locking: Audi\'s grille only with Audi\'s bumper', grille({ bumpers: 'a4' }) > 60 && grille({ bumpers: 'rs4' }) < 30 && grille({ bumpers: 'sline' }) < 30);
  }
  check('start page and icons stay', pages.filter((p) => !p.at).length === 9, pages.filter((p) => !p.at).map((p) => p.id).join());
}
// A5 wheels (web/js/wheels.js), if files/CARMENU_AU493.orig.kzb is there
const donorPath = `${root}files/${DONOR.name}.orig.kzb`;
let donorBytes = null;
try { donorBytes = new Uint8Array(readFileSync(donorPath)); } catch { console.log('skip A5 wheels: no ' + donorPath); }
if (donorBytes) orig[DONOR.name] = donorBytes;
// the body texture is cleaned: only the body changes, and Audi's broken lines, stray paint and gaps in it are gone
if (part('light')) {
  const texel = (car, x, y) => Math.round(y) * car.image('ATLAS').img.width + Math.round(x);
  const open = (id) => { const m = MODELS[id]; return new CarFile(new Uint8Array(readFileSync(`${root}files/CARMENU_${id}.orig.kzb`)), m); };
  const cab = open('AU495'), was = cab.image('ATLAS').img.data, now = bodyTexture(cab), region = atlasMasks(cab);
  check('clean: only the body changes', was.every((v, i) => region[i] === 1 || v === now[i]));
  const black = (px) => { let n = 0; for (let y = 195; y < 285; y++) for (let x = 1755; x < 1880; x++) if (region[y * 2048 + x] === 1 && px[y * 2048 + x] < 20) n++; return n; };
  check('clean: no black dots above the lamp', black(was) > 15 && black(now) === 0, `${black(was)} -> ${black(now)}`);
  const sb = open('AU493'), of = atlasMasks(sb);
  check('A5 Sportback: no paint on the mirror glass', [[1595, 1455], [1606, 1460], [1618, 1468]].every(([x, y]) => of[texel(sb, x, y)] !== 1));
  check('A5 Sportback: paint above the tail lamp', [[1801, 1666], [1806, 1673]].every(([x, y]) => of[texel(sb, x, y)] === 1));
  check('A4: paint on the shoulder', of && ['AU491', 'AU492', 'AU496'].every((id) => { const c = open(id), r = atlasMasks(c); return [[1755, 1401], [1758, 1425]].every(([x, y]) => r[texel(c, x, y)] === 1); }));
  const what = (id, spots) => { const c = open(id), r = atlasMasks(c); return spots.map(([x, y]) => r[texel(c, x, y)]).join(); };
  check('A4 allroad: paint above the tail lamp, on the wing and below the headlight', what('AU496', [[1773, 1782], [1722, 1784], [1412, 1415], [1507, 1410], [163, 1884], [167, 1886]]) === '1,1,1,1,1,1');
  check('A4 allroad: no paint on the grille bars and the silver lip', what('AU496', [[844, 1565], [843, 1611], [842, 1679], [17, 2011], [168, 2024]]) === '2,2,2,0,0');
  check('A4 sedan: paint beside the tail lamp, rings at the back go with the black optic', what('AU491', [[1787, 1785], [127, 1925]]) === '1,2');
  check('Q2: no paint on the trims at the front', what('AU276', [[800, 760], [815, 759], [813, 767]]) === '0,0,0');
  check('Q5: no paint behind the rings', what('AU426', [[1731, 2037], [1732, 2037], [1733, 2037]]) === '0,0,0');
  check('A4 allroad: badge on the wing not painted, silver lip to its end', what('AU496', [[1480, 1383], [1530, 1380], [200, 2024], [300, 2024]]) === '0,0,0,0');
  check('A5s: trims on the wings are no paint', what('AU493', [[715, 1812]]) + what('AU494', [[727, 1814]]) + what('AU495', [[727, 1814]]) === '222');
  check('A5s: no paint inside the headlights', ['AU493', 'AU494', 'AU495'].map((id) => what(id, [[720, 1680]])).join() === '0,0,0' && what('AU494', [[1500, 1675], [1600, 1695]]) === '0,0');
  check('A5 Sportback: paint on the pillar beside the rear window', what('AU493', [[1500, 1675], [1600, 1700]]) === '1,1');
  for (const [id, x, y0, y1] of [['AU494', 0, 1700, 1760], ['AU495', 0, 1700, 1760]]) { const c = open(id), a = c.image('ATLAS').img.data, b = bodyTexture(c), r = atlasMasks(c); let had = 0, has = 0; for (let y = y0; y < y1; y++) { let p = 255, q = 255; for (let X = 1715; X < 1750; X++) if (r[y * 2048 + X] === 1) { p = Math.min(p, a[y * 2048 + X]); q = Math.min(q, b[y * 2048 + X]); } if (p < 60) { had++; if (q < 90) has++; } } check(id + ' clean: the gap beside the boot lid goes on to its end', had > 9 && has > 0.9 * had, `${has} of ${had}`); }
  for (const id of ['AU491', 'AU492', 'AU493', 'AU494', 'AU495', 'AU496']) {            // Audi's picture ends in the middle of the door
    const c = open(id), name = Object.keys(MODELS[id].doors).find((n) => n.endsWith('umluft.png')), { img } = c.image(name), out = doorPicture(img, MODELS[id].doors[name], DEFAULTS), n = img.channels, left = (d) => Math.max(...Array.from({ length: img.height }, (_, y) => d[n * y * img.width + n - 1]));
    check(id + ' air recirculation page: no edge in the door', left(img.data) > 100 && left(out) === 0, left(out));
  }
  {                                                                     // a picture's outlines: what goes, what stays
    const img = { width: 4, height: 1, channels: 4, data: Uint8Array.from([200, 200, 200, 255, 200, 20, 20, 255, 90, 90, 90, 255, 0, 0, 0, 255]) }, all = [[-9, -9], [13, -9], [13, 10], [-9, 10]];
    const grey = doorPicture(img, [['grey', all]], DEFAULTS), gone = doorPicture(img, [['cut', all]], DEFAULTS), alpha = (d) => [3, 7, 11, 15].map((i) => d[i]);
    check('pictures: grey goes, red stays', alpha(grey)[0] < 5 && alpha(grey)[1] > 200 && grey[4] > 150 && alpha(grey)[2] < 5 && alpha(grey)[3] < 5, [...grey].join());
    check('pictures: cut out', gone.every((v) => v < 5), [...gone].join());
    const row = { width: 9, height: 1, channels: 4, data: new Uint8Array(36).fill(200).map((v, i) => (i % 4 === 3 ? 255 : v)) }, over = doorPicture(row, [['paint', all, [2, 6]]], { ...DEFAULTS, paint: '#ff0000' }), see = Array.from({ length: 9 }, (_, i) => over[4 * i + 3]);
    check('pictures: painted on the left, then the 3D car takes over', see.slice(0, 3).every((v) => v === 255) && see[4] > 110 && see[4] < 145 && see.slice(6).every((v) => v === 0) && over[0] > 4 * over[1], see.join());
  }
  {                                                                     // a panel gap on a bright and on a dark panel, a wide shade
    const S = 1024, all = new Uint8Array(S * S).fill(1), px = (body, gap, from, to) => Uint8Array.from({ length: S * S }, (_, i) => (i % S >= from && i % S < to ? gap : body)), at = (d, x) => d[200 * S + x];
    const clean = (d) => cleanBody(d, S, all, (own) => new Uint8Array(S * S).fill(own ? 1 : 0)), bright = clean(px(120, 95, 199, 202)), dark = clean(px(70, 50, 199, 202)), wide = clean(px(120, 100, 100, 400));
    check('gaps: deeper on a bright panel', at(bright, 200) < 80 && at(bright, 170) === 120, at(bright, 200));
    check('gaps: as they were on a dark one', at(dark, 200) >= 50, at(dark, 200));
    check('gaps: a wide shade stays', at(wide, 200) === 100, at(wide, 200));
  }
  for (const id of ['AU276', 'AU426', 'AU736']) {                       // black parts in the paint's material: turned away from the light, on both sides, and nothing else
    const m = MODELS[id], a = open(id).mesh('Exterior'), b = baseCar(new Uint8Array(readFileSync(`${root}files/CARMENU_${id}.orig.kzb`)), m, { ...DEFAULTS, wheels: 'a4', lowerCm: 0 }, () => null, wheels).car.mesh('Exterior');
    let turned = 0, sides = new Set();
    for (let v = 0; v < a.count; v++) if ([0, 1, 2].some((k) => a.normals[3 * v + k] !== b.normals[3 * v + k])) { turned++; sides.add(Math.sign(a.positions[3 * v + 2])); }
    check(id + ' mirror glass turned away from the light', turned > 20 && turned < 200 && sides.size === 2, turned);
    check(id + ' nothing moved by it', a.positions.every((x, i) => x === b.positions[i]));
  }
  for (const id of ['AU494', 'AU495']) {                                // a lip only a few texels high
    const c = open(id), a = c.image('ATLAS').img.data, b = bodyTexture(c);
    let most = 0;
    for (let y = 2014; y < 2022; y++) for (let x = 20; x < 105; x++) most = Math.max(most, Math.abs(a[y * 2048 + x] - b[y * 2048 + x]));
    check(id + ' clean: the lip at the front stays even', most < 25, most);
  }
  for (const id of ['AU493', 'AU494', 'AU495']) {                       // the same page as a picture with and without alpha
    const c = open(id), name = Object.keys(MODELS[id].doors).find((n) => n.includes('HUD')), { img } = c.image(name), out = doorPicture(img, MODELS[id].doors[name], { ...DEFAULTS, paint: '#ff0000' });
    let blue = 0;
    for (let i = 0; i < out.length; i += img.channels) if (img.data[i] > 100 && Math.abs(img.data[i] - img.data[i + 2]) < 12 && out[i + 2] > out[i] + 40) blue++;
    check(id + ' head-up display page: nothing turns blue', blue === 0, blue);
  }
  // right-hand drive: pictures of the car's other side. The door is in the car's paint, or see-through with the 3D car's door behind it; the trims are dark with the black optic only
  for (const [id, m] of Object.entries(MODELS)) {
    const c = open(id), hud = carPages(c).find((p) => p.id === 'HUD'), layers = Object.keys(c.entries).filter((n) => /\/overlays\/(HUD|Belegung_Lenkradtaste)[^/]*RHD[^/]*$/.test(n));
    if (m.cladding && id !== 'AU496') check(id + ' head-up display page: a lowered car is raised, also with right-hand drive', hud.at?.every(Number.isFinite) && hud.rhd?.at.every(Number.isFinite));
    let grey = '', trims = 0, late = 0;
    for (const l of layers) {
      const name = c.layerPicture(l), { img } = c.image(name), { width: w, height: h, channels: n } = img, look = (o) => doorPicture(img, m.doors[name] || [], { ...DEFAULTS, paint: '#ff0000', ...o }), black = look({ blackOptic: true }), chrome = look({ blackOptic: false });
      let bad = 0;
      for (let y = h - 40; y < h - 10; y++) for (let x = w - 120; x < w - 10; x++) { const i = n * (y * w + x); if (img.data[i] > 60 && (n < 4 || img.data[i + 3] > 100) && !(black[i] > 3 * black[i + 1])) bad++; }
      if (bad) grey += `${name}: ${bad} `;
      for (let i = 0; i < img.data.length; i += n) if (img.data[i] > 150) { if (black[i] < 80 && black[i] < chrome[i] / 3) trims++; if (chrome[i] < 40 && black[i] < 40 && (n < 4 || chrome[i + 3] > 100)) late++; }
    }
    check(id + ' right-hand drive: two pages, no silver door', layers.length === 2 && !grey, layers.length + ' ' + grey);
    if (!/B9/.test(m.scene || 'B9') && id !== 'AU276') check(id + ' right-hand drive: trims dark with the black optic only', trims > 500 && late === 0, `${trims} ${late}`);
  }
}

if (donorBytes && part('rims')) {
  check('half floats', [0.49, -2.224, 1.165, 0.0001, 3.5].every((v) => Math.abs(HALF[toHalf(v)] - v) <= Math.abs(v) * 1e-3 + 1e-4));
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
// what makes it fast in the car (Safari runs without its compiler there): work is kept and only parts are looked at, with the same result
if (part('kept')) {
  let seed = 7;
  const random = (n) => (seed = (seed * 16807) % 2147483647) % n;
  const plainMax = (m, w, h, k, of) => Uint8Array.from(m, (v, i) => { const r = (k - 1) >> 1, x = i % w, y = (i - x) / w; for (let Y = Math.max(0, y - r); Y <= Math.min(h - 1, y + r); Y++) for (let X = Math.max(0, x - r); X <= Math.min(w - 1, x + r); X++) if (m[Y * w + X] === of) return of; return 1 - of; });
  let wrong = 0;
  for (let t = 0; t < 60; t++) {                         // sparse to full, up to every edge
    const w = 5 + random(40), h = 5 + random(30), some = 1 + random(12), m = Uint8Array.from({ length: w * h }, () => (random(some) ? t & 1 : 1 - (t & 1)));
    for (const k of [3, 7]) for (const of of [0, 1]) if (maxFilter(m, w, h, k, of).some((v, i) => v !== plainMax(m, w, h, k, of)[i])) wrong++;
  }
  check('masks grow, and their holes', wrong === 0, wrong);
  let cut = 0;
  for (let t = 0; t < 40; t++) {                         // a soft outline ends inside the box that is looked at
    const [w, h] = [80, 60], poly = Array.from({ length: 5 }, () => [12 + random(56), 12 + random(36)]), blur = t & 1 ? 1.5 : 0.25, m = polyMask(w, h, [poly], 1, blur), [x0, y0, x1, y1] = polyBox(w, h, [poly], 1, blur);
    m.forEach((v, i) => { const x = i % w, y = (i - x) / w; if (v > 1e-3 && (x <= x0 || x >= x1 - 1 || y <= y0 || y >= y1 - 1)) cut++; });
  }
  check('soft outlines are not cut off', cut === 0, cut);
  // one look after the other in the same car, as on the page: the texture is the one of a car that is opened for the first time
  const file = orig.CARMENU_AU492, fresh = (o) => { const bytes = Uint8Array.from(file), base = baseCar(bytes, model, o, donorBytes, wheels); return atlas(base.car, base.atlas || base.car.image('ATLAS').img, o); };
  const looks = [{}, { wheels: 'a4' }, { wheels: 'rs4', bumpers: 'rs4' }, { bumpers: 'sline', paint: '#b11226' }, { bumpers: 'rs4' }, { wheels: 'fork', lowerCm: 0 }].map((o) => optionsFor(model, { ...DEFAULTS, ...o }));
  for (const o of looks) { const base = baseCar(file, model, o, donorBytes, wheels); o.kept = atlas(base.car, base.atlas || base.car.image('ATLAS').img, o); }
  check('a look is the same after other looks', looks.every((o) => { const now = fresh(o); return now.length === o.kept.length && now.every((v, i) => v === o.kept[i]); }));
  const [one, two] = [file, Uint8Array.from(file)].map((bytes) => new CarFile(bytes, model)), px = one.image('ATLAS').img, data = Uint8Array.from(px.data);
  data[atlasMasks(one).lastIndexOf(1)] ^= 64; bodyTexture(one, px);
  const after = bodyTexture(one, { ...px, data }), right = bodyTexture(two, { ...px, data });
  check('another body: nothing of the last one is left in it', after.every((v, i) => v === right[i]));
  // the packer: what it is told from an earlier try only makes it faster
  const small = { width: 64, height: 40, channels: 3, data: Uint8Array.from({ length: 64 * 40 * 3 }, (_, i) => ((i % 192) + Math.floor(i / 192) * 3 + random(4)) & 255) }, plain = new Uint8Array(33);
  plain.set([0, 0, 0, 64, 0, 0, 0, 40, 8], 16);                              // 64 x 40, 8 bits
  const header = colourHeader(plain);
  const known = {}, best = await encodePng(small, header, 0, false, known), again = await encodePng(small, header, 0, false, known);
  check('PNG: the best filter is kept', best.length === again.length && known.size === best.length && decodePng(again).data.every((v, i) => v === small.data[i]));
  check('PNG: exactly as long as asked, or not at all', (await encodePngExact(small, header, best.length + 500))?.length === best.length + 500 && (await encodePngExact(small, header, best.length))?.length === best.length && await encodePngExact(small, header, best.length - 1) === null && await encodePngExact(small, header, best.length + 5) === null);
}
// the Tools page: what the server says, in words
if (part('basics')) {
  const set = (id, st) => ['MAINWIZARD', 'CARMENU', 'OPS'].map((n, i) => [`${n}_${id}`, Array.isArray(st) ? st[i] : st]);
  const r = read('version v1.5\nleft 1700\nfile OPS_AU492 modified\nfile BOOT none\nshots running 3 20\nshot 0001.png 292352\nlog installer.txt 900\n');
  check('tools: answer read', r.version === 'v1.5' && r.files.length === 2 && r.state === 'running' && r.done === 3 && r.count === 20 && r.shots[0].size === 292352 && r.logs[0].name === 'installer.txt');
  check('tools: originals', /originals are in place/.test(installed([...set('AU492', 'original'), ...set('AU491', 'original')])));
  check('tools: a look', installed([...set('AU492', 'modified'), ...set('AU491', 'original')]) === 'Your look is installed: A4 Avant.');
  check('tools: half a look', /only partly/.test(installed(set('AU492', ['modified', 'original', 'modified']))));
  check('tools: unknown files', /neither/.test(installed(set('AU492', ['unknown', 'original', 'original']))));
}
// which release a card is offered
if (part('basics')) {
  const order = ['v1.3', 'v1.4', 'v1.5-beta1', 'v1.5-beta2', 'v1.5-beta10', 'v1.5', 'v1.10-beta1', 'v1.10', 'v2.0'];
  // Tools, update from a file: the Wi-Fi card's zip of a release
  const list = readFileSync(root + 'wifi_card/files.txt', 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split(' '));
  const enc = (t) => new TextEncoder().encode(t), card = { 'README.txt': enc('x'), 'mod/a4carmenu/MODE': enc('wifi\n'), 'mod/a4carmenu/VERSION': enc('v9.9-beta1\n') };
  for (const [from, to] of list) card['mod/' + to] = new Uint8Array(readFileSync(root + from));
  const says = (files) => { try { readCard(files instanceof Uint8Array ? files : zipSync(files)); return 'fine'; } catch (e) { return e.message; } };
  const back = readCard(zipSync(card)), same = (b) => b.version === 'v9.9-beta1' && b.files.length === list.length && list.every(([, to]) => { const f = b.files.find(([n]) => n === to); return f && Buffer.compare(f[1], card['mod/' + to]) === 0; });
  check('card from a zip', same(back));
  check('card from a zip packed again on a Mac', same(readCard(zipSync({ ...Object.fromEntries(Object.entries(card).map(([n, b]) => ['a folder/' + n, b])), '__MACOSX/a folder/mod/._custom.sh': enc('x'), 'a folder/mod/.DS_Store': enc('x') }))));
  check('other zips refused', /not the Wi-Fi card/.test(says({ ...card, 'mod/a4carmenu/MODE': enc('backup\n') })) && /not the Wi-Fi card/.test(says({ 'Launcher/stuff.sh': enc('x') })));
  const part2 = Object.fromEntries(Object.entries(card).filter(([n]) => n !== 'mod/custom.sh'));
  check('zips that are not whole refused', /custom.sh is missing/.test(says(part2)) && /not a whole zip/.test(says(zipSync(card).slice(0, 90000))) && /not a whole zip/.test(says(enc('nothing'))));
  check('versions in order', order.every((a, i) => order.every((b, j) => newer(a, b) === i > j)));
  check('odd versions', newer('v1.4', '') && !newer('nonsense', '') && !newer('v1.4', 'v1.4-3-gabc1234') && newer('v1.5-beta1', 'v1.4-3-gabc1234') && !newer('v1.5-beta1', 'v1.5-beta1-2-gabc1234'));
  check('betas known', isBeta('v1.5-beta1') && !isBeta('v1.5') && !isBeta('v1.4-3-gabc1234') && !isBeta(''));
  const R = (tag_name, o) => ({ tag_name, prerelease: isBeta(tag_name), draft: false, ...o }), all = [R('v1.6-beta1', { draft: true }), R('v1.5-beta2'), R('v1.5-beta1'), R('v1.4'), R('v1.3')];
  check('finished versions only', choose(all, 'v1.3', false) === 'v1.4' && choose(all, 'v1.4', false) === null);
  check('test versions with the switch', choose(all, 'v1.4', true) === 'v1.5-beta2' && choose(all, 'v1.5-beta2', true) === null);
  check('from a test version to the finished one', choose([R('v1.5'), ...all], 'v1.5-beta2', false) === 'v1.5' && choose([R('v1.5'), ...all], 'v1.5-beta2', true) === 'v1.5');
  check('a beta that was not marked as one', choose([R('v1.5-beta1', { prerelease: false })], 'v1.4', false) === null);
}
// every design in every size: the rim grows with the inches, the tyre's outside, the width and the rest stay
if (part('rims')) {
  const inch = 0.0127 / 0.6684;
  for (const w of ['a4', ...(donorBytes ? ['a5'] : []), ...Object.keys(OWN)]) {
    const sizes = [], made = (rimSize) => baseCar(orig.CARMENU_AU492, model, { ...DEFAULTS, wheels: w, rimSize }, donorBytes, wheels).car;
    const wheel = (mesh, mat) => { let r = 0, lo = 9, hi = -9; for (const i of mesh.subs.find((x) => x.mat === mat).indices) { const [x, y, z] = mesh.positions.subarray(3 * i, 3 * i + 3); if (x > 0 || z < 0) continue; r = Math.max(r, Math.hypot(x + 2.223, y - 0.49)); lo = Math.min(lo, z); hi = Math.max(hi, z); } return [r, lo, hi]; };
    for (let n = SIZES.min; n <= SIZES.max; n++) { const m = made(n).mesh('Tires'); sizes.push([wheel(m, 340), wheel(m, 341)]); }
    const near = (a, b, e) => Math.abs(a - b) < e;
    check(`${w} rim: an inch more each`, sizes.every((s, i) => !i || near(s[0][0] - sizes[i - 1][0][0], inch, 0.0012)), sizes.map((s) => s[0][0].toFixed(4)).join());
    check(`${w} sizes: width and tyre's outside stay`, sizes.every((s) => near(s[1][0], sizes[0][1][0], 0.0016) && near(s[0][1], sizes[0][0][1], 1e-6) && near(s[0][2], sizes[0][0][2], 1e-6) && s[1][0] - s[0][0] > 0.02), JSON.stringify(sizes));
  }
  check('no size given: as the design comes', rimSize({ wheels: 'a4' }) === SIZES.audi && rimSize({ wheels: 'rotor' }) === SIZES.own && resize(orig.CARMENU_AU492, model, { wheels: 'a4' }) === orig.CARMENU_AU492);
}
// the own wheels (data/wheels.json), 20 inch
if (part('rims')) for (const [nr, key] of Object.keys(OWN).entries()) {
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
  for (const paint of [['#000000', '#e9e9e6'][nr % 2]]) {              // one paint each: the paints are tested with the cars
    const b = await buildAll(orig, model, wheels, { ...DEFAULTS, wheels: key, paint });
    const car = new CarFile(b.CARMENU_AU492, model);
    check(`${key} build ${paint}`, b.CARMENU_AU492.length === orig.CARMENU_AU492.length && car.image('ATLAS').img.width === 2048
      && car.mesh('Tires').positions.every((v, i) => v === m.positions[i])
      && b.MAINWIZARD_AU492.length === orig.MAINWIZARD_AU492.length && b.MAINWIZARD_AU492.some((v, i) => v !== orig.MAINWIZARD_AU492[i]));
  }
}

// the pictures, drawn from the 3D model: where Audi's car is, painted (glass not), with the chosen wheels and gloss, lowered
for (const m of Object.values(MODELS).filter((x) => x.bumpers)) if (part('pictures-' + m.id)) {
  let files;
  try { files = Object.fromEntries(m.files.map((n) => [n, new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`))])); } catch { continue; }
  const views = Object.keys(m.pictures).flatMap((f) => pictures(files[`${f}_${m.id}`], m, f));
  const ready = (full) => pictureCamera(baseCar(files['CARMENU_' + m.id], m, full, donorBytes, wheels), m, full);
  const make = (o) => {
    const full = { ...DEFAULTS, paint: '#8a0f12', lowerCm: 0, wheels: 'rotor', ...o }, camera = ready(full);
    return Object.fromEntries(views.map((p) => [p.id, carPicture(camera, m, p, full.blackOptic)]));
  };
  const red = make({}), other = make({ wheels: 'yspoke' }), low = make({ lowerCm: 9 }), dull = make({ gloss: 0.2 });
  // [painted spot, glass]
  const spots = { MAINWIZARD0: [[240, 75], [175, 42]], MEKKA_COMPASS0: [[70, 68], [70, 30]], OPS0: [[55, 60], [55, m.id === 'AU491' ? 112 : 142]],
    OPS1: [[165, 62], [97, 62]], OPS2: [[52, 130], [52, 82]], ARA0: [[440, 62], [512, 300]] };
  for (const p of views) {
    const { width: w, channels: ch, data } = p.img, d = red[p.id], what = `${m.label} ${p.id}`, at = ([x, y]) => [...d.subarray(ch * (y * w + x), ch * (y * w + x) + 3)];
    if (ch === 4) {
      let both = 0, any = 0;
      for (let i = 3; i < d.length; i += 4) { const a = data[i] > 128, b = d[i] > 128; if (a || b) any++; if (a && b) both++; }
      check(`${what}: same place as Audi's car`, both / any > 0.93, (both / any).toFixed(3));
    } else {
      let changed = 0;
      for (let i = ch * w * 128; i < d.length; i++) if (d[i] !== data[i]) changed++;
      check(`${what}: floor untouched`, changed === 0, changed);
    }
    const [paint, glass] = spots[p.id].map(at);
    check(`${what}: painted`, paint[0] > Math.max(paint[1], paint[2]) + 25, paint.join());
    check(`${what}: glass not`, Math.max(...glass) - Math.min(...glass) < 14, glass.join());
    check(`${what}: follows the gloss`, d.some((v, i) => Math.abs(v - dull[p.id][i]) > 8));
    const lowers = p.kind === 'main' || p.kind === 'rear';
    check(`${what}: ${lowers ? 'lowered' : 'stays at its height'}`, d.some((v, i) => v !== low[p.id][i]) === lowers);
  }
  const { width: w, height: h } = views[0].img, a = red.MAINWIZARD0, b = other.MAINWIZARD0;
  let inW = 0, outW = 0, bright = 0;
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = Math.floor(i / w);
    if ([0, 1, 2].some((c) => a[4 * i + c] !== b[4 * i + c])) { if ((x > 146 && x < 188 && y > 105 && y < 172) || (x > 7 && x < 42 && y > 70 && y < 130)) inW++; else outW++; }
    if (x > 195 && x < 255 && y > 97 && y < 120 && Math.min(a[4 * i], a[4 * i + 1], a[4 * i + 2]) > 170) bright++;
  }
  check(`${m.label} main menu: only the wheels depend on the wheels`, inW > 1200 && outW === 0, `${inW} ${outW}`);
  check(`${m.label} main menu: headlight bright`, bright > 100, bright);
  for (const paint of ['#ffffff', '#ffcc00', '#1f4f9a', '#000000', '#1f3a2c', '#ff00ff']) {
    const full = { ...DEFAULTS, paint }, camera = ready(full);
    let bad = '';
    for (const f of Object.keys(m.pictures)) { try { await buildPictures(files[`${f}_${m.id}`], m, f, full, camera); } catch (e) { bad += e.message + ' '; } }
    check(`${m.label} pictures fit in ${paint}`, !bad, bad);
  }
  // the boot animation: same size and length, the car in it is painted up to its roof, the right side stays
  try { for (const n of m.bootFiles) files[n] = new Uint8Array(readFileSync(`${root}files/${n}.canim`)); } catch { console.log('skip boot animation'); continue; }
  for (const boot of ['a4', 'quattro']) {
    const was = readAnimation(files[m.boot[boot]]), now = readAnimation(await bootFile(files, m, wheels, { ...DEFAULTS, paint: '#8a0f12', boot })), dx = boot === 'a4' ? 0 : -71;
    const px = (n, x, y) => [...n.images[1].data.subarray(4 * (y * 1024 + x), 4 * (y * 1024 + x) + 3)], roof = px(now, 333 + dx, 106), hood = px(now, 333 + dx, 250);
    check(`${m.label} boot ${boot}: size`, was.raw.length === now.raw.length && bootFrames(now).duration === bootFrames(was).duration);
    check(`${m.label} boot ${boot}: roof and hood painted`, [roof, hood].every((c) => c[0] > c[1] + 20), `${roof} ${hood}`);
    check(`${m.label} boot ${boot}: right side stays`, [700, 800, 1000].every((x) => px(now, x, 300).join() === px(was, x, 300).join()));
  }
}

/** the layers of a car menu file that lie on the pages and that nothing here knows: a page has its picture, and what polishes Audi's silver car is emptied */
const unknownLayers = (car, pages) => {
  const known = new Set([...pages.flatMap((p) => p.overlays.map((o) => o.img)), ...retouchPictures(car)]), at = `/Layers/carMenu_${car.model.scene || 'B9'}_root/carMenue_complete_offscreen/overlays/`;
  const strange = Object.keys(car.entries).filter((p) => p.startsWith(at) && !/_RHD$|\/(Verbrauchstatistik|WeicheMaske)$/.test(p) && car.has(p, 'ImageLayerTexture') && car.layerPicture(p) && !known.has(car.layerPicture(p)));
  return [...strange.map((p) => p.slice(at.length)), ...pages.filter((p) => p.overlays.every((o) => o.retouch) && !['0_Default_Position', 'Solardach'].includes(p.id)).map((p) => p.id + ' without a picture')].join();
};
// every car: its files are found by name, the names in models.js fit, and every look can be built
if (part('cars')) {
  const { createHash } = await import('node:crypto');
  for (const m of Object.values(MODELS).filter((x) => x.bumpers)) {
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
    check(m.label + ' pages: all layers known', !unknownLayers(car, pages), unknownLayers(car, pages));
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
          for (const n of ['ATLAS', 'ATLAS_RGB']) if (!now.texturesOf(n).length || now.texturesOf(n).some((o) => now.dv.getUint32(o + 8, true) !== 2 || now.dv.getFloat32(o + 20, true) !== 8)) why += 'filter ' + n + ' ';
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

// the cars that came later: their files, places and pictures
const PAGE_COUNT = { AU496: 35, AU493: 36, AU494: 36, AU495: 36, AU276: 27, AU426: 40, AU736: 43 };
for (const m of Object.values(MODELS).filter((x) => !x.bumpers)) if (part('car-' + m.id)) {
  const { createHash } = await import('node:crypto'), read = (p) => readFileSync(root + p, 'utf8');
  const installer = read('sd_package/mod/custom.sh'), server = read('wifi_card/server.py'), rescue = read('rescue_card/Launcher/stuff.sh');
  for (const n of m.files) {
    check(`${n} in the installer`, installer.includes(`${n}) OSHA=${m.sums[n]}\n`) && installer.includes(`        ${n}) OLD="`));
  }
  check(`${m.label} is a car of the installer and the server`, new RegExp(`\nCARS=".*\\b${m.id}\\b`).test(installer) && installer.includes(`        ${m.id}) LABEL=`) && server.includes(`'${m.id}'`));
  for (const n of m.bootFiles) check(`${n} in the installer and the server`, installer.includes(`${n}:${m.bootSums[n]}`) && server.includes(`'${n}'`));
  const strange = optionsFor(m, { ...DEFAULTS, lowerCm: 99, bumpers: 'rs4', wheels: 'a5', boot: 'a4', rimSize: 17, windowTint: 0.1 }), sizes = m.rims || SIZES;
  check(`${m.label}: only what the car has`, strange.bumpers === 'a4' && (m.front ? strange.wheels === (['AU493', 'AU494', 'AU495'].includes(m.id) ? 'a4' : 'rA5') : strange.wheels === 'a5') && strange.lowerCm === lowest(m).max && (strange.boot === 'off' || !!m.boot[strange.boot]) && strange.rimSize >= sizes.min && strange.windowTint === stockTint(m));
  let files;
  try { files = Object.fromEntries([...m.files.map((n) => [n, n + '.orig.kzb']), ...m.bootFiles.map((n) => [n, n + '.canim'])].map(([n, f]) => [n, new Uint8Array(readFileSync(`${root}files/${f}`))])); } catch { console.log('skip ' + m.label + ': no files'); continue; }
  for (const n of m.files) check(`${n}: checksum, size on the rescue card`, createHash('sha256').update(files[n]).digest('hex') === m.sums[n] && rescue.includes(`${n}:${files[n].length}`));
  const name = m.fileOf.CARMENU, car = new CarFile(files[name], m), pages = carPages(car), modes = driveModes(car);
  check(`${m.label} pages`, pages.length === PAGE_COUNT[m.id] && pages.every((p) => [...p.pos, ...p.rot, ...p.body, ...p.glass, ...p.lights.flatMap((l) => [...l.pos, l.att])].every(Number.isFinite)), pages.length);
  let bad = '';
  for (const n of [...pages.flatMap((p) => p.overlays.map((o) => o.img)), ...Object.values(modes).flat().map(([n]) => n), ...Object.keys(m.doors), 'Gridtexture/grid_new.png', 'Overlays_AU491/WeicheMaske2.png', 'Overlays_AU491/Saule_rechts.png']) try { car.image(n); } catch (e) { bad += e.message + ' '; }
  check(`${m.label} page pictures`, !bad, bad);
  check(`${m.label} pages: all layers known`, !unknownLayers(car, pages), unknownLayers(car, pages));
  check(`${m.label} materials`, ['Exterior', 'Glas', 'Interior', 'Tires'].every((k) => car.mesh(k).subs.every((s) => s.mat < 400 && (car.mats[s.mat] || s.mat < 300))));
  check(`${m.label} size in drive select`, Math.abs(car.driveScale() - (m.scene?.[0] === 'Q' ? 0.9 : 0.936)) < 1e-3, car.driveScale());
  const plain = optionsFor(m, { ...DEFAULTS, wheels: 'a4' }), polish = retouchPictures(car), mine = new CarFile(await buildCarmenu(files[name], m, plain, baseCar(files[name], m, plain, null, wheels)), m);
  check(`${m.label} pictures that polish the silver car are empty`, polish.length === { AU276: 8, AU426: 1, AU736: 1, AU493: 4, AU494: 1, AU495: 5, AU496: 1 }[m.id], polish.length);
  check(`${m.label} no page loses its own picture`, pages.every((p) => p.overlays.every((o) => !!o.retouch === polish.includes(o.img))), pages.flatMap((p) => p.overlays.filter((o) => !!o.retouch !== polish.includes(o.img)).map((o) => p.id + ' ' + o.img)).join());
  check(`${m.label} nothing of them is left`, polish.every((n) => mine.image(n).img.data.every((v) => v === 0)));
  check(`${m.label} windows as light as thought`, Math.abs(car.material((m.windows || [344])[0]).blend - stockTint(m)) < 1e-3);
  const looks = [{ paint: '#8a0f12', wheels: 'rotor', lowerCm: 4 }, { paint: '#000000', wheels: 'a4', lowerCm: 9 }, { paint: '#ffcc00', wheels: 'yspoke', lowerCm: 0, blackOptic: false }, { paint: '#ffffff', wheels: 'fork', rimSize: 18 }, { paint: '#1f4f9a', wheels: 'blade', rimSize: 21, gloss: 0.3 }];
  for (const [k, look] of looks.entries()) {
    const full = { ...DEFAULTS, ...look, boot: 'quattro' }, b = await buildAll(files, m, wheels, full), now = new CarFile(b[name], m), what = `${m.label} ${look.paint} ${look.wheels}`;
    check(`${what}: sizes, all files changed`, m.files.every((n) => b[n].length === files[n].length && b[n].some((v, i) => v !== files[n][i])));
    check(`${what}: lowered`, Math.abs(now.rideHeight() + (full.lowerCm * 0.136 / 9) * (m.unit ? 668.4 / m.unit : 1)) < 1e-5, now.rideHeight());
    const T = now.mesh('Tires'), T0 = car.mesh('Tires'), top = (g) => g.positions.reduce((q, v, i) => (i % 3 === 1 ? Math.max(q, v) : q), 0);
    check(`${what}: tyres keep their size`, Math.abs(top(T) - top(T0)) < 0.002 && T.positions.every(Number.isFinite), top(T) - top(T0));
    if (k) continue;
    const at = now.image('ATLAS').img, was = car.image('ATLAS').img, S = at.width, px = (x, y) => [0, 1, 2].map((c) => at.data[at.channels * (y * S + x) + c]);
    const [x0, y0, x1, y1] = m.keep[0], cx = Math.round(((x0 + x1) / 3000) * S), cy = Math.round(((y0 + y1) / 3000) * S);
    let painted = 0, lamp = 0;
    for (let i = 0; i < S * S; i++) if (at.data[at.channels * i] > at.data[at.channels * i + 2] + 30) painted++;
    for (let y = cy - 10; y < cy + 10; y++) for (let x = cx - 10; x < cx + 10; x++) { const c = px(x, y); if (Math.max(...c) !== Math.min(...c) || Math.abs(c[0] - was.data[y * S + x]) > 4) lamp++; }
    check(`${what}: body painted, headlight not`, painted / S / S > 0.1 && painted / S / S < 0.45 && lamp === 0, `${(painted / S / S).toFixed(3)} ${lamp}`);
    check(`${what}: windows darker`, (m.windows || [344]).every((id) => Math.abs(now.material(id).blend - full.windowTint) < 1e-6));
    check(`${what}: drive select's first lamp is above the car or stronger, the preview has the same`, (([a], [b]) => (!m.driveLamp || (m.driveLamp.pos ? a.pos[1] === 60 : a.att > 1)) && JSON.stringify(a) === JSON.stringify({ ...b, att: Math.fround(b.att) }))(now.lights('driveSelect'), lamps(car, DEFAULTS).driveSelect));
    check(`${what}: drive select's reflections have a place`, now.driveReflections().every((p, i) => Math.hypot(...p) > 5 && (!m.driveShine || p.every((v, k) => Math.abs(v - m.driveShine[i][k]) < 1e-4))), JSON.stringify(now.driveReflections()));
    if (m.glassSwapped) { const box = (c, mat) => { const g = c.mesh('Glas'), s = g.subs.find((q) => q.mat === mat); return Math.max(...[...s.indices].map((i) => g.positions[3 * i + 1])); }; check(`${what}: the windows have the windows' glass`, box(car, 344) < 1.3 && box(now, 344) > 1.9 && box(now, 345) < 1.3); }
    for (const f of Object.keys(m.pictures)) for (const [i, p] of pictures(b[m.fileOf[f]], m, f).entries()) {
      const o = pictures(files[m.fileOf[f]], m, f)[i].img, { width: w, height: h, channels: ch, data: d } = p.img;
      let red = 0, both = 0, any = 0, same = true;
      for (let q = 0; q < w * h; q++) {
        if (d[ch * q] > d[ch * q + 2] + 25 && (ch < 4 || d[ch * q + 3] > 128)) red++;
        if (ch === 4 && q < w * h * 0.6) { const u = d[4 * q + 3] > 128, v = o.data[4 * q + 3] > 128; if (u || v) any++; if (u && v) both++; }
        if (ch === 3 && q > w * 170 && Math.abs(d[3 * q] - o.data[3 * q]) > 3) same = false;
      }
      check(`${what} ${p.id}: painted`, red > w * h * (f === 'ARA' ? 0.03 : 0.15), (red / w / h).toFixed(3));
      if (any) check(`${what} ${p.id}: same place as Audi's car`, both / any > 0.87, (both / any).toFixed(3));
      check(`${what} ${p.id}: floor stays`, same);
    }
    for (const boot of Object.keys(m.boot)) {
      const wasB = readAnimation(files[m.boot[boot]]), nowB = readAnimation(await bootFile(files, m, wheels, { ...full, boot })), d = nowB.images[1].data;
      let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 2] + 20) red++;
      check(`${what} boot ${boot}`, wasB.raw.length === nowB.raw.length && red > 15000 && [800, 1000].every((x) => d[4 * (300 * 1024 + x)] === wasB.images[1].data[4 * (300 * 1024 + x)]), red);
    }
  }
  // Audi has packed the textures of some cars to the last byte: light and satin paints have to fit as well, and not only very coarsely
  for (const paint of ['#e9e9e6', '#a9adb2', '#808080']) {
    const o = optionsFor(m, { ...DEFAULTS, paint, wheels: 'a4', gloss: 0.2 }), base = baseCar(files[name], m, o, null, wheels);
    let now = null, why = '';
    try { now = new CarFile(await buildCarmenu(files[name], m, o, base), m); } catch (e) { why = e.message; }
    check(`${m.label} ${paint}, own rims: fits`, !!now, why);
    if (!now) continue;
    const off = (a, b, ch = 1) => { let sum = 0; for (let i = 0; i < b.length; i += ch) sum += Math.abs(a[i] - b[i]); return (sum * ch) / b.length; };
    const body = off(now.image('ATLAS').img.data, atlas(base.car, base.car.image('ATLAS').img, o));
    check(`${m.label} ${paint}, own rims: fine`, body < 1.6, body.toFixed(2));
const shown = reflections(car, o), filed = reflections(now, null);
    for (const [k, side] of [['cube', 1], ['cube', 2], ['cube', 4], ['cubeWindow', 2]]) { const d = off(filed[k][side], shown[k][side]); check(`${m.label} satin: ${k} ${side} as in the preview`, d < 2.5, d.toFixed(2)); }
  }
}

// Audi's rims of the other cars on every car, and very low cars, whose wheels lean in
if (part('others')) {
  const files = {}, file = (id) => files[id] ||= new Uint8Array(readFileSync(`${root}files/CARMENU_${id}.orig.kzb`));
  let there = true;
  try { Object.keys(MODELS).forEach(file); } catch { there = false; console.log('skip rims of other cars: no files'); }
  if (there) for (const m of Object.values(MODELS)) {
    const orig = file(m.id), was = new CarFile(orig, m), T0 = was.mesh('Tires'), high = (g) => g.positions.reduce((q, v, i) => (i % 3 === 1 ? Math.max(q, v) : q), 0);
    check(`${m.label}: rims to choose`, rimsFor(m).length >= 3 && rimsFor(m).every((k) => RIMS[k].car !== m.id));
    for (const k of rimsFor(m)) {
      const full = { ...DEFAULTS, wheels: k, paint: '#1f4f9a', rimSize: 21, lowerCm: 5 };
      let why = '';
      try {
        const base = baseCar(orig, m, full, file, wheels), T = base.car.mesh('Tires'), sizes = T.subs.every((s, i) => s.indices.length === T0.subs[i].indices.length && s.indices.every((v) => v < T.count));
        const list = T.subs.find((s) => s.mat === 340).indices; let real = 0;
        for (let i = 0; i < list.length; i += 3) if (list[i] !== list[i + 1] && list[i + 1] !== list[i + 2] && list[i + 2] !== list[i]) real++;
        if (!sizes || T.count !== T0.count) why += 'mesh sizes ';
        if (!T.positions.every(Number.isFinite) || Math.abs(high(T) - high(T0)) > 0.002) why += 'tyre ';
        if (real < 4 * 1100) why += 'too simple ' + real / 4;
        const b = await buildCarmenu(orig, m, full, base);
        if (b.length !== orig.length) why += 'size ';
      } catch (e) { why = e.message; }
      check(`${m.label} with the rims of the ${RIMS[k].label}`, !why, why);
    }
    // very low: the wheels lean a little around their hubs and stay flush with the wings
    const low = lowest(m).max, tires = (o) => baseCar(orig, m, { ...DEFAULTS, ...o }, null, wheels).car.mesh('Tires'), flat = tires({ lowerCm: 0 }), leant = tires({ lowerCm: low });
    const out = (g, ok) => { let q = 0, n = 0; for (let v = 0; v < flat.count; v++) if (ok(flat.positions[3 * v + 1])) { q += Math.abs(g.positions[3 * v + 2]) - Math.abs(flat.positions[3 * v + 2]); n++; } return q / n; };
    const hub = high(flat) / 2, top = out(leant, (y) => y > 1.7 * hub), mid = out(leant, (y) => Math.abs(y - hub) < 0.1), foot = out(leant, (y) => y < 0.3 * hub);
    check(`${m.label}: very low wheels lean in and stay wide`, camber(m, low) >= 3 && camber(m, 5) === 0 && top < mid - 0.01 && foot > mid + 0.01 && mid > -0.03, `${top.toFixed(3)} ${mid.toFixed(3)} ${foot.toFixed(3)}`);
  }
}

// the other bumpers (web/js/bumpers.js, data/sline.json and data/rs4.json)
for (const m of Object.values(MODELS).filter((x) => x.bumpers)) for (const kind of ['sline', 'rs4']) if (part(`${kind}-${m.id}`)) {
  let files;
  try { files = Object.fromEntries(m.files.map((n) => [n, new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`))])); } catch { console.log('skip bumpers: no files of the ' + m.label); continue; }
  const name = 'CARMENU_' + m.id, was = new CarFile(files[name], m), E = was.mesh('Exterior'), what = `${m.label} ${kind}`, wide = kind === 'rs4';
  const L = was.meshLayout('Exterior');
  for (const o of [{}, { paint: '#1f4f9a', blackOptic: false }]) {
    const full = { ...DEFAULTS, ...o, bumpers: kind }, b = await buildAll(files, m, wheels, full), plain = await buildAll(files, m, wheels, { ...full, bumpers: 'a4' });
    check(`${what}: sizes`, m.files.every((n) => b[n].length === files[n].length));
    const car = new CarFile(b[name], m), N = car.mesh('Exterior');
    check(`${what}: mesh counts`, N.count === E.count && N.subs.every((x, i) => x.mat === E.subs[i].mat && x.indices.length === E.subs[i].indices.length));
    check(`${what}: points in range`, N.subs.every((x) => x.indices.every((i) => i < N.count)) && N.positions.every(Number.isFinite) && N.uvs.every(Number.isFinite));
    const box = (g, a, f) => { let v = f === Math.max ? -Infinity : Infinity; for (const x of g.subs) for (const i of x.indices) v = f(v, g.positions[3 * i + a]); return v; };
    check(`${what}: outer size`, [0, 1, 2].every((a) => [Math.min, Math.max].every((f) => Math.abs(box(N, a, f) - box(E, a, f)) < 0.08)), [0, 1, 2].map((a) => [box(N, a, Math.min), box(N, a, Math.max)]).join(' | '));
    const off = (g) => g.subs.reduce((n, x) => n + [...new Set(x.indices)].filter((i) => Math.abs(Math.hypot(...g.normals.subarray(3 * i, 3 * i + 3)) - 1) > 0.06).length, 0);
    // nothing reaches through the inside of the car: a point that was not found once lay in the middle of it
    const long = (g) => { const s = g.subs.find((x) => x.mat === MAT.PAINT).indices, P = g.positions; let k = 0; for (let i = 0; i < s.length; i += 3) { const x = [0, 1, 2].map((j) => P[3 * s[i + j]]), z = [0, 1, 2].map((j) => Math.abs(P[3 * s[i + j] + 2])); if (Math.max(...x) - Math.min(...x) > 1.5 && Math.max(...z) < 1) k++; } return k; };
    check(`${what}: nothing across the inside`, long(N) <= long(E), `${long(N)}, Audi's ${long(E)}`);
    check(`${what}: normals`, off(N) <= off(E), `${off(N)}, Audi's ${off(E)}`);
    // the flat dark parts in front (grille, intakes) face where they reflect the dark on every page: DARK in tools/bumpers/rs4.mjs
    const facing = ([x, y]) => [...new Set(N.subs.find((s) => s.mat === MAT.PAINT).indices)].filter((i) => N.positions[3 * i] < -2.9 && Math.abs(N.normals[3 * i] - x) < 0.01 && Math.abs(N.normals[3 * i + 1] - y) < 0.01).length;
    check(`${what}: grille and intakes stay dark`, facing([-0.978, -0.208]) > 60 && facing([-0.62, -0.78]) + facing([-0.86, -0.48]) < 20, [facing([-0.978, -0.208]), facing([-0.62, -0.78]), facing([-0.86, -0.48])].join());
    let sym = 0; const pts = new Set(); const k = (x, y, z) => [x, y, z].map((v) => v.toFixed(2)).join();
    for (const x of N.subs) for (const i of new Set(x.indices)) pts.add(k(N.positions[3 * i], N.positions[3 * i + 1], Math.abs(N.positions[3 * i + 2])) + (N.positions[3 * i + 2] > 0));
    for (const q of pts) if (q.endsWith('true') && !pts.has(q.slice(0, -4) + 'false')) sym++;
    check(`${what}: both sides alike`, sym < pts.size * 0.1, `${sym} of ${pts.size}`);
    // in the car menu file only the mesh, the pictures and one page's place differ from the same look with Audi's bumpers
    const at = car.image('ATLAS'), end = L.subs.at(-1).off + L.subs.at(-1).cnt * 2;
    const more = ['Glas', 'Tires'].map((n) => was.meshLayout(n)), lo = Math.min(...more.map((l) => l.base)), hi = Math.max(...more.map((l) => l.base + l.nv * l.stride));      // RS4: windows and wheels move too
    const soft = wide ? ['Cubemap/minus_z.png', 'Cubemap/plus_y.png'].map((n) => was.image(n)) : [];           // the RS4 has softer reflections
    if (!full.blackOptic) soft.push(was.image('Overlays_AU491/zentralverriegelung.png'));      // without Audi's grille
    for (const p of carPages(was)) if (p.covered) soft.push(...[...p.at, ...(p.rhd?.at || [])].map((off) => ({ off, length: 4 })));      // tyre pressure: further back
    let else_ = 0;
    for (let i = 0; i < b[name].length; i++) if (b[name][i] !== plain[name][i] && !soft.some((x) => i >= x.off && i < x.off + x.length) && !(i >= L.base && i < end) && !(i >= at.off && i < at.off + at.length) && !(wide && i >= lo && i < hi)) else_++;
    check(`${what}: nothing else changed`, else_ === 0, else_);
    // how far out the front and the rear wheels are; the RS4's lean out a little at the bottom at this height
    const wheel = (c, end) => { const t = c.mesh('Tires'); let v = 0; for (let i = 0; i < t.positions.length; i += 3) if (Math.sign(t.positions[i]) === end) v = Math.max(v, t.positions[i + 2]); return v; };
    const [front, rear] = [-1, 1].map((end) => wheel(car, end) - wheel(new CarFile(plain[name], m), end));
    check(`${what}: wheels ${wide ? 'moved out, more in front' : 'where they were'}`, wide ? front > 0.07 && front < 0.085 && rear > 0.05 && rear < 0.07 : front === 0 && rear === 0, [front, rear].join());
    const flank = (g, x) => { let v = 0; for (const s of g.subs) for (const i of s.indices) if (Math.abs(g.positions[3 * i] - x) < 0.15 && g.positions[3 * i + 1] < 0.75) v = Math.max(v, g.positions[3 * i + 2]); return v; };
    check(`${what}: doors as before`, Math.abs(flank(N, 0) - flank(E, 0)) < 0.002, flank(N, 0) - flank(E, 0));
    if (wide) check(`${what}: wider at the wheels`, flank(N, 1.45) - flank(E, 1.45) > 0.02, flank(N, 1.45) - flank(E, 1.45));
    check(`${what}: seen on the compass`, b['MEKKA_COMPASS_' + m.id].some((v, i) => v !== plain['MEKKA_COMPASS_' + m.id][i]));
  }
}

// coloured light: Audi's stays without it; the horizon, the reflections and the background of the menus take the colour
if (part('light')) {
  const audi = new Uint8Array(readFileSync(`${root}files/${MENU.name}.png`)), was = decodePng(audi), W = was.width, own = { ...DEFAULTS, wheels: 'a4' };
  check('Audi\'s light: nothing to do', !lightTint(own) && !horizon(new CarFile(orig.CARMENU_AU492, model), own) && await menuFile({ [MENU.name]: audi }, own) === null);
  check('without the MMI\'s background: only the car\'s files', await menuFile({}, { ...own, light: '#4f86d8' }) === null);
  const colour = (lightStrength) => { const f = reflections(new CarFile(orig.CARMENU_AU492, model), { ...own, light: '#4f86d8', lightStrength }).cube[1]; let most = 0; for (let i = 0; i < f.length; i += 3) most = Math.max(most, Math.max(f[i], f[i + 1], f[i + 2]) - Math.min(f[i], f[i + 1], f[i + 2])); return most; };
  const steps = [0, 0.2, 0.4, 0.7, 1].map(colour);
  check('strength: from white light to the full colour', steps[0] === 0 && steps.every((v, i) => !i || v > steps[i - 1]) && steps[4] > 120, steps.join());
  for (const [name, light, most] of [['cold', '#4f86d8', 2], ['red', '#d02a2a', 0], ['any', '#00ff40', 1]]) {
    const opts = { ...own, light }, now = decodePng(await menuFile({ [MENU.name]: audi }, opts));
    const at = (x, y) => [0, 1, 2].map((c) => now.data[3 * (y * W + x) + c]), top = at(577, 60), low = at(577, 420), grey = was.data[2 * (420 * W + 577)];
    check(`${name}: menus the same size`, now.width === W && now.height === was.height && now.channels === 3);
    check(`${name}: its light behind the menus`, top.indexOf(Math.max(...top)) === most && Math.max(...top) > 1.4 * Math.min(...top), top.join());
    check(`${name}: the floor in front stays grey`, low.every((v) => Math.abs(v - grey) <= 1), `${low} ${grey}`);
    if (name === 'red') check('red: dark enough for the red headline', top[0] < 110, top.join());
    const file = await buildCarmenu(orig.CARMENU_AU492, model, opts, baseCar(orig.CARMENU_AU492, model, opts, () => null, wheels)), car = new CarFile(file, model);
    for (const n of ['Gridtexture/horizon_new.png', ...car.cube(MAT.PAINT).faces.slice(0, 6)]) check(`${name}: ${n} in colour`, car.image(n).img.channels === 3, car.image(n).img.channels);
    // a hint on the car, on the other screens as in the car menu: bright light stays nearly white
    const lit = reflections(new CarFile(orig.CARMENU_AU492, model), opts), brightest = lit.cube[1].reduce((b, v, i, d) => (i % 3 === 0 && d[i] + d[i + 1] + d[i + 2] > d[b] + d[b + 1] + d[b + 2] ? i : b), 0), px = [...lit.cube[1].slice(brightest, brightest + 3)];
    check(`${name}: bright light on the car stays nearly white`, Math.min(...px) > 0.8 * Math.max(...px), px.join());
    const sum = (o) => { const p = pictures(orig[model.fileOf.MAINWIZARD], model, 'MAINWIZARD')[0], d = carPicture(pictureCamera(baseCar(orig.CARMENU_AU492, model, o, () => null, wheels), model, o), model, p, o.blackOptic), s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) for (let c = 0; c < 3; c++) s[c] += d[i + c]; return s; };
    const [a, b] = [sum({ ...opts, light: 'audi' }), sum(opts)], share = b.map((v, c) => v / a[c]);
    check(`${name}: a hint of it in the main menu`, share.indexOf(Math.max(...share)) === most && Math.max(...share) > 1.03 * Math.min(...share) && Math.max(...share) < 1.6 * Math.min(...share), share.map((v) => v.toFixed(3)).join());
    const before = new CarFile(orig.CARMENU_AU492, model).image('Gridtexture/horizon_new.png'), after = car.image('Gridtexture/horizon_new.png');
    check(`${name}: same place and length`, before.off === after.off && before.length === after.length && file.length === orig.CARMENU_AU492.length);
  }
  // the boot animation: the light behind the car in colour, the floor in front, the lettering and the lamps as they are
  for (const n of model.bootFiles) orig[n] ||= new Uint8Array(readFileSync(`${root}files/${n}.canim`));
  const film = async (light) => { const f = await bootFile(orig, model, wheels, { ...own, boot: 'a4', light }); return { f, anim: readAnimation(f) }; }, plain = await film('audi'), blue = await film('#4f86d8');
  const px = ({ anim }, x, y) => [...anim.images[1].data.slice(4 * (y * 1024 + x), 4 * (y * 1024 + x) + 3)], sky = px(blue, 600, 60), ground = px(blue, 800, 460), before = px(plain, 800, 460);
  check('boot animation: the light behind the car', sky[2] > 1.4 * sky[0] && px(plain, 600, 60).every((v, i, a) => v === a[0]), sky.join());
  check('boot animation: the floor in front stays', ground.every((v, i) => Math.abs(v - before[i]) <= 1), `${ground} ${before}`);
  check('boot animation: the other pictures stay', [0, 2, 3, 4, 5].every((i) => !Buffer.compare(blue.anim.images[i].data, plain.anim.images[i].data)));
  check('boot animation: small enough for the MMI\'s page', blue.f.length < 2e6, blue.f.length);
  // down to the ground: the bumper reaches below Audi's car, and was cut off there (seen in a car with v1.5-beta9)
  const high = async (lowerCm) => readAnimation(await bootFile(orig, model, wheels, { ...own, boot: 'a4', lowerCm })).images[1].data, [up, low] = [await high(0), await high(20)];
  let below = 0;
  for (let y = 422; y < 440; y++) for (let x = 100; x < 560; x++) if (Math.abs(up[4 * (y * 1024 + x)] - low[4 * (y * 1024 + x)]) > 2) below++;
  check('boot animation: a very low car is whole', below > 1500, below);
  const installer = readFileSync(root + 'sd_package/mod/custom.sh', 'utf8');
  check('the menus\' background in the installer', installer.includes('MENUO=' + MENU.sha + '\n') && readFileSync(root + 'rescue_card/Launcher/stuff.sh', 'utf8').includes('= ' + audi.length + ' ]'));
}

// the slider for the reflections: in every car's file, and black starts at 35 %
if (part('kept')) for (const model of Object.values(MODELS)) {
  const read = (n) => new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`)), bytes = read('CARMENU_' + model.id);
  const cube = async (o) => { const full = optionsFor(model, { ...DEFAULTS, wheels: 'a4', rimSize: model.rims?.start || DEFAULTS.rimSize, ...o }); return new CarFile(await buildCarmenu(bytes, model, full, baseCar(bytes, model, full, () => null, wheels)), model).material(MAT.PAINT).cube[0]; };
  const [none, half, all, black] = [await cube({ shine: 0 }), await cube({ shine: 0.5 }), await cube({ shine: 1 }), await cube({ paint: '#000000' })];
  check(`${model.label}: the reflections follow the slider`, none === 0 && Math.abs(half / all - 0.5) < 1e-4 && Math.abs(black / all - 0.35) < 1e-4, [none, half, all, black].join());
}
// the main menu's picture is kept as Audi keeps it: colours multiplied with the alpha, or its edge is a dotted white line in the MMI
if (part('kept')) for (const model of Object.values(MODELS)) {
  const o = optionsFor(model, { ...DEFAULTS, paint: '#ffffff' }), read = (n) => new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`));
  const p = pictures(read(model.fileOf.MAINWIZARD), model, 'MAINWIZARD')[0], d = carPicture(pictureCamera(baseCar(read('CARMENU_' + model.id), model, o, () => null, wheels), model, o), model, p, false);
  let above = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > d[i + 3]) above++;
  check(`${model.label}: no colour above its alpha in the main menu's picture`, above === 0, above);
}
// a very low car is not cut off at the lower edge of the main menu's and the compass' picture; at stock height nothing moves
if (part('kept')) for (const id of ['AU492', 'AU493']) {
  const model = MODELS[id], bytes = new Uint8Array(readFileSync(`${root}files/CARMENU_${id}.orig.kzb`));
  for (const [lowerCm, bumpers] of [[0, 'a4'], [40, 'a4'], ...(model.bumpers ? [[40, 'sline'], [40, 'rs4']] : [])]) {
    const o = optionsFor(model, { ...DEFAULTS, bumpers, lowerCm }), camera = pictureCamera(baseCar(bytes, model, o, () => null, wheels), model, o);
    for (const [view, file] of [['MAINWIZARD0', 'MAINWIZARD'], ['MEKKA_COMPASS0', 'MEKKA_COMPASS']]) {
      const [w, h] = model.pictures[file][0].size, { data, lift } = camera.view(view, w, h);
      let last = 0;
      for (let x = 0; x < w; x++) if (data[4 * ((h - 1) * w + x) + 3] > 0.5) last++;
      check(`${id} ${bumpers}, ${o.lowerCm} cm lower: ${view} is whole at the bottom`, lowerCm ? last === 0 && lift < 9 : lift === 0, `${last} pixels in the last row, lift ${lift}`);
    }
  }
}

if (!pass) { console.log('nothing was tested'); fail++; }
console.log(`web build${ONLY ? ' ' + ONLY : ''}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
