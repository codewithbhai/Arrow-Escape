import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { LevelPlan } from './core/levels';
import { dayKey } from './core/levels';
import { t } from './data/i18n';
import type { Theme } from './data/themes';
import { ads } from './platform/ads';
import { audio } from './platform/audio';
import { persist, save } from './platform/save';
import type { Stage } from './three/stage';
import { button, coin, h } from './ui/dom';
import { onboardingScreen } from './ui/onboarding';
import { playScreen, type PlayOptions } from './ui/play';
import { awardsScreen, dailyScreen, homeScreen, levelsScreen, styleScreen } from './ui/screens';

export type Route = 'home' | 'levels' | 'style' | 'daily' | 'awards' | 'tour';

/** Hooks a live screen gives the app so it can be paused or cleaned up. */
export interface Live { pause(on: boolean): void; dispose(): void; retext(): void }

/** Owns navigation, sheets, toasts and theming. */
export class App {
  current: Live | null = null;
  route: Route | 'play' = 'home';
  private screen: HTMLElement | null = null;
  private overlay: HTMLElement | null = null;
  private locked = false;
  private toastEl: HTMLElement | null = null;
  private measure: (() => void) | null = null;
  private lastFocus: HTMLElement | null = null;
  private night = false;
  private watching = false;

  constructor(readonly stage: Stage, private readonly root: HTMLElement) {
    addEventListener('resize', () => {
      requestAnimationFrame(() => this.measure?.());
      setTimeout(() => this.statusBar(), 300); // Android forgets the icon colour when a tablet turns
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') this.back(); });
    ads.onCover = (covered) => {
      this.current?.pause(covered || this.hasSheet);
      if (covered) audio.pause();
      else audio.resume();
    };
  }

  private swap(route: App['route'], make: () => HTMLElement): void {
    // A sheet belongs to the screen that opened it.
    this.overlay?.remove();
    this.overlay = null;
    this.current?.dispose();
    this.current = null;
    this.measure = null;
    this.stage.onMoved = () => {};
    this.stage.onFrame = () => {};
    this.route = route;
    const flat = route === 'levels' || route === 'daily' || route === 'awards';
    this.stage.sleep(flat);
    const old = this.screen;
    this.screen = make();
    old?.remove();
    this.root.prepend(this.screen);
    // Layout is only known once the screen is in the page.
    (this.measure as (() => void) | null)?.();
  }

  go(route: Route): void {
    const make = {
      home: homeScreen, levels: levelsScreen, style: styleScreen, daily: dailyScreen, awards: awardsScreen, tour: onboardingScreen,
    }[route];
    this.swap(route, () => make(this));
  }
  home(): void {
    this.go('home');
    this.offerGift();
  }
  play(plan: LevelPlan, opts: PlayOptions): void {
    this.swap('play', () => playScreen(this, plan, opts));
  }

  /** Keep the 3D board between two edges of the current layout. */
  frame(top: () => number, bottom: () => number, side: number, left = () => side): void {
    this.measure = () => {
      const b = bottom();
      this.stage.setInsets({ top: top(), bottom: Math.max(0, innerHeight - b), left: left(), right: side });
    };
    void document.fonts?.ready.then(() => this.measure?.());
  }

  setTheme(theme: Theme): void {
    const set: Record<string, string> = {
      '--sky1': theme.sky[0], '--sky2': theme.sky[1], '--sky3': theme.sky[2], '--sun': theme.sun, '--ink': theme.ink, '--cta': theme.cta,
      '--cta-ink': theme.ctaInk, '--panel': theme.panel, '--panel-ink': theme.panelInk, '--panel-soft': theme.panelSoft,
      '--slab': theme.slab, '--inlay': theme.inlay, '--under': theme.under,
    };
    for (const [k, v] of Object.entries(set)) document.documentElement.style.setProperty(k, v);
    const calm = save.settings.calm ? ' calm' : '';
    document.body.className = `theme-${theme.id}${theme.night ? ' night' : ''}${calm}`;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.sky[0]);
    audio.setTheme(theme);
    this.night = theme.night === true;
    this.statusBar();
  }

  private statusBar(): void {
    if (Capacitor.isNativePlatform()) void StatusBar.setStyle({ style: this.night ? Style.Dark : Style.Light }).catch(() => {});
  }

  applySettings(): void {
    const s = save.settings;
    document.documentElement.lang = s.lang;
    document.body.classList.toggle('calm', s.calm);
    this.stage.configure({ saver: s.saver, calm: s.calm });
    audio.applySettings();
  }
  /** Redraw the screen behind the settings sheet after a language change. */
  refreshText(): void {
    if (this.route === 'play') this.current?.retext();
    else if (this.route !== 'tour') this.go(this.route);
  }

  /** `locked` sheets need a choice; `clear` ones leave the board fully visible. */
  sheet(content: HTMLElement, kind: 'normal' | 'locked' | 'clear' = 'normal'): void {
    if (!this.overlay) this.lastFocus = document.activeElement as HTMLElement | null;
    this.overlay?.remove();
    this.locked = kind !== 'normal';
    this.current?.pause(true);
    content.setAttribute('role', 'dialog');
    content.setAttribute('aria-modal', 'true');
    this.overlay = h(kind === 'clear' ? 'div.scrim.clear' : 'div.scrim', {
      onclick: (e) => { if (e.target === this.overlay && !this.locked) this.closeSheet(); },
    }, content);
    this.root.append(this.overlay);
    content.tabIndex = -1;
    content.style.outline = 'none';
    content.focus({ preventScroll: true });
  }
  closeSheet(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.current?.pause(false);
    this.lastFocus?.focus?.({ preventScroll: true });
  }

  /** Play a rewarded ad and say so if there is none to play. */
  async watchAd(): Promise<boolean> {
    if (this.watching) return false;
    this.watching = true;
    this.toast(t('adWait'));
    const earned = await ads.reward().catch(() => false);
    this.watching = false;
    this.toastEl?.remove();
    if (!earned) this.toast(t('adNone'));
    return earned;
  }

  toast(text: string): void {
    this.toastEl?.remove();
    const el = h(this.overlay ? 'div.toast.high' : 'div.toast', { role: 'status' }, h('div', null, text));
    this.toastEl = el;
    this.root.append(el);
    setTimeout(() => el.remove(), 2400);
  }

  get hasSheet(): boolean {
    return this.overlay !== null;
  }

  /** The system back button. Returns false when the app should close. */
  back(): boolean {
    if (this.overlay) {
      if (this.locked) { this.closeSheet(); this.home(); }
      else this.closeSheet();
      return true;
    }
    if (this.route === 'home' || this.route === 'tour') return false;
    this.home();
    return true;
  }

  private offerGift(): void {
    const today = dayKey(new Date());
    if (save.gift === today || !save.stats.boards) return;
    const n = 40;
    setTimeout(() => {
      if (this.route !== 'home' || this.overlay || save.gift === today) return;
      const big = coin();
      big.style.cssText = 'width:84px;height:84px;margin-bottom:12px';
      this.sheet(h('div.sheet.panel', { style: 'text-align:center' }, big, h('h2', null, t('gift')), h('p', { style: 'margin-inline:auto' }, t('giftBody', { n })),
        h('div.stack', null, button('plain.solid', t('take'), () => {
          save.gift = today;
          save.coins += n;
          persist();
          audio.coin();
          this.closeSheet();
          this.go('home');
        }, t('take')))));
    }, 900);
  }
}
