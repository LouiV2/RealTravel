const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright-core');
const express = require('express');
const { once } = require('node:events');

async function check(engine, profile) {
  const app = express();
  let yen = 150;
  app.get('/api/currency/rates', (req, res) => {
    if (!yen) return res.sendStatus(503);
    res.json({
      EUR: { date: '2026-12-17', rate: 0.75 },
      JPY: { date: '2026-12-18', rate: yen }
    });
  });
  app.use(require('../server'));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
  try {
    const root = 'http://127.0.0.1:' + server.address().port;
    const ctx = await browser.newContext({ ...profile, locale: 'en-US' });
    ctx.setDefaultTimeout(12000);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const open = () => page.click('#currency-button');
    const close = () => page.click('#currency-close');
    const choose = (name, code) => page.selectOption('#currency-converter [name=' + name + ']', code);
    const result = value => page.waitForFunction(value =>
      document.querySelector('.currency-result').innerText.includes(value), value);
    await page.goto(root + '/stays/', { waitUntil: 'domcontentloaded' });
    await open();
    await page.waitForSelector('#currency-converter select:enabled');
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await result('75.00');
    await ctx.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#currency-dialog[open]');
    await choose('from', 'EUR');
    await choose('to', 'JPY');
    await page.fill('#currency-converter input', '2');
    await result('400');
    assert.match(await page.innerText('.currency-status'), /Offline/);
    assert.match(await page.innerText('.currency-rate'), /Dec 17.*Dec 18/);
    await page.click('.currency-swap');
    await result('0.01');
    await page.click('.currency-swap');
    await close();
    await open();
    await result('400');
    yen = 180;
    await ctx.setOffline(false);
    await result('480');
    await close();
    yen = 0;
    await open();
    await page.waitForFunction(() => document.querySelector('.currency-status').innerText.includes('Update failed'));
    await result('480');
    await page.goto(root + '/map/', { waitUntil: 'domcontentloaded' });
    assert(await page.evaluate(() => ready), 'The map worker must finish installation');
    await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('/map/sw.js'));
    assert(await page.evaluate(async () => (await caches.match('/map/'))?.ok));
    await ctx.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#city');
    await open();
    await choose('from', 'EUR');
    await choose('to', 'JPY');
    await result('24,000');
    await page.goto(root + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#currency-dialog[open]');
    await choose('from', 'USD');
    await choose('to', 'CAD');
    await result('No saved rate');
    await choose('to', 'JPY');
    await result('18,000');
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'offline reload, cross-rates, swap, reconnect, failed update and map passed');
  } finally {
    await browser.close();
    server.close();
  }
}

(async () => {
  await check(chromium, { viewport: { width: 1280, height: 800 } });
  await check(webkit, devices['iPhone SE']);
})().catch(error => { console.error(error); process.exitCode = 1; });
