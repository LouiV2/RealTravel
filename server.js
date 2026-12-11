const express = require('express');
const path = require('node:path');
const { destinations } = require('./destinations');

const app = express();
app.disable('x-powered-by');

app.get('/api/hello', (req, res) => {
  res.json({ message: 'Hello from the server' });
});

app.get('/api/config', (req, res) => {
  res.json({ googleMapsEmbedApiKey: process.env.GOOGLE_MAPS_EMBED_API_KEY || '' });
});

const advisoryFeed = 'https://data.international.gc.ca/travel-voyage/index-alpha-eng.json';
const advisoryCacheMs = 60 * 60 * 1000;
let advisoryRequest;
let advisoryExpiresAt = 0;

async function loadAdvisories() {
  const response = await fetch(advisoryFeed, { signal: AbortSignal.timeout(5000) });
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
      name, advice, updated: date.slice(0, 10),
      url: `https://travel.gc.ca/destinations/${slug}`
    }];
  });
  if (advisories.length < 3) throw new Error('Advisory feed lacks usable entries');
  return advisories.sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 30);
}

app.get('/api/advisories', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!advisoryRequest || (advisoryExpiresAt && Date.now() >= advisoryExpiresAt)) {
    advisoryExpiresAt = 0;
    advisoryRequest = loadAdvisories()
      .then(advisories => {
        advisoryExpiresAt = Date.now() + advisoryCacheMs;
        return advisories;
      })
      .catch(error => {
        advisoryRequest = undefined;
        throw error;
      });
  }

  try {
    const pool = [...await advisoryRequest];
    const advisories = Array.from({ length: 3 }, () =>
      pool.splice(Math.floor(Math.random() * pool.length), 1)[0]
    );
    res.json({ advisories });
  } catch {
    res.status(503).json({ error: 'Advisory examples are temporarily unavailable.' });
  }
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
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’()&-]*$/u.test(name)) {
    return res.status(400).json({ error: 'Enter a city or country name using standard punctuation.' });
  }

  const key = name.toLowerCase();
  const destination = destinations.find(place => place.aliases.includes(key));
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
