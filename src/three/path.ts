import { Vector3 } from 'three';
import type { Topology, V3 } from '../core/topology';

/** Height of the arrow's centre line above the board, and the tube radius, in cells. */
export const LIFT = 0.25;
export const RADIUS = 0.22;
const BEND = 0.4;
const STEP = 0.05;

/**
 * A smooth track through 3D space, sampled at even spacing. Arrows are drawn as a span of
 * their track, so sliding along it makes the whole body follow the head like a snake.
 */
export class Track {
  length = 0;
  private count = 0;
  private data = new Float32Array(0); // px py pz nx ny nz tx ty tz

  /** `points[i]` to `points[i+1]` is a straight run whose "up" is `ups[i]`. */
  constructor(points: Vector3[], ups: Vector3[], flight = 0) {
    const raw: number[] = [];
    const push = (p: Vector3, n: Vector3) => raw.push(p.x, p.y, p.z, n.x, n.y, n.z);
    const d1 = new Vector3(), d2 = new Vector3(), p = new Vector3(), n = new Vector3();
    push(points[0], ups[0]);
    for (let i = 1; i < points.length - 1; i++) {
      d1.subVectors(points[i], points[i - 1]);
      d2.subVectors(points[i + 1], points[i]);
      const r = Math.min(BEND, d1.length() * 0.5, d2.length() * 0.5);
      d1.normalize();
      d2.normalize();
      if (d1.dot(d2) > 0.999) continue;
      for (let k = 0; k <= 8; k++) {
        const a = (k / 8) * (Math.PI / 2);
        p.copy(points[i]).addScaledVector(d1, -r).addScaledVector(d2, r);
        p.addScaledVector(d2, -r * Math.cos(a)).addScaledVector(d1, r * Math.sin(a));
        n.copy(ups[i - 1]).lerp(ups[i], k / 8).normalize();
        push(p, n);
      }
    }
    const last = points[points.length - 1];
    const lastUp = ups[ups.length - 1];
    push(last, lastUp);

    if (flight > 0) {
      // Past the rim the arrow lifts off and swings away on a gentle curve.
      const dir = d1.subVectors(last, points[points.length - 2]).normalize().clone();
      const up = lastUp.clone();
      const side = new Vector3().crossVectors(up, dir);
      const pos = last.clone();
      const heading = new Vector3();
      const ds = 0.12;
      for (let s = 0; s < flight; s += ds) {
        const t = Math.min(1, Math.max(0, (s - 0.8) / 7));
        const rise = 0.5 * t * t * (3 - 2 * t);
        const sway = Math.sin(s * 0.55) * 0.32 * t;
        heading.copy(dir).addScaledVector(up, rise).addScaledVector(side, sway).normalize();
        pos.addScaledVector(heading, ds);
        n.copy(up).addScaledVector(heading, -up.dot(heading)).normalize();
        push(pos, n);
      }
    }
    this.resample(raw);
  }

  private resample(raw: number[]): void {
    const m = raw.length / 6;
    const arc = new Float32Array(m);
    for (let i = 1; i < m; i++) {
      const a = (i - 1) * 6, b = i * 6;
      arc[i] = arc[i - 1] + Math.hypot(raw[b] - raw[a], raw[b + 1] - raw[a + 1], raw[b + 2] - raw[a + 2]);
    }
    this.length = arc[m - 1];
    this.count = Math.max(2, Math.ceil(this.length / STEP) + 1);
    this.data = new Float32Array(this.count * 9);
    let k = 0;
    for (let i = 0; i < this.count; i++) {
      const s = (i / (this.count - 1)) * this.length;
      while (k < m - 2 && arc[k + 1] < s) k++;
      const span = arc[k + 1] - arc[k] || 1;
      const f = Math.min(1, Math.max(0, (s - arc[k]) / span));
      for (let j = 0; j < 6; j++) this.data[i * 9 + j] = raw[k * 6 + j] * (1 - f) + raw[(k + 1) * 6 + j] * f;
    }
    const d = this.data;
    for (let i = 0; i < this.count; i++) {
      const a = Math.max(0, i - 1) * 9, b = Math.min(this.count - 1, i + 1) * 9;
      const x = d[b] - d[a], y = d[b + 1] - d[a + 1], z = d[b + 2] - d[a + 2];
      const l = Math.hypot(x, y, z) || 1;
      d[i * 9 + 6] = x / l;
      d[i * 9 + 7] = y / l;
      d[i * 9 + 8] = z / l;
    }
  }

  /** Position, up and heading at distance `s`; runs straight on beyond either end. */
  at(s: number, pos: Vector3, up: Vector3, dir: Vector3): void {
    const d = this.data;
    const clamped = Math.min(this.length, Math.max(0, s));
    const x = (clamped / this.length) * (this.count - 1);
    const i = Math.min(this.count - 2, Math.floor(x));
    const f = x - i;
    const a = i * 9, b = a + 9;
    pos.set(d[a] + (d[b] - d[a]) * f, d[a + 1] + (d[b + 1] - d[a + 1]) * f, d[a + 2] + (d[b + 2] - d[a + 2]) * f);
    up.set(d[a + 3] + (d[b + 3] - d[a + 3]) * f, d[a + 4] + (d[b + 4] - d[a + 4]) * f, d[a + 5] + (d[b + 5] - d[a + 5]) * f).normalize();
    dir.set(d[a + 6] + (d[b + 6] - d[a + 6]) * f, d[a + 7] + (d[b + 7] - d[a + 7]) * f, d[a + 8] + (d[b + 8] - d[a + 8]) * f).normalize();
    if (s !== clamped) pos.addScaledVector(dir, s - clamped);
  }
}

const vec = (v: V3) => new Vector3(v[0], v[1], v[2]);

/** Waypoints through a list of cells, lifted off the surface and carried over cuboid edges. */
export function waypoints(topo: Topology, cells: number[]): { points: Vector3[]; ups: Vector3[] } {
  const points: Vector3[] = [];
  const ups: Vector3[] = [];
  cells.forEach((id, i) => {
    const c = topo.cells[id];
    const n = vec(c.normal);
    const p = vec(c.pos).addScaledVector(n, LIFT);
    if (i > 0) {
      const prev = topo.cells[cells[i - 1]];
      const pn = vec(prev.normal);
      ups.push(pn);
      if (prev.face !== c.face) {
        points.push(vec(prev.pos).addScaledVector(n, 0.5 + LIFT).addScaledVector(pn, LIFT));
        ups.push(n);
      }
    }
    points.push(p);
  });
  return { points, ups };
}
