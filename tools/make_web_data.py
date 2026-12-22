#!/usr/bin/env python3
"""web/data/au492.json: what the customizer needs to know about Audi's files (no Audi data itself):
SHA-256 of the five originals, and the directory entries (offset, size) of the parts it reads or changes
in CARMENU_AU492.kzb.

and the car menu's sub-pages (car_pages.py).

usage: make_web_data.py            (from the repo root; reads files/dir_AU492.json, files/SHA256SUMS
                                    and files/CARMENU_AU492.orig.kzb)
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_au492_mod import LOWERED_NODES, IMAGES          # noqa: E402
from build_images_mod import PICTURES                      # noqa: E402
from car_pages import drive, pages                                # noqa: E402

CAR = 'CARMENU_AU492'
# the A5 Sportback's car menu file of the same firmware, read for its wheels (web/js/wheels.js); entries from
# its directory (Toprr's kzb_dir.py on CARMENU_AU493.kzb)
DONOR = {'name': 'CARMENU_AU493', 'entries': {'/Mesh Data/AU493_Wheels': [1800584, 255284],
                                              '/Resource Files/Images/Car_Tex/AU493_Atlas_BW.png': [2591053, 1003668]}}
# Audi's boot animations for this car (/eso/hmi/splashscreen/NAME.canim), optional (web/js/boot.js)
BOOT = {'A4_avant_NavigationPlus': 'e32fb21b6e5090d074f6868b05003c72c3d90cd57aa1a3e0f05c2be857db3e1c',
        'A4_avant_quattro_NavigationPlus': '4f94bf4561dba8cdbb5105ddf4a1b0818dfcea75a7540804df870a9be44b407a'}
SHADERS = {'car_cubeMapShader': ['B9_Alu', 'B9_CarPaintMaterial', 'B9_Plastic', 'B9_Plastic_darker',
                                 'B9_RearLights', 'B9_rim', 'B9_Rubber'],
           'GlassShader': ['Glass_New', 'Scheinwerfer_Glass']}
NEEDED = ([f'/Materials/{s}/{m}' for s, ms in SHADERS.items() for m in ms] + LOWERED_NODES
          + [IMAGES + n for n in ('Car_Tex/AU492_Atlas_BW.png', 'Car_Tex/AU492_Atlas_RGB.png', 'Car_Tex/Schatten.png',
                                  'Cubemap/minus_z.png', 'Cubemap/plus_y.png', 'Cubemap/minus_y.png',
                                  'Cubemap_Window/grau.png', 'Cubemap_Window/plus_y.png')]
          + [IMAGES + n for n in ('Gridtexture/grid_new.png', 'Gridtexture/horizon_new.png',
                                  'Overlays_AU491/WeicheMaske2.png', 'Overlays_AU491/Saule_rechts.png')]
          + ['/Mesh Data/AU492_' + m for m in ('Exterior', 'Glas', 'Interior', 'Tires', 'Reflection')]
          + ['/Mesh Data/newGrid']
          + ['/Scenes/B9_driveSelect/Point Light1', '/Scenes/B9_driveSelect/Point Light',
             '/Scenes/B9/CarmenueObjects/Point Light_1', '/Scenes/B9/CarmenueObjects/Point Light_2'])


def main():
    directory = json.load(open('files/dir_AU492.json'))
    files = directory['files']
    kzb = open('files/%s.orig.kzb' % CAR, 'rb').read()
    menu, modes = pages(directory, kzb), drive(directory, kzb)
    overlays = sorted({IMAGES + o[k] for p in menu for o in p['overlays'] for k in ('img', 'light') if k in o}
                      | {IMAGES + o[0] for m in modes.values() for o in m})
    entries = {}
    for p in NEEDED + overlays:
        f = [x for x in files if x['path'] == p]
        if len(f) != 1:
            raise SystemExit('%s: %d entries' % (p, len(f)))
        entries[p] = [f[0]['off'], f[0]['size']]
    sums = {}
    for line in open('files/SHA256SUMS'):
        h, name = line.split()
        if name.endswith('.orig.kzb'):
            sums[name[:-len('.orig.kzb')]] = h
    pictures = {name[:-4]: [[off, w, h, kind] for off, w, h, kind in p] for name, p in PICTURES.items()}
    out = {'firmware': 'MHI2Q_ER_AUG22_P5092_MU1329', 'originals': {**sums, **BOOT}, 'carmenu': entries, 'pictures': pictures,
           'donor': DONOR, 'pages': menu, 'drive': modes}
    json.dump(out, open('web/data/au492.json', 'w'), indent=1)
    print('web/data/au492.json:', len(entries), 'entries')


if __name__ == '__main__':
    main()
