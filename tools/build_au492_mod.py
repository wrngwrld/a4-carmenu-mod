#!/usr/bin/env python3
"""Build a modified CARMENU_AU492.kzb (A4 Avant car menu): black paint and trim, lowered body.

In-place edits only: the file keeps its size and directory. Every change is a float inside an
existing property record, found by (property id, record length) inside a named directory entry.

usage: build_au492_mod.py DIR_JSON IN.kzb OUT.kzb
"""
import json
import struct
import sys

LOWER = 0.136          # mesh units (~0.66 m per unit) = about 9 cm

# property ids in this file (car_cubeMapShader materials)
DIFFUSE, AMBIENT, CUBEMAP, SPECULAR, SPEC_EXP = 0x728, 0x20, 0x72F, 0x733, 0x734
GLASS_OPACITY = 0x729     # GlassShader BlendIntensity
# node transform: 0x6B2 = [?, sx, sy, sz, rx, ry, rz, tx, ty, tz]; 0x6BB = translation y field
SRT, TRANS_Y = 0x6B2, 0x6BB

MATERIALS = {
    # material: {property: rgb or float}
    'B9_CarPaintMaterial': {DIFFUSE: (0.02, 0.02, 0.024), AMBIENT: (0.012, 0.012, 0.014),
                            CUBEMAP: (0.32, 0.32, 0.34), SPECULAR: (0.6, 0.6, 0.62)},   # 0.75 looked grey in the car
    'B9_Alu': {DIFFUSE: (0.025, 0.025, 0.028), AMBIENT: (0.01, 0.01, 0.01),
               SPECULAR: (0.2, 0.2, 0.2), SPEC_EXP: 30.0, CUBEMAP: (0.18, 0.18, 0.18)},
    'B9_Plastic': {DIFFUSE: (0.06, 0.06, 0.065)},
    'B9_Plastic_darker': {DIFFUSE: (0.03, 0.03, 0.034)},
    'B9_RearLights': {DIFFUSE: (0.6, 0.6, 0.6)},
    'GlassShader/Glass_New': {GLASS_OPACITY: 0.82},      # stock 0.6: the interior shone through
}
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

    assert len(buf) == len(orig)
    open(sys.argv[3], 'wb').write(buf)
    diff = sum(1 for a, b in zip(buf, orig) if a != b)
    for off, n, what, old, new in changes:
        print('%#09x %3d  %-48s %s -> %s' % (off, n, what, [round(x, 4) for x in old], new))
    print('changed bytes: %d in %d records; size %d unchanged' % (diff, len(changes), len(buf)))


if __name__ == '__main__':
    main()
