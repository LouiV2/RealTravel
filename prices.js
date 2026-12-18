const findAirports = require('./public/map/airports');

function defaultAirport(place) {
  const [city, region] = place.name.split(',');
  const country = place.country || region || '';
  const list = findAirports(city.trim() + ' airport, ' + country.trim()).filter(a => a.scheduled);
  return list[0]?.code || '';
}

function offers(data, flights) {
  const prices = new Map();
  const items = flights ? [...(data.best_flights || []), ...(data.other_flights || [])] : data.properties || [];
  for (const item of items) {
    const name = flights ? [...new Set(item.flights?.map(f => f.airline).filter(Boolean))].join(' + ') : item.name;
    const rate = item.rate_per_night;
    const price = flights ? item.price : rate?.extracted_lowest ?? rate?.extracted_display_price;
    if (typeof name !== 'string' || !name.trim() || !Number.isFinite(price) || price <= 0) continue;
    prices.set(name, Math.min(price, prices.get(name) ?? Infinity));
  }
  return Array.from(prices, ([name, price]) => ({ name, price }))
    .sort((a, b) => a.price - b.price).slice(0, 6);
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

function registerPrices(app, destinationPattern) {
  const recent = new Map();
  app.get('/api/prices/:kind', async (req, res) => {
    const flights = req.params.kind === 'flights';
    const { start, end, from, to, destination } = req.query;
    if (!flights && req.params.kind !== 'stays') return res.status(400).json({ error: 'Choose flights or stays.' });
    if (!validDate(start) || !validDate(end) || start < new Date().toISOString().slice(0, 10) || end <= start) {
      return res.status(400).json({ error: 'Choose a future trip with an end date after the start date.' });
    }
    if (flights) {
      if (![from, to].every(code => typeof code === 'string' && /^[A-Z]{3}$/.test(code) &&
        findAirports(code)[0]?.code === code) || from === to) {
        return res.status(400).json({ error: 'Enter two different three-letter airport codes.' });
      }
    } else if (typeof destination !== 'string' || destination.length > 120 || !destinationPattern.test(destination.trim())) {
      return res.status(400).json({ error: 'Enter a valid destination.' });
    }
    const apiKey = process.env.SERPAPI_KEY;
    if (!apiKey) return res.status(503).json({ error: 'Online quotes are unavailable. Check the provider links below.' });

    const params = flights
      ? { engine: 'google_flights', departure_id: from, arrival_id: to, outbound_date: start, return_date: end, type: '1', travel_class: '1' }
      : { engine: 'google_hotels', q: 'Hotels in ' + destination.trim(), check_in_date: start, check_out_date: end };
    const key = JSON.stringify(params);
    const cached = recent.get(key);
    if (cached?.expires > Date.now()) return res.json(cached.result);
    const url = new URL('https://serpapi.com/search.json');
    url.search = new URLSearchParams({ ...params, currency: 'USD', adults: '1', gl: 'us', hl: 'en', api_key: apiKey });
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (data.error) throw Error();
      const result = { offers: offers(data, flights), checkedAt: new Date().toISOString() };
      if (recent.size >= 100) recent.delete(recent.keys().next().value);
      recent.set(key, { result, expires: Date.now() + 10 * 60 * 1000 });
      res.json(result);
    } catch {
      res.status(503).json({ error: 'Prices are temporarily unavailable. Try the provider links below.' });
    }
  });
}

module.exports = { defaultAirport, registerPrices };
