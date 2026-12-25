// Random looks: every file has to be built, for whatever somebody chooses. Slow (about 4 s a look), so not part of tests/all.sh;
// worth it after a change in how things are packed. Tells what failed, and pictures that only fitted very coarsely.
//   node tests/random_looks.mjs [LOOKS PER CAR, 10] [CAR, all] [SEED]            needs Audi's files in files/ (make_files.sh)
import { readdirSync, readFileSync } from 'node:fs';
import { bootFile, buildAll, DEFAULTS, optionsFor, rimsFor } from '../web/js/build.js';
import { CarFile } from '../web/js/kzb.js';
import { MODELS } from '../web/js/models.js';
import { OWN } from '../web/js/wheels.js';

const [count = 10, only, start = Date.now() % 1e6] = process.argv.slice(2), root = new URL('..', import.meta.url).pathname;
const data = (n) => JSON.parse(readFileSync(`${root}web/data/${n}.json`, 'utf8')), wheels = { ...data('wheels'), sline: data('sline'), rs4: data('rs4') };
const files = {};
for (const f of readdirSync(root + 'files')) if (/\.orig\.kzb$|\.canim$/.test(f)) files[f.replace(/\.orig\.kzb$|\.canim$/, '')] = new Uint8Array(readFileSync(`${root}files/${f}`));

let seed = +start;
const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = (list) => list[Math.floor(random() * list.length)], between = (a, b) => Math.round((a + (b - a) * random()) * 100) / 100;
const PAINTS = ['#000000', '#3c3f44', '#a9adb2', '#e9e9e6', '#14223f', '#1f4f9a', '#8a0f12', '#1f3a2c', '#ffffff'];

let bad = 0, all = 0;
for (const m of Object.values(MODELS).filter((x) => !only || x.id === only)) for (let k = 0; k < count; k++) {
  const opts = optionsFor(m, { ...DEFAULTS, paint: random() < 0.5 ? pick(PAINTS) : '#' + Math.floor(random() * 0xffffff).toString(16).padStart(6, '0'), gloss: between(0.2, 0.9),
    blackOptic: random() < 0.5, wheels: pick(['a4', 'a4', 'a5', ...Object.keys(OWN), ...rimsFor(m)]), rimSize: Math.round(between(17, 24)), bumpers: pick(['a4', 'sline', 'rs4']),
    lowerCm: Math.round(between(0, 31)), windowTint: between(0.3, 0.95), boot: pick(['off', 'a4', 'quattro']),
    light: random() < 0.4 ? 'audi' : '#' + Math.floor(random() * 0xffffff).toString(16).padStart(6, '0'), lightStrength: between(0, 1) });
  const log = [];
  all++;
  try {
    const built = await buildAll(files, m, wheels, opts, (l) => log.push(l));
    for (const [n, b] of Object.entries(built)) if (b.length !== files[n].length) throw new Error(n + ': another size');
    new CarFile(built[m.fileOf.CARMENU], m).image('ATLAS');
    if (opts.boot !== 'off' && (await bootFile(files, m, wheels, opts)).length > 2e6) throw new Error('boot animation: larger than the MMI\'s page takes');
    const coarse = log.filter((l) => { const step = +/step (\d+)/.exec(l)?.[1]; return /body texture/.test(l) ? step > 40 : /^Cubemap/.test(l) ? step > (opts.light === 'audi' ? 42 : 84) : step > 10; });
    if (coarse.length) console.log('coarse:', m.label, JSON.stringify(opts), coarse.join(' | '));
  } catch (e) { bad++; console.log('FAIL:', m.label, JSON.stringify(opts), e.message); }
}
console.log(`random looks: ${all - bad} built, ${bad} failed (seed ${start})`);
process.exit(bad ? 1 : 0);
