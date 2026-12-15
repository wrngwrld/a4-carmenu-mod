# Close-up of the front-left wheel of each car menu file, textured with that file's BW atlas.
import io, json, os, sys, glob
sys.path.insert(0, os.path.expanduser('~/Developer/a4-carmenu-mod/tools'))
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import render_car as rc

S = '/private/tmp/claude-501/s/263849007286/scratchpad'
K = S + '/fw/out/eso/hmi/lsd/kzbs/HMISystemEvoHigh'
items = [('AU492', 6, 'A4 Avant (yours)'), ('AU491', 6, 'A4 saloon'), ('AU496', 6, 'A4 allroad'),
         ('AU493', 6, 'A5'), ('AU494', 7, 'A5'), ('AU495', 6, 'A5'),
         ('AU736', 9, 'Q7 (too big)'), ('AU426', 10, 'Q5 (too big)'), ('AU276', 6, 'Q2 (too big)'),
         ('AU426_9', 15, 'Q5 PHEV (too big)'), ('AU736_9', 14, 'Q7 PHEV, one wheel')]

def atlas(n):
    d = json.load(open(S + '/fw/dir_%s.json' % n)); raw = open(K + '/CARMENU_%s.kzb' % n, 'rb').read()
    c = [f for f in d['files'] if f['path'].startswith('/Resource Files/Images/') and 'BW' in f['path'] and 'tlas' in f['path']]
    if not c:
        c = sorted([f for f in d['files'] if f['path'].startswith('/Resource Files/Images/') and f['path'].endswith('.png')], key=lambda f: -f['size'])[:1]
    f = c[0]; b = raw[f['off']:f['off'] + f['size']]
    im = Image.open(io.BytesIO(b[b.index(b'\x89PNG'):])).convert('RGB')
    return np.asarray(im, np.float32) / 255, f['path']

W = H = 360
tiles = []
for n, i, label in items:
    obj = glob.glob(S + '/rims/%s/%03d_*.obj' % (n, i))[0]
    P, N, UV, M = rc.load_obj(obj)
    c = P.mean(1)
    # front-left wheel: the cluster with the lowest x on the +z side (whole mesh if single wheel)
    sel = (c[:, 2] > np.median(c[:, 2])) & (c[:, 0] < np.median(c[:, 0])) if len(P) > 3000 else np.ones(len(P), bool)
    if sel.sum() < 100: sel = np.ones(len(P), bool)
    P, N, UV, M = P[sel], N[sel], UV[sel], M[sel]
    ctr = (P.reshape(-1, 3).min(0) + P.reshape(-1, 3).max(0)) / 2
    rad = (P.reshape(-1, 3)[:, 1].max() - P.reshape(-1, 3)[:, 1].min()) / 2
    outward = 1.0 if P.reshape(-1, 3)[:, 2].mean() >= 0 else -1.0
    eye = ctr + np.array([-0.35 * rad, 0.25 * rad, outward * 5.0 * rad])
    R = rc.look_at(eye.astype(np.float32), ctr.astype(np.float32))
    tex, tpath = atlas(n)
    Wp = W * 2
    depth, tri, bary = rc.rasterise(P, eye.astype(np.float32), R, Wp, Wp, 26.0, np.ones(len(P), bool))
    img = np.full((Wp, Wp, 3), 0.12, np.float32)
    s = tri >= 0
    t, b, pos, nrm = rc.interp(P, N, tri, bary, s)
    uv = (UV[t] * b).sum(1)
    V = pos - eye; V /= np.linalg.norm(V, axis=1, keepdims=True)
    nrm = np.where((nrm * V).sum(1, keepdims=True) > 0, -nrm, nrm)
    L = np.array([-0.4, 0.6, 0.7]); L /= np.linalg.norm(L)
    lam = np.clip(nrm @ L, 0, 1)[:, None]
    img[s] = rc.sample(tex, uv) * (0.45 + 0.75 * lam)
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    tiles.append((im, '%s · %s' % (n, label), '%d verts' % (len(P) * 3 if False else 0)))
    print(n, label, tpath, sel.sum(), 'tris in view')

cols = 4; bar = 24
sheet = Image.new('RGB', (cols * W, ((len(tiles) + cols - 1) // cols) * (H + bar)), (8, 8, 9))
d = ImageDraw.Draw(sheet)
font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 16)
for k, (im, label, _) in enumerate(tiles):
    x, y = (k % cols) * W, (k // cols) * (H + bar)
    sheet.paste(im, (x, y + bar)); d.text((x + 8, y + 3), label, fill=(225, 225, 230), font=font)
sheet.save(S + '/rims_sheet.png'); print('ok')
