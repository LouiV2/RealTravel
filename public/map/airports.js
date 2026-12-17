const findAirports = (() => {
  const rows = typeof module !== 'undefined' ? require('./airport-data') : airportDirectory;
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const simplify = text => normalize(text).replace(/\b(international|intl|airports?)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const byCode = new Map();
  const named = new Map();
  const towns = new Set();
  const byAlias = new Map();
  const regions = new Intl.DisplayNames(['en'], { type: 'region' });
  const countries = new Map();
  for (const [code, name, latitude, longitude, country, city, scheduled, aliases] of rows) {
    const airport = { code, name: name + ' (' + code + ')', latitude, longitude, country, scheduled };
    byCode.set(code, airport);
    countries.set(normalize(regions.of(country) || country), country);
    countries.set(country.toLowerCase(), country);
    const town = city.split('(')[0].trim();
    const municipality = simplify(town.split(',')[0]);
    towns.add(municipality);
    const full = simplify(name);
    const short = full.startsWith(municipality + ' ') ? full.slice(municipality.length + 1) : full;
    const keys = [town, municipality, full, short, ...town.split('/'), municipality.split(' am ')[0]];
    for (const alias of aliases.split(',')) {
      if (!/airport/i.test(alias)) keys.push(alias, alias.replace(/ city$/i, ''));
    }
    for (const key of new Set([full, short])) {
      if (!key || key === municipality) continue;
      if (!named.has(key)) named.set(key, []);
      named.get(key).push(airport);
    }
    for (const value of keys) {
      const key = simplify(value);
      if (key.length < 2) continue;
      if (!byAlias.has(key)) byAlias.set(key, new Set());
      byAlias.get(key).add(airport);
    }
  }
  // A number of airports use the serving city in their name only.
  for (const airport of byCode.values()) {
    if (!airport.scheduled) continue;
    const words = simplify(airport.name.split(' (')[0]).split(' ');
    for (let i = 1; i < words.length; i++) {
      const prefix = words.slice(0, i).join(' ');
      if (towns.has(prefix)) byAlias.get(prefix)?.add(airport);
    }
  }
  countries.set('thialand', 'TH');
  countries.set('usa', 'US');
  countries.set('uk', 'GB');

  function lookup(input) {
    const query = input.trim();
    const explicit = query.match(/\(([a-z]{3})\)$/i);
    const code = (explicit?.[1] || query).toUpperCase();
    if (byCode.has(code)) return [byCode.get(code)];
    const [first, ...rest] = query.split(',');
    const country = countries.get(simplify(rest.at(-1) || ''));
    const key = simplify(first).replace(/\bmuang\b/g, 'mueang');
    if (!key) return [];
    const direct = byCode.get(key.toUpperCase());
    const requested = /\bairports?\b/i.test(query);
    if (requested && direct && !byAlias.has(key)) return [direct];
    const matches = [...(byAlias.get(key) || [])].filter(a => !country || a.country === country);
    // Plain city names must continue to open the city map.
    if (!requested) return key.length > 3 && !towns.has(key) && !rest.length ? named.get(key) || [] : [];
    return matches.sort((a, b) => b.scheduled - a.scheduled || a.code.localeCompare(b.code));
  }

  // Towns without an airport alias can still have passenger airports nearby.
  lookup.near = ({ latitude, longitude }) => {
    const radians = Math.PI / 180;
    const distance = a => 6371 * 2 * Math.asin(Math.sqrt(
      Math.sin((a.latitude - latitude) * radians / 2) ** 2 +
      Math.cos(latitude * radians) * Math.cos(a.latitude * radians) *
      Math.sin((a.longitude - longitude) * radians / 2) ** 2));
    return [...byCode.values()].filter(a => a.scheduled && distance(a) <= 100)
      .sort((a, b) => distance(a) - distance(b)).slice(0, 6);
  };
  return lookup;
})();
if (typeof module !== 'undefined') module.exports = findAirports;
