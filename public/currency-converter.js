const currencyPreferenceKey = 'realtravel-home-currency';

async function setupCurrencyConverter(form, place) {
  const { amount, from, to, swap } = form.elements;
  const submit = form.querySelector('[type="submit"]');
  const result = form.querySelector('[role="status"]');
  const displayNames = new Intl.DisplayNames(navigator.languages, { type: 'currency' });
  const displayDate = new Intl.DateTimeFormat(navigator.languages, { dateStyle: 'medium', timeZone: 'UTC' });
  let rateRequest;

  async function convert() {
    rateRequest?.abort();
    swap.disabled = !from.value || !to.value;
    if (swap.disabled) return;
    if (!form.checkValidity()) {
      result.textContent = 'Enter a valid amount to convert.';
      return;
    }
    const request = new AbortController();
    rateRequest = request;
    const source = from.value;
    const target = to.value;
    const value = amount.valueAsNumber;
    result.textContent = 'Getting exchange rate…';

    try {
      const query = new URLSearchParams({ from: source, to: target });
      const response = await fetch(`/api/currency/rate?${query}`, { signal: request.signal });
      const { rate, date, error } = await response.json();
      if (!response.ok) throw new Error(error);
      if (request.signal.aborted || !form.isConnected) return;
      const format = (number, currency) => new Intl.NumberFormat(navigator.languages, {
        style: 'currency', currency, currencyDisplay: 'code'
      }).format(number);
      const conversion = `${format(value, source)} = ${format(value * rate, target)}`;
      result.textContent = date ? `${conversion} · Rate dated ${displayDate.format(new Date(date))}` : conversion;
    } catch (error) {
      if (!request.signal.aborted && form.isConnected) {
        result.textContent = error.message || 'Could not get the exchange rate.';
      }
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
    convert();
  };
  amount.oninput = () => {
    rateRequest?.abort();
    result.textContent = 'Select Convert to update the amount.';
  };
  from.onchange = () => {
    try {
      localStorage.setItem(currencyPreferenceKey, from.value);
    } catch {
      // Conversion still works when browser storage is unavailable.
    }
    convert();
  };
  to.onchange = convert;
  swap.onclick = () => {
    [from.value, to.value] = [to.value, from.value];
    convert();
  };

  try {
    const region = new Intl.Locale(navigator.language).region ?? '';
    const query = new URLSearchParams({ destination: place.name, country: place.country || '', region });
    const response = await fetch(`/api/currency/defaults?${query}`);
    if (!response.ok) throw new Error('Currency options unavailable.');
    const defaults = await response.json();
    if (!form.isConnected) return;

    for (const select of [from, to]) {
      select.replaceChildren(...defaults.currencies.map(code =>
        new Option(`${code} · ${displayNames.of(code)}`, code)));
      select.disabled = false;
    }
    let saved;
    try {
      saved = localStorage.getItem(currencyPreferenceKey);
    } catch {
      // Use the detected default when browser storage is unavailable.
    }
    from.value = defaults.currencies.includes(saved) ? saved : defaults.from;
    if (defaults.to) {
      to.value = defaults.to;
    } else {
      const placeholder = new Option('Choose a currency', '', true, true);
      placeholder.disabled = true;
      to.prepend(placeholder);
      result.textContent = 'Choose the destination currency to convert.';
    }
    submit.disabled = false;
    if (to.value) convert();
  } catch {
    if (form.isConnected) result.textContent = 'Currency options are temporarily unavailable.';
  }
}
