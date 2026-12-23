// Everything that takes long, off the page's thread, so that the page answers while it is calculated: the look's
// textures and pictures for the preview, checksums, and building the files. (On the MMI's page Safari runs JavaScript
// without its compiler, many times slower than elsewhere.)
import { BOOT, bootLook } from './boot.js';
import { baseCar, bootFile, buildAll, lowerUnits, materials, pictureLook, pictures } from './build.js';
import { carPicture } from './carpics.js';
import { MODELS } from './models.js';
import { sha256 } from './pack.js';
import { DONOR } from './wheels.js';

const originals = {};
let wheels, base = null, baseKey = '', look = null, lookKey = '', sent = {}, wanted = 0;

const pause = () => new Promise((ok) => setTimeout(ok));           // lets newer messages in

/** what has changed for this look since the last one, piece by piece; stops when a newer one is asked for */
async function paint({ id, car, opts }) {
  wanted = id;
  const model = MODELS[car], carmenu = originals['CARMENU_' + car];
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
  const paint = JSON.stringify([key, opts.paint, opts.blackOptic, opts.gloss]);
  if (lookKey !== paint) { await pause(); if (wanted !== id) return; look = pictureLook(base, opts); lookKey = paint; }
  look = { ...look, materials: materials(base.car, opts), dy: -lowerUnits(opts) };
  await piece('atlas', paint, () => ({ data: look.atlasBW }));
  const rest = `${paint} ${opts.windowTint}`, all = `${rest} ${opts.lowerCm}`;
  for (const file of ['MAINWIZARD', ...Object.keys(model.pictures).filter((f) => f !== 'MAINWIZARD'), 'boot']) {
    if (file === 'boot') {
      if (!BOOT[opts.boot] || !model.bootFiles.every((n) => originals[n])) continue;
      await piece('boot', `${all} ${opts.boot}`, () => ({ raw: bootLook(originals, model, opts.boot, base.car, look, opts.blackOptic, 1).raw }));
      continue;
    }
    for (const p of pictures(originals[`${file}_${car}`], model, file)) {
      await piece(p.id, p.kind === 'top' || p.kind === 'ara' ? rest : all, () => ({ data: carPicture(base.car, look, model, p, opts.blackOptic, 2) }));
    }
  }
  if (wanted === id) self.postMessage({ painted: 'all', id });
}

async function build({ car, opts }) {
  wanted = 0;
  const model = MODELS[car];
  const built = await buildAll(originals, model, wheels, opts, (log) => self.postMessage({ log }), (step) => self.postMessage({ step }));
  let boot = null;
  if (BOOT[opts.boot]) { self.postMessage({ log: 'boot animation' }); self.postMessage({ step: 'boot' }); boot = await bootFile(originals, model, wheels, opts); }
  const shas = {};
  for (const [n, b] of Object.entries(built)) shas[n] = await sha256(b);
  self.postMessage({ built, boot, shas, bootSha: boot ? await sha256(boot) : '' }, [...Object.values(built), ...(boot ? [boot] : [])].map((b) => b.buffer));
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.wheels) wheels = m.wheels;
    if (m.add) { Object.assign(originals, m.add); baseKey = ''; lookKey = ''; sent = {}; }
    if (m.hash) self.postMessage({ hashed: m.id, sha: await sha256(m.hash) });
    if (m.paint) await paint(m.paint);
    if (m.build) await build(m.build);
  } catch (err) {
    self.postMessage({ error: String(err && err.message ? err.message : err), of: m.build ? 'build' : 'paint' });
  }
};
