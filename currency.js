const { supplemental: { currencyData } } = require('cldr-core/supplemental/currencyData.json');
const { findWeatherLocation } = require('./weather');

const regionNames = new Intl.DisplayNames('en', { type: 'region' });
const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const regions = new Map(Object.keys(currencyData.region).map(code => [normalize(regionNames.of(code)), code]));
regions.set('uk', 'GB');
regions.set('usa', 'US');

function currenciesForRegion(code, date) {
  if (typeof code !== 'string' || !/^[a-z]{2}$/i.test(code)) return [];
  const history = currencyData.region[code.toUpperCase()] ?? [];
  return history.flatMap(entry => Object.entries(entry)
    .filter(([, { _from, _to, _tender }]) => _tender !== 'false' && (!_from || _from <= date) && (!_to || _to >= date))
    .map(([currency]) => currency));
}

async function currencyDefaults(destination, country, ipCountry, localeRegion) {
  const today = new Date().toISOString().slice(0, 10);
  let destinationRegion = regions.get(normalize(country || destination));
  if (!destinationRegion && destination) {
    try {
      const place = await findWeatherLocation(destination, country, AbortSignal.timeout(5000));
      destinationRegion = place?.country_code;
    } catch {
      // The converter still allows manual selection if the destination cannot be resolved.
    }
  }
  return {
    from: currenciesForRegion(ipCountry, today)[0] ?? currenciesForRegion(localeRegion, today)[0] ?? 'USD',
    to: currenciesForRegion(destinationRegion, today)[0] ?? null,
    currencies: [...new Set(Object.keys(currencyData.region).flatMap(code => currenciesForRegion(code, today)))].sort()
  };
}

async function exchangeRate(from, to) {
  if (from === to) return { rate: 1, date: null };
  const response = await fetch(`https://api.frankfurter.dev/v2/rate/${from}/${to}`, {
    signal: AbortSignal.timeout(8000)
  });
  if (response.status === 404 || response.status === 422) return null;
  if (!response.ok) throw new Error('Exchange rate provider unavailable');
  const { rate, date } = await response.json();
  if (!Number.isFinite(rate) || rate <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Invalid exchange rate');
  }
  return { rate, date };
}

async function exchangeTable() {
  const response = await fetch('https://api.frankfurter.dev/v2/rates?base=USD', {
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('Exchange rate provider unavailable');
  const rates = {};
  for (const { base, quote, rate, date } of await response.json()) {
    if (base === 'USD' && /^[A-Z]{3}$/.test(quote) && quote !== 'USD' &&
        Number.isFinite(rate) && rate > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))) {
      rates[quote] = { rate, date };
    }
  }
  if (!Object.keys(rates).length) throw new Error('Empty exchange rates');
  return rates;
}

module.exports = { currencyDefaults, exchangeRate, exchangeTable };
