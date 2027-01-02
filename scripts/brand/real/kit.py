"""Modelling, material and light helpers for the ray-traced logos. Runs inside Blender (see logos.py)."""
import math, os
import bpy, openvdb
import numpy as np
from mathutils import Matrix, Vector

rng = np.random.default_rng(7)

# ---------- scene ----------

def start(size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices: d.use = d.type == 'METAL'
        s.cycles.device = 'GPU'
    except TypeError:
        pass  # no Metal on this computer: the processor does the work
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.02
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 14
    s.cycles.transmission_bounces = 14
    s.cycles.sample_clamp_indirect = 8
    s.cycles.blur_glossy = 0.4
    s.render.resolution_x = s.render.resolution_y = size
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGB'
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    return s

def hdri(name, strength=0.6, turn=0, tint=None):
    """Blender's own studio light, seen only in reflections."""
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    n.clear()
    out = n.new('ShaderNodeOutputWorld'); bg = n.new('ShaderNodeBackground'); env = n.new('ShaderNodeTexEnvironment')
    co, mp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping')
    env.image = bpy.data.images.load(os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles/studiolights/world', name + '.exr'))
    mp.inputs['Rotation'].default_value = (math.radians(90), 0, math.radians(turn))
    bg.inputs['Strength'].default_value = strength
    l.new(co.outputs['Generated'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], env.inputs['Vector'])
    l.new(env.outputs['Color'], bg.inputs['Color']); l.new(bg.outputs[0], out.inputs[0])

def camera(pos=(0, 0, 9), look=(0, 0, 0), lens=70, fstop=None, focus=None, roll=0, up=(0, 1, 0)):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c)
    bpy.context.collection.objects.link(o)
    d = Vector(look) - Vector(pos)
    o.location = pos
    z = -d.normalized(); x = Vector(up).cross(z).normalized(); y = z.cross(x)
    o.rotation_euler = (Matrix((x, y, z)).transposed() @ Matrix.Rotation(math.radians(roll), 3, 'Z')).to_euler()
    c.lens = lens
    if fstop:
        c.dof.use_dof = True; c.dof.aperture_fstop = fstop
        c.dof.focus_distance = (Vector(focus or look) - Vector(pos)).length
    bpy.context.scene.camera = o
    return o

def area(pos, look, size, power, color='#ffffff', shape='DISK', shadow=True):
    d = bpy.data.lights.new('a', 'AREA'); d.shape = shape; d.size = size; d.energy = power; d.color = rgb(color)[:3]
    d.use_shadow = shadow
    o = bpy.data.objects.new('a', d); bpy.context.collection.objects.link(o)
    o.location = pos
    o.rotation_euler = (Vector(look) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False
    return o

def glow(pos, power, color, radius=0.1):
    d = bpy.data.lights.new('p', 'POINT'); d.energy = power; d.color = rgb(color)[:3]; d.shadow_soft_size = radius
    o = bpy.data.objects.new('p', d); bpy.context.collection.objects.link(o); o.location = pos
    o.visible_camera = False
    return o

# ---------- materials ----------

def rgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)

class Mat:
    """A Principled material with short names, and its node tree at hand."""
    NAMES = dict(color='Base Color', metal='Metallic', rough='Roughness', ior='IOR', glass='Transmission Weight', coat='Coat Weight', coat_rough='Coat Roughness',
                 sss='Subsurface Weight', sss_scale='Subsurface Scale', sss_radius='Subsurface Radius', emit='Emission Color', power='Emission Strength', spec='Specular IOR Level',
                 coat_tint='Coat Tint', aniso='Anisotropic', film='Thin Film Thickness')
    def __init__(self, **kw):
        self.m = bpy.data.materials.new('m'); self.m.use_nodes = True
        self.n, self.l = self.m.node_tree.nodes, self.m.node_tree.links
        self.b = next(x for x in self.n if x.type == 'BSDF_PRINCIPLED')
        for k, v in kw.items(): self.set(k, v)
    def set(self, k, v):
        s = self.b.inputs[self.NAMES[k]]
        if isinstance(v, str): v = rgb(v)
        if hasattr(v, 'is_output'): self.l.new(v, s)
        else: s.default_value = v
        return self
    def node(self, kind, inputs=None, **props):
        x = self.n.new('ShaderNode' + kind)
        for k, v in props.items(): setattr(x, k, v)
        for k, v in (inputs or {}).items():
            s = x.inputs[k]
            if isinstance(v, str) and v.startswith('#'): v = rgb(v)
            if hasattr(v, 'is_output'): self.l.new(v, s)
            else: s.default_value = v
        return x
    def coords(self, kind='Object', scale=1.0):
        c = self.node('TexCoord')
        m = self.node('Mapping', {'Vector': c.outputs[kind]})
        m.inputs['Scale'].default_value = (scale,) * 3 if np.isscalar(scale) else scale
        return m.outputs['Vector']
    def ramp(self, fac, stops, mode='LINEAR'):
        r = self.node('ValToRGB', {'Fac': fac}); cr = r.color_ramp; cr.interpolation = mode
        while len(cr.elements) < len(stops): cr.elements.new(0.5)
        for e, (p, c) in zip(cr.elements, stops): e.position = p; e.color = rgb(c) if isinstance(c, str) else (c, c, c, 1)
        return r.outputs['Color']
    def noise(self, vec, scale, detail=4, rough=0.5):
        return self.node('TexNoise', {'Vector': vec, 'Scale': scale, 'Detail': detail, 'Roughness': rough}).outputs[0]
    def math(self, op, a, b=0.0, c=0.0):
        x = self.node('Math', operation=op)
        for s, v in zip(x.inputs, (a, b, c)):
            if hasattr(v, 'is_output'): self.l.new(v, s)
            else: s.default_value = v
        return x.outputs[0]
    def bump(self, height, strength=0.3, dist=0.05):
        b = self.node('Bump', {'Height': height, 'Strength': strength, 'Distance': dist})
        self.l.new(b.outputs['Normal'], self.b.inputs['Normal'])
        return self
    def attr(self, name):
        return self.node('Attribute', attribute_name=name).outputs['Color']
    def vector(self, name):
        return self.node('Attribute', attribute_name=name).outputs['Vector']

def gold(rough=0.16, color='#ffb52e'):
    m = Mat(color=color, metal=1.0, rough=rough, coat=0.35, coat_rough=0.04)
    v = m.coords('Object', 1)
    n = m.noise(v, 3.2, 6, 0.6)
    m.set('rough', m.node('MapRange', {'Value': n, 'To Min': rough * 0.7, 'To Max': rough * 1.7}).outputs[0])
    m.bump(m.noise(v, 90, 3), 0.04, 0.01)
    return m

def plastic(color, rough=0.22, sss=0.12):
    return Mat(color=color, rough=rough, coat=1.0, coat_rough=0.03, sss=sss, sss_scale=0.15, sss_radius=(1, 0.5, 0.35))

# ---------- meshes ----------

def obj(name, mesh, mat=None, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    o = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(o)
    o.location = at; o.rotation_euler = [math.radians(a) for a in rot]; o.scale = (scale,) * 3 if np.isscalar(scale) else scale
    if mat: mesh.materials.append(mat.m)
    return o

def raw(verts, quads=None, tris=None, smooth=True, **attrs):
    """A mesh from arrays. attrs: per-vertex colours (n, 3)."""
    me = bpy.data.meshes.new('g')
    verts = np.asarray(verts, np.float32)
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', verts.ravel())
    parts = [(a, k) for a, k in ((quads, 4), (tris, 3)) if a is not None and len(a)]
    loops = np.concatenate([np.asarray(a, np.int32).ravel() for a, _ in parts])
    sizes = np.concatenate([np.full(len(a), k, np.int32) for a, k in parts])
    me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops)
    me.polygons.add(len(sizes)); me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32))
    me.update(calc_edges=True); me.validate()
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    for k, c in attrs.items():
        a = me.attributes.new(k, 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())
    return me

def sheet(pos, closed=True, **attrs):
    """Rings of points (rows, cols, 3) joined into a skin; closed joins the last column to the first."""
    r, c = pos.shape[:2]
    i, j = np.meshgrid(np.arange(r - 1), np.arange(c if closed else c - 1), indexing='ij')
    k = (j + 1) % c
    q = np.stack([i * c + j, i * c + k, (i + 1) * c + k, (i + 1) * c + j], -1).reshape(-1, 4)
    return raw(pos.reshape(-1, 3), quads=q, **{n: a.reshape(-1, 3) for n, a in attrs.items()})

def sdf(f, lo, hi, voxel):
    """Surface where f(x, y, z) is zero."""
    n = np.ceil((np.array(hi) - lo) / voxel).astype(int)
    ax = [np.float32(lo[i] + voxel * np.arange(n[i])) for i in range(3)]
    d = f(*np.meshgrid(*ax, indexing='ij')).astype(np.float32)
    g = openvdb.FloatGrid(background=3 * voxel)
    g.copyFromArray(np.clip(d, -3 * voxel, 3 * voxel), tolerance=0)
    pts, tris, quads = g.convertToPolygons(isovalue=0, adaptivity=0)
    return pts * voxel + np.array(lo, np.float32), tris[:, ::-1], quads[:, ::-1]

def sdf_mesh(f, lo, hi, voxel, **attrs):
    p, t, q = sdf(f, lo, hi, voxel)
    return raw(p, quads=q, tris=t, **attrs)

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ball(x, y, z, c, r):
    """Ellipsoid; r is one radius or three."""
    r = np.broadcast_to(r, 3)
    p = [(v - o) for v, o in zip((x, y, z), c)]
    k0 = np.sqrt(sum((v / s) ** 2 for v, s in zip(p, r)))
    k1 = np.sqrt(sum((v / s ** 2) ** 2 for v, s in zip(p, r))) + 1e-9
    return k0 * (k0 - 1) / k1
def rod(x, y, z, a, b, ra, rb=None):
    """Capsule that may taper."""
    a, b = np.array(a, float), np.array(b, float); d = b - a
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / d.dot(d), 0, 1)
    return np.sqrt((x - a[0] - t * d[0]) ** 2 + (y - a[1] - t * d[1]) ** 2 + (z - a[2] - t * d[2]) ** 2) - (ra + ((ra if rb is None else rb) - ra) * t)
def box(x, y, z, c, h, r):
    q = [np.abs(v - o) - (s - r) for v, o, s in zip((x, y, z), c, h)]
    return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r

# ---------- arrows ----------

def rounded(points, n=14):
    """Outline with rounded corners. points: (x, y, radius), anticlockwise."""
    out = []
    P = [np.array(p[:2], float) for p in points]
    for i, p in enumerate(P):
        a, b = P[i - 1] - p, P[(i + 1) % len(P)] - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        half = math.acos(np.clip(a.dot(b), -1, 1)) / 2
        r = points[i][2]
        cut = min(r / math.tan(half), la * 0.499, lb * 0.499); r = cut * math.tan(half)
        mid = p + (a + b) / np.linalg.norm(a + b) * (r / math.sin(half))
        s, e = p + a * cut - mid, p + b * cut - mid
        a0, a1 = math.atan2(s[1], s[0]), math.atan2(e[1], e[0])
        d = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [mid + r * np.array([math.cos(a0 + d * k / n), math.sin(a0 + d * k / n)]) for k in range(n + 1)]
    return np.array(out)

def straight(length=2.7, half=1.0, head=1.1, shaft=0.42, r=0.16):
    """Arrow pointing up, centred on the origin."""
    t, b = length / 2, -length / 2
    return rounded([(0, t, r * 1.3), (-half, t - head, r), (-shaft, t - head, 0.08), (-shaft, b, r * 1.4), (shaft, b, r * 1.4), (shaft, t - head, 0.08), (half, t - head, r)])

def bent(shaft=0.4, half=0.95, head=1.0, top=1.55, foot=-1.15, left=-1.35, x=0.35, r=0.16):
    """Comes in from the left, turns and points up."""
    return rounded([(x, top, r * 1.3), (x - half, top - head, r), (x - shaft, top - head, 0.07), (x - shaft, foot + 2 * shaft, 0.26), (left, foot + 2 * shaft, r * 1.5), (left, foot, r * 1.5),
                    (x + shaft, foot, 2 * shaft + 0.2), (x + shaft, top - head, 0.07), (x + half, top - head, r)])

def slab(outline, thick=0.3, bevel=0.14, mat=None, puff=0.0, **place):
    """An outline made solid with a soft, exact bevel."""
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    c.extrude = thick; c.bevel_depth = bevel; c.bevel_resolution = 10; c.offset = -bevel
    s = c.splines.new('POLY'); s.points.add(len(outline) - 1); s.use_cyclic_u = True
    for p, q in zip(s.points, outline): p.co = (*q, 0, 1)
    o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    o = obj('slab', me, mat, **place)
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    w = o.modifiers.new('weld', 'WELD'); w.merge_threshold = 0.0005
    bpy.context.view_layer.objects.active = o
    e = o.modifiers.new('n', 'WEIGHTED_NORMAL'); e.keep_sharp = False; e.weight = 100
    return o

def backdrop(inner, outer, z=-1.2, rough=0.6, size=30, bumpy=0.0):
    """Coloured paper behind everything: lighter in the middle, darker at the rim."""
    m = Mat(rough=rough)
    v = m.coords('Object', 1)
    d = m.node('VectorMath', {0: v}, operation='LENGTH').outputs['Value']
    m.set('color', m.ramp(m.math('DIVIDE', d, 4.2), [(0.0, inner), (1.0, outer)], 'EASE'))
    if bumpy: m.bump(m.noise(v, 2.2, 8, 0.6), bumpy, 0.3)
    me = raw([(-size, -size, 0), (size, -size, 0), (size, size, 0), (-size, size, 0)], quads=[(0, 1, 2, 3)], smooth=False)
    return obj('back', me, m, at=(0, 0, z))

def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
