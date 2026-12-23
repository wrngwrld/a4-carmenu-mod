// Build a customizer package in Node and unpack it: node tests/make_web_package.mjs OUT_DIR '{"paint":"#8a0f12"}' [AU491]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { unzipSync } from '../web/vendor/fflate.js';
import { BOOT, bootLook, packAnimation } from '../web/js/boot.js';
import { buildAll, DEFAULTS } from '../web/js/build.js';
import { MODELS } from '../web/js/models.js';
import { customScript, makeZip, sha256 } from '../web/js/pack.js';

const root = new URL('..', import.meta.url).pathname;
const [out, json = '{}', id = 'AU492'] = process.argv.slice(2), model = MODELS[id];
const opts = { ...DEFAULTS, ...JSON.parse(json) };
const wheels = JSON.parse(readFileSync(root + 'web/data/wheels.json', 'utf8'));
const originals = {};
for (const n of model.files) originals[n] = new Uint8Array(readFileSync(`${root}files/${n}.orig.kzb`));
const built = await buildAll(originals, model, wheels, opts);
let boot = null;
if (BOOT[opts.boot]) {
  for (const n of model.bootFiles) originals[n] = new Uint8Array(readFileSync(`${root}files/${n}.canim`));
  boot = await packAnimation(bootLook(originals, model, opts.boot, opts));
}
const shas = {};
for (const n of model.files) shas[n] = await sha256(built[n]);
const read = (p) => readFileSync(root + 'sd_package/mod/' + p, 'utf8');
const zip = makeZip({
  commandSh: read('command.sh'), customSh: customScript(read('custom.sh'), id, shas, JSON.stringify(opts), boot ? await sha256(boot) : ''),
  sha256Py: read('a4carmenu/sha256.py'), originals, built, boot, optionsJson: JSON.stringify(opts, null, 1),
});
for (const [path, bytes] of Object.entries(unzipSync(zip))) {
  mkdirSync(dirname(`${out}/${path}`), { recursive: true });
  writeFileSync(`${out}/${path}`, bytes);
}
console.log(Object.entries(shas).map(([n, h]) => `${h}  ${n}.mod.kzb`).join('\n'));
