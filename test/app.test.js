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
  for (const asset of ['/travel.js', '/styles.css', '/hero-carousel.js']) {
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

test('returns destination data and supports other destinations', async () => {
  const featured = await search(JSON.stringify({ destination: ' Chiang Mai ' }));
  assert.equal(featured.status, 200);
  assert.equal((await featured.json()).country, 'Thailand');
  const other = await search(JSON.stringify({ destination: 'São Paulo' }));
  assert.equal(other.status, 200);
  assert.equal((await other.json()).name, 'São Paulo');
});

test('provides six additional flight and stay prices for each featured destination', async () => {
  const html = await (await fetch(base)).text();
  const featuredNames = [...html.matchAll(/data-place="([^"]+)"/g)].map(match => match[1]);
  assert.equal(featuredNames.length, 6);

  for (const name of featuredNames) {
    const response = await search(JSON.stringify({ destination: name.toUpperCase() }));
    assert.equal(response.status, 200);
    const place = await response.json();
    assert.equal(place.name, name);
    for (const examples of [place.flightExamples, place.stayExamples]) {
      assert.equal(new Set(examples).size, 6);
      assert.ok(examples.every(price => Number.isFinite(price) && price > 0));
    }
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
