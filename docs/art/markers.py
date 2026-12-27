"""The flag, flowers and opened mines, modelled and lit in Blender.

    python docs/art/markers.py public/art             # pip install bpy pillow
    python docs/art/markers.py classic public/art     # only the pictures of one theme, or `flag`

flag.webp                       a pennant on a brass pole, standing up. Every theme can use it
garden/daisy.webp, daisy-2.webp what a mine turns into, seen from above
garden/withered.webp            an opened mine
classic/flower-1 to 3, torn     the same for Classic Paper
cabin/leaf-1 to 3, splintered   the same for Woodland Cabin
winter/flake-1 to 3, cracked    the same for Winter Frost
candy/swirl-1, swirl-2, wrapped, burnt   the same for Candy Shop
zen/lotus-1 to 3, broken        the same for Zen Stone
neon/star-1 to 3, dead          the same for Neon
"""
import bpy, math, random, sys, tempfile, os
from mathutils import Vector
from PIL import Image
OUT, ONLY = sys.argv[-1], sys.argv[1] if len(sys.argv) > 2 else None
wanted = lambda theme: ONLY in (None, theme)

def fresh(w, h, scale, up):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 96; s.cycles.use_denoising = False
    s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = w, h; s.view_settings.view_transform = 'Standard'
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = scale; c = bpy.data.objects.new('c', cam); s.collection.objects.link(c); s.camera = c
    c.location = Vector((0, 0, 10)) if up else Vector((0, -10, 0)); c.rotation_euler = (0, 0, 0) if up else (math.pi / 2, 0, 0)
    world = bpy.data.worlds.new('w'); s.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.9, .95, 1, 1); world.node_tree.nodes['Background'].inputs[1].default_value = .62
    for where, power, size in (((-4, 4, 7), 430, 3) if up else ((-4, -7, 5), 470, 3), ((5, -3, 5) if up else (5, -6, 1), 130, 5)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = power; l.size = size; o = bpy.data.objects.new('l', l); s.collection.objects.link(o); o.location = where
        o.rotation_euler = (-Vector(where)).to_track_quat('-Z', 'Y').to_euler()
    return s

def paint(color, rough=.5, metal=0., glow=0., sheen=0.):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    lin = [((int(color[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]
    b.inputs['Base Color'].default_value = (*lin, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if glow: b.inputs['Emission Color'].default_value = (*lin, 1); b.inputs['Emission Strength'].default_value = glow
    return m

def mesh(verts, faces, mat, thick=0., bevel=0.):
    me = bpy.data.meshes.new('m'); me.from_pydata(verts, [], faces); o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    if thick: d = o.modifiers.new('s', 'SOLIDIFY'); d.thickness = thick; d.offset = 0
    if bevel: d = o.modifiers.new('b', 'BEVEL'); d.width = bevel; d.segments = 3
    return o

def ball(at, r, mat, squash=1.):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=at); o = bpy.context.object; o.scale[2] = squash; o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o

def rod(a, b, r, mat):
    a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=r, depth=(b - a).length, location=(a + b) / 2)
    o = bpy.context.object; o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(mat); bpy.ops.object.shade_smooth()

def shoot(s, name, w, h, q=88):
    f = os.path.join(tempfile.mkdtemp(), 'x.png'); s.render.filepath = f; bpy.ops.render.render(write_still=True)
    Image.open(f).resize((w, h), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=q, method=6)

# ---- flag: 100 units wide on a tile = 2.0 here; the foot is at the bottom middle-left
def flag():
    s = fresh(480, 600, 2.5, False)
    brass, red = paint('#d9a648', .26, 1.), paint('#d4200e', .5, 0., .03)
    x = -.62
    rod((x, 0, -1.08), (x, 0, 1.0), .062, brass); ball((x, 0, 1.06), .125, brass); ball((x, 0, -1.08), .13, brass, .8); 
    nx, nz = 40, 24; V, F = [], []
    for i in range(nx + 1):
        for j in range(nz + 1):
            u, v = i / nx, j / nz * 2 - 1
            V.append((x + .06 + u * 1.5, -.16 * math.sin(u * 5.2) * u ** .6 - .05, .46 + v * .47 * (1 - u) ** .94 + .05 * math.sin(u * 4) * u))
    for i in range(nx):
        for j in range(nz): a = i * (nz + 1) + j; F.append((a, a + 1, a + nz + 2, a + nz + 1))
    mesh(V, F, red, .05)
    shoot(s, 'flag', 240, 300)
if wanted('flag'): flag()

# ---- daisies
def daisy(name, white, tip, n):
    s = fresh(512, 512, 2.12, True)
    for layer, (count, length, width, z) in enumerate(((n, .98, .205, .0), (n - 1, .84, .185, .07))):
        for k in range(count):
            a = (k + .5 * layer) / count * 2 * math.pi + .05 * math.sin(k * 7.1 + layer); V, F = [], []; nu, nv = 22, 10; L = length * (1 + .035 * math.sin(k * 5.3 + layer))
            for i in range(nu + 1):
                for j in range(nv + 1):
                    u, v = i / nu, j / nv * 2 - 1
                    w = width * (math.sin(min(1, u * 1.02) ** .62 * math.pi) ** .55 if 0 < u < .98 else 0) * (.55 + .5 * u)
                    r = .16 + u * (L - .16) - .035 * v * v * (u > .7) * (u - .7) / .3
                    zz = z + .15 * math.sin(u * 2.4) - .1 * u * u + .05 * v * v - .018 * math.cos(v * 9) * math.sin(u * math.pi)
                    V.append((r * math.cos(a) - v * w * math.sin(a), r * math.sin(a) + v * w * math.cos(a), zz))
            for i in range(nu):
                for j in range(nv): q = i * (nv + 1) + j; F.append((q, q + nv + 1, q + nv + 2, q + 1))
            mesh(V, F, paint(white if (k + layer) % 3 else tip, .62, 0., .1), .012)
    gold, deep = paint('#f4b91f', .6, 0., .08), paint('#e29312', .6)
    ball((0, 0, .1), .27, deep, .55)
    for k in range(190):
        r = .27 * math.sqrt((k + .5) / 190); a = k * 2.39996; ball((r * math.cos(a), r * math.sin(a), .1 + .15 * math.sqrt(max(0, 1 - (r / .28) ** 2))), .021, gold if r > .1 else deep)
    shoot(s, name, 224, 224)
if wanted('garden'):
    daisy('garden/daisy', '#f8f5ec', '#eee7d6', 15)
    daisy('garden/daisy-2', '#f8c3d2', '#f3a9c0', 14)

# ---- an opened mine: the daisy that never got to bloom, withered in a burst of earth
def withered():
    random.seed(4); s = fresh(512, 512, 2.12, True)
    soils = [paint(c, .95) for c in ('#4a3222', '#5d4130', '#38251a')]
    V, F = [], []; na, nr = 160, 34
    def height(r, a):
        lump = .5 + .5 * math.sin(a * 5 + 1.3) * math.sin(a * 3 + .4); edge = .80 + .09 * math.sin(a * 7) + .06 * math.sin(a * 13 + 2)
        t = r / edge
        return edge, .20 * math.exp(-((t - .70) / .17) ** 2) * (.72 + .5 * lump) - .16 * math.exp(-(t / .42) ** 2) + .02 * math.sin(a * 23 + r * 19) * math.sin(r * 31 + a * 4)
    for i in range(nr + 1):
        for j in range(na):
            a = j / na * 2 * math.pi; edge, _ = height(0, a); r = edge * i / nr
            V.append((r * math.cos(a), r * math.sin(a), height(r, a)[1] - .06 * (i / nr) ** 6))
    for i in range(nr):
        for j in range(na): k = (j + 1) % na; F.append((i * na + j, (i + 1) * na + j, (i + 1) * na + k, i * na + k))
    mesh(V, F, soils[0])
    for _ in range(150):
        a, r = random.uniform(0, 6.283), random.gauss(.66, .15); r = min(.98, max(.34, r))
        o = ball((r * math.cos(a), r * math.sin(a), height(r, a)[1] + .01), random.uniform(.016, .05), random.choice(soils), random.uniform(.6, 1)); o.scale[0] = random.uniform(.7, 1.2)
    old = [paint(c, .8) for c in ('#c9a183', '#b88a72', '#d3b195', '#a9796a')]
    def petal(a, start, L, width, lift, curl, twist, mat, at=(0, 0, 0)):
        V, F, nu, nv = [], [], 26, 10
        for i in range(nu + 1):
            u = i / nu; w = width * (math.sin(min(1, u * 1.02) ** .62 * math.pi) ** .55 if 0 < u < .98 else 0) * (.55 + .5 * u)
            for j in range(nv + 1):
                v = j / nv * 2 - 1; roll = v * (1 + 1.5 * u); side = w * math.sin(roll * 1.0) / 1.0
                r = start + L * math.sin(u * curl) / curl
                z = lift * math.sin(u * math.pi * .9) + .10 * v * v * u + .025 * math.sin(u * 15 + a) * v - .05 * u
                b = a + twist * u * u
                V.append((at[0] + r * math.cos(b) - side * math.sin(b), at[1] + r * math.sin(b) + side * math.cos(b), at[2] + z))
        for i in range(nu):
            for j in range(nv): q = i * (nv + 1) + j; F.append((q, q + nv + 1, q + nv + 2, q + 1))
        mesh(V, F, mat, .014)
    for k in range(10):
        if k in (3, 7): continue
        petal(k / 10 * 6.283 + random.uniform(-.13, .13), .1, random.uniform(.46, .66), random.uniform(.10, .15), random.uniform(.10, .24), random.uniform(.8, 1.7), random.uniform(-.6, .6), old[k % 4], (0, 0, .10))
    petal(1.9, 0, .42, .12, .07, 1.3, .5, old[0], (.46, .52, .10)); petal(4.1, 0, .40, .11, .07, 1.2, -.4, old[1], (-.50, -.40, .12))
    dark, seed = paint('#6b4320', .8), paint('#8f5f2a', .75)
    ball((0, 0, .14), .19, dark, .6)
    for k in range(110):
        r = .19 * math.sqrt((k + .5) / 110); a = k * 2.39996; ball((r * math.cos(a), r * math.sin(a), .145 + .11 * math.sqrt(max(0, 1 - (r / .2) ** 2))), .017, seed if k % 3 else dark)
    shoot(s, 'garden/withered', 224, 224)
if wanted('garden'): withered()

# ---- Classic Paper: flowers cut from card, and a hole torn through the page
def sheet(outline, mat, bend, lift=0., thick=.02, rings=9):
    """A flat shape cut from paper, given as points around 0,0 at distance r(angle), then bent: z = bend(r, a, edge)."""
    n = 220; V, F = [], []
    for i in range(rings + 1):
        for j in range(n):
            a = j / n * 2 * math.pi; e = outline(a); r = e * i / rings; V.append((r * math.cos(a), r * math.sin(a), lift + bend(r, a, e)))
    for i in range(rings):
        for j in range(n): k = (j + 1) % n; F.append((i * n + j, (i + 1) * n + j, (i + 1) * n + k, i * n + k))
    return mesh(V, F, mat, thick)

def paper_flower(name, colors, n, seed):
    s = fresh(512, 512, 2.12, True); random.seed(seed)
    for layer, (size, c) in enumerate(zip((.98, .74, .47), colors)):
        turn = layer * math.pi / n + seed
        petal = lambda a, z=size, t=turn: z * (.44 + .56 * abs(math.sin((a - t) * n / 2)) ** .62)
        sheet(petal, paint(c, .9, 0., .03), lambda r, a, e, t=turn, k=layer: (.10 + .05 * k) * (r / .9) ** 2 + .05 * (abs(math.sin((a - t) * n / 2)) ** 3) * r - .035 * math.exp(-((math.sin((a - t) * n / 2) ** 2 - 1) / .02) ** 2) * r, layer * .085)
    ball((0, 0, .25), .15, paint('#f3cf6b', .85, 0., .04), .45)
    for k in range(26): r = .125 * math.sqrt((k + .5) / 26); a = k * 2.39996; ball((r * math.cos(a), r * math.sin(a), .30 + .03 * (1 - r / .13)), .016, paint('#d99a34', .9))
    shoot(s, name, 224, 224)

def torn():
    s = fresh(512, 512, 2.12, True); random.seed(11)
    hole = lambda a: .50 + .05 * math.sin(a * 5 + 1) + .035 * math.sin(a * 11) + .02 * math.sin(a * 23)
    sheet(hole, paint('#2b2522', .95), lambda r, a, e: -.12 * (1 - (r / e) ** 2), -.02)
    inside, outside, burnt = paint('#ece2cf', .9, 0., .03), paint('#cfc0a6', .9), paint('#7a5a42', .95)
    n = 10
    for k in range(n):  # flaps of paper, pushed up and curling back
        a = (k + random.uniform(-.18, .18)) / n * 2 * math.pi; L, w, curl = random.uniform(.38, .64), random.uniform(.17, .24), random.uniform(.7, 1.35); lean = random.uniform(-.35, .35)
        V, F, tip, nu, nv = [], [], [], 20, 8
        for i in range(nu + 1):
            u = i / nu; half = w * (1 - u) ** .95 * (1 + .16 * math.sin(u * 17 + k)) + .004
            for j in range(nv + 1):
                v = j / nv * 2 - 1; t = u * curl; r = .40 + L * math.sin(t) / curl; z = L * (1 - math.cos(t)) / curl * 1.15 + .03
                b = a + lean * u; V.append((r * math.cos(b) - v * half * math.sin(b), r * math.sin(b) + v * half * math.cos(b), z + .03 * v * v))
        for i in range(nu):
            for j in range(nv): q = i * (nv + 1) + j; F.append((q, q + nv + 1, q + nv + 2, q + 1))
        o = mesh(V, F, inside if k % 2 else outside, .016); o.data.materials.append(burnt)
        for f in o.data.polygons:
            if f.index // nv >= nu - 3 - k % 3: f.material_index = 1
    for _ in range(22):  # scraps
        a, r = random.uniform(0, 6.28), random.uniform(.72, 1.0); z = random.uniform(.02, .05); w = random.uniform(.02, .05); t = random.uniform(0, 3)
        c, d = math.cos(t) * w, math.sin(t) * w; x, y = r * math.cos(a), r * math.sin(a)
        mesh([(x - c, y - d, z), (x + d, y - c * .7, z + .02), (x + c, y + d, z), (x - d, y + c * .6, z + .03)], [(0, 1, 2, 3)], random.choice((inside, outside, burnt)), .008)
    shoot(s, 'classic/torn', 224, 224)

if wanted('classic'):
    paper_flower('classic/flower-1', ('#dd7f62', '#e8997b', '#f2b79b'), 6, 0)
    paper_flower('classic/flower-2', ('#9b8cc6', '#b0a3d6', '#c9bfe6'), 5, 1)
    paper_flower('classic/flower-3', ('#e3a24a', '#efb867', '#f7d08d'), 7, 2)
    torn()

# ---- Woodland Cabin: autumn leaves, and a hole broken through the board
def tube(points, r, mat, end=.35):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 4; p = c.splines.new('POLY'); p.points.add(len(points) - 1)
    for i, at in enumerate(points): p.points[i].co = (*at, 1); p.points[i].radius = 1 - (1 - end) * i / (len(points) - 1)
    c.materials.append(mat); o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o)

MAPLE = [(0, 1.0), (.10, .74), (.17, .60), (.30, .66), (.27, .46), (.24, .27), (.42, .42), (.50, .53), (.60, .50), (.78, .52), (.72, .38), (.88, .24), (.70, .16), (.52, .02), (.40, -.06), (.55, -.14), (.62, -.28), (.42, -.30), (.24, -.33), (.09, -.36), (.0, -.33)]
OAK = [(0, 1.0), (.13, .95), (.19, .82), (.15, .68), (.29, .62), (.33, .49), (.21, .38), (.33, .27), (.36, .12), (.22, .02), (.29, -.12), (.27, -.26), (.13, -.35), (.08, -.55), (.03, -.72), (0, -.78)]
def leaf(half, mat, vein, size, turn=0., at=(0, 0, 0), curl=.16, ribs=(), heart=(0, -.30), stem=.42):
    """A leaf from one half of its outline, tip up. `ribs` are where its veins end."""
    pts = half + [(-x, y) for x, y in half[-2:0:-1]]; m = len(pts)
    # Round the outline a little, keeping the points of the lobes.
    smooth = []
    for i in range(m):
        a, b = pts[i], pts[(i + 1) % m]; smooth += [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in (0, .25, .5, .75)]
    pts = [tuple(.2 * smooth[i - 1][k] + .6 * smooth[i][k] + .2 * smooth[(i + 1) % len(smooth)][k] for k in (0, 1)) for i in range(len(smooth))]
    z = lambda x, y: curl * (x * x * .9 + .55 * y * y) + .045 * math.sin(x * 6 + y * 3) * abs(x) - .05 * math.exp(-(x / .05) ** 2)
    def put(x, y, up=0.):
        c, s = math.cos(turn) * size, math.sin(turn) * size; return (at[0] + x * c - y * s, at[1] + x * s + y * c, at[2] + (z(x, y) + up) * size)
    mid, rings, V, F = (0, .02), 14, [], []; n = len(pts)
    for i in range(rings + 1):
        for x, y in pts: t = i / rings; V.append(put(mid[0] + (x - mid[0]) * t, mid[1] + (y - mid[1]) * t))
    for i in range(rings):
        for j in range(n): k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    mesh(V, F, mat, .02)
    for x0, y0, x, y, r in ribs:
        for side in ((1, -1) if x else (1,)): tube([put(side * (x0 + (x - x0) * t), y0 + (y - y0) * t, .014) for t in [i / 12 for i in range(13)]], r * size, vein)
    tube([put(heart[0] + .10 * t * t, heart[1] - stem * t, .02) for t in [i / 10 for i in range(11)]], .026 * size, vein, .8)
MAPLE_RIBS = [(0, -.32, 0, .90, .020), (0, -.30, .70, .42, .017), (0, -.31, .50, -.22, .013), (0, .28, .22, .56, .009), (.30, .0, .62, .19, .009), (.36, .06, .46, .42, .009)]
OAK_RIBS = [(0, -.45, 0, .92, .020)] + [(0, y - .16, x, y, .011) for x, y in ((.25, .58), (.28, .20), (.21, -.18))]

def maple(name, color, vein):
    s = fresh(512, 512, 2.12, True); leaf(MAPLE, paint(color, .62, 0., .05), paint(vein, .6, 0., .05), 1.12, .22, (.03, -.20, .02), .16, MAPLE_RIBS); shoot(s, name, 224, 224)
def acorn(name):
    s = fresh(512, 512, 2.12, True)
    for color, vein, turn, at in (('#a8492a', '#d98a5c', .72, (-.20, .12, 0)), ('#cf7a2b', '#efb36c', -.78, (.24, .10, .05))): leaf(OAK, paint(color, .64, 0., .05), paint(vein, .6, 0., .05), .86, turn, at, .14, OAK_RIBS, (0, -.76), .0)
    nut, cap, dot = paint('#b9793a', .32), paint('#6f4a2c', .85), paint('#855c39', .85)
    axis = Vector((.10, -1, .16)).normalized(); c = Vector((.02, -.34, .30))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=1, location=c + axis * .06); o = bpy.context.object; o.scale = (.215, .215, .33); o.rotation_euler = axis.to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(nut); bpy.ops.object.shade_smooth()
    ball(c + axis * .40, .035, nut); hat = c - axis * .13
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=1, location=hat); o = bpy.context.object; o.scale = (.26, .26, .165); o.rotation_euler = axis.to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(cap); bpy.ops.object.shade_smooth()
    turn = axis.to_track_quat('Z', 'Y')
    for k in range(170):  # the cap's scales
        h = 1 - 2 * (k + .5) / 170; r = math.sqrt(1 - h * h); a = k * 2.39996; ball(hat + turn @ Vector((.258 * r * math.cos(a), .258 * r * math.sin(a), .163 * h)), .023, dot if k % 3 else cap, .7)
    tube([hat - axis * .14, hat - axis * .22 + Vector((.02, 0, .01)), hat - axis * .30 + Vector((.06, 0, .02))], .032, cap, .9)
    shoot(s, name, 224, 224)

def splintered():
    s = fresh(512, 512, 2.12, True); random.seed(5)
    half = lambda y: .60 * math.sqrt(max(0, 1 - (y / .50) ** 2)) ** .8  # how wide the hole is, this far up
    sheet(lambda a: 1 / math.sqrt((math.cos(a) / .70) ** 2 + (math.sin(a) / .50) ** 2) * (1 + .03 * math.sin(a * 9)), paint('#1d120b', .95), lambda r, a, e: -.12 * (1 - (r / e) ** 2), -.02)
    woods = [paint(c, .8, 0., .03) for c in ('#d9a868', '#b98248', '#e7c08a', '#7a4a2a')]
    def splinter(x, y, a, L, w, lift, mat):
        c, d = math.cos(a), math.sin(a); V = []
        for u, half, h in ((0, w, .02), (.35, w * .92, .07), (.72, w * .50, .05), (1, .006, .012)):
            for v, up in ((-1, 0), (1, 0), (.75, h), (-.75, h)): V.append((x + c * u * L - d * v * half, y + d * u * L + c * v * half, .02 + lift * u + up))
        F = [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(3) for j in range(4)] + [(0, 1, 2, 3), (12, 13, 14, 15)]
        o = mesh(V, F, mat, 0., .006)
        for p in o.data.polygons: p.use_smooth = False
    rows = 7
    for k in range(rows):  # wood breaks along its grain: rows of splinters reach in from both ends
        y = (k + .5) / rows * 1.04 - .52
        for side in (-1, 1):
            back = random.uniform(.10, .30); reach = random.uniform(.10, .36) * (1 - .4 * abs(y) / .5)
            splinter(side * (half(y) + back), y + random.uniform(-.01, .01), (math.pi if side > 0 else 0) + random.uniform(-.09, .09), back + reach, .082, random.uniform(-.02, .16), woods[(k * 2 + (side > 0) + random.randrange(2)) % 4])
    for x, y, a, L, w, lift, c in ((-.10, .50, .10, .62, .06, .30, 0), (.34, .47, 2.95, .46, .05, .22, 1), (.12, -.50, -3.0, .60, .055, .28, 2), (-.30, -.47, -.12, .44, .05, .2, 3)): splinter(x, y, a, L, w, lift, woods[c])
    for _ in range(10):
        a, r = random.uniform(0, 6.283), random.uniform(.80, .98); splinter(r * math.cos(a), r * .8 * math.sin(a), random.uniform(-.7, .7), random.uniform(.10, .18), random.uniform(.022, .038), .01, random.choice(woods))
    shoot(s, 'cabin/splintered', 224, 224)

if wanted('cabin'):
    os.makedirs(f'{OUT}/cabin', exist_ok=True)
    maple('cabin/leaf-1', '#b8351f', '#e58a5e'); maple('cabin/leaf-2', '#e0a02c', '#f6d687'); acorn('cabin/leaf-3'); splintered()

# ---- Winter Frost: snowflakes, and ice broken through to the water
def flake(name, color, edge, arms, plate, seed):
    """Six arms the same. Each of `arms` is a side branch: where it leaves the arm, its length, and its thickness."""
    s = fresh(512, 512, 2.12, True); m, rim = paint(color, .35), paint(edge, .35)
    def bar(a, b, r, mat, z=.10):
        a, b = Vector((*a, z)), Vector((*b, z)); d = (b - a).normalized(); n = Vector((-d.y, d.x, 0)); tip = b + d * r * 1.3
        V = [a + n * r, a - n * r, b - n * r * .8, tip, b + n * r * .8]; top = [v + Vector((0, 0, r * .55)) for v in (a * .9 + b * .1, b)]
        me = bpy.data.meshes.new('m'); me.from_pydata([*V, *top], [], [(1, 2, 6, 5), (2, 3, 6), (3, 4, 6), (4, 0, 5, 6), (0, 1, 5)]); o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
        d = o.modifiers.new('s', 'SOLIDIFY'); d.thickness = .05
    for k in range(6):
        t = k * math.pi / 3 + math.pi / 6; at = lambda r, side=0.: (r * math.cos(t) - side * math.sin(t), r * math.sin(t) + side * math.cos(t))
        bar(at(.10), at(.90), .062, m)
        for r, L, w in arms:
            for side in (1, -1): bar(at(r), at(r + L * .5, side * L * .866), w, m)
        if plate:
            c = at(plate); V = [Vector((c[0] + .12 * math.cos(t + i * math.pi / 3), c[1] + .12 * math.sin(t + i * math.pi / 3), .10)) for i in range(6)] + [Vector((*c, .17))]
            mesh([tuple(v) for v in V], [(i, (i + 1) % 6, 6) for i in range(6)], rim, .05)
    for R, z, mat in ((.27, .12, rim), (.17, .18, m)):
        V = [(R * math.cos(i * math.pi / 3 + math.pi / 6), R * math.sin(i * math.pi / 3 + math.pi / 6), z) for i in range(6)] + [(0, 0, z + .05)]
        o = mesh(V, [(i, (i + 1) % 6, 6) for i in range(6)], mat, .06)
        for p in o.data.polygons: p.use_smooth = False
    shoot(s, name, 224, 224)

def cracked(name='winter/cracked', colors=('#123a58', '#8fbfd9', '#c9e2ee'), shine=(.12, .3, .35), seed=8):
    s = fresh(512, 512, 2.12, True); random.seed(seed)
    water, ice, pale = (paint(c, rough) for c, rough in zip(colors, shine))
    sheet(lambda a: .68 + .03 * math.sin(a * 5), water, lambda r, a, e: -.05, -.05)
    def slab(points, z, tilt, about, mat, thick=.09):
        V = [(x, y, z + (x - about[0]) * tilt[0] + (y - about[1]) * tilt[1]) for x, y in points]; n = len(V)
        o = mesh(V + [(x, y, w - thick) for x, y, w in V], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], mat, 0., .014)
        for p in o.data.polygons: p.use_smooth = False
    # A ring of broken plates of uneven size, tipped into the hole.
    cuts = [0]
    while cuts[-1] < 5.6: cuts.append(cuts[-1] + random.uniform(.48, 1.05))
    cuts[-1] = 6.283; polar = lambda a, r: (r * math.cos(a), r * math.sin(a))
    outer = [random.uniform(.74, .99) for _ in cuts]; outer[-1] = outer[0]; inner = [random.uniform(.48, .62) for _ in cuts]; inner[-1] = inner[0]
    for i in range(len(cuts) - 1):
        a, b = cuts[i] + .035, cuts[i + 1] - .035; m = (a + b) / 2; mr = random.uniform(.34, .50)
        pts = [polar(a, inner[i]), polar(a, outer[i]), polar(m + random.uniform(-.1, .1), min(1., max(outer[i], outer[i + 1]) + .04)), polar(b, outer[i + 1]), polar(b, inner[i + 1]), polar(m + random.uniform(-.12, .12), mr)]
        k = random.uniform(.10, .38); slab(pts, .07, (k * math.cos(m), k * math.sin(m)), polar(m, .7), (ice, pale)[i % 2])
    for x, y, r, t in ((.07, -.05, .17, .3),):  # a piece afloat
        slab([(x + r * q * math.cos(t + i * 1.257), y + r * q * math.sin(t + i * 1.257)) for i, q in enumerate((1, .7, 1.1, .8, .95))], -.03, (.1, -.12), (x, y), pale, .04)
    for _ in range(12):
        a, r, w = random.uniform(0, 6.283), random.uniform(.88, 1.0), random.uniform(.02, .045); x, y = polar(a, r); slab([(x + w * math.cos(a + i * 2.1), y + w * math.sin(a + i * 2.1)) for i in range(3)], .05, (0, 0), (x, y), random.choice((ice, pale)), .03)
    shoot(s, name, 224, 224)

if wanted('winter'):
    os.makedirs(f'{OUT}/winter', exist_ok=True)
    flake('winter/flake-1', '#dcebf4', '#9fcbe4', ((.42, .30, .045), (.62, .22, .040)), 0, 1)
    flake('winter/flake-2', '#dcebf4', '#8fbfdf', ((.36, .22, .042), (.54, .30, .042), (.72, .15, .036)), 0, 2)
    flake('winter/flake-3', '#e2def3', '#a899dc', ((.46, .26, .045),), .80, 3); cracked()

# ---- Candy Shop: swirled sweets, a wrapped one, and sugar burnt and cracked
def swirl(name, colors, waves):
    s = fresh(512, 512, 2.12, True); mats = [paint(c, .16) for c in colors]
    rings, n = 60, 360; V, F, M = [], [], []
    for i in range(rings + 1):
        t = i / rings
        for j in range(n):
            b = j / n * 2 * math.pi; a = b + 2.1 * t; r = .93 * t * (1 + .02 * t ** 6 * math.cos(b * waves)); V.append((r * math.cos(a), r * math.sin(a), .34 * math.sqrt(max(0, 1 - t ** 2.6)) + .028 * t * math.cos(b * waves) * (1 - t ** 8)))
    for i in range(rings):
        for j in range(n):
            k = (j + 1) % n; F.append((i * n + j, (i + 1) * n + j, (i + 1) * n + k, i * n + k)); b = (j + .5) / n * waves + .25; M.append(int(math.floor(b) % len(mats)) if len(mats) > 2 else int(b % 1 > .5))
    o = mesh(V, F, mats[0])
    for m in mats[1:]: o.data.materials.append(m)
    for p, m in zip(o.data.polygons, M): p.material_index = m
    shoot(s, name, 224, 224)

def wrapped(name, color, stripe):
    s = fresh(512, 512, 2.12, True); body, band, film = paint(color, .16), paint(stripe, .18), paint(color, .3)
    nu, nv = 90, 90; V, F, M = [], [], []
    for i in range(nu + 1):
        u = -1 + 2 * i / nu; r = .40 * max(0, 1 - abs(u) ** 2.8) ** .5
        for j in range(nv): a = (j / nv - i / nu * 1.6) * 2 * math.pi; V.append((u * .47, r * math.cos(a), .4 + r * math.sin(a)))
    for i in range(nu):
        for j in range(nv): k = (j + 1) % nv; F.append((i * nv + j, i * nv + k, (i + 1) * nv + k, (i + 1) * nv + j)); M.append(int(((j + .5) / nv * 2) % 1 > .62))
    o = mesh(V, F, body); o.data.materials.append(band)
    for p, m in zip(o.data.polygons, M): p.material_index = m
    for side in (1, -1):  # the twisted ends, pleated like a fan
        V, F, nu, nv = [], [], 24, 96
        for i in range(nu + 1):
            u = i / nu
            for j in range(nv + 1):
                v = j / nv * 2 - 1; w = .07 + .42 * u ** .8; x = .43 + u * .50 * (1 - .16 * v * v) + .035 * u ** 5 * math.cos(v * 22)
                V.append((side * x, v * w, .4 + (.02 + .075 * u) * math.cos(v * 22) - .05 * u))
        for i in range(nu):
            for j in range(nv): q = i * (nv + 1) + j; F.append((q, q + nv + 1, q + nv + 2, q + 1) if side > 0 else (q, q + 1, q + nv + 2, q + nv + 1))
        o = mesh(V, F, film, .012); o.data.materials.append(band)
        for p in o.data.polygons: p.material_index = int(.74 < (p.index // nv) / nu < .88)
        ball((side * .455, 0, .4), .085, band)
    shoot(s, name, 224, 224)

if wanted('candy'):
    os.makedirs(f'{OUT}/candy', exist_ok=True)
    swirl('candy/swirl-1', ('#e0405f', '#fbeee6'), 6); swirl('candy/swirl-2', ('#7a5cc4', '#f4e9f7', '#3aa9cf', '#f4e9f7'), 8)
    wrapped('candy/wrapped', '#2f9fce', '#f7f2ea'); cracked('candy/burnt', ('#1c0e0a', '#a65320', '#d98d3a'), (.3, .16, .16), 21)

# ---- Zen Stone: lotus flowers, and a broken stone
def shaded(rough):
    """Paint that takes its color from each point of the mesh."""
    m = paint('#ffffff', rough); t = m.node_tree; n = t.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Col'; t.links.new(n.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']); return m

def lotus(name, heart, tip, size=1., pad=False):
    s = fresh(512, 512, 2.12, True); lin = lambda c: [((int(c[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]
    a0, a1, petalpaint = lin(heart), lin(tip), shaded(.55); base = .16 if pad else 0
    if pad:
        green, vein = paint('#6f9468', .5), paint('#93b387', .55); notch = 4.35; gap = lambda a: abs((a - notch + math.pi) % (2 * math.pi) - math.pi)
        sheet(lambda a: .98 * min(1, .12 + gap(a) / .24) * (1 + .012 * math.sin(a * 9)), green, lambda r, a, e: .05 * (r / .98) ** 4 + .012 * math.cos(a * 11) * r)
        for k in range(11):
            a = notch + (k + 1) / 12 * 2 * math.pi; tube([(r * math.cos(a), r * math.sin(a), .025 + .05 * (r / .98) ** 4) for r in [.1 + .8 * i / 12 for i in range(13)]], .012, vein)
    for layer, (count, L, width, lift, z) in enumerate(((9, .98, .235, .10, .0), (8, .80, .215, .26, .05), (7, .58, .175, .40, .10), (5, .36, .12, .42, .14))):
        for k in range(count):
            a = (k + .5 * (layer % 2)) / count * 2 * math.pi + .05 * math.sin(k * 5 + layer); V, F, C = [], [], []; nu, nv = 26, 12; ln = L * (1 + .03 * math.sin(k * 7.3 + layer))
            for i in range(nu + 1):
                u = i / nu; w = width * math.sin(math.pi * min(1, u * .86 + .12) ** 1.25) ** .8 * (1 if u < 1 else 0)
                for j in range(nv + 1):
                    v = j / nv * 2 - 1; r = .05 + u * (ln - .05) * (1 - .10 * v * v * u); h = z + lift * u ** 1.4 - .10 * u ** 5 + .32 * w * v * v
                    V.append((size * (r * math.cos(a) - v * w * math.sin(a)), size * (r * math.sin(a) + v * w * math.cos(a)), base + size * h))
                    t = min(1, max(0, (u - .30) / .70) ** 1.3 * (1 - .22 * layer) + .10 * abs(v) ** 3 + .10 * math.exp(-(v / .10) ** 2) * u); C.append([a0[q] + (a1[q] - a0[q]) * t for q in range(3)] + [1.])
            for i in range(nu):
                for j in range(nv): q = i * (nv + 1) + j; F.append((q, q + nv + 1, q + nv + 2, q + 1))
            o = mesh(V, F, petalpaint); c = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', [x for col in C for x in col]); d = o.modifiers.new('s', 'SOLIDIFY'); d.thickness = .010
    gold, pod = paint('#efbd45', .5, 0., .06), paint('#d9c25a', .6)
    ball((0, 0, base + size * .22), size * .12, pod, .6)
    for k in range(34): r = .165 + .02 * math.sin(k * 3.1); a = k / 34 * 2 * math.pi; ball((size * r * math.cos(a), size * r * math.sin(a), base + size * .27), size * .019, gold)
    for k in range(9): r = .075 * math.sqrt(k / 8); a = k * 2.39996; ball((size * r * math.cos(a), size * r * math.sin(a), base + size * .29), size * .014, paint('#9a8a3a', .7))
    shoot(s, name, 224, 224)

if wanted('zen'):
    os.makedirs(f'{OUT}/zen', exist_ok=True)
    lotus('zen/lotus-1', '#fbeeee', '#e58ba3'); lotus('zen/lotus-2', '#fffdf6', '#f3e0cf'); lotus('zen/lotus-3', '#fbeeee', '#df8aa8', .74, True)
    cracked('zen/broken', ('#231f1b', '#77766f', '#a3a198'), (.9, .85, .85), 14)

# ---- Neon: signs in the shape of stars, and one that burned out
def star(R, r, n=5, turn=math.pi / 2, soft=3):
    p = [((R if i % 2 == 0 else r) * math.cos(turn + i * math.pi / n), (R if i % 2 == 0 else r) * math.sin(turn + i * math.pi / n)) for i in range(2 * n)]
    for _ in range(soft): p = [q for i in range(len(p)) for a, b in ((p[i], p[(i + 1) % len(p)]),) for q in ((.8 * a[0] + .2 * b[0], .8 * a[1] + .2 * b[1]), (.2 * a[0] + .8 * b[0], .2 * a[1] + .8 * b[1]))]
    return p

def sign(tubes):
    """Each tube is its points, its color and its thickness. A paler line along the top looks white-hot."""
    for path, color, w in tubes:
        c = [int(color[i:i + 2], 16) for i in (1, 3, 5)]; hot = '#%02x%02x%02x' % tuple(int(v + (255 - v) * .78) for v in c)
        loop = path + path[:2]; tube([(x, y, .1) for x, y in loop], w, paint(color, .3, 0., .75), 1); tube([(x, y, .1 + w * .86) for x, y in loop], w * .46, paint(hot, .5, 0., 1.), 1)

def glowing(s, name, strength=1.):
    """Save it with its own light round it."""
    import numpy as np
    from PIL import ImageFilter
    f = os.path.join(tempfile.mkdtemp(), 'x.png'); s.render.filepath = f; bpy.ops.render.render(write_still=True); im = Image.open(f).convert('RGBA')
    a = np.asarray(im).astype(float) / 255; al = a[..., 3:]; col = a[..., :3] * al
    blur = lambda x, r: np.stack([np.asarray(Image.fromarray((np.clip(x[..., k], 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255 for k in range(x.shape[2])], 2)
    halo_a = np.zeros_like(al); halo_c = np.zeros_like(col)
    for r, g in ((9, .75), (26, .85)): ba, bc = blur(al, r), blur(col, r); halo_a += ba * g * strength; halo_c += bc * g * strength
    y, x = np.mgrid[:im.size[1], :im.size[0]]; edge = np.clip((1 - np.hypot(x / im.size[0] * 2 - 1, y / im.size[1] * 2 - 1)) / .12, 0, 1)[..., None]
    halo_a = np.clip(halo_a, 0, .9) * edge; halo_c *= edge
    A = al + halo_a * (1 - al); C = (col + halo_c * (1 - al)) / np.maximum(A, 1e-4)
    Image.fromarray((np.clip(np.concatenate([C, A], 2), 0, 1) * 255).astype('uint8')).resize((224, 224), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=88, method=6)

def dead():
    s = fresh(512, 512, 2.12, True); random.seed(3)
    sheet(lambda a: .74 + .07 * math.sin(a * 5 + 1) + .05 * math.sin(a * 9), paint('#1b1626', .95), lambda r, a, e: .0, -.05, .01)
    p = star(.86, .40); n = len(p); glassy, end = paint('#8f88a8', .22), paint('#3a3348', .6); spark, hot = paint('#ff8a2a', .4, 0., 1.), paint('#ffe2a0', .4, 0., 1.)
    cuts = [0, .17, .31, .50, .66, .83, 1]
    for k in range(len(cuts) - 1):  # the star in pieces, each one knocked out of line
        a, b = int(cuts[k] * n) + 1, int(cuts[k + 1] * n) - 1; dx, dy, t = random.uniform(-.07, .07), random.uniform(-.07, .07), random.uniform(-.16, .16); mx, my = p[(a + b) // 2 % n]
        q = [(mx + (x - mx) * math.cos(t) - (y - my) * math.sin(t) + dx, my + (x - mx) * math.sin(t) + (y - my) * math.cos(t) + dy, .1) for x, y in [p[i % n] for i in range(a, b + 1)]]
        tube(q, .066, glassy, 1); tube([(x, y, z + .056) for x, y, z in q], .014, paint('#d9d4e8', .3), 1)
        for e in (q[0], q[-1]): ball(e, .062, end)
    for x, y in ((-.02, .02),):
        for k in range(9): a = k / 9 * 6.283 + random.uniform(-.2, .2); L = random.uniform(.18, .36); tube([(x + .03 * math.cos(a), y + .03 * math.sin(a), .16), (x + L * math.cos(a), y + L * math.sin(a), .16)], .017, spark, .1)
        ball((x, y, .16), .07, hot)
    for _ in range(26): a, r = random.uniform(0, 6.283), random.uniform(.5, 1.0); ball((r * math.cos(a), r * math.sin(a), .05), random.uniform(.010, .024), random.choice((glassy, spark, glassy)))
    shoot(s, 'neon/dead', 224, 224)

if wanted('neon'):
    os.makedirs(f'{OUT}/neon', exist_ok=True)
    ring = [(.80 * math.cos(i / 90 * 2 * math.pi), .80 * math.sin(i / 90 * 2 * math.pi)) for i in range(90)]
    for name, tubes in (('neon/star-1', ((star(.84, .40), '#ff3fa4', .052), (star(.46, .21), '#ffb03a', .042))), ('neon/star-2', ((ring, '#8a5cff', .042), (star(.62, .29), '#28d8f5', .050))), ('neon/star-3', ((star(.86, .30, 4), '#ffc32e', .050), (star(.42, .17, 4, math.pi / 4), '#ff5fb0', .040)))):
        s = fresh(512, 512, 2.12, True); sign(tubes); glowing(s, name)
    dead()
