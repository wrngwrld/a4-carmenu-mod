// Builds the five files off the page's thread.
import { BOOT, bootLook, packAnimation } from './boot.js';
import { buildAll } from './build.js';
import { MODELS } from './models.js';

self.onmessage = (e) => {
  const { originals, car, wheels, opts } = e.data, model = MODELS[car];
  try {
    const built = buildAll(originals, model, wheels, opts, (log) => self.postMessage({ log }), (step) => self.postMessage({ step }));
    let boot = null;
    if (BOOT[opts.boot]) { self.postMessage({ log: 'boot animation' }); self.postMessage({ step: 'boot' }); boot = packAnimation(bootLook(originals, model, opts.boot, opts)); }
    self.postMessage({ built, boot }, [...Object.values(built), ...(boot ? [boot] : [])].map((b) => b.buffer));
  } catch (err) {
    self.postMessage({ error: String(err && err.message ? err.message : err) });
  }
};
