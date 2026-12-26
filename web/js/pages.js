// The car menu's sub-pages (tyre pressure, seats, lights ...) and Audi drive select as the car's CARMENU file describes
// them. Every page has an animation clip with one value per channel: the car's position and rotation, the two lights
// and the points the reflections are looked up from. On top lies a picture (Layers/.../overlays) at a fixed place.
// Left-hand drive only.

/** id, label, overlay layers, and some cars' retouching layers: pictures of the edges of Audi's silver car, which lie on the 3D car. On any
 *  other paint they are silver streaks, so a look of one's own has them empty (emptied in build.js) */
const PAGES = [
  ['0_Default_Position', 'Start page', [], ['Default_RET', 'DefaultPos']],
  ['Reifendruckkontrolle', 'Tyre pressure', ['Reifendruckkontrolle_overlay']],
  ['Aussenbeleuchtung', 'Exterior lighting', ['Aussenbeleuchtung_overlay'], ['Aussenbeleuchtung_RET']],
  ['Ambientebeleuchtung', 'Ambient lighting', ['Ambientbeleuchtung_overlay']],
  ['AmbientlightWizard', 'Ambient lighting colours', ['AmbientlightOverlays']],
  ['Sitze', 'Seats', ['Sitze_overlay']],
  ['Einparkhilfe', 'Parking aid', ['Einparkhilfe_overlay'], ['Einparkhilfe_ret']],
  ['ACC', 'Adaptive cruise control', ['ACC_overlay']],
  ['Abstandwarner', 'Distance warning', ['Abstandwarner_overlay']],
  ['Stauassistenz', 'Traffic jam assist', ['Stauassistent_overlay']],
  ['Lane_Assist', 'Lane assist', ['Laneassist_overlay'], ['Laneassist_ret']],
  ['Audi_Sideassist', 'Side assist', ['Sideassist_overlay'], ['Sideassist_RET']],
  ['Audi_Pre_Sense', 'Pre sense', ['Presense_overlay']],
  ['Nachtsichtassistenz', 'Night vision', ['Nachtsichtassistent_overlay']],
  ['Verkehrszeichen', 'Traffic signs', ['Verkehrszeichen_overlay']],
  ['Tempowarnung', 'Speed warning', ['Tempowarnung_overlay'], ['Tempowarnung_RET', 'Tempowarnung_ret']],
  ['PEA', 'Efficiency assist', ['PEA']],
  ['Pausenempfehlung', 'Rest recommendation', ['Pausenempfehlung_overlay']],
  ['HUD', 'Head-up display', ['HUD_overlay']],
  ['Belegung_Lenkradtaste', 'Steering wheel button', ['Belegung_Lenkradtaste_overlay']],
  ['Umluftautomatik', 'Air recirculation', ['Umluftautomatik_overlay']],
  ['Zuheizer', 'Auxiliary heater', ['Zuheizer_overlay']],
  ['Zentralverriegelung', 'Central locking', ['Zentralverriegelung_overlay']],
  ['Garagentoroeffner', 'Garage door opener', ['Garagentoroeffner_overlay']],
  ['Garagentor_Anlernen_Scheinwerfer_Links', 'Garage door: teach-in, left headlight', ['Garagentor_Anlernen_Scheinwerfer_Links']],
  ['Garagentor_Anlernen_Audiringe', 'Garage door: teach-in, rings', ['Garagentor_Anlernen_Audiringe']],
  ['Garagentor_Anlernen_Scheinwerfer_Rechts', 'Garage door: teach-in, right headlight', ['Garagentor_Anlernen_Scheinwerfer_rechts']],
  ['Garagentor_Anlernen_Innenspiegel', 'Garage door: teach-in, mirror', ['Garagentor_Anlernen_Innenspiegel']],
  ['Regensensor', 'Rain sensor', ['Regensensor_overlay'], ['Regensensor_RET']],
  ['Wischerwechsel', 'Wiper change', ['Wischerwechsel_overlay'], ['Wischerwechsel_RET']],
  ['Oelstand', 'Oil level', ['Oelstand_overlay']],
  ['AdBlue', 'AdBlue', ['Adblue_overlay']],
  ['Serviceintervalle', 'Service intervals', ['ServiceIntervalle_Vorne', 'ServiceIntervalle_Hinten', 'Laptop'], ['ServiceIntervalle_Gill', 'ServiceintervalleRetusche', 'Service_Kontrolle_Grill']],
  ['Fahrzeuginfo', 'Vehicle information', ['Fahrzeuginfo_overlay'], ['Fahrzeuginfo_RET', 'Fahrzeuginfo_Retusche']],
  ['Datum_Uhrzeit', 'Date and time', ['Datum_Uhrzeit'], ['Datum_Uhrzeit_RET', 'Datum_Uhrzeit_Retusche']],
  // only some cars have these
  ['Sitzheizung', 'Seat heating', ['Sitzheizung_overlay']],
  ['Sitzlueftung', 'Seat ventilation', ['Sitzlueftung_overlay']],
  ['Fussraumtemperatur', 'Footwell temperature', ['Fussraumtemperatur_overlay']],
  ['Solardach', 'Solar roof', ['Solardach_overlay']],
  ['Luftfeder_Radwechsel', 'Air suspension: wheel change', ['Luftfeder_Reifenwechsel_overlay']],
  ['Luftfeder_Anhaenger', 'Air suspension: trailer', ['Anhaenger_Luftfeder_overlay']],
  ['Anhaengermodus', 'Trailer mode', ['Anhaenger_overlay']],
  ['Feedback_Fahrpedal', 'Accelerator feedback', ['Feedback_Fahrpedal_overlay']],
  ['Fahrschulmodus', 'Driving school mode', ['Fahrschulmodus_overlay'], ['Fahrschulmodus_RET']],
];
// the Q models' files spell some clips differently
const SPELT = { Garagentor_Anlernen_: 'Garagentor_Anlehrnen_' };
// pages whose picture does not touch the car: icons, things on the road, pictures that cover everything
const APART = new Set(['0_Default_Position', 'Tempowarnung', 'Fahrzeuginfo', 'Datum_Uhrzeit', 'PEA', 'Lane_Assist', 'Audi_Pre_Sense',
  'HUD', 'Garagentor_Anlernen_Innenspiegel']);
const root = (car) => `/Layers/carMenu_${car.model.scene || 'B9'}_root/`, OVERLAYS = 'carMenue_complete_offscreen/overlays/';
const CHANNEL = { TRANSLATION_X: 'tx', TRANSLATION_Y: 'ty', TRANSLATION_Z: 'tz', ROTATION_X: 'rx', ROTATION_Y: 'ry', ROTATION_Z: 'rz', VectorX: 'att' };
const round = (v) => Math.round(v * 1e4) / 1e4 + 0;

/** a layer's picture and place */
function layer(car, path) {
  const [, sx, sy, turn, x, y] = car.prop(path, 'LayerRenderTransformation');
  const o = { img: car.layerPicture(path), x, y, turn: round(turn) };
  if (sx !== 1 || sy !== 1) o.scale = [sx, sy];
  // the ambient light picture has a second one with the lights (its shader adds them in the colours that are set)
  if (car.has(path, 'AmbientLightTexture')) o.light = car.textureOf(path, 'AmbientLightTexture');
  return o;
}

const layerPath = (car, n) => [n, n + '_overlay'].map((q) => root(car) + OVERLAYS + q).find((q) => car.exists(q));      // PEA is PEA_overlay in most cars

/** the pages of this car: [{id, label, pos, rot, lights, body, glass, overlays, at, rhd, shift, shade, hidden}] */
export function carPages(car) {
  const { dv } = car;
  /** a clip's values: {'node.channel': value}; where: gets their file offsets */
  const clip = (name, where) => {
    const path = '/Animation Clips/' + name, [at] = car.body(path), out = {};
    for (let i = 0, n = dv.getUint32(at + 12, true); i < n; i++) {
      const data = car.ref[dv.getUint32(at + 16 + 4 * i, true)];
      if (!data?.startsWith('/Animation Data/')) throw new Error(`${name}: reference to ${data}`);
      const [from, size] = car.body(data), end = from + size - 4;
      // ends with: channel, key count, time, 1, value (and a word more); or channel, 0 when the page does not set the channel
      if (dv.getUint32(end - 16, true) !== 1 || dv.getUint32(end - 8, true) !== 1) {
        if (dv.getUint32(end - 4, true) !== 0) throw new Error(data + ': not one constant value');
        continue;
      }
      const part = data.split('/').pop().split(' - '), key = `${part[0]}.${CHANNEL[part.at(-1).replace(/_x\d+$/, '')]}`;
      if (where) where[key] = end - 4;
      out[key] = round(dv.getFloat32(end - 4, true));
    }
    return out;
  };
  const last = (name) => { const [from, size] = car.body('/Animation Data/' + name); return round(dv.getFloat32(from + size - 8, true)); };      // the last key's value
  // what stands in the scene, and where: the car and its mirror image (the Q models' a little beside the middle), the floor's lines, the shadow
  // below the car and the lifting platform's column. size: a plane's width and height
  const scene = car.model.scene || 'B9';
  const place = (n) => {
    const [name, plane] = [`/Scenes/${scene}${n}`, `/Scenes/${scene}${n}/Plane Mesh`];
    if (!car.exists(name)) return null;
    const [, sx, , sz, ...v] = car.prop(name, 'Transformation').map(round), [w, h] = car.exists(plane) ? car.planeSize(plane) : [1, 1];
    return { rot: v.slice(0, 3), pos: v.slice(3, 6), size: [sx * w, sz * h] };
  };
  const around = (n) => place('_grid/CarmenueObjects/' + n);
  const shift = { car: place(`/CarmenueObjects/${scene}_car`)?.pos || [0, 0, 0], mirror: around(scene + '_car_reflection')?.pos || [0, 0, 0],
    floor: around('newGrid'), shadow: around('Schattenplane') || around('Shadowplane'), pole: around('SI_pole') };
  const T = ['tx', 'ty', 'tz'], R = ['rx', 'ry', 'rz'], start = clip('0_Default_Position');
  const clipOf = (id) => [car.model.clips?.[id], id, ...Object.entries(SPELT).map(([a, b]) => id.replace(a, b))].find((n) => n && car.exists('/Animation Clips/' + n));
  const layerOf = (n) => layerPath(car, n);
  return PAGES.filter(([id, , layers]) => clipOf(id) && layers.every((n) => n === 'Laptop' || layerOf(n))).map(([id, label, layers, retouch = []]) => {
    const name = clipOf(id), where = {}, v = { ...start, ...clip(name, where) };
    const vec = (from, node, keys = T) => keys.map((k) => from[`${node}.${k}`]);
    const page = { id, label, pos: vec(v, 'CarmenueObjects'), rot: vec(v, 'CarmenueObjects', R),
      lights: [0, 1].map((k) => ({ pos: vec(v, 'Point Light' + k), att: v[`Point Light${k}.att`] })),
      body: vec(v, 'ReflectionAdjustmentNode'), glass: vec(v, 'WindowReflectionAdjustmentNode'),
      overlays: layers.map(layerOf).filter(Boolean).map((n) => layer(car, n)).filter((o) => o.img) };
    page.shift = shift;
    // (the A5 Sportback and Coupé have the parking aid's own picture there: the MMI shows it twice)
    for (const n of retouch) { const l = layerOf(n) && layer(car, layerOf(n)); if (l?.img) page.overlays.push({ ...l, retouch: page.overlays.every((o) => o.img !== l.img) }); }
    if (!APART.has(id) || car.model.raise?.includes(id)) {                    // file offsets of pos: a lowered car is raised there
      page.at = vec(where, 'CarmenueObjects');
      page.bodyAt = vec(where, 'ReflectionAdjustmentNode');
      // some pages have a second clip for right-hand drive. The seats page is a mix of both on every car (seen on
      // screenshots of the MMI), so the car has to be raised in both.
      if (car.exists(`/Animation Clips/${name}_RHD`)) {
        const at = {}, r = { ...start, ...clip(name + '_RHD', at) };
        page.rhd = { id, body: vec(r, 'ReflectionAdjustmentNode'), bodyAt: vec(at, 'ReflectionAdjustmentNode'), pos: vec(r, 'CarmenueObjects'), rot: vec(r, 'CarmenueObjects', R), at: vec(at, 'CarmenueObjects') };
      }
    }
    if (id === 'Reifendruckkontrolle') { page.covered = true; if (page.rhd) page.rhd.covered = true; }      // Audi's picture of a see-through car covers the whole car
    if (id === 'Serviceintervalle') {        // the lifting platform goes up within two seconds: shown at the top
      const end = (...names) => { const n = names.find((q) => car.exists('/Animation Data/' + q)); return n ? last(n) : null; }, move = 'Transformation - TRANSLATION_Y', at = ([x, y, z], up) => [x, up ?? y, z];
      const behind = end('ServiceIntervalle_Hinten - LayerRender' + move);
      page.shift = { ...shift, car: at(shift.car, end('B9- ' + move, 'Q7 - ' + move)), mirror: at(shift.mirror, end('Instantiator - ' + move)) };
      page.shade = end('Shadowplane - BlendIntensity - WHOLE_PROPERTY') ?? 0;          // what is left of the shadow: nothing below the A4 and A5
      if (page.overlays[1] && behind !== null) page.overlays[1].y = behind;
    }
    if (id === 'Oelstand') page.hidden = true;      // the MMI fades the car out
    return page;
  });
}

/** the names of all retouching pictures in this car's file, the one of drive select (Q2) among them */
export function retouchPictures(car) {
  const pictures = (paths) => new Set(paths.filter((n) => n && car.exists(n)).map((n) => layer(car, n).img).filter(Boolean));
  const shown = pictures(PAGES.flatMap(([, , layers]) => layers.map((n) => layerPath(car, n))));
  const own = pictures([...PAGES.flatMap(([, , , r = []]) => r.map((n) => layerPath(car, n))), root(car) + DRIVE + 'overlays_x1/Driveselect_Retusche']);
  return [...own].filter((n) => !shown.has(n));
}

const DRIVE = 'driveSelect_complete_offscreen/driveSelect_shift/';
const MODES = { comfort: ['overlays/Comfort', 'overlays/Shadow'], efficiency: ['overlays/Efficiency', 'overlays/Shadow'],
  dynamic: ['overlays/Dynamic', 'overlays/Shadow', 'overlays_x1/Dynamic_top'] };
/** Audi drive select: for each mode [picture, x, y, kind], x and y in the group of the pictures */
export function driveModes(car) {
  const cents = (v) => Math.round(v * 100) / 100;
  return Object.fromEntries(Object.entries(MODES).map(([mode, layers]) => [mode, layers.map((n) => {
    const { img, x, y } = layer(car, root(car) + DRIVE + n);
    return [img, cents(x), cents(y), n.includes('Shadow') ? 'shadow' : n.includes('_top') ? 'top' : 'floor'];
  })]));
}
