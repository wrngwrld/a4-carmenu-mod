#!/usr/bin/env python3
"""docs/img/ready-made.png: stock against modified on the MMI screens (main menu, drive select, car menu).

Main menu: the pictures themselves. The 3D screens are drawn with render_car.py, but with the camera, lights and
car position of the MMI scenes. The MMI moves the point the reflections are calculated from while running
(ReflectionAdjustment); here it is the camera, so the light lines on the real screen sit a little differently.

usage: render_screens.py OBJ_DIR OUT.png       (files/*.kzb must exist; OBJ_DIR as for render_car.py)
"""
import io
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import render_car as rc
from build_images_mod import PICTURES

FILES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'files')
W, H = 760, 440


def rot_y(a):
    c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], np.float32)


def rot_x(a):
    c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], np.float32)


# scene: lights, car rotation and scale, camera position and rotation (all from the file); crop of the 800x480 screen
SCREENS = {
    'Drive select': ('/Scenes/B9_driveSelect/', ('Point Light1', 'Point Light'), 51, 0.936,
                     (-1.65, 3.739, 14.3), rot_x(-9), 34, (325, 195, 630, 371)),
    'Car menu': ('/Scenes/B9/CarmenueObjects/', ('Point Light_1', 'Point Light_2'), 0, 1.0,
                 (18.2, 3.6, 4.5), rot_y(92) @ rot_x(-7.7), 30, (560, 180, 800, 319)),
}


def draw(kzb, obj_dir, screen):
    base, lights, turn, scale, eye, cam, fov, crop = SCREENS[screen]
    sc = rc.Scene(kzb)
    sc.lights = [(kzb.prop(base + n, rc.P_SRT)[7:10], kzb.prop(base + n, rc.P_LIGHT_COLOR)[:3],
                  float(kzb.prop(base + n, rc.P_LIGHT_ATT)[0])) for n in lights]
    P, N, UV, M = rc.load_car(obj_dir, sc.dy)
    T = rot_y(turn)
    car = ((P * scale) @ T.T).astype(np.float32), (N @ T.T).astype(np.float32), UV, M
    look_at, rc.look_at = rc.look_at, lambda e, t: cam.T
    try:
        im = rc.render(sc, car, eye, eye, 3200, 1920, fov)
    finally:
        rc.look_at = look_at
    im = Image.fromarray((im * 255 + 0.5).astype(np.uint8)).crop([4 * v for v in crop])
    return im.resize((W, H), Image.LANCZOS)


def main_menu(path):
    off = PICTURES['MAINWIZARD_AU492.kzb'][0][0]
    b = open(path, 'rb').read()
    pic = Image.open(io.BytesIO(b[off:b.index(b'IEND', off) + 8])).convert('RGBA')
    pic = pic.resize((700, 366), Image.LANCZOS)
    im = Image.new('RGB', (W, H), (34, 34, 38))
    im.paste(pic, ((W - 700) // 2, (H - 366) // 2), pic)
    return im


def main():
    obj_dir, out = sys.argv[1:3]
    bar, rows = 30, ['Main menu'] + list(SCREENS)
    sheet = Image.new('RGB', (2 * W, len(rows) * (H + bar)), (8, 8, 9))
    d = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 19)
    except OSError:
        font = ImageFont.load_default()
    for c, (kind, title) in enumerate((('orig', 'Stock'), ('mod', 'Modified'))):
        kzb = rc.Kzb(os.path.join(FILES, 'dir_AU492.json'), os.path.join(FILES, 'CARMENU_AU492.%s.kzb' % kind))
        for r, name in enumerate(rows):
            im = main_menu(os.path.join(FILES, 'MAINWIZARD_AU492.%s.kzb' % kind)) if r == 0 else draw(kzb, obj_dir, name)
            sheet.paste(im, (c * W, r * (H + bar) + bar))
            d.text((c * W + 10, r * (H + bar) + 5), '%s · %s' % (title, name), fill=(220, 220, 225), font=font)
    sheet.save(out)


if __name__ == '__main__':
    main()
