import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import type { ArrowSpec } from '../core/generator';
import type { Ray, Topology } from '../core/topology';
import type { FormId } from '../data/forms';
import type { Skin } from '../data/skins';
import { arrowMaterial, shared, type ArrowUniforms } from './arrowMaterial';
import { extraMaterial, headOf, shapeOf, shutOf, tailOf, type FormShape, type Head, type Part } from './forms';
import { LIFT, Track, waypoints } from './path';

/** A head (or tail piece) that rides on the track; its jaw and tongue move on their own. */
interface Rider { at: Object3D; jaw: Object3D | null; gape: number; tongue: Object3D | null; shut: Object3D | null; mouth: Object3D }

type Motion =
  | { type: 'idle' }
  | { type: 'hidden' }
  | { type: 'enter'; t: number; wait: number; time: number }
  | { type: 'escape'; s: number; v: number; rim: number; end: number; leftRim: boolean }
  | { type: 'bump'; t: number; reach: number; hit: boolean; bites: boolean };

export interface ArrowEvents {
  onRim?(arrow: ArrowView, pos: Vector3): void;
  onHit?(arrow: ArrowView): void;
  onGone?(arrow: ArrowView): void;
  /** Called now and then along the way out, at the tail, for trails. */
  onTrail?(arrow: ArrowView, pos: Vector3): void;
}

const STILL = { side: 0, rise: 0, turn: 0 };
const BEND_AT = { side: 0, rise: 0, turn: 0 };
const P = new Vector3(), U = new Vector3(), D = new Vector3(), B = new Vector3(), M = new Matrix4();

export class ArrowView {
  readonly group = new Group();
  readonly uniforms: ArrowUniforms;
  readonly length: number;
  motion: Motion = { type: 'idle' };
  private track: Track;
  private readonly shape: FormShape;
  private readonly body: Mesh;
  private readonly head: Rider;
  private readonly tailHead: Rider | null = null;
  private readonly tail: Rider | null = null;
  /** Per ring: place along the body, half width, half height, crest, and how the surface leans. */
  private readonly rings: Float32Array;
  private readonly count: number;
  /** The unit cross-section: y, z and its normal. */
  private readonly outline: Float32Array;
  private open = 0;
  private trail = 0;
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
    readonly form: FormId = 'arrow',
  ) {
    const { points, ups } = waypoints(topo, spec.cells);
    this.track = new Track(points, ups);
    this.length = this.track.length;
    const shape = (this.shape = shapeOf(form));
    const { mat, uniforms } = arrowMaterial(skin, color, rich, shape.pattern);
    this.mat = mat;
    this.uniforms = uniforms;
    uniforms.uLen.value = this.length;
    uniforms.uPitch.value = shape.pitch(this.length) || 1;
    uniforms.uFloat.value = shape.wave;

    const both = spec.kind === 'two';
    const rings = shape.rings(this.length, both);
    this.count = rings.length;
    this.rings = new Float32Array(this.count * 6);
    rings.forEach((r, i) => {
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(this.count - 1, i + 1)];
      const run = (b.f - a.f) * this.length;
      const lean = Math.max(-4, Math.min(4, run > 1e-5 ? ((b.w - a.w) * girth) / run : 0));
      const k = Math.hypot(1, lean);
      this.rings.set([r.f, r.w * girth, r.t * girth, r.crest * girth, 1 / k, lean / k], i * 6);
    });
    const round = shape.round;
    this.outline = new Float32Array((round + 1) * 4);
    for (let j = 0; j <= round; j++) {
      const a = (j / round) * Math.PI * 2;
      const c = Math.cos(a), q = Math.sin(a), e = shape.square;
      const k = (Math.abs(c) ** e + Math.abs(q) ** e) ** (-1 / e);
      const nx = Math.sign(c) * Math.abs(c * k) ** (e - 1), ny = Math.sign(q) * Math.abs(q * k) ** (e - 1);
      const n = Math.hypot(nx, ny) || 1;
      this.outline.set([c * k, q * k, nx / n, ny / n], j * 4);
    }

    const geo = new BufferGeometry();
    const verts = this.count * (round + 1);
    for (const [name, size] of [['position', 3], ['normal', 3], ['aUp', 3], ['aAlong', 1], ['aRound', 1]] as const) {
      const attr = new BufferAttribute(new Float32Array(verts * size), size);
      attr.setUsage(DynamicDrawUsage);
      geo.setAttribute(name, attr);
    }
    const index: number[] = [];
    for (let i = 0; i < this.count - 1; i++) {
      for (let j = 0; j < round; j++) {
        const a = i * (round + 1) + j, b = a + round + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    geo.setIndex(index);
    this.body = this.mesh(geo, mat);
    this.body.receiveShadow = true;
    this.group.add(this.body);
    this.head = this.rider(headOf(form), shutOf(form));
    if (both) this.tailHead = this.rider(headOf(form), shutOf(form));
    else {
      const tail = tailOf(form);
      if (tail) this.tail = this.rider(tail);
    }
    this.span(0, this.length);
  }

  private mesh(geo: BufferGeometry, mat: MeshStandardMaterial): Mesh {
    const m = new Mesh(geo, mat);
    m.castShadow = true;
    m.frustumCulled = false;
    return m;
  }
  private rider(parts: Head, closed: Part | null = null): Rider {
    const at = new Object3D();
    at.matrixAutoUpdate = false;
    const wear = (to: Object3D, p: Part) => {
      if (p.skin) {
        const m = this.mesh(p.skin, this.mat);
        m.receiveShadow = true;
        to.add(m);
      }
      if (p.extra) { // eyes and teeth are too small for a shadow of their own
        const m = this.mesh(p.extra, extraMaterial);
        m.castShadow = false;
        to.add(m);
      }
    };
    const mouth = new Object3D();
    at.add(mouth);
    wear(mouth, parts);
    let shut: Object3D | null = null;
    if (closed) {
      shut = new Object3D();
      wear(shut, closed);
      at.add(shut);
    }
    let jaw: Object3D | null = null;
    if (parts.jaw) {
      // Turn about the hinge at the back of the mouth, not about the middle of the head.
      jaw = new Object3D();
      jaw.position.x = parts.jaw.hinge;
      const inner = new Object3D();
      inner.position.x = -parts.jaw.hinge;
      wear(inner, parts.jaw);
      jaw.add(inner);
      mouth.add(jaw);
    }
    let tongue: Object3D | null = null;
    if (parts.tongue) {
      tongue = this.mesh(parts.tongue, extraMaterial);
      tongue.castShadow = false;
      at.add(tongue);
    }
    this.group.add(at);
    return { at, jaw, gape: parts.jaw?.gape ?? 0, tongue, shut, mouth };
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
    this.trail = 0;
    this.pressGoal = 0;
  }

  bump(ray: Ray, end: 'head' | 'tail', gap: number): void {
    if (this.motion.type !== 'idle') return;
    this.extend(ray, end, 0, gap);
    const bites = this.head.jaw !== null;
    // A biter goes far enough for its mouth to close on whatever is in the way.
    this.motion = { type: 'bump', t: 0, reach: gap + (bites ? 0.36 : 0.22), hit: false, bites };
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
  /** Where the front of the head is right now. */
  nose(reach = 0.42): Vector3 {
    this.track.at(this.headAt + reach, P, U, D);
    return P.clone();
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
      if (events.onTrail && m.s < m.rim + 5 && m.s > this.trail) {
        this.trail = m.s + 0.7;
        this.track.at(m.s, P, U, D);
        events.onTrail(this, P.clone());
      }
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
      // Biters draw back with an open mouth, strike, and hang on for a moment before letting go.
      const wind = m.bites ? 0.17 : 0, hold = m.bites ? 0.2 : 0;
      const out = wind + 0.07 + m.reach * 0.035;
      let s: number;
      if (m.t < wind) {
        const k = m.t / wind;
        s = -0.16 * Math.sin((k * Math.PI) / 2);
        this.open = k;
      } else if (m.t < out) {
        const k = (m.t - wind) / (out - wind);
        s = -0.16 * (wind ? 1 - k : 0) + m.reach * k ** 1.6;
      } else {
        if (!m.hit) {
          m.hit = true;
          events.onHit?.(this);
        }
        const since = m.t - out;
        this.open = m.bites ? Math.max(0.12, 1 - since * 16) : 0;
        if (since < hold) s = m.reach + Math.sin(since * 70) * 0.03;
        else {
          const k = since - hold;
          s = m.reach * Math.exp(-k * 9) * Math.cos(k * 11);
          this.open = m.bites ? 0.12 + 0.5 * Math.sin(Math.min(1, k * 4) * Math.PI) : 0;
          if (k > 0.55) s = 0;
        }
      }
      this.span(s, s + this.length);
      if (m.t - out - hold > 0.55) {
        this.open = 0;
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

  /** Sideways and upward offset at a point of the way out, so the body winds along behind the head. */
  private bendAt(s: number): { side: number; rise: number; turn: number } {
    const past = s - this.length;
    if (past <= 0 || this.motion.type !== 'escape') return STILL;
    const t = Math.min(1, past / 1.6);
    const k = 2.5;
    BEND_AT.side = this.shape.sway * t * Math.sin(past * k);
    BEND_AT.turn = this.shape.sway * t * k * Math.cos(past * k);
    BEND_AT.rise = this.shape.hump * t * (0.5 - 0.5 * Math.cos(past * 4.4));
    return BEND_AT;
  }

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
    const { rings, outline } = this;
    const seg = this.shape.round;
    const moves = this.motion.type === 'escape' && (this.shape.sway > 0 || this.shape.hump > 0);
    let v = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 6;
      const s = from + rings[o] * (rings[o] < 0 ? this.length : len);
      this.track.at(s, P, U, D);
      B.crossVectors(U, D);
      if (moves) {
        const bend = this.bendAt(s);
        P.addScaledVector(B, bend.side).addScaledVector(U, bend.rise);
      }
      const w = rings[o + 1], h = rings[o + 2], crest = rings[o + 3], flat = rings[o + 4], lean = rings[o + 5];
      for (let j = 0; j <= seg; j++, v++) {
        const k = j * 4;
        const y = outline[k] * w, z = outline[k + 1] * h + (crest && outline[k + 1] > 0.97 ? crest : 0);
        const ny = outline[k + 2], nz = outline[k + 3];
        pos[v * 3] = P.x + B.x * y + U.x * z;
        pos[v * 3 + 1] = P.y + B.y * y + U.y * z;
        pos[v * 3 + 2] = P.z + B.z * y + U.z * z;
        nor[v * 3] = (B.x * ny + U.x * nz) * flat - D.x * lean;
        nor[v * 3 + 1] = (B.y * ny + U.y * nz) * flat - D.y * lean;
        nor[v * 3 + 2] = (B.z * ny + U.z * nz) * flat - D.z * lean;
        ups[v * 3] = U.x;
        ups[v * 3 + 1] = U.y;
        ups[v * 3 + 2] = U.z;
        along[v] = to - s;
        round[v] = j / seg;
      }
    }
    for (const name of ['position', 'normal', 'aUp', 'aAlong', 'aRound']) geo.attributes[name].needsUpdate = true;
    this.placeHeads();
  }

  private placeHeads(): void {
    const wave = (along: number) => {
      const t = Math.min(1, Math.max(0, (along + 0.6) / 1.8));
      return shared.uWave.value * this.shape.wave * Math.sin(along * 1.7 + shared.uTime.value * 2.6) * t * t * (3 - 2 * t);
    };
    const put = (r: Rider, s: number, flip: boolean, along: number) => {
      this.track.at(s, P, U, D);
      B.crossVectors(U, D);
      const bend = this.bendAt(s);
      if (bend !== STILL) {
        P.addScaledVector(B, bend.side).addScaledVector(U, bend.rise);
        D.addScaledVector(B, bend.turn).normalize();
      }
      if (flip) D.negate();
      B.crossVectors(U, D);
      P.addScaledVector(U, wave(along));
      M.makeBasis(D, B, U).setPosition(P);
      r.at.matrix.copy(M);
      if (this.girth !== 1) r.at.matrix.scale(B.setScalar(this.girth));
      r.at.matrixWorldNeedsUpdate = true;
      if (r.jaw && r.shut) {
        const open = flip ? 0 : this.open;
        r.jaw.rotation.y = -r.gape * open;
        r.shut.visible = open < 0.01;
        r.mouth.visible = !r.shut.visible;
      }
      if (r.tongue) {
        // Two quick flicks every few seconds, each snake in its own time.
        const beat = (shared.uTime.value * 0.42 + this.spec.id * 0.37) % 1;
        const flick = shared.uWave.value > 0 ? Math.max(0, Math.sin(beat * 50)) * (beat < 0.19 ? 1 : 0) : 0.5;
        const out = Math.max(flick, this.open);
        r.tongue.visible = out > 0.05;
        r.tongue.position.x = -0.3 + 0.3 * out;
      }
    };
    put(this.head, this.headAt, false, 0);
    if (this.tailHead) put(this.tailHead, this.tailAt, true, this.headAt - this.tailAt);
    if (this.tail) put(this.tail, this.tailAt, false, this.headAt - this.tailAt);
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
