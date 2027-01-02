import type { App } from '../app';
import { cubeLevel, dailyLevel, dayKey, formOf, isDanger, isDeadly, journeyLevel, PER_WORLD, rushLevel, themeOf, zenLevel, type ZenSize } from '../core/levels';
import { BADGES } from '../data/badges';
import { FORMS, type FormId } from '../data/forms';
import { locale, t, type TextKey } from '../data/i18n';
import { SKINS, type Skin, type SkinId } from '../data/skins';
import { themeById, THEMES, type ThemeId, type Theme } from '../data/themes';
import { homeDemo, skinDemo } from '../game/demo';
import { MAX_POWER, nextTrail, powerBonus, powerLevel, powerPrice } from '../game/power';
import { streakOf } from '../game/progress';
import { ads } from '../platform/ads';
import { audio } from '../platform/audio';
import { persist, resetSave, save } from '../platform/save';
import { arrowButton, button, coin, h, icon, kite, type IconName } from './dom';

export const currentTheme = () => themeById(save.theme === 'auto' ? themeOf(save.level) : save.theme);

export const currentForm = (): FormId => (save.form === 'auto' ? formOf(save.level) : save.form);

const purse = (app: App) => button('purse', `${save.coins} ${t('coins')}`, () => app.sheet(coinSheet(app)), coin(), save.coins.toLocaleString('en-IN'));
/** Coins for one rewarded ad. */
const AD_COINS = 50;
const bar = (app: App, title: string) =>
  h('div.bar', null, button('round', t('back'), () => app.home(), icon('back')), h('h1', null, title), purse(app));

/* ---------- home (dashboard) ---------- */

export function homeScreen(app: App): HTMLElement {
  const theme = currentTheme();
  app.setTheme(theme);
  const today = dayKey(new Date());
  const r = save.resume;
  const resuming = r?.mode === 'journey' && r.number === save.level && r.removed.length > 0;
  const streak = streakOf(save.daily);
  const mode = (name: IconName, title: string, sub: string, go: () => void, fresh = false) =>
    button(fresh ? 'mode.new' : 'mode', `${title}, ${sub}`, go, icon(name), h('strong', null, title), h('small', null, sub));

  const title = h('h1.title', null, h('b', null, t('arrow')), h('b', null, t('escape')));
  const low = h('div.low', null,
    arrowButton(t(resuming ? 'resume' : 'play', { n: save.level }), () => app.play(journeyLevel(save.level), { resume: true })),
    h('div.modes', null,
      mode('calendar', t('daily'), save.daily[today] ? (streak > 1 ? t('streak', { n: streak }) : t('dailyDone')) : t('dailyNew'), () => app.go('daily'), !save.daily[today]),
      mode('cube', t('cube'), t('cubeNo', { n: save.cube }), () => app.play(cubeLevel(save.cube), { resume: true })),
      mode('rush', t('rush'), save.rushBest ? t('rushBest', { n: save.rushBest }) : t('rushNone'), () => app.sheet(rushSheet(app))),
      mode('zen', t('zen'), t('zenSub'), () => app.sheet(zenSheet(app)))),
    h('nav.dock', null,
      button('', t('levels'), () => app.go('levels'), icon('levels'), t('levels')),
      button('', t('style'), () => app.go('style'), icon('style'), t('style')),
      button('', t('awards'), () => app.go('awards'), icon('awards'), t('awards'))));
  const el = h('main.home', null,
    h('div.bar', null, purse(app), button('round', t('settings'), () => app.sheet(settingsSheet(app)), icon('gear'))),
    title, h('div.hero'), low);

  homeDemo(app.stage, theme, currentForm());
  const wide = matchMedia('(min-aspect-ratio: 5/4)'); // the cube sits beside the buttons, not above them
  app.frame(
    () => (wide.matches ? 30 : title.getBoundingClientRect().bottom - 6),
    () => (wide.matches ? innerHeight - 30 : low.getBoundingClientRect().top - 4),
    26, () => (wide.matches ? low.getBoundingClientRect().right : 26));
  return el;
}

/* ---------- coins ---------- */

function coinSheet(app: App): HTMLElement {
  const big = coin();
  big.classList.add('big');
  const watch = button('plain.solid', t('coinsAd', { n: AD_COINS }), async () => {
    if (!(await app.watchAd())) return;
    save.coins += AD_COINS;
    persist();
    audio.coin();
    app.closeSheet();
    app.toast(t('coinsGot', { n: AD_COINS }));
    app.refreshText();
  }, icon('film'), t('coinsAd', { n: AD_COINS }));
  return h('div.sheet.panel.coins', null, big, h('h2', null, save.coins.toLocaleString('en-IN')), h('p', null, t('coinsBody')),
    h('div.stack', null, ads.on ? watch : null, button(ads.on ? 'plain' : 'plain.solid', t('close'), () => app.closeSheet(), t('close'))));
}

/* ---------- mode sheets ---------- */

function rushSheet(app: App): HTMLElement {
  return h('div.sheet.panel', null,
    h('div.big-icon', null, icon('rush')), h('h2', null, t('rush')), h('p', null, t('rushIntro')),
    h('div.stack', null, arrowButton(t('start'), () => { app.closeSheet(); app.play(rushLevel(0, seed()), {}); })));
}

function zenSheet(app: App): HTMLElement {
  const start = (size: ZenSize) => () => { app.closeSheet(); app.play(zenLevel(size, 0, seed()), { zen: size }); };
  return h('div.sheet.panel', null,
    h('div.big-icon', null, icon('zen')), h('h2', null, t('zen')), h('p', null, t('zenIntro')),
    h('div.stack', null, ...(['small', 'medium', 'large'] as const).map((s) => button('plain', t(s), start(s), t(s)))));
}
const seed = () => Math.floor(Math.random() * 1e6);

/* ---------- levels ---------- */

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Worlds drawn at a time; the journey has no end, so the map shows a stretch of it. */
const STRETCH = 12;

export function levelsScreen(app: App, from?: number): HTMLElement {
  const now = Math.floor((save.level - 1) / PER_WORLD);
  const start = from ?? Math.max(0, now - STRETCH + 2);
  const worlds = Math.max(THEMES.length, now + 3);
  const scroll = h('div.scroll');
  let here: HTMLElement | null = null;
  if (start > 0) {
    scroll.append(button('plain.earlier', t('earlier'), () => {
      const back = Math.max(0, start - STRETCH);
      const next = levelsScreen(app, back);
      el.replaceWith(next);
      requestAnimationFrame(() => next.querySelectorAll('.world')[start - back - 1]?.scrollIntoView({ block: 'end' }));
    }, t('earlier')));
  }
  for (let w = start; w < worlds; w++) {
    const theme = THEMES[w % THEMES.length];
    const first = w * PER_WORLD + 1;
    const trail = h('div.trail');
    // Five rows of four, joined into one long arrow that turns at each end.
    const spot = (i: number) => {
      const row = Math.floor(i / 4), k = i % 4;
      return { x: 54 + (row % 2 ? 3 - k : k) * 84, y: 38 + row * 84 };
    };
    const d = Array.from({ length: PER_WORLD }, (_, i) => `${i ? 'L' : 'M'}${spot(i).x} ${spot(i).y}`).join('');
    const end = spot(PER_WORLD - 1);
    const done = Math.min(PER_WORLD, Math.max(0, save.level - first));
    const all = done === PER_WORLD;
    const track = theme.slab, fill = theme.arrows[0];
    trail.innerHTML = `<svg viewBox="0 0 360 452" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="${d}L${end.x} ${end.y + 26}" stroke="${track}" stroke-width="56"/>
      <path d="M${end.x - 36} ${end.y + 34}h72l-36 38z" fill="${all ? fill : track}" stroke="${all ? fill : track}" stroke-width="14"/>
      ${done > 0 ? `<path d="${d}${all ? `L${end.x} ${end.y + 30}` : ''}" stroke="${fill}" stroke-width="44" stroke-dasharray="${all ? 5000 : Math.max(0.1, (done - 1) * 84)} 9999"/>` : ''}
    </svg>`;
    for (let i = 0; i < PER_WORLD; i++) {
      const n = first + i;
      const { x, y } = spot(i);
      const stars = save.stars[n] ?? 0;
      const state = n === save.level ? 'now' : n < save.level ? 'has' : 'shut';
      const danger = isDanger(n);
      const cls = `node.${state}${danger ? '.danger' : n % 10 === 0 ? '.cube' : ''}${isDeadly(n) ? '.deadly' : ''}${n > 999 ? '.long' : ''}`;
      const inner = [danger ? icon('skull') : null, danger ? h('b', null, n) : n, stars ? h('span.marks', null, ...[1, 2, 3].map((s) => h(s <= stars ? 'i' : 'i.off'))) : null];
      const node = button(cls, danger ? `${t('level', { n })}, ${t(isDeadly(n) ? 'deadly' : 'danger')}` : t('level', { n }), () => app.play(journeyLevel(n), { resume: n === save.level }), ...inner);
      node.style.left = `${(x / 360) * 100}%`;
      node.style.top = `${(y / 452) * 100}%`;
      if (state === 'shut') node.disabled = true;
      if (state === 'now') here = node;
      trail.append(node);
    }
    const nodeInk = luminance(fill) > 0.4 ? theme.panelInk : '#ffffff';
    const form = formOf(first);
    scroll.append(h(theme.pale ? 'section.world.light' : 'section.world', {
      vars: {
        '--sky1': theme.sky[0], '--sky2': theme.sky[1], '--sky3': theme.sky[2], '--ink': theme.ink, '--slab': theme.slab, '--cta': theme.cta,
        '--cta-ink': theme.ctaInk, '--panel': theme.panel, '--panel-ink': theme.panelInk, '--node-ink': nodeInk,
      },
    },
    h('header', null, h('h2', null, t(`world_${theme.id}` as TextKey)), h('p', null, w < THEMES.length ? t(`worldSub_${theme.id}` as TextKey) : t('worldSub_later')),
      h('span.look', null, formIcon(form, vivid(theme)), t(`form_${form}` as TextKey))),
    trail));
  }
  if (from === undefined) requestAnimationFrame(() => here?.scrollIntoView({ block: 'center' }));
  const el = h('main.page.map', null, bar(app, t('levels')), scroll);
  return el;
}

/* ---------- style ---------- */

/** A small drawing of each form, tail at the left and head at the right. */
/** The world's first arrow colour that can be seen on a pale panel. Some worlds lead with white. */
export function vivid(theme: Theme): string {
  return theme.arrows.find((c) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    return r * 0.3 + g * 0.59 + b * 0.11 < 205;
  }) ?? theme.cta;
}

export function formIcon(form: FormId, color: string): HTMLElement {
  const wavy = 'M7 34c6-14 12 6 19-6 4-7 9-9 15-9';
  const line = (d: string, c: string, w: number, extra = '') => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;
  const dot = (x: number, y: number, r: number, c: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const art: Record<FormId, string> = {
    arrow: `${line('M9 38V24a10 10 0 0 1 10-10h17', color, 11)}<path d="M37 4 54 14 37 24z" fill="${color}" stroke="${color}" stroke-width="5" stroke-linejoin="round"/>`,
    snake: `${line(wavy, color, 10)}${line(wavy, '#0006', 4, 'stroke-dasharray="0.1 8"')}<ellipse cx="46" cy="18" rx="11" ry="8.5" fill="${color}"/>${dot(46, 13.5, 2.6, '#fff')}${dot(47, 13.5, 1.3, '#111')}<path d="M56 19h4m-1 0 2.5-2m-2.5 2 2.5 2" stroke="#e5143f" stroke-width="1.8" stroke-linecap="round"/>`,
    train: `<path d="M4 20h13v14H4zM20 20h13v14H20z" fill="${color}" stroke="${color}" stroke-width="3" stroke-linejoin="round"/><path d="M37 14h9v6h9l4 14H37z" fill="${color}" stroke="${color}" stroke-width="3" stroke-linejoin="round"/><path d="M6.5 23h8v4h-8zM22.5 23h8v4h-8zM39 17h5v5h-5z" fill="#fff3bd"/>${[8, 14, 24, 30, 41, 47, 54].map((x) => dot(x, 37, 2.8, '#2a2622')).join('')}<path d="M50 11h4v8h-4z" fill="#2a2622"/>`,
    caterpillar: `${[8, 17, 26, 35].map((x, i) => dot(x, i % 2 ? 24 : 29, 7.5, color) + (i % 2 ? dot(x, 24, 7.5, '#ffffff73') : '')).join('')}${dot(47, 24, 10, color)}${dot(50, 21, 3.2, '#fff')}${dot(51, 21, 1.6, '#111')}<path d="M44 15l-2-7M51 15l3-7" stroke="#1a1420" stroke-width="2" stroke-linecap="round"/>`,
    shark: `<path d="M9 14c3 5 3 15 0 21 5-2 8-5 10-8 12 9 30 7 42-4-12-9-29-12-42-3-2-3-5-5-10-6z" fill="${color}"/><path d="M29 18 36 5l4 13z" fill="${color}"/>${dot(49, 20, 2.2, '#fff')}${dot(49.5, 20, 1.2, '#111')}<path d="M42 18v8M38.5 18v8" stroke="#0005" stroke-width="1.6"/><path d="M47 28l9-2" stroke="#fff" stroke-width="2.4" stroke-dasharray="2 1.2"/>`,
    dragon: `${line(wavy, color, 9)}<path d="M13 22l3-7 3 8M25 20l4-7 2 9M34 14l5-6v8" fill="#ffd166"/><path d="M38 24c-3-8 3-14 9-12l12 7-2 7-9 1z" fill="${color}"/><path d="M43 13 35 4l12 6z" fill="#ffd166"/>${dot(48, 17, 2, '#fff36b')}`,
    rocket: `<path d="M4 23c8-5 18-6 26-6v13c-8 0-18-1-26-7z" fill="#ffb02e"/><path d="M12 23c6-3 12-3 18-3v7c-6 0-12-1-18-4z" fill="#fff3b0"/><path d="M30 13h14c7 1 12 5 16 10.5C56 29 51 33 44 34H30z" fill="${color}"/><path d="M34 13 27 5v9zM34 34l-7 8v-9z" fill="#ff3b4e"/>${dot(44, 23.5, 4.4, '#fff')}${dot(44, 23.5, 2.9, '#3fb7ff')}`,
  };
  const span = h('span.look-art', { 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 62 46" fill="none">${art[form]}</svg>`;
  return span;
}

function swatch(skin: Skin, palette: string[]): string {
  const [a] = skin.tones ?? palette;
  const b = skin.tones?.[1] ?? '#fff6e6';
  const id = `sw-${skin.id}`;
  const body = 'M12 38V22a10 10 0 0 1 10-10h16';
  const over: Record<number, string> = {
    0: '', 1: `<path d="${body}" stroke="${b}" stroke-dasharray="5 6"/>`,
    2: `<path d="${body}" stroke="${b}" stroke-width="4" stroke-dasharray="0.1 7" stroke-linecap="round"/>`,
    3: '', 4: `<path d="${body}" stroke="#0005" stroke-dasharray="1.5 9"/>`,
    12: `<path d="${body}" stroke="#1a0d0c" stroke-dasharray="7 3"/>`, 13: `<path d="${body}" stroke="#140f45" stroke-opacity=".8"/><path d="${body}" stroke="#fff" stroke-width="3" stroke-dasharray="0.1 9" stroke-linecap="round"/>`,
    14: `<path d="${body}" stroke="#17110b" stroke-dasharray="3 6"/>`, 15: `<path d="${body}" stroke="#fff" stroke-opacity=".7" stroke-dasharray="4 4 2 6"/>`, 5: `<path d="${body}" stroke="#0c9aa0" stroke-opacity=".75" stroke-dasharray="12 12"/>`,
  };
  const main = skin.pattern === 3
    ? `<path d="${body}" stroke="${a}" stroke-width="13" stroke-dasharray="0.1 9.4" stroke-linecap="round"/>`
    : `<path d="${body}" stroke="${skin.metalness > 0.5 ? `url(#${id})` : a}" stroke-width="12" stroke-linecap="round"/>`;
  const glow = skin.glow > 0.3 ? `<path d="${body}" stroke="${a}" stroke-opacity=".32" stroke-width="22" stroke-linecap="round"/>` : '';
  return `<svg class="swatch" viewBox="0 0 62 46" fill="none" stroke-width="12" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".45" stop-color="${a}"/><stop offset=".6" stop-color="#3a2a18"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>${glow}${main}${over[skin.pattern] ?? ''}<path d="M38 3.5 53 12 38 20.5z" fill="${a}" stroke="${a}" stroke-width="5" stroke-linejoin="round"/></svg>`;
}

/** Arrow power: one upgrade after another, each needing a level and some coins. */
function powerCard(app: App, spend: (price: number) => boolean, redraw: () => void): HTMLElement {
  const p = save.power;
  const full = p >= MAX_POWER;
  const need = powerLevel(p), price = powerPrice(p);
  const ready = save.level >= need;
  const next = nextTrail(p);
  const go = full ? h('span.full', null, t('powerMax'))
    : ready ? button('plain.solid', `${t('upgrade')} ${price}`, () => {
      if (!spend(price)) return;
      save.power++;
      persist();
      audio.unlock();
      redraw();
    }, t('upgrade'), coin(), price)
      : button('plain', t('unlockAt', { n: need }), () => app.toast(t('unlockAt', { n: need })), icon('lock'), t('levelNeed', { n: need }));
  return h('section.power', null,
    h('span.bolt', null, icon('power')),
    h('div', null, h('strong', null, t('power', { n: p })), h('p', null, p > 1 ? t('powerNow', { n: powerBonus(p) }) : t('powerFirst')),
      next ? h('p', null, t('powerNext', { trail: t(`trail_${next[1]}` as TextKey), n: next[0] })) : null),
    go);
}

export function styleScreen(app: App): HTMLElement {
  let trying: SkinId = save.skin;
  let shape: FormId | 'auto' = save.form;
  const shapeNow = () => (shape === 'auto' ? formOf(save.level) : shape);
  const el = h('main.shop');
  const show = () => skinDemo(app.stage, currentTheme(), trying, shapeNow());
  const draw = () => {
    const keep = [...el.querySelectorAll('.rack')].map((r) => r.scrollLeft);
    const top = el.querySelector('.panel')?.scrollTop ?? 0;
    const theme = currentTheme();
    app.setTheme(theme);
    const wares = SKINS.map((s) => {
      const owned = save.skins.includes(s.id);
      const label = t(`skin_${s.id}` as TextKey);
      const b = button('ware', label, () => { trying = s.id; if (owned) { save.skin = s.id; persist(); } draw(); show(); });
      b.innerHTML = swatch(s, [vivid(theme)]);
      b.append(label, h('small', null, ...(owned ? [save.skin === s.id ? icon('check') : '', t(save.skin === s.id ? 'using' : 'use')]
        : save.level < s.from ? [icon('lock'), t('levelNeed', { n: s.from })] : [coin(), s.price])));
      b.setAttribute('aria-pressed', String(trying === s.id));
      return b;
    });
    const looks = (['auto', ...FORMS.map((f) => f.id)] as const).map((id) => {
      const form = FORMS.find((f) => f.id === id);
      const owned = !form || save.forms.includes(form.id);
      const label = form ? t(`form_${form.id}` as TextKey) : t('auto');
      const b = button('ware', label, () => {
        shape = id;
        if (owned) { save.form = id; persist(); }
        draw();
        show();
      }, formIcon(form?.id ?? formOf(save.level), vivid(theme)), label,
      h('small', null, ...(owned ? [save.form === id ? icon('check') : '', t(save.form === id ? 'using' : 'use')]
        : save.level < form.from ? [icon('lock'), t('levelNeed', { n: form.from })] : [coin(), form.price])));
      b.setAttribute('aria-pressed', String(shape === id));
      return b;
    });
    const world = (id: ThemeId | 'auto', i: number) => {
      const th = id === 'auto' ? themeById(themeOf(save.level)) : themeById(id);
      const need = id === 'auto' ? 0 : i * PER_WORLD + 1;
      const open = save.level >= need;
      const label = id === 'auto' ? t('auto') : t(`world_${id}` as TextKey);
      const b = button('ware', label, () => {
        if (!open) { app.toast(t('unlockAt', { n: need })); return; }
        save.theme = id;
        persist();
        draw();
        show();
      }, h('span.patch', { style: `background:linear-gradient(${th.sky.join(',')});--s:${th.slab};--u:${th.under}` }), label,
      h('small', null, open ? (save.theme === id ? icon('check') : null) : icon('lock'), open ? (save.theme === id ? t('using') : t('use')) : need));
      b.setAttribute('aria-pressed', String(save.theme === id));
      return b;
    };
    const pack = (name: IconName, label: string, price: number, give: () => void) =>
      button('ware', label, () => { if (spend(price)) { give(); app.toast(t('bought')); draw(); } }, h('span.icon', { style: 'width:46px;height:46px' }, icon(name)), label, h('small', null, coin(), price));
    const spend = (price: number): boolean => {
      if (save.coins < price) {
        audio.dull();
        if (ads.on) app.sheet(coinSheet(app));
        app.toast(t('noCoins', { n: price - save.coins }));
        return false;
      }
      save.coins -= price;
      persist();
      audio.coin();
      return true;
    };
    const skin = SKINS.find((s) => s.id === trying)!;
    const owned = save.skins.includes(trying);
    /** The buy button under a rack, or the level still needed. */
    const buy = (label: string, from: number, price: number, give: () => void) => h('div.act', null, save.level < from
      ? button('plain', t('unlockAt', { n: from }), () => app.toast(t('unlockAt', { n: from })), icon('lock'), t('unlockAt', { n: from }))
      : button('plain.solid', `${label} ${price}`, () => {
        if (!spend(price)) return;
        give();
        persist();
        draw();
      }, label, coin(), price));
    const look = FORMS.find((f) => f.id === shape);
    el.replaceChildren(
      bar(app, t('style')),
      h('div.panel', null,
        powerCard(app, spend, draw),
        h('h2', null, t('formsHead')), h('div.rack', null, ...looks),
        look && !save.forms.includes(look.id) ? buy(t(`form_${look.id}` as TextKey), look.from, look.price, () => { save.forms.push(look.id); save.form = look.id; }) : null,
        h('h2', null, t('arrowsHead')), h('div.rack', null, ...wares),
        owned ? null : buy(t(`skin_${trying}` as TextKey), skin.from, skin.price, () => { save.skins.push(trying); save.skin = trying; }),
        h('h2', null, t('worldsHead')), h('div.rack', null, world('auto', 0), ...THEMES.map((th, i) => world(th.id, i))),
        h('h2', null, t('toolsHead')), h('div.rack', null,
          pack('hint', t('hintPack'), 90, () => { save.hints += 3; persist(); }),
          pack('cut', t('cutPack'), 140, () => { save.cuts += 2; persist(); }))));
    el.querySelectorAll('.rack').forEach((r, i) => { r.scrollLeft = keep[i] ?? 0; });
    el.querySelector('.panel')!.scrollTop = top;
  };
  draw();
  show();
  app.frame(() => 84, () => el.querySelector('.panel')!.getBoundingClientRect().top - 12, 40);
  return el;
}

/* ---------- daily ---------- */

export function dailyScreen(app: App): HTMLElement {
  const today = new Date();
  const todayKey = dayKey(today);
  let shown = new Date(today.getFullYear(), today.getMonth(), 1);
  let picked = todayKey;
  const el = h('main.page.daily');
  const draw = () => {
    const y = shown.getFullYear(), m = shown.getMonth();
    const days = new Date(y, m + 1, 0).getDate();
    const lead = shown.getDay();
    const week = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'narrow' }));
    const next = button('round', '>', () => { shown = new Date(y, m + 1, 1); draw(); }, icon('back'));
    next.disabled = y === today.getFullYear() && m === today.getMonth();
    const cells = Array.from({ length: days }, (_, i) => {
      const key = dayKey(new Date(y, m, i + 1));
      const b = button(`day${save.daily[key] ? '.done' : ''}${key === picked ? '.picked' : ''}`, key, () => { picked = key; draw(); }, h('b', null, i + 1));
      b.disabled = key > todayKey;
      return b;
    });
    const n = streakOf(save.daily);
    const date = new Date(`${picked}T12:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long' });
    const label = picked === todayKey ? t(save.daily[todayKey] ? 'playedToday' : 'playToday') : t('dailyPick', { date });
    el.replaceChildren(bar(app, t('daily')), h('div.scroll', null,
      h(n ? 'p.streak' : 'p.streak.none', null, n ? t(n === 1 ? 'streak1' : 'streak', { n }) : t('streak0')),
      h('section.month', null,
        h('header', null, button('round', '<', () => { shown = new Date(y, m - 1, 1); draw(); }, icon('back')),
          h('span', null, shown.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })), next),
        h('div.days', null, ...week.map((d) => h('span', null, d)), ...Array.from({ length: lead }, () => h('i')), ...cells)),
      arrowButton(label, () => app.play(dailyLevel(picked), { resume: true, key: picked }))));
  };
  draw();
  return el;
}

/* ---------- awards ---------- */

export function awardsScreen(app: App): HTMLElement {
  const s = save.stats;
  const h1 = Math.floor(s.seconds / 3600), m1 = Math.floor((s.seconds % 3600) / 60);
  const played = h1 ? t('hoursMinutes', { h: h1, m: m1 }) : t('minutes', { m: m1 });
  const tile = (value: string | number, label: string) => h('div', null, h('b', null, value), label);
  return h('main.page', null, bar(app, t('awards')), h('div.scroll', null,
    h('div.tally', null,
      tile(s.arrows.toLocaleString('en-IN'), t('statArrows')), tile(s.boards, t('statBoards')), tile(s.perfect, t('statPerfect')), tile(played, t('statTime'))),
    h('ul.badges.panel', null, ...BADGES.map((b) => {
      const got = save.badges.includes(b.id);
      const k = kite();
      if (!got) k.classList.add('gone');
      return h('li', null, k, h('strong', null, t(`badge_${b.id}` as TextKey)),
        h('em', null, ...(got ? [icon('check')] : [`${Math.min(b.value(save), b.goal).toLocaleString('en-IN')}/${b.goal.toLocaleString('en-IN')}`])),
        h('small', null, t(`badgeSub_${b.id}` as TextKey)));
    }))));
}

/* ---------- settings ---------- */

/** Google Play asks for the policy inside the app as well as on the web. Keep it in step with docs/privacy.html. */
function privacySheet(app: App): HTMLElement {
  return h('div.sheet.panel', null,
    h('h2', null, t('privacy')),
    ...(['privacy1', 'privacy2', 'privacy3', 'privacy4', 'privacy5', 'privacy6', 'privacy7', 'privacy8'] as const).map((k) => h('p', null, t(k))),
    h('div.stack', null, button('plain.solid', t('close'), () => app.sheet(settingsSheet(app)), t('close'))));
}

export function settingsSheet(app: App, inGame?: { restart(): void; leave(): void }): HTMLElement {
  const s = save.settings;
  const toggle = (key: 'sound' | 'music' | 'haptics' | 'calm' | 'saver' | 'mono') => {
    const b = button('row', t(key), () => {
      s[key] = !s[key];
      b.setAttribute('aria-checked', String(s[key]));
      persist();
      app.applySettings();
    }, t(key), h('span.switch'));
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(s[key]));
    return b;
  };
  const lang = (id: 'en' | 'hi', label: string) => {
    const b = button('', label, () => {
      if (s.lang === id) return;
      s.lang = id;
      persist();
      app.applySettings();
      app.sheet(settingsSheet(app, inGame));
      app.refreshText();
    }, label);
    b.setAttribute('aria-pressed', String(s.lang === id));
    return b;
  };
  return h('div.sheet.panel', null,
    h('h2', null, t('settings')),
    inGame ? h('div.stack.pair', { style: 'margin-top:18px' },
      button('plain', t('retry'), () => { app.closeSheet(); inGame.restart(); }, icon('retry'), t('retry')),
      button('plain', t('quit'), () => { app.closeSheet(); inGame.leave(); }, icon('home'), t('quit'))) : null,
    h('div.rows', null, toggle('sound'), toggle('music'), toggle('haptics'), toggle('calm'), toggle('saver'), toggle('mono'),
      h('div.row', null, t('language'), h('span.pick', null, lang('en', 'English'), lang('hi', 'हिन्दी')))),
    h('div.stack', null,
      button('plain', t('how'), () => app.sheet(howSheet(app)), t('how')),
      inGame ? null : button('plain', t('privacy'), () => app.sheet(privacySheet(app)), t('privacy')),
      !inGame && ads.privacyChoices ? button('plain', t('adPrivacy'), () => void ads.changePrivacy(), t('adPrivacy')) : null,
      inGame ? null : button('plain', t('reset'), () => app.sheet(resetSheet(app)), t('reset')),
      button('plain.solid', t('close'), () => app.closeSheet(), t('close'))));
}

function howSheet(app: App): HTMLElement {
  return h('div.sheet.panel', null, h('h2', null, t('how')), h('p', null, t('howBody')), h('p', null, t('tip2')), h('p', null, t('tip3')),
    h('div.stack', null, button('plain.solid', t('gotIt'), () => app.closeSheet(), t('gotIt'))));
}

function resetSheet(app: App): HTMLElement {
  return h('div.sheet.panel', null, h('h2', null, t('reset')), h('p', null, t('resetAsk')), h('div.stack', null,
    button('plain.solid', t('cancel'), () => app.closeSheet(), t('cancel')),
    button('plain', t('resetYes'), () => { resetSave(); app.closeSheet(); app.home(); }, t('resetYes'))));
}
