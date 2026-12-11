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

async function findWeatherLocation(name, country, signal) {
  const [city, ...qualifiers] = name.split(',').map(part => part.trim()).filter(Boolean);
  const lookup = async (search, regions) => {
    const { results = [] } = await readWeatherData(geocodingUrl, {
      name: search, count: '15', language: 'en'
    }, signal);
    return results.find(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude) &&
      regions.every(region => [place.country, place.country_code, place.admin1, place.admin2, place.admin3]
        .some(value => normalize(value) === normalize(region))));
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
