/** The 1024 × 500 Play Store banner: the real cube board beside the name. */
import '../../src/styles/main.css';
import { Vector3 } from 'three';
import { generate } from '../../src/core/generator';
import { skinById } from '../../src/data/skins';
import { themeById } from '../../src/data/themes';
import { BoardView } from '../../src/three/boardView';
import { Stage } from '../../src/three/stage';

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const stage = new Stage(canvas);
const theme = themeById('mango');
const css = document.documentElement.style;
theme.sky.forEach((c, i) => css.setProperty(`--sky${i + 1}`, c));
css.setProperty('--ink', theme.ink);
stage.configure({ saver: false, calm: false });
stage.setTheme(theme);
stage.setInsets({ top: 34, right: 34, bottom: 34, left: 556 });
const view = new BoardView(generate({ seed: 41, board: { type: 'cuboid', a: 4, b: 4, c: 4 }, length: 5.2, challenge: 0.2 }, 8), theme, skinById('enamel'), { rich: true, mono: false, form: 'snake' });
view.events.onRim = (a, p) => stage.confetti.burst(stage.toWorld(p), [a.color, theme.inlay], 9, 3);
stage.show(view, 'play');
stage.sleep(true);
canvas.style.visibility = 'visible';
for (let i = 0; i < 60; i++) stage.tick(1 / 60);
// Send off the free arrows the camera can see.
const seen = view.board.open()
  .map((id) => {
    const v = view.board.check(id);
    const out = v.type === 'free' ? stage.dirToWorld(new Vector3(...v.ray.exit)) : new Vector3();
    return { id, front: stage.dirToWorld(view.arrows[id].upAt(1)).z, right: out.x };
  })
  .filter((o) => o.front > 0.3 && o.right > 0.3).slice(0, 1);
for (const { id } of seen) {
  const v = view.board.check(id);
  if (v.type === 'free') view.release(id, v.ray, v.end);
  for (let i = 0; i < 9; i++) stage.tick(1 / 60);
}
for (let i = 0; i < 5; i++) stage.tick(1 / 60);
void document.fonts.ready.then(() => document.fonts.load('800 122px "Anek Latin Variable"')).then(() => Object.assign(window, { ready: true }));
