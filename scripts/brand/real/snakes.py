"""Logo ideas with the viper. The picture plane is x/y; the camera looks along -z."""
from viper import *

def snake(points, face, crown, scale, skin, soft=0.3, jaw=50, up=(0, 0, 1), girth=1.0, tongue=1.0, metal=False, head_args={}, **kw):
    """Body along the points, head at the end of them looking towards `face`."""
    p = smooth(points, soft=soft); f = np.array(face, float); f /= np.linalg.norm(f)
    M = frame(p[-1] + f * 1.12 * scale, f, crown, scale)
    u = up(p) if callable(up) else np.broadcast_to(np.array(up, float), p.shape).copy()
    # The back of the body turns into the top of the head over the last stretch.
    e = np.array(M.to_3x3().col[2]); k = ease(1.5, 0.1, (len(p) - 1 - np.arange(len(p))) * 0.012)
    b = body(p, 0.30 * scale * girth, skin, up=mix(u, e, k), metal=metal, **kw)
    return M, b, head(M, skin, jaw, tongue, metal=metal, **head_args)

def wall(inner, outer, z, rough=0.55, reach=4.2):
    m = Mat(rough=rough); v = m.coords('Object', 1)
    d = m.node('VectorMath', {0: v}, operation='LENGTH').outputs['Value']
    m.set('color', m.ramp(m.math('DIVIDE', d, reach), [(0.0, inner), (1.0, outer)], 'EASE'))
    return obj('wall', raw([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], quads=[(0, 1, 2, 3)], smooth=False), m, at=(0, 0, z))

def outline_distance(x, y, poly):
    """Signed distance to a closed outline, negative inside."""
    d = np.full(x.shape, 1e9, np.float32); inside = np.zeros(x.shape, bool)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        e = b - a; t = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / e.dot(e), 0, 1)
        d = np.minimum(d, (x - a[0] - t * e[0]) ** 2 + (y - a[1] - t * e[1]) ** 2)
        if a[1] != b[1]: inside ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
    return np.where(inside, -1, 1) * np.sqrt(d)

def skin_arrow():
    """An arrow in living snake skin: one eye, and fangs for barbs."""
    hdri('studio', 0.7, 60); camera((0.5, -1.2, 11), (0.05, -0.05, 0.1), 100)
    wall('#ffe04a', '#ff8a0f', -1.5, reach=3.8)
    s_ = SKINS['venom']; poly = rounded([(0, 1.72, 0.22), (-1.5, -0.02, 0.2), (-0.56, -0.02, 0.10), (-0.56, -1.62, 0.26), (0.56, -1.62, 0.26), (0.56, -0.02, 0.10), (1.5, -0.02, 0.2)], 8)
    vox = 0.02; gx, gy = (np.arange(-1.75, 1.75, vox, np.float32), np.arange(-1.85, 1.95, vox, np.float32)); flat2 = outline_distance(*np.meshgrid(gx, gy, indexing='ij'), poly)
    C = np.array([0, 0.56, 0.44]); R = 0.40
    def f(x, y, z):
        d = flat2[:x.shape[0], :x.shape[1], None]; h = 0.20 + 0.30 * np.sqrt(np.clip(-d / 0.62, 0, 1)); r = 0.17
        q = np.stack(np.broadcast_arrays(d + r, np.abs(z) - h + r)); b = np.sqrt((np.maximum(q, 0) ** 2).sum(0)) + np.minimum(q.max(0), 0) - r
        b = smin(b, ball(x, y, z, C - (0, 0, 0.10), R * 1.26), 0.12)
        for sd in (1, -1): b = smin(b, rod(x, y, z, (sd * 0.10, C[1] + 0.34, C[2] + 0.22), (sd * 0.52, C[1] + 0.22, C[2] + 0.06), 0.10, 0.06), 0.10)
        return smax(b, -ball(x, y, z, C + (0, 0, 0.13), R * 1.03), 0.03)
    lo = np.array([gx[0], gy[0], -0.8]); P, t, q = sdf(f, lo, np.array([gx[-1] + vox / 2, gy[-1] + vox / 2, 1.2]), vox)
    for _ in range(1):  # one subdivision for fine scales
        o = obj('tmp', raw(P, quads=q, tris=t)); m = o.modifiers.new('s', 'SUBSURF'); m.levels = 1
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    n = len(me.vertices); P, N = np.zeros(n * 3, np.float32), np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', P); me.vertices.foreach_get('normal', N); P, N = P.reshape(-1, 3), N.reshape(-1, 3)
    near = np.linalg.norm(P - C, axis=1); size = (0.060 + 0.045 * ease(0.45, 1.1, near)).astype(np.float32)
    back = np.broadcast_to(np.float32([0, -1, 0]), P.shape); dry = P[:, 2] > -0.25
    H, K, E = (np.zeros(n, np.float32) for _ in range(3)); H[dry], K[dry], E[dry] = scales(P[dry], N[dry], size[dry], back[dry], 620)
    edge = -outline_distance(P[:, 0], P[:, 1], poly); x, y = np.abs(P[:, 0]), P[:, 1]
    col = mix(np.broadcast_to(lin(s_['base']), P.shape), lin(s_['dark']), ease(0.20, 0.10, np.abs(np.modf((y + 3 - x * 0.9) / 0.78)[0] - 0.5)) * ease(0.1, -0.1, y))
    col = mix(col, lin(s_['dark']), ease(0.58, 0.44, near)); col = mix(col, lin(s_['light']), ease(0.15, 0.03, edge) * 0.9)
    v = P + N * ((H - 0.55) * 0.30 * size)[:, None]; me.vertices.foreach_set('co', v.ravel())
    a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([paint(col, s_, H, K, E), np.ones((n, 1))], 1).astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    parts_ = [obj('arrow', me, skin_mat())]
    em = Mat(rough=0.12, coat=1.0, coat_rough=0.0, power=0.5); c = em.attr('col'); em.set('color', c); em.set('emit', c)
    k = R / 0.146; turn = Matrix(((0, 1, 0), (0, 0, 1), (1, 0, 0))).to_4x4()
    e = obj('eye', eye_mesh(1, s_['eye'], 0.24), em); f0 = Matrix.Rotation(math.radians(-24), 4, 'Z')
    e.matrix_world = Matrix.Translation(Vector(C + (0, 0, 0.02))) @ turn @ Matrix.Scale(k, 4) @ f0 @ Matrix.Translation(-Vector(EYE + (0.012, 0, -0.010))); parts_.append(e)
    ivory = Mat(color='#fff6e2', rough=0.14, coat=1.0, sss=0.25, sss_scale=0.1, sss_radius=(1, 0.8, 0.5)); t = np.linspace(0, 1, 50)
    drop = Mat(color='#d8ff5a', rough=0.0, glass=1.0, ior=1.38)
    for sd in (1, -1):
        p = np.stack([sd * (1.10 - 0.02 * t - 0.22 * t ** 2), 0.12 - 1.10 * t, 0.02 + 0.10 * np.sin(t * 2.6)], 1)
        parts_.append(obj('fang', sheet(tube(p, 0.16 * (1 - t ** 1.7) + 0.003)), ivory)); e = p[-1]
        if sd > 0: parts_.append(obj('drop', sdf_mesh(lambda x, y, z: smin(ball(x, y, z, (e[0], e[1] - 0.10, e[2]), 0.085), rod(x, y, z, (e[0], e[1] + 0.05, e[2]), (e[0], e[1] - 0.06, e[2]), 0.01, 0.06), 0.04), e - 0.24, e + 0.24, 0.01), drop))
    M = Matrix.Rotation(math.radians(-13), 4, 'Z') @ Matrix.Rotation(math.radians(-14), 4, 'X') @ Matrix.Rotation(math.radians(16), 4, 'Y')
    for o in parts_: o.matrix_world = M @ o.matrix_world
    area((-4, 5, 7), (0, 0, 0), 2.6, 760, '#fff3dc'); area((5, 1, 4), (0, 0, 0), 2, 420, '#ffd0f4'); area((0, -5, 4), (0, 0, 0), 2.5, 200, '#ffe27a')

def strike():
    """Straight at the player, jaws wide open."""
    hdri('studio', 0.45, 60); camera((0, 0.1, 10), (0, -0.12, 0), 82)
    wall('#c4170c', '#1c0206', -4.2, reach=3.6)
    snake([(-2.6, -2.6, -3), (1.9, -2.2, -2.9), (2.2, 1.0, -2.8), (-0.3, 1.9, -2.7), (-1.9, 0.6, -2.3), (-1.0, 0.25, -1.35)], (0.50, -0.02, 0.86), (-0.05, 1, 0.1), 1.42, 'ember', soft=0.45, jaw=64, girth=1.15, up=(0, 0.6, 1), pattern='bands', tail=3, tongue=0)
    hot = Mat(color='#ff9a0a', rough=0.15, coat=1.0, emit='#ff6a00', power=0.3)
    way = smooth([(-0.42, -0.25, 0.3), (-0.20, -0.55, 1.1), (0.25, -0.98, 1.9), (0.95, -1.02, 2.1), (1.12, -0.55, 2.15), (1.12, -0.2, 2.15)], soft=0.16)
    obj('tongue', sheet(tube(way, np.linspace(0.075, 0.062, len(way)))), hot)
    slab(rounded([(0, 0.46, 0.07), (-0.34, -0.12, 0.07), (0, -0.02, 0.05), (0.34, -0.12, 0.07)]), 0.03, 0.06, hot, at=(1.12, -0.12, 2.15), rot=(0, -12, 0))
    area((-4, 5, 6), (0, 0, 0), 2.4, 620, '#fff0e0'); area((5, 0, 2.5), (0, 0, 0), 2, 420, '#ff8a4a'); area((0, 4, -2.5), (0, 0, 0), 3, 500, '#ff5a2a')

def bite(layer=None):
    """The app icon: the snake has caught a golden arrow. layer: 'front' or 'wall' for Android's
    two-layer icon, which shows the middle 72 of 108 parts and so needs a wider view; 'free' is the whole snake on nothing."""
    hdri('interior', 1.0, 20); camera((0.02, 0.12, 10), (0.02, -0.03, 0), 77 * {None: 1, 'free': 0.9}.get(layer, 72 / 108))
    back = wall('#8a3bff', '#1d0a52', -4.0, reach=3.9)
    if layer in ('front', 'free'):
        back.visible_camera = False; bpy.context.scene.render.film_transparent = True; bpy.context.scene.render.image_settings.color_mode = 'RGBA'
    S = 1.5
    end = [(3.1, -1.5, -1.9), (2.1, -2.5, -2.2)] if layer == 'free' else [(5.6, -3.6, -2.2), (2.6, -2.55, -2.2)]
    M, *_ = snake([*end, (0.0, -2.15, -2.3), (-1.95, -1.55, -2.4), (-2.05, 0.7, -2.5), (-1.25, 1.55, -2.3), (-0.72, 0.75, -1.5)], (0.33, -0.10, 0.94), (-0.22, 1, 0.08), S, 'emerald', soft=0.42, jaw=50, girth=1.2, up=(0, 0.5, 1), tail=3, tongue=0)
    a = slab(straight(4.0, 0.88, 1.05, 0.30, 0.18), 0.12, 0.13, gold(0.13))
    h = math.radians(25); c = HINGE + np.array([0, math.cos(h), -math.sin(h)]) * 0.98
    a.matrix_world = M @ Matrix.Translation(Vector(c)) @ Matrix.Rotation(math.radians(12), 4, 'Y') @ Matrix.Rotation(math.radians(76), 4, 'Z') @ Matrix.Rotation(math.radians(66), 4, 'Y') @ Matrix.Translation((0, 0.02, 0)) @ Matrix.Scale(1 / S, 4)
    area((-4, 5, 6), (0, 0, 0), 2.6, 720, '#fff3dc'); area((5, 1, 4), (0, 0, 0), 2, 420, '#fff4ee'); area((-1, -5, 4), (0, 0, 0), 2.5, 260, '#ffd070'); area((3, 4, -2.8), (-0.5, 0, -1), 2.5, 160, '#b9a0ff')
    if layer == 'wall':
        for o in bpy.data.objects:
            if o.type == 'MESH' and o is not back: o.visible_camera = False

def coil():
    """A snake wound round a golden arrow, on guard."""
    hdri('interior', 1.1, 20); camera((0.35, 0.9, 11), (0.13, 0.03, 0), 88)
    wall('#ff7a3d', '#a3123f', -2.6, reach=3.8)
    slab(straight(3.9, 1.12, 1.3, 0.36, 0.16), 0.16, 0.16, gold(0.14), at=(-0.1, 0.05, 0), rot=(0, 14, 0))
    t = np.linspace(0, 1, 90); a = math.radians(200) - t * math.radians(760); R = 0.80
    helix = np.stack([-0.1 + R * np.cos(a), -1.75 + 1.55 * t, R * np.sin(a)], 1)
    pts = np.vstack([[(2.3, -1.15, 0.1), (1.75, -1.75, -0.5), (0.4, -1.8, -0.95)], helix, [(0.35, 0.02, 1.15), (0.3, 0.1, 1.4)]])
    def up(p):
        u = p - (-0.1, 0, 0); u[:, 1] = 0; r = np.linalg.norm(u, axis=1); return mix(np.broadcast_to((0, 0.5, 1.0), p.shape), u / (r[:, None] + 1e-6), ease(1.5, 0.95, r))
    snake(pts, (0.36, 0.02, 0.9), (0, 1, 0), 0.98, 'ocean', soft=0.16, jaw=58, girth=0.95, up=up, tail=2.6, tongue=0.9)
    area((-4, 5, 7), (0, 0, 0), 2.6, 760, '#fff3dc'); area((5, 1, 4), (0, 0, 0), 2, 420, '#bfe6ff'); area((0, -5, 4), (0, 0, 0), 2.5, 220, '#ffd070')

def dart():
    """A flying arrow that has come alive: feathers behind, fangs in front."""
    hdri('studio', 0.8, 60); camera((-0.1, -0.15, 11), (-0.1, -0.15, 0), 78)
    wall('#22d3c5', '#04535f', -3.2, reach=4)
    f = np.array([0.74, 0.60, 0.34]); f /= np.linalg.norm(f); w = np.cross(f, (0, 0, 1)); w /= np.linalg.norm(w)
    k = np.linspace(-3.0, -0.3, 40); pts = np.outer(k, f) + np.outer(0.13 * np.sin(k * 3.0) * ease(-3.0, -1.5, k), w) + (0.1, 0.05, 0)
    M, *_ = snake(pts, f, (-0.55, 0.78, 0.25), 0.98, 'sun', soft=0.1, jaw=56, girth=1.0, up=(-0.55, 0.78, 0.25), tail=0.01, fat=1.0, tongue=1.0)
    red = Mat(rough=0.45, coat=0.3, sss=0.1, sss_scale=0.05); v = red.coords('Object', 1)
    red.set('color', '#f0142f')
    vane = rounded([(0.0, -0.75, 0.05), (0.72, -1.15, 0.10), (0.72, -0.2, 0.16), (0.0, 0.75, 0.05)], 8)
    base = frame(pts[0] + f * 0.55, f, (-0.55, 0.78, 0.25), 1.0)
    for d in (20, 140, 260):
        o = slab(vane, 0.008, 0.02, red); o.matrix_world = base @ Matrix.Rotation(math.radians(d), 4, 'Y') @ Matrix.Translation((0.22, 0, 0))
    area((-4, 5, 6), (0, 0, 0), 2.6, 700, '#fff3dc'); area((5, -1, 4), (0, 0, 0), 2, 360, '#ffe2b0'); area((0, 4, -2.5), (0, 0, 0), 3, 260, '#8affea')

def eye():
    """Close to the eye; the pupil is an arrow."""
    hdri('studio', 0.8, 90); M = Matrix.Identity(4); E = Vector(EYE + (0.12, 0.03, 0))
    camera(E + Vector((6, 2.9, 0.5)), E + Vector((0, 0.0, 0.02)), 400, fstop=5, roll=-14, up=(0, 0, 1)); wall('#0c5a3c', '#032016', -4)
    head(M, 'emerald', 2, 0, eye_arrow=-14)
    area((4, 3, 5), E, 1.6, 420, '#fff3dc'); area((5, -3, 1), E, 1.5, 160, '#ffc46b'); area((3, 5, -2), E, 1.5, 120, '#7fd0ff')

def naag():
    """A cobra with its hood spread: hood and neck make an arrow, and it wears a golden one."""
    hdri('studio', 0.6, 60); camera((0.1, 0.4, 11), (0.1, -0.1, 0), 90)
    wall('#ff9a1f', '#8f1207', -3.0, reach=3.7)
    z = lambda y: -0.5 + 0.10 * y
    pts = [(2.6, -1.1, -1.5), (1.7, -2.0, -0.5), (0.3, -2.25, 0.1), (-1.3, -2.05, -0.2), (-1.5, -1.55, -1.1), (-0.5, -1.45, -1.2), (0, -1.2, -0.8), (0, -0.5, -0.6), (0, 0.75, -0.62), (0, 1.38, -0.45), (0, 1.44, 0.0)]
    gold_ = lin('#ffc21a')
    def mark(pos, ang, rest, col):
        x, y = pos[..., 0], (pos[..., 1] + 0.42) * 1.0; front = ease(1.5, 1.7, ang) * ease(3.4, 3.0, rest)[:, None]
        tip = np.maximum(np.abs(x) * 0.78 + (y - 0.42) * 0.62, 0.02 - y); stem = np.maximum(np.abs(x) - 0.12, np.abs(y + 0.28) - 0.34)
        bands = ease(0.35, 0.5, np.abs(np.modf(rest * 2.1)[0] - 0.5) * 2)[:, None]
        col = mix(col, lin('#3a1408'), front * (1 - bands) * ease(0.9, -0.6, y) * 0.0)
        return mix(col, lin('#c4120c'), front * ease(0.02, -0.01, np.minimum(tip, stem)))
    def up(p): return mix(np.broadcast_to((0, 0.55, 1.0), p.shape), np.broadcast_to((0, 0.1, -1.0), p.shape), ease(4.3, 3.2, (len(p) - np.arange(len(p))) * 0.012))
    snake(pts, (0.16, -0.10, 1), (0, 1, 0.1), 0.92, 'naag', soft=0.2, jaw=44, girth=1.05, up=up, tail=3, fat=1.45, neck=3.5, hood=(0.3, 2.9, 3.7), mark=mark, pattern='none', cols=420, tongue=0.7)
    area((-4, 5, 7), (0, 0, 0), 2.6, 760, '#fff3dc'); area((5, 1, 4), (0, 0, 0), 2, 420, '#ffcf9a'); area((0, 4, -2.3), (0, 0, 0), 3, 300, '#ffb04a')

SNAKES = dict(bite_front=lambda: bite('front'), bite_wall=lambda: bite('wall'), bite_free=lambda: bite('free'), naag=naag, skin=skin_arrow, strike=strike, bite=bite, coil=coil, dart=dart, eye=eye)
