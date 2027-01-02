import { Share } from '@capacitor/share';
import type { App } from '../app';
import { cubeLevel, formOf, journeyLevel, KITES, rushLevel, type LevelPlan, type Mechanic, type ZenSize } from '../core/levels';
import type { Hit } from '../data/forms';
import { locale, plural, t, type TextKey } from '../data/i18n';
import { award } from '../game/progress';
import { Session, type Outcome } from '../game/session';
import { ads } from '../platform/ads';
import { audio } from '../platform/audio';
import { persist, save } from '../platform/save';
import { arrowButton, button, coin, h, icon, kite, mmss, type IconName } from './dom';
import { formIcon, settingsSheet, vivid } from './screens';

/** Drawn at the point of impact. */
const MARKS: Partial<Record<Hit, string>> = {
  bite: '<svg viewBox="0 0 120 120"><circle class="ring" cx="60" cy="50" r="40"/><g class="fang"><ellipse cx="42" cy="48" rx="8" ry="10"/><path d="M42 54c-5 12-4 26 0 34 4-8 5-22 0-34z"/></g><g class="fang"><ellipse cx="78" cy="48" rx="8" ry="10"/><path d="M78 54c-5 16-4 34 0 44 4-10 5-28 0-44z"/></g></svg>',
  chomp: '<svg viewBox="0 0 120 120"><g class="jaw up"><path d="M10 50C22 16 98 16 110 50l-12-3-4 13-9-16-6 16-9-19-10 20-10-20-9 19-6-16-9 16-4-13z"/></g><g class="jaw low"><path d="M14 70c12 34 80 34 92 0l-12 3-4-12-8 15-7-15-8 18-7-18-7 18-8-18-7 15-8-15-4 12z"/></g></svg>',
  nibble: '<svg viewBox="0 0 120 120"><path class="bitten" d="M26 54a12 12 0 0 1 21-10 13 13 0 0 1 25 0 12 12 0 0 1 22 10c-8 10-20 15-34 15S34 64 26 54z"/></svg>',
};

export interface PlayOptions { resume?: boolean; key?: string; zen?: ZenSize }

const REVIVE_PRICE = 60;
const INTRO_ICON: Record<Mechanic, IconName> = { cube: 'cube', two: 'guides', turn: 'levels', ice: 'zen', lock: 'lock' };

const dateOf = (key: string) => new Date(`${key}T12:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });

export function playScreen(app: App, plan: LevelPlan, opts: PlayOptions): HTMLElement {
  const key = opts.key ?? '';
  const r = save.resume;
  const resume = opts.resume && r && r.mode === plan.mode && r.number === plan.number && r.key === key ? r : null;
  const rush = plan.mode === 'rush';

  const name = h('div.name');
  const left = h('div.left');
  const lives = h('div.kites');
  const clock = h('div.clock');
  const cheer = h('div.cheer', { 'aria-live': 'polite' });
  const tip = h('p.tip');
  const badge = { hint: h('i'), cut: h('i') };
  const tool = {
    hint: button('tool', t('hint'), () => session.hint(), icon('hint'), t('hint'), badge.hint),
    cut: button('tool', t('cut'), () => session.toggleCut(), icon('cut'), t('cut'), badge.cut),
    guides: button('tool', t('guides'), () => session.toggleGuides(), icon('guides'), t('guides')),
  };
  const recenter = button('reset-view', t('recenter'), () => app.stage.recenter(), icon('recenter'));
  const foot = h('div.foot', null, recenter, tip, h('div.tools', null, tool.hint, tool.cut, tool.guides));
  const status = h('div.status', null, left, rush ? clock : plan.mode === 'zen' ? null : lives);
  const el = h('main.play', null,
    h('div.hud', null,
      button('round', t('back'), () => leave(), icon('back')), name, button('round', t('settings'), () => app.sheet(settingsSheet(app, { restart, leave })), icon('gear'))),
    status, cheer, foot);

  const titleOf = (p: LevelPlan) =>
    p.mode === 'journey' ? t('level', { n: p.number }) : p.mode === 'cube' ? t('cubeTitle', { n: p.number })
      : p.mode === 'daily' ? t('dailyTitle', { date: dateOf(key) }) : p.mode === 'rush' ? t('rushTitle') : t('zenTitle');

  const paint = () => {
    const p = session.plan;
    name.replaceChildren(h('b', null, titleOf(p)), h('small', null, session.endless ? t('board', { n: p.number }) : t(p.rating)));
    left.replaceChildren(icon('arrow'), rush ? String(session.score) : t('left', { n: session.board.left }));
    badge.hint.textContent = String(save.hints);
    badge.hint.className = save.hints ? '' : 'empty';
    badge.cut.textContent = String(save.cuts);
    badge.cut.className = save.cuts ? '' : 'empty';
    tool.cut.classList.toggle('on', session.cutting);
    tool.guides.classList.toggle('on', session.guides);
    tool.guides.setAttribute('aria-pressed', String(session.guides));
    tool.cut.setAttribute('aria-pressed', String(session.cutting));
    tip.textContent = session.cutting ? t('cutPick') : tipText;
    if (rush) {
      clock.textContent = mmss(Math.ceil(session.clock));
      clock.classList.toggle('low', session.clock <= 10);
    }
  };
  const paintKites = () => {
    lives.setAttribute('aria-label', `${session.lives}/${plan.lives}`);
    lives.replaceChildren(...Array.from({ length: plan.lives }, (_, i) => {
      const k = kite();
      if (i < plan.lives - session.lives) k.classList.add('gone');
      return k;
    }));
  };

  let tipText = '';
  if (plan.mode === 'journey' && !resume) {
    tipText = plan.number === 1 ? t('tip1') : plan.number === 2 ? t('tip2') : plan.number === 4 ? t('tip3') : '';
  }

  const session = new Session(app.stage, plan, {
    onChange: () => {
      if (plan.mode === 'journey' && plan.number === 1 && !session.over && session.score && session.score < 2) setTimeout(() => session.point(), 500);
      paint();
    },
    onKiteLost: () => {
      const intact = [...lives.children].filter((k) => !k.classList.contains('gone'));
      const lost = intact[0] as HTMLElement | undefined;
      if (lost) {
        const box = lost.getBoundingClientRect();
        const ghost = kite();
        ghost.classList.add('falling');
        ghost.style.left = `${box.left}px`;
        ghost.style.top = `${box.top}px`;
        el.append(ghost);
        setTimeout(() => ghost.remove(), 1500);
      }
      paintKites();
    },
    onHit: (hit, x, y) => mark(hit, x, y),
    onCombo: (n) => {
      const word = t(n >= 15 ? 'cheer3' : n >= 10 ? 'cheer2' : 'cheer1');
      cheer.replaceChildren(h('div', null, word, h('small', null, `×${n}`)));
    },
    onToast: (text) => app.toast(text),
    onNewBoard: () => { app.setTheme(Session.theme(session.plan)); paint(); measure(); },
    onEnd: (o) => {
      if (o.won || rush) finish(o);
      else app.sheet(loseSheet(o), 'locked');
      aboveSheet();
    },
  }, key, resume, undefined, opts.zen);

  /** Leave a mark where the wrong tap landed: fangs, jaws, scorch. */
  const mark = (hit: Hit, x: number, y: number) => {
    const art = MARKS[hit];
    if (!art) return;
    const wound = h(`div.wound.${hit}`, { style: `left:${x}px;top:${y}px`, 'aria-hidden': 'true' });
    wound.innerHTML = art;
    const haze = h(`div.haze.${hit}`, { 'aria-hidden': 'true' });
    el.append(haze, wound);
    setTimeout(() => { wound.remove(); haze.remove(); }, 1500);
  };

  const restart = () => {
    save.resume = null;
    app.play(rush ? rushLevel(0, Math.floor(Math.random() * 1e6)) : plan, { ...opts, resume: false });
  };
  const leave = () => app.home();

  const finish = (o: Outcome) => {
    const reward = award(o, key);
    ads.cleared();
    app.sheet(rush ? rushResult(o, reward.coins, reward.record) : winSheet(o, reward.coins), 'clear');
    reward.badges.forEach((b, i) => setTimeout(() => {
      app.toast(t('newBadge', { name: t(`badge_${b.id}` as TextKey) }));
      audio.coin();
    }, 1100 + i * 2500));
  };

  /** Leave a result sheet, past an ad if one is due. */
  const moveOn = (go: () => void) => {
    app.closeSheet();
    void ads.between(save.level).catch(() => {}).then(go);
  };
  /** A button that pays out after a rewarded ad. Only there while ads are on. */
  const adButton = (label: string, give: () => void) => {
    if (!ads.on) return null;
    const b = button('plain', label, async () => {
      if (b.disabled || !(await app.watchAd())) return;
      b.disabled = true;
      give();
    }, icon('film'), label);
    return b;
  };

  const fact = (value: string | number, label: string, money = false) => h('div', null, h('b', null, money ? coin() : null, value), label);

  const onward = (o: Outcome): [string, () => void] => {
    const p = o.plan;
    if (p.mode === 'journey') return [t('next'), () => app.play(journeyLevel(p.number + 1), { resume: true })];
    if (p.mode === 'cube') return [t('nextCube'), () => app.play(cubeLevel(p.number + 1), { resume: true })];
    if (p.mode === 'zen') {
      const next = session.nextZen();
      return [t('nextZen'), () => app.play(next, opts)];
    }
    return [t('done'), () => app.home()];
  };

  function winSheet(o: Outcome, coins: number): HTMLElement {
    const [label, go] = onward(o);
    const row = h('div.kites', { 'aria-label': `${o.stars}/${KITES}` }, ...Array.from({ length: KITES }, (_, i) => {
      const k = kite();
      // Fill the middle first, so one kite left still looks deliberate.
      if ([1, 0, 2].indexOf(i) >= o.stars) k.classList.add('gone');
      return k;
    }));
    const what = titleOf(o.plan);
    const earned = fact(`+${coins}`, t('coins'), true);
    const double = coins >= 10 ? adButton(t('doubleAd'), () => {
      save.coins += coins;
      persist();
      audio.coin();
      earned.replaceWith(fact(`+${coins * 2}`, t('coins'), true));
      app.toast(t('doubled'));
    }) : null;
    return h('div.sheet.panel.result', null, plan.mode === 'zen' ? null : row,
      h('h2', null, plan.theme === 'danger' ? t('winDanger') : o.mistakes === 0 && plan.mode !== 'zen' ? t('winPerfect') : t('win')),
      h('div.facts', null, fact(mmss(o.time), t('time')), fact(o.bestCombo, t('combo')), earned),
      h('div.stack', null, arrowButton(label, () => moveOn(go)), double,
        h('div.pair', null,
          button('plain', t('home'), () => moveOn(() => app.home()), icon('home'), t('home')),
          button('plain', t('share'), () => share(t('shareText', { what, time: mmss(o.time), m: o.mistakes })), icon('share'), t('share')))));
  }

  function loseSheet(o: Outcome): HTMLElement {
    const afford = save.coins >= REVIVE_PRICE;
    const back = () => {
      app.closeSheet();
      session.revive();
      measure();
      paintKites();
    };
    const revive = button('plain.solid', `${t('revive')} ${REVIVE_PRICE}`, () => {
      save.coins -= REVIVE_PRICE;
      persist();
      back();
    }, t('revive'), coin(), REVIVE_PRICE);
    revive.disabled = !afford;
    return h('div.sheet.panel.result', null,
      h('div.kites', null, ...Array.from({ length: plan.lives }, () => { const k = kite(); k.classList.add('gone'); return k; })),
      h('h2', null, t('lose')), h('p', { style: 'margin-inline:auto' }, plural(o.left, 'loseBody1', 'loseBody')),
      h('div.stack', null, revive, adButton(t('reviveAd'), back), h('div.pair', null,
        button('plain', t('retry'), () => { app.closeSheet(); restart(); }, icon('retry'), t('retry')),
        button('plain', t('home'), () => { app.closeSheet(); app.home(); }, icon('home'), t('home')))));
  }

  function rushResult(o: Outcome, coins: number, record: boolean): HTMLElement {
    audio.lose();
    return h('div.sheet.panel.result', null,
      h('h2', null, record && o.score > 0 ? t('rushRecord') : t('rushOver')), h('div.score', null, o.score), h('p', { style: 'margin-inline:auto' }, t('rushScore')),
      h('div.facts', null, fact(o.boards, t('boards')), fact(o.bestCombo, t('combo')), fact(`+${coins}`, t('coins'), true)),
      h('div.stack', null, arrowButton(t('rushAgain'), () => moveOn(restart)),
        button('plain', t('home'), () => moveOn(() => app.home()), icon('home'), t('home'))));
  }

  const share = async (text: string) => {
    try {
      await Share.share({ title: 'Arrow Escape', text });
    } catch {
      try { await navigator.clipboard.writeText(text); app.toast(text); } catch { /* the player closed the share sheet */ }
    }
  };

  const measure = () => app.frame(() => status.getBoundingClientRect().bottom + 2, () => foot.getBoundingClientRect().top - 16, 12);
  /** Lift the board clear of the result sheet. */
  const aboveSheet = () => app.frame(() => status.getBoundingClientRect().bottom, () => innerHeight - (document.querySelector<HTMLElement>('.sheet')?.offsetHeight ?? 0) - 78, 40);
  app.setTheme(Session.theme(plan));
  paint();
  paintKites();
  measure();
  app.stage.onMoved = (away) => recenter.classList.toggle('show', away);
  const live = {
    pause: (on: boolean) => { session.paused = on; },
    dispose: () => session.dispose(),
    retext: () => paint(),
  };
  app.current = live;

  if (plan.mode === 'journey' && plan.number === 1 && !resume) setTimeout(() => session.point(), 1500);
  /** Things to say before play starts, one sheet after another. */
  const notes: (() => HTMLElement)[] = [];
  const noted = (id: (typeof save.seen)[number], picture: () => HTMLElement, title: string, text: string) => {
    if (save.seen.includes(id)) return;
    notes.push(() => h('div.sheet.panel', null, picture(), h('h2', null, title), h('p', null, text),
      h('div.stack', null, button('plain.solid', t('gotIt'), () => {
        save.seen.push(id);
        persist();
        nextNote();
      }, t('gotIt')))));
  };
  const nextNote = () => {
    const make = notes.shift();
    if (make) app.sheet(make(), 'normal');
    else app.closeSheet();
  };
  if (plan.mode === 'journey' && !resume) {
    const form = formOf(plan.number);
    if (save.form === 'auto' && form !== 'arrow') noted(`form-${form}`, () => h('div.portrait', null, formIcon(form, vivid(Session.theme(plan)))), t(`formTitle_${form}` as TextKey), t(`formBody_${form}` as TextKey));
    if (plan.theme === 'danger') {
      const deadly = plan.rating === 'deadly';
      notes.push(() => {
        audio.danger();
        return h(deadly ? 'div.sheet.panel.warn.most' : 'div.sheet.panel.warn', null,
          h('div.big-icon', null, icon('skull')), h('h2', null, t(deadly ? 'deadlyTitle' : 'dangerTitle')), h('p', null, t(deadly ? 'deadlyBody' : 'dangerBody')),
          h('div.stack', null, button('plain.solid', t('face'), nextNote, t('face')),
            button('plain', t('notNow'), () => { app.closeSheet(); app.home(); }, t('notNow'))));
      });
    }
  }
  const { intro } = plan;
  if (intro) noted(intro, () => h('div.big-icon', null, icon(INTRO_ICON[intro])), t(`introTitle_${intro}` as TextKey), t(`intro_${intro}` as TextKey));
  if (notes.length) setTimeout(() => { if (app.current === live) nextNote(); }, 900);
  return el;
}
