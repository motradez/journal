"""Kopfhörer für das Vision Board. 1 Einheit = 10 cm, X = links/rechts, Z = oben.
blender -b --factory-startup --python models/headphones.py -- <ordner> <samples> <prozent> <bild,bild>"""
import bpy, math, sys
from mathutils import Vector, Matrix, noise

out, samples, pct, shots = (sys.argv[sys.argv.index('--') + 1:] + [None] * 4)[:4]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
N = 160
RY, RZ, EXP = .36, .42, 2.35   # Muschel: halbe Breite, halbe Höhe, Rundung
AX = .87                       # Abstand Muschelmitte zur Kopfmitte


# ---------- Material ----------
def material(name, color, rough, metal=0., coat=0., sheen=0., bump=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = .25
    p.inputs['Sheen Weight'].default_value = sheen
    if bump:
        kind, scale, strength, dist = bump
        co = nt.nodes.new('ShaderNodeTexCoord')
        t = nt.nodes.new('ShaderNodeTexVoronoi' if kind == 'leather' else 'ShaderNodeTexNoise')
        t.inputs['Scale'].default_value = scale
        b = nt.nodes.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = strength
        b.inputs['Distance'].default_value = dist
        nt.links.new(co.outputs['Object'], t.inputs['Vector'])
        nt.links.new(t.outputs[0], b.inputs['Height'])
        nt.links.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


SHELL = material('Schale', (.006, .050, .031), .38, coat=.3, bump=('fine', 420, .12, .001))
METAL = material('Aluminium', (.80, .80, .78), .24, metal=1)
DISC = material('Scheibe', (.030, .150, .100), .27, metal=1)
# Drehschliff: der Glanz läuft strahlenförmig um die Mitte
_n = DISC.node_tree; _p = _n.nodes['Principled BSDF']
_p.inputs['Anisotropic'].default_value = .85
_t = _n.nodes.new('ShaderNodeTangent'); _t.direction_type = 'RADIAL'; _t.axis = 'X'
_n.links.new(_t.outputs[0], _p.inputs['Tangent'])
LEATHER = material('Leder', (.010, .013, .012), .46, bump=('leather', 75, .45, .003))
FABRIC = material('Stoff', (.010, .012, .012), .95, bump=('leather', 130, .8, .004))
DARK = material('Dunkel', (.006, .007, .007), .5)


# ---------- Formen ----------
def mesh(name, verts, faces, mat, parent=None, sharp=38):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(mat)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(sharp))
    o.parent = parent
    return o


def sup(t, a, b, n):
    c, s = math.cos(t), math.sin(t)
    return (math.copysign(abs(c) ** (2 / n), c) * a, math.copysign(abs(s) ** (2 / n), s) * b)


def even(a, b, n, count):
    """Punkte in gleichem Abstand auf der Superellipse, damit Glanzlichter sauber laufen."""
    raw = [sup(2 * math.pi * i / 4000, a, b, n) for i in range(4001)]
    acc = [0]
    for p, q in zip(raw, raw[1:]):
        acc.append(acc[-1] + math.dist(p, q))
    res, j = [], 0
    for i in range(count):
        goal = acc[-1] * i / count
        while acc[j + 1] < goal:
            j += 1
        f = (goal - acc[j]) / (acc[j + 1] - acc[j] or 1)
        res.append((raw[j][0] + (raw[j + 1][0] - raw[j][0]) * f, raw[j][1] + (raw[j + 1][1] - raw[j][1]) * f))
    return res


def fillet(pts, steps=7):
    """Polylinie (x, y, radius) mit runden Ecken."""
    res = []
    for i, (x, y, r) in enumerate(pts):
        p = Vector((x, y))
        if not r or i in (0, len(pts) - 1):
            res.append(tuple(p)); continue
        a, b = Vector(pts[i - 1][:2]) - p, Vector(pts[i + 1][:2]) - p
        r = min(r, a.length * .49, b.length * .49)
        a, b = p + a.normalized() * r, p + b.normalized() * r
        for k in range(steps + 1):
            t = k / steps
            res.append(tuple(a * (1 - t) ** 2 + p * 2 * t * (1 - t) + b * t * t))
    return res


def grid(rings, close=False):
    n, faces = len(rings[0]), []
    m = len(rings)
    for i in range(m if close else m - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            c, d = ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j
            faces.append((a, b, c, d))
    return [v for r in rings for v in r], faces


def lathe(name, profile, mat, parent):
    """Profil (Tiefe, Anteil des Radius) um die ovale Muschelform."""
    base = even(RY, RZ, EXP, N)
    rings = [[(d, y * max(s, 1e-4), z * max(s, 1e-4)) for y, z in base] for d, s in profile]
    return mesh(name, *grid(rings), mat, parent)


def tube(name, depth, scale, half_r, half_d, mat, parent, n=2., sec=28, wob=0., out=0.):
    """Geschlossener Wulst entlang der Muschelform."""
    base = even(RY * scale, RZ * scale, EXP, N)
    rings = []
    for i, (y, z) in enumerate(base):
        q, p = base[(i + 1) % N], base[i - 1]
        t = Vector((q[0] - p[0], q[1] - p[1])).normalized()
        nx, nz = t[1], -t[0]
        ring = []
        for k in range(sec):
            u, v = sup(2 * math.pi * k / sec, half_r, half_d, n)
            pt = Vector((depth + v, y + nx * (u + out), z + nz * (u + out)))
            if wob:
                w = noise.noise(pt * 7) * wob + noise.noise(pt * 19) * wob * .35
                pt += Vector((v / half_d, nx * u / half_r, nz * u / half_r)) * w
            ring.append(tuple(pt))
        rings.append(ring)
    return mesh(name, *grid(rings, True), mat, parent, 80)


def sweep(name, path, side, size, mat, parent=None, n=3.2, sec=36, cap=6):
    """Abgerundetes Band entlang eines Pfades. size(t) -> halbe Breite, halbe Dicke, Versatz."""
    side = Vector(side)
    cnt, rings = len(path), []
    for i, p in enumerate(path):
        t = (path[min(i + 1, cnt - 1)] - path[max(i - 1, 0)]).normalized()
        nor = t.cross(side).normalized()
        w, h, off = size(i / (cnt - 1))
        loop = [sup(2 * math.pi * k / sec, 1, 1, n) for k in range(sec)]
        def ring(at, f):
            return [tuple(at + side * (u * (w - h * (1 - f))) + nor * (v * h * f + off)) for u, v in loop]
        if i == 0:
            for k in range(cap):
                a = math.pi / 2 * k / cap
                rings.append(ring(p - t * h * math.cos(a), max(math.sin(a), .001)))
        rings.append(ring(p, 1))
        if i == cnt - 1:
            for k in reversed(range(cap)):
                a = math.pi / 2 * k / cap
                rings.append(ring(p + t * h * math.cos(a), max(math.sin(a), .001)))
    v, f = grid(rings)
    f += [tuple(range(sec)), tuple(range(len(v) - sec, len(v)))]
    return mesh(name, v, f, mat, parent, 60)


def cyl(name, a, b, r, mat, parent, bevel=.006, seg=48):
    a, b = Vector(a), Vector(b)
    ax = (b - a).normalized()
    u = ax.orthogonal().normalized(); w = ax.cross(u)
    L = (b - a).length
    prof = fillet([(0, 0, 0), (0, r, bevel), (L, r, bevel), (L, 0, 0)], 5)
    rings = [[tuple(a + ax * d + (u * math.cos(2 * math.pi * k / seg) + w * math.sin(2 * math.pi * k / seg)) * max(q, 1e-4)) for k in range(seg)] for d, q in prof]
    return mesh(name, *grid(rings), mat, parent)


# ---------- Kopfhörer ----------
root = bpy.data.objects.new('Kopfhoerer', None)
scene.collection.objects.link(root)


def arch(t0, t1, count, grow=0.):
    """Bügellinie von rechts (0) über den Scheitel nach links (1)."""
    pts = []
    for i in range(count):
        t = math.pi * (t0 + (t1 - t0) * i / (count - 1))
        x, z = sup(t, AX + grow, .80 + grow, 2.25)
        pts.append(Vector((x, 0, .60 + z)))
    return pts


bulge = lambda t: math.sin(math.pi * t)
sweep('Buegel', arch(.085, .915, 140), (0, 1, 0), lambda t: (.085 + .065 * bulge(t) ** .8, .019, .012), SHELL, root)
sweep('Polster', arch(.15, .85, 140), (0, 1, 0), lambda t: (.075 + .065 * bulge(t) ** .8, .018 + .030 * bulge(t) ** .7, (.030 + .020 * bulge(t) ** .7)), LEATHER, root, n=2.5)
for s in (0, 1):
    a = (lambda u: 1 - u) if s else (lambda u: u)
    rail = arch(a(.004), a(.13), 40)
    foot = rail[0]
    rail = [Vector((foot.x, 0, .51 + (foot.z - .51) * i / 6)) for i in range(6)] + rail
    sweep('Schiene', rail, (0, 1, 0), lambda t: (.030, .0145, 0), METAL, root, n=4)
    sweep('Huelse', arch(a(.075), a(.118), 24), (0, 1, 0), lambda t: (.093 + .008 * t, .028, .006), METAL, root, n=3.6)

for sx in (1, -1):
    arm = bpy.data.objects.new('Arm', None); scene.collection.objects.link(arm)
    arm.parent = root
    # Spiegeln über Drehung: lokale +X zeigt immer nach außen
    arm.matrix_local = Matrix.Translation((AX * sx, 0, 0)) @ Matrix.Rotation(0 if sx > 0 else math.pi, 4, 'Z') @ Matrix.Rotation(math.radians(-7 * sx), 4, 'Z')
    # Gabel
    gy, gz = RY + .040, RZ + .046
    path = [Vector((0, *sup(math.pi * i / 90, gy, gz, EXP))) for i in range(91)]
    path = [Vector((0, p.y, p.z)) for p in path]
    sweep('Gabel', path, (1, 0, 0), lambda t: (.036 + .014 * bulge(t) ** 3, .0135, 0), METAL, arm, n=3.6)
    cyl('Gelenk', (0, 0, gz - .012), (0, 0, gz + .085), .040, METAL, arm, .010)
    cyl('Gelenkring', (0, 0, gz + .030), (0, 0, gz + .040), .0420, DARK, arm, .002)
    for q in (1, -1):
        cyl('Auge', (0, q * (gy - .0135), 0), (0, q * (gy + .0145), 0), .050, METAL, arm, .005, 64)
        cyl('Bolzen', (0, q * (RY - .01), 0), (0, q * (gy + .024), 0), .030, METAL, arm, .006)
        cyl('Bolzenkopf', (0, q * (gy + .0225), 0), (0, q * (gy + .026), 0), .013, DARK, arm, .001)

    cup = bpy.data.objects.new('Muschel', None); scene.collection.objects.link(cup)
    cup.parent = arm
    cup.rotation_euler = (0, math.radians(5), 0)
    # Schale: Kante, Bauch, Schulter, vertiefte Scheibe
    lathe('Schale', fillet([(-.115, 0, 0), (-.115, .90, .012), (-.112, .965, .02), (-.075, 1, .03), (.045, 1, .06), (.128, .84, .035), (.130, .775, .008), (.112, .765, .004), (.112, 0, 0)], 9), SHELL, cup)
    lathe('Fuge', [(-.128, .90), (-.128, .935), (-.108, .935), (-.108, .90)], DARK, cup)
    tube('Ring', .1285, .795, .0085, .0065, METAL, cup, n=2.6, sec=20)
    # gedrehte Scheibe mit feinen Rillen
    disc = [(.110, .755), (.121, .750), (.1235, .735)]
    for i in range(1, 60):
        s = .735 * (1 - i / 60)
        disc.append((.1235 + .016 * (1 - (s / .735) ** 2) + (.00045 if i % 2 else 0), s))
    disc.append((.1395, 0))
    lathe('Scheibe', disc, DISC, cup)
    # Ohrpolster
    tube('Ohrpolster', -.212, .755, .092, .088, LEATHER, cup, n=2.35, sec=48, wob=.0016)
    tube('Naht', -.205, .755, .0030, .0035, LEATHER, cup, sec=10, out=.0925)
    lathe('Stoff', [(-.150, .62), (-.146, .4), (-.143, 0)], FABRIC, cup)
    lathe('Rueckwand', [(-.128, .93), (-.128, 0)], DARK, cup)
    # Bedienung am Rand hinten, Mikrofone und Ladebuchse unten
    rim = lambda ang, k=1.: Vector((0, *sup(math.radians(ang), RY * k, RZ * k, EXP)))
    if sx > 0:
        for ang, ln in ((222, .040), (238, .016)):
            p = rim(ang); nrm = (rim(ang, 1.05) - p).normalized(); t = Vector((0, -nrm.z, nrm.y))
            pts = [p + nrm * .004 + t * (ln * (i / 12 * 2 - 1)) + Vector((-.015, 0, 0)) for i in range(13)]
            sweep('Taste', pts, (1, 0, 0), lambda _: (.013, .008, 0), METAL, cup, n=2.6, sec=24)
    p = rim(270)
    sweep('Buchse', [p + Vector((-.015, (i / 12 * 2 - 1) * .035, .001)) for i in range(13)], (1, 0, 0), lambda _: (.015, .003, 0), DARK, cup, n=2.2, sec=20)
    for ang in (290, 294, 298):
        p = rim(ang); nrm = (rim(ang, 1.05) - p).normalized()
        cyl('Mikrofon', p - nrm * .01 + Vector((-.015, 0, 0)), p + nrm * .0012 + Vector((-.015, 0, 0)), .0055, DARK, cup, .0005, 16)

bpy.context.view_layer.update()
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == 'MESH')
print('DREIECKE', tris)


# ---------- Fortschritt: unten echt, darüber mattes Glas ----------
def glass_above(level):
    for m in (SHELL, METAL, DISC, LEATHER, FABRIC, DARK):
        nt = m.node_tree
        real = nt.nodes['Principled BSDF']
        g = nt.nodes.new('ShaderNodeBsdfPrincipled')
        g.inputs['Base Color'].default_value = (.86, .95, .91, 1)
        g.inputs['Roughness'].default_value = .30
        g.inputs['Transmission Weight'].default_value = .92
        g.inputs['IOR'].default_value = 1.18
        geo = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        ramp = nt.nodes.new('ShaderNodeMapRange'); mix = nt.nodes.new('ShaderNodeMixShader')
        ramp.inputs['From Min'].default_value = level - .03
        ramp.inputs['From Max'].default_value = level + .03
        nt.links.new(geo.outputs['Position'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs['Value'])
        nt.links.new(ramp.outputs[0], mix.inputs[0]); nt.links.new(real.outputs[0], mix.inputs[1]); nt.links.new(g.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], nt.nodes['Material Output'].inputs['Surface'])


# ---------- Studio ----------
def backdrop(color):
    prof = fillet([(-9, -.66, 0), (3.2, -.66, 2.6), (3.2, 8, 0)], 40)
    v = [(x, y, z) for y, z in prof for x in (-14, 14)]
    f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)]
    o = mesh('Hintergrund', v, f, material('Wand', color, .9), None, 80)
    return o


def area(loc, target, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new('Licht', 'AREA'); l.shape = 'RECTANGLE'
    l.size, l.size_y = size; l.energy = power; l.color = color
    o = bpy.data.objects.new('Licht', l); scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


w = bpy.data.worlds.new('W'); scene.world = w; w.use_nodes = True
cam = bpy.data.objects.new('Kamera', bpy.data.cameras.new('K')); scene.collection.objects.link(cam); scene.camera = cam
r = scene.render
r.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences
pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'METAL'
c = scene.cycles
c.device = 'GPU'; c.samples = int(samples or 64); c.use_denoising = True; c.max_bounces = 10
scene.view_settings.look = 'AgX - Medium High Contrast'
r.resolution_percentage = int(pct or 50)

SHOTS = {  # Drehung, Kamera (Winkel, Höhe, Abstand), Ziel, Brennweite, Größe, Hintergrund
    'hell':   (0, (38, 10, 6.5), (0, 0, .47), 85, (1600, 1600), (.95, .96, .955)),
    'dunkel': (0, (-52, 7, 6.5), (0, 0, .47), 85, (1600, 1600), (.012, .015, .015)),
    'detail': (0, (58, 10, 5.0), (.74, 0, .10), 110, (1600, 1200), (.95, .96, .955)),
    'innen':  (0, (14, 4, 6.5), (0, 0, .47), 85, (1600, 1600), (.95, .96, .955)),
    'halb':   (0, (38, 10, 6.5), (0, 0, .47), 85, (1600, 1600), (.95, .96, .955)),
}
for name in (shots or 'hell').split(','):
    rot, (az, el, dist), tgt, lens, size, bg = SHOTS[name]
    dark = bg[0] < .1
    tmp = [backdrop(bg)]
    k = 1.1 if dark else 1
    tmp += [area((3.2, -3.4, 3.6), (0, 0, .4), (2.4, 2.4), 150 * k), area((-4.2, -1.6, 1.6), (0, 0, .4), (1.2, 3.6), 110 * k, (.93, .98, 1)),
            area((0, 1.2, 4.4), (0, 0, .4), (4.5, 1.6), 150 * k), area((4.4, 1.6, 1.0), (0, 0, .3), (.7, 3.2), 90 * (1.5 if dark else k))]
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .06 if dark else .30
    a, e = 0, math.radians(el)
    root.rotation_euler = (0, 0, math.radians(-az))
    t = Matrix.Rotation(math.radians(-az), 3, 'Z') @ Vector(tgt)
    cam.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    if name == 'halb': glass_above(.40)
    r.resolution_x, r.resolution_y = size
    r.filepath = f'{out}/{name}.png'
    bpy.ops.render.render(write_still=True)
    for o in tmp: bpy.data.objects.remove(o)
