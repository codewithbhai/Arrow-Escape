import { Vector3 } from 'three';
import type { Board, Verdict } from '../core/board';
import { generate } from '../core/generator';
import { KITES, rushLevel, zenLevel, type LevelPlan, type ZenSize } from '../core/levels';
import { formById, type Form, type Hit } from '../data/forms';
import { t, plural } from '../data/i18n';
import { skinById } from '../data/skins';
import { themeById, type Theme } from '../data/themes';
import { audio } from '../platform/audio';
import { buzz } from '../platform/haptics';
import { persist, save, type ResumeState } from '../platform/save';
import { BoardView } from '../three/boardView';
import type { Stage } from '../three/stage';
import { powerTrail, trailColors } from './power';

const COMBO_WINDOW = 2.4;
const RUSH_SECONDS = 90;
const HIT_COLORS: Partial<Record<Hit, { colors: string[]; count: number; speed: number; size: number }>> = {
  bite: { colors: ['#9dff3c', '#4fc21e', '#e6ffc4'], count: 16, speed: 4, size: 0.8 },
  crash: { colors: ['#f2f2f2', '#b9b9bd', '#77777d'], count: 22, speed: 3.4, size: 1.5 },
  nibble: { colors: ['#7be065', '#c7f59a', '#ffffff'], count: 12, speed: 3, size: 0.8 },
  chomp: { colors: ['#ffffff', '#9be9f5', '#4fb9e0'], count: 20, speed: 4.4, size: 0.9 },
  fire: { colors: ['#ffef8a', '#ff9a2e', '#ff4d1f', '#5a1a10'], count: 34, speed: 6, size: 1.2 },
  blast: { colors: ['#ffffff', '#ffd54a', '#ff6a3d', '#ff3b6b'], count: 44, speed: 7.5, size: 1.1 },
};

export interface Outcome {
  won: boolean;
  plan: LevelPlan;
  lives: number;
  /** One to three, for how cleanly the board was solved. */
  stars: number;
  mistakes: number;
  time: number;
  bestCombo: number;
  left: number;
  score: number;
  boards: number;
}

/** What the heads-up display needs to hear about. */
export interface SessionEvents {
  onChange(): void;
  onKiteLost(): void;
  /** A wrong tap landed: where on the screen, and what did the damage. */
  onHit(hit: Hit, x: number, y: number): void;
  onCombo(n: number): void;
  onToast(text: string): void;
  onNewBoard(): void;
  onEnd(outcome: Outcome): void;
}

/** One sitting at a board (or, in Rush, a run of boards): rules, score and tools. */
export class Session {
  view!: BoardView;
  lives = KITES;
  mistakes = 0;
  combo = 0;
  bestCombo = 0;
  time = 0;
  cutting = false;
  guides = false;
  paused = false;
  over = false;
  score = 0;
  boards = 0;
  clock = RUSH_SECONDS;
  private removed: number[] = [];
  private sinceEscape = 99;
  private stamp = performance.now();
  private hinted = -1;
  private dead = false;

  constructor(
    private readonly stage: Stage,
    public plan: LevelPlan,
    private readonly events: SessionEvents,
    readonly dayKey = '',
    resume: ResumeState | null = null,
    private readonly runSeed = Math.floor(Math.random() * 1e6),
    private readonly zenSize: ZenSize = 'medium',
  ) {
    this.lives = plan.lives;
    this.load(resume);
    stage.onTap = (id) => this.tap(id);
    stage.onPeek = (id) => {
      if (this.over) return;
      this.view.peek(id);
      if (id >= 0) buzz('tick');
    };
    stage.onFrame = () => this.tick();
  }

  /** Danger levels always look dangerous, whatever world the player has picked. */
  static theme(plan: LevelPlan): Theme {
    return themeById(save.theme === 'auto' || plan.theme === 'danger' ? plan.theme : save.theme);
  }
  static form(plan: LevelPlan): Form {
    return formById(save.form === 'auto' ? plan.form : save.form);
  }

  get board(): Board {
    return this.view.board;
  }
  get endless(): boolean {
    return this.plan.mode === 'zen' || this.plan.mode === 'rush';
  }

  private load(resume: ResumeState | null): void {
    const theme = Session.theme(this.plan);
    this.view = new BoardView(generate(this.plan.spec, 16), theme, skinById(save.skin), {
      rich: this.stage.isRich, mono: save.settings.mono, form: Session.form(this.plan).id,
    });
    this.removed = [];
    if (resume) {
      for (const id of resume.removed) {
        if (!this.board.alive.has(id)) continue;
        this.view.removeQuietly(id);
        this.removed.push(id);
      }
      this.view.refresh();
      this.lives = resume.lives;
      this.mistakes = resume.mistakes;
      this.time = resume.time;
    }
    const trail = powerTrail(save.power);
    this.view.events = {
      onTrail: (a, pos) => {
        const t = trailColors(trail, a.color);
        if (t && !save.settings.calm) this.stage.confetti.burst(this.stage.toWorld(pos), t.colors, t.count, 1.1, undefined, 1, t.size);
      },
      onRim: (a, pos) => {
        const dir = new Vector3(0, 0, 0.4);
        this.stage.confetti.burst(this.stage.toWorld(pos), [a.color, a.color, theme.inlay], 9, 3.2, this.stage.dirToWorld(dir));
      },
    };
    this.stage.setTheme(theme);
    this.stage.show(this.view, 'play');
    this.view.setGuides(this.guides);
    if (save.settings.calm) this.view.arrows.forEach((a) => this.board.alive.has(a.spec.id) && a.settle());
    else this.view.enterAll();
    this.over = false;
    this.stamp = performance.now();
  }

  /** Keep real time, so slow frames never stretch the clock. */
  private tick(): void {
    if (this.dead) return;
    const now = performance.now();
    const dt = Math.min(1, (now - this.stamp) / 1000);
    this.stamp = now;
    if (this.paused) return;
    this.sinceEscape += dt;
    if (this.combo && this.sinceEscape > COMBO_WINDOW) this.combo = 0;
    if (this.over && this.plan.mode !== 'rush') return;
    this.time += dt;
    if (this.plan.mode === 'rush' && this.clock > 0) {
      this.clock = Math.max(0, this.clock - dt);
      this.events.onChange();
      if (this.clock === 0) this.finish(false, 200);
    }
  }

  private tap(id: number): void {
    if (this.over || this.paused || !this.board.alive.has(id)) return;
    const arrow = this.view.arrows[id];
    if (arrow.moving && arrow.motion.type !== 'enter') return;
    if (arrow.motion.type === 'enter') arrow.settle();
    if (this.cutting) {
      this.cutLoose(id);
      return;
    }
    const verdict = this.board.check(id);
    switch (verdict.type) {
      case 'free':
        this.free(id, verdict);
        break;
      case 'blocked':
        this.crash(id, verdict);
        break;
      case 'frozen':
        arrow.shiver();
        audio.dull();
        buzz('tick');
        this.events.onToast(plural(verdict.left, 'frozen1', 'frozen'));
        break;
      case 'locked': {
        arrow.shiver();
        audio.dull();
        buzz('tick');
        this.stage.reveal(verdict.key);
        const key = this.view.arrows[verdict.key];
        key.highlight(true);
        setTimeout(() => key.highlight(false), 1600);
        this.events.onToast(t('locked'));
        break;
      }
    }
  }

  private free(id: number, verdict: Extract<Verdict, { type: 'free' }>): void {
    this.clearHint();
    this.view.release(id, verdict.ray, verdict.end);
    this.removed.push(id);
    this.combo = this.sinceEscape <= COMBO_WINDOW ? this.combo + 1 : 1;
    this.sinceEscape = 0;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.score++;
    save.stats.arrows++;
    save.stats.bestCombo = Math.max(save.stats.bestCombo, this.combo);
    audio.escape(this.combo - 1);
    buzz('go');
    if (this.combo % 5 === 0) this.events.onCombo(this.combo);
    this.settleBoard();
  }

  private settleBoard(): void {
    const { thawed, unlocked } = this.view.refresh();
    for (const id of thawed) {
      const a = this.view.arrows[id];
      for (const f of [0.1, 0.5, 0.9]) this.stage.confetti.burst(this.stage.toWorld(a.point(f, 0.3)), ['#ffffff', '#bfe6ff', '#8fd0ff'], 7, 2.6);
    }
    if (thawed.length) audio.thaw();
    if (unlocked.length) audio.unlock();
    this.events.onChange();
    if (this.board.left === 0) this.cleared();
    else this.remember();
  }

  private crash(id: number, verdict: Extract<Verdict, { type: 'blocked' }>): void {
    const arrow = this.view.arrows[id];
    this.clearHint();
    this.combo = 0;
    this.mistakes++;
    save.stats.mistakes++;
    const costly = this.plan.mode !== 'zen';
    if (this.plan.mode === 'rush') this.clock = Math.max(0.01, this.clock - 4);
    else if (costly) this.lives--;
    arrow.bump(verdict.ray, verdict.end, verdict.gap);
    const lives = this.lives;
    this.view.events.onHit = (a) => {
      if (a !== arrow) return;
      a.alarm();
      this.view.arrows[verdict.by]?.shiver();
      this.stage.shake(this.plan.theme === 'danger' ? 1.35 : 1);
      this.impact(a);
      buzz('bump');
      if (costly && this.plan.mode !== 'rush') {
        audio.snap();
        this.events.onKiteLost();
      }
      this.events.onChange();
    };
    this.remember();
    if (costly && this.plan.mode !== 'rush' && lives <= 0) this.finish(false, 1500);
  }

  /** Sound, sparks and marks for a crash, by what the arrows are right now. */
  private impact(a: BoardView['arrows'][number]): void {
    const { hit } = Session.form(this.plan);
    const at = this.stage.toWorld(a.nose());
    const puff = HIT_COLORS[hit];
    if (puff) this.stage.confetti.burst(at, puff.colors, puff.count, puff.speed, new Vector3(0, 0.3, 0.6), 1, puff.size);
    audio.hit(hit);
    const p = this.stage.screenPoint(at);
    this.events.onHit(hit, p.x, p.y);
  }

  hint(): void {
    if (this.over || this.board.left === 0) return;
    if (this.hinted >= 0) {
      this.stage.reveal(this.hinted);
      return;
    }
    if (save.hints <= 0) {
      this.events.onToast(t('noHints'));
      return;
    }
    const id = this.board.hint();
    if (id < 0) return;
    save.hints--;
    persist();
    this.point(id);
    this.events.onChange();
  }

  /** Light an arrow up without spending a hint; the first level uses this to teach. */
  point(id = this.board.hint()): void {
    if (id < 0) return;
    this.hinted = id;
    this.view.arrows[id].highlight(true);
    this.stage.reveal(id);
  }
  private clearHint(): void {
    if (this.hinted < 0) return;
    this.view.arrows[this.hinted].highlight(false);
    this.hinted = -1;
  }

  toggleCut(): void {
    if (this.over) return;
    if (!this.cutting && save.cuts <= 0) {
      this.events.onToast(t('noCuts'));
      return;
    }
    this.cutting = !this.cutting;
    this.events.onChange();
  }

  private cutLoose(id: number): void {
    const a = this.view.arrows[id];
    this.cutting = false;
    save.cuts--;
    this.clearHint();
    const colors = [a.color, a.color, '#ffffff'];
    const n = Math.ceil(a.length) + 1;
    for (let i = 0; i <= n; i++) this.stage.confetti.burst(this.stage.toWorld(a.point(i / n, 0.1)), colors, 6, 3.4, new Vector3(0, 0.6, 0.4));
    this.view.removeQuietly(id);
    this.removed.push(id);
    this.score++;
    audio.snap();
    buzz('bump');
    this.settleBoard();
  }

  toggleGuides(): void {
    this.guides = !this.guides;
    this.view.setGuides(this.guides);
    this.events.onChange();
  }

  revive(): void {
    this.lives = 1;
    this.over = false;
    this.remember();
    this.events.onChange();
  }

  private cleared(): void {
    this.boards++;
    if (this.plan.mode === 'rush') {
      if (this.clock <= 0) return;
      this.over = true;
      this.clock += 8;
      audio.unlock();
      this.celebrate(26);
      setTimeout(() => {
        if (this.dead || this.clock <= 0) return;
        this.plan = rushLevel(this.boards, this.runSeed);
        this.load(null);
        this.events.onNewBoard();
      }, 520);
      return;
    }
    this.finish(true, 1000);
    setTimeout(() => {
      if (this.dead) return;
      this.celebrate(150);
      audio.win();
      buzz('win');
    }, 420);
  }

  nextZen(): LevelPlan {
    return zenLevel(this.zenSize, this.plan.number, this.runSeed);
  }

  private celebrate(count: number): void {
    const theme = this.view.theme;
    const [w, hgt] = this.view.puzzle.topo.size;
    const spots = count > 60 ? 5 : 2;
    for (let i = 0; i < spots; i++) {
      const p = new Vector3((Math.random() - 0.5) * w, (Math.random() - 0.5) * hgt, 1);
      this.stage.confetti.burst(this.stage.toWorld(p), theme.arrows, Math.round(count / spots), 9, new Vector3(0, 0.7, 0.5), 1, 1.7);
    }
  }

  private finish(won: boolean, delay: number): void {
    this.over = true;
    this.cutting = false;
    this.forget();
    setTimeout(() => {
      if (this.dead) return;
      this.events.onEnd({
        won, plan: this.plan, lives: Math.max(0, this.lives), stars: Math.max(1, KITES - this.mistakes), mistakes: this.mistakes, time: this.time, bestCombo: this.bestCombo,
        left: this.board.left, score: this.score, boards: this.boards,
      });
    }, delay);
  }

  private remember(): void {
    if (!this.endless && this.lives > 0) {
      save.resume = {
        mode: this.plan.mode, number: this.plan.number, key: this.dayKey, removed: this.removed.slice(),
        lives: this.lives, mistakes: this.mistakes, time: Math.round(this.time),
      };
    }
    persist();
  }
  private forget(): void {
    if (!this.endless) save.resume = null;
    persist();
  }

  dispose(): void {
    if (this.dead) return;
    this.dead = true;
    if (!this.over) save.stats.seconds += this.time;
    this.stage.onTap = () => {};
    this.stage.onPeek = () => {};
    this.stage.onFrame = () => {};
    persist();
  }
}
