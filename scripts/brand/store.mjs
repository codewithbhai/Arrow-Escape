/**
 * Captures every Play Store image from the running game.
 *   npm run dev -- --port 5199      (in one terminal)
 *   node scripts/brand/store.mjs    (in another; optional filter: node scripts/brand/store.mjs phone-hi)
 */
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const URL = process.env.GAME_URL ?? 'http://localhost:5199/';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const only = process.argv[2] ?? '';
const today = new Date().toLocaleDateString('en-CA');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const save = (extra) => ({ // progress shown in the pictures
  v: 1, onboarded: true, level: 34, coins: 1280, hints: 3, cuts: 2, gift: today, cube: 9, rushBest: 74,
  stars: Object.fromEntries(Array.from({ length: (extra.level ?? 34) - 1 }, (_, i) => [i + 1, [3, 3, 2, 3, 3, 1, 3, 2][i % 8]])),
  daily: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [new Date(Date.now() - (i + 1) * 864e5).toLocaleDateString('en-CA'), 3])),
  skins: ['enamel', 'candy', 'bandhani'], seen: ['cube', 'two', 'turn', 'ice', 'lock'], stats: { boards: 40 },
  badges: ['first', 'arrows1', 'perfect1', 'combo1', 'streak1', 'cube', 'rush', 'combo2', 'arrows2', 'perfect2', 'streak2', 'world'], ...extra,
});
const play = () => document.querySelector('.go').click();
const showWorld = () => {
  app.go('levels');
  setTimeout(() => { // the current world's name sits just under the header
    const world = document.querySelector('.node.now').closest('.world');
    world.style.scrollMarginTop = `${document.querySelector('.screen > header, header').offsetHeight - 14}px`;
    world.scrollIntoView();
  }, 300);
};
const free = (count) => {
  const v = app.stage.view;
  for (const id of v.board.open().slice(0, count)) app.stage.onTap(id);
};

/** bleed: the 3D board fills the picture. framed: the whole screen sits in a phone. */
const shots = [
  { id: 1, kind: 'bleed', sky: 'mango', en: 'Set every arrow free', hi: 'हर तीर को आज़ाद करें', save: { level: 15 }, act: [play, 3200] },
  { id: 2, kind: 'bleed', sky: 'patang', en: 'Turn it. Solve all six sides.', hi: 'घुमाओ और छहों तरफ़ सुलझाओ', save: { level: 30 }, act: [play, 3200] },
  { id: 3, kind: 'framed', sky: 'himalaya', en: 'Melt the ice', hi: 'बर्फ़ पिघलाओ', save: { level: 75 }, act: [play, 3000] },
  { id: 4, kind: 'framed', sky: 'monsoon', en: 'Find the key', hi: 'चाबी ढूँढो', save: { level: 93 }, act: [play, 3000] },
  { id: 5, kind: 'framed', sky: 'diwali', en: 'Six worlds, endless levels', hi: 'छह दुनिया, अनगिनत लेवल', save: { level: 114, skin: 'diya', skins: ['enamel', 'diya'] }, act: [play, 3000] },
  { id: 6, kind: 'framed', sky: 'haveli', en: 'Follow the long arrow', hi: 'लंबे तीर के साथ चलो', save: { level: 53 }, act: [showWorld, 900] },
  { id: 7, kind: 'framed', sky: 'patang', en: 'Dress up your arrows', hi: 'तीरों का स्टाइल बदलो', save: { skin: 'candy' }, act: [() => app.go('style'), 2600] },
  { id: 8, kind: 'framed', sky: 'mango', en: 'A new board every day', hi: 'हर दिन नया बोर्ड', save: { level: 18 }, act: [() => app.go('daily'), 700] },
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--hide-scrollbars', '--mute-audio'] });
const open = async (viewport, data, path = '') => {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport(viewport);
  if (data) await page.evaluateOnNewDocument((s) => localStorage.setItem('arrow-escape-save', JSON.stringify(s)), data);
  await page.goto(URL + path, { waitUntil: 'load' });
  if (data) await page.waitForFunction(() => window.app && !document.querySelector('.splash'), { timeout: 30000 });
  return page;
};

async function phone(shot, lang) {
  const out = `playstore/screenshots/phone-${lang}/${shot.id}.png`;
  const data = save({ ...shot.save, settings: { lang, sound: false, music: false } });
  const bleed = shot.kind === 'bleed';
  const page = await open(bleed ? { width: 540, height: 960, deviceScaleFactor: 2 } : { width: 400, height: 860, deviceScaleFactor: 2 }, data);
  await page.evaluate(shot.act[0]);
  await wait(shot.act[1]);
  if (bleed) {
    await page.evaluate((text) => {
      const css = document.createElement('style');
      css.textContent = `.play > *{display:none!important}.poster{position:absolute;inset:0;padding:54px 34px 0;font-weight:800;font-stretch:120%;font-size:70px;line-height:.92;letter-spacing:-.04em;text-wrap:balance}
        :lang(hi) .poster{line-height:1.14;letter-spacing:-.02em;font-size:66px}`;
      document.head.append(css);
      const h = document.createElement('h1');
      h.className = 'poster';
      h.textContent = text;
      document.querySelector('#ui').append(h);
      const r = document.createRange();
      r.selectNodeContents(h);
      app.stage.setInsets({ top: r.getBoundingClientRect().bottom + 26, right: 26, bottom: 34, left: 26 });
    }, shot[lang]);
    await wait(900);
    await page.evaluate(free, 2);
    await page.evaluate(() => {
      app.stage.sleep(true);
      document.querySelector('#stage').style.visibility = 'visible';
      for (let i = 0; i < 17; i++) app.stage.tick(1 / 60);
    });
    await page.screenshot({ path: out });
  } else {
    const screen = await page.screenshot({ encoding: 'base64' });
    await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 2 });
    await page.evaluate(async (img, text) => {
      app.stage.sleep(true);
      const root = getComputedStyle(document.documentElement);
      const v = (n) => root.getPropertyValue(n);
      const el = document.createElement('div');
      el.innerHTML = `<style>
        .card{position:fixed;inset:0;z-index:99;overflow:hidden;background:linear-gradient(${v('--sky1')},${v('--sky2')} 50%,${v('--sky3')});color:${v('--ink')}}
        .card::before{content:'';position:absolute;width:300px;height:300px;border-radius:50%;right:-70px;top:120px;background:${v('--sun')};opacity:.55}
        .card h1{position:relative;padding:42px 30px 0;height:206px;display:grid;align-content:center;text-align:center;font-weight:800;font-stretch:118%;font-size:56px;line-height:.94;letter-spacing:-.035em;text-wrap:balance}
        :lang(hi) .card h1{line-height:1.14;letter-spacing:-.015em;font-size:54px}
        .card .phone{position:absolute;left:50%;translate:-50%;top:228px;width:372px;padding:9px;border-radius:50px;background:${v('--panel-ink')};box-shadow:0 34px 60px -18px color-mix(in srgb,${v('--panel-ink')} 60%,transparent)}
        .card img{display:block;width:100%;border-radius:41px}</style>
        <div class="card"><h1></h1><div class="phone"><img src="data:image/png;base64,${img}"></div></div>`;
      el.querySelector('h1').textContent = text;
      document.body.append(el);
      await el.querySelector('img').decode();
    }, screen, shot[lang]);
    await page.screenshot({ path: out });
  }
  console.log(out);
  await page.close();
}

async function tablet(id, act, ms, data) {
  const page = await open({ width: 720, height: 1280, deviceScaleFactor: 2 }, save({ settings: { lang: 'en' }, ...data }));
  await page.evaluate(act);
  await wait(ms);
  await page.screenshot({ path: `playstore/screenshots/tablet/${id}.png` });
  console.log(`playstore/screenshots/tablet/${id}.png`);
  await page.close();
}

async function feature() {
  const page = await open({ width: 1024, height: 500, deviceScaleFactor: 1 }, null, 'scripts/brand/feature.html');
  await page.waitForFunction('window.ready', { timeout: 30000 });
  await page.screenshot({ path: 'playstore/feature-image/feature-graphic-1024x500.png' });
  console.log('playstore/feature-image/feature-graphic-1024x500.png');
  await page.close();
}

const jobs = [
  ['feature', feature],
  ...['en', 'hi'].flatMap((lang) => shots.map((s) => [`phone-${lang}-${s.id}`, () => phone(s, lang)])),
  ['tablet-1', () => tablet(1, () => {}, 3200, {})],
  ['tablet-2', () => tablet(2, play, 3200, { level: 65 })],
  ['tablet-3', () => tablet(3, play, 3200, { level: 110 })],
  ['tablet-4', () => tablet(4, showWorld, 900, { level: 34 })],
].filter(([name]) => name.includes(only));
for (const d of ['phone-en', 'phone-hi', 'tablet']) mkdirSync(`playstore/screenshots/${d}`, { recursive: true });
let next = 0;
await Promise.all(Array.from({ length: 5 }, async () => {
  while (next < jobs.length) {
    const [name, run] = jobs[next++];
    await run().catch((e) => { console.log(name, 'failed:', e.message); process.exitCode = 1; });
  }
}));
browser.process()?.kill();
process.exit();
