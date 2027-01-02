import {
  BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, Ray as Ray3, SphereGeometry, Vector3,
} from 'three';
import { Board, type End } from '../core/board';
import type { Puzzle } from '../core/generator';
import type { Ray } from '../core/topology';
import type { FormId } from '../data/forms';
import type { Skin } from '../data/skins';
import type { Theme } from '../data/themes';
import { ArrowView, type ArrowEvents } from './arrowView';
import { LIFT } from './path';
import { CountBadge, keyProp, padlock, turnTile } from './props';
import { buildSlab } from './slab';

export interface ViewOptions {
  rich: boolean;
  /** Paint every arrow the same colour. */
  mono: boolean;
  girth?: number;
  /** What the arrows look like. */
  form?: FormId;
}

const dotGeo = new SphereGeometry(0.085, 14, 10);
const dashGeo = new BoxGeometry(0.3, 0.11, 0.03);
const Z = new Vector3(0, 0, 1);

export class BoardView {
  readonly group = new Group();
  readonly board: Board;
  readonly arrows: ArrowView[] = [];
  events: ArrowEvents = {};
  private readonly slab: ReturnType<typeof buildSlab>;
  private readonly dots: InstancedMesh;
  private readonly dashes: InstancedMesh;
  private readonly pops: { cell: number; t: number }[] = [];
  private readonly badges = new Map<number, CountBadge>();
  private readonly tokens = new Map<number, { obj: Group; leaving: number }>();
  private readonly ice: MeshStandardMaterial;
  private guidesOn = false;
  private peeked = -1;

  constructor(readonly puzzle: Puzzle, readonly theme: Theme, skin: Skin, readonly opts: ViewOptions) {
    const { topo } = puzzle;
    this.board = new Board(puzzle);
    this.slab = buildSlab(topo, theme);
    this.group.add(this.slab.group);
    this.ice = new MeshStandardMaterial({
      color: '#d8f1ff', roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.62, flatShading: true, envMapIntensity: 1.6, depthWrite: false,
    });

    this.dots = new InstancedMesh(dotGeo, new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), topo.cells.length);
    this.dots.receiveShadow = true;
    this.dots.frustumCulled = false;
    this.group.add(this.dots);
    const dotColor = new Color(theme.dot);
    topo.cells.forEach((c) => {
      this.dots.setColorAt(c.id, dotColor);
      this.setDot(c.id, this.board.owner[c.id] < 0 && !topo.tiles.has(c.id) ? 1 : 0);
    });

    this.dashes = new InstancedMesh(
      dashGeo,
      new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, toneMapped: false }),
      Math.max(64, topo.cells.length * 2),
    );
    this.dashes.count = 0;
    this.dashes.frustumCulled = false;
    this.group.add(this.dashes);

    for (const [cell, kind] of topo.tiles) {
      const tile = turnTile(kind, theme);
      const p = topo.cells[cell].pos;
      tile.position.set(p[0], p[1], p[2]);
      this.group.add(tile);
    }

    const palette = skin.tones ?? theme.arrows;
    for (const spec of puzzle.arrows) {
      const color = opts.mono ? palette[1] : palette[spec.color];
      const lit = theme.glow && skin.metalness < 0.5 ? { ...skin, glow: Math.max(skin.glow, theme.glow) } : skin;
      const view = new ArrowView(spec, topo, lit, color, opts.rich, opts.girth, opts.form);
      this.arrows.push(view);
      this.group.add(view.group);
      if (spec.kind === 'ice') {
        view.setShell(this.ice);
        const badge = new CountBadge();
        badge.place(view.point(0.5, 0.62));
        this.badges.set(spec.id, badge);
        view.group.add(badge.sprite);
      }
      if (spec.kind === 'lock' || spec.kind === 'key') {
        const obj = spec.kind === 'lock' ? padlock(spec.pair) : keyProp(spec.pair);
        const holder = new Group();
        holder.add(obj);
        holder.position.copy(view.point(0.5, 0.42));
        holder.quaternion.setFromUnitVectors(Z, view.upAt(0.5));
        view.group.add(holder);
        this.tokens.set(spec.id, { obj: holder, leaving: 0 });
      }
    }
    this.refresh();
  }

  private setDot(cell: number, scale: number): void {
    const c = this.puzzle.topo.cells[cell];
    const n = new Vector3(...c.normal);
    const q = new Quaternion().setFromUnitVectors(Z, n);
    const m = new Matrix4().compose(new Vector3(...c.pos).addScaledVector(n, 0.005), q, new Vector3(scale, scale, 0.3 * scale || 0.0001));
    if (scale === 0) m.makeScale(0, 0, 0);
    this.dots.setMatrixAt(cell, m);
    this.dots.instanceMatrix.needsUpdate = true;
  }

  /** Update counters, locks and guide lines after the board changes. Returns arrows that just came free. */
  refresh(): { thawed: number[]; unlocked: number[] } {
    const thawed: number[] = [];
    const unlocked: number[] = [];
    for (const id of this.board.alive) {
      const a = this.board.arrow(id);
      const view = this.arrows[id];
      if (a.kind === 'ice') {
        const left = this.board.iceLeft(a);
        const badge = this.badges.get(id);
        if (badge) {
          if (left > 0) badge.set(left);
          else {
            view.group.remove(badge.sprite);
            badge.dispose();
            this.badges.delete(id);
            view.dropShell();
            thawed.push(id);
          }
        }
      } else if (a.kind === 'lock') {
        const locked = this.board.keyFor(a) >= 0;
        view.uniforms.uDim.value = locked ? 0.8 : 0;
        const token = this.tokens.get(id);
        if (!locked && token && !token.leaving) {
          token.leaving = 0.001;
          unlocked.push(id);
        }
      }
    }
    this.drawGuides();
    return { thawed, unlocked };
  }

  /** The arrow nearest to a ray in world space, or -1. */
  pick(ray: Ray3): number {
    const inv = new Matrix4().copy(this.group.matrixWorld).invert();
    const local = ray.clone().applyMatrix4(inv);
    const { topo } = this.puzzle;
    const hit = new Vector3();
    let face = 0;
    if (topo.kind === 'flat') {
      if (Math.abs(local.direction.z) < 1e-5) return -1;
      const t = (LIFT - local.origin.z) / local.direction.z;
      if (t < 0) return -1;
      local.at(t, hit);
    } else {
      let near = -Infinity, far = Infinity, axis = 0;
      const o = local.origin.toArray(), d = local.direction.toArray();
      for (let i = 0; i < 3; i++) {
        const h = topo.size[i] / 2 + LIFT;
        const t1 = (-h - o[i]) / d[i], t2 = (h - o[i]) / d[i];
        if (Math.min(t1, t2) > near) { near = Math.min(t1, t2); axis = i; }
        far = Math.min(far, Math.max(t1, t2));
      }
      if (near > far || near < 0) return -1;
      local.at(near, hit);
      const side = Math.sign(hit.getComponent(axis));
      face = topo.cells.find((c) => c.normal[axis] === side)!.face;
    }
    let best = -1, bestDist = 0.95;
    for (const c of topo.cells) {
      if (c.face !== face || this.board.owner[c.id] < 0) continue;
      const dist = Math.max(
        Math.hypot(hit.x - c.pos[0] - c.normal[0] * LIFT, hit.y - c.pos[1] - c.normal[1] * LIFT, hit.z - c.pos[2] - c.normal[2] * LIFT),
      );
      if (dist < bestDist) { bestDist = dist; best = this.board.owner[c.id]; }
    }
    return best;
  }

  /** Take an arrow off the board and send it on its way. */
  release(id: number, ray: Ray, end: End): void {
    const spec = this.board.arrow(id);
    this.board.remove(id);
    this.arrows[id].escape(ray, end);
    const cells = end === 'head' ? spec.cells : spec.cells.slice().reverse();
    cells.forEach((cell, i) => this.pops.push({ cell, t: -0.05 - i * 0.028 }));
  }

  /** Remove without the show, for resumed games. */
  removeQuietly(id: number): void {
    const spec = this.board.arrow(id);
    this.board.remove(id);
    this.arrows[id].hide();
    for (const c of spec.cells) this.setDot(c, 1);
  }

  enterAll(): void {
    const n = this.arrows.length;
    for (const a of this.arrows) {
      if (this.board.alive.has(a.spec.id)) a.enter(0.25 + (a.spec.id / n) * 0.55);
    }
  }

  setGuides(on: boolean): void {
    this.guidesOn = on;
    this.drawGuides();
  }
  peek(id: number): void {
    if (this.peeked >= 0) this.arrows[this.peeked].hold(false);
    this.peeked = id;
    if (id >= 0) this.arrows[id].hold(true);
    this.drawGuides();
  }

  /** Dashes from each arrowhead to the first thing in its way. */
  private drawGuides(): void {
    const { topo } = this.puzzle;
    const m = new Matrix4(), x = new Vector3(), y = new Vector3(), z = new Vector3(), p = new Vector3();
    let n = 0;
    const max = this.dashes.instanceMatrix.count;
    const draw = (id: number, full: boolean) => {
      const a = this.board.arrow(id);
      const ends: [number, typeof a.dir][] = [[a.cells[a.cells.length - 1], a.dir]];
      if (a.kind === 'two') ends.push([a.cells[0], a.tailDir]);
      for (const [cell, dir] of ends) {
        const ray = topo.ray(cell, dir);
        z.set(...topo.cells[cell].normal);
        let from = new Vector3(...topo.cells[cell].pos);
        for (const s of ray.steps) {
          const to = new Vector3(...s.pos);
          const blocked = s.cell >= 0 && this.board.owner[s.cell] >= 0;
          if (blocked && !full) break;
          x.subVectors(to, from).normalize();
          y.crossVectors(z, x);
          for (const f of [0.5, 1]) {
            if (n >= max) return;
            p.lerpVectors(from, to, f).addScaledVector(z, blocked ? 0.52 : 0.06);
            m.makeBasis(x, y, z).setPosition(p);
            this.dashes.setMatrixAt(n++, m);
          }
          from = to;
        }
      }
    };
    if (this.guidesOn) for (const id of this.board.alive) draw(id, false);
    if (this.peeked >= 0 && this.board.alive.has(this.peeked)) draw(this.peeked, true);
    this.dashes.count = n;
    this.dashes.instanceMatrix.needsUpdate = true;
    (this.dashes.material as MeshBasicMaterial).color.set(this.theme.pale ? this.theme.panelInk : '#ffffff');
  }

  update(dt: number, time: number): boolean {
    let active = false;
    for (const a of this.arrows) if (a.motion.type !== 'hidden' && a.update(dt, time, this.events)) active = true;
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i];
      pop.t += dt;
      if (pop.t <= 0) continue;
      const t = pop.t / 0.5;
      if (t >= 1) {
        this.setDot(pop.cell, 1);
        this.pops.splice(i, 1);
      } else this.setDot(pop.cell, 1 + Math.sin(t * Math.PI) * 1.5 * (1 - t));
    }
    for (const [id, token] of this.tokens) {
      const inner = token.obj.children[0] as Object3D;
      if (token.leaving) {
        active = true;
        token.leaving += dt;
        const t = token.leaving / 0.5;
        inner.position.z = t * 1.4;
        inner.rotation.y = t * 5;
        inner.scale.setScalar(1.2 * Math.max(0.001, 1 - t));
        if (t >= 1) {
          token.obj.removeFromParent();
          this.tokens.delete(id);
        }
      } else if (this.arrows[id].motion.type === 'escape') {
        inner.scale.multiplyScalar(Math.max(0, 1 - dt * 9));
      } else inner.position.z = 0.05 + Math.sin(time * 2.2 + id) * 0.04;
    }
    return active;
  }

  dispose(): void {
    this.arrows.forEach((a) => a.dispose());
    this.slab.dispose();
    this.badges.forEach((b) => b.dispose());
    this.dots.dispose();
    this.dashes.dispose();
    this.ice.dispose();
    this.group.removeFromParent();
  }
}
