// The customizer opened from the MMI over the car's Wi-Fi (wifi_card/): the originals come from the SD card in the car,
// and the finished look goes back to it, where the installer takes over.

import { choose } from './versions.js';
import { sha256 } from './pack.js';
import { strFromU8, unzipSync } from '../vendor/fflate.js';

/** opened from the MMI? */
export const IN_CAR = typeof location !== 'undefined' && new URLSearchParams(location.search).has('car');

/** started again on the MMI, the script has a new PIN and does not know this page any more: back to where the PIN is entered.
 *  Asks every few seconds while the page is to be seen, and at once when one comes back to it */
export function watchPin() {
  let asking = false, timer = 0;
  const look = async () => {
    if (asking) return;
    asking = true; clearTimeout(timer);
    if (document.visibilityState === 'visible') {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), 10000);
      try { if ((await fetch('/version', { cache: 'no-store', signal: stop.signal })).status === 403) location.replace('/'); } catch { /* no answer: out of reach, or it is busy */ }
      clearTimeout(t);
    }
    asking = false; timer = setTimeout(look, 5000);
  };
  document.addEventListener('visibilitychange', look); addEventListener('pageshow', look);
  look();
}

/** one of the originals from the card (Uint8Array), or null if it is not there. name: with its ending; progress(0..1) */
export async function original(name, progress = () => {}) {
  const r = await fetch('/original/' + name);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.status === 403 ? 'the MMI asks for the PIN again' : `${name}: error ${r.status}`);
  const all = +r.headers.get('Content-Length'), out = new Uint8Array(all), from = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await from.read();
    if (done) break;
    if (n + value.length > all) throw new Error(name + ': more than expected');
    out.set(value, n);
    n += value.length;
    progress(n / all);
  }
  if (n !== all) throw new Error(name + ' did not arrive whole');
  return out;
}

/** sends the look and starts the installer. files: [[name, bytes, sha256]]; progress(sent, all) in bytes */
export async function install(car, files, progress) {
  const all = files.reduce((n, [, b]) => n + b.length, 0);
  let sent = 0;
  for (const [name, bytes, sha] of files) {
    let answer;
    for (let attempt = 0; answer !== sha; attempt++) {                       // the MMI answers with the checksum of what arrived
      if (attempt === 3) throw new Error(`${name} did not arrive (${answer}). Nothing was installed.`);
      answer = await put('/look/' + name, bytes, (n) => progress(sent + n, all)).catch((e) => e.message);
    }
    sent += bytes.length;
  }
  const has = (name) => (files.some(([n]) => n === name) ? 1 : 0);
  await order('/install', `car=${car}&boot=${has('boot.canim')}&menu=${has('menu_background.mod.png')}`);
}
export const restore = (car) => order('/restore', `car=${car}`);

async function order(path, body) {
  const r = await fetch(path, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' } });
  if (!r.ok) throw new Error(`the MMI says: ${await r.text()}`);
}

function put(path, bytes, progress) {            // XMLHttpRequest: fetch does not tell how much is sent
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('PUT', path);
    x.timeout = 180000;
    x.upload.onprogress = (e) => progress(e.loaded);
    x.onload = () => (x.status === 200 ? ok(x.responseText) : no(new Error(x.responseText || 'error ' + x.status)));
    x.onerror = () => no(new Error('no connection'));
    x.ontimeout = () => no(new Error('too slow'));
    x.send(bytes);
  });
}

const REPO = 'wrngwrld/mmi-car-customizer';

export const cardVersion = () => fetch('/version').then((r) => (r.ok ? r.text() : '')).then((t) => t.trim()).catch(() => '');

/** {online, card, latest}: is there a newer release than the one on the card? latest: its version, or null. betas: test versions count too */
export async function findUpdate(betas) {
  const card = await cardVersion();
  for (let attempt = 0; attempt < 3; attempt++) {                          // the internet in a car comes and goes
    if (attempt) await new Promise((ok) => setTimeout(ok, 5000));
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 10000);
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, { cache: 'no-store', signal: stop.signal });
      if (!r.ok) continue;
      return { online: true, card, latest: choose(await r.json(), card, betas) };
    } catch { /* once more */ } finally { clearTimeout(t); }
  }
  return { online: false, card, latest: null };
}

/** the phone downloads a release's files from GitHub and sends them to the card. progress(text) */
export async function update(version, progress) {
  const get = async (path) => {
    const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${version}/${path}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${path}: not found in ${version}`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const list = new TextDecoder().decode(await get('wifi_card/files.txt')).split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split(' '));
  const files = [];
  for (const [from, to] of list) { progress(`Downloading ${files.length + 1} of ${list.length}`); files.push([to, await get(from)]); }
  await send(version, files, progress);
}

/** a release's a4carmenu-wifi-card-VERSION.zip, downloaded before: {version, files: [[place in mod/, bytes]]}. For garages without internet */
export function readCard(zip) {
  let all;
  try { all = unzipSync(zip, { filter: (f) => /(^|\/)(mod|Launcher)\//.test(f.name) && !/(^|\/)(__MACOSX\/|\._|\.DS_Store)|\/$/.test(f.name) && f.originalSize < 4e6 }); } catch { throw new Error('This is not a whole zip file. Download it again.'); }
  const names = Object.keys(all), at = names.find((n) => /(^|\/)mod\/a4carmenu\/VERSION$/.test(n)), root = at && at.slice(0, -'a4carmenu/VERSION'.length);
  const text = (n) => (all[root + n] ? strFromU8(all[root + n]).trim() : '');
  if (!at || text('a4carmenu/MODE') !== 'wifi') throw new Error('This is not the Wi-Fi card. The right file is called a4carmenu-wifi-card-… .zip.');
  const files = names.filter((n) => n.startsWith(root)).map((n) => [n.slice(root.length), all[n]]).filter(([to]) => !/^a4carmenu\/(MODE|VERSION)$/.test(to));
  for (const n of ['custom.sh', 'command.sh', 'a4carmenu/server.py', 'a4carmenu/update.sh', 'a4carmenu/web/index.html']) if (!files.some(([to]) => to === n)) throw new Error(`${n} is missing in this file. Download it again.`);
  return { version: text('a4carmenu/VERSION'), files };
}

/** sends a version to the card and has it put in place. files: [[place in mod/, bytes]] */
export async function send(version, files, progress) {
  for (const [i, [to, bytes]] of files.entries()) {
    progress(`Sending ${i + 1} of ${files.length} to the MMI`);
    const sha = await sha256(bytes);
    let answer;
    for (let attempt = 0; answer !== sha; attempt++) {
      if (attempt === 3) throw new Error(`${to} did not arrive (${answer}). The card is unchanged.`);
      answer = await put('/update/' + i, bytes, () => {}).catch((e) => e.message);
    }
  }
  await order('/update', [version, ...files.map(([to], i) => `${i} ${to}`)].join('\n'));
}
