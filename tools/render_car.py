#!/usr/bin/env python3
"""Preview renderer for the B9 car-menu meshes (OBJ from kzb_extract.py).

Painter's algorithm with PIL, flat shading, 2x supersampling. Not the MMI's shader:
only for judging colours and ride height.

usage: render_car.py OBJ_DIR OUT.png
"""
import glob
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

# kzb material index (1-based into the directory) -> material name
MAT = {335: 'alu', 336: 'paint', 337: 'plastic', 338: 'plastic_dark', 339: 'rearlights',
       340: 'rim', 341: 'rubber', 344: 'glass', 345: 'headlight_glass'}

STOCK = {
    'paint': ((0.80, 0.80, 0.81), 0.35), 'alu': ((0.78, 0.78, 0.80), 0.6),
    'plastic': ((0.22, 0.22, 0.23), 0.1), 'plastic_dark': ((0.10, 0.10, 0.11), 0.1),
    'rearlights': ((0.55, 0.05, 0.06), 0.4), 'rim': ((0.72, 0.72, 0.74), 0.6),
    'rubber': ((0.07, 0.07, 0.07), 0.05), 'glass': ((0.10, 0.12, 0.14), 0.5),
    'headlight_glass': ((0.55, 0.58, 0.62), 0.6),
}
BLACK = dict(STOCK)
BLACK.update({
    'paint': ((0.035, 0.035, 0.04), 0.55),        # gloss black
    'alu': ((0.03, 0.03, 0.035), 0.5),            # black window trim / roof rails / grille frame
    'plastic': ((0.10, 0.10, 0.11), 0.1),
    'plastic_dark': ((0.04, 0.04, 0.045), 0.1),
    'rearlights': ((0.30, 0.03, 0.04), 0.4),      # smoked
})

LOWER = 0.136   # model units, about 9 cm (car is ~0.66 m per unit)


def load_obj(path):
    v, faces, cur = [], [], None
    for line in open(path):
        if line.startswith('v '):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g mat_'):
            cur = int(line.split('_')[1])
        elif line.startswith('f '):
            idx = [int(t.split('/')[0]) - 1 for t in line.split()[1:4]]
            faces.append((idx, cur))
    v = np.array(v, np.float32)
    tri = np.array([f[0] for f in faces], np.int64)
    mats = np.array([f[1] for f in faces], np.int64)
    return v, tri, mats


def load_car(obj_dir, lowered):
    parts = []
    for path in sorted(glob.glob(os.path.join(obj_dir, '*.obj'))):
        name = os.path.basename(path)
        if not re.search(r'AU492_(Exterior|Glas|Tires)', name):
            continue
        v, tri, mats = load_obj(path)
        if lowered and 'Tires' not in name:
            v = v.copy()
            v[:, 1] -= LOWER
        parts.append((v[tri], mats))
    tris = np.concatenate([p[0] for p in parts])
    mats = np.concatenate([p[1] for p in parts])
    return tris, mats


def look_at(eye, target):
    f = target - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    return np.stack([r, u, -f]), eye


def render(tris, mats, colors, eye, target, size, fov=24.0):
    W, H = size
    R, e = look_at(np.array(eye, np.float32), np.array(target, np.float32))
    cam = (tris - e) @ R.T                                   # (n,3,3)
    z = -cam[..., 2]
    f = (H / 2) / np.tan(np.radians(fov / 2))
    sx = W / 2 + f * cam[..., 0] / z
    sy = H / 2 - f * cam[..., 1] / z
    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    view = e - tris.mean(1)
    view /= np.linalg.norm(view, axis=1, keepdims=True)
    n = np.where((n * view).sum(1, keepdims=True) < 0, -n, n)   # two-sided
    light = np.array([-0.4, 0.8, 0.45])
    light /= np.linalg.norm(light)
    diff = np.clip(n @ light, 0, 1)
    half = light + view
    half /= np.linalg.norm(half, axis=1, keepdims=True)
    spec = np.clip((n * half).sum(1), 0, 1) ** 40
    sky = np.clip(n[:, 1], 0, 1)                              # cheap environment reflection
    order = np.argsort(-z.mean(1))

    img = Image.new('RGB', (W, H), (34, 36, 40))
    d = ImageDraw.Draw(img)
    # soft contact shadow: the car's footprint on the ground plane y = 0
    for k, (grow, shade) in enumerate(((0.55, 28), (0.35, 22), (0.15, 15), (0.0, 10))):
        t = np.linspace(0, 2 * np.pi, 64)
        ring = np.stack([np.cos(t) * (3.6 + grow), np.zeros_like(t), np.sin(t) * (1.45 + grow)], 1)
        rc = (ring - e) @ R.T
        rz = -rc[:, 2]
        pts = list(zip(W / 2 + f * rc[:, 0] / rz, H / 2 - f * rc[:, 1] / rz))
        d.polygon(pts, fill=(shade, shade, shade + 2))
    for i in order:
        if (z[i] <= 0.05).any():
            continue
        name = MAT.get(int(mats[i]))
        if name is None:
            continue
        base, gloss = colors[name]
        c = np.array(base) * (0.28 + 0.72 * diff[i]) + gloss * (0.55 * spec[i] + 0.22 * sky[i] ** 2)
        c = tuple(int(x) for x in np.clip(c * 255, 0, 255))
        d.polygon([(sx[i, k], sy[i, k]) for k in range(3)], fill=c)
    return img


def main():
    obj_dir, out = sys.argv[1], sys.argv[2]
    S = 2
    size = (760 * S, 380 * S)
    views = [
        ('3/4 front', (-8.0, 2.3, 5.8), (0.2, 0.8, 0.0)),
        ('side', (0.0, 0.75, 10.2), (0.0, 0.75, 0.0)),
    ]
    cars = [('Stock', load_car(obj_dir, False), STOCK),
            ('Lowered ~9 cm, black paint and trim, stock rims', load_car(obj_dir, True), BLACK)]
    sheet = Image.new('RGB', (size[0] * 2 // S, size[1] * 2 // S + 2 * 26), (8, 8, 9))
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 18)
    except OSError:
        font = ImageFont.load_default()
    d = ImageDraw.Draw(sheet)
    for col, (title, (tris, mats), colors) in enumerate(cars):
        for row, (vname, eye, target) in enumerate(views):
            img = render(tris, mats, colors, eye, target, size)
            img = img.resize((size[0] // S, size[1] // S), Image.LANCZOS)
            x = col * size[0] // S
            y = row * (size[1] // S + 26) + 26
            sheet.paste(img, (x, y))
            d.text((x + 10, y - 22), '%s · %s' % (title, vname), fill=(220, 220, 225), font=font)
    sheet.save(out)
    print('wrote', out, sheet.size)


if __name__ == '__main__':
    main()
