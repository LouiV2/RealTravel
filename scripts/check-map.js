const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright-core');

async function checkMap(browser, profile, city) {
  const context = await browser.newContext({
    ...profile, permissions: ['geolocation']
  });
  const { width, height } = profile.viewport;
  const activate = locator => profile.hasTouch ? locator.tap() : locator.click();
  const press = selector => activate(page.locator(selector).first());
  const errors = [];
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  context.setDefaultTimeout(15000);
  const url = new URL('/map/', process.env.MAP_TEST_URL || 'https://real-travel-chi.vercel.app').href;
  let page = await context.newPage();
  if (profile.hasTouch) {
    await page.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.addEventListener('touchstart', () => {
      sessionStorage.setItem('touch-tested', 'yes');
    }, { once: true }));
    await press('a[href="/map/"]');
    await page.waitForURL(url);
    assert(await page.evaluate(() => sessionStorage.getItem('touch-tested') === 'yes'));
    console.log('Touch navigation passed', width, height);
  } else await page.goto(url);
  await page.fill('#city', city);
  await press('form button');
  await page.getByText('Ready offline.', { exact: true }).waitFor({ timeout: 40000 });
  const snapshot = () => page.evaluate(async () => {
    const { label, time, places, center } = await mapLibrary.read(localStorage.getItem(activeMapKey));
    return { label, time, count: places.length, center };
  });
  const stored = await snapshot();
  assert(stored.count > 0 && stored.label.includes(city.split(' ')[0]));
  console.log(width, stored.label, stored.count, 'places saved');
  await page.reload();
  await page.waitForSelector('.place-icon');
  assert.deepEqual(await snapshot(), stored);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (profile.hasTouch) {
    await page.setViewportSize({ width: height, height: width });
    await page.waitForFunction(() => innerWidth > innerHeight && map.getSize().x === document.querySelector('#map').clientWidth);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => innerHeight > innerWidth && map.getSize().x === document.querySelector('#map').clientWidth);
    console.log('Portrait and landscape passed');
  }
  await page.fill('#filter', 'restaurant');
  assert(await page.locator('#results button').count() > 0);
  await press('.place-icon');
  await page.waitForSelector('.leaflet-popup button');
  await page.fill('#filter', '');
  await press('#hide-atms');
  assert(await page.evaluate(() => visiblePlaces.every(place => place.type !== 'atm')));
  await press('#hide-atms');
  const routeIndex = await page.evaluate(() => visiblePlaces.slice(0, 100).findIndex(place =>
    walkingRoute(saved.roads, origin, place.position, saved.center)?.meters > 100));
  assert(routeIndex >= 0, 'No connected route over 100 m among the first 100 places');
  await activate(page.locator('#results button').nth(routeIndex));
  await press('.leaflet-popup button');
  await page.waitForSelector('#steps li');
  const onlineSteps = await page.locator('#steps li').allTextContents();
  await press('#clear-walk');
  console.log('Online reload, restaurant search, marker popup, ATM filter and route passed');
  await press('[value="Transport"]');
  assert(await page.locator('#results button').count() > 0);
  await page.close();

  await context.setOffline(true);
  page = await context.newPage();
  await page.goto(url);
  await page.waitForSelector('.place-icon');
  assert.deepEqual(await snapshot(), stored);
  assert.equal(await page.getAttribute('[value="Transport"]', 'aria-pressed'), 'true');
  await press('#categories button:first-child');
  await page.fill('#filter', 'Tokyo airport');
  assert.equal(await page.locator('#nearby-airports button').count(), 2);
  await page.fill('#filter', '');
  await context.setGeolocation({ latitude: stored.center[0], longitude: stored.center[1], accuracy: 5 });
  await press('#locate');
  await page.locator('#position').filter({ hasText: 'Blue dot' }).waitFor();
  await press('.leaflet-control-zoom-in');
  await page.waitForSelector('.street-label span');
  await activate(page.locator('#results button').nth(routeIndex));
  await press('.leaflet-popup button');
  await page.waitForSelector('#steps li');
  assert.deepEqual(await page.locator('#steps li').allTextContents(), onlineSteps);
  console.log('Offline reopen, filters, airport lookup, simulated GPS, labels and route passed', await page.textContent('#walk-summary'));
  await press('#clear-walk');
  await press('#locate');
  await press('#refresh');
  await page.waitForFunction(() => !busy);
  assert.deepEqual(await snapshot(), stored);
  await context.setOffline(false);
  await page.waitForFunction(() => navigator.onLine);
  await press('#refresh');
  await page.waitForFunction(time => saved.time > time, stored.time, { timeout: 40000 });
  assert.equal((await snapshot()).label, stored.label);
  await page.evaluate(async () => {
    const area = await mapLibrary.read(localStorage.getItem(activeMapKey));
    area.time -= 86400001;
    await mapLibrary.save(area);
  });
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('#saved-maps .active');
  assert((await snapshot()).time < stored.time);
  await context.setOffline(false);
  await page.waitForFunction(time => saved.time > time, stored.time, { timeout: 40000 });
  assert.equal((await snapshot()).label, stored.label);
  assert.deepEqual(errors, []);
  console.log('Failed refresh preserved map, manual refresh and daily refresh after reconnection passed');
  await page.fill('#city', 'Tokyo');
  await press('form button');
  await page.waitForFunction(() => !busy && library.length === 2, null, { timeout: 40000 });
  assert.match((await snapshot()).label, /Tokyo/);
  await context.setOffline(true);
  await page.reload();
  await activate(page.locator('.open-map').filter({ hasText: stored.label }));
  await page.waitForFunction(label => !busy && saved.label === label, stored.label);
  await page.reload();
  await page.waitForSelector('#saved-maps .active');
  assert.equal((await snapshot()).label, stored.label);
  page.once('dialog', dialog => dialog.accept());
  await press('#saved-maps .active .remove-map');
  await page.waitForFunction(() => !busy && library.length === 1);
  assert.match((await snapshot()).label, /Tokyo/);
  await page.evaluate(async () => {
    const id = localStorage.getItem(activeMapKey);
    localStorage.setItem('realtravel.nearby', JSON.stringify(await mapLibrary.read(id)));
    await mapLibrary.remove(id);
  });
  await page.reload();
  await page.waitForSelector('#saved-maps .active');
  assert.match((await snapshot()).label, /Tokyo/);
  assert.deepEqual(errors, []);
  console.log('Offline switching, last open map, removal and legacy migration passed');
  await context.close();
}

(async () => {
  if (process.argv.includes('--mobile')) {
    for (const name of ['Pixel 7', 'iPhone 13', 'iPhone SE']) {
      const profile = devices[name];
      const browser = profile.defaultBrowserType === 'webkit'
        ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
      console.log(name, browser.version());
      try {
        await checkMap(browser, profile, name === 'iPhone 13' ? 'Bangkok' : 'Harrison NJ');
      } catch (error) {
        console.error(name, error);
        process.exitCode = 1;
      } finally {
        await browser.close();
      }
    }
    return;
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await checkMap(browser, { viewport: { width: 390, height: 844 } }, 'Bangkok');
    await checkMap(browser, { viewport: { width: 1280, height: 844 } }, 'Harrison NJ');
  } finally {
    await browser.close();
  }
})();
