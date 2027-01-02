"""
Ray-traced logo options. Needs Blender:
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/brand/real/logos.py -- <out folder> <size> <samples> [names]
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from kit import *


def lava():
    """A black rock arrow that glows from inside."""
    hdri('night', 0.5)
    camera((0, -1.5, 10), (0, 0.02, 0), 92)
    m = Mat(rough=0.55, spec=0.4)
    v = m.coords('Object', 1)
    warp = m.node('VectorMath', {0: v, 1: m.node('VectorMath', {0: m.node('TexNoise', {'Vector': v, 'Scale': 2.5, 'Detail': 5}).outputs['Color'], 1: (0.5, 0.5, 0.5)}, operation='SUBTRACT').outputs[0]}, operation='ADD').outputs[0]
    crack = m.node('TexVoronoi', {'Vector': warp, 'Scale': 1.9}, feature='DISTANCE_TO_EDGE').outputs['Distance']
    fine = m.node('TexVoronoi', {'Vector': warp, 'Scale': 5.5}, feature='DISTANCE_TO_EDGE').outputs['Distance']
    heat = m.math('ADD', m.ramp(crack, [(0, 1.0), (0.05, 0.5), (0.13, 0.0)]), m.math('MULTIPLY', m.ramp(fine, [(0, 0.55), (0.03, 0.0)]), m.ramp(crack, [(0.0, 1.0), (0.2, 0.0)])))
    m.set('color', m.ramp(m.noise(v, 9, 8, 0.65), [(0.3, '#0b0809'), (0.7, '#3a2a2a')]))
    m.set('emit', m.ramp(heat, [(0, '#000000'), (0.3, '#d41500'), (0.62, '#ff6a00'), (1.0, '#ffe08a')]))
    m.set('power', m.math('MULTIPLY', heat, 9.0))
    m.bump(m.math('ADD', m.ramp(crack, [(0, 0.0), (0.12, 1.0)]), m.math('MULTIPLY', m.noise(v, 11, 8, 0.7), 0.5)), 0.9, 0.12)
    slab(straight(2.9, 1.18, 1.3, 0.48), 0.34, 0.16, m, rot=(-8, 16, -24))
    b = backdrop('#7a1204', '#160306', -1.5, 0.45, bumpy=0.5)
    for p, e in (((-0.9, -1.0, -0.6), 120), ((0.8, 0.9, -0.6), 120), ((0, 0, -0.9), 160)): glow(p, e, '#ff4a08', 0.3)
    spark = Mat(emit='#ffb04a', power=14)
    for _ in range(46):
        a, r = rng.uniform(0, 6.28), rng.uniform(1.1, 2.3)
        me = sdf_mesh(lambda x, y, z: ball(x, y, z, (0, 0, 0), 1), (-1.3,) * 3, (1.3,) * 3, 0.3) if _ == 0 else me
        obj('s', me, None if _ else spark, at=(math.cos(a) * r, math.sin(a) * r, rng.uniform(-0.8, 1.6)), scale=rng.uniform(0.008, 0.03))
    area((-4, 5, 6), (0, 0, 0), 3, 420, '#ffd0b0'); area((5, 1, 3), (0, 0, 0), 2, 260, '#7f9cff')


def gold_burst():
    """A solid gold arrow breaks out through a slab of dark stone."""
    hdri('studio', 0.9, 40)
    camera((0, -3.4, 9.4), (0, 0.0, 0.15), 88)
    stone = Mat(rough=0.62)
    v = stone.coords('Object', 1)
    stone.set('color', stone.ramp(stone.noise(v, 3, 10, 0.65), [(0.3, '#0d5160'), (0.5, '#157a86'), (0.72, '#2ba7a6')]))
    stone.bump(stone.math('ADD', stone.noise(v, 5, 10, 0.7), stone.math('MULTIPLY', stone.noise(v, 40, 4), 0.25)), 0.55, 0.12)
    # Broken plates around a hole, tilted up where the arrow came through.
    sites = np.array([(r * math.cos(a), r * math.sin(a)) for r, k, o in ((1.25, 8, 0.2), (2.05, 11, 0.5), (3.1, 14, 0.1), (4.3, 16, 0.4)) for a in (o + np.arange(k) * 2 * math.pi / k + rng.uniform(-0.16, 0.16, k))])
    everyone = np.vstack([sites, [[0, 0]]])
    for i, s in enumerate(sites):
        poly = [(-6, -6), (6, -6), (6, 6), (-6, 6)]
        for j, t in enumerate(everyone):
            if j == i: continue
            mid, nrm = (s + t) / 2, (t - s)
            out = []
            for k in range(len(poly)):
                p, q = np.array(poly[k]), np.array(poly[(k + 1) % len(poly)])
                dp, dq = (p - mid).dot(nrm), (q - mid).dot(nrm)
                if dp <= 0: out.append(tuple(p))
                if dp * dq < 0: out.append(tuple(p + (q - p) * dp / (dp - dq)))
            poly = out
            if len(poly) < 3: break
        if len(poly) < 3: continue
        poly = np.array(poly); c = poly.mean(0); R = np.linalg.norm(c)
        near = max(0.0, 1 - (R - 0.9) / 1.6)
        local = [(*(p - c) * 0.985, 0.035) for p in poly]
        o = slab(rounded(local, 2), 0.16, 0.03, stone, at=(c[0] * (1 + 0.05 * near), c[1] * (1 + 0.05 * near), -0.95 + 0.62 * near ** 1.5))
        tilt = near * 0.95 + rng.uniform(-0.03, 0.03)
        o.rotation_mode = 'AXIS_ANGLE'; o.rotation_axis_angle = (tilt, c[1] / R * 1, -c[0] / R * 1, 0); o.rotation_axis_angle = (-tilt, -c[1] / R * -1, c[0] / R * -1, 0)
    deep = Mat(color='#052028', rough=0.9); backdrop('#06303a', '#04161c', -1.5)
    for _ in range(26):
        a, r = rng.uniform(0, 6.28), rng.uniform(1.25, 2.1)
        p = rounded([(math.cos(t) * rng.uniform(0.7, 1.1), math.sin(t) * rng.uniform(0.7, 1.1), 0.05) for t in np.linspace(0, 6.28, 6)[:-1]], 2)
        slab(p * rng.uniform(0.05, 0.13), 0.04, 0.012, stone, at=(math.cos(a) * r, math.sin(a) * r, rng.uniform(0.2, 1.7)), rot=rng.uniform(0, 360, 3))
    slab(straight(3.0, 1.12, 1.25, 0.46), 0.3, 0.2, gold(0.13), at=(0.02, 0.12, 0.55), rot=(-26, 10, -14))
    area((-4, 4.5, 7), (0, 0, 0.5), 3.2, 900, '#fff1d8'); area((5, 2, 4), (0, 0, 0.5), 2, 420, '#bfe8ff'); area((0, -6, 3), (0, 0, 0.5), 2, 220, '#ffcf8a')
    glow((0, -0.1, -0.7), 90, '#ffae34', 0.4)


def glass():
    """A turning arrow of solid coloured glass, lit from behind."""
    hdri('studio', 1.0, 120)
    camera((0.2, -2.2, 10), (0, 0.06, 0), 94)
    m = Mat(rough=0.0, glass=1.0, ior=1.46, color='#ffffff', coat=0.2, coat_rough=0.0)
    v = m.coords('Object', 1); y = m.node('SeparateXYZ', {0: v}).outputs
    t = m.node('MapRange', {'Value': m.math('ADD', y['Y'], m.math('MULTIPLY', y['X'], 0.5)), 'From Min': -1.7, 'From Max': 1.5}).outputs[0]
    vol = m.node('VolumeAbsorption', {'Color': m.ramp(t, [(0, '#ff9a1f'), (0.45, '#ff2f6e'), (1.0, '#8a2bff')]), 'Density': 1.7})
    m.l.new(vol.outputs[0], next(x for x in m.n if x.type == 'OUTPUT_MATERIAL').inputs['Volume'])
    o = slab(bent(0.44, 1.05, 1.15, 1.62, -1.35, -1.55, 0.38), 0.24, 0.2, m, rot=(-16, 15, 0), at=(0.0, 0, 0.25))
    b = backdrop('#fff6e6', '#ffc46b', -0.85, 0.5)
    area((-4, 5, 6), (0, 0, 0), 2.2, 620, '#ffffff'); area((4.5, 3, -0.2), (0, 0, 0.2), 2.5, 380, '#ffe2f2'); area((0, -6, 4), (0, 0, 0), 4, 160)
    bpy.context.scene.cycles.caustics_refractive = True


LOGOS = dict(lava=lava, gold=gold_burst, glass=glass)
try:
    from snakes import SNAKES
    LOGOS.update(SNAKES)
except ImportError:
    pass

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    out, size, samples = a[0], int(a[1]), int(a[2])
    for name in (a[3].split(',') if len(a) > 3 else LOGOS):
        start(size, samples)
        LOGOS[name]()
        render(os.path.join(out, name + '.png'))
