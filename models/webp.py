"""Legt den Leuchtkreis unter die Bilder aus goals.py und wandelt sie fürs Web um.
blender -b --factory-startup --python models/webp.py -- <ordner> <ziel>"""
import bpy, glob, json, os, sys
import numpy as np
src, dst = sys.argv[sys.argv.index('--') + 1:]
os.makedirs(dst, exist_ok=True)
sc = bpy.context.scene
sc.view_settings.view_transform = 'Standard'  # Farben unverändert lassen
o = sc.render.image_settings
o.file_format, o.color_mode, o.quality = 'WEBP', 'RGBA', 84


def step(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


def glow(v, w, h):
    """Abstand jedes Bildpunkts zur Kreismitte auf dem Boden, daraus Farbe und Deckkraft."""
    f, u, c = (np.array(v[k]) for k in ('fwd', 'up', 'cam')); n = 3  # n x n Teilpunkte gegen Treppen
    y, x = np.mgrid[0:h * n, 0:w * n]; x = ((x + .5) / (w * n) * 2 - 1) * v['tx']; y = ((y + .5) / (h * n) * 2 - 1 + v['shift']) * v['ty']
    d = f[None, None] + x[..., None] * np.array([1, 0, 0]) + y[..., None] * u
    t = (v['z'] - c[2]) / np.minimum(d[..., 2], -1e-4); r = np.hypot(c[0] + d[..., 0] * t, c[1] - v['y'] + d[..., 1] * t) / v['R']
    e = np.abs(r - 1); line = 1 - step((e - .010) / .012); core = 1 - step(e / .012)
    a = np.where(r < 1, .13 + .30 * np.exp(-(1 - r) / .16), .43 * np.exp(-(r - 1) / .10) * (1 - step((r - 1) / .42)))
    a = np.maximum(a, line)[..., None]; col = np.array([.16, .86, .56]) + core[..., None] * np.array([.50, .12, .26])
    m = lambda q: q.reshape(h, n, w, n, -1).mean((1, 3))
    A = m(a); return m(col * a) / np.maximum(A, 1e-6), A


for f in sorted(glob.glob(f'{src}/*.png')):
    img = bpy.data.images.load(f); w, h = img.size
    px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
    # Reiner Schatten ist schwarz und durchscheinend. Er läuft als weiche Ellipse aus, das Modell bleibt unberührt.
    y, x = np.mgrid[0:h, 0:w]; r = np.hypot((x / w - .5) / .5, (y / h - .37) / .37)
    a = px[..., 3]; dark = (px[..., :3].max(-1) < .06) & (a < .97)
    a[dark] = np.where(r < 1, a * step((1 - r) / .55) * .7, 0)[dark]; px[dark, :3] = 0
    # Modell und Schatten liegen über dem Kreis
    v = json.load(open(f[:-4] + '.json')); col, A = glow(v, w, h)
    if v.get('way'):  # Weg für die App, in Einheiten von 340 Breite
        json.dump([[round(a * 340, 1), round(b * 340 * h / w, 1)] for a, b in v['way']], open(f'{dst}/{os.path.basename(f)[:-4]}.json', 'w'))
    a = px[..., 3:]; total = a + A * (1 - a)
    px = np.concatenate([(px[..., :3] * a + col * A * (1 - a)) / np.maximum(total, 1e-6), np.where(total < .006, 0, total)], -1).astype(np.float32)
    img.pixels.foreach_set(px.ravel()); img.update()
    img.save_render(f"{dst}/{os.path.basename(f)[:-4]}.webp", scene=sc)
