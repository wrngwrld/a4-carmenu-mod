#!/usr/bin/env python3
"""Preview of the A4 Avant (AU492) car menu model, stock against modified, with the MMI's own data.

Everything except the camera comes from the .kzb files:
  - material values (Ambient, Diffuse, Specular, SpecularExponent, CubemapColor, glass BlendIntensity)
  - textures (AU492 atlas BW/RGB, studio cubemap, window cubemap, car shadow)
  - the two point lights of the car menu scene
  - the ride height (TranslationY of the Exterior node)
Shading is a per-pixel port of car_cubeMapShader, GlassShader and car_surfaceShader from the file.
Not the MMI pixel for pixel (no FXAA pass, camera chosen here, cubemap face layout and glass blending
inferred), but colours and proportions follow the files.

usage: render_car.py DIR_JSON OBJ_DIR STOCK.kzb MOD.kzb OUT.png
  DIR_JSON  directory of CARMENU_AU492.kzb (files/dir_AU492.json)
  OBJ_DIR   meshes as OBJ (Toprr's kzb_extract.py on CARMENU_AU492.kzb)
needs numpy and Pillow
"""
import glob
import io
import json
import os
import re
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

# directory index (1-based) of the materials the meshes use
MATS = {335: 'B9_Alu', 336: 'B9_CarPaintMaterial', 337: 'B9_Plastic', 338: 'B9_Plastic_darker',
        339: 'B9_RearLights', 340: 'B9_rim', 341: 'B9_Rubber', 344: 'Glass_New',
        345: 'Scheinwerfer_Glass', 298: 'InteriorBW', 299: 'InteriorRGB'}
GLASS = {344, 345}
UNLIT = {298: 'bw', 299: 'rgb'}
P_AMBIENT, P_DIFFUSE, P_CUBE, P_SPEC, P_SPECEXP = 0x728, 0x72F, 0x20, 0x733, 0x734
P_BLEND, P_LC0, P_LC1 = 0x729, 0x98, 0x99
P_LIGHT_COLOR, P_LIGHT_ATT, P_SRT, P_TY = 0x714, 0x715, 0x6B2, 0x6BB
MESHES = r'AU492_(Exterior|Glas|Interior|Tires)'


# ---------------------------------------------------------------- reading the .kzb

class Kzb:
    def __init__(self, dir_json, path):
        self.raw = open(path, 'rb').read()
        self.files = json.load(open(dir_json))['files']

    def entry(self, path):
        f = [f for f in self.files if f['path'] == path]
        if len(f) != 1:
            raise SystemExit('%s: %d entries' % (path, len(f)))
        return self.raw[f[0]['off']:f[0]['off'] + f[0]['size']]

    def prop(self, path, pid):
        b = self.entry(path)
        for o in range(len(b) - 16):
            L, p, typ, z = struct.unpack_from('<IIII', b, o)
            if p == pid and typ == 2 and z == 0 and 16 < L <= 0x80 and o + L <= len(b):
                return np.array(struct.unpack_from('<%df' % ((L - 16) // 4), b, o + 16), np.float32)
        raise SystemExit('%s: no property %#x' % (path, pid))

    def image(self, path, mode='L'):
        b = self.entry('/Resource Files/Images/' + path)
        im = Image.open(io.BytesIO(b[b.index(b'\x89PNG'):])).convert(mode)
        return np.asarray(im, np.float32) / 255.0

    def material(self, name):
        sh = 'GlassShader' if name in ('Glass_New', 'Scheinwerfer_Glass') else 'car_cubeMapShader'
        p = '/Materials/%s/%s' % (sh, name)
        m = {k: self.prop(p, pid)[:3] for k, pid in
             (('diffuse', P_DIFFUSE), ('ambient', P_AMBIENT), ('cube', P_CUBE), ('spec', P_SPEC))}
        m['exp'] = float(self.prop(p, P_SPECEXP)[0])
        if sh == 'GlassShader':
            m['blend'] = float(self.prop(p, P_BLEND)[0])
            m['lc'] = (float(self.prop(p, P_LC0)[0]), float(self.prop(p, P_LC1)[0]))
        return m

    def lights(self):
        out = []
        for n in ('Point Light_1', 'Point Light_2'):
            p = '/Scenes/B9/CarmenueObjects/' + n
            out.append((self.prop(p, P_SRT)[7:10], self.prop(p, P_LIGHT_COLOR)[:3],
                        float(self.prop(p, P_LIGHT_ATT)[0])))
        return out

    def ride_height(self):
        return float(self.prop('/Prefabs/AU492/b9/Au492/Exterior', P_TY)[0])


class Scene:
    """Everything the shaders need from one .kzb."""

    def __init__(self, kzb):
        self.mat = {i: kzb.material(n) for i, n in MATS.items() if i not in UNLIT}
        self.lights = kzb.lights()
        self.dy = kzb.ride_height()
        self.atlas = {'bw': np.repeat(kzb.image('Car_Tex/AU492_Atlas_BW.png')[..., None], 3, 2),
                      'rgb': kzb.image('Car_Tex/AU492_Atlas_RGB.png', 'RGB')}
        side, up, down = (kzb.image('Cubemap/%s.png' % n) for n in ('minus_z', 'plus_y', 'minus_y'))
        # Car_Cube_Map references (slots +x -x +y -y +z -z): plus_y, minus_y, minus_y, minus_y in slots 2-5;
        # slots 0-1 are not plain references, the gradient (minus_z.png) is assumed there
        self.cube = [side, side, up, down, down, down]
        wup, wside = kzb.image('Cubemap_Window/plus_y.png'), kzb.image('Cubemap_Window/grau.png')
        self.cube_window = [wside, wside, wup, wside, wside, wside]
        self.shadow = kzb.image('Car_Tex/Schatten.png')


# ---------------------------------------------------------------- meshes

def load_obj(path):
    v, vt, vn, faces = [], [], [], []
    cur = None
    for line in open(path):
        t = line.split()
        if not t:
            continue
        if t[0] == 'v':
            v.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt':
            vt.append([float(x) for x in t[1:3]])
        elif t[0] == 'vn':
            vn.append([float(x) for x in t[1:4]])
        elif t[0] == 'g' and t[1].startswith('mat_'):
            cur = int(t[1].split('_')[1])
        elif t[0] == 'f':
            faces.append([int(s.split('/')[0]) - 1 for s in t[1:4]] + [cur])
    f = np.array(faces, np.int64)
    v = np.array(v, np.float32)
    vt = np.array(vt, np.float32) if vt else np.zeros((len(v), 2), np.float32)
    vn = np.array(vn, np.float32) if vn else np.zeros_like(v)
    return v[f[:, :3]], vn[f[:, :3]], vt[f[:, :3]], f[:, 3]


def load_car(obj_dir, dy):
    parts = []
    for path in sorted(glob.glob(os.path.join(obj_dir, '*.obj'))):
        if not re.search(MESHES, os.path.basename(path)):
            continue
        p, n, uv, m = load_obj(path)
        if 'Tires' not in path:
            p = p.copy()
            p[..., 1] += dy
        parts.append((p, n, uv, m))
    return [np.concatenate([q[i] for q in parts]) for i in range(4)]


# ---------------------------------------------------------------- rasteriser

def look_at(eye, target):
    f = target - eye
    f = f / np.linalg.norm(f)
    r = np.cross(f, [0.0, 1.0, 0.0])
    r /= np.linalg.norm(r)
    return np.stack([r, np.cross(r, f), -f]).astype(np.float32)


def rasterise(P, eye, R, W, H, fov, keep):
    """z-buffer: per pixel the nearest triangle (index) and its perspective-correct barycentrics."""
    cam = (P - eye) @ R.T
    z = -cam[..., 2]
    f = (H / 2) / np.tan(np.radians(fov / 2))
    sx = W / 2 + f * cam[..., 0] / z
    sy = H / 2 - f * cam[..., 1] / z
    depth = np.full((H, W), np.inf, np.float32)
    tri = np.full((H, W), -1, np.int64)
    bary = np.zeros((H, W, 3), np.float32)
    for i in np.nonzero(keep & (z > 0.05).all(1))[0]:
        x, y, w = sx[i], sy[i], z[i]
        x0, x1 = max(int(x.min()), 0), min(int(x.max()) + 1, W - 1)
        y0, y1 = max(int(y.min()), 0), min(int(y.max()) + 1, H - 1)
        if x0 > x1 or y0 > y1:
            continue
        area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
        if abs(area) < 1e-9:
            continue
        px, py = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        b0 = ((x[1] - px) * (y[2] - py) - (x[2] - px) * (y[1] - py)) / area
        b1 = ((x[2] - px) * (y[0] - py) - (x[0] - px) * (y[2] - py)) / area
        b2 = 1 - b0 - b1
        inside = (b0 >= 0) & (b1 >= 0) & (b2 >= 0)
        if not inside.any():
            continue
        iw = b0 / w[0] + b1 / w[1] + b2 / w[2]
        d = 1 / iw
        sub = depth[y0:y1 + 1, x0:x1 + 1]
        upd = inside & (d < sub)
        if not upd.any():
            continue
        sub[upd] = d[upd]
        tri[y0:y1 + 1, x0:x1 + 1][upd] = i
        pc = np.stack([b0 / w[0], b1 / w[1], b2 / w[2]], -1) * d[..., None]
        bary[y0:y1 + 1, x0:x1 + 1][upd] = pc[upd]
    return depth, tri, bary


def sample(img, uv):
    """bilinear, repeat; uv (n,2) with v up"""
    h, w = img.shape[:2]
    x = (uv[:, 0] % 1.0) * w - 0.5
    y = (1 - uv[:, 1] % 1.0) * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    g = lambda yy, xx: img[yy % h, xx % w].reshape(len(uv), -1)
    return ((g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy)
            + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy)


def cube_sample(faces, r):
    """OpenGL cube map lookup (faces +x -x +y -y +z -z), returns (n,1)"""
    ax = np.abs(r)
    face = np.where((ax[:, 0] >= ax[:, 1]) & (ax[:, 0] >= ax[:, 2]), np.where(r[:, 0] > 0, 0, 1),
                    np.where(ax[:, 1] >= ax[:, 2], np.where(r[:, 1] > 0, 2, 3), np.where(r[:, 2] > 0, 4, 5)))
    x, y, zz = r[:, 0], r[:, 1], r[:, 2]
    sc = np.select([face == 0, face == 1, face == 2, face == 3, face == 4], [-zz, zz, x, x, x], -x)
    tc = np.select([face == 0, face == 1, face == 2, face == 3, face == 4], [-y, -y, zz, -zz, -y], -y)
    ma = np.choose(face, [ax[:, 0], ax[:, 0], ax[:, 1], ax[:, 1], ax[:, 2], ax[:, 2]]) + 1e-9
    s, t = (sc / ma + 1) / 2, (tc / ma + 1) / 2
    out = np.zeros((len(r), 1), np.float32)
    for k in range(6):
        sel = face == k
        if sel.any():
            out[sel] = sample(faces[k], np.stack([s[sel], 1 - t[sel]], 1))
    return out


def lighting(m, n, pos, eye, lights, glass=False):
    """car_cubeMapShader / GlassShader vertex lighting, evaluated per pixel"""
    V = pos - eye
    V /= np.linalg.norm(V, axis=1, keepdims=True)
    ambdif = np.tile(m['ambient'], (len(n), 1))
    spec = np.zeros_like(ambdif)
    for k, (lp, lc, att) in enumerate(lights):
        L = lp - pos
        L /= np.linalg.norm(L, axis=1, keepdims=True)
        Hh = -V + L
        Hh /= np.linalg.norm(Hh, axis=1, keepdims=True)
        a = m['lc'][k] if glass else att
        ldn = np.clip((L * n).sum(1, keepdims=True), 0, None)
        ndh = np.clip((n * Hh).sum(1, keepdims=True), 0, None)
        ambdif += ldn * m['diffuse'] * a * lc
        spec += m['spec'] * ndh ** m['exp'] * a * lc
    return ambdif, spec, V


def reflect(v, n):
    return v - 2 * (v * n).sum(1, keepdims=True) * n


def interp(P, N, tri, bary, sel):
    t = tri[sel]
    b = bary[sel][..., None]
    n = (N[t] * b).sum(1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    return t, b, (P[t] * b).sum(1), n


def shade(sc, P, N, UV, M, tri, bary, eye, sel):
    t, b, pos, n = interp(P, N, tri, bary, sel)
    uv = (UV[t] * b).sum(1)
    mats = M[t]
    out = np.zeros((len(t), 3), np.float32)
    for mi in np.unique(mats):
        s = mats == mi
        if mi in UNLIT:                                   # car_surfaceShader: texture only
            out[s] = sample(sc.atlas[UNLIT[mi]], uv[s])
            continue
        m = sc.mat[mi]
        ns = n[s]
        V = pos[s] - eye
        ns = np.where((ns * V).sum(1, keepdims=True) > 0, -ns, ns)     # two-sided
        ambdif, spec, V = lighting(m, ns, pos[s], eye, sc.lights)
        tex = sample(sc.atlas['rgb' if mi == 339 else 'bw'], uv[s])
        cube = cube_sample(sc.cube, reflect(V, ns)) * m['cube']
        out[s] = ambdif * tex + spec + cube
    return out


def shade_glass(sc, P, N, M, tri, bary, eye, sel):
    t, b, pos, n = interp(P, N, tri, bary, sel)
    col = np.zeros((len(t), 3), np.float32)
    alpha = np.zeros((len(t), 1), np.float32)
    for mi in np.unique(M[t]):
        s = M[t] == mi
        m = sc.mat[mi]
        ns = n[s]
        ns = np.where((ns * (pos[s] - eye)).sum(1, keepdims=True) > 0, -ns, ns)
        _, spec, V = lighting(m, ns, pos[s], eye, sc.lights, glass=True)
        col[s] = spec + cube_sample(sc.cube_window, reflect(V, ns)) * m['cube']
        alpha[s] = m['blend']
    return col, alpha


def render(sc, car, eye, target, W, H, fov=24.0):
    P, N, UV, M = car
    eye = np.array(eye, np.float32)
    R = look_at(eye, np.array(target, np.float32))
    glass = np.isin(M, list(GLASS))
    known = np.isin(M, list(MATS))

    # background: dark studio gradient, then the car shadow (Schatten.png) on the floor y = 0
    yy = np.linspace(0, 1, H)[:, None, None]
    img = np.broadcast_to((0.13 - 0.07 * yy) * np.array([1.0, 1.02, 1.08]), (H, W, 3)).astype(np.float32)
    f = (H / 2) / np.tan(np.radians(fov / 2))
    px, py = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    ray = np.stack([(px - W / 2) / f, -(py - H / 2) / f, -np.ones_like(px)], -1) @ R
    down = ray[..., 1] < -1e-6
    tfl = -eye[1] / np.where(down, ray[..., 1], -1.0)
    hit = eye + ray * tfl[..., None]
    u = hit[..., 0] / 8.4 + 0.5                    # shadow quad: the car's footprint plus margin
    v = hit[..., 2] / 3.9 + 0.5
    inq = down & (u > 0) & (u < 1) & (v > 0) & (v < 1)
    sh = np.zeros((H, W), np.float32)
    sh[inq] = sample(sc.shadow, np.stack([u[inq], 1 - v[inq]], 1))[:, 0]
    img *= (1 - 0.85 * sh)[..., None]

    depth, tri, bary = rasterise(P, eye, R, W, H, fov, known & ~glass)
    sel = tri >= 0
    img[sel] = shade(sc, P, N, UV, M, tri, bary, eye, sel)

    gd, gt, gb = rasterise(P, eye, R, W, H, fov, glass)
    gs = (gt >= 0) & (gd < depth)
    col, a = shade_glass(sc, P, N, M, gt, gb, eye, gs)
    img[gs] = col + img[gs] * (1 - a)              # premultiplied: reflection on top, see-through by 1-alpha
    return np.clip(img, 0, 1)


VIEWS = [('3/4 front', (-8.0, 2.3, 5.8), (0.2, 0.8, 0.0)),
         ('side', (0.0, 0.75, 10.2), (0.0, 0.75, 0.0)),
         ('3/4 rear', (7.6, 2.6, 5.4), (-0.2, 0.8, 0.0))]


def main():
    dir_json, obj_dir, stock_kzb, mod_kzb, out = sys.argv[1:6]
    S = int(os.environ.get('SS', '2'))            # supersampling
    W, H = 760, 380
    cols = []
    for path in (stock_kzb, mod_kzb):
        sc = Scene(Kzb(dir_json, path))
        cols.append((sc, load_car(obj_dir, sc.dy)))
    titles = ['Stock', 'Modified (about %.0f cm lower)' % (-cols[1][0].dy * 66)]
    bar = 26
    sheet = Image.new('RGB', (W * 2, (H + bar) * len(VIEWS)), (8, 8, 9))
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 18)
    except OSError:
        font = ImageFont.load_default()
    d = ImageDraw.Draw(sheet)
    for c, (sc, car) in enumerate(cols):
        for r, (name, eye, target) in enumerate(VIEWS):
            a = render(sc, car, eye, target, W * S, H * S)
            im = Image.fromarray((a * 255 + 0.5).astype(np.uint8)).resize((W, H), Image.LANCZOS)
            x, y = c * W, r * (H + bar) + bar
            sheet.paste(im, (x, y))
            d.text((x + 10, y - 22), '%s · %s' % (titles[c], name), fill=(220, 220, 225), font=font)
    sheet.save(out)
    print('wrote', out, sheet.size)


if __name__ == '__main__':
    main()
