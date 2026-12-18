const endpoint = '/api/advisories/countries';
const field = document.querySelector('#country');
const result = document.querySelector('#result');
const message = document.querySelector('#status');
let request;

async function loadCountries() {
  try {
    const response = await fetch(endpoint);
    if (!response.ok) return;
    const names = await response.json();
    document.querySelector('#countries').replaceChildren(...names.map(name => new Option(name, name)));
  } catch {
    // Typed searches can still succeed if the initial country list was unavailable.
  }
}

function clearResult() {
  request?.abort();
  result.hidden = true;
  message.textContent = '';
}

field.addEventListener('input', clearResult);
document.querySelector('#lookup').addEventListener('submit', async event => {
  event.preventDefault();
  clearResult();
  const country = field.value.trim();
  if (!country) {
    message.textContent = 'Enter a country or territory.';
    field.focus();
    return;
  }
  request = new AbortController();
  const { signal } = request;
  message.textContent = 'Checking travel guidance…';
  try {
    const response = await fetch(endpoint + '?country=' + encodeURIComponent(country), { signal });
    const data = await response.json();
    if (signal.aborted) return;
    if (!response.ok) {
      message.textContent = data.error || 'Check the official list below for current guidance.';
      return;
    }
    field.value = data.name;
    document.querySelector('#name').textContent = data.name;
    document.querySelector('#advice').textContent = data.advice;
    document.querySelector('#summary').textContent = data.summary;
    document.querySelector('#summary').hidden = !data.summary;
    const date = new Date(data.updated.slice(0, 10) + 'T00:00:00').toLocaleDateString(undefined, { dateStyle: 'long' });
    document.querySelector('#dates').textContent = 'Updated ' + date + ' · Checked ' + new Date(data.checkedAt).toLocaleString();
    document.querySelector('#full').href = data.url;
    result.hidden = false;
    message.textContent = '';
    document.querySelector('#name').focus({ preventScroll: true });
    result.scrollIntoView({ block: 'nearest' });
  } catch {
    if (!signal.aborted) message.textContent = 'Unable to check travel advisories. Use the official list below.';
  }
});
loadCountries();
