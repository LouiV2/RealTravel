const el = id => document.getElementById(id);
const form = el('flight-search');
const format = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateLabel = value => format.format(new Date(value));
const today = new Date().toISOString().slice(0, 10);
el('depart').min = today;
let revision = 0;

function airport(field) {
  const input = el(field);
  const query = input.value.trim();
  const code = query.toUpperCase();
  const [city, country] = query.split(',');
  const exact = findAirports(query);
  const matches = exact.length ? exact : findAirports(city + ' airport' + (country ? ',' + country : ''));
  const options = new Map(matches.map(a => [a.code, a.name]));
  if (query.length >= 2 && !exact.length) {
    for (const [iata, name, , , , town, scheduled] of airportDirectory) {
      if (options.size >= 14) break;
      if (scheduled && (iata.startsWith(code) || (name + ' ' + town).toUpperCase().includes(code))) options.set(iata, name);
    }
  }
  input.list.replaceChildren(...Array.from(options, ([iata, name]) => new Option(name, iata)));
  const chosen = exact.find(a => a.code === code) || (matches.length === 1 ? matches[0] : null);
  const hint = el(field === 'from' ? 'origin-name' : 'destination-name');
  hint.textContent = chosen?.name || '';
  if (!chosen && matches.length) {
    for (const match of matches.slice(0, 8)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = match.code;
      button.title = match.name;
      button.setAttribute('aria-label', match.name);
      button.onclick = () => {
        input.value = match.code;
        airport(field);
        resetResults();
      };
      hint.append(button);
    }
  }
  return chosen?.code;
}

function resetResults() {
  revision++;
  el('price-sort').onchange = null;
  el('submit').disabled = false;
  el('route').textContent = 'Flight prices';
  el('basis').textContent = '';
  for (const id of ['offers', 'alternatives', 'links', 'status']) el(id).replaceChildren();
  const round = form.elements.trip.value === 'round';
  el('back').disabled = !round;
  el('back').required = round && !!el('depart').value;
  el('depart').required = round && !!el('back').value;
  el('back').min = el('depart').value || today;
}
form.oninput = event => {
  resetResults();
  if (['from', 'to'].includes(event.target.id)) airport(event.target.id);
};
el('swap').onclick = () => {
  [el('from').value, el('to').value] = [el('to').value, el('from').value];
  airport('from');
  airport('to');
  resetResults();
};

function link(label, url) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = label + ' ↗';
  return a;
}

function google(from, to, depart, back, airline = '') {
  const dates = depart ? ' on ' + depart + (back ? ' returning ' + back : '') : '';
  return 'https://www.google.com/travel/flights?q=' + encodeURIComponent(
    airline + ' flights from ' + from + ' to ' + to + dates) + '&curr=USD';
}

function render(container, rows, from, to) {
  const direction = el('price-sort').value === 'desc' ? -1 : 1;
  for (const row of [...rows].sort((a, b) => direction * (a.price - b.price))) {
    const card = document.createElement('article');
    card.className = 'fare';
    const company = document.createElement('strong');
    company.textContent = row.airline;
    const dates = document.createElement('span');
    dates.textContent = dateLabel(row.depart) + (row.back ? ' – ' + dateLabel(row.back) : '');
    const source = document.createElement('small');
    source.textContent = row.url ? 'Airline offer' : 'Google Flights via SerpApi';
    dates.append(source);
    const price = document.createElement('b');
    price.textContent = usd.format(row.price);
    const action = link('Check fare', row.url || google(from, to, row.depart, row.back, row.airline));
    action.className = 'outline';
    card.append(company, dates, price, action);
    container.append(card);
  }
}

async function search() {
  resetResults();
  const current = revision;
  const from = airport('from'), to = airport('to');
  const status = el('status');
  if (!from || !to || from === to) {
    status.textContent = 'Choose two different airports using their three-letter codes.';
    el(!from ? 'from' : 'to').focus();
    return;
  }
  const trip = form.elements.trip.value;
  const depart = el('depart').value;
  const back = trip === 'round' ? el('back').value : '';
  el('route').textContent = from + ' → ' + to;
  el('basis').textContent = (trip === 'round' ? 'Round trip' : 'One way') + ' · USD per adult';
  el('links').append(link('Search Google Flights', google(from, to, depart, back)));
  if (depart) el('links').append(link('Search KAYAK', 'https://www.kayak.com/flights/' +
    from + '-' + to + '/' + depart + (back ? '/' + back : '') + '?sort=price_a'));
  status.textContent = 'Checking airline fares…';
  el('submit').disabled = true;
  try {
    const response = await fetch('/api/flights?' + new URLSearchParams({ from, to, trip, depart, back }));
    const data = await response.json();
    if (current !== revision) return;
    if (!response.ok) {
      status.textContent = data.error;
      return;
    }
    status.textContent = data.offers.length ? 'Published fares' :
      (depart ? 'No published fares found for these dates.' : 'No published fares found for this route and trip type.');
    function showFares() {
      el('offers').replaceChildren();
      el('alternatives').replaceChildren();
      render(el('offers'), data.offers, from, to);
      if (data.alternatives.length) {
        const heading = document.createElement('h3');
        heading.textContent = 'Other dates';
        el('alternatives').append(heading);
        render(el('alternatives'), data.alternatives, from, to);
      }
    }
    el('price-sort').onchange = showFares;
    showFares();
  } catch {
    if (current === revision) status.textContent = 'Could not load prices. Try the search links below.';
  } finally {
    if (current === revision) el('submit').disabled = false;
  }
}
form.onsubmit = event => {
  event.preventDefault();
  search();
};
const target = new URLSearchParams(location.search).get('to');
el('from').value = 'JFK';
el('to').value = target ? target.slice(0, 100) : 'LAX';
const arrival = airport('to');
if (arrival) el('to').value = arrival;
resetResults();
airport('from');
if (arrival && arrival !== 'JFK') search();
