// Node test of the customizer's build (web/js): defaults against the Python build in files/*.mod.kzb.
//   node tests/test_web_build.mjs            (needs files/*.orig.kzb and *.mod.kzb, see make_files.sh)
// Bytes outside the replaced PNGs must be identical; the PNGs are encoded differently, so their pixels are
// compared (the pictures use a port of PIL's blur and polygon drawing: small differences allowed).
import { readFileSync } from 'node:fs';
import { buildAll, DEFAULTS, NAMES, pictures } from '../web/js/build.js';
import { CarFile } from '../web/js/kzb.js';
import { decodePng } from '../web/js/png.js';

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
console.log(`web build: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
