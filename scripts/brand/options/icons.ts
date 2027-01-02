/** Ten icon ideas for Arrow Escape. Open index.html?n=1 to 10 on the dev server. */
import {
  BufferAttribute, CatmullRomCurve3, Color, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Shape, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { arrow, ball, bend, glow, paint, paintOf, puff, roundedPoly, solid, Studio, tube, type P } from './kit';

const straight = (a: P, b: P) => bend([a, b], 1);

/** 1. An arrow with a face. */
function buddy(): Studio {
  const s = new Studio(glow('#6fe3ff', '#0b6cf2', 0.5, 0.45, 12), { sun: 2.3 });
  const g = new Group();
  g.add(arrow(straight([0, -3.15], [0, -0.55]), 1.72, [4.35, 3.95], { color: '#ffbe00', glow: 0.12 }, 0.9, 0.62));
  const white = paintOf({ color: '#ffffff', rough: 0.2, glow: 0.12 }), ink = paintOf({ color: '#1c1238', rough: 0.15, glow: 0 }), pink = paintOf({ color: '#ff6f61', rough: 0.6, coat: 0 });
  for (const x of [-0.84, 0.84]) {
    const e = ball(0.92, white, x, 0.3, 1.15); e.scale.set(1, 1.18, 0.5);
    const p = ball(0.56, ink, x + 0.14, 0.38, 1.52); p.scale.set(1, 1.16, 0.34);
    const h = ball(0.2, white, x + 0.34, 0.72, 1.74); h.scale.z = 0.3;
    const c = ball(0.4, pink, x * 1.42, -1.02, 1.36); c.scale.set(0.9, 0.58, 0.2);
    g.add(e, p, h, c);
  }
  const mouth = new Shape();
  mouth.moveTo(-0.62, 0); mouth.quadraticCurveTo(0, -0.16, 0.62, 0); mouth.bezierCurveTo(0.6, -1.08, -0.6, -1.08, -0.62, 0);
  const m = puff(mouth, 0.07, 0.1, paintOf({ color: '#7a1230', rough: 0.4 })); m.position.set(0, -1.12, 1.44);
  const tongue = ball(0.36, pink, 0, -1.72, 1.46); tongue.scale.set(1, 0.55, 0.3);
  g.add(m, tongue);
  g.rotation.set(-0.06, -0.2, -0.3);
  g.position.set(0.12, -0.3, 0);
  g.scale.setScalar(1.06);
  s.add(g);
  s.ground(-2.6, '#043a9c', 0.42);
  return s;
}

/** 2. A cube with a way out on every side. */
function cube(): Studio {
  const s = new Studio(glow('#ffe14d', '#ff9500', 0.5, 0.42, 0), { sun: 2.9, from: [-2.5, 8, 14] });
  const g = new Group(), a = 2.62;
  g.add(solid(new RoundedBoxGeometry(a * 2, a * 2, a * 2, 14, 0.8), paintOf({ color: '#4a1fe0', rough: 0.3, glow: 0.16 })));
  const face = (color: string, x: number, y: number, z: number) => {
    const f = new Group(), m = arrow(straight([-1.95, 0], [0.55, 0]), 0.74, [2.1, 1.72], { color, glow: 0.14 }, 0.1, 0.62);
    m.position.z = a + 0.3; m.rotation.z = z; f.add(m); f.rotation.set(x, y, 0); g.add(f);
  };
  face('#ff2f6e', 0, 0, Math.PI * 1.25);
  face('#08e0c0', 0, Math.PI / 2, -Math.PI / 4);
  face('#ffffff', -Math.PI / 2, 0, Math.PI * 0.75);
  g.rotation.set(0.6154, -Math.PI / 4, 0);
  g.scale.setScalar(1.05);
  s.add(g);
  s.ground(-4.6, '#a14a00', 0.45);
  return s;
}

/** 3. The letter A, with an arrow for its bar. */
function letter(): Studio {
  const s = new Studio(glow('#ff5d86', '#d80a4c', 0.45, 0.36, 0), { sun: 2.4 });
  const g = new Group();
  g.add(puff(roundedPoly([[-3.45, -3.45], [-0.72, 3.35], [0.72, 3.35], [3.45, -3.45], [1.95, -3.45], [0, 1.55], [-1.95, -3.45]], 0.16), 0.52, 0.7, paintOf({ color: '#fff8ea', glow: 0.1 })));
  const bar = arrow(straight([-4.1, -1.25], [1.75, -1.25]), 0.74, [2.55, 1.95], { color: '#ffbe00', glow: 0.14 }, 0.5);
  bar.position.z = 1.5;
  g.add(bar);
  g.rotation.set(-0.06, -0.26, 0.05);
  g.position.set(-0.1, 0.05, 0);
  g.scale.setScalar(0.98);
  s.add(g);
  s.ground(-1.7, '#6d002b', 0.5);
  return s;
}

/** 4. A kite whose tail is the arrow's body. */
function kite(): Studio {
  const s = new Studio(paint((g, n) => {
    const l = g.createLinearGradient(0, 0, 0, n); l.addColorStop(0, '#3a1d8f'); l.addColorStop(0.5, '#e8367c'); l.addColorStop(1, '#ffb43d');
    g.fillStyle = l; g.fillRect(0, 0, n, n);
    g.fillStyle = 'rgba(255,214,120,.34)'; g.beginPath(); g.arc(n * 0.5, n * 0.46, n * 0.4, 0, 7); g.fill();
  }), { sun: 2.5 });
  const g = new Group();
  const top: P = [0, 3.0], bot: P = [0, -2.3], l: P = [-2.55, 0.35], r: P = [2.55, 0.35], c: P = [0, 0.35];
  const tri = (a: P, b: P, d: P, color: string) => {
    const k: P = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3], q = (p: P): P => [p[0] + (k[0] - p[0]) * 0.17, p[1] + (k[1] - p[1]) * 0.17];
    return puff(roundedPoly([q(a), q(b), q(d)], 0.16), 0.2, 0.2, paintOf({ color, glow: 0.16 }));
  };
  g.add(tri(top, l, c, '#ffc400'), tri(top, c, r, '#ff3d7f'), tri(l, bot, c, '#12cfc0'), tri(c, bot, r, '#7a3cff'));
  const sign = arrow(straight([0, -0.85], [0, 0.4]), 0.42, [1.3, 1.05], { color: '#ffffff', glow: 0.16 }, 0.1); sign.position.z = 0.55; g.add(sign);
  const tail = [[0, -2.15], [0.62, -3.0], [0.1, -3.95], [-1.0, -4.1], [-1.9, -4.7], [-1.7, -5.8], [-2.6, -6.8]].map(([x, y], i) => new Vector3(x, y, -0.1 + Math.sin(i) * 0.2));
  g.add(tube(tail, 0.34, paintOf({ color: '#ffffff', glow: 0.16 })));
  const path = new CatmullRomCurve3(tail, false, 'centripetal');
  [0.3, 0.56].forEach((t, i) => {
    const p = path.getPointAt(t), d = path.getTangentAt(t), bow = new Group();
    for (const k of [-1, 1]) bow.add(puff(roundedPoly([[0.05 * k, 0], [0.7 * k, 0.4], [0.7 * k, -0.4]], 0.1), 0.17, 0.16, paintOf({ color: ['#19d3c5', '#ffe14a', '#ff5d8f'][i], glow: 0.14 })));
    bow.position.copy(p).setZ(0.62); bow.rotation.z = Math.atan2(d.y, d.x) + Math.PI / 2; g.add(bow);
  });
  g.rotation.set(-0.12, -0.2, -0.42);
  g.position.set(0.42, 1.12, 0);
  g.scale.setScalar(1.14);
  s.add(g);
  return s;
}

/** 5. Arrows flying out in every direction. */
function burst(): Studio {
  const s = new Studio(glow('#3a37b8', '#0d0f45', 0.5, 0.5, 12, 'rgba(255,255,255,.07)'), { sun: 2.6, fov: 34 });
  const col = ['#ff2e63', '#ff8a00', '#ffcc00', '#22cf5e', '#12b9f5', '#9a4dff'];
  const g = new Group();
  col.forEach((c, i) => {
    const a = arrow(straight([0.7, 0], [2.3, 0]), 0.76, [2.15, 1.66], { color: c, glow: 0.22 }, 0.5), o = new Group();
    a.rotation.x = 0.16;
    o.add(a); o.rotation.z = (i / 6) * Math.PI * 2 + Math.PI / 6; o.position.z = i % 2 ? -0.3 : 0.3;
    g.add(o);
  });
  g.add(ball(1.02, paintOf({ color: '#ffffff', rough: 0.16, glow: 0.1 }), 0, 0, 0.75));
  g.rotation.set(-0.16, 0.2, -0.1);
  g.scale.setScalar(1.02);
  s.add(g);
  s.ground(-2.6, '#00000a', 0.5);
  return s;
}

/** 6. Everyone points down. One goes up. */
function crowd(): Studio {
  const s = new Studio(glow('#3414b8', '#240c8c'), { sun: 2.6, from: [-6, 9, 13] });
  const g = new Group(), tone = ['#6b36ff', '#8156ff', '#5a2aec'];
  for (let x = -3; x <= 3; x++) for (let y = -2; y <= 2; y++) {
    const a = arrow(straight([0, 0.95], [0, -0.3]), 0.56, [1.45, 1.14], { color: tone[(x + y * 2 + 30) % 3], glow: 0.16 }, 0.3);
    a.position.set(x * 2.5, y * 3.35 + (x % 2 ? 1.68 : 0), 0);
    if (x || y) g.add(a);
  }
  const hero = arrow(straight([0, -2.75], [0, 0.35]), 1.22, [3.35, 2.95], { color: '#ffbe00', glow: 0.14 }, 0.8);
  hero.position.set(0, 0.05, 2.9); g.add(hero);
  g.rotation.set(-0.22, 0.2, -0.3);
  s.add(g);
  s.ground(-0.95, '#0a0038', 0.55);
  return s;
}

/** 7. An arrow breaking out of ice. */
function ice(): Studio {
  const s = new Studio(glow('#d9fbff', '#1b9df0', 0.5, 0.4, 0), { sun: 2.6, env: 0.9 });
  const g = new Group();
  const a = arrow(bend([[-1.5, -2.0], [1.05, -2.0], [1.05, -0.1], [0, 1.2], [0, 2.0]].slice(0, 3).concat([[1.05, 1.7]]) as P[], 1.0), 0.86, [2.5, 1.95], { color: '#ff2f5f', glow: 0.24 }, 0.5);
  a.position.set(-0.55, 0.35, 0); g.add(a);
  const frost = new MeshPhysicalMaterial({ color: '#dff8ff', transmission: 1, thickness: 1.6, ior: 1.22, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, attenuationColor: new Color('#5fc8ff'), attenuationDistance: 6, specularIntensity: 1, envMapIntensity: 1.5 });
  const block = solid(new RoundedBoxGeometry(5.9, 4.9, 3.6, 10, 0.62), frost); block.position.set(0, -1.45, 0); block.castShadow = true; g.add(block);
  const chip = new MeshPhysicalMaterial({ color: '#f4feff', roughness: 0.12, clearcoat: 1, emissive: '#bdefff', emissiveIntensity: 0.25, envMapIntensity: 1.2 });
  ([[-1.9, 1.75, 0.5, 0.5, 0.4], [2.3, 1.7, 0.6, 0.42, 1.1], [-2.9, 3.0, 0.2, 0.34, 2], [2.9, 3.0, 0.3, 0.3, 0.7], [1.9, 0.95, 1.5, 0.36, 2.3], [-1.0, 1.05, 1.7, 0.3, 1.5]] as number[][]).forEach(([x, y, z, k, r]) => {
    const c = puff(roundedPoly([[-k, -k * 0.7], [k * 0.9, -k * 0.5], [k * 0.2, k]], k * 0.1), k * 0.16, k * 0.7, chip); c.position.set(x, y, z); c.rotation.set(r, r * 1.7, r); c.castShadow = false; g.add(c);
  });
  const crack = new MeshBasicMaterial({ color: '#ffffff' });
  for (const pts of [[[0.1, 1.0], [-0.35, 0.35], [0.05, -0.1], [-0.4, -0.75]], [[-0.35, 0.35], [-1.0, 0.1], [-1.35, -0.4]], [[0.6, 1.0], [1.2, 0.35], [1.05, -0.2], [1.75, -0.6]]]) {
    const m = new Mesh(new TubeGeometry(new CatmullRomCurve3(pts.map(([x, y]) => new Vector3(x, y, 1.83)), false, 'catmullrom', 0.01), 60, 0.045, 8), crack); g.add(m);
  }
  g.rotation.set(0.2, -0.36, 0.05); g.position.set(0.02, 0.0, 0); g.scale.setScalar(1.02);
  s.add(g);
  s.ground(-3.2, '#04509c', 0.34);
  return s;
}

/** 8. A candy-coloured spiral that finds its way out. */
function spiral(): Studio {
  const s = new Studio(glow('#4b1d8c', '#180634', 0.48, 0.5, 0), { sun: 2.5 });
  const pts: Vector2[] = [], turns = 1.72, r0 = 0.72, r1 = 3.5;
  for (let i = 0; i <= 260; i++) { const t = i / 260, a = 1.35 + t * turns * Math.PI * 2, r = r0 + (r1 - r0) * t; pts.push(new Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
  const e = pts[pts.length - 1], d = e.clone().sub(pts[pts.length - 2]).normalize();
  for (let i = 1; i <= 19; i++) pts.push(e.clone().addScaledVector(d, i * 0.12));
  const end = pts[pts.length - 1];
  const m = paintOf({ color: '#ffffff', rough: 0.26, glow: 0 }); m.vertexColors = true;
  const a = arrow(pts, 0.78, [2.5, 1.95], m, 0.4), pos = a.geometry.attributes.position, col = new Float32Array(pos.count * 3);
  const stops = ['#7a3cff', '#d42bd0', '#ff2e6e', '#ff6a1a', '#ffb800', '#ffd91a'].map((c) => new Color(c)), k = new Color();
  for (let i = 0; i < pos.count; i++) {
    let best = 1e9, at = 0;
    const vx = pos.getX(i) - end.x, vy = pos.getY(i) - end.y, ahead = vx * d.x + vy * d.y, aside = Math.abs(vy * d.x - vx * d.y), head = ahead > -0.05 && ahead < 3 && aside < 2.1 - ahead * 0.55;
    for (let j = 0; j < pts.length; j += 2) { const q = (pts[j].x - pos.getX(i)) ** 2 + (pts[j].y - pos.getY(i)) ** 2; if (q < best) { best = q; at = j; } }
    const f = Math.min(0.999, head ? 1 : (at / pts.length) * 1.02) * (stops.length - 1); k.copy(stops[Math.floor(f)]).lerp(stops[Math.ceil(f)], f % 1); k.toArray(col, i * 3);
  }
  a.geometry.setAttribute('color', new BufferAttribute(col, 3));
  a.rotation.set(-0.16, -0.2, 0.5); a.position.set(-0.42, -0.95, 0.2); a.scale.setScalar(0.92);
  s.add(a);
  s.ground(-1.4, '#08001a', 0.55);
  return s;
}

/** 9. A padlock whose shackle has turned into an arrow. */
function lock(): Studio {
  const s = new Studio(glow('#59f0b0', '#00a37a', 0.5, 0.4, 12, 'rgba(255,255,255,.14)'), { sun: 2.4 });
  const g = new Group();
  const body = solid(new RoundedBoxGeometry(5.5, 4.5, 2.5, 14, 1.0), paintOf({ color: '#ffbe00', rough: 0.28, glow: 0.12 })); body.position.y = -1.95; g.add(body);
  const hook = arrow(bend([[-1.55, -0.3], [-1.55, 3.15], [1.35, 3.15], [1.35, 2.3]].slice(0, 2).concat([[1.6, 2.35]]) as P[], 1.45), 0.62, [2.15, 1.6], { color: '#ff3566', glow: 0.18 }, 0.5);
  hook.geometry.dispose();
  hook.geometry = arrow(bend([[-1.5, -0.6], [-1.5, 2.45], [1.15, 2.45]], 1.5), 0.74, [2.5, 1.9], { color: '#ff3566' }, 0.5).geometry;
  hook.position.z = -0.1; g.add(hook);
  const ink = paintOf({ color: '#6b2a00', rough: 0.5, glow: 0 });
  const hole = new Shape(); hole.absarc(0, 0.3, 0.52, -0.9, Math.PI + 0.9, false); hole.lineTo(-0.5, -1.05); hole.lineTo(0.5, -1.05); hole.closePath();
  const k = puff(hole, 0.1, 0.06, ink); k.position.set(0, -1.75, 1.2); g.add(k);
  g.rotation.set(0.05, -0.32, 0.1); g.position.set(-0.22, 0.0, 0); g.scale.setScalar(1.0);
  s.add(g);
  s.ground(-2.6, '#00573f', 0.4);
  return s;
}

/** 10. Flat poster style: three stripes become one arrow. */
function stripes(): Studio {
  return new Studio(paint((g, n) => {
    const k = n / 100; g.fillStyle = '#073b44'; g.fillRect(0, 0, n, n); g.scale(k, k);
    const w = 13.5, x = 54, y = 73;
    g.lineWidth = w + 0.3; g.lineJoin = 'round';
    ['#ff3f6c', '#ff8f1f', '#ffd23a'].forEach((c, i) => {
      const o = (i - 1) * w, r = 9 + (i + 0.5) * w;
      g.strokeStyle = c; g.beginPath(); g.moveTo(-5, y + o); g.lineTo(x + o - r, y + o); g.arcTo(x + o, y + o, x + o, y + o - r, r); g.lineTo(x + o, 42); g.stroke();
    });
    g.fillStyle = g.strokeStyle = '#fff6df'; g.lineWidth = 8; g.beginPath(); g.moveTo(x, 12); g.lineTo(x + 34, 44); g.lineTo(x - 34, 44); g.closePath(); g.fill(); g.stroke();
  }));
}

const make = [buddy, cube, letter, kite, burst, crowd, ice, spiral, lock, stripes];
const studio = make[Number(new URLSearchParams(location.search).get('n') ?? 1) - 1]();
studio.shoot(make[9] === make[Number(new URLSearchParams(location.search).get('n')) - 1] ? 1 : 72);
Object.assign(window, { ready: true, studio });
