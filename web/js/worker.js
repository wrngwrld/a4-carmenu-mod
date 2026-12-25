// What takes long, off the page's thread, so that the page answers while it is calculated: checksums, the chosen wheels for
// the preview (which the graphics card paints), and building the files. (On the MMI's page Safari runs JavaScript without
// its compiler, many times slower than elsewhere.)
import { BOOT } from './boot.js';
import { atlasMasks, baseCar, bodyTexture, bootFile, buildAll, menuFile } from './build.js';
import { MODELS } from './models.js';
import { sha256 } from './pack.js';

const originals = {};
let wheels;
const regions = {};                 // by car and bumpers

/** the meshes with the chosen wheels and bumpers, the body texture with them, and what its texels are */
function prepare({ id, car, opts }) {
  const carmenu = originals['CARMENU_' + car], base = baseCar(carmenu, MODELS[car], opts, (id) => originals['CARMENU_' + id], wheels), region = regions[car + opts.bumpers] ||= atlasMasks(base.car);
  self.postMessage({ ready: id, shape: opts, tires: base.car.mesh('Tires'), exterior: base.car.mesh('Exterior'), body: bodyTexture(base.car, base.atlas || undefined), region });
}

async function build({ car, opts }) {
  const model = MODELS[car];
  const built = await buildAll(originals, model, wheels, opts, (log) => self.postMessage({ log }), (step) => self.postMessage({ step }));
  let boot = null;
  if (BOOT[opts.boot]) { self.postMessage({ log: 'boot animation' }); self.postMessage({ step: 'boot' }); boot = await bootFile(originals, model, wheels, opts); }
  const menu = await menuFile(originals, opts);
  if (menu) self.postMessage({ log: 'background of the menus' });
  const shas = {};
  for (const [n, b] of Object.entries(built)) shas[n] = await sha256(b);
  self.postMessage({ built, boot, menu, shas, bootSha: boot ? await sha256(boot) : '', menuSha: menu ? await sha256(menu) : '' }, [...Object.values(built), ...(boot ? [boot] : []), ...(menu ? [menu] : [])].map((b) => b.buffer));
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.wheels) wheels = m.wheels;
    if (m.add) Object.assign(originals, m.add);
    if (m.hash) self.postMessage({ hashed: m.id, sha: await sha256(m.hash) });
    if (m.prepare) prepare(m.prepare);
    if (m.build) await build(m.build);
  } catch (err) {
    self.postMessage({ error: String(err && err.message ? err.message : err), of: m.build ? 'build' : 'preview' });
  }
};
