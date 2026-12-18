const { destinations } = require('./destinations');
const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const { territoryInfo } = require('cldr-core/supplemental/territoryInfo.json').supplemental;
const airports = require('./public/map/airport-data');

function key(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const directory = new Map();
function add(name, country, priority) {
  const label = country ? name + ', ' + country : name;
  if (!name || label.length > 80 || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’()&-]*$/u.test(label)) return;
  const full = key(label);
  if (directory.has(full)) return;
  directory.set(full, { label, full, city: key(name), priority });
}

for (const { name, country } of destinations) add(name, country, 0);
for (const [city, code] of [['Bangkok', 'TH'], ['London', 'GB'], ['New York', 'US'],
  ['Sydney', 'AU'], ['Rome', 'IT'], ['Los Angeles', 'US'], ['Singapore', 'SG'],
  ['Dubai', 'AE'], ['Barcelona', 'ES'], ['Seoul', 'KR'], ['Mexico City', 'MX']]) {
  add(city, regions.of(code), 0);
}
for (const code of Object.keys(territoryInfo)) {
  if (/^[A-Z]{2}$/.test(code)) add(regions.of(code), '', 1);
}
for (const [, , , , code, town, scheduled] of airports) {
  const name = town.split(/[(/,]/)[0].trim();
  add(name, regions.of(code), scheduled ? 3 : 4);
}

// Allow one missing, extra, substituted or transposed letter.
function closeSpelling(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i + Number(a.length > b.length)) === b.slice(i + Number(b.length > a.length));
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

module.exports = function suggestions(text) {
  const query = key(text);
  if (query.length < 2) return [];
  const matches = [];
  for (const { label, full, city, priority } of directory.values()) {
    let rank;
    if (query === city || query === full) rank = 0;
    else if (full.startsWith(query)) rank = 1;
    else if (query.length >= 5 && (closeSpelling(query, city) || closeSpelling(query, full))) rank = 2;
    else continue;
    matches.push({ label, score: rank * 10 + priority, length: city.length });
  }
  return matches.sort((a, b) => a.score - b.score || a.length - b.length || a.label.localeCompare(b.label))
    .slice(0, 6).map(match => match.label);
};
