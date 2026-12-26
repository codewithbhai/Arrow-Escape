import { h } from './dom';

/** Launch animation: an arrow winds across the board, leaves it, and the name follows. */
export function splash(): { el: HTMLElement; done: Promise<void> } {
  const el = h('div.splash', { role: 'img', 'aria-label': 'Arrow Escape' });
  el.innerHTML = `<div class="mark"><svg viewBox="0 0 240 240" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="32" y="50" width="164" height="164" rx="42" fill="#e8336d"/><rect x="32" y="38" width="164" height="164" rx="42" fill="#0f4f55"/>
    <rect x="42" y="48" width="144" height="144" rx="33" stroke="#f7c548" stroke-width="3"/>
    <g fill="#2f777c"><circle cx="74" cy="80" r="5"/><circle cx="114" cy="80" r="5"/><circle cx="74" cy="120" r="5"/><circle cx="154" cy="160" r="5"/><circle cx="154" cy="120" r="5"/></g>
    <g class="run"><path class="tail" d="M74 160H98a16 16 0 0 0 16-16V136a16 16 0 0 1 16-16H138a16 16 0 0 0 16-16V40" stroke="#ff4d85" stroke-width="25" pathLength="1"/>
    <path class="tip" d="M130 44h48L154 8z" fill="#ff4d85" stroke="#ff4d85" stroke-width="11"/></g></svg></div>
    <h1 class="title"><b>Arrow</b><b>Escape</b></h1>`;
  return { el, done: new Promise((r) => setTimeout(r, 1900)) };
}
