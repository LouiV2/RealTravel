const currencyPreferenceKey = 'realtravel-home-currency';

async function setupCurrencyConverter(form, place) {
  const { amount, from, swap } = form.elements;
  const targetLabel = form.querySelector('[data-currency-target]');
  const result = form.querySelector('.currency-result');
  const rateInfo = form.querySelector('.currency-rate');
  const displayNames = new Intl.DisplayNames(navigator.languages, { type: 'currency' });
  const displayDate = new Intl.DateTimeFormat(navigator.languages, { dateStyle: 'medium', timeZone: 'UTC' });
  const formatRate = new Intl.NumberFormat(navigator.languages, { maximumSignificantDigits: 6 });
  let homeCurrency;
  let tripCurrency;
  let reversed = false;
  let rateRequest;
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
    rateRequest?.abort();
    reference = null;
    rateInfo.textContent = '';
    const [source, target] = reversed ? [tripCurrency, homeCurrency] : [homeCurrency, tripCurrency];
    from.value = source;
    from.disabled = reversed;
    targetLabel.textContent = target || 'Unavailable';
    swap.disabled = !target;
    swap.setAttribute('aria-pressed', String(reversed));
    if (!target) {
      result.textContent = 'The currency for this trip could not be identified.';
      return;
    }

    const request = new AbortController();
    rateRequest = request;
    result.textContent = 'Getting exchange rate…';

    try {
      const query = new URLSearchParams({ from: source, to: target });
      const response = await fetch(`/api/currency/rate?${query}`, { signal: request.signal });
      const { rate, date, error } = await response.json();
      if (!response.ok) throw new Error(error);
      if (request.signal.aborted || !form.isConnected) return;
      reference = { rate, date, source, target };
      renderConversion();
    } catch (error) {
      if (!request.signal.aborted && form.isConnected) {
        result.textContent = error.message || 'Could not get the exchange rate.';
      }
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
  };
  amount.oninput = renderConversion;
  from.onchange = () => {
    homeCurrency = from.value;
    try {
      localStorage.setItem(currencyPreferenceKey, homeCurrency);
    } catch {
      // Conversion still works when browser storage is unavailable.
    }
    loadRate();
  };
  swap.onclick = () => {
    reversed = !reversed;
    loadRate();
  };

  try {
    const region = new Intl.Locale(navigator.language).region ?? '';
    const query = new URLSearchParams({ destination: place.name, country: place.country || '', region });
    const response = await fetch(`/api/currency/defaults?${query}`);
    if (!response.ok) throw new Error('Currency options unavailable.');
    const defaults = await response.json();
    if (!form.isConnected) return;

    from.replaceChildren(...defaults.currencies.map(code =>
      new Option(`${code} · ${displayNames.of(code)}`, code)));
    let saved;
    try {
      saved = localStorage.getItem(currencyPreferenceKey);
    } catch {
      // Use the detected default when browser storage is unavailable.
    }
    homeCurrency = defaults.currencies.includes(saved) ? saved : defaults.from;
    tripCurrency = defaults.to;
    loadRate();
  } catch {
    if (form.isConnected) result.textContent = 'Currency options are temporarily unavailable.';
  }
}
