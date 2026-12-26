import {
  BufferGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path as Hole, Shape, ShapeGeometry, Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Mask } from '../core/shapes';
import type { Topology } from '../core/topology';
import type { Theme } from '../data/themes';

type Loop = Vector2[];

/** Trace the rim of a cell mask. Loops run with the board on their left. */
function traceLoops(mask: Mask): Loop[] {
  const { w, h, on } = mask;
  const at = (c: number, r: number) => c >= 0 && r >= 0 && c < w && r < h && on[r * w + c];
  const next = new Map<string, [number, number]>();
  const edge = (x1: number, y1: number, x2: number, y2: number) => next.set(`${x1},${y1}`, [x2, y2]);
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (!at(c, r)) continue;
      const x = c, y = h - r; // top-left corner with y pointing up
      if (!at(c, r + 1)) edge(x, y - 1, x + 1, y - 1);
      if (!at(c + 1, r)) edge(x + 1, y - 1, x + 1, y);
      if (!at(c, r - 1)) edge(x + 1, y, x, y);
      if (!at(c - 1, r)) edge(x, y, x, y - 1);
    }
  }
  const loops: Loop[] = [];
  while (next.size) {
    const start = next.keys().next().value as string;
    const pts: Loop = [];
    let key = start;
    do {
      const [x, y] = key.split(',').map(Number);
      pts.push(new Vector2(x - w / 2, y - h / 2));
      const to = next.get(key)!;
      next.delete(key);
      key = `${to[0]},${to[1]}`;
    } while (key !== start && next.has(key));
    loops.push(pts.filter((p, i) => {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
      return Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > 1e-6;
    }));
  }
  return loops;
}

const area = (l: Loop) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

/** Push a loop outwards by `grow` and round its corners. */
function drawLoop(target: Shape | Hole, loop: Loop, grow: number, radius: number): void {
  const n = loop.length;
  const dir = loop.map((p, i) => loop[(i + 1) % n].clone().sub(p).normalize());
  const moved = loop.map((p, i) => {
    const a = dir[(i + n - 1) % n], b = dir[i];
    return new Vector2(p.x + (a.y + b.y) * grow, p.y - (a.x + b.x) * grow);
  });
  moved.forEach((p, i) => {
    const a = moved[(i + n - 1) % n], b = moved[(i + 1) % n];
    const r = Math.min(radius, p.distanceTo(a) * 0.48, p.distanceTo(b) * 0.48);
    const s = p.clone().lerp(a, r / p.distanceTo(a));
    const e = p.clone().lerp(b, r / p.distanceTo(b));
    if (i === 0) target.moveTo(s.x, s.y);
    else target.lineTo(s.x, s.y);
    target.quadraticCurveTo(p.x, p.y, e.x, e.y);
  });
  target.closePath();
}

function outline(loops: Loop[], grow: number, radius: number): Shape[] {
  const outer = loops.filter((l) => area(l) > 0);
  const inner = loops.filter((l) => area(l) < 0);
  return outer.map((l, i) => {
    const shape = new Shape();
    drawLoop(shape, l, grow, radius);
    if (i === 0) for (const h of inner) {
      const hole = new Hole();
      drawLoop(hole, h, grow, radius);
      shape.holes.push(hole);
    }
    return shape;
  });
}

/** The floating board: a lacquered top on a contrasting base, with a thin metal inlay. */
export function buildSlab(topo: Topology, theme: Theme): { group: Group; dispose(): void } {
  const group = new Group();
  const geos: BufferGeometry[] = [];
  const top = new MeshStandardMaterial({ color: theme.slab, roughness: 0.6, metalness: 0, envMapIntensity: 0.16 });
  const under = new MeshStandardMaterial({ color: theme.under, roughness: 0.45, envMapIntensity: 0.3 });
  const inlay = new MeshStandardMaterial({ color: theme.inlay, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.1 });
  const add = (geo: BufferGeometry, mat: MeshStandardMaterial) => {
    const mesh = new Mesh(geo, mat);
    mesh.receiveShadow = true;
    geos.push(geo);
    group.add(mesh);
    return mesh;
  };

  if (topo.kind === 'cuboid') {
    const [a, b, c] = topo.size;
    add(new RoundedBoxGeometry(a, b, c, 5, 0.2), top);
    // A line of inlay just inside each face.
    const seen = new Set<number>();
    for (const cell of topo.cells) {
      if (seen.has(cell.face)) continue;
      seen.add(cell.face);
      const [u, v] = topo.dirs[cell.face];
      const dim = (d: readonly number[]) => Math.abs(d[0]) * a + Math.abs(d[1]) * b + Math.abs(d[2]) * c;
      const w = dim(u) / 2 - 0.07, h = dim(v) / 2 - 0.07;
      const loop = [new Vector2(-w, -h), new Vector2(w, -h), new Vector2(w, h), new Vector2(-w, h)];
      const ring = new Shape();
      drawLoop(ring, loop, 0, 0.16);
      const hole = new Hole();
      drawLoop(hole, loop, -0.045, 0.13);
      ring.holes.push(hole);
      const mesh = add(new ShapeGeometry(ring, 6), inlay);
      const n = cell.normal;
      mesh.matrixAutoUpdate = false;
      const half = dim(n) / 2 + 0.004;
      mesh.matrix.set(
        u[0], v[0], n[0], n[0] * half,
        u[1], v[1], n[1], n[1] * half,
        u[2], v[2], n[2], n[2] * half,
        0, 0, 0, 1,
      );
    }
  } else {
    const loops = traceLoops(topo.mask!);
    const topGeo = new ExtrudeGeometry(outline(loops, 0.2, 0.62), { depth: 0.42, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelOffset: -0.02, bevelSegments: 4, curveSegments: 7 });
    topGeo.translate(0, 0, -0.52);
    add(topGeo, top);
    const lowGeo = new ExtrudeGeometry(outline(loops, 0.34, 0.74), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelOffset: -0.02, bevelSegments: 4, curveSegments: 7 });
    lowGeo.translate(0, 0, -1.06);
    add(lowGeo, under);
    const rings = outline(loops, 0.17, 0.58);
    rings.forEach((ring, i) => {
      const outer = loops.filter((l) => area(l) > 0)[i];
      const cut = new Hole();
      drawLoop(cut, outer, 0.115, 0.54);
      ring.holes.length = 0;
      ring.holes.push(cut);
      add(new ShapeGeometry(ring, 7), inlay).position.z = 0.004;
    });
    for (const l of loops.filter((x) => area(x) < 0)) {
      const wide = new Shape();
      drawLoop(wide, l.slice().reverse(), -0.115, 0.5);
      const cut = new Hole();
      drawLoop(cut, l.slice().reverse(), -0.17, 0.46);
      wide.holes.push(cut);
      add(new ShapeGeometry(wide, 7), inlay).position.z = 0.004;
    }
  }
  return {
    group,
    dispose() {
      geos.forEach((g) => g.dispose());
      top.dispose();
      under.dispose();
      inlay.dispose();
    },
  };
}
