import { Vector3 } from 'three';
import { generate, type LevelSpec } from '../core/generator';
import type { FormId } from '../data/forms';
import { skinById, type SkinId } from '../data/skins';
import type { Theme } from '../data/themes';
import { save } from '../platform/save';
import { BoardView } from '../three/boardView';
import type { Stage } from '../three/stage';

/** The cube on the home screen, quietly solving itself. */
export function homeDemo(stage: Stage, theme: Theme, form: FormId): void {
  let round = 0;
  let wait = 1.6;
  let view: BoardView;
  const start = () => {
    const spec: LevelSpec = { seed: 41 + round++ * 31, board: { type: 'cuboid', a: 4, b: 4, c: 4 }, length: 5.2, challenge: 0.2 };
    view = new BoardView(generate(spec, 8), theme, skinById(save.skin), { rich: stage.isRich, mono: save.settings.mono, form });
    view.events.onRim = (a, p) => stage.confetti.burst(stage.toWorld(p), [a.color, theme.inlay], 7, 3);
    stage.show(view, 'show');
    view.enterAll();
    wait = 2.4;
  };
  start();
  stage.setTheme(theme);
  stage.onFrame = (dt) => {
    wait -= dt;
    if (wait > 0) return;
    if (view.board.left === 0) {
      start();
      return;
    }
    // Prefer an arrow on a side the player can see.
    const open = view.board.open();
    const facing = (id: number) => stage.dirToWorld(view.arrows[id].upAt(1)).dot(new Vector3(0, 0, 1));
    const id = open.sort((a, b) => facing(b) - facing(a))[0];
    const v = view.board.check(id);
    if (v.type === 'free') view.release(id, v.ray, v.end);
    view.refresh();
    wait = view.board.left ? 0.95 : 1.8;
  };
}

/** A small sample board for trying on arrows in the shop. */
export function skinDemo(stage: Stage, theme: Theme, skin: SkinId, form: FormId): void {
  const spec: LevelSpec = { seed: 8, board: { type: 'flat', shape: 'rect', w: 6, h: 5 }, length: 5, challenge: 0.3 };
  const view = new BoardView(generate(spec, 8), theme, skinById(skin), { rich: stage.isRich, mono: false, form });
  stage.setTheme(theme);
  stage.show(view, 'show');
  view.enterAll();
  stage.onFrame = () => {};
}
