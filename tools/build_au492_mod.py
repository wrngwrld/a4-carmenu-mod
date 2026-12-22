#!/usr/bin/env python3
"""Build a modified CARMENU_AU492.kzb (A4 Avant car menu): black paint and trim, lowered body.

In-place edits only: the file keeps its size and directory. Changes are floats inside existing property
records, found by (property id, record length) inside a named directory entry, and PNGs replaced by ones
of the same format and byte length.

The headlights (with their LED strips) are painted in the same texture and use the same material as the
paint, so the material stays neutral and the paint is in the *texture*. The same as web/js/build.js does
with its DEFAULTS (tests/test_web_build.mjs compares them).

usage: build_au492_mod.py DIR_JSON IN.kzb OUT.kzb          (needs numpy and Pillow)
"""
import io
import json
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from build_images_mod import encode

LOWER = 0.136          # mesh units (~0.66 m per unit) = about 9 cm

# property ids in this file (car_cubeMapShader materials)
DIFFUSE, AMBIENT, CUBEMAP, SPECULAR, SPEC_EXP = 0x728, 0x20, 0x72F, 0x733, 0x734
GLASS_OPACITY = 0x729     # GlassShader BlendIntensity
# node transform: 0x6B2 = [?, sx, sy, sz, rx, ry, rz, tx, ty, tz]; 0x6BB = translation y field
SRT, TRANS_Y = 0x6B2, 0x6BB

GLOSS = 0.4            # DEFAULTS.gloss
MATERIALS = {
    # material: {property: rgb or float}
    # paint + headlights: neutral, reflections by the gloss
    'B9_CarPaintMaterial': {AMBIENT: (0.48, 0.48, 0.48), DIFFUSE: (0.75, 0.75, 0.77),
                            CUBEMAP: tuple(v * (GLOSS / 0.55) for v in (0.6, 0.6, 0.62))},
    # rings, badges, grille frame, window trim, roof rails: gloss black (black optic); stock: full reflection
    'B9_Alu': {DIFFUSE: (0.05, 0.05, 0.055), AMBIENT: (0.04, 0.04, 0.045),
               SPECULAR: (0.45, 0.45, 0.45), SPEC_EXP: 40.0, CUBEMAP: (0.22, 0.22, 0.23)},
    # rims: gunmetal, the spoke faces stay polished (texture); stock reflects at full strength
    'B9_rim': {DIFFUSE: (0.85, 0.85, 0.87), AMBIENT: (0.3, 0.3, 0.31), CUBEMAP: (0.18, 0.18, 0.19)},
    'B9_Plastic': {DIFFUSE: (0.06, 0.06, 0.065), CUBEMAP: (0.35, 0.35, 0.35)},
    'B9_Plastic_darker': {DIFFUSE: (0.03, 0.03, 0.034), CUBEMAP: (0.35, 0.35, 0.35)},
    'B9_RearLights': {DIFFUSE: (1.4, 1.4, 1.4), AMBIENT: (0.6, 0.6, 0.6)},
    'GlassShader/Glass_New': {GLASS_OPACITY: 0.82},      # stock 0.6: the interior shone through
}
IMAGES = '/Resource Files/Images/'
MAT_PAINT, MAT_ALU, MAT_REAR, MAT_RIM = 336, 335, 339, 340                            # material numbers in the meshes
PAINT = 0.03                                             # black: a trace of the panels' shading stays
# parts of the paint texture that stay as they are (x, y in 1/1500 of the atlas): headlight, headlight seen
# from above, mirror lamps
KEEP = [(795, 1025, 1288, 1230), (1362, 1186, 1500, 1234), (1208, 1246, 1310, 1308)]
GRILLE_FRAME = (495, 995, 812, 1280)
ROOF_RAILS = (1208, 1246, 1310, 1290)                   # small silver tile
LOWERED_NODES = [
    '/Prefabs/AU492/b9/Au492/Exterior', '/Prefabs/AU492/b9/Au492/Glas',
    '/Prefabs/AU492/b9/Au492/Interior',
    '/Prefabs/AU492_RHD/b9/Au492/Exterior', '/Prefabs/AU492_RHD/b9/Au492/Glas',
    '/Prefabs/AU492_RHD/b9/Au492/Interior',
]


def find_record(buf, start, end, pid):
    """offset of the values of property `pid` inside [start, end), exactly one match"""
    hits = []
    o = start
    while o + 16 <= end:
        L, p, typ, z = struct.unpack_from('<IIII', buf, o)
        if p == pid and typ == 2 and z == 0 and 16 < L <= 0x80 and o + L <= end:
            hits.append((o + 16, L - 16))
        o += 1
    if len(hits) != 1:
        raise SystemExit('property %#x: %d matches in [%#x,%#x)' % (pid, len(hits), start, end))
    return hits[0]


TYPE_SIZE = {6: 2, 7: 4, 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4}
TYPE_NP = {6: '<f2', 7: '<f4', 0: 'i1', 1: 'u1', 2: '<i2', 3: '<u2', 4: '<i4', 5: '<u4'}


def mesh_uv(buf):
    """(uv, [(material, indices)]) of a mesh entry: attribute list, vertices, then one index list per material"""
    for start in range(400):
        n = struct.unpack_from('<I', buf, start)[0]
        if not 1 <= n <= 8:
            continue
        o, attrs = start + 4, []
        try:
            for _ in range(n):
                ln = struct.unpack_from('<H', buf, o)[0]
                name = buf[o + 2:o + 2 + ln]
                if not 3 <= ln <= 200 or not all(32 <= c < 127 for c in name):
                    raise ValueError
                p = o + 2 + ln
                for pad in range(4):
                    sem, typ, cnt = struct.unpack_from('<III', buf, p + pad)
                    if sem <= 12 and typ in TYPE_SIZE and 1 <= cnt <= 4:
                        break
                else:
                    raise ValueError
                attrs.append((sem, typ, cnt))
                o = p + pad + 12
        except (ValueError, struct.error):
            continue
        if attrs[0][0] != 0:
            continue
        dt = np.dtype([('a%d' % i, TYPE_NP[t], (c,)) for i, (_, t, c) in enumerate(attrs)])
        nv = struct.unpack_from('<I', buf, o)[0]
        verts = np.frombuffer(buf, dt, nv, o + 4)
        o += 4 + nv * dt.itemsize
        subs = []
        for _ in range(struct.unpack_from('<I', buf, (o := o + 4) - 4)[0]):
            mat, cnt, width = struct.unpack_from('<III', buf, o)
            subs.append((mat, np.frombuffer(buf, '<u2' if width == 2 else '<u4', cnt, o + 12).astype(int)))
            o += 12 + cnt * width + (cnt * width) % 4
        uv = [i for i, x in enumerate(attrs) if x[0] == 3][0]
        return verts['a%d' % uv].astype(float), subs
    raise SystemExit('mesh not understood')


def uv_mask(uv, subs, mats, size):
    im = Image.new('L', (size, size))
    d = ImageDraw.Draw(im)
    for mat, idx in subs:
        if mat in mats:
            for t in idx.reshape(-1, 3):
                u = uv[t] - np.floor(uv[t].min(0))
                d.polygon([(x * size, (1 - y) * size) for x, y in u], fill=255)
    return im


def box(size, rects):
    im = Image.new('L', (size, size))
    d = ImageDraw.Draw(im)
    for r in rects:
        d.rectangle([v * size / 1500 for v in r], fill=255)
    return np.asarray(im) > 0


def atlas(v, mesh, tires):
    """black body, grille frame and roof rails, gunmetal rims; headlights and the rest untouched"""
    size = v.shape[0]
    uv, subs = mesh_uv(mesh)
    others = np.asarray(uv_mask(uv, subs, {m for m, _ in subs} - {MAT_PAINT, MAT_REAR}, size)) > 0
    # (rear lights: other texture)  Grown by a few pixels: the MMI blends neighbouring pixels at the edges
    paint = np.asarray(uv_mask(uv, subs, {MAT_PAINT}, size).filter(ImageFilter.MaxFilter(7))) > 0
    paint &= ~others & ~box(size, KEEP)
    frame = np.asarray(uv_mask(uv, subs, {MAT_ALU}, size)) > 0
    frame &= box(size, [GRILLE_FRAME])
    frame |= box(size, [ROOF_RAILS])
    tuv, tsubs = mesh_uv(tires)                                   # the rims are in the tyre mesh
    rim = np.asarray(uv_mask(tuv, tsubs, {MAT_RIM}, size).filter(ImageFilter.MaxFilter(5))) > 0
    t = np.clip((v - 0.62) / 0.3, 0, 1)
    gunmetal = v * (0.24 + 0.76 * t * t * (3 - 2 * t))         # dark, only the bright spoke faces stay
    k = (v / 0.34) ** 1.15                                     # Audi's body is about 0.3 bright
    body = PAINT * (0.9 * np.minimum(k, 1) + 0.16 * np.clip(k - 1, 0, 1))
    return np.where(paint, body, np.where(frame, v * 0.12, np.where(rim, gunmetal, v)))


def soft(v):
    """studio light: Audi's, blurred because of the low gloss"""
    sigma = (0.55 - GLOSS) * 90
    r = int(np.ceil(sigma * 3))
    k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * sigma * sigma))
    k /= k.sum()
    for axis in (1, 0):
        pad = [(r, r) if a == axis else (0, 0) for a in (0, 1)]
        v = np.apply_along_axis(lambda row: np.convolve(row, k, 'valid'), axis, np.pad(v, pad, 'edge'))
    return v


def main():
    d = json.load(open(sys.argv[1]))
    buf = bytearray(open(sys.argv[2], 'rb').read())
    orig = bytes(buf)
    by_path = {}
    for f in d['files']:
        by_path.setdefault(f['path'], []).append(f)
    changes = []

    def entry(path):
        fs = [f for p, l in by_path.items() for f in l if p == path or p.endswith('/' + path)]
        if len(fs) != 1:
            raise SystemExit('%s: %d entries' % (path, len(fs)))
        return fs[0]['off'], fs[0]['off'] + fs[0]['size']

    def put(off, values, what):
        old = [struct.unpack_from('<f', buf, off + 4 * i)[0] for i in range(len(values))]
        for i, v in enumerate(values):
            struct.pack_into('<f', buf, off + 4 * i, v)
        changes.append((off, len(values) * 4, what, old, list(values)))

    for mat, props in MATERIALS.items():
        s, e = entry('/Materials/' + (mat if '/' in mat else 'car_cubeMapShader/' + mat))
        for pid, val in props.items():
            off, n = find_record(buf, s, e, pid)
            vals = [val] if isinstance(val, float) else list(val)
            put(off, vals, '%s %#x' % (mat, pid))

    for node in LOWERED_NODES:
        s, e = entry(node)
        off, n = find_record(buf, s, e, SRT)
        srt = struct.unpack_from('<10f', buf, off)
        if [abs(x) for x in srt[1:4]] != [1.0, 1.0, 1.0] or srt[7:10] != (0.0, 0.0, 0.0):
            raise SystemExit('%s: unexpected transform %s' % (node, srt))
        put(off + 8 * 4, [-LOWER], node + ' SRT ty')
        off, n = find_record(buf, s, e, TRANS_Y)
        put(off, [-LOWER], node + ' TranslationY')

    mesh = orig[slice(*entry('/Mesh Data/AU492_Exterior'))]
    tires = orig[slice(*entry('/Mesh Data/AU492_Tires'))]
    for name, fn in (('Car_Tex/AU492_Atlas_BW.png', lambda v: atlas(v, mesh, tires)),
                     ('Cubemap/minus_z.png', soft), ('Cubemap/plus_y.png', soft),
                     ('Cubemap_Window/grau.png', lambda v: v * 0),          # was a flat grey haze on all glass
                     ('Cubemap_Window/plus_y.png', lambda v: v * 0.45)):
        f = by_path[IMAGES + name][0]
        off, n = f['off'] + 4, f['size']
        old = orig[off:off + n]
        if old[:8] != b'\x89PNG\r\n\x1a\n' or old[-8:-4] != b'IEND':
            raise SystemExit('%s: no PNG there' % name)
        im = Image.open(io.BytesIO(old))
        px = np.array(im)
        ch = px if px.ndim == 2 else px[..., 0]
        new = (np.clip(fn(ch.astype(np.float32) / 255), 0, 1) * 255 + 0.5).astype(np.uint8)
        if px.ndim == 2:
            px = new
        else:
            px[..., 0] = new                                           # LA: alpha stays
            if not new.any():
                px[:] = 0                # all zero compresses best; the shaders do not use the alpha
        png = encode(Image.fromarray(px), n)
        if not png or png[:29] != old[:29]:
            raise SystemExit('%s: does not fit into %d bytes' % (name, n))
        buf[off:off + n] = png
        print('%-30s %s %s, %d bytes' % (name, im.size, im.mode, n))

    assert len(buf) == len(orig)
    open(sys.argv[3], 'wb').write(buf)
    diff = sum(1 for a, b in zip(buf, orig) if a != b)
    for off, n, what, old, new in changes:
        print('%#09x %3d  %-48s %s -> %s' % (off, n, what, [round(x, 4) for x in old], new))
    print('changed bytes: %d in %d records; size %d unchanged' % (diff, len(changes), len(buf)))


if __name__ == '__main__':
    main()
