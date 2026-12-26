import { Color, DoubleSide, Euler, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';

interface Bit { p: Vector3; v: Vector3; r: Euler; w: Vector3; life: number; max: number; size: number }

/** A pool of small paper diamonds for trails, bumps, thaws and wins. */
export class Confetti {
  readonly mesh: InstancedMesh;
  private readonly bits: (Bit | null)[];
  private next = 0;
  private live = 0;

  constructor(private readonly max = 420) {
    const geo = new PlaneGeometry(0.2, 0.2).rotateZ(Math.PI / 4).scale(0.8, 1.15, 1);
    this.mesh = new InstancedMesh(geo, new MeshBasicMaterial({ side: DoubleSide, toneMapped: false }), max);
    this.mesh.frustumCulled = false;
    this.bits = new Array(max).fill(null);
    const zero = new Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, new Color('#ffffff'));
    }
  }

  burst(at: Vector3, colors: string[], count: number, speed: number, dir?: Vector3, spread = 1, size = 1): void {
    const c = new Color();
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      const v = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * spread * (0.4 + Math.random() * 0.8));
      if (dir) v.addScaledVector(dir, speed * (0.5 + Math.random()));
      if (!this.bits[i]) this.live++;
      const life = 0.7 + Math.random() * 0.9;
      this.bits[i] = {
        p: at.clone(), v, r: new Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        w: new Vector3(Math.random() * 9 - 4.5, Math.random() * 9 - 4.5, Math.random() * 9 - 4.5), life, max: life, size: size * (0.7 + Math.random() * 0.8),
      };
      this.mesh.setColorAt(i, c.set(colors[k % colors.length]));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    if (!this.live) return;
    const m = new Matrix4(), q = new Quaternion(), s = new Vector3();
    for (let i = 0; i < this.max; i++) {
      const b = this.bits[i];
      if (!b) continue;
      b.life -= dt;
      if (b.life <= 0) {
        this.bits[i] = null;
        this.live--;
        this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
        continue;
      }
      b.v.multiplyScalar(Math.exp(-dt * 1.7));
      b.v.y -= dt * 5;
      b.p.addScaledVector(b.v, dt);
      b.r.x += b.w.x * dt;
      b.r.y += b.w.y * dt;
      b.r.z += b.w.z * dt;
      const t = b.life / b.max;
      m.compose(b.p, q.setFromEuler(b.r), s.setScalar(b.size * Math.min(1, t * 3)));
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
