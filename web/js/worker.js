// Builds the five files off the page's thread.
import { BOOT, bootLook, packAnimation } from './boot.js';
import { buildAll } from './build.js';

self.onmessage = (e) => {
  const { originals, data, opts } = e.data;
  try {
    const built = buildAll(originals, data, opts, (log) => self.postMessage({ log }));
    let boot = null;
    if (BOOT[opts.boot]) { self.postMessage({ log: 'boot animation' }); boot = packAnimation(bootLook(originals, opts.boot, opts)); }
    self.postMessage({ built, boot }, [...Object.values(built), ...(boot ? [boot] : [])].map((b) => b.buffer));
  } catch (err) {
    self.postMessage({ error: String(err && err.message ? err.message : err) });
  }
};
