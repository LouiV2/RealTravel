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
