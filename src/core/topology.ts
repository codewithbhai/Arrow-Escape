import type { Mask } from './shapes';

export type V3 = readonly [number, number, number];
/** Direction index on a face: 0 = +u, 1 = +v, 2 = -u, 3 = -v. */
export type Dir = 0 | 1 | 2 | 3;
export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;

/** A turn tile is a diagonal bumper: 0 is "/", 1 is "\". */
export type TurnTile = 0 | 1;
const TURN: Record<TurnTile, [Dir, Dir, Dir, Dir]> = {
  0: [1, 0, 3, 2],
  1: [3, 2, 1, 0],
};

export interface Cell {
  id: number;
  face: number;
  pos: V3;
  normal: V3;
}

export interface RayStep {
  /** Cell passed over, or -1 where the ray crosses a gap in the board. */
  cell: number;
  pos: V3;
}

export interface Ray {
  steps: RayStep[];
  /** Direction of travel once the ray leaves the board. */
  exit: V3;
  /** True when turn tiles send the ray round in circles. */
  loops: boolean;
}

export interface Topology {
  kind: 'flat' | 'cuboid';
  size: V3;
  cells: Cell[];
  /** Unit vectors for the four directions of each face. */
  dirs: V3[][];
  tiles: Map<number, TurnTile>;
  mask: Mask | null;
  /** Neighbouring cell, following the surface round an edge on a cuboid. */
  step(cell: number, dir: Dir): { cell: number; dir: Dir } | null;
  /** Everything in front of a head at `cell` pointing `dir`, up to the edge of its face. */
  ray(cell: number, dir: Dir): Ray;
  /** Distance to the nearest rim, used to fill boards from the inside out. */
  depth(cell: number): number;
}

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]];
const same = (a: V3, b: V3) =>
  Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-6;
const keyOf = (p: V3) => `${Math.round(p[0] * 4)},${Math.round(p[1] * 4)},${Math.round(p[2] * 4)}`;

export function flatTopology(mask: Mask, tiles = new Map<number, TurnTile>()): Topology {
  const { w, h, on } = mask;
  const cells: Cell[] = [];
  const idAt = new Int32Array(w * h).fill(-1);
  const posAt = (c: number, r: number): V3 => [c - (w - 1) / 2, (h - 1) / 2 - r, 0];
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (!on[r * w + c]) continue;
      idAt[r * w + c] = cells.length;
      cells.push({ id: cells.length, face: 0, pos: posAt(c, r), normal: [0, 0, 1] });
    }
  }
  const dirs: V3[][] = [[[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]]];
  const dc = [1, 0, -1, 0];
  const dr = [0, -1, 0, 1];
  const col = (id: number) => Math.round(cells[id].pos[0] + (w - 1) / 2);
  const row = (id: number) => Math.round((h - 1) / 2 - cells[id].pos[1]);
  const lookup = (c: number, r: number) => (c < 0 || r < 0 || c >= w || r >= h ? -1 : idAt[r * w + c]);

  return {
    kind: 'flat',
    size: [w, h, 0],
    cells,
    dirs,
    tiles,
    mask,
    step(cell, dir) {
      const next = lookup(col(cell) + dc[dir], row(cell) + dr[dir]);
      return next < 0 ? null : { cell: next, dir };
    },
    ray(cell, dir) {
      const steps: RayStep[] = [];
      let c = col(cell), r = row(cell), d = dir;
      for (let guard = 0; guard < (w + h) * 8; guard++) {
        c += dc[d];
        r += dr[d];
        if (c < 0 || r < 0 || c >= w || r >= h) return { steps, exit: dirs[0][d], loops: false };
        const id = lookup(c, r);
        steps.push({ cell: id, pos: posAt(c, r) });
        const tile = id >= 0 ? tiles.get(id) : undefined;
        if (tile !== undefined) d = TURN[tile][d];
      }
      return { steps, exit: dirs[0][d], loops: true };
    },
    depth(cell) {
      const c = col(cell), r = row(cell);
      for (let k = 1; ; k++) {
        for (let d = 0; d < 4; d++) if (lookup(c + dc[d] * k, r + dr[d] * k) < 0) return k;
      }
    },
  };
}

export function cuboidTopology(a: number, b: number, c: number): Topology {
  const size: V3 = [a, b, c];
  const faces: { n: V3; u: V3; v: V3 }[] = [
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  ];
  const along = (v: V3) => Math.abs(v[0]) * a + Math.abs(v[1]) * b + Math.abs(v[2]) * c;
  const cells: Cell[] = [];
  const byPos = new Map<string, number>();
  faces.forEach((f, face) => {
    const nu = along(f.u), nv = along(f.v), half = along(f.n) / 2;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        let pos: V3 = [f.n[0] * half, f.n[1] * half, f.n[2] * half];
        pos = add(add(pos, f.u, i - (nu - 1) / 2), f.v, j - (nv - 1) / 2);
        byPos.set(keyOf(pos), cells.length);
        cells.push({ id: cells.length, face, pos, normal: f.n });
      }
    }
  });
  const dirs: V3[][] = faces.map((f) => [f.u, f.v, neg(f.u), neg(f.v)]);

  const onFace = (cell: number, dir: Dir) => {
    const from = cells[cell];
    const id = byPos.get(keyOf(add(from.pos, dirs[from.face][dir])));
    return id !== undefined && cells[id].face === from.face ? id : -1;
  };

  return {
    kind: 'cuboid',
    size,
    cells,
    dirs,
    tiles: new Map(),
    mask: null,
    step(cell, dir) {
      const next = onFace(cell, dir);
      if (next >= 0) return { cell: next, dir };
      const from = cells[cell];
      const d = dirs[from.face][dir];
      const id = byPos.get(keyOf(add(add(from.pos, d, 0.5), from.normal, -0.5)));
      if (id === undefined) return null;
      const heading = neg(from.normal);
      const nd = dirs[cells[id].face].findIndex((v) => same(v, heading));
      return { cell: id, dir: nd as Dir };
    },
    ray(cell, dir) {
      const steps: RayStep[] = [];
      let at = cell;
      for (;;) {
        at = onFace(at, dir);
        if (at < 0) return { steps, exit: dirs[cells[cell].face][dir], loops: false };
        steps.push({ cell: at, pos: cells[at].pos });
      }
    },
    depth(cell) {
      let best = Infinity;
      for (let d = 0; d < 4; d++) {
        let k = 1, at = cell;
        while ((at = onFace(at, d as Dir)) >= 0) k++;
        best = Math.min(best, k);
      }
      return best;
    },
  };
}
