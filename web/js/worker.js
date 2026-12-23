// Everything that takes long, off the page's thread, so that the page answers while it is calculated: the look's
// textures and pictures for the preview, checksums, and building the files. (On the MMI's page Safari runs JavaScript
// without its compiler, many times slower than elsewhere.)
import { BOOT, bootLook, packAnimation } from './boot.js';
import { atlas, baseCar, buildAll, lowerUnits, materials, pictures, recolour, reflections } from './build.js';
import { menuCar } from './menucar.js';
import { MODELS } from './models.js';
import { sha256 } from './pack.js';
import { DONOR } from './wheels.js';

const originals = {};
let wheels, base = null, baseKey = '', sent = {}, wanted = 0;

const pause = () => new Promise((ok) => setTimeout(ok));           // lets newer messages in

/** what has changed for this look since the last one, piece by piece; stops when a newer one is asked for */
async function paint({ id, car, opts }) {
  wanted = id;
  const model = MODELS[car], carmenu = originals['CARMENU_' + car], all = JSON.stringify([car, opts.paint, opts.blackOptic]);
  /** posts make()'s result if `key` is not what was sent last */
  const piece = async (name, key, make) => {
    if (sent[name] === key) return;
    await pause();
    if (wanted !== id) return;
    const m = make();
    sent[name] = key;
    self.postMessage({ painted: name, id, ...m });
  };
  const key = `${car} ${opts.wheels}`;
  if (baseKey !== key) { base = baseCar(carmenu, model, opts, originals[DONOR.name], wheels); baseKey = key; }
  await piece('tires', key, () => ({ mesh: base.car.mesh('Tires') }));
  let px = null;
  const texture = () => px ||= atlas(base.car, base.atlas || base.car.image('ATLAS').img, opts);
  await piece('atlas', all + opts.wheels, () => ({ data: texture() }));
  await piece('MAINWIZARD0', JSON.stringify([car, { ...opts, boot: 0 }]), () => {
    const [{ img }] = pictures(originals['MAINWIZARD_' + car], model, 'MAINWIZARD');
    const look = { materials: materials(base.car, opts), atlasBW: texture(), ...reflections(base.car, opts), dy: -lowerUnits(opts) };
    return { data: menuCar(base.car, look, model.menu, img, opts.blackOptic, 2) };
  });
  if (BOOT[opts.boot] && model.bootFiles.every((n) => originals[n])) {
    await piece('boot', JSON.stringify([car, { ...opts, wheels: 0, gloss: 0 }]), () => ({ raw: bootLook(originals, model, opts.boot, opts).raw }));
  }
  for (const file of Object.keys(model.pictures)) {
    if (file === 'MAINWIZARD') continue;
    const pics = pictures(originals[`${file}_${car}`], model, file);
    for (const [i, p] of pics.entries()) await piece(file + i, all, () => ({ data: recolour(p, opts) }));
  }
  if (wanted === id) self.postMessage({ painted: 'all', id });
}

async function build({ car, opts }) {
  wanted = 0;
  const model = MODELS[car];
  const built = await buildAll(originals, model, wheels, opts, (log) => self.postMessage({ log }), (step) => self.postMessage({ step }));
  let boot = null;
  if (BOOT[opts.boot]) { self.postMessage({ log: 'boot animation' }); self.postMessage({ step: 'boot' }); boot = await packAnimation(bootLook(originals, model, opts.boot, opts)); }
  const shas = {};
  for (const [n, b] of Object.entries(built)) shas[n] = await sha256(b);
  self.postMessage({ built, boot, shas, bootSha: boot ? await sha256(boot) : '' }, [...Object.values(built), ...(boot ? [boot] : [])].map((b) => b.buffer));
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.wheels) wheels = m.wheels;
    if (m.add) { Object.assign(originals, m.add); baseKey = ''; sent = {}; }
    if (m.hash) self.postMessage({ hashed: m.id, sha: await sha256(m.hash) });
    if (m.paint) await paint(m.paint);
    if (m.build) await build(m.build);
  } catch (err) {
    self.postMessage({ error: String(err && err.message ? err.message : err), of: m.build ? 'build' : 'paint' });
  }
};
