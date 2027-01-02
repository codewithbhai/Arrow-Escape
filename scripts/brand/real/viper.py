"""A realistic viper: head with opening jaws, fangs, eyes and tongue, and a scaled body along any path."""
from kit import *
import tempfile, hashlib

VOXEL = 0.011
HINGE = np.array([0, -0.72, -0.02])
EYE = np.array([0.33, 0.20, 0.185])

SKINS = dict(
    emerald=dict(base='#12a859', dark='#05402f', light='#d4f04a', lip='#c4ee62', eye=('#ffe14a', '#ff7a00', '#8a1e00'), mouth=('#ff9aa0', '#c22a45', '#3d0412')),
    naag=dict(base='#2a1a12', dark='#0a0504', light='#ffd985', lip='#f2b85a', eye=('#ffe36a', '#ff8a00', '#7a1a00'), mouth=('#ff9a98', '#c4263f', '#3a0410')),
    ember=dict(base='#1a1519', dark='#060506', light='#e3201b', lip='#ff4a1f', eye=('#fff08a', '#ffb400', '#c23a00'), mouth=('#ff8f8a', '#b9152c', '#30020a')),
    ocean=dict(base='#1596d8', dark='#08366f', light='#8ff0e6', lip='#b6fff0', eye=('#ffd23a', '#ff4a12', '#7a0a00'), mouth=('#ffa3ad', '#cf3157', '#3d0418')),
    venom=dict(base='#8436f5', dark='#220a5c', light='#ff8ae6', lip='#ffc2f0', eye=('#f4ff7a', '#9be800', '#1f5a00'), mouth=('#ff9aa0', '#c22a45', '#3d0412')),
    sun=dict(base='#ff9205', dark='#3a0f02', light='#ffe27a', lip='#ffe89a', eye=('#ff6a2a', '#c9140a', '#3a0300'), mouth=('#ffa0a0', '#cc2b46', '#3d0412')),
)
lin = lambda h: np.array(rgb(h)[:3])
def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * np.asarray(t)[..., None]

def swing(x, y, z, jaw):
    c, s = math.cos(jaw), math.sin(jaw); dy, dz = y - HINGE[1], z - HINGE[2]
    return x, HINGE[1] + c * dy - s * dz, HINGE[2] + s * dy + c * dz

def parts(x, y, z, jaw):
    """Distances for x >= 0 (the head is the same on both sides): outside, hollow, upper, lower."""
    up = smin(ball(x, y, z, (0, -0.30, 0.14), (0.47, 0.68, 0.25)), box(x, y, z, (0, 0.40, 0.12), (0.255, 0.60, 0.15), 0.145), 0.2)
    up = smin(up, ball(x, y, z, (0.42, -0.50, 0.04), (0.27, 0.42, 0.23)), 0.14)
    up = smin(up, rod(x, y, z, (0.215, 0.50, 0.245), (0.375, -0.02, 0.345), 0.05, 0.07), 0.08)
    up = smin(up, rod(x, y, z, (0.10, 0.93, 0.17), (0.17, 0.6, 0.2), 0.07, 0.07), 0.08)
    lip = smin(rod(x, y, z, (0.02, 0.95, 0.03), (0.235, 0.72, 0.03), 0.06), rod(x, y, z, (0.235, 0.72, 0.03), (0.48, -0.5, 0.0), 0.06, 0.07), 0.05)
    up = smin(up, lip, 0.05)
    up = smax(up, -(z + 0.035), 0.05)
    ring = ball(x, y, z, EYE - (0.03, 0, 0), 0.182)
    up = smin(up, ring, 0.05)
    up = smax(up, -ball(x, y, z, EYE + (0.05, 0, -0.012), 0.152), 0.02)
    up = smax(up, -ball(x, y, z, (0.235, 0.86, 0.17), (0.05, 0.045, 0.04)), 0.02)
    up = smax(up, -ball(x, y, z, (0.315, 0.52, 0.11), (0.05, 0.06, 0.05)), 0.03)
    lx, ly, lz = swing(x, y, z, jaw)
    lo = smin(box(lx, ly, lz, (0, 0.28, -0.12), (0.19, 0.62, 0.085), 0.08), ball(lx, ly, lz, (0.29, -0.40, -0.11), (0.22, 0.46, 0.15)), 0.14)
    edge = smin(rod(lx, ly, lz, (0.02, 0.88, -0.06), (0.18, 0.68, -0.06), 0.05), rod(lx, ly, lz, (0.18, 0.68, -0.06), (0.40, -0.45, -0.05), 0.05, 0.06), 0.05)
    lo = smin(lo, edge, 0.05)
    lo = smax(lo, lz + 0.02, 0.05)
    h = jaw / 2; d = np.array([0, math.cos(h), -math.sin(h)])
    out = smin(up, lo, 0.10)
    cheek = HINGE + d * 0.20
    out = smin(out, ball(x, y, z, (0.22, cheek[1], cheek[2]), (0.24, 0.26, 0.20 + 0.20 * math.sin(h))), 0.14)
    out = smin(out, rod(x, y, z, (0, -0.72, 0.03), (0, -1.05, 0.0), 0.35, 0.29), 0.16)
    out = smin(out, rod(x, y, z, (0, -1.0, 0.0), (0, -2.2, 0.0), 0.29, 0.28), 0.1)
    roof = smin(ball(x, y, z, (0, 0.36, -0.05), (0.19, 0.50, 0.12)), ball(x, y, z, (0, -0.28, -0.05), (0.34, 0.48, 0.17)), 0.1)
    floor = smin(ball(lx, ly, lz, (0, 0.28, 0.0), (0.145, 0.50, 0.09)), ball(lx, ly, lz, (0, -0.28, 0.0), (0.29, 0.46, 0.13)), 0.1)
    a = HINGE + d * 0.62; b = HINGE + d * -0.1
    gape = smin(rod(x, y, z, a, b, 0.27 * math.sin(h) + 0.07, 0.15), smin(roof, floor, 0.06), 0.1)
    out = smax(out, -gape, 0.03)
    # The folds of flesh the fangs come out of, and the windpipe on the floor of the mouth.
    sheath = smin(rod(x, y, z, (0.145, 0.60, 0.02), (0.15, 0.585, -0.10), 0.075, 0.06), rod(x, y, z, (0.15, 0.58, 0.0), (0.2, 0.1, 0.03), 0.06, 0.04), 0.05)
    pipe = smax(rod(lx, ly, lz, (0, -0.2, -0.05), (0, 0.34, -0.055), 0.07, 0.055), -rod(lx, ly, lz, (0, 0.3, -0.03), (0, 0.5, -0.03), 0.028), 0.015)
    flesh = np.minimum(sheath, pipe)
    return smin(out, flesh, 0.03), np.minimum(gape, flesh - 0.004), up, lo

def scales(P, N, size, back, count, seed=3):
    """Overlapping keeled scales on any surface: height 0..1, a random value per scale, and how close to its edge."""
    g = np.random.default_rng(seed); n = len(P)
    w = 1 / size ** 2; C = P[g.choice(n, count, replace=False, p=w / w.sum())].copy()
    sub = g.choice(n, min(n, 26000), replace=False, p=w / w.sum()); S, sz = P[sub], size[sub]
    for _ in range(7):
        own = np.concatenate([np.argmin((S[i:i + 4000] ** 2).sum(1)[:, None] - 2 * S[i:i + 4000] @ C.T + (C ** 2).sum(1), 1) for i in range(0, len(S), 4000)])
        k = np.bincount(own, minlength=count)
        M = np.stack([np.bincount(own, S[:, a], minlength=count) for a in range(3)], 1)
        C[k > 0] = M[k > 0] / k[k > 0, None]
    near = np.concatenate([np.argmin((P ** 2).sum(1)[None] - 2 * C[i:i + 64] @ P.T + (C[i:i + 64] ** 2).sum(1)[:, None], 1) for i in range(0, count, 64)])
    C, CN, CB, CS = P[near], N[near], back[near], size[near]
    CB = CB - (CB * CN).sum(1)[:, None] * CN; CB /= np.linalg.norm(CB, axis=1)[:, None] + 1e-9
    CX = np.cross(CN, CB)
    H, R, E = np.zeros(n, np.float32), np.zeros(n, np.float32), np.zeros(n, np.float32); tone = g.random(count).astype(np.float32)
    for i in range(0, n, 6000):
        p = P[i:i + 6000]
        d2 = (p ** 2).sum(1)[:, None] - 2 * p @ C.T + (C ** 2).sum(1)
        k = np.argpartition(d2, 6, 1)[:, :6]
        q = p[:, None] - C[k]; r = CS[k]
        u, v = (q * CB[k]).sum(2) / r, (q * CX[k]).sum(2) / r
        d = (u / 1.28) ** 2 + (v / 1.0) ** 2
        h = 1 - 0.62 * d + 0.26 * u + 0.16 * np.exp(-(v / 0.13) ** 2) * np.clip(1.1 - d, 0, 1)
        b = np.argmax(h, 1); j = np.arange(len(p)); top = np.sort(h, 1)
        H[i:i + 6000] = h[j, b]; R[i:i + 6000] = tone[k[j, b]]; E[i:i + 6000] = top[:, -1] - top[:, -2]
    return np.clip(H, -0.2, 1.3), R, E

def head_mesh(jaw):
    key = hashlib.md5((open(__file__).read().split('def head_mesh')[0] + f'{jaw:.3f}{VOXEL}').encode()).hexdigest()[:12]
    f = os.path.join(tempfile.gettempdir(), f'viper-{key}.npz')
    if os.path.exists(f): return dict(np.load(f))
    lo, hi = np.array([0, -1.75, -1.5]), np.array([0.8, 1.15, 0.6])
    n = np.ceil((hi - lo) / VOXEL).astype(int)
    ax = [np.float32(lo[i] + VOXEL * (np.arange(n[i]) + (0.5 if i == 0 else 0))) for i in range(3)]
    half = parts(*np.meshgrid(*ax, indexing='ij'), jaw)[0].astype(np.float32)
    d = np.concatenate([half[::-1], half]); g = openvdb.FloatGrid(background=3 * VOXEL)
    d[:, 0] = 3 * VOXEL
    g.copyFromArray(np.clip(d, -3 * VOXEL, 3 * VOXEL))
    p, t, q = g.convertToPolygons(isovalue=0, adaptivity=0)
    P = (p * VOXEL + np.array([-(n[0] - 0.5) * VOXEL, lo[1], lo[2]])).astype(np.float32)
    me = raw(P, quads=q[:, ::-1], tris=t[:, ::-1]); N = np.zeros(len(P) * 3, np.float32); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
    o, hollow, up, low = parts(np.abs(P[:, 0]), P[:, 1], P[:, 2], jaw)
    below = (low < up).astype(np.float32)
    wet = 1 - ease(0.004, 0.030, hollow)
    size = 0.060 + 0.034 * ease(0.3, -0.9, P[:, 1]) - 0.012 * ease(0.5, 0.9, P[:, 1])
    bd = np.zeros_like(P); bd[:, 1] = -1
    bl = np.array([0, -math.cos(jaw), math.sin(jaw)]); bd = np.where(below[:, None] > 0.5, bl, bd).astype(np.float32)
    dry = wet < 0.9; H, R, E = (np.zeros(len(P), np.float32) for _ in range(3))
    H[dry], R[dry], E[dry] = scales(P[dry], N[dry], size[dry], bd[dry], 1050)
    r = dict(P=P, N=N, quads=q[:, ::-1], tris=t[:, ::-1], wet=wet, below=below, size=size, H=H, R=R, E=E)
    np.savez(f, **r); return r

def paint(base, skin, H, R, E):
    """Scale shading: darker between the scales, every scale a little different."""
    c = base * (0.78 + 0.44 * R[..., None])
    return np.clip(c * (0.30 + 0.70 * ease(0.0, 0.16, E))[..., None] * (0.72 + 0.34 * np.clip(H, 0, 1))[..., None], 0, 1)

def skin_mat(metal=False):
    if metal: return gold(0.17)
    m = Mat(rough=0.36, coat=0.55, coat_rough=0.12, sss=0.06, sss_scale=0.05)
    m.set('color', m.attr('col'))
    v = m.coords('Object', 1)
    return m.bump(m.noise(v, 70, 4), 0.10, 0.01)

def tube(path, radii, cols=24, closed_tip=True):
    path = np.asarray(path, float); T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    ref = np.array([1.0, 0.13, 0.07]); A = np.cross(T, ref); A /= np.linalg.norm(A, axis=1)[:, None]; B = np.cross(T, A)
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False)
    return path[:, None] + np.asarray(radii)[:, None, None] * (np.cos(a)[None, :, None] * A[:, None] + np.sin(a)[None, :, None] * B[:, None])

def eye_mesh(side, colors, slit=0.20, arrow=False):
    n, k = 120, 240; a = np.linspace(0, math.pi * 0.62, n)[:, None]; b = np.linspace(0, 2 * math.pi, k, endpoint=False)[None]
    d = np.stack([np.cos(a) * np.ones_like(b), np.sin(a) * np.cos(b), np.sin(a) * np.sin(b)], -1)
    # Looks outwards and a little forwards.
    f = math.radians(24); R = np.array([[math.cos(f), -math.sin(f), 0], [math.sin(f), math.cos(f), 0], [0, 0, 1]])
    pos = (d @ R.T) * 0.146
    if side < 0: pos = pos[:, ::-1]; d = d[:, ::-1]
    pos = pos * (side, 1, 1) + (EYE + (0.012, 0, -0.010)) * (side, 1, 1)
    y, z = d[..., 1], d[..., 2]; r = np.sqrt(y * y + z * z); ang = np.arctan2(z, y)
    fib = sum(np.sin(ang * f0 + p0 + 3 * r) for f0, p0 in ((23, 0), (37, 1.3), (61, 4.1), (89, 2.2))) / 4
    hot, mid, rim = (lin(c) for c in colors)
    col = mix(mix(np.broadcast_to(hot, d.shape), mid, ease(0.25, 0.62, r + 0.07 * fib)), rim, ease(0.62, 0.92, r + 0.05 * fib))
    wide = slit * np.sqrt(np.clip(1 - (z / 0.80) ** 2, 0, 1)); pupil = ease(0.03, -0.01, np.abs(y) - wide)
    if arrow:  # an arrow pointing up instead of the slit
        q = math.radians(arrow); y, z = y * math.cos(q) + z * math.sin(q), z * math.cos(q) - y * math.sin(q)
        tip = np.maximum(np.abs(y) * 0.95 + (z - 0.74) * 0.60, 0.16 - z); stem = np.maximum(np.abs(y) - 0.12 * np.sqrt(np.clip(1 - ((z - 0.2) / 0.95) ** 2, 0, 1)), np.abs(z + 0.25) - 0.5)
        pupil = ease(0.02, -0.01, np.minimum(tip, stem))
    col = mix(col, np.array([0.002, 0.002, 0.003]), np.maximum(pupil, ease(0.90, 0.97, r)))
    return sheet(pos, col=col)

def frame(at, forward, up, scale):
    f = Vector(forward).normalized(); x = f.cross(Vector(up)).normalized(); z = x.cross(f)
    M = Matrix((x, f, z)).transposed().to_4x4()
    return Matrix.Translation(Vector(at)) @ M @ Matrix.Scale(scale, 4)

def head(M, skin='emerald', jaw=52, tongue=1.0, metal=False, drops=True, mark=None, eye_arrow=False):
    """Places a whole head. M: see frame(); the neck leaves through (0, -1.3, 0)."""
    s = SKINS[skin]; j = math.radians(jaw); g = head_mesh(j); parts_ = []
    P, N, wet, H, R, E = (g[k] for k in ('P', 'N', 'wet', 'H', 'R', 'E')); below = g['below']
    fade = (1 - ease(0.0, 0.5, wet))
    pos = P + N * ((H - 0.55) * 0.30 * g['size'] * fade)[:, None]
    ax, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    base = np.broadcast_to(lin(s['base']), P.shape)
    lipz = np.where(below > 0.5, 1.0, ease(0.13, 0.03, z)) * ease(-1.1, -0.7, y)
    stripe = ease(0.085, 0.05, np.abs(z - (0.16 + 0.10 * (y - 0.1) * 0.6)) + 0.03 * np.sin(y * 21)) * ease(0.12, 0.02, y) * ease(0.2, 0.3, ax)
    crown = ease(0.06, 0.02, np.abs(ax - 0.10 - 0.20 * ease(0.55, -0.7, y))) * ease(0.25, 0.3, z) * ease(0.75, 0.5, y)
    under = np.maximum(ease(-0.05, -0.20, z) * ease(-0.75, -1.0, y), 0)
    col = mix(base, lin(s['dark']), np.maximum(stripe, crown) * 0.9)
    col = mix(col, lin(s['light']), under); col = mix(col, lin(s['lip']), lipz * (1 - stripe) * 0.85)
    if mark is not None: col = mark(P, N, col)
    col = paint(col, s, H, R, E)
    a, b, c = (lin(v) for v in s['mouth']); depth = ease(0.35, -0.75, y)
    inner = mix(mix(np.broadcast_to(a, P.shape), b, ease(0.0, 0.62, depth)), c, ease(0.62, 1.0, depth))
    inner = inner * (1 + 0.10 * np.sin(y * 70 + 3 * np.sin(ax * 20)))[:, None]
    col = mix(col, inner, ease(0.25, 0.75, wet))
    me = raw(pos, quads=g['quads'], tris=g['tris'], col=col, wet=np.repeat(wet[:, None], 3, 1))
    m = skin_mat(metal)
    if not metal:
        w = m.attr('wet')
        m.set('rough', m.math('ADD', 0.36, m.math('MULTIPLY', w, -0.20))); m.set('sss', m.math('ADD', 0.05, m.math('MULTIPLY', w, 0.35)))
    parts_.append(obj('head', me, m))
    em = Mat(rough=0.12, coat=1.0, coat_rough=0.0, power=0.55); c = em.attr('col'); em.set('color', c); em.set('emit', c)
    for sd in (1, -1): parts_.append(obj('eye', eye_mesh(sd, s['eye'], arrow=eye_arrow), em))
    ivory = Mat(rough=0.14, coat=1.0, coat_rough=0.02, sss=0.05, sss_scale=0.02, sss_radius=(1, 0.9, 0.7), power=0.12, emit='#fff4e0'); ivory.set('color', ivory.attr('col'))
    t = np.linspace(0, 1, 40)
    for sd in (1, -1):
        path = np.stack([sd * (0.148 + 0.02 * np.sin(t * 2.2)), 0.60 + 0.055 * np.sin(t * 3.0) - 0.16 * t ** 2, -0.06 - 0.50 * t], 1)
        rad = 0.046 * (1 - t ** 1.6) + 0.0015
        c = mix(np.broadcast_to(lin('#ffe9c4'), (40, 24, 3)), lin('#ffffff'), np.repeat(ease(0.0, 0.3, t)[:, None], 24, 1))
        parts_.append(obj('fang', sheet(tube(path, rad), col=c), ivory))
        if drops:
            gl = Mat(color='#f4ffb8', rough=0.0, glass=1.0, ior=1.38)
            tip = path[-1]
            parts_.append(obj('drop', sdf_mesh(lambda x, y, z: smin(ball(x, y, z, (*tip[:2], tip[2] - 0.035), 0.036), rod(x, y, z, (*tip[:2], tip[2] + 0.035), (*tip[:2], tip[2] - 0.02), 0.005, 0.028), 0.02), tip - 0.09, tip + 0.09, 0.0045), gl))
    # Small teeth along the lower jaw.
    cj, sj = math.cos(j), math.sin(j)
    for sd in (1, -1):
        for k, yy in enumerate(np.linspace(0.74, -0.05, 7)):
            x = sd * (0.125 + 0.09 * (0.74 - yy)); q = np.stack([np.full(12, x), yy - 0.035 * np.linspace(0, 1, 12) ** 2, -0.05 + (0.115 - 0.006 * k) * np.linspace(0, 1, 12)], 1)
            dy, dz = q[:, 1] - HINGE[1], q[:, 2] - HINGE[2]
            q[:, 1], q[:, 2] = HINGE[1] + cj * dy + sj * dz, HINGE[2] - sj * dy + cj * dz
            r = 0.016 * (1 - np.linspace(0, 1, 12) ** 1.5) + 0.001
            parts_.append(obj('tooth', sheet(tube(q, r, 12), col=np.broadcast_to(lin('#fff4dc'), (12, 12, 3))), ivory))
    if tongue: parts_ += tongue_parts(j, tongue, '#2b0710' if skin != 'ember' else '#ff2a1a')
    for o in parts_: o.matrix_world = M @ o.matrix_world
    return parts_

def tongue_parts(j, length, color):
    m = Mat(color=color, rough=0.16, coat=1.0, sss=0.15, sss_scale=0.05)
    a = j * 0.62; d, n = np.array([0, math.cos(a), -math.sin(a)]), np.array([0, math.sin(a), math.cos(a)])
    o = HINGE + np.array([0, math.cos(j), -math.sin(j)]) * 0.75 + np.array([0, math.sin(j), math.cos(j)]) * 0.05
    t = np.linspace(0, 1, 50); L = 0.85 * length
    mid = o + np.outer(t * L, d) + np.outer(0.16 * np.sin(t * 3.1), n)
    out = [obj('tongue', sheet(tube(mid, 0.042 - 0.012 * t)), m)]
    for sd in (1, -1):
        tip = mid[-1] + np.outer(t * 0.34 * length, d) + np.outer(sd * 0.20 * t ** 1.3 * length, (1, 0, 0)) + np.outer(0.10 * t ** 2, n)
        out.append(obj('tip', sheet(tube(np.vstack([mid[-3:-1], tip]), np.concatenate([[0.03, 0.03], 0.030 * (1 - t ** 1.5) + 0.002]))), m))
    return out

def smooth(points, step=0.012, soft=0.3):
    """Points joined by straight lines, then softened: corners turn into bends."""
    p = np.asarray(points, float); seg = np.linalg.norm(np.diff(p, axis=0), axis=1); s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1], step); q = np.stack([np.interp(t, s, p[:, k]) for k in range(p.shape[1])], 1)
    w = int(soft / step); k = np.exp(-0.5 * (np.arange(-3 * w, 3 * w + 1) / max(w, 1)) ** 2); k /= k.sum()
    pad = np.vstack([q[0] + (q[0] - q[1]) * np.arange(3 * w, 0, -1)[:, None], q, q[-1] + (q[-1] - q[-2]) * np.arange(1, 3 * w + 1)[:, None]])
    q = np.stack([np.convolve(pad[:, i], k, 'valid') for i in range(p.shape[1])], 1)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    t = np.arange(0, s[-1], step); return np.stack([np.interp(t, s, q[:, k]) for k in range(q.shape[1])], 1)

def body(path, radius, skin='emerald', up=(0, 0, 1), around=20, tail=2.2, fat=1.25, neck=1.3, metal=False, pattern='diamond', cols=300, flat=0.92, hood=None, mark=None):
    """Scaled body; the path runs from the tail to the neck. radius: at the neck. up: one direction, or one per point."""
    s_ = SKINS[skin]; n = len(path); ds = np.linalg.norm(path[1] - path[0]); s = np.arange(n) * ds; L = s[-1]
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    U = np.broadcast_to(np.asarray(up, float), path.shape); U = U - (U * T).sum(1)[:, None] * T; U /= np.linalg.norm(U, axis=1)[:, None]
    X = np.cross(T, U)
    rest = L - s; r = radius * (1 + (fat - 1) * ease(0.0, neck, rest)) * (0.04 + 0.96 * np.clip(s / tail, 0, 1) ** 0.75)
    th = np.linspace(-math.pi, math.pi, cols, endpoint=False)  # 0 is the back of the snake
    wide, thin = np.ones(n), np.full(n, flat)
    if hood:  # (from, to, how wide): ribs spread behind the head
        a, b, w = hood; t = np.clip((rest - a) / (b - a), 0, 1); shape = np.sin(math.pi * t ** 0.62) ** 0.8
        wide = 1 + (w - 1) * shape; thin = flat * (1 - 0.45 * shape)
    dirs = (np.sin(th) * wide[:, None])[..., None] * X[:, None] + (np.cos(th) * thin[:, None])[..., None] * U[:, None]
    # Diamond lattice; rows are as long as the scales are wide, measured with the local girth.
    row = np.cumsum(ds / (2 * math.pi * np.maximum(r, 0.05) / around * 0.62)); c = th / (2 * math.pi) * around
    A, C = np.meshgrid(row, c, indexing='ij'); i0 = np.floor(A)
    best, second, tone = np.full(A.shape, -9.0), np.full(A.shape, -9.0), np.zeros(A.shape)
    for di in (-1, 0, 1, 2):
        i = i0 + di; off = (i % 2) * 0.5; jn = np.round(C - off)
        for dj in (-1, 0, 1):
            k = jn + dj; u, v = (i - A) * 0.62 / 0.62, (C - off - k) * 1.62  # u > 0: towards the tail
            d = (u / 1.25) ** 2 + v ** 2
            h = 1 - 0.62 * d + 0.26 * u + 0.18 * np.exp(-(v / 0.13) ** 2) * np.clip(1.1 - d, 0, 1)
            win = h > best; second = np.where(win, best, np.maximum(second, h)); best = np.where(win, h, best)
            tone = np.where(win, np.modf(np.abs(np.sin(i * 12.9898 + (k % around) * 78.233) * 43758.5453))[0], tone)
    H, E = np.clip(best, -0.2, 1.3), best - second
    belly = ease(2.05, 2.25, np.abs(th))[None]
    saw = np.modf(A * 0.5)[0]; H = H * (1 - belly) + belly * (0.2 + 0.8 * (1 - saw)); E = E * (1 - belly) + belly * np.minimum(saw, 1 - saw) * 1.2; tone = tone * (1 - belly) + 0.5 * belly
    amp = 0.30 * 2 * math.pi * r / around * 0.62
    pos = path[:, None] + dirs * (r[:, None] + (H - 0.55) * amp[:, None])[..., None]
    ang = np.abs(th)[None]; col = np.broadcast_to(lin(s_['base']), pos.shape)
    if pattern == 'diamond':
        q = np.abs(np.modf(rest / (radius * 3.4) + 0.25)[0] - 0.5) * 2; w = ang / 1.25 + (1 - q)[:, None] * 0.95
        col = mix(col, lin(s_['light']), ease(1.12, 1.04, w)); col = mix(col, lin(s_['dark']), ease(1.0, 0.92, w)); col = mix(col, lin(s_['base']), ease(0.52, 0.42, w))
    elif pattern == 'bands':
        q = np.modf(rest / (radius * 2.6) + 0.5)[0][:, None] * np.ones_like(ang)
        col = mix(col, lin(s_['light']), ease(0.58, 0.62, q) * ease(0.97, 0.93, q))
    col = mix(col, lin(s_['light']), ease(1.7, 2.1, ang) * np.ones((n, 1)))
    if mark: col = mark(pos, ang * np.ones((n, 1)), rest, col)
    return obj('body', sheet(pos, col=paint(col, s_, H, tone, E)), skin_mat(metal))
