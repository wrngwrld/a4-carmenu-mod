#!/usr/bin/env python3
"""The customizer's own wheels (web/data/wheels.json): meshes and textures modelled here from measurements.

    python3 tools/make_wheels.py [PREVIEW_DIR]        needs numpy and Pillow

Units: rim radius = 1; x right, y up as seen from outside; z = 0 at the lip, outwards positive.
The rim's texture in Audi's body texture is a plain front view, so x, y are the texture coordinates too. Steep sides
would smear there: they get one plain spot (walls) or a spot in the middle of an opening (barrel).
No Audi data is used. The hub cap's texture is taken from the user's own file in web/js/wheels.js.
"""
import base64
import io
import json
import os
import sys
from math import cos, pi, sin

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
D = pi / 5                          # half of a spoke's sector
SIZE, PX = 525, 262                 # texture size and pixels per rim radius
UP = (0, 0, 1)
MAX_TRIS, MAX_VERTS = 1315, 2735    # per wheel in AU492_Tires


def win(u, v):
    """opening's frame (v along the axis at +36 degrees, u across) -> spoke's frame"""
    return (v * sin(D) + u * cos(D), v * cos(D) - u * sin(D))


def winl(u, v):
    """the same for the opening at -36 degrees"""
    return (-v * sin(D) + u * cos(D), v * cos(D) + u * sin(D))


def rot(p, a):
    return (p[0] * cos(a) + p[1] * sin(a), -p[0] * sin(a) + p[1] * cos(a), *p[2:])


def polar(r, a):
    return (r * sin(a), r * cos(a))


def area(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def earclip(poly):
    """triangles (index triples) of a simple polygon, best shaped ears first"""
    n = len(poly)
    ix = list(range(n))
    if sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in ix) < 0:
        ix.reverse()
    out = []
    while len(ix) > 3:
        best = None
        for k in range(len(ix)):
            a, b, c = ix[k - 1], ix[k], ix[(k + 1) % len(ix)]
            pa, pb, pc = poly[a], poly[b], poly[c]
            s = area(pa, pb, pc)
            if s <= 1e-9 or any(area(pa, pb, poly[j]) >= -1e-9 and area(pb, pc, poly[j]) >= -1e-9
                                and area(pc, pa, poly[j]) >= -1e-9 for j in ix if j not in (a, b, c)):
                continue
            q = s / max(np.hypot(p[0] - r[0], p[1] - r[1]) for p, r in ((pa, pb), (pb, pc), (pc, pa))) ** 2
            if best is None or q > best[0]:
                best = (q, k, (a, b, c))
        out.append(best[2])
        ix.pop(best[1])
    return out + [tuple(ix)]


class Wheel:
    def __init__(self):
        self.verts, self.tris, self.kinds, self.key = [], [], [], {}

    def add(self, q, group, kind, want, uv=None):
        """one triangle facing `want`; vertices are shared (smooth) within a group"""
        if np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0])) @ np.array(want, float) < 0:
            q, uv = [q[0], q[2], q[1]], uv and [uv[0], uv[2], uv[1]]
        ids = []
        for i, p in enumerate(q):
            t = uv[i] if uv else p[:2]
            k = (*(round(c, 5) for c in (*p, *t)), group)
            if k not in self.key:
                self.key[k] = len(self.verts)
                self.verts.append((*p, *t))
            ids.append(self.key[k])
        a = np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0]))
        if len(set(ids)) == 3 and np.linalg.norm(a) > 1e-7:
            self.tris.append(ids)
            self.kinds.append(kind)

    def barrel(self, rings, half, n=40):
        """the inside of the rim; its texture coordinates stay in the openings (+-half radians around their middle)"""
        def at(r, z, a, ru):
            b = (np.floor(a / (2 * D)) + .5) * 2 * D + ((a / (2 * D)) % 1 - .5) * 2 * half
            return (*polar(r, a), z), polar(ru, b)
        for i in range(n):
            a0, a1 = 2 * pi * i / n, 2 * pi * (i + 1) / n - 1e-9
            want = (*polar(-1, (a0 + a1) / 2), 0)
            for (r0, z0, u0), (r1, z1, u1) in zip(rings, rings[1:]):
                p = [at(r0, z0, a0, u0), at(r0, z0, a1, u0), at(r1, z1, a1, u1), at(r1, z1, a0, u1)]
                for t in ((0, 1, 2), (0, 2, 3)):
                    self.add([p[k][0] for k in t], 200, 'barrel', want, [p[k][1] for k in t])

    def cap(self, r0, z0, r1, z1, ring, n=20):
        a = [2 * pi * i / n for i in range(n + 1)]
        for b, c in zip(a, a[1:]):
            p0, p1, q0, q1 = (*polar(r0, b), z0), (*polar(r0, c), z0), (*polar(r1, b), z1), (*polar(r1, c), z1)
            self.add([(0, 0, z0 + .006), p0, p1], 201, 'cap', UP)
            for t in ([p0, q0, q1], [p0, q1, p1]):
                self.add(t, 202, ring, (*polar(1, (b + c) / 2), .4))

    def bolts(self, at, r, z, n, turn=D):
        for s in range(5):
            x, y = polar(at, 2 * s * D + turn)
            q = [(x + r * sin(2 * pi * k / n), y + r * cos(2 * pi * k / n), z) for k in range(n)]
            for k in range(1, n - 1):
                self.add([q[0], q[k], q[k + 1]], 203, 'bolt', UP)

    def finish(self, name):
        v, t = np.array(self.verts), np.array(self.tris)
        p = v[:, :3]
        n = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        nv = np.zeros_like(p)
        for k in range(3):
            np.add.at(nv, t[:, k], n)
        nv /= np.maximum(np.linalg.norm(nv, axis=1, keepdims=True), 1e-9)
        assert len(t) <= MAX_TRIS and len(v) <= MAX_VERTS, (name, len(t), len(v))
        print(f'{name}: {len(t)} of {MAX_TRIS} triangles, {len(v)} of {MAX_VERTS} vertices')
        self.p, self.uv, self.n, self.t = p, v[:, 3:], nv, t
        self.face = n / np.linalg.norm(n, axis=1, keepdims=True)


# ------------------------------------------------------------------ painting

class Paint:
    """the front view, drawn 4 times as large"""
    SS = 4

    def __init__(self, background):
        n = SIZE * self.SS
        self.R, self.c = PX * self.SS, n / 2
        yy, xx = np.mgrid[0:n, 0:n]
        x, y = (xx - self.c) / self.R, (self.c - yy) / self.R
        self.r, self.th = np.hypot(x, y), np.arctan2(x, y)
        self.a = np.clip(background(self.r, self.th), 0, 255).astype(float)
        self.kind = np.zeros((n, n), np.uint8)

    def pix(self, p):
        return (self.c + p[0] * self.R, self.c - p[1] * self.R)

    def faces(self, w, order, value):
        im, km = Image.fromarray(self.a.astype('uint8')), Image.fromarray(self.kind)
        d, dk = ImageDraw.Draw(im), ImageDraw.Draw(km)
        for i in sorted((i for i, k in enumerate(w.kinds) if k in order), key=lambda i: order.index(w.kinds[i])):
            q = [self.pix(w.uv[j]) for j in w.t[i]]
            d.polygon(q, fill=int(min(1, value(w.kinds[i], w.face[i])) * 255))
            dk.polygon(q, fill=order.index(w.kinds[i]) + 1)
        self.a, self.kind = np.asarray(im).astype(float), np.asarray(km)

    def lines(self, items):
        im = Image.fromarray(np.clip(self.a, 0, 255).astype('uint8'))
        d = ImageDraw.Draw(im)
        for pts, v, width in items:
            for s in range(5):
                d.line([self.pix(rot(p, 2 * D * s)) for p in pts], fill=v, width=width, joint='curve')
        self.a = np.asarray(im).astype(float)

    def discs(self, at, items, turn=D):
        im = Image.fromarray(np.clip(self.a, 0, 255).astype('uint8'))
        d = ImageDraw.Draw(im)
        for s in range(5):
            x, y = self.pix(polar(at, 2 * s * D + turn))
            for r, v in items:
                d.ellipse([x - r * self.R, y - r * self.R, x + r * self.R, y + r * self.R], fill=v)
        self.a = np.asarray(im).astype(float)

    def picture(self, blur):
        im = Image.fromarray(np.clip(self.a, 0, 255).astype('uint8'))
        return im.filter(ImageFilter.GaussianBlur(blur)).resize((SIZE, SIZE), Image.LANCZOS)


def light(n, x, y, z):
    v = np.array([x, y, z])
    return max(0., float(n @ v / np.linalg.norm(v)))


# ------------------------------------------------------------------ five Y-spokes, polished on black

def y_spoke():
    # half outlines (x >= 0): opening, edge of the polished face, pocket at the spoke's end, hole in the pocket
    opening = [win(0, .285), (.105, .295), (.080, .36), (.072, .46), (.066, .53), (.082, .590), win(-.275, .855),
               win(-.24, .905), win(-.12, .935), win(0, .943)]
    edge = [win(0, .146), (.046, .168), (.032, .240), (.027, .33), (.026, .50), (.036, .565), win(-.303, .875),
            win(-.25, .933), win(-.12, .957), win(0, .962)]
    pocket = [(0, .612), (.024, .630), (.232, .878), (.215, .915), (0, .940)]
    hole = [(0, .664), (.022, .680), (.150, .838), (.135, .862), (0, .872)]
    drop = [-.09, -.09, -.08, -.07, -.065, -.055, -.035, -.03, -.02, -.02]

    def z(x, y):
        return float(np.interp(np.hypot(x, y), [0, .15, .35, .62, .9, 1], [-.135, -.135, -.105, -.05, -.012, -.004]))

    half = []

    def strip(a, b, group, kind):
        for i in range(len(a) - 1):
            half.append(([a[i], b[i], b[i + 1]], group, kind))
            half.append(([a[i], b[i + 1], a[i + 1]], group, kind))

    arc = [D * i / 6 for i in range(7)]
    rim = [polar(.985, a) for a in arc]
    face = [(0, 0), (0, .20), (0, .34), (0, .50)] + pocket + rim + edge[::-1]
    for t in earclip(face):
        half.append(([(*face[i], z(*face[i])) for i in t], 0, 'face'))
    low = [(x, y, z(x, y) + d) for (x, y), d in zip(opening, drop)]
    strip([(*p, z(*p)) for p in edge], low, 1, 'black')
    mid, axis, back = np.array(win(0, .70)), np.array([sin(D), cos(D)]), []
    for i, p in enumerate(opening):
        q = np.array(p) + (mid - p) / np.linalg.norm(mid - p) * .012
        if i in (0, len(opening) - 1):
            q = axis * (q @ axis)
        back.append((float(q[0]), float(q[1]), z(*q) - .135 if np.hypot(*q) < .88 else -.10))
    strip(low, back, 2, 'wall')
    strip([(*p, z(*p)) for p in pocket], [(*p, -.115) for p in hole], 3, 'pocket')
    strip([(*p, -.115) for p in hole], [(x * .93, (y - .79) * .93 + .79, -.165) for x, y in hole], 4, 'hole')
    strip([(*p, z(*p)) for p in rim], [(*polar(1, a), -.02) for a in arc], 5, 'lip')

    w = Wheel()
    for s in range(5):
        a, spot = 2 * D * s, polar(.6, D * (2 * s + 1))
        for m in (1, -1):
            for tri, group, kind in half:
                q = [rot((p[0] * m, *p[1:]), a) for p in tri]
                c = np.mean(q, 0)
                if kind in ('face', 'lip', 'black'):
                    want = UP
                elif kind == 'wall':                          # towards the middle of its opening
                    want = (*(np.array(polar(.68, a + m * D)) - c[:2]), 0)
                else:
                    want = (*(np.array(polar(.79, a)) - c[:2]), .1 if kind == 'pocket' else 0)
                w.add(q, group + 10 * s if group in (1, 2, 3, 4) else group, kind, want,
                      [spot] * 3 if kind in ('wall', 'hole') else None)
    w.barrel([(.955, -.10, .925), (.90, -.30, .88), (.875, -.88, .80)], pi / 12)
    w.cap(.098, -.111, .112, -.137, 'ring')
    w.bolts(.215, .036, -.150, 8)
    w.finish('5-Y-spoke')

    p = Paint(lambda r, th: np.where((r > .78) & (r < .96),
                                     24 + 34 * np.exp(-((r - .90) / .03) ** 2) * (.35 + .65 * np.abs(np.cos(th))), 5))
    order = ['black', 'pocket', 'face', 'lip', 'bolt', 'ring', 'cap']
    base = {'face': .84, 'lip': .95, 'black': .055, 'pocket': .98, 'ring': .08, 'cap': .08, 'bolt': .20}

    def value(k, n):
        g = light(n, -.35, .75, .56)
        return base[k] * (1 if k == 'face' else .45 + .75 * g if k in ('pocket', 'lip') else .35 + 1.5 * g)
    p.faces(w, order, value)
    m = (p.kind == 3) | (p.kind == 4)
    p.a[m] *= .84 + .22 * np.cos(2 * (p.th[m] - .5)) + .05 * np.cos(5 * p.th[m])     # turned metal
    near = np.asarray(Image.fromarray((m * 200).astype('uint8')).filter(ImageFilter.GaussianBlur(10))).astype(float)
    p.a += np.clip((p.kind == 1) * (near - 40) / 160, 0, 1) * 45                      # light on the black part's edge
    return w, p.picture(4.4)


# ------------------------------------------------------------------ five rotor blades, matt grey with polished ends

def rotor():
    left = [(-.020, .130), (-.036, .250), (-.048, .420), (-.058, .600), (-.066, .700), (-.085, .775), (-.120, .873), (-.190, .943)]
    left_o = [(-.070, .200), (-.088, .290), (-.095, .440), (-.104, .610), (-.122, .710), (-.155, .785), (-.212, .868), (-.232, .915)]
    right = [(-.020, .130), (.055, .215), (.076, .320), (.097, .420), (.140, .625), (.183, .817), (.230, .937)]
    right_o = [(.085, .190), (.122, .265), (.131, .330), (.138, .440), (.166, .640), (.207, .805), (.246, .905)]
    plate = -.165

    def z(x, y):
        return float(np.interp(np.hypot(x, y), [.13, .25, .5, .82, .97], [-.150, -.105, -.062, -.022, -.004]))

    sector = []

    def strip(a, b, group, kind, want):
        for i in range(len(a) - 1):
            sector.append(([a[i], b[i], b[i + 1]], group, kind, want))
            sector.append(([a[i], b[i + 1], a[i + 1]], group, kind, want))

    def flat(poly, group, kind, h=None):
        for t in earclip(poly):
            sector.append(([(*poly[i], z(*poly[i]) if h is None else h) for i in t], group, kind, UP))

    flat(left[:7] + right[1:6][::-1], 0, 'spoke')
    a_r, a_l = np.arctan2(*right[-1]), np.arctan2(*left[-1])
    arc = [-D + 2 * D * i / 14 for i in range(15)]
    outer = [polar(.987, a) for a in arc]
    flat([polar(.963, -D + (a_l + D) * i / 5) for i in range(5)] + [left[7], left[6], right[5], right[6]]
         + [polar(.963, a_r + (D - a_r) * i / 5) for i in range(1, 6)] + outer[::-1], 1, 'polish')
    strip([(*p, z(*p)) for p in outer], [(*polar(1, a), -.022) for a in arc], 2, 'lip', UP)
    lo = [(x, y, z(x, y) + d) for (x, y), d in zip(left_o, [-.012, -.05, -.05, -.05, -.05, -.05, -.055, -.05])]
    ro = [(x, y, z(x, y) + d) for (x, y), d in zip(right_o, [-.012, -.08, -.085, -.09, -.09, -.09, -.07])]
    strip([(*p, z(*p)) for p in left], lo, 3, 'left', (-1, 0, .6))
    strip([(*p, z(*p)) for p in right], ro, 4, 'right', (1, 0, .6))
    for side, line, group in ((-1, lo[1:], 5), (1, ro[1:], 6)):
        strip(line, [(x + side * .008, y, z(x, y) - .155 if np.hypot(x, y) < .8 else -.115) for x, y, _ in line],
              group, 'wall', (side, 0, 0))
    # the hub's plate with the bolts, and its outer edge
    flat([(0, 0), winl(0, .292), winl(.08, .292), (-.088, .262), (.110, .262), win(-.08, .292), win(0, .292)], 7, 'plate', plate)
    for a, b, out, group in ((winl(0, .292), winl(.08, .292), winl(0, 1), 9), (win(-.08, .292), win(0, .292), win(0, 1), 8)):
        strip([(*a, plate), (*b, plate)], [(p[0] + out[0] * .012, p[1] + out[1] * .012, -.27) for p in (a, b)],
              group, 'edge', (*out, .2))

    w = Wheel()
    for s in range(5):
        a = 2 * D * s
        for q, group, kind, want in sector:
            uv = None
            if kind in ('wall', 'edge'):                      # a plain spot of the barrel, darker towards the back
                front = [p[2] >= plate - 1e-6 if kind == 'edge' else z(p[0], p[1]) - p[2] < .12 for p in q]
                uv = [polar(.875 if f else .80, D + a) for f in front]
            elif kind == 'right':                             # nearly as steep
                uv = [polar(.885 if z(p[0], p[1]) - p[2] < .005 else .86, D + a) for p in q]
            w.add([rot(p, a) for p in q], group if group in (1, 2, 7) else group + 20 * (s + 1), kind, rot(want, a), uv)
    w.barrel([(.975, -.016, .950), (.905, -.20, .90), (.875, -.88, .80)], pi * 14 / 180)
    w.cap(.100, -.128, .113, -.166, 'ring')
    w.bolts(.2, .056, plate + .004, 10)
    w.finish('rotor')

    p = Paint(lambda r, th: np.interp(r, [0, .76, .80, .86, .895, .915, .963, 1], [3, 3, 20, 30, 44, 84, 104, 104])
              * (.78 + .3 * np.cos(th - pi) * (r > .7)))
    order = ['plate', 'left', 'right', 'bolt', 'spoke', 'polish', 'lip', 'ring', 'cap']
    base = {'spoke': .29, 'polish': .80, 'lip': .85, 'left': .30, 'right': .13, 'plate': .30, 'cap': .1, 'ring': .6, 'bolt': .07}
    p.faces(w, order, lambda k, n: base[k] * (1 if k in ('polish', 'spoke', 'plate') else .55 + .95 * light(n, -.45, .62, .64)))
    m = (p.kind == 6) | (p.kind == 7)
    p.a[m] *= .86 + .2 * np.cos(2 * (p.th[m] - .5))
    m = p.kind == 5
    p.a[m] *= .86 + .30 * np.clip((p.r[m] - .15) / .75, 0, 1)
    m = (p.kind == 2) | (p.kind == 3)
    p.a[m] *= np.interp(p.r[m], [.2, .45, .75], [.55, .75, 1.1])
    p.lines([(right[:6], 205, 7), (left[:7], 128, 5), ([left[7], left[6], right[5], right[6]], 40, 6),
             ([win(-.08, .29), win(.08, .29)], 190, 9), ([win(-.08, .29), win(-.075, .2)], 150, 6)])
    p.discs(.2, ((.060, 130), (.053, 12), (.034, 62), (.020, 30)))
    return w, p.picture(3)


# ------------------------------------------------------------------ five pairs: a polished blade that widens to the rim, a grey spoke beside it

def blade():
    """measured on a photo from the side; the bolts sit at the pairs' angles"""
    left = [(.102, .165), (.127, .320), (.158, .500), (.194, .752), (-.063, .936)]                 # the blade's edges
    right = [(.142, .152), (.180, .320), (.218, .500), (.260, .720), (.300, .913)]
    grey_l = [(-.140, .205), (-.130, .304), (-.130, .450), (-.138, .680), (-.158, .905)]           # the grey spoke's
    grey_r = [(-.040, .250), (-.036, .385), (-.046, .560), (-.060, .760), (-.074, .915)]
    plate, low = -.170, -.052

    def z(x, y):
        return float(np.interp(np.hypot(x, y), [.15, .30, .55, .82, .97], [-.142, -.104, -.058, -.022, -.004]))

    sector = []

    def strip(a, b, group, kind, want):
        for i in range(len(a) - 1):
            sector.append(([a[i], b[i], b[i + 1]], group, kind, want))
            sector.append(([a[i], b[i + 1], a[i + 1]], group, kind, want))

    def flat(poly, group, kind, h):
        for t in earclip(poly):
            sector.append(([(*poly[i], h(*poly[i])) for i in t], group, kind, UP))

    flat(left + right[::-1], 0, 'polish', z)
    a_l, a_r = np.arctan2(*left[-1]), np.arctan2(*right[-1])
    arc = [-D + 2 * D * i / 14 for i in range(15)]
    outer = [polar(.985, a) for a in arc]
    flat([polar(.955, -D + (a_l + D) * i / 4) for i in range(4)] + [left[-1], right[-1]]
         + [polar(.955, a_r + (D - a_r) * i / 5) for i in range(1, 6)] + outer[::-1], 1, 'polish', z)
    strip([(*p, z(*p)) for p in outer], [(*polar(1, a), -.022) for a in arc], 2, 'lip', UP)
    # the blade's sides: a grey bevel towards the narrow opening, steep towards the wide one
    bevel = [(.062, .176), (.086, .330), (.118, .508), (.151, .734), (-.066, .893)]
    lo = [(x, y, z(x, y) - .040) for x, y in bevel]
    strip([(*p, z(*p)) for p in left], lo, 3, 'bevel', (-.5, -.3, .8))
    strip(lo, [(x - .006, y - .004, z(x, y) - .16) for x, y in bevel], 5, 'wall', (-1, -.4, 0))
    strip([(*p, z(*p)) for p in right], [(x + .010, y, z(x, y) - .17) for x, y in right], 4, 'wall', (1, 0, 0))
    # the grey spoke, deeper than the blade
    def zg(x, y):
        return z(x, y) + low * float(np.interp(np.hypot(x, y), [.2, .4, .9, .96], [.6, 1, .8, .5]))
    flat(grey_l + grey_r[::-1], 6, 'grey', zg)
    strip([(*p, zg(*p)) for p in grey_l], [(x - .010, y, zg(x, y) - .13) for x, y in grey_l], 7, 'wall', (-1, 0, 0))
    strip([(*p, zg(*p)) for p in grey_r], [(x + .006, y, zg(x, y) - .13) for x, y in grey_r], 8, 'wall', (1, 0, 0))
    hub = [polar(.292, -D + 2 * D * i / 4) for i in range(5)]
    flat([(0, 0)] + hub, 9, 'plate', lambda x, y: plate)
    strip([(*p, plate) for p in hub], [(p[0] * 1.03, p[1] * 1.03, -.27) for p in hub], 10, 'wall', (0, 1, .1))

    w = Wheel()
    for s in range(5):
        a = 2 * D * s
        for q, group, kind, want in sector:
            uv = None
            if kind == 'wall':                                # a plain spot of the barrel, darker towards the back
                top = max(p[2] for p in q)
                uv = [polar(.875 if p[2] > top - .06 else .80, D + a) for p in q]
            w.add([rot(p, a) for p in q], group if group in (1, 2, 9) else group + 20 * (s + 1), kind, rot(want, a), uv)
    w.barrel([(.972, -.016, .945), (.905, -.20, .90), (.875, -.88, .80)], pi * 14 / 180)
    w.cap(.112, -.118, .126, -.170, 'ring')
    w.bolts(.232, .046, plate + .006, 10, 0)
    w.finish('blade')

    p = Paint(lambda r, th: np.interp(r, [0, .76, .80, .86, .895, .915, .955, 1], [3, 3, 16, 28, 44, 62, 70, 70])
              * (.75 + .35 * np.cos(th - pi) * (r > .7)))
    order = ['plate', 'grey', 'bevel', 'bolt', 'polish', 'lip', 'ring', 'cap']
    base = {'polish': .78, 'lip': .86, 'grey': .25, 'bevel': .15, 'plate': .17, 'cap': .08, 'ring': .62, 'bolt': .05}
    p.faces(w, order, lambda k, n: base[k] * (1 if k in ('polish', 'plate', 'grey') else .55 + .95 * light(n, -.45, .62, .64)))
    m = (p.kind == 5) | (p.kind == 6)
    p.a[m] *= .88 + .18 * np.cos(2 * (p.th[m] - .5))          # turned metal
    m = p.kind == 2
    p.a[m] *= .75 + .40 * np.clip((p.r[m] - .2) / .7, 0, 1)
    p.lines([(bevel, 112, 5), (grey_l[1:], 92, 5), (grey_r[1:], 74, 4), (right, 40, 5), (left, 48, 4)])
    p.discs(.232, ((.066, 62), (.057, 9), (.036, 34), (.020, 14)), 0)
    return w, p.picture(3)


# ------------------------------------------------------------------ five arms that fork twice, matt silver

def fork():
    """half an arm (x >= 0, the arm's axis up), read from the averaged front view of a photo; the bolts sit between the arms"""
    # openings (o) and the face's edges beside them (e): on the arm's axis, between its two forks, between two arms
    o1 = [(0, .332), (.036, .335), (.092, .420), (.102, .500), (.105, .935)]
    e1 = [(0, .262), (.060, .276), (.124, .386), (.133, .470), (.126, .946)]                # narrow: the spokes come to a ridge
    o2 = [(.160, .930), (.173, .780), (.202, .586), (.226, .572), (.365, .715), (.468, .822)]
    e2 = [(.146, .942), (.155, .780), (.170, .560), (.205, .522), (.380, .709), (.4805, .815)]
    o3 = [polar(.338, D), (.180, .287), (.170, .315), (.200, .375), (.300, .530), (.410, .690), (.507, .797)]
    e3 = [(.052, .150), (.060, .190), (.096, .250), (.172, .396), (.273, .547), (.395, .696), (.4945, .804)]
    plate = -.165

    def z(x, y):
        return float(np.interp(np.hypot(x, y), [0, .2, .35, .6, .9, 1], [-.105, -.100, -.078, -.046, -.014, -.004]))

    half = []

    def strip(a, b, group, kind):
        for i in range(len(a) - 1):
            half.append(([a[i], b[i], b[i + 1]], group, kind))
            half.append(([a[i], b[i + 1], a[i + 1]], group, kind))

    def flat(poly, group, kind, h):
        for t in earclip(poly):
            half.append(([(*poly[i], h(*poly[i])) for i in t], group, kind))

    flat([(0, 0), polar(.14, D)] + e3 + e2[::-1] + e1[::-1], 0, 'face', z)
    inner = [polar(.950, 0), e1[-1], e2[0], polar(.950, .36), e2[-1], e3[-1], polar(.950, D)]
    outer = [polar(.985, D * i / 6) for i in range(7)]
    flat(inner + outer[::-1], 0, 'face', z)
    strip([(*p, z(*p)) for p in outer], [(*polar(1, D * i / 6), -.022) for i in range(7)], 5, 'lip')
    sides = []
    for group, e, o, drop in ((1, e1, o1, .070), (2, e2, o2, .070), (3, e3[2:], o3[2:], .080)):
        low = [(*p, z(*p) - drop * (1 if np.hypot(*p) < .9 else .4)) for p in o]
        strip([(*p, z(*p)) for p in e], low, group, 'side')
        sides.append((group, low))
    for group, low in sides:
        strip(low, [(x, y, h - .13 if np.hypot(x, y) < .88 else -.10) for x, y, h in low], group + 5, 'wall')
    # the bolts' pocket, down to the opening between two arms
    flat([polar(.14, D)] + e3[:3] + [o3[2], o3[1], o3[0]], 4, 'plate', lambda x, y: plate)

    w = Wheel()
    for s in range(5):
        a, spot = 2 * D * s, polar(.60, D * (2 * s + 1))
        for m in (1, -1):
            middle = {1: polar(.60, a), 2: rot((.225 * m, .74), a), 3: polar(.60, a + m * D)}
            for tri, group, kind in half:
                q = [rot((p[0] * m, *p[1:]), a) for p in tri]
                c = np.mean(q, 0)
                want = UP
                if kind in ('side', 'wall'):                  # towards the middle of its opening
                    to = np.array(middle[group if kind == 'side' else group - 5]) - c[:2]
                    want = (*(to / np.linalg.norm(to)), .5 if kind == 'side' else 0)
                w.add(q, group if group in (0, 4, 5) else group + 10 * (2 * s + (m > 0) + 1), kind, want, [spot] * 3 if kind == 'wall' else None)
    w.barrel([(.955, -.05, .905), (.895, -.25, .87), (.870, -.88, .80)], pi * 4.5 / 180, 30)
    w.cap(.112, -.088, .128, -.104, 'ring', 14)
    w.bolts(.204, .044, plate + .006, 8)
    w.finish('fork')

    p = Paint(lambda r, th: np.interp(r, [0, .70, .80, .84, .90, .94, 1], [14, 14, 40, 66, 92, 118, 130]) * (.86 + .2 * np.cos(th - .5)))
    order = ['plate', 'side', 'bolt', 'face', 'lip', 'ring', 'cap']
    base = {'face': .84, 'lip': .84, 'side': .50, 'plate': .34, 'cap': .1, 'ring': .30, 'bolt': .07}
    p.faces(w, order, lambda k, n: base[k] * (1 if k in ('face', 'plate') else .30 + 1.15 * light(n, -.45, .62, .64)))
    m = (p.kind == 4) | (p.kind == 5)
    p.a[m] *= .93 + .10 * np.cos(p.th[m] + .6)                # matt: hardly any play of light
    edges = []
    for m in (1, -1):
        for e, v in ((e1, 240), (e2, 240), (e3[2:], 232)):
            edges.append(([(x * m, y) for x, y in e], v, 5))
    p.lines(edges)
    p.discs(.204, ((.064, 70), (.055, 12), (.034, 60), (.020, 18)))
    return w, p.picture(3)


def main():
    out = {'size': SIZE, 'px': PX}
    for key, make in (('yspoke', y_spoke), ('rotor', rotor), ('blade', blade), ('fork', fork)):
        w, im = make()
        f = io.BytesIO()
        im.save(f, 'PNG', optimize=True)
        out[key] = {'p': w.p.round(4).ravel().tolist(), 'n': w.n.round(3).ravel().tolist(),
                    'uv': w.uv.round(4).ravel().tolist(), 't': w.t.ravel().tolist(),
                    'png': base64.b64encode(f.getvalue()).decode()}
        if len(sys.argv) > 1:
            im.save(os.path.join(sys.argv[1], key + '.png'))
    path = os.path.join(HERE, '..', 'web', 'data', 'wheels.json')
    with open(path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
        f.write('\n')
    print('written', os.path.normpath(path), os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
