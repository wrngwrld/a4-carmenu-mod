// Click test of the page in Chrome: choosing, building, another car, a picture to share, lost graphics memory; and the page as the
// car gives it to the phone (wifi_card/server.py), from the PIN to the order for the installer.
// And is the preview what the MMI will show? See exact_view.js.
//   npm install --no-save puppeteer-core && node tests/test_page.mjs [page | exact | car]
// Needs Chrome (another place: CHROME=/path), python3 and Audi's files in files/ (make_files.sh). Not part of tests/all.sh.
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = new URL('..', import.meta.url).pathname, ONLY = process.argv[2];
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const T = mkdtempSync(join(tmpdir(), 'a4page'));
let pass = 0, fail = 0;
const check = (what, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL:', what, info); } };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sha = (b) => createHash('sha256').update(b).digest('hex');

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP mmi.test 127.0.0.1'] });

/** a tab with some helpers; errors in the page are failures */
async function tab(view) {
  const p = await browser.newPage();
  p.setDefaultTimeout(180000);
  await p.setViewport(view);
  p.on('pageerror', (e) => check('no error in the page', false, e.message));
  p.on('dialog', (d) => d.accept());
  await (await p.createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(T, 'downloads') });
  return Object.assign(p, {
    text: (id) => p.$eval('#' + id, (e) => e.textContent),
    /** until the preview shows what was chosen, with the pictures below it */
    async ready() { await wait(600); await p.waitForFunction(() => document.body.classList.contains('loaded') && document.getElementById('busy').hidden); await wait(1500); },
    async tap(selector) { await p.$eval(selector, (e) => e.click()); await p.ready(); },
    async slide(id, v) { await p.$eval('#' + id, (e, x) => { e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, v); await p.ready(); },
    /** what is to be seen: the 3D views and the pictures of the other screens, as checksums */
    async seen() {
      const all = await p.evaluate(() => {
        const q = window.a4.preview, was = q.viewName, c = Object.assign(document.createElement('canvas'), { width: 600, height: 400 });
        const views = ['driveSelect', 'carMenu', 'orbit'].map((v) => { q.viewName = v; q.snapshot(c.getContext('2d'), 0, 0, 600, 400); return c.toDataURL(); });
        q.viewName = was; q.draw();
        return [...views, ...[...document.querySelectorAll('#pics canvas')].map((x) => x.toDataURL())];
      });
      return all.map((x) => sha(x).slice(0, 8));
    },
  });
}

// ------------------------------------------------------------------ on a computer

async function serve() {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
  const server = createServer((q, r) => {
    const path = join(ROOT, normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html'));
    try { const b = readFileSync(path); r.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' }).end(q.method === 'HEAD' ? '' : b); } catch { r.writeHead(404).end(); }
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.on('listening', ok));
  return { url: `http://localhost:${server.address().port}/web/?repo`, close: () => server.close() };
}

async function page() {
  const { url, close } = await serve(), p = await tab({ width: 1300, height: 1200 });
  await p.goto(url); await p.ready();

  // choosing: every choice is to be seen in the 3D views and in the main menu's picture
  let was = await p.seen();
  const changed = async (what, fresh = [0, 3]) => { const now = await p.seen(); check(`${what} is to be seen`, fresh.every((i) => now[i] !== was[i]), now.join()); was = now; };
  check('starts with 20 inch', await p.text('rimOut') === '20″', await p.text('rimOut'));
  await p.tap('#swatches [data-v="#1f4f9a"]'); await changed('paint');
  await p.tap('#blackOptic'); await changed('chrome trim');
  for (const v of ['yspoke', 'blade', 'fork', 'a4']) { await p.tap(`#wheels [data-v=${v}]`); await changed(v); }
  for (const v of ['a5', 'rQ2', 'rQ5', 'rQ7']) { await p.tap(`#otherRims [data-v=${v}]`); await changed(v); check(`${v} is named`, /Audi's rim of the/.test(await p.text('wheelsHint'))); }
  await p.slide('rimSize', 23); await changed('23 inch');
  for (const v of ['sline', 'rs4']) { await p.tap(`#bumpers [data-v=${v}]`); await changed(v); }
  await p.slide('lowerCm', 30); check('down to the ground, and no further', await p.text('lowerOut') === '17 cm, on the ground', await p.text('lowerOut')); await changed('lowered');
  await p.slide('windowTint', 0.95); await changed('tint', [0]);
  await p.$eval('#compare', (e) => e.dispatchEvent(new PointerEvent('pointerdown'))); await wait(1500);
  check('stock is another car', (await p.seen()).every((v, i) => v !== was[i]));
  await p.$eval('#compare', (e) => e.dispatchEvent(new PointerEvent('pointerup'))); await p.ready();
  check('and then the own one again', (await p.seen()).join() === was.join());

  // the phone takes the graphics memory back and returns it
  await p.evaluate(() => { window.lose = window.a4.preview.gl.getExtension('WEBGL_lose_context'); window.lose.loseContext(); }); await wait(800);
  await p.evaluate(() => window.lose.restoreContext()); await wait(800); await p.ready();
  check('graphics memory lost and back: the same pictures', (await p.seen()).join() === was.join());
  const box = await (await p.$('#gl')).boundingBox(), yaw = () => p.evaluate(() => window.a4.preview.orbit.yaw), from = await yaw();
  await p.mouse.move(box.x + 300, box.y + 300); await p.mouse.down(); await p.mouse.move(box.x + 420, box.y + 300, { steps: 4 }); await p.mouse.up();
  check('turning turns once', Math.abs(await yaw() - from + 48) < 1, await yaw() - from);

  // building; another car chosen meanwhile does not get into the package
  const built = () => p.waitForFunction(() => !document.getElementById('done').hidden || document.getElementById('logBox').open);
  await p.click('#build'); await p.select('#model', 'AU736'); await built();
  let info = await p.text('zipInfo');
  check('package', /a4carmenu-avant-1f4f9a.*: A4 Avant, .*chrome trim, Q7 rims, 23 inch, RS4 bumpers, 17 cm lower/.test(info), info || await p.text('log'));
  await p.ready();

  // the other cars have their own sizes, tints and choices
  for (const [id, size, tint] of [['AU736', '22″', '0.6'], ['AU494', '20″', '0.3'], ['AU276', '19″', '0.6'], ['AU496', '20″', '0.6']]) {
    await p.select('#model', id); await p.ready();
    check(`${id}: its own choices`, await p.text('rimOut') === size && await p.$eval('#windowTint', (e) => e.min) === tint && await p.$eval('#bumpersField', (e) => e.hidden), await p.text('rimOut'));
  }
  await p.select('#model', 'AU276'); await p.ready(); await p.tap('#wheels [data-v=a4]'); await p.tap('#swatches [data-v="#e9e9e6"]');
  await p.click('#build'); await built(); info = await p.text('zipInfo');
  check('a white Q2', /a4carmenu-q2-e9e9e6/.test(info), info + await p.text('log'));
  const width = await p.$eval('#gl', (c) => c.width);
  await p.click('#share'); await wait(3000);
  const files = existsSync(join(T, 'downloads')) ? readdirSync(join(T, 'downloads')) : [];
  check('a picture to share', files.join() === 'mmi-q2-e9e9e6.jpg', files.join());
  check('the preview has its size again', width === await p.$eval('#gl', (c) => c.width));

  // what is remembered, also from older versions
  await p.reload(); await p.ready(); check('kept: car and paint', await p.$eval('#model', (e) => e.value) === 'AU276' && await p.text('paintHex') === 'White');
  for (const [wheels, size] of [['rotor', '20″'], ['a4', '19″']]) {
    await p.evaluate((w) => { localStorage.setItem('a4carmenu.car', 'AU492'); localStorage.setItem('a4carmenu.opts', JSON.stringify({ wheels: w, paint: '#000000' })); }, wheels);
    await p.reload(); await p.ready(); check(`settings of v1.3, ${wheels}`, await p.text('rimOut') === size, await p.text('rimOut'));
  }
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await wait(800);
  check('nothing is wider than a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.close(); close();
}

// ------------------------------------------------------------------ is it what the MMI will show?

async function exact() {
  const { url, close } = await serve(), p = await tab({ width: 1300, height: 1000 });
  const LOOKS = [{ paint: '#000000' }, { paint: '#8a0f12', gloss: 0.3, wheels: 'a4', lowerCm: 0 }, { paint: '#1f4f9a', blackOptic: false }, { paint: '#e9e9e6', gloss: 0.9 }];
  const cars = readdirSync(ROOT + 'files').flatMap((f) => /^CARMENU_(AU\d+)\.orig\.kzb$/.exec(f)?.[1] || []);
  for (const [k, id] of cars.entries()) {
    const looks = id === 'AU492' ? LOOKS : [LOOKS[k % 4], LOOKS[(k + 1) % 4]];
    for (const look of looks) {
      await p.goto(url); await p.evaluate((c, o) => { localStorage.setItem('a4carmenu.car', c); localStorage.setItem('a4carmenu.opts', JSON.stringify(o)); }, id, look);
      await p.reload(); await p.ready();
      const r = await p.evaluate(async (car) => {
        const T = await import('../tests/exact_view.js'), B = await import('./js/build.js'), { MODELS } = await import('./js/models.js');
        const q = window.a4.preview, m = MODELS[car], get = async (n) => new Uint8Array(await (await fetch(`../files/${n}.orig.kzb`)).arrayBuffer());
        const json = async (n) => (await fetch(`data/${n}.json`)).json(), out = {}, W = 1024, H = 480, views = ['driveSelect', 'carMenu'];
        const bytes = await get('CARMENU_' + car), shot = (v) => { const x = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d'); q.viewName = v; q.snapshot(x, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; };
        for (const v of views) out['Audi ' + v] = T.compare(...T.audisProgram(q, bytes, car, v, W, H), 2);
        const before = views.map(shot), o = B.optionsFor(m, { ...B.DEFAULTS, ...JSON.parse(localStorage.getItem('a4carmenu.opts')) });
        const base = B.baseCar(bytes, m, o, null, { ...await json('wheels'), sline: null, rs4: null });
        T.fileView(q, await B.buildCarmenu(bytes, m, o, base), car, document.getElementById('page').value);
        views.forEach((v, i) => { out['file ' + v] = T.compare(before[i], shot(v), 6); });
        return out;
      }, id);
      for (const [what, { mean, over }] of Object.entries(r)) {
        const [most, share] = what.startsWith('Audi') ? [0.01, 0.0005] : [0.6, 0.01];
        if (process.env.VERBOSE) console.log(id, look.paint, what, mean.toFixed(4), (100 * over).toFixed(3) + ' %');
        check(`${id} ${JSON.stringify(look)}: ${what.startsWith('Audi') ? "the preview's program draws what Audi's own draws" : 'the finished file looks like the preview'} (${what})`, mean < most && over < share, `mean ${mean.toFixed(3)}, ${(100 * over).toFixed(2)} % differ`);
      }
    }
  }
  await p.close(); close();
}

// ------------------------------------------------------------------ in the car

async function car() {
  const dirs = Object.fromEntries(['card', 'backup', 'look', 'unit', 'boots'].map((n) => { mkdirSync(join(T, n), { recursive: true }); return [n, join(T, n)]; }));
  execFileSync(ROOT + 'tools/make_wifi_card.sh', [dirs.card, 'v9.9']);
  for (const f of readdirSync(ROOT + 'files')) {
    if (f.endsWith('.orig.kzb')) { cpSync(ROOT + 'files/' + f, join(dirs.unit, f.replace('.orig', ''))); if (/_AU49[12]\./.test(f)) cpSync(ROOT + 'files/' + f, join(dirs.backup, f.replace('.orig', ''))); }
    if (f === 'menu_background.png') cpSync(ROOT + 'files/' + f, join(dirs.backup, f));          // custom.sh has saved it
    if (f.endsWith('.canim')) cpSync(ROOT + 'files/' + f, join(dirs.boots, f));
  }
  const port = 49100 + Math.floor(Math.random() * 50);
  const server = spawn('python3', ['-u', ROOT + 'wifi_card/server.py', '127.0.0.1', port, 600, join(dirs.card, 'mod/a4carmenu/web'), dirs.backup, dirs.look, dirs.unit, dirs.boots]);
  let out = ''; server.stdout.on('data', (d) => { out += d; });
  const ended = new Promise((ok) => server.on('exit', ok));
  while (!/PIN: \d+/.test(out)) await wait(100);
  const p = await tab({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p.goto(`http://mmi.test:${port}/`);
  const login = async (pin) => { await p.type('input', pin); await Promise.all([p.waitForNavigation(), p.click('button')]); };
  await login('0'); check('wrong PIN', /Wrong PIN/.test(await p.$eval('body', (e) => e.textContent)));
  await login(/PIN: (\d+)/.exec(out)[1]);

  // another car while the first one is still loading: its bar stays, and its files arrive
  await p.waitForFunction(() => !document.getElementById('loadBar').hidden); await p.select('#model', 'AU276');
  await p.waitForFunction(() => document.getElementById('carState').textContent.includes('AU276'));
  check('the bar shows the car that was chosen last', !await p.$eval('#loadBar', (e) => e.hidden));
  await p.ready(); await p.waitForFunction(() => !document.getElementById('carState').textContent); await p.ready();
  check('its originals are in the backup', ['CARMENU', 'MAINWIZARD', 'MEKKA_COMPASS', 'OPS'].every((n) => sha(readFileSync(join(dirs.backup, n + '_AU276.kzb'))) === sha(readFileSync(`${ROOT}files/${n}_AU276.orig.kzb`))));
  check('nothing half copied is left', !readdirSync(dirs.backup).some((f) => f.endsWith('.new')), readdirSync(dirs.backup).join());
  await p.tap('#otherRims [data-v=rQ7]'); await p.waitForFunction(() => /Q7 on your car/.test(document.getElementById('wheelsHint').textContent)); await p.ready();
  await p.tap('#swatches [data-v="#e9e9e6"]'); await p.tap('#boot [data-v=quattro]');
  check('no strength without coloured light', await p.$eval('#strengthField', (e) => e.hidden));
  await p.tap('#lights [data-v="#4f86d8"]'); await p.waitForFunction(() => !document.getElementById('strengthField').hidden && /behind the menus/.test(document.getElementById('lightHint').textContent));
  await p.$eval('#lightStrength', (e) => { e.value = 0.7; e.dispatchEvent(new Event('input')); }); check('the strength', await p.text('strengthOut') === '70 %', await p.text('strengthOut'));
  await p.click('#build'); await p.waitForFunction(() => !document.getElementById('sent').hidden || document.getElementById('logBox').open);
  check('sent', !await p.$eval('#sent', (e) => e.hidden), await p.text('log'));
  await ended;
  const order = readFileSync(join(dirs.look, 'order.txt'), 'utf8').trim().split('\n'), sums = order.filter((l) => l.startsWith('MSHA ')).map((l) => l.split(' ').slice(1));
  check('the order', order[0] === 'CAR AU276' && order.at(-1) === 'DO install end' && sums.length === 4, order.join(' | '));
  check('the files are those of the order', sums.every(([n, h]) => sha(readFileSync(join(dirs.look, n + '.mod.kzb'))) === h) && order.includes('BSHA boot ' + sha(readFileSync(join(dirs.look, 'boot.canim')))));
  const pic = readFileSync(join(dirs.look, 'menu_background.mod.png'));
  check('the menu background is that of the order, and in colour', order.includes('MENUSHA menu ' + sha(pic)) && pic[25] === 2 && pic.readUInt32BE(16) === 1154 && pic.readUInt32BE(20) === 480, order.join(' | '));
  await p.close();
}

try {
  if (!ONLY || ONLY === 'page') await page();
  if (!ONLY || ONLY === 'exact') await exact();
  if (!ONLY || ONLY === 'car') await car();
} catch (e) { check('ran to the end', false, e.stack); }
await browser.close();
rmSync(T, { recursive: true, force: true });
console.log(`page: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
