// The customizer opened from the MMI over the car's Wi-Fi (wifi_card/): the originals come from the SD card in the car,
// and the finished look goes back to it, where the installer takes over.

import { sha256 } from './pack.js';

/** opened from the MMI? */
export const IN_CAR = typeof location !== 'undefined' && new URLSearchParams(location.search).has('car');

/** one of the originals from the card (Uint8Array), or null if it is not there. name: with its ending; progress(0..1) */
export async function original(name, progress = () => {}) {
  const r = await fetch('/original/' + name);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.status === 403 ? 'the MMI asks for the PIN again: reload this page' : `${name}: error ${r.status}`);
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
  await order('/install', `car=${car}&boot=${files.some(([n]) => n === 'boot.canim') ? 1 : 0}`);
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
const numbers = (v) => (/^v(\d+)\.(\d+)/.exec(v) || [0, 0, 0]).slice(1, 3).map(Number);

/** {online, card, latest}: is there a newer release than the one on the card? latest: its version, or null */
export async function findUpdate() {
  const card = await fetch('/version').then((r) => (r.ok ? r.text() : '')).then((t) => t.trim()).catch(() => '');
  for (let attempt = 0; attempt < 3; attempt++) {                          // the internet in a car comes and goes
    if (attempt) await new Promise((ok) => setTimeout(ok, 5000));
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 10000);
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { cache: 'no-store', signal: stop.signal });
      if (!r.ok) continue;
      const { tag_name: tag } = await r.json(), [a, b] = [numbers(tag), numbers(card)];
      return { online: true, card, latest: a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]) ? tag : null };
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
  for (const [from] of list) { progress(`Downloading ${files.length + 1} of ${list.length}`); files.push(await get(from)); }
  for (const [i, bytes] of files.entries()) {
    progress(`Sending ${i + 1} of ${files.length} to the MMI`);
    const sha = await sha256(bytes);
    let answer;
    for (let attempt = 0; answer !== sha; attempt++) {
      if (attempt === 3) throw new Error(`${list[i][0]} did not arrive (${answer}). The card is unchanged.`);
      answer = await put('/update/' + i, bytes, () => {}).catch((e) => e.message);
    }
  }
  await order('/update', [version, ...list.map(([, to], i) => `${i} ${to}`)].join('\n'));
}
