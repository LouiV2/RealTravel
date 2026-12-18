const airports = require('./public/map/airport-data');
const cities = new Map(airports.map(([code, , , , , city]) => [code, city]));
const providers = [
  ['American Airlines', 'www.aa.com/en-us'],
  ['Alaska Airlines', 'www.alaskaair.com/en'],
  ['JetBlue', 'www.jetblue.com/en'],
  ['Air Canada', 'www.aircanada.com/en-us']
];
const cache = new Map();
const slug = code => (code === 'NRT' ? 'Tokyo' : cities.get(code)).split(/[,(]/)[0]
  .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

async function published(airline, host, from, to) {
  const origin = slug(from), destination = slug(to);
  if (!origin || !destination || origin === destination) return [];
  const url = 'https://' + host + '/flights-from-' + origin + '-to-' + destination;
  const response = await fetch(url, { signal: AbortSignal.timeout(8500) });
  if (!response.ok) throw Error('Provider unavailable');
  const text = await response.text();
  const match = text.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  if (!match) return [];
  const offers = [];
  // Route pages can advertise nearby airports, other cabins and mileage redemptions.
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (value.__typename !== 'Fare') {
      for (const child of Object.values(value)) visit(child);
      return;
    }
    const { departureDate: depart, returnDate, totalPrice: price, flightType } = value;
    if (value.originAirportCode !== from || value.destinationAirportCode !== to ||
        value.travelClass !== 'ECONOMY' || value.redemption || value.currencyCode !== 'USD' ||
        !Number.isFinite(price) || price <= 0 || !validDate(depart)) return;
    const back = flightType === 'ROUND_TRIP' ? returnDate : '';
    if (flightType !== 'ONE_WAY' && (flightType !== 'ROUND_TRIP' || !validDate(back) || back < depart)) return;
    offers.push({ airline, depart, back, price, url });
  }
  visit(JSON.parse(match[1]));
  return offers;
}

async function exactSearch(from, to, depart, back) {
  if (!process.env.SERPAPI_KEY || !depart) return [];
  const url = new URL('https://serpapi.com/search.json');
  url.search = new URLSearchParams({ engine: 'google_flights', departure_id: from, arrival_id: to,
    outbound_date: depart, ...(back ? { return_date: back } : {}), type: back ? '1' : '2',
    adults: '1', travel_class: '1', currency: 'USD', hl: 'en', gl: 'us', api_key: process.env.SERPAPI_KEY });
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('Fare search unavailable');
  const data = await response.json();
  if (data.error) throw Error('Fare search failed');
  const offers = [];
  for (const item of [...(data.best_flights || []), ...(data.other_flights || [])]) {
    const airline = [...new Set(item.flights?.map(f => f.airline).filter(Boolean))].join(' + ');
    if (airline && Number.isFinite(item.price) && item.price > 0) {
      offers.push({ airline, price: item.price, depart, back });
    }
  }
  return offers;
}

function cached(key, load) {
  const entry = cache.get(key);
  if (entry?.expires > Date.now()) return entry.promise;
  if (cache.size >= 100) cache.delete(cache.keys().next().value);
  const promise = load().catch(error => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, { promise, expires: Date.now() + 600000 });
  return promise;
}

module.exports = async function flights(req, res) {
  const { from, to, depart = '', back = '', trip } = req.query;
  const today = new Date().toISOString().slice(0, 10);
  if (!cities.has(from) || !cities.has(to) || from === to) {
    return res.status(400).json({ error: 'Choose two different airports.' });
  }
  if (!['oneway', 'round'].includes(trip) || typeof depart !== 'string' || typeof back !== 'string' ||
      (depart && (!validDate(depart) || depart < today)) ||
      (trip === 'oneway' ? back : Boolean(depart) !== Boolean(back)) ||
      (back && (!validDate(back) || back < depart))) {
    return res.status(400).json({ error: 'Use valid travel dates starting today or later, or clear both dates for flexible travel.' });
  }
  const jobs = providers.map(([name, host]) =>
    cached([host, from, to].join('/'), () => published(name, host, from, to)));
  if (process.env.SERPAPI_KEY && depart) {
    jobs.push(cached([from, to, depart, back].join('/'), () => exactSearch(from, to, depart, back)));
  }
  const results = await Promise.allSettled(jobs);
  if (results.every(r => r.status === 'rejected')) {
    return res.status(503).json({ error: 'Airline prices are temporarily unavailable. Try the search links below.' });
  }
  const fares = new Map();
  for (const result of results) {
    for (const fare of result.value || []) {
      if (fare.depart < today || Boolean(fare.back) !== (trip === 'round')) continue;
      const key = [fare.airline, fare.depart, fare.back].join('/');
      if (!fares.has(key) || fare.price < fares.get(key).price) fares.set(key, fare);
    }
  }
  const sorted = [...fares.values()].sort((a, b) => a.price - b.price || a.depart.localeCompare(b.depart));
  const matches = fare => !depart || (fare.depart === depart && fare.back === back);
  res.json({ offers: sorted.filter(matches), alternatives: sorted.filter(f => !matches(f)) });
};
