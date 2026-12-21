// Builds the five files off the page's thread.
import { buildAll } from './build.js';

self.onmessage = (e) => {
  const { originals, data, opts } = e.data;
  try {
    const built = buildAll(originals, data, opts, (log) => self.postMessage({ log }));
    self.postMessage({ built }, Object.values(built).map((b) => b.buffer));
  } catch (err) {
    self.postMessage({ error: String(err && err.message ? err.message : err) });
  }
};
