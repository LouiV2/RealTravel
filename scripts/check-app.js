const { chromium, webkit, devices } = require('playwright-core');
const assert = require('node:assert/strict');

const root = process.env.APP_TEST_URL || 'https://real-travel-chi.vercel.app';
const future = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const profiles = {
  desktop: { viewport: { width: 1366, height: 900 } },
  android: devices['Pixel 7'],
  iphone: devices['iPhone 13'],
  smallPhone: devices['iPhone SE']
};

async function run(name, profile) {
  const browser = profile.defaultBrowserType === 'webkit'
    ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  try {
    const context = await browser.newContext({ ...profile, reducedMotion: 'reduce' });
    context.setDefaultTimeout(10000);
    async function check(path, scenario) {
      const page = await context.newPage();
      // Capture the link inside the test browser without changing the system clipboard.
      await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async value => { window.copiedLink = value; } }
      }));
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('dialog', dialog => dialog.accept());
      const press = selector => profile.hasTouch ? page.tap(selector) : page.click(selector);
      try {
        await page.goto(root + path, { waitUntil: 'domcontentloaded' });
        await scenario(page, press);
        const checkWidth = async () => {
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          assert(overflow <= 1, 'Horizontal overflow by ' + overflow + ' at ' + page.viewportSize().width);
        };
        await checkWidth();
        if (profile.hasTouch) {
          const { width, height } = profile.viewport;
          await page.setViewportSize({ width: height, height: width });
          await checkWidth();
          await page.setViewportSize({ width, height });
          await checkWidth();
        }
        assert.deepEqual(errors, []);
        console.log(name, path, 'passed');
      } catch (error) {
        console.error(name, path, error.message.slice(0, 220), errors, error.stack.split('\n').filter(s => s.includes('check-app.js')).slice(0, 2));
        process.exitCode = 1;
      } finally {
        await page.close();
      }
    }

    if (profile.hasTouch) {
      await check('/map/', async (p, press) => {
        // Simulate the browser returning PERMISSION_DENIED, without using device GPS.
        await p.evaluate(() => {
          navigator.geolocation.watchPosition = (_, fail) => {
            setTimeout(() => fail({ code: 1 }), 0);
            return 1;
          };
        });
        await press('#locate');
        await p.waitForFunction(() => document.querySelector('#position').textContent.includes('Allow location access'));
        await p.fill('#city', 'Bangkok airport');
        assert.equal(await p.inputValue('#city'), 'Bangkok airport');
      });
    }

    await check('/', async (p, press) => {
      await p.waitForSelector('.advisory-card-link');
      await press('#advisory-scroll-toggle');
      await press('#advisory-scroll-toggle');
      await press('#search button');
      await p.waitForSelector('#search-error:not(:empty)');
      await p.fill('#destination', 'Jamiaca');
      await p.waitForSelector('#destination-options li');
      await press('#destination-options li');
      assert.equal(await p.inputValue('#destination'), 'Jamaica');
      await press('#search button');
      await p.waitForSelector('.destination-banner.has-destination-photo');
      await press('[data-place="Tokyo"]');
      await p.waitForSelector('#results .price');
      await press('#plot');
      await press('#save-journey');
      await p.waitForSelector('#save-journey:disabled');
      await p.fill('#stop input', 'Museum visit');
      await press('#stop button');
      await p.waitForSelector('.itinerary-stops li');
      await press('#share');
      await p.waitForSelector('#share-status:not(:empty)');
      const shared = await context.newPage();
      await shared.goto(await p.evaluate(() => window.copiedLink), { waitUntil: 'domcontentloaded' });
      await shared.getByText('SHARED ITINERARY').waitFor();
      assert.match(await shared.innerText('.itinerary-stops'), /Museum visit/);
      await shared.close();
      await press('#review-action');
      await p.selectOption('#review select', '5');
      await p.fill('#review textarea', 'Sample review');
      await p.setInputFiles('#review input', 'public/travel-backdrop.jpg');
      await press('#review button');
      await p.getByText('Sample review', { exact: true }).first().waitFor();
      await p.waitForSelector('.scrapbook img');
      assert(await p.locator('.scrapbook img').first().evaluate(async img => {
        await img.decode();
        return img.naturalWidth > 0;
      }));
      await p.reload({ waitUntil: 'domcontentloaded' });
      await press('#profile-button');
      await press('[data-open]');
      await p.waitForSelector('.itinerary-stops li');
      assert.match(await p.innerText('#my-itinerary'), /Museum visit/);
      await p.waitForSelector('#journey-advisory a', { timeout: 20000 });
      await p.waitForFunction(() => !document.querySelector('#street-view').innerText.includes('Looking for Street View') &&
        !document.querySelector('#google-activities').innerText.includes('Looking up places') &&
        document.querySelector('#journey-weather-content').innerText.includes('°F'), null, { timeout: 25000 });
      await p.waitForSelector('#street-view iframe');
      await p.waitForSelector('#google-activities [data-place-stop]');
      await p.waitForSelector('#journey-advisory strong');
      await p.selectOption('#journey-weather-unit', 'C');
      await p.waitForFunction(() => document.querySelector('#journey-weather-content').innerText.includes('°C'));
      await press('#currency-button');
      await p.waitForSelector('#currency-dialog[open] select:enabled');
      assert.equal(await p.inputValue('#currency-converter [name=to]'), 'JPY');
      await p.fill('#currency-converter input', '25');
      await press('#currency-converter button');
      await p.waitForFunction(() => document.querySelector('.currency-result').innerText.startsWith('JPY'));
      await press('#currency-close');
      await p.fill('#activity-query', 'ramen');
      await press('#activity-search button');
      await p.waitForSelector('#clear-activity-search');
      await press('#clear-activity-search');
      await press('.itinerary-stops .remove');
      await p.waitForSelector('.itinerary-stops li', { state: 'detached' });
      await press('#profile-button');
      await press('[data-remove-trip]');
      await p.waitForSelector('[data-open]', { state: 'detached' });
    });

    await check('/advisories/', async (p, press) => {
      await p.fill('#country', 'Japan');
      await press('#lookup button');
      await p.waitForSelector('#result');
      assert.equal(await p.innerText('#name'), 'Japan');
      await p.fill('#country', 'Invalid country');
      await press('#lookup button');
      await p.waitForFunction(() => document.querySelector('#status').textContent.includes('No matching'));
      assert(await p.isHidden('#result'));
    });

    for (const [path, selector] of [['/flights/', '#offers .fare b'], ['/stays/', '.rate b']]) {
      await check(path, async (p, press) => {
        await p.waitForSelector('#hero-photo-source');
        await press('#hero-photo-toggle');
        await p.waitForFunction(() => document.querySelector('#hero-photo-location').textContent.match(/Denver|Banff/));
        await press('#hero-photo-toggle');
        if (path === '/flights/') {
          // Reverse the default route to exercise an explicit airport search.
          await p.fill('#from', 'LAX');
          await p.fill('#to', 'JFK');
          await press('#submit');
        }
        await p.waitForSelector('#submit:enabled', { timeout: 30000 });
        console.log(name, path, await p.innerText('#status'));
        const prices = () => p.locator(selector).evaluateAll(nodes => nodes.map(n => Number(n.textContent.replace(/[^0-9.]/g, ''))));
        const ascending = await prices();
        assert(ascending.length >= 2, 'Insufficient prices for comparison');
        assert.deepEqual(ascending, [...ascending].sort((a, b) => a - b));
        await p.selectOption('#price-sort', 'desc');
        const descending = await prices();
        assert.deepEqual(descending, [...descending].sort((a, b) => b - a));
        assert(descending[0] >= ascending.at(-1));
        if (path === '/flights/') {
          await press('input[value="round"]');
          assert(await p.isEnabled('#back'));
          await p.fill('#to', 'LAX');
          await press('#submit');
          assert.match(await p.innerText('#status'), /different airports/);
          await p.fill('#to', 'JFK');
          await p.fill('#depart', future(45));
          await p.fill('#back', future(49));
          await press('#submit');
          await p.waitForSelector('#submit:enabled', { timeout: 30000 });
          assert.match(await p.innerText('#basis'), /Round trip/);
          assert.match(await p.innerText('#status'), /^(Published fares|No published fares)/);
          assert(await p.locator('#links a').count() >= 2);
        } else {
          if (await p.isVisible('#more')) {
            await press('#more');
            assert((await prices()).length > ascending.length);
          }
          await p.selectOption('#type', { index: 1 });
          assert((await prices()).length);
          await p.fill('#start', future(45));
          await p.fill('#end', future(49));
          await p.selectOption('[name=adults]', '3');
          await press('#submit');
          await p.waitForSelector('#submit:enabled', { timeout: 30000 });
          assert.match(await p.innerText('#dates'), /4 nights.*3 adults/);
          assert(await p.locator('#links a').count() >= 2);
        }
      });
    }
  } finally {
    await browser.close();
  }
}

Promise.all(Object.entries(profiles).map(([name, profile]) => run(name, profile)))
  .catch(error => { console.error(error); process.exitCode = 1; });
