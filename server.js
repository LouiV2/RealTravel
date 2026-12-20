const express = require('express');
const path = require('node:path');
const { destinations } = require('./destinations');
const { findWeatherLocation, getWeather } = require('./weather');
const { currencyDefaults, exchangeRate, exchangeTable } = require('./currency');

const app = express();
app.disable('x-powered-by');
app.get('/api/map', require('./nearby'));
app.get('/api/flights', require('./flights'));
app.get('/api/stays', require('./stays'));

app.get('/api/hello', (req, res) => {
  res.json({ message: 'Hello from the server' });
});

app.get('/api/config', (req, res) => {
  res.json({ googleMapsEmbedApiKey: process.env.GOOGLE_MAPS_EMBED_API_KEY || '' });
});

const advisoryFeed = 'https://data.international.gc.ca/travel-voyage/index-alpha-eng.json';
const advisoryCacheMs = 5 * 60 * 1000;
let advisoryRequest;
let advisoryExpiresAt = 0;

async function loadAdvisories() {
  const response = await fetch(advisoryFeed, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Advisory feed returned ${response.status}`);

  const { data } = await response.json();
  const advisories = Object.values(data).flatMap(entry => {
    const { name, 'advisory-text': advice, 'url-slug': slug } = entry?.eng ?? {};
    const date = entry?.['date-published']?.asp;
    if (!entry?.['has-content'] || typeof name !== 'string' || !name ||
        typeof advice !== 'string' || !advice || typeof slug !== 'string' ||
        !/^[a-z0-9-]+$/.test(slug) || typeof date !== 'string' ||
        !Number.isFinite(Date.parse(date))) return [];
    return [{
      name, advice, updated: date,
      countryCode: entry['country-iso'],
      summary: typeof entry.eng['recent-updates'] === 'string' ? entry.eng['recent-updates'].trim() : '',
      url: `https://travel.gc.ca/destinations/${slug}`
    }];
  });
  if (!advisories.length) throw new Error('Advisory feed lacks usable entries');
  return advisories.sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
}

function getAdvisories() {
  if (!advisoryRequest || (advisoryExpiresAt && Date.now() >= advisoryExpiresAt)) {
    advisoryExpiresAt = 0;
    advisoryRequest = loadAdvisories()
      .then(advisories => {
        advisoryExpiresAt = Date.now() + advisoryCacheMs;
        return { advisories, checkedAt: new Date().toISOString() };
      })
      .catch(error => {
        advisoryRequest = undefined;
        throw error;
      });
  }
  return advisoryRequest;
}

app.get('/api/advisories', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { advisories, checkedAt } = await getAdvisories();
    res.json({ checkedAt, advisories: advisories.slice(0, 12) });
  } catch {
    res.status(503).json({ error: 'Travel advisories are temporarily unavailable.' });
  }
});

const destinationNamePattern = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’()&-]*$/u;
const normalize = value => value.toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[,\s]+/g, ' ').trim();

// Country searches must never fall back to a similarly named city.
app.get('/api/advisories/countries', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { country } = req.query;
  if (country !== undefined && (typeof country !== 'string' || country.length > 80 ||
      !destinationNamePattern.test(country.trim()))) {
    return res.status(400).json({ error: 'Enter a country or territory name up to 80 characters.' });
  }
  try {
    const { advisories, checkedAt } = await getAdvisories();
    if (country === undefined) {
      return res.json(advisories.map(entry => entry.name).sort((a, b) => a.localeCompare(b, 'en')));
    }
    const key = normalize(country).replace(/[.’']/g, '');
    const aliases = new Map([['usa', 'us'], ['united states of america', 'us'], ['uk', 'gb'], ['uae', 'ae']]);
    const match = advisories.find(entry => normalize(entry.name).replace(/[.’']/g, '') === key) ||
      advisories.find(entry => entry.countryCode?.toLowerCase() === (aliases.get(key) || key));
    if (!match) return res.status(404).json({
      error: 'No matching country or territory in this feed. Check the spelling or browse the official list.'
    });
    res.json({ ...match, checkedAt });
  } catch {
    res.status(503).json({ error: 'Travel advisories are temporarily unavailable. Check the official list below.' });
  }
});

app.get('/api/advisories/destination', async (req, res) => {
  const { destination, country = '' } = req.query;
  if (typeof destination !== 'string' || typeof country !== 'string' ||
      destination.length > 80 || country.length > 80 ||
      !destinationNamePattern.test(destination.trim()) || (country && !destinationNamePattern.test(country.trim()))) {
    return res.status(400).json({ error: 'Enter a valid destination for travel advice.' });
  }

  try {
    const { advisories, checkedAt } = await getAdvisories();
    const name = normalize(country || destination);
    let advisory = advisories.find(entry => normalize(entry.name) === name || entry.countryCode?.toLowerCase() === name);
    if (!advisory) {
      const place = await findWeatherLocation(destination.trim(), country.trim(), AbortSignal.timeout(5000));
      if (place?.country_code) advisory = advisories.find(entry => entry.countryCode === place.country_code);
    }
    if (!advisory) return res.status(404).json({ error: 'No official advisory was found for this destination.' });
    res.set('Cache-Control', 'no-store').json({ ...advisory, checkedAt });
  } catch {
    res.status(503).json({ error: 'Travel advisories are temporarily unavailable.' });
  }
});

app.get('/api/currency/defaults', async (req, res) => {
  const { destination, country = '', region } = req.query;
  if (destination === undefined && !country) {
    const defaults = await currencyDefaults('', '', req.get('x-vercel-ip-country'), region);
    return res.set('Cache-Control', 'private, no-store').json(defaults);
  }
  if (typeof destination !== 'string' || typeof country !== 'string' ||
      destination.length > 80 || country.length > 80 ||
      !destinationNamePattern.test(destination.trim()) || (country && !destinationNamePattern.test(country.trim()))) {
    return res.status(400).json({ error: 'Enter a valid destination for currency conversion.' });
  }
  const defaults = await currencyDefaults(destination.trim(), country.trim(), req.get('x-vercel-ip-country'), region);
  res.set('Cache-Control', 'private, no-store').json(defaults);
});

app.get('/api/currency/rates', async (req, res) => {
  if (Object.keys(req.query).length) return res.status(400).json({ error: 'No parameters expected.' });
  try {
    const rates = await exchangeTable();
    res.set('Cache-Control', 'public, max-age=300, s-maxage=3600').json(rates);
  } catch {
    res.status(503).json({ error: 'Exchange rates are temporarily unavailable.' });
  }
});

app.get('/api/currency/rate', async (req, res) => {
  const { from, to } = req.query;
  if (typeof from !== 'string' || typeof to !== 'string' || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
    return res.status(400).json({ error: 'Choose a valid currency to convert from and to.' });
  }
  try {
    const result = await exchangeRate(from, to);
    if (!result) return res.status(404).json({ error: 'An exchange rate is unavailable for this currency pair.' });
    res.set('Cache-Control', 'public, max-age=300').json(result);
  } catch {
    res.status(503).json({ error: 'Exchange rates are temporarily unavailable. Please try again.' });
  }
});

app.get('/api/weather', async (req, res) => {
  const { destination, country = '' } = req.query;
  if (typeof destination !== 'string' || typeof country !== 'string' ||
      !destinationNamePattern.test(destination.trim()) || (country && !destinationNamePattern.test(country.trim()))) {
    return res.status(400).json({ error: 'Enter a valid destination for weather.' });
  }
  if (destination.length > 80 || country.length > 80) {
    return res.status(413).json({ error: 'Weather destination is too long.' });
  }

  try {
    const weather = await getWeather(destination.trim(), country.trim());
    if (!weather) return res.status(404).json({ error: 'Weather location not found. Try a city and country, such as Madrid, Spain.' });
    res.set('Cache-Control', 'public, max-age=300').json(weather);
  } catch {
    res.status(503).json({ error: 'Weather is temporarily unavailable. Please try again.' });
  }
});

app.get('/api/destination-suggestions', (req, res) => {
  const { q } = req.query;
  if (typeof q !== 'string' || q.length > 80 || !destinationNamePattern.test(q.trim())) {
    return res.status(400).json({ error: 'Enter a city or country name up to 80 characters.' });
  }
  res.json(require('./suggestions')(q));
});

app.post('/api/destination', express.json({ limit: '1kb' }), (req, res) => {
  const query = req.body?.destination;
  if (typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ error: 'Enter a destination, such as Chiang Mai or Beijing.' });
  }

  const name = query.trim();
  if (query.length > 80) {
    return res.status(413).json({ error: 'Keep the destination under 81 characters.' });
  }
  if (!destinationNamePattern.test(name)) {
    return res.status(400).json({ error: 'Enter a city or country name using standard punctuation.' });
  }

  const key = normalize(name);
  const destination = destinations.find(place => place.aliases.some(alias => normalize(alias) === key));
  res.json(destination ?? { name, country: '', activities: [], treasures: [] });
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use(express.static(path.join(__dirname, 'public')));
app.use((error, req, res, next) => {
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Search input is too large.' });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Search input must be valid JSON.' });
  }
  return next(error);
});

if (require.main === module && !process.env.VERCEL) {
  app.listen(process.env.PORT || 3000, () => console.log('RealTravel is ready.'));
}

module.exports = app;
