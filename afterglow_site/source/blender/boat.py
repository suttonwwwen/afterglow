# Night cruiser, built and baked headless:  blender -b -P boat.py -- preview|bake
# Author space: x beam, y forward, z up, metres.
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); MODE = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'preview'
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

def mat(name, col, rough=.4, metal=0, emit=None, power=0, alpha=1):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = power
    return m
M = {
 'hull': mat('hull', (.040, .028, .085), .3), 'white': mat('white', (.50, .48, .58), .35), 'dark': mat('dark', (.02, .02, .028), .55), 'steel': mat('steel', (.62, .62, .68), .25, 1),
 'rubber': mat('rubber', (.012, .012, .015), .8), 'deck': mat('deck', (.13, .075, .06), .5), 'seat': mat('seat', (.07, .03, .11), .65), 'rope': mat('rope', (.36, .29, .22), .9), 'orange': mat('orange', (.75, .16, .05), .5), 'skin': mat('skin', (.50, .27, .19), .5), 'coat': mat('coat', (.62, .33, .02), .42),
 'cap_w': mat('cap_w', (.62, .60, .66), .6), 'cap_d': mat('cap_d', (.012, .012, .02), .25), 'eye': mat('eye', (.75, .75, .78), .15), 'hair': mat('hair', (.42, .40, .42), .85), 'gold': mat('gold', (.85, .55, .16), .3, 1), 'reflex': mat('reflex', (.82, .82, .88), .35), 'em_sign': mat('em_sign', (0, 0, 0), .5, 0, (1, .84, .95), 7),
 'glass': mat('glass', (.02, .02, .03), .05, 0, None, 0, .25),
 'em_mag': mat('em_mag', (0, 0, 0), .5, 0, (1, .06, .62), 26), 'em_cyan': mat('em_cyan', (0, 0, 0), .5, 0, (.04, .55, 1), 22), 'em_lamp': mat('em_lamp', (0, 0, 0), .5, 0, (.92, .88, 1), 30), 'em_warm': mat('em_warm', (0, 0, 0), .5, 0, (1, .50, .24), 10), 'em_screen': mat('em_screen', (0, 0, 0), .5, 0, (.12, .65, 1), 7), 'em_red': mat('em_red', (0, 0, 0), .5, 0, (1, .03, .05), 22), 'em_green': mat('em_green', (0, 0, 0), .5, 0, (.05, 1, .3), 18) }
OBJ = []
def obj(me, m, bevel=0, seg=2, smooth=True, name='o'):
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(M[m])
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(32); b.harden_normals = True
    if smooth:
        for p in me.polygons: p.use_smooth = True
    OBJ.append(o); return o
def mesh(v, f, name='m'):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return me
def box(w, d, h, m, x, y, z, b=.02, rot=(0, 0, 0), seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(w, d, h)); me = bpy.data.meshes.new('box'); bm.to_mesh(me); bm.free(); o = obj(me, m, b, seg); o.location = (x, y, z); o.rotation_euler = rot; return o
def cyl(r, h, m, x, y, z, axis='Z', r2=None, b=.008, n=32):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h); me = bpy.data.meshes.new('cyl'); bm.to_mesh(me); bm.free(); o = obj(me, m, b, 2); o.location = (x, y, z); o.rotation_euler = {'Z': (0, 0, 0), 'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0)}[axis]; return o
def ball(r, m, x, y, z, s=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=r); me = bpy.data.meshes.new('ball'); bm.to_mesh(me); bm.free(); o = obj(me, m); o.location = (x, y, z); o.scale = s; return o
def torus(R, r, m, x, y, z, rot=(0, 0, 0), n=36, k=10):
    v = [((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)) for a in [i / n * 2 * math.pi for i in range(n)] for b in [j / k * 2 * math.pi for j in range(k)]]
    f = [(i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k) for i in range(n) for j in range(k)]; o = obj(mesh(v, f), m); o.location = (x, y, z); o.rotation_euler = rot; return o
def tube(pts, r, m, res=4, cyc=False, kind='NURBS'):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 3; c.resolution_u = res; c.use_fill_caps = True
    s = c.splines.new('POLY' if kind == 'POLY' else 'BEZIER');
    if kind == 'POLY': s.points.add(len(pts) - 1); [setattr(p, 'co', (*q, 1)) for p, q in zip(s.points, pts)]
    else:
        s.bezier_points.add(len(pts) - 1)
        for p, q in zip(s.bezier_points, pts): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    s.use_cyclic_u = cyc; t = bpy.data.objects.new('t', c); sc.collection.objects.link(t); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(t.evaluated_get(dg)); bpy.data.objects.remove(t); me.materials.clear(); return obj(me, m)
def prism(prof, w, m, b=.03, x=0, seg=3):  # side profile (y,z) across the beam
    n = len(prof); v = [(x - w / 2, *p) for p in prof] + [(x + w / 2, *p) for p in prof]; f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]; return obj(mesh(v, f), m, b, seg)
def cut(o, c):
    b = o.modifiers.new('cut', 'BOOLEAN'); b.object = c; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'
    if o.modifiers.get('b'): # bevel after cutting
        with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_move_to_index(modifier='cut', index=0)
    c.hide_render = True; OBJ.remove(c); CUT.append(c)
CUT = []
def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me

# ---------- hull
beam = lambda s: 1.72 * max(0, 1 - s ** 2.6) ** .62
sheer = lambda s: .95 + .62 * s * s
keel = lambda s: -.8 + 1.35 * s ** 5
yat = lambda s, z: -5 + s * 10.3 + max(0, z + .4) * .55 * s ** 4
def hp(s, v):
    b, k, sh, ch = beam(s), keel(s), sheer(s), -.12 + .95 * s ** 3.2
    if v < .4: q = v / .4; x = b * .80 * q; z = k + (ch - k) * q ** 1.25
    else: q = (v - .4) / .6; x = b * (.80 + .20 * q ** .7) + (.05 if 0 < q < .07 else 0) * min(1, b); z = ch + (sh - ch) * q
    return (x, yat(s, z), z)
def skin(v0, v1, nv, m, off=0, s0=0, s1=1, ns=110):
    v, f = [], []
    for i in range(ns + 1):
        for j in range(nv + 1):
            p = hp(s0 + (s1 - s0) * i / ns, v0 + (v1 - v0) * j / nv); v.append((p[0] + off, p[1], p[2]))
    W = nv + 1; f = [(i * W + j, (i + 1) * W + j, (i + 1) * W + j + 1, i * W + j + 1) for i in range(ns) for j in range(nv)]; n = len(v)
    v += [(-a, b, c) for a, b, c in v]; f += [tuple(n + k for k in reversed(q)) for q in f]; return v, f
v, f = skin(0, .4, 8, 'dark'); obj(mesh(v, f), 'dark'); v, f = skin(.4, .74, 12, 'hull'); obj(mesh(v, f), 'hull'); v, f = skin(.74, 1, 8, 'white'); obj(mesh(v, f), 'white')
for a, b, m, off in ((.405, .435, 'white', .006), (.715, .742, 'steel', .008), (.925, .940, 'hull', .006)): v, f = skin(a, b, 1, m, off, 0, .985); obj(mesh(v, f), m)
ring = [hp(0, j / 24) for j in range(25)]; tr = ring + [(-x, y, z) for x, y, z in reversed(ring[1:])]; obj(mesh(tr, [tuple(range(len(tr)))]), 'hull')
S = [i / 40 for i in range(41)]
for sg in (-1, 1):
    tube([(sg * (beam(s * .985) + .035), yat(s * .985, sheer(s * .985)), sheer(s * .985) - .03) for s in S], .06, 'rubber')
    tube([(sg * (hp(s * .965, .63)[0] + .02), *hp(s * .965, .63)[1:]) for s in S], .020, 'em_mag')
    tube([(sg * (hp(s * .965, .63)[0] + .012), hp(s * .965, .63)[1], hp(s * .965, .63)[2] + .045) for s in S], .016, 'steel')
    tube([(sg * (hp(s * .965, .63)[0] + .012), hp(s * .965, .63)[1], hp(s * .965, .63)[2] - .045) for s in S], .016, 'steel')
    for s in (.30, .42, .54): p = hp(s, .78); cyl(.045, .04, 'steel', sg * p[0], p[1], p[2], 'X')           # scuppers
# deck, bulwark inside, cap rail
DZ = lambda s: sheer(s) - .30
v, f = [], []
for i in range(81):
    s = i / 80 * .985
    for j in range(17): q = 2 * j / 16 - 1; z = DZ(s) + .04 * (1 - q * q); v.append((q * (beam(s) * .955), yat(s, z), z))
f = [(i * 17 + j, i * 17 + j + 1, (i + 1) * 17 + j + 1, (i + 1) * 17 + j) for i in range(80) for j in range(16)]; obj(mesh(v, f), 'deck')
for sg in (-1, 1):
    v = [];
    for i in range(81): s = i / 80 * .985; v += [(sg * beam(s) * .955, yat(s, DZ(s)), DZ(s) - .02), (sg * (beam(s) * .955 + .0), yat(s, sheer(s)), sheer(s)), (sg * (beam(s) + .01), yat(s, sheer(s)), sheer(s))]
    obj(mesh(v, [(i * 3 + k, i * 3 + 3 + k, i * 3 + 4 + k, i * 3 + 1 + k) for i in range(80) for k in (0, 1)]), 'white')
box(3.3, .10, .30, 'white', 0, -4.95, .80, .03)
# ---------- trunk cabin
trunk = prism([(-2.0, .55), (3.35, .72), (3.05, 1.22), (2.35, 1.46), (1.5, 1.56), (-2.0, 1.56)], 2.34, 'white', .07, seg=4)
for q in trunk.data.vertices: q.co.x *= {3.35: .66, 3.05: .70, 2.35: .84}.get(round(q.co.y, 2), 1)
for sg in (-1, 1):
    for y in (-1.2, -.3, .6):
        z = 1.20; cyl(.135, .05, 'em_warm', sg * 1.155, y, z, 'X'); torus(.155, .026, 'steel', sg * 1.172, y, z, (0, math.pi / 2, 0)); cyl(.14, .012, 'glass', sg * 1.185, y, z, 'X')
        for k in range(6): a = k * math.pi / 3; ball(.010, 'steel', sg * 1.195, y + .156 * math.cos(a), z + .156 * math.sin(a))
    tube([(sg * (1.02 if y < 1.7 else .80), y, 1.60 if y < 1.5 else 1.60 - (y - 1.5) * .19) for y in (.9, 1.6, 2.2, 2.6)], .016, 'steel')
box(.66, .66, .07, 'dark', 0, 2.42, 1.50, .02, (-.16, 0, 0)); box(.50, .50, .03, 'em_warm', 0, 2.42, 1.545, .01, (-.16, 0, 0)); box(.05, .62, .025, 'dark', 0, 2.42, 1.565, .005, (-.16, 0, 0)); box(.62, .05, .025, 'dark', 0, 2.42, 1.565, .005, (-.16, 0, 0))
# ---------- wheelhouse with real windows
WH = [(-1.55, 1.54), (1.50, 1.54), (.70, 2.62), (-1.42, 2.62)]
wh = prism(WH, 2.06, 'hull', .035)
inner = prism([(-1.49, 1.50), (1.42, 1.50), (.66, 2.56), (-1.36, 2.56)], 1.94, 'dark', 0); cut(wh, inner)
def slant(z): return 1.50 + (z - 1.54) * (.70 - 1.50) / (2.62 - 1.54)
def window(prof): c = prism(prof, 3, 'dark', .05, seg=3); apply(c); cut(wh, c)
W1 = [(-1.28, 1.74), (-.36, 1.74), (-.36, 2.51), (-1.22, 2.51)]; W2 = [(-.20, 1.74), (1.16, 1.74), (.62, 2.51), (-.20, 2.51)]
window(W1); window(W2)
sl = math.atan2(.80, 1.08)
for i in (-1, 0, 1):
    z = 2.09; c = box(.56, .5, .80, 'dark', i * .635, slant(z), z, .04, (sl, 0, 0), 3); apply(c); cut(wh, c)
    g = box(.60, .012, .84, 'glass', i * .635, slant(z) - .035, z, 0, (sl, 0, 0))
    tube([(i * .635 - .14, slant(2.49) + .05, 2.49), (i * .635 - .06 + .12, slant(2.0) + .045, 2.0)], .009, 'dark', kind='POLY'); tube([(i * .635 - .05, slant(2.36) + .04, 2.36), (i * .635 + .16, slant(1.80) + .04, 1.80)], .011, 'rubber', kind='POLY')
for sg in (-1, 1):
    for W in (W1, W2):
        n = len(W); cy = sum(p[0] for p in W) / n; cz = sum(p[1] for p in W) / n; P = [(sg * 1.005, cy + (y - cy) * 1.03, cz + (z - cz) * 1.04) for y, z in W]; obj(mesh(P, [(0, 1, 2, 3)]), 'glass', smooth=False)
        tube([(sg * 1.034, y, z) for y, z in W], .014, 'rubber', cyc=True, kind='POLY')
door = box(.72, .05, 1.0, 'white', .42, -1.56, 2.03, .02); box(.42, .03, .42, 'em_warm', .42, -1.585, 2.24, .03); ball(.028, 'steel', .16, -1.62, 1.98); box(.80, .07, 1.07, 'dark', .42, -1.535, 2.035, .02)
# interior: lit ceiling strip, dash, screens, wheel, seats, helmsman
box(1.5, .42, .02, 'em_warm', 0, -.3, 2.545, 0); box(1.86, .52, .26, 'dark', 0, 1.02, 1.66, .03, (-.2, 0, 0))
for x, w in ((-.55, .40), (-.08, .34), (.5, .5)): box(w, .02, .20, 'em_screen', x, .80, 1.88, .008, (-.45, 0, 0)); box(w + .05, .03, .25, 'dark', x, .825, 1.88, .01, (-.45, 0, 0))
torus(.16, .016, 'steel', -.42, .62, 1.73, (1.15, 0, 0))
for x in (-.42, .45): box(.46, .44, .10, 'seat', x, .02, 1.59, .04, seg=3); box(.46, .10, .58, 'seat', x, -.22, 1.86, .04, (.12, 0, 0), 3)
# ---------- the captain: parts are fused by a voxel remesh, face looks along +y
HX, HY, HZ = -.42, .09, 2.195
def blob(parts, m, voxel=.005, smooth=4, crease=0, dec=.5):
    bm = bmesh.new()
    def sph(p, r, s=(1, 1, 1)): bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=r, matrix=Matrix.Translation(Vector(p)) @ Matrix.Diagonal((*s, 1)))
    for q in parts:
        if q[0] == 's': sph(*q[1:])
        else:
            a, b, r0, r1 = Vector(q[1]), Vector(q[2]), q[3], q[4]; n = max(2, int((b - a).length / (min(r0, r1) * .35)))
            for i in range(n + 1): t = i / n; sph(a.lerp(b, t), r0 + (r1 - r0) * t)
    me = bpy.data.meshes.new('blob'); bm.to_mesh(me); bm.free(); o = obj(me, m, name='captain'); o.location = (HX, HY, HZ)
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.use_smooth_shade = True
    s = o.modifiers.new('s', 'SMOOTH'); s.iterations = smooth; s.factor = .5
    if crease: t = bpy.data.textures.new('c', 'CLOUDS'); t.noise_scale = .075; t.noise_depth = 2; w = o.modifiers.new('d', 'DISPLACE'); w.texture = t; w.strength = crease; w.mid_level = .5
    k = o.modifiers.new('k', 'DECIMATE'); k.ratio = dec; return o
both = lambda f: [p for sg in (-1, 1) for p in f(sg)]
blob([('s', (0, -.008, .035), .098, (.84, 1.04, 1.0)), ('s', (0, .026, -.046), .066, (.90, .95, .95)), ('s', (0, .070, -.080), .024), ('c', (0, .088, .026), (0, .106, -.012), .009, .0125), ('s', (0, .098, -.015), .0150, (1.25, .85, .8)), ('c', (-.040, .080, .033), (.040, .080, .033), .0115, .0115), ('c', (-.020, .090, -.050), (.020, .090, -.050), .0075, .0075), ('c', (0, -.015, -.06), (0, -.030, -.17), .052, .056)]
     + both(lambda s: [('s', (s * .040, .056, -.016), .029), ('s', (s * .084, -.004, .002), .023, (.35, .85, 1.3))]), 'skin', .0036, 3, 0, .6)
for sg in (-1, 1):
    ball(.0125, 'eye', HX + sg * .031, HY + .079, HZ + .013); ball(.0058, 'cap_d', HX + sg * .030, HY + .0875, HZ + .0115); ball(.0150, 'skin', HX + sg * .031, HY + .0775, HZ + .0205, (1.12, .95, .72)); ball(.0140, 'skin', HX + sg * .031, HY + .0765, HZ + .0020, (1.1, .95, .62))
    tube([(HX + sg * .016, HY + .094, HZ + .034), (HX + sg * .032, HY + .093, HZ + .040), (HX + sg * .050, HY + .080, HZ + .032)], .0058, 'hair')
blob([('s', (0, .056, -.084), .050, (1.08, .92, .92)), ('s', (0, .078, -.078), .027, (1.2, .9, .9)), ('s', (0, .062, -.112), .034, (1.1, .8, 1.1))] + both(lambda s: [('c', (s * .079, .006, .012), (s * .066, .036, -.050), .011, .021), ('c', (s * .066, .036, -.050), (s * .030, .064, -.085), .021, .026), ('c', (0, .1015, -.034), (s * .036, .084, -.050), .0105, .0075)]), 'hair', .0036, 1, .012, .6)
blob([('s', (0, -.030, .030), .094, (.90, .90, .86)), ('s', (0, -.052, -.020), .064, (1.05, .72, .9))], 'hair', .0045, 1, .010, .5)
# cap: band, soft crown, visor, badge
def capo(o): o.rotation_euler = (-.10, 0, 0); return o
capo(cyl(.0965, .042, 'cap_d', HX, HY - .006, HZ + .082, b=.004)).scale = (.90, 1.07, 1); capo(cyl(.0975, .008, 'gold', HX, HY - .006, HZ + .070, b=.002)).scale = (.90, 1.07, 1)
co = blob([('s', (0, -.006, .118), .128, (.90, 1.04, .20)), ('s', (0, .030, .128), .105, (.95, .95, .24))], 'cap_w', .005, 5, 0, .5); co.name = 'captain'
v = []; NA = 22
for i in range(NA + 1):
    a = math.radians(-68 + 136 * i / NA); e = math.cos(a * 1.32) ** .7 if abs(a * 1.32) < math.pi / 2 else 0
    for k in range(5): q = k / 4; r = .096 + .062 * e * q; v.append((r * .92 * math.sin(a), r * 1.07 * math.cos(a) - .006, .066 - .030 * q * q * e))
vis = obj(mesh(v, [(i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5) for i in range(NA) for k in range(4)]), 'cap_d'); vis.location = (HX, HY, HZ); so = vis.modifiers.new('t', 'SOLIDIFY'); so.thickness = .005
ball(.013, 'gold', HX, HY + .101, HZ + .090, (1, .5, 1.2))
# oilskin jacket with collar, folded hood, cuffs, zip and reflective bands; sleeves reach the wheel
WR = lambda s: (s * .150, .455, -.470)
blob([('s', (0, -.010, -.345), .150, (1.14, .76, 1.15)), ('s', (0, .004, -.53), .145, (1.08, .86, 1.15)), ('c', (-.150, -.018, -.240), (.150, -.018, -.240), .066, .066), ('c', (-.07, -.025, -.185), (.07, -.025, -.185), .055, .055), ('s', (0, -.105, -.190), .072, (1.35, .72, .85))]
     + both(lambda s: [('c', (s * .185, -.018, -.250), (s * .245, .115, -.470), .064, .054), ('c', (s * .245, .115, -.470), WR(s), .054, .040)]), 'coat', .0065, 2, .022, .5)
def stripe(o, bands, keep):  # cut clean edges into the cloth and lift those faces into a reflective strip
    apply(o); bm = bmesh.new(); bm.from_mesh(o.data)
    for p, n, w in bands:
        n = Vector(n).normalized()
        for e in (-w, w): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(p) + n * e, plane_no=n)
    c = bm.copy(); hit = lambda f: any(abs((f.calc_center_median() - Vector(p)).dot(Vector(n).normalized())) < w and keep(i, f.calc_center_median()) for i, (p, n, w) in enumerate(bands))
    bmesh.ops.delete(c, geom=[f for f in c.faces if not hit(f)], context='FACES'); c.normal_update()
    for v in c.verts: v.co += v.normal * .0022
    me = bpy.data.meshes.new('str'); c.to_mesh(me); s = obj(me, 'reflex'); s.location = o.location; bm.free(); c.free()
_coat = [o for o in OBJ if o.name.startswith('captain')][-1]; _ax = [(Vector(WR(s)) - Vector((s * .245, .115, -.470)), Vector((s * .245, .115, -.470))) for s in (-1, 1)]
stripe(_coat, [((0, 0, -.375), (0, 0, 1), .014), ((0, 0, -.43), (0, 0, 1), .014)] + [(tuple(e + a * .42), tuple(a), .015) for a, e in _ax], lambda i, p: (abs(p.x) < .178 and p.y < .135) if i < 2 else (p.y > .17 and (p.x < 0) == (i == 2) and abs(p.x) > .13))
for k in range(2): t = torus(.074 - .004 * k, .014, 'coat', HX, HY - .022, HZ - .132 + k * .020, (.18, 0, 0)); t.scale = (1, .95, 1)
tube([(HX, HY + .060, HZ - .20), (HX, HY + .094, HZ - .27), (HX, HY + .104, HZ - .38), (HX, HY + .122, HZ - .50), (HX, HY + .122, HZ - .62)], .0050, 'dark')
for sg in (-1, 1):
    w = Vector(WR(sg)); c = (HX + w.x, HY + w.y, HZ + w.z); e = Vector((sg * .245, .115, -.470)); r = Vector((w - e)).to_track_quat('Z', 'Y').to_euler(); torus(.038, .0075, 'coat', *c, r)
    blob([('c', (w.x, w.y, w.z), (sg * .152, .500, -.474), .026, .030), ('s', (sg * .153, .515, -.474), .034, (.72, 1.05, 1.1))] + [p for k in range(4) for p in (('c', (sg * .155, .530, -.448 - k * .0165), (sg * .168, .556, -.452 - k * .0165), .0092, .0088), ('c', (sg * .168, .556, -.452 - k * .0165), (sg * .150, .562, -.458 - k * .0165), .0088, .0078))] + [('c', (sg * .138, .505, -.450), (sg * .132, .545, -.440), .0105, .009)], 'skin', .0038, 1, 0, .6)
    blob([('c', (sg * .085, .02, -.66), (sg * .115, .36, -.66), .080, .062), ('c', (sg * .115, .36, -.66), (sg * .115, .40, -.80), .060, .050)], 'dark', .009, 2, .012, .5)
# ---------- hardtop and gear
ht = prism([(-2.55, 2.62), (1.02, 2.62), (1.26, 2.67), (1.02, 2.76), (-2.50, 2.80)], 2.50, 'white', .045, seg=4)
for sg in (-1, 1):
    tube([(sg * 1.22, y, 2.612) for y in (-2.5, -1, .4, .98)], .013, 'em_mag', kind='POLY'); tube([(sg * 1.08, -2.42, 1.0), (sg * 1.12, -2.40, 1.8), (sg * 1.12, -2.36, 2.64)], .036, 'steel'); tube([(sg * 1.1, y, 2.89) for y in (-2.1, -1.0, .2)], .018, 'steel')
    for y in (-2.1, -1.0, .2): tube([(sg * 1.1, y, 2.76), (sg * 1.1, y, 2.89)], .014, 'steel', kind='POLY')
    ball(.055, 'em_red' if sg < 0 else 'em_green', sg * 1.275, .72, 2.72); box(.06, .16, .12, 'dark', sg * 1.235, .72, 2.72, .015)
box(2.3, .06, .03, 'em_warm', 0, -2.50, 2.60, 0)
box(1.62, .12, .13, 'dark', 0, .80, 2.90, .03)
for i in range(6): x = -.65 + i * .26; cyl(.088, .10, 'steel', x, .85, 2.90, 'Y', b=.015); cyl(.070, .02, 'em_lamp', x, .905, 2.90, 'Y')
cyl(.15, .34, 'white', 0, -.95, 2.94, r2=.10, b=.02); b = box(1.45, .13, .10, 'white', 0, -.95, 3.19, .045, (0, 0, .5), 4); b.name = 'radar'
ball(.30, 'white', .74, -1.75, 3.02, (1, 1, .9)); cyl(.22, .12, 'white', .74, -1.75, 2.83, b=.02); cyl(.17, .62, 'white', -.74, -1.7, 2.97, 'Y', b=.05); tube([(-.74 + .172 * math.cos(a), -1.55, 2.97 + .172 * math.sin(a)) for a in [k * math.pi / 8 for k in range(16)]], .01, 'steel', cyc=True, kind='POLY')
for x in (-.11, .11): tube([(x, -2.0, 2.75), (x * .7, -2.08, 3.6), (x * .35, -2.18, 4.4)], .026, 'steel')
for k in range(6): z = 2.95 + k * .24; w = .11 * (1 - (z - 2.75) * .37); tube([(-w, -2.02 - (z - 2.75) * .1, z), (w, -2.02 - (z - 2.75) * .1, z)], .012, 'steel', kind='POLY')
tube([(-.52, -2.12, 3.78), (0, -2.12, 3.84), (.52, -2.12, 3.78)], .018, 'steel'); ball(.052, 'em_mag', -.52, -2.12, 3.85); ball(.052, 'em_cyan', .52, -2.12, 3.85); cyl(.06, .12, 'dark', 0, -2.18, 4.44, b=.01); ball(.062, 'em_lamp', 0, -2.18, 4.55, (1, 1, 1.2))
for x, h in ((-.95, 2.4), (.98, 1.9)): cyl(.03, .16, 'dark', x, -2.15, 2.86); tube([(x, -2.15, 2.9), (x * 1.04, -2.3, 2.9 + h * .5), (x * 1.08, -2.65, 2.9 + h)], .009, 'white')
for x in (-1, 1): tube([(x * .04, -2.17, 4.35), (x * .62, -2.3, 3.5), (x * 1.16, -2.46, 2.82)], .005, 'steel');
cyl(.10, .22, 'dark', .35, -.2, 2.87, 'Z', .07); cyl(.14, .26, 'steel', .35, -.12, 3.04, 'Y', .10); cyl(.115, .02, 'em_lamp', .35, .012, 3.04, 'Y')
# ---------- rails
def railpt(i, n, h): s = .46 + (1 - abs(i) / n) * .525; z = sheer(s); return ((1 if i > 0 else -1 if i < 0 else 0) * max(beam(s) - .04, 0), yat(s, z) - .02, z + h)
for h, r in ((.66, .022), (.44, .010), (.22, .010)): tube([railpt(i, 18, h) for i in range(-18, 19)], r, 'steel')
for i in range(-18, 19, 3):
    if i: a = railpt(i, 18, 0); b = railpt(i, 18, .66); tube([a, b], .015, 'steel', kind='POLY'); cyl(.036, .02, 'steel', *a)
for sg in (-1, 1):
    tube([(sg * 1.60, -2.75, 1.0), (sg * 1.64, -2.85, 1.62), (sg * 1.64, -3.6, 1.66), (sg * 1.62, -4.6, 1.62), (sg * 1.58, -4.85, 1.5), (sg * 1.56, -4.88, 1.0)], .022, 'steel'); tube([(sg * 1.63, -2.84, 1.32), (sg * 1.64, -3.6, 1.34), (sg * 1.61, -4.84, 1.30)], .011, 'steel')
    for y in (-3.5, -4.2): tube([(sg * 1.62, y, .96), (sg * 1.64, y, 1.65)], .014, 'steel', kind='POLY')
    for y in (-3.5, -1.7, .1, 1.9):
        s = (y + 5) / 10.3; x = beam(s) + .20; z = sheer(s) - .42; cyl(.135, .46, 'white', sg * x, y, z, b=.06); cyl(.138, .10, 'hull', sg * x, y, z, b=.01); cyl(.045, .10, 'rubber', sg * x, y, z + .27); tube([(sg * x, y, z + .3), (sg * (beam(s) + .07), y, sheer(s) + .03), (sg * (beam(s) - .05), y, sheer(s) + .03)], .011, 'rope')
        for k in (-.12, 0, .12): torus(.137, .008, 'rubber', sg * x, y, z + k)
    for s in (.06, .50, .80): z = sheer(s) + .05; x = sg * (beam(s) - .05); y = yat(s, z); tube([(x, y - .16, z + .03), (x, y, z + .045), (x, y + .16, z + .03)], .022, 'steel'); box(.06, .12, .06, 'steel', x, y, z, .012)
# ---------- decks: winch, anchor, locker, crates, rope, hose, engine box
y0 = yat(.90, 1.4); box(.36, .34, .10, 'steel', 0, 4.15, 1.20, .02); cyl(.12, .34, 'steel', 0, 4.15, 1.34, 'X', b=.02); cyl(.17, .03, 'steel', -.16, 4.15, 1.34, 'X'); cyl(.17, .03, 'steel', .16, 4.15, 1.34, 'X'); tube([(0, 4.28, 1.40), (0, 4.7, 1.46), (0, 5.15, 1.56), (0, 5.55, 1.58)], .022, 'steel')
box(.14, .7, .06, 'steel', 0, 5.35, 1.55, .015); tube([(-.24, 5.62, 1.22), (-.1, 5.80, 1.10), (0, 5.80, 1.10), (.1, 5.80, 1.10), (.24, 5.62, 1.22)], .032, 'dark'); tube([(0, 5.6, 1.54), (0, 5.80, 1.1)], .028, 'dark', kind='POLY')
box(2.1, .62, .46, 'white', 0, -2.50, .97, .04, seg=3);
for x in (-.53, .53): box(1.0, .60, .13, 'seat', x, -2.50, 1.26, .05, seg=4); box(1.0, .12, .42, 'seat', x, -2.20, 1.50, .045, (-.14, 0, 0), 4)
box(.92, .60, .48, 'white', -.82, -4.25, .96, .04, seg=3); box(.94, .62, .06, 'dark', -.82, -4.25, 1.22, .02); box(.10, .02, .06, 'steel', -.82, -3.93, 1.12, .006)
box(.62, .46, .36, 'orange', .98, -4.30, .90, .03, (0, 0, .12)); box(.50, .40, .28, 'dark', 1.02, -4.28, 1.22, .03, (0, 0, -.1))
for k in range(5): torus(.27 - .012 * (k % 2), .032, 'rope', .34, -3.45, .74 + k * .056)
tube([(.34 + .27, -3.45, .97), (.75, -3.25, .74), (1.1, -3.5, .72), (1.45, -3.75, .80), (1.55, -4.2, 1.02)], .022, 'rope')
torus(.31, .062, 'orange', -1.10, -2.46, 2.02, (math.pi / 2, 0, 0));
for a in range(4): t = a * math.pi / 2 + .78; torus(.066, .012, 'white', -1.10 + .31 * math.cos(t), -2.46, 2.02 + .31 * math.sin(t), (0, math.pi / 2 - t, 0) if 0 else (0, -t, 0))
# ---------- engines and swim step
for x in (-.58, .58):
    prism([(-5.95, .86), (-5.25, .80), (-5.22, 1.30), (-5.36, 1.52), (-5.80, 1.50), (-6.0, 1.30)], .50, 'hull', .09, x, 5); box(.515, .60, .035, 'em_mag', x, -5.60, .99, 0); box(.52, .62, .012, 'steel', x, -5.60, 1.03, 0); prism([(-5.86, .86), (-5.34, .86), (-5.42, -.45), (-5.74, -.45)], .17, 'dark', .04, x); cyl(.10, .62, 'dark', x, -5.62, -.42, 'Y', b=.04); box(.02, .02, .16, 'steel', x, -5.2, .9, 0)
    for k in range(3): p = box(.06, .012, .30, 'steel', x + .13 * math.sin(k * 2.094), -5.96, -.42 + .13 * math.cos(k * 2.094), .003, (0, k * 2.094, .5))
box(2.9, .62, .07, 'deck', 0, -5.22, .24, .02);
for x in (-1.2, 1.2): tube([(x, -5.0, .0), (x, -5.45, .20)], .022, 'steel', kind='POLY')
tube([(-1.4, -5.55, .20), (0, -5.55, .20), (1.4, -5.55, .20)], .016, 'em_cyan', kind='POLY')
for x in (-1.18, -.92): tube([(x, -5.02, .25), (x, -5.06, .9), (x, -4.95, 1.25)], .018, 'steel')
for z in (.42, .62, .82): tube([(-1.18, -5.06, z), (-.92, -5.06, z)], .015, 'steel', kind='POLY')

# ---------- v3 detail: lettering, courtesy lights, rods, vents, floods, horns
def text(body, size, m, place):
    c = bpy.data.curves.new('txt', 'FONT'); c.body = body; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = 4; c.space_character = 1.12
    t = bpy.data.objects.new('txt', c); sc.collection.objects.link(t); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(t.evaluated_get(dg)); bpy.data.objects.remove(t); me.materials.clear()
    for q in me.vertices: q.co = place(q.co.x, q.co.y)
    return obj(me, m, smooth=False)
def onhull(sg, s0, v0, off=.012):
    def f(x, y): s = min(.97, max(0, s0 + sg * x / 10.3)); v = v0 + y / .62 * .6; p = hp(s, v); return (sg * (p[0] + off), p[1], p[2])
    return f
for sg in (-1, 1):
    text('AFTERGLOW', .23, 'hull', onhull(sg, .80, .832)); text('SW 07', .20, 'em_cyan', onhull(sg, .085, .56, .016))
    tube([(sg * (hp(s * .93, .41)[0] + .015), *hp(s * .93, .41)[1:]) for s in S], .012, 'em_cyan')
    for s in (.56, .64, .72, .80, .88): z = sheer(s) - .13; box(.03, .09, .05, 'em_warm', sg * (beam(s) * .955 - .03), yat(s, z), z, .008)
    for y in (-4.4, -3.6, -2.95): s = (y + 5) / 10.3; box(.03, .09, .05, 'em_warm', sg * (beam(s) * .955 - .03), y, sheer(s) - .14, .008)
    for k in range(5): box(.03, .30, .022, 'dark', sg * 1.178, -1.66, 1.10 + k * .05, .004, (0, sg * .5, 0))
    box(.05, .36, .30, 'steel', sg * 1.165, -1.66, 1.20, .01)
    tube([(sg * 1.06, -1.30, 2.53), (sg * 1.10, -1.25, 2.50), (sg * 1.10, .55, 2.50), (sg * 1.06, .60, 2.53)], .013, 'steel')
    for i, y in enumerate((-2.3, -2.0)):
        x = sg * (1.16 - i * .12); cyl(.026, .34, 'steel', x, y, 2.98); tube([(x, y, 2.9), (x * 1.04, y - .25, 3.5), (x * 1.12, y - .62, 4.25), (x * 1.22, y - 1.15, 4.95)], .010, 'orange' if i else 'hull'); cyl(.05, .07, 'steel', x, y - .10, 3.16, 'X')
    box(.20, .10, .14, 'dark', sg * .78, -2.56, 2.50, .02, (.5, 0, 0)); box(.17, .02, .11, 'em_lamp', sg * .78, -2.615, 2.475, .004, (.5, 0, 0))
    cyl(.05, .30, 'steel', .62 * sg, .42, 2.86, 'Y', r2=.025)
    for y in (-.6, .3): s = .5 + y * .06; tube([(sg * 1.0, y, 1.56), (sg * 1.0, y + .02, 1.62)], .012, 'steel', kind='POLY')
    for k in range(9): s = .47 + k * .055; p = railpt(int(sg * (18 - k * 2)), 18, .33); ball(.013, 'steel', *p)
text('AFTERGLOW', .115, 'em_mag', lambda x, y: (x, -5.022, .62 + y))
box(.64, .64, .05, 'white', -.1, -.15, 2.80, .02); box(.50, .50, .02, 'dark', -.1, -.15, 2.828, .006)
cyl(.16, .30, 'orange', -1.22, -3.35, .88, b=.02, r2=.18); torus(.175, .012, 'steel', -1.22, -3.35, 1.03)
tube([(-1.22 + .17, -3.35, 1.02), (-1.22, -3.30, 1.16), (-1.22 - .17, -3.35, 1.02)], .010, 'steel')
tube([(-1.5, -3.2, 1.55), (-1.52, -3.9, 1.60), (-1.45, -4.7, 1.58)], .016, 'orange')
for k in range(4): torus(.19 - .01 * (k % 2), .020, 'orange', -.45, 3.35, 1.16 + k * .036)

# ---------- the handle: a lit nameboard above the stern and lettering on the quarter
box(2.16, .07, .36, 'dark', 0, -2.50, 3.00, .02); tube([(-1.05, -2.54, 2.84), (1.05, -2.54, 2.84), (1.05, -2.54, 3.16), (-1.05, -2.54, 3.16)], .009, 'em_mag', cyc=True, kind='POLY')
for x in (-.9, .9): tube([(x, -2.46, 2.78), (x, -2.46, 2.86)], .02, 'steel', kind='POLY')
text('@suttonwwwen', .255, 'em_sign', lambda x, y: (x, -2.540, 3.015 + y))
for sg in (-1, 1): text('@suttonwwwen', .185, 'hull', onhull(sg, .233, .835))

# ---------- finish: apply, join, unwrap
bpy.context.view_layer.update()
for o in OBJ: apply(o)
for o in CUT: bpy.data.objects.remove(o)
radar = [o for o in OBJ if o.name == 'radar']; em = [o for o in OBJ if o.data.materials[0].name.startswith('em_')]; gl = [o for o in OBJ if o.data.materials[0].name == 'glass']; solid = [o for o in OBJ if o not in radar + em + gl]
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; bpy.ops.object.transform_apply(location=name != 'radar', rotation=True, scale=True); return o
body = join(solid, 'body'); lights = join(em, 'lights'); glass = join(gl, 'glass'); radar = join(radar, 'radar')
print('TRIS', sum(len(p.vertices) - 2 for p in body.data.polygons))
sc.render.engine = 'CYCLES'; cp = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX', 'CUDA'):
    try: cp.compute_device_type = t; cp.get_devices(); [setattr(d, 'use', d.type == t) for d in cp.devices]; sc.cycles.device = 'GPU'; print('DEVICE', t); break
    except Exception as e: print(e)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
if MODE == 'preview':
    bg.inputs[0].default_value = (.10, .06, .16, 1); bg.inputs[1].default_value = .5; sc.cycles.samples = 96; sc.cycles.use_denoising = True; sc.render.resolution_x = 1400; sc.render.resolution_y = 800; sc.view_settings.view_transform = 'AgX'
    s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'AREA')); s.data.energy = 900; s.data.size = 5; s.data.color = (.85, .7, 1); s.location = (7, 3, 9); s.rotation_euler = (Vector((0, 0, 0)) - s.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(s)
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.lens = 42
    for i, (p, t) in enumerate([((8.5, -10.5, 5.2), (0, -.4, 1.2)), ((8, 10, 3.4), (0, .4, 1.3)), ((3.6, -1.6, 3.2), (0, .1, 2.0)), ((-.62, .80, 2.28), (-.42, .10, 2.22)), ((-2.9, .35, 2.5), (-.42, .25, 2.10)), ((0.9, -9.5, 4.2), (0, -2, 2.3)), ((-9, -3.2, 2.4), (0, -2.2, 1.3))]):
        glass.hide_render = i in (3, 4); c.data.lens = 26 if i == 3 else 60 if i > 2 else 42; c.location = p; c.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{HERE}/prev_{i}.png'; bpy.ops.render.render(write_still=True)
else:
    for o in (body, radar):
        uv = o.data.uv_layers; [uv.remove(u) for u in list(uv)]; uv.new(name='bake'); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0015, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    R = 4096; bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); bpy.context.view_layer.objects.active = body; glass.hide_render = True; bg.inputs[1].default_value = 0; sc.render.bake.margin = 6
    def bake(kind, name, samples, **kw):
        im = bpy.data.images.new(name, R, R, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for m in body.data.materials: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
        sc.cycles.samples = samples; bpy.ops.object.bake(type=kind, **kw); return im
    import numpy as np
    ao = bake('AO', 'ao', 384); glow = bake('DIFFUSE', 'glow', 2048, pass_filter={'DIRECT', 'INDIRECT'})
    a = np.empty(R * R * 4, np.float32); ao.pixels.foreach_get(a); a = a.reshape(R, R, 4); g = np.empty(R * R * 4, np.float32); glow.pixels.foreach_get(g); g = g.reshape(R, R, 4); print('GLOW max', g[..., :3].max(), 'mean', g[..., :3].mean(), 'p99', np.percentile(g[..., :3], 99))
    def half(x): return (x[0::2, 0::2] + x[1::2, 0::2] + x[0::2, 1::2] + x[1::2, 1::2]) / 4
    out = np.ones((R // 2, R // 2, 4), np.float32); out[..., :3] = np.sqrt(np.clip(half(g)[..., :3] / 8, 0, 1)); g2 = out; a2 = np.ones_like(out); a2[..., :3] = half(a)[..., :3]
    for arr, n in ((g2, 'glow'), (a2, 'ao')):
        im = bpy.data.images.new(n + '_out', R // 2, R // 2); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(arr.ravel()); im.filepath_raw = f'{HERE}/{n}.png'; im.file_format = 'PNG'; im.save()
    glass.hide_render = False
    for m in bpy.data.materials:
        for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']: m.node_tree.nodes.remove(n)
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{HERE}/boat.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_lights=False, export_cameras=False)
print('DONE')
