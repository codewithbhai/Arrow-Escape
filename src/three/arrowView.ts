import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, ExtrudeGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Shape, Vector3,
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArrowSpec } from '../core/generator';
import type { Ray, Topology } from '../core/topology';
import type { Skin } from '../data/skins';
import { arrowMaterial, shared, type ArrowUniforms } from './arrowMaterial';
import { LIFT, RADIUS, Track, waypoints } from './path';

const ROUND = 12;
const CAPS = 5;
const PER_CELL = 9;

let headGeometry: BufferGeometry | null = null;

/** Rounded, bevelled arrowhead lying flat: +x is forward, +z is up from the board. */
function headGeo(): BufferGeometry {
  if (headGeometry) return headGeometry;
  const tip = 0.42, back = -0.22, half = 0.36, notch = -0.14;
  const corners: [number, number, number][] = [[tip, 0, 0.1], [back, half, 0.1], [notch, 0, 0.12], [back, -half, 0.1]];
  const shape = new Shape();
  corners.forEach(([x, y, r], i) => {
    const [px, py] = corners[(i + 3) % 4];
    const [nx, ny] = corners[(i + 1) % 4];
    const a = Math.hypot(px - x, py - y), b = Math.hypot(nx - x, ny - y);
    const sx = x + ((px - x) / a) * r, sy = y + ((py - y) / a) * r;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
    shape.quadraticCurveTo(x, y, x + ((nx - x) / b) * r, y + ((ny - y) / b) * r);
  });
  shape.closePath();
  const raw = new ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.075, bevelOffset: -0.03, bevelSegments: 5, curveSegments: 6 });
  raw.translate(0, 0, -0.08);
  const geo = toCreasedNormals(raw, 0.7);
  const n = geo.attributes.position.count;
  const up = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) up[i * 3 + 2] = 1;
  geo.setAttribute('aUp', new BufferAttribute(up, 3));
  geo.setAttribute('aAlong', new BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aRound', new BufferAttribute(new Float32Array(n), 1));
  headGeometry = geo;
  return geo;
}

type Motion =
  | { type: 'idle' }
  | { type: 'hidden' }
  | { type: 'enter'; t: number; wait: number; time: number }
  | { type: 'escape'; s: number; v: number; rim: number; end: number; leftRim: boolean }
  | { type: 'bump'; t: number; reach: number; hit: boolean };

export interface ArrowEvents {
  onRim?(arrow: ArrowView, pos: Vector3): void;
  onHit?(arrow: ArrowView): void;
  onGone?(arrow: ArrowView): void;
}

const P = new Vector3(), U = new Vector3(), D = new Vector3(), B = new Vector3(), M = new Matrix4();

export class ArrowView {
  readonly group = new Group();
  readonly uniforms: ArrowUniforms;
  readonly length: number;
  motion: Motion = { type: 'idle' };
  private track: Track;
  private readonly body: Mesh;
  private readonly head: Mesh;
  private readonly tailHead: Mesh | null = null;
  private readonly offsets: Float32Array;
  private readonly radii: Float32Array;
  private readonly rings: number;
  private readonly mat: MeshStandardMaterial;
  private shell: Mesh | null = null;
  private flash = 0;
  private press = 0;
  private pressGoal = 0;
  private reversed = false;
  private wiggle = 0;
  private glowGoal = 0;

  constructor(
    readonly spec: ArrowSpec,
    private readonly topo: Topology,
    skin: Skin,
    readonly color: string,
    rich: boolean,
    /** Thickness multiplier; the logo uses a chunkier arrow than the game. */
    private readonly girth = 1,
  ) {
    const { points, ups } = waypoints(topo, spec.cells);
    this.track = new Track(points, ups);
    this.length = this.track.length;
    const { mat, uniforms } = arrowMaterial(skin, color, rich);
    this.mat = mat;
    this.uniforms = uniforms;

    const spans = Math.max(4, Math.ceil(this.length * PER_CELL));
    this.rings = CAPS + spans;
    this.offsets = new Float32Array(this.rings);
    this.radii = new Float32Array(this.rings);
    for (let i = 0; i < this.rings; i++) {
      if (i < CAPS) {
        const a = (i / CAPS) * (Math.PI / 2);
        this.offsets[i] = -RADIUS * girth * Math.cos(a);
        this.radii[i] = Math.max(0.002, RADIUS * girth * Math.sin(a));
      } else {
        this.offsets[i] = (i - CAPS) / (spans - 1);
        this.radii[i] = RADIUS * girth;
      }
    }

    const geo = new BufferGeometry();
    const verts = this.rings * (ROUND + 1);
    for (const [name, size] of [['position', 3], ['normal', 3], ['aUp', 3], ['aAlong', 1], ['aRound', 1]] as const) {
      const attr = new BufferAttribute(new Float32Array(verts * size), size);
      attr.setUsage(DynamicDrawUsage);
      geo.setAttribute(name, attr);
    }
    const index: number[] = [];
    for (let i = 0; i < this.rings - 1; i++) {
      for (let j = 0; j < ROUND; j++) {
        const a = i * (ROUND + 1) + j, b = a + ROUND + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    geo.setIndex(index);
    this.body = new Mesh(geo, mat);
    this.head = new Mesh(headGeo(), mat);
    for (const m of [this.body, this.head]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.head.matrixAutoUpdate = false;
    if (spec.kind === 'two') {
      this.tailHead = new Mesh(headGeo(), mat);
      this.tailHead.castShadow = true;
      this.tailHead.matrixAutoUpdate = false;
      this.tailHead.frustumCulled = false;
      this.group.add(this.tailHead);
    }
    this.span(0, this.length);
  }

  /** Attach a frosted shell that hides the arrow's shine until it thaws. */
  setShell(mat: MeshStandardMaterial): void {
    const src = this.body.geometry;
    const geo = src.clone();
    const pos = geo.attributes.position as BufferAttribute;
    const nor = geo.attributes.normal as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const k = 0.13 + 0.05 * Math.sin(i * 12.9898);
      pos.setXYZ(i, pos.getX(i) + nor.getX(i) * k, pos.getY(i) + nor.getY(i) * k, pos.getZ(i) + nor.getZ(i) * k);
    }
    this.shell = new Mesh(geo, mat);
    this.shell.frustumCulled = false;
    this.group.add(this.shell);
  }

  dropShell(): boolean {
    if (!this.shell) return false;
    this.group.remove(this.shell);
    this.shell.geometry.dispose();
    this.shell = null;
    return true;
  }

  /** Middle and head positions in board space, for badges and effects. */
  point(fraction: number, lift = 0): Vector3 {
    this.track.at(this.length * fraction, P, U, D);
    return P.clone().addScaledVector(U, lift);
  }
  upAt(fraction: number): Vector3 {
    this.track.at(this.length * fraction, P, U, D);
    return U.clone();
  }

  get moving(): boolean {
    return this.motion.type !== 'idle' && this.motion.type !== 'hidden';
  }

  hide(): void {
    this.motion = { type: 'hidden' };
    this.group.visible = false;
  }

  enter(wait: number): void {
    this.motion = { type: 'enter', t: 0, wait, time: 0.35 + Math.min(0.5, this.length * 0.035) };
    this.group.visible = false;
  }

  settle(): void {
    this.motion = { type: 'idle' };
    this.group.visible = true;
    this.span(0, this.length);
  }

  /** Rebuild the track so it continues past the head along the way out. */
  private extend(ray: Ray, end: 'head' | 'tail', flight: number, steps = ray.steps.length): number {
    const cells = this.spec.cells.slice();
    if (end === 'tail') {
      cells.reverse();
      this.reversed = true;
    }
    const { points, ups } = waypoints(this.topo, cells);
    const up = new Vector3(...this.topo.cells[cells[cells.length - 1]].normal);
    for (const s of ray.steps.slice(0, steps)) {
      points.push(new Vector3(s.pos[0], s.pos[1], s.pos[2]).addScaledVector(up, LIFT));
      ups.push(up);
    }
    const last = points[points.length - 1].clone();
    const out = steps === ray.steps.length ? new Vector3(...ray.exit) : last.clone().sub(points[points.length - 2]).normalize();
    points.push(last.addScaledVector(out, 1));
    ups.push(up);
    this.track = new Track(points, ups, flight);
    return new Track(points, ups).length;
  }

  escape(ray: Ray, end: 'head' | 'tail'): void {
    const rim = this.extend(ray, end, this.length + 34);
    this.motion = { type: 'escape', s: 0, v: 5, rim, end: this.track.length - this.length, leftRim: false };
    this.pressGoal = 0;
  }

  bump(ray: Ray, end: 'head' | 'tail', gap: number): void {
    if (this.motion.type !== 'idle') return;
    this.extend(ray, end, 0, gap);
    this.motion = { type: 'bump', t: 0, reach: gap + 0.22, hit: false };
  }

  /** Freeze part-way out, for the logo. */
  poseAt(distance: number): void {
    this.motion = { type: 'idle' };
    this.span(distance, distance + this.length);
  }

  hold(on: boolean): void {
    this.pressGoal = on ? 1 : 0;
  }
  highlight(on: boolean): void {
    this.glowGoal = on ? 1 : 0;
  }
  alarm(): void {
    this.flash = 1;
    this.uniforms.uTint.value.set('#ff2a2a');
  }
  shiver(): void {
    this.wiggle = 1;
  }

  /** Returns true while the arrow's shadow is changing. */
  update(dt: number, time: number, events: ArrowEvents): boolean {
    let active = false;
    const m = this.motion;
    if (m.type === 'enter') {
      active = true;
      m.t += dt;
      const t = (m.t - m.wait) / m.time;
      if (t >= 1) this.settle();
      else if (t > 0) {
        this.group.visible = true;
        const e = 1 - (1 - t) ** 3;
        this.span(0, Math.max(0.25, this.length * e));
      }
    } else if (m.type === 'escape') {
      active = true;
      m.v = Math.min(46, m.v + dt * (26 + m.v * 3.2));
      m.s += m.v * dt;
      this.span(m.s, m.s + this.length);
      if (!m.leftRim && m.s + this.length > m.rim - 0.4) {
        m.leftRim = true;
        this.track.at(m.rim, P, U, D);
        events.onRim?.(this, P.clone());
      }
      if (m.s >= m.end) {
        this.hide();
        events.onGone?.(this);
      }
    } else if (m.type === 'bump') {
      active = true;
      m.t += dt;
      const out = 0.07 + m.reach * 0.035;
      let s: number;
      if (m.t < out) s = m.reach * (m.t / out) ** 1.6;
      else {
        if (!m.hit) {
          m.hit = true;
          events.onHit?.(this);
        }
        const k = m.t - out;
        s = m.reach * Math.exp(-k * 9) * Math.cos(k * 11);
        if (k > 0.55) s = 0;
      }
      this.span(s, s + this.length);
      if (m.t - out > 0.55) {
        // Put the original track back so a two-way arrow is ready to go either way again.
        const { points, ups } = waypoints(this.topo, this.spec.cells);
        this.track = new Track(points, ups);
        this.reversed = false;
        this.settle();
      }
    }

    this.press += (this.pressGoal - this.press) * Math.min(1, dt * 16);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.7);
    const pulse = this.glowGoal ? 0.3 + 0.25 * Math.sin(time * 6) : 0;
    if (this.flash <= 0 && (this.press > 0.01 || pulse)) this.uniforms.uTint.value.set('#ffffff');
    this.uniforms.uGlow.value = Math.max(this.flash * 0.75, this.press * 0.28, pulse);

    if (this.wiggle > 0) {
      active = true;
      this.wiggle = Math.max(0, this.wiggle - dt * 2.6);
      this.track.at(this.length / 2, P, U, D);
      B.crossVectors(U, D).multiplyScalar(Math.sin(this.wiggle * 26) * 0.07 * this.wiggle);
      this.group.position.copy(B);
    }
    if (this.group.visible) this.placeHeads();
    return active;
  }

  private headAt = 0;
  private tailAt = 0;

  private span(from: number, to: number): void {
    this.tailAt = from;
    this.headAt = to;
    const geo = this.body.geometry;
    const pos = geo.attributes.position.array as Float32Array;
    const nor = geo.attributes.normal.array as Float32Array;
    const ups = geo.attributes.aUp.array as Float32Array;
    const along = geo.attributes.aAlong.array as Float32Array;
    const round = geo.attributes.aRound.array as Float32Array;
    const len = to - from;
    let v = 0;
    for (let i = 0; i < this.rings; i++) {
      const s = i < CAPS ? from + this.offsets[i] : from + this.offsets[i] * len;
      this.track.at(s, P, U, D);
      B.crossVectors(U, D);
      const r = this.radii[i];
      const slope = i < CAPS ? Math.cos((i / CAPS) * (Math.PI / 2)) : 0;
      const flat = Math.sqrt(1 - slope * slope);
      for (let j = 0; j <= ROUND; j++, v++) {
        const a = (j / ROUND) * Math.PI * 2;
        const c = Math.cos(a), q = Math.sin(a);
        const nx = B.x * c + U.x * q, ny = B.y * c + U.y * q, nz = B.z * c + U.z * q;
        pos[v * 3] = P.x + nx * r;
        pos[v * 3 + 1] = P.y + ny * r;
        pos[v * 3 + 2] = P.z + nz * r;
        nor[v * 3] = nx * flat - D.x * slope;
        nor[v * 3 + 1] = ny * flat - D.y * slope;
        nor[v * 3 + 2] = nz * flat - D.z * slope;
        ups[v * 3] = U.x;
        ups[v * 3 + 1] = U.y;
        ups[v * 3 + 2] = U.z;
        along[v] = to - s;
        round[v] = j / ROUND;
      }
    }
    for (const name of ['position', 'normal', 'aUp', 'aAlong', 'aRound']) geo.attributes[name].needsUpdate = true;
    this.placeHeads();
  }

  private placeHeads(): void {
    const wave = (along: number) => {
      const t = Math.min(1, Math.max(0, (along + 0.6) / 1.8));
      return shared.uWave.value * Math.sin(along * 1.7 + shared.uTime.value * 2.6) * t * t * (3 - 2 * t);
    };
    const put = (mesh: Mesh, s: number, flip: boolean, along: number) => {
      this.track.at(s, P, U, D);
      if (flip) D.negate();
      B.crossVectors(U, D);
      P.addScaledVector(U, wave(along));
      M.makeBasis(D, B, U).setPosition(P);
      mesh.matrix.copy(M);
      if (this.girth !== 1) mesh.matrix.scale(B.setScalar(this.girth));
      mesh.matrixWorldNeedsUpdate = true;
    };
    put(this.head, this.headAt, false, 0);
    if (this.tailHead) put(this.tailHead, this.tailAt, true, this.headAt - this.tailAt);
  }

  get isReversed(): boolean {
    return this.reversed;
  }

  dispose(): void {
    this.body.geometry.dispose();
    this.shell?.geometry.dispose();
    this.mat.dispose();
  }
}
