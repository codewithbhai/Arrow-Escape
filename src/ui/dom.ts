import { audio } from '../platform/audio';
import { buzz } from '../platform/haptics';

type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & { onclick?: (e: MouseEvent) => void };

/** h('button.tool.big', { onclick }, icon('hint'), 'Hint') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name) as HTMLElementTagNameMap[K];
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') el.style.cssText = String(v);
    else if (k === 'vars') for (const [n, x] of Object.entries(v as Record<string, string>)) el.style.setProperty(n, x);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const PATHS = {
  back: '<path d="M15 4.5 7.5 12l7.5 7.5"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/><circle cx="12" cy="12" r="6.6"/>',
  hint: '<path d="M9 17.5c0-2.2-3-3.6-3-7.4a6 6 0 0 1 12 0c0 3.8-3 5.2-3 7.4z"/><path d="M9.6 20.8h4.8"/><path d="M10 11.2l2 1.8 2-1.8"/>',
  cut: '<circle cx="6.2" cy="6.8" r="2.7"/><circle cx="6.2" cy="17.2" r="2.7"/><path d="M8.6 8.2 20 17.5M8.6 15.8 20 6.5"/>',
  guides: '<path d="M3.5 12h2.4M8.6 12H11M13.6 12H16"/><path d="M16.2 7.4 21 12l-4.8 4.6z" fill="currentColor"/>',
  recenter: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
  calendar: '<rect x="3.8" y="5.2" width="16.4" height="15" rx="3"/><path d="M3.8 10h16.4M8.3 3v4M15.7 3v4"/><path d="M12 12.4l2.4 2.8-2.4 2.8-2.4-2.8z" fill="currentColor"/>',
  cube: '<path d="M12 2.9 20 7.4v9.2l-8 4.5-8-4.5V7.4z"/><path d="M4.2 7.6 12 12l7.8-4.4M12 12v9"/>',
  rush: '<circle cx="12" cy="13.4" r="7.6"/><path d="M12 9.2v4.4l2.8 1.8M9.6 2.8h4.8M18.6 5.6l1.6 1.6"/>',
  zen: '<path d="M12 19.5c-5 0-8.4-2.6-9.2-6.9 2.4-.2 4.4.4 5.8 1.6C8 11 9.4 7.2 12 4.5c2.6 2.7 4 6.5 3.4 9.7 1.4-1.2 3.4-1.8 5.8-1.6-.8 4.3-4.2 6.9-9.2 6.9z"/>',
  levels: '<path d="M4 5.5h11.5a3.4 3.4 0 0 1 0 6.8h-7a3.4 3.4 0 0 0 0 6.8H18"/><path d="M16.2 15.6 20.4 19l-4.2 3.4z" fill="currentColor"/>',
  style: '<path d="M4.2 19.8c3.6.4 6-.6 6-3.2a2.6 2.6 0 0 0-2.7-2.6c-2.5 0-2.3 3.4-3.3 5.8z"/><path d="M10 13.6 18.6 4a1.7 1.7 0 0 1 2.5 2.3l-9 9.2"/>',
  awards: '<path d="M7.5 4h9v5.4a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 5.6H4.2c0 3 1.2 4.8 3.6 5M16.5 5.6h3.3c0 3-1.2 4.8-3.6 5M12 14v3.6M8.4 20.4h7.2"/>',
  check: '<path d="M5 12.6 10 17.4 19.5 7"/>',
  lock: '<rect x="5.2" y="10.6" width="13.6" height="9.6" rx="2.6"/><path d="M8.2 10.4V8a3.8 3.8 0 0 1 7.6 0v2.4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  share: '<path d="M12 15V3.6M8 7.2l4-3.8 4 3.8"/><path d="M6.4 11H5.2v9.4h13.6V11h-1.2"/>',
  arrow: '<path d="M4 18V9.4A3.4 3.4 0 0 1 7.4 6H14"/><path d="M13.4 1.8 19.4 6l-6 4.2z" fill="currentColor"/>',
  home: '<path d="M4 11.2 12 4.4l8 6.8M6.2 9.8v9.8h11.6V9.8"/>',
  retry: '<path d="M19.4 12a7.4 7.4 0 1 1-2.3-5.4"/><path d="M19.8 3.4v4.2h-4.2"/>',
  skull: '<path d="M12 3a8 8 0 0 0-8 8c0 2.7 1.2 4.6 3.2 5.8V20h9.6v-3.2C18.8 15.6 20 13.7 20 11a8 8 0 0 0-8-8z"/><circle cx="8.9" cy="11.4" r="1.7" fill="currentColor"/><circle cx="15.1" cy="11.4" r="1.7" fill="currentColor"/><path d="M10.2 20v-2M13.8 20v-2"/>',
  power: '<path d="M13.4 2.8 5.4 13.4h5.8l-1 7.8 8.4-11h-6z" fill="currentColor"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="3.4"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/>',
} as const;
export type IconName = keyof typeof PATHS;

export function icon(name: IconName): HTMLElement {
  const span = h('span.icon', { 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return span;
}

/** A small paper kite. Three of these are the player's lives, and later their score. */
export function kite(): HTMLElement {
  const span = h('span.kite', { 'aria-hidden': 'true' });
  span.innerHTML = '<svg viewBox="0 0 30 44"><path class="string" d="M15 30c-5 3 4 6-1 13" fill="none" stroke-width="1.8" stroke-linecap="round"/><path class="sail" d="M15 2 28 15 15 31 2 15z" stroke-width="2.4" stroke-linejoin="round"/><path class="fold" d="M15 2 28 15H15z"/><path class="fold" d="M2 15h13v16z"/></svg>';
  return span;
}

export function coin(): HTMLElement {
  const span = h('span.coin', { 'aria-hidden': 'true' });
  span.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12.8" r="10" fill="#b8740a"/><circle cx="12" cy="11.4" r="10" fill="#ffc531"/><path d="M12 5.4 17.2 11.4 12 17.8 6.8 11.4z" fill="#e8960f"/></svg>';
  return span;
}

/** Any tappable control: plays the tap sound, then runs its action. */
export function button(cls: string, label: string, onclick: () => void, ...children: Child[]): HTMLButtonElement {
  return h(`button.${cls}` as 'button', {
    type: 'button', 'aria-label': label,
    onclick: () => {
      audio.wake();
      audio.tap();
      buzz('tick');
      onclick();
    },
  }, ...children);
}

/** The main action on a screen is itself an arrow; it flies off when pressed. */
export function arrowButton(label: string, onclick: () => void): HTMLButtonElement {
  const el = h('button.go', { type: 'button' });
  const shape = 'M9 14H238V6L311 43 238 80V72H9L23 43z';
  el.innerHTML = `<svg viewBox="0 0 320 96" aria-hidden="true"><path class="deep" transform="translate(0 7)" d="${shape}"/><path class="face" d="${shape}"/></svg>`;
  el.append(h('span', null, label));
  let used = false;
  el.addEventListener('click', () => {
    if (used) return;
    used = true;
    audio.wake();
    audio.escape(5);
    buzz('go');
    el.classList.add('fly');
    setTimeout(() => {
      onclick();
      setTimeout(() => { used = false; el.classList.remove('fly'); }, 500);
    }, 260);
  });
  return el;
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
