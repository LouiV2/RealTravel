const geocodingUrl = 'https://geocoding-api.open-meteo.com/v1/search';
const forecastUrl = 'https://api.open-meteo.com/v1/forecast';
const normalize = value => value?.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

async function readWeatherData(endpoint, params, signal) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Weather provider unavailable');
  return response.json();
}

function swappedLetters(input, expected) {
  if (!expected || input.length < 5 || input.length !== expected.length) return false;
  for (let i = 0; i < input.length - 1; i++) {
    if (input[i] === expected[i]) continue;
    return input[i] === expected[i + 1] && input[i + 1] === expected[i] &&
      input.slice(i + 2) === expected.slice(i + 2);
  }
  return false;
}

async function findWeatherLocation(name, country, signal) {
  const [city, ...qualifiers] = name.split(',').map(part => part.trim()).filter(Boolean);
  const lookup = async (search, regions) => {
    const { results = [] } = await readWeatherData(geocodingUrl, {
      name: search, count: '15', language: 'en'
    }, signal);
    const candidates = results.filter(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
    const matches = (place, region) => [place.country, place.country_code, place.admin1, place.admin2, place.admin3]
      .some(value => normalize(value) === normalize(region));
    const exact = candidates.find(place => regions.every(region => matches(place, region)));
    if (exact || country || !regions.length) return exact;

    // Only correct a typed country when the city matches and the result is unambiguous.
    const alternatives = candidates.filter(place => normalize(place.name) === normalize(search) &&
      regions.slice(0, -1).every(region => matches(place, region)) &&
      swappedLetters(normalize(regions.at(-1)), normalize(place.country)));
    return alternatives.length === 1 ? alternatives[0] : undefined;
  };

  const place = await lookup(city, country ? [...qualifiers, country] : qualifiers);
  if (place || country || qualifiers.length) return place;

  // Handle searches such as “Madrid Spain” as well as “Madrid, Spain”.
  const words = city.split(/\s+/);
  for (let split = Math.max(1, words.length - 3); split < words.length; split++) {
    const match = await lookup(words.slice(0, split).join(' '), [words.slice(split).join(' ')]);
    if (match) return match;
  }
}

async function getWeather(name, country) {
  const signal = AbortSignal.timeout(15000);
  const place = await findWeatherLocation(name, country, signal);
  if (!place) return null;

  const { current, daily } = await readWeatherData(forecastUrl, {
    latitude: place.latitude,
    longitude: place.longitude,
    current: 'temperature_2m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '3'
  }, signal);
  if (!Number.isFinite(current?.temperature_2m) || !Array.isArray(daily?.time)) {
    throw new Error('Weather provider returned an incomplete forecast');
  }
  return {
    location: [...new Set([place.name, place.admin1, place.country].filter(Boolean))].join(', '),
    current: { temperature: current.temperature_2m, code: current.weather_code },
    forecast: daily.time.map((date, index) => ({
      date,
      code: daily.weather_code?.[index],
      high: daily.temperature_2m_max?.[index],
      low: daily.temperature_2m_min?.[index]
    }))
  };
}

module.exports = { findWeatherLocation, getWeather };
