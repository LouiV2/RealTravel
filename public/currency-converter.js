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
  let lastDestination;
  let request;
  let reference;

  function renderConversion() {
    if (!reference) return;
    const { rate, date, source, target } = reference;
    const format = (number, currency) => new Intl.NumberFormat(navigator.languages, {
      style: 'currency', currency, currencyDisplay: 'code'
    }).format(number);
    const value = amount.valueAsNumber;
    result.textContent = amount.validity.valid && Number.isFinite(value)
      ? `${format(value, source)} = ${format(value * rate, target)}`
      : 'Enter a valid amount to convert.';
    const rateLabel = `1 ${source} = ${formatRate.format(rate)} ${target}`;
    rateInfo.textContent = date ? `${rateLabel} · Rate dated ${displayDate.format(new Date(date))}` : rateLabel;
  }

  async function loadRate() {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const source = from.value;
    const target = to.value;
    reference = null;
    rateInfo.textContent = '';
    result.textContent = 'Getting exchange rate…';
    try {
      const query = new URLSearchParams({ from: source, to: target });
      const response = await fetch('/api/currency/rate?' + query, { signal });
      const { rate, date, error } = await response.json();
      if (signal.aborted) return;
      if (!response.ok) {
        result.textContent = error || 'Exchange rate unavailable.';
        return;
      }
      reference = { rate, date, source, target };
      renderConversion();
    } catch {
      if (!signal.aborted) result.textContent = 'Cannot load rates. Check your connection and try again.';
    }
  }

  form.onsubmit = event => event.preventDefault();
  amount.oninput = renderConversion;
  from.onchange = () => {
    try {
      localStorage.setItem(preference, from.value);
    } catch {
      // Manual selection still works without browser storage.
    }
    loadRate();
  };
  to.onchange = loadRate;
  swap.onclick = () => {
    [from.value, to.value] = [to.value, from.value];
    loadRate();
  };

  dialog.querySelector('#currency-close').onclick = () => dialog.close();
  dialog.onclose = () => request?.abort();
  trigger.onclick = async () => {
    dialog.showModal();
    amount.select();
    const { destination = '', country = '' } = trigger.dataset;
    if (lastDestination === destination) return loadRate();

    request = new AbortController();
    const { signal } = request;
    reference = null;
    from.disabled = to.disabled = swap.disabled = true;
    from.replaceChildren();
    to.replaceChildren();
    lastDestination = undefined;
    rateInfo.textContent = '';
    result.textContent = 'Loading currencies…';
    try {
      const query = new URLSearchParams({ region: new Intl.Locale(navigator.language).region || '' });
      if (destination) {
        query.set('destination', destination);
        query.set('country', country);
      }
      const response = await fetch('/api/currency/defaults?' + query, { signal });
      if (!response.ok) throw new Error('Currency options unavailable');
      const defaults = await response.json();
      if (signal.aborted) return;
      for (const code of defaults.currencies) {
        const label = code + ' · ' + displayNames.of(code);
        from.add(new Option(label, code));
        to.add(new Option(label, code));
      }
      let saved;
      try {
        saved = localStorage.getItem(preference);
      } catch {
        // Use the detected default.
      }
      from.value = defaults.currencies.includes(saved) ? saved : defaults.from;
      to.value = defaults.to || (from.value === 'EUR' ? 'USD' : 'EUR');
      lastDestination = destination;
      from.disabled = to.disabled = swap.disabled = false;
      loadRate();
    } catch {
      if (!signal.aborted) result.textContent = 'Currencies are unavailable. Check your connection and reopen the converter.';
    }
  };
})();
