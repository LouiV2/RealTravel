function mountPrices(container, place, fullName, flights) {
  const kind = flights ? 'flights' : 'stays';
  const today = new Date().toISOString().slice(0, 10);
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const basis = flights ? 'Round trip, one adult in economy' : 'Per night, one adult';
  const company = flights ? 'Airline or booking site' : 'Hotel or booking site';
  container.className = 'comparison';
  container.innerHTML = `
    <h4>Compare ${flights ? 'airlines' : 'stays'}</h4>
    <p class="price-note">${basis} in USD. Check taxes and fees before booking.</p>
    <form class="quote-search">
      ${flights ? `<label>From<input name="from" value="JFK" maxlength="3" pattern="[a-zA-Z]{3}" required></label>
        <label>To<input name="to" placeholder="Airport code" maxlength="3" pattern="[a-zA-Z]{3}" required></label>` : ''}
      <label>${flights ? 'Depart' : 'Check in'}<input type="date" name="start" min="${today}" required></label>
      <label>${flights ? 'Return' : 'Check out'}<input type="date" name="end" min="${today}" required></label>
      ${place.quotesEnabled ? '<button>Compare prices</button>' : ''}
    </form>
    <div role="status" class="price-note"></div>
    <dl class="quotes"></dl>
    <div class="provider-links"></div>
    <details ${place.quotesEnabled ? '' : 'open'}>
      <summary>Compare your own quotes</summary>
      <form class="quote-entry">
        <label>${company}<input name="company" maxlength="80" required></label>
        <label>Price (USD)<input name="amount" type="number" min="0.01" max="999999" step="0.01" required></label>
        <button class="outline">Add quote</button>
      </form>
      <small>Entries clear when you change the search or leave this page.</small>
      <dl class="my-quotes"></dl>
    </details>`;
  const form = container.querySelector('.quote-search');
  const fields = form.elements;
  if (flights) fields.to.value = place.airport || '';
  const status = container.querySelector('[role=status]');
  const quotes = container.querySelector('.quotes');
  const own = container.querySelector('.my-quotes');
  const manual = new Map();
  let revision = 0;
  function render(list, rows) {
    list.replaceChildren();
    for (const { name, price } of rows) {
      const row = document.createElement('div');
      const label = document.createElement('dt');
      label.textContent = name;
      const amount = document.createElement('dd');
      amount.textContent = money.format(price);
      row.append(label, amount);
      list.append(row);
    }
  }
  function params() {
    const values = Object.fromEntries(new FormData(form));
    if (!flights) return { ...values, destination: fullName };
    return { ...values, from: values.from.toUpperCase(), to: values.to.toUpperCase() };
  }
  function update() {
    revision++;
    quotes.replaceChildren();
    manual.clear();
    own.replaceChildren();
    const { from, to, start, end } = params();
    fields.end.setCustomValidity(start && end && end <= start ? 'Choose a later date.' : '');
    const dated = start >= today && end > start;
    const dates = dated ? ' ' + start + ' to ' + end : '';
    const links = container.querySelector('.provider-links');
    links.replaceChildren();
    function add(name, url) {
      const link = document.createElement('a');
      link.textContent = name + ' ↗';
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      links.append(link);
    }
    if (flights) {
      const route = /^[A-Z]{3}$/.test(from) && /^[A-Z]{3}$/.test(to);
      const query = 'Flights from ' + (from || 'New York') + ' to ' + (to || fullName) + dates;
      add('Google Flights', googleSearchUrl(query, 'travel/flights'));
      add('KAYAK', route && dated ? 'https://www.kayak.com/flights/' + from + '-' + to + '/' + start + '/' + end + '?sort=price_a' : 'https://www.kayak.com/flights');
      add('Skyscanner', route && dated ? 'https://www.skyscanner.com/transport/flights/' + from.toLowerCase() + '/' + to.toLowerCase() + '/' + start.slice(2).replaceAll('-', '') + '/' + end.slice(2).replaceAll('-', '') + '/' : 'https://www.skyscanner.com/');
    } else {
      add('Google Hotels', googleSearchUrl('Hotels in ' + fullName + dates, 'travel/hotels'));
      add('Booking.com', 'https://www.booking.com/searchresults.html?' + new URLSearchParams({
        ss: fullName, group_adults: 1, no_rooms: 1, ...(dated ? { checkin: start, checkout: end } : {})
      }));
      add('Expedia', 'https://www.expedia.com/Hotel-Search?' + new URLSearchParams({
        destination: fullName, adults: 1, ...(dated ? { startDate: start, endDate: end } : {})
      }));
    }
    status.textContent = place.quotesEnabled ? '' : 'Automatic quotes are unavailable. Check prices below and enter them here to compare.';
  }
  form.oninput = update;
  update();
  form.onsubmit = async event => {
    event.preventDefault();
    if (!place.quotesEnabled) return;
    const request = ++revision;
    const button = form.querySelector('button');
    button.disabled = true;
    quotes.replaceChildren();
    status.textContent = 'Checking prices…';
    try {
      const response = await fetch('/api/prices/' + kind + '?' + new URLSearchParams(params()));
      const data = await response.json();
      if (request !== revision) return;
      if (!response.ok) return void (status.textContent = data.error);
      render(quotes, data.offers);
      status.textContent = data.offers.length
        ? 'Lowest returned prices via Google ' + (flights ? 'Flights' : 'Hotels') + ' · Checked ' + new Date(data.checkedAt).toLocaleString()
        : 'No prices found. Try different dates.';
    } catch {
      if (request === revision) status.textContent = 'Could not load prices. Try a provider below.';
    } finally {
      button.disabled = false;
    }
  };
  const entry = container.querySelector('.quote-entry');
  entry.onsubmit = event => {
    event.preventDefault();
    const name = entry.elements.company.value.trim();
    if (!name) return entry.elements.company.focus();
    manual.set(name, entry.elements.amount.valueAsNumber);
    render(own, Array.from(manual, ([name, price]) => ({ name, price })).sort((a, b) => a.price - b.price));
    entry.reset();
  };
}
