"""ASCEND-Vorspann: Ein gebundenes Journal öffnet sich, Seiten blättern, die Kamera sinkt in die Titelseite.
Aufruf: blender -b --factory-startup -P intro/ascend.py -- <phone|desk> <ziel/> [von-bis|bild,bild] [skala%] [strahlen]
Die Druckseiten liegen in intro/seiten (seiten.html). Maße: Buch 1.5 x 2.1, Buchrücken bei x=0, Tisch bei z=0."""
import bpy, math, os, sys
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
FMT, OUT = args[0], args[1]
WHAT = args[2] if len(args) > 2 else 'all'
SCALE, SPP = int(args[3]) if len(args) > 3 else 100, int(args[4]) if len(args) > 4 else 64
PHONE, END = FMT == 'phone', 156
HERE = os.path.dirname(os.path.abspath(__file__))
W, D, T, BOARD = 1.5, 2.1, .2, .042   # Breite, Höhe, Oberkante der Seiten, Deckelstärke

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; rd = sc.render
rd.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = d.type != 'CPU'
cy = sc.cycles; cy.device = 'GPU'; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 6; cy.caustics_reflective = cy.caustics_refractive = False
rd.use_persistent_data = True
rd.resolution_x, rd.resolution_y = (1080, 2348) if PHONE else (1920, 1200)
rd.resolution_percentage = SCALE; rd.fps = 30; sc.frame_start, sc.frame_end = 1, END
rd.use_motion_blur = True; rd.motion_blur_shutter = .4
rd.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'Khronos PBR Neutral'

clamp = lambda x: max(0., min(1., x))
def ease(f, a, b):
    x = clamp((f - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10)
mix = lambda a, b, t: a + (b - a) * t
def link(o): sc.collection.objects.link(o); return o
def mesh(name, V, F, mat, uv=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.update()
    for m in (mat if isinstance(mat, list) else [mat]): me.materials.append(m)
    if uv:
        l = me.uv_layers.new()
        for p in me.polygons:
            for k in p.loop_indices: l.data[k].uv = uv[me.loops[k].vertex_index]
    if smooth: me.shade_smooth()
    return link(bpy.data.objects.new(name, me))

# --- Material ---------------------------------------------------------------
class Mat:
    def __init__(s, name, color, rough, metal=0., **kw):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree
        s.b = next(n for n in s.t.nodes if n.type == 'BSDF_PRINCIPLED'); s.o = next(n for n in s.t.nodes if n.type == 'OUTPUT_MATERIAL')
        s.set('Base Color', (*color, 1)); s.set('Roughness', rough); s.set('Metallic', metal)
        for k, v in kw.items(): s.set(k.replace('_', ' '), v)
    def set(s, k, v): s.b.inputs[k].default_value = v
    def n(s, kind, **kw):
        n = s.t.nodes.new('ShaderNode' + kind)
        for k, v in kw.items(): n.inputs[k.replace('_', ' ')].default_value = v
        return n
    def l(s, a, b): s.t.links.new(a, b)
    def bump(s, h, strength, dist):
        b = s.n('Bump', Strength=strength, Distance=dist); s.l(h, b.inputs['Height']); s.l(b.outputs[0], s.b.inputs['Normal'])
    def coord(s): return s.n('TexCoord').outputs['Object']

def leather():
    """Feines genarbtes Leder: Voronoi-Narben plus Poren, dazu leicht wechselnder Glanz."""
    m = Mat('Leder', (.0075, .062, .036), .46, Specular_IOR_Level=.42, Coat_Weight=.08, Coat_Roughness=.35)
    c = m.coord(); v = m.n('TexVoronoi', Scale=98.); v.feature = 'SMOOTH_F1'; v.inputs['Smoothness'].default_value = .35
    w = m.n('TexNoise', Scale=9., Detail=4.); warp = m.n('VectorMath'); warp.operation = 'MULTIPLY_ADD'; warp.inputs[1].default_value = (.03,) * 3
    m.l(c, w.inputs['Vector']); m.l(w.outputs['Color'], warp.inputs[0]); m.l(c, warp.inputs[2]); m.l(warp.outputs[0], v.inputs['Vector'])
    fine = m.n('TexNoise', Scale=240., Detail=3.); m.l(c, fine.inputs['Vector'])
    add = m.n('Math'); add.operation = 'MULTIPLY_ADD'; add.inputs[1].default_value = .22
    m.l(fine.outputs[0], add.inputs[0]); m.l(v.outputs['Distance'], add.inputs[2]); m.bump(add.outputs[0], .3, .0045)
    r = m.n('MapRange'); r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = .38, .56
    m.l(w.outputs[0], r.inputs['Value']); m.l(r.outputs[0], m.b.inputs['Roughness']); return m.m
def printed(name, front, back):
    """Papier mit Druck auf beiden Seiten, das etwas Licht durchlässt."""
    m = Mat(name, (1, 1, 1), .72, Specular_IOR_Level=.25); uv = m.n('TexCoord').outputs['UV']; geo = m.n('NewGeometry')
    def img(f, flip):
        i = m.n('TexImage'); i.image = bpy.data.images.load(f'{HERE}/seiten/{f}.jpg', check_existing=True); i.interpolation = 'Cubic'
        if flip:
            mp = m.n('Mapping'); mp.inputs['Scale'].default_value = (-1, 1, 1); mp.inputs['Location'].default_value = (1, 0, 0)
            m.l(uv, mp.inputs[0]); m.l(mp.outputs[0], i.inputs[0])
        else: m.l(uv, i.inputs[0])
        return i.outputs[0]
    x = m.n('Mix'); x.data_type = 'RGBA'; a, b = [i for i in x.inputs if i.type == 'RGBA']
    m.l(geo.outputs['Backfacing'], x.inputs[0]); m.l(img(front, False), a); m.l(img(back, True), b)
    col = next(o for o in x.outputs if o.type == 'RGBA'); m.l(col, m.b.inputs['Base Color'])
    f = m.n('TexNoise', Scale=170., Detail=4.); m.l(m.coord(), f.inputs['Vector']); m.bump(f.outputs[0], .09, .002)
    tr, sh = m.n('BsdfTranslucent'), m.n('MixShader'); sh.inputs[0].default_value = .16
    m.l(col, tr.inputs[0]); m.l(m.b.outputs[0], sh.inputs[1]); m.l(tr.outputs[0], sh.inputs[2]); m.l(sh.outputs[0], m.o.inputs[0]); return m.m
def edges():
    """Schnittkante: hunderte feine Blattlagen."""
    m = Mat('Schnitt', (.86, .84, .78), .8, Specular_IOR_Level=.2)
    mp = m.n('Mapping'); mp.inputs['Scale'].default_value = (.8, .8, 260); n = m.n('TexNoise', Scale=1., Detail=3.)
    m.l(m.coord(), mp.inputs[0]); m.l(mp.outputs[0], n.inputs['Vector'])
    r = m.n('ValToRGB'); e = r.color_ramp.elements; e[0].position, e[0].color = .32, (.42, .40, .34, 1); e[1].position, e[1].color = .62, (.9, .88, .82, 1)
    m.l(n.outputs[0], r.inputs[0]); m.l(r.outputs[0], m.b.inputs['Base Color']); m.bump(n.outputs[0], .5, .003); return m.m
def desk():
    m = Mat('Tisch', (.012, .017, .015), .5, Specular_IOR_Level=.35)
    n = m.n('TexNoise', Scale=150., Detail=5.); m.l(m.coord(), n.inputs['Vector']); m.bump(n.outputs[0], .12, .003); return m.m
def foil(name, color):
    m = Mat(name, color, .24, 1.); n = m.n('TexNoise', Scale=70., Detail=2.); m.l(m.coord(), n.inputs['Vector']); m.bump(n.outputs[0], .05, .002); return m.m
LEDER, SCHNITT = leather(), edges()

# --- Einband ------------------------------------------------------------------
def board(name, w, inner):
    """Deckel mit runden Außenecken. Lokal: Gelenk bei x=0, Innenseite z=0, Außenseite z=BOARD."""
    h, r, n = D / 2 + .05, .075, 8
    P = [(0, -h)] + [(w - r + r * math.sin(a), -h + r - r * math.cos(a)) for a in (math.pi / 2 * i / n for i in range(n + 1))]
    P += [(w - r + r * math.cos(a), h - r + r * math.sin(a)) for a in (math.pi / 2 * i / n for i in range(n + 1))] + [(0, h)]
    k = len(P); V = [(x, y, 0) for x, y in P] + [(x, y, BOARD) for x, y in P]
    o = mesh(name, V, [tuple(reversed(range(k))), tuple(range(k, 2 * k))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)], LEDER)
    b = o.modifiers.new('b', 'BEVEL'); b.width, b.segments, b.limit_method = .013, 4, 'ANGLE'
    o.data.shade_auto_smooth() if hasattr(o.data, 'shade_auto_smooth') else None
    m = .045; q = mesh(name + 'Spiegel', [(.0, -h + m, inner), (w - m, -h + m, inner), (w - m, h - m, inner), (.0, h - m, inner)], [(0, 1, 2, 3)],
        printed('Vorsatz' + name, 'vorsatz', 'vorsatz'), [(0, 0), (1, 0), (1, 1), (0, 1)], False); q.parent = o
    return o
back = board('Ruecken', W + .05, BOARD + .0012); back.location = (0, 0, .002)
front = board('Deckel', W + .05, -.0012)
# Logo als eingelegte Folie, dieselbe Form wie das App-Symbol
def inlay(name, pts, mat, size=.62, cx=(W + .05) / 2, cy=.06):
    P = [(cx + (x - 512) / 552 * size, cy - (y - 504) / 552 * size) for x, y in pts]; k = len(P)
    area = sum(P[i][0] * P[(i + 1) % k][1] - P[(i + 1) % k][0] * P[i][1] for i in range(k))
    if area < 0: P.reverse()
    V = [(x, y, BOARD - .004) for x, y in P] + [(x, y, BOARD + .0045) for x, y in P]
    o = mesh(name, V, [tuple(range(k, 2 * k))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)], mat, smooth=False)
    b = o.modifiers.new('b', 'BEVEL'); b.width, b.segments = .0035, 3; o.parent = front
inlay('FolieHell', [(512, 236), (236, 772), (400, 772), (512, 548)], foil('Silber', (.93, .95, .92)))
inlay('FolieDunkel', [(512, 236), (788, 772), (624, 772), (512, 548)], foil('Mint', (.30, .70, .50)))

NS, NY = 14, 2   # Buchrücken, gebogen, folgt dem Gelenk
yb = D / 2 + .05
spine = mesh('Buchruecken', [(0, y, 0) for i in range(NS + 1) for y in (-yb, yb)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(NS)], LEDER)
so = spine.modifiers.new('s', 'SOLIDIFY'); so.thickness, so.offset = .03, 0
def hinge(o):  # o = 0 zu, 1 offen
    psi = o * math.pi / 2; z0 = BOARD + .004; L = T + .016 - z0
    return Vector((-.012 - math.sin(psi) * L, 0, z0 + L * math.cos(psi)))
def spine_pts(o):
    a, b = Vector((-.004, 0, .022)), hinge(o) + Vector((0, 0, mix(.022, -.022, o))); d = b - a; nrm = Vector((-d.z, 0, d.x)).normalized()
    return [a + d * u + nrm * (mix(.062, .012, o) * math.sin(math.pi * u) ** .7) for u in (i / NS for i in range(NS + 1))]

# --- Seiten ---------------------------------------------------------------------
NX, NYL = 44, 14
S = [W * (i / NX) ** 1.35 for i in range(NX + 1)]    # am Falz feiner geteilt
ROOT = T - .062
right = lambda s: .95 * math.exp(-s / .062)            # steigt aus dem Falz auf den Stapel
def curve(ang):
    x, z, P = 0., ROOT, [(0., ROOT)]
    for i in range(NX):
        a = ang((S[i] + S[i + 1]) / 2); ds = S[i + 1] - S[i]; x += math.cos(a) * ds; z += math.sin(a) * ds; P.append((x, z))
    return P
RISE = curve(right)[-1][1]
def left_for(z_end):  # links fällt das Blatt sanft auf den Deckel
    lo, hi = 0., 1.4
    f = lambda b: (lambda s: math.pi + b * (s / .2) * math.exp(1 - s / .2) - .5 * math.exp(-s / .03))
    for _ in range(30):
        m = (lo + hi) / 2
        if curve(f(m))[-1][1] > z_end: lo = m
        else: hi = m
    return f(lo)
def leaf(i, mat):
    V = [(s, -D / 2 + D * j / NYL, 0) for s in S for j in range(NYL + 1)]
    F = [(a, a + NYL + 1, a + NYL + 2, a + 1) for k in range(NX) for j in range(NYL) for a in (k * (NYL + 1) + j,)]
    return mesh(f'Blatt{i}', V, F, mat, [(s / W, j / NYL) for s in S for j in range(NYL + 1)])
def leaf_pts(i, f, start, dur, lft, lift):
    V = []; rows = []
    for j in range(NYL + 1):
        y = j / NYL
        def ang(s):
            u = s / W; lag = dur * (.30 * u ** 1.3 - .10 * u * (1 - y)); e = ease(f - lag, start, start + dur * .74)
            return mix(right(s), lft(s), e)
        rows.append(curve(ang))
    for k in range(NX + 1):
        for j in range(NYL + 1):
            x, z = rows[j][k]; V.append((x, -D / 2 + D * j / NYL, max(z + lift, .055 if x < -.2 else -1)))
    return V
def bake(o, fn, frames):
    """Formen je Bild als Shape Keys, damit auch die Bewegungsunschärfe stimmt."""
    o.shape_key_add(name='Basis'); frames = list(frames)
    for n, f in enumerate(frames):
        k = o.shape_key_add(name=str(f)); k.data.foreach_set('co', [c for p in fn(f) for c in p])
        for g, v in ((f - 1, 0), (f, 1), (f + 1, 0)):
            if (n == 0 and g < f) or (n == len(frames) - 1 and g > f): v = 1
            k.value = v; k.keyframe_insert('value', frame=g)
        if n == 0: k.value = 1; k.keyframe_insert('value', frame=min(1, f))
O0, O1 = 34, 78                           # Deckel öffnet sich
FACES = [('vorsatz', 'notiz'), ('tag1', 'notiz'), ('tag2', 'notiz'), ('tag3', 'notiz'), ('tag1', 'notiz'), ('tag2', 'notiz'), ('tag3', 'notiz')]
N = len(FACES); STEP = .0022
bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
for i, (a, b) in enumerate(FACES):
    st, dur = 48 + i * 6.2, 40; lft = left_for(BOARD + .02 + i * STEP)
    o = leaf(i, printed(f'Blatt{i}', a, b)); lift = lambda f, i=i: (N - i) * STEP
    bake(o, lambda f, st=st, dur=dur, lft=lft, i=i: leaf_pts(i, f, st, dur, lft, lift(f)), range(int(st) - 1, min(END, int(st + dur) + 2) + 1))
P = curve(right)                          # fester Stapel mit der Titelseite obenauf
V = [(x, y, z - .001) for x, z in P for y in (-D / 2, D / 2)] + [(x, y, BOARD + .003) for x, z in P for y in (-D / 2, D / 2)]
m2 = 2 * (NX + 1); F = [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(NX)]
F += [(m2 + 2 * k, 2 * k + m2 + 2, 2 * k + 2, 2 * k) for k in range(NX)] + [(2 * k + 1, 2 * k + 3, m2 + 2 * k + 3, m2 + 2 * k + 1) for k in range(NX)]
F += [(2 * NX, m2 + 2 * NX, m2 + 2 * NX + 1, 2 * NX + 1), (0, 1, m2 + 1, m2)]
mesh('Block', V, F, SCHNITT, smooth=False)
titel = leaf('Titel', printed('Titel', 'titel', 'notiz')); titel.data.vertices.foreach_set('co', [c for x, z in P for j in range(NYL + 1) for c in (x, -D / 2 + D * j / NYL, z + .0004)])
band = Mat('Lesezeichen', (.35, .74, .55), .4, Sheen_Weight=.4).m
R = [(.0, .11), (-.03, .105), (-.07, .07), (-.13, .022), (-.22, .006), (-.34, .007), (-.46, .005)]
bm = mesh('Lesezeichen', [(.36 + sx * .024 + .03 * (k / 6) ** 2, -D / 2 + y + (.03 if k == 6 and sx else 0) , z) for k, (y, z) in enumerate(R) for sx in (-1, 0, 1)],
    [(3 * k + a, 3 * k + a + 1, 3 * k + a + 4, 3 * k + a + 3) for k in range(6) for a in (0, 1)], band)
sm = bm.modifiers.new('s', 'SUBSURF'); sm.levels = sm.render_levels = 3; so = bm.modifiers.new('d', 'SOLIDIFY'); so.thickness = .003
mesh('Tisch', [(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [(0, 1, 2, 3)], desk())

# --- Licht: große weiche Fläche, Kante von hinten, ein Streifen, der über die Folie gleitet ---------
def area(name, e, col, sx, sy, loc, at):
    l = bpy.data.lights.new(name, 'AREA'); l.energy, l.color, l.shape, l.size, l.size_y = e, col, 'RECTANGLE', sx, sy
    o = link(bpy.data.objects.new(name, l)); o.location = loc; aim(o, at); return o
def aim(o, at):
    o.rotation_mode = 'QUATERNION'; q = (Vector(at) - Vector(o.location)).to_track_quat('-Z', 'Y')
    if o.get('q'): q.make_compatible(o.rotation_quaternion)
    o['q'] = 1; o.rotation_quaternion = q
soft = area('Softbox', 290, (1, .965, .91), 3.4, 3.4, (-3.4, 2.4, 4.6), (.6, 0, 0))
rim = area('Kante', 120, (.80, 1, .92), 4, .8, (2.6, 3.8, 2.0), (.6, 0, .1))
glide = area('Streifen', 0, (1, 1, 1), .5, 3.6, (0, 3, 3), (.77, .06, .25))
page = area('Seitenlicht', 0, (1, .99, .97), 3, 3, (.9, .9, 4.4), (.76, 0, .2))
wd = bpy.data.worlds.new('Raum'); sc.world = wd; wd.use_nodes = True
bgn = next(n for n in wd.node_tree.nodes if n.type == 'BACKGROUND'); bgn.inputs[0].default_value = (.55, .72, .66, 1); bgn.inputs[1].default_value = .2

# --- Kamera -----------------------------------------------------------------
cd = bpy.data.cameras.new('Kamera'); cam = link(bpy.data.objects.new('Kamera', cd)); sc.camera = cam
cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 24; cd.angle = math.radians(34); cd.dof.use_dof = True
C = (W + .05) / 2
KEYS = [  # Bild, Ort, Ziel, Blende
    (1, (C - .24, -1.9, 2.25), (C + .01, .03, .24), .5), (30, (C - .1, -2.2, 3.3), (C, .02, .24), .8),
    (66, (C + .05, -3.1, 5.6), (C - .03, -.06, .2), 1.4), (104, (C, -1.9, 5.2), (C - .02, -.02, .2), 1.6), (150, (W / 2, -.2, 4.95), (W / 2, .09, .2), 2.4), (160, (W / 2, -.19, 4.9), (W / 2, .09, .2), 2.4),  # hält so, dass oben der Tisch bleibt: Weiß unter der Uhr gäbe dort eine Kante
] if PHONE else [
    (1, (C - .5, -1.45, 1.45), (C, .02, .24), .45), (30, (C - .25, -2.2, 2.5), (C, .0, .24), .75),
    (66, (.25, -3.0, 4.3), (.12, -.1, .15), 1.4), (104, (.28, -2.0, 4.2), (.24, -.05, .15), 1.6), (150, (W / 2, -.16, 1.56), (W / 2, -.03, .2), 2.4), (160, (W / 2, -.155, 1.5), (W / 2, -.03, .2), 2.4)]
def path(f, col):  # weiche Kurve durch alle Stationen
    t = [k[0] for k in KEYS]; v = [Vector(k[col]) if col < 3 else Vector((k[3], 0, 0)) for k in KEYS]
    i = max(0, min(len(t) - 2, next((j for j in range(len(t) - 1) if f <= t[j + 1]), len(t) - 2))); h = t[i + 1] - t[i]; u = (f - t[i]) / h
    tan = lambda j: Vector((0, 0, 0)) if j in (0, len(t) - 1) else (v[j + 1] - v[j - 1]) / (t[j + 1] - t[j - 1])
    return (2 * u ** 3 - 3 * u * u + 1) * v[i] + (u ** 3 - 2 * u * u + u) * h * tan(i) + (3 * u * u - 2 * u ** 3) * v[i + 1] + (u ** 3 - u * u) * h * tan(i + 1)
def key(o, f, *p):
    for a in p: o.keyframe_insert(a, frame=f)
opened = lambda f: ease(f, O0, O1)
bake(spine, lambda f: [(p.x, y, p.z) for p in spine_pts(opened(f)) for y in (-yb, yb)], range(O0, O1 + 1))
for f in range(1, END + 1):
    o = opened(f); front.location = hinge(o); front.rotation_euler = (0, -math.pi * o, 0); key(front, f, 'location', 'rotation_euler')
    cam.location = path(f, 1); at = path(f, 2); aim(cam, at); key(cam, f, 'location', 'rotation_quaternion')
    cd.dof.focus_distance = (cam.location - at).length; cd.dof.aperture_fstop = max(.3, path(f, 3).x); key(cd.dof, f, 'focus_distance', 'aperture_fstop')
    u = clamp((f - 1) / 44); glide.location = (mix(-1.6, 2.9, u), 1.9, 2.6); aim(glide, (C, .06, .25)); glide.data.energy = 60 * math.sin(math.pi * u) ** .6 if 0 < u < 1 else 0
    key(glide, f, 'location', 'rotation_quaternion'); key(glide.data, f, 'energy')
    page.data.energy = 45 * ease(f, 44, 74) + 105 * ease(f, 96, 146); key(page.data, f, 'energy')

os.makedirs(OUT, exist_ok=True)
if '-' in WHAT: a, b = map(int, WHAT.split('-')); todo = range(a, b + 1)
else: todo = range(1, END + 1) if WHAT == 'all' else [int(x) for x in WHAT.split(',')]
for f in todo:
    p = f'{OUT}/{f:04d}.png'
    if WHAT == 'all' or '-' in WHAT:
        if os.path.exists(p): continue   # abgebrochene Läufe setzen fort
    sc.frame_set(f); rd.filepath = p; bpy.ops.render.render(write_still=True)
