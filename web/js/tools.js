// The Tools page in the car (tools.html): what is installed, screenshots, logs, a report to share, restart. It stands on its
// own, so that it also works when the customizer does not. The other side is tools() in wifi_card/server.py.
import { strToU8, zipSync } from '../vendor/fflate.js';
import { readCard, send, watchPin } from './car.js';
import { newer } from './versions.js';

const $ = (id) => document.getElementById(id);
const PICTURES = { MAINWIZARD: 'Main menu', CARMENU: 'Car menu and drive select', MEKKA_COMPASS: 'Navigation compass', OPS: 'Parking aid', ARA: 'Trailer assist' };
const CARS = { AU492: 'A4 Avant', AU491: 'A4 sedan', AU496: 'A4 allroad', AU493: 'A5 Sportback', AU494: 'A5 Coupé', AU495: 'A5 Cabriolet', AU276: 'Q2', AU426: 'Q5', AU736: 'Q7' };
const LOGS = { 'installer.txt': 'Installer', 'wifi-test.txt': 'Wi-Fi test', 'screenshots.txt': 'Screenshots' };
const PAGE = 12;                          // pictures shown at first, the newest: the MMI sends one after the other

const ask = async (method, path, body) => {
  const r = await fetch('/tools' + path, { method, body, cache: 'no-store' });
  if (r.status === 403) { location.href = '/'; throw new Error('The PIN is needed again.'); }
  if (!r.ok) throw new Error(await r.text());
  return r;
};
/** the server's answer: a line per thing, "version v1.5", "file OPS_AU492 original", "shots running 3 20", "shot 0001.png 292352", "log ..." */
export function read(text) {
  const all = text.split('\n').map((l) => l.split(' ')), of = (k) => all.filter((l) => l[0] === k).map((l) => l.slice(1));
  const [state = 'none', done = 0, count = 0] = of('shots')[0] || [];
  return { version: (of('version')[0] || [''])[0], files: of('file'), shots: of('shot').map(([name, size]) => ({ name, size: +size })), logs: of('log').map(([name, size]) => ({ name, size: +size })),
    state, done: +done, count: +count, text };
}
/** in words: which car wears one of our looks */
export function installed(files) {
  // the allroad's parking aid is the Avant's file: with an allroad's look in place it says nothing about the Avant
  const has = (id) => files.filter(([n]) => n.endsWith('_' + id)), allroad = has('AU496').some(([, s]) => s === 'modified');
  const by = Object.keys(CARS).map((id) => ({ id, of: has(id).filter(([n]) => !(allroad && n === 'OPS_AU492')) })).filter((c) => c.of.length);
  const odd = files.some(([, s]) => s === 'unknown'), ours = by.filter((c) => c.of.some(([, s]) => s === 'modified'));
  if (odd) return 'Some files are neither Audi\'s nor from this project. The installer does not touch them.';
  if (!ours.length) return 'Audi\'s originals are in place.';
  return ours.map((c) => (c.of.every(([, s]) => s === 'modified') ? `Your look is installed: ${CARS[c.id]}.` : `Your look is only partly installed (${CARS[c.id]}): install it again, or put Audi's originals back.`)).join(' ');
}

let now = null, shown = PAGE, timer = 0;

function row(table, name, state) {
  const tr = table.insertRow(), word = { original: 'Audi\'s', modified: 'yours', unknown: 'unknown', none: 'none' }[state] || state;
  tr.insertCell().textContent = name;
  Object.assign(tr.insertCell(), { textContent: word, className: { modified: 'ours', unknown: 'odd' }[state] || '' });
}

function showShots() {
  const list = [...now.shots].reverse(), have = new Map([...$('shots').children].map((b) => [b.dataset.name, b]));
  $('shots').replaceChildren(...list.slice(0, shown).map(({ name }) => {
    if (have.has(name)) return have.get(name);
    const b = document.createElement('button'), img = document.createElement('img');
    b.dataset.name = name; b.onclick = () => openShot(name);
    img.loading = 'lazy'; img.src = '/tools/shot/' + name; img.alt = `Screenshot ${+name.slice(0, 4)}`;
    b.append(img);
    return b;
  }));
  $('more').hidden = list.length <= shown;
  const busy = now.state === 'running', cannot = now.state === 'none';
  $('one').disabled = $('many').disabled = busy || cannot; $('stop').hidden = !busy;
  $('shotState').textContent = busy ? `Taking pictures: ${now.done} of ${now.count} done.`
    : cannot ? 'This MMI cannot take screenshots: its display tool was not found.'
    : now.state === 'failed' ? 'The MMI gave no picture. The Screenshots log below says more.'
    : list.length ? `${list.length} on the card.` : 'None yet.';
}

function show() {
  $('state').textContent = installed(now.files);
  const cars = Object.keys(CARS).filter((id) => now.files.some(([n, s]) => n.endsWith('_' + id) && s !== 'original'));
  $('files').replaceChildren();
  for (const id of cars) for (const [k, label] of Object.entries(PICTURES)) { const f = now.files.find(([n]) => n === `${k}_${id}`); if (f) row($('files'), label, f[1]); }
  const boot = now.files.find(([n]) => n === 'BOOT');
  if (boot) row($('files'), 'Boot animation', boot[1] === 'none' ? 'original' : boot[1]);
  const menu = now.files.find(([n]) => n === 'MENU');
  if (menu) row($('files'), 'Background of the menus', menu[1]);
  $('card').textContent = `Version on the card: ${now.version}. As it was when the script was started.`;
  const open = new Set([...$('logs').children].filter((d) => d.open).map((d) => d.dataset.name));
  if (!open.size) $('logs').replaceChildren(...now.logs.map(({ name, size }) => {
    const d = document.createElement('details'), s = document.createElement('summary'), pre = document.createElement('pre'), a = document.createElement('a');
    d.dataset.name = name; s.textContent = `${LOGS[name] || name} (${Math.max(1, Math.round(size / 1024))} KB)`;
    Object.assign(a, { href: '/tools/log/' + name, download: 'a4mmi-' + name, textContent: 'Download', className: 'button small' });
    d.ontoggle = async () => { if (d.open) { pre.textContent = 'Loading …'; pre.textContent = await ask('GET', '/log/' + name).then((r) => r.text()).catch((e) => e.message); pre.scrollTop = pre.scrollHeight; } };
    const line = document.createElement('p'); line.append(a);
    d.append(s, pre, line);
    return d;
  }));
  if (!now.logs.length) $('logs').textContent = 'None yet.';
  showShots();
}

async function refresh() {
  clearTimeout(timer);
  now = read(await ask('GET', '').then((r) => r.text()));
  show();
  if (now.state === 'running') timer = setTimeout(() => refresh().catch(lost), 2000);
}
const lost = () => { $('shotState').textContent = 'No answer from the MMI. Is the phone still in the car\'s Wi-Fi, and the script still running?'; timer = setTimeout(() => refresh().catch(lost), 5000); };

async function shoot(count, pause) {
  $('one').disabled = $('many').disabled = true;
  $('shotState').textContent = 'Asking the MMI …';
  try {
    await ask('POST', '/shoot', `count=${count}&pause=${pause}`);
    for (let i = 0; i < 6; i++) {                    // until it has begun, or has already finished
      await new Promise((ok) => setTimeout(ok, 700));
      const was = now.shots.length;
      await refresh();
      if (now.state !== 'idle' || now.shots.length > was) return;
    }
  } catch (e) { await refresh().catch(lost); $('shotState').textContent = e.message; }
}

function openShot(name) {
  $('viewImg').src = '/tools/shot/' + name; $('viewImg').alt = `Screenshot ${+name.slice(0, 4)}`;
  Object.assign($('save'), { href: '/tools/shot/' + name, download: 'mmi-' + name });
  $('del').textContent = 'Delete';
  $('del').onclick = async () => {
    if ($('del').textContent === 'Delete') { $('del').textContent = 'Really delete?'; return; }
    try { await ask('DELETE', '/shot/' + name); $('view').close(); await refresh(); } catch (e) { $('del').textContent = e.message; }
  };
  $('view').showModal();
}

async function report() {
  const say = (t) => { $('reportState').textContent = t; };
  $('report').disabled = true;
  try {
    await refresh();
    const files = { 'status.txt': strToU8(now.text) }, get = async (p) => new Uint8Array(await (await ask('GET', p)).arrayBuffer());
    for (const { name } of now.logs) { say(`Fetching the log ${name} …`); files[name] = await get('/log/' + name); }
    if ($('withShots').checked) for (const [i, { name }] of now.shots.entries()) { say(`Fetching picture ${i + 1} of ${now.shots.length} …`); files['screenshots/' + name] = [await get('/shot/' + name), { level: 0 }]; }
    const zip = zipSync(files, { level: 6 }), a = document.createElement('a'), url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
    Object.assign(a, { href: url, download: `a4mmi-report-${now.version || 'card'}.zip` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    say(`${a.download}, ${(zip.length / 1e6).toFixed(1)} MB. On an iPhone it is in Files, under Downloads.`);
  } catch (e) { say(`No report: ${e.message}`); }
  $('report').disabled = false;
}

async function choose() {
  const file = $('zip').files[0], say = (t) => { $('putState').textContent = t; };
  $('zip').value = ''; $('put').hidden = true;
  if (!file) return;
  try {
    if (file.size > 3e7) throw new Error('This file is too large to be the Wi-Fi card.');
    const { version, files } = readCard(new Uint8Array(await file.arrayBuffer())), has = now ? now.version : '';
    say(version === has ? `This is ${version}, the version that is on the card already.` : `This is ${version}, the card has ${has}.${newer(has, version) ? ' That is a step back to an older version.' : ''}`);
    Object.assign($('put'), { hidden: false, disabled: false, textContent: `Put ${version} on the card` });
    $('put').onclick = async () => {
      $('put').disabled = $('pick').disabled = true;
      clearTimeout(timer);
      try {
        await send(version, files, say);
        $('put').hidden = true;
        say(`${version} is on its way to the card. The MMI then shows a new PIN, and this page asks for it.`);
      } catch (e) { say(`No update: ${e.message}`); $('put').disabled = $('pick').disabled = false; }
    };
  } catch (e) { say(e.message); }
}

let sure = false;
async function restart() {
  if (!sure) { sure = true; $('restart').textContent = 'Yes, restart now'; $('no').hidden = false; return; }
  $('restart').disabled = true; $('no').hidden = true;
  try {
    await ask('POST', '/restart'); clearTimeout(timer);
    $('restartState').textContent = 'The MMI restarts now. If its screen has not gone dark after a minute, hold the volume knob until it does.';
  } catch (e) { $('restartState').textContent = e.message; $('restart').disabled = false; calm(); }
}
const calm = () => { sure = false; $('restart').textContent = 'Restart the MMI'; $('no').hidden = true; };

if (typeof document !== 'undefined') {
  $('one').onclick = () => shoot(1, 3);
  $('many').onclick = () => shoot(20, 3);              // a picture takes about two seconds itself
  $('stop').onclick = async () => { $('stop').disabled = true; await ask('POST', '/stop').catch(() => {}); $('stop').disabled = false; refresh().catch(lost); };
  $('more').onclick = () => { shown += 24; showShots(); };
  $('close').onclick = () => $('view').close();
  $('pick').onclick = () => $('zip').click(); $('zip').onchange = choose;
  $('report').onclick = report; $('restart').onclick = restart; $('no').onclick = calm;
  fetch('/version').then((r) => { if (r.status === 403) location.href = '/'; else if (!r.ok) throw new Error(); $('tools').hidden = false; watchPin(); return refresh(); }).catch(() => { if ($('tools').hidden) $('away').hidden = false; else lost(); });
}
