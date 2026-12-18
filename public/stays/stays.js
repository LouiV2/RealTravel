const el = id => document.getElementById(id);
const form = el('stay-search');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const today = new Date().toISOString().slice(0, 10);
el('start').min = today;
let request = 0;
let data;
let limit;

function link(label, url) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = label + ' ↗';
  return a;
}

function booking(query) {
  const { start, end, adults } = form.elements;
  const params = new URLSearchParams({ ss: query, group_adults: adults.value, no_rooms: '1' });
  if (start.value && end.value) {
    params.set('checkin', start.value);
    params.set('checkout', end.value);
  }
  return 'https://www.booking.com/searchresults.html?' + params;
}

function render() {
  const category = el('type').value;
  const rows = data.offers.filter(row => !category || row.type === category);
  const direction = el('price-sort').value === 'desc' ? -1 : 1;
  rows.sort((a, b) => direction * (a.price - b.price));
  el('status').textContent = rows.length + ' stays · ' + (data.dated
    ? 'Google Hotels via SerpApi for your search.'
    : 'Momondo estimates. Prices are not confirmed for your dates or guest count.');
  const results = document.createDocumentFragment();
  for (const row of rows.slice(0, limit)) {
    const card = document.createElement('article');
    card.className = 'stay';
    const info = document.createElement('div');
    const name = document.createElement('h3');
    name.textContent = row.name;
    const detail = document.createElement('small');
    detail.textContent = [row.type, row.area, row.rating && row.rating + '/10 guest rating'].filter(Boolean).join(' · ');
    info.append(name, detail);
    if (row.url) info.append(link('View on momondo', row.url));
    const rate = document.createElement('div');
    rate.className = 'rate';
    const price = document.createElement('b');
    price.textContent = usd.format(row.price);
    rate.append(price, document.createTextNode(' / night'));
    if (data.nights) {
      const total = document.createElement('small');
      total.textContent = Number.isFinite(row.total) ? usd.format(row.total) + ' total'
        : 'Est. ' + usd.format(row.price * data.nights) + ' total';
      rate.append(total);
    }
    const action = link('Check availability', booking(row.name + ', ' + data.city));
    action.className = 'outline';
    card.append(info, rate, action);
    results.append(card);
  }
  el('results').replaceChildren(results);
  el('more').hidden = rows.length <= limit;
}

function reset() {
  request++;
  el('price-sort').onchange = null;
  el('start').required = !!el('end').value;
  el('end').required = !!el('start').value;
  const checkIn = Date.parse(el('start').value);
  el('end').min = Number.isFinite(checkIn) ? new Date(checkIn + 86400000).toISOString().slice(0, 10) : today;
  el('submit').disabled = false;
  el('location').textContent = 'Compare stays';
  el('more').hidden = el('type-label').hidden = true;
  for (const id of ['dates', 'results', 'status', 'links']) el(id).replaceChildren();
}

async function search() {
  reset();
  const ticket = request;
  const params = new URLSearchParams(new FormData(form));
  const { destination, start, end, adults } = Object.fromEntries(params);
  const status = el('status');
  status.textContent = 'Checking nightly prices…';
  el('submit').disabled = true;
  if (start) {
    const nights = (Date.parse(end) - Date.parse(start)) / 86400000;
    if (!Number.isInteger(nights) || nights < 1 || start < today) {
      status.textContent = 'Choose a check-out after check-in, or leave both dates blank.';
      el('submit').disabled = false;
      return;
    }
    el('dates').textContent = date.format(new Date(start)) + ' – ' + date.format(new Date(end)) +
      ' · ' + nights + (nights === 1 ? ' night' : ' nights') + ' · ' + form.elements.adults.selectedOptions[0].textContent;
  }
  const expedia = new URLSearchParams({ destination, adults, ...(start ? { startDate: start, endDate: end } : {}) });
  el('links').append(link('Booking.com', booking(destination)), link('Expedia', 'https://www.expedia.com/Hotel-Search?' + expedia));
  try {
    const response = await fetch('/api/stays?' + params);
    const result = await response.json();
    if (ticket !== request) return;
    if (!response.ok) {
      status.textContent = result.error;
      return;
    }
    data = result;
    el('location').textContent = data.city;
    if (!data.offers.length) {
      status.textContent = 'No rates found. Try another city or check the booking sites below.';
      return;
    }
    const types = [...new Set(data.offers.map(row => row.type))].sort();
    el('type').replaceChildren(new Option('All stays', ''), ...types.map(type => new Option(type, type)));
    el('type-label').hidden = types.length < 2;
    limit = 10;
    el('price-sort').onchange = render;
    render();
  } catch {
    if (ticket === request) status.textContent = 'Could not load prices. Try the booking sites below.';
  } finally {
    if (ticket === request) el('submit').disabled = false;
  }
}

form.oninput = reset;
form.onsubmit = event => { event.preventDefault(); search(); };
el('type').onchange = () => { limit = 10; render(); };
el('more').onclick = () => { limit += 10; render(); };
el('city').value = (new URLSearchParams(location.search).get('destination') || 'Paris, France').slice(0, 100);
search();
