"""Die vierzehn Modelle für das Vision Board und der Etappenberg, freigestellt gerendert.
blender -b --factory-startup --python models/goals.py -- <ordner> <samples> <prozent> [name,name]
Vorne ist -Y, oben ist Z. Jedes Modell wird automatisch auf dieselbe Größe gebracht."""
import bpy, bmesh, json, math, os, random, re, sys
from mathutils import Vector, Matrix, noise

args = (sys.argv[sys.argv.index('--') + 1:] + [None] * 4)[:4]
out, samples, pct, pick = args[0], int(args[1] or 96), int(args[2] or 100), args[3]
HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = '/System/Library/Fonts/'
rad, pi = math.radians, math.pi
scene = root = None
HOVER = .055


# ---------- Material ----------
def mat(name, color, rough=.45, metal=0., coat=0., glow=0., bump=None, sheen=0., brushed=0., glass=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes['Principled BSDF']; i = p.inputs
    i['Base Color'].default_value = (*color, 1); i['Roughness'].default_value = rough; i['Metallic'].default_value = metal
    i['Coat Weight'].default_value = coat; i['Coat Roughness'].default_value = .08; i['Sheen Weight'].default_value = sheen
    i['Transmission Weight'].default_value = glass
    if glow:
        i['Emission Color'].default_value = (*color, 1); i['Emission Strength'].default_value = glow
    if brushed:
        i['Anisotropic'].default_value = brushed
        t = nt.nodes.new('ShaderNodeTangent'); t.direction_type = 'RADIAL'; t.axis = 'Z'; nt.links.new(t.outputs[0], i['Tangent'])
    if bump:  # (Skalierung je Achse, Stärke, Tiefe)
        scale, strength, dist = bump
        co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); t = nt.nodes.new('ShaderNodeTexNoise'); b = nt.nodes.new('ShaderNodeBump')
        mp.inputs['Scale'].default_value = scale; t.inputs['Scale'].default_value = 1; t.inputs['Detail'].default_value = 3
        b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist
        nt.links.new(co.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs['Vector']); nt.links.new(t.outputs[0], b.inputs['Height']); nt.links.new(b.outputs[0], i['Normal'])
    return m


def wood(name, a, b, scale):
    m = mat(name, a, .5, coat=.15); nt = m.node_tree
    co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); t = nt.nodes.new('ShaderNodeTexNoise'); r = nt.nodes.new('ShaderNodeValToRGB')
    mp.inputs['Scale'].default_value = scale; t.inputs['Scale'].default_value = 1; t.inputs['Detail'].default_value = 6
    r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .68
    r.color_ramp.elements[0].color = (*a, 1); r.color_ramp.elements[1].color = (*b, 1)
    nt.links.new(co.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs['Vector']); nt.links.new(t.outputs[0], r.inputs[0])
    nt.links.new(r.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


GREEN, MINT, GOLDC, CREAM = (.012, .16, .085), (.10, .62, .36), (.95, .60, .18), (.86, .82, .72)
gold = lambda: mat('Gold', GOLDC, .2, 1)
steel = lambda: mat('Stahl', (.78, .79, .80), .16, 1)
black = lambda: mat('Schwarz', (.018, .019, .021), .35, coat=.3)
white = lambda: mat('Weiß', (.86, .87, .87), .3, coat=.5)


# ---------- Formen ----------
def put(o, p=None, loc=(0, 0, 0), rot=(0, 0, 0), m=None):
    if o.name not in scene.collection.objects: scene.collection.objects.link(o)
    o.parent = p or root; o.location = loc; o.rotation_euler = rot
    if m: o.data.materials.append(m)
    return o


def grp(p=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    return put(bpy.data.objects.new('Gruppe', None), p, loc, rot)


def mesh(v, f, m, p=None, loc=(0, 0, 0), rot=(0, 0, 0), sharp=35, smooth=True):
    me = bpy.data.meshes.new('Form'); me.from_pydata([tuple(x) for x in v], [], f)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if smooth: me.shade_smooth(); me.set_sharp_from_angle(angle=rad(sharp))
    return put(bpy.data.objects.new('Form', me), p, loc, rot, m)


def box(size, m, loc=(0, 0, 0), bevel=.02, p=None, rot=(0, 0, 0), seg=4):
    x, y, z = (s / 2 for s in size)
    o = mesh([(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, p, loc, rot, 30)
    if bevel:
        b = o.modifiers.new('Kante', 'BEVEL'); b.width = min(bevel, min(size) * .49); b.segments = seg; b.harden_normals = True; b.limit_method = 'NONE'
        o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=pi)
    return o


def fillet(pts, steps=6, close=False):
    """Punkte (x, y, radius) mit runden Ecken."""
    res, n = [], len(pts)
    for i, q in enumerate(pts):
        x, y, r = (*q, 0)[:3]; c = Vector((x, y))
        if not r or (not close and i in (0, n - 1)): res.append((x, y)); continue
        a, b = Vector(pts[i - 1][:2]) - c, Vector(pts[(i + 1) % n][:2]) - c
        r = min(r, a.length * .49, b.length * .49); a, b = c + a.normalized() * r, c + b.normalized() * r
        for k in range(steps + 1):
            t = k / steps; res.append(tuple(a * (1 - t) ** 2 + c * 2 * t * (1 - t) + b * t * t))
    return res


def rrect(w, h, r, x=0, y=0, steps=10):
    w, h = w / 2, h / 2
    return fillet([(x - w, y - h, r), (x + w, y - h, r), (x + w, y + h, r), (x - w, y + h, r)], steps, True)


def ring(r, n=64, x=0, y=0, ry=None):
    return [(x + r * math.cos(2 * pi * i / n), y + (ry or r) * math.sin(2 * pi * i / n)) for i in range(n)]


def plate(loops, depth, m, bevel=.01, p=None, loc=(0, 0, 0), rot=(0, 0, 0), res=4):
    """Flache Form aus Umrissen in XY, Löcher als weitere Umrisse. Unterkante liegt auf z = 0."""
    c = bpy.data.curves.new('Platte', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    bevel = min(bevel, depth * .45)
    c.extrude = depth / 2 - bevel; c.bevel_depth = bevel; c.bevel_resolution = res; c.offset = -bevel
    for l in loops:
        s = c.splines.new('POLY'); s.points.add(len(l) - 1); s.use_cyclic_u = True
        for a, b in zip(s.points, l): a.co = (*b[:2], 0, 1)
    g = grp(p, loc, rot)
    return put(bpy.data.objects.new('Platte', c), g, (0, 0, depth / 2), m=m)


def lathe(prof, m, p=None, loc=(0, 0, 0), rot=(0, 0, 0), n=96, sharp=35, sides=None):
    """Profil (Radius, Höhe) um Z gedreht."""
    k = sides or n
    v = [(max(r, 1e-5) * math.cos(2 * pi * j / k), max(r, 1e-5) * math.sin(2 * pi * j / k), z) for r, z in prof for j in range(k)]
    f = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(prof) - 1) for j in range(k)]
    return mesh(v, f, m, p, loc, rot, sharp)


def disc(r, h, m, bevel=.01, **k):
    return lathe(fillet([(0, 0), (r, 0, bevel), (r, h, bevel), (0, h)], 4), m, **k)


def tube(pts, r, m, p=None, cyclic=False, radii=None, smooth=True):
    c = bpy.data.curves.new('Rohr', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True; c.resolution_u = 10
    s = c.splines.new('BEZIER' if smooth else 'POLY')
    q = s.bezier_points if smooth else s.points
    q.add(len(pts) - 1); s.use_cyclic_u = cyclic
    for i, (a, b) in enumerate(zip(q, pts)):
        a.co = b if smooth else (*b, 1)
        if smooth: a.handle_left_type = a.handle_right_type = 'AUTO'
        if radii: a.radius = radii[i]
    return put(bpy.data.objects.new('Rohr', c), p, m=m)


def text(s, h, depth, m, font='SFNS.ttf', p=None, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0., bold=0., width=None):
    """Schrift mit Versalhöhe h, mittig, in XY."""
    c = bpy.data.curves.new('Schrift', 'FONT'); c.body = s; c.font = bpy.data.fonts.load(FONTS + font, check_existing=True)
    c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.size = h / .705; c.extrude = depth / 2; c.bevel_depth = bevel; c.bevel_resolution = 3; c.offset = bold; c.resolution_u = 8
    o = put(bpy.data.objects.new('Schrift', c), p, loc, rot, m)
    if width:
        bpy.context.view_layer.update(); o.scale.x = width / max(o.dimensions.x, 1e-4)
    return o


def svg(name, near=.05):
    """Umrisse je Pfad aus einer SVG-Datei mit absoluten M L C Z."""
    paths = []
    for d in re.findall(r'\bd="([^"]+)"', open(f'{HERE}/{name}.svg').read()):
        loops, cur = [], None
        for cmd, a in re.findall(r'([MLCZ])([^MLCZ]*)', d):
            n = [float(x) for x in re.findall(r'-?\d*\.?\d+(?:e-?\d+)?', a)]
            if cmd == 'M': cur = [tuple(n[:2])]; loops.append(cur); n = n[2:]
            if cmd == 'L' or (cmd == 'M' and n): cur += [tuple(n[i:i + 2]) for i in range(0, len(n), 2)]
            if cmd == 'C':
                for i in range(0, len(n), 6):
                    p0, (a1, b1, a2, b2, a3, b3) = cur[-1], n[i:i + 6]
                    for k in range(1, 13):
                        t = k / 12; u = 1 - t
                        cur.append((u**3 * p0[0] + 3 * u * u * t * a1 + 3 * u * t * t * a2 + t**3 * a3, u**3 * p0[1] + 3 * u * u * t * b1 + 3 * u * t * t * b2 + t**3 * b3))
        clean = []
        for l in loops:
            q = [l[0]]
            for x in l[1:]:
                if math.dist(x, q[-1]) > near: q.append(x)
            if math.dist(q[0], q[-1]) < near: q.pop()
            if len(q) > 2: clean.append([((x - 128) / 100, (128 - y) / 100) for x, y in q])
        paths.append(clean)
    return paths


def spline(pts, n):
    """Weiche Linie durch die Punkte, gleichmäßig verteilt."""
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; raw = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for k in range(40):
            t = k / 40; raw.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    raw.append(P[-2]); acc = [0]
    for a, b in zip(raw, raw[1:]): acc.append(acc[-1] + (b - a).length)
    res, j = [], 0
    for i in range(n):
        g = acc[-1] * i / (n - 1)
        while j < len(raw) - 2 and acc[j + 1] < g: j += 1
        f = (g - acc[j]) / (acc[j + 1] - acc[j] or 1); res.append(raw[j].lerp(raw[j + 1], f))
    return res, acc[-1]


def cushion(size, m, p=None, loc=(0, 0, 0), rot=(0, 0, 0), e=.35, wob=.0, k=48):
    """Kissenform: abgerundeter Quader mit weichem Bauch."""
    s = lambda a, x: math.copysign(abs(a) ** x, a)
    v, f = [], []
    for i in range(k + 1):
        th = pi * i / k - pi / 2
        for j in range(k * 2):
            ph = pi * j / k
            q = Vector((s(math.cos(th), .8) * s(math.cos(ph), e), s(math.cos(th), .8) * s(math.sin(ph), e), s(math.sin(th), .8)))
            if wob: q *= 1 + wob * noise.noise(q * 2.4)
            v.append((q.x * size[0] / 2, q.y * size[1] / 2, q.z * size[2] / 2))
    n = k * 2
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(k) for j in range(n)]
    return mesh(v, f, m, p, loc, rot, 80)


UP = (pi / 2, 0, 0)  # Fläche aus XY aufrichten, Vorderseite nach vorne


# ---------- Modelle ----------
def waage():
    s = steel()
    for x in (-1.15, 1.15):
        for y in (-1.15, 1.15): disc(.2, .1, black(), loc=(x, y, 0))
    plate([rrect(3.02, 3.02, .5)], .12, s, .03, loc=(0, 0, .08))
    plate([rrect(3.1, 3.1, .54)], .13, white(), .05, loc=(0, 0, .19), res=8)
    for x in (-1, 1):
        plate([rrect(.62, 1.55, .3, x * .92, -.42)], .02, mat('Fläche', (.70, .71, .72), .28, 1, bump=((3, 160, 3), .15, .002)), .008, loc=(0, 0, .315))
    plate([rrect(2.15, .92, .24, 0, .92)], .03, mat('Anzeige', (.004, .006, .006), .08, coat=1), .012, loc=(0, 0, .312))
    lit = mat('Ziffern', (.10, 1., .50), glow=3.2)
    seg = {'7': 'abc', '5': 'afgcd', '0': 'abcdef'}
    def digit(ch, x, h=.56, w=.29, t=.066):
        g = grp(loc=(x, .92, .345), rot=(0, 0, 0)); a, b = w / 2, h / 2
        bar = lambda x0, y0, x1, y1: plate([[(x0, y0), (x0 + (t / 2 if x0 != x1 else t / 2), y0 + t / 2), (x1 - t / 2, y1 + t / 2) if y0 == y1 else (x1 + t / 2, y1 - t / 2), (x1, y1), (x1 - t / 2, y1 - t / 2), (x0 + t / 2, y0 - t / 2) if y0 == y1 else (x0 - t / 2, y0 + t / 2)]], .006, lit, .001, g)
        e = .012
        S = {'a': (-a + e, b, a - e, b), 'g': (-a + e, 0, a - e, 0), 'd': (-a + e, -b, a - e, -b), 'f': (-a, e, -a, b - e), 'b': (a, e, a, b - e), 'e': (-a, -b + e, -a, -e), 'c': (a, -b + e, a, -e)}
        for k in seg[ch]: bar(*S[k])
    digit('7', -.72); digit('5', -.28); digit('0', .26)
    plate([ring(.042, 24, -.01, .64)], .006, lit, .001, loc=(0, 0, .345))
    text('kg', .24, .004, lit, loc=(.72, .75, .348), bold=.006)
    return dict(az=-20, el=43)


def hantel():
    s, rub = steel(), mat('Gummi', (.022, .024, .025), .55, bump=((60, 60, 60), .12, .004))
    turn = (0, pi / 2, 0)
    lathe(fillet([(0, -1), (.17, -1), (.17, -.7, .1), (.2, -.35, .2), (.215, 0, .3), (.2, .35, .2), (.17, .7, .1), (.17, 1), (0, 1)], 8), mat('Griff', (.72, .73, .74), .27, 1, bump=((44, 44, 44), .7, .012)), rot=turn)
    for d in (1, -1):
        g = grp(rot=(0, d * pi / 2, 0))
        disc(.34, .12, s, .04, p=g, loc=(0, 0, .72))
        lathe(fillet([(0, .82), (.72, .82, .05), (.93, .98, .1), (.93, 1.62, .1), (.74, 1.78, .06), (.62, 1.78, .03), (.60, 1.72, .02), (0, 1.72)], 8), rub, p=g, sides=8, sharp=20, rot=(0, 0, rad(22.5)))
        lathe(fillet([(0, 1.70), (.575, 1.70, .01), (.575, 1.775, .02), (.52, 1.79, .02), (.50, 1.765, .01), (0, 1.765)], 6), s, p=g)
        text('6×', .46, .05, mat('Zahl', MINT, .3, .3, coat=.6), p=g, loc=(0, 0, 1.79), rot=(0, 0, d * pi / 2), bevel=.008, bold=.02)
    return dict(az=48, el=17)


def dollar():
    paper = mat('Schein', (.42, .56, .40), .75); dark = mat('Druck', (.035, .16, .08), .7); light = mat('Hell', (.68, .75, .60), .75)
    edge = mat('Kante', (.62, .68, .56), .85, bump=((1.2, 1.2, 130), .9, .02)); band = mat('Banderole', (.90, .84, .66), .6); ink = mat('Tinte', (.05, .25, .13), .6)
    W, D, H = 2.6, 1.12, .40
    def bundle(loc, rz):
        g = grp(loc=loc, rot=(0, 0, rz))
        box((W, D, H), edge, (0, 0, H / 2), .012, g)
        z = H + .001
        plate([rrect(W - .01, D - .01, .015)], .006, paper, .001, g, (0, 0, z))
        plate([rrect(W - .12, D - .12, .05), rrect(W - .20, D - .20, .04)], .004, dark, .0005, g, (0, 0, z + .005))
        plate([rrect(W - .26, D - .26, .12), rrect(W - .29, D - .29, .11)], .004, dark, .0005, g, (0, 0, z + .005))
        for x in (-1, 1):
            for y in (-1, 1):
                plate([ring(.17, 40, x * (W / 2 - .28), y * (D / 2 - .22), .13)], .005, light, .0005, g, (0, 0, z + .006))
                text('100', .13, .003, dark, p=g, loc=(x * (W / 2 - .28), y * (D / 2 - .22), z + .013), bold=.004)
        for x in (-.72, .72): text('$', .44, .003, dark, 'Supplemental/Georgia Bold.ttf', g, (x, 0, z + .008))
        box((.62, D + .02, H + .028), band, (0, 0, H / 2 + .004), .012, g)
        text('$1,000', .115, .003, ink, p=g, loc=(0, 0, H + .02), bold=.004)
        text('$1,000', .115, .003, ink, p=g, loc=(0, -D / 2 - .012, H / 2), rot=UP, bold=.004)
    h = H + .03
    bundle((-.03, -.60, 0), rad(1)); bundle((.05, .60, 0), rad(-2)); bundle((.04, -.50, h), rad(-4)); bundle((-.06, .62, h), rad(3)); bundle((0, .02, 2 * h), rad(9))
    return dict(az=30, el=26)


def auszeit():
    """Trading-Platz: sechs Bildschirme für sechs Monate, der Doktorhut hängt an der Ecke."""
    random.seed(8); blk, alu = black(), mat('Alu', (.55, .56, .58), .3, 1); case = mat('Rahmen', (.03, .032, .035), .35, coat=.4)
    up, dn = mat('Hoch', (.03, .85, .42), glow=1.5), mat('Runter', (.95, .07, .08), glow=1.3); dim = mat('Raster', (.07, .13, .13), glow=.7); pale = mat('Text', (.75, .85, .82), glow=1.1)
    back = mat('Bild', (.006, .020, .022), .25, glow=.8); back.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0  # entspiegelt
    W, H = 1.62, .98
    def bar(g, x, z, w, h, m, y=-.034): box((max(w, .008), .006, max(h, .008)), m, (x, y, z), 0, g)
    def candles(g, n, a, b, wob, vol=False):
        w = (W - .24) / n; c = a
        for i in range(n):
            o = c; c = a + (b - a) * (i + 1) / n + random.uniform(-wob, wob); x = -W / 2 + .12 + w * (i + .5); m = up if c >= o else dn
            bar(g, x, (o + c) / 2, w * .62, abs(c - o), m); bar(g, x, (o + c) / 2, .010, abs(c - o) + random.uniform(.04, .13), m)
            if vol: bar(g, x, -H / 2 + .07 + (v := random.uniform(.03, .13)) / 2, w * .62, v, m)
    def curve(g, a, b, wob):
        q = [(-W / 2 + .1 + (W - .2) * i / 26, a + (b - a) * (i / 26) ** 1.4 + random.uniform(-wob, wob)) for i in range(27)]
        tube([(x, -.036, z) for x, z in q], .014, up, g, smooth=False)
    def book(g):
        for i in range(9):
            z = H / 2 - .11 - i * .095; m = dn if i < 4 else up
            bar(g, -W / 2 + .30, z, .36, .034, pale); bar(g, .10, z, .24, .034, m); l = random.uniform(.12, .42); bar(g, W / 2 - .1 - l / 2, z, l, .05, m)
    for col in (-1, 0, 1):
        wing = grp(loc=(col * (W / 2 + .02), -.02, 0), rot=(0, 0, rad(-24 * col))) if col else grp()
        for row in (0, 1):
            g = grp(wing, (col * (W / 2 + .02), 0, 1.02 + row * (H + .06)), (rad(-3 if row else 2), 0, 0))
            box((W, .06, H), case, (0, 0, 0), .022, g); box((W - .06, .006, H - .06), back, (0, -.030, 0), 0, g)
            kind = (col, row)
            if kind != (1, 0):
                for k in (-.25, 0, .25): bar(g, 0, k, W - .12, .005, dim, -.0325)
            if kind == (0, 1): candles(g, 17, -.30, .33, .07)
            elif kind == (0, 0): candles(g, 15, -.14, .33, .06, True)
            elif kind == (-1, 1): curve(g, -.32, .33, .035)
            elif kind == (-1, 0): candles(g, 13, -.30, .28, .08)
            elif kind == (1, 1): candles(g, 12, -.32, .20, .08)
            else: book(g)
    # Ständer, Tastatur und Maus auf einer schmalen Platte
    box((.12, .10, 2.35), alu, (0, .12, 1.22), .02); 
    for z in (1.02, 2.06): box((1.75, .06, .08), alu, (0, .10, z), .02)
    top = wood('Tisch', (.30, .17, .08), (.46, .28, .14), (1.2, 12, 12)); plate([rrect(4.3, 1.75, .16, 0, -.42)], .10, top, .025, loc=(0, 0, 0)); box((.95, .55, .04), alu, (0, .10, .12), .015)
    box((1.20, .40, .05), blk, (-.12, -.88, .125), .018); key = mat('Taste', (.10, .105, .11), .5)
    for r in range(4):
        for k in range(13): box((.072, .072, .018), up if (r, k) in ((3, 12), (0, 0)) else key, (-.12 - .54 + k * .09, -.88 - .135 + r * .09, .158), .008, seg=2)
    cushion((.20, .32, .12), blk, None, (.78, -.88, .15), e=.7)
    # Doktorhut hängt über der oberen rechten Ecke
    cloth = mat('Hut', (.022, .024, .030), .7, sheen=.3); g_ = gold(); edge = grp(loc=(W / 2 + .02 + 1.34 * math.cos(rad(24)), -.02 - 1.34 * math.sin(rad(24)), 2.33), rot=(rad(14), rad(24), rad(16)))
    c = edge; c.scale = (1.12,) * 3
    lathe(fillet([(.33, 0), (.36, .0, .01), (.35, .30, .04), (0, .33)], 5), cloth, c)
    box((1.18, 1.18, .045), cloth, (0, 0, .34), .014, c); disc(.05, .045, g_, .02, p=c, loc=(0, 0, .36))
    tube([(0, 0, .39), (-.25, -.26, .385), (-.50, -.52, .385), (-.585, -.60, .33), (-.59, -.61, .06)], .016, g_, c)
    disc(.036, .06, g_, .012, p=c, loc=(-.59, -.61, .02)); lathe([(.02, .03), (.05, -.05), (.066, -.28), (0, -.28)], mat('Quaste', (.95, .56, .12), .6, .2, bump=((90, 90, 2), .9, .02)), c, (-.59, -.61, 0))
    return dict(az=-12, el=12)


def pnl():
    g = mat('Grün', (.03, .56, .29), .22, .25, coat=1); r = mat('Rot', (.72, .045, .05), .22, .25, coat=1); s = steel()
    plate([rrect(4.2, 1.7, .3)], .20, mat('Sockel', (.03, .034, .036), .25, coat=1), .05, loc=(0, 0, 0), res=8)
    data = [(.34, .92, .20, 1.10), (.86, .50, .34, 1.02), (.58, 1.28, .42, 1.46), (1.10, 1.78, .92, 1.94), (1.70, 1.26, 1.06, 1.90), (1.34, 2.20, 1.16, 2.38), (1.95, 2.92, 1.72, 3.14)]
    for i, (o, c, lo, hi) in enumerate(data):
        x = -1.68 + i * .56; m = g if c > o else r; o, c, lo, hi = (q + .42 for q in (o, c, lo, hi)); a, b = sorted((o, c))
        box((.44, .44, b - a), m, (x, .28, (a + b) / 2), .05, seg=6); tube([(x, .28, lo), (x, .28, hi)], .032, m, smooth=False)
    text('+10K', .62, .16, gold(), loc=(0, -.42, .53), rot=UP, bevel=.022, bold=.03)
    return dict(az=24, el=14)


def buecher():
    random.seed(4)
    cols = [(.02, .13, .08), (.72, .62, .44), (.40, .09, .05), (.03, .06, .15), (.80, .78, .72), (.62, .30, .06), (.02, .022, .025), (.20, .36, .27), (.28, .03, .06), (.07, .30, .22)]
    page = mat('Seiten', (.86, .81, .69), .9, bump=((1, 1, 110), .8, .012)); g = gold(); z = 0
    for i, col in enumerate(cols):
        h, w, d = random.uniform(.21, .37), random.uniform(2.05, 2.5) - i * .035, random.uniform(1.42, 1.62)
        c = mat('Einband', col, .5, bump=((90, 90, 90), .18, .003), sheen=.1); t = .035
        b = grp(loc=(random.uniform(-.09, .09), random.uniform(-.07, .07), z), rot=(0, 0, rad(random.uniform(-9, 9)) + (pi if i in (3, 7) else 0)))
        box((w, d, t), c, (0, 0, t / 2), .012, b); box((w, d, t), c, (0, 0, h - t / 2), .012, b)
        box((w - .1, d - .09, h - 2 * t + .004), page, (0, .01, h / 2), .01, b)
        prof = [(-d / 2 + .03 - .06 * math.cos(q), h / 2 + (h / 2) * math.sin(q)) for q in [pi * (k / 14 - .5) for k in range(15)]]; inner = [(y + t, h / 2 + (q - h / 2) * .8) for y, q in reversed(prof)]
        sec = prof + inner; n = len(sec); v = [(x, *q) for x in (-w / 2, w / 2) for q in sec]
        mesh(v, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))], c, b, sharp=50)
        for x in ((-.38, .38) if i % 3 else (-.40, -.36, .36, .40)):
            band = [(x * w - .012, y - .004 * math.cos(q), zz) for (y, zz), q in zip(prof, [pi * (k / 14 - .5) for k in range(15)])]; band2 = [(a + .024, y, zz) for a, y, zz in band]
            mesh(band + band2, [(k, k + 1, 16 + k, 15 + k) for k in range(14)], g, b)
        box((w * .34, .008, h * .30), g if i % 2 else mat('Titel', CREAM, .5), (0, -d / 2 - .031, h / 2), .003, b)
        z += h + .003
    return dict(az=24, el=14)


def santos():
    brushed = mat('Gebürstet', (.50, .505, .515), .34, 1, bump=((220, 2, 220), .22, .003)); pol = mat('Poliert', (.74, .745, .75), .14, 1); link = mat('Glied', (.54, .545, .555), .32, 1, bump=((2, 220, 220), .22, .003))
    slot = mat('Schlitz', (.02, .02, .022), .5); ink = mat('Schwarz', (.008, .008, .010), .4); hand = mat('Zeiger', (.012, .016, .030), .18, .4, coat=1)
    f = grp(rot=(rad(76), 0, 0))  # leicht zurückgelehnt
    bend = lambda y: .20 * max(0, abs(y) - 1.3) ** 2  # Gehäuse fällt zum Band hin ab
    def outline(pts, n=480):
        """Viertelumriss spiegeln und als n Punkte rundum zurückgeben."""
        h, _ = spline(pts, 60); h = [tuple(x) for x in h]; c = h + [(x, -y) for x, y in reversed(h)] + [(-x, -y) for x, y in h] + [(-x, y) for x, y in reversed(h)]
        return around(c, n)
    def around(c, n=480):
        res = []
        for i in range(n):
            t = 2 * pi * (i + .5) / n; dx, dy = math.cos(t), math.sin(t); best = 0
            for (x0, y0), (x1, y1) in zip(c, c[1:] + c[:1]):
                ex, ey = x1 - x0, y1 - y0; den = dx * ey - dy * ex
                if abs(den) < 1e-12: continue
                r = (x0 * ey - y0 * ex) / den; u = (x0 * dy - y0 * dx) / den
                if -1e-9 <= u <= 1 + 1e-9: best = max(best, r)
            res.append((dx * best, dy * best))
        return res
    def inset(c, d): return [(x * (1 - d / math.hypot(x, y)), y * (1 - d / math.hypot(x, y))) for x, y in c]
    def loft(rings, m, sharp=28):
        n = len(rings[0][0]); v = [(x, y, z - bend(y)) for c, z in rings for x, y in c]
        return mesh(v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)], m, f, sharp=sharp)
    body = outline([(1.22, 2.60), (1.36, 2.54), (1.42, 2.36), (1.46, 2.14), (1.60, 1.90), (1.82, 1.68), (1.95, 1.44), (2.0, 1.12), (2.0, .7)])
    dot = [(0, 0)] * len(body)
    def notch(o):  # Platz für das erste Bandglied zwischen den Hörnern
        for a in (1, -1):
            c = box((2.30, .9, 3), slot, (0, a * 2.56, -.3), 0, f); c.hide_render = True; c.name = 'Schnitt'
            m = o.modifiers.new('Band', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'MANIFOLD'
    notch(loft([(dot, -.56), (inset(body, .26), -.56), (inset(body, .05), -.46), (body, -.38), (body, .12), (dot, .12)], brushed))
    hole = around(rrect(2.8, 2.84, .24)); notch(loft([(hole, .118), (body, .118), (inset(body, .012), .135), (inset(body, .075), .195), (inset(body, .10), .20), (hole, .20), (hole, .118)], pol))  # polierte Fase
    # Lünette: folgt dem Gehäuse, gewölbt und poliert
    bo, bi = outline([(1.10, 2.08), (1.125, 1.98), (1.20, 1.82), (1.36, 1.66), (1.58, 1.49), (1.71, 1.30), (1.75, 1.05), (1.75, .7)]), around(rrect(2.72, 2.76, .24))
    mix = lambda t: [(a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t) for a, b in zip(bo, bi)]
    loft([(bo, .18), (bo, .245), (inset(bo, .012), .27), (inset(bo, .035), .287)] + [(mix(t), .285 + .075 * math.sin(pi * min(1, t * .82 + .06)) ** .8) for t in (.12, .22, .34, .46, .58, .70, .80, .88, .94)] + [(bi, .315), (inset(bi, .02), .295), (inset(bi, .03), .24), (inset(bi, .07), .17)], pol, 50)
    loft([(inset(bo, -.022), .19), (inset(bo, -.022), .206), (bo, .206)], slot)  # Schattenfuge
    # Saphirglas: nur die geschliffene Kante ist zu sehen
    loft([(inset(bi, .022), .27), (inset(bi, .026), .318), (inset(bi, .055), .334), (inset(bi, .062), .330)], mat('Glaskante', (.62, .72, .74), .05, 1), 60)
    random.seed(2)
    def screw(p, loc, r=.078, tilt=0):
        g = grp(p, loc, (tilt, 0, 0)); a = random.uniform(0, pi)
        lathe(fillet([(r * 1.26, -.05), (r * 1.26, .006, .004), (r * 1.06, .002), (r * 1.06, -.05)], 3), slot, g, n=40)
        lathe(fillet([(r, -.04), (r, .020, .010), (r * .7, .030, .02), (0, .033)], 4), pol, g, n=40); box((r * 1.96, r * .26, .012), slot, (0, 0, .029), 0, g, (0, 0, a))
    for x, y in ((.83, 1.76), (1.545, .86)):
        for a in (1, -1):
            for b in (1, -1): screw(f, (a * x, b * y, (.362 if y > 1 else .350) - bend(y)), .088, -b * .20 if y > 1 else 0)
    # Zifferblatt
    Z = .17
    plate([rrect(2.80, 2.84, .24)], .02, mat('Blatt', (.74, .745, .745), .45, .1), .002, f, (0, 0, Z - .02))
    def num(s, side, t, w, s0=.875, s1=1.275):
        """Römische Zahl: zum Mittelpunkt hin geschert, wie beim Original."""
        c = bpy.data.curves.new('Zahl', 'FONT'); c.body = s; c.font = bpy.data.fonts.load(FONTS + 'Supplemental/Times New Roman Bold.ttf', check_existing=True); c.space_character = .88
        o = bpy.data.objects.new('Zahl', c); scene.collection.objects.link(o); bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
        xs, ys = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]; x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        for v in me.vertices:
            r = s0 + (s1 - s0) * (v.co.y - y0) / (y1 - y0); u = t * r + ((v.co.x - x0) / (x1 - x0) - .5) * w
            v.co = {'t': (u, r, 0), 'r': (r, -u, 0), 'b': (-u, -r, 0), 'l': (-r, u, 0)}[side]
        put(bpy.data.objects.new('Zahl', me), f, (0, 0, Z + .003), m=ink)
    k = .55
    for s, side, t, w in (('XI', 't', -k, .37), ('XII', 't', 0, .48), ('I', 't', k, .15), ('II', 'r', -k, .27), ('III', 'r', 0, .38), ('IIII', 'r', k, .50), ('V', 'b', -k, .34), ('VI', 'b', 0, .42), ('VII', 'b', k, .52), ('VIII', 'l', -k, .62), ('IX', 'l', 0, .38), ('X', 'l', k, .33)): num(s, side, t, w)
    for a, b in ((1.62, 1.605), (1.45, 1.435)): plate([rrect(a, a, .09), rrect(b, b, .085)], .002, ink, .0002, f, (0, 0, Z))
    for i in range(60):
        a = 2 * pi * i / 60; x, y = math.sin(a), math.cos(a); m = max(abs(x), abs(y)); p, e = Vector((x / m, y / m)), Vector((y, -x)) * (.022 if i % 5 == 0 else .005)
        if abs(abs(x) - abs(y)) < .06: continue
        plate([[p * .72 - e, p * .72 + e, p * .808 + e, p * .808 - e]], .002, ink, .0002, f, (0, 0, Z))
    # Schriftzug aus dem Referenzbild
    red = mat('Rot', (.72, .010, .006), .42, coat=.15); nt = red.node_tree
    im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(f'{HERE}/santos-schrift.png'); im.image.colorspace_settings.name = 'Non-Color'
    nt.links.new(im.outputs[0], nt.nodes['Principled BSDF'].inputs['Alpha'])
    pl = mesh([(-1.39, -1.46, 0), (1.41, -1.46, 0), (1.41, 1.44, 0), (-1.39, 1.44, 0)], [(0, 1, 2, 3)], red, f, (0, 0, Z + .008), smooth=False)
    uv = pl.data.uv_layers.new(); vs = pl.data.vertices
    for l in pl.data.loops: c = vs[l.vertex_index].co; uv.data[l.index].uv = ((c.x + 1.39) / 2.8, (c.y + 1.46) / 2.9)
    text('SWISS    MADE', .032, .001, ink, p=f, loc=(0, -1.335, Z + .003))
    # Zeiger wie im Bild
    def sword(tip, w, z, back=.12):
        a = math.atan2(tip[1], tip[0]); L = math.hypot(*tip)
        plate([[(-back, -w * .35), (.1, -w * .4), (L * .78, -w / 2), (L * .9, -w * .4), (L, 0), (L * .9, w * .4), (L * .78, w / 2), (.1, w * .4), (-back, w * .35)]], .022, hand, .009, f, (0, 0, z), (0, 0, a))
    sword((-.67, .46), .115, Z + .03); sword((.98, .66), .095, Z + .055)
    a = math.atan2(-1.17, -.33); plate([[(-.36, -.018), (0, -.016), (1.21, -.006), (1.21, .006), (0, .016), (-.36, .018)]], .012, hand, .004, f, (0, 0, Z + .085), (0, 0, a))
    disc(.125, .09, hand, .03, p=f, loc=(0, 0, Z + .015)); disc(.035, .02, pol, .008, p=f, loc=(0, 0, Z + .10))
    # Krone mit blauem Stein
    plate([fillet([(1.85, 1.10), (2.08, .84, .12), (2.20, .46, .07), (2.03, .37, .04), (2.03, -.37, .04), (2.20, -.46, .07), (2.08, -.84, .12), (1.85, -1.10)], 6, True)], .46, brushed, .07, f, (0, 0, -.36))
    kr = grp(f, (1.90, 0, -.13), (0, pi / 2, 0))
    lathe(fillet([(0, 0), (.20, 0), (.20, .05), (.29, .05, .02), (.33, .11, .03), (.33, .30, .04), (.22, .40, .03), (0, .40)], 5), pol, kr, sides=8, sharp=15)
    for i in range(8): tube([(.335 * math.cos(q) * .93, .335 * math.sin(q) * .93, z) for q in [2 * pi * (i + .5) / 8] for z in (.12, .29)], .016, slot, kr, smooth=False)
    lathe(fillet([(.215, .38), (.215, .415, .01), (.175, .415, .01), (.175, .38)], 3), pol, kr)
    lathe([(.172 * math.cos(q), .39 + .15 * math.sin(q)) for q in [pi / 2 * i / 12 for i in range(13)]], mat('Stein', (.01, .035, .26), .05, coat=1), kr)
    # Stahlband: runder, geschlossener Reif. Jedes Glied mit gewölbtem Rücken, polierter Kante und zwei Schrauben
    Ry, Rz, y0 = 3.02, 2.70, 2.53; t0 = math.acos(y0 / Ry); zc = -.27 - Rz * math.sin(t0)
    line, L = spline([(Ry * math.cos(t), zc + Rz * math.sin(t)) for t in [t0 - (pi + 2 * t0) * i / 90 for i in range(91)]], 800); cnt = round(L / .41); st = L / cnt
    def link_(w, l, h, m, g, z=0):  # Rücken quer gewölbt, Enden abgerundet
        prof = fillet([(-l / 2 + .02, -h / 2, .02), (l / 2 - .02, -h / 2, .02), (l / 2, h * .30, .03), (l / 2 - .045, h / 2, .05), (-l / 2 + .045, h / 2, .05), (-l / 2, h * .30, .03)], 6, True)
        o = plate([prof], w, m, .022, g); o.parent.rotation_euler = (pi / 2, 0, pi / 2); o.parent.location = (-w / 2, 0, z); return o
    for e_ in (-1, 1):  # Anstoß zwischen den Hörnern
        g = grp(f, (0, e_ * 2.30, -.06), (-e_ * rad(25), 0, 0)); link_(2.26, .44, .36, link, g)
        for x in (-1, 1): screw(g, (x * .80, 0, .178), .115)
    for i in range(cnt):
        t = (i + .5) / cnt; j = min(int(t * 799), 797); a, b = line[j], line[j + 1]; d = (b - a).normalized(); back = abs(2 * t - 1) < .16
        w = 2.24 - .42 * min(1, (1 - abs(2 * t - 1)) * 1.7)
        n = Vector((0, -d.y, d.x))
        if n.dot(Vector((0, a.x, a.y - zc))) < 0: n = -n
        y = Vector((0, d.x, d.y)); x = y.cross(n); g = grp(f); g.rotation_mode = 'QUATERNION'
        M = Matrix((x, y, n)).transposed(); g.location = (0, a.x, a.y); g.rotation_quaternion = M.to_quaternion()
        link_(w, st * .965, .25, link, g)
        box((w * .86, st * 1.1, .10), slot, (0, 0, -.03), .02, g)  # dunkle Fuge und Gelenk
        for e_ in (-1, 1): link_(.05, st * .975, .258, pol, grp(g, (e_ * (w / 2 - .012), 0, 0)))  # polierte Flanke
        if not back:
            for e_ in (-1, 1): screw(g, (e_ * (w / 2 - .27), 0, .125), .098)
        elif abs(2 * t - 1) < .05: box((w * .5, st * .5, .03), pol, (0, 0, .125), .012, g)  # Schließe
    return dict(az=27, el=20, shine=.45, soft=((-7.6, -3.6, .4), (5, 8.5)), glow=.10, ev=-.25, env=(.24, .9, .8))


def baum():
    random.seed(11)
    bark = mat('Rinde', (.16, .085, .04), .85, bump=((7, 7, 3), 1, .05)); g = gold()
    pot = mat('Topf', (.88, .87, .83), .35, coat=.5); lathe(fillet([(0, 0), (.50, 0, .05), (.72, .78, .05), (.78, .80, .03), (.78, .94, .03), (.68, .94, .02), (.64, .80), (0, .80)], 6), pot)
    lathe([(.66, .80), (.4, .85), (0, .88)], mat('Erde', (.05, .032, .02), .95, bump=((22, 22, 22), 1, .06)))
    tube([(0, 0, .8), (.10, -.02, 1.15), (-.06, .03, 1.55), (.05, 0, 1.95), (0, 0, 2.35)], .13, bark, radii=[1.25, .95, .8, .6, .3])
    tips = [(-.78, -.10, 2.12), (.80, -.05, 2.22), (-.42, -.35, 2.62), (.45, -.25, 2.72), (0, .1, 3.02), (-.2, .55, 2.5), (.45, .5, 2.45)]
    for i, t in enumerate(tips):
        s = 1.45 + .09 * i; tube([(0, 0, s), (t[0] * .45, t[1] * .45, s + .22), Vector(t) - Vector((0, 0, .08))], .05, bark, radii=[1.1, .8, .4])
    leafs = [mat('Blatt', c, .45, coat=.25) for c in ((.03, .24, .09), (.05, .33, .13), (.09, .42, .17))]
    shape = [(0, 0, 0), (.055, .06, .018), (.06, .13, .02), (0, .24, 0), (-.06, .13, .02), (-.055, .06, .018), (0, .11, -.005)]
    faces = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (5, 0, 6)]
    for m in range(3):
        v, f = [], []
        for t in tips:
            R = .50
            for _ in range(105):
                d = Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))).normalized(); q = Vector(t) + Vector((d.x * R * 1.05, d.y * R, d.z * R * .62)) * random.uniform(.55, 1)
                M = Matrix.Translation(q) @ (d + Vector((0, 0, .35))).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(random.uniform(0, 2 * pi), 4, 'Z') @ Matrix.Rotation(rad(random.uniform(0, 45)), 4, 'X') @ Matrix.Scale(random.uniform(.8, 1.2), 4)
                n = len(v); v += [M @ Vector(s) for s in shape]; f += [tuple(a + n for a in x) for x in faces]
        mesh(v, f, leafs[m], sharp=60)
    # zehn Münzen, je eine für Tausend
    for x, y, z in ((-1.02, -.52, 1.80), (-.62, -.72, 2.02), (-.30, -.62, 1.62), (.30, -.66, 1.88), (.70, -.64, 1.64), (1.06, -.48, 1.92), (-.80, -.70, 2.52), (-.10, -.78, 2.42), (.60, -.72, 2.40), (.16, -.62, 2.96)):
        c = grp(loc=(x, y, z), rot=(pi / 2, 0, rad(random.uniform(-22, 22))))
        lathe(fillet([(0, -.028), (.18, -.028, .012), (.18, .028, .012), (.150, .028, .006), (.146, .014), (0, .014)], 4), g, c, n=48)
        text('€', .18, .03, g, p=c, loc=(0, 0, .022), bevel=.004, bold=.008); tube([(x, y, z + .17), (x, y + .03, z + .42)], .007, g, smooth=False)
    return dict(az=0, el=9)


def wuerfel():
    core = mat('Kern', (.012, .013, .014), .3, coat=.4)
    col = {k: mat(k, c, .22, coat=.8) for k, c in dict(t=(.90, .91, .90), f=(.02, .42, .20), r=(.78, .035, .04), b=(.02, .10, .55), l=(.95, .28, .02), d=(.95, .70, .03)).items()}
    s, e = .98, .84
    for k in range(3):
        g = grp(loc=(0, 0, k + .5), rot=(0, 0, rad(32) if k == 2 else 0))
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                box((s, s, s), core, (i, j, 0), .09, g, seg=5); a = [rrect(e, e, .16)]; h = s / 2 - .008
                if j == -1: plate(a, .03, col['f'], .012, g, (i, j - h, 0), UP)
                if j == 1: plate(a, .03, col['b'], .012, g, (i, j + h, 0), (-pi / 2, 0, 0))
                if i == 1: plate(a, .03, col['r'], .012, g, (i + h, j, 0), (0, pi / 2, 0))
                if i == -1: plate(a, .03, col['l'], .012, g, (i - h, j, 0), (0, -pi / 2, 0))
                if k == 2: plate(a, .03, col['t'], .012, g, (i, j, h))
                elif k == 1: plate(a, .03, core, .012, g, (i, j, h))
    return dict(az=38, el=26, glow=.25)


def claude():
    m = mat('Ton', (.72, .19, .085), .34, coat=.55)
    plate(svg('claude', 1.2)[0], .52, m, .05, rot=UP, res=8)
    return dict(az=20, el=10, glow=.25)


def tiktok():
    plate([rrect(3.7, 3.7, .86, steps=20)], .62, mat('Kachel', (.012, .012, .014), .2, coat=1), .10, rot=UP, res=10)
    r, w, c = svg('tiktok'); xy = [q for l in r + w + c for q in l]; mx, my = ((min(q[i] for q in xy) + max(q[i] for q in xy)) / 2 * .94 for i in (0, 1))
    g = grp(loc=(-mx, -.60, -my), rot=UP); g.scale = (.94, .94, 1)
    for p, col, h in ((r, (1, .0, .075), .20), (c, (.0, .87, .83), .22), (w, (.93, .93, .94), .27)): plate(p, h, mat('Note', col, .3, coat=.6), .012, g)
    return dict(az=20, el=11)


def zimmer():
    wall = mat('Wand', (.80, .78, .73), .9); fl = wood('Boden', (.36, .20, .10), (.52, .32, .17), (1.2, 12, 5)); alu = mat('Alu', (.72, .73, .75), .28, 1); blk = black(); w = mat('Rahmen', (.9, .9, .88), .4)
    A, H, T = 4.2, 2.75, .12; a = A / 2
    box((A + T, A + T, .14), wall, (-T / 2, T / 2, -.09), .01)
    for i in range(12): box((A, A / 12 - .008, .03), fl, (0, -a + A / 12 * (i + .5), -.005), .004)
    box((T, A + T, H), wall, (-a - T / 2, T / 2, H / 2 - .02), .006)
    x0, x1, z0, z1 = -.95, .75, 1.30, 2.42; y = a + T / 2  # Fensteröffnung
    box((x0 + a, T, H), wall, ((x0 - a) / 2, y, H / 2 - .02), .004); box((a - x1, T, H), wall, ((x1 + a) / 2, y, H / 2 - .02), .004)
    box((x1 - x0, T, z0), wall, ((x0 + x1) / 2, y, z0 / 2 - .02), .004); box((x1 - x0, T, H - z1 - .02), wall, ((x0 + x1) / 2, y, (H - .02 + z1) / 2), .004)
    xm, zm = (x0 + x1) / 2, (z0 + z1) / 2; r = .06
    for z in (z0 + r / 2, z1 - r / 2): box((x1 - x0, .10, r), w, (xm, y, z), .01)
    for x in (x0 + r / 2, xm, x1 - r / 2): box((r, .10, z1 - z0), w, (x, y, zm), .01)
    box((x1 - x0 + .16, .20, .05), w, (xm, a - .02, z0 - .02), .012)
    sky = mat('Himmel', (1, .60, .33), glow=1.5); nt = sky.node_tree; co = nt.nodes.new('ShaderNodeTexCoord'); se = nt.nodes.new('ShaderNodeSeparateXYZ'); ra = nt.nodes.new('ShaderNodeValToRGB')
    ra.color_ramp.elements[0].color = (1, .50, .20, 1); ra.color_ramp.elements[1].color = (.16, .30, .62, 1); ra.color_ramp.elements.new(.45).color = (.95, .55, .42, 1)
    nt.links.new(co.outputs['Generated'], se.inputs[0]); nt.links.new(se.outputs['Z'], ra.inputs[0]); nt.links.new(ra.outputs[0], nt.nodes['Principled BSDF'].inputs['Emission Color'])
    box((x1 - x0, .01, z1 - z0), sky, (xm, y + .04, zm), 0)
    # Matratze auf dem Boden
    m = grp(loc=(-a + .86, -.62, .02)); sheet = mat('Laken', (.86, .85, .82), .9, sheen=.2, bump=((5, 5, 5), .25, .03))
    box((1.42, 2.55, .30), sheet, (0, 0, .15), .09, m, seg=8)
    cushion((1.02, .56, .26), mat('Kissen', (.90, .89, .86), .9, sheen=.2, bump=((6, 6, 6), .35, .03)), m, (0, .90, .39), (rad(6), 0, rad(3)), wob=.05)
    bm_ = cushion((1.60, 1.62, .34), mat('Decke', (.03, .17, .11), .92, sheen=.35, bump=((4.5, 4.5, 4.5), .8, .07)), m, (.02, -.50, .24), e=.16, wob=.05)
    # Schreibtisch
    d = grp(loc=(.80, a - .50, .01)); top = wood('Tisch', (.42, .25, .12), (.60, .39, .21), (1.6, 14, 14))
    box((2.15, .86, .06), top, (0, 0, .92), .014, d)
    for x in (-1, 1):
        for q in (-.36, .36): box((.05, .05, .90), blk, (x, q, .45), .008, d)
        box((.05, .72, .05), blk, (x, 0, .875), .008, d)
    def screen(p, w_, h_, lines, y_):
        box((w_, .004, h_), mat('Bild', (.012, .03, .035), glow=1.2), (0, y_, 0), 0, p); random.seed(5)
        cs = [mat('Zeile', c, glow=2.2) for c in ((.12, .9, .5), (.9, .92, .9), (.95, .45, .2))]
        for i in range(lines):
            l = random.uniform(.25, .72) * w_ * .8; ind = random.choice((0, .06, .12)) * w_
            box((l, .002, h_ / lines * .32), cs[random.choice((0, 0, 1, 1, 2))], (-w_ / 2 + w_ * .08 + ind + l / 2, y_ - .004, h_ / 2 - h_ * .08 - h_ * .86 * (i + .5) / lines), 0, p)
    mo = grp(d, (.42, .14, 1.44)); box((1.10, .04, .64), blk, (0, 0, 0), .014, mo); screen(mo, 1.05, .59, 9, -.0225)
    box((.09, .04, .34), alu, (0, .045, -.32), .012, mo); box((.38, .24, .022), alu, (0, .02, -.478), .01, mo)
    lp = grp(d, (-.55, -.02, .952), (0, 0, rad(14))); box((.62, .43, .022), alu, (0, 0, .011), .01, lp); box((.52, .18, .003), blk, (0, .07, .0225), .001, lp); box((.20, .11, .002), mat('Feld', (.6, .61, .63), .35, 1), (0, -.12, .0225), .001, lp)
    li = grp(lp, (0, .215, .022), (rad(-18), 0, 0)); box((.62, .014, .41), alu, (0, 0, .205), .006, li); sc = grp(li, (0, 0, .208)); screen(sc, .585, .37, 7, -.0085)
    return dict(az=45, el=27, key=.75)


def urlaub():
    """Aufgeklappter Koffer, in dem der Urlaub schon steckt. Am Griff ein Anhänger mit €: selbst bezahlt."""
    random.seed(4); W, D, H, L, T, R = 3.7, 2.35, .66, .40, .07, .36
    hull = mat('Schale', (.016, .20, .11), .32, coat=.6); alu = mat('Alu', (.72, .73, .75), .25, 1); blk = black(); g_ = gold()
    def shell(h, m, p=None, loc=(0, 0, 0)):
        prof = [(.16, 0), (.10, .012), (.05, .045), (.015, .10), (0, .17), (0, h), (T, h), (T, .16), (T + .04, .10), (T + .12, T)]
        rows = [[(x, y, z) for x, y in rrect(W - 2 * i, D - 2 * i, R - i * .8)] for i, z in prof]; n = len(rows[0])
        f = [(a * n + j, a * n + (j + 1) % n, (a + 1) * n + (j + 1) % n, (a + 1) * n + j) for a in range(len(rows) - 1) for j in range(n)]
        mesh(sum(rows, []), f + [tuple(range(n)), tuple(range(len(rows) * n - n, len(rows) * n))], m, p, loc)
        plate([rrect(W + .05, D + .05, R + .02), rrect(W - 2 * T - .01, D - 2 * T - .01, R - T)], .075, alu, .02, p, (loc[0], loc[1], loc[2] + h - .05))
    shell(H, hull)
    # Deckel mit Abendhimmel
    lid = grp(loc=(0, D / 2 + .03, H), rot=(rad(79), 0, 0)); shell(L, hull, lid, (0, D / 2 + .02, -L))
    sky = mat('Himmel', (1, .6, .3), .6, glow=.6); nt = sky.node_tree; co = nt.nodes.new('ShaderNodeTexCoord'); se = nt.nodes.new('ShaderNodeSeparateXYZ'); ra = nt.nodes.new('ShaderNodeValToRGB'); e = ra.color_ramp.elements
    e[0].color = (1, .30, .10, 1); e[1].color = (.02, .20, .50, 1); e.new(.40).color = (1, .48, .22, 1); e.new(.68).color = (.22, .48, .62, 1)
    nt.links.new(co.outputs['Generated'], se.inputs[0]); nt.links.new(se.outputs['Y'], ra.inputs[0])
    for k in ('Base Color', 'Emission Color'): nt.links.new(ra.outputs[0], nt.nodes['Principled BSDF'].inputs[k])
    q = rrect(W - 2 * T - .02, D - 2 * T - .02, R - T); mesh([(x, y, 0) for x, y in q], [tuple(range(len(q)))], sky, lid, (0, D / 2 + .02, -.20), smooth=False)
    disc(.33, .03, mat('Sonne', (1, .78, .25), glow=2.4), .01, p=lid, loc=(.10, .74, -.19))
    cloud = mat('Wolke', (.95, .95, .95), .9, glow=.25)
    for a, b, r in ((-.20, 0, .10), (0, .05, .15), (.20, 0, .11)): cushion((r * 2.6, r * 1.7, .12), cloud, lid, (1.16 + a, 1.64 + b, -.13), e=1, k=20)
    # Strand und Meer
    iw, id_, ir, sea = W / 2 - T - .005, D / 2 - T - .005, R - T, .50
    def sand(x, y): return .30 + .42 * math.exp(-((x + .28) / 1.25) ** 4 - ((y - .42) / .74) ** 4) + .022 * noise.noise((x * 2.6, y * 2.6, 0))
    def field(nx, ny, z):
        v = []
        for j in range(ny + 1):
            y = -id_ + 2 * id_ * j / ny; c = max(0, abs(y) - (id_ - ir)); w = iw - ir + math.sqrt(max(0, ir * ir - c * c))
            v += [((x := -w + 2 * w * i / nx), y, z(x, y)) for i in range(nx + 1)]
        return v, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    def tint(o, m, pick_):  # Farbe je Punkt
        a = o.data.color_attributes.new('Farbe', 'FLOAT_COLOR', 'POINT')
        for i, vx in enumerate(o.data.vertices): a.data[i].color = (*pick_(vx.co), 1)
        n = m.node_tree; t = n.nodes.new('ShaderNodeVertexColor'); t.layer_name = 'Farbe'; n.links.new(t.outputs[0], n.nodes['Principled BSDF'].inputs['Base Color'])
    mix = lambda a, b, t: tuple(p_ + (q_ - p_) * min(1, max(0, t)) for p_, q_ in zip(a, b))
    m = mat('Sand', (.86, .66, .40), .95, bump=((38, 38, 38), .5, .012)); tint(mesh(*field(150, 100, sand), m, sharp=180), m, lambda c: mix((.55, .38, .20), (.90, .70, .44), (c.z - sea - .01) / .05))
    m = mat('Meer', (.03, .55, .58), .10, coat=1, bump=((5, 8, 5), .35, .03))
    def water(c):
        t = sea - sand(c.x, c.y) + .012 * noise.noise((c.x * 7, c.y * 7, 3))
        return mix((.96, .98, .97), (.20, .78, .74), (t - .014) / .016) if t < .035 else mix((.12, .70, .66), (.0, .26, .40), (t - .035) / .16)
    tint(mesh(*field(260, 170, lambda x, y: sea + .010 * noise.noise((x * 3, y * 5, 1))), m, sharp=180), m, water)
    # Palme
    bark = mat('Rinde', (.33, .20, .10), .85, bump=((30, 30, 8), .6, .02)); foot = Vector((-1.12, .42, .62)); line, _ = spline([foot, (-1.10, .36, 1.35), (-.92, .28, 2.10), (-.60, .20, 2.78)], 22)
    for i, (a, b) in enumerate(zip(line, line[1:])):
        r = .125 - .055 * i / 21; o = lathe([(r * .82, -.01), (r * 1.10, (b - a).length), (0, (b - a).length)], bark, loc=a, n=24); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (b - a).to_track_quat('Z', 'Y')
    top = line[-1]; leafs = [mat('Wedel', c, .42, coat=.3) for c in ((.03, .27, .09), (.06, .38, .13))]
    for i in range(11):
        an = 2 * pi * i / 11 + .2; dr = Vector((math.cos(an), math.sin(an), 0)); sd = Vector((-dr.y, dr.x, 0)); l = random.uniform(1.0, 1.18); lift = random.uniform(.22, .48); v, f = [], []
        at = lambda t: top + dr * l * t * (1 - .12 * t) + Vector((0, 0, lift * 4 * t * (1 - t) * .62 - .30 * t ** 2.4))
        tube([at(k / 6) for k in range(7)], .016, leafs[0], radii=[1.4 - k * .18 for k in range(7)])
        for k in range(3, 34):
            t = k / 34; c, n2 = at(t), at(min(1, t + .03)); fw = (n2 - c).normalized(); ln = .36 * math.sin(pi * min(1, t * .86 + .12)) ** .7
            for s_ in (-1, 1):
                tip = c + sd * s_ * ln * .80 + fw * ln * .55 + Vector((0, 0, -ln * .42)); mid = (c + tip) / 2 + Vector((0, 0, ln * .07)); w = fw * .024
                b = len(v); v += [c - w * .6, c + w * .6, mid + w, tip, mid - w]; f += [(b, b + 1, b + 2, b + 4), (b + 4, b + 2, b + 3)]
        mesh(v, f, leafs[i % 2], smooth=False)
    nut = mat('Kokosnuss', (.16, .085, .04), .7, bump=((25, 25, 25), .5, .02))
    for x, y in ((-.10, -.10), (.09, -.12), (.0, .08)): cushion((.19, .19, .21), nut, None, top + Vector((x, y, -.10)), e=1, k=20)
    # Sonnenschirm und Liege
    teak = wood('Teak', (.34, .19, .09), (.52, .31, .16), (3, 20, 20)); w_, gr = mat('Stoff', (.92, .91, .87), .85, sheen=.2), mat('Stoff grün', (.03, .36, .20), .85, sheen=.2)
    u = grp(loc=(.74, .56, .62), rot=(rad(5), rad(9), 0)); tube([(0, 0, -.05), (0, 0, 1.46)], .022, teak, u, smooth=False); N, K = 10, 8
    for i in range(N):
        v, f = [], []
        for a in range(K + 1):
            for b in range(K + 1):
                t, ph = a / K, 2 * pi * (i + b / K) / N; r = .74 * t * (1 - .05 * math.sin(pi * b / K) * t); v.append((r * math.cos(ph), r * math.sin(ph), 1.44 - .34 * t ** 1.7 - .03 * math.sin(pi * b / K) * t))
        f = [(a * (K + 1) + b, a * (K + 1) + b + 1, (a + 1) * (K + 1) + b + 1, (a + 1) * (K + 1) + b) for a in range(K) for b in range(K)]
        o = mesh(v, f, (gr, w_)[i % 2], u); sol = o.modifiers.new('Dicke', 'SOLIDIFY'); sol.thickness = .014
    cushion((.07, .07, .09), g_, u, (0, 0, 1.47), e=1, k=16)
    c = grp(loc=(.08, .30, .72), rot=(0, 0, rad(-28))); c.scale = (1.18,) * 3
    for y in (-.17, .17):
        box((1.0, .035, .04), teak, (0, y, .17), .01, c)
        for x in (-.40, .40): box((.035, .035, .20), teak, (x, y, .08), .008, c)
    box((.64, .33, .07), w_, (.18, 0, .225), .03, c); bk = grp(c, (-.14, 0, .20), (0, rad(38), 0)); box((.48, .33, .07), w_, (-.23, 0, .03), .03, bk); box((.48, .37, .025), teak, (-.23, 0, -.02), .008, bk)
    cushion((.13, .27, .08), gr, bk, (-.38, 0, .09), e=.5, k=20); box((.17, .345, .076), gr, (.36, 0, .226), .03, c)
    # Beschläge, Griff und Anhänger
    y = -D / 2
    for x in (-1.12, 1.12):
        box((.30, .05, .34), alu, (x, y - .025, H - .06), .02); box((.17, .03, .19), blk, (x, y - .058, H - .07), .012)
    for x in (-.36, .36): box((.13, .10, .15), alu, (x, y - .04, .36), .03)
    tube([(-.36, y - .08, .36), (-.33, y - .20, .345), (-.20, y - .245, .34), (.20, y - .245, .34), (.33, y - .20, .345), (.36, y - .08, .36)], .046, blk)
    for x in (-W / 2 + .25, W / 2 - .25):
        for y_ in (-D / 2 + .25, D / 2 - .25): disc(.10, .06, blk, .02, loc=(x, y_, -.045))
    tube([(.17, y - .245, .40), (.24, y - .31, .35), (.21, y - .32, .24), (.12, y - .30, .28)], .011, g_, cyclic=True)
    t = grp(loc=(.20, y - .335, .245), rot=(rad(66), 0, rad(-14))); lathe(fillet([(0, -.026), (.235, -.026, .012), (.235, .026, .012), (.205, .026, .006), (.20, .012), (0, .012)], 4), g_, t, (0, -.215, 0), n=64)
    text('€', .24, .03, g_, p=t, loc=(0, -.215, .022), bevel=.005, bold=.01)
    return dict(az=-17, el=17)


def gehirn():
    """Menschliches Gehirn. Die Windungen wachsen auf der Oberfläche wie ein Turing-Muster, Zentral- und Seitenfurche sind vorgegeben."""
    import numpy as np
    rng = np.random.default_rng(7); step = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
    def blob(parts, voxel, soft, flat=None):
        """Ellipsoide (Mitte, Radien, Neigung) zu einer glatten Haut verschmolzen. flat: ebene Innenseite bei x = flat."""
        bm = bmesh.new()
        for c, r, t in parts:
            new = bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)['verts']; M = Matrix.Translation(c) @ Matrix.Rotation(rad(t), 4, 'X') @ Matrix.Diagonal((*r, 1))
            for q in new:
                q.co = M @ q.co
                if flat is not None: q.co.x = max(flat, q.co.x)
        me = bpy.data.meshes.new('Roh'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('Roh', me); scene.collection.objects.link(o)
        a = o.modifiers.new('Haut', 'REMESH'); a.mode = 'VOXEL'; a.voxel_size = voxel
        a = o.modifiers.new('Weich', 'SMOOTH'); a.iterations = soft; a.factor = .5
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); n = len(e.vertices)
        V, N, E = np.empty(n * 3), np.empty(n * 3), np.empty(len(e.edges) * 2, int)
        e.vertices.foreach_get('co', V); e.vertices.foreach_get('normal', N); e.edges.foreach_get('vertices', E); F = [tuple(p.vertices) for p in e.polygons]
        bpy.data.objects.remove(o); return V.reshape(-1, 3), N.reshape(-1, 3), E.reshape(-1, 2), F
    def skin(V, F, tone, m, sx=1):
        me = bpy.data.meshes.new('Hirn'); me.from_pydata((V * (sx, 1, 1)).tolist(), [], [f[::sx] for f in F]); me.shade_smooth()
        ca = me.color_attributes.new('Farbe', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[tone, np.ones(len(tone))].astype(np.float32).ravel())
        o = put(bpy.data.objects.new('Hirn', me), m=m); s = o.modifiers.new('Fein', 'SUBSURF'); s.levels = 0; s.render_levels = 1
    def flesh(name, rough=.36):
        m = mat(name, (1, 1, 1), rough, coat=.22, bump=((26, 26, 26), .10, .01)); nt = m.node_tree; p = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeVertexColor'); t.layer_name = 'Farbe'
        nt.links.new(t.outputs[0], p.inputs['Base Color']); p.inputs['Coat Roughness'].default_value = .22
        p.inputs['Subsurface Weight'].default_value = .30; p.inputs['Subsurface Radius'].default_value = (1, .35, .25); p.inputs['Subsurface Scale'].default_value = .05
        return m
    mix = lambda a, b, t: np.array(a) * (1 - t[:, None]) + np.array(b) * t[:, None]
    m = flesh('Hirnrinde'); hi, lo = (.80, .37, .32), (.20, .020, .032)
    for sx in (1, -1):
        V, N, E, F = blob([((.07, -.34, .09), (.55, .58, .45), 0), ((.08, .02, .19), (.59, .66, .45), 0), ((.08, .38, .15), (.56, .50, .43), 0), ((.08, .70, .01), (.43, .35, .32), 0), ((.43, .00, -.27), (.25, .56, .20), -12)], .0105, 22, .014)
        n = len(V); i, j = np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]]; deg = np.bincount(i, minlength=n)
        def blur(u, k):
            for _ in range(k): u = .5 * u + .5 * np.bincount(i, u[j], n) / deg
            return u
        N = np.stack([blur(N[:, k], 40) for k in range(3)], 1); N /= np.linalg.norm(N, axis=1)[:, None]  # ruhige Richtung, sonst wirken die Windungen kantig
        # Vorgegebene Furchen: Zentralfurche von der Scheitelkante schräg nach vorn unten, Seitenfurche über dem Schläfenlappen
        groove, deep = np.zeros(n), np.zeros(n)
        for line, w in (([(.02, .16, .66), (.22, .10, .64), (.42, .02, .50), (.56, -.06, .30), (.62, -.12, .10)], .022), ([(.34, -.52, -.16), (.50, -.38, -.10), (.60, -.16, -.03), (.63, .10, .05), (.60, .34, .15)], .030)):
            for q in spline(line, 60)[0]:
                d = np.linalg.norm(V - np.array(q), axis=1); near = d < .16; groove[near] = np.maximum(groove[near], np.exp(-(d[near] / w) ** 2 * .35))
                if w > .025: deep[near] = np.maximum(deep[near], np.exp(-(d[near] / .05) ** 2))
        u = blur(rng.normal(size=n), 9); u /= u.std()
        for _ in range(70):
            a = blur(u, 9); b = blur(a, 48); u = np.tanh(5 * (a - b) + .06) - 1.6 * groove; u = np.clip(u, -1, 1)
        u = blur(u, 14); u = np.clip(u / np.sqrt(2 * blur(u * u, 60)) + .12, -1, 1); q_ = np.clip(np.arccos(np.clip(blur(u, 3), -1, 1)) / pi / .84, 0, 1); s = 1 - np.sqrt(1 - .99 * q_ ** 2.4)  # Querschnitt wie ein Rundbogen  # 0 auf der Windung, 1 in der Furche
        f1, f2 = blur(rng.normal(size=n), 14), blur(rng.normal(size=n), 60); f1 = f1 / f1.std() - f2 / f2.std() * .6  # feine Dellen auf den Windungen
        h = .032 - .160 * s - .05 * deep + .0036 * f1 * (1 - s); out = V + N * h[:, None]
        out = np.stack([blur(out[:, k], 4) for k in range(3)], 1); out[:, 0] = np.maximum(out[:, 0], .004)
        fine = blur(rng.normal(size=n), 60); fine /= fine.std()
        tone = mix(hi, lo, np.clip(s ** .7 * 1.15 + .4 * deep, 0, 1)) * (1 + .05 * fine)[:, None]
        skin(out, F, np.clip(tone, 0, 1), m, sx)
        # Kleinhirn mit feinen Querblättern
        V, N, E, F = blob([((.22, .60, -.41), (.34, .31, .23), 12), ((.06, .62, -.42), (.16, .27, .19), 12)], .0085, 10, .004)
        wob = np.array([noise.noise(q * 3.2) for q in map(Vector, V)]); ph = (V[:, 2] + .41) * 1.0 + .30 * (V[:, 1] - .58) + .035 * wob + .10 * (V[:, 0] - .2) ** 2
        s = (.5 + .5 * np.cos(ph / .034 * 2 * pi)) ** 2.2; skin(V + N * (.006 - .026 * s)[:, None], F, mix((.70, .30, .25), (.24, .035, .045), s * .9), m, sx)
    # Hirnstamm mit Brücke
    st = mat('Hirnstamm', (.72, .36, .29), .4, coat=.3, bump=((14, 14, 5), .15, .02)); line, _ = spline([(0, .16, -.16), (0, .20, -.38), (0, .25, -.57), (0, .29, -.74)], 40)
    v, f, K = [], [], 48
    for a, q in enumerate(line):
        t = a / 39; r = .150 - .055 * t + .055 * math.exp(-((t - .34) / .15) ** 2) - (.05 * ((t - .93) / .07) ** 2 if t > .93 else 0)
        v += [(q.x + r * 1.12 * math.cos(2 * pi * b / K), q.y + r * math.sin(2 * pi * b / K), q.z) for b in range(K)]
    f = [(a * K + b, a * K + (b + 1) % K, (a + 1) * K + (b + 1) % K, (a + 1) * K + b) for a in range(39) for b in range(K)] + [tuple(range(39 * K, 40 * K))]
    mesh(v, f, st, sharp=60)
    return dict(az=34, el=15, ring=1.05, glow=.4, key=1.05, fill=.35, mid=True)


def berg():
    """Berg für die Etappen eines Jahresziels. Der Weg wird als Punktfolge mitgegeben, die App legt darauf Etappen und Fortschritt."""
    import numpy as np
    from mathutils.geometry import delaunay_2d_cdt
    random.seed(11); R, H = 2.0, 2.25
    prof = lambda r: H * max(0, 1 - r / R) ** 1.22 + .10
    way = []
    for i in range(1921):  # Serpentinen auf der Vorderseite, unten weit, oben eng
        t = i / 1920; r = 1.74 * (1 - t) ** 1.05; a = rad(-46) * math.cos(pi * 4.5 * t); way.append((r * math.sin(a), -r * math.cos(a), prof(r)))
    # grobe Facetten
    pts = [(0, 0)]
    for k in range(1, 15):
        r = R * 1.02 * k / 14; n = max(6, round(2 * pi * r / .23))
        for j in range(n):
            a = 2 * pi * (j + random.uniform(-.3, .3)) / n; q = r + (random.uniform(-.05, .05) if k < 14 else .04); pts.append((q * math.cos(a), q * math.sin(a)))
    def height(x, y):
        r = math.hypot(x, y); z = prof(r) + (.34 * noise.noise(Vector((x * 1.7, y * 1.7, 3))) + .16 * noise.noise(Vector((x * 4, y * 4, 9)))) * min(1, r / .5) * min(1, max(0, (R - r) / .45))
        for cx, cy, h, w in ((-1.02, .62, 1.30, 1.0), (1.10, .50, 1.08, .92)): z = max(z, min(h * max(0, 1 - math.hypot(x - cx, y - cy) / w) ** .95 + .10, 9))
        return z
    vs, _, tris, *_ = delaunay_2d_cdt([Vector(q) for q in pts], [], [], 0, 1e-6); vz = [height(*q) for q in vs]
    A, B = 1500, 560; ph = np.linspace(0, 2 * pi, A, endpoint=False); rr = np.linspace(0, R, B)
    X, Y = rr[:, None] * np.cos(ph), rr[:, None] * np.sin(ph); Z = np.full(X.shape, .1); C = np.zeros((*X.shape, 3))
    for t in tris:
        (x0, y0), (x1, y1), (x2, y2) = (vs[i] for i in t); z0, z1, z2 = (vz[i] for i in t); den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-9: continue
        a = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / den; b = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / den; m = (a >= -1e-6) & (b >= -1e-6) & (a + b <= 1 + 1e-6)
        Z[m] = (a * z0 + b * z1 + (1 - a - b) * z2)[m]; zc = (z0 + z1 + z2) / 3; steep = abs(den) / max(1e-6, Vector((x1 - x0, y1 - y0, z1 - z0)).cross(Vector((x2 - x0, y2 - y0, z2 - z0))).length)
        g = random.uniform(.8, 1.25)
        if zc > 1.30 + random.uniform(-.13, .13): c = tuple(q * (.94 + .1 * (g - .8)) for q in (.60, .67, .69))
        elif zc > .92 + random.uniform(-.16, .16) or steep < .52: c = (.115 * g, .150 * g, .150 * g)
        else: c = (.022 * g, .125 * g, .078 * g)
        C[m] = c
    # Weg in den Hang legen
    W = np.array(way); D = np.full(X.shape, 9.); N = np.zeros(X.shape)
    for x, y, z in W:  # nur die Umgebung jedes Punktes ansehen
        r = math.hypot(x, y); i0, i1 = (int(np.clip((r + o) / R * (B - 1), 0, B)) for o in (-.16, .18)); w = pi if r < .2 else .2 / r; j = (np.arange(math.floor((math.atan2(y, x) - w) / (2 * pi) * A), math.ceil((math.atan2(y, x) + w) / (2 * pi) * A)) % A)
        ix = np.ix_(range(i0, i1), np.unique(j)); d = np.hypot(X[ix] - x, Y[ix] - y); m = d < D[ix]; D[ix] = np.where(m, d, D[ix]); N[ix] = np.where(m, z, N[ix])
    f = np.clip((D - .050) / .085, 0, 1); f = f * f * (3 - 2 * f); Z = N * (1 - f) + Z * f; C[D < .044] = (.50, .43, .31); C[(D >= .044) & (D < .056)] *= .6
    v = np.stack([X, Y, Z], -1).reshape(-1, 3).tolist() ; k = len(v)
    edge = [(R * .985 * math.cos(a), R * .985 * math.sin(a), -.10) for a in ph] + [(R * .93 * math.cos(a), R * .93 * math.sin(a), -.15) for a in ph] + [(0, 0, -.15)] * A
    fs = [(i * A + j, i * A + (j + 1) % A, (i + 1) * A + (j + 1) % A, (i + 1) * A + j) for i in range(B - 1 + 3) for j in range(A)]
    stone = mat('Fels', (1, 1, 1), .78); nt = stone.node_tree; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Farbe'; nt.links.new(at.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    me = bpy.data.meshes.new('Berg'); me.from_pydata(v + edge, [], fs); me.shade_smooth(); me.set_sharp_from_angle(angle=rad(14))
    ca = me.color_attributes.new('Farbe', 'FLOAT_COLOR', 'POINT'); col = np.ones((k + 3 * A, 4), np.float32); col[:k, :3] = C.reshape(-1, 3); col[k:, :3] = (.07, .085, .085); ca.data.foreach_set('color', col.ravel())
    put(bpy.data.objects.new('Berg', me), m=stone)
    ground = lambda x, y: float(Z[min(B - 1, round(math.hypot(x, y) / R * (B - 1))), round((math.atan2(y, x) % (2 * pi)) / (2 * pi) * A) % A])
    # Tannen
    fir, bark = [mat('Tanne', c, .7) for c in ((.018, .20, .115), (.030, .27, .16), (.012, .14, .085))], mat('Stamm', (.16, .09, .05), .8); got = []
    for _ in range(1500):
        if len(got) > 62: break
        a = random.uniform(0, 2 * pi); r = random.uniform(1.0, 1.88); x, y = r * math.cos(a), r * math.sin(a)
        if min(math.hypot(x - q[0], y - q[1]) for q in way[::8]) < .15 or any(math.hypot(x - q[0], y - q[1]) < .10 for q in got) or ground(x, y) > .92: continue
        got.append((x, y)); s_ = random.uniform(.75, 1.25); g = grp(None, (x, y, ground(x, y) - .02), (0, 0, a)); g.scale = (s_,) * 3; m = random.choice(fir)
        lathe([(0, 0), (.014, 0), (.014, .05)], bark, g, n=8)
        for z, w, h in ((.035, .070, .10), (.085, .056, .09), (.130, .040, .085)): lathe([(0, z), (w, z), (.002, z + h)], m, g, n=9, sharp=20)
    # Fahne am Gipfel
    top = prof(0); g = grp(None, (.045, .03, top - .03), (0, 0, rad(-6))); tube([(0, 0, 0), (0, 0, .42)], .011, steel(), g, smooth=False); disc(.02, .02, gold(), .006, p=g, loc=(0, 0, .415))
    n = 24; fl = [(.012 + .30 * i / n, .030 * math.sin(i / n * 7) * (i / n), .395 - .20 * j - (.10 - .20 * j) * (i / n) * .94) for i in range(n + 1) for j in (0, 1)]
    o = mesh(fl, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], mat('Fahne', (.05, .70, .40), .5, glow=.35), g, sharp=80); so = o.modifiers.new('Dicke', 'SOLIDIFY'); so.thickness = .008
    return dict(az=0, el=17, key=.8, res=(1360, 980), way=way[::24], glow=.5, ring=1.06)


ALL = [berg, waage, hantel, dollar, auszeit, pnl, buecher, santos, baum, wuerfel, claude, tiktok, zimmer, urlaub, gehirn]


# ---------- Studio ----------
def light(loc, size, power, color=(1, 1, 1), at=(0, 0, 0), shine=False):
    l = bpy.data.lights.new('Licht', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = color
    o = bpy.data.objects.new('Licht', l); scene.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if shine:  # spiegelt sich nur in Metall, auf Lack und Papier würden Farben blass
        only_metal = bpy.data.collections.new('Metall'); o.light_linking.receiver_collection = only_metal
        for x in scene.objects:
            m = x.type in ('MESH', 'CURVE', 'FONT') and x.data.materials and x.data.materials[0]
            if m and m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value == 1: only_metal.objects.link(x)
        o.hide_render = not only_metal.objects  # eine leere Liste hieße: auf alles
    return o


def verts():
    dg = bpy.context.evaluated_depsgraph_get(); res = []
    for o in scene.objects:
        if o.type in ('MESH', 'CURVE', 'FONT') and not o.hide_render:
            e = o.evaluated_get(dg); me = e.to_mesh()
            res += [e.matrix_world @ v.co for v in list(me.vertices)[::max(1, len(me.vertices) // 1500)]]; e.to_mesh_clear()
    return res


def shoot(make):
    global scene, root
    bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
    root = bpy.data.objects.new('Modell', None); scene.collection.objects.link(root)
    v = make(); az, el = rad(v['az']), rad(v['el']); key = v.get('key', 1)
    root.rotation_euler = (0, 0, -az); bpy.context.view_layer.update()
    # auf Radius 1 um den Ursprung bringen, damit das Licht immer gleich sitzt
    P = verts(); lo, hi = (Vector([f(p[i] for p in P) for i in range(3)]) for f in (min, max)); mid = (lo + hi) / 2; k = 1 / max((p - mid).length for p in P)
    root.scale = (k,) * 3; root.location = -mid * k; P = [(p - mid) * k for p in P]
    low, h = min(p.z for p in P), max(p.z for p in P) - min(p.z for p in P); F = [p for p in P if p.z < low + .25 * h]; off = Vector([(min(p[i] for p in F) + max(p[i] for p in F)) / 2 for i in (0, 1)] + [0]) * (not v.get('mid'))  # mid: ganze Form über den Kreis, nicht nur den Fuß
    root.location = -mid * k - off; bpy.context.view_layer.update(); P = [p - off for p in P]
    r = scene.render; r.engine = 'CYCLES'; r.resolution_percentage = pct; r.resolution_x, r.resolution_y = v.get('res', (960, 768)); asp = r.resolution_y / r.resolution_x; r.film_transparent = True
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    c = scene.cycles; c.device = 'GPU'; c.samples = samples; c.use_denoising = True; c.max_bounces = 8
    scene.view_settings.view_transform = 'Khronos PBR Neutral'; scene.view_settings.exposure = v.get('ev', .1)
    cam = bpy.data.objects.new('Kamera', bpy.data.cameras.new('K')); scene.collection.objects.link(cam); scene.camera = cam; cam.data.lens = 85; cam.data.sensor_width = 36
    fwd = Vector((0, math.cos(el), -math.sin(el))); up = Vector((0, math.sin(el), math.cos(el))); right = Vector((1, 0, 0)); tx, ty = 18 / 85, 18 / 85 * asp
    # Leuchtkreis am Boden, das Modell schwebt knapp darüber
    z = low - HOVER; cy_ = .8 * HOVER / math.tan(el)  # flach gesehen wirkt Schweben wie nach hinten versetzt, der Kreis rückt mit
    R = min(1.12, max(.72, v.get('ring', 1.16) * max(math.hypot(p.x, p.y) for p in P if p.z < low + .25)))
    Q = P + [Vector((x, y + cy_, z)) for x, y in ring(R * 1.04)]
    d, cx, cy = 6., 0., 0.
    for _ in range(30):
        q = [(p.dot(right) - cx, p.dot(up) - cy, d + p.dot(fwd)) for p in Q]; X = [a / z / tx for a, b, z in q]; Y = [b / z / ty for a, b, z in q]
        cy += (max(Y) + min(Y)) / 2 * ty * d; d *= 1 + (max(max(X), -min(X), (max(Y) - min(Y)) / 2) / .84 - 1) * .8
    cam.location = right * cx + up * cy - fwd * d; cam.rotation_euler = fwd.to_track_quat('-Z', 'Y').to_euler()
    cam.data.shift_y = (min(Y) + .80) / 2 * asp  # Unterkante immer auf derselben Höhe
    light((-2.6, -3.2, 2.6), (2.2, 2.2), 95 * key); light((3.4, -2.2, 1.2), (.9, 3), 55 * key, (.95, .99, 1)); light((0, .6, 3.6), (3.6, 1.6), 70 * key)
    light((-3.2, 2.0, .9), (.8, 3.2), 95, (.86, 1, .95)); light((3.2, 2.2, .9), (.8, 3.2), 95, (.86, 1, .95))
    light(*v.get('soft', ((-5.2, -7.2, -.2), (7, 6))), 300 * key * v.get('shine', 1), shine=True); light((-1.5, -7, 2.4), (4, 3), 330 * key * v.get('fill', 1), at=(0, 0, .1)).visible_glossy = False
    w = bpy.data.worlds.new('W'); scene.world = w; w.use_nodes = True; nt = w.node_tree; co = nt.nodes.new('ShaderNodeTexCoord'); se = nt.nodes.new('ShaderNodeSeparateXYZ'); ra = nt.nodes.new('ShaderNodeValToRGB')
    e = ra.color_ramp.elements; e[0].position = .0; env = v.get('env', (.05, .77, .55)); e[0].color = (*[env[0]] * 3, 1); e[1].position = .8; e[1].color = (*[env[1]] * 3, 1)
    nt.links.new(co.outputs['Generated'], se.inputs[0]); nt.links.new(se.outputs['Z'], ra.inputs[0]); nt.links.new(ra.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = env[2]
    # Der Kreis strahlt das Modell von unten an. Zu sehen ist er erst in webp.py, das ihn aus diesen Maßen zeichnet.
    g = light((0, cy_, z + .004), (2 * R, 2 * R), 22 * R * R * v.get('glow', 1), (.16, 1, .55), at=(0, cy_, 9)); g.data.shape = 'DISK'
    only = bpy.data.collections.new('Modell'); g.light_linking.receiver_collection = only
    for x in scene.objects:
        if x.type in ('MESH', 'CURVE', 'FONT'): only.objects.link(x)
    def seen(p):  # Lage im Bild, von oben links, 0 bis 1
        q = p - cam.location; t = q.dot(fwd); return [q.dot(right) / t / tx / 2 + .5, .5 - (q.dot(up) / t / ty - cam.data.shift_y / asp * 2) / 2]
    json.dump(dict(cam=list(cam.location), fwd=list(fwd), up=list(up), tx=tx, ty=ty, shift=cam.data.shift_y / asp * 2, z=z, y=cy_, R=R, way=[seen(root.matrix_world @ Vector(q)) for q in v.get('way', [])]), open(f'{out}/{make.__name__}.json', 'w'))
    # Boden, der nur den Schatten zeigt
    floor = mesh([(-9, -9, z), (9, -9, z), (9, 9, z), (-9, 9, z)], [(0, 1, 2, 3)], mat('Boden', (.5, .5, .5), 1), smooth=False)
    floor.parent = None; floor.is_shadow_catcher = True; floor.visible_glossy = False
    r.filepath = f'{out}/{make.__name__}.png'; bpy.ops.render.render(write_still=True); print('FERTIG', make.__name__, flush=True)


import traceback
for f in ALL:
    if pick and f.__name__ not in pick.split(','): continue
    try: shoot(f)
    except Exception: print('FEHLER', f.__name__); traceback.print_exc()
