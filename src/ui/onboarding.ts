import type { App } from '../app';
import type { ArrowSpec, Puzzle } from '../core/generator';
import { generate, makeTopology } from '../core/generator';
import { t, type TextKey } from '../data/i18n';
import { skinById } from '../data/skins';
import { themeById } from '../data/themes';
import { audio } from '../platform/audio';
import { buzz } from '../platform/haptics';
import { persist, save } from '../platform/save';
import { BoardView } from '../three/boardView';
import { arrowButton, button, h, icon, kite } from './dom';

/** Hand-drawn board: each arrow is its cells from tail to head on a w × h grid. */
function handmade(w: number, hgt: number, arrows: { cells: number[]; dir: ArrowSpec['dir']; color: number }[]): Puzzle {
  const board = { type: 'flat', shape: 'rect', w, h: hgt } as const;
  const topo = makeTopology(board);
  return {
    spec: { seed: 0, board, length: 3, challenge: 0 }, topo, solution: [], coverage: 1, openness: 1,
    arrows: arrows.map((a, id) => ({ id, ...a, tailDir: 0, kind: 'plain', ice: 0, pair: -1 })),
  };
}

/** The welcome tour. Each step is a real board, so players learn by doing. */
export function onboardingScreen(app: App): HTMLElement {
  const theme = themeById('mango');
  app.setTheme(theme);
  let step = 0;
  const el = h('main.tour');

  const boards: (() => Puzzle)[] = [
    () => generate({ seed: 77, board: { type: 'cuboid', a: 4, b: 4, c: 4 }, length: 5.2, challenge: 0.2 }, 8),
    // Two free arrows.
    () => handmade(4, 4, [
      { cells: [12, 8, 4, 5, 6, 7], dir: 0, color: 0 },
      { cells: [9, 10, 14, 13], dir: 2, color: 4 },
    ]),
    // The pink arrow is stuck until the yellow one leaves.
    () => handmade(4, 4, [
      { cells: [0, 4, 8, 9, 10], dir: 0, color: 0 },
      { cells: [15, 11, 7, 3], dir: 1, color: 2 },
      { cells: [14, 13, 12], dir: 2, color: 4 },
    ]),
    () => generate({ seed: 12, board: { type: 'cuboid', a: 3, b: 3, c: 3 }, length: 4, challenge: 0.1 }, 8),
  ];

  const leave = () => {
    save.onboarded = true;
    persist();
    app.home();
  };

  const draw = () => {
    const last = step === boards.length - 1;
    const view = new BoardView(boards[step](), theme, skinById('enamel'), { rich: app.stage.isRich, mono: false });
    app.stage.setTheme(theme);
    app.stage.show(view, step === 0 ? 'show' : 'play');
    view.enterAll();

    const head = h('div.say', null,
      h('h1', null, step === 0 ? t('hello') : t(`tour${step}` as TextKey)),
      h('p', { 'aria-live': 'polite' }, step === 0 ? t('helloSub') : t(`tourSub${step}` as TextKey)));
    const kites = step === 2 ? h('div.kites', null, kite(), kite(), kite()) : null;
    const next = arrowButton(t(step === 0 ? 'begin' : last ? 'letsGo' : 'nextStep'), () => {
      if (last) leave();
      else { step++; draw(); }
    });
    const lang = (id: 'en' | 'hi', label: string) => {
      const b = button('', label, () => { save.settings.lang = id; persist(); app.applySettings(); draw(); }, label);
      b.setAttribute('aria-pressed', String(save.settings.lang === id));
      return b;
    };
    const foot = h('div.foot', null,
      step === 0 ? h('div.pick', null, lang('en', 'English'), lang('hi', 'हिन्दी')) : kites,
      h('div.steps', { 'aria-hidden': 'true' }, ...boards.map((_, i) => h(i === step ? 'i.on' : 'i'))),
      next);
    const back = button('round', t('back'), () => { step--; draw(); }, icon('back'));
    const top = h('div.bar', null, step ? back : h('span.round'), button('skip', t('skip'), leave, t('skip')));
    el.replaceChildren(top, head, foot);
    if (step === 1 || step === 2) next.disabled = true;

    app.frame(() => head.getBoundingClientRect().bottom + 6, () => foot.getBoundingClientRect().top - 14, 34);

    let freed = 0;
    let wait = 2.4;
    app.stage.onFrame = (dt) => {
      if (step !== 0) return;
      wait -= dt;
      if (wait > 0) return;
      wait = 1;
      const id = view.board.open()[0];
      if (id === undefined) return;
      const v = view.board.check(id);
      if (v.type === 'free') view.release(id, v.ray, v.end);
    };
    app.stage.onPeek = (id) => view.peek(id);
    app.stage.onTap = (id) => {
      const arrow = view.arrows[id];
      if (!view.board.alive.has(id) || (arrow.moving && arrow.motion.type !== 'enter')) return;
      if (arrow.motion.type === 'enter') arrow.settle();
      const v = view.board.check(id);
      if (v.type === 'free') {
        view.release(id, v.ray, v.end);
        audio.escape(freed++);
        buzz('go');
        if (view.board.left === 0 || (last && freed === 1)) {
          next.disabled = false;
          if (view.board.left === 0) {
            head.querySelector('p')!.textContent = t('tourDone');
            app.stage.confetti.burst(app.stage.toWorld(arrow.point(0.5)), theme.arrows, 60, 7, undefined, 1, 1.5);
            audio.thaw();
          }
        }
      } else if (v.type === 'blocked') {
        arrow.bump(v.ray, v.end, v.gap);
        view.events.onHit = () => {
          arrow.alarm();
          view.arrows[v.by].shiver();
          app.stage.shake();
          audio.bump();
          audio.snap();
          buzz('bump');
          kites?.querySelector('.kite:not(.gone)')?.classList.add('gone');
        };
      }
    };
  };
  draw();
  app.current = {
    pause: () => {},
    dispose: () => { app.stage.onTap = () => {}; app.stage.onPeek = () => {}; app.stage.onFrame = () => {}; },
    retext: draw,
  };
  return el;
}
