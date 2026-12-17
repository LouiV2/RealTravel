const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function checkMap(browser, width, city) {
  const context = await browser.newContext({
    viewport: { width, height: 844 }, permissions: ['geolocation']
  });
  const errors = [];
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  context.setDefaultTimeout(15000);
  const url = new URL('/map/', process.env.MAP_TEST_URL || 'https://real-travel-chi.vercel.app').href;
  let page = await context.newPage();
  await page.goto(url);
  await page.fill('#city', city);
  await page.click('form button');
  await page.getByText('Ready offline.', { exact: true }).waitFor({ timeout: 40000 });
  const snapshot = () => page.evaluate(() => {
    const { label, time, places, center } = JSON.parse(localStorage.getItem('realtravel.nearby'));
    return { label, time, count: places.length, center };
  });
  const stored = await snapshot();
  assert(stored.count > 0 && stored.label.includes(city.split(' ')[0]));
  console.log(width, stored.label, stored.count, 'places saved');
  await page.reload();
  await page.waitForSelector('.place-icon');
  assert.deepEqual(await snapshot(), stored);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.fill('#filter', 'restaurant');
  assert(await page.locator('#results button').count() > 0);
  await page.click('.place-icon');
  await page.waitForSelector('.leaflet-popup button');
  await page.fill('#filter', '');
  await page.check('#hide-atms');
  assert(await page.evaluate(() => visiblePlaces.every(place => place.type !== 'atm')));
  await page.uncheck('#hide-atms');
  const routeIndex = await page.evaluate(() => visiblePlaces.slice(0, 100).findIndex(place =>
    walkingRoute(saved.roads, origin, place.position, saved.center)?.meters > 100));
  assert(routeIndex >= 0, 'No connected route over 100 m among the first 100 places');
  await page.locator('#results button').nth(routeIndex).click();
  await page.click('.leaflet-popup button');
  await page.waitForSelector('#steps li');
  const onlineSteps = await page.locator('#steps li').allTextContents();
  await page.click('#clear-walk');
  console.log('Online reload, restaurant search, marker popup, ATM filter and route passed');
  await page.click('[value="Transport"]');
  assert(await page.locator('#results button').count() > 0);
  await page.close();

  await context.setOffline(true);
  page = await context.newPage();
  await page.goto(url);
  await page.waitForSelector('.place-icon');
  assert.deepEqual(await snapshot(), stored);
  assert.equal(await page.getAttribute('[value="Transport"]', 'aria-pressed'), 'true');
  await page.click('#categories button:first-child');
  await page.fill('#filter', 'Tokyo airport');
  assert.equal(await page.locator('#nearby-airports button').count(), 2);
  await page.fill('#filter', '');
  await context.setGeolocation({ latitude: stored.center[0], longitude: stored.center[1], accuracy: 5 });
  await page.click('#locate');
  await page.locator('#position').filter({ hasText: 'Blue dot' }).waitFor();
  await page.click('.leaflet-control-zoom-in');
  await page.waitForSelector('.street-label span');
  await page.locator('#results button').nth(routeIndex).click();
  await page.click('.leaflet-popup button');
  await page.waitForSelector('#steps li');
  assert.deepEqual(await page.locator('#steps li').allTextContents(), onlineSteps);
  console.log('Offline reopen, filters, airport lookup, simulated GPS, labels and route passed', await page.textContent('#walk-summary'));
  await page.click('#clear-walk');
  await page.click('#locate');
  await page.click('#refresh');
  await page.waitForFunction(() => !busy);
  assert.deepEqual(await snapshot(), stored);
  await context.setOffline(false);
  await page.waitForFunction(() => navigator.onLine);
  await page.click('#refresh');
  await page.waitForFunction(time => saved.time > time, stored.time, { timeout: 40000 });
  assert.equal((await snapshot()).label, stored.label);
  await page.evaluate(() => { saved.time -= 86400001; localStorage.setItem(storageKey, JSON.stringify(saved)); });
  await context.setOffline(true);
  await page.reload();
  assert((await snapshot()).time < stored.time);
  await context.setOffline(false);
  await page.waitForFunction(time => saved.time > time, stored.time, { timeout: 40000 });
  assert.equal((await snapshot()).label, stored.label);
  assert.deepEqual(errors, []);
  console.log('Failed refresh preserved map, manual refresh and daily refresh after reconnection passed');
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await checkMap(browser, 390, 'Bangkok');
    await checkMap(browser, 1280, 'Harrison NJ');
  } finally {
    await browser.close();
  }
})();
