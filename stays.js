const { states } = require('./weather');
const cache = new Map();
const slug = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

function lowest(rows) {
  const unique = new Map();
  for (const row of rows) {
    if (typeof row.name !== 'string' || !row.name.trim() || !Number.isFinite(row.price) || row.price <= 0) continue;
    const key = row.name.trim().toLowerCase();
    if (!unique.has(key) || unique.get(key).price > row.price) unique.set(key, row);
  }
  return [...unique.values()].sort((a, b) => a.price - b.price);
}

async function published(destination) {
  const parts = destination.split(',').map(s => s.trim());
  const suffix = parts[0].match(/^(.+) ([A-Z]{2})$/);
  if (suffix && states[suffix[2]]) parts.splice(0, 1, suffix[1], suffix[2]);
  const [city, ...regions] = parts.map(slug);
  const base = city === 'new-york' ? 'new-york-city' : city;
  const region = states[regions[0]?.toUpperCase()];
  const candidates = regions.length ? [base, base + '-' + (region ? slug(region) : regions[0])] : [base];
  const signal = AbortSignal.timeout(10000);
  for (const path of candidates) {
    const response = await fetch('https://www.momondo.com/hotels/' + encodeURIComponent(path), { signal });
    if (response.status === 404) continue;
    if (!response.ok) throw Error('Rate service unavailable');
    const html = await response.text();
    const script = html.match(/<script[^>]*id="jsonData_R9DataStorage"[^>]*>(.*?)<\/script>/s);
    if (!script) continue;
    const state = JSON.parse(script[1]).serverData?.contentState;
    const location = state?.locationNames;
    if (!location?.localizedLocationName || !state.stayGroups) continue;
    const country = location.localizedCountryName?.replace(/^the /i, '');
    const names = [country, location.countryIso2Code, location.localizedRegionName,
      location.regionAbbreviation].filter(Boolean).map(slug);
    if (regions.some(region => !names.includes(region))) continue;
    const offers = lowest(Object.values(state.stayGroups).flat().filter(p => p?.price?.currency === 'USD').map(p => ({
      name: p.localizedName, type: p.localizedHotelClassification || 'Stay', price: p.price.price,
      area: p.localizedNeighborhoodName, rating: p.scores?.localizedScore,
      url: /^\/hotels\//.test(p.seoUrl) ? 'https://www.momondo.com' + p.seoUrl : undefined
    })));
    if (offers.length) return { offers, city: [location.localizedLocationName, location.countryIso2Code === 'US' && location.regionAbbreviation, country].filter(Boolean).join(', ') };
  }
  return { offers: [], city: destination };
}

async function dated(destination, start, end, adults) {
  const url = new URL('https://serpapi.com/search.json');
  url.search = new URLSearchParams({ engine: 'google_hotels', q: 'Hotels in ' + destination,
    check_in_date: start, check_out_date: end, adults, currency: 'USD', hl: 'en', gl: 'us', api_key: process.env.SERPAPI_KEY });
  const response = await fetch(url, { signal: AbortSignal.timeout(14000) });
  if (!response.ok) throw Error('Hotel search unavailable');
  const data = await response.json();
  if (data.error) throw Error('Hotel search failed');
  return lowest((data.properties || []).map(p => ({
    name: p.name, type: p.type === 'hotel' ? 'Hotel' : 'Stay',
    price: p.rate_per_night?.extracted_lowest ?? p.rate_per_night?.extracted_display_price,
    total: p.total_rate?.extracted_lowest ?? p.total_rate?.extracted_display_price
  })));
}

function cached(key, load) {
  const entry = cache.get(key);
  if (entry?.until > Date.now()) return entry.promise;
  if (cache.size >= 100) cache.delete(cache.keys().next().value);
  const promise = load().catch(error => { cache.delete(key); throw error; });
  cache.set(key, { promise, until: Date.now() + 600000 });
  return promise;
}

module.exports = async function stays(req, res) {
  const { destination, start = '', end = '', adults = '2' } = req.query;
  if (typeof destination !== 'string' || destination.length > 100 ||
      !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'(),&-]*$/u.test(destination.trim()) ||
      destination.split(',').some(part => !slug(part))) {
    return res.status(400).json({ error: 'Enter a city, optionally followed by a country.' });
  }
  if (typeof adults !== 'string' || !/^[1-4]$/.test(adults)) {
    return res.status(400).json({ error: 'Choose one to four adults.' });
  }
  if (typeof start !== 'string' || typeof end !== 'string' ||
      ((start || end) && (!validDate(start) || !validDate(end) || end <= start || start < new Date().toISOString().slice(0, 10)))) {
    return res.status(400).json({ error: 'Choose a check-out after check-in, or leave both dates blank.' });
  }
  const city = destination.trim();
  const nights = start ? (Date.parse(end) - Date.parse(start)) / 86400000 : 0;
  try {
    if (start && process.env.SERPAPI_KEY) {
      const offers = await cached(JSON.stringify([city, start, end, adults]), () => dated(city, start, end, adults)).catch(() => []);
      if (offers.length) return res.json({ city, nights, offers, dated: true });
    }
    const result = await cached(city.toLowerCase(), () => published(city));
    res.json({ ...result, nights, dated: false });
  } catch {
    res.status(503).json({ error: 'Nightly rates are temporarily unavailable. Try the booking sites below.' });
  }
};
