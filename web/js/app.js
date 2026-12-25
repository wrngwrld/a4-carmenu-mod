// The page: load the originals, preview while choosing, build the SD card package.
import { buildSteps, DEFAULTS, driveShine, horizon, MENU, menuGlow, optionsFor, rimsFor, doorPicture, FRAME, lowerUnits, materials, pageFor, paintTable, pictures, reflections, sceneLight, stockTint, swapGlass } from './build.js';
import { BOOT, bootFrames, bootLook, readAnimation } from './boot.js';
import { carPicture, viewsFor } from './carpics.js';
import { cardVersion, findUpdate, IN_CAR, install, original, restore, update as updateCard } from './car.js';
import { CarFile } from './kzb.js';
import { MODELS } from './models.js';
import { customScript, makeZip } from './pack.js';
import { carPages, driveModes } from './pages.js';
import { Progress } from './progress.js';
import { greyOf } from './raster.js';
import { driveFloor, Preview } from './render.js';
import { clearFiles, loadFile, saveFile } from './store.js';
import { BUMPERS } from './bumpers.js';
import { isBeta } from './versions.js';
import { RIMS } from './rims.js';
import { camber, DONOR, lowest, OWN, rimSize, SIZES } from './wheels.js';

const $ = (id) => document.getElementById(id);
const SWATCHES = [['Black', '#000000'], ['Dark grey', '#3c3f44'], ['Silver', '#a9adb2'], ['White', '#e9e9e6'],
  ['Dark blue', '#14223f'], ['Blue', '#1f4f9a'], ['Red', '#8a0f12'], ['Green', '#1f3a2c']];
const LIGHTS = [['Audi', 'audi'], ['Cold', '#4f86d8'], ['Warm', '#e09a45'], ['Red', '#d02a2a'], ['Violet', '#8152e0']];
const STEP_NAMES = { wheels: 'Wheels', MEKKA_COMPASS: 'Navigation compass', OPS: 'Parking aid', ARA: 'Trailer assist', body: 'Body of the 3D car',
  pages: 'Pages of the car menu', MAINWIZARD: 'Main menu', boot: 'Boot animation' };
const PICTURE_NAMES = { MAINWIZARD: 'Main menu', MEKKA_COMPASS: 'Navigation compass', OPS: 'Parking aid', ARA: 'Trailer assist' };
// every file the page knows, by its checksum: the cars' own, their boot animations and the A5's for its wheels. Some are the
// same for several cars (the A5's trailer assist), so a checksum can have several names
const KNOWN = new Map();
for (const [n, s] of [...Object.values(MODELS).flatMap((m) => [...Object.entries(m.sums), ...Object.entries(m.bootSums)]), [DONOR.name, DONOR.sha], [MENU.name, MENU.sha]]) KNOWN.set(s, [...new Set([...(KNOWN.get(s) || []), n])]);

let model, opts, originals = {}, car, pages, drive, preview, hasStock = false, picCache = [];

// ------------------------------------------------------------------ the worker: prepares, builds and checks in the background

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const hashes = {};                 // checksums asked for: number -> what waits for it
let asked = 0, hashed = 0, builder = null;
worker.onmessage = ({ data: m }) => {
  if (m.hashed) { hashes[m.hashed](m.sha); delete hashes[m.hashed]; }
  else if (m.ready) { if (m.ready === asked) shapeReady(m); }
  else if (m.error && m.of === 'preview') { $('busy').hidden = true; $('caption').textContent = 'No preview: ' + m.error; }
  else builder?.(m);
};
worker.onerror = (e) => builder?.({ error: e.message || 'worker failed' });
const checksum = (bytes) => new Promise((ok) => { const id = ++hashed; hashes[id] = ok; worker.postMessage({ hash: bytes, id }); });

const carmenu = () => originals['CARMENU_' + model.id];
const complete = (m) => m.files.every((n) => originals[n]);

function saveOpts() { localStorage.setItem('a4carmenu.opts', JSON.stringify(opts)); }
function loadOpts() {
  try {
    const kept = JSON.parse(localStorage.getItem('a4carmenu.opts') || '{}'), o = { ...DEFAULTS, ...kept };
    if (kept.wheels && !kept.rimSize) o.rimSize = rimSize({ wheels: kept.wheels });      // from before sizes could be chosen: as it was
    if (!BUMPERS[o.bumpers]) o.bumpers = DEFAULTS.bumpers;
    delete o.track; delete o.rims; delete o.rearLights; delete o.finish;  // options of v1.0, v1.1 and v1.5-beta2
    return o;
  } catch { return { ...DEFAULTS }; }
}

// ------------------------------------------------------------------ files

/** the rim size a car starts with: the Q models are larger */
const startSize = () => model.rims?.start || DEFAULTS.rimSize;
/** Audi's rims of the other cars for this one: [[design, the file it comes from, its name], ...]. The A4 gets the A5's with its tyre */
const others = () => [...(model.front ? [] : [['a5', DONOR.name, DONOR.label]]), ...rimsFor(model).map((k) => [k, 'CARMENU_' + RIMS[k].car, RIMS[k].label])];
const rimFile = (key) => others().find(([k]) => k === key)?.[1];

function listFiles(extra = {}) {
  $('fileList').innerHTML = '';
  for (const n of model.files) {
    const li = document.createElement('li');
    li.textContent = n + '.kzb';
    if (originals[n]) li.className = 'ok';
    $('fileList').append(li);
  }
  for (const [, n, label] of others()) {
    const li = document.createElement('li');
    li.textContent = `${n}.kzb (optional: ${label} rims)`;
    li.className = originals[n] ? 'ok' : 'optional';
    $('fileList').append(li);
  }
  for (const n of model.bootFiles) {
    const li = document.createElement('li');
    li.textContent = n + '.canim (optional: boot animation)';
    li.className = originals[n] ? 'ok' : 'optional';
    $('fileList').append(li);
  }
  const li = document.createElement('li');
  li.textContent = MENU.name + '.png (optional: coloured light behind the menus)';
  li.className = originals[MENU.name] ? 'ok' : 'optional';
  $('fileList').append(li);
  for (const [name, why] of Object.entries(extra)) {
    const li = document.createElement('li');
    li.className = 'bad';
    li.textContent = `${name}: ${why}`;
    $('fileList').append(li);
  }
}

/** once the page is running: which optional files could still be added, and files that were not recognised */
function showMissing(bad = {}) {
  const lines = Object.entries(bad).map(([n, why]) => `${n}: ${why}.`);
  const rims = others().filter(([, n]) => !originals[n]);
  if (rims.length) lines.push(`For the rims of the ${rims.map(([, , l]) => l).join(', ')}: ${rims.map(([, n]) => n + '.kzb').join(', ')}.`);
  const boot = model.bootFiles.filter((n) => !originals[n]);
  if (boot.length) lines.push(`For the boot animation: ${boot.map((n) => n + '.canim').join(' and ')}.`);
  if (!originals[MENU.name]) lines.push(`For coloured light behind the menus: ${MENU.name}.png.`);
  $('missing').hidden = IN_CAR || !lines.length;
  $('missingText').textContent = lines.join(' ') + ' Your other files stay loaded.';
}

async function addFiles(items) {
  const bad = {};
  for (const [name, bytes] of items) {
    const known = KNOWN.get(await checksum(bytes));
    if (!known) { bad[name] = 'not an original file of this firmware'; continue; }
    for (const n of known) originals[n] = bytes;
    worker.postMessage({ add: Object.fromEntries(known.map((n) => [n, bytes])) });
    for (const n of known) saveFile(n, bytes).catch(() => {});
  }
  // if this car's files are not all here but another car's are, that is the one
  const other = !IN_CAR && Object.values(MODELS).find(complete);
  if (!complete(model) && other) model = other;
  listFiles(bad);
  showMissing(bad);
  if (car && car.model === model) {        // the A5 file or the boot animations added later: the look itself stays as it is
    syncControls();
    repaint();                             // the pictures and the boot animation follow
    return;
  }
  showModel();
}

function showModelName() {
  $('model').value = model.id;
  $('modelHint').hidden = model.tried;
  $('modelHint').textContent = `The ${model.label} has not been tried in a car yet.`;
}
/** the page for the chosen car: its settings, or the list of files that are still missing */
function showModel() {
  localStorage.setItem('a4carmenu.car', model.id);
  showModelName();
  if (IN_CAR && !complete(model)) { loadFromCar(); listFiles(); }
  if (complete(model)) { start(); return; }
  document.body.classList.remove('loaded');
  $('studio').classList.add('disabled');
  $('share').hidden = true;
  car = null;
  syncControls();
}

/** in the car: another car's file only when its rims are chosen (it is large) */
async function rimsFromCar(key) {
  const say = (s) => { $('wheelsHint').textContent = s; };
  const [, name, label] = others().find(([k]) => k === key), m = model;
  say(`Loading the ${label} rims from the MMI …`);
  try {
    const bytes = await original(name + '.kzb', (x) => say(`Loading the ${label} rims from the MMI: ${Math.round(100 * x)} %`));
    if (!bytes) { say(`${name}.kzb is not on the card.`); return; }
    await addFiles([[name, bytes]]);
    if (model !== m || !originals[name]) return;
    opts.wheels = key;
    update();
  } catch (e) { say(`Loading stopped: ${e.message}`); }
}

let loading = null;
/** in the car: this model's files from the SD card, then what the boot animation needs */
async function loadFromCar() {
  if (loading === model) return;
  const m = loading = model, say = (s) => { $('carState').textContent = s; };
  const need = [...m.files.map((n) => [n, '.kzb']), ...m.bootFiles.map((n) => [n, '.canim']), [MENU.name, '.png']].filter(([n]) => !originals[n]);
  // sizes in MB: how much of the bar each file is
  const bar = new Progress($('loadBar'), m.files.map((n) => [n, { CARMENU: 6, MAINWIZARD: 1.5, ARA: 1, OPS: 0.7 }[n.split('_')[0]] || 0.2]), (n) => `Loading ${n}.kzb from the MMI`);
  const checks = [];                         // a file is checked while the next one loads
  try {
    for (const [n, end] of need) {
      if (model !== m) return;                 // another car was chosen meanwhile
      say(`Loading from the MMI: ${n}${end}`);
      const own = m.files.includes(n);
      if (own) bar.step(n);
      const bytes = await original(n + end, (x) => { if (own) bar.at(x); });
      if (bytes) checks.push(addFiles([[n, bytes]]));
      else if (m.files.includes(n)) throw new Error(`${n}${end} is not on the card`);
    }
    bar.at(1);
    say('Checking the files');
    await Promise.all(checks);
    say('');
  } catch (e) {
    say(`Loading stopped: ${e.message}`);
  } finally {
    bar.stop(loading === m);                   // another car's bar may be in its place by now
    if (loading === m) loading = null;
  }
}

async function fromRepo() {
  const items = [];
  const all = Object.values(MODELS);
  for (const n of [...all.flatMap((m) => m.files), DONOR.name]) {
    const r = await fetch(`../files/${n}.orig.kzb`);
    if (r.ok) items.push([n, new Uint8Array(await r.arrayBuffer())]);
  }
  for (const n of all.flatMap((m) => m.bootFiles)) {
    const r = await fetch(`../files/${n}.canim`);
    if (r.ok) items.push([n, new Uint8Array(await r.arrayBuffer())]);
  }
  const r = await fetch(`../files/${MENU.name}.png`);
  if (r.ok) items.push([MENU.name, new Uint8Array(await r.arrayBuffer())]);
  await addFiles(items);
}

// ------------------------------------------------------------------ preview

let cubes = {};                    // the reflection images: only gloss and bumpers change them
const cubesFor = (o) => ({ ...(cubes[o ? `${o.gloss} ${o.bumpers} ${o.light} ${o.light === 'audi' ? '' : o.lightStrength}` : 'stock'] ||= reflections(car, o)), ...sceneFor(o) });
const behindMenus = (o) => !!o && o.light !== 'audi' && !!originals[MENU.name];         // without the MMI's picture only the car menu's horizon has the light
let floor, scenes = {};            // drive select's without coloured light; floor and horizon in each light
const sceneFor = (o) => scenes[o ? `${o.light} ${behindMenus(o)}` : 'stock'] ||= {
  floor: behindMenus(o) ? menuGlow(floor ||= driveFloor(), o) : floor ||= driveFloor(), horizon: (o && horizon(car, o)) || car.image('Gridtexture/horizon_new.png').img };

let shape = {}, shown = '';        // the meshes with the chosen wheels and bumpers, and which the graphics card has
const shapeOf = (o) => `${o.wheels} ${o.rimSize} ${o.bumpers} ${camber(model, o.lowerCm, o.bumpers) ? o.lowerCm : ''}`;          // how low only matters where the wheels lean
/** asks the worker for the chosen wheels and bumpers, if the preview does not have them yet */
function askShape() {
  if (shown === shapeOf(opts)) return;
  $('busy').hidden = false;
  worker.postMessage({ prepare: { id: ++asked, car: model.id, opts: { wheels: opts.wheels, rimSize: opts.rimSize, bumpers: opts.bumpers, lowerCm: opts.lowerCm } } });
}
function shapeReady({ shape: of, tires, exterior, body, region }) {
  $('busy').hidden = true;
  if (!preview.setBody) return;
  shape = { Tires: tires, Exterior: exterior }; shown = shapeOf(of);
  if (!comparing) setShape(shape);
  preview.setBody('look', body, region);
  repaint();
}

const setShape = (meshes) => { for (const [name, m] of Object.entries(meshes)) preview.setMesh(name, m); };

let comparing = false, picturesLater = 0;
/** the 3D car in this look at once, the pictures a moment later */
function repaint() {
  if (!car || !shown || comparing) return;
  preview.paint('look', paintTable(opts), opts.blackOptic ? FRAME : 1);
  preview.setLook({ materials: materials(car, opts), dy: -lowerUnits(opts, model), driveRefl: driveShine(car, opts), ...cubesFor(opts) });
  clearTimeout(picturesLater);
  picturesLater = setTimeout(() => { if (comparing) return; showPage(opts); drawPictures(opts); picturesLater = setTimeout(() => showBoot(opts), 250); }, 200);
}

// ------------------------------------------------------------------ the car menu's pages

let pageId = '0_Default_Position';
let overlayCache = {};
/** the interior with its ambient lights on, as Materials/Ambientlight_overlay adds them; here all in red */
const AMBIENT = [1, 0.07, 0.05];
function ambient(off, light) {
  const n = off.width * off.height, data = new Uint8Array(4 * n), c0 = off.channels, c1 = light.channels;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < c1; c++) sum += light.data[c1 * i + c];
    for (let c = 0; c < 3; c++) data[4 * i + c] = Math.min(255, off.data[c0 * i] + AMBIENT[c] * sum);
    data[4 * i + 3] = off.data[c0 * i + c0 - 1];
  }
  return { width: off.width, height: off.height, channels: 4, data };
}
function showPage(o) {
  const page = pages.find((p) => p.id === pageId);
  preview.setPage?.(pageFor(page, o, model), page.overlays.map(({ img: name, x, y, turn, scale, light }) => {
    let img = overlayCache[name] ||= car.image(name).img;
    if (light) img = overlayCache[light] ||= ambient(img, car.image(light).img);
    return { x, y, turn, scale, img: o && model.doors[name] ? { ...img, data: doorPicture(img, model.doors[name], o) } : img };
  }));
}
function showDrive() {
  preview.setDrive?.(drive[$('mode').value].map(([name, x, y, kind]) => ({ img: overlayCache[name] ||= car.image(name).img, x, y, kind })));
}
function setView(v) {
  markSeg('views', v);
  $('page').hidden = v !== 'carMenu';
  $('mode').hidden = v !== 'driveSelect';
  $('caption').textContent = v === 'carMenu'
    ? "The car menu's pages as the MMI builds them; its list of settings is on the left. Drag to turn the car."
    : "The MMI's own 3D model, materials and lights. Drag to turn the car.";
}

/** pixels of a picture (RGB or RGBA) onto its canvas */
function show(canvas, { width, height, channels: ch }, px) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < 3; c++) rgba[4 * i + c] = px[ch * i + c];
    rgba[4 * i + 3] = ch === 4 ? px[4 * i + 3] : 255;
  }
  canvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
}
/** the pictures of the car on the other screens in this look, or Audi's (o: null) */
function drawPictures(o) {
  const camera = o && preview.photographer(car, viewsFor(model, o.bumpers), o.blackOptic);
  for (const p of picCache) show(p.canvas, p.img, o ? carPicture(camera, model, p, o.blackOptic) : p.img.data);
}

// ------------------------------------------------------------------ the boot animation

const haveBoot = () => model.bootFiles.length > 0 && model.bootFiles.every((n) => originals[n]);
let bootRun = 0;       // the running playback
/** draws the boot animation; play: from the start, otherwise only its last picture */
function showBoot(o, play = false) {
  const on = haveBoot() && !!BOOT[opts.boot];
  $('bootBox').hidden = !on;
  cancelAnimationFrame(bootRun);
  if (!on) return;
  if (o && !shown) return;         // not ready yet
  const anim = o ? bootLook(originals, model, o.boot, preview.photographer(car, viewsFor(model, o.bumpers), o.blackOptic), sceneLight(o)) : readAnimation(originals[model.boot[opts.boot]]);
  const { order, duration, alpha } = bootFrames(anim), g = $('bootCanvas').getContext('2d');
  for (const l of order) {
    l.canvas = new OffscreenCanvas(l.img.w, l.img.h);
    l.canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(l.img.data), l.img.w, l.img.h), 0, 0);
  }
  const draw = (t) => {
    g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 480);
    for (const l of order) { g.globalAlpha = alpha(l, t); g.drawImage(l.canvas, l.x - l.img.w / 2, l.y - l.img.h / 2); }
  };
  if (!play) { draw(duration); return; }
  const t0 = performance.now();
  const step = () => { const t = performance.now() - t0; draw(t); if (t < duration) bootRun = requestAnimationFrame(step); };
  step();
}

let frame = 0;
function update() {
  saveOpts();
  syncControls();
  if (!car) return;
  askShape();
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(repaint);
}

function start() {
  document.body.classList.add('loaded');
  $('forget').hidden = false;
  car = new CarFile(swapGlass(carmenu(), model), model);
  opts = optionsFor(model, opts);
  pages = carPages(car); drive = driveModes(car);
  $('page').replaceChildren(...pages.map(({ id, label }) => new Option(label, id)));
  if (!pages.some((p) => p.id === pageId)) pageId = pages[0].id;
  $('page').value = pageId;
  shown = ''; cubes = {}; scenes = {}; hasStock = false; overlayCache = {};
  if (!preview) try {
    preview = new Preview($('gl'));
    // a phone may take the graphics card's memory back while another app is in front
    $('gl').addEventListener('webglcontextlost', (e) => e.preventDefault());
    $('gl').addEventListener('webglcontextrestored', () => { preview.setUp(); if (car) start(); });
  } catch (e) {
    $('gl').replaceWith(Object.assign(document.createElement('p'), { textContent: 'No preview: ' + e.message }));
    preview = { setLook() {}, setView() {}, draw() {} };
  }
  preview.setMeshes?.(Object.fromEntries(['Exterior', 'Glas', 'Interior', 'Tires'].map((m) => [m, car.mesh(m)])));
  const rgb = car.image('ATLAS_RGB').img, sh = car.image(car.exists('/Resource Files/Images/Car_Tex/Schatten.png') ? 'Car_Tex/Schatten.png' : 'Car_Tex/car_Schatten.png').img;
  const lights = { driveSelect: car.lights('driveSelect'), carMenu: car.lights('carMenu') };
  if (preview.look) preview.look.materials = null;          // nothing is drawn before the paint is there
  preview.setLook({ ...cubesFor(opts), lights, driveRefl: driveShine(car, opts), atlasRGB: { w: rgb.width, h: rgb.height, data: rgb.data }, shadow: { w: sh.width, h: sh.height, data: greyOf(sh) } });
  const pic = (name) => car.image(name).img;
  preview.setScene?.({ grid: car.mesh('newGrid'), reflection: car.mesh('Reflection'),
    images: { grid: pic('Gridtexture/grid_new.png'), horizon: pic('Gridtexture/horizon_new.png'), shade: pic('Overlays_AU491/WeicheMaske2.png'), shadow: sh, pole: pic('Overlays_AU491/Saule_rechts.png') } });
  showDrive();
  if (!preview.ready) { preview.enableOrbit?.(setView); preview.ready = true; }

  $('pics').innerHTML = '';
  picCache = [];
  for (const name of Object.keys(model.pictures)) {
    for (const p of pictures(originals[model.fileOf[name]], model, name)) {
      const fig = document.createElement('figure');
      const c = document.createElement('canvas');
      c.width = p.img.width; c.height = p.img.height;
      fig.append(c, Object.assign(document.createElement('figcaption'), { textContent: PICTURE_NAMES[name] }));
      if (p.img.width > 300 && name !== 'MAINWIZARD') fig.className = 'wide';
      $('pics').append(fig);
      picCache.push({ ...p, canvas: c });
    }
  }
  $('studio').classList.remove('disabled');
  $('share').hidden = !preview.snapshot;
  setView(preview.viewName || 'driveSelect');
  update();
}

// ------------------------------------------------------------------ controls

function markSeg(id, v) {
  for (const b of $(id).querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.v === v);
    b.setAttribute(id === 'views' ? 'aria-selected' : 'aria-pressed', String(b.dataset.v === v));
  }
}

function syncControls() {
  $('paint').value = opts.paint;
  const preset = SWATCHES.find(([, hex]) => hex === opts.paint);
  $('paintHex').textContent = preset ? preset[0] : opts.paint.toUpperCase();
  for (const b of $('swatches').children) b.classList.toggle('on', b.dataset.v ? b.dataset.v === opts.paint : !preset);
  const light = LIGHTS.find(([, v]) => v === opts.light);
  $('lightOut').textContent = light ? light[0] : opts.light.toUpperCase();
  if (opts.light !== 'audi') $('light').value = opts.light;
  for (const b of $('lights').children) b.classList.toggle('on', b.dataset.v ? b.dataset.v === opts.light : !light);
  $('strengthField').hidden = opts.light === 'audi';
  $('lightStrength').value = opts.lightStrength; $('strengthOut').textContent = Math.round(opts.lightStrength * 100) + ' %';
  $('lightHint').textContent = opts.light === 'audi' || originals[MENU.name] ? 'On the horizon behind your car and behind the menus.'
    : IN_CAR ? 'Only in the car menu: the background of the other menus was not found, or it is not Audi\'s.'
      : `Only in the car menu. The other menus need ${MENU.name}.png: backup mode copies it to a4carmenu_backup/. Add it above.`;
  $('gloss').value = opts.gloss; $('glossOut').textContent = Math.round(opts.gloss * 100) + ' %';
  $('blackOptic').checked = opts.blackOptic;
  const stock = $('wheels').querySelector('[data-v=a4]'), from = rimFile(opts.wheels), haveDonor = !from || !!originals[from];
  stock.textContent = `${model.label.split(' ')[0]} (stock)`;
  for (const b of $('otherRims').querySelectorAll('button')) { const n = rimFile(b.dataset.v); b.hidden = !n; b.disabled = !IN_CAR && !originals[n]; }
  Object.assign($('rimSize'), { min: (model.rims || SIZES).min, max: (model.rims || SIZES).max });
  $('bumpersField').hidden = !model.bumpers;
  for (const b of $('boot').querySelectorAll('button')) { b.hidden = b.dataset.v !== 'off' && !model.boot[b.dataset.v]; if (b.dataset.v !== 'off') b.textContent = model.bootLabels?.[b.dataset.v] || BOOT[b.dataset.v].label; }
  $('bootField').hidden = !model.bootFiles.length;
  if (car && !haveDonor) opts.wheels = 'a4';       // not before the files are loaded
  markSeg('wheels', opts.wheels); markSeg('otherRims', opts.wheels);
  $('wheelsHint').textContent = OWN[opts.wheels]
    ? 'Modelled for this project, on all screens.'
    : RIMS[opts.wheels] || opts.wheels === 'a5' ? `Audi's rim of the ${others().find(([k]) => k === opts.wheels)?.[2]} on your car, on all screens.` : "Audi's design for this car, on all screens.";
  const lack = others().filter(([, n]) => !originals[n]);
  $('otherHint').textContent = IN_CAR ? (lack.length ? "The first time, a car's file is loaded from the MMI (about 6 MB)." : '')
    : lack.length ? `Need the car menu files of those cars (${lack.map(([, n]) => n + '.kzb').join(', ')}): backup mode copies them to a4carmenu_backup/. Older backups do not have them.` : '';
  $('rimSize').value = opts.rimSize; $('rimOut').textContent = `${opts.rimSize}″`;
  if (car && !haveBoot()) opts.boot = 'off';
  markSeg('bumpers', opts.bumpers);
  $('bumpersHint').textContent = { a4: "Audi's, as in the MMI's 3D model.", sline: "Front, grille and rear of model year 2019, modelled for this project.",
    rs4: 'Honeycomb grille, large intakes, oval tailpipes and wider wheel arches, modelled for this project.' }[opts.bumpers];
  markSeg('boot', opts.boot);
  for (const b of $('boot').querySelectorAll('button')) b.disabled = b.dataset.v !== 'off' && !haveBoot();
  $('bootHint').textContent = !haveBoot()
    ? `Needs ${model.bootFiles.join('.canim and ')}.canim: backup mode copies them to a4carmenu_backup/. Add them above.`
    : opts.boot === 'off' ? "The animation on your MMI stays as it is."
    : "The start-up animation with your paint, trim and ride height. Choose the lettering of your car.";
  const ground = lowest(model, opts.bumpers).max;
  if (car) opts.lowerCm = Math.min(ground, opts.lowerCm);
  $('lowerCm').max = ground;
  $('lowerCm').value = opts.lowerCm; $('lowerOut').textContent = opts.lowerCm ? `${opts.lowerCm} cm${opts.lowerCm === ground ? ', on the ground' : ''}` : 'stock height';
  $('windowTint').min = stockTint(model);
  $('windowTint').value = opts.windowTint; $('tintOut').textContent = opts.windowTint <= stockTint(model) ? 'stock' : Math.round(opts.windowTint * 100) + ' %';
  // the sliders' bars, after their values are set
  for (const r of document.querySelectorAll('input[type=range]')) {
    r.style.setProperty('--p', `${(100 * (r.value - r.min)) / (r.max - r.min)}%`);
  }
}

function controls() {
  for (const [label, hex] of SWATCHES) {
    const b = document.createElement('button');
    b.title = label; b.dataset.v = hex; b.style.background = hex;
    b.setAttribute('aria-label', label);
    b.onclick = () => { opts.paint = hex; update(); };
    $('swatches').insertBefore(b, $('swatches').querySelector('.custom'));
  }
  for (const [label, v] of LIGHTS) {
    const b = document.createElement('button');
    b.title = label; b.dataset.v = v; b.style.background = v === 'audi' ? '#8d9096' : v;
    b.setAttribute('aria-label', `${label} light`);
    b.onclick = () => { opts.light = v; update(); };
    $('lights').insertBefore(b, $('lights').querySelector('.custom'));
  }
  $('light').oninput = (e) => { opts.light = e.target.value; update(); };
  $('paint').oninput = (e) => { opts.paint = e.target.value; update(); };
  for (const id of ['gloss', 'lightStrength', 'rimSize', 'lowerCm', 'windowTint']) {
    $(id).oninput = (e) => { opts[id] = +e.target.value; update(); };
  }
  $('blackOptic').onchange = (e) => { opts.blackOptic = e.target.checked; update(); };
  for (const [v, label] of [['a5', 'A5'], ...Object.entries(RIMS).map(([k, r]) => [k, r.label])]) { const b = document.createElement('button'); b.dataset.v = v; b.textContent = label; $('otherRims').append(b); }
  $('wheels').onclick = $('otherRims').onclick = (e) => {
    const v = e.target.dataset.v;
    if (!v || e.target.disabled) return;
    if (IN_CAR && rimFile(v) && !originals[rimFile(v)]) rimsFromCar(v); else { opts.wheels = v; update(); }
  };
  $('bumpers').onclick = (e) => { if (e.target.dataset.v) { opts.bumpers = e.target.dataset.v; update(); } };
  $('boot').onclick = (e) => { if (e.target.dataset.v && !e.target.disabled) { opts.boot = e.target.dataset.v; saveOpts(); syncControls(); showBoot(opts, true); } };
  $('bootPlay').onclick = () => showBoot(opts, true);
  $('views').onclick = (e) => { if (e.target.dataset.v) { setView(e.target.dataset.v); preview.setView(e.target.dataset.v); } };
  $('model').append(...Object.values(MODELS).map((m) => new Option(m.label, m.id)));
  $('model').onchange = (e) => { model = MODELS[e.target.value]; opts.rimSize = startSize(); listFiles(); showMissing(); showModel(); };
  $('mode').onchange = showDrive;
  $('page').onchange = (e) => { pageId = e.target.value; showPage(opts); };
  $('reset').onclick = () => { opts = optionsFor(model, { ...DEFAULTS, rimSize: startSize() }); update(); };
  const cmp = $('compare');
  const swap = (on) => {
    if (!car || on === comparing || !shown) return;
    comparing = on;
    if (on) {
      if (!hasStock) { preview.setBody('stock', car.image('ATLAS').img.data, null); hasStock = true; }
      setShape({ Tires: car.mesh('Tires'), Exterior: car.mesh('Exterior'), ...(model.glassSwapped ? { Glas: new CarFile(carmenu(), model).mesh('Glas') } : {}) });
      preview.paint('stock', paintTable(opts), 1);
      preview.setLook({ materials: materials(car, null), ...cubesFor(null), driveRefl: driveShine(car, null), dy: car.rideHeight() });
      showPage(null); drawPictures(null); showBoot(null);
    } else { setShape({ ...shape, ...(model.glassSwapped ? { Glas: car.mesh('Glas') } : {}) }); repaint(); }
  };
  cmp.onpointerdown = () => swap(true);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) cmp.addEventListener(ev, () => swap(false));
  setView('driveSelect');
  window.addEventListener('resize', () => preview?.draw());

  const drop = $('drop');
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = async (e) => {
    e.preventDefault(); drop.classList.remove('over');
    await addFiles(await Promise.all([...e.dataTransfer.files].map(async (f) => [f.name, new Uint8Array(await f.arrayBuffer())])));
  };
  $('pick').onchange = async (e) => {
    const items = await Promise.all([...e.target.files].map(async (f) => [f.name, new Uint8Array(await f.arrayBuffer())]));
    e.target.value = '';                   // the same file can be chosen again
    await addFiles(items);
  };
  // files can also be dropped anywhere on the page, before and after the first ones are loaded
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', async (e) => {
    if (e.defaultPrevented) return;        // dropped on the field
    e.preventDefault();
    await addFiles(await Promise.all([...e.dataTransfer.files].map(async (f) => [f.name, new Uint8Array(await f.arrayBuffer())])));
  });
  $('fromRepo').onclick = fromRepo;
  $('build').onclick = build;
  $('share').onclick = sharePicture;
  $('forget').onclick = async () => { await clearFiles().catch(() => {}); location.reload(); };
}

// ------------------------------------------------------------------ a picture to share

/** the preview as it is now, large, with the car's name below: downloaded, or given to the phone's share sheet */
async function sharePicture() {
  const w = 1800, h = 1080, foot = 110, c = Object.assign(document.createElement('canvas'), { width: w, height: h + foot }), g = c.getContext('2d');
  g.fillStyle = '#121317'; g.fillRect(0, 0, w, h + foot);
  preview.snapshot(g, 0, 0, w, h);
  await document.fonts.ready;
  g.textBaseline = 'middle';
  g.fillStyle = '#d9dce1'; g.font = "640 44px 'Archivo', sans-serif"; g.fillText(`Audi ${model.label}`, 48, h + foot / 2);
  g.fillStyle = '#8f949c'; g.font = "480 28px 'Archivo', sans-serif"; g.textAlign = 'right'; g.fillText('wrngwrld.github.io/mmi-car-customizer', w - 48, h + foot / 2);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)), name = `mmi-${model.key}-${opts.paint.slice(1)}.jpg`;
  const file = new File([blob], name, { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ------------------------------------------------------------------ package

function summary(m, o) {
  return [m.label, `paint ${o.paint}`, `gloss ${o.gloss}`, o.blackOptic ? 'black optic' : 'chrome trim',
    `${OWN[o.wheels] || RIMS[o.wheels]?.label || (o.wheels === 'a4' ? 'stock' : o.wheels.toUpperCase())} rims, ${rimSize(o, m.rims)} inch`, ...(o.bumpers === 'a4' ? [] : [`${BUMPERS[o.bumpers]} bumpers`]),
    `${o.lowerCm} cm lower`, `windows ${o.windowTint}`, ...(o.light === 'audi' ? [] : [`light ${o.light}, ${Math.round(o.lightStrength * 100)} % of it on the car`]), ...(BOOT[o.boot] ? [`boot animation ${m.bootLabels?.[o.boot] || BOOT[o.boot].label}`] : [])].join(', ');
}

/** the MMI has its order and stops answering: nothing more to do here */
function sentToMmi(title) {
  $('sentTitle').textContent = title;
  $('sent').hidden = false;
  $('build').hidden = true; $('restore').hidden = true; $('buildHint').hidden = true;
  $('sent').scrollIntoView({ block: 'center' });
}
async function putBack() {
  if (!confirm(`Put Audi's original ${model.label} back on all screens? The MMI restarts by itself afterwards.`)) return;
  try { await restore(model.id); sentToMmi("Audi's originals are on their way back"); } catch (e) { alert(e.message); }
}

let looked = 0;
/** a newer release on GitHub? The phone can put it on the card. Test versions only with the switch on (a card with one has it on) */
async function lookForUpdate() {
  const kept = localStorage.getItem('a4carmenu.betas'), n = ++looked;
  $('online').textContent = 'Looking for updates …'; $('update').hidden = true;
  const { online, card, latest } = await findUpdate(kept ? kept === 'yes' : isBeta(await cardVersion()));
  if (n !== looked) return;                 // the switch was used meanwhile
  $('betas').checked = kept ? kept === 'yes' : isBeta(card);
  $('online').textContent = `Version on the card: ${card}. ` + (!online ? 'GitHub was not reached to look for updates (no internet on this phone?). Tools can update from a file, too.' : latest ? '' : 'It is up to date.');
  if (!latest) return;
  $('updateText').textContent = `${latest}${isBeta(latest) ? ', a test version,' : ''} is there, this card has ${card}. Your phone downloads it and puts it on the SD card in the car. Your look on the MMI stays as it is.`;
  $('updateNotes').href = `https://github.com/wrngwrld/mmi-car-customizer/releases/tag/${latest}`;
  $('update').hidden = false;
  $('updateGo').onclick = async () => {
    $('updateGo').disabled = true;
    try {
      await updateCard(latest, (s) => { $('updateGo').textContent = s; });
      $('updateGo').hidden = true;
      $('updateText').textContent = `${latest} is on its way to the card. The MMI then shows a new PIN: open the same address again.`;
    } catch (e) {
      $('updateText').textContent = `No update: ${e.message}`;
      $('updateGo').disabled = false; $('updateGo').textContent = 'Try again';
    }
  };
}

async function build() {
  if (IN_CAR && !confirm(`Install this look for the ${model.label}? Leave the ignition on until the MMI has restarted.`)) return;
  const log = $('log');
  $('logBox').hidden = false; $('logBox').open = false; log.textContent = '';
  $('build').textContent = 'Building…';
  $('done').hidden = true;
  $('build').disabled = true;
  const say = (s) => { log.textContent += s + '\n'; log.scrollTop = log.scrollHeight; };
  const m = model, o = { ...opts }, steps = buildSteps(m, o), work = steps.reduce((n, [, t]) => n + t, 0);      // another car may be chosen while this one is built
  const bar = new Progress($('buildBar'), [...steps, ...(IN_CAR ? [['send', 0.6 * work]] : [])], (s) => (s === 'send' ? 'Sending to the MMI' : `Building: ${STEP_NAMES[s]}`));
  try {
    say('Building …');
    const { built, boot, menu, shas, bootSha, menuSha } = await new Promise((ok, no) => {
      builder = (news) => {
        if (news.step) bar.step(news.step);
        else if (news.log) say('  ' + news.log);
        else if (news.error) no(new Error(news.error)); else ok(news);
      };
      worker.postMessage({ build: { car: m.id, opts: o } });
    });
    for (const n of m.files) {
      if (built[n].length !== originals[n].length) throw new Error(n + ': size changed');
      say(`${shas[n]}  ${n}.mod.kzb`);
    }
    if (boot) say(`${bootSha}  boot.canim`);
    if (menu) say(`${menuSha}  menu_background.mod.png`);
    if (IN_CAR) {
      const files = [...m.files.map((n) => [n + '.mod.kzb', built[n], shas[n]]), ...(boot ? [['boot.canim', boot, bootSha]] : []), ...(menu ? [['menu_background.mod.png', menu, menuSha]] : [])];
      say('Sending to the MMI …');
      bar.step('send');
      await install(m.id, files, (n, all) => bar.at(n / all));
      sentToMmi('Your look is on its way');
      say('Sent.');
      return;
    }
    const get = async (p) => { const r = await fetch('../sd_package/mod/' + p); if (!r.ok) throw new Error('cannot read sd_package/mod/' + p); return r.text(); };
    const zip = makeZip({
      commandSh: await get('command.sh'), customSh: customScript(await get('custom.sh'), m.id, shas, summary(m, o), bootSha, menuSha),
      sha256Py: await get('a4carmenu/sha256.py'), originals, built, boot, menu, optionsJson: JSON.stringify(o, null, 1),
    });
    const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
    const a = $('download');
    if (a.href) URL.revokeObjectURL(a.href);                   // the package before
    a.href = url;
    a.download = `a4carmenu-${m.key}-${o.paint.slice(1)}-${new Date().toISOString().slice(0, 10)}.zip`;
    $('zipInfo').textContent = `${a.download} (${(zip.length / 1e6).toFixed(1)} MB): ${summary(m, o)}.`;
    $('done').hidden = false;
    $('logBox').open = false;
    say('Done.');
  } catch (e) {
    say('FAILED: ' + e.message);
    $('logBox').open = true;
  } finally {
    builder = null;
    bar.stop();
    $('build').disabled = false;
    $('build').textContent = IN_CAR ? 'Install on the MMI' : 'Build package again';
  }
}

// ------------------------------------------------------------------ start

(async () => {
  model = MODELS[localStorage.getItem('a4carmenu.car')] || MODELS.AU492;
  const [own, sline, rs4] = await Promise.all(['wheels', 'sline', 'rs4'].map(async (n) => (await fetch(`data/${n}.json`)).json()));
  worker.postMessage({ wheels: { ...own, sline, rs4 } });
  opts = loadOpts();
  controls();
  syncControls();
  listFiles();
  showModelName();
  if (IN_CAR) {
    $('build').textContent = 'Install on the MMI';
    $('restore').onclick = putBack;
    $('betas').onchange = (e) => { localStorage.setItem('a4carmenu.betas', e.target.checked ? 'yes' : 'no'); lookForUpdate(); };
    lookForUpdate();
  } else fetch('../files/CARMENU_AU492.orig.kzb', { method: 'HEAD' }).then((r) => { $('fromRepo').hidden = !r.ok; }).catch(() => {});
  const stored = await Promise.all([...new Set([...KNOWN.values()].flat())].map(async (n) => [n, await loadFile(n).catch(() => null)]));
  const have = stored.filter(([, b]) => b);
  if (have.length) await addFiles(have);
  if (IN_CAR) { if (!complete(model)) showModel(); else loadFromCar(); }
  if (new URLSearchParams(location.search).has('repo')) await fromRepo();
  window.a4 = { clearFiles, get preview() { return preview; } };          // for the console: a4.clearFiles() forgets the stored originals
})();
