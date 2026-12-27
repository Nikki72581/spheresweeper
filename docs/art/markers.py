"""The flag, flowers and opened mines, modelled and lit in Blender.

    python docs/art/markers.py public/art             # pip install bpy pillow
    python docs/art/markers.py classic public/art     # only the pictures of one theme, or `flag`

flag.webp                       a pennant on a brass pole, standing up. Every theme can use it
garden/daisy.webp, daisy-2.webp what a mine turns into, seen from above
garden/withered.webp            an opened mine
classic/flower-1 to 3, torn     the same for Classic Paper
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
