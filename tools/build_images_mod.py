#!/usr/bin/env python3
"""Black (and, in the main menu, lowered) A4 Avant in the pre-rendered pictures of the other MMI screens.

MAINWIZARD (main menu), MEKKA_COMPASS (navigation compass), OPS (parking aid) and ARA (trailer assist)
show PNGs of the car, not the 3D model. Each PNG is replaced by one of exactly the same width, height,
colour type and byte length (the rest is filled with a private, ignorable PNG chunk), so file size,
directory and every other byte stay identical.

usage: build_images_mod.py IN_DIR OUT_DIR      (CARMENU-style names, e.g. MAINWIZARD_AU492.kzb)
needs numpy and Pillow
"""
import io
import os
import struct
import sys
import zlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

LOWER_PX = 9                     # main menu picture
# main menu picture, coordinates at 4x
REAR_WHEEL = [(46, 360), (60, 325), (90, 304), (120, 310), (150, 345), (170, 390), (185, 430), (205, 455),
              (228, 468), (230, 520), (180, 545), (110, 550), (40, 530), (20, 440)]
FRONT_WHEEL = [(605, 490), (640, 445), (690, 432), (730, 455), (760, 510), (780, 580), (795, 620), (806, 645),
               (790, 692), (700, 692), (620, 692), (585, 620), (594, 540)]
# the wheel arches' openings up to the fender's edge: what is dark in there lies behind the wheel
ARCHES = [[(47, 349), (52, 320), (62, 298), (77, 286), (95, 283), (117, 291), (135, 309), (150, 334), (161, 364),
           (172, 392), (181, 426), (190, 454), (120, 470), (60, 420)],
          [(589, 528), (591, 492), (600, 448), (618, 426), (644, 415), (668, 417), (694, 430), (716, 455), (738, 488),
           (756, 524), (767, 560), (774, 596), (782, 616), (700, 640), (610, 600)]]
HEADLIGHTS = [[(805, 410), (1015, 424), (985, 472), (835, 470)], [(1245, 385), (1324, 350), (1324, 420), (1270, 425)]]
RINGS = [(1112, 419), (1250, 411), (1250, 452), (1114, 468)]

# file: [(offset of the PNG, width, height, kind)]
PICTURES = {
    'MAINWIZARD_AU492.kzb': [(0x6A0F2, 331, 173, 'main')],
    'MEKKA_COMPASS_AU492.kzb': [(0x11EA8, 141, 117, 'rear')],
    'OPS_AU492.kzb': [(0x6F9E9, 111, 189, 'top'), (0x8EE7D, 286, 128, 'top'), (0xAB1E4, 102, 227, 'top')],
    'ARA_AU492.kzb': [(0x5E5B7, 1024, 440, 'ara')],
}


def poly(size, polys, scale=1 / 4, blur=0.6):
    k = 4
    m = Image.new('L', (size[0] * k, size[1] * k))
    d = ImageDraw.Draw(m)
    for p in polys:
        d.polygon([(x * scale * k, y * scale * k) for x, y in p], fill=255)
    m = m.resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(m, np.float32)[..., None] / 255


def black(rgb, kind):
    """grey paint -> gloss black: crush the midtones, keep the highlights; red lamps stay red"""
    v = rgb.max(-1, keepdims=True)
    sat = (v - rgb.min(-1, keepdims=True)) / np.maximum(v, 1e-3)
    # darker base, lit highlights, crisp edges: base gain and power, where highlights start and end, highlight, edges
    gain, gamma, lo, hi, shine, edge = {'main': (0.20, 4.0, 0.62, 0.92, 0.27, 0.4),
                                        'rear': (0.18, 3.0, 0.55, 0.85, 0.30, 0.9),
                                        'top': (0.10, 3.0, 0.72, 1.00, 0.20, 0.9),
                                        'ara': (0.25, 3.0, 0.35, 0.75, 0.30, 0.7)}[kind]
    soft = Image.fromarray((v[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))
    soft = np.asarray(soft, np.float32)[..., None] / 255
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    lit = shine * t * t * (3 - 2 * t) + edge * np.clip(v - soft - 0.02, 0, 1)
    paint = (gain * v ** gamma + lit) * np.array([0.97, 0.985, 1.03], np.float32) + 0.06 * np.minimum(v, 0.25)
    red = np.clip((sat - 0.25) / 0.25, 0, 1) * (rgb[..., :1] >= v - 1e-6)
    lamp = 0.75 if kind == 'main' else 1.35             # rear lights glow
    return paint * (1 - red) + lamp * rgb * red


def recolour(im, kind):
    a = np.asarray(im, np.float32) / 255
    rgb, alpha = a[..., :3], a[..., 3:]
    size = im.size
    if kind == 'ara':            # opaque picture: the car sits at the top, the floor must not change
        car = poly(size, [[(285, -5), (735, -5), (722, 60), (706, 100), (660, 122), (530, 130), (490, 130), (365, 120),
                           (318, 95), (300, 50)]], 1, 2)
        a[..., :3] = rgb * (1 - car) + black(rgb, kind) * car
        return a
    if kind != 'main':
        return np.concatenate([black(rgb, kind), alpha], -1)
    rings = poly(size, [RINGS])
    keep = np.maximum(poly(size, HEADLIGHTS), rings * 0.8)
    rgb = rgb * (1 - rings) + rgb ** 1.6 * 0.6 * rings         # black rings: darker, highlights stay
    wheels = poly(size, [REAR_WHEEL, FRONT_WHEEL])
    body = black(rgb, kind) * (1 - keep) + rgb * keep
    ba = alpha * (1 - wheels)                                 # body without wheels, moved down over the wheels
    well = poly(size, ARCHES)
    body, ba, well = (np.concatenate([np.zeros_like(x[:LOWER_PX]), x[:-LOWER_PX]]) for x in (body, ba, well))
    wa = alpha * wheels
    ba = ba * (1 - well * wa)                                 # the wheel covers the arch's inside, the fender the wheel
    oa = ba + wa * (1 - ba)
    out = (body * ba + rgb * wa * (1 - ba)) / np.maximum(oa, 1e-4)
    return np.concatenate([out, oa], -1)


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))


def encode(im, length):
    """PNG of exactly `length` bytes, or None if it does not fit"""
    best = None
    for strategy in (zlib.Z_DEFAULT_STRATEGY, zlib.Z_FILTERED, zlib.Z_RLE):
        f = io.BytesIO()
        im.save(f, 'PNG', compress_level=9, compress_type=strategy)
        b = f.getvalue()
        if best is None or len(b) < len(best):
            best = b
    b = best
    room = length - len(b)
    if room < 0 or 0 < room < 12:
        return None
    return b[:-12] + (chunk(b'paDd', bytes(room - 12)) if room else b'') + b[-12:]


def main():
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    for name, pics in PICTURES.items():
        buf = open(os.path.join(src, name), 'rb').read()
        for off, w, h, kind in pics:
            end = buf.index(b'IEND', off) + 8
            old = buf[off:end]
            # the file directory lists (offset - 4, PNG length), exactly once
            if old[:8] != b'\x89PNG\r\n\x1a\n' or buf.count(struct.pack('>II', off - 4, len(old))) != 1:
                raise SystemExit('%s: no PNG record at %#x' % (name, off))
            im = Image.open(io.BytesIO(old))
            if im.size != (w, h):
                raise SystemExit('%s: unexpected picture %s' % (name, im.size))
            px = (np.clip(recolour(im, kind), 0, 1) * 255 + 0.5).astype(np.uint8)
            was = np.asarray(im)
            for step in (1, 2, 3, 4):                   # coarser steps in the changed pixels only, until it fits
                q = np.where(px != was, px // step * step, px).astype(np.uint8)
                new = encode(Image.fromarray(q), len(old))
                if new:
                    break
            else:
                raise SystemExit('%s %#x: does not fit into %d bytes' % (name, off, len(old)))
            assert len(new) == len(old) and new[:29] == old[:29]        # same header
            Image.open(io.BytesIO(new)).load()
            buf = buf[:off] + new + buf[end:]
            print('%s %#x %dx%d %s: %d bytes, step %d' % (name, off, w, h, im.mode, len(new), step))
        open(os.path.join(dst, name), 'wb').write(buf)


if __name__ == '__main__':
    main()
