/**
 * Renders the logo with the game's own engine: one arrow leaving a small board.
 * Open /scripts/brand/mark.html on the dev server; `window.ready` turns true when the frame is final.
 */
import type { ArrowSpec, Puzzle } from '../../src/core/generator';
import { makeTopology } from '../../src/core/generator';
import { skinById } from '../../src/data/skins';
import { themeById } from '../../src/data/themes';
import { BoardView } from '../../src/three/boardView';
import { Stage } from '../../src/three/stage';

const pad = Number(new URLSearchParams(location.search).get('pad') ?? 0.1) * innerWidth;
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const stage = new Stage(canvas);
stage.configure({ saver: false, calm: true });
const theme = themeById('mango');
stage.setTheme(theme);
stage.sky.group.visible = false;

const board = { type: 'flat', shape: 'rect', w: 3, h: 3 } as const;
const arrow: ArrowSpec = { id: 0, cells: [6, 7, 4, 5, 2], dir: 1, tailDir: 0, kind: 'plain', ice: 0, pair: -1, color: 0 };
const puzzle: Puzzle = { spec: { seed: 0, board, length: 5, challenge: 0 }, topo: makeTopology(board), arrows: [arrow], solution: [0], coverage: 1, openness: 1 };
const view = new BoardView(puzzle, theme, skinById('enamel'), { rich: true, mono: false, girth: 1.72 });
stage.setInsets({ top: pad + innerWidth * 0.1, right: pad, bottom: pad - innerWidth * 0.02, left: pad });
stage.show(view, 'play');
stage.sleep(true);
canvas.style.visibility = 'visible';
view.arrows[0].group.position.z = 0.2;
view.group.rotation.z = -0.2;
const v = view.board.check(0);
if (v.type === 'free') view.release(0, v.ray, v.end);
view.arrows[0].poseAt(0.42);
for (let i = 0; i < 90; i++) stage.tick(1 / 60);
Object.assign(window, { ready: true });
