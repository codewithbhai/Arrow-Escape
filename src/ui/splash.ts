import { h } from './dom';
import logo from '../assets/logo.webp';

/** Launch animation: the logo drops in, the snake bites down, and the name follows. */
export function splash(): { el: HTMLElement; done: Promise<void> } {
  const el = h('div.splash', { role: 'img', 'aria-label': 'Arrow Escape' });
  el.innerHTML = `<div class="mark"><img src="${logo}" alt="" width="512" height="512" decoding="sync"></div>
    <h1 class="title"><b>Arrow</b><b>Escape</b></h1>`;
  return { el, done: new Promise((r) => setTimeout(r, 1900)) };
}
