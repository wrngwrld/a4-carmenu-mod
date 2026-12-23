// The customizer opened from the MMI over the car's Wi-Fi (wifi_card/): the originals come from the SD card in the car,
// and the finished look goes back to it, where the installer takes over.

/** opened from the MMI? */
export const IN_CAR = typeof location !== 'undefined' && new URLSearchParams(location.search).has('car');

/** one of the originals from the card (Uint8Array), or null if it is not there. name: with its ending */
export async function original(name) {
  const r = await fetch('/original/' + name);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.status === 403 ? 'the MMI asks for the PIN again: reload this page' : `${name}: error ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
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

/** can the phone reach the project's page while it is in the car's Wi-Fi? (needed for updates over the phone) */
export async function online() {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000);
  try {
    return (await fetch('https://wrngwrld.github.io/a4-carmenu-mod/web/js/models.js', { cache: 'no-store', signal: stop.signal })).ok;
  } catch { return false; } finally { clearTimeout(t); }
}
