/** node scripts/brand/options/shoot.mjs <outdir> [ids]   Needs the dev server on 5199. */
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const [out, ids, scale = '2'] = process.argv.slice(2);
const all = ids ? ids.split(',') : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
mkdirSync(out, { recursive: true });
setTimeout(() => { console.log('timeout'); process.exit(2); }, 55000);
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
await Promise.all([0, 1, 2].map(async () => {
  while (all.length) {
    const n = all.shift();
    const p = await (await b.createBrowserContext()).newPage();
    p.on('pageerror', (e) => console.log(n, 'error:', e.message));
    p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log(n, m.text()));
    await p.setViewport({ width: 1024, height: 1024, deviceScaleFactor: Number(scale) });
    await p.goto(`http://localhost:5199/scripts/brand/options/index.html?n=${n}`, { waitUntil: 'load' });
    await p.waitForFunction('window.ready', { timeout: 25000 }).catch((e) => console.log(n, e.message));
    await p.screenshot({ path: `${out}/${n}.png` });
    await p.close();
  }
}));
b.process()?.kill();
process.exit();
