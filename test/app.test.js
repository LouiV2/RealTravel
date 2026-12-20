const { once } = require('node:events');
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const app = require('../server');

let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});

after(() => {
  server?.close();
});

function search(body) {
  return fetch(base + '/api/destination', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body
  });
}

test('serves the search interface and its assets', async () => {
  const response = await fetch(base);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<h1 id="where">RealTravel<\/h1>/);
  assert.equal((html.match(/class="destination"/g) || []).length, 6);
  assert.match(html, /id="hero-photo-toggle"/);
  assert.match(html, /id="advisory-ticker-list"/);
  for (const asset of ['/travel.js', '/styles.css', '/hero-carousel.js', '/advisory-ticker.js', '/currency-converter.js']) {
    assert.equal((await fetch(base + asset)).status, 200);
  }
});

test('provides public map configuration without a hard-coded API key', async () => {
  const response = await fetch(base + '/api/config');
  assert.equal(response.status, 200);
  const config = await response.json();
  assert.equal(typeof config.googleMapsEmbedApiKey, 'string');
});

test('returns the server greeting', async () => {
  const response = await fetch(base + '/api/hello');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { message: 'Hello from the server' });
});

test('recovers from feed errors and finds destination advisories beyond the newest entries', async t => {
  const originalFetch = globalThis.fetch;
  let feedRequests = 0;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      const results = url.searchParams.get('name') === 'Osaka'
        ? [{ name: 'Osaka', country: 'Japan', country_code: 'JP', latitude: 34.69, longitude: 135.50 }]
        : [];
      return Promise.resolve(Response.json({ results }));
    }
    if (url !== 'https://data.international.gc.ca/travel-voyage/index-alpha-eng.json') {
      return originalFetch(url, options);
    }
    if (++feedRequests === 1) return Promise.resolve(new Response(null, { status: 503 }));
    const names = ['France', 'Japan', ...Array.from({ length: 12 }, (_, index) => `Example ${index}`)];
    const entries = names.map((name, index) => ({
      'has-content': 1,
      'country-iso': ['FR', 'JP'][index],
      'date-published': { asp: `2026-12-${String(index + 1).padStart(2, '0')}T10:00:00-05:00` },
      eng: { name, 'advisory-text': 'Exercise normal precautions', 'url-slug': name.toLowerCase().replaceAll(' ', '-') }
    }));
    return Promise.resolve(Response.json({ data: { ...entries, invalid: {} } }));
  });

  const url = base + '/api/advisories';
  assert.equal((await fetch(url)).status, 503);
  for (let i = 0; i < 2; i += 1) {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    const { advisories, checkedAt } = await response.json();
    assert.ok(Number.isFinite(Date.parse(checkedAt)));
    assert.equal(advisories.length, 12);
    assert.equal(advisories[0].name, 'Example 11');
    assert.ok(!advisories.some(advisory => advisory.name === 'France' || advisory.name === 'Japan'));
  }
  const countries = url + '/countries';
  assert.ok((await (await fetch(countries)).json()).includes('Japan'));
  for (const country of ['Japan', 'jp', 'JAPAN']) {
    const response = await fetch(countries + '?country=' + country);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).name, 'Japan');
  }
  assert.equal((await fetch(countries + '?country=Osaka')).status, 404);
  for (const invalid of ['', 'x'.repeat(81), '<script>', 'France&country=Japan']) {
    assert.equal((await fetch(countries + '?country=' + invalid)).status, 400);
  }
  const france = await fetch(url + '/destination?destination=Paris&country=France');
  assert.equal(france.status, 200);
  assert.equal((await france.json()).url, 'https://travel.gc.ca/destinations/france');
  const japan = await fetch(url + '/destination?destination=Osaka');
  assert.equal(japan.status, 200);
  assert.equal((await japan.json()).url, 'https://travel.gc.ca/destinations/japan');
  assert.equal((await fetch(url + '/destination?destination=Unknown')).status, 404);
  assert.equal(feedRequests, 2);
  const tomorrow = Date.now() + 86400000;
  t.mock.method(Date, 'now', () => tomorrow);
  assert.equal((await fetch(url)).status, 200);
  assert.equal(feedRequests, 3);
});

test('returns destination data and supports other destinations', async () => {
  const featured = await search(JSON.stringify({ destination: ' Chiang Mai ' }));
  assert.equal(featured.status, 200);
  assert.equal((await featured.json()).country, 'Thailand');
  const other = await search(JSON.stringify({ destination: 'São Paulo' }));
  assert.equal(other.status, 200);
  const unlisted = await other.json();
  assert.equal(unlisted.name, 'São Paulo');
  assert.equal(unlisted.sampleReviews, undefined);
});

test('returns current weather and a forecast for a qualified destination', async t => {
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      if (url.searchParams.get('name') !== 'Paris') return Promise.resolve(Response.json({}));
      return Promise.resolve(Response.json({ results: [
        { name: 'Paris', country: 'United States', latitude: 33.66, longitude: -95.55 },
        { name: 'Paris', country: 'France', latitude: 48.85, longitude: 2.35 }
      ] }));
    }
    if (url.hostname === 'api.open-meteo.com') {
      assert.equal(url.searchParams.get('latitude'), '48.85');
      assert.equal(url.searchParams.get('timezone'), 'auto');
      return Promise.resolve(Response.json({
        current: { temperature_2m: 12, weather_code: 3 },
        daily: { time: ['2026-12-11'], weather_code: [3], temperature_2m_max: [14], temperature_2m_min: [8] }
      }));
    }
    return originalFetch(url, options);
  });
  assert.equal((await fetch(base + '/api/weather')).status, 400);
  assert.equal((await fetch(base + '/api/weather?destination=Unknown')).status, 404);
  const result = await fetch(base + '/api/weather?destination=Paris%20France');
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), {
    location: 'Paris, France',
    current: { temperature: 12, code: 3 },
    forecast: [{ date: '2026-12-11', code: 3, high: 14, low: 8 }]
  });
});

test('defaults to the visitor and destination currencies and keeps visitor defaults private', async t => {
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      return Promise.resolve(Response.json({
        results: [{ name: 'Nairobi', country: 'Kenya', country_code: 'KE', latitude: -1.28, longitude: 36.82 }]
      }));
    }
    return originalFetch(url, options);
  });
  const url = base + '/api/currency/defaults?destination=Lima&country=Peru&region=US';
  const response = await fetch(url, { headers: { 'x-vercel-ip-country': 'CA' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const { from, to, currencies } = await response.json();
  assert.equal(from, 'CAD');
  assert.equal(to, 'PEN');
  assert.ok(currencies.includes('PEN'));
  const other = await fetch(base + '/api/currency/defaults?destination=Nairobi&region=GB');
  const otherDefaults = await other.json();
  assert.equal(otherDefaults.from, 'GBP');
  assert.equal(otherDefaults.to, 'KES');
});

test('currency converter opens without a destination and still rejects malformed input', async () => {
  const endpoint = base + '/api/currency/defaults';
  const response = await fetch(endpoint + '?region=GB');
  const defaults = await response.json();
  assert.equal(defaults.from, 'GBP');
  assert.equal(defaults.to, null);
  assert.ok(defaults.currencies.includes('EUR'));
  assert.equal((await fetch(endpoint + '?destination=')).status, 400);
  assert.equal((await fetch(endpoint + '?country=Japan')).status, 400);
});

test('returns a dated rate and handles invalid or identical currency pairs', async t => {
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url === 'https://api.frankfurter.dev/v2/rate/USD/PEN') {
      return Promise.resolve(Response.json({ date: '2026-12-10', base: 'USD', quote: 'PEN', rate: 3.48 }));
    }
    return originalFetch(url, options);
  });
  const url = base + '/api/currency/rate?from=USD&to=';
  assert.equal((await fetch(url + 'invalid')).status, 400);
  assert.deepEqual(await (await fetch(url + 'USD')).json(), { rate: 1, date: null });
  assert.deepEqual(await (await fetch(url + 'PEN')).json(), { rate: 3.48, date: '2026-12-10' });
});

test('provides sample prices and reviews for each featured destination', async () => {
  const html = await (await fetch(base)).text();
  const featuredNames = [...html.matchAll(/data-place="([^"]+)"/g)].map(match => match[1]);
  assert.equal(featuredNames.length, 6);

  for (const name of featuredNames) {
    const response = await search(JSON.stringify({ destination: name.toUpperCase() }));
    assert.equal(response.status, 200);
    const place = await response.json();
    assert.equal(place.name, name);
    assert.equal(place.sampleReviews.length, 3);
    assert.ok(place.sampleReviews.every(({ rating, text }) =>
      Number.isInteger(rating) && rating >= 1 && rating <= 5 && text.trim()
    ));
    for (const examples of [place.flightExamples, place.stayExamples]) {
      assert.equal(new Set(examples).size, 6);
      assert.ok(examples.every(price => Number.isFinite(price) && price > 0));
    }
  }
});

test('recognizes Lima searches with or without a comma or accent', async () => {
  for (const destination of ['Lima', 'Lima Peru', 'LIMA, PERÚ']) {
    const response = await search(JSON.stringify({ destination }));
    assert.equal(response.status, 200);
    const place = await response.json();
    assert.equal(place.name, 'Lima');
    assert.equal(place.country, 'Peru');
    assert.equal(place.sampleReviews, undefined);
    assert.equal(place.flightExamples.length, 6);
    assert.equal(place.stayExamples.length, 6);
  }
});

test('returns error messages for empty, malformed, and oversized input', async () => {
  for (const [body, status] of [
    ['', 400],
    ['{"destination":"   "}', 400],
    ['{"destination":false}', 400],
    ['{"destination":"<div>"}', 400],
    ['{"destination":', 400],
    [JSON.stringify({ destination: 'a'.repeat(81) }), 413],
    [JSON.stringify({ destination: 'a'.repeat(2048) }), 413]
  ]) {
    const response = await search(body);
    assert.equal(response.status, status);
    assert.ok((await response.json()).error);
  }
});

test('offline map validates searches, returns streets and places, and rejects partial downloads', async t => {
  const request = fetch;
  const url = base + '/api/map?';
  let calls = 0;
  t.mock.method(global, 'fetch', async endpoint => {
    if (typeof endpoint === 'string') return new Response(null, { status: 503 });
    calls++;
    if (endpoint.hostname === 'geocoding-api.open-meteo.com') {
      return Response.json({ results: [{ name: 'Paris', latitude: 48, longitude: 2 }] });
    }
    assert.match(endpoint.searchParams.get('data'), /way\[highway\]\(47\.990909,/);
    return Response.json({
      remark: calls > 2 ? 'timed out' : undefined,
      elements: [
        { tags: { highway: 'primary' }, geometry: [{ lat: 48, lon: 2 }, { lat: 48.001, lon: 2 }] },
        { tags: { tourism: 'hostel', name: 'Stay' }, center: { lat: 48, lon: 2 } },
        { tags: { amenity: 'restaurant' }, lat: 48, lon: 2 },
        { tags: { shop: 'bakery' }, lat: 48, lon: 2 },
        { tags: { aeroway: 'aerodrome', name: 'Test Airport', iata: 'ABC' }, center: { lat: 48, lon: 2 } }
      ]
    });
  });
  for (const query of ['city=', 'city=' + 'a'.repeat(101), 'lat=91&lon=0', 'lat=1&lon=2%3B', 'city=A&city=B']) {
    assert.equal((await request(url + query)).status, 400);
  }
  assert.equal(calls, 0);
  const data = await (await request(url + 'city=Paris')).json();
  assert.equal(data.roads.length, 1);
  assert.deepEqual(data.places.map(place => place.group), ['Hostels', 'Food & drink', 'Businesses', 'Airports']);
  assert.equal(data.places[3].type, 'airport');
  assert.equal(data.places[3].name, 'Test Airport (ABC)');
  assert.equal((await request(url + 'lat=48&lon=2')).status, 503);
  assert.match(await (await request(base)).text(), /href="\/map\/"/);
  assert.equal((await request(base + '/map/')).status, 200);
});

test('offline map accepts Bangkok, Thialand without ignoring unrelated countries', async t => {
  const request = fetch;
  const searchCity = city => request(base + '/api/map?' + new URLSearchParams({ city }));
  const bangkok = { name: 'Bangkok', country: 'Thailand', latitude: 13.75, longitude: 100.5 };
  const results = [bangkok];
  t.mock.method(global, 'fetch', async url => {
    if (url.hostname === 'geocoding-api.open-meteo.com') return Response.json({ results });
    return Response.json({ elements: [{ tags: { shop: 'bakery' }, lat: 13.75, lon: 100.5 }] });
  });
  for (const city of ['Bangkok, Thialand', 'Bangkok, Thailand', 'Bangkok']) {
    const response = await searchCity(city);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).label, 'Bangkok, Thailand');
  }
  assert.equal((await searchCity('Bangkok, Japan')).status, 404);
  results.push({ ...bangkok, latitude: 14 });
  assert.equal((await searchCity('Bangkok, Thialand')).status, 404);
});

test('map resolves Harrison NJ with US punctuation and state abbreviations', async t => {
  const request = fetch;
  t.mock.method(global, 'fetch', async url => {
    if (typeof url === 'string') return new Response(null, { status: 503 });
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      assert.equal(url.searchParams.get('name'), 'Harrison');
      const town = { name: 'Harrison', country: 'United States', country_code: 'US' };
      return Response.json({ results: [
        { ...town, admin1: 'Arkansas', latitude: 36, longitude: -93 },
        { ...town, admin1: 'New Jersey', latitude: 40.74649, longitude: -74.15626 }
      ] });
    }
    return Response.json({ elements: [{ tags: { shop: 'bakery' }, lat: 40.746, lon: -74.156 }] });
  });
  for (const city of ['Harrison NJ, U.S.', 'Harrison, NJ', 'Harrison NJ', 'Harrison, NJ, USA']) {
    const response = await request(base + '/api/map?' + new URLSearchParams({ city }));
    const data = await response.json();
    assert.equal(data.label, 'Harrison, New Jersey, United States');
    assert.deepEqual(data.center, [40.74649, -74.15626]);
  }
});

test('server starts without synchronous ES module support', () => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, ['--no-experimental-require-module', '-e', "require('./server')"], {
    cwd: require('node:path').resolve(__dirname, '..')
  });
});

test('Bangkok airport offers both airports and resolves names and codes', async () => {
  const lookup = require('../public/map/airports');
  const response = await fetch(base + '/api/map?city=Bangkok%20airport');
  const { airports } = await response.json();
  assert.deepEqual(airports.map(a => a.code), ['BKK', 'DMK']);
  for (const airport of airports) {
    assert.deepEqual(lookup(airport.name), [airport]);
    assert.deepEqual(lookup(airport.code), [airport]);
  }
  assert.deepEqual(lookup('Bangkok International Airport, Thailand'), airports);
  assert.deepEqual(lookup('Bangkok'), []);
});

test('airport directory matches cities, aliases, accents, countries and IATA codes worldwide', async () => {
  const lookup = require('../public/map/airports');
  const cases = {
    'Tokyo airport': ['HND', 'NRT'],
    'Tokyo, Japan airport': ['HND', 'NRT'],
    'London airports, UK': ['LHR', 'LGW', 'STN', 'LTN'],
    'New York airport': ['JFK', 'LGA', 'EWR'],
    'Sao Paulo airport': ['GRU', 'CGH'],
    'Nairobi airport': ['NBO'],
    'Auckland airport': ['AKL'],
    'Frankfurt airport': ['FRA'],
    'Haneda': ['HND'],
    'Don Muang': ['DMK'],
    'nrt': ['NRT']
  };
  for (const [query, expected] of Object.entries(cases)) {
    const matches = lookup(query).map(a => a.code);
    for (const code of expected) assert.ok(matches.includes(code), query + ' missing ' + code);
    assert.equal(new Set(matches).size, matches.length);
  }
  assert.equal(lookup('Tokyo').length, 0);
  assert.ok(lookup('Paris airport, France').every(a => a.country === 'FR'));
  const choices = await (await fetch(base + '/api/map?city=Tokyo%20airport')).json();
  assert.deepEqual(choices.airports.map(a => a.code), ['HND', 'NRT']);
});

test('town without an airport alias offers nearby passenger airports', async t => {
  const request = fetch;
  t.mock.method(global, 'fetch', async () => Response.json({
    results: [{ name: 'Exampletown', latitude: 40.74649, longitude: -74.15626 }]
  }));
  const result = await (await request(base + '/api/map?city=Exampletown%20airport')).json();
  assert.equal(result.nearby, true);
  assert.equal(result.airports[0].code, 'EWR');
});

test('Transport and Police & public safety stay separate on saved and new maps', () => {
  const serviceCategory = require('../public/map/services');
  for (const type of ['bus_stop', 'bus station', 'taxi', 'train station entrance', 'subway', 'tram stop', 'ferry_terminal']) {
    assert.equal(serviceCategory(type), 'Transport');
  }
  for (const type of ['police', 'police box', 'fire_station', 'ambulance station', 'rescue station']) {
    assert.equal(serviceCategory(type), 'Police & public safety');
  }
  for (const type of ['fuel', 'parking', 'charging station', 'car rental', 'bicycle rental', 'hospital', 'airport']) {
    assert.equal(serviceCategory(type), null);
  }
});

test('flight search sorts published fares and separates trip types, dates and airports', async t => {
  const request = fetch;
  const key = process.env.SERPAPI_KEY;
  delete process.env.SERPAPI_KEY;
  t.after(() => { if (key !== undefined) process.env.SERPAPI_KEY = key; });
  const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const url = base + '/api/flights?from=JFK&to=LAX&trip=';
  const fare = { __typename: 'Fare', travelClass: 'ECONOMY', flightType: 'ONE_WAY',
    currencyCode: 'USD', originAirportCode: 'JFK', destinationAirportCode: 'LAX',
    departureDate: day(14), totalPrice: 205 };
  let count = 0;
  t.mock.method(global, 'fetch', async endpoint => {
    count++;
    if (endpoint.includes('aircanada')) throw Error('offline');
    const rows = endpoint.includes('jetblue') ? [
      { ...fare, totalPrice: 129 },
      { ...fare, totalPrice: 20, destinationAirportCode: 'SFO' },
      { ...fare, totalPrice: 30, currencyCode: 'CAD' },
      { ...fare, totalPrice: 50, departureDate: day(-1) },
      { ...fare, totalPrice: 75, redemption: true }
    ] : endpoint.includes('alaskaair') ? [fare, fare, { ...fare, departureDate: day(15) }] :
      [{ ...fare, totalPrice: 340, flightType: 'ROUND_TRIP', returnDate: day(21) }];
    return new Response('<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ rows }) + '</script>');
  });
  for (const query of ['oneway&back=' + day(20), 'round&depart=' + day(21) + '&back=' + day(20),
    'invalid', 'round&depart=invalid', 'oneway&depart=' + day(-1), 'oneway&to=JFK']) {
    assert.equal((await request(url + query)).status, 400);
  }
  assert.equal(count, 0);
  const one = await (await request(url + 'oneway&depart=' + day(14))).json();
  assert.deepEqual(one.offers.map(x => [x.airline, x.price]), [['JetBlue', 129], ['Alaska Airlines', 205]]);
  assert.deepEqual(one.alternatives.map(x => x.depart), [day(15)]);
  const round = await (await request(url + 'round')).json();
  assert.deepEqual(round.offers.map(x => [x.price, x.back]), [[340, day(21)]]);
  assert.match(await (await request(base + '/flights/')).text(), /id="flight-search"/);
});

test('stays validates dates and guests and sorts unique nightly estimates', async t => {
  const request = fetch;
  const key = process.env.SERPAPI_KEY;
  delete process.env.SERPAPI_KEY;
  t.after(() => { if (key !== undefined) process.env.SERPAPI_KEY = key; });
  const day = n => new Date(Date.now() + 86400000 * n).toISOString().slice(0, 10);
  const url = base + '/api/stays?destination=';
  const dates = '&start=' + day(10) + '&end=' + day(13);
  let calls = 0;
  t.mock.method(global, 'fetch', async endpoint => {
    calls++;
    if (typeof endpoint !== 'string') {
      assert.equal(endpoint.searchParams.get('check_in_date'), day(10));
      assert.equal(endpoint.searchParams.get('adults'), '3');
      return Response.json({ properties: [{ name: 'Dated stay', type: 'hotel',
        rate_per_night: { extracted_lowest: 60 }, total_rate: { extracted_lowest: 180 } }] });
    }
    assert.equal(endpoint, 'https://www.momondo.com/hotels/paris');
    const property = (localizedName, price, currency = 'USD') => ({ localizedName, price: { price, currency } });
    const contentState = {
      locationNames: { localizedLocationName: 'Paris', localizedCountryName: 'France' },
      stayGroups: { popular: [property('A', 95), property('B', 80), property('C', 25, 'EUR')],
        cheapest: [property('A', 70), property('D', 0)] }
    };
    return new Response('<script id="jsonData_R9DataStorage" type="application/json">' +
      JSON.stringify({ serverData: { contentState } }) + '</script>');
  });
  for (const invalid of ['', 'x'.repeat(101), 'Paris&adults=0', 'Paris&adults=5', 'Paris&start=' + day(10),
    'Paris&start=' + day(11) + '&end=' + day(10), 'Paris&destination=Tokyo', 'Paris&start=bad&end=bad']) {
    assert.equal((await request(url + invalid)).status, 400);
  }
  assert.equal(calls, 0);
  const result = await (await request(url + 'Paris,France' + dates)).json();
  assert.deepEqual(result.offers.map(p => p.price), [70, 80]);
  assert.equal(result.nights, 3);
  assert.equal(result.dated, false);
  process.env.SERPAPI_KEY = require('node:crypto').randomUUID();
  const dated = await (await request(url + 'Paris&adults=3' + dates)).json();
  assert.equal(dated.dated, true);
  assert.equal(dated.offers[0].total, 180);
  assert.ok(!JSON.stringify(dated).includes(process.env.SERPAPI_KEY));
  assert.match(await (await request(base + '/stays/')).text(), /id="stay-search"/);
});

test('Jamaica and common misspellings resolve to the same destination with a local photo', async () => {
  for (const destination of ['Jamaica', 'jamiaca', 'Jamacia']) {
    const response = await search(JSON.stringify({ destination }));
    assert.equal((await response.json()).name, 'Jamaica');
  }
  const image = await fetch(base + '/jamaica.jpg');
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
});

test('destination suggestions support prefixes, accents and spelling corrections', async () => {
  for (const [query, expected] of [['ban', 'Bangkok, Thailand'], ['sao pa', 'São Paulo, Brazil'],
    ['Jamiaca', 'Jamaica'], ['Thialand', 'Thailand'], ['tokyo, j', 'Tokyo, Japan']]) {
    const response = await fetch(base + '/api/destination-suggestions?q=' + encodeURIComponent(query));
    const labels = await response.json();
    assert.ok(labels.includes(expected), labels.join(', '));
    assert.ok(labels.length <= 6);
    assert.equal(new Set(labels).size, labels.length);
  }
  for (const query of ['', 'x'.repeat(81), '<script>']) {
    assert.equal((await fetch(base + '/api/destination-suggestions?q=' + encodeURIComponent(query))).status, 400);
  }
  for (const destination of ['China', 'Thailand']) {
    assert.equal((await (await search(JSON.stringify({ destination }))).json()).name, destination);
  }
});

test('offline currency table accepts only dated positive USD quotes and handles upstream errors', async t => {
  const original = globalThis.fetch;
  let available = true;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url !== 'https://api.frankfurter.dev/v2/rates?base=USD') return original(url, options);
    const row = { base: 'USD', quote: 'EUR', rate: 0.9, date: '2026-12-18' };
    return Promise.resolve(Response.json(available ? [
      row, { ...row, quote: 'GBP', rate: -1 }, { ...row, quote: 'JPY', base: 'CAD' },
      { ...row, quote: 'THB', date: 'bad' }
    ] : []));
  });
  const url = base + '/api/currency/rates';
  assert.deepEqual(await (await fetch(url)).json(), { EUR: { rate: 0.9, date: '2026-12-18' } });
  assert.equal((await fetch(url + '?bad=1')).status, 400);
  available = false;
  assert.equal((await fetch(url)).status, 503);
});
