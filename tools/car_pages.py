"""The car menu's sub-pages (tyre pressure, seats, lights ...) as CARMENU_AU492.kzb describes them, for the
customizer's preview. Every page has an animation clip with one value per channel: the car's position and
rotation, the two lights and the points the reflections are looked up from. On top lies a picture
(Layers/.../overlays) at a fixed place. Left-hand drive only."""
import re
import struct

# clip, label, overlay layers
PAGES = [
    ('0_Default_Position', 'Start page', []),
    ('Reifendruckkontrolle', 'Tyre pressure', ['Reifendruckkontrolle_overlay']),
    ('Aussenbeleuchtung', 'Exterior lighting', ['Aussenbeleuchtung_overlay']),
    ('Ambientebeleuchtung', 'Ambient lighting', ['Ambientbeleuchtung_overlay']),
    ('AmbientlightWizard', 'Ambient lighting colours', ['AmbientlightOverlays']),
    ('Sitze', 'Seats', ['Sitze_overlay']),
    ('Einparkhilfe', 'Parking aid', ['Einparkhilfe_overlay']),
    ('ACC', 'Adaptive cruise control', ['ACC_overlay']),
    ('Abstandwarner', 'Distance warning', ['Abstandwarner_overlay']),
    ('Stauassistenz', 'Traffic jam assist', ['Stauassistent_overlay']),
    ('Lane_Assist', 'Lane assist', ['Laneassist_overlay']),
    ('Audi_Sideassist', 'Side assist', ['Sideassist_overlay']),
    ('Audi_Pre_Sense', 'Pre sense', ['Presense_overlay']),
    ('Nachtsichtassistenz', 'Night vision', ['Nachtsichtassistent_overlay']),
    ('Verkehrszeichen', 'Traffic signs', ['Verkehrszeichen_overlay']),
    ('Tempowarnung', 'Speed warning', ['Tempowarnung_overlay']),
    ('PEA', 'Efficiency assist', ['PEA']),
    ('Pausenempfehlung', 'Rest recommendation', ['Pausenempfehlung_overlay']),
    ('HUD', 'Head-up display', ['HUD_overlay']),
    ('Belegung_Lenkradtaste', 'Steering wheel button', ['Belegung_Lenkradtaste_overlay']),
    ('Umluftautomatik', 'Air recirculation', ['Umluftautomatik_overlay']),
    ('Zuheizer', 'Auxiliary heater', ['Zuheizer_overlay']),
    ('Zentralverriegelung', 'Central locking', ['Zentralverriegelung_overlay']),
    ('Garagentoroeffner', 'Garage door opener', ['Garagentoroeffner_overlay']),
    ('Garagentor_Anlernen_Scheinwerfer_Links', 'Garage door: teach-in, left headlight', ['Garagentor_Anlernen_Scheinwerfer_Links']),
    ('Garagentor_Anlernen_Audiringe', 'Garage door: teach-in, rings', ['Garagentor_Anlernen_Audiringe']),
    ('Garagentor_Anlernen_Scheinwerfer_Rechts', 'Garage door: teach-in, right headlight', ['Garagentor_Anlernen_Scheinwerfer_rechts']),
    ('Garagentor_Anlernen_Innenspiegel', 'Garage door: teach-in, mirror', ['Garagentor_Anlernen_Innenspiegel']),
    ('Regensensor', 'Rain sensor', ['Regensensor_overlay']),
    ('Wischerwechsel', 'Wiper change', ['Wischerwechsel_overlay']),
    ('Oelstand', 'Oil level', ['Oelstand_overlay']),
    ('AdBlue_492', 'AdBlue', ['Adblue_overlay']),
    ('Serviceintervalle', 'Service intervals', ['ServiceIntervalle_Vorne', 'ServiceIntervalle_Hinten', 'Laptop']),
    ('Fahrzeuginfo', 'Vehicle information', ['Fahrzeuginfo_overlay']),
    ('Datum_Uhrzeit', 'Date and time', ['Datum_Uhrzeit']),
]
# pages whose picture does not touch the car: icons, things on the road, pictures that cover everything
APART = {'0_Default_Position', 'Tempowarnung', 'Fahrzeuginfo', 'Datum_Uhrzeit', 'PEA', 'Lane_Assist', 'Audi_Pre_Sense',
         'HUD', 'Garagentor_Anlernen_Innenspiegel'}
# the ambient light picture has a second one with the lights (its shader adds them in the colours that are set)
LIGHT = {'AmbientlightWizardLightOff': 'Overlays_AU491/Ambientlight_B9.png'}
LAYERS = '/Layers/carMenu_B9_root/carMenue_complete_offscreen/overlays/'
IMAGES = '/Resource Files/Images/'
FILES = {'Fahrzeuginfo': 'Fahrzeuginfo_Alt'}          # texture name -> file name, where they differ
CHANNEL = {'TRANSLATION_X': 'tx', 'TRANSLATION_Y': 'ty', 'TRANSLATION_Z': 'tz',
           'ROTATION_X': 'rx', 'ROTATION_Y': 'ry', 'ROTATION_Z': 'rz', 'VectorX': 'att'}


def pages(directory, buf):
    """directory: the kzb's file list; buf: the kzb. Returns the list for web/data/au492.json."""
    files = directory['files']
    name = {i + 1: f['path'] for i, f in enumerate(files)}
    by_path = {f['path']: f for f in files}

    def entry(path):
        f = by_path[path]
        return buf[f['off']:f['off'] + f['size']]

    def clip(c, where=None):
        o = by_path['/Animation Clips/' + c]['off']
        n = struct.unpack_from('<I', buf, o)[0]
        if struct.unpack_from('<I', buf, o + 37)[0] != n:
            raise SystemExit(c + ': clip not understood')
        out = {}
        for ref in struct.unpack_from('<%dI' % n, buf, o + 41):
            path = name[ref]
            if not path.startswith('/Animation Data/'):
                raise SystemExit(c + ': reference to ' + path)
            data = entry(path)
            # ends with: channel, key count, time, 1, value; or channel, 0 when the page does not set the channel
            if struct.unpack_from('<3I', data, len(data) - 16)[::2] != (1, 1):
                if data[-4:] != bytes(4):
                    raise SystemExit(path + ': not one constant value')
                continue
            part = path.split('/')[-1].split(' - ')
            key = CHANNEL[re.sub(r'_x\d+$', '', part[-1])]
            if where is not None:
                where[part[0], key] = by_path[path]['off'] + len(data) - 4
            out[part[0], key] = round(struct.unpack_from('<f', data, len(data) - 4)[0], 4) + 0.0
        return out

    def layer(n):
        data = entry(LAYERS + n)
        i = data.find(struct.pack('<III', 40, 0x801, 2))            # 2D transform
        j = data.find(struct.pack('<III', 20, 0x7cf, 2))            # texture
        sx, sy, turn, x, y = struct.unpack_from('<5f', data, i + 20)
        if i < 0 or data.count(data[i:i + 12]) != 1 or (sx, sy) != (1, 1):
            raise SystemExit(n + ': transform not understood')
        tex = name[struct.unpack_from('<I', data, j + 16)[0]].split('/')[2:]
        file = FILES.get(tex[-1], tex[-1]) + '.png'
        path = 'Overlays_%s/%s' % ('AU492' if len(tex) > 1 else 'AU491', file)
        if IMAGES + path not in by_path:
            raise SystemExit(n + ': no picture ' + path)
        o = {'img': path, 'x': x, 'y': y, 'turn': round(turn, 4)}
        if tex[-1] in LIGHT:
            o['light'] = LIGHT[tex[-1]]
        return o

    def last(n):                               # the last key's value
        return round(struct.unpack('<f', entry('/Animation Data/' + n)[-4:])[0], 4)

    out = []
    start = clip('0_Default_Position')
    for c, label, layers in PAGES:
        where = {}
        v = {**start, **clip(c, where)}

        def vec(node, keys=('tx', 'ty', 'tz')):
            return [v[node, k] for k in keys]
        out.append({'id': c, 'label': label, 'pos': vec('CarmenueObjects'),
                    'rot': vec('CarmenueObjects', ('rx', 'ry', 'rz')),
                    'lights': [{'pos': vec('Point Light%d' % k), 'att': v['Point Light%d' % k, 'att']} for k in (0, 1)],
                    'body': vec('ReflectionAdjustmentNode'), 'glass': vec('WindowReflectionAdjustmentNode'),
                    'overlays': [layer(n) for n in layers]})
        if c not in APART:                     # file offsets of pos: the customizer raises a lowered car there
            out[-1]['at'] = [where['CarmenueObjects', k] for k in ('tx', 'ty', 'tz')]
            # seven pages have a second clip for right-hand drive. The seats page is a mix of both on every car
            # (seen on screenshots of the MMI), so the car has to be raised in both.
            if '/Animation Clips/' + c + '_RHD' in by_path:
                where = {}
                v = {**start, **clip(c + '_RHD', where)}
                out[-1]['rhd'] = {'pos': vec('CarmenueObjects'), 'rot': vec('CarmenueObjects', ('rx', 'ry', 'rz')),
                                  'at': [where['CarmenueObjects', k] for k in ('tx', 'ty', 'tz')]}
        if c == 'Serviceintervalle':           # the lifting platform goes up within two seconds: shown at the top
            out[-1]['lift'] = last('B9- Transformation - TRANSLATION_Y')
            fork = next(o for o in out[-1]['overlays'] if o['img'].endswith('/Gabel.png'))
            fork['y'] = last('ServiceIntervalle_Hinten - LayerRenderTransformation - TRANSLATION_Y')
        if c == 'Oelstand':                    # the MMI fades the car out
            out[-1]['hidden'] = True
    return out


DRIVE = '/Layers/carMenu_B9_root/driveSelect_complete_offscreen/driveSelect_shift/'
MODES = {'comfort': ['overlays/Comfort', 'overlays/Shadow'], 'efficiency': ['overlays/Efficiency', 'overlays/Shadow'],
         'dynamic': ['overlays/Dynamic', 'overlays/Shadow', 'overlays_x1/Dynamic_top']}


def drive(directory, buf):
    """Audi drive select: for each mode [picture, x, y, kind], x and y in the group of the pictures"""
    by_path = {f['path']: f for f in directory['files']}
    name = {i + 1: f['path'] for i, f in enumerate(directory['files'])}

    def layer(n):
        f = by_path[DRIVE + n]
        data = buf[f['off']:f['off'] + f['size']]
        i, j = data.find(struct.pack('<III', 40, 0x801, 2)), data.find(struct.pack('<III', 20, 0x7cf, 2))
        x, y = struct.unpack_from('<2f', data, i + 32)
        tex = name[struct.unpack_from('<I', data, j + 16)[0]].split('/')[-1]
        path = 'driveSelect/%s.png' % {'dynamic': 'Dynamic'}.get(tex, tex)
        if i < 0 or IMAGES + path not in by_path:
            raise SystemExit(n + ': not understood')
        return [path, round(x, 2), round(y, 2), 'shadow' if 'hadow' in n else 'top' if '_top' in n else 'floor']
    return {m: [layer(n) for n in layers] for m, layers in MODES.items()}
