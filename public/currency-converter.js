(() => {
  const trigger = document.querySelector('#currency-button');
  const dialog = document.createElement('dialog');
  dialog.id = 'currency-dialog';
  dialog.setAttribute('aria-labelledby', 'currency-heading');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="currency-heading">Currency converter</h2>
      <button class="outline" type="button" id="currency-close">Close</button>
    </div>
    <form id="currency-converter" class="stack">
      <label>Amount<input name="amount" type="number" min="0" max="1000000000" step="any" value="100" inputmode="decimal" required autofocus></label>
      <div class="currency-pair">
        <label>From<select name="from" disabled></select></label>
        <label>To<select name="to" disabled></select></label>
        <button type="button" name="swap" class="outline currency-swap" aria-label="Swap currencies" disabled>⇄</button>
      </div>
      <div class="currency-exchange" role="status">
        <strong class="currency-result"></strong>
        <span class="currency-rate"></span>
        <span class="currency-status"></span>
      </div>
    </form>
    <p class="currency-source">Reference rates from <a href="https://frankfurter.dev/" target="_blank" rel="noopener">Frankfurter</a>.</p>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const { amount, from, to, swap } = form.elements;
  const result = form.querySelector('.currency-result');
  const rateInfo = form.querySelector('.currency-rate');
  const displayNames = new Intl.DisplayNames(navigator.languages, { type: 'currency' });
  const displayDate = new Intl.DateTimeFormat(navigator.languages, { dateStyle: 'medium', timeZone: 'UTC' });
  const formatRate = new Intl.NumberFormat(navigator.languages, { maximumSignificantDigits: 6 });
  const preference = 'realtravel-home-currency';
  const status = dialog.querySelector('.currency-status');
  const storageKey = 'realtravel.currency.v1';
  let snapshot = {};
  try {
    snapshot = JSON.parse(localStorage.getItem(storageKey)) || {};
  } catch { /* Storage may be disabled. */ }
  let persisted = true;
  let refreshing;
  let failed = false;
  let lastDestination;
  let selection;
  let pairRequest;

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(snapshot));
      persisted = true;
    } catch {
      persisted = false;
    }
  }

  function renderConversion() {
    const source = from.value;
    const target = to.value;
    if (!source || !target) return;
    const offline = !navigator.onLine;
    const state = offline ? 'Offline · Using saved rates' : failed ? 'Update failed · Using saved rates'
      : refreshing ? 'Checking for updated rates…' : '';
    status.textContent = persisted ? state : 'Device storage unavailable. Rates are only available in this tab.';
    rateInfo.textContent = '';
    const quote = code => code === 'USD' ? { rate: 1 } : snapshot.rates?.[code];
    const a = quote(source);
    const b = quote(target);
    const pair = (!a || !b) && snapshot.pairs?.[source + target];
    const rate = source === target ? 1 : pair?.rate ?? (b?.rate / a?.rate);
    if (!Number.isFinite(rate) || rate <= 0) {
      status.textContent = '';
      result.textContent = offline ? 'No saved rate for this pair. Reconnect to update rates.'
        : refreshing || pairRequest ? 'Getting exchange rate…' : 'Rate unavailable. Try another currency or reconnect.';
      return;
    }
    const format = (number, currency) => new Intl.NumberFormat(navigator.languages, {
      style: 'currency', currency, currencyDisplay: 'code'
    }).format(number);
    const value = amount.valueAsNumber;
    result.textContent = amount.validity.valid && Number.isFinite(value)
      ? `${format(value, source)} = ${format(value * rate, target)}`
      : 'Enter a valid amount to convert.';
    const dates = pair ? [pair.date] : [a?.date, b?.date];
    const labels = [...new Set(dates.filter(Boolean))].map(date => displayDate.format(new Date(date)));
    rateInfo.textContent = `1 ${source} = ${formatRate.format(rate)} ${target}`;
    if (source !== target && labels.length) rateInfo.textContent += ' · ' + labels.join(' / ');
    if (source === target) status.textContent = '';
  }

  function updatePair() {
    pairRequest?.abort();
    pairRequest = null;
    const source = from.value;
    const target = to.value;
    // Both quotes share USD as their base. A missing quote can still have a direct rate.
    if (source && target && source !== target && !refreshing && navigator.onLine &&
        [source, target].some(code => code !== 'USD' && !snapshot.rates?.[code])) {
      const controller = new AbortController();
      pairRequest = controller;
      const query = new URLSearchParams({ from: source, to: target });
      fetch('/api/currency/rate?' + query, { signal: controller.signal })
        .then(response => response.ok ? response.json() : null)
        .then(data => {
          if (!controller.signal.aborted && data?.rate > 0) {
            snapshot.pairs ??= {};
            snapshot.pairs[source + target] = data;
            snapshot.pairs[target + source] = { rate: 1 / data.rate, date: data.date };
            save();
          }
        })
        .catch(() => { /* The unavailable message is rendered below. */ })
        .finally(() => {
          if (pairRequest === controller) {
            pairRequest = null;
            renderConversion();
          }
        });
    }
    renderConversion();
  }

  function refreshRates() {
    if (!navigator.onLine || refreshing) return;
    refreshing = fetch('/api/currency/rates', { cache: 'no-cache', signal: AbortSignal.timeout(12000) })
      .then(async response => {
        if (!response.ok) throw new Error();
        const rates = await response.json();
        if (!Object.keys(rates).length) throw new Error();
        snapshot.rates = { ...snapshot.rates, ...rates };
        snapshot.updated = Date.now();
        failed = false;
        save();
      })
      .catch(() => { failed = true; })
      .finally(() => {
        refreshing = null;
        if (dialog.open) updatePair();
      });
  }

  function populate(defaults, destination) {
    for (const select of [from, to]) {
      select.replaceChildren(...defaults.currencies.map(code =>
        new Option(code + ' · ' + displayNames.of(code), code)));
      select.disabled = false;
    }
    let saved;
    try { saved = localStorage.getItem(preference); } catch { /* Use the regional default. */ }
    from.value = defaults.currencies.includes(saved) ? saved : defaults.from;
    to.value = defaults.to || (from.value === 'EUR' ? 'USD' : 'EUR');
    lastDestination = destination;
    swap.disabled = false;
    updatePair();
  }

  async function openConverter() {
    const { destination = '', country = '' } = trigger.dataset;
    refreshRates();
    if (lastDestination === destination) return updatePair();
    from.disabled = to.disabled = swap.disabled = true;
    result.textContent = 'Loading currencies…';
    rateInfo.textContent = status.textContent = '';
    const fallback = snapshot.defaults || (snapshot.rates && {
      currencies: ['USD', ...Object.keys(snapshot.rates)].sort(), from: 'USD'
    });
    if (fallback && ((!destination && snapshot.defaults) || !navigator.onLine)) populate(fallback, destination);
    if (!navigator.onLine) {
      if (!fallback) result.textContent = 'Connect once to download currencies for offline use.';
      return;
    }
    selection?.abort();
    selection = new AbortController();
    const { signal } = selection;
    try {
      const query = new URLSearchParams({ region: new Intl.Locale(navigator.language).region || '' });
      if (destination) {
        query.set('destination', destination);
        query.set('country', country);
      }
      const response = await fetch('/api/currency/defaults?' + query, { signal });
      if (!response.ok) throw new Error();
      const defaults = await response.json();
      if (signal.aborted) return;
      snapshot.defaults = { ...defaults, to: null };
      save();
      if (lastDestination !== destination) populate(defaults, destination);
    } catch {
      if (signal.aborted) return;
      if (fallback && lastDestination === destination) return;
      if (fallback) populate(fallback, destination);
      else result.textContent = 'Currency options unavailable. Reconnect and try again.';
    }
  }

  form.onsubmit = event => event.preventDefault();
  amount.oninput = renderConversion;
  from.onchange = () => {
    try { localStorage.setItem(preference, from.value); } catch { /* Optional preference. */ }
    updatePair();
  };
  to.onchange = updatePair;
  swap.onclick = () => {
    [from.value, to.value] = [to.value, from.value];
    updatePair();
  };
  dialog.querySelector('#currency-close').onclick = () => dialog.close();
  dialog.onclose = () => {
    selection?.abort();
    pairRequest?.abort();
  };
  trigger.onclick = () => {
    dialog.showModal();
    amount.select();
    openConverter();
  };
  window.addEventListener('offline', renderConversion);
  window.addEventListener('online', () => {
    if (dialog.open) openConverter();
    else refreshRates();
  });
  function refreshIfDue() {
    if (!document.hidden && (!snapshot.updated || Date.now() - snapshot.updated >= 3600000)) refreshRates();
  }
  document.addEventListener('visibilitychange', refreshIfDue);
  setInterval(refreshIfDue, 3600000);
  refreshIfDue();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/currency-sw.js').catch(() => {});
  if (document.body.hasAttribute('data-offline-converter')) trigger.click();
})();
