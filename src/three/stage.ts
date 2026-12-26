import {
  Color, DirectionalLight, Group, HemisphereLight, MathUtils, MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Quaternion, Raycaster, Scene,
  Vector2, Vector3, WebGLRenderer, type Mesh, type Texture,
} from 'three';
import type { Theme } from '../data/themes';
import { shared } from './arrowMaterial';
import type { BoardView } from './boardView';
import { Confetti } from './confetti';
import { Sky, skyReflections } from './sky';

export interface Insets { top: number; right: number; bottom: number; left: number }
/** play: full gestures. show: the board turns by itself and ignores touches. */
export type StageMode = 'play' | 'show';

const TILT = -0.4;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const FOV = 28;

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 1, 400);
  readonly confetti = new Confetti();
  readonly sky = new Sky();
  view: BoardView | null = null;
  onTap: (arrow: number) => void = () => {};
  onPeek: (arrow: number) => void = () => {};
  onMoved: (away: boolean) => void = () => {};
  /** Runs once per frame with the time step in seconds. */
  onFrame: (dt: number) => void = () => {};

  private readonly pan = new Group();
  private readonly rotor = new Group();
  private readonly sunLight = new DirectionalLight('#ffffff', 2.7);
  private readonly fill = new HemisphereLight('#ffffff', '#ffffff', 0.5);
  private env: Texture | null = null;
  private theme: Theme | null = null;
  private mode: StageMode = 'show';
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private dist = 30;
  private distGoal = 30;
  private zoom = 1;
  private zoomGoal = 1;
  private readonly panGoal = new Vector2();
  private yaw = 0;
  private pitch = 0;
  private yawGoal = 0;
  private pitchGoal = 0;
  private readonly spin = new Quaternion();
  private readonly spinHome = new Quaternion();
  private spinTarget: Quaternion | null = null;
  private readonly momentum = new Vector2();
  private readonly lastShadow = new Quaternion();
  private shakeT = 0;
  private arrive = 1;
  private time = 0;
  private last = 0;
  private skip = false;
  private saver = false;
  private calm = false;
  private rich = true;
  private away = false;
  private asleep = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setClearColor(0x000000, 0);
    this.scene.add(this.camera, this.sunLight, this.sunLight.target, this.fill, this.pan, this.confetti.mesh, this.sky.group);
    this.pan.add(this.rotor);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.radius = 3;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.03;
    this.bindGestures();
    addEventListener('resize', () => this.resize());
    this.resize();
    requestAnimationFrame((t) => this.frame(t));
  }

  configure(opts: { saver: boolean; calm: boolean }): void {
    this.saver = opts.saver;
    this.calm = opts.calm;
    this.rich = !opts.saver;
    this.sky.still = opts.calm;
    shared.uWave.value = opts.calm ? 0 : 0.035;
    shared.uFlow.value = opts.calm ? 0 : 1;
    this.renderer.shadowMap.enabled = !opts.saver;
    this.sunLight.castShadow = !opts.saver;
    const size = opts.saver ? 512 : 2048;
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.resize();
  }
  get isRich(): boolean {
    return this.rich;
  }

  setTheme(theme: Theme): void {
    if (this.theme?.id === theme.id) return;
    this.theme = theme;
    this.sky.setTheme(theme);
    this.env?.dispose();
    this.env = skyReflections(this.renderer, theme);
    this.reflect();
    this.sunLight.color.set(theme.light);
    this.fill.color.set(theme.sky[2]).lerp(new Color('#ffffff'), 0.5);
    this.fill.groundColor.set(theme.sky[0]);
  }

  /** Hand the sky's reflections to every material, each at its own strength. */
  private reflect(): void {
    this.view?.group.traverse((o) => {
      const m = (o as Mesh).material;
      if (m instanceof MeshStandardMaterial && m.envMap !== this.env) {
        m.envMap = this.env;
        m.needsUpdate = true;
      }
    });
  }

  setInsets(insets: Insets): void {
    this.insets = insets;
    this.resize();
  }

  show(view: BoardView, mode: StageMode): void {
    if (this.view && this.view !== view) this.view.dispose();
    this.view = view;
    this.mode = mode;
    this.rotor.add(view.group);
    this.reflect();
    view.group.position.set(0, 0, view.puzzle.topo.kind === 'flat' ? 0.2 : 0);
    this.spinHome.setFromAxisAngle(X, 0.42).multiply(new Quaternion().setFromAxisAngle(Y, -0.62));
    this.spin.copy(this.spinHome);
    this.spinTarget = null;
    this.momentum.set(0, 0);
    this.yaw = this.pitch = this.yawGoal = this.pitchGoal = 0;
    this.recenter();
    this.zoom = 1;
    this.arrive = this.calm ? 1 : 0;
    const r = this.radius() + 1.5;
    const cam = this.sunLight.shadow.camera;
    cam.left = cam.bottom = -r;
    cam.right = cam.top = r;
    cam.near = 1;
    cam.far = r * 2 + 50;
    cam.updateProjectionMatrix();
    this.sunLight.position.set(-0.42, 0.62, 1).normalize().multiplyScalar(r + 24);
    this.resize();
    this.dist = this.distGoal;
  }

  /** Stop drawing while a full-page screen covers the board. */
  sleep(on: boolean): void {
    this.asleep = on;
    this.canvas.style.visibility = on ? 'hidden' : 'visible';
  }

  recenter(): void {
    this.zoomGoal = 1;
    this.panGoal.set(0, 0);
    this.yawGoal = this.pitchGoal = 0;
    if (this.view?.puzzle.topo.kind === 'cuboid' && this.mode === 'play') this.spinTarget = this.spinHome.clone();
    this.setAway(false);
  }

  shake(amount = 1): void {
    if (!this.calm) this.shakeT = amount;
  }

  /** Board space to world space. */
  toWorld(p: Vector3): Vector3 {
    return this.view ? this.view.group.localToWorld(p.clone()) : p;
  }
  dirToWorld(d: Vector3): Vector3 {
    return this.view ? d.clone().transformDirection(this.view.group.matrixWorld) : d;
  }

  /** Turn a cuboid so this arrow's head faces the player. */
  reveal(arrow: number): void {
    const v = this.view;
    if (!v || v.puzzle.topo.kind !== 'cuboid') return;
    const n = v.arrows[arrow].upAt(1);
    const now = n.clone().applyQuaternion(this.spin);
    if (now.z > 0.55) return;
    const goal = new Vector3(0.28, 0.36, 1).normalize();
    this.momentum.set(0, 0);
    this.spinTarget = new Quaternion().setFromUnitVectors(now, goal).multiply(this.spin);
  }

  screenPoint(world: Vector3): Vector2 {
    const p = world.clone().project(this.camera);
    return new Vector2(((p.x + 1) / 2) * this.canvas.clientWidth, ((1 - p.y) / 2) * this.canvas.clientHeight);
  }

  private radius(): number {
    const [a, b, c] = this.view?.puzzle.topo.size ?? [8, 10, 0];
    return Math.hypot(a, b, c) / 2;
  }

  private resize(): void {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.saver ? 1.25 : 2));
    this.renderer.setSize(w, h, false);
    const { top, bottom, left, right } = this.insets;
    const boxW = Math.max(80, w - left - right), boxH = Math.max(80, h - top - bottom);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h);
    this.camera.updateProjectionMatrix();

    const topo = this.view?.puzzle.topo;
    if (!topo) return;
    const tan = Math.tan(MathUtils.degToRad(FOV / 2));
    const [a, b] = topo.size;
    const pts: Vector3[] = [];
    if (topo.kind === 'flat') {
      const q = new Quaternion().setFromAxisAngle(X, TILT);
      for (const x of [-1, 1]) for (const y of [-1, 1]) pts.push(new Vector3(x * (a / 2 + 0.55), y * (b / 2 + 0.6), 0.3).applyQuaternion(q));
    } else {
      const r = this.radius() * 0.97;
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pts.push(new Vector3(x * r, y * r, 0));
    }
    let lo = 4, hi = 380;
    for (let i = 0; i < 40; i++) {
      const d = (lo + hi) / 2;
      const fits = pts.every((p) => {
        const s = h / 2 / tan / Math.max(0.5, d - p.z);
        return Math.abs(p.x) * s <= boxW / 2 && Math.abs(p.y) * s <= boxH / 2;
      });
      if (fits) hi = d;
      else lo = d;
    }
    this.distGoal = Math.max(hi, 13);
  }

  private setAway(on: boolean): void {
    if (on !== this.away) {
      this.away = on;
      this.onMoved(on);
    }
  }

  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t));
    if (this.asleep) {
      this.last = now;
      return;
    }
    if (this.saver) {
      this.skip = !this.skip;
      if (this.skip) return;
    }
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0);
    this.last = now;
    this.tick(dt);
  }

  /** Advance and draw one frame. Public so captures can step time by hand. */
  tick(dt: number): void {
    this.time += dt;
    shared.uTime.value = this.time;
    this.onFrame(dt);
    const ease = (k: number) => 1 - Math.exp(-dt * k);

    this.dist += (this.distGoal - this.dist) * ease(7);
    this.zoom += (this.zoomGoal - this.zoom) * ease(12);
    this.pan.position.x += (this.panGoal.x - this.pan.position.x) * ease(14);
    this.pan.position.y += (this.panGoal.y - this.pan.position.y) * ease(14);
    this.arrive = Math.min(1, this.arrive + dt * 1.25);
    const land = 1 - (1 - this.arrive) ** 4;

    const bob = this.calm ? 0 : 1;
    if (this.view?.puzzle.topo.kind === 'cuboid') {
      if (this.spinTarget) {
        this.spin.slerp(this.spinTarget, ease(7));
        if (this.spin.angleTo(this.spinTarget) < 0.01) this.spinTarget = null;
      } else if (this.mode === 'show') {
        this.turn(dt * 0.38, Math.sin(this.time * 0.5) * dt * 0.08);
      } else if (this.momentum.lengthSq() > 1e-7) {
        this.turn(this.momentum.x * dt, this.momentum.y * dt);
        this.momentum.multiplyScalar(Math.exp(-dt * 3.4));
      }
      this.rotor.quaternion.copy(this.spin);
      this.rotor.position.set(0, Math.sin(this.time * 1.1) * 0.07 * bob, 0);
    } else {
      this.yaw += (this.yawGoal - this.yaw) * ease(9);
      this.pitch += (this.pitchGoal - this.pitch) * ease(9);
      const sway = this.mode === 'show' ? Math.sin(this.time * 0.6) * 0.28 : Math.sin(this.time * 0.7) * 0.012 * bob;
      this.rotor.quaternion.setFromAxisAngle(X, TILT + this.pitch + Math.sin(this.time * 0.9) * 0.012 * bob - (1 - land) * 0.9);
      this.rotor.quaternion.multiply(new Quaternion().setFromAxisAngle(Y, this.yaw + sway));
      this.rotor.position.set(0, Math.sin(this.time * 1.1) * 0.05 * bob - (1 - land) * 5, 0);
    }
    this.rotor.scale.setScalar(0.72 + 0.28 * land);

    let sx = 0, sy = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt * 3.2);
      const k = this.shakeT * this.shakeT * 0.16 * (this.dist / 30);
      sx = Math.sin(this.time * 71) * k;
      sy = Math.cos(this.time * 63) * k;
    }
    this.camera.position.set(sx, sy, this.dist / this.zoom);
    this.sky.group.scale.setScalar(this.dist / 30);
    this.sky.update(dt, this.time);
    this.scene.updateMatrixWorld();
    const active = this.view?.update(dt, this.time) ?? false;
    this.confetti.update(dt);
    if (!this.saver && (active || this.arrive < 1 || this.lastShadow.angleTo(this.rotor.quaternion) > 0.006)) {
      this.renderer.shadowMap.needsUpdate = true;
      this.lastShadow.copy(this.rotor.quaternion);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private turn(yaw: number, pitch: number): void {
    const q = new Quaternion().setFromAxisAngle(Y, yaw).multiply(new Quaternion().setFromAxisAngle(X, pitch));
    this.spin.premultiply(q).normalize();
  }

  private bindGestures(): void {
    const el = this.canvas;
    const pts = new Map<number, Vector2>();
    const start = new Vector2();
    let travelled = false, pinch = 0, holdTimer = 0, held = false;
    let lastMove = 0;
    const caster = new Raycaster();

    const pickAt = (p: Vector2): number => {
      if (!this.view) return -1;
      const rect = el.getBoundingClientRect();
      caster.setFromCamera(new Vector2(((p.x - rect.left) / rect.width) * 2 - 1, 1 - ((p.y - rect.top) / rect.height) * 2), this.camera);
      return this.view.pick(caster.ray);
    };
    const worldPerPixel = () => (2 * Math.tan(MathUtils.degToRad(FOV / 2)) * (this.dist / this.zoom)) / (el.clientHeight || 1);
    const clampPan = () => {
      const [a, b, c] = this.view?.puzzle.topo.size ?? [0, 0, 0];
      const lim = Math.max(0, this.zoomGoal - 1);
      const mx = (Math.max(a, c) / 2) * Math.min(1, lim * 1.4), my = (Math.max(b, c) / 2) * Math.min(1, lim * 1.4);
      this.panGoal.set(MathUtils.clamp(this.panGoal.x, -mx, mx), MathUtils.clamp(this.panGoal.y, -my, my));
    };
    const endHold = () => {
      clearTimeout(holdTimer);
      if (held) {
        held = false;
        this.onPeek(-1);
      }
    };

    el.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'play') return;
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers cannot be captured */ }
      pts.set(e.pointerId, new Vector2(e.clientX, e.clientY));
      this.momentum.set(0, 0);
      if (pts.size === 1) {
        start.set(e.clientX, e.clientY);
        travelled = false;
        const id = pickAt(start);
        if (id >= 0) {
          holdTimer = window.setTimeout(() => {
            held = true;
            this.onPeek(id);
          }, 380);
        }
      } else {
        endHold();
        travelled = true;
        const [a, b] = [...pts.values()];
        pinch = a.distanceTo(b);
      }
    });

    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.set(e.clientX, e.clientY);
      if (!travelled && start.distanceTo(p) > 9) {
        travelled = true;
        endHold();
      }
      if (!travelled || !this.view) return;
      const cube = this.view.puzzle.topo.kind === 'cuboid';
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = a.distanceTo(b);
        this.zoomGoal = MathUtils.clamp(this.zoomGoal * (d / (pinch || d)), 1, 3.4);
        pinch = d;
        const k = worldPerPixel() / 2;
        this.panGoal.x += dx * k;
        this.panGoal.y -= dy * k;
        clampPan();
        this.setAway(this.zoomGoal > 1.06);
      } else if (cube) {
        const k = 0.0085;
        this.spinTarget = null;
        this.turn(dx * k, dy * k);
        const now = performance.now();
        const dt = Math.max(8, now - lastMove) / 1000;
        lastMove = now;
        this.momentum.set(MathUtils.clamp((dx * k) / dt, -7, 7), MathUtils.clamp((dy * k) / dt, -7, 7));
        this.setAway(true);
      } else if (this.zoomGoal > 1.06) {
        const k = worldPerPixel();
        this.panGoal.x += dx * k;
        this.panGoal.y -= dy * k;
        clampPan();
      } else {
        this.yawGoal = MathUtils.clamp(this.yawGoal + dx * 0.005, -0.7, 0.7);
        this.pitchGoal = MathUtils.clamp(this.pitchGoal + dy * 0.005, -0.5, 0.45);
      }
    });

    const up = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      pts.delete(e.pointerId);
      if (performance.now() - lastMove > 90) this.momentum.set(0, 0);
      const wasHeld = held;
      endHold();
      if (e.type === 'pointerup' && !travelled && !wasHeld && pts.size === 0) {
        const id = pickAt(p);
        if (id >= 0) this.onTap(id);
      }
      // A flat board leans with the finger and settles back when released.
      if (pts.size === 0) this.yawGoal = this.pitchGoal = 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => {
      if (this.mode !== 'play') return;
      e.preventDefault();
      this.zoomGoal = MathUtils.clamp(this.zoomGoal * Math.exp(-e.deltaY * 0.0014), 1, 3.4);
      clampPan();
      this.setAway(this.zoomGoal > 1.06);
    }, { passive: false });
  }
}
